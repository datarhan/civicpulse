/**
 * scripts/lib/cron-git.sh — the two defects that were present in every
 * unattended cron pipeline, driven through the REAL shipped scripts.
 *
 * 1. `git commit` with no pathspec commits the WHOLE index. Every pipeline
 *    limited its `git add` to a pathspec and then threw that away. Twice on
 *    2026-08-09 the press-lab cron swept a subagent's in-flight staged work
 *    into its own data commit (f182c61, 15 files including
 *    tests/encaje-credencial.test.jsx). Most of the "is there anything to
 *    commit?" guards had the same hole: `git diff --cached --quiet` answers
 *    "yes, work to do" for a stranger's staged file. auto-curate-weekly's was
 *    already pathspec-limited and failed the other way round — it compared the
 *    working tree against the INDEX, so an already-staged batch read as
 *    "nothing to commit" and never published.
 *
 * 2. No branch guard. Every one of them pulls --rebase origin main and pushes
 *    origin main from whatever branch is checked out, which rebases YOUR
 *    branch, commits to it, and then pushes an untouched local main.
 *
 * 3. The branch guard was a point-in-time check. It was correctly wired into
 *    all five and it still failed: on 2026-08-10 press-lab started at 10:45
 *    (guard passed, HEAD was main), an agent branched off during the run, and
 *    commit 30277ab landed on fix/citas-no-contrastadas. Same race in front of
 *    the opening pull, where the damage is worse — it rebases that branch.
 *    Reproduced below by a STUB that switches branch midway, the way the real
 *    incident happened; and, for the pull, by the `claude -p` probe that sits
 *    between the guard and the pull.
 *
 * Nothing here re-implements the fix — that is the trap DATA_INTEGRITY.md rule
 * 1 is about. The sandbox is a real git repo with a real bare origin; the
 * pipeline STEPS are stubbed through a real `npm run` (a sandbox package.json
 * pointing every script at scripts/stub-step.sh) and, for press-lab, a fake
 * `tsx` in the sandbox's own node_modules/.bin.
 *
 * The stranger's file is staged by the STUB, i.e. midway through the run — the
 * way the real incident happened, and after the pipelines' opening
 * `git pull --rebase --autostash` (whose stash-apply would otherwise unstage
 * it and quietly defuse the reproducer).
 *
 * Every "it was not committed" assertion is paired with proof that the
 * reproducer conditions were really present: the stub ran, the stranger's file
 * really was staged, and the cron's own snapshot really did reach the commit.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  STRANGER,
  advanceOrigin,
  git,
  makeSandbox,
  plantStranger,
  runScript,
  statusOf,
  tip,
} from '../setup/arenero-cron'

// ---------------------------------------------------------------------------
describe("cron pipelines · a stranger's staged work is not swept into the commit", () => {
  const cases: Array<{ script: string; ownFile: string; env?: Record<string, string> }> = [
    { script: 'scripts/scrape-ci-blocked.sh', ownFile: 'public/data/paro.json' },
    { script: 'scripts/auto-curate-promises-daily.sh', ownFile: 'public/data/promises.json' },
    {
      script: 'scripts/hallazgos-pipeline.sh',
      ownFile: 'public/data/finding-quote-provenance.json',
    },
    {
      script: 'scripts/press-lab-pipeline.sh',
      ownFile: 'public/data/press-claims-verified.json',
      env: { PRESS_LAB_NO_REMOTE: '1' },
    },
  ]

  for (const { script, ownFile, env } of cases) {
    it(`${script} commits only its own pathspec (the f182c61 reproducer)`, () => {
      const dir = makeSandbox()
      plantStranger(dir)
      const r = runScript(dir, script, { STUB_STAGE_STRANGER: STRANGER, ...env })

      // The reproducer conditions were REALLY present…
      expect(r.log, 'no step ran — the run measured nothing').toContain('[stub] ran ')
      expect(r.log, 'the stranger never got staged').toContain(`[stub] staged stranger ${STRANGER}`)
      // …and the cron really did produce and publish its own work.
      expect(r.committed, 'the cron made no commit at all').not.toEqual([])
      expect(r.committed).toContain(ownFile)

      // The point.
      expect(r.committed).not.toContain(STRANGER)
      // Left exactly as the stranger left it: staged, not committed, not reset.
      expect(r.stagedAfter).toContain(STRANGER)
    }, 120_000)
  }
})

// ---------------------------------------------------------------------------
describe("cron pipelines · the nothing-changed guard ignores a stranger's staged file", () => {
  const cases: Array<{ script: string; quiet: string; env?: Record<string, string> }> = [
    { script: 'scripts/scrape-ci-blocked.sh', quiet: 'no changes' },
    { script: 'scripts/auto-curate-promises-daily.sh', quiet: 'nothing to commit' },
    { script: 'scripts/hallazgos-pipeline.sh', quiet: 'nothing changed' },
    {
      script: 'scripts/press-lab-pipeline.sh',
      quiet: 'nothing changed',
      env: { PRESS_LAB_NO_REMOTE: '1' },
    },
  ]

  for (const { script, quiet, env } of cases) {
    it(`${script} makes no commit when only a stranger's file is staged`, () => {
      const dir = makeSandbox()
      plantStranger(dir)
      // STUB_NOOP: every step runs but writes nothing, so the ONLY thing in the
      // index is the stranger's file. The old `git diff --cached --quiet` read
      // that as "there is work to do" and committed it.
      const r = runScript(dir, script, { STUB_NOOP: '1', STUB_STAGE_STRANGER: STRANGER, ...env })

      expect(r.log, 'no step ran — the run measured nothing').toContain('[stub] ran ')
      expect(r.log).toContain(`[stub] staged stranger ${STRANGER}`)
      expect(r.stagedAfter, 'the stranger was never actually staged').toContain(STRANGER)

      expect(r.log).toContain(quiet)
      expect(r.committed).toEqual([])
    }, 120_000)
  }
})

// ---------------------------------------------------------------------------
describe('cron pipelines · branch guard', () => {
  const cases = [
    'scripts/scrape-ci-blocked.sh',
    'scripts/auto-curate-promises-daily.sh',
    'scripts/hallazgos-pipeline.sh',
    'scripts/press-lab-pipeline.sh',
  ]

  for (const script of cases) {
    it(`${script} refuses on a feature branch, before doing any work`, () => {
      const dir = makeSandbox({ branch: 'fix/some-feature' })
      const originBefore = execFileSync('git', ['rev-parse', 'main'], {
        cwd: `${dir}.origin.git`,
        encoding: 'utf8',
      }).trim()
      const r = runScript(dir, script)

      // Says so, naming the branch it found and the one it wanted.
      expect(r.log).toMatch(/OMITIDO — HEAD está en 'fix\/some-feature', no en 'main'/)
      expect(r.log).toContain('CRON_GIT_ALLOW_BRANCH=1')
      // A skipped cron run is not a failure.
      expect(r.status).toBe(0)
      // Refused BEFORE the expensive part: no step ran, nothing was committed,
      // nothing reached the remote.
      expect(r.log).not.toContain('[stub] ran ')
      expect(r.committed).toEqual([])
      expect(r.originHead).toBe(originBefore)
    }, 60_000)
  }

  it('hallazgos-pipeline.sh refuses before it even takes the run lock', () => {
    // The guard sits above the lock, so a refused run cannot leave a lock
    // behind for the next one to trip over — and proves the exit is early.
    const dir = makeSandbox({ branch: 'fix/some-feature' })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')
    expect(r.log).toContain('OMITIDO')
    expect(existsSync(join(dir, 'scripts/.hallazgos-pipeline.lock'))).toBe(false)
  }, 60_000)

  it('a detached HEAD is refused too', () => {
    const dir = makeSandbox()
    git(dir, 'checkout', '-q', '--detach')
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')
    expect(r.log).toContain('HEAD desacoplado')
    expect(r.log).toContain('OMITIDO')
    expect(r.status).toBe(0)
    expect(r.log).not.toContain('[stub] ran ')
  }, 60_000)

  it('CRON_GIT_ALLOW_BRANCH=1 is a real override — the run proceeds and commits', () => {
    const dir = makeSandbox({ branch: 'fix/some-feature' })
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', { CRON_GIT_ALLOW_BRANCH: '1' })
    expect(r.log).toContain('CRON_GIT_ALLOW_BRANCH está activo')
    expect(r.log).not.toContain('OMITIDO')
    // It really ran: seven adapters plus the citation probe, and a commit.
    expect(r.log).toContain('[stub] ran scrape:paro')
    expect(r.log).toContain('[stub] ran check:citations')
    expect(r.committed).toContain('public/data/paro.json')
    expect(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toBe('fix/some-feature')
  }, 60_000)

  it('PRESS_LAB_NO_REMOTE still rehearses on a feature branch, and stays off the network', () => {
    // The rehearsal switch skips BOTH remote touchpoints, so there is nothing
    // for the branch guard to protect — it composes instead of vetoing.
    const dir = makeSandbox({ branch: 'fix/some-feature' })
    const originBefore = execFileSync('git', ['rev-parse', 'main'], {
      cwd: `${dir}.origin.git`,
      encoding: 'utf8',
    }).trim()
    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', { PRESS_LAB_NO_REMOTE: '1' })

    expect(r.log).toMatch(/HEAD está en 'fix\/some-feature'.*este run no toca el remoto/)
    expect(r.log).not.toContain('OMITIDO')
    // The whole chain really ran and committed, on the feature branch.
    expect(r.log).toContain('[stub] ran extract-press-claims')
    expect(r.log).toContain('7 ok · 0 fallidos · 0 omitidos')
    expect(r.committed).toContain('public/data/press-claims-verified.json')
    expect(r.log).toContain('se omite el git pull inicial')
    expect(r.log).toContain('ensayo local: no se hace push')
    expect(r.originHead).toBe(originBefore)
  }, 120_000)
})

// ---------------------------------------------------------------------------
// The guard passed at 10:45 and the commit landed at 10:52 on a branch that did
// not exist at 10:45. The guard must record what it approved and the commit
// must re-check it.
describe('cron pipelines · the commit lands on the branch the guard approved, or nowhere', () => {
  const cases: Array<{ script: string; ownFile: string; env?: Record<string, string> }> = [
    { script: 'scripts/scrape-ci-blocked.sh', ownFile: 'public/data/paro.json' },
    { script: 'scripts/auto-curate-promises-daily.sh', ownFile: 'public/data/promises.json' },
    {
      script: 'scripts/hallazgos-pipeline.sh',
      ownFile: 'public/data/finding-quote-provenance.json',
    },
    {
      script: 'scripts/press-lab-pipeline.sh',
      ownFile: 'public/data/press-claims-verified.json',
      env: { PRESS_LAB_NO_REMOTE: '1' },
    },
  ]

  for (const { script, ownFile, env } of cases) {
    it(`${script} refuses to commit when HEAD moves mid-run (the 30277ab reproducer)`, () => {
      const dir = makeSandbox()
      const base = tip(dir, 'main')
      const r = runScript(dir, script, { STUB_SWITCH_BRANCH: 'fix/mid-run', ...env })

      // The reproducer conditions were REALLY present: the run did its work,
      // and HEAD really moved under it.
      expect(r.log, 'no step ran — the run measured nothing').toContain('[stub] ran ')
      expect(r.log).toContain('[stub] switched HEAD to fix/mid-run')
      expect(r.branchAfter, 'the mid-run switch did not stick').toBe('fix/mid-run')

      // The point: no commit, on EITHER branch.
      expect(tip(dir, 'fix/mid-run'), 'it committed onto the new branch').toBe(base)
      expect(tip(dir, 'main'), 'it committed onto main after HEAD had left it').toBe(base)
      expect(r.committed).toEqual([])

      // Loud, naming the branch it approved and the one it found…
      expect(r.log).toContain('ABORTADO')
      expect(r.log).toMatch(/rama aprobada al empezar: 'main'/)
      expect(r.log).toMatch(/rama ahora mismo: +'fix\/mid-run'/)
      // …non-zero, so a cron log the operator greps for failures shows it…
      expect(r.status).not.toBe(0)
      // …and refusing is not discarding: the run's output is still in the
      // working tree, and the refusal names it so the operator can publish it.
      expect(statusOf(dir, ownFile), `${ownFile} was not left in the working tree`).not.toBe('')
      expect(r.log).toContain('sigue en el working tree')
      expect(r.log).toContain(ownFile)
    }, 120_000)
  }

  it('the normal path still commits — same branch throughout, no refusal', () => {
    // Positive control. A guard that never lets anything through is not a fix.
    const dir = makeSandbox()
    const base = tip(dir, 'main')
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    expect(r.log).not.toContain('ABORTADO')
    expect(r.branchAfter).toBe('main')
    expect(tip(dir, 'main'), 'nothing was committed').not.toBe(base)
    expect(r.committed).toContain('public/data/paro.json')
    expect(r.log).toContain('[ci-blocked] pushed')
    expect(r.status).toBe(0)
  }, 60_000)

  it('a round trip is refused too — the branch NAME is not the identity', () => {
    // Checked out, worked on, switched back: the name matches again on the way
    // out, so a name-only check waves it through. It must not — those two
    // checkouts rewrite every file that differs between the branches, which can
    // silently revert the very snapshots this run is about to publish.
    const dir = makeSandbox()
    const base = tip(dir, 'main')
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', {
      STUB_ROUNDTRIP_BRANCH: 'fix/excursion',
    })

    expect(r.log).toContain('[stub] round-tripped HEAD via fix/excursion back to main')
    expect(r.branchAfter, 'HEAD did not come back to main').toBe('main')
    expect(statusOf(dir, 'public/data/paro.json'), 'nothing was produced').not.toBe('')

    expect(r.log).toContain('ABORTADO')
    expect(r.log).toContain('Mismo NOMBRE de rama')
    expect(r.log).toMatch(/cambios de rama en el reflog: \d+ → \d+/)
    expect(tip(dir, 'main')).toBe(base)
    expect(r.committed).toEqual([])
    expect(r.status).not.toBe(0)
  }, 60_000)

  it('CRON_GIT_ALLOW_BRANCH=1 pins the branch it approved, not literally main', () => {
    // The override approves THIS branch, so leaving THIS branch is the breach.
    const dir = makeSandbox({ branch: 'fix/some-feature' })
    const base = tip(dir, 'main')
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', {
      CRON_GIT_ALLOW_BRANCH: '1',
      STUB_SWITCH_BRANCH: 'fix/another',
    })

    expect(r.log).toContain('CRON_GIT_ALLOW_BRANCH está activo')
    expect(r.log).toContain('[stub] switched HEAD to fix/another')
    expect(r.log).toContain('ABORTADO')
    expect(r.log).toMatch(/rama aprobada al empezar: 'fix\/some-feature'/)
    expect(r.log).toMatch(/rama ahora mismo: +'fix\/another'/)
    expect(tip(dir, 'fix/another')).toBe(base)
    expect(tip(dir, 'fix/some-feature')).toBe(base)
    expect(r.status).not.toBe(0)
  }, 60_000)

  it('the PRESS_LAB_NO_REMOTE rehearsal is identity-checked too', () => {
    // Nothing is pushed in a rehearsal, but committing onto a branch that
    // appeared under it is still wrong — and the checkout can still eat the
    // rehearsal's output.
    const dir = makeSandbox({ branch: 'fix/rehearsal' })
    const base = tip(dir, 'main')
    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', {
      PRESS_LAB_NO_REMOTE: '1',
      STUB_SWITCH_BRANCH: 'fix/mid-rehearsal',
    })

    expect(r.log).toMatch(/HEAD está en 'fix\/rehearsal'.*este run no toca el remoto/)
    expect(r.log).toContain('ABORTADO')
    expect(r.log).toMatch(/rama aprobada al empezar: 'fix\/rehearsal'/)
    expect(r.log).toMatch(/rama ahora mismo: +'fix\/mid-rehearsal'/)
    expect(tip(dir, 'fix/mid-rehearsal')).toBe(base)
    expect(tip(dir, 'fix/rehearsal')).toBe(base)
    expect(r.status).not.toBe(0)
  }, 120_000)
})

// ---------------------------------------------------------------------------
describe('cron pipelines · the opening pull races the guard as well', () => {
  it('press-lab-pipeline.sh will not pull --rebase onto a branch that appeared after the guard', () => {
    // The window in front of the pull is not theoretical: the lock, the .env
    // and a `claude -p` probe all sit between the guard and the pull. Here the
    // PROBE is the concurrent agent — it switches branch and exits 0, so
    // press-lab walks straight on into `git pull --rebase --autostash origin
    // main`, which on a feature branch rewrites that branch. It names the
    // checkout with `git -C`: since 2026-09-28 the probe runs claude from an
    // empty temp dir of its own (scripts/lib/claude-probe.sh), and an agent
    // next door acts on the checkout wherever the probe happens to be.
    const dir = makeSandbox()
    const probe = join(dir, 'switching-claude.sh')
    writeFileSync(probe, `#!/bin/bash\ngit -C "${dir}" checkout -q -b fix/pull-race\nexit 0\n`)
    chmodSync(probe, 0o755)
    advanceOrigin(dir)
    const base = tip(dir, 'main')

    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', {
      LLM_BACKEND: 'claude-code',
      CLAUDE_CODE_BIN: probe,
    })

    expect(r.branchAfter, 'the probe never switched branch').toBe('fix/pull-race')
    expect(r.log).toContain("ABORTADO antes de 'git pull inicial'")
    expect(r.log).toMatch(/rama aprobada al empezar: 'main'/)
    expect(r.log).toMatch(/rama ahora mismo: +'fix\/pull-race'/)
    // Refused BEFORE the pull: the feature branch was not rebased onto the
    // commit only origin has, local main is untouched, and no step ran.
    expect(tip(dir, 'fix/pull-race'), 'the pull rebased the feature branch').toBe(base)
    expect(tip(dir, 'main')).toBe(base)
    expect(r.log).not.toContain('[stub] ran ')
    expect(r.status).not.toBe(0)
  }, 120_000)
})

// ---------------------------------------------------------------------------
describe('cron pipelines · tras el rebase se vuelve a derivar', () => {
  // El `pull --rebase` de estas tuberías trae el trabajo de OTRO cron, y ese
  // trabajo puede haber movido la entrada de un nodo derivado. Si nadie rederiva
  // después, lo que se publica incumple `tests/data-graph-frescura.test.ts` — el
  // mismo agujero que la PR #46 cerró para el commit normal y dejó abierto aquí.
  // Medido el 16-09-2026: `94359907` rebaseó sobre la instantánea de quejas y
  // publicó dos nodos rancios.
  //
  // Se observa por el LOG, no por el `[stub] ran refresh`: desde la PR #46 la
  // llamada a refresh va dentro de `cron_rutas_rederivadas`, que captura su
  // stdout, así que la marca del stub ya no llega al log del cron.
  it('press-lab-pipeline.sh rederiva DESPUÉS del pull de reintento', () => {
    const dir = makeSandbox()
    // El pull de apertura absorbería un origin adelantado antes de empezar, así
    // que el otro cron publica a mitad de la pasada: eso es lo que rechaza el
    // push y dispara el reintento.
    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', {
      STUB_ADVANCE_ORIGIN_ON: 'audit-press-links',
    })

    // Las condiciones estaban de verdad: corrió, comiteó y le rechazaron el push.
    expect(r.log, 'no step ran — the run measured nothing').toContain('[stub] ran ')
    expect(r.log, 'el push no se rechazó: no hay reintento que medir').toContain(
      'push rejected — pull-rebase + retry',
    )

    // Se ancla en la línea que el guion SÍ escribe: `cron_git_pull_rebase` no
    // registra nada cuando el pull sale bien, sólo cuando aborta.
    const iPull = r.log.lastIndexOf('push rejected — pull-rebase + retry')
    // El arenero sólo recoge stdout —`execFileSync` devuelve eso—, y el resumen
    // que `cron_rutas_rederivadas` escribe va por stderr para no ensuciar el
    // valor que quien la llama captura. Así que aquí se ancla en la línea que el
    // guion escribe él mismo: quitar el bloque del reintento la quita.
    const iRederiva = r.log.lastIndexOf('rederivado tras el rebase')
    expect(iPull, 'no consta el reintento').toBeGreaterThan(-1)
    expect(
      iRederiva,
      'no dice si rederivó tras el rebase: publica lo que traiga el rebase sin comprobarlo',
    ).toBeGreaterThan(iPull)
  }, 120_000)

  it('y toda tubería que rebasa antes de publicar lo dice en su cuerpo', () => {
    // La lista sale de los propios guiones, no de aquí: una tubería nueva que
    // rebase y no rederive queda cubierta sola.
    const dir = join(__dirname, '../../scripts')
    const sinComentarios = (s: string) => s.replace(/^\s*#.*$/gm, '')
    const tuberias = readdirSync(dir)
      .filter((f) => f.endsWith('.sh'))
      .map((f) => ({ f, cuerpo: sinComentarios(readFileSync(join(dir, f), 'utf8')) }))
      .filter(
        ({ cuerpo }) =>
          cuerpo.includes('cron_git_pull_rebase') &&
          /git push|cron_git_push_con_reintento/.test(cuerpo),
      )
    expect(tuberias.length, 'no ha leído ninguna tubería que rebase y publique').toBeGreaterThan(1)
    expect(
      tuberias.map(({ f }) => f),
      'una tubería que publica por la función común se ha caído de esta guarda',
    ).toEqual(expect.arrayContaining(['scrape-ci-blocked.sh', 'auto-curate-promises-daily.sh']))
    for (const { f, cuerpo } of tuberias) {
      const iPull = cuerpo.lastIndexOf('cron_git_pull_rebase')
      const iRederiva = cuerpo.lastIndexOf('cron_rutas_rederivadas')
      expect(
        iRederiva > iPull,
        `${f} hace su último pull --rebase y publica sin volver a derivar: lo que traiga ` +
          `ese rebase se publica sin comprobar si deja un derivado rancio`,
      ).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------
describe('scrape-ci-blocked.sh · a failed publish is no longer silent', () => {
  it('does not claim "pushed" when the pull before the push fails', () => {
    // Was `git pull --rebase … && git push …`: a failed pull skipped the push,
    // the script still echoed "pushed", and it exited on the ADAPTER count.
    //
    // El remoto se rompe A MITAD (tras el primer adaptador), no de salida:
    // desde que el script abre con un pull inicial, un remoto roto desde el
    // principio ya no llega hasta aquí. Y romperlo por el camino es además el
    // caso de verdad — alguien publica mientras los adaptadores trabajan.
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', {
      STUB_BREAK_REMOTE: 'scrape:paro',
    })

    expect(r.log).toContain('[stub] ran scrape:paro') // it really did the work
    expect(r.committed).toContain('public/data/paro.json') // and committed it locally
    expect(r.log).toMatch(/ERROR: git pull --rebase falló/)
    expect(r.log).not.toContain('[ci-blocked] pushed')
    expect(r.status).toBe(1)
  }, 60_000)

  it('se planta en el pull INICIAL sin raspar nada', () => {
    // El 2026-08-29 este cron raspó once instantáneas, las comiteó y SÓLO
    // ENTONCES pulló, chocando con la nocturna en nueve ficheros. Pullar
    // primero hace ese choque imposible; y cuando el remoto no está, se para
    // aquí, que es donde no hay nada que perder.
    const dir = makeSandbox({ brokenRemote: true })
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    expect(r.log).toMatch(/ERROR: el pull inicial falló/)
    expect(r.log, 'no debe raspar nada si no ha podido ponerse al día').not.toContain(
      '[stub] ran scrape:paro',
    )
    expect(r.committed).toEqual([])
    expect(r.log).not.toContain('[ci-blocked] pushed')
    expect(r.status).toBe(1)
  }, 60_000)

  it('an adapter failure stays non-fatal and still publishes the rest', () => {
    // The deliberate resilience the `|| true` was protecting must survive: one
    // upstream adapter down must not withhold the other six.
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', { STUB_FAIL: 'scrape:obras' })

    expect(r.log).toContain('[ci-blocked] FAILED: scrape:obras')
    expect(r.committed).toContain('public/data/paro.json')
    expect(r.log).toContain('[ci-blocked] pushed')
    expect(r.status).toBe(1) // exit = number of failed adapters, as before
  }, 60_000)
})

/** Alias local: `git` ya es el ayudante del arnés de arriba. */
const gitCmd = git

// ---------------------------------------------------------------------------
// El otro desenlace del mismo pull: el rebase entra y lo que choca es el
// AUTOSTASH al volver.
//
// `_cron_git_desatascar_rebase` abre con `_cron_git_rebase_en_curso || return 0`,
// así que sólo desatasca cuando queda un directorio rebase-merge/rebase-apply.
// Pero `git pull --rebase --autostash` tiene un segundo modo de fallo con la
// MISMA consecuencia: el rebase avanza limpio (fast-forward, ningún directorio
// que mirar) y lo que conflictúa es la REAPLICACIÓN del alijo. Queda un índice
// con rutas sin fusionar y un alijo suelto — y con el índice así, `git pull` se
// niega en seco («Pulling is not possible because you have unmerged files»,
// código 128) en TODAS las pasadas siguientes.
//
// Pasó el 2026-09-07 a las 06:45. El pull se trajo main de un tirón y el alijo
// no volvió a entrar por public/data/queja-contract-relations.json. A partir de
// ahí murieron en su primer comando, sin escribir un solo manifiesto,
// auto-curate-promises (08:30), hallazgos (09:30) y press-lab (10:15) — dos
// días, hasta que lo dijo check:runs. Es exactamente la avería que el
// comentario de _cron_git_desatascar_rebase da por cerrada el 2026-08-29: se
// cerró una de las dos puertas, y el pull entra por las dos.
//
// La reparación no puede inventarse contenido. Restaurar la ruta desde HEAD es
// volver a lo ÚLTIMO PUBLICADO —nunca a algo que no estuviera ya en la
// historia— y el alijo se queda en la pila con el otro lado dentro. Por eso
// aquí se comprueba tanto que el árbol queda utilizable como que el alijo NO se
// tira.
describe('cron pipelines · un autostash que no vuelve no puede encallar la flota', () => {
  const RELACIONES = 'public/data/queja-contract-relations.json'

  /**
   * Deja el árbol y origin peleados por la MISMA ruta, que es lo único que hace
   * conflictuar la reaplicación del alijo: origin/main la mueve, el árbol la
   * tiene sucia con otro contenido, y el alijo vuelve encima del cambio.
   */
  function encallarAutostash(dir: string): void {
    writeFileSync(join(dir, RELACIONES), '{"links":[],"stats":{"tierA":0}}\n')
    gitCmd(dir, 'add', '--', RELACIONES)
    gitCmd(dir, 'commit', '-qm', 'base: relaciones')
    gitCmd(dir, 'push', '-q', 'origin', 'main')
    // origin se adelanta tocando ESA ruta…
    writeFileSync(join(dir, RELACIONES), '{"links":[{"id":"upstream"}],"stats":{"tierA":9}}\n')
    gitCmd(dir, 'add', '--', RELACIONES)
    gitCmd(dir, 'commit', '-qm', 'upstream: relaciones movidas')
    gitCmd(dir, 'push', '-q', 'origin', 'main')
    gitCmd(dir, 'reset', '-q', '--hard', 'HEAD~1')
    // …y el árbol local la tiene sucia con un tercer contenido.
    writeFileSync(join(dir, RELACIONES), '{"links":[{"id":"local"}],"stats":{"tierA":4}}\n')
  }

  /** Rutas sin fusionar en el índice — lo que atranca el `git pull` siguiente. */
  function sinFusionar(dir: string): string[] {
    return gitCmd(dir, 'diff', '--name-only', '--diff-filter=U')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
  }

  /** Código de salida de un pull con autostash, 0 si pasa. */
  function pull(dir: string): number {
    try {
      gitCmd(dir, 'pull', '--rebase', '--autostash', 'origin', 'main')
      return 0
    } catch (err) {
      return (err as { status?: number }).status ?? -1
    }
  }

  // Comprobar que algo NO rompe sale gratis si ese algo no llega a pasar: esta
  // prueba es la que sostiene a las otras cinco.
  it('el pull SALE CERO y aun así deja el índice sin fusionar — control', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    // Lo que hace que esto se colara: git no llama fallo a esto. Dice
    // «Applying autostash resulted in conflicts» por pantalla y devuelve 0.
    // Una guarda colgada de `rc -ne 0` no se ejecuta jamás por aquí.
    expect(
      pull(dir),
      'el pull con el autostash conflictuado ya no sale 0: el reproductor no reproduce',
    ).toBe(0)
    expect(sinFusionar(dir), 'el reproductor no dejó rutas sin fusionar').toContain(RELACIONES)
    // …y ES una avería: el pull siguiente muere con el 128 que vio launchd.
    expect(pull(dir), 'un índice sin fusionar tendría que atrancar el pull siguiente').toBe(128)
  }, 60_000)

  it('deja el árbol utilizable para la pasada siguiente en vez de encallarlo', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    runScript(dir, 'scripts/auto-curate-promises-daily.sh')
    expect(
      sinFusionar(dir),
      'el índice quedó con rutas sin fusionar: mañana el pull vuelve a morir con 128',
    ).toEqual([])
  }, 120_000)

  it('la pasada siguiente vuelve a poder hacer pull — la prueba de que se desencalló', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    runScript(dir, 'scripts/auto-curate-promises-daily.sh')
    expect(pull(dir), 'el pull de la pasada siguiente sigue atrancado').toBe(0)
  }, 120_000)

  it('no descarta el alijo: el otro lado sigue recuperable', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    runScript(dir, 'scripts/auto-curate-promises-daily.sh')
    expect(
      gitCmd(dir, 'stash', 'list').trim(),
      'el alijo se tiró a la basura con el trabajo local dentro',
    ).not.toBe('')
  }, 120_000)

  it('ninguna ruta de public/ queda con marcas de conflicto dentro', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    runScript(dir, 'scripts/auto-curate-promises-daily.sh')
    const texto = readFileSync(join(dir, RELACIONES), 'utf8')
    expect(texto, 'quedó un fichero publicable con marcas de conflicto dentro').not.toMatch(
      /^<{7} |^>{7} /m,
    )
    expect(() => JSON.parse(texto), 'el fichero publicable dejó de ser JSON válido').not.toThrow()
  }, 120_000)

  it('lo dice en el log, con la ruta, en vez de callárselo', () => {
    const dir = makeSandbox()
    encallarAutostash(dir)
    const r = runScript(dir, 'scripts/auto-curate-promises-daily.sh')
    expect(r.log, 'se desencalló en silencio: nadie se entera de que hubo trabajo local').toMatch(
      /queja-contract-relations\.json/,
    )
  }, 120_000)
})

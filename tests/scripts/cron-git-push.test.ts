/**
 * Las tuberías desatendidas al publicar: un push rechazado, un `.git/index.lock`
 * ajeno y un choque con lo que otro cron dejó en origin.
 *
 * Mismo arenero que `cron-git-safety.test.ts`, cuya cabecera cuenta por qué se
 * conduce el guion de verdad; por qué son cuatro ficheros, en
 * `tests/setup/arenero-cron.ts`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CURATED } from '../../.claude/hooks/curated-paths.mjs'
import { pullsDelLog } from '../../scripts/check-cron'
import { rutasDerivadas } from '../../scripts/refresh'
import { LATIDO_DEL_PORTATIL } from '../../src/scraper/ops-alarm'
import {
  REPO,
  git,
  makeSandbox,
  runScript,
  sandboxes,
  tip,
  type RunResult,
} from '../setup/arenero-cron'

// ---------------------------------------------------------------------------
// El 2026-10-27 `scrape-ci-blocked` pulló a las 07:27:26, la PR #444 se fusionó a
// las 07:28:13 y la revisión pre-push tardó 187 s: el push salió rechazado y, sin
// reintento, el commit se quedó en local. La nocturna reescribió esos ficheros,
// cada rebase posterior chocó en nueve, y los agentes pasaron cinco días parados
// con `main` 285 commits por detrás. Al arreglarlo volvió a pasar: la PR #513
// entró en la misma ventana el 2026-11-01.
describe('cron pipelines · un push rechazado se reintenta una vez', () => {
  const FUSION = '[stub] otra sesión fusionó durante el pre-push'

  /**
   * Una fusión entra en origin durante la revisión pre-push, que es donde
   * ocurrió de verdad. `STUB_ADVANCE_ORIGIN_ON: 'refresh'` no serviría: se
   * dispara en cada refresh, también en el del reintento, y lo rechazaría por un
   * motivo que no es el incidente. El guion invoca este fichero con `sh`, una
   * vez y sólo antes del primer push.
   */
  function fusionDuranteElPrePush(dir: string, ruta = 'public/data/press.json'): void {
    mkdirSync(join(dir, '.husky'), { recursive: true })
    writeFileSync(
      join(dir, '.husky/pre-push'),
      `#!/bin/sh
_tmp="$(mktemp -d)"
git clone -q "$(git remote get-url origin)" "$_tmp" 2>/dev/null
( cd "$_tmp" && printf '{"items":[{"id":"fusionado"}]}\\n' > ${ruta} && git add -- ${ruta} && git -c user.email=otra@sesion -c user.name=otra commit -qm 'otra sesión: fusiona' && git push -q origin HEAD:main ) >/dev/null 2>&1
rm -rf "$_tmp"
echo "${FUSION}"
`,
    )
  }

  it('scrape-ci-blocked.sh publica aunque una fusión entre durante su revisión pre-push', () => {
    const dir = makeSandbox()
    fusionDuranteElPrePush(dir)

    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    // Las condiciones estaban de verdad: entró la fusión y rechazaron el push.
    expect(r.log, 'la fusión no entró: no hay rechazo que medir').toContain(FUSION)
    expect(r.log, 'no dice que le rechazaron el push').toContain('push rechazado')

    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('[ci-blocked] pushed')
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(r.originHead, 'main local y origin no coinciden: el push no salió').toBe(r.head)
    // Publicó SU trabajo, encima de la fusión y sin pisarla.
    expect(enOrigen(dir, 'show', 'main:public/data/paro.json')).toContain('run-scrape:paro')
    expect(enOrigen(dir, 'show', 'main:public/data/press.json')).toContain('fusionado')
    // Lo que trae el rebase puede mover la entrada de un derivado.
    expect(
      r.log.lastIndexOf('rederivado tras el rebase'),
      'publica lo que traiga el rebase sin rederivar',
    ).toBeGreaterThan(r.log.lastIndexOf('push rechazado'))
  }, 120_000)

  it('auto-curate-promises-daily.sh publica aunque otro le gane el push', () => {
    const dir = makeSandbox()

    const r = runScript(dir, 'scripts/auto-curate-promises-daily.sh', {
      STUB_ADVANCE_ORIGIN_ON: 'auto-curate-promises',
    })

    expect(r.log, 'no publicó nadie: no hay rechazo que medir').toContain(
      '[stub] otro cron publicó en origin durante auto-curate-promises',
    )
    expect(r.log, 'no dice que le rechazaron el push').toContain('push rechazado')

    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('pushed auto-published promises')
    expect(r.originHead, 'main local y origin no coinciden: el push no salió').toBe(r.head)
    expect(enOrigen(dir, 'show', 'main:public/data/promises.json')).toContain(
      'run-auto-curate-promises',
    )
  }, 120_000)

  it('auto-curate-promises-daily.sh insiste mientras queden intentos', () => {
    const dir = makeSandbox()
    // Mueve main en cada refresh: rechaza el primer push y también el reintento.
    const r = runScript(dir, 'scripts/auto-curate-promises-daily.sh', {
      STUB_ADVANCE_ORIGIN_ON: 'refresh',
      STUB_ADVANCE_ORIGIN_VECES: '2',
    })

    expect(r.log.match(/push rechazado \(intento/g), r.log).toHaveLength(2)
    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('pushed auto-published promises')
    expect(r.originHead, 'main local y origin no coinciden: el push no salió').toBe(r.head)
  }, 120_000)

  it('si el reintento choca en lo que no se repone solo, aborta limpio, no dice que publicó y deja la marca para check:cron', () => {
    const dir = makeSandbox()
    // Un curado sin publicar, y la fusión toca ese mismo fichero: es el choque que
    // el reintento no puede resolver a ciegas. Con un fichero de los que esta
    // pasada raspa ya no sirve: ése se repone tomando origin.
    writeFileSync(join(dir, CURADO), sello('local'))
    git(dir, 'add', '--', CURADO)
    git(dir, 'commit', '-qm', SUBJECT_LOCAL)
    fusionDuranteElPrePush(dir, CURADO)

    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    expect(r.log, 'la fusión no entró: no hay rechazo que medir').toContain(FUSION)
    expect(r.status, 'dio por buena una publicación que no salió').toBe(1)
    expect(r.log).not.toContain('[ci-blocked] pushed')
    expect(r.log).toContain('[ci-blocked] ERROR')
    // El árbol queda utilizable y el trabajo sigue en local, sin perderse.
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(existsSync(join(dir, '.git/rebase-merge')), 'quedó un rebase abierto').toBe(false)
    expect(git(dir, 'show', 'HEAD:public/data/paro.json')).toContain('run-scrape:paro')
    expect(r.originHead).not.toBe(r.head)
    // Pull inicial, pull previo al push y el del reintento, que es el que falla.
    expect(
      pullsDelLog(r.log, 'ci').map((e) => e.ok),
      'el reintento no se intentó, o no dejó su marca',
    ).toEqual([true, true, false])
  }, 120_000)
})

// ---------------------------------------------------------------------------
describe('cron pipelines · un .git/index.lock ajeno no puede tragarse el commit', () => {
  // El 2026-08-14 press-lab completó sus siete pasos —«7 ok · 0 fallidos»— y al
  // ir a comitear:
  //
  //   fatal: No se puede crear '.git/index.lock': File exists.
  //   ERROR: el commit falló (rc=128) sobre: … public/data/press-link-rot.json
  //
  // El otro proceso git era yo, comiteando a la vez. Ocho de los nueve ficheros
  // no habían cambiado; press-link-rot.json sí —lleva marca de tiempo— y se
  // quedó sucio en el árbol, con el trabajo de la pasada sin publicar.
  //
  // No fue la primera: el 2026-08-11 pasó lo mismo (rc=1). Y el push, tres
  // líneas más abajo en el mismo script, LLEVA reintento con pull-rebase desde
  // que se descubrió que compite con el cron de quejas cada minuto. Es la misma
  // carrera y sólo estaba resuelta la mitad.

  it('reintenta y acaba comiteando cuando el lock se suelta', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', {
      PRESS_LAB_NO_REMOTE: '1',
      STUB_HOLD_LOCK_ON: 'audit-press-links',
      STUB_HOLD_LOCK_SECS: '4',
      CRON_GIT_LOCK_ESPERA: '2',
    })

    // Las condiciones del reproductor estaban REALMENTE puestas. Sin esto, un
    // verde significaría «el lock nunca se tomó», que es el falso limpio de
    // siempre.
    expect(r.log, 'ningún paso corrió').toContain('[stub] ran ')
    expect(r.log, 'el lock nunca se llegó a tomar').toContain('tomó .git/index.lock')
    expect(r.log, 'no hubo reintento: o no chocó, o se rindió a la primera').toMatch(
      /index\.lock tomado por otro proceso — reintento/,
    )

    // Y el trabajo se publicó igualmente.
    expect(r.committed, 'la pasada no llegó a comitear').not.toEqual([])
    expect(r.committed).toContain('public/data/press-link-rot.json')
  }, 120_000)

  it('si el lock no se suelta, lo dice y deja el trabajo en el árbol', () => {
    // Reintentar no puede convertirse en esperar para siempre: un index.lock
    // huérfano de un git que murió no se suelta nunca, y un cron colgado toda
    // la noche es peor que uno que falla a las nueve de la mañana. Se agotan
    // los intentos, se dice en voz alta, y lo generado NO se descarta.
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/press-lab-pipeline.sh', {
      PRESS_LAB_NO_REMOTE: '1',
      STUB_HOLD_LOCK_ON: 'audit-press-links',
      STUB_HOLD_LOCK_SECS: '600',
      CRON_GIT_LOCK_REINTENTOS: '2',
      CRON_GIT_LOCK_ESPERA: '1',
    })

    expect(r.log, 'el lock nunca se llegó a tomar').toContain('tomó .git/index.lock')
    expect(r.log, 'ni siquiera lo intentó').toMatch(/index\.lock tomado por otro proceso/)
    expect(r.log, 'se rindió sin decir que se rendía').toMatch(/seguía tomado tras \d+ intento/)
    expect(r.committed, 'comiteó con el índice bloqueado, lo cual es imposible').toEqual([])
    // Lo que la pasada generó sigue donde estaba: el árbol de trabajo.
    const sucio = git(dir, 'status', '--porcelain', '--', 'public/data')
    expect(sucio, 'la pasada perdió su trabajo además de no publicarlo').toContain(
      'press-link-rot.json',
    )
  }, 120_000)
})

// ---------------------------------------------------------------------------
// El reintento que no podía salir nunca.
//
// El 2026-10-22 el agente de hallazgos comiteó 862c98a4 en local y su push
// chocó con la nocturna de CI, que había reescrito los MISMOS derivados
// (press-trust, press-triangulation, press-coverage-gaps, plenos-agendas,
// finding-quote-provenance): diferencias sólo de sello, `generatedAt` y
// `builtFrom`. `_cron_git_desatascar_rebase` abortó limpio y escribió «el
// próximo run lo reintenta» — y el próximo run chocó exactamente igual, y el
// siguiente, en los cuatro agentes, tres días, hasta que alguien lo resolvió a
// mano el 25 tomando origin y corriendo `npm run refresh`. Nada avisó.
//
// Abortar estaba bien para lo que se diseñó (dejar el árbol utilizable); lo que
// faltaba es que un choque entre dos escritores del MISMO DERIVADO tiene una
// resolución mecánica, y es la que se hizo a mano: el lado de origin y volver a
// derivar. Cualquier otra ruta en conflicto sigue abortando como siempre.
const CURADO = 'public/data/promises.json'
const SUBJECT_LOCAL = 'cron local: sin publicar (862c98a4)'

const sello = (quien: string) =>
  `{\n  "generatedAt": "2026-10-22T05:00:00.000Z-${quien}",\n  "builtFrom": { "press.json": "${quien}" },\n  "items": []\n}\n`

/** La nocturna reescribe estas rutas en origin, empujando desde un clon aparte. */
function publicarEnOrigen(dir: string, rutas: string[]): void {
  const otro = mkdtempSync(join(tmpdir(), 'cron-git-nocturna-'))
  sandboxes.push(otro)
  execFileSync('git', ['clone', '-q', `${dir}.origin.git`, otro])
  for (const r of rutas) writeFileSync(join(otro, r), sello('origin'))
  execFileSync('git', ['add', '--', ...rutas], { cwd: otro })
  execFileSync(
    'git',
    ['-c', 'user.email=ci@x', '-c', 'user.name=ci', 'commit', '-qm', 'nocturna: sellos'],
    { cwd: otro },
  )
  execFileSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: otro })
}

/**
 * Dos escritores reescriben las mismas rutas: un commit local que nunca llegó
 * a publicarse y uno de origin (la nocturna). El local lleva además un fichero
 * propio que no choca con nada, que es el trabajo que se perdía.
 */
function chocarConOrigen(dir: string, rutas: string[]): void {
  publicarEnOrigen(dir, rutas)
  for (const r of rutas) writeFileSync(join(dir, r), sello('local'))
  writeFileSync(join(dir, 'public/data/paro.json'), '{"items":[{"id":"trabajo-local"}]}\n')
  git(dir, 'add', '--', ...rutas, 'public/data/paro.json')
  git(dir, 'commit', '-qm', SUBJECT_LOCAL)
}

/**
 * Las rutas que chocarían al fusionar main con origin/main, medidas por git
 * ANTES del run y sin tocar el árbol. Es la prueba de que el reproductor
 * reproduce: sin conflicto, «el run publicó» no demuestra nada.
 */
function conflictosPrevistos(dir: string): string[] {
  git(dir, 'fetch', '-q', 'origin')
  try {
    git(dir, 'merge-tree', '--write-tree', '--name-only', 'main', 'origin/main')
    return []
  } catch (err) {
    const out = (err as { stdout?: string }).stdout ?? ''
    // Primera línea: el árbol; luego las rutas en conflicto hasta la línea vacía.
    const [, ...resto] = out.split('\n')
    const fin = resto.indexOf('')
    return (fin < 0 ? resto : resto.slice(0, fin)).map((s) => s.trim()).filter(Boolean)
  }
}

function enOrigen(dir: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: `${dir}.origin.git`, encoding: 'utf8' })
}

describe('cron pipelines · un choque de sellos en un derivado no encalla la flota', () => {
  const DERIVADO = 'public/data/press-trust.json'

  it('el arenero conoce los derivados por el grafo, y el del incidente está entre ellos — control', () => {
    expect(rutasDerivadas()).toContain(DERIVADO)
    expect(rutasDerivadas(), 'un curado no puede tomarse de origin a ciegas').not.toContain(CURADO)
  })

  it('un commit local y uno de origin que reescriben el sello del mismo derivado: la pasada siguiente publica', () => {
    const dir = makeSandbox()
    chocarConOrigen(dir, [DERIVADO])
    expect(conflictosPrevistos(dir), 'el reproductor no choca: no mide nada').toEqual([DERIVADO])

    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh', { STUB_REFRESH_RESTAMP: DERIVADO })

    expect(r.status, r.log).toBe(0)
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(r.log).toMatch(/press-trust\.json/)
    // Publicado: origin tiene el commit que llevaba tres días esperando…
    expect(
      enOrigen(dir, 'log', '--format=%s', 'main'),
      'el commit local no llegó a origin',
    ).toContain(SUBJECT_LOCAL)
    expect(r.originHead, 'main local y origin no coinciden: el push no salió').toBe(r.head)
    // …con su trabajo propio dentro…
    expect(enOrigen(dir, 'show', 'main:public/data/paro.json')).not.toContain('baseline')
    // …y el derivado vuelto a derivar, no el sello de ninguno de los dos.
    const sha = enOrigen(
      dir,
      'log',
      '--format=%H',
      `--grep=${SUBJECT_LOCAL}`,
      '--fixed-strings',
      'main',
    )
      .trim()
      .split('\n')[0]
    const derivadoEnElCommit = enOrigen(dir, 'show', `${sha}:${DERIVADO}`)
    expect(derivadoEnElCommit, 'el derivado no se volvió a derivar durante el rebase').toContain(
      'rederivado',
    )
    expect(derivadoEnElCommit).not.toMatch(/^<{7} |^>{7} /m)
    // Y check:cron lo lee como un pull bueno, que es lo que corta la racha.
    expect(pullsDelLog(r.log, 'ci').map((e) => e.ok)[0], 'el pull inicial no dejó su marca').toBe(
      true,
    )
  }, 120_000)

  it('un conflicto en un fichero curado sigue abortando — no se toma origin a ciegas', () => {
    const dir = makeSandbox()
    chocarConOrigen(dir, [CURADO])
    expect(conflictosPrevistos(dir), 'el reproductor no choca: no mide nada').toEqual([CURADO])
    const localAntes = tip(dir, 'main')

    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    expect(r.status, 'el pull inicial chocó y el run siguió').toBe(1)
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(tip(dir, 'main'), 'el commit local se reescribió o se perdió').toBe(localAntes)
    expect(enOrigen(dir, 'log', '--format=%s', 'main')).not.toContain(SUBJECT_LOCAL)
    expect(git(dir, 'show', `HEAD:${CURADO}`)).toContain('local')
    // El reintento chocará igual: que check:cron pueda contarlo.
    expect(
      pullsDelLog(r.log, 'ci').map((e) => e.ok),
      'el pull fallido no dejó su marca',
    ).toEqual([false])
  }, 120_000)

  it('derivado y curado en el mismo choque: aborta entero, no resuelve la mitad', () => {
    const dir = makeSandbox()
    chocarConOrigen(dir, [DERIVADO, CURADO])
    expect(conflictosPrevistos(dir).sort()).toEqual([CURADO, DERIVADO].sort())
    const localAntes = tip(dir, 'main')

    const r = runScript(dir, 'scripts/scrape-ci-blocked.sh')

    expect(r.status).toBe(1)
    expect(r.branchAfter).toBe('main')
    expect(tip(dir, 'main')).toBe(localAntes)
    expect(
      git(dir, 'show', `HEAD:${DERIVADO}`),
      'resolvió el derivado y abandonó el resto',
    ).toContain('local')
  }, 120_000)
})

// ---------------------------------------------------------------------------
// Un push rechazado no puede atascar el cron.
//
// scrape-ci-blocked.sh comitea, rebasa, pasa la revisión lectora —unos tres
// minutos— y empujaba UNA vez. El 2026-10-27 main se movió dentro de esa
// ventana: push rechazado («fetch first»), «el próximo run reintenta» y salida.
// Era falso: esa misma mañana la nocturna reescribió los mismos JSON, y cada
// pull inicial chocó con 8c4c6f30 en agua.json, paro.json y compañía, abortó y
// no raspó nada, cinco días, hasta que el 01-11 una persona lo deshizo. Ese mismo
// día se repitió en vivo: #513 se fusionó durante la revisión.
//
// Medido en el log de aquella semana: cada ruta que chocó era un derivado o algo
// que este cron raspa, y agua.json paró al resolvedor las cinco mañanas. Las
// pruebas reproducen la secuencia entera con el guion de verdad, un origin de
// verdad y la revisión en su sitio. El arenero es lo que no puede medir: ni el
// SSH a GitHub, ni launchd, ni un adaptador real.
describe('scrape-ci-blocked.sh · un push rechazado se recupera solo', () => {
  const SCRIPT = 'scripts/scrape-ci-blocked.sh'
  const AGUA = 'public/data/agua.json'
  const ENTRADA = 'public/data/press.json'
  const DERIVADO = 'public/data/press-trust.json'
  const CHOQUE = [
    AGUA,
    'public/data/paro.json',
    'public/data/consell-cv.json',
    'public/data/sindic-expedientes.json',
    'public/data/transparency-docs.json',
    'public/data/plenos-agendas.json',
  ]
  // El rechazo se lee en el texto de git, y git habla el idioma del sistema.
  const EN_INGLES = { LC_ALL: 'C' }
  const sinComentarios = (s: string) => s.replace(/^\s*#.*$/gm, '')
  const rechazos = (log: string) => (log.match(/\(fetch first\)/g) ?? []).length
  const publicado = (dir: string) => enOrigen(dir, 'log', '--format=%s', 'main')

  /**
   * launchd escribe stdout y stderr en el mismo log, y el rechazo de git va por
   * stderr, que `runScript` sólo conserva cuando la pasada sale ≠0. Sin esto, una
   * pasada que se recupera no dejaría prueba de que la rechazaron.
   */
  function comoLaunchd(dir: string): string {
    const envoltorio = 'scripts/stub-launchd.sh'
    writeFileSync(
      join(dir, envoltorio),
      `#!/bin/bash\nexec 2>&1\nexec /bin/bash "${join(dir, SCRIPT)}"\n`,
    )
    return envoltorio
  }

  /** Una pasada a la que rechazan el push sin remedio, como la del 27-10. */
  function pasadaRechazada(dir: string): RunResult {
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      CRON_GIT_PUSH_INTENTOS: '1',
      STUB_ADVANCE_ORIGIN_ON: 'pre-push',
    })
    expect(rechazos(r.log), 'el push no se rechazó: no mide nada').toBe(1)
    expect(r.status, r.log).toBe(1)
    return r
  }

  /** El atasco entero: rechazado, y la nocturna reescribe los mismos JSON. */
  function atascar(dir: string): string {
    pasadaRechazada(dir)
    publicarEnOrigen(dir, CHOQUE)
    expect(conflictosPrevistos(dir).sort(), 'el reproductor no choca').toEqual([...CHOQUE].sort())
    return tip(dir, 'main')
  }

  it('main se mueve durante la revisión: rebasa, reintenta y publica', () => {
    const dir = makeSandbox()
    const r = runScript(dir, comoLaunchd(dir), { ...EN_INGLES, STUB_ADVANCE_ORIGIN_ON: 'pre-push' })

    // Las condiciones estaban de verdad: main se movió y git rechazó el push.
    expect(r.log).toContain('[stub] otro cron publicó en origin durante pre-push')
    expect(rechazos(r.log), 'el push no se rechazó: no hay reintento que medir').toBe(1)

    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('[ci-blocked] pushed')
    expect(r.originHead, 'main local y origin no coinciden: el push no salió').toBe(r.head)
    expect(publicado(dir), 'perdió el trabajo del otro').toContain('otro cron: publica')
    expect(publicado(dir), 'el commit de la pasada no llegó').toContain(LATIDO_DEL_PORTATIL)
    // Repetir la revisión reabriría los tres minutos en los que main se movió.
    expect(r.log.match(/\[stub\] ran pre-push/g)).toHaveLength(1)
  }, 120_000)

  it('rederiva antes de reintentar: lo publicado sale de la entrada que trajo el rebase', () => {
    const dir = makeSandbox()
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      STUB_ADVANCE_ORIGIN_ON: 'pre-push',
      STUB_REFRESH_DERIVA: `${ENTRADA}:${DERIVADO}`,
    })

    expect(rechazos(r.log), 'el push no se rechazó').toBe(1)
    expect(r.status, r.log).toBe(0)
    // Lo que tests/data-graph-frescura.test.ts mira en lo publicado: el derivado
    // que llegó a origin describe la entrada que hay a su lado en origin.
    const entrada = enOrigen(dir, 'rev-parse', `main:${ENTRADA}`).trim()
    expect(enOrigen(dir, 'show', `main:${DERIVADO}`), 'publicó un derivado rancio').toContain(
      entrada,
    )
  }, 120_000)

  it('main se mueve otra vez entre intentos: insiste mientras queden', () => {
    const dir = makeSandbox()
    // Una mudanza por cada refresh: la primera entra en el pull de antes de la
    // revisión, las otras dos rechazan un push cada una.
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      STUB_ADVANCE_ORIGIN_ON: 'refresh',
      STUB_ADVANCE_ORIGIN_VECES: '3',
    })

    expect(rechazos(r.log), r.log).toBe(2)
    expect(r.status, r.log).toBe(0)
    expect(r.originHead).toBe(r.head)
  }, 120_000)

  it('si main no para, agota los intentos, lo dice y deja el commit en local', () => {
    const dir = makeSandbox()
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      CRON_GIT_PUSH_INTENTOS: '3',
      STUB_ADVANCE_ORIGIN_ON: 'refresh',
      STUB_ADVANCE_ORIGIN_VECES: '99',
    })

    expect(rechazos(r.log), r.log).toBe(3)
    expect(r.status).toBe(1)
    expect(r.log).toMatch(/ERROR: .*3 intento/)
    expect(r.log).not.toContain('[ci-blocked] pushed')
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(git(dir, 'log', '--format=%s', 'main')).toContain(LATIDO_DEL_PORTATIL)
    expect(publicado(dir)).not.toContain(LATIDO_DEL_PORTATIL)
  }, 120_000)

  it('el incidente entero: rechazado, la nocturna pisa y la pasada siguiente raspa y publica', () => {
    const dir = makeSandbox()
    atascar(dir)

    const r = runScript(dir, SCRIPT, { ...EN_INGLES, STUB_STAMP: '2' })

    expect(r.log, 'se paró en el pull inicial sin raspar').toContain('[stub] ran scrape:agua-pares')
    expect(r.status, r.log).toBe(0)
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(r.originHead, 'main local y origin no coinciden').toBe(r.head)
    // Lo que corta la racha de check:cron.
    expect(pullsDelLog(r.log, 'ci')[0]?.ok).toBe(true)
    for (const ruta of CHOQUE) {
      expect(enOrigen(dir, 'show', `main:${ruta}`), `${ruta} no es de esta pasada`).toContain('-2"')
    }
  }, 180_000)

  it('si ese día su adaptador falla, se queda lo que origin publicó y no el lado viejo', () => {
    // Por esto gana origin. El re-raspado tapa cuál de los dos lados se tomó, así
    // que sólo un día sin re-raspado deja ver si se eligió el bueno.
    const dir = makeSandbox()
    atascar(dir)

    const r = runScript(dir, SCRIPT, { ...EN_INGLES, STUB_STAMP: '2', STUB_FAIL: 'scrape:agua' })

    expect(r.log, 'el fallo inyectado no se dio').toContain('[ci-blocked] FAILED: scrape:agua')
    expect(r.originHead, 'un adaptador caído no puede retener a los demás').toBe(r.head)
    expect(enOrigen(dir, 'show', `main:${AGUA}`)).toBe(sello('origin'))
  }, 180_000)

  it('la nocturna cae durante la revisión y pisa lo mismo: publica en la misma pasada', () => {
    const dir = makeSandbox()
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      STUB_ADVANCE_ORIGIN_ON: 'pre-push',
      STUB_ADVANCE_ORIGIN_RUTA: AGUA,
    })

    expect(rechazos(r.log), 'el push no se rechazó').toBe(1)
    expect(r.log, 'el reintento no chocó: no mide el resolvedor').toContain(
      `raspado en conflicto: ${AGUA}`,
    )
    expect(r.status, r.log).toBe(0)
    expect(r.originHead).toBe(r.head)
    expect(enOrigen(dir, 'show', `main:${AGUA}`)).toContain('otro-cron')
    expect(enOrigen(dir, 'show', 'main:public/data/paro.json')).toContain('run-scrape:paro')
  }, 120_000)

  it('el lado local de lo que toma de origin queda a mano, con su referencia en el log', () => {
    // Estas instantáneas no son todas idempotentes: agua.json y paro.json acumulan
    // filas de su propia pasada anterior, y SINAC sólo enseña los últimos boletines.
    const dir = makeSandbox()
    const sinPublicar = atascar(dir)

    const r = runScript(dir, SCRIPT, { ...EN_INGLES, STUB_STAMP: '2' })

    const ref = `refs/respaldo/cron/${sinPublicar}`
    expect(git(dir, 'show', `${ref}:${AGUA}`), 'el lado local se perdió').toContain(
      'run-scrape:agua-1',
    )
    expect(r.log, 'nadie sabrá dónde mirar').toContain(ref)
    expect(r.log, 'no nombra lo que tomó de origin').toContain(AGUA)
  }, 180_000)

  it('una mañana sin cambios publica lo que quedó pendiente', () => {
    // Salía por «no changes» antes de llegar al push, así que el reintento que
    // prometía el mensaje no ocurría aunque nada lo impidiera.
    const dir = makeSandbox()
    pasadaRechazada(dir)

    const r = runScript(dir, SCRIPT, { ...EN_INGLES, STUB_NOOP: '1' })

    expect(r.log, 'la pasada no corrió').toContain('[stub] ran scrape:paro')
    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('[ci-blocked] pushed')
    expect(r.originHead).toBe(r.head)
    expect(publicado(dir)).toContain(LATIDO_DEL_PORTATIL)
  }, 120_000)

  it('si no puede rederivar lo que trajo el rebase no publica, y la pasada siguiente sí', () => {
    const dir = makeSandbox()
    const r = runScript(dir, comoLaunchd(dir), {
      ...EN_INGLES,
      STUB_ADVANCE_ORIGIN_ON: 'pre-push',
      STUB_FAIL: 'refresh',
    })

    expect(rechazos(r.log), 'el push no se rechazó').toBe(1)
    expect(r.status).toBe(1)
    expect(r.log, 'el aviso de antes del commit no llega nunca').toContain('WARN: refresh falló')
    expect(r.log).toMatch(/ERROR: .*refresh/)
    expect(r.log).not.toContain('[ci-blocked] pushed')
    expect(publicado(dir), 'publicó sin derivar').not.toContain(LATIDO_DEL_PORTATIL)

    const siguiente = runScript(dir, SCRIPT, EN_INGLES)
    expect(siguiente.status, siguiente.log).toBe(0)
    expect(publicado(dir)).toContain(LATIDO_DEL_PORTATIL)
  }, 180_000)

  it('raspado y curado en el mismo choque: aborta entero y no raspa', () => {
    const dir = makeSandbox()
    chocarConOrigen(dir, [AGUA, CURADO])
    expect(conflictosPrevistos(dir).sort(), 'no choca').toEqual([AGUA, CURADO].sort())
    const localAntes = tip(dir, 'main')

    const r = runScript(dir, SCRIPT, EN_INGLES)

    expect(r.status).toBe(1)
    expect(r.log).not.toContain('[stub] ran scrape:')
    expect(r.log, 'no nombra la ruta que lo para').toContain(CURADO)
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(tip(dir, 'main'), 'el commit local se reescribió').toBe(localAntes)
    expect(git(dir, 'show', `HEAD:${CURADO}`)).toContain('local')
    expect(git(dir, 'show', `HEAD:${AGUA}`), 'resolvió la mitad').toContain('local')
    expect(enOrigen(dir, 'show', `main:${CURADO}`)).toContain('origin')
  }, 120_000)

  it('otro cron no toma origin en lo que no raspa: sólo el dueño promete el re-raspado', () => {
    const dir = makeSandbox()
    chocarConOrigen(dir, [AGUA])
    const localAntes = tip(dir, 'main')

    const r = runScript(dir, 'scripts/auto-curate-promises-daily.sh')

    expect(r.status).not.toBe(0)
    expect(r.branchAfter, 'quedó un rebase a medias').toBe('main')
    expect(tip(dir, 'main')).toBe(localAntes)
    expect(git(dir, 'show', `HEAD:${AGUA}`)).toContain('local')
  }, 120_000)

  it('lo que toma de origin es lo que comitea, y no lleva ningún curado', () => {
    const guion = readFileSync(join(REPO, SCRIPT), 'utf8')
    const rutas = (guion.match(/^SNAPSHOTS=\(\n([\s\S]*?)^\)/m)?.[1] ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('public/'))

    // Mide algo: las rutas que atascaron el cron están en la lista.
    expect(rutas).toEqual(expect.arrayContaining(CHOQUE))
    expect(rutas.filter((r) => basename(r) in CURATED)).toEqual([])
    // Y es UNA lista: la misma que abre el commit y la que se declara reponible.
    expect(guion).toMatch(/cron_git_stage_and_check\s+"\$\{SNAPSHOTS\[@\]\}"/)
    expect(guion).toMatch(/CRON_GIT_RASPADOS_PROPIOS="\$\(printf .*"\$\{SNAPSHOTS\[@\]\}"\)"/)
  })

  it('no fuerza nunca el push, y no promete el reintento que no hay', () => {
    const cuerpo = sinComentarios(readFileSync(join(REPO, SCRIPT), 'utf8'))
    const lib = sinComentarios(readFileSync(join(REPO, 'scripts/lib/cron-git.sh'), 'utf8'))
    // Las dos mitades: el `git push` vive en la función, y sus opciones las pasa
    // quien la llama.
    const pushes = `${cuerpo}\n${lib}`
      .split('\n')
      .filter((l) => /\bgit push\b|cron_git_push_con_reintento --/.test(l))
    expect(pushes.length, 'no ha encontrado ningún push').toBeGreaterThan(1)
    for (const l of pushes) expect(l).not.toMatch(/--force|\s-f\b|\+main/)
    expect(cuerpo).not.toContain('el próximo run reintenta')
  })
})

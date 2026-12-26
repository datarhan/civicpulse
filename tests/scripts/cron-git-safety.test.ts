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
import { execFileSync, spawn } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { CURATED } from '../../.claude/hooks/curated-paths.mjs'
import { pullsDelLog } from '../../scripts/check-cron'
import { rutasDerivadas } from '../../scripts/refresh'
import { LATIDO_DEL_PORTATIL } from '../../src/scraper/ops-alarm'

const REPO = resolve(__dirname, '../..')

/** The shipped cron scripts under test, by sandbox-relative path. */
const SCRIPTS = [
  'scripts/auto-curate-promises-daily.sh',
  'scripts/auto-curate-weekly.sh',
  'scripts/hallazgos-pipeline.sh',
  'scripts/press-lab-pipeline.sh',
  'scripts/scrape-ci-blocked.sh',
  'scripts/lib/cron-git.sh',
  'scripts/lib/claude-probe.sh',
]

/** The file a concurrent subagent had staged when f182c61 swept it up. */
const STRANGER = 'tests/encaje-credencial.test.jsx'

/**
 * Injected into both stubs. A concurrent agent moves HEAD midway through the
 * run — the 30277ab race. Two shapes, because they are two different bugs:
 *
 *   STUB_SWITCH_BRANCH     branch off and stay there. HEAD's ref changes.
 *   STUB_ROUNDTRIP_BRANCH  branch off and switch straight back. The branch NAME
 *                          matches again on the way out, so a name-only check
 *                          waves it through — while the two checkouts have had
 *                          the chance to revert this run's files under it.
 *
 * Both are one-shot: the stub runs once per pipeline step.
 */
const SWITCH_SNIPPET = `
if [ -n "\${STUB_SWITCH_BRANCH:-}" ]; then
  _cur="$(git symbolic-ref --short -q HEAD || true)"
  if [ "$_cur" != "\${STUB_SWITCH_BRANCH}" ]; then
    git checkout -q -b "\${STUB_SWITCH_BRANCH}" 2>/dev/null || git checkout -q "\${STUB_SWITCH_BRANCH}"
    echo "[stub] switched HEAD to \${STUB_SWITCH_BRANCH}"
  fi
fi
if [ -n "\${STUB_ROUNDTRIP_BRANCH:-}" ] && [ ! -e .stub-roundtrip-done ]; then
  _back="$(git symbolic-ref --short -q HEAD || true)"
  git checkout -q -b "\${STUB_ROUNDTRIP_BRANCH}" 2>/dev/null || git checkout -q "\${STUB_ROUNDTRIP_BRANCH}"
  git checkout -q "$_back"
  : > .stub-roundtrip-done
  echo "[stub] round-tripped HEAD via \${STUB_ROUNDTRIP_BRANCH} back to $_back"
fi
# Otro proceso git tiene tomado el índice justo cuando este cron va a
# comitear. No es hipotético: el 2026-08-11 y el 2026-08-14 el press-lab
# completó sus siete pasos y perdió el commit así —«fatal: No se puede crear
# '.git/index.lock'»—, porque el otro proceso era yo comiteando a la vez.
# Se toma en el ÚLTIMO paso, que es donde la ventana real está.
# Otro cron publica en origin MIENTRAS este corre, que es la carrera real: el
# de quejas empuja cada minuto. Se hace desde un clon aparte para no tocar el
# árbol que la tubería está usando: advanceOrigin rebobina con reset --hard y
# aquí eso se llevaría por delante el trabajo del run. Una vez por pasada;
# STUB_ADVANCE_ORIGIN_VECES lo repite, para que main se siga moviendo mientras
# el cron reintenta, y STUB_ADVANCE_ORIGIN_RUTA elige qué fichero pisa.
if [ -n "\${STUB_ADVANCE_ORIGIN_ON:-}" ] && [ "$name" = "\${STUB_ADVANCE_ORIGIN_ON}" ]; then
  _n="$(cat .stub-avances 2>/dev/null || echo 0)"
  _n=$((_n + 1))
  echo "$_n" > .stub-avances
  if [ "$_n" -le "\${STUB_ADVANCE_ORIGIN_VECES:-1}" ]; then
    _ruta="\${STUB_ADVANCE_ORIGIN_RUTA:-public/data/press.json}"
    _tmp="$(mktemp -d)"
    git clone -q "$(git remote get-url origin)" "$_tmp" 2>/dev/null
    ( cd "$_tmp" \
      && printf '{"items":[{"id":"otro-cron-%s"}]}\\n' "$_n" > "$_ruta" \
      && git add -- "$_ruta" \
      && git -c user.email=otro@cron -c user.name=otro commit -qm 'otro cron: publica mientras tanto' \
      && git push -q origin HEAD:main ) >/dev/null 2>&1
    rm -rf "$_tmp"
    echo "[stub] otro cron publicó en origin durante \${name}"
  fi
fi
if [ -n "\${STUB_HOLD_LOCK_ON:-}" ] && [ "$name" = "\${STUB_HOLD_LOCK_ON}" ]; then
  : > .git/index.lock
  echo "[stub] tomó .git/index.lock durante \${STUB_HOLD_LOCK_SECS:-4}s"
  # Con los descriptores cerrados: si el subshell conservara la tubería, el
  # execFileSync del test se quedaría esperando a que muera.
  ( sleep "\${STUB_HOLD_LOCK_SECS:-4}"; rm -f .git/index.lock ) >/dev/null 2>&1 &
fi`

/** npm-script → snapshot it writes. Mirrors what each real script produces. */
const STEP_OUTPUTS: Record<string, string> = {
  'auto-curate-promises': 'public/data/promises.json',
  'scrape:paro': 'public/data/paro.json',
  'scrape:pleno-agendas': 'public/data/plenos-agendas.json',
  'scrape:consell-cv': 'public/data/consell-cv.json',
  'scrape:procesos-selectivos': 'public/data/procesos-selectivos.json',
  'scrape:asociaciones': 'public/data/asociaciones.json',
  'scrape:obras': 'public/data/obras.json',
  'scrape:sindicatura': 'public/data/sindicatura.json',
  'scrape:sindic-expedientes': 'public/data/sindic-expedientes.json',
  'scrape:rendicion-cuentas': 'public/data/rendicion-cuentas.json',
  'scrape:transparency': 'public/data/transparency-docs.json',
  'scrape:pleno-actas': 'public/data/pleno-actas.json',
  'scrape:agua': 'public/data/agua.json',
  'scrape:agua-pares': 'public/data/agua-pares.json',
  'scrape:pleno-videos-regmeet': 'public/data/pleno-videos-regmeet.json',
  'scrape:pleno-videos': 'public/data/pleno-videos.json',
  // hallazgos-pipeline.sh ya no lo llama (22-11-2026); sigue aquí para que, si
  // alguien lo vuelve a enchufar, el stub lo imprima y la prueba que lo prohíbe
  // lo vea, en vez de un «Missing script» que la dejaría verde sin mirar.
  'auto-curate': 'public/data/pleno-findings.json',
  'compute:finding-quote-provenance': 'public/data/finding-quote-provenance.json',
  // steps that produce nothing this suite needs to see
  'check:citations': '',
  // Sólo informa (scrape-ci-blocked.sh lo corre con `|| echo`); sin script en el
  // arenero, npm lo daría por fallo y ensuciaría el registro.
  'check:votos-acta': '',
  'verify:pleno-claims': '',
  'embed:agent-corpus': '',
  'embed:verifier-corpus': '',
  'ifcn:cadence': '',
  // The speaker-map arm. `speaker-map:backlog` must print a session id or the
  // step has nothing to do and the branch under test never runs; the stub
  // handles it specially below.
  'speaker-map:backlog': '',
  // Otra CONSULTA: las sesiones transcritas sin declaraciones (la recuperación).
  // El stub contesta STUB_PENDIENTES (vacío por defecto).
  'extraccion:pendiente': '',
  // Otra CONSULTA: la tubería lee su stdout como la fecha de fin de la veda.
  // El stub contesta STUB_VEDA (vacío por defecto: sin veda).
  'veda:activa': '',
  'extract:speaker-map': '',
  'extract:pleno-claims': '',
  // La re-unión de una sesión ya publicada con su mapa (sin re-extraer). El stub
  // imprime lo que imprime el de verdad según STUB_REUNE_* (ver el stub).
  'reunir:atribucion': '',
  // El brazo de la transcripción lo llama tras extraer. Sin script en el
  // package.json del arenero, npm sale con «Missing script» y la pasada lo
  // registra como un fallo que no es suyo.
  'extract:pleno-votes': '',
  refresh: '',
  // Report-only, writes to gitignored `editorial/` — so it must NOT appear in
  // any commit this suite inspects. Stubbed so the pipeline can reach it.
  'reconcile:attribution': '',
  // El parte que hallazgos-pipeline.sh lee DESPUÉS del push para su última
  // línea. Sin hallazgos por defecto; STUB_CHECK_RUNS le da los renglones (ver
  // el stub).
  'check:runs': '',
  // Otra CONSULTA: el renglón de rendimiento y el veredicto de la pasada (paso
  // 0.3). El stub contesta STUB_VEREDICTO y apunta con qué argumentos lo llamó.
  'rendimiento:plenos': '',
}

const sandboxes: string[] = []

function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, HOME: dir },
  })
}

interface SandboxOpts {
  /** Branch to check out before running (default: main). */
  branch?: string
  /** Point origin at a path that does not exist, so pull/push must fail. */
  brokenRemote?: boolean
  /** Sesiones que ya tienen declaraciones publicadas (el tope de re-atribución). */
  publicadas?: string[]
}

function makeSandbox(opts: SandboxOpts = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'cron-git-'))
  sandboxes.push(dir)
  mkdirSync(join(dir, 'scripts/lib'), { recursive: true })
  mkdirSync(join(dir, 'public/data/pleno-transcripts'), { recursive: true })
  mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true })
  mkdirSync(join(dir, 'nohooks'), { recursive: true })
  mkdirSync(join(dir, 'tests'), { recursive: true })

  for (const s of SCRIPTS) copyFileSync(join(REPO, s), join(dir, s))

  // ---- baseline published corpus ---------------------------------------
  for (const p of Object.values(STEP_OUTPUTS)) {
    if (p) writeFileSync(join(dir, p), '{"items":[{"id":"baseline"}]}\n')
  }
  // Files owned by the OTHER crons — hallazgos must never commit these.
  writeFileSync(join(dir, 'public/data/quejas.json'), '{"items":[{"id":"baseline"}]}\n')
  writeFileSync(join(dir, 'public/data/promises.json'), '{"items":[{"id":"baseline"}]}\n')
  // hallazgos' node -e backlog query reads these two. No video date matches a
  // pleno date, so the transcribe/extract loop is an intentional no-op.
  writeFileSync(
    join(dir, 'public/data/plenos.json'),
    '{"items":[{"id":"p1","date":"2020-01-01"}]}\n',
  )
  // Lo que la recuperación cuenta tras extraer: sin el fichero contesta «?» (no
  // sé), que no es «0». El repositorio de verdad siempre lo tiene.
  writeFileSync(join(dir, 'public/data/pleno-claims-suggestions.json'), '{"items":[]}\n')
  if (opts.publicadas) {
    writeFileSync(
      join(dir, 'public/data/pleno-claims-verified.json'),
      JSON.stringify({
        items: opts.publicadas.map((plenoId, i) => ({ claim: { id: `c${i}`, plenoId } })),
      }) + '\n',
    )
  }
  // press-lab snapshots
  for (const f of [
    'factcheck.json',
    'press-claims-suggestions.json',
    'press-claims-verified.json',
    'press-summaries.json',
    'press-trust.json',
    'press-triangulation.json',
    'press-coverage-gaps.json',
    'press-findings.json',
    'press-link-rot.json',
  ]) {
    writeFileSync(join(dir, 'public/data', f), '{"items":[{"id":"baseline"}]}\n')
  }

  // ---- a real `npm run` whose scripts all land on one stub -------------
  const pkgScripts: Record<string, string> = {}
  for (const name of Object.keys(STEP_OUTPUTS)) {
    pkgScripts[name] = `bash scripts/stub-step.sh ${name}`
  }
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'cron-git-sandbox', version: '1.0.0', private: true, scripts: pkgScripts }, null, 2)}\n`,
  )

  const stub = `#!/bin/bash
# Stand-in for one pipeline step, reached through REAL \`npm run\`.
name="$1"
# STUB_DUERME_EN: este paso se queda unos segundos, para que una prueba le mande
# una señal a la tubería mientras corre.
if [ -n "\${STUB_DUERME_EN:-}" ] && [ "$name" = "\${STUB_DUERME_EN}" ]; then
  : > .stub-durmiendo
  sleep "\${STUB_DUERME_SEG:-3}"
fi
# \`speaker-map:backlog\` es una CONSULTA: la tubería lee su stdout, renglón a
# renglón, como la cola de sesiones por mapear, y tiene que nombrar una o el
# brazo entero queda inalcanzable y sus pruebas pasan sin medir nada. Se
# contesta ANTES de la marca de abajo, y la marca va por stderr: por stdout se
# leía como una sesión más, «[stub] ran speaker-map:backlog», que se mapeaba,
# se re-extraía y se comiteaba como pleno-speaker-map/[stub] ran
# speaker-map:backlog.json — y doblaba cada recuento del brazo de mapas. En
# producción \`npm run --silent\` no imprime nada más que los ids.
if [ "$name" = "speaker-map:backlog" ]; then
  echo "[stub] ran $name" >&2
  case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
  # STUB_BACKLOG: varias sesiones separadas por espacios (el tope de re-atribución).
  for _m in \${STUB_BACKLOG:-sandboxpleno}; do echo "$_m"; done
  exit 0
fi
# STUB_PRESERVA: sesiones cuya re-extracción sale 0 pero una guarda del extractor
# conservó las declaraciones de antes (lo que imprime el de verdad).
if [ "$name" = "extract:pleno-claims" ]; then
  case " \${STUB_PRESERVA:-} " in *" \${2:-} "*) echo "[extract·claims] \${2} PRESERVED — stub"; exit 0 ;; esac
fi
# reunir:atribucion imprime su desenlace como el de verdad y apunta sus
# argumentos. Por defecto une (y reescribe las sugerencias, como el de verdad);
# STUB_REUNE_NADA: «nada que escribir»; STUB_REUNE_SIN_COTEJO: sin transcripción.
if [ "$name" = "reunir:atribucion" ]; then
  shift
  printf '%s\n' "$*" >> .stub-reunir-args
  _p=""; _prev=""
  for _a in "$@"; do [ "$_prev" = "--pleno" ] && _p="$_a"; _prev="$_a"; done
  case " \${STUB_FAIL:-} " in *" reunir:atribucion "*) echo "[reunir-atribucion] ABORTADO: stub" >&2; exit 1 ;; esac
  case " \${STUB_REUNE_SIN_COTEJO:-} " in *" $_p "*)
    echo "[reunir-atribucion] con mapa pero sin poder cotejarlo (sin transcripción o ilegible), NO intentadas: $_p"
    echo "[reunir-atribucion] nada que escribir"; exit 0 ;;
  esac
  case " \${STUB_REUNE_NADA:-} " in *" $_p "*) echo "[reunir-atribucion] nada que escribir"; exit 0 ;; esac
  printf '{"items":[{"id":"c-%s","plenoId":"%s","speakerGroup":"PSOE"}]}\n' "$_p" "$_p" > public/data/pleno-claims-suggestions.json
  echo "[reunir-atribucion] escrito $PWD/public/data/pleno-claims-suggestions.json: 3 grupo(s) en 1 sesión(es)"
  exit 0
fi
if [ "$name" = "extraccion:pendiente" ]; then
  echo "[stub] ran $name" >&2
  printf '%s\\n' "$*" >> .stub-cola-args
  case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
  for _m in \${STUB_PENDIENTES:-}; do echo "$_m"; done
  exit 0
fi
# STUB_DECLARA: sesiones para las que la extracción deja una declaración (sin
# ella, la recuperación ve «extraída sin ninguna declaración»).
# STUB_PARCIAL: además imprime la línea del extractor de verdad con ventanas
# SIN RESPUESTA (claude cayó a media sesión).
if [ "$name" = "extract:pleno-claims" ]; then
  case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
  case " \${STUB_PARCIAL:-} " in *" \${2:-} "*)
    echo "[extract·claims] \${2}: 10 windows (7 answered, 3 NO ANSWER) · 1 kept · 0 dropped" ;;
  esac
  case " \${STUB_DECLARA:-} " in *" \${2:-} "*)
    printf '{"items":[{"id":"c-%s","plenoId":"%s"}]}\\n' "$2" "$2" > public/data/pleno-claims-suggestions.json
    echo "[stub] ran $name $2 (1 declaración)"; exit 0 ;;
  esac
fi
if [ "$name" = "rendimiento:plenos" ]; then
  echo "[stub] ran $name" >&2
  shift
  printf '%s\\n' "$*" >> .stub-rendimiento-args
  case " \${STUB_FAIL:-} " in *" rendimiento:plenos "*) echo "[stub] rendimiento:plenos FAILING" >&2; exit 1 ;; esac
  echo "rendimiento · arenero (stub)"
  echo "veredicto: \${STUB_VEREDICTO:-sin comparar (arenero)}"
  exit 0
fi
if [ "$name" = "veda:activa" ]; then
  echo "[stub] ran $name" >&2
  case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
  if [ -n "\${STUB_VEDA:-}" ]; then echo "\${STUB_VEDA}"; fi
  exit 0
fi
# \`refresh -- --derived-paths\` es otra CONSULTA: cron-git.sh la lee para saber
# qué rutas son derivadas. Contesta con la lista que el arenero copió del grafo
# DE VERDAD (rutasDerivadas), no con una escrita aquí a mano.
if [ "$name" = "refresh" ] && [ "\${2:-}" = "--derived-paths" ]; then
  echo "[stub] ran refresh --derived-paths" >&2
  cat scripts/stub-derived-paths.txt
  exit 0
fi
# Un refresh que de verdad reescribe un derivado, para ver que el rebase lo
# vuelve a derivar en vez de quedarse con el sello de origin tal cual.
if [ "$name" = "refresh" ] && [ -n "\${STUB_REFRESH_RESTAMP:-}" ] && [ -e "\${STUB_REFRESH_RESTAMP}" ]; then
  printf '{"generatedAt":"rederivado","items":[]}\\n' > "\${STUB_REFRESH_RESTAMP}"
  echo "\${STUB_REFRESH_RESTAMP}"
fi
# Un derivado que de verdad sale de su entrada, «entrada:salida». Lleva el hash
# de lo que leyó, como el \`builtFrom\` de verdad, así que publicar sin volver a
# derivar se ve en lo que llega a origin y no en una línea de log.
if [ "$name" = "refresh" ] && [ -n "\${STUB_REFRESH_DERIVA:-}" ]; then
  _entrada="\${STUB_REFRESH_DERIVA%%:*}"
  _salida="\${STUB_REFRESH_DERIVA##*:}"
  _antes="$(cat "$_salida" 2>/dev/null)"
  _hash="sin-entrada"
  [ -e "$_entrada" ] && _hash="$(git hash-object "$_entrada")"
  printf '{"builtFrom":"%s"}\\n' "$_hash" > "$_salida"
  [ "$(cat "$_salida")" = "$_antes" ] || echo "$_salida"
fi
echo "[stub] ran $name"
# A concurrent subagent stages its work WHILE the cron runs — after the
# pipeline's opening pull --rebase --autostash, exactly as on 2026-08-09.
if [ -n "\${STUB_STAGE_STRANGER:-}" ] && [ -e "\${STUB_STAGE_STRANGER}" ]; then
  git add -- "\${STUB_STAGE_STRANGER}" && echo "[stub] staged stranger \${STUB_STAGE_STRANGER}"
fi
${SWITCH_SNIPPET}
# El remoto se cae DESPUÉS del pull inicial. Desde que scrape-ci-blocked.sh
# abre con «git pull inicial», un remoto roto de salida ya no llega al pull de
# antes del push: falla antes, más barato y sin haber raspado nada. Para
# ejercer el pull TARDÍO hay que romperlo por el camino, que además es el caso
# real — alguien empuja mientras los adaptadores trabajan.
if [ -n "\${STUB_BREAK_REMOTE:-}" ] && [ "\${STUB_BREAK_REMOTE}" = "$name" ]; then
  git remote set-url origin "$PWD/no-such-origin.git"
  echo "[stub] remoto roto tras $name"
fi
case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
# La tubería captura este parte en una variable, así que lo que imprima sólo
# llega al log si el resumen final lo copia. STUB_CHECK_RUNS lleva los renglones
# con el formato de scripts/check-runs.ts; sin él, un parte sin hallazgos.
if [ "$name" = "check:runs" ]; then
  if [ -n "\${STUB_CHECK_RUNS:-}" ]; then printf '%s\\n' "\${STUB_CHECK_RUNS}"; fi
  exit 0
fi
# The map is written ABOVE the STUB_NOOP gate on purpose. The scenario that
# matters is a night whose ONLY output is a map — every other step quiet — and
# a stub that went quiet with them could not produce it.
if [ "$name" = "extract:speaker-map" ]; then
  mkdir -p pleno-speaker-map
  printf '{"plenoId":"%s","stats":{"chunksExpected":3,"chunksTranscribed":1,"attemptedThisRun":1,"failedChunks":[]},"rows":[],"segments":[],"rejected":[]}\\n' "$2" > "pleno-speaker-map/$2.json"
  echo "[stub] wrote pleno-speaker-map/$2.json"
  exit 0
fi
if [ -n "\${STUB_NOOP:-}" ]; then echo "[stub] $name wrote nothing"; exit 0; fi
outs=""
case "$name" in
${Object.entries(STEP_OUTPUTS)
  .filter(([, v]) => v)
  .map(([k, v]) => `  ${k}) outs="${v}" ;;`)
  .join('\n')}
esac
for f in $outs; do printf '{"items":[{"id":"run-%s-%s"}]}\\n' "$name" "\${STUB_STAMP:-1}" > "$f"; done
exit 0
`
  writeFileSync(join(dir, 'scripts/stub-step.sh'), stub)
  writeFileSync(join(dir, 'scripts/stub-derived-paths.txt'), `${rutasDerivadas().join('\n')}\n`)

  // La revisión lectora que scrape-ci-blocked.sh corre ANTES de empujar. Son
  // minutos, y ésa es la ventana en la que main se mueve.
  mkdirSync(join(dir, '.husky'), { recursive: true })
  writeFileSync(join(dir, '.husky/pre-push'), 'bash scripts/stub-step.sh pre-push\n')

  // hallazgos llama a la transcripción con `bash`, no por npm, y la de verdad
  // escribe aquí. Ningún pleno del arenero tiene vídeo salvo que una prueba se
  // lo dé (conVideo), así que por defecto este stub no corre nunca.
  writeFileSync(
    join(dir, 'scripts/transcribe-pleno.sh'),
    `#!/bin/bash
echo "[stub] ran transcribe-pleno $1"
printf 'transcripción del arenero de %s\\n' "$1" > "public/data/pleno-transcripts/$1.txt"
exit 0
`,
  )

  // press-lab reaches its steps through `npx tsx`, which prefers the nearest
  // node_modules/.bin.
  const tsxStub = `#!/bin/bash
name=$(basename "$1" .ts)
echo "[stub] ran $name"
# Sonda de mantenimiento, no paso de la pasada: se responde ANTES de las trampas
# del arnés. Si cayera dentro de ellas sería la primera llamada a tsx de la
# noche y se llevaría el cambio de rama que otros reproductores necesitan.
if [ "$name" = check-ytdlp-age ]; then
  case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
  exit 0
fi
if [ -n "\${STUB_STAGE_STRANGER:-}" ] && [ -e "\${STUB_STAGE_STRANGER}" ]; then
  git add -- "\${STUB_STAGE_STRANGER}" && echo "[stub] staged stranger \${STUB_STAGE_STRANGER}"
fi
${SWITCH_SNIPPET}
case " \${STUB_FAIL:-} " in *" $name "*) echo "[stub] $name FAILING" >&2; exit 1 ;; esac
case "$name" in
  scrape-factcheck)        outs="factcheck.json" ;;
  extract-press-claims)    outs="press-claims-suggestions.json" ;;
  verify-press-claims)     outs="press-claims-verified.json" ;;
  summarize-press)         outs="press-summaries.json" ;;
  compute-press-analytics) outs="press-trust.json press-triangulation.json press-coverage-gaps.json" ;;
  auto-curate-press)       outs="press-findings.json" ;;
  audit-press-links)       outs="press-link-rot.json" ;;
  *) echo "[stub] unknown step $name" >&2; exit 99 ;;
esac
if [ -z "\${STUB_NOOP:-}" ]; then
  for f in $outs; do printf '{"items":[{"id":"run-%s-%s"}]}\\n' "$name" "\${STUB_STAMP:-1}" > "public/data/$f"; done
fi
exit 0
`
  const tsxPath = join(dir, 'node_modules/.bin/tsx')
  writeFileSync(tsxPath, tsxStub)
  chmodSync(tsxPath, 0o755)

  // ---- repo + a real bare origin ---------------------------------------
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'test@example.invalid')
  git(dir, 'config', 'user.name', 'cron-git test')
  git(dir, 'config', 'core.hooksPath', join(dir, 'nohooks'))
  git(dir, 'config', 'commit.gpgsign', 'false')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'baseline')

  const origin = `${dir}.origin.git`
  sandboxes.push(origin)
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  git(dir, 'remote', 'add', 'origin', origin)
  git(dir, 'push', '-q', 'origin', 'main')
  if (opts.brokenRemote) git(dir, 'remote', 'set-url', 'origin', join(dir, 'no-such-origin.git'))
  if (opts.branch && opts.branch !== 'main') git(dir, 'checkout', '-q', '-b', opts.branch)

  return dir
}

interface RunResult {
  status: number
  log: string
  /** Paths in the commit this run produced, or [] when it made none. */
  committed: string[]
  subject: string
  /** Still staged after the run (the stranger's work must survive untouched). */
  stagedAfter: string[]
  head: string
  /** Branch checked out when the run ended ('HEAD' if detached). */
  branchAfter: string
  originHead: string
}

function runScript(dir: string, script: string, env: Record<string, string> = {}): RunResult {
  const before = git(dir, 'rev-parse', 'HEAD').trim()
  let status = 0
  let log = ''
  try {
    log = execFileSync('/bin/bash', [join(dir, script)], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        HOME: dir,
        // hallazgos: skip the `claude -p` probe. press-lab: make it fail fast.
        LLM_BACKEND: 'stub',
        CLAUDE_CODE_BIN: '/nonexistent-disabled',
        LLM_TIMEOUT: '120',
        CRON_GIT_PUSH_ESPERA: '0',
        MAX_PLENOS: '1',
        ...env,
      },
    })
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string }
    status = e.status ?? -1
    log = (e.stdout ?? '') + (e.stderr ?? '')
  }
  const head = git(dir, 'rev-parse', 'HEAD').trim()
  const branchAfter = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD').trim()
  const stagedAfter = git(dir, 'diff', '--cached', '--name-only')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  let originHead = ''
  try {
    originHead = execFileSync('git', ['rev-parse', 'main'], {
      cwd: `${dir}.origin.git`,
      encoding: 'utf8',
    }).trim()
  } catch {
    /* broken-remote sandboxes */
  }
  if (head === before) {
    return { status, log, committed: [], subject: '', stagedAfter, head, branchAfter, originHead }
  }
  const committed = git(dir, 'show', '--name-only', '--format=', 'HEAD')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  return {
    status,
    log,
    committed,
    subject: git(dir, 'log', '-1', '--format=%s').trim(),
    stagedAfter,
    head,
    branchAfter,
    originHead,
  }
}

/** Drop an untracked file the cron has no business committing. */
function plantStranger(dir: string): void {
  writeFileSync(join(dir, STRANGER), "it('encaje declarado', () => {})\n")
}

/** Tip of a local branch, or '' when it does not exist. */
function tip(dir: string, ref: string): string {
  try {
    return git(dir, 'rev-parse', ref).trim()
  } catch {
    return ''
  }
}

/** Porcelain status lines for a path — proof the run's output survived. */
function statusOf(dir: string, path: string): string {
  return git(dir, 'status', '--porcelain', '--', path).trim()
}

/**
 * Put origin/main one commit ahead of local main, so the opening
 * `git pull --rebase` has something real to do — and something real to break
 * if it fires on the wrong branch. `reset --hard` writes no
 * `checkout: moving from` reflog entry, so the setup cannot itself trip the
 * switch counter.
 */
function advanceOrigin(dir: string): void {
  writeFileSync(join(dir, 'public/data/press.json'), '{"items":[{"id":"upstream"}]}\n')
  git(dir, 'add', '--', 'public/data/press.json')
  git(dir, 'commit', '-qm', 'upstream: a commit only origin has')
  git(dir, 'push', '-q', 'origin', 'main')
  git(dir, 'reset', '-q', '--hard', 'HEAD~1')
}

afterAll(() => {
  for (const d of sandboxes) {
    try {
      execFileSync('rm', ['-rf', d])
    } catch {
      /* best effort */
    }
  }
})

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
describe('hallazgos-pipeline.sh · the other crons’ files stay out', () => {
  it('never commits quejas.json or promises.json, even when they are dirty', () => {
    const dir = makeSandbox()
    // Simulate the per-minute quejas cron and the promises cron mid-write.
    writeFileSync(join(dir, 'public/data/quejas.json'), '{"items":[{"id":"other-cron"}]}\n')
    writeFileSync(join(dir, 'public/data/promises.json'), '{"items":[{"id":"other-cron"}]}\n')
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')

    expect(r.committed, 'the pipeline made no commit at all').not.toEqual([])
    expect(r.committed).toContain('public/data/finding-quote-provenance.json')
    expect(r.committed).not.toContain('public/data/quejas.json')
    expect(r.committed).not.toContain('public/data/promises.json')
    // Excluded from the pathspec entirely — so this cron does not even stage
    // (and then unstage) files another process is writing.
    expect(r.stagedAfter).not.toContain('public/data/quejas.json')
    expect(r.stagedAfter).not.toContain('public/data/promises.json')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * Una caída de claude-code no puede costar una noche de cuota de Gemini.
 *
 * El preflight de `hallazgos-pipeline.sh` existe por una buena razón: si el
 * backend de texto no contesta, dejar que cada llamada falle por su cuenta
 * drena la cadena hasta un fallback medido. Pero hacía `exit 0` sobre la pasada
 * ENTERA, y el paso de mapas de hablantes no usa ese backend para nada — usa
 * `GEMINI_API_KEY`, otra clave y otra cuota.
 *
 * Pasó el 2026-08-15: claude-code no contestó a las 09:30, la pasada se aplazó
 * al segundo, y los 20 trozos/día de la capa gratuita de Gemini se perdieron
 * sin haberlos pedido. Esa cuota no se acumula: una noche saltada alarga en una
 * noche un barrido de veinte, y no hay forma de recuperarla después.
 *
 * La adjudicación de back-references SÍ es texto, y degrada sola — una fila sin
 * adjudicar se queda `weak` y no produce atribución. La re-extracción posterior
 * sí necesita el backend, y ya sabe decir «mapa guardado, claims sin atribuir»
 * y volver mañana.
 */
describe('hallazgos-pipeline.sh · un backend caído no se lleva por delante los que están vivos', () => {
  /** Un `claude` en el PATH que nunca contesta: el preflight tiene que fallar. */
  function withDeadClaude(dir: string): Record<string, string> {
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    const p = join(bin, 'claude')
    writeFileSync(p, '#!/bin/sh\necho "quota" >&2\nexit 1\n')
    chmodSync(p, 0o755)
    return {
      PATH: `${bin}:${process.env.PATH}`,
      LLM_BACKEND: 'claude-code',
      GEMINI_API_KEY: 'sandbox-key',
      SPEAKER_MAP_CALL_BUDGET: '4',
    }
  }

  it('sigue construyendo mapas de hablantes cuando el backend de texto no contesta', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))

    // Prueba de que el reproductor se dio: el preflight tiene que haber fallado.
    expect(r.log, 'el preflight de claude-code no llegó a fallar').toMatch(
      /claude-code (unavailable|no responde)/i,
    )
    // Y aun así llegó al paso que no lo necesita.
    expect(r.log, 'la pasada murió antes de los mapas de hablantes').toMatch(/speaker-map/i)
  }, 120_000)

  it('NO llama a los pasos que sí necesitan el backend de texto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))

    // El stub imprime «[stub] ran <paso>» al ejecutarse, así que su ausencia es
    // comprobable en vez de suponible.
    expect(r.log, 'se extrajeron claims con el backend caído').not.toContain(
      '[stub] ran extract:pleno-claims',
    )
    // Ni deja constancia de «no había qué extraer»: no ha podido extraer.
    expect(
      existsSync(join(dir, '.stub-cola-args')),
      'se dejó constancia con el backend caído',
    ).toBe(false)
    expect(r.log, 'se auto-curaron hallazgos con el backend caído').not.toContain(
      '[stub] ran auto-curate',
    )
  }, 120_000)

  it('dice en el log qué se saltó y por qué, en vez de callárselo', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))
    // Una pasada degradada que se lee como una normal es la avería que este
    // fichero entero persigue.
    expect(r.log).toMatch(/degradad|sin backend de texto|text backend/i)
  }, 120_000)

  it('dice POR QUÉ no contestó claude, con la frase del CLI y no con una conjetura', () => {
    // El 18 y el 19-sep-2026 el log decía «(quota or auth)» y el CLI había dicho
    // cuándo se reponía el límite. El sondeo iba a /dev/null. Ver
    // tests/scripts/claude-probe.test.ts.
    const dir = makeSandbox()
    const env = withDeadClaude(dir)
    const motivo = "You've hit your weekly limit · resets Sep 19 at 8pm (Europe/Madrid)"
    // Por stdout y con stderr vacío, que es como vino en producción.
    writeFileSync(join(dir, 'fakebin', 'claude'), `#!/bin/sh\necho "${motivo}"\nexit 1\n`)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r.log, 'el preflight de claude-code no llegó a fallar').toMatch(/degradad/i)
    expect(r.log).toContain(motivo)
    // Y el resumen final —el renglón que acaba en el parte— también lo lleva.
    const resumen =
      r.log
        .split('\n')
        .filter((l) => /done ·/.test(l))
        .pop() ?? ''
    expect(resumen, 'el renglón final no dice el motivo').toContain('weekly limit')
  }, 120_000)

  it('con el backend sano no se salta nada — control', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')
    expect(r.log, 'la pasada sana se declaró degradada').not.toMatch(/degradad/i)
    expect(r.log).toContain('[stub] ran compute:finding-quote-provenance')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * Un mapa de hablantes que no se comitea es trabajo que no existe.
 *
 * El commit del pipeline se engancha a `public/data` (menos los dos ficheros de
 * las otras crons). `pleno-speaker-map/` vive en la RAÍZ —nunca bajo `public/`,
 * porque Vercel sirve ese directorio entero y estas filas nombran a personas
 * vivas— y quedaba fuera del pathspec. Los cuatro commits de mapas que existen
 * los hizo una persona a mano; ninguna cron ha comiteado uno jamás.
 *
 * Con un barrido de ~24 noches por delante eso son dos averías, no una:
 *
 *   · una noche cuyo único trabajo es un mapa no ve cambios bajo `public/data`,
 *     sale por «nothing changed — done (no commit)» y deja el mapa suelto en el
 *     árbol, a merced del `pull --rebase --autostash` de la noche siguiente;
 *   · una noche sana comitea el corpus re-extraído CON la atribución que ese
 *     mapa estableció, y sin el mapa. Irreproducible por construcción.
 */
describe('hallazgos-pipeline.sh · los mapas de hablantes entran en el commit', () => {
  const MAPA = 'pleno-speaker-map/sandboxpleno.json'

  function conMapa(dir: string): Record<string, string> {
    return { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  }

  it('comitea el mapa cuando es lo ÚNICO que ha cambiado esa noche', () => {
    const dir = makeSandbox()
    // STUB_NOOP calla a todos los demás pasos: es la noche en la que el barrido
    // avanzó y nada más. Antes de esto, esa noche no comiteaba nada.
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...conMapa(dir),
      STUB_NOOP: '1',
    })
    // Prueba de que el reproductor se dio, antes de afirmar nada sobre el commit.
    expect(r.log, 'el stub del mapa no llegó a escribir').toContain(`[stub] wrote ${MAPA}`)
    expect(r.committed, 'la noche del mapa no comiteó nada').toContain(MAPA)
  }, 120_000)

  it('lo comitea también en una noche normal, junto al corpus que lo usa', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', conMapa(dir))
    expect(r.committed).toContain(MAPA)
    // La atribución del corpus sale de ese mapa; comitear uno sin el otro deja
    // el corpus apoyado en un fichero que no está en el repositorio.
    expect(r.committed).toContain('public/data/finding-quote-provenance.json')
  }, 120_000)

  it('y abrir el pathspec no ha dejado entrar a las otras crons — control', () => {
    const dir = makeSandbox()
    writeFileSync(join(dir, 'public/data/quejas.json'), '{"items":[{"id":"other-cron"}]}\n')
    writeFileSync(join(dir, 'public/data/promises.json'), '{"items":[{"id":"other-cron"}]}\n')
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', conMapa(dir))
    expect(r.committed).toContain(MAPA)
    expect(r.committed).not.toContain('public/data/quejas.json')
    expect(r.committed).not.toContain('public/data/promises.json')
    expect(r.stagedAfter).not.toContain('public/data/quejas.json')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * 22-11-2026, decisión 4.1 del plan de plenos: un hallazgo nuevo lo escribe y
 * lo firma una persona. La nocturna ya no corre el auto-curador, y el
 * envoltorio semanal que lo publicaba sale a la primera línea. Si alguien lo
 * vuelve a enchufar, estas dos lo ven.
 */
describe('el auto-curador de hallazgos ya no publica solo', () => {
  it('auto-curate-weekly.sh sale con error sin correr nada ni comitear', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/auto-curate-weekly.sh')
    expect(r.log, r.log).toContain('retirado')
    expect(r.log).not.toContain('[stub] ran auto-curate')
    expect(r.committed).toEqual([])
  }, 60_000)

  it('hallazgos-pipeline.sh no llama a auto-curate en una noche sana', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')
    // Control: la noche llegó hasta después de donde estaba el paso.
    expect(r.log).toContain('[stub] ran compute:finding-quote-provenance')
    expect(r.log).not.toContain('[stub] ran auto-curate')
    expect(r.committed).not.toContain('public/data/pleno-findings.json')
  }, 120_000)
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

/**
 * Un aviso de mantenimiento no puede costar una noche.
 *
 * `check-ytdlp-age` existe porque yt-dlp caduca en el calendario de YouTube: del
 * 19 al 23-ago-2026 el barrido de mapas gastó 0 de sus 20 peticiones diarias con
 * un binario de 46 días, y la avería se veía sólo en la descarga del medio —los
 * metadatos resolvían— así que la única pasada que aún tocaba YouTube seguía en
 * verde.
 *
 * Pero el remedio nació con el defecto que más importa aquí: bajo
 * `set -euo pipefail`, un preflight que sale !=0 aborta la pasada. Al escribirlo
 * tumbó 9 pruebas de este mismo fichero — el stub del sandbox no conocía el paso
 * y salía 99. La segunda prueba de abajo es ese fallo, inyectado a propósito.
 */
describe('hallazgos-pipeline.sh · el aviso de yt-dlp no puede tumbar la noche', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }

  // Sin esto el paso podría no ejecutarse nunca y las dos pruebas seguirían
  // verdes: comprobar que algo NO rompe es gratis si ese algo no corre.
  it('ejecuta la comprobación de edad antes de ponerse a trabajar', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    expect(r.log, 'el preflight de yt-dlp no llegó a ejecutarse').toMatch(/check-ytdlp-age/)
  }, 120_000)

  it('sigue adelante cuando esa comprobación falla', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_FAIL: 'check-ytdlp-age',
    })
    expect(r.log, 'el fallo inyectado no se dio').toMatch(/check-ytdlp-age FAILING/)
    expect(r.log, 'la pasada murió en un aviso de mantenimiento').toMatch(/speaker-map/i)
  }, 120_000)
})

/**
 * Una recomposición que aborta no puede costar la noche, y tiene que decirse.
 *
 * `verify:pleno-claims` sale con error cuando la recomposición que lanza aborta
 * (tests/verificar-recomposicion-abortada.test.ts); hasta el 04-10-2026 salía 0
 * y esta tubería lo leía como hecho. Con el código de salida diciendo la verdad,
 * `set -euo pipefail` la tumbaba en seco a mitad de pasada: las transcripciones
 * y la extracción de la noche —Whisper de pago, la cuota del mapa— se quedaban
 * sin comitear en el árbol del curador, a merced del `pull --rebase --autostash`
 * de la siguiente. Seguir no publica nada nuevo: la recomposición se niega
 * ANTES de tocar lo publicado, y la base que avanzó la señala
 * `check:verified-compose`. Lo que no puede pasar es que la última línea, la
 * que acaba en el parte, se lea como una noche limpia.
 */
describe('hallazgos-pipeline.sh · una recomposición que aborta no tumba la noche', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  it('el control: una noche con extracción llega a verificar, y no dice que fallara', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    // Sin esto, «verify falla y la pasada sigue» se cumpliría con una noche
    // que nunca llegó a verificar.
    expect(r.log, 'la noche no llegó a verificar').toContain('[stub] ran verify:pleno-claims')
    expect(ultima(r.log), r.log).not.toMatch(/verify:pleno-claims/)
  }, 120_000)

  it('sigue, comitea lo que hizo y la última línea dice que no recompuso', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_FAIL: 'verify:pleno-claims',
    })
    // La marca del stub va por stderr, y el arenero sólo conserva stderr cuando
    // la pasada sale ≠0 —y salía 1 por la avería del resumen final, no por esto—.
    // Se ancla en la línea que el guion escribe él mismo al ver el fallo.
    expect(r.log, 'el fallo inyectado no se dio').toContain('FALLO: verify:pleno-claims')
    expect(r.log, 'la pasada murió en la recomposición').toContain(
      '[stub] ran compute:finding-quote-provenance',
    )
    expect(r.committed, 'el trabajo de la noche se quedó sin comitear').toContain(
      'pleno-speaker-map/sandboxpleno.json',
    )
    expect(ultima(r.log), r.log).toMatch(/verify:pleno-claims FALLÓ/)
  }, 120_000)
})

/**
 * La última línea es un parte, no una puerta: no puede tumbar la noche.
 *
 * El resumen corre DESPUÉS del push, bajo `set -euo pipefail`, y cuando la
 * pasada no fue limpia copia debajo los hallazgos de `check:runs` con un `grep`.
 * Pero el veredicto no sale sólo del manifiesto: un mapa parcial, el backend de
 * texto caído o un `verify:pleno-claims` que falla (#227) lo ponen igual, con un
 * parte que puede no traer un solo hallazgo. Ese `grep` no encuentra nada, sale
 * 1, y la tubería entera salía 1 en su último renglón con los datos ya
 * publicados — lo que el `--soft` de ese bloque promete que no pasa. Medido el
 * 04-10-2026.
 */
describe('hallazgos-pipeline.sh · el resumen final no puede tumbar la noche', () => {
  // El stub del mapa escribe 1 de 3 trozos: un mapa PARCIAL, que pone el
  // veredicto sin que el manifiesto diga nada.
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  it('una pasada degradada cuyo parte no trae hallazgos sale 0 y dice por qué no fue limpia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)

    // El reproductor se dio: los datos llegaron a origin, el veredicto lo puso
    // el mapa y no el manifiesto, y la pasada entró en el bloque que copia el
    // parte. Sin esto, un 0 se cumpliría con una noche que nunca llegó ahí.
    expect(r.committed, 'la pasada no llegó a comitear').not.toEqual([])
    expect(r.originHead, 'la pasada no llegó a publicar').toBe(r.head)
    expect(ultima(r.log), r.log).toMatch(/mapa\(s\) parcial/)
    expect(ultima(r.log), 'el parte trajo hallazgos: el grep encuentra y no hay avería').toMatch(
      /manifiesto: 0 error\(es\), 0 aviso\(s\)$/,
    )
    expect(r.log, 'no entró en el bloque del parte').toContain('la pasada NO fue limpia')

    expect(r.status, r.log).toBe(0)
  }, 120_000)

  it('y cuando el parte sí trae hallazgos, los sigue copiando debajo', () => {
    // Que el arreglo no se lleve lo que el bloque existe para decir: callar el
    // grep también sale 0.
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_CHECK_RUNS: [
        '    WARN [low-coverage] extract-speaker-map: 1 de 3 trozo(s)',
        '',
        '[check-runs] 1 run(s) · 0 error(s) · 1 warning(s) · 5 pasada(s) programada(s), 0 vencida(s)',
      ].join('\n'),
    })

    expect(ultima(r.log), r.log).toMatch(/manifiesto: 0 error\(es\), 1 aviso\(s\)/)
    const iCabecera = r.log.indexOf('la pasada NO fue limpia')
    expect(iCabecera, 'no entró en el bloque del parte').toBeGreaterThan(-1)
    // El parte va a una variable: el hallazgo sólo llega al log si el resumen
    // lo copia.
    expect(
      r.log.indexOf('WARN [low-coverage]', iCabecera),
      'el resumen dejó de copiar los hallazgos del parte',
    ).toBeGreaterThan(iCabecera)
    expect(r.status, r.log).toBe(0)
  }, 120_000)
})

/**
 * Cada número del parte dice lo que mide.
 *
 * La pasada contaba con uno solo, `NEW`: las extracciones de claims que
 * terminaban bien, tanto la de un pleno recién transcrito como la
 * re-extracción tras un mapa de hablantes. La última línea y el asunto del
 * commit lo llamaban «transcribed». Del 28-08 al 28-09-2026, doce commits de
 * esta tubería dijeron «1 pleno(s) transcribed» o «2» sin añadir una sola
 * transcripción —eran noches de mapa y re-extracción: 39806caa, 94359907,
 * 5ee8c1c1, 851d82e6…— y 4c92cf31 dijo «2» con una. Al revés, por
 * construcción, una transcripción cuya extracción fallaba se publicaba bajo
 * «0 pleno(s) transcribed»; de ese caso no consta ninguno.
 *
 * La puerta de `verify:pleno-claims` y del sello sigue contando extracciones,
 * que es lo que necesita: una transcripción sin extraer no ha movido un solo
 * claim que verificar.
 *
 * Lo esperado va a mano en la tabla, y se coteja además con lo que trae el
 * commit, que es como se midió la avería: transcripciones añadidas bajo
 * public/data/pleno-transcripts y mapas bajo pleno-speaker-map.
 */
describe('hallazgos-pipeline.sh · cada recuento del parte dice lo que mide', () => {
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  /** El número que una línea pone delante de cada trabajo; null si no lo nombra. */
  const RECUENTOS = {
    transcritos: /(\d+) (?:pleno\(s\) )?transcribed\b/,
    extraidos: /(\d+) extracted\b/,
    mapas: /(\d+) speaker map\(s\)/,
    reextraidos: /(\d+) re-extracted\b/,
    reunidos: /(\d+) re-joined\b/,
  }
  type Recuentos = Record<keyof typeof RECUENTOS, number | null>
  const leer = (linea: string): Recuentos => {
    const cifra = (re: RegExp) => {
      const m = linea.match(re)
      return m ? Number(m[1]) : null
    }
    return {
      transcritos: cifra(RECUENTOS.transcritos),
      extraidos: cifra(RECUENTOS.extraidos),
      mapas: cifra(RECUENTOS.mapas),
      reextraidos: cifra(RECUENTOS.reextraidos),
      reunidos: cifra(RECUENTOS.reunidos),
    }
  }

  /** Ficheros bajo `prefijo` que trae el commit de la pasada. */
  const enCommit = (r: RunResult, prefijo: string) =>
    r.committed.filter((p) => p.startsWith(prefijo)).length

  /**
   * Da vídeo al pleno del arenero y lo publica en origin, para que el brazo de
   * la transcripción tenga trabajo: por defecto ningún pleno lo tiene.
   * Devuelve STUB_NOOP porque sin él el stub de scrape:pleno-videos reescribe
   * el índice, y el vídeo desaparece antes de la consulta del backlog.
   */
  function conVideo(dir: string): Record<string, string> {
    writeFileSync(
      join(dir, 'public/data/pleno-videos.json'),
      '{"items":[{"id":"video-p1","plenoDate":"2020-01-01"}]}\n',
    )
    git(dir, 'add', '--', 'public/data/pleno-videos.json')
    git(dir, 'commit', '-qm', 'arenero: el pleno p1 tiene vídeo')
    git(dir, 'push', '-q', 'origin', 'main')
    return { STUB_NOOP: '1' }
  }

  const casos: Array<{
    caso: string
    preparar: (dir: string) => Record<string, string>
    /** Renglones que prueban que el caso se dio de verdad. */
    pruebas: string[]
    esperado: Recuentos
    verifica: boolean
  }> = [
    {
      caso: 'una noche de mapa y re-extracción no dice que transcribió',
      // Sin nada publicado de la sesión: sólo ésas se re-extraen.
      preparar: (dir) => {
        writeFileSync(join(dir, 'public/data/pleno-claims-verified.json'), '{"items":[]}\n')
        return { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
      },
      pruebas: [
        '[stub] wrote pleno-speaker-map/sandboxpleno.json',
        'claims re-extracted with map attribution',
      ],
      esperado: { transcritos: 0, extraidos: 0, mapas: 1, reextraidos: 1, reunidos: 0 },
      verifica: true,
    },
    {
      caso: 'una noche de mapa sobre una sesión publicada la re-une, y lo dice aparte',
      // El arenero sin pleno-claims-verified.json cuenta la sesión como
      // publicada («ante la duda, 1»).
      preparar: () => ({ GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }),
      pruebas: [
        '[stub] wrote pleno-speaker-map/sandboxpleno.json',
        '✓ sandboxpleno re-unida con su mapa',
      ],
      esperado: { transcritos: 0, extraidos: 0, mapas: 1, reextraidos: 0, reunidos: 1 },
      verifica: true,
    },
    {
      caso: 'una noche de transcripción lo dice, con su extracción aparte',
      preparar: conVideo,
      pruebas: ['[stub] ran transcribe-pleno p1', '✓ p1 claims extracted'],
      esperado: { transcritos: 1, extraidos: 1, mapas: 0, reextraidos: 0, reunidos: 0 },
      verifica: true,
    },
    {
      caso: 'una transcripción cuya extracción falla cuenta como transcrita, y no se verifica',
      preparar: (dir) => ({ ...conVideo(dir), STUB_FAIL: 'extract:pleno-claims' }),
      pruebas: ['[stub] ran transcribe-pleno p1', 'warn: claim extract failed for p1'],
      esperado: { transcritos: 1, extraidos: 0, mapas: 0, reextraidos: 0, reunidos: 0 },
      verifica: false,
    },
  ]

  for (const { caso, preparar, pruebas, esperado, verifica } of casos) {
    it(`${caso}`, () => {
      const dir = makeSandbox()
      const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', preparar(dir))

      // El reproductor se dio: lo que el caso dice que pasó, pasó, y el commit
      // lo trae. Sin esto, un 0 se cumpliría con una noche que no hizo nada.
      for (const p of pruebas) expect(r.log, `no consta «${p}»`).toContain(p)
      expect(r.status, r.log).toBe(0)
      const trae = `el commit trae:\n${r.committed.join('\n')}\n`
      expect(enCommit(r, 'public/data/pleno-transcripts/'), `transcripciones · ${trae}`).toBe(
        esperado.transcritos,
      )
      expect(enCommit(r, 'pleno-speaker-map/'), `mapas · ${trae}`).toBe(esperado.mapas)

      // Lo que se afirma: cada trabajo con su número, en los dos renglones que
      // alguien lee — el asunto del commit y la última línea del log.
      expect(leer(r.subject), r.subject).toEqual(esperado)
      expect(leer(ultima(r.log)), ultima(r.log)).toEqual(esperado)
      // Y la puerta de verify sigue en las extracciones, vengan de donde vengan.
      expect(
        r.log.includes('[stub] ran verify:pleno-claims'),
        verifica ? 'hubo extracción y no se verificó' : 'se verificó sin una sola extracción',
      ).toBe(verifica)
    }, 120_000)
  }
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

/**
 * Decisión 4.4 del plan de plenos (22-11-2026). En veda electoral el brazo del
 * mapa de voces no corre: el mapa decide a qué grupo se atribuye cada cita de un
 * candidato. Y haya veda o no, como mucho REATRIBUCION_MAX (2) sesiones ya
 * publicadas reciben grupos por pasada, para que una versión mala del mapa no
 * vuelva a etiquetar decenas de sesiones en una noche.
 *
 * Desde el 23-11-2026 una sesión publicada no se re-extrae: se re-une con
 * `reunir:atribucion`, porque la guarda de huérfanas niega la re-extracción de
 * toda sesión citada por un hallazgo y la sesión se quedaba sin grupo para
 * siempre. La re-extracción queda para las que no tienen nada publicado.
 */
describe('hallazgos-pipeline.sh · veda electoral y tope de re-atribución', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '8' }
  const cuenta = (log: string, re: RegExp) => log.split('\n').filter((l) => re.test(l)).length
  const REEXTRAIDA = /claims re-extracted with map attribution/
  const REUNIDA = /re-unida con su mapa/
  const EN_ESPERA_POR_TOPE = /re-unión EN ESPERA \(tope/

  it('sin veda el brazo del mapa corre (control: si no, lo de abajo no prueba nada)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    expect(r.log).toMatch(/veda electoral: no/)
    expect(r.log).toMatch(/\[stub\] wrote pleno-speaker-map\/sandboxpleno\.json/)
  }, 120_000)

  it('en veda no se mapea ni se re-atribuye nada', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_VEDA: '2027-05-24' })
    expect(r.log).toMatch(/veda electoral: 2027-05-24/)
    expect(r.log).toMatch(/veda electoral hasta 2027-05-24/)
    expect(r.log).not.toMatch(/\[stub\] wrote pleno-speaker-map/)
  }, 120_000)

  it('si no se sabe si hay veda, se trata como veda', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_FAIL: 'veda:activa' })
    // Sólo un `veda:activa` que sale !=0 da este texto: prueba que el fallo se inyectó.
    expect(r.log, 'el fallo inyectado no se dio').toMatch(
      /veda electoral: desconocida \(veda:activa falló\)/,
    )
    expect(r.log).toMatch(/veda electoral hasta desconocida/)
    expect(r.log).not.toMatch(/\[stub\] wrote pleno-speaker-map/)
  }, 120_000)

  it('re-une como mucho 2 sesiones publicadas por pasada; las demás conservan el mapa', () => {
    const ids = ['s1', 's2', 's3', 's4']
    const dir = makeSandbox({ publicadas: ids })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: ids.join(' '),
    })
    for (const id of ids) expect(r.log).toContain(`[stub] wrote pleno-speaker-map/${id}.json`)
    expect(cuenta(r.log, REUNIDA)).toBe(2)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(2)
    // Una sesión publicada ya no se re-extrae: la guarda de huérfanas lo negaría.
    expect(cuenta(r.log, REEXTRAIDA)).toBe(0)
    expect(r.log).not.toContain('[stub] ran extract:pleno-claims')
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 2 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 0 fallida\(s\) · 2 en espera por el tope/,
    )
    // Con lo que la tubería le pasa: escribir, una sesión, tope 1 por llamada.
    expect(readFileSync(join(dir, '.stub-reunir-args'), 'utf8').trim().split('\n')).toEqual([
      '--write --max 1 --pleno s1',
      '--write --max 1 --pleno s2',
    ])
    // Y lo unido se verifica y se sella, que es lo que lo lleva a lo publicado.
    expect(r.log).toMatch(/re-verifying claims \(0 extracted · 0 re-extracted · 2 re-joined\)/)
    expect(r.log).toContain('[stub] ran verify:pleno-claims')
    expect(r.log).toMatch(/· 2 re-joined · /)
    expect(r.committed).toContain('public/data/pleno-claims-suggestions.json')

    // Su mapa ya está completo, así que no vuelven en el backlog: la pasada
    // siguiente las une desde la lista de pendientes.
    const pendientes = join(dir, '.cache/reatribucion-pendiente.txt')
    expect(readFileSync(pendientes, 'utf8').trim().split('\n')).toEqual(['s3', 's4'])
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_BACKLOG: ' ' })
    expect(r2.log).toMatch(/re-atribuciones pendientes de otras pasadas: 2/)
    expect(r2.log).toContain('✓ s3 re-unida con su mapa')
    expect(r2.log).toContain('✓ s4 re-unida con su mapa')
    expect(readFileSync(pendientes, 'utf8').trim()).toBe('')
  }, 240_000)

  it('la re-unión no necesita el backend de texto; la re-extracción sí', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    // Un `claude` que nunca contesta, como en «un backend caído…».
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho "quota" >&2\nexit 1\n')
    chmodSync(join(bin, 'claude'), 0o755)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      PATH: `${bin}:${process.env.PATH}`,
      STUB_BACKLOG: 's1 nueva1',
      LLM_BACKEND: 'claude-code',
    })
    expect(r.log, 'el backend no se dio por caído: la prueba no mide nada').toMatch(
      /DEGRADADA: sin backend de texto/,
    )
    expect(r.log).toContain('✓ s1 re-unida con su mapa')
    expect(r.log).toMatch(/nueva1 mapeado, re-extracción EN ESPERA \(sin backend de texto\)/)
  }, 120_000)

  it('cada desenlace de la re-unión se cuenta aparte y sólo «unida» y «nada» salen de la lista', () => {
    const dir = makeSandbox({ publicadas: ['a', 'b', 'c', 'd'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 'a b c',
      STUB_REUNE_NADA: 'a',
      STUB_REUNE_SIN_COTEJO: 'b',
      REATRIBUCION_MAX: '5',
    })
    expect(r.log).toMatch(/a: re-unión sin nada que unir/)
    expect(r.log).toMatch(/b: re-unión NO INTENTADA/)
    expect(r.log).toContain('✓ c re-unida con su mapa')
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 1 unida\(s\) · 1 sin nada que unir · 1 no intentada\(s\) · 0 fallida\(s\) · 0 en espera por el tope/,
    )
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('b')
  }, 120_000)

  it('una re-unión que falla no gasta tope, no tumba la noche y sigue en la lista', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1',
      STUB_FAIL: 'reunir:atribucion',
    })
    expect(r.status).toBe(0)
    expect(r.log).toMatch(/ABORTADO: stub/)
    expect(r.log).toMatch(/reunir:atribucion falló para s1/)
    expect(r.log).toMatch(
      /0 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 1 fallida\(s\)/,
    )
    expect(r.log).toMatch(/no new extractions — skipping verify/)
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('s1')
  }, 120_000)

  it('una noche sin nada que unir lo dice, a cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_BACKLOG: ' ' })
    expect(r.log).toMatch(/speaker-map backlog: none/)
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 0 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 0 fallida\(s\) · 0 en espera por el tope/,
    )
  }, 120_000)

  it('una re-extracción que una guarda deja sin efecto sigue en la lista', () => {
    // Sólo llega aquí una sesión SIN nada publicado: las publicadas se re-unen.
    const dir = makeSandbox({ publicadas: [] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 'n1 n2',
      STUB_PRESERVA: 'n1',
    })
    expect(r.log).toMatch(/n1 PRESERVED — stub/)
    expect(r.log).toMatch(/n1: re-extracción SIN EFECTO/)
    expect(r.log).toContain('✓ n2 claims re-extracted')
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('n1')
  }, 120_000)

  it('un tope que no es un número se lee como 0, no como «sin tope»', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1',
      REATRIBUCION_MAX: 'dos',
    })
    expect(r.log).toMatch(/REATRIBUCION_MAX=dos no es un número/)
    expect(cuenta(r.log, REUNIDA)).toBe(0)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(1)
  }, 120_000)

  it('el tope no frena las sesiones que aún no tienen nada publicado', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1 nueva1 nueva2',
      REATRIBUCION_MAX: '0',
    })
    expect(cuenta(r.log, REEXTRAIDA)).toBe(2)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(1)
    expect(r.log).toMatch(/s1 mapeado, re-unión EN ESPERA \(tope/)
  }, 120_000)
})

/**
 * Paso 0.2 del plan de plenos (22-11-2026). El 19-11 el sondeo de las 09:30
 * pasó, la sesión OAuth de claude caducó mientras se transcribía 51k7yx y la
 * sesión más reciente se quedó sin declaraciones: nada volvía a intentarlo. Ahora
 * el sondeo se repite antes de cada extracción, y una pasada de recuperación
 * extrae las transcritas que siguen sin declaraciones, una por pasada.
 */
describe('hallazgos-pipeline.sh · recuperación de extracciones y re-sondeo', () => {
  const cuenta = (log: string, re: RegExp) => log.split('\n').filter((l) => re.test(l)).length
  /** Un `claude` que contesta las primeras `ok` veces y luego no. */
  function claudeQueCaduca(dir: string, ok: number): Record<string, string> {
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    const n = join(dir, '.claude-llamadas')
    writeFileSync(
      join(bin, 'claude'),
      `#!/bin/sh\nn=$(cat "${n}" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "${n}"\n` +
        `if [ $n -le ${ok} ]; then echo ok; exit 0; fi\n` +
        `echo "Failed to authenticate: OAuth session expired and could not be refreshed" >&2; exit 1\n`,
    )
    chmodSync(join(bin, 'claude'), 0o755)
    return { PATH: `${bin}:${process.env.PATH}`, LLM_BACKEND: 'claude-code' }
  }

  it('recupera la más reciente, una por pasada, y lo cuenta en la última línea', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva vieja',
      STUB_DECLARA: 'nueva',
    })
    expect(r.log).toMatch(/recuperación: 2 sesión\(es\) por extraer o completar/)
    expect(r.log).toContain('✓ nueva recuperada: 1 declaración(es)')
    expect(r.log).not.toMatch(/recuperando la extracción de vieja/)
    expect(r.log).toMatch(/recuperación: tope alcanzado/)
    expect(r.log).toMatch(/done · .*\(1 recuperada\(s\)\)/)
  }, 120_000)

  it('sin nada pendiente lo dice (control: la consulta corrió)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {})
    expect(r.log).toMatch(/recuperación: ninguna sesión transcrita espera extracción/)
    // Y pide la constancia: sin ella, `check:runs` lee esta pasada como perdida.
    expect(readFileSync(join(dir, '.stub-cola-args'), 'utf8')).toContain('--constancia')
  }, 120_000)

  it('una sesión que no da declaraciones con claude vivo sale de la cola a los FALLOS_MAX intentos', () => {
    const dir = makeSandbox()
    const env = { STUB_PENDIENTES: 'vacia', FALLOS_MAX: '2' }
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r1.log).toMatch(/recuperando la extracción de vacia/)
    expect(r1.log).toMatch(/la recuperación de vacia no se completó \(intento 1 de 2/)
    expect(readFileSync(join(dir, '.cache/extraccion-fallos.txt'), 'utf8').trim()).toBe('vacia 1')
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r2.log).toMatch(/⚠ vacia: 2 recuperaciones sin completarse con claude vivo/)
    expect(readFileSync(join(dir, '.cache/extraccion-sin-declaraciones.txt'), 'utf8').trim()).toBe(
      'vacia',
    )
    expect(readFileSync(join(dir, '.cache/extraccion-fallos.txt'), 'utf8').trim()).toBe('')
  }, 240_000)

  it('un fallo con claude caído después no cuenta como intento de la sesión', () => {
    const dir = makeSandbox()
    // 1: 09:30 · 2: antes de recuperar · 3: tras el fallo (ya no contesta).
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 2),
      STUB_PENDIENTES: 'nueva',
    })
    expect(r.log).toMatch(/recuperando la extracción de nueva/)
    expect(r.log).toMatch(/quedó incompleta con claude caído — no cuenta como intento/)
    expect(existsSync(join(dir, '.cache/extraccion-fallos.txt'))).toBe(false)
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBe(3)
  }, 120_000)

  it('una extracción a medias se apunta, vuelve a la cola y sale de la lista al completarse', () => {
    const dir = makeSandbox()
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
      STUB_PARCIAL: 'nueva',
    })
    expect(r1.log).toMatch(/⚠ nueva extraída a medias/)
    expect(r1.log).toContain('✓ nueva recuperada: 1 declaración(es) — aún a medias')
    const parciales = join(dir, '.cache/extraccion-parcial.txt')
    expect(readFileSync(parciales, 'utf8').trim()).toBe('nueva')
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(r2.log).toContain('✓ nueva recuperada: 1 declaración(es)')
    expect(r2.log).not.toMatch(/aún a medias/)
    expect(readFileSync(parciales, 'utf8').trim()).toBe('')
  }, 240_000)

  it('una que se queda a medias en cada pasada también sale de la cola a los FALLOS_MAX', () => {
    const dir = makeSandbox()
    const env = {
      STUB_PENDIENTES: 'terca',
      STUB_DECLARA: 'terca',
      STUB_PARCIAL: 'terca',
      FALLOS_MAX: '2',
    }
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r1.log).toContain('✓ terca recuperada: 1 declaración(es) — aún a medias')
    expect(r1.log).toMatch(/recuperación de terca no se completó \(intento 1 de 2.*a medias/)
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r2.log).toMatch(/⚠ terca: 2 recuperaciones sin completarse/)
    expect(readFileSync(join(dir, '.cache/extraccion-sin-declaraciones.txt'), 'utf8').trim()).toBe(
      'terca',
    )
    expect(readFileSync(join(dir, '.cache/extraccion-parcial.txt'), 'utf8').trim()).toBe('')
  }, 240_000)

  it('RECUPERA_MAX=0 la apaga y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      RECUPERA_MAX: '0',
    })
    expect(r.log).toMatch(/recuperación: RECUPERA_MAX=0 — apagada/)
    expect(r.log).not.toMatch(/recuperando la extracción/)
  }, 120_000)

  it('si la consulta falla, la pasada sigue y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { STUB_FAIL: 'extraccion:pendiente' })
    expect(r.log).toMatch(/warn: extraccion:pendiente falló/)
    expect(r.log).toMatch(/done ·/)
  }, 120_000)

  it('si claude caduca a mitad de pasada, la recuperación espera y la pasada queda DEGRADADA', () => {
    const dir = makeSandbox()
    // 1 = el sondeo de las 09:30 pasa; el de antes de extraer, no.
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 1),
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(r.log).toMatch(
      /claude-code dejó de contestar a mitad de pasada — Failed to authenticate/,
    )
    expect(r.log).toMatch(/recuperación de nueva EN ESPERA/)
    expect(r.log).not.toMatch(/recuperando la extracción de nueva/)
    expect(r.log).toMatch(/done · .*DEGRADADA/)
    // Exactamente dos sondeos: el de las 09:30 y el de antes de recuperar. Si
    // alguien añade otro antes, `ok=1` dejaría de modelar lo que dice.
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBe(2)
  }, 120_000)

  it('con claude vivo en los dos sondeos, sí recupera (control del anterior)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 99),
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(cuenta(r.log, /dejó de contestar a mitad de pasada/)).toBe(0)
    expect(r.log).toContain('✓ nueva recuperada')
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBeGreaterThanOrEqual(2)
  }, 120_000)

  /** El pleno p1 tiene vídeo: el bucle de transcripción lo transcribe. */
  function conVideoP1(dir: string): void {
    writeFileSync(
      join(dir, 'public/data/pleno-videos.json'),
      '{"items":[{"id":"video-p1","plenoDate":"2020-01-01"}]}\n',
    )
    git(dir, 'add', '--', 'public/data/pleno-videos.json')
    git(dir, 'commit', '-qm', 'arenero: el pleno p1 tiene vídeo')
    git(dir, 'push', '-q', 'origin', 'main')
  }

  it('el 19-11: claude caduca tras transcribir — la extracción espera y no se transcribe más', () => {
    const dir = makeSandbox()
    conVideoP1(dir)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 1),
      STUB_NOOP: '1',
    })
    expect(r.log, 'no llegó a transcribir p1').toMatch(/transcribing p1/)
    expect(r.log).toMatch(/p1 transcrito; extracción EN ESPERA \(claude no contesta\)/)
    expect(r.log).not.toMatch(/extracting claims from p1/)
    expect(r.log).not.toMatch(/extracting vote suggestions for p1/)
  }, 120_000)

  it('con claude vivo extrae lo que transcribe, y la recuperación no repite esa sesión', () => {
    const dir = makeSandbox()
    conVideoP1(dir)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_NOOP: '1',
      STUB_PENDIENTES: 'p1 otra',
      STUB_DECLARA: 'otra',
    })
    expect(r.log).toMatch(/extracting claims from p1/)
    expect(r.log).toMatch(/recuperando la extracción de otra/)
    expect(r.log).not.toMatch(/recuperando la extracción de p1/)
    expect(r.log).toMatch(/extracting vote suggestions for otra/)
  }, 120_000)
})

/**
 * El parte de la pasada (pasos 0.3 y 0.4, 22-11-2026). «DEGRADADO» lo pone ahora
 * `rendimiento:plenos` cuando la pasada fue a peor que la anterior —no cualquier
 * aviso del manifiesto, que lo traían todas—, el renglón de rendimiento sale
 * también las noches en que nada cambió, y al salir la pasada deja la marca que
 * dispara el parte de salud.
 */
describe('hallazgos-pipeline.sh · el parte de la pasada', () => {
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''
  const args = (dir: string) => {
    try {
      return readFileSync(join(dir, '.stub-rendimiento-args'), 'utf8')
    } catch {
      return ''
    }
  }
  const marca = (dir: string) => existsSync(join(dir, '.cache/parte-tras-plenos/marca'))
  const LIMPIA = { STUB_BACKLOG: ' ' }

  it('una pasada con avisos en el manifiesto y sin ir a peor ya no dice DEGRADADO, pero los cuenta y los copia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_CHECK_RUNS: [
        '    WARN [low-coverage] extract-pleno-claims: 3 ventanas',
        '',
        '[check-runs] 1 run(s) · 0 error(s) · 1 warning(s) · 5 pasada(s) programada(s), 0 vencida(s)',
      ].join('\n'),
    })
    expect(r.status, r.log).toBe(0)
    // El reproductor: la pasada llegó al resumen y el manifiesto traía un aviso.
    expect(ultima(r.log), r.log).toMatch(/manifiesto: 0 error\(es\), 1 aviso\(s\)/)
    expect(ultima(r.log)).not.toMatch(/DEGRADAD/)
    expect(r.log).not.toContain('la pasada NO fue limpia')
    expect(r.log).toContain('lo que trae el manifiesto')
    expect(r.log).toContain('WARN [low-coverage]')
    expect(r.log).toMatch(/rendimiento · arenero/)
    expect(r.log).toMatch(/veredicto: sin comparar/)
    // Y le pasó el recuento de errores para comparar.
    expect(args(dir)).toMatch(/--comparar \.cache\/rendimiento-plenos\.json --errores-manifiesto 0/)
  }, 120_000)

  it('cuando va a peor, DEGRADADO sale en la última línea y la pasada no es limpia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_VEREDICTO: 'DEGRADADO — bajó desde la pasada anterior: extraídas con grupo 188→150',
    })
    expect(r.status, r.log).toBe(0)
    expect(ultima(r.log), r.log).toMatch(
      /· DEGRADADO — bajó desde la pasada anterior: extraídas con grupo 188→150/,
    )
    expect(r.log).toContain('la pasada NO fue limpia')
  }, 120_000)

  it('SIN AVANCE va en la línea, con su racha, pero no la ensucia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_VEREDICTO: 'SIN AVANCE (3 pasada(s) seguidas, desde 2026-11-12) — 17 sesión(es)',
    })
    expect(ultima(r.log), r.log).toMatch(/· SIN AVANCE \(3 pasada/)
    expect(r.log).not.toContain('la pasada NO fue limpia')
  }, 120_000)

  it('un check:runs que no contesta es «sin leer» y no se compara como un cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_FAIL: 'check:runs',
    })
    expect(r.status, r.log).toBe(0)
    expect(ultima(r.log), r.log).toMatch(/manifiesto sin leer/)
    expect(args(dir)).toMatch(/--errores-manifiesto \?/)
  }, 120_000)

  it('sin manifiestos en la ventana lo dice, y tampoco es un cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_CHECK_RUNS:
        '[check-runs] no instrumented runs in the last 6h (0 manifest(s) on disk in total)',
    })
    expect(ultima(r.log), r.log).toMatch(/sin manifiestos en la ventana/)
    expect(args(dir)).toMatch(/--errores-manifiesto \?/)
  }, 120_000)

  it('si rendimiento:plenos falla, la pasada sale 0 y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_FAIL: 'rendimiento:plenos',
    })
    expect(r.status, r.log).toBe(0)
    expect(r.log).toMatch(/rendimiento · sin leer \(rendimiento:plenos no contestó\)/)
    expect(r.log).toMatch(/veredicto: sin comparar \(rendimiento:plenos no contestó\)/)
  }, 120_000)

  it('una noche en que nada cambió también lleva el renglón y el veredicto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('nothing changed — done (no commit)')
    expect(r.committed).toEqual([])
    expect(r.log).toMatch(/manifiesto: 0 error\(es\), 0 aviso\(s\) · veredicto: sin comparar/)
    expect(r.log).toMatch(/rendimiento · arenero/)
  }, 120_000)

  it('al salir deja la marca del parte de salud, también si nada cambió', () => {
    for (const env of [LIMPIA, { ...LIMPIA, STUB_NOOP: '1' }]) {
      const dir = makeSandbox()
      expect(marca(dir)).toBe(false)
      const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
      expect(r.status, r.log).toBe(0)
      expect(marca(dir), r.log).toBe(true)
      expect(r.log).toContain('parte de salud: marca escrita')
    }
  }, 240_000)

  it('y también cuando la pasada falla (set -e): ése es el día que más falta hace', () => {
    // Un remoto roto saca la pasada en el pull, después de tomar el cerrojo.
    const dir = makeSandbox({ brokenRemote: true })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.status, 'la pasada no falló: esto no prueba nada').not.toBe(0)
    expect(marca(dir), r.log).toBe(true)
  }, 120_000)

  it('la marca se mueve encima, así que el directorio vigilado cambia en CADA pasada', () => {
    // WatchPaths vigila el directorio: reescribir en su sitio un fichero que ya
    // existe no lo cambia, y sólo la primera pasada habría lanzado el parte.
    const dir = makeSandbox()
    const d = join(dir, '.cache/parte-tras-plenos')
    runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    const antes = statSync(d).mtimeMs
    const inodo = statSync(join(d, 'marca')).ino
    // Atrás en el tiempo, para que la segunda pasada no caiga en el mismo instante.
    const viejo = new Date(Date.now() - 3_600_000)
    utimesSync(d, viejo, viejo)
    runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    expect(statSync(d).mtimeMs).toBeGreaterThan(viejo.getTime())
    expect(statSync(d).mtimeMs).toBeGreaterThanOrEqual(antes - 1000)
    expect(statSync(join(d, 'marca')).ino, 'la marca se reescribió en su sitio').not.toBe(inodo)
    expect(readdirSync(d)).toEqual(['marca'])
  }, 240_000)

  it('una señal a mitad de pasada: sale 143, suelta el cerrojo y NO deja marca', async () => {
    const dir = makeSandbox()
    const hijo = spawn('/bin/bash', [join(dir, 'scripts/hallazgos-pipeline.sh')], {
      cwd: dir,
      env: {
        ...process.env,
        HOME: dir,
        LLM_BACKEND: 'stub',
        CLAUDE_CODE_BIN: '/nonexistent-disabled',
        MAX_PLENOS: '1',
        STUB_BACKLOG: ' ',
        STUB_DUERME_EN: 'scrape:pleno-videos',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let log = ''
    hijo.stdout.on('data', (b) => (log += b))
    for (let i = 0; i < 400 && !existsSync(join(dir, '.stub-durmiendo')); i++)
      await new Promise((r) => setTimeout(r, 50))
    expect(existsSync(join(dir, '.stub-durmiendo')), 'la tubería no llegó al paso').toBe(true)
    expect(existsSync(join(dir, 'scripts/.hallazgos-pipeline.lock/pid'))).toBe(true)
    hijo.kill('SIGTERM')
    const codigo = await new Promise<number | null>((r) => hijo.on('exit', (c) => r(c)))
    expect(codigo, log).toBe(143)
    expect(marca(dir), log).toBe(false)
    expect(existsSync(join(dir, 'scripts/.hallazgos-pipeline.lock')), 'el cerrojo se quedó').toBe(
      false,
    )
    expect(log).toContain('NO se lanza — la pasada murió por una señal')
  }, 120_000)

  it('un cerrojo con el pid de una pasada muerta se toma en el acto, sin esperar seis horas', () => {
    const dir = makeSandbox()
    const lk = join(dir, 'scripts/.hallazgos-pipeline.lock')
    mkdirSync(lk)
    // Un pid que no es de nadie vivo: el de un proceso que ya terminó.
    const muerto = execFileSync('/bin/bash', ['-c', 'echo $$'], { encoding: 'utf8' }).trim()
    writeFileSync(join(lk, 'pid'), `${muerto}\n`)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.log).toContain('stealing stale lock')
    expect(r.status, r.log).toBe(0)
    expect(marca(dir)).toBe(true)
  }, 120_000)

  it('una noche en que nada cambió también copia los renglones del manifiesto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_NOOP: '1',
      STUB_CHECK_RUNS:
        '    ERROR [no-work] extract-pleno-claims: 0 llamadas\n\n[check-runs] 1 run(s) · 1 error(s)',
      STUB_VEREDICTO: 'DEGRADADO — errores del manifiesto 0→1',
    })
    expect(r.log).toContain('nothing changed — done (no commit)')
    expect(r.log).toContain('la pasada NO fue limpia')
    expect(r.log).toMatch(/ {3}ERROR \[no-work\]/)
  }, 120_000)

  it('una pasada que no tomó el cerrojo no deja marca', () => {
    const dir = makeSandbox()
    mkdirSync(join(dir, 'scripts/.hallazgos-pipeline.lock'))
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.log).toContain('another run holds the lock')
    expect(marca(dir)).toBe(false)
  }, 120_000)
})

/**
 * El arenero de las tuberías desatendidas: un repositorio git de verdad con su
 * origin, los guiones que se publican y cada paso sustituido por un stub que se
 * alcanza por un `npm run` real. Por qué se hace así, en la cabecera de
 * `tests/scripts/cron-git-safety.test.ts`.
 *
 * Vive aparte porque sus pruebas van en cuatro ficheros. Eran uno, y vitest
 * reparte FICHEROS entre trabajadores: las 118 corrían en fila en un solo
 * trabajador, 348 s de los 601 que tardó la suite en un runner lento
 * (ejecución 52131402985, 27-12-2026). Ninguna mitad de `unidad` podía acabar
 * antes que ese fichero, por muchos runners que se añadieran.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll } from 'vitest'
import { rutasDerivadas } from '../../scripts/refresh'

export const REPO = resolve(__dirname, '../..')

/** The shipped cron scripts under test, by sandbox-relative path. */
const SCRIPTS = [
  'scripts/auto-curate-promises-daily.sh',
  'scripts/auto-curate-weekly.sh',
  'scripts/hallazgos-pipeline.sh',
  'scripts/press-lab-pipeline.sh',
  'scripts/scrape-ci-blocked.sh',
  'scripts/lib/cron-git.sh',
  'scripts/lib/claude-probe.sh',
  'scripts/lib/sesiones-con-datos-retirados.txt',
]

/** The file a concurrent subagent had staged when f182c61 swept it up. */
export const STRANGER = 'tests/encaje-credencial.test.jsx'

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
  // Escribe también metro-dia.json; al arenero le basta con uno.
  'scrape:fgv-gtfs': 'public/data/metro-schedule.json',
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

export const sandboxes: string[] = []

export function git(dir: string, ...args: string[]): string {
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

export function makeSandbox(opts: SandboxOpts = {}): string {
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

export interface RunResult {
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

export function runScript(
  dir: string,
  script: string,
  env: Record<string, string> = {},
): RunResult {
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
export function plantStranger(dir: string): void {
  writeFileSync(join(dir, STRANGER), "it('encaje declarado', () => {})\n")
}

/** Tip of a local branch, or '' when it does not exist. */
export function tip(dir: string, ref: string): string {
  try {
    return git(dir, 'rev-parse', ref).trim()
  } catch {
    return ''
  }
}

/** Porcelain status lines for a path — proof the run's output survived. */
export function statusOf(dir: string, path: string): string {
  return git(dir, 'status', '--porcelain', '--', path).trim()
}

/**
 * Put origin/main one commit ahead of local main, so the opening
 * `git pull --rebase` has something real to do — and something real to break
 * if it fires on the wrong branch. `reset --hard` writes no
 * `checkout: moving from` reflog entry, so the setup cannot itself trip the
 * switch counter.
 */
export function advanceOrigin(dir: string): void {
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

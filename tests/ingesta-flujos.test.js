import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { load } from 'js-yaml'

import { CLAVES_MINISTERIO, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { RESPONSE_BLOCS } from '../src/scraper/journalist'
import { SPEAKER_GROUPS, validateSnapshot } from '../src/scraper/pleno-votes'
import { validarReplicas } from '../src/scraper/resultado-replica'
import { codigoDe, extracto, huella, leerReplica } from '../scripts/lib/ingesta-replica'
import { NODE_DE_LOS_PASOS, empaqueta } from './setup/guion-empaquetado'
import { ficheros, leer } from './setup/workflows.js'

/**
 * Del formulario a la réplica publicada —o al voto de pleno—, con los pasos DE CADA WORKFLOW
 * ejecutados: el entorno sale de su `env:` y los guiones de su `run:`.
 *
 * El cuerpo del issue se monta con los rótulos de la propia plantilla. `gh` es de
 * mentira y `npm` lanza las órdenes de verdad en una carpeta temporal, sobre una
 * copia de los datos publicados. Nada de esto prueba GitHub: ni que el evento
 * traiga el cuerpo ni lo que contesta su API.
 *
 * El 27-09-2026 la ingesta de quejas llevaba meses pasando vacíos el rol, la
 * firma y el texto de un paso al siguiente, y rechazaba toda respuesta, sin que
 * nada ejecutara ese tramo.
 */
const datos = (f) => JSON.parse(readFileSync(resolve('public/data', f), 'utf8'))
const RESULTADO = datos('indicadores.json').resultados.items[0]
const FICHA = datos('eficiencia-findings.json').items[0]
const CITA = 'La cifra de este periodo no recoge todavía la última actuación.'

const FLUJOS = {
  'ingest-resultado-responses.yml': {
    plantilla: 'resultado-response',
    escribe: 'resultados-replicas.json',
    texto: 'quote',
    valores: {
      'servicio-id': RESULTADO.servicioRelacionado,
      'resultado-id': RESULTADO.id,
      periodo: RESULTADO.periodo,
      respondente: 'ayuntamiento',
      ministerio: 'no aplica',
    },
  },
  'ingest-eficiencia-responses.yml': {
    plantilla: 'eficiencia-finding-response',
    escribe: 'eficiencia-findings.json',
    texto: 'quote',
    valores: { 'finding-id': FICHA.id, respondente: RESPONDENTES[0], ministerio: 'no aplica' },
  },
  'ingest-finding-responses.yml': {
    plantilla: 'finding-response',
    escribe: 'pleno-findings.json',
    texto: 'quote',
    valores: { 'finding-id': datos('pleno-findings.json').items[0].id, party: SPEAKER_GROUPS[0] },
  },
  'ingest-journalist-responses.yml': {
    plantilla: 'journalist-report-response',
    escribe: 'journalist-reports.json',
    texto: 'quote',
    valores: { 'report-id': datos('journalist-reports.json').items[0].id, from: RESPONSE_BLOCS[0] },
  },
  'ingest-queja-responses.yml': {
    plantilla: 'queja-response',
    escribe: 'quejas-responses.json',
    texto: 'respuesta',
    valores: {
      queja_id: 'Q-ABC12301',
      rol: 'Concejalía responsable',
      firmante: "Concejalía de l'Obra",
    },
  },
}

/** Un voto de pleno no es una réplica: sus campos, y qué pasa al aplicarlo, abajo. */
const VIDEOS = datos('pleno-videos.json').items
const videoDe = (p) => VIDEOS.find((v) => v.plenoDate === p.date)
const ACTAS = datos('pleno-actas.json').items
const actaDe = (p) => ACTAS.find((a) => a.plenoId === p.id)
// Con vídeo y con acta: se pueden citar los dos.
const PLENO = datos('plenos.json').items.find((p) => videoDe(p) && actaDe(p))
const VOTOS = 'ingest-pleno-votes.yml'
const REPLICAS = Object.keys(FLUJOS)
FLUJOS[VOTOS] = {
  plantilla: 'pleno-vote',
  escribe: 'pleno-votes.json',
  texto: 'title',
  valores: {
    'pleno-id': PLENO.id,
    'item-number': '99',
    outcome: 'aprobado',
    votes: 'PSOE:a_favor:11\nPP:en_contra:7',
    'source-url': actaDe(PLENO).url,
    consultado: PLENO.date,
  },
}

const leidos = new Map()
/** El trabajo del workflow, leído una vez: las pruebas lo ejecutan y no lo cambian. */
function trabajoDe(wf) {
  if (!leidos.has(wf)) leidos.set(wf, load(leer(wf)).jobs.ingest)
  return leidos.get(wf)
}
const pasos = (wf) => trabajoDe(wf).steps
const paso = (wf, nombre) => {
  const p = pasos(wf).find((x) => x.name?.startsWith(nombre))
  expect(p, `${wf}: no encuentro el paso «${nombre}»`).toBeTruthy()
  return p
}

/** El cuerpo que escribe GitHub: rótulo, línea en blanco y valor, campo a campo. */
function cuerpo(wf, extra = {}) {
  const { plantilla, texto, valores } = FLUJOS[wf]
  const v = { ...valores, [texto]: CITA, ...extra }
  const campos = load(readFileSync(`.github/ISSUE_TEMPLATE/${plantilla}.yml`, 'utf8')).body.filter(
    (c) => c.id,
  )
  for (const id of Object.keys(v)) expect(campos.map((c) => c.id)).toContain(id)
  return campos
    .map((c) => `### ${c.attributes.label}\n\n${v[c.id] ?? '_No response_'}`)
    .join('\n\n')
}

const temporales = []
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

/** Lo que `$GITHUB_OUTPUT` le pasa al paso siguiente. */
function salidas(texto) {
  const out = {}
  const lineas = texto.split('\n')
  for (let i = 0; i < lineas.length; i++) {
    const suelta = lineas[i].match(/^(\w+)=(.*)$/)
    if (suelta) out[suelta[1]] = suelta[2]
    const m = lineas[i].match(/^(\w+)<<(.+)$/)
    if (!m) continue
    const fin = lineas.indexOf(m[2], i + 1)
    out[m[1]] = lineas.slice(i + 1, fin).join('\n')
    i = fin
  }
  return out
}

/**
 * Las expresiones de Actions que usan estos workflows, sobre un contexto. Una ruta
 * que no existe vale '', como allí; las comparaciones de texto no miran mayúsculas.
 */
function evalua(expr, ctx) {
  const baja = (v) => String(v ?? '').toLowerCase()
  const F = {
    contains: (donde, que) =>
      Array.isArray(donde)
        ? donde.some((x) => baja(x) === baja(que))
        : baja(donde).includes(baja(que)),
    startsWith: (t, con) => baja(t).startsWith(baja(con)),
    fromJSON: JSON.parse,
  }
  const V = (ruta) =>
    ruta
      .split('.')
      .reduce((v, k) => (k === '*' ? v : Array.isArray(v) ? v.map((x) => x[k]) : v?.[k]), ctx) ?? ''
  const js = expr.replace(/'[^']*'|[A-Za-z_][\w.*]*(\s*\()?/g, (t, llamada) => {
    if (t[0] === "'") return t
    if (!llamada) return `V('${t}')`
    const f = t.replace(/\s*\($/, '')
    if (!Object.hasOwn(F, f)) throw new Error(`función sin simular: ${f}`)
    return `F.${f}(`
  })
  return new Function('F', 'V', `return (${js})`)(F, V)
}

const NUMERO = 7
const GIT = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' }
for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete GIT[k]

/** El código que confirma `texto`, y el comentario del workflow que lo enseña. */
function extractoDe(wf, texto, { numero = NUMERO, nonce = '0'.repeat(32) } = {}) {
  const { plantilla } = FLUJOS[wf]
  const campos = leerReplica(texto, plantilla)
  // El día, en Madrid, en que se abrió el issue de mentira.
  if (campos.recibida === '') campos.recibida = '2026-12-01'
  const sha = huella(campos, plantilla, numero)
  return { sha, codigo: codigoDe(nonce, sha), body: extracto(campos, plantilla, sha, nonce) }
}

/** Lo que dura todo el fichero: los programas de mentira y los repositorios de partida. */
const COMUN = realpathSync(mkdtempSync(join(tmpdir(), 'ingesta-comun-')))
afterAll(() => rmSync(COMUN, { recursive: true, force: true }))
const BIN = join(COMUN, 'bin')
mkdirSync(BIN)

/**
 * Los programas de mentira, uno para todas las pruebas: de cada una sólo cambia su
 * carpeta, que es el RUNNER_TEMP del paso. Una que necesite otro lo deja en su `bin/`.
 */
{
  const guion = (n, t) => writeFileSync(join(BIN, n), t, { mode: 0o755 })
  guion('node', NODE_DE_LOS_PASOS)
  // Con `gh-roto` en la carpeta, falla al comentar un fichero y repite lo que traía.
  guion(
    'gh',
    `#!/bin/bash
D="$RUNNER_TEMP"
if [ "$1 $2" = "api graphql" ]; then
  A=
  for a in "$@"; do case "$a" in antes=*) A="-\${a#antes=}" ;; esac; done
  exec cat "$D/api$A.json"
fi
case "$2" in */permission) exec cat "$D/permiso" ;; esac
echo "$@" >> "$D/gh.log"
[ "$2" = comment ] || exit 0
shopt -s nullglob
YA=("$D"/comentario-*)
N="$D/comentario-\${#YA[@]}"
case "$4 $5" in
  "--body-file -") cat > "$N" ;;
  --body-file*) cat "$5" > "$N" ;;
  *) printf '%s' "$5" > "$N" ;;
esac
case "$4" in --body-file)
  if [ -e "$D/gh-roto" ]; then cat "$N" >&2; rm "$N"; exit 4; fi
  cat "$N" >> "$D/gh.log" ;;
esac
`,
  )
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
  // npm run [--silent] <orden> -- <args…>, con la orden que dice package.json.
  const ordenes = Object.entries(scripts)
    .filter(([k]) => /-reply$|^ingesta:replica$|^voto:formulario$|^pleno-vote$/.test(k))
    .map(([k, v]) => [k, v.match(/scripts\/\S+\.ts/)[0]])
  // Los que lanza `empujar-replica.sh` con `npx tsx <carpeta>/<guion>.ts …`.
  const sueltos = ['scripts/voto-ya-publicado.ts', 'scripts/parar-en-veda.ts']
  const paquete = empaqueta([...ordenes.map(([, g]) => g), ...sueltos])
  guion(
    'npm',
    `#!/bin/bash
shift; [ "$1" = "--silent" ] && shift
case "$1" in
  refresh) exit 0 ;;
${ordenes.map(([k, g]) => `  ${k}) g="${paquete(g)}" ;;`).join('\n')}
  *) echo "npm de mentira: no conoce «$1»" >&2; exit 1 ;;
esac
exec "${process.execPath}" "$g" "\${@:3}"
`,
  )
  guion(
    'npx',
    `#!/bin/bash
case "$(basename "$2")" in
${sueltos.map((g) => `  ${basename(g)}) g="${paquete(g)}" ;;`).join('\n')}
  *) echo "npx de mentira: no conoce «$2»" >&2; exit 1 ;;
esac
exec "${process.execPath}" "$g" "\${@:3}"
`,
  )
}

/** El `git` de una carpeta, con la configuración de nadie. */
const gitEn =
  (d) =>
  (...a) =>
    execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], {
      cwd: d,
      env: GIT,
      encoding: 'utf8',
      stdio: 'pipe',
      maxBuffer: 1 << 28,
    })
const PROMESAS = 'public/data/promises.json'
const comiteaEn = (git, mensaje) => {
  git('add', 'public/data', 'scripts')
  git('commit', '-q', '-m', mensaje)
  git('push', '-q', '-u', 'origin', 'main')
}

const partidas = new Map()
/**
 * Un `main` con su remoto, recién comiteado y empujado. Se hace una vez por cada
 * combinación de datos, y cada prueba se lleva su copia.
 */
function partida(wf, frozenUntil, actas) {
  const clave = JSON.stringify([wf, frozenUntil, actas])
  if (partidas.has(clave)) return partidas.get(clave)
  const d = join(COMUN, `partida-${partidas.size}`)
  partidas.set(clave, d)
  mkdirSync(join(d, 'bin'), { recursive: true })
  mkdirSync(join(d, 'scripts'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  const { escribe, plantilla } = FLUJOS[wf]
  for (const f of new Set([
    escribe,
    'indicadores.json',
    'plenos.json',
    'pleno-videos.json',
    'pleno-videos-regmeet.json',
    'pleno-actas.json',
    'officials.json',
    'competencias.json',
  ]))
    if (existsSync(resolve('public/data', f)))
      writeFileSync(join(d, 'public/data', f), readFileSync(resolve('public/data', f)))
  // Su ingesta añade también esta carpeta.
  if (plantilla === 'journalist-report-response') {
    mkdirSync(join(d, 'public/data/journalist-reports'))
    writeFileSync(join(d, 'public/data/journalist-reports/x.json'), '{}')
  }
  writeFileSync(join(d, PROMESAS), JSON.stringify({ frozenUntil }))
  if (actas)
    writeFileSync(join(d, 'public/data/pleno-actas.json'), JSON.stringify({ items: actas }))
  copyFileSync('scripts/empujar-replica.sh', join(d, 'scripts/empujar-replica.sh'))
  writeFileSync(join(d, 'gh.log'), '')

  const git = gitEn(d)
  // Sin los ganchos de ejemplo, que nadie usa y habría que copiar cada vez.
  git('init', '-q', '--template=', '--bare', '-b', 'main', join(d, 'remoto.git'))
  git('init', '-q', '--template=', '-b', 'main')
  git('remote', 'add', 'origin', join(d, 'remoto.git'))
  // Tras cada commit y cada empujón, git mira si toca recoger: aquí no toca nunca.
  for (const donde of ['.git', 'remoto.git'])
    git('--git-dir', join(d, donde), 'config', 'maintenance.auto', 'false')
  git('--git-dir', join(d, 'remoto.git'), 'config', 'receive.autogc', 'false')
  comiteaEn(git, 'x')
  return d
}

/**
 * Un issue, un `main` con su remoto y los programas de mentira. `pasa` es una pasada
 * del workflow entero: el `if:` del trabajo, el de cada paso y los guiones.
 */
function monta(wf, texto, { api = null, frozenUntil = null, ghRoto = false, actas = null } = {}) {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'ingesta-')))
  temporales.push(d)
  const { escribe, plantilla } = FLUJOS[wf]
  const origen = partida(wf, frozenUntil, actas)
  cpSync(origen, d, { recursive: true })
  // El remoto de la copia es el suyo, y no el de la partida.
  const config = join(d, '.git/config')
  writeFileSync(config, readFileSync(config, 'utf8').replaceAll(origen, d))
  if (ghRoto) writeFileSync(join(d, 'gh-roto'), '')
  const remoto = join(d, 'remoto.git')
  const git = gitEn(d)
  const comitea = (mensaje) => comiteaEn(git, mensaje)
  const enMain = (f) => git('--git-dir', remoto, 'show', `main:${f}`)
  const historia = () => git('--git-dir', remoto, 'log', '--format=%s', 'main').trim().split('\n')

  const etiquetas = load(readFileSync(`.github/ISSUE_TEMPLATE/${plantilla}.yml`, 'utf8')).labels
  const issue = {
    numero: NUMERO,
    cuerpo: texto,
    etiquetas: [...etiquetas, 'publicar'],
    comentarios: [],
    permiso: 'admin',
  }

  /** Los comentarios, de cien en cien y desde el último, como la API; lo demás, tal cual. */
  function contesta(crudo) {
    let r
    try {
      r = JSON.parse(crudo)
    } catch {
      // Lo que no es JSON también se contesta.
    }
    const c = r?.data?.repository?.issue?.comments
    if (!c) return writeFileSync(join(d, 'api.json'), crudo)
    const { nodes } = c
    let fin = nodes.length
    for (let cursor = ''; ; cursor = `-${fin}`) {
      const desde = Math.max(0, fin - 100)
      c.nodes = nodes.slice(desde, fin)
      c.pageInfo = { hasPreviousPage: desde > 0, startCursor: String(desde) }
      writeFileSync(join(d, `api${cursor}.json`), JSON.stringify(r))
      if (desde === 0) return
      fin = desde
    }
  }

  const referencia = (f) => (existsSync(join(d, f)) ? readFileSync(join(d, f), 'utf8') : '')
  const enElArbol = () =>
    ['public', 'scripts']
      .flatMap((c) => readdirSync(join(d, c), { recursive: true }).map((f) => join(c, f)))
      .sort()
  /** Todo lo que `actions/checkout` pondría en su sitio: si es igual, no hay nada que bajar. */
  const foto = () =>
    JSON.stringify([
      ...['.git/HEAD', '.git/refs/heads/main', '.git/refs/remotes/origin/main'].map(referencia),
      referencia('remoto.git/refs/heads/main'),
      ...['.git/index', ...enElArbol()].map((f) => {
        const { size, mtimeMs, ctimeMs, ino } = statSync(join(d, f))
        return [f, size, mtimeMs, ctimeMs, ino]
      }),
    ])
  let bajado = foto()
  /** Lo que baja `actions/checkout`, si algo se ha movido desde la última vez. */
  function baja() {
    if (foto() === bajado) return
    git('checkout', '-q', '-f', 'main')
    git('clean', '-fdq', 'public')
    // Quien empuja ya deja puesto `origin/main`: sólo se baja lo que empujó otro.
    if (referencia('remoto.git/refs/heads/main') !== referencia('.git/refs/remotes/origin/main'))
      git('fetch', '-q', 'origin')
    if (referencia('.git/refs/heads/main') !== referencia('.git/refs/remotes/origin/main'))
      git('reset', '-q', '--hard', 'origin/main')
    bajado = foto()
  }

  /** `evento`: 'issues', 'workflow_dispatch' o 'issue_comment'; `dice`, el comentario o el código. */
  function contexto(
    evento,
    { dice = '', asociacion = 'OWNER', esPR = false, etiqueta = 'publicar' },
  ) {
    const event = { sender: { login: 'alguien' }, repository: { default_branch: 'main' } }
    if (evento !== 'workflow_dispatch')
      event.issue = {
        number: issue.numero,
        body: issue.cuerpo,
        labels: issue.etiquetas.map((name) => ({ name })),
        ...(esPR ? { pull_request: { url: 'x' } } : {}),
      }
    if (evento === 'issues') event.label = { name: etiqueta }
    if (evento === 'issue_comment') event.comment = { body: dice, author_association: asociacion }
    return {
      github: { event_name: evento, repository: 'x/y', actor: 'alguien', workflow: wf, event },
      inputs:
        evento === 'workflow_dispatch'
          ? { issue_number: String(issue.numero), confirmacion: dice }
          : undefined,
      secrets: { GITHUB_TOKEN: 'x' },
      steps: {},
    }
  }

  const publicado = () =>
    existsSync(join(d, 'public/data', escribe))
      ? readFileSync(join(d, 'public/data', escribe), 'utf8')
      : null

  function corre(p, ctx, extra = {}) {
    if (p.if && !evalua(p.if, ctx)) return { codigo: null, salida: '', salta: true }
    writeFileSync(join(d, 'salida'), '')
    const suyo = Object.fromEntries(
      Object.entries(p.env ?? {}).map(([k, v]) => [
        k,
        String(v).replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_m, e) => evalua(e, ctx)),
      ]),
    )
    const r = spawnSync('bash', ['-c', p.run], {
      cwd: d,
      encoding: 'utf8',
      env: {
        ...GIT,
        PATH: `${join(d, 'bin')}:${BIN}:${dirname(process.execPath)}:${process.env.PATH}`,
        GITHUB_EVENT_NAME: ctx.github.event_name,
        GITHUB_REPOSITORY: 'x/y',
        GITHUB_OUTPUT: join(d, 'salida'),
        RUNNER_TEMP: d,
        ESPERA: '0',
        // V8 no vuelve a compilar lo que ya compiló para otra prueba.
        NODE_COMPILE_CACHE: join(COMUN, 'v8'),
        ...suyo,
        ...extra,
      },
    })
    if (p.id) ctx.steps[p.id] = { outputs: salidas(readFileSync(join(d, 'salida'), 'utf8')) }
    return { codigo: r.status, salida: `${r.stdout}${r.stderr}` }
  }

  /** Una pasada, hasta el paso `hasta` incluido; sin él, entera. */
  function pasa(evento, opciones = {}, hasta = null) {
    const ctx = contexto(evento, opciones)
    baja()
    writeFileSync(join(d, 'permiso'), issue.permiso)
    contesta(
      api ??
        JSON.stringify({
          data: {
            repository: {
              issue: {
                body: issue.cuerpo,
                createdAt: '2026-11-30T23:30:00Z',
                labels: { nodes: issue.etiquetas.map((name) => ({ name })) },
                comments: { nodes: issue.comentarios },
              },
            },
          },
        }),
    )
    const antes = publicado()
    const nuevos = () =>
      Array.from({ length: 50 }, (_, n) => join(d, `comentario-${n}`)).filter(existsSync)
    const habia = nuevos().length
    const hechos = {}
    const trabajo = trabajoDe(wf)
    if (evalua(trabajo.if, ctx))
      for (const p of trabajo.steps.filter((x) => x.run && !/^npm ci/.test(x.run))) {
        const r = (hechos[p.name.split(' ')[0]] = corre(p, ctx))
        if (r.codigo) break
        if (hasta && p.name.startsWith(hasta)) break
      }
    const suyos = nuevos()
      .slice(habia)
      .map((f) => readFileSync(f, 'utf8'))
    issue.comentarios.push(...suyos.map((body) => ({ body, viewerDidAuthor: true })))
    return {
      ctx,
      hechos,
      antes,
      comentarios: suyos.join('\n\n'),
      publicado: publicado(),
      rojo: Object.values(hechos).some((r) => r.codigo),
    }
  }
  return {
    d,
    issue,
    pasa,
    corre,
    git,
    remoto,
    comitea,
    enMain,
    historia,
    diario: () => readFileSync(join(d, 'gh.log'), 'utf8'),
    veda: (hasta) => {
      git('checkout', '-q', '-f', 'main')
      git('pull', '-q')
      writeFileSync(join(d, PROMESAS), JSON.stringify({ frozenUntil: hasta }))
      comitea('veda')
    },
  }
}

/**
 * Los pasos de leer y aplicar, en la pasada que publica: el extracto de `texto` ya se
 * enseñó y se confirma. Si `texto` no se puede leer, en la que enseña. Con `evento:
 * false`, a mano. `comentados` sustituye a lo que enseñó el workflow.
 */
function ingesta(wf, texto, { evento = true, comentados, ...sitio } = {}) {
  const m = monta(wf, texto, sitio)
  let ex = null
  try {
    ex = extractoDe(wf, texto)
  } catch {
    // No hay extracto que confirmar: se queda en la primera pasada.
  }
  m.issue.comentarios = comentados ?? (ex ? [{ body: ex.body, viewerDidAuthor: true }] : [])
  const p = !ex
    ? m.pasa(evento ? 'issues' : 'workflow_dispatch', {}, 'Apply')
    : evento
      ? m.pasa('issue_comment', { dice: `/publicar ${ex.codigo}` }, 'Apply')
      : m.pasa('workflow_dispatch', { dice: ex.codigo }, 'Apply')
  return {
    ...m,
    ...p,
    corre: (paso, extra) => m.corre(paso, p.ctx, extra),
    leido: p.hechos.Extract,
    campos: p.ctx.steps.parse?.outputs ?? {},
    aplicar: p.hechos.Apply ?? null,
    intacto: p.publicado === p.antes,
  }
}
const T = 60_000
const bien = (r) => expect(r.aplicar?.codigo, r.leido.salida + r.aplicar?.salida).toBe(0)

/** Lo aprobado se publica. */
const pasa = (r) => {
  bien(r)
  expect(r.publicado).toContain(CITA)
}

it('se prueban todas las ingestas que hay', () => {
  expect(Object.keys(FLUJOS).sort()).toEqual(ficheros().filter((f) => /^ingest-/.test(f)))
})

/**
 * El guion que lee es uno y sus pasos son iguales en las seis
 * (`ingesta-aprobacion.test.js`): lo que sólo depende de él se prueba en dos.
 */
const DOS = new Set(['ingest-eficiencia-responses.yml', VOTOS])

describe.each(Object.keys(FLUJOS))('%s', (wf) => {
  const enDos = DOS.has(wf) ? it : () => {}
  const dato = `public/data/${FLUJOS[wf].escribe}`
  const { texto: campoTexto, valores } = FLUJOS[wf]
  const OTRA = 'Un texto cambiado que nadie ha aprobado todavía.'
  const cambiado = () => cuerpo(wf, { [campoTexto]: OTRA })
  /** Con el extracto ya enseñado por el workflow, y lo que hay que decir para confirmarlo. */
  function mostrado(texto = cuerpo(wf), sitio) {
    const m = monta(wf, texto, sitio)
    const p = m.pasa('issues')
    expect(p.rojo, JSON.stringify(p.hechos)).toBe(false)
    return { m, p, dice: p.comentarios.match(/^\/publicar [0-9a-f]{16}$/m)?.[0] }
  }
  const sinPublicar = (m) => {
    expect(m.historia().filter((l) => /from #/.test(l))).toEqual([])
    expect(m.diario()).not.toContain('issue close')
  }

  it(
    'la etiqueta enseña y no publica; el código lo publica; repetido, dice que ya está',
    () => {
      for (const [texto, aMano] of [
        [cuerpo(wf), false],
        [cuerpo(wf).replaceAll('\n', '\r\n'), true],
      ]) {
        const m = monta(wf, texto)
        const antes = m.historia()
        const una = m.pasa(aMano ? 'workflow_dispatch' : 'issues')
        expect(una.rojo, JSON.stringify(una.hechos)).toBe(false)
        expect(m.historia()).toEqual(antes)
        expect(una.hechos.Commit.salta && una.hechos.Close.salta).toBe(true)
        expect(m.diario()).not.toContain('issue close')
        const [, nonce] = una.comentarios.match(/`([0-9a-f]{32})`/)
        const { body, codigo } = extractoDe(wf, texto, { nonce })
        expect(una.comentarios.trim()).toBe(body)
        expect(body).toContain(CITA)
        for (const v of Object.values(valores)) if (v !== 'no aplica') expect(body).toContain(v)

        const dice = aMano ? codigo : `/publicar ${codigo}`
        const dos = m.pasa(aMano ? 'workflow_dispatch' : 'issue_comment', { dice })
        expect(dos.rojo, JSON.stringify(dos.hechos)).toBe(false)
        expect(m.historia()).toHaveLength(antes.length + 1)
        expect(m.enMain(dato)).toContain(CITA)
        expect(m.enMain(dato)).not.toContain('_No response_')
        expect(dos.comentarios).toContain(':white_check_mark:')
        expect(m.diario()).toContain(`issue close ${NUMERO}`)

        const tres = m.pasa(aMano ? 'workflow_dispatch' : 'issue_comment', { dice })
        expect(tres.rojo).toBe(false)
        expect(tres.comentarios).toContain('Ya está publicada')
        expect(tres.hechos.Apply.salta).toBe(true)
        expect(m.historia()).toHaveLength(antes.length + 1)
      }
    },
    T,
  )

  it(
    'editado entre las dos pasadas: no se publica si cambia lo que se publica',
    () => {
      const { m, dice } = mostrado()
      m.issue.cuerpo = cambiado()
      const p = m.pasa('issue_comment', { dice })
      expect(p.rojo).toBe(true)
      expect(p.comentarios).toContain('ha cambiado desde que se enseñó el extracto')
      expect(p.comentarios).toContain('quitar la etiqueta «publicar» y volver a ponerla')
      expect(p.comentarios).not.toContain(OTRA)
      sinPublicar(m)
      // Otra vez la etiqueta enseña el texto nuevo; el código viejo ya no vale.
      const otra = m.pasa('issues')
      expect(otra.comentarios).toContain(OTRA)
      expect(m.pasa('issue_comment', { dice }).comentarios).toContain(
        'no es el del último extracto',
      )
      sinPublicar(m)
      const [nuevo] = otra.comentarios.match(/^\/publicar [0-9a-f]{16}$/m)
      expect(m.pasa('issue_comment', { dice: nuevo }).rojo).toBe(false)
      expect(m.enMain(dato)).toContain(OTRA)
      expect(m.enMain(dato)).not.toContain(CITA)
    },
    T,
  )

  enDos(
    'la etiqueta, puesta otra vez sobre el mismo texto: otro código, y el de antes no vale',
    () => {
      const { m, dice } = mostrado()
      const [nuevo] = m.pasa('issues').comentarios.match(/^\/publicar [0-9a-f]{16}$/m)
      expect(nuevo).not.toBe(dice)
      const p = m.pasa('issue_comment', { dice })
      expect(p.rojo).toBe(true)
      expect(p.comentarios).toContain('no es el del último extracto')
      sinPublicar(m)
      expect(m.pasa('issue_comment', { dice: nuevo }).rojo).toBe(false)
      expect(m.enMain(dato)).toContain(CITA)
    },
    T,
  )

  enDos(
    'con 250 comentarios detrás, encuentra el extracto; sin ninguno, lo dice',
    () => {
      const { m, dice } = mostrado()
      const [suyo] = m.issue.comentarios
      const ajenos = Array.from({ length: 250 }, () => ({ body: 'Hola.', viewerDidAuthor: false }))
      m.issue.comentarios = ajenos
      expect(m.pasa('issue_comment', { dice }).comentarios).toContain('no hay ningún extracto')
      sinPublicar(m)
      m.issue.comentarios = [suyo, ...ajenos]
      expect(m.pasa('issue_comment', { dice }).rojo).toBe(false)
      expect(m.enMain(dato)).toContain(CITA)
    },
    T,
  )

  enDos(
    'un texto que no cabe en un comentario: lo dice, y no enseña un extracto cortado',
    () => {
      const largo = `${CITA} ${'palabra '.repeat(8100)}`.trim()
      const p = monta(wf, cuerpo(wf, { [campoTexto]: largo })).pasa('issues')
      expect(p.rojo).toBe(true)
      expect(p.comentarios).toContain('el texto es demasiado largo para confirmarlo aquí')
      expect(p.comentarios).not.toContain('SHA-256')
      expect(p.comentarios.length).toBeLessThan(1000)
    },
    T,
  )

  it(
    'a mano, en un issue de otro formulario: ni enseña ni publica',
    () => {
      const { m, dice } = mostrado()
      m.issue.etiquetas = ['publicar', 'bug']
      for (const codigo of ['', dice.slice(10)]) {
        const p = m.pasa('workflow_dispatch', { dice: codigo })
        expect(p.rojo).toBe(true)
        expect(p.hechos.Extract.salida).toContain('no lleva la etiqueta')
        expect(p.comentarios).toBe('')
      }
      sinPublicar(m)
    },
    T,
  )

  it(
    'si la orden no cambia nada, no dice que la ha publicado',
    () => {
      const { m, dice } = mostrado()
      const p = m.pasa('issue_comment', { dice }, 'Apply')
      m.git('checkout', '-q', '-f', 'main')
      if (dato.endsWith('resultados-replicas.json')) {
        writeFileSync(join(m.d, dato), '{}')
        m.comitea('ya estaba')
      }
      const antes = m.historia()
      expect(m.corre(paso(wf, 'Commit'), p.ctx).codigo).toBe(0)
      expect(m.corre(paso(wf, 'Close'), p.ctx).codigo).toBe(0)
      expect(m.historia()).toEqual(antes)
      expect(m.diario()).toContain('Ya estaba publicada: no se ha cambiado nada.')
      expect(m.diario()).not.toContain(':white_check_mark:')
      expect(m.diario()).toContain(`issue close ${NUMERO}`)
    },
    T,
  )

  enDos(
    'editado sin tocar lo que se publica: se publica',
    () => {
      const { m, dice } = mostrado()
      m.issue.cuerpo = `${m.issue.cuerpo.replaceAll('\n', '\r\n')}\r\n\r\n`
      expect(m.pasa('issue_comment', { dice: `${dice} \r\n` }).rojo).toBe(false)
      expect(m.enMain(dato)).toContain(CITA)
    },
    T,
  )

  enDos(
    'la orden mal escrita recibe la buena; lo que no lo es, nada; otro código, un no',
    () => {
      const { m, dice } = mostrado()
      for (const nada of ['Gracias, lo miro.', `Pon ${dice}`])
        expect(m.pasa('issue_comment', { dice: nada }).hechos, nada).toEqual({})
      for (const mal of [
        '/publicar',
        dice.slice(0, -1),
        `${dice}0`,
        `/publicar ABCDEF${dice.slice(16)}`,
        dice.toUpperCase(),
        `${dice} gracias`,
        `${dice}\n$(touch colado)`,
        '/publicar $(touch colado)',
      ]) {
        const p = m.pasa('issue_comment', { dice: mal })
        expect(p.rojo, mal).toBe(false)
        expect(p.comentarios, mal).toContain('No es la orden')
        expect(p.comentarios.match(/^\/publicar .*$/gm), mal).toEqual([dice])
        expect(p.ctx.steps.parse.outputs, mal).toEqual({})
      }
      // Con algo en blanco delante el trabajo no arranca; si arrancara, se contestaría igual.
      for (const mal of [` ${dice}`, `\n${dice}`]) {
        const p = m.pasa('issue_comment', { dice: mal })
        expect(p.hechos, mal).toEqual({})
        const antes = m.diario().length
        expect(m.corre(paso(wf, 'Extract fields'), p.ctx).codigo, mal).toBe(0)
        expect(m.diario().slice(antes), mal).toContain('No es la orden')
        expect(p.ctx.steps.parse.outputs, mal).toEqual({})
      }
      // Quien no puede publicar no recibe el código.
      m.issue.permiso = 'triage'
      expect(m.pasa('issue_comment', { dice: '/publicar' }).comentarios).toBe('')
      m.issue.permiso = 'admin'
      expect(existsSync(join(m.d, 'colado'))).toBe(false)
      const deOtroIssue = extractoDe(wf, cuerpo(wf), { numero: 8 }).codigo
      expect(dice).not.toContain(deOtroIssue)
      for (const malo of ['0123456789abcdef', deOtroIssue]) {
        const p = m.pasa('issue_comment', { dice: `/publicar ${malo}` })
        expect(p.rojo).toBe(true)
        expect(p.comentarios).toContain('no es el del último extracto')
        expect(p.comentarios).toContain('volver a ponerla')
      }
      // A mano, un código mal copiado sale en rojo: no vuelve a enseñar ni publica.
      const aMano = m.pasa('workflow_dispatch', { dice: dice.slice(10, -1) })
      expect(aMano.rojo).toBe(true)
      expect(aMano.comentarios).toBe('')
      sinPublicar(m)
    },
    T,
  )

  it(
    'quien no tiene permiso de escritura no enseña ni publica',
    () => {
      const { m, dice } = mostrado()
      for (const permiso of ['read', 'triage', 'none', '']) {
        m.issue.permiso = permiso
        for (const p of [
          m.pasa('issues'),
          m.pasa('issue_comment', { dice, asociacion: 'COLLABORATOR' }),
          m.pasa('workflow_dispatch', { dice: dice.slice(10) }),
        ]) {
          expect(p.rojo).toBe(true)
          expect(Object.keys(p.hechos)).toEqual(['Sólo'])
        }
      }
      // Un desconocido ni siquiera arranca el trabajo: sin eso, cualquiera pondría
      // pasadas en rojo o desplazaría de la cola a la que confirma.
      for (const asociacion of ['NONE', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR'])
        expect(m.pasa('issue_comment', { dice, asociacion }).hechos).toEqual({})
      sinPublicar(m)
    },
    T,
  )

  it(
    'el trabajo sólo arranca en issues de su formulario y con la etiqueta puesta',
    () => {
      const { m, dice } = mostrado()
      const todas = m.issue.etiquetas
      expect(m.pasa('issues', { etiqueta: 'bug' }).hechos).toEqual({})
      expect(m.pasa('issue_comment', { dice, esPR: true }).hechos).toEqual({})
      const exige = todas.filter((e) => trabajoDe(wf).if.includes(`'${e}'`))
      expect(exige.length).toBeGreaterThanOrEqual(2)
      for (const falta of exige) {
        m.issue.etiquetas = todas.filter((e) => e !== falta)
        expect(m.pasa('issue_comment', { dice }).hechos, falta).toEqual({})
      }
      // Quitada después de comentar: el evento aún la trae y la API no. A mano, lo mismo.
      m.issue.etiquetas = todas.filter((e) => e !== 'publicar')
      const p = m.pasa('workflow_dispatch', { dice: dice.slice(10) })
      expect(p.rojo).toBe(true)
      expect(p.comentarios).toContain('ya no lleva la etiqueta «publicar»')
      sinPublicar(m)
    },
    T,
  )

  enDos(
    'un extracto imitado por otro no autoriza nada',
    () => {
      const m = monta(wf, cambiado())
      const falso = extractoDe(wf, cambiado())
      m.issue.comentarios.push({ body: falso.body, viewerDidAuthor: false })
      const p = m.pasa('issue_comment', { dice: `/publicar ${falso.codigo}` })
      expect(p.rojo).toBe(true)
      expect(p.comentarios).toContain('no hay ningún extracto que confirmar')
      sinPublicar(m)
    },
    T,
  )

  enDos(
    'sin poder preguntar a la API o al historial: no publica y lo dice',
    () => {
      for (const api of ['{"data":null}', '{"data":{"repository":{"issue":{"body":"x"}}}}']) {
        const r = ingesta(wf, cuerpo(wf), { api })
        expect(r.leido.codigo).toBe(1)
        expect(r.comentarios).toContain('no se ha podido comprobar')
        expect(r.campos).toEqual({})
        expect(r.intacto).toBe(true)
      }
      const m = monta(wf, cuerpo(wf))
      const { ctx } = m.pasa('issues', {}, 'Sólo')
      rmSync(join(m.d, '.git'), { recursive: true })
      expect(m.corre(paso(wf, 'Extract fields'), ctx).codigo).toBe(1)
      expect(m.diario()).toContain('no se ha podido comprobar si ya está publicado')
    },
    T,
  )

  enDos(
    'con un comentario HTML o un rótulo repetido: no publica y dice por qué',
    () => {
      const rotulo = cuerpo(wf).split('\n')[0]
      for (const [mal, motivo] of [
        [`${CITA}\n<!-- oculto -->`, /comentario HTML/],
        [`${CITA}\n\n${rotulo}\n\notro`, /más de una vez/],
      ]) {
        const { m, dice } = mostrado()
        m.issue.cuerpo = cuerpo(wf, { [campoTexto]: mal })
        for (const r of [m.pasa('issues'), m.pasa('issue_comment', { dice })]) {
          expect(r.hechos.Extract.codigo).toBe(1)
          expect(r.comentarios).toMatch(motivo)
          expect(r.comentarios).toContain('texto corriente')
          expect(r.comentarios).toMatch(/Es la línea \d+ del issue:\n\n```text\n/)
          expect(r.comentarios).not.toContain('SHA-256')
        }
        sinPublicar(m)
      }
    },
    T,
  )

  it(
    'lo que rechaza la orden se dice en la primera pasada, sin código que confirmar',
    () => {
      const m = monta(wf, cuerpo(wf, { [campoTexto]: 'Corto.' }))
      const p = m.pasa('issues')
      expect(p.hechos.Apply.codigo).toBe(1)
      expect(p.comentarios).toContain('No se ha publicado')
      expect(p.comentarios).not.toContain('/publicar ')
      sinPublicar(m)
    },
    T,
  )

  enDos(
    'el texto no llega a la consola al leerlo ni al enseñarlo, tampoco si `gh` falla y lo repite',
    () => {
      const hostil = `${CITA}\n::error file=x::falso\nx ##[error]falso`
      const separador = `${CITA}\u2028::error::falso\u2029##[error]falso`
      for (const [mal, extra] of [
        [hostil, {}],
        [hostil, { ghRoto: true }],
        [separador, {}],
        [separador, { ghRoto: true }],
        [CITA, { api: `${hostil}{` }],
      ]) {
        const m = monta(wf, cuerpo(wf, { [campoTexto]: mal }), extra)
        const { hechos } = m.pasa('issues')
        const leido = hechos.Extract
        const seLee = mal === hostil
        for (const { salida } of [leido, hechos.Show ?? leido]) {
          expect(salida).not.toContain('falso')
          expect(salida).not.toContain(CITA)
        }
        const [, marca] = leido.salida.match(/^::stop-commands::(\S+)$/m)
        const ordenes = leido.salida.split('\n').filter((l) => /::|##\[/.test(l))
        expect(ordenes.slice(0, 2)).toEqual([`::stop-commands::${marca}`, `::${marca}::`])
        expect(ordenes.slice(2).every((l) => l.startsWith('::error::no se ha publicado'))).toBe(
          true,
        )
        expect(leido.codigo).toBe(seLee ? 0 : 1)
        if (extra.ghRoto && !seLee)
          expect(leido.salida).toContain('| gh issue comment ha salido con 4')
        if (extra.ghRoto && seLee) {
          expect(hechos.Show.codigo).toBe(1)
          expect(hechos.Show.salida).toContain('no se ha podido enseñar el extracto')
        }
      }
    },
    T,
  )
})

// Un voto de pleno no para por la veda: `npm run pleno-vote` no la mira.
describe.each(REPLICAS)('%s, en veda', (wf) => {
  it(
    'al volver a lanzar una pasada vieja, con main ya en veda: no publica',
    () => {
      const d = realpathSync(mkdtempSync(join(tmpdir(), 'ingesta-main-')))
      temporales.push(d)
      const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' }
      for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete env[k]
      const git = (donde, ...a) =>
        execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], {
          cwd: join(d, donde),
          env,
          encoding: 'utf8',
          stdio: 'pipe',
        }).trim()
      git('.', 'init', '-q', '-b', 'main', 'remoto')
      const commit = (frozenUntil) => {
        writeFileSync(join(d, 'remoto/promises.json'), JSON.stringify({ frozenUntil }))
        git('remoto', 'add', 'promises.json')
        git('remoto', 'commit', '-q', '-m', 'x')
        return git('remoto', 'rev-parse', 'HEAD')
      }
      const delEvento = commit(null)
      commit('2999-06-06')
      // Lo que baja `actions/checkout`: su `ref`, y sin él el commit del evento.
      const { ref } = pasos(wf).find((p) => p.uses?.startsWith('actions/checkout')).with
      const rama = ref?.replace('${{ github.event.repository.default_branch }}', 'main')
      git('.', 'clone', '-q', 'remoto', 'pasada')
      git('pasada', 'checkout', '-q', rama ?? delEvento)
      const { frozenUntil } = JSON.parse(readFileSync(join(d, 'pasada/promises.json'), 'utf8'))

      const r = ingesta(wf, cuerpo(wf), { frozenUntil })
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain('periodo electoral')
      expect(r.intacto).toBe(true)
    },
    T,
  )

  it(
    'en veda dice que espera, con palabras, y no escribe',
    () => {
      // Empieza entre las dos pasadas: el extracto ya se había enseñado.
      const r = ingesta(wf, cuerpo(wf), { frozenUntil: '2999-06-06' })
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain('periodo electoral')
      expect(r.comentarios).not.toContain(':x:')
      expect(r.comentarios).toContain('leer otra vez la réplica entera')
      expect(r.intacto).toBe(true)

      // Y con la veda ya puesta, la etiqueta no enseña nada que confirmar.
      const m = monta(wf, cuerpo(wf))
      const una = m.pasa('issues')
      expect(una.rojo).toBe(false)
      const [dice] = una.comentarios.match(/^\/publicar [0-9a-f]{16}$/m)
      m.veda('2999-06-06')
      for (const p of [m.pasa('issue_comment', { dice }), m.pasa('issues')]) {
        expect(p.hechos.Apply.codigo).toBe(1)
        expect(p.comentarios).toContain('periodo electoral')
        expect(p.comentarios).not.toContain('SHA-256')
      }
      expect(m.historia()).toEqual(['veda', 'x'])
    },
    T,
  )
})

describe('un voto de pleno', () => {
  const fila = (r) => JSON.parse(r.publicado).items.find((v) => v.itemNumber === 99)

  it(
    'un campo que no es el dato que pide: no publica y dice cuál',
    () => {
      for (const [campo, malo, motivo] of [
        ['votes', 'PSOE:a_favor\n$(touch colado)', /«Votos por grupo» no es una línea por grupo/],
        ['item-number', '3; touch colado', /«Número de punto en el orden del día» no es/],
        ['source-url', 'https://ejemplo.test/acta.pdf', /«URL del acta oficial» no es un enlace/],
      ]) {
        const r = ingesta(VOTOS, cuerpo(VOTOS, { [campo]: malo }))
        expect(r.leido.codigo).toBe(1)
        expect(r.comentarios).toMatch(motivo)
        expect(r.comentarios).toContain(malo)
        expect(r.campos).toEqual({})
        expect(r.intacto).toBe(true)
        expect(existsSync(join(r.d, 'colado'))).toBe(false)
      }
    },
    T,
  )

  const RETIRADA = datos('pleno-votes.json').retractions.find(
    (x) => x.scope === 'record' && !x.revokedAt,
  )
  const VIDEO = `https://www.youtube.com/watch?v=${videoDe(PLENO).ytId}`
  const DEL_AYUNTAMIENTO = 'https://www.ribarroja.es/acta.pdf'
  const fila_ = (url) => ({ plenoId: PLENO.id, fecha: PLENO.date, url })
  const [a, m, dia] = PLENO.date.split('-')
  const enCarpeta = (fecha) =>
    `https://regmeet.com/files/uploads/aytoribarroja/${fecha}.Pleno/documentos/x.pdf`

  it.each([
    ['el acta que lista el índice', 'acta', actaDe(PLENO).url, {}],
    [
      'el acta de ribarroja.es que lista el índice',
      'acta',
      DEL_AYUNTAMIENTO,
      { actas: [fila_(DEL_AYUNTAMIENTO)] },
    ],
    ['el vídeo de la sesión', 'video', VIDEO, {}],
    ['el vídeo, en youtu.be', 'video', VIDEO, {}, `https://youtu.be/${videoDe(PLENO).ytId}?t=60`],
  ])(
    'con %s: se publica citándolo, sin cotejar, con el día en que se consultó',
    (_que, kind, url, extra, enviado = url) => {
      const r = ingesta(VOTOS, cuerpo(VOTOS, { 'source-url': enviado }), extra)
      bien(r)
      const ref = {
        kind,
        url,
        publisher: 'Ayuntamiento de Riba-roja de Túria',
        retrievedAt: PLENO.date,
        verification: 'sin-verificar',
      }
      expect(fila(r)).toMatchObject({
        id: `${PLENO.id}-99`,
        plenoDate: PLENO.date,
        provenance: { outcome: ref, breakdown: ref },
        sourceUrl: url,
        retrievedAt: PLENO.date,
      })
      expect(() => validateSnapshot(JSON.parse(r.publicado))).not.toThrow()
      expect(r.comentarios).not.toContain(':x:')
    },
    T,
  )

  it(
    'con un enlace que no sostiene los votos: no se publica y se dice qué fuentes valen',
    () => {
      for (const url of ['https://ejemplo.test/acta.pdf', PLENO.link, 'https://youtu.be/corto']) {
        const r = ingesta(VOTOS, cuerpo(VOTOS, { 'source-url': url }))
        expect(r.leido.codigo).toBe(1)
        expect(r.comentarios).toContain('el PDF del acta')
        expect(r.comentarios).toContain('el vídeo de la sesión en YouTube')
        expect(r.intacto).toBe(true)
      }
    },
    T,
  )

  it.each([
    [
      'un vídeo que no es el de esa sesión',
      { 'source-url': 'https://www.youtube.com/watch?v=noes_noes_1' },
      /no consta como el vídeo de esa sesión/,
      'no consta como el vídeo de esa sesión',
    ],
    [
      'una consulta anterior al pleno',
      { consultado: '2020-01-01' },
      /anterior al pleno/,
      'la fecha de consulta es anterior al pleno',
    ],
    [
      'el acta de otra sesión, con índice',
      { 'source-url': ACTAS.find((x) => x.plenoId !== PLENO.id).url },
      /no es el acta de esa sesión/,
      'no es el acta de esa sesión',
    ],
    [
      'un PDF de regmeet con la fecha de esa sesión, sin fila en el índice',
      { 'source-url': enCarpeta(`${dia}-${m}-${a}`) },
      /todavía no está en nuestra lista/,
      'el acta de esa sesión todavía no está en nuestra lista',
      { actas: [] },
    ],
    [
      'un documento de ribarroja.es que no es el del índice',
      { 'source-url': DEL_AYUNTAMIENTO },
      /no es el acta de esa sesión/,
      'no es el acta de esa sesión',
    ],
    [
      'un documento de ribarroja.es sin fila en el índice',
      { 'source-url': DEL_AYUNTAMIENTO },
      /todavía no está en nuestra lista/,
      'el acta de esa sesión todavía no está en nuestra lista',
      { actas: [] },
    ],
    [
      'más escaños de los que nos constan de un grupo',
      { votes: 'PSOE:en_contra:99' },
      /en nuestra lista consta/,
      'en nuestra lista consta',
    ],
    [
      'un aprobado con más votos en contra',
      { votes: 'PSOE:en_contra:11\nPP:a_favor:7' },
      /menos votos a favor que en contra/,
      'menos votos a favor que en contra',
    ],
    [
      'una votación retirada',
      {
        'pleno-id': RETIRADA.original.plenoId,
        'item-number': String(RETIRADA.original.itemNumber),
        consultado: PLENO.date,
      },
      /esa votación fue retirada/,
      'esa votación fue retirada; su vuelta la publica quien mantiene el sitio',
    ],
  ])(
    '%s: se rechaza, se dice en el issue y no se escribe',
    (_que, extra, enElRegistro, enElIssue, sitio = {}) => {
      const r = ingesta(VOTOS, cuerpo(VOTOS, extra), sitio)
      expect(r.leido.codigo, r.leido.salida).toBe(0)
      expect(r.aplicar.codigo).toBe(1)
      expect(r.aplicar.salida).toMatch(enElRegistro)
      expect(r.comentarios).toContain(':x: No se ha publicado')
      expect(r.comentarios).toContain(enElIssue)
      expect(r.intacto).toBe(true)
    },
    T,
  )

  it(
    'con un área que no es del sitio, o con los campos que ya no pide: se dice y no se publica',
    () => {
      const viejo = (rotulo, v) => `${cuerpo(VOTOS)}\n\n### ${rotulo}\n\n${v}`
      for (const [texto, motivo] of [
        [cuerpo(VOTOS, { department: 'El concejal Fulano' }), 'no es una de las áreas del sitio'],
        [
          viejo('Plazo de ejecución (opcional, ISO YYYY-MM-DD)', '2027-10-20'),
          'un plazo sólo entra',
        ],
        [viejo('Nota editorial (opcional)', 'Lo pidió la concejala Mengana.'), 'nota'],
      ]) {
        const r = ingesta(VOTOS, texto)
        expect(r.leido.codigo).toBe(1)
        expect(r.comentarios).toContain('No se ha publicado')
        expect(r.comentarios).toContain(motivo)
        expect(r.intacto).toBe(true)
      }
    },
    T,
  )

  const PUBLICADO = datos('pleno-votes.json').items.find(
    (v) => v.votes.length > 1 && v.votes.every((x) => x.bloc) && v.outcome === 'aprobado',
  )
  const enFormulario = (votos) =>
    votos.map((v) => [v.bloc, v.direction, v.seats].filter((x) => x != null).join(':')).join('\n')

  it.each([
    ['el mismo desglose y otro resultado', enFormulario(PUBLICADO.votes)],
    ['otro desglose', enFormulario(PUBLICADO.votes.slice(1))],
  ])(
    'ya publicada, con %s: no se toca y se dice por dónde se corrige',
    (_que, votes) => {
      const url = 'https://www.ribarroja.es/acta-de-ese-pleno.pdf'
      const r = ingesta(
        VOTOS,
        cuerpo(VOTOS, {
          'pleno-id': PUBLICADO.plenoId,
          'item-number': String(PUBLICADO.itemNumber),
          outcome: 'rechazado',
          votes,
          consultado: PUBLICADO.plenoDate,
          'source-url': url,
        }),
        // Con una fuente que vale: lo único que lo para es que ya está publicada.
        { actas: [{ plenoId: PUBLICADO.plenoId, url }] },
      )
      expect(r.leido.codigo, r.leido.salida).toBe(0)
      expect(r.aplicar.codigo).toBe(1)
      expect(r.comentarios).toContain('No se ha publicado: esa votación ya está publicada')
      expect(r.comentarios).toContain('/aviso-legal#rectificacion')
      expect(r.intacto).toBe(true)
    },
    T,
  )

  describe('comitear, empujar y cerrar', () => {
    const FICHERO = 'public/data/pleno-votes.json'

    /** El voto ya aplicado, en un clon de un remoto de verdad; `ajeno` empuja antes que él. */
    function empuja(ajeno, refresh = 'exit 0') {
      const r = ingesta(VOTOS, cuerpo(VOTOS))
      bien(r)
      const { git, remoto, enMain } = r
      if (ajeno) {
        const otro = join(r.d, 'otro')
        git('clone', '-q', remoto, otro)
        ajeno(otro, fila(r))
        git('-C', otro, 'add', '.')
        git('-C', otro, 'commit', '-q', '-m', 'ajeno')
        git('-C', otro, 'push', '-q')
      }
      // `refresh` rehace un derivado y dice cuál.
      writeFileSync(
        join(r.d, 'bin/npm'),
        `#!/bin/bash\n[ "$3" = refresh ] || exit 9\necho '{}' > public/data/derivado.json\necho public/data/derivado.json\n${refresh}\n`,
        { mode: 0o755 },
      )
      const hecho = r.corre(paso(VOTOS, 'Commit'))
      const historia = r.historia()
      return { r, hecho, enMain, historia, git, remoto }
    }

    it(
      'sube el voto con sus derivados y nada más, y cierra el issue',
      () => {
        const { r, hecho, enMain, historia, git, remoto } = empuja()
        expect(hecho.codigo, hecho.salida).toBe(0)
        expect(historia).toEqual(['feat(pleno-vote): ingest from #7', 'x'])
        expect(enMain(FICHERO)).toBe(r.publicado)
        expect(
          git('--git-dir', remoto, 'show', '--name-only', '--format=', 'main').trim().split('\n'),
        ).toEqual(['public/data/derivado.json', FICHERO])

        const cierre = r.corre(paso(VOTOS, 'Close'))
        expect(cierre.codigo, cierre.salida).toBe(0)
        expect(r.diario()).toContain(`Voto \`${PLENO.id}-99\` incorporado`)
        expect(r.diario()).toContain('issue close 7')
        expect(r.diario()).not.toContain('derivados')
      },
      T,
    )

    it(
      'si falla rehacer los derivados: el voto sale igual, y se dice en el registro y al cerrar',
      () => {
        const { r, hecho, enMain, git, remoto } = empuja(null, 'exit 1')
        expect(hecho.codigo, hecho.salida).toBe(0)
        expect(hecho.salida).toContain('::warning::')
        expect(enMain(FICHERO)).toBe(r.publicado)
        expect(
          git('--git-dir', remoto, 'show', '--name-only', '--format=', 'main').trim().split('\n'),
        ).toEqual([FICHERO])
        const cierre = r.corre(paso(VOTOS, 'Close'))
        expect(cierre.codigo, cierre.salida).toBe(0)
        expect(r.diario()).toContain('ficheros derivados no se han podido rehacer')
        expect(r.diario()).toContain('pasada de la noche')
        expect(r.diario()).toContain('issue close 7')
      },
      T,
    )

    it(
      'si el voto está subido y no se puede comentar, la pasada sale en rojo',
      () => {
        const { r } = empuja()
        writeFileSync(
          join(r.d, 'bin/gh'),
          `#!/bin/bash\necho "$@" >> "${r.d}/gh.log"\n[ "$2" != comment ]\n`,
          { mode: 0o755 },
        )
        expect(r.corre(paso(VOTOS, 'Close')).codigo).not.toBe(0)
        expect(r.diario()).not.toContain('issue close')
      },
      T,
    )

    it(
      'si `main` se movió mientras tanto, rebasa y sube los dos cambios',
      () => {
        const { r, hecho, enMain, historia } = empuja((otro) =>
          writeFileSync(join(otro, 'nota.txt'), 'x'),
        )
        expect(hecho.codigo, hecho.salida).toBe(0)
        expect(hecho.salida).toContain('empujón 1 rechazado')
        expect(historia).toEqual(['feat(pleno-vote): ingest from #7', 'ajeno', 'x'])
        expect(enMain(FICHERO)).toBe(r.publicado)
        expect(r.diario()).not.toContain(':x:')
      },
      T,
    )

    it(
      'si esa misma votación entró antes: no sube y dice que ya está publicada',
      () => {
        const { r, hecho, enMain, historia } = empuja((otro, mio) => {
          const f = join(otro, FICHERO)
          const v = JSON.parse(readFileSync(f, 'utf8'))
          v.items.push({ ...mio, outcome: 'rechazado' })
          writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`)
        })
        expect(hecho.codigo).toBe(1)
        expect(historia).toEqual(['ajeno', 'x'])
        expect(JSON.parse(enMain(FICHERO)).items.at(-1).outcome).toBe('rechazado')
        expect(r.diario()).toContain('No se ha publicado: esa votación ya está publicada')
        expect(r.diario()).toContain('/aviso-legal#rectificacion')
      },
      T,
    )

    it(
      'si otro voto entró antes en el mismo fichero: no sube, lo dice y no se da por hecho',
      () => {
        const { r, hecho, enMain, historia } = empuja((otro) => {
          const f = join(otro, FICHERO)
          const v = JSON.parse(readFileSync(f, 'utf8'))
          writeFileSync(f, `${JSON.stringify({ ...v, generatedAt: '2999-01-01' }, null, 2)}\n`)
        })
        expect(hecho.codigo).toBe(1)
        expect(historia).toEqual(['ajeno', 'x'])
        expect(enMain(FICHERO)).not.toContain(CITA)
        expect(r.diario()).toContain('otro cambio publicado mientras tanto toca el mismo fichero')
        expect(r.diario()).toContain('El formulario sigue en este issue')
        // Con el paso en rojo, Actions no llega a «Close»: su `if:` no dice lo contrario.
        expect(paso(VOTOS, 'Close').if).toBe("steps.parse.outputs.paso == 'publicar'")
      },
      T,
    )
  })

  it(
    'un pleno que no está en plenos.json, y órdenes para Actions en el título: nada sale por la consola',
    () => {
      const title = `${CITA}\n::error::falso ##[error]falso`
      const r = ingesta(VOTOS, cuerpo(VOTOS, { 'pleno-id': 'noexiste', title }))
      expect(r.aplicar.codigo).toBe(1)
      expect(r.aplicar.salida).toContain('| el pleno «noexiste» no está en plenos.json')
      expect(r.aplicar.salida).not.toContain('falso')
      const [, marca] = r.aplicar.salida.match(/^::stop-commands::(\S+)$/m)
      expect(r.aplicar.salida).toContain(`::${marca}::`)
      expect(r.intacto).toBe(true)
    },
    T,
  )

  it('el paso que cierra nombra el voto con el punto en dos cifras', () => {
    const { run } = paso(VOTOS, 'Close')
    const r = spawnSync('bash', ['-c', `gh() { echo "$@"; }\n${run}`], {
      encoding: 'utf8',
      env: { ...process.env, PLENO_ID: 'k4olcs', ITEM: '8', ISSUE_NUMBER: '7' },
    })
    expect(r.stdout).toContain('Voto `k4olcs-08` incorporado')
  })
})

describe('la réplica a un resultado', () => {
  const WF = 'ingest-resultado-responses.yml'
  const publicada = (r) => validarReplicas(JSON.parse(r.publicado)).items[0]

  it(
    'sale entera y literal, aunque imite a la shell, y con la fecha en que se abrió',
    () => {
      const quote = [
        'Primer párrafo de la respuesta, con «comillas», "dobles" y \'simples\'.',
        '',
        'Antecedentes:',
        '',
        '  Una línea   sangrada; $(touch colado) `touch colado` && exit 1',
        'EOFQUOTE',
        'servicio_id=otro',
        ...Array.from({ length: 80 }, (_, i) => `Línea ${i} de un texto largo.`),
      ].join('\n')
      const r = ingesta(WF, cuerpo(WF, { quote, 'source-url': 'https://ejemplo.test/a?b=1&c=x' }))
      bien(r)
      expect(publicada(r)).toEqual({
        servicioId: RESULTADO.servicioRelacionado,
        resultadoId: RESULTADO.id,
        from: 'ayuntamiento',
        quote,
        sourceUrl: 'https://ejemplo.test/a?b=1&c=x',
        // El día en Madrid, y no el de la aprobación.
        receivedAt: '2026-12-01',
        periodo: RESULTADO.periodo,
      })
      expect(existsSync(join(r.d, 'colado'))).toBe(false)
    },
    T,
  )

  it(
    'con un ministerio y la fecha escrita',
    () => {
      const [ministerio] = CLAVES_MINISTERIO
      const r = ingesta(
        WF,
        cuerpo(WF, { respondente: 'ministerio', ministerio, recibida: '2026-11-15' }),
      )
      bien(r)
      expect(publicada(r)).toMatchObject({
        from: 'ministerio',
        ministerio,
        receivedAt: '2026-11-15',
      })
      expect(publicada(r)).not.toHaveProperty('sourceUrl')
    },
    T,
  )

  it.each([
    ['un ministerio sin decir cuál', { respondente: 'ministerio' }],
    ['un ayuntamiento con ministerio', { ministerio: CLAVES_MINISTERIO[0] }],
    ['un periodo que no es de esa cifra', { periodo: '1999' }],
    ['una opción colada en un campo', { periodo: '--recibida' }],
  ])(
    '%s: la orden lo rechaza, se dice en el issue y no se escribe nada',
    (_que, extra) => {
      const r = ingesta(WF, cuerpo(WF, extra))
      expect(r.leido.codigo).toBe(0)
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain(':x:')
      expect(r.intacto).toBe(true)
    },
    T,
  )

  it(
    'la primera se comitea, aunque el fichero no existiera',
    () => {
      const r = ingesta(WF, cuerpo(WF))
      const hecho = r.corre(paso(WF, 'Commit'))
      expect(hecho.codigo, hecho.salida).toBe(0)
      const subidos = r.git('--git-dir', r.remoto, 'show', '--name-only', '--format=%s', 'main')
      expect(subidos).toContain('from #7')
      expect(subidos.trim().split('\n').slice(1).filter(Boolean)).toEqual([
        'public/data/resultados-replicas.json',
      ])
    },
    T,
  )
})

it(
  'el ministerio de una ficha llega a la orden, y «no aplica» no',
  () => {
    const wf = 'ingest-eficiencia-responses.yml'
    const [ministerio] = CLAVES_MINISTERIO
    const respuesta = (extra) => {
      const r = ingesta(wf, cuerpo(wf, extra))
      bien(r)
      return JSON.parse(r.publicado).items[0].response
    }
    expect(respuesta({ respondente: 'ministerio', ministerio })).toMatchObject({ ministerio })
    expect(respuesta({})).not.toHaveProperty('ministerio')
  },
  T,
)

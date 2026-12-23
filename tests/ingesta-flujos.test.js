import { afterEach, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { load } from 'js-yaml'

import { CLAVES_MINISTERIO, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { RESPONSE_BLOCS } from '../src/scraper/journalist'
import { SPEAKER_GROUPS, validateSnapshot } from '../src/scraper/pleno-votes'
import { validarReplicas } from '../src/scraper/resultado-replica'
import { MARCA_CAMBIO } from '../scripts/lib/ingesta-replica'
import { TSX_DIRECTO } from './setup/tsx-directo'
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

const pasos = (wf) => load(leer(wf)).jobs.ingest.steps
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

const APROBADO = '2026-12-05T10:00:00Z'

/**
 * Pasa el issue por los pasos de leer y aplicar. `foto` es el cuerpo del evento
 * y `ahora` el que devuelve la API; `evento: false` es una pasada a mano.
 */
function ingesta(
  wf,
  foto,
  {
    ahora = foto,
    editado = null,
    aprobado = APROBADO,
    otraVez = [],
    etiquetado = Boolean(aprobado),
    comentados = [],
    evento = true,
    api = null,
    frozenUntil = null,
    ghRoto = false,
    actas = null,
  } = {},
) {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'ingesta-')))
  temporales.push(d)
  mkdirSync(join(d, 'bin'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  const { escribe } = FLUJOS[wf]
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
  writeFileSync(join(d, 'public/data/promises.json'), JSON.stringify({ frozenUntil }))
  if (actas)
    writeFileSync(join(d, 'public/data/pleno-actas.json'), JSON.stringify({ items: actas }))
  const publicado = () =>
    existsSync(join(d, 'public/data', escribe))
      ? readFileSync(join(d, 'public/data', escribe), 'utf8')
      : null
  const antes = publicado()
  const issue = {
    body: ahora,
    createdAt: '2026-11-30T23:30:00Z',
    lastEditedAt: editado,
    labels: {
      nodes: ['derecho-replica', ...(etiquetado ? ['publicar'] : [])].map((name) => ({ name })),
    },
    comments: { nodes: comentados },
    timelineItems: {
      pageInfo: { hasNextPage: false },
      nodes: [
        { createdAt: '2026-12-01T00:00:00Z', label: { name: 'derecho-replica' } },
        ...[...(aprobado ? [aprobado] : []), ...otraVez].map((createdAt) => ({
          createdAt,
          label: { name: 'publicar' },
        })),
      ],
    },
  }
  writeFileSync(join(d, 'api.json'), api ?? JSON.stringify({ data: { repository: { issue } } }))
  writeFileSync(join(d, 'salida'), '')
  writeFileSync(join(d, 'gh.log'), '')
  const guion = (n, s) => writeFileSync(join(d, 'bin', n), s, { mode: 0o755 })
  guion(
    'gh',
    `#!/bin/bash
if [ "$1 $2" = "api graphql" ]; then cat "${d}/api.json"; else
  echo "$@" >> "${d}/gh.log"
  case "$*" in *"--body-file -"*) ${ghRoto ? 'cat >&2; exit 4' : `cat >> "${d}/gh.log"`} ;; esac
fi
`,
  )
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
  // npm run [--silent] <orden> -- <args…>, con la orden que dice package.json.
  const casos = Object.entries(scripts)
    .filter(([k]) => /-reply$|^ingesta:replica$|^voto:formulario$|^pleno-vote$/.test(k))
    .map(([k, v]) => `  ${k}) g="${resolve(v.match(/scripts\/\S+\.ts/)[0])}" ;;`)
  guion(
    'npm',
    `#!/bin/bash
shift; [ "$1" = "--silent" ] && shift
case "$1" in
${casos.join('\n')}
esac
exec "${process.execPath}" ${TSX_DIRECTO.map((a) => `"${a}"`).join(' ')} "$g" "\${@:3}"
`,
  )
  // `npx tsx <carpeta>/<guion>.ts …`, con el guion de aquí.
  guion(
    'npx',
    `#!/bin/bash
exec "${process.execPath}" ${TSX_DIRECTO.map((a) => `"${a}"`).join(' ')} "${resolve('scripts')}/$(basename "$2")" "\${@:3}"
`,
  )
  const contexto = (campos) => (expr) => {
    const m = expr.match(/^steps\.(?:parse|empuja)\.outputs\.(\w+)$/)
    if (m) return campos[m[1]] ?? ''
    if (expr === 'github.event.issue.body') return evento ? foto : ''
    if (expr === 'github.event.issue.number || inputs.issue_number') return '7'
    if (expr === 'secrets.GITHUB_TOKEN') return 'x'
    throw new Error(`expresión sin simular: ${expr}`)
  }
  const corre = ({ run, env = {} }, campos = {}, extra = {}) => {
    const vale = contexto(campos)
    const suyo = Object.fromEntries(
      Object.entries(env).map(([k, v]) => [
        k,
        String(v).replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_m, e) => vale(e)),
      ]),
    )
    const r = spawnSync('bash', ['-c', run], {
      cwd: d,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(d, 'bin')}:${dirname(process.execPath)}:${process.env.PATH}`,
        GITHUB_EVENT_NAME: evento ? 'issues' : 'workflow_dispatch',
        GITHUB_REPOSITORY: 'x/y',
        GITHUB_OUTPUT: join(d, 'salida'),
        ...suyo,
        ...extra,
      },
    })
    return { codigo: r.status, salida: `${r.stdout}${r.stderr}` }
  }
  const leido = corre(paso(wf, 'Extract fields'))
  const campos = salidas(readFileSync(join(d, 'salida'), 'utf8'))
  const aplicar = leido.codigo === 0 ? corre(paso(wf, 'Apply'), campos) : null
  return {
    d,
    antes,
    corre,
    diario: () => readFileSync(join(d, 'gh.log'), 'utf8'),
    leido,
    campos,
    aplicar,
    comentarios: readFileSync(join(d, 'gh.log'), 'utf8'),
    publicado: publicado(),
    intacto: publicado() === antes,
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

describe.each(Object.keys(FLUJOS))('%s', (wf) => {
  it(
    'publica lo aprobado y deja constancia, al etiquetar y a mano, también con CRLF',
    () => {
      for (const [texto, evento] of [
        [cuerpo(wf), true],
        [cuerpo(wf).replaceAll('\n', '\r\n'), false],
      ]) {
        const r = ingesta(wf, texto, { evento, editado: '2026-12-05T09:59:59Z' })
        pasa(r)
        expect(`${r.publicado}${JSON.stringify(r.campos)}`).not.toContain('_No response_')
        for (const v of Object.values(FLUJOS[wf].valores))
          if (v !== 'no aplica') expect(r.comentarios).toContain(v)
        expect(r.comentarios).toContain('lo que se intenta publicar')
        expect(r.comentarios).toContain(CITA)
      }
    },
    T,
  )

  const cambiado = cuerpo(wf).replace(CITA, 'Un texto cambiado que nadie ha aprobado todavía.')
  it.each([
    ['editado tras aprobarlo', { ahora: cambiado, editado: '2026-12-05T10:00:30Z' }, /se editó/],
    [
      'editado tras aprobarlo, a mano',
      { evento: false, editado: '2026-12-05T10:00:30Z' },
      /se editó/,
    ],
    ['editado y vuelto a aprobar a la vez', { ahora: cambiado }, /ya no es el que había/],
    ['a mano y sin la etiqueta puesta', { evento: false, etiquetado: false }, /ya no lleva/],
    ['a mano y sin aprobar', { evento: false, aprobado: null }, /no consta/],
    ['sin poder preguntar a la API', { api: '{"data":null}' }, /no se ha podido comprobar/],
    [
      'sin saber si se editó',
      { api: '{"data":{"repository":{"issue":{"body":"x"}}}}' },
      /no se ha/,
    ],
  ])(
    '%s: no publica y dice por qué',
    (_que, extra, motivo) => {
      const r = ingesta(wf, cuerpo(wf), extra)
      expect(r.leido.codigo).toBe(1)
      expect(r.comentarios).toMatch(motivo)
      expect(r.comentarios).toContain('volver a ponerla')
      expect(r.comentarios).not.toContain('lo que se intenta publicar')
      expect(r.campos).toEqual({})
      expect(r.intacto).toBe(true)
    },
    T,
  )

  it(
    'con un comentario HTML o un rótulo repetido: no publica y dice por qué',
    () => {
      const { texto } = FLUJOS[wf]
      const rotulo = cuerpo(wf).split('\n')[0]
      for (const [mal, motivo] of [
        [`${CITA}\n<!-- oculto -->`, /comentario HTML/],
        [`${CITA}\n\n${rotulo}\n\notro`, /más de una vez/],
      ]) {
        const r = ingesta(wf, cuerpo(wf, { [texto]: mal }))
        expect(r.leido.codigo).toBe(1)
        expect(r.comentarios).toMatch(motivo)
        expect(r.comentarios).toContain('texto corriente')
        expect(r.comentarios).toMatch(/Es la línea \d+ del issue:\n\n```text\n/)
        expect(r.comentarios).not.toContain('lo que se intenta publicar')
        expect(r.intacto).toBe(true)
      }
    },
    T,
  )

  it(
    'editado entre dos aprobaciones: avisa una vez, y la siguiente etiqueta publica',
    () => {
      const editado = '2026-12-05T11:00:00Z'
      const segunda = '2026-12-05T12:00:00Z'
      const una = ingesta(wf, cuerpo(wf), { editado, otraVez: [segunda] })
      expect(una.leido.codigo).toBe(1)
      expect(una.comentarios).toContain('ha cambiado desde la primera vez que se aprobó')
      expect(una.comentarios.trimEnd().endsWith(MARCA_CAMBIO)).toBe(true)
      expect(una.comentarios).not.toContain(CITA)
      expect(una.intacto).toBe(true)

      const aviso = { createdAt: '2026-12-05T12:00:40Z', body: una.comentarios }
      const otraVez = [segunda, '2026-12-05T13:00:00Z']
      const con = (c) => ingesta(wf, cuerpo(wf), { editado, otraVez, comentados: [c] })
      const dos = con({ ...aviso, viewerDidAuthor: true })
      pasa(dos)
      // El aviso imitado por otro, o la marca citada dentro de otro comentario, no.
      for (const falso of [
        { ...aviso, viewerDidAuthor: false },
        { ...aviso, viewerDidAuthor: true, body: `${MARCA_CAMBIO}\n\nVuelve a enviarlo.` },
      ])
        expect(con(falso).intacto).toBe(true)
    },
    T,
  )

  it(
    'el texto no llega a la consola al leerlo, tampoco si `gh` falla y lo repite',
    () => {
      const { texto } = FLUJOS[wf]
      const hostil = `${CITA}\n::error file=x::falso\nx ##[error]falso`
      const separador = `${CITA}\u2028::error::falso\u2029##[error]falso`
      for (const [mal, extra] of [
        [hostil, {}],
        [hostil, { ghRoto: true }],
        [separador, {}],
        [CITA, { api: `${hostil}{` }],
      ]) {
        const { leido } = ingesta(wf, cuerpo(wf, { [texto]: mal }), extra)
        expect(leido.salida).not.toContain('falso')
        expect(leido.salida).not.toContain(CITA)
        const [, marca] = leido.salida.match(/^::stop-commands::(\S+)$/m)
        const ordenes = leido.salida.split('\n').filter((l) => /::|##\[/.test(l))
        expect(ordenes.slice(0, 2)).toEqual([`::stop-commands::${marca}`, `::${marca}::`])
        if (extra.ghRoto) expect(leido.salida).toContain('| gh issue comment ha salido con 4')
        expect(ordenes.slice(2).every((l) => l.startsWith('::error::no se ha publicado'))).toBe(
          true,
        )
        expect(leido.codigo).toBe(mal === hostil && !extra.ghRoto ? 0 : 1)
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
      const r = ingesta(wf, cuerpo(wf), { frozenUntil: '2999-06-06' })
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain('periodo electoral')
      expect(r.comentarios).not.toContain(':x:')
      expect(r.comentarios).toContain('leer otra vez la réplica entera')
      expect(r.intacto).toBe(true)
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
      const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' }
      for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete env[k]
      const git = (...a) =>
        execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], {
          cwd: r.d,
          env,
          encoding: 'utf8',
          stdio: 'pipe',
        })
      const remoto = join(r.d, 'remoto.git')
      git('init', '-q', '--bare', '-b', 'main', remoto)
      git('init', '-q', '-b', 'main')
      git('remote', 'add', 'origin', remoto)
      // `main` como estaba antes de aplicar el voto.
      writeFileSync(join(r.d, FICHERO), r.antes)
      mkdirSync(join(r.d, 'scripts'))
      copyFileSync('scripts/empujar-replica.sh', join(r.d, 'scripts/empujar-replica.sh'))
      git('add', 'public/data', 'scripts')
      git('commit', '-q', '-m', 'x')
      git('push', '-q', '-u', 'origin', 'main')
      writeFileSync(join(r.d, FICHERO), r.publicado)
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
      const limpio = { GIT_CONFIG_GLOBAL: '/dev/null', ESPERA: '0' }
      for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) limpio[k] = undefined
      const hecho = r.corre(paso(VOTOS, 'Commit'), r.campos, limpio)
      const enMain = (f) => git('--git-dir', remoto, 'show', `main:${f}`)
      const historia = git('--git-dir', remoto, 'log', '--format=%s', 'main').trim().split('\n')
      const alCerrar = {
        ...r.campos,
        ...salidas(readFileSync(join(r.d, 'salida'), 'utf8')),
      }
      return { r, hecho, enMain, historia, git, remoto, alCerrar }
    }

    it(
      'sube el voto con sus derivados y nada más, y cierra el issue',
      () => {
        const { r, hecho, enMain, historia, git, remoto, alCerrar } = empuja()
        expect(hecho.codigo, hecho.salida).toBe(0)
        expect(historia).toEqual(['feat(pleno-vote): ingest from #7', 'x'])
        expect(enMain(FICHERO)).toBe(r.publicado)
        expect(
          git('--git-dir', remoto, 'show', '--name-only', '--format=', 'main').trim().split('\n'),
        ).toEqual(['public/data/derivado.json', FICHERO])

        const cierre = r.corre(paso(VOTOS, 'Close'), alCerrar)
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
        const { r, hecho, enMain, git, remoto, alCerrar } = empuja(null, 'exit 1')
        expect(hecho.codigo, hecho.salida).toBe(0)
        expect(hecho.salida).toContain('::warning::')
        expect(enMain(FICHERO)).toBe(r.publicado)
        expect(
          git('--git-dir', remoto, 'show', '--name-only', '--format=', 'main').trim().split('\n'),
        ).toEqual([FICHERO])
        const cierre = r.corre(paso(VOTOS, 'Close'), alCerrar)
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
        const { r, alCerrar } = empuja()
        writeFileSync(
          join(r.d, 'bin/gh'),
          `#!/bin/bash\necho "$@" >> "${r.d}/gh.log"\n[ "$2" != comment ]\n`,
          { mode: 0o755 },
        )
        expect(r.corre(paso(VOTOS, 'Close'), alCerrar).codigo).not.toBe(0)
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
        // Con el paso en rojo, Actions no llega a «Close»: no lleva ningún `if:`.
        expect(paso(VOTOS, 'Close').if).toBeUndefined()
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
      expect(r.comentarios).toContain(quote)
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
      const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ISSUE_NUMBER: '7' }
      for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete env[k]
      const git = (...a) => execFileSync('git', a, { cwd: r.d, env, encoding: 'utf8' })
      const remoto = join(r.d, 'remoto.git')
      git('init', '-q', '--bare', remoto)
      git('init', '-q', '-b', 'main')
      git('remote', 'add', 'origin', remoto)
      git('-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-q', '--allow-empty', '-m', 'x')
      git('push', '-q', '-u', 'origin', 'main')
      mkdirSync(join(r.d, 'scripts'))
      copyFileSync('scripts/empujar-replica.sh', join(r.d, 'scripts/empujar-replica.sh'))
      execFileSync('bash', ['-c', paso(WF, 'Commit').run], { cwd: r.d, env, stdio: 'pipe' })
      const subidos = git('--git-dir', remoto, 'show', '--name-only', '--format=%s', 'main')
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

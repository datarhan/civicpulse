#!/usr/bin/env tsx
/**
 * CLI de curador: CORREGIR el resultado o el título de una votación publicada,
 * dejando constancia firmada en `corrections[]` de public/data/pleno-votes.json.
 *
 *   npm run corregir-resultado -- <voteId> \
 *     [--resultado <aprobado|rechazado|…>] [--titulo "<título literal>"] \
 *     --fuente <url del acta o de la página de la sesión> \
 *     --reason "<≥20 caracteres>" --editor "<nombre>" [--dry-run]
 *
 * Es la hermana de `corregir-voto`, que corrige quién votó qué. Existe porque
 * `pleno-vote` ya no reescribe una votación publicada, y retirarla y volver a
 * publicarla la quita del sitio entretanto y no dice al lector qué cambió.
 *
 * Es nivel C: la ejecuta y la firma una persona, nunca un proceso. Con el
 * resultado cambia la fuente que se cita para él; ni el reparto ni el plazo se
 * tocan.
 *
 * `--fuente` tiene que ser un documento del Ayuntamiento y de ESA sesión: el acta
 * que lista public/data/pleno-actas.json o la página que enlaza plenos.json. No
 * vale la fecha de la carpeta, que `corregir-voto` admite si el acta no está en la
 * lista: hoy todas las votaciones publicadas la tienen, y la página de la sesión
 * dice el resultado cuando aún no hay acta.
 *
 * leer → validateSnapshot → mutar (pura) → revalidar la instantánea ENTERA → escribir.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { rechazoDeFirma } from '../src/scraper/firma-de-persona'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import {
  ALLOWED_OUTCOMES,
  correccionesDeResultado,
  correctVoteOutcome,
  RETRACTION_REASON_MIN,
  exigirSuReparto,
  validateSnapshot,
  voteSourceKindForUrl,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteOutcome,
  type VoteSourceKind,
} from '../src/scraper/pleno-votes'
import { porQueNoEsSuActa } from '../src/scraper/regmeet-documentos'
import { avisaDeDesmentidas, avisaSiNoSeJuzga, corporacionPublicada } from './lib/corporacion'

const DATOS = resolve('public/data')
const DATA_PATH = resolve(DATOS, 'pleno-votes.json')

function getFlag(name: string): string | null {
  const i = process.argv.indexOf(name)
  return i < 0 ? null : (process.argv[i + 1] ?? null)
}

function bail(msg: string, code = 2): never {
  process.stderr.write(`[corregir-resultado] ${msg}\n`)
  process.exit(code)
}

function usage(): never {
  process.stderr.write(
    'Uso:\n' +
      '  npm run corregir-resultado -- <voteId> \\\n' +
      `    [--resultado ${ALLOWED_OUTCOMES.join('|')}] [--titulo "<título>"] \\\n` +
      '    --fuente <url del acta o de la página de la sesión> \\\n' +
      `    --reason "<≥${RETRACTION_REASON_MIN} caracteres>" --editor "<nombre>" [--dry-run]\n\n` +
      'Hace falta --resultado, --titulo o los dos.\n',
  )
  process.exit(1)
}

/** Las filas de un fichero de listas; si no se puede leer, no se comprueba a ciegas. */
function filas<T>(fichero: string): T[] {
  try {
    return JSON.parse(readFileSync(resolve(DATOS, fichero), 'utf8')).items as T[]
  } catch (err) {
    bail(`${fichero} no se puede leer (${(err as Error).message}); no se comprueba a ciegas`)
  }
}

/** Por qué ese documento no es de la sesión del voto, o null si lo es. */
function rechazoDeSesion(kind: VoteSourceKind, url: string, voto: PlenoVote): string | null {
  if (kind === 'regmeet') {
    const pagina = filas<{ id: string; link?: string }>('plenos.json').find(
      (p) => p.id === voto.plenoId,
    )?.link
    return pagina === url
      ? null
      : `--fuente no es la página de la sesión de ${voto.id}: plenos.json enlaza ${pagina ?? '(ninguna)'}`
  }
  // Las demás clases las rechaza `correctVoteOutcome`, con la lista de las que valen.
  if (kind !== 'acta') return null
  const actas = filas<{ plenoId: string; url: string }>('pleno-actas.json')
  const listada = actas.find((a) => a.plenoId === voto.plenoId)
  if (!listada)
    return (
      `el acta de la sesión de ${voto.id} todavía no está en pleno-actas.json, así que no se ` +
      `puede comprobar que --fuente lo sea; la página de la sesión sí vale`
    )
  return porQueNoEsSuActa(url, { id: voto.plenoId, date: voto.plenoDate }, actas) === null
    ? null
    : `--fuente no es el acta de la sesión de ${voto.id}: pleno-actas.json lista ${listada.url}`
}

/**
 * Los hallazgos publicados que habría que releer. Una ficha no guarda a qué
 * votación se refiere, sólo su sesión: se separan las que escriben su id de las
 * demás de la misma sesión, y no se dice que éstas dependan de ella.
 */
function hallazgosParaReleer(voto: PlenoVote): string {
  let fichas: { id: string; plenoId?: string }[]
  try {
    fichas = JSON.parse(readFileSync(resolve(DATOS, 'pleno-findings.json'), 'utf8')).items
    if (!Array.isArray(fichas)) throw new Error('items no es una lista')
  } catch (err) {
    return `  No se han podido leer las fichas de pleno-findings.json (${(err as Error).message}): busca a mano los hallazgos que citen ${voto.id}\n`
  }
  // `10yl550-06` también es el principio de la declaración `10yl550-062-acu-…`.
  const suId = new RegExp(`(?<![\\w-])${voto.id}(?![\\w-])`)
  const citan = fichas.filter((f) => suId.test(JSON.stringify(f)))
  const sesion = fichas.filter((f) => f.plenoId === voto.plenoId && !citan.includes(f))
  const linea = (que: string, fs: typeof fichas) =>
    fs.length > 0 ? `  ${que}: ${fs.map((f) => f.id).join(', ')}\n` : ''
  return (
    linea('Relee los hallazgos que citan esta votación', citan) +
      linea('Relee los hallazgos de la misma sesión, por si alguno se apoya en ella', sesion) ||
    '  Ningún hallazgo publicado es de esta sesión ni cita esta votación\n'
  )
}

function main() {
  // Antes de leer nada: una opción que este CLI no conoce no se ignora
  // (src/scraper/opciones-cli.ts).
  rechazarOpcionesDesconocidas('corregir-resultado', {
    banderas: ['--dry-run'],
    conValor: ['--resultado', '--titulo', '--fuente', '--reason', '--editor'],
  })
  const voteId = process.argv[2]
  if (!voteId || voteId.startsWith('--')) usage()

  const resultado = getFlag('--resultado')
  const titulo = getFlag('--titulo')
  const fuente = getFlag('--fuente')
  const reason = getFlag('--reason')
  const editor = getFlag('--editor')
  if (!(resultado || titulo) || !fuente || !reason || !editor) usage()

  if (reason.trim().length < RETRACTION_REASON_MIN)
    bail(
      `--reason debe tener ≥${RETRACTION_REASON_MIN} caracteres (tiene ${reason.trim().length}): ` +
        `se publica junto a la votación`,
    )
  const firma = rechazoDeFirma(editor)
  if (firma) bail(`--editor: ${firma}`, 1)
  if (resultado && !(ALLOWED_OUTCOMES as readonly string[]).includes(resultado))
    bail(`--resultado "${resultado}": tiene que ser uno de ${ALLOWED_OUTCOMES.join(', ')}`)
  const kind = voteSourceKindForUrl(fuente)
  if (kind == null) bail(`--fuente "${fuente}": no se reconoce qué clase de documento es`)

  if (!existsSync(DATA_PATH)) bail(`${DATA_PATH} no existe`)
  const escanosEn = corporacionPublicada()
  let snap: PlenoVotesSnapshot
  try {
    // Nunca se escribe encima de una instantánea rota.
    snap = validateSnapshot(JSON.parse(readFileSync(DATA_PATH, 'utf8')))
  } catch (err) {
    bail(`la instantánea actual no valida: ${(err as Error).message}`)
  }

  avisaDeDesmentidas('corregir-resultado', snap, escanosEn)

  const antes = snap.items.find((v) => v.id === voteId)
  const sesion = antes && rechazoDeSesion(kind, fuente, antes)
  if (sesion) bail(sesion, 1)

  const at = new Date().toISOString()
  let next: PlenoVotesSnapshot
  try {
    next = correctVoteOutcome(
      snap,
      voteId,
      {
        ...(resultado ? { outcome: resultado as VoteOutcome } : {}),
        ...(titulo ? { title: titulo } : {}),
        source: {
          kind,
          url: fuente,
          publisher: 'Ayuntamiento de Riba-roja de Túria',
          retrievedAt: at.slice(0, 10),
          verification: 'sin-verificar',
        },
      },
      { reason, editor, at },
      escanosEn,
    )
  } catch (err) {
    bail((err as Error).message)
  }

  let validated: PlenoVotesSnapshot
  try {
    validated = validateSnapshot({ ...next, generatedAt: at })
    exigirSuReparto(validated, voteId, escanosEn)
    avisaSiNoSeJuzga('corregir-resultado', validated, voteId, escanosEn)
  } catch (err) {
    bail(`no se escribe — la instantánea quedaría inválida: ${(err as Error).message}`, 1)
  }
  const despues = validated.items.find((v) => v.id === voteId)!

  const linea = (que: string, a: string, b: string) =>
    `  ${que}: «${a}»${a === b ? ' (no se toca)' : ` → «${b}»`}\n`
  process.stdout.write(
    `[corregir-resultado] ${voteId}\n` +
      linea('resultado', antes!.outcome, despues.outcome) +
      linea('título', antes!.title, despues.title) +
      linea('fuente del resultado', antes!.sourceUrl, despues.sourceUrl) +
      `  fuente de la corrección: ${fuente} (${kind})\n` +
      `  reparto y plazo: no se tocan\n` +
      `  correcciones de resultado o título: ${correccionesDeResultado(validated, voteId).length}\n` +
      `  editor: ${editor}\n`,
  )

  if (process.argv.includes('--dry-run')) {
    process.stdout.write('[corregir-resultado] --dry-run: no se ha escrito nada\n')
    return
  }
  writeFileSync(DATA_PATH, JSON.stringify(validated, null, 2) + '\n', 'utf8')
  process.stdout.write(
    `[corregir-resultado] escrito ${DATA_PATH}\n` +
      `  Falta rehacer los ficheros que cuentan votaciones por resultado: npm run refresh\n` +
      hallazgosParaReleer(despues),
  )
}

main()

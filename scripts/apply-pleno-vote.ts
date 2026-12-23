/**
 * Curator CLI: record an official pleno vote into public/data/pleno-votes.json.
 *
 * Usage (positional, for quick terminal use):
 *   npm run pleno-vote -- <pleno-id> <item#> <outcome> \
 *                         "<verbatim acuerdo title>" \
 *                         <source-url> \
 *                         "PSOE:a_favor,PP:en_contra,VOX:abstencion,Compromís:a_favor"
 *
 * Or (preferred, for GH Issue ingestion):
 *   npm run pleno-vote -- --file vote.json
 *
 * The file form is one JSON object matching the PlenoVote schema (the same one
 * that ships in pleno-votes.json). Both forms re-validate the ENTIRE snapshot
 * after the insert — a single broken record refuses the write.
 *
 * Una votación ya publicada no se reescribe: sólo se actualiza lo que no es la
 * afirmación —el área, el cotejo, la nota—, y con la firma de una persona, que se
 * anota en `updates[]` (scripts/lib/votacion-publicada.ts):
 *   npm run pleno-vote -- --file vote.json --reason "<≥20 caracteres>" --editor "<nombre>"
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  procedenciaDeUnDocumento,
  RETRACTION_REASON_MIN,
  sameTally,
  updateVote,
  exigirSuReparto,
  validateSnapshot,
  validateVote,
  ALLOWED_BLOCS,
  ALLOWED_DIRECTIONS,
  ALLOWED_OUTCOMES,
  BREAKDOWN_SOURCE_KINDS,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteDirection,
  type VoteBloc,
} from '../src/scraper/pleno-votes'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import { avisaDeDesmentidas, avisaSiNoSeJuzga, corporacionPublicada } from './lib/corporacion'
import { documentosDelSitio } from './lib/documento-de-sesion'
import { rechazoDeFirma } from '../src/scraper/firma-de-persona'
import {
  cambiosDeFila,
  rechazoDeArea,
  rechazoDeCotejo,
  viaConRastro,
} from './lib/votacion-publicada'

const DATA_PATH = resolve('public/data/pleno-votes.json')
const PLENOS_PATH = resolve('public/data/plenos.json')

function loadSnapshot(): PlenoVotesSnapshot {
  if (!existsSync(DATA_PATH)) {
    return {
      generatedAt: new Date().toISOString(),
      source: {
        description:
          'Curated voting records transcribed from published pleno actas (Ayuntamiento de Riba-roja de Túria).',
        contract: 'Human-edited, schema-validated. Mutations only via npm run pleno-vote CLI.',
      },
      stats: {
        total: 0,
        byOutcome: { aprobado: 0, rechazado: 0, retirado: 0, aplazado: 0 },
        byPleno: {},
        retracted: { record: 0, breakdown: 0, plazo: 0 },
      },
      items: [],
      retractions: [],
      corrections: [],
    }
  }
  return validateSnapshot(JSON.parse(readFileSync(DATA_PATH, 'utf8')))
}

/**
 * Spelling for "the acta records this vote but does not name the group". The
 * positional form is a shell string, so `null` needs a literal token; both the
 * JSON spelling and the Castilian one are accepted because a curator typing at
 * a terminal will reach for either.
 */
const UNNAMED_BLOC = new Set(['null', 'sin-identificar'])

function parseVoteTuples(spec: string) {
  return spec.split(',').map((pair) => {
    const [bloc, direction] = pair.split(':').map((s) => s.trim())
    if (!bloc || !direction) {
      throw new Error(`malformed vote tuple "${pair}" (expected "<bloc>:<direction>")`)
    }
    if (UNNAMED_BLOC.has(bloc)) {
      if (!(ALLOWED_DIRECTIONS as readonly string[]).includes(direction)) {
        throw new Error(
          `unknown direction "${direction}" (allowed: ${ALLOWED_DIRECTIONS.join(', ')})`,
        )
      }
      return { bloc: null, direction: direction as VoteDirection }
    }
    if (!(ALLOWED_BLOCS as readonly string[]).includes(bloc)) {
      throw new Error(
        `unknown bloc "${bloc}" (allowed: ${ALLOWED_BLOCS.join(', ')}, or ` +
          `${[...UNNAMED_BLOC].join('/')} when the acta does not name the group)`,
      )
    }
    if (!(ALLOWED_DIRECTIONS as readonly string[]).includes(direction)) {
      throw new Error(
        `unknown direction "${direction}" (allowed: ${ALLOWED_DIRECTIONS.join(', ')})`,
      )
    }
    return { bloc: bloc as VoteBloc, direction: direction as VoteDirection }
  })
}

/** El pleno de una votación nueva, venga tecleada o en un fichero. */
function lookupPleno(plenoId: string): { date: string } {
  if (!existsSync(PLENOS_PATH)) bail('plenos.json not found — run `npm run scrape:plenos` first')
  const plenos = JSON.parse(readFileSync(PLENOS_PATH, 'utf8')) as {
    items: { id: string; date: string }[]
  }
  const match = plenos.items.find((p) => p.id === plenoId)
  if (!match) bail(`pleno id "${plenoId}" not found in plenos.json`)
  return { date: match.date }
}

function usage(): never {
  process.stderr.write(
    'Usage:\n' +
      '  npm run pleno-vote -- <pleno-id> <item#> <outcome> "<title>" <source-url> "<votes>"\n' +
      '  npm run pleno-vote -- --file path/to/vote.json\n' +
      '  (to update a published vote, add --reason "<why>" --editor "<person>")\n\n' +
      `Outcomes:   ${ALLOWED_OUTCOMES.join(', ')}\n` +
      `Blocs:      ${ALLOWED_BLOCS.join(', ')}\n` +
      `            ${[...UNNAMED_BLOC].join(' / ')} — the acta records the vote but names no group\n` +
      `Directions: ${ALLOWED_DIRECTIONS.join(', ')}\n`,
  )
  process.exit(1)
}

function bail(msg: string): never {
  process.stderr.write(`[pleno-vote] ${msg}\n`)
  process.exit(1)
}

/** Un voto mal escrito es un aviso para quien lo teclea, no una traza. */
function valida(raw: unknown): PlenoVote {
  try {
    return validateVote(raw)
  } catch (err) {
    return bail(`no se escribe: ${(err as Error).message}`)
  }
}

/** La firma de una actualización, mirada antes de leer nada; `null` si no la hay. */
function leeFirma(reason: string | undefined, editor: string | undefined) {
  if (reason === undefined && editor === undefined) return null
  if (reason === undefined || editor === undefined) bail('--reason y --editor van juntos')
  if (reason.trim().length < RETRACTION_REASON_MIN)
    bail(`--reason debe tener ≥${RETRACTION_REASON_MIN} caracteres (tiene ${reason.trim().length})`)
  const rechazo = rechazoDeFirma(editor)
  if (rechazo) bail(`--editor: ${rechazo}`)
  return { reason, editor }
}

function main() {
  // Antes de leer nada: una opción que este CLI no conoce no se ignora
  // (src/scraper/opciones-cli.ts).
  const conValor = ['--file', '--reason', '--editor']
  rechazarOpcionesDesconocidas('pleno-vote', { conValor })
  const argv = process.argv.slice(2)
  const valorDe = (o: string) => (argv.includes(o) ? argv[argv.indexOf(o) + 1] : undefined)
  const args = argv.filter((a, i) => !conValor.includes(a) && !conValor.includes(argv[i - 1]))
  const firma = leeFirma(valorDe('--reason'), valorDe('--editor'))
  const file = valorDe('--file')
  let incoming: PlenoVote

  if (file !== undefined) {
    if (!file || args.length > 0) usage()
    const raw = JSON.parse(readFileSync(resolve(file), 'utf8'))
    incoming = valida(raw)
  } else if (args.length === 6) {
    const [plenoId, itemStr, outcome, title, sourceUrl, voteSpec] = args
    const item = Number(itemStr)
    if (!Number.isInteger(item) || item <= 0) usage()
    const { date } = lookupPleno(plenoId)
    const votes = parseVoteTuples(voteSpec)
    // The positional form is «I am reading one document and typing it in», so
    // that one document is cited for both halves — and the validator then
    // refuses the combination that caused the 2026-08-05 migration: a per-bloc
    // tally attributed to a source that publishes no tally. To enter a vote
    // whose outcome and breakdown come from DIFFERENT documents (a regmeet
    // outcome with a transcript breakdown, the ordinary case), use --file.
    const today = new Date().toISOString().slice(0, 10)
    const procedencia = procedenciaDeUnDocumento({
      url: sourceUrl,
      conDesglose: votes.length > 0,
      retrievedAt: today,
    })
    if ('rechazo' in procedencia) {
      process.stderr.write(
        procedencia.rechazo === 'clase-desconocida'
          ? `[pleno-vote] unrecognised source url "${sourceUrl}" — cannot tell what kind of ` +
              `document it is, and guessing is how a breakdown ends up cited to something ` +
              `that does not publish one. Use --file and state provenance explicitly.\n`
          : `[pleno-vote] ${sourceUrl} publishes no per-bloc breakdown, so it cannot be the ` +
              `source of one. Record the outcome from it and the tally from the document that ` +
              `does carry it (the session transcript, or the acta) via:\n` +
              `  npm run pleno-vote -- --file <vote.json>\n`,
      )
      process.exit(1)
    }
    incoming = valida({
      id: `${plenoId}-${String(item).padStart(2, '0')}`,
      plenoId,
      plenoDate: date,
      itemNumber: item,
      title,
      outcome,
      votes,
      provenance: procedencia.provenance,
      sourceUrl,
      sourcePublisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: today,
    })
  } else {
    usage()
  }

  // Named before the snapshot-level failure, which would otherwise point a
  // curator at the one-shot migration script rather than at their own input.
  if (!incoming.provenance) {
    process.stderr.write(
      `[pleno-vote] ${incoming.id} has no provenance. A published vote states where each ` +
        `half comes from:\n` +
        `  "provenance": {\n` +
        `    "outcome":   { "kind": "regmeet", "url": "…", "publisher": "…", ` +
        `"retrievedAt": "YYYY-MM-DD", "verification": "sin-verificar" },\n` +
        `    "breakdown": { "kind": "transcripcion", "url": "/data/pleno-transcripts/<plenoId>.txt", ` +
        `… }   // or null when no tally is published\n` +
        `  }\n` +
        `Allowed breakdown kinds: ${BREAKDOWN_SOURCE_KINDS.join(', ')}.\n`,
    )
    process.exit(1)
  }

  const escanosEn = corporacionPublicada()
  let snap = loadSnapshot()
  avisaDeDesmentidas('pleno-vote', snap, escanosEn)
  const existingIdx = snap.items.findIndex((v) => v.id === incoming.id)
  if (existingIdx >= 0) {
    // Sustituir la fila borraba el desglose publicado sin dejar rastro de qué
    // decía ni de quién lo cambió (rx4hb4-10/-11, 13-10-2026). Un desglose
    // publicado sólo cambia por el libro de correcciones, firmado, y sólo se
    // quita por el de retiradas: vaciarlo aquí (`votes: []` con un sello escrito
    // a mano) no archivaría lo que decía. Si lo publicado está vacío, la fila
    // entrante es un primer desglose o la vuelta de uno retirado, y de eso
    // responde `validateSnapshot` con su propio mensaje.
    const existing = snap.items[existingIdx]
    if (existing.votes.length > 0 && incoming.votes.length === 0) {
      process.stderr.write(
        `[pleno-vote] ${incoming.id} publica un desglose y la fila nueva lo vacía. Quitar un ` +
          `desglose publicado deja constancia en el libro de retiradas: npm run retract-vote -- ` +
          `${incoming.id} --breakdown --reason … --editor …\n`,
      )
      process.exit(1)
    }
    if (
      existing.votes.length > 0 &&
      incoming.votes.length > 0 &&
      !sameTally(existing.votes, incoming.votes)
    ) {
      process.stderr.write(
        `[pleno-vote] ${incoming.id} ya está publicado con otro desglose. Cambiar un desglose ` +
          `publicado deja constancia: npm run corregir-voto -- ${incoming.id} --votos … ` +
          `--fuente … --reason … --editor …\n`,
      )
      process.exit(1)
    }
    // Queda el mismo reparto, o un primero sobre uno retirado: ése trae siempre
    // cambios rechazados (su sello y su fuente), y no se sustituye la fila.
    const { rechazados, actualizados } = cambiosDeFila(existing, incoming)
    if (rechazados.length > 0) {
      process.stderr.write(
        `[pleno-vote] ${incoming.id} ya está publicado, y esta orden no cambia sin dejar ` +
          `constancia lo que dice:\n` +
          rechazados.map((c) => `  ${c.texto}\n`).join('') +
          (sameTally(existing.votes, incoming.votes)
            ? viaConRastro(snap, incoming, rechazados, escanosEn)
            : `Su desglose está retirado, y publicarlo otra vez lo firma una persona: ` +
              `npm run retract-vote -- ${incoming.id} --unretract --breakdown --reason … --editor …\n`),
      )
      process.exit(1)
    }
    if (actualizados.length === 0) {
      process.stdout.write(`[pleno-vote] ${incoming.id} ya está publicado así: no cambia nada\n`)
      return
    }
    const lista = actualizados.map((c) => `  ${c.texto}`).join('\n')
    if (!firma)
      bail(
        `${incoming.id} ya está publicado, y estos cambios los firma una persona, con su motivo:\n` +
          `${lista}\n  npm run pleno-vote -- --file <vote.json> --reason "…" --editor "…"`,
      )
    const cambia = (campo: string) => actualizados.some((c) => c.campo.startsWith(campo))
    const mal =
      (cambia('department') ? rechazoDeArea(incoming.department) : null) ??
      rechazoDeCotejo(
        incoming,
        documentosDelSitio,
        (['outcome', 'breakdown'] as const).filter((m) => cambia(`provenance.${m}.`)),
      )
    if (mal) bail(mal)
    snap = updateVote(snap, incoming, { ...firma, at: new Date().toISOString() })
    process.stdout.write(
      `[pleno-vote] ${incoming.id} actualiza:\n${lista}\n` +
        (cambia('department')
          ? '  Falta rehacer los ficheros que cuentan votaciones por área: npm run refresh\n'
          : ''),
    )
  } else {
    if (firma)
      bail(
        `${incoming.id} no está publicado: --reason y --editor firman un cambio en una votación ` +
          `publicada, y aquí no quedarían en ningún sitio`,
      )
    // La fecha decide qué corporación juzga el reparto: no la elige la fila.
    const { date } = lookupPleno(incoming.plenoId)
    if (incoming.plenoDate !== date)
      bail(
        `el pleno "${incoming.plenoId}" fue el ${date} según plenos.json, y ${incoming.id} dice ` +
          `${incoming.plenoDate}`,
      )
    const mal = rechazoDeCotejo(incoming, documentosDelSitio)
    if (mal) bail(mal)
    snap.items.push(incoming)
  }

  // sort newest session first, then item ascending
  snap.items.sort((a, b) =>
    a.plenoDate === b.plenoDate
      ? a.itemNumber - b.itemNumber
      : b.plenoDate.localeCompare(a.plenoDate),
  )

  snap.generatedAt = new Date().toISOString()
  let validated: PlenoVotesSnapshot
  try {
    validated = validateSnapshot(snap)
    exigirSuReparto(validated, incoming.id, escanosEn)
    avisaSiNoSeJuzga('pleno-vote', validated, incoming.id, escanosEn)
  } catch (err) {
    process.stderr.write(`[pleno-vote] no se escribe: ${(err as Error).message}\n`)
    process.exit(1)
  }
  writeFileSync(DATA_PATH, JSON.stringify(validated, null, 2) + '\n', 'utf8')
  process.stdout.write(`[pleno-vote] wrote ${validated.items.length} record(s) → ${DATA_PATH}\n`)
}

main()

/**
 * Run LLM claim extraction on pleno transcripts and write suggestions to
 * public/data/pleno-claims-suggestions.json. Mirrors the curation contract
 * of the vote-suggestion pipeline — requiresHumanApproval:true on every
 * record; verification is added by the separate verifier pass.
 *
 *   npx tsx scripts/extract-pleno-claims.ts <plenoId>
 *   npx tsx scripts/extract-pleno-claims.ts --all
 *   npx tsx scripts/extract-pleno-claims.ts 1sqj7is --min-confidence 0.4
 *
 * Always uses the LLM engine (there is no regex fallback for claims — they
 * are natural-language by nature).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { extractClaimsWithLlm } from '../src/scraper/pleno-claim-llm'
import type {
  PlenoClaim,
  PlenoClaimsSnapshot,
  ClaimType,
  ClaimTopic,
} from '../src/scraper/pleno-claim'
import { ALLOWED_CLAIM_TYPES, ALLOWED_CLAIM_TOPICS } from '../src/scraper/pleno-claim'
import { buscadorDeCitas, ocultarDisputas, type Ocultacion } from '../src/scraper/citas-sin-disputa'
import { assessTranscript } from '../src/scraper/transcript-quality'
import { alignSpeakerMap, blocResolverFor } from '../src/scraper/speaker-map-align'
import { parseDiarizedTranscript, transcripcionConNombres } from '../src/scraper/voice-id'
import type { SpeakerMap } from '../src/scraper/speaker-map'
import {
  seatsFromOfficials,
  type BlocSeats,
  type OfficialsDoc,
} from '../src/scraper/corporation-seats'
import { resetBudget, loadConfigFromEnv, getRunStats } from '../src/llm/client'
import { startRun, formatManifest } from '../src/scraper/run-manifest'
import { anotarDesenlace, decidirDesenlace } from '../src/scraper/pleno-claims-desenlace'
import { vedaActiva } from './lib/veda'

const OUT_PATH = resolve('public/data/pleno-claims-suggestions.json')
// These are read one file at a time, keyed by plenoId, so the
// data-graph scanner — which looks for literal `.json` paths — cannot see
// them. Declared here, beside the code, so `check:data-graph` can hold the
// graph to it.
// data-graph: reads pleno-transcripts/
// data-graph: reads pleno-speaker-map/
// data-graph: reads pleno-disputas/
const TRANSCRIPT_DIR = resolve('public/data/pleno-transcripts')
const PLENOS_PATH = resolve('public/data/plenos.json')
const OFFICIALS_PATH = resolve('public/data/officials.json')
const AGENDAS_PATH = resolve('public/data/plenos-agendas.json')

interface PlenoMeta {
  id: string
  date: string
  title?: string
}

type Officials = OfficialsDoc

function loadPlenos(): PlenoMeta[] {
  if (!existsSync(PLENOS_PATH)) throw new Error('plenos.json not found — run scrape:plenos first')
  return JSON.parse(readFileSync(PLENOS_PATH, 'utf8')).items as PlenoMeta[]
}

function loadCurrentSeats(): BlocSeats[] {
  if (!existsSync(OFFICIALS_PATH)) {
    throw new Error('officials.json not found — run scrape:officials first')
  }
  return seatsFromOfficials(JSON.parse(readFileSync(OFFICIALS_PATH, 'utf8')) as Officials)
}

function loadAgendaFor(plenoId: string) {
  if (!existsSync(AGENDAS_PATH)) return []
  const doc = JSON.parse(readFileSync(AGENDAS_PATH, 'utf8')) as {
    plenos?: Array<{
      id: string
      agenda?: Array<{
        number: number
        title: string
        department?: string | null
        expediente?: string | null
      }>
    }>
  }
  const p = doc.plenos?.find((x) => x.id === plenoId)
  return p?.agenda ?? []
}

/**
 * Las líneas que el motor de dos modelos marcó, ocultas; null si la transcripción
 * es de otro motor. Un texto de ése sin su ficha se reconoce por la copia que deja
 * en `.cache/`: sólo en la máquina que lo hizo, así que no sustituye a publicarla.
 */
function sinDisputas(plenoId: string, transcript: string): Ocultacion | null {
  const ficha = join('pleno-disputas', `${plenoId}.json`)
  if (existsSync(resolve(ficha))) {
    let doc: unknown = null
    try {
      doc = JSON.parse(readFileSync(resolve(ficha), 'utf8'))
    } catch {
      return { ok: false, motivo: `${ficha} no se puede leer` }
    }
    return ocultarDisputas(transcript, doc, plenoId)
  }
  const copia = resolve('.cache/transcripcion-doble', plenoId, 'transcripcion.txt')
  if (existsSync(copia) && readFileSync(copia, 'utf8') === transcript)
    return { ok: false, motivo: `es del motor de dos modelos y falta ${ficha}` }
  return null
}

/**
 * Window-level outcomes across the whole run, for the manifest.
 *
 * The manifest's attempted/judged counters are per PLENO, so a session whose
 * backend refused on 40% of its windows still reads 1-of-1 judged — which is
 * what happened on 2026-08-11 (14 zero-token failures, 144 short-circuited
 * calls, exit 0). Claims are only as complete as the windows that answered.
 */
const windowTally = { answered: 0, unanswered: 0 }

/** La sesión no se extrae por su ficha de disputas. No es «salió vacía». */
class NegadaPorDisputas extends Error {}

async function runOne(
  plenoId: string,
  plenos: PlenoMeta[],
  currentSeats: { bloc: string; seats: number }[],
  minConfidence: number,
  concurrency: number,
): Promise<PlenoClaim[]> {
  const path = resolve(TRANSCRIPT_DIR, `${plenoId}.txt`)
  if (!existsSync(path)) {
    process.stderr.write(`[extract·claims] transcript missing: ${path}\n`)
    return []
  }
  const pleno = plenos.find((p) => p.id === plenoId)
  if (!pleno) {
    process.stderr.write(`[extract·claims] plenoId "${plenoId}" not in plenos.json\n`)
    return []
  }
  const transcript = readFileSync(path, 'utf8')
  // Content-sanity gate: never extract claims from an empty, truncated, or
  // non-transcript file (a failed download / interrupted Whisper run) — junk
  // claims would flow toward curated findings. Skip loudly instead.
  // Lo que se extrae de aquí se publica, así que no se lee ninguna asignación
  // de la identificación por voz (`pleno-speakers/`) ni una transcripción que
  // lleve nombres puestos por ella. Hasta el 2026-11-23 este script pasaba
  // las asignaciones de nivel alto al modelo, que escribía `speakerSlug` en
  // filas servidas, sin firma de curador. Nombrar a una persona lo hace un
  // curador, por hallazgo, con `promote-claim`.
  // También quien ya no ocupa escaño: su nombre pudo quedar en un rótulo.
  const doc = JSON.parse(readFileSync(OFFICIALS_PATH, 'utf8')) as Officials & {
    formerOfficials?: Array<{ name: string }>
  }
  const nombres = [...(doc.officials ?? []), ...(doc.formerOfficials ?? [])].map((o) => o.name)
  if (transcripcionConNombres(transcript, nombres)) {
    process.stderr.write(
      `[extract·claims] ${plenoId}: la transcripción lleva nombres de la identificación por voz; ` +
        'no se extrae de ella. La publicada debe llevar hablantes anónimos (SPEAKER_NN).\n',
    )
    return []
  }
  const quality = assessTranscript(transcript)
  if (!quality.ok) {
    process.stderr.write(
      `[extract·claims] ${plenoId}: transcripción no apta, se omite — ${quality.issues.join('; ')} ` +
        `(${quality.stats.chars} chars, ${quality.stats.timestampedLines}/${quality.stats.nonEmptyLines} líneas con marca de tiempo)\n`,
    )
    return []
  }
  const filtro = sinDisputas(plenoId, transcript)
  if (filtro?.ok === false) {
    throw new NegadaPorDisputas(filtro.motivo)
  }
  if (filtro) {
    const o = filtro.ocultas
    process.stdout.write(
      `[extract·claims]   ${plenoId} · ${o.total} de ${filtro.lineas} líneas ocultas al modelo ` +
        `(${o.disputadas} en disputa, ${o.conHoraEstimada} con hora estimada)\n`,
    )
  }
  const agendaItems = loadAgendaFor(plenoId)
  // En veda electoral (LOREG) no se atribuye nada: ni grupo ni persona. Una
  // sesión sin grupos todavía se extrae igual, con `speakerGroup: null`, que es lo
  // honesto —«no lo decimos»—; su mapa se hace tras la veda. Las que ya llevan
  // grupos no llegan aquí: el bucle de abajo las conserva.
  // Lanza si no puede leer promises.json: sin saber si hay veda no se extrae.
  const veda = vedaActiva()
  if (veda) {
    process.stdout.write(
      `[extract·claims]   ${plenoId} · veda electoral hasta ${veda}: sin mapa de voces ni voice-id, ` +
        'toda declaración sale con speakerGroup:null\n',
    )
  }
  // Attribution comes from the speaker map, joined per claim after extraction.
  // Without a map every claim gets `speakerGroup: null` — honest, and better
  // than the guess it replaces, but say so plainly rather than let a silent
  // absence look like a session where nobody was identifiable.
  const mapPath = resolve('pleno-speaker-map', `${plenoId}.json`)
  let resolveBloc: ((verbatim: string) => string | null) | undefined
  if (veda) {
    // Ver arriba: en veda, ni el mapa se lee.
  } else if (existsSync(mapPath)) {
    const map = JSON.parse(readFileSync(mapPath, 'utf8')) as SpeakerMap
    const published = parseDiarizedTranscript(transcript)
    const alignment = alignSpeakerMap({ published, map })
    // Se busca la cita en lo que leyó el modelo: una línea oculta con las mismas
    // palabras no puede poner el grupo. Son las mismas líneas y en el mismo orden.
    resolveBloc = blocResolverFor(
      filtro ? parseDiarizedTranscript(filtro.texto) : published,
      alignment,
    )
    process.stdout.write(
      `[extract·claims]   ${plenoId} · speaker map: ${map.rows.filter((r) => !r.weak).length} ` +
        `vouched row(s), ${alignment.stats.aligned}/${published.length} transcript line(s) attributed\n`,
    )
  } else {
    process.stdout.write(
      `[extract·claims]   ${plenoId} · NO speaker map at ${mapPath} — every claim will carry\n` +
        `[extract·claims]     speakerGroup:null. Run \`npm run extract:speaker-map -- ${plenoId}\` first.\n`,
    )
  }

  // Log every ~5% of windows processed so long runs aren't silent.
  let lastReport = -1
  const res = await extractClaimsWithLlm(filtro?.texto ?? transcript, {
    plenoId,
    plenoDate: pleno.date,
    currentSeats,
    agendaItems,
    minConfidence,
    concurrency,
    resolveBloc,
    citaAdmitida: filtro ? buscadorDeCitas(filtro.texto) : undefined,
    onWindow: ({ index, total, claimsKept }) => {
      const pct = Math.floor(((index + 1) / total) * 20) // 5% buckets
      if (pct > lastReport) {
        lastReport = pct
        process.stdout.write(
          `[extract·claims]   ${plenoId} · ${index + 1}/${total} windows · ${pct * 5}%${claimsKept > 0 ? ` · +${claimsKept} claim(s)` : ''}\n`,
        )
      }
    },
  })
  process.stdout.write(
    `[extract·claims] ${plenoId}: ${res.stats.segmentsScanned} windows ` +
      `(${res.stats.windowsAnswered} answered` +
      // Never silent. A window with no answer is not a window with nothing in
      // it, and the claim set is only as complete as the answered ones.
      `${res.stats.windowsUnanswered ? `, ${res.stats.windowsUnanswered} NO ANSWER` : ''}) · ` +
      `${res.stats.claimsEmitted} kept · ${res.stats.droppedLowConfidence} dropped\n`,
  )
  if (filtro) {
    process.stdout.write(
      `[extract·claims]   ${plenoId} · ${res.stats.citasNoAdmitidas} cita(s) descartada(s): no están ` +
        'palabra por palabra en un tramo sin marcar\n',
    )
  }
  if (resolveBloc) {
    // Con mapa, siempre: «0 retenidas» y «no se miró» no pueden leerse igual.
    const r = res.stats.blocsRetenidos
    process.stdout.write(
      `[extract·claims]   ${plenoId} · grupos del mapa que NO se escriben: ${r.unEscano} de un ` +
        `escaño (nombrarlo nombra a su concejal: lo firma una persona) · ` +
        `${r.fueraDeLaComposicion} fuera de la composición\n`,
    )
  }
  // Siempre, también a cero: «ninguna descartada» es una medida.
  const u = res.stats.unidadesDescartadas
  process.stdout.write(
    `[extract·claims]   ${plenoId} · recuentos descartados: ${u['fragmento-json']} con trozos ` +
      `de JSON en la unidad · ${u.moneda} con una moneda por unidad (el dinero va en amountEuros)\n`,
  )
  // Quién contestó, con su nombre: si el respaldo de la cadena tomó ventanas,
  // aquí se ve, y cada declaración lo lleva en `extraidaPor`.
  const porModelo = Object.entries(res.stats.contestadasPor)
  const sinProcedencia = res.stats.windowsAnswered - porModelo.reduce((s, [, n]) => s + n, 0)
  process.stdout.write(
    `[extract·claims]   ${plenoId} · contestaron: ` +
      `${porModelo.length ? porModelo.map(([m, n]) => `${m} ${n}`).join(', ') : 'nadie con nombre'}` +
      `${sinProcedencia ? ` · ${sinProcedencia} sin procedencia` : ''}\n`,
  )
  windowTally.answered += res.stats.windowsAnswered
  windowTally.unanswered += res.stats.windowsUnanswered
  return res.items
}

function emptyByType(): Record<ClaimType, number> {
  const out = {} as Record<ClaimType, number>
  for (const t of ALLOWED_CLAIM_TYPES) out[t] = 0
  return out
}

function emptyByTopic(): Record<ClaimTopic, number> {
  const out = {} as Record<ClaimTopic, number>
  for (const t of ALLOWED_CLAIM_TOPICS) out[t] = 0
  return out
}

async function main() {
  const args = process.argv.slice(2)
  let minConfidence = 0.5
  let concurrency = Number(process.env.LLM_CONCURRENCY || 3)
  let forceOrphanFindings = false
  const positional: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--min-confidence') {
      minConfidence = Number(args[++i])
      continue
    }
    if (a === '--concurrency') {
      concurrency = Number(args[++i])
      continue
    }
    if (a === '--force-orphan-findings') {
      // Override the preservation guard: allow re-extract to overwrite
      // a pleno even if doing so leaves published findings citing
      // claim IDs that no longer exist. Use only when migrating a
      // finding to a curator-approved replacement set of claim IDs.
      forceOrphanFindings = true
      continue
    }
    positional.push(a)
  }
  if (positional.length !== 1) {
    process.stderr.write(
      'usage: extract-pleno-claims.ts <plenoId|--all|--pending> [--min-confidence 0.5] [--concurrency 3] [--force-orphan-findings]\n' +
        '  --all      every transcript on disk, INCLUDING ones already extracted (re-runs the LLM on them)\n' +
        '  --pending  only transcripts with no claims in the snapshot yet — the usual choice\n',
    )
    process.exit(2)
  }
  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1) {
    process.stderr.write('--min-confidence must be between 0 and 1\n')
    process.exit(2)
  }
  if (!Number.isFinite(concurrency) || concurrency < 1 || concurrency > 10) {
    process.stderr.write('--concurrency must be between 1 and 10\n')
    process.exit(2)
  }

  const plenos = loadPlenos()
  let ids: string[]
  if (positional[0] === '--all' || positional[0] === '--pending') {
    if (!existsSync(TRANSCRIPT_DIR)) {
      process.stderr.write('[extract·claims] no transcripts on disk yet\n')
      process.exit(0)
    }
    ids = readdirSync(TRANSCRIPT_DIR)
      .filter((f) => f.endsWith('.txt'))
      .map((f) => basename(f, '.txt'))
    if (positional[0] === '--pending') {
      // Extraction is the expensive step (~200 LLM calls per pleno) and
      // re-running it on an already-extracted session buys nothing: the claims
      // are already on disk, the orphan guard will usually refuse to overwrite
      // them anyway, and the repo's standing policy is that new sources feed
      // the deterministic verifier rather than triggering re-extraction.
      // `--all` walking every transcript made the safe operation the one you
      // had to remember to spell out by hand.
      const done = new Set<string>()
      if (existsSync(OUT_PATH)) {
        const snap = JSON.parse(readFileSync(OUT_PATH, 'utf8')) as { items?: PlenoClaim[] }
        for (const c of snap.items ?? []) done.add(c.plenoId)
      }
      const before = ids.length
      ids = ids.filter((id) => !done.has(id))
      process.stdout.write(
        `[extract·claims] --pending: ${ids.length} of ${before} transcript(s) have no claims yet ` +
          `(${before - ids.length} already extracted, skipped)\n`,
      )
    }
  } else {
    ids = [positional[0]]
  }

  const currentSeats = loadCurrentSeats()
  resetBudget()
  // Counts recorded here, LLM traffic measured in the client. On 2026-08-02
  // this script walked 25 plenos, produced 3 claims, and printed
  // "done — 6362 claim(s) total" — every call had failed with
  // input_tokens 0 / output_tokens 0 (the backend refusing instantly), the
  // circuit breaker tripped after 10, and the remaining 24 plenos silently
  // short-circuited to nothing. Nothing in the output said so.
  const run = startRun('extract-pleno-claims', {
    getStats: getRunStats,
    model: process.env.CLAUDE_CODE_MODEL ?? process.env.AGY_MODEL ?? null,
  })
  const config = loadConfigFromEnv()
  process.stdout.write(
    `[extract·claims] backend=${config.backend} · seats=${currentSeats.map((s) => `${s.bloc}:${s.seats}`).join(',')} · concurrency=${concurrency}\n`,
  )
  if (config.backend === 'claude-code') {
    process.stderr.write(
      '[extract·claims] WARNING: LLM_BACKEND=claude-code uses your Anthropic Max subscription quota.\n' +
        '[extract·claims]   A full-pleno extract can exhaust a 5-hour window (~200 calls).\n' +
        '[extract·claims]   Prefer LLM_BACKEND=openai (metered) or LLM_BACKEND=ollama (local)\n' +
        '[extract·claims]   for batch runs. Press Ctrl-C in the next 5s to abort.\n',
    )
    await new Promise((r) => setTimeout(r, 5000))
  }

  // Load previous snapshot once — we rebuild it progressively, pleno-by-pleno,
  // so a mid-batch crash (rate limit, network) keeps the completed plenos on
  // disk. The LLM cache on .llm-cache/* also handles per-window resumption,
  // but that only saves the API roundtrip — this checkpoint preserves the
  // editorial snapshot itself.
  const previous: PlenoClaim[] = existsSync(OUT_PATH)
    ? (JSON.parse(readFileSync(OUT_PATH, 'utf8')).items ?? [])
    : []
  // Index previous claims by pleno so we can roll back individual plenos
  // when the preservation guard refuses to overwrite them.
  const previousByPleno = new Map<string, PlenoClaim[]>()
  for (const c of previous) {
    const list = previousByPleno.get(c.plenoId) ?? []
    list.push(c)
    previousByPleno.set(c.plenoId, list)
  }
  // Start with everything NOT in `ids` (the set we're about to re-run).
  const accumulated = previous.filter((c) => !ids.includes(c.plenoId))

  // ─── Preservation guard ──────────────────────────────────────────────────
  // Claim IDs are deterministic on (plenoId, segmentIndex, type, verbatim
  // hash). Different extraction models pick slightly different segment
  // boundaries / quote text, so re-extracting a pleno typically renames
  // most claim IDs. Findings in pleno-findings.json cite specific
  // sourceClaimIds — if a citation no longer resolves after re-extract,
  // that finding's quote→claim audit chain is broken.
  //
  // Per pleno being re-extracted, snapshot the cited IDs *before* the run.
  // After the run, if any cited ID is missing from the new claim set, we
  // refuse to overwrite that pleno (keep the OLD claims) unless
  // --force-orphan-findings was passed.
  const FINDINGS_PATH = resolve('public/data/pleno-findings.json')
  const findingsCitations = new Map<string, Set<string>>()
  if (existsSync(FINDINGS_PATH)) {
    const fSnap = JSON.parse(readFileSync(FINDINGS_PATH, 'utf8'))
    for (const f of (fSnap.items ?? []) as Array<{
      plenoId: string
      sourceClaimIds: string[]
    }>) {
      if (!ids.includes(f.plenoId)) continue
      const set = findingsCitations.get(f.plenoId) ?? new Set<string>()
      for (const cid of f.sourceClaimIds ?? []) set.add(cid)
      findingsCitations.set(f.plenoId, set)
    }
  }
  const totalCitedAcrossRun = [...findingsCitations.values()].reduce((sum, s) => sum + s.size, 0)
  if (totalCitedAcrossRun > 0) {
    process.stdout.write(
      `[extract·claims] preservation guard: ${totalCitedAcrossRun} claim id(s) cited by published findings across ${findingsCitations.size} pleno(s)\n`,
    )
    if (forceOrphanFindings) {
      process.stderr.write(
        '[extract·claims] WARNING: --force-orphan-findings is set — published findings WILL be left orphaned where claim IDs change. Pass only when migrating to curator-approved replacements.\n',
      )
    }
  }
  const guardSkipped: Array<{ plenoId: string; orphans: string[] }> = []

  function writeSnapshot() {
    const items = [...accumulated].sort((a, b) => b.plenoDate.localeCompare(a.plenoDate))
    const byType = emptyByType()
    const byTopic = emptyByTopic()
    const byPleno: Record<string, number> = {}
    for (const c of items) {
      byType[c.type] = (byType[c.type] ?? 0) + 1
      byTopic[c.topic] = (byTopic[c.topic] ?? 0) + 1
      byPleno[c.plenoId] = (byPleno[c.plenoId] ?? 0) + 1
    }
    const out: PlenoClaimsSnapshot = {
      generatedAt: new Date().toISOString(),
      source: {
        description:
          'Claims extracted automatically from YouTube-derived pleno transcripts. Each record carries requiresHumanApproval:true and is cross-referenced against tenders / BDNS / budget / promises by the verifier pass before any editorial surface.',
        contract:
          'Machine-written; never substitutes for the published human-verified record. Speaker attribution at bloc level only — no individual naming.',
      },
      stats: { total: items.length, byType, byPleno, byTopic },
      items,
    }
    writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8')
    return items.length
  }

  // Graceful interrupt: Ctrl-C / SIGTERM writes the current snapshot before
  // exiting so partial runs aren't lost even outside the pleno-loop boundary.
  let interrupted = false
  const onSignal = (signal: string) => {
    if (interrupted) return
    interrupted = true
    process.stderr.write(`\n[extract·claims] ${signal} — flushing snapshot…\n`)
    try {
      const n = writeSnapshot()
      process.stderr.write(`[extract·claims] flushed ${n} claim(s) → ${OUT_PATH}\n`)
    } catch (err) {
      process.stderr.write(
        `[extract·claims] flush failed: ${err instanceof Error ? err.message : String(err)}\n`,
      )
    }
    process.exit(130)
  }
  process.on('SIGINT', () => onSignal('SIGINT'))
  process.on('SIGTERM', () => onSignal('SIGTERM'))

  // En veda, re-extraer una sesión que ya lleva grupos los quitaría (sale todo
  // con `speakerGroup: null`), y quitar una atribución publicada también es
  // mover lo que el sitio dice de un candidato. Esas sesiones se conservan tal
  // cual; las que no llevan ninguno se extraen como siempre.
  const vedaDeLaPasada = vedaActiva()
  let completed = 0
  for (const id of ids) {
    const atribuidas = (previousByPleno.get(id) ?? []).filter(
      (c) => c.speakerGroup || c.speakerSlug,
    ).length
    if (vedaDeLaPasada && atribuidas > 0) {
      process.stderr.write(
        `[extract·claims] ${id} CONSERVADA — veda electoral hasta ${vedaDeLaPasada} y ${atribuidas} ` +
          'declaración(es) con grupo: re-extraerla en veda se lo quitaría. Tras la veda, otra vez.\n',
      )
      accumulated.push(...(previousByPleno.get(id) ?? []))
      // Saltada con su motivo, no intentada: «no la toqué por la veda» no es «la
      // intenté y no salió nada» (regla 2 de DATA_INTEGRITY).
      anotarDesenlace(run, { tipo: 'conservada-veda' })
      completed += 1
      writeSnapshot()
      continue
    }
    try {
      const fresh = await runOne(id, plenos, currentSeats, minConfidence, concurrency)

      // EMPTY-RESULT GUARD — never replace a non-empty claim set with nothing.
      //
      // Distinct from the orphan guard below, and deliberately NOT overridable
      // by --force-orphan-findings. Those are different questions:
      //   orphan guard  · "this overwrite would strand published findings"
      //   this guard    · "the extraction produced nothing, so there is nothing
      //                    to overwrite WITH"
      // Conflating them cost 918 claims on 2026-08-03: brxx5g (341) and
      // 1du4rf5 (577) were re-extracted while the backend was refusing every
      // call, produced 0 claims each, and had their existing sets replaced by
      // the empty result. brxx5g was cited by NO finding, so the orphan guard
      // never even engaged — a pleno silently went from 341 claims to 0.
      // Recovered from git; this makes it unrepeatable.
      //
      // A pleno whose claims genuinely all disappear is not a thing that
      // happens: the transcript only grows or is replaced by a better one.
      const previousForPleno = previousByPleno.get(id) ?? []
      // Preservation check below: would this overwrite leave any published
      // finding with an orphan sourceClaimId for this pleno? Both guards and
      // their order live in `decidirDesenlace`, which is what the manifest
      // test pins; every branch below records through `anotarDesenlace`.
      const desenlace = decidirDesenlace({
        fresh,
        previous: previousForPleno,
        cited: findingsCitations.get(id),
        forceOrphanFindings,
      })
      if (desenlace.tipo === 'preserved-empty') {
        process.stderr.write(
          `[extract·claims] ${id} PRESERVED — extraction returned 0 claims but ${previousForPleno.length} ` +
            `already exist. Refusing to replace a populated pleno with nothing; this is almost always a\n` +
            `[extract·claims]   dead backend rather than an empty session. Check the manifest below, then re-run.\n`,
        )
        accumulated.push(...previousForPleno)
        anotarDesenlace(run, desenlace)
        completed += 1
        const totalPreserved = writeSnapshot()
        process.stdout.write(
          `[extract·claims] checkpoint ${completed}/${ids.length}: ${id} · PRESERVED (${previousForPleno.length} claim(s)) · snapshot=${totalPreserved} total\n`,
        )
        continue
      }

      if (desenlace.tipo === 'orphan-guard') {
        const { orphans } = desenlace
        const cited = findingsCitations.get(id)?.size ?? orphans.length
        process.stderr.write(
          `[extract·claims] ${id} SKIPPED — ${orphans.length}/${cited} cited claim(s) would be orphaned by overwrite:\n`,
        )
        for (const o of orphans.slice(0, 5)) process.stderr.write(`[extract·claims]     · ${o}\n`)
        if (orphans.length > 5) {
          process.stderr.write(`[extract·claims]     · …and ${orphans.length - 5} more\n`)
        }
        process.stderr.write(
          `[extract·claims]   Pass --force-orphan-findings to override (will leave findings orphaned).\n`,
        )
        // Roll back: keep the OLD claims for this pleno on disk so the
        // findings remain auditable.
        const old = previousByPleno.get(id) ?? []
        accumulated.push(...old)
        guardSkipped.push({ plenoId: id, orphans })
        // Intentada y saltada con su motivo: el 2026-11-23 esta rama no
        // anotaba nada y 225 llamadas salieron como «attempted 0».
        anotarDesenlace(run, desenlace)
        completed += 1
        const total = writeSnapshot()
        process.stdout.write(
          `[extract·claims] checkpoint ${completed}/${ids.length}: ${id} · PRESERVED (${old.length} old claim(s)) · snapshot=${total} total\n`,
        )
        continue
      }
      if (desenlace.tipo === 'overwrite' && desenlace.orphansForced.length > 0) {
        process.stderr.write(
          `[extract·claims] ${id} OVERWRITING despite ${desenlace.orphansForced.length} orphan(s) (--force-orphan-findings)\n`,
        )
      }
      accumulated.push(...fresh)
      // overwrite → judged; empty → never-attempted (an empty session or a dead
      // backend, kept apart from a successful one).
      anotarDesenlace(run, desenlace)
      completed += 1
      const total = writeSnapshot()
      process.stdout.write(
        `[extract·claims] checkpoint ${completed}/${ids.length}: ${id} · ${fresh.length} claim(s) · snapshot=${total} total\n`,
      )
    } catch (err) {
      if (err instanceof NegadaPorDisputas) {
        process.stderr.write(
          `[extract·claims] ${id}: ${err.message}; no se extrae, y lo que ya había se conserva\n`,
        )
        accumulated.push(...(previousByPleno.get(id) ?? []))
        anotarDesenlace(run, { tipo: 'negada-disputas' })
        process.exitCode = 1
        completed += 1
        writeSnapshot()
        continue
      }
      process.stderr.write(
        `[extract·claims] ${id} FAILED: ${err instanceof Error ? err.message : String(err)}\n`,
      )
      // Persist what we have so far, then rethrow so the caller (shell /
      // Actions) sees a non-zero exit and the user knows to re-run.
      writeSnapshot()
      throw err
    }
  }

  const total = writeSnapshot()
  process.stdout.write(`[extract·claims] done — ${total} claim(s) total → ${OUT_PATH}\n`)

  // Window-level truth beside the pleno-level counters, so a degraded backend
  // cannot hide behind "1 of 1 judged".
  run.record('windowsAnswered', windowTally.answered)
  if (windowTally.unanswered > 0) run.record('windowsUnanswered', windowTally.unanswered)
  const { manifest, findings } = run.finish()
  process.stdout.write(`\n${formatManifest(manifest)}\n`)
  for (const f of findings) {
    process.stdout.write(`  ${f.level.toUpperCase()} [${f.code}] ${f.message}\n`)
  }
  if (findings.some((f) => f.level === 'error')) {
    process.stdout.write(
      `[extract·claims] This run did not do the work it was asked to do. The snapshot on disk\n` +
        `[extract·claims] is intact (existing plenos preserved), so re-running once the backend\n` +
        `[extract·claims] recovers will pick up exactly where this left off.\n`,
    )
    process.exitCode = 1
  }
  if (guardSkipped.length > 0) {
    process.stdout.write(
      `[extract·claims] preservation guard preserved ${guardSkipped.length} pleno(s):\n`,
    )
    for (const g of guardSkipped) {
      process.stdout.write(
        `[extract·claims]   · ${g.plenoId} — ${g.orphans.length} orphan(s) (re-run with --force-orphan-findings to migrate)\n`,
      )
    }
  }
}

main().catch((err) => {
  process.stderr.write(
    `[extract·claims] FATAL: ${err instanceof Error ? err.message : String(err)}\n`,
  )
  process.exit(1)
})

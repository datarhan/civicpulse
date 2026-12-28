/**
 * LLM-backed extraction of verifiable claims from pleno transcripts.
 *
 * Walks every ~900-char window of the transcript (same chunking as
 * splitSegments in pleno-vote-inference, but with a wider sliding window
 * because claims can appear anywhere, not just near a voting phrase).
 *
 * Output is `PlenoClaim[]` in the shape defined by src/scraper/pleno-claim.ts.
 * Each record carries requiresHumanApproval:true; the verifier
 * (src/scraper/claim-verifier.ts) adds a verdict but never promotes
 * claims to a curated file.
 */

import { callLLMConProcedencia } from '../llm/client'
import type { CallLlmOptions, RespuestaConProcedencia } from '../llm/client'
import { retencionDeGrupo, type MotivoDeRetencion } from './retencion-de-grupo'
import { PlenoClaimResponseSchema, type PlenoClaimExtraction } from '../llm/schemas'
import {
  PLENO_CLAIM_PROMPT_VERSION,
  buildPlenoClaimSystemPrompt,
  buildPlenoClaimUserPrompt,
  type AgendaItemHint,
  type AllowedSpeaker,
} from '../llm/prompts'
import type { ZodTypeAny, z } from 'zod'
import type { PlenoClaim } from './pleno-claim'
import { sanearRecuento, type MotivoDeDescarte } from './unidad-de-recuento'
import { normalizarLiteral } from './normalize'

export interface ClaimExtractionOptions {
  plenoId: string
  plenoDate: string
  currentSeats: { bloc: string; seats: number }[]
  agendaItems?: AgendaItemHint[]
  /**
   * Optional list of councillors whose voiceprint has been enrolled.
   * Each entry must include `slug`, `name` and `party`. When supplied,
   * the LLM may emit `speakerSlug` for claims extracted from lines
   * carrying the matching `(Full Name)` voice-id tag. Slugs not in
   * this list — or that disagree with `speakerGroup` party-wise — are
   * stripped to null at write time as a defensive guard.
   */
  allowedSpeakers?: AllowedSpeaker[]
  /** Minimum confidence (0..1). Defaults to 0.5. */
  minConfidence?: number
  /**
   * Window size in chars (default 1200). Larger windows give the model more
   * context and reduce duplicate claims across boundaries. Step defaults to
   * window/2 so windows overlap (covers claims that span boundaries).
   */
  windowChars?: number
  windowStep?: number
  /**
   * Number of LLM calls to issue in parallel. Default 1 (serial) for clean
   * telemetry. Bumping to 3-4 is safe on Claude Code Max plan and cuts
   * wall-clock ~3-4× for multi-hundred-window transcripts. Kept modest so
   * rate-limit headroom is preserved for other concurrent pipelines.
   */
  concurrency?: number
  /**
   * Optional callback fired after each window resolves — useful for
   * progress reporting from long-running CLIs.
   */
  onWindow?: (info: { index: number; total: number; claimsKept: number }) => void
  /**
   * Which bloc said this verbatim, from `pleno-speaker-map/`.
   *
   * The model no longer answers this — it never could. Its window is ~1200
   * characters and, measured on pleno 10yl550, 1% of windows contain the
   * turn-grant that establishes who is speaking while 41% merely name a party,
   * which in a debate is usually the party under attack. Asked anyway, it
   * reached for the name in the text.
   *
   * Absent or returning null ⇒ `speakerGroup: null`, which is an honest
   * "nobody is claiming to know" and the answer the eval rewards over a guess.
   * Build one with `blocResolverFor` in `speaker-map-align.ts`.
   */
  resolveBloc?: (verbatim: string) => string | null
  /**
   * ¿Puede citarse este literal? Sólo la pasa quien extrae de una transcripción
   * con líneas marcadas (`citas-sin-disputa.ts`); sin ella no se descarta nada.
   */
  citaAdmitida?: (verbatim: string) => boolean
}

export interface ClaimExtractionResult {
  items: PlenoClaim[]
  stats: {
    transcriptLength: number
    /** Windows the run iterated over. NOT how many were judged — see below. */
    segmentsScanned: number
    claimsEmitted: number
    droppedLowConfidence: number
    /** Emitidas y descartadas porque `citaAdmitida` dijo que no. */
    citasNoAdmitidas: number
    /** Windows the model actually answered, with or without claims. */
    windowsAnswered: number
    /**
     * Windows that got NO answer: backend refused, breaker open, retries
     * exhausted. Claims are only as complete as `windowsAnswered`, and this
     * is the number that says so — `segmentsScanned` counts iterations and
     * reports a full scan either way.
     */
    windowsUnanswered: number
    /**
     * Grupos que el mapa de voces dio y que no se escriben, por qué motivo,
     * contados sobre las declaraciones que salen. Una etiqueta que falta por
     * política no es una que el mapa no dio, y sin esta cuenta las dos se leen
     * igual (DATA_INTEGRITY, regla 2).
     *
     *   unEscano              el grupo tiene un concejal: nombrarlo le nombra
     *   fueraDeLaComposicion  la composición no dice cuántos tiene
     */
    blocsRetenidos: { unEscano: number; fueraDeLaComposicion: number }
    /**
     * `speakerSlug` que el modelo emitió y cuántos se retiraron al validar
     * (sin grupo, grupo que no casa, slug fuera de la lista). Sin esta cuenta
     * una pasada que retira todos los nombres se lee igual que una en la que
     * el modelo no emitió ninguno, y `voice-id-ab` informaba «0» en los dos
     * casos (DATA_INTEGRITY, regla 2).
     */
    slugs: { emitidos: number; retirados: number }
    /**
     * Pares count + countUnit que el modelo emitió y no se escriben, por
     * motivo (src/scraper/unidad-de-recuento.ts). Contados al emitirse, antes
     * del colapso: miden cuánto se equivoca el modelo, no cuánto sobrevive.
     */
    unidadesDescartadas: Record<MotivoDeDescarte, number>
    /**
     * Ventanas contestadas, por el modelo que CONTESTÓ (como lo nombra la
     * caché). Suma `windowsAnswered` cuando todas las respuestas traen
     * procedencia; un `caller` inyectado no la trae, y la diferencia es
     * exactamente lo que no consta.
     */
    contestadasPor: Record<string, number>
  }
}

export type LlmCaller = <TSchema extends ZodTypeAny>(
  opts: CallLlmOptions<TSchema>,
) => Promise<z.infer<TSchema> | null>

/** Como `LlmCaller`, pero dice también quién contestó (`callLLMConProcedencia`). */
export type LlmCallerConProcedencia = <TSchema extends ZodTypeAny>(
  opts: CallLlmOptions<TSchema>,
) => Promise<RespuestaConProcedencia<z.infer<TSchema>>>

/**
 * Round a number to N significant figures so LLM-variant amounts
 * (242000 vs 242255) collapse to the same dedup bucket.
 */
function roundSig(n: number | null | undefined, sig = 3): string {
  if (n == null || !Number.isFinite(n) || n === 0) return ''
  const d = Math.ceil(Math.log10(Math.abs(n)))
  const power = sig - d
  const factor = Math.pow(10, power)
  return String(Math.round(n * factor) / factor)
}

// NFD diacritic strip + lowercase + collapse whitespace + strip punctuation
// so variant transcripts of the same utterance collapse. Shared with the
// manifest's distinct-literal count, so «the same sentence» means one thing.
const normForKey = normalizarLiteral

function claimKey(c: PlenoClaimExtraction): string {
  // Semantic dedup — the sliding windows overlap and the LLM paraphrases
  // the same utterance slightly differently across windows. We collapse
  // by (type, topic, rounded-amount, rounded-count, 25-char-verbatim-prefix).
  // Amount is rounded to 3 significant figures so 242000 and 242255 collide.
  return [
    c.type,
    c.topic,
    normForKey(c.verbatim).slice(0, 25),
    roundSig(c.entities.amountEuros ?? null, 3),
    c.entities.count != null ? Math.round(c.entities.count / 10) * 10 : '',
  ].join('|')
}

/**
 * Second-pass semantic collapse — if two claims share type + topic +
 * rounded amount (regardless of verbatim prefix), keep the one with the
 * highest confidence. Runs after the per-window dedup.
 */
function semanticCollapse<
  T extends {
    type: string
    topic: string
    entities: { amountEuros?: number; count?: number }
    confidence: number
  },
>(items: T[]): T[] {
  const byBucket = new Map<string, T>()
  for (const it of items) {
    const bucket = [
      it.type,
      it.topic,
      roundSig(it.entities.amountEuros ?? null, 3),
      it.entities.count != null ? Math.round(it.entities.count / 10) * 10 : '',
    ].join('|')
    // Buckets with no numeric anchor (both amount + count absent) aren't
    // safe to collapse semantically — keep them all.
    if (!it.entities.amountEuros && !it.entities.count) {
      byBucket.set(bucket + '|' + Math.random(), it)
      continue
    }
    const prev = byBucket.get(bucket)
    if (!prev || it.confidence > prev.confidence) byBucket.set(bucket, it)
  }
  return [...byBucket.values()]
}

/**
 * Cut the transcript into overlapping windows, **on line boundaries**.
 *
 * The old version sliced at raw character offsets, which lands inside a
 * `[123.4 → 130.2] (SPEAKER_05)` tag about as often as not — the model was
 * routinely handed fragments like `AKER_05) …texto` and a half-eaten
 * timestamp. Splitting on lines costs nothing and keeps every window made of
 * whole, well-formed transcript lines.
 *
 * Windows still overlap by roughly `windowChars - step`, so a claim spanning a
 * boundary is seen whole at least once; `semanticCollapse` removes the
 * duplicates that overlap produces.
 */
export function splitClaimWindows(transcript: string, windowChars: number, step: number): string[] {
  if (transcript.length <= windowChars) return [transcript]
  const lines = transcript.split('\n')
  const out: string[] = []
  let start = 0
  while (start < lines.length) {
    let end = start
    let size = 0
    // At least one line per window, even if that single line is longer than
    // windowChars — dropping it would silently lose a stretch of debate.
    while (end < lines.length && (end === start || size + lines[end].length + 1 <= windowChars)) {
      size += lines[end].length + 1
      end += 1
    }
    out.push(lines.slice(start, end).join('\n'))
    if (end >= lines.length) break

    // Step forward by roughly `step` characters, measured in whole lines.
    let advanced = 0
    let next = start
    while (next < end - 1 && advanced + lines[next].length + 1 <= step) {
      advanced += lines[next].length + 1
      next += 1
    }
    start = next > start ? next : start + 1
  }
  return out
}

/**
 * Extrae con el cliente real, que dice quién contestó cada ventana, salvo que
 * se inyecte un `caller` (pruebas, eval:extractor): ése devuelve sólo la
 * respuesta, y sus declaraciones salen sin `extraidaPor` —no consta—, nunca con
 * un rótulo supuesto.
 */
export async function extractClaimsWithLlm(
  transcript: string,
  opts: ClaimExtractionOptions,
  caller?: LlmCaller,
): Promise<ClaimExtractionResult> {
  const preguntar: LlmCallerConProcedencia = caller
    ? async (o) => ({ result: await caller(o), procedencia: null })
    : callLLMConProcedencia
  return extractClaimsConProcedencia(transcript, opts, preguntar)
}

export async function extractClaimsConProcedencia(
  transcript: string,
  opts: ClaimExtractionOptions,
  preguntar: LlmCallerConProcedencia = callLLMConProcedencia,
): Promise<ClaimExtractionResult> {
  const minConfidence = opts.minConfidence ?? 0.5
  const windowChars = opts.windowChars ?? 1200
  const step = opts.windowStep ?? Math.floor(windowChars / 2)
  const concurrency = Math.max(1, opts.concurrency ?? 1)
  const windows = splitClaimWindows(transcript, windowChars, step)
  let windowsAnswered = 0
  let windowsUnanswered = 0

  const systemPrompt = buildPlenoClaimSystemPrompt({
    plenoDate: opts.plenoDate,
    currentSeats: opts.currentSeats,
    agendaItems: opts.agendaItems,
    allowedSpeakers: opts.allowedSpeakers,
  })

  // Defensive party-consistency check applied to every emitted speakerSlug.
  // The prompt forbids inferring identity from prose, but the schema can't
  // enforce that — this guard catches LLM drift where the model latches
  // onto a tag from a different bloc.
  const speakersBySlug = new Map<string, AllowedSpeaker>()
  for (const s of opts.allowedSpeakers ?? []) speakersBySlug.set(s.slug, s)
  function validateSlug(
    rawSlug: string | null | undefined,
    speakerGroup: string | null,
  ): string | null {
    if (!rawSlug) return null
    const entry = speakersBySlug.get(rawSlug)
    if (!entry) return null
    // Sin grupo no hay contra qué comprobar el nombre, y se va. Hasta el
    // 2026-11-23 se quedaba: una línea reescrita con un nombre por la
    // identificación por voz deja de leerse como `(SPEAKER_NN)`, el mapa de
    // voces no le da grupo, y el nombre pasaba sin ninguna comprobación.
    if (!speakerGroup) return null
    // Si el grupo contradice el partido del concejal, se va el nombre, no el
    // grupo: el grupo tiene su propia verificación.
    if (entry.party !== speakerGroup) return null
    // Un concejal de un grupo de un escaño no llega aquí con grupo:
    // `motivoDeRetencion` retiene ese grupo y la línea de arriba se lleva el
    // nombre con él.
    return rawSlug
  }

  // Un grupo con un solo escaño nombra a su concejal por eliminación, así que
  // escribirlo es nombrar a una persona: nivel C, que ninguna pasada sin
  // persona cruza por mucho que el mapa de voces lo acredite. Lo mismo con un
  // grupo que la composición no trae: no saber cuántos escaños tiene no es
  // saber que son varios. La decisión la toma la política, no este fichero.
  // CLAUDE.md: «a one-seat bloc is not bloc-level».
  const motivoDeRetencion = retencionDeGrupo(opts.currentSeats)
  const retenidas = new Map<string, MotivoDeRetencion>()
  const slugs = { emitidos: 0, retirados: 0 }

  const seen = new Set<string>()
  const items: PlenoClaim[] = []
  let droppedLowConfidence = 0
  let citasNoAdmitidas = 0
  const unidadesDescartadas: Record<MotivoDeDescarte, number> = { 'fragmento-json': 0, moneda: 0 }
  const contestadasPor: Record<string, number> = {}

  // Process windows in fixed-size parallel batches. Each batch awaits all of
  // its calls before starting the next so cache writes + dedup keep ordered
  // semantics. Concurrency=1 keeps identical behavior to the serial version.
  async function runWindow(i: number): Promise<number> {
    const window = windows[i]
    const userPrompt = buildPlenoClaimUserPrompt(window)
    const { result: response, procedencia } = await preguntar({
      systemPrompt,
      userPrompt,
      promptVersion: PLENO_CLAIM_PROMPT_VERSION,
      schema: PlenoClaimResponseSchema,
      input: { plenoId: opts.plenoId, windowIndex: i, windowHash: windowHash(window) },
    })
    // THREE outcomes, not two. `caller` returns null when the backend refused,
    // when the circuit breaker is already open, or when every retry failed —
    // and a window that got no answer is not a window with nothing in it.
    // Collapsing them is what let a run short-circuit 144 of its calls and
    // still report a full scan. See `windowsUnanswered`.
    if (!response) {
      windowsUnanswered += 1
      return 0
    }
    windowsAnswered += 1
    // Quien CONTESTÓ esta ventana, no lo configurado: con el respaldo de la
    // cadena pueden no coincidir (procedencia-del-motor.ts).
    const extraidaPor = procedencia
      ? {
          backend: procedencia.backend,
          model: procedencia.model,
          promptVersion: PLENO_CLAIM_PROMPT_VERSION,
        }
      : null
    if (procedencia)
      contestadasPor[procedencia.model] = (contestadasPor[procedencia.model] ?? 0) + 1
    let kept = 0
    for (const raw of response.claims) {
      if (raw.confidence < minConfidence) {
        droppedLowConfidence += 1
        continue
      }
      // Antes de la clave: una descartada no puede tapar a la buena que empieza igual.
      if (opts.citaAdmitida && !opts.citaAdmitida(raw.verbatim)) {
        citasNoAdmitidas += 1
        continue
      }
      const key = claimKey(raw)
      if (seen.has(key)) continue
      seen.add(key)
      const typeAbbr = raw.type.slice(0, 3)
      const shortHash = keyHash(key)
      const id = `${opts.plenoId}-${String(i).padStart(3, '0')}-${typeAbbr}-${shortHash}`
      // Joined from the speaker map, never inferred from the window's content.
      const delMapa = opts.resolveBloc?.(raw.verbatim) ?? null
      const motivo = motivoDeRetencion(delMapa)
      if (motivo) retenidas.set(id, motivo)
      const speakerGroup = (motivo ? null : delMapa) as PlenoClaim['speakerGroup']
      // El concejal se va con su grupo: retener el grupo porque nombra a una
      // persona y dejar su `speakerSlug` sería nombrarla por la otra puerta.
      const validatedSlug = motivo ? null : validateSlug(raw.speakerSlug, speakerGroup)
      if (raw.speakerSlug) {
        slugs.emitidos += 1
        if (!validatedSlug) slugs.retirados += 1
      }
      // Después de la clave, no antes: el id sale de la respuesta cruda, así
      // que sanear la unidad no renombra nada que un veredicto ya cite.
      const recuento = sanearRecuento(raw.entities)
      if (recuento.descarte) unidadesDescartadas[recuento.descarte] += 1
      items.push({
        id,
        plenoId: opts.plenoId,
        plenoDate: opts.plenoDate,
        segmentIndex: i,
        type: raw.type,
        speakerGroup,
        ...(validatedSlug ? { speakerSlug: validatedSlug } : {}),
        verbatim: raw.verbatim.trim(),
        context: raw.context.trim(),
        topic: raw.topic,
        entities: {
          ...(raw.entities.amountEuros != null ? { amountEuros: raw.entities.amountEuros } : {}),
          ...(recuento.count != null ? { count: recuento.count } : {}),
          ...(recuento.countUnit ? { countUnit: recuento.countUnit } : {}),
          ...(raw.entities.date ? { date: raw.entities.date } : {}),
          ...(raw.entities.referencedEntity
            ? { referencedEntity: raw.entities.referencedEntity.toLowerCase().trim() }
            : {}),
        },
        ...(raw.accusationSubtype ? { accusationSubtype: raw.accusationSubtype } : {}),
        confidence: raw.confidence,
        reasoning: raw.reasoning,
        ...(extraidaPor ? { extraidaPor } : {}),
        requiresHumanApproval: true,
      })
      kept += 1
    }
    return kept
  }

  for (let batchStart = 0; batchStart < windows.length; batchStart += concurrency) {
    const batch: Array<Promise<{ index: number; kept: number }>> = []
    for (let j = 0; j < concurrency && batchStart + j < windows.length; j++) {
      const i = batchStart + j
      batch.push(runWindow(i).then((kept) => ({ index: i, kept })))
    }
    const results = await Promise.all(batch)
    if (opts.onWindow) {
      for (const r of results) {
        opts.onWindow({ index: r.index, total: windows.length, claimsKept: r.kept })
      }
    }
  }

  // Second-pass collapse across window boundaries — keep the highest-
  // confidence representative of each (type, topic, rounded-amount) bucket.
  const collapsed = semanticCollapse(items)
  // Contadas sobre lo que sale, no sobre lo emitido: un duplicado que el
  // colapso se lleva no es una etiqueta retenida en ninguna declaración.
  const blocsRetenidos = { unEscano: 0, fueraDeLaComposicion: 0 }
  for (const it of collapsed) {
    const motivo = retenidas.get(it.id)
    if (motivo) blocsRetenidos[motivo] += 1
  }
  return {
    items: collapsed,
    stats: {
      transcriptLength: transcript.length,
      segmentsScanned: windows.length,
      claimsEmitted: collapsed.length,
      droppedLowConfidence,
      citasNoAdmitidas,
      windowsAnswered,
      windowsUnanswered,
      blocsRetenidos,
      slugs,
      unidadesDescartadas,
      contestadasPor,
    },
  }
}

function windowHash(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffffffff
  return (h >>> 0).toString(16).padStart(8, '0')
}

function keyHash(s: string): string {
  return windowHash(s).slice(0, 6)
}

/**
 * Cross-reference verifier for pleno claims.
 *
 * Given a PlenoClaim + all dataset snapshots, emit a verdict + citations.
 * Pure function, no fetch, no LLM — this is the deterministic "fact check"
 * layer that takes whatever the LLM extracted and checks it against the
 * paper trail (tenders, BDNS grants, existing promises, prior-year plenos).
 * The budget is not one of them: see `VerifierInputs.budget`.
 *
 * Verdict discipline — no fabrication, no "probably":
 *
 *   · verificado       — found strong corroborating evidence in a dataset
 *                        (e.g. a tender whose awarded amount matches within
 *                        5% of the claim, or a promise whose verbatim is
 *                        already published with source URL)
 *   · parcial          — found partial overlap (e.g. a tender for the same
 *                        referencedEntity but at a different amount, or a
 *                        BDNS grant for the same topic but smaller amount)
 *   · contradicho      — dataset shows the claim is incompatible (e.g.
 *                        claimed "finished" but the tender is still open)
 *   · sin-datos        — no matching record anywhere — the claim may be
 *                        true but the municipal open data doesn't attest it
 *   · promesa-repetida — matched to an existing promesa in promises.json
 *                        with the same speaker group + topic + quote stem
 *                        (flag for editorial follow-up: "they said this
 *                        already in year X")
 *
 * Every verdict carries an `evidence[]` array of {kind, ref, snippet} so
 * the UI can render the citations that produced the verdict.
 */

import { stripSimilarityAnnotation } from '../llm/candidate-annotation'
import { stripDiacritics } from './normalize'
import type { PlenoClaim } from './pleno-claim'

// ─── Completion signal keywords ─────────────────────────────────────────────
// A cita_obra whose verbatim asserts the work is finished/done/completed,
// when the matching tender is still open/pending/planned, is a contradicho.
const COMPLETION_PATTERNS = [
  /\btermin(ad[oa]|aron|amos|ada s)\b/i,
  /\bfinaliz(ad[oa]|aron|amos)\b/i,
  /\bcompletad[oa]\b/i,
  /\bconcluid[oa]\b/i,
  /\becha[da]?\s+(y[a]?\s+)?hecha?\b/i,
  /\binaugurad[oa]\b/i,
  /\babierta\s+al\s+p[uú]blico\b/i,
  /\bentregad[oa]\b/i,
  /\bestá\s+funcionando\b/i,
  /\ben\s+funcionamiento\b/i,
  /\boperativ[oa]\b/i,
  /\b(puest[oa]\s+)?en\s+servicio\b/i,
  /\bpuest[oa]\s+en\s+marcha\b/i,
]

// Negation cues that flip a completion verb: "no está terminada", "aún no se
// ha finalizado", "sin terminar". When one appears just BEFORE the completion
// match we must NOT treat the line as a completion claim — otherwise we'd emit
// a FALSE contradicho against a speaker who said the work is NOT done, which is
// both an accuracy bug and a libel risk. Errs toward NOT flagging (libel-safe).
const NEGATION_CUE = /\b(no|ni|sin|tampoco|nunca|jam[áa]s)\b/i

/**
 * True when the verbatim asserts the work is finished/done — negation-aware.
 * For each completion verb that matches, we reject the match if a negation cue
 * sits within the ~30 characters immediately preceding it.
 */
export function claimsCompletion(verbatim: string): boolean {
  for (const rx of COMPLETION_PATTERNS) {
    const m = rx.exec(verbatim)
    if (!m) continue
    const before = verbatim.slice(Math.max(0, m.index - 30), m.index)
    if (NEGATION_CUE.test(before)) continue // negated → not a completion claim
    return true
  }
  return false
}

/**
 * Estados de contratación que DESMIENTEN un «esto ya está terminado».
 *
 * Reescrito el 2026-08-24 sobre el vocabulario real de la fuente. El conjunto
 * anterior —open · pending · planning · in_planning · published · abierta ·
 * licitación · pendiente · en tramitación · en curso— no compartía NI UN valor
 * con lo que Gobierto emite, así que la rama `contradicho` de «obra terminada»
 * no había disparado nunca y no podía disparar. Es la regla 1 de
 * DATA_INTEGRITY con el mismo mecanismo de siempre: la prueba que cubría la
 * rama se fabricaba un contrato con `status: 'open'` y seguía verde mientras
 * producción no casaba con nada.
 *
 * El criterio ahora es semántico, no léxico: aquí sólo entran los estados en
 * los que la CONTRATACIÓN no llegó a término, de modo que no hubo contrato bajo
 * el cual la obra pudiera ejecutarse.
 *
 * Y lo que deliberadamente NO entra, porque el `status` de Gobierto es la fase
 * de contratación y no la de ejecución: `awarded` y `formalized` dicen que el
 * expediente salió adelante y no dicen nada sobre si la obra acabó. Tomarlos
 * por desmentido sería inventarse la contradicción. `unknown` tampoco, que es
 * un centinela y no un valor (regla 3): 42 contratos lo llevan.
 *
 * Aun así el veredicto se queda en «revisión editorial»: que ESTA licitación
 * se anulara no prueba que la obra no se hiciera por otra vía.
 *
 * Desde el 2026-10-19 el estado de una LICITACIÓN llega traducido a lo que dice
 * la Plataforma (`estadoDeLicitacion`, src/scraper/tenders.ts): Gobierto
 * escribía `revoked` en las adjudicadas y `formalized` en las anuladas, así que
 * este conjunto desmentía con licitaciones adjudicadas y daba por firmadas las
 * anuladas. Con la traducción entran `annulled` y `evaluation`: una licitación
 * todavía en evaluación es contratación que no llegó a término, igual que la
 * adjudicación provisional (decisión del 19-10-2026). Las palabras de la tabla
 * de contratos siguen aquí con su sentido de contratos.
 *
 * `tests/claim-verifier-estados-vivos.test.ts` comprueba contra el snapshot
 * publicado que la intersección no vuelva a quedarse vacía, y que la fuente no
 * emita ningún estado que estos dos conjuntos no clasifiquen.
 */
export const TENDER_NOT_DONE_STATUSES = new Set([
  'void', // desierto (contratos) — no hubo adjudicación
  'revoked', // renuncia a celebrar el contrato
  'abandoned', // desistida por la administración
  'provisionally_awarded', // adjudicación aún provisional
  'evaluation', // licitación todavía en evaluación (PLACSP «Evaluación»)
  'annulled', // licitación anulada (PLACSP «Anulada»)
])

/**
 * El otro lado, explícito. Existe para que ningún estado quede sin decidir por
 * omisión: si la fuente añade uno nuevo, la prueba lo nombra en vez de dejar
 * que el silencio lo trate como «no contradice».
 */
export const ESTADOS_QUE_NO_CONTRADICEN = new Set([
  'awarded', // adjudicado: el expediente siguió adelante
  'formalized', // contrato firmado
  'unknown', // centinela: «no lo sé» no desmiente nada
])

// Los veredictos viven en `claim-verdicts.ts`, que el navegador sí puede
// cargar: este módulo alcanza `semantic-shortlist` y con él `node:fs`. Se
// reexportan para que nada de lo que ya importaba de aquí tenga que moverse.
export {
  CLAIM_VERDICTS,
  resumirSinDatos,
  type ClaimVerdict,
  type ResumenSinDatos,
} from './claim-verdicts'
import type { ClaimVerdict } from './claim-verdicts'
import {
  COLA_SIN_IMPORTE,
  esKindQueFunda,
  leyoContratos,
  resumenCasi,
  resumenSinRegistro,
  resumenVerificado,
} from './claim-verdicts'
import { IMPORTE_PRACTICAMENTE_EXACTO, cifraEnElLiteral, similarAmount } from './cifra-en-literal'
import { CAMPOS_DEL_EMPAREJADOR, importeDelEmparejador } from './importe-de-contrato'
import { snippetDeContrato } from './snippet-de-contrato'
import { sinEstadoSiLoDaSuContrato } from './gemelos-de-licitacion'
import { bdnsAmount, bdnsRef, bdnsText, snippetDeBdns, type BdnsRow } from './snippet-de-bdns'

/**
 * What this verifier established about a document RELATIVE to the claim.
 *
 * There are two members, not three, and the missing one is the point. No path
 * in this file establishes that a document *supports* a sentence: every
 * "match" here is a lexical or arithmetic coincidence between a euro figure or
 * an entity name and a contract title. Measured on the published snapshot
 * (6.359 claims), the five refs carrying the strongest possible signal —
 * verdict `verificado` with `similarity ≥ 0.8` — include «Vox dice que no, que
 * no» matched at 1.0 to the *electronic voting system* tender, and «el
 * fatídico día 29 de octubre de 2024» matched at 1.0 to a debris-clearing
 * contract. Four of those five support nothing. A `corroborates` member would
 * have carried all five.
 *
 * So:
 *   · 'contradicts' — the verifier made a directional, reasoned finding that
 *     the record is incompatible with the claim (the two `contradicho` return
 *     paths below, or an LLM citation flagged `isContradiction`).
 *   · 'checked'     — the document was cross-referenced and surfaced. Nothing
 *     more is asserted. Whether it corroborates is an editorial judgement no
 *     deterministic matcher in this repo makes.
 *
 * Absent ⇒ `'checked'`. Every consumer must treat an unset stance as the
 * weakest reading; a missing field may never be upgraded into a verdict.
 */
/**
 * Las fuentes que una fila de evidencia puede citar, como VALOR.
 *
 * Es el registro real de corpus de este sitio, y estaba sólo como unión de
 * literales dentro de una interfaz: nadie podía recorrerlo, así que la
 * traducción kind→corpus no podía comprobarse exhaustiva. Un kind sin corpus
 * produce un veredicto que el suelo de evidencia rechaza, o sea una pasada que
 * nace muerta — que es exactamente lo que le pasó a NLI.
 */
export const EVIDENCE_KINDS = [
  'tender',
  'bdns',
  'budget',
  'promise',
  'prior-claim',
  'factcheck',
  'boe',
  // Un punto del orden del día de un pleno (plenos-agendas.json). Sólo lo cita
  // la subida firmada, desde el 10-10-2026: una declaración sobre lo que se llevó
  // a un pleno sólo la sostiene un orden del día o un acta, y de actas no hay
  // corpus (src/scraper/subida-firmada.ts).
  'agenda',
  // La licitación de un sistema dinámico de adquisición (tenders.json), que no
  // tiene contrato propio: sus contratos son los derivados. Sólo la cita la
  // subida firmada, desde el 10-10-2026; `tender` la rotularía «Contrato».
  'licitacion',
] as const

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number]

export type EvidenceStance = 'contradicts' | 'checked'

export const EVIDENCE_STANCES: readonly EvidenceStance[] = ['contradicts', 'checked']

export interface ClaimEvidence {
  kind: EvidenceKind
  /** URL or synthetic ref for the curator to click through. */
  ref: string
  /** One-line citation showing what matched. */
  snippet: string
  /** Numeric similarity for amount-based matches (0..1). */
  similarity?: number
  /**
   * Set at the point of emission by the verifiers that feed pleno findings
   * (this file, claim-verifier-llm, claim-verifier-engine). Optional because
   * snapshots written before 2026-08 carry none, and because inventing a
   * stance for a row nobody classified is the defect this field exists to
   * stop. Read it through `evidenceStance()`, never directly.
   */
  stance?: EvidenceStance
}

/**
 * The ONE reader for `stance`. Whitelists the enum rather than defaulting with
 * `??`, so a snapshot from disk carrying a stale or garbage value degrades to
 * `'checked'` instead of being trusted.
 */
export function evidenceStance(ev: { stance?: string } | null | undefined): EvidenceStance {
  return ev?.stance === 'contradicts' ? 'contradicts' : 'checked'
}

/** The `snippet` cap both finding schemas enforce, and the room an ellipsis needs. */
const PUBLISHED_SNIPPET_MAX = 240
const PUBLISHED_SNIPPET_BODY = PUBLISHED_SNIPPET_MAX - 3

/**
 * Turn a `ClaimEvidence.snippet` into the label a reader sees under
 * «Documentos cotejados».
 *
 * The one door from the verifier's evidence to a published `FindingRef`. It
 * existed three times — `auto-curate.composeFinding`, `promote-claim
 * .evidenceToRefs`, `press-auto-curate` — as the same truncation written out
 * by hand, and the press copy had already drifted to a hard `slice(0, 240)`
 * that cuts mid-word with no marker.
 *
 * Two jobs, and the first is the reason it is a function:
 *
 *  1. Drop the prompt's similarity annotation. A snippet on this path is
 *     whatever the model handed back, and models hand back the rendered
 *     candidate line, tail included — see candidate-annotation.ts. Doing it
 *     here means the score is gone before anything reaches a curated file,
 *     whichever of the three paths a finding came through.
 *  2. Fit the schema's 240-char cap, marking the cut so the reader can tell a
 *     truncated title from a short one.
 *
 * Not a sanitiser in any broader sense: it does not judge whether the snippet
 * supports anything, and nothing here decides what belongs in `crossChecked[]`.
 */
export function toPublishedSnippet(raw: string): string {
  const stripped = stripSimilarityAnnotation(raw)
  return stripped.length > PUBLISHED_SNIPPET_MAX
    ? stripped.slice(0, PUBLISHED_SNIPPET_BODY).trimEnd() + '…'
    : stripped
}

export interface ClaimVerification {
  claimId: string
  verdict: ClaimVerdict
  /** One-sentence explanation of why this verdict. */
  summary: string
  evidence: ClaimEvidence[]
  /**
   * QUÉ PASADA produjo este veredicto — no contra qué se comprobó.
   *
   * `checkedAgainst` llevaba las dos cosas y de ahí salieron dos defectos en un
   * día: una cobertura del 59,8 % que era del 38,1 %, y once acusaciones
   * publicadas por una puerta que sólo miraba si el array estaba vacío.
   * Separarlas deja a cada campo con un significado.
   */
  derivedBy?: string[]
  /** Datasets that were queried for audit. */
  checkedAgainst: string[]
  /**
   * Set by the LLM second pass when it has fully evaluated this sin-datos
   * claim without upgrading it (empty shortlist, or LLM kept it sin-datos).
   * Lets a re-run resume — skipping claims already attempted — instead of
   * re-issuing the expensive LLM call. Not set on a transient LLM failure,
   * so those retry on the next run.
   */
  llmAttempted?: boolean
  /**
   * Support confidence in [0,1] from the NLI grounding pass (best entailment
   * probability). A real number — unlike the LLM second pass, which parsed a
   * confidence then dropped it (audit R1).
   */
  confidence?: number
  /**
   * Set by the NLI grounding pass once it has evaluated this sin-datos claim,
   * so a re-run resumes instead of re-scoring. Mirrors `llmAttempted`.
   */
  nliAttempted?: boolean
}

export interface VerifierInputs {
  claim: PlenoClaim
  tenders?: unknown
  /**
   * Optional EU TED (Tenders Electronic Daily) snapshot. Merged with
   * `tenders` before the amount-based cross-reference so EU-threshold
   * contracts (DANA recovery, NextGenerationEU, supplies >€143k) also
   * become matchable. Same projected row shape — see
   * `src/scraper/tenders-ted.ts:asTenderRow`.
   */
  tendersTed?: unknown
  bdns?: unknown
  /**
   * Se acepta y NO se lee: el presupuesto no se coteja.
   *
   * Hubo un bloque que buscaba, por pistas del tema, un capítulo cuyo total se
   * pareciera a la cifra citada. Leía `c.name` y budget.json rotula en `label`
   * (src/scraper/budget.ts), así que no casó nunca; y anotaba `budget` antes de
   * buscar, con lo que 541 filas de pleno y 10 de prensa decían en su tarjeta
   * haber buscado en el presupuesto (26-10-2026, /plenos/1sqj7is). Leyendo
   * `label` habría sido peor: una afirmación fiscal se compara con «Deuda
   * pública» (1,1 M€) y nunca con el total, y 21 `sin-datos` subían a `parcial`
   * por decir «un millón». Un cotejo con el presupuesto tendría que decir qué
   * magnitud compara —crédito inicial, definitivo u obligaciones reconocidas—
   * y de qué ejercicio, y se decide aparte
   * (tests/claim-verifier-presupuesto-sin-cotejo.test.ts).
   */
  budget?: unknown
  promises?: unknown
  /** Other claims from prior plenos — for promesa-repetida detection. */
  priorClaims?: PlenoClaim[]
}

// ─── Dataset row shapes (narrow — only fields we actually read) ─────────────

interface TenderRow {
  permalink?: string
  title?: string
  contractor?: string
  award_amount_eur?: number
  awarded_amount?: number
  amount?: number
  status?: string
  date?: string
}

interface PromiseRow {
  id?: string
  party?: string
  title?: string
  quote?: string
  topic?: string
  madeAt?: string
  status?: string
  source?: { url?: string; publisher?: string }
}

// ─── Text helpers ──────────────────────────────────────────────────────────

function norm(s: string | undefined | null): string {
  if (!s) return ''
  // Hyphens, slashes, periods, etc. are word boundaries for our overlap
  // score (so "post-DANA" tokenizes to {post, dana}, matching "DANA" in
  // the verbatim). Preserves letters, numbers, spaces, and ñ.
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Una declaración que habla de dinero RECIBIDO. Su registro es la BDNS; un
 * expediente de contratación es el flujo contrario y no la corrobora. Se pide
 * el sustantivo, no la familia entera: «subvencionar» describe lo que hace el
 * ayuntamiento con su propio dinero, que sí puede ir por contrato.
 */
const SUBVENCION_RE = /\b(subvenci[óo]n(?:es)?|subvenci[óo]|ayuda[s]? p[úu]blica[s]?)\b/i

/**
 * Stopwords for overlapScore — tokens that appear in the municipality's name
 * or in generic municipal-contract boilerplate so they inflate every score
 * against every tender. Dropping these forces matches to rely on genuinely
 * project-specific tokens.
 */
const STOPWORDS = new Set([
  // Place + project boilerplate (es)
  'riba',
  'roja',
  'rivaroja',
  'turia',
  'ayuntamiento',
  'municipal',
  'municipio',
  'servicio',
  'servicios',
  'contrato',
  'obras',
  'obra',
  'proyecto',
  'proyectos',
  'plan',
  'ejecucion',
  // Funding-programme boilerplate. Every Recovery Plan contract carries «Plan
  // de Recuperación, Transformación y Resiliencia financiado por la Unión
  // Europea - Next Generation» in its title, so an entity that names the FUND
  // («PSTD 2022 / Next Generation EU») overlapped with all of them: the
  // sensor-platform claim got the pergolas contract as evidence
  // (tests/claim-verifier-fondos.test.ts). The fund is not the object. «PSTD»
  // stays: it names one programme, not the whole Plan.
  'next',
  'generation',
  'nextgeneration',
  'nextgenerationeu',
  'union',
  'europea',
  'europeo',
  'europeos',
  'europeas',
  'fondo',
  'fondos',
  'recuperacion',
  'transformacion',
  'resiliencia',
  'financiado',
  'financiada',
  'financiacion',
  'prtr',
  'feder',
  // Debate / press-quote verbs (es) — these inflate every score against
  // every tender title because the press uses them constantly.
  'presenta',
  'solicita',
  'demanda',
  'insta',
  'anuncia',
  'comparece',
  'aprueba',
  'rechaza',
  'comunica',
  'destaca',
  // Same set, Valencian variants — the lab consumes both languages.
  'presentar',
  'sollicita',
  'sol·licita',
  'demana',
  'comuneca',
])

/**
 * Los tokens distintivos de un texto —normalizado, ≥4 letras, sin stopwords—,
 * calculados una vez por texto.
 *
 * Cada `verifyClaim` compara la entidad con el título de TODOS los contratos, y
 * hasta tres veces por fila (el camino del importe, `tenderCouldRefute`,
 * `mejorCasiPorObjeto`). Normalizar cada título en cada llamada era el 75 % del
 * tiempo del verificador, medido el 18-10-2026 con --cpu-prof: unos 100 ms por
 * declaración, que la nocturna paga por miles y que bajo carga sacaba de los
 * 5 s una prueba que verifica unas pocas
 * (tests/claim-verifier-casi-sin-cifra.test.ts). Los títulos son los mismos de
 * una llamada a otra, así que se cachea por el texto, no por la fila: un dato
 * que cambie entre llamadas no puede servir tokens viejos. El tope sólo impide
 * que crezca sin fin en un proceso largo.
 */
const cacheDistintivos = new Map<string, ReadonlySet<string>>()
const TOPE_CACHE_DISTINTIVOS = 20_000
function distintivos(s: string): ReadonlySet<string> {
  let r = cacheDistintivos.get(s)
  if (r === undefined) {
    if (cacheDistintivos.size >= TOPE_CACHE_DISTINTIVOS) cacheDistintivos.clear()
    r = new Set(
      norm(s)
        .split(' ')
        .filter((t) => t.length >= 4 && !STOPWORDS.has(t)),
    )
    cacheDistintivos.set(s, r)
  }
  return r
}

/** Very cheap word-overlap score between two normalized strings. */
function overlapScore(a: string, b: string): number {
  const aw = distintivos(a)
  const bw = distintivos(b)
  if (aw.size === 0 || bw.size === 0) return 0
  let hit = 0
  for (const w of aw) if (bw.has(w)) hit += 1
  return hit / Math.min(aw.size, bw.size)
}

/**
 * Solapamiento MUTUO de tokens distintivos — Jaccard más el recuento
 * compartido. Es la regla que `tenderCouldRefute` escribió para las
 * acusaciones y que la CORROBORACIÓN no aplicaba: el 17-08-2026 dos
 * `parcial` publicados tenían por única evidencia otro expediente (un
 * renting con «opción a compra» corroborando una compra de contenedores;
 * el software policial anclando una cita sobre la concesión del agua),
 * ambos producidos por `overlapScore`, que divide por el lado corto y deja
 * que dos palabras genéricas saturen el umbral.
 */
function solapamientoMutuo(
  a: string,
  b: string,
): { compartidas: number; jaccard: number; entera: boolean; tokensEntidad: number } {
  const aw = distintivos(a)
  const bw = distintivos(b)
  let compartidas = 0
  for (const w of aw) if (bw.has(w)) compartidas += 1
  const union = new Set([...aw, ...bw]).size
  return {
    compartidas,
    jaccard: union === 0 ? 0 : compartidas / union,
    // La entidad ENTERA (≥2 tokens distintivos, todos presentes) dentro de un
    // título largo no es la trampa de las palabras genéricas: es el objeto.
    // Sin esta salida, «reconstrucción dana» contra «Reconstrucción post-DANA
    // fase preliminar» puntuaría 0,4 por el mero largo del título.
    entera: aw.size >= 2 && compartidas === aw.size,
    // Cuántos tokens distintivos le quedan a la entidad tras el filtro. En este
    // corpus los nombres del propio municipio son stopwords, así que «Alcaldía
    // del Ayuntamiento de Riba-roja» queda en UN token: la rama de importes lo
    // necesita para su excepción de cita exacta.
    tokensEntidad: aw.size,
  }
}

/** Cuánto se parece el OBJETO citado al del expediente, con la regla mutua. */
function puntuacionObjeto(m: { compartidas: number; jaccard: number; entera: boolean }): number {
  if (m.compartidas < 2) return 0
  return m.entera ? 1 : m.jaccard
}

/**
 * Is this tender plausibly THE thing the claim is talking about?
 *
 * Used only for the `contradicho` path — the verdict that says "a councillor
 * stated something the municipal record refutes". Corroboration keeps the
 * looser `overlapScore`, because a weak name match that AGREES on the amount is
 * self-limiting; a weak name match that DISAGREES is an accusation.
 *
 * `overlapScore` divides by `min(|entity|, |title|)`, so a single-token entity
 * appearing anywhere in a long contract title scores a perfect 1.0. That is how
 * all 49 contradicho verdicts on this corpus were produced, every one of them
 * wrong:
 *
 *   · a councillor quoting residential rents (€640-880/month, entity
 *     "alquiler") was refuted by a contract to rent a REFUSE TRUCK;
 *   · «la Generalitat tiene un deute viu de 63.000 millones» was refuted by a
 *     €32.591 extension of a local park named *parque Generalitat*;
 *   · «2.364 millones para la dana» was refuted by a rubble-clearing job.
 *
 * The pattern is always the same: a claim about REGIONAL or STATE money,
 * compared against a municipal contract that happens to share one common word.
 * Three requirements, all of which those failures miss:
 *
 *   1. the entity must be specific enough to name something (≥2 distinctive
 *      tokens), and ≥2 of them must appear in the title;
 *   2. the overlap must be mutual — Jaccard, not containment — so a short
 *      entity cannot ride a long title;
 *   3. the figure must be within municipal reach. A town whose largest
 *      contract ever is €55.7M cannot refute a €63.000M regional debt figure
 *      with any contract at all; the comparison is a category error, not
 *      evidence.
 */
function tenderCouldRefute(
  entity: string,
  title: string,
  amount: number,
  maxContract: number,
): boolean {
  const a = distintivos(entity)
  const b = distintivos(title)
  if (a.size < 2) return false
  let shared = 0
  for (const w of a) if (b.has(w)) shared += 1
  if (shared < 2) return false
  const union = new Set([...a, ...b]).size
  if (union === 0 || shared / union < 0.34) return false
  // Deliberately loose headroom over the largest contract we know of. The
  // mutual-overlap test above already rejects all 49 real failures on its own;
  // this exists for the case overlap CANNOT catch — a claim about a regional
  // PROGRAMME whose name appears verbatim in a municipal contract. «El Plan
  // Edificant movilizó 1.700 millones» versus a €486k energy-efficiency job at
  // one school shares "plan" and "edificant" mutually, but a single school
  // contract does not refute a regional programme's total. At 10× the largest
  // municipal contract (€55.7M → €557M) that figure is out by three orders,
  // while genuine municipal disparities stay comfortably inside.
  return amount <= maxContract * 10
}

/**
 * El expediente que MÁS se parece por objeto, mire lo que mire el resto.
 *
 * Existe para una sola frase: la de `sin-datos`. El emparejador entra a los
 * contratos por el IMPORTE, y cuando la cifra citada no es la del contrato
 * —15uvjew-015-cit-c4edb0 cita el canon, 3,5 M€, y la concesión del agua vale
 * 55,69 M€— la fila se cae y el veredicto acaba diciendo «No se encontró
 * registro en tenders». El expediente estaba ahí y se leyó: lo que no había era
 * una magnitud que cuadrara. Fundir las dos cosas es la avería del
 * `r?.findings ?? []`, y aquí sale publicada en /hallazgos.
 *
 * Mide con la regla mutua —la misma que el camino de sólo-objeto usa con su
 * suelo de 0,34—, y el importe NO decide quién entra: una fila sin importe
 * publicado también cuenta, porque lo que separa «no hay ninguno» de «hay uno y
 * su importe no es la cifra» no es el importe. No funda nada: quien la use la
 * marca como no-fundante.
 *
 * Y sólo tiene sentido donde ese camino corrió: el que la llama lo pide con
 * `leyoContratos`. Sin cifra que cotejar no hubo fila que se cayera, y lo que
 * el barrido encontraba entonces era un parecido de dos palabras en un título
 * —«la Comunidad Valenciana cuenta con … 5 millones de personas» colgada del
 * Plan de Movilidad—, enseñado sobre «Fuentes comprobadas: ninguna».
 *
 * Los empates son lo normal: todo título que contiene el objeto ENTERO puntúa 1.
 * Ganaba el primero del fichero, que lo ordena el origen, y el 22-12-2026 un
 * reordenamiento cambió el expediente y la frase de la cita del canon sin que
 * cambiara ninguna de las filas que empataban. Ahora, entre ellas (`ganaElEmpate`),
 * la del importe más cercano a la cifra citada; las que no lo publican, al final.
 * Con las filas de ese día, en la del canon es la concesión, el caso para el que
 * nació esto; la regla no la reconoce, sólo la encuentra más cerca. No la de mayor
 * Jaccard: premia el título corto, y ahí ponía el agua embotellada de una feria.
 */
function mejorCasiPorObjeto(
  entity: string | undefined,
  rows: TenderRow[],
  citado: number | undefined,
): { row: TenderRow; sim: number } | null {
  if (!entity) return null
  let mejor: { row: TenderRow; sim: number } | null = null
  for (const t of rows) {
    const sim = puntuacionObjeto(solapamientoMutuo(entity, tenderTitle(t)))
    if (sim < 0.34) continue
    if (
      mejor === null ||
      sim > mejor.sim ||
      (sim === mejor.sim && ganaElEmpate(t, mejor.row, citado))
    ) {
      mejor = { row: t, sim }
    }
  }
  return mejor
}

/**
 * Cuántas veces cabe una cifra en la otra: 1 es la misma. Sin importe publicado,
 * infinito; sin cifra citada, todas las que lo publican quedan a la misma distancia.
 */
function vecesDeDistancia(citado: number | undefined, t: TenderRow): number {
  const importe = tenderAmount(t)
  if (importe == null) return Infinity
  if (!citado || citado <= 0) return Number.MAX_VALUE
  return Math.max(citado, importe) / Math.min(citado, importe)
}

/**
 * ¿Va `a` delante de `b`, si sus títulos se parecen lo mismo a lo citado? Con el
 * importe también igual (el mismo expediente está en contratos y en
 * licitaciones), decide el texto y, al final, el propio importe: cualquier orden
 * vale si no es el del fichero.
 */
function ganaElEmpate(a: TenderRow, b: TenderRow, citado: number | undefined): boolean {
  const da = vecesDeDistancia(citado, a)
  const db = vecesDeDistancia(citado, b)
  if (da !== db) return da < db
  const clave = (t: TenderRow) =>
    `${tenderTitle(t)}\n${t.permalink ?? ''}\n${tenderAmount(t) ?? ''}`
  return clave(a) < clave(b)
}

// El parecido de dos importes y su umbral de «prácticamente exacto» viven con
// `cifraEnElLiteral` (cifra-en-literal.ts), que los necesita para leer el
// literal y que la tarjeta importa sin cargar el verificador. Se siguen
// exportando desde aquí para quien ya los pedía a este módulo.
export { IMPORTE_PRACTICAMENTE_EXACTO, similarAmount }

/** La mezcla del camino del importe, en contratos y en subvenciones: cifra 0,6, objeto 0,4. */
const mezcla = (amountSim: number, textSim: number) => amountSim * 0.6 + textSim * 0.4

/**
 * ¿Señala una cifra un expediente por sí sola? Con cuatro cifras significativas
 * o más: un importe leído de un papel —940.520 €, 80.666 €—, no uno redondeado
 * de viva voz —25.000 €, 1,5 millones—.
 *
 * Lo pide la excepción de la palabra suelta (`parecidoDelObjeto`), que existe
 * porque con el importe prácticamente exacto es la cifra la que señala el
 * expediente. Una cifra redonda no señala ninguno: a menos de un 1 % de
 * 25.000 € cabe cualquier contrato menor presupuestado a ojo. Medido el
 * 27-10-2026 sobre la base entera (7.946 citas), la excepción la usaba UNA, y
 * mal: rmtyr-033-afi-219148, «una partida de 25.000 euros» para las
 * actividades del ECA, salía `verificado` con un contrato de RIBAJOVE de
 * 24.975 € por la palabra «actividades» —«eca» no llega a las cuatro letras de
 * `distintivos`—. Sólo no se publicó porque el motor la retractó.
 */
function cifraQueIdentifica(cifra: number): boolean {
  return String(Math.round(cifra)).replace(/0+$/, '').length >= 4
}

/**
 * Cuánto se parece el objeto citado al de una fila en el camino del importe: la
 * regla mutua (`puntuacionObjeto`), con una salida para la entidad que cabe
 * ENTERA en el texto de la fila.
 *
 * Con ≥2 tokens distintivos, la entidad entera es el objeto. Con UNO solo (los
 * nombres del municipio son stopwords aquí), sólo corrobora con el importe
 * prácticamente EXACTO y una cifra que identifica (`cifraQueIdentifica`): así
 * «Alcaldía…» + 940.520 € contra el anuncio TED sigue verificándose, y
 * «compra» suelto + un 0,85 de importe, o «actividades» + 25.000 €, no.
 *
 * Sin entidad, cero: el `: 1` de antes convertía cualquier importe parecido en
 * corroboración, y con el objeto a cero la mezcla sólo la salva un importe
 * EXACTO, que el llamador también descarta.
 */
function parecidoDelObjeto(
  entity: string | undefined,
  texto: string,
  cifra: number,
  amountSim: number,
): number {
  if (!entity) return 0
  const m = solapamientoMutuo(entity, texto)
  const entera = m.tokensEntidad >= 1 && m.compartidas === m.tokensEntidad
  const basta =
    m.tokensEntidad >= 2 || (amountSim >= IMPORTE_PRACTICAMENTE_EXACTO && cifraQueIdentifica(cifra))
  return entera && basta ? 1 : puntuacionObjeto(m)
}

/**
 * La fila del MISMO expediente que imprime la cifra dicha, con el umbral de
 * «prácticamente exacto» (un 1 %), y el importe que imprime; o `null`.
 *
 * El emparejador compara UN importe por fila —el primero de
 * `CAMPOS_DEL_EMPAREJADOR`, sin IVA donde lo hay— y elige la fila que más se
 * parece. El 19-10-2026 eso publicó k4olcs-019-cit-b9b013 («… control del salón
 * de plenos municipales», 80.666 €) como «Verificado» con la LICITACIÓN de
 * 32/2024, que imprime 70.158 € (presupuesto base sin IVA): se parecía más que
 * la adjudicación sin IVA (66.666,66). Los 80.666,66 € dichos son la
 * adjudicación con IVA, en la fila de `contracts` del mismo expediente. Un
 * «Verificado» encima de otra cifra dice que se comprobó lo que no se enseña.
 *
 * La regla —la de la subida firmada (#405) en el verificador automático—: un
 * `verificado` cita un registro que imprime la cifra. Se buscan las filas que
 * comparten el enlace de la elegida (licitación, contrato y lotes) y todos sus
 * importes de `CAMPOS_DEL_EMPAREJADOR`; nunca el valor estimado, que en una
 * concesión es el de todo su plazo. Si ninguna la imprime, el llamador cita la
 * elegida y la marca no-fundante: el veredicto sólo puede bajar.
 */
function filaQueDiceLaCifra(
  elegida: TenderRow,
  cifra: number,
  filas: readonly TenderRow[],
): { row: TenderRow; valor: number } | null {
  const ref = elegida.permalink
  const expediente = [
    elegida,
    ...(ref ? filas.filter((f) => f !== elegida && f.permalink === ref) : []),
  ]
  let mejor: { row: TenderRow; valor: number; sim: number } | null = null
  for (const f of expediente) {
    const r = f as unknown as Record<string, unknown>
    for (const campo of CAMPOS_DEL_EMPAREJADOR) {
      const valor = Number(r[campo])
      if (!Number.isFinite(valor) || !(valor > 0)) continue
      const sim = similarAmount(cifra, valor)
      if (sim >= IMPORTE_PRACTICAMENTE_EXACTO && (mejor === null || sim > mejor.sim)) {
        mejor = { row: f, valor, sim }
      }
    }
  }
  return mejor ? { row: mejor.row, valor: mejor.valor } : null
}

// ─── Dataset readers ────────────────────────────────────────────────────────

/**
 * Las dos tablas de `tenders.json`, más los `items` de TED. Una licitación cuyo
 * contrato gemelo publica un estado llega sin el suyo: si no, una `revoked`
 * junto a un contrato `awarded` desmentía «la obra está terminada» contra un
 * contrato adjudicado (gemelos-de-licitacion.ts cuenta por qué se quita el
 * estado y no la fila).
 */
function readTenders(data: unknown): TenderRow[] {
  if (!data || typeof data !== 'object') return []
  const obj = data as { contracts?: TenderRow[]; tenders?: TenderRow[]; items?: TenderRow[] }
  return [
    ...(obj.contracts ?? []),
    ...sinEstadoSiLoDaSuContrato(obj.tenders, obj.contracts),
    ...(obj.items ?? []),
  ]
}

/**
 * The awarded/estimated figure for a tender row, sin IVA where available.
 *
 * The three names this used to read — `award_amount_eur`, `awarded_amount`,
 * `amount` — exist on ZERO of the 1,231 rows the scraper writes. Gobierto's
 * projection calls them `finalAmount` / `initialAmount` (plus the `NoTaxes`
 * variants), and TED rows carry `totalValueEur`. So `tenderAmount` returned
 * null for every row, the amount loop `continue`d on all of them, and the
 * entire tender cross-reference produced nothing — on the press side that
 * surfaced as a published "0% de verificación" next to named outlets, which
 * reads as a finding about the outlets rather than about our reader.
 *
 * El orden de los campos vive en importe-de-contrato.ts, que la página también
 * carga: el puente de la tarjeta nombra el campo que esta función leyó, y con
 * dos copias del orden podría nombrar otro.
 */
function tenderAmount(r: TenderRow): number | null {
  return importeDelEmparejador(r)?.valor ?? null
}

function tenderTitle(r: TenderRow): string {
  // Concatenate every searchable text field. The PLACSP feed includes
  // contractor, assignee and categoryTitle (CPV-style category) on top of
  // `title`. In Gobierto's projection `contractor` is the contracting body —
  // the Ayuntamiento, on every row — and `assignee` is the awardee (the
  // adjudicataria). Before 2026-05, the matcher only saw `title · contractor`,
  // which dropped a lot of real matches where the press named the awardee or
  // the CPV category but not the literal tender title.
  //
  // `categoryTitle` lands in the evidence snippet as Gobierto's English key
  // («· construction ·»). Its vocabulary is `CATEGORIAS_DE_CONTRATO`
  // (tenders.ts); the surfaces print its label (`snippetDeEvidencia`).
  const r2 = r as TenderRow & { assignee?: string; categoryTitle?: string }
  return [r.title, r.contractor, r2.assignee, r2.categoryTitle].filter(Boolean).join(' · ')
}

function readBdns(data: unknown): BdnsRow[] {
  if (!data || typeof data !== 'object') return []
  const obj = data as { items?: BdnsRow[]; convocatorias?: BdnsRow[] }
  return obj.items ?? obj.convocatorias ?? []
}

function readPromises(data: unknown): PromiseRow[] {
  if (!data || typeof data !== 'object') return []
  return ((data as { items?: PromiseRow[] }).items ?? []) as PromiseRow[]
}

// ─── The verifier ──────────────────────────────────────────────────────────

export function verifyClaim(inputs: VerifierInputs): ClaimVerification {
  const { claim } = inputs
  const checked: string[] = []
  const evidence: ClaimEvidence[] = []
  /**
   * Las filas de evidencia que NO FUNDAN nada por sí solas, aunque se enseñen:
   *
   *   · las de la vía sólo-entidad (bloque 3), que compara títulos y no mira ni
   *     el importe ni el sentido;
   *   · las de presupuesto, que son —por su propio comentario— «una
   *     comprobación de plausibilidad: plausible no es corroborado».
   *
   * Se apuntan aparte porque el veredicto de abajo las trata distinto:
   * sostienen `parcial`, nunca `verificado`, y a una acusación no la fundan.
   * Marcarlas en el propio objeto de evidencia habría cambiado el esquema
   * publicado; esto no sale del módulo.
   *
   * La pregunta que decide es «¿hay ALGUNA fila que funde?», no «¿son TODAS
   * de este tipo?»: con la segunda, una sola fila de presupuesto —que no prueba
   * nada— rescataba una acusación que el resto de la evidencia no sostenía.
   */
  const noFundante = new Set<ClaimEvidence>()
  const marcarNoFundante = () => noFundante.add(evidence[evidence.length - 1])
  /**
   * El parecido con el que el veredicto decide, cuando no es el que la fila
   * imprime: la fila que IMPRIME la cifra citada lleva su propio parecido, que
   * puede ser mayor que el de la fila con la que el emparejador la eligió, y
   * un veredicto automático no sube por eso (bloque 2). Como `noFundante`, no
   * sale del módulo.
   */
  const parecidoQueDecide = new Map<ClaimEvidence, number>()

  // `checkedAgainst` is a claim about our own work — it appears in the
  // published snapshot and feeds the "artículos auditados" counters. It used to
  // be filled at READ time, so every row asserted that PLACSP, TED, BDNS, the
  // promise tracker and the budget had been consulted, when the loops that
  // consult them are gated on the claim carrying a euro figure (2 of 10 press
  // claims) or being a promesa (2 of 10). Record a source when its matcher
  // actually runs, not when its file happens to be loaded.
  const note = (source: string) => {
    if (!checked.includes(source)) checked.push(source)
  }
  const localTenders = inputs.tenders ? readTenders(inputs.tenders) : []
  // TED rows have the same projected shape (see tenders-ted.ts:asTenderRow);
  // merging here means the existing amount + entity-overlap paths fire for
  // both PLACSP and EU notices without further changes downstream.
  const tedTenders = inputs.tendersTed ? readTenders(inputs.tendersTed) : []
  const tenderList = [...localTenders, ...tedTenders]
  /**
   * ¿Leyó los contratos el camino del IMPORTE (bloque 2)? Es lo único que
   * justifica enseñar el expediente parecido de `mejorCasiPorObjeto`, cuya
   * frase habla de la cifra citada. `leyoContratos(checked)` no lo distingue:
   * el bloque 3 también anota `tenders`, y desde que su emparejamiento se ancla
   * en el literal (abajo), una cita sin cifra que sólo casaba por la paráfrasis
   * del extractor volvía por esa puerta con un «no publica importe con el que
   * cotejar la cifra citada» de una cifra que no existe.
   */
  let importeLeyoContratos = false
  const bdnsList = inputs.bdns ? readBdns(inputs.bdns) : []
  const promiseList = inputs.promises ? readPromises(inputs.promises) : []

  // 1. Promesa-repetida detection (cheap first pass — pure string overlap
  //    plus topic + party equality).
  if (claim.type === 'promesa') {
    if (promiseList.length > 0) note('promises')
    for (const p of promiseList) {
      if (!p || !p.quote) continue
      if (p.party && claim.speakerGroup && p.party !== claim.speakerGroup) continue
      if (p.topic && p.topic !== claim.topic && claim.topic !== 'other') continue
      const score = overlapScore(p.quote, claim.verbatim)
      if (score >= 0.45) {
        evidence.push({
          kind: 'promise',
          ref: p.source?.url ?? `promise:${p.id}`,
          snippet: `«${String(p.quote).slice(0, 160)}» · promesa ${p.id} (${p.madeAt})`,
          similarity: Math.round(score * 100) / 100,
          // A previously-published promise with an overlapping quote says the
          // speaker said this before. It does not attest that what they said
          // is true, which is what a finding's prose is about.
          stance: 'checked',
        })
      }
    }
    if (evidence.some((e) => e.kind === 'promise' && (e.similarity ?? 0) >= 0.55)) {
      return {
        claimId: claim.id,
        verdict: 'promesa-repetida',
        summary:
          'La promesa coincide con una ya documentada en el tracker — posible repetición interanual.',
        evidence,
        checkedAgainst: checked,
      }
    }
  }

  // 2. Amount-based cross-reference for afirmacion_numerica, cita_obra,
  //    cita_convenio, and the verifiable subset of acusacion_publica
  //    (factual | contra-datos).
  const isVerifiableAccusation =
    claim.type === 'acusacion_publica' &&
    (claim.accusationSubtype === 'factual' || claim.accusationSubtype === 'contra-datos')
  // Y sólo con la cifra que la cita DICE (cifra-en-literal.ts). El extractor la
  // saca a veces de la frase de al lado: k4olcs-019-cit-b9b013 —«sistema de
  // debate, captura y grabación de vídeo…», sin cifra— salía `verificado` con
  // los 80.666 € que se dijeron en la frase siguiente, bajo «un contrato
  // publicado imprime la cifra citada». Sin cifra en el literal este camino no
  // corre, y tampoco anota los corpus: un comparador que no compara nada no
  // figura como consultado (la regla por la que se quitó el presupuesto,
  // `VerifierInputs.budget`). La cita cae a lo que el resto de la verificación
  // sostenga —una obra citada, al bloque 3, que la busca por sus palabras—.
  // Sólo baja: una cifra que no se dijo no funda `verificado`, ni
  // `contradicho`, ni el expediente «que se parece».
  if (
    claim.entities.amountEuros != null &&
    cifraEnElLiteral(claim.verbatim, claim.entities.amountEuros) &&
    (claim.type === 'afirmacion_numerica' ||
      claim.type === 'cita_obra' ||
      claim.type === 'cita_convenio' ||
      isVerifiableAccusation)
  ) {
    const amount = claim.entities.amountEuros
    const entity = claim.entities.referencedEntity

    // Tenders lookup (cita_obra or numeric with entity hint)
    if (tenderList.length > 0) {
      if (localTenders.length > 0) note('tenders')
      if (tedTenders.length > 0) note('tenders-ted')
      importeLeyoContratos = true
      let best: { row: TenderRow; sim: number } | null = null
      // Also look for strong-entity / weak-amount matches → potential contradicho
      let entityMatchMismatchedAmount: { row: TenderRow; textSim: number } | null = null
      // The ceiling for "could a municipal contract plausibly be about this
      // figure at all" — computed from the corpus so it tracks reality.
      let maxContract = 0
      for (const t of tenderList) {
        const a = tenderAmount(t)
        if (a != null && a > maxContract) maxContract = a
      }
      for (const t of tenderList) {
        const tAmount = tenderAmount(t)
        if (tAmount == null) continue
        // Corroborar exige el mismo objeto (`parecidoDelObjeto`): un 0,85 de
        // similitud de importe NO es el objeto (505 mil de contenedores contra
        // el renting de 466.200 €).
        const amountSim = similarAmount(amount, tAmount)
        const textSim = parecidoDelObjeto(entity, tenderTitle(t), amount, amountSim)
        // contradicho-candidate: the entity names this contract AND the amount
        // cited is materially different (<0.3 sim ≈ 2× disparity)
        if (
          entity &&
          amountSim < 0.3 &&
          tenderCouldRefute(entity, tenderTitle(t), amount, maxContract)
        ) {
          if (
            entityMatchMismatchedAmount === null ||
            textSim > entityMatchMismatchedAmount.textSim
          ) {
            entityMatchMismatchedAmount = { row: t, textSim }
          }
        }
        if (amountSim < 0.5) continue
        // Un importe que coincide y un objeto que no, NO es corroboración.
        //
        // Con `textSim` 0 la suma de abajo da exactamente el umbral (1×0,6 +
        // 0×0,4 = 0,6) y pasaba: un importe exacto contra un contrato de otra
        // cosa se publicaba como `parcial` con ese contrato de evidencia. De
        // ahí salió la cosecha entera del debate de presupuestos —partidas de
        // cifra redonda contra contratos de cifra redonda: el cementerio contra
        // las redes sociales, los caminos rurales contra un tractor, el centro
        // social contra una plataforma de licitación— que la revisión de
        // superficies fue señalando de una en una.
        //
        // Es la regla que este emparejador ya aplica en la corroboración (el
        // solapamiento tiene que ser MUTUO, no basta con que una palabra salga
        // en el título) extendida al camino que entra por el importe. No cierra
        // ese camino: con objeto compartido, el importe exacto sigue
        // verificando.
        if (textSim <= 0) continue
        const combined = mezcla(amountSim, textSim)
        if (combined >= 0.6 && (best === null || combined > best.sim)) {
          best = { row: t, sim: combined }
        }
      }
      if (best) {
        // La fila que se cita es la que IMPRIME la cifra dicha, si el
        // expediente la tiene (`filaQueDiceLaCifra`); si no, se cita la elegida
        // y no funda: puede sostener `parcial`, nunca `verificado`.
        const dice = filaQueDiceLaCifra(best.row, amount, tenderList)
        const fila = dice?.row ?? best.row
        const impreso = dice?.valor ?? tenderAmount(best.row)!
        const elegida = Math.round(best.sim * 100) / 100
        // …y lleva SU parecido, puntuado con la cifra que imprime: la tarjeta
        // lo rotula «parecido con lo citado» junto al importe de esa fila. Era
        // el de la elegida, y k4olcs-019-cit-b9b013 enseñaba la adjudicación de
        // 80.666,66 € —la cifra dicha— con el 0,85 de la licitación, puntuada
        // con sus 70.157,72 € de presupuesto base sin IVA.
        const simDice = dice ? similarAmount(amount, dice.valor) : 0
        const parecido = dice
          ? Math.round(
              mezcla(simDice, parecidoDelObjeto(entity, tenderTitle(fila), amount, simDice)) * 100,
            ) / 100
          : elegida
        const filaCitada: ClaimEvidence = {
          kind: 'tender',
          ref: fila.permalink ?? '',
          snippet: `${tenderTitle(fila)} · ${Math.round(impreso).toLocaleString('es-ES')} €`,
          similarity: parecido,
          // `combined` blends amount and title overlap, so a 0.6 pass can come
          // from either side alone. A contract whose title happens to share
          // words with the claim has not corroborated it.
          stance: 'checked',
        }
        evidence.push(filaCitada)
        if (!dice) marcarNoFundante()
        // Pero el veredicto no sube por ello: se decide con el MENOR de los dos.
        // Si la fila citada se parece menos que la elegida, el veredicto baja
        // a lo que acredita lo que se enseña; si se parece más, se queda donde
        // lo dejó la elegida. Subir es de una persona (`subir-veredicto`).
        if (parecido > elegida) parecidoQueDecide.set(filaCitada, elegida)
      } else if (entityMatchMismatchedAmount) {
        // No strong (amount + entity) match, but an entity match with a
        // mismatched amount — that's a candidate contradiction.
        const t = entityMatchMismatchedAmount.row
        evidence.push({
          kind: 'tender',
          ref: t.permalink ?? '',
          snippet: `${tenderTitle(t)} · ${Math.round(tenderAmount(t)!).toLocaleString('es-ES')} € (no coincide con el importe citado)`,
          similarity: Math.round(entityMatchMismatchedAmount.textSim * 100) / 100,
          // The reason this branch returns `contradicho`: same entity, an
          // amount off by ≥2×. This ref IS the discrepancy.
          stance: 'contradicts',
        })
        return {
          claimId: claim.id,
          verdict: 'contradicho',
          summary:
            `La afirmación cita ${Math.round(amount).toLocaleString('es-ES')} € para «${entity}», ` +
            `pero el contrato más parecido en la BD municipal registra ${Math.round(tenderAmount(t)!).toLocaleString('es-ES')} €. ` +
            'Discrepancia material — revisión editorial.',
          evidence,
          checkedAgainst: checked,
        }
      }
    }

    // BDNS grants lookup
    if (bdnsList.length > 0) {
      note('bdns')
      let best: { row: BdnsRow; sim: number } | null = null
      for (const b of bdnsList) {
        const bAmount = bdnsAmount(b)
        // EL MISMO OBJETO, con la misma vara que el tramo de contratos.
        //
        // Aquí se usaba `overlapScore`, que tira los tokens de menos de cuatro
        // letras y divide por el lado corto. «fundación eca» se quedaba en
        // «fundación», y esa palabra sola, contra CUALQUIER fundación, daba 1,0:
        // el 20-09-2026 una afirmación del PSOE sobre 70.000 € para la Fundación
        // ECA salió «verificada» contra el convenio con la Fundación Padre Juan
        // Schenk (4c92cf31). Es el defecto que este mismo fichero describe encima
        // de `solapamientoMutuo` —«dos palabras genéricas saturan el umbral»—, y
        // el remedio que el tramo de contratos ya aplicaba y éste no.
        //
        // Una entidad de UN solo token distintivo contenida entera sólo cuenta
        // con el importe prácticamente exacto y una cifra que identifica; sin
        // importe en la fila, nunca (`parecidoDelObjeto`).
        const amountSim = bAmount == null ? 0 : similarAmount(amount, bAmount)
        const textSim = parecidoDelObjeto(entity, bdnsText(b), amount, amountSim)
        // La misma regla que el camino de los contratos, en el de las
        // subvenciones: la mezcla de abajo es el mismo `sim*0,6 + texto*0,4`
        // con suelo 0,6, así que un importe exacto contra una convocatoria de
        // otra cosa daba exactamente el suelo y pasaba. Un importe que coincide
        // y un objeto que no, no es corroboración — lo dijera un contrato o lo
        // diga una subvención.
        if (textSim <= 0) continue
        // With no amount on the row, the name has to carry the whole match, so
        // the bar is higher than the blended amount+text score.
        const combined = bAmount == null ? textSim : mezcla(amountSim, textSim)
        const floor = bAmount == null ? 0.75 : 0.6
        if (combined >= floor && (best === null || combined > best.sim)) {
          best = { row: b, sim: combined }
        }
      }
      if (best) {
        evidence.push({
          kind: 'bdns',
          ref: bdnsRef(best.row),
          snippet: (() => {
            const amt = bdnsAmount(best.row)
            const money =
              amt == null ? 'importe no publicado' : `${Math.round(amt).toLocaleString('es-ES')} €`
            return `${bdnsText(best.row).slice(0, 160)} · ${money}`
          })(),
          similarity: Math.round(best.sim * 100) / 100,
          // Same blend as the tender path, and rows with no published amount
          // are matched on the convocatoria title alone.
          stance: 'checked',
        })
        // …y por eso una fila SIN importe no funda `verificado`. La regla ya
        // estaba escrita más abajo —«un parecido de título sostiene `parcial`
        // pero nunca `verificado`: esa vía no comprueba el importe»— y este
        // tramo no la aplicaba. Una afirmación NUMÉRICA dada por buena contra
        // un registro que no trae número es decir que se cotejó lo que no se
        // cotejó. Hoy es el caso de TODA la BDNS: ninguna fila publica importe.
        // Sostiene `parcial`, que es lo que es: mismo objeto, cifra sin mirar.
        //
        // Y, con importe, sólo funda si es la cifra dicha (un 1 %): la misma
        // regla que la fila de contrato (`filaQueDiceLaCifra`).
        const importeBdns = bdnsAmount(best.row)
        if (
          importeBdns == null ||
          similarAmount(amount, importeBdns) < IMPORTE_PRACTICAMENTE_EXACTO
        )
          marcarNoFundante()
      }
    }

    // Aquí iba la comprobación de «plausibilidad» contra el presupuesto, y no
    // comparó nunca nada mientras anotaba `budget`: `VerifierInputs.budget`
    // cuenta por qué se quitó en vez de repararla.
  }

  // 3. Entity-only match (cita_obra): look for any tender whose title
  //    contains the referencedEntity. Skip if section 2 already pushed
  //    a tender evidence row for this claim — otherwise we'd double-count.
  const alreadyHasTenderEvidence = evidence.some((e) => e.kind === 'tender')
  // Entity-only matching applies to:
  //   · cita_obra — speaker names a work / project
  //   · acusacion_publica with subtype='factual' or 'contra-datos' — speaker
  //     names a specific verifiable entity (tender, BDNS, contract). The
  //     amount-based block above runs first; this fills the gap when the
  //     accusation cites an entity but no euro figure.
  const eligibleForEntityMatch =
    claim.type === 'cita_obra' ||
    (claim.type === 'acusacion_publica' &&
      (claim.accusationSubtype === 'factual' || claim.accusationSubtype === 'contra-datos'))
  if (
    !alreadyHasTenderEvidence &&
    eligibleForEntityMatch &&
    claim.entities.referencedEntity &&
    tenderList.length > 0
  ) {
    // El matcher de este bloque CORRE sobre el corpus de contratos: se anota
    // igual que en el bloque 2. Faltaba, y nueve filas publicadas decían
    // «Verificado» con su única evidencia marcada «sin verificador anotado» —
    // y la puerta retenía como no-fundadas citas genuinamente corroboradas.
    if (localTenders.length > 0) note('tenders')
    if (tedTenders.length > 0) note('tenders-ted')
    // Did the speaker claim the work is COMPLETED? (negation-aware)
    //
    // Y nunca sobre una ACUSACIÓN: `contradicho` es el veredicto más acusatorio
    // que esta máquina sabe emitir, y emitirlo desde el camino que sólo compara
    // títulos es la avería que este fichero ya documenta para el emparejador
    // determinista, entrando por la puerta de al lado. Una acusación cuya única
    // relación con el expediente es que comparten palabras cae por la puerta de
    // abajo —sin-datos, con el documento a la vista— en vez de convertirse en un
    // desmentido automático contra un grupo con nombre.
    const claimsCompleted = claim.type !== 'acusacion_publica' && claimsCompletion(claim.verbatim)
    // El objeto se busca con las palabras QUE DIJO quien habla, no con la
    // paráfrasis del extractor. `referencedEntity` la escribe un modelo, y
    // casaba contra contratos palabras que la cita no trae: el 19-10-2026
    // zrbgic-086-cit-ec50ea —«Si ha hagut un manteniment no ha sigut
    // l'adequat…», una valoración en valenciano— salía `parcial` y enseñada
    // con similitud 1 sobre el contrato de mantenimiento del césped
    // artificial, porque el extractor anotó «contrato/condiciones de
    // mantenimiento del césped artificial». Ni «césped» ni «artificial» ni
    // «mantenimiento» están en la cita. Un parecido con lo que el modelo
    // entendió no es un parecido con lo que se dijo, y no sube un veredicto
    // (CLAUDE.md, regla 4: los automáticos sólo bajan).
    //
    // La entidad sigue sirviendo de FOCO —de un literal largo, qué palabras
    // nombran el objeto—, pero sólo cuenta lo que de ella está en el literal.
    // Sin ninguna, no hay con qué emparejar: la fila cae a `sin-datos`, con
    // `tenders` anotado porque el comparador se lanzó.
    const literal = distintivos(claim.verbatim)
    const entidadEnLiteral = [...distintivos(claim.entities.referencedEntity)]
      .filter((tok) => literal.has(tok))
      .join(' ')
    for (const t of entidadEnLiteral ? tenderList : []) {
      // Mutuo, no contención: el suelo 0,50 de `overlapScore` lo saciaban
      // «contratación», «servicio» y «procedimiento» sobre cuatro campos
      // concatenados, y así una cita sobre la concesión del agua quedó
      // anclada al software de gestión policial. La regla es la misma que
      // `tenderCouldRefute` ya exige para acusar: ≥2 tokens distintivos
      // compartidos y Jaccard ≥ 0,34. El segundo paso LLM sigue detrás para
      // los falsos positivos que sobrevivan.
      // El MENOR de los dos parecidos: con la paráfrasis entera y con lo que de
      // ella está en el literal. Recortar la entidad no puede subir nada, y
      // sólo con la segunda lo hacía: «A B C D» con sólo «A B» en la cita
      // casaba ENTERA contra un título con «A B» y puntuaba 1 donde la
      // paráfrasis daba un Jaccard de 0,3. Medido sobre la base del
      // 19-10-2026: doce `sin-datos` subían a `parcial` así.
      const textSim = Math.min(
        puntuacionObjeto(solapamientoMutuo(claim.entities.referencedEntity, tenderTitle(t))),
        puntuacionObjeto(solapamientoMutuo(entidadEnLiteral, tenderTitle(t))),
      )
      if (textSim >= 0.34) {
        // Contradicho: speaker says "completed" but tender is open/pending.
        // Decided BEFORE the push so the ref carries its own stance rather
        // than the reader having to infer it from the enclosing verdict.
        const refutes = Boolean(
          claimsCompleted && t.status && TENDER_NOT_DONE_STATUSES.has(t.status.toLowerCase()),
        )
        evidence.push({
          kind: 'tender',
          ref: t.permalink ?? '',
          // Sin estado no hay cola: una licitación cuyo contrato gemelo publica
          // el suyo llega sin él (gemelos-de-licitacion.ts), y «desconocido»
          // diría que la base no lo sabe cuando el contrato sí lo dice.
          snippet: t.status ? `${tenderTitle(t)} · estado: ${t.status}` : tenderTitle(t),
          similarity: Math.round(textSim * 100) / 100,
          // Title overlap only — no amount, no semantics. This is the path
          // that matched a queue-management IT contract to a claim about
          // waiting times, so it is `checked` at every similarity value.
          stance: refutes ? 'contradicts' : 'checked',
        })
        // …y por eso mismo el veredicto de abajo la lee con el freno puesto.
        marcarNoFundante()
        if (refutes) {
          return {
            claimId: claim.id,
            verdict: 'contradicho',
            summary:
              `El discurso afirma que la obra «${claim.entities.referencedEntity}» está ` +
              `terminada, pero el contrato en la base municipal aún figura como «${t.status}». ` +
              'Revisión editorial antes de contrastar públicamente.',
            evidence,
            checkedAgainst: checked,
          }
        }
        break // one entity match is enough unless we already returned
      }
    }
  }

  // 4. Accusations — narrow auto-verification window.
  //
  //    · opinativa (character / intent / style) → sin-datos, ALWAYS. No
  //      amount of cross-referencing can settle "they never listen".
  //    · factual (cites a specific verifiable entity) → fall through to the
  //      normal strong/weak verdict logic below, using the evidence
  //      collected by the amount + entity lookups above.
  //    · contra-datos (claim directly contradicts a published record) → if
  //      we found a strong entity match but no amount match that IS the
  //      contradiction, and the branch above already returned. If nothing
  //      was found, we can't confirm the contradiction — fall through.
  //    · subtype missing → treat as opinativa (safe default).
  if (claim.type === 'acusacion_publica') {
    const subtype = claim.accusationSubtype ?? 'opinativa'
    if (subtype === 'opinativa') {
      return {
        claimId: claim.id,
        verdict: 'sin-datos',
        summary:
          'Acusación sobre carácter o estilo de gobierno — no se verifica automáticamente. ' +
          'Revisión editorial manual.',
        evidence,
        checkedAgainst: checked,
      }
    }
    // A una acusación, un parecido de TÍTULO no la funda.
    //
    // Que el título de un contrato comparta palabras con lo que se denuncia no
    // dice nada sobre si la denuncia es cierta: es la vía que emparejó un
    // contrato de gestión de colas con una queja sobre tiempos de espera. Sin
    // esta puerta, el arreglo del camino del importe SUBIÓ una acusación
    // pública del PP —«¿cómo puede ser que ustedes quiten 50.000 euros del plan
    // de refugios climáticos?»— a `verificado` sobre el contrato de obras de
    // los refugios, que no acredita ni el recorte ni la cifra. Un cambio
    // automático no sube una acusación contra un grupo con nombre: ni desde
    // aquí, ni por caerse por otro camino.
    if (evidence.length > 0 && !evidence.some((e) => !noFundante.has(e))) {
      return {
        claimId: claim.id,
        verdict: 'sin-datos',
        summary:
          'El único parecido con la base municipal es el título de un contrato: no acredita lo ' +
          'que la acusación afirma. Se deja el documento a la vista como lo que se miró.',
        evidence,
        checkedAgainst: checked,
      }
    }
    // factual / contra-datos fall through to the strong/weak verdict below
  }

  // Una SUBVENCIÓN es dinero que entra; un CONTRATO es dinero que sale.
  //
  // «resulta que la parte de cultura hemos conseguido una subvención de 39.000
  // euros» se publicó como `parcial` con una sola fila de evidencia: un
  // contrato menor de obras de 39.900 € en la Casa de la Cultura. Son flujos
  // opuestos, y lo único que se parecía era la cifra —0,62 de similitud sobre
  // un número y la palabra «cultura»—. La página promete «cruzada contra los
  // datos abiertos (PLACSP, BDNS, presupuesto)», así que enseñar un gasto bajo
  // una afirmación sobre un ingreso dice que se comprobó lo que no se comprobó:
  // BDNS se miró y no dio nada, que es `sin-datos`, no «parcial».
  //
  // Misma familia que las dos puertas de arriba —el importe que coincide con
  // un objeto que no, y el parecido de título que no funda una acusación—:
  // aquí lo que no cuadra no es el objeto ni el importe, es la DIRECCIÓN del
  // dinero. Y baja, nunca sube: un contrato deja de fundar la subvención, no
  // pasa a refutarla.
  //
  // A diferencia de `noFundante`, ésta no sostiene NI `parcial`: un parecido de
  // título es una pista publicable —el lector ve un contrato y puede juzgar el
  // parecido—, pero un contrato bajo una subvención no es una pista, es la
  // magnitud contraria, y publicarlo como corroboración parcial es la
  // afirmación falsa. Se sigue enseñando la fila: mirado y descartado se dice,
  // no se borra.
  const niParcial = new Set<ClaimEvidence>()
  if (SUBVENCION_RE.test(claim.verbatim)) {
    for (const e of evidence) if (e.kind === 'tender') niParcial.add(e)
  }

  // Un parecido de título sostiene `parcial` —es una pista publicable— pero
  // nunca `verificado`: esa vía no comprueba el importe ni el sentido, así que
  // no puede sostener la palabra más fuerte que este verificador sabe decir.
  //
  // Y lo que funda es un contrato o una subvención que imprime la cifra: las
  // otras filas que no están en `noFundante` —las de promesas— no llegan a 0,8
  // sin haber devuelto antes `promesa-repetida`, y la frase de abajo nombra el
  // registro que funda.
  const decide = (e: ClaimEvidence) => parecidoQueDecide.get(e) ?? e.similarity ?? 0
  const funda = evidence.find(
    (e) => esKindQueFunda(e.kind) && !noFundante.has(e) && !niParcial.has(e) && decide(e) >= 0.8,
  )
  const weak = evidence.some((e) => !niParcial.has(e) && decide(e) >= 0.5)

  if (funda && esKindQueFunda(funda.kind)) {
    return {
      claimId: claim.id,
      verdict: 'verificado',
      summary: resumenVerificado(funda.kind),
      evidence,
      checkedAgainst: checked,
    }
  }
  if (weak) {
    return {
      claimId: claim.id,
      verdict: 'parcial',
      summary: 'Coincidencia parcial: hay datos relacionados pero no idénticos al claim.',
      evidence,
      checkedAgainst: checked,
    }
  }
  // «No lo encontré» y «lo encontré y su importe no es la cifra» no son lo
  // mismo, y hasta el 16-09-2026 salían con la misma frase. El veredicto NO se
  // mueve —los automáticos sólo bajan—: lo que cambia es que el expediente que
  // se miró se enseña, y la frase dice por qué no sostiene la cifra.
  //
  // Sólo si el camino del importe leyó los contratos (`leyoContratos`): sin él,
  // la fila salía sobre una línea de fuentes que no nombra ninguno, y la frase
  // hablaba de una cifra que la cita no trae (claim-verdicts.ts, «El expediente
  // que se parece»).
  //
  // Y sólo el camino del IMPORTE (`importeLeyoContratos`): el de sólo-objeto
  // también anota `tenders`, y una cita sin cifra cuyo objeto no está en el
  // literal no debe volver por aquí con el contrato que casó con la paráfrasis.
  const casi =
    evidence.some((e) => e.kind === 'tender') || !importeLeyoContratos || !leyoContratos(checked)
      ? null
      : mejorCasiPorObjeto(
          claim.entities.referencedEntity,
          tenderList,
          claim.entities.amountEuros ?? undefined,
        )
  if (casi) {
    const importe = tenderAmount(casi.row)
    evidence.push({
      kind: 'tender',
      ref: casi.row.permalink ?? '',
      snippet: `${tenderTitle(casi.row)}${
        importe != null ? ` · ${Math.round(importe).toLocaleString('es-ES')} €` : COLA_SIN_IMPORTE
      }`,
      similarity: Math.round(casi.sim * 100) / 100,
      // Se enseña porque se miró, no porque acredite: el título coincide en
      // parte y la cifra no, que es exactamente lo que el lector necesita saber.
      stance: 'checked',
    })
    marcarNoFundante()
    return {
      claimId: claim.id,
      verdict: 'sin-datos',
      summary: resumenCasi(importe != null),
      evidence,
      checkedAgainst: checked,
    }
  }

  // La frase nombra lo que `checked` apunta, y nada más. Era fija —«No se
  // encontró registro en tenders / BDNS / presupuesto»— se hubiera mirado lo
  // que se hubiera mirado: una promesa cotejada sólo con el tracker, o una
  // afirmación con la que no corrió ningún comparador, decían haber buscado en
  // tres corpus que su propia lista no nombra, y la tarjeta imprime las dos.
  // Con el literal, dice además que el presupuesto no se buscó cuando la cita
  // habla de él (`callaElPresupuesto`).
  return {
    claimId: claim.id,
    verdict: 'sin-datos',
    summary: resumenSinRegistro(checked, undefined, claim.verbatim),
    evidence,
    checkedAgainst: checked,
  }
}

// ─── LLM second-pass: candidate shortlist ──────────────────────────────────
//
// The LLM verifier runs ONLY on claims the deterministic pass marked
// sin-datos. Its goal is to catch matches that the word-overlap matcher
// missed — semantic-but-not-lexical relations like "omisión interventora"
// against a tender labeled "fiscalización adversa". We give the LLM the
// top-K most plausibly-related records (by score, regardless of whether
// they passed the deterministic threshold) and let it reason.
//
// `kind` covers the four open-data sources; ref/snippet match the shape
// the LLM verifier returns. similarity is exposed so the LLM sees how
// confident our shortlist heuristic is.

export interface CandidateShortlist {
  kind: 'tender' | 'bdns' | 'promise'
  ref: string
  snippet: string
  similarity: number
}

/**
 * Las notas que la lista corta pegaba al importe de un candidato, hasta el
 * 06-10-2026. Eran nuestras, no del registro: una cita del motor que sólo copie
 * una no ancla nada (claim-verifier-engine.ts, `dondeAncla`). Ya no se pegan —el
 * snippet de un contrato no depende de la declaración (snippet-de-contrato.ts)—,
 * pero siguen en los snippets que guardan las cachés y las pruebas.
 */
export const NOTAS_DEL_IMPORTE = ['(matches claim)', '(close to claim)'] as const

/**
 * Cuántas convocatorias de BDNS caben, como mucho, en una lista corta léxica: las
 * de más puntuación.
 *
 * Leídas por sus nombres reales, las filas de BDNS emparejan también por las
 * palabras de oficio de una convocatoria —«acuerdo», «junta de gobierno local»,
 * «ejercicio 2025»—. Medido el 06-10-2026 sobre las 7.564 declaraciones, sin
 * tope: 145 (1,9 %) perdían algún contrato o promesa de su lista de 8, y en 41
 * las ocho plazas eran convocatorias. Con dos, las que pierden algo son 90
 * (1,2 %) y ninguna pierde más de dos (tests/claim-verifier-bdns-lista-corta.test.ts).
 * En el modo híbrido se topa la mitad léxica, que es de donde vienen las nuevas:
 * lo que traiga la semántica llega como antes.
 */
export const TOPE_BDNS_EN_LISTA = 2

/**
 * Build the top-K candidate list for an LLM verifier pass. Same scoring
 * mechanics the deterministic verifier uses internally, but we keep all
 * candidates above similarity ≥0.20 (vs the 0.65 deterministic threshold)
 * so semantic-but-not-lexical near-misses surface to the LLM.
 *
 * Returned list is sorted by similarity descending and capped at topK, with
 * no more than TOPE_BDNS_EN_LISTA grants in it.
 */
export function shortlistCandidates(inputs: VerifierInputs, topK = 8): CandidateShortlist[] {
  const claim = inputs.claim
  const out: CandidateShortlist[] = []

  // Tenders
  for (const t of readTenders(inputs.tenders)) {
    const title = tenderTitle(t)
    if (!title) continue
    const textSim = overlapScore(claim.verbatim + ' ' + claim.context, title)
    if (textSim < 0.2) continue
    out.push({
      kind: 'tender',
      ref: t.permalink ?? `tender:${title.slice(0, 40)}`,
      // El mismo snippet que el corpus semántico: un registro llega al modelo de
      // una sola manera, traiga quien lo traiga. Sin notas sobre la cifra de la
      // declaración: el modelo la tiene en su bloque y compara él, con todos los
      // importes del registro delante (snippet-de-contrato.ts).
      snippet: snippetDeContrato(t),
      similarity: Math.round(textSim * 100) / 100,
    })
  }

  // BDNS subsidies. Se leía `titulo`, `url`, `convocatoriaId` y `organo`, que no
  // trae ninguna fila de bdns.json: la mitad léxica no proponía una sola
  // convocatoria (tests/claim-verifier-bdns-lista-corta.test.ts). Los lectores
  // son los del tramo determinista, y el snippet el del corpus semántico
  // (snippet-de-bdns.ts): una convocatoria llega al modelo de una sola manera.
  for (const b of readBdns(inputs.bdns)) {
    const text = bdnsText(b)
    if (!text) continue
    const sim = overlapScore(claim.verbatim + ' ' + claim.context, text)
    if (sim < 0.2) continue
    out.push({
      kind: 'bdns',
      ref: bdnsRef(b),
      snippet: snippetDeBdns(b),
      similarity: Math.round(sim * 100) / 100,
    })
  }

  // Promises (only relevant for promesa-type claims; skip otherwise to
  // avoid spurious shortlisting).
  if (claim.type === 'promesa') {
    for (const p of readPromises(inputs.promises)) {
      if (!p?.quote || !p.id) continue
      if (p.party && claim.speakerGroup && p.party !== claim.speakerGroup) continue
      const sim = overlapScore(p.quote, claim.verbatim)
      if (sim < 0.2) continue
      out.push({
        kind: 'promise',
        ref: p.source?.url ?? `promise:${p.id}`,
        snippet:
          `${p.party ?? ''} «${p.quote.slice(0, 140)}» · ${p.madeAt ?? ''}${p.status ? ` · status=${p.status}` : ''}`.slice(
            0,
            230,
          ),
        similarity: Math.round(sim * 100) / 100,
      })
    }
  }

  // Sort by similarity desc, take top K — con TOPE_BDNS_EN_LISTA convocatorias
  // como mucho, las de más puntuación; sus plazas pasan a lo siguiente.
  out.sort((a, b) => b.similarity - a.similarity)
  let convocatorias = 0
  return out
    .filter((c) => c.kind !== 'bdns' || ++convocatorias <= TOPE_BDNS_EN_LISTA)
    .slice(0, topK)
}

// ─── Backend-aware dispatcher ───────────────────────────────────────────────
//
// The LLM verifier reads `getShortlist(inputs, topK)` instead of the sync
// `shortlistCandidates()`. The dispatcher honours the `VERIFIER_SHORTLIST`
// env var so a single switch reroutes the verifier to a semantic backend
// without touching the verifier itself. Defaults to hybrid (lexical ∪
// semantic, deduped by kind + ref + snippet) — falls back to lexical with a stderr warning
// when the embed cache or OPENAI_API_KEY isn't available, so the upgrade
// is opportunistic and never blocks a verify run.

export type ShortlistMode = 'lexical' | 'semantic' | 'hybrid'

export interface ShortlistDispatcherOptions {
  /** Override env. Defaults to `process.env.VERIFIER_SHORTLIST`. */
  mode?: ShortlistMode
  /**
   * Path to the JSONL embedding cache. Defaults to
   * `.embed-cache/verifier-corpus.jsonl`. Ignored in `lexical` mode.
   */
  corpusPath?: string
  /**
   * A preloaded corpus. When provided, getShortlist skips the per-call
   * loadCorpus disk read+parse (audit B1) — the runner loads it once and
   * passes it in. Takes precedence over `corpusPath`.
   */
  corpus?: import('./semantic-shortlist').Corpus
}

/**
 * Async dispatcher used by the LLM verifier. Falls back to lexical
 * gracefully if the semantic backend is selected but its cache or API
 * key is unavailable — never crashes the verifier.
 */
export async function getShortlist(
  inputs: VerifierInputs,
  topK = 8,
  opts: ShortlistDispatcherOptions = {},
): Promise<CandidateShortlist[]> {
  const mode = (opts.mode ?? (process.env.VERIFIER_SHORTLIST as ShortlistMode) ?? 'hybrid') as
    ShortlistMode | string
  if (mode === 'lexical' || (mode !== 'semantic' && mode !== 'hybrid')) {
    return shortlistCandidates(inputs, topK)
  }

  // Lazy-load the semantic helpers so the lexical-only path doesn't pay
  // the import cost (and doesn't require fetch/openai env at all).
  let semanticModule: typeof import('./semantic-shortlist')
  let embedModule: typeof import('./embed-client')
  let cacheModule: typeof import('./cache-de-consultas')
  try {
    semanticModule = await import('./semantic-shortlist')
    embedModule = await import('./embed-client')
    cacheModule = await import('./cache-de-consultas')
  } catch (err) {
    process.stderr.write(
      `[verifier] semantic mode unavailable (${(err as Error).message}); using lexical\n`,
    )
    return shortlistCandidates(inputs, topK)
  }

  let corpus: import('./semantic-shortlist').Corpus
  if (opts.corpus) {
    corpus = opts.corpus // preloaded — skip the per-call disk read+parse (B1)
  } else {
    const corpusPath = opts.corpusPath ?? '.embed-cache/verifier-corpus.jsonl'
    try {
      corpus = semanticModule.loadCorpus(corpusPath)
    } catch (err) {
      process.stderr.write(
        `[verifier] semantic corpus missing (${(err as Error).message}); using lexical\n`,
      )
      return shortlistCandidates(inputs, topK)
    }
  }

  // Embed backend auto-detect: prefer EMBED_BACKEND if set, else whichever
  // key is present. Ollama requires no key (local server). Falls back to
  // lexical with a stderr warning when the chosen backend isn't usable —
  // never crashes the verifier.
  const embedBackend =
    (process.env.EMBED_BACKEND as 'openai' | 'gemini' | 'ollama' | undefined) ??
    (process.env.OPENAI_API_KEY ? 'openai' : process.env.GEMINI_API_KEY ? 'gemini' : null)
  const usable =
    embedBackend === 'ollama'
      ? true // reachability is checked at call time; on failure, embedTexts
      : // throws and we'd land in the catch below
        embedBackend === 'gemini'
        ? Boolean(process.env.GEMINI_API_KEY)
        : embedBackend === 'openai'
          ? Boolean(process.env.OPENAI_API_KEY)
          : false
  if (!embedBackend || !usable) {
    process.stderr.write(
      `[verifier] no embed key/backend (set OPENAI_API_KEY, GEMINI_API_KEY, or EMBED_BACKEND=ollama); semantic disabled, using lexical\n`,
    )
    return shortlistCandidates(inputs, topK)
  }

  // Pin the query backend to whatever BUILT this corpus, per its `.model`
  // sidecar. `EMBED_BACKEND` is ambient and has been wrong here: the corpus was
  // gemini/768 while an OPENAI_API_KEY in the env resolved to openai/1536, so
  // every cosine returned 0, every candidate fell under the floor, and the run
  // reported "no candidates" — identical to an empty corpus. The sidecar is the
  // only thing that knows the truth, and nothing read it. Fall back to ambient
  // resolution only when there is no sidecar.
  const { parseCorpusSidecar } = await import('./retrieval-health')
  const side = corpus.model ? parseCorpusSidecar(corpus.model) : {}
  const embedDirecto: import('./semantic-shortlist').EmbedFn = async (text) => {
    const opts: Record<string, unknown> = {}
    if (side.backend === 'openai' || side.backend === 'gemini' || side.backend === 'ollama')
      opts.backend = side.backend
    if (side.model) opts.model = side.model
    if (side.dim) opts.dim = side.dim
    const [v] = await embedModule.embedTexts([text], opts)
    return v
  }
  // El vector de consulta, guardado junto al corpus (cache-de-consultas.ts): uno
  // nuevo en cada pasada no sale idéntico, mueve la similitud redondeada que lee
  // el modelo, y con ella la huella del shortlist que va en la clave del motor.
  // Sin sidecar no hay a quién atribuir el vector, y no se guarda.
  const embedFn =
    corpus.dirDeConsultas && corpus.model
      ? cacheModule.conCacheDeConsultas(embedDirecto, {
          dir: corpus.dirDeConsultas,
          embedder: corpus.model,
          dim: side.dim,
        })
      : embedDirecto

  let semantic: CandidateShortlist[]
  try {
    semantic = await semanticModule.semanticShortlist(inputs.claim, corpus, embedFn, {
      topK: mode === 'hybrid' ? topK * 2 : topK,
    })
  } catch (err) {
    process.stderr.write(
      `[verifier] semantic shortlist failed (${(err as Error).message}); using lexical\n`,
    )
    return shortlistCandidates(inputs, topK)
  }

  if (mode === 'semantic') return semantic.slice(0, topK)

  // Hybrid: union with lexical, dedup by kind + ref + snippet (two lots of one
  // expediente share a ref), take top K by similarity.
  const lexical = shortlistCandidates(inputs, topK * 2)
  return semanticModule.mergeShortlists([semantic, lexical], topK)
}

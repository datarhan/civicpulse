/**
 * Pleno voting-records schema.
 *
 * This is a HUMAN-CURATED dataset (same editorial contract as promises.json,
 * quejas-responses.json, and sindic.json). Voting records are legally sensitive
 * — misattributing a vote to a concejal can be defamatory — so the parser
 * validates every field. The inference engine never writes here; only the
 * `npm run pleno-vote` CLI (which runs this validator before any write) or an
 * approved pull request can mutate public/data/pleno-votes.json.
 *
 * Sources, plural — and that is the point. A record asserts an OUTCOME and a
 * per-bloc BREAKDOWN, and in practice they come from different documents: the
 * council's session portal publishes the orden del día and the result, the
 * acta publishes both, and the session transcript carries the call to vote,
 * group by group. Each half cites its own source in `provenance`; see the block
 * above `VOTE_SOURCE_KINDS` for what went wrong when they shared one. The acuerdo
 * title is quoted verbatim from the orden del día either way.
 *
 * Party bloc identifiers mirror src/hooks/useOfficials.js PARTY_COLORS. Any
 * new party must be added there first so the UI can render it.
 */

import { CAMPOS_PROHIBIDOS } from './competencias'
import type { BlocSeats } from './corporation-seats'
import { rechazoDeFirma } from './firma-de-persona'
import { esDocumentoDeSesionRegmeet } from './regmeet-documentos'

/**
 * Group codes that NAME a real municipal group. This is the only set a
 * `speakerGroup` may take — «who said this» is an attribution, so a
 * placeholder there is a claim about a person.
 *
 * `Otro` is deliberately absent. It never meant "another party"; it was the
 * extractor's "cannot tell". Riba-roja's corporación is PSOE 11 · PP 7 · VOX 1
 * · Compromís 1 · EU-Podem 1, so a reader of the published JSON who takes
 * `Otro` for "the party that is not one of the four" identifies one specific
 * councillor by elimination. `null` already means "not determined" and already
 * renders as «Grupo no identificado» (src/lib/party-label.js `blocLabel`), so
 * the sentinel had no job left. See docs/DATA_INTEGRITY.md, «un centinela
 * nunca es un valor».
 *
 * Mirrored by `REAL_BLOCS` in src/lib/party-label.js for the JS/UI layer; a
 * test asserts the two lists cannot drift apart.
 */
export const SPEAKER_GROUPS = ['PSOE', 'PP', 'VOX', 'Compromís', 'Ciudadanos', 'EU-Podem'] as const

/** A group that can be named as the author of a statement. */
export type SpeakerGroup = (typeof SPEAKER_GROUPS)[number]

/**
 * A voting bloc. Identical to `SpeakerGroup`: `Otro` was retired here too.
 *
 * It survived one migration longer on the argument that `votes[].bloc` answers
 * a different question — which group cast this vote — in a curated file whose
 * schema had no null. That argument does not hold. The 12 rows carrying it all
 * had `seats: 1`, and the corporación has exactly one councillor outside
 * PSOE/PP/VOX/Compromís, so `Otro` named him by elimination in the one place
 * the site states how a group *voted*. Worse, `Otro` there was not read off an
 * acta at all: the extractor was handed the seat table from officials.json,
 * which then still labelled that seat `Otro`
 * (`seats=PSOE:11,PP:7,VOX:1,Otro:1,Compromís:1` in scripts/logs/vote-backfill.log),
 * so the sentinel was copied in, not observed.
 *
 * A vote by a member the source does not name is now `bloc: null` — rendered
 * «Grupo no identificado» by src/lib/party-label.js `blocLabel`. Naming the
 * group instead requires the acta to name it *for that vote*, entered by a
 * curator through `npm run pleno-vote`. See docs/DATA_INTEGRITY.md, «un
 * centinela nunca es un valor».
 */
export type VoteBloc = SpeakerGroup

export type VoteDirection = 'a_favor' | 'en_contra' | 'abstencion' | 'ausente'

export type VoteOutcome = 'aprobado' | 'rechazado' | 'retirado' | 'aplazado'

// ── provenance: one citation per claim, not one per row ──────────────────────
//
// A vote record asserts TWO facts of different provenance:
//
//   · the outcome    — «el punto se aprobó»
//   · the breakdown  — «PSOE a favor, PP en contra, …»
//
// Until 2026-08-05 every published row carried a single `sourceUrl`, and for
// all 17 of them it pointed at regmeet. regmeet publishes the orden del día
// and the outcome; it publishes NO per-bloc breakdown at all. The tallies came
// off an uncited Whisper transcript of the session. So each row attributed two
// claims to one citation that supports one of them — and `check:citations`
// could never catch it, because the URL resolves perfectly. It just does not
// contain half of what was attributed to it.
//
// The fix is structural rather than editorial: a source is declared per claim,
// and the schema knows which claims each kind of source is capable of carrying.
// A breakdown attributed to regmeet is now refused at write time, by the same
// validator every CLI runs before it writes.

/**
 * What each kind of source ACTUALLY publishes, what it is made FROM, and what
 * the page must say when a claim cited to it has not been cotejado.
 *
 * This table is the single definition of «can this citation carry this claim».
 * `BREAKDOWN_SOURCE_KINDS` / `OUTCOME_SOURCE_KINDS` are DERIVED from it and
 * exported, so a checker or a test can never hand-copy a list that has since
 * drifted — the trap in docs/DATA_INTEGRITY.md rule 1, which cost this repo
 * €53.5M of published contracting.
 *
 * `publishesBreakdown: false` on `regmeet` is the whole point of this file's
 * 2026-08-05 migration; it is a fact about the upstream portal, not a policy
 * knob. Loosening it re-permits exactly the defect the split exists to remove.
 *
 * The two later columns:
 *
 * `derivedFrom` — the artefact this one is MECHANICALLY produced from, or null
 * for a source that is a record in its own right. Only one edge exists today
 * (`transcripcion` ← `video`: Whisper reads the recording), and it is the whole
 * basis of `isIndependentVerificationSource` below. It records production, not
 * authority: an acta and a video are both accounts of the same session, but
 * neither is generated from the other.
 *
 * `unverifiedNote` — the clause a surface shows beside a claim cited to this
 * kind while `verification !== 'verificado'`, or null when no caveat is
 * warranted. It is null for `acta` and `regmeet` because for those the cited
 * document *states* the claim in the council's own words: an acta is the
 * authoritative minute, and regmeet is the council's session portal publishing
 * the orden del día and the result. There is nothing above them to cotejar
 * against, so a caveat there would be noise that trains readers to ignore the
 * one place it means something. It is non-null for `transcripcion` and `video`
 * because those carry the claim only through a reading — a machine's, or a
 * human's ear — and a reading can be wrong. Three of the first nineteen
 * breakdowns taken from the transcript were.
 *
 * Living in this table, not in the JSX, is deliberate: until 2026-08-09 the
 * component applied one hard-coded string — «sin cotejar con el acta» — to both
 * provenance rows, so a regmeet-sourced OUTCOME was published under a caveat
 * about a document it never needed. One test, two rows, one of them false.
 */
export const VOTE_SOURCE_KINDS = {
  /** The published minutes. The authoritative record of both halves. */
  acta: {
    label: 'Acta oficial',
    publishesOutcome: true,
    publishesBreakdown: true,
    derivedFrom: null,
    unverifiedNote: null,
  },
  /** The council's session portal. Item + outcome only — never a tally.
   *  Los PDF firmados de su pestaña «Documentos» NO son esta clase: son actas
   *  (`esDocumentoDeSesionRegmeet`, en `voteSourceKindForUrl`). */
  regmeet: {
    label: 'Portal de sesiones (regmeet)',
    publishesOutcome: true,
    publishesBreakdown: false,
    derivedFrom: null,
    unverifiedNote: null,
  },
  /** Whisper transcript of the session audio, published under
   *  /data/pleno-transcripts/. Carries the call to vote, group by group, so it
   *  CAN support a breakdown — but it is machine-written, and three of the first
   *  nineteen breakdowns taken from it were wrong. Hence `verification`. */
  transcripcion: {
    label: 'Transcripción automática de la sesión',
    publishesOutcome: true,
    publishesBreakdown: true,
    derivedFrom: 'video',
    unverifiedNote: 'transcripción automática, sin cotejar con otra fuente',
  },
  /** The session video. The transcript's own upstream. */
  video: {
    label: 'Vídeo de la sesión',
    publishesOutcome: true,
    publishesBreakdown: true,
    derivedFrom: null,
    unverifiedNote: 'leído del vídeo, sin cotejar con otra fuente',
  },
} as const satisfies Record<
  string,
  {
    label: string
    publishesOutcome: boolean
    publishesBreakdown: boolean
    /** Typed `string | null` rather than `VoteSourceKind | null` because that
     *  type is derived from this very object. `voteSourceDerivedFrom` narrows
     *  it, and `assertDerivationGraphIsSane` proves every edge resolves. */
    derivedFrom: string | null
    unverifiedNote: string | null
  }
>

export type VoteSourceKind = keyof typeof VOTE_SOURCE_KINDS

export const VOTE_SOURCE_KIND_IDS = Object.keys(VOTE_SOURCE_KINDS) as VoteSourceKind[]

/** Kinds that can support «how each group voted». Derived, never restated. */
export const BREAKDOWN_SOURCE_KINDS: readonly VoteSourceKind[] = VOTE_SOURCE_KIND_IDS.filter(
  (k) => VOTE_SOURCE_KINDS[k].publishesBreakdown,
)

/** Kinds that can support «how the motion resolved». Derived, never restated. */
export const OUTCOME_SOURCE_KINDS: readonly VoteSourceKind[] = VOTE_SOURCE_KIND_IDS.filter(
  (k) => VOTE_SOURCE_KINDS[k].publishesOutcome,
)

/**
 * Las clases en que habla el Ayuntamiento —el acta y su portal—, y no una lectura
 * nuestra del audio o del vídeo. Sólo ellas corrigen un resultado publicado.
 */
export const OFFICIAL_OUTCOME_KINDS: readonly VoteSourceKind[] = OUTCOME_SOURCE_KINDS.filter(
  (k) => VOTE_SOURCE_KINDS[k].unverifiedNote === null,
)

/** The artefact `kind` is mechanically produced from, or null. Narrowing
 *  accessor for the `string | null` the capability table has to declare. */
export function voteSourceDerivedFrom(kind: VoteSourceKind): VoteSourceKind | null {
  return (VOTE_SOURCE_KINDS[kind].derivedFrom as VoteSourceKind | null) ?? null
}

/**
 * Is `verifier` a source that can genuinely COTEJAR a claim cited to `cited`?
 *
 * This is the rule that gives «verificado» a meaning. Until 2026-08-09 there
 * was none: `verificado` needed only a ≥20-char quote and a signature, so a
 * curator could mark a tally verified by quoting the very Whisper transcript
 * the tally was read off — and every surface would then say the claim had been
 * cotejado. Self-verification passing a verification gate is not a loose gate,
 * it is a gate measuring nothing.
 *
 * Two disqualifiers, and the reasoning for each:
 *
 * 1. **Same kind is never independent, whatever the URL.** The kind IS the way
 *    of knowing. Two transcripts of one session are two runs of the same ASR
 *    over the same audio: a second run agreeing proves Whisper is
 *    deterministic, not that the tally is right. Two actas of the same session
 *    are the same secretario's account, one copied from the other. So the
 *    same-kind-different-URL case — the one that looks like a second opinion —
 *    is refused: it shares the failure mode it claims to rule out.
 *
 * 2. **A source made FROM the cited one cannot check it.** Everything a
 *    derivative knows, it got from its upstream, plus whatever its own
 *    production step got wrong. `transcripcion` derives from `video`, so a
 *    transcript can never verify a video-read tally.
 *
 * The edge that has to be decided explicitly, because it is the one a curator
 * will actually hit: **video verifying a transcript-derived tally is ACCEPTED.**
 * The two do come from one session recording, so they are not independent
 * *observations* of the vote — the acta is, and the acta remains the better
 * check. But independence here is asked of the ERROR the verification exists to
 * catch, and that error is the transcription step: Whisper mishearing «tretze»
 * as «tres», dropping a bloc, or hallucinating a stretch outright. The video is
 * upstream of that step, and a human watching the vote is a different
 * reader, not a second machine. Rejecting it would make the acta the only
 * admissible check. When this was decided (2026-08) the acta was believed
 * unfetchable; since 2026-10-13 the signed actas are indexed from regmeet
 * (`scripts/scrape-pleno-actas.ts`, `npm run check:votos-acta`), so the acta
 * is the check to prefer — but the video remains a legitimate independent
 * reader of the transcript, and the edge stays. What it does NOT license is quietly calling that «cotejado con
 * el acta»: the surfaces name the document actually consulted, from
 * `verifiedAgainst.kind`.
 *
 * The graph has one edge, so no two kinds are siblings under a shared upstream.
 * If one is ever added, `assertDerivationGraphIsSane` fails and forces that
 * case to be decided here rather than inherited by accident.
 */
export function isIndependentVerificationSource(
  verifier: VoteSourceKind,
  cited: VoteSourceKind,
): boolean {
  if (verifier === cited) return false
  // Walk the verifier's ancestry: if `cited` is anywhere in it, the verifier is
  // downstream of what it claims to check.
  let up = voteSourceDerivedFrom(verifier)
  const seen = new Set<VoteSourceKind>([verifier])
  while (up != null && !seen.has(up)) {
    if (up === cited) return false
    seen.add(up)
    up = voteSourceDerivedFrom(up)
  }
  return true
}

/**
 * Con qué se coteja una mitad citada a `citada`: el resultado, con lo que publica el
 * Ayuntamiento; el desglose, con el acta o el vídeo, y no con lo que una máquina sacó
 * de otro. Nunca con otro documento de la misma clase.
 */
export function quienCoteja(
  mitad: 'outcome' | 'breakdown',
  citada: VoteSourceKind,
): VoteSourceKind[] {
  const valen =
    mitad === 'outcome'
      ? OFFICIAL_OUTCOME_KINDS
      : BREAKDOWN_SOURCE_KINDS.filter((k) => voteSourceDerivedFrom(k) === null)
  return valen.filter((k) => isIndependentVerificationSource(k, citada))
}

/**
 * Proves the `derivedFrom` column is a well-formed graph, and that the one
 * assumption `isIndependentVerificationSource` makes about its SHAPE still
 * holds. Called from the tests; throwing here beats a rule that silently starts
 * approving pairs nobody weighed.
 */
export function assertDerivationGraphIsSane(): void {
  const roots = new Map<VoteSourceKind, VoteSourceKind>()
  for (const kind of VOTE_SOURCE_KIND_IDS) {
    const seen = new Set<VoteSourceKind>([kind])
    let up = voteSourceDerivedFrom(kind)
    let root = kind
    while (up != null) {
      must(
        VOTE_SOURCE_KIND_IDS.includes(up),
        `VOTE_SOURCE_KINDS.${kind}.derivedFrom = "${up}", which is not a source kind`,
      )
      must(!seen.has(up), `derivedFrom cycle through ${kind} → ${up}`)
      seen.add(up)
      root = up
      up = voteSourceDerivedFrom(up)
    }
    if (root !== kind) {
      const sibling = [...roots.entries()].find(([, r]) => r === root)
      // Siblings share every error their common upstream made, so neither can
      // check the other — but the current table has none, and the walk above
      // only rules out ANCESTORS. Rather than write a rule for a case that does
      // not exist, refuse to let one appear unnoticed.
      must(
        sibling == null,
        `${kind} and ${sibling?.[0]} are both derived from ${root}. Two derivatives of one ` +
          `upstream are not independent of each other, and isIndependentVerificationSource ` +
          `only rules out ancestors — decide that case there before adding this edge`,
      )
      roots.set(kind, root)
    }
  }
}

/**
 * Has this claim been cotejado against a source that could actually contradict
 * it? The ONE predicate every surface and checker asks — the validator refuses
 * to write a ref that would answer this differently from how it reads, so a
 * consumer never has to re-derive the rule and never gets to soften it.
 */
export function isIndependentlyVerified(
  ref: {
    kind?: unknown
    verification?: unknown
    verifiedAgainst?: { kind?: unknown } | null
  } | null,
): boolean {
  if (ref == null || ref.verification !== 'verificado') return false
  const against = ref.verifiedAgainst?.kind
  if (typeof against !== 'string' || !VOTE_SOURCE_KIND_IDS.includes(against as VoteSourceKind))
    return false
  if (typeof ref.kind !== 'string' || !VOTE_SOURCE_KIND_IDS.includes(ref.kind as VoteSourceKind))
    return false
  return isIndependentVerificationSource(against as VoteSourceKind, ref.kind as VoteSourceKind)
}

/**
 * ¿Lleva esta cita la salvedad «sin cotejar»? La ÚNICA pregunta que se hacen la
 * ficha del voto (`VoteProvenance`), el recuento de /datos y el aviso de
 * check:relations, para que las tres respondan sobre el mismo conjunto.
 *
 * Sí ⇔ su clase tiene `unverifiedNote` no nula en `VOTE_SOURCE_KINDS` Y nadie
 * la ha cotejado contra una fuente independiente. Sale de la tabla, no de una
 * lista: hasta el 13-10-2026 /datos preguntaba sólo `isIndependentlyVerified`,
 * así que un desglose corregido con `corregir-voto` —citado al acta,
 * `sin-verificar`— se contaba «sin cotejar» mientras la ficha, con razón, no le
 * ponía salvedad: el acta no tiene nada encima con que cotejarla. Una clase
 * desconocida no lleva salvedad aquí porque ya es un error en
 * `votes-breakdown-source`, y contarla dos veces sería ruido.
 */
export function breakdownNeedsCaveat(
  ref:
    | {
        kind?: unknown
        verification?: unknown
        verifiedAgainst?: { kind?: unknown } | null
      }
    | null
    | undefined,
): boolean {
  if (ref == null) return false
  if (typeof ref.kind !== 'string' || !VOTE_SOURCE_KIND_IDS.includes(ref.kind as VoteSourceKind))
    return false
  if (VOTE_SOURCE_KINDS[ref.kind as VoteSourceKind].unverifiedNote == null) return false
  return !isIndependentlyVerified(ref)
}

/**
 * Has a human cotejado THIS claim against an INDEPENDENT source?
 *
 * Deliberately two values, not a confidence score. «sin-verificar» is the
 * honest state of all 16 published breakdowns and all 17 outcomes: the
 * transcript is now cited, and no second document has been read against it.
 * Recording that is the point — a migration that relabelled 16 unverified rows
 * as verified would have been worse than the single-citation defect it
 * replaced.
 *
 * Note what «sin-verificar» does and does not accuse anyone of. Until
 * 2026-10-13 the acta that would settle a breakdown was believed unreachable —
 * only ribarroja.es had been measured (`scripts/fetch-pleno-actas.ts`). The
 * signed actas are on regmeet, in each session's «Documentos» tab:
 * `scripts/scrape-pleno-actas.ts` indexes them into pleno-actas.json,
 * `npm run check:votos-acta` coteja each published tally against its acta, and
 * `npm run corregir-voto` replaces a wrong one with a signed record. A
 * transcript-cited breakdown still `sin-verificar` is therefore work pending
 * on a reachable source, and messages about it should point at those commands.
 * A breakdown cited to the acta itself carries no caveat at all
 * (`breakdownNeedsCaveat`).
 */
export const VOTE_VERIFICATIONS = ['verificado', 'sin-verificar'] as const
export type VoteVerification = (typeof VOTE_VERIFICATIONS)[number]

/** Minimum length of the verbatim clause a `verificado` ref must carry.
 *  Same bar as `dueBySource` — a verdict without the words that support it is
 *  an assertion, not evidence. */
export const VERIFIED_QUOTE_MIN = 20

/**
 * One citation, for one claim.
 *
 * `url` accepts a site-absolute path as well as an http(s) URL, because the
 * transcript a breakdown comes from is an artefact this site publishes itself
 * (`/data/pleno-transcripts/<plenoId>.txt` — the same path
 * src/pages/PlenoDetalle.jsx already fetches). That makes the breakdown
 * citation resolvable and, unlike an upstream URL, checkable offline: see the
 * `votes-breakdown-source` check in src/scraper/relations-check.ts, which
 * refuses a site-relative ref whose file is not in the build.
 */
export interface VoteCitation {
  kind: VoteSourceKind
  /** http(s) URL, or a site-absolute path (`/data/…`) for our own artefacts. */
  url: string
  publisher: string
  /** ISO date (YYYY-MM-DD) the source was consulted. */
  retrievedAt: string
  /** Where inside the source: «punto 6», «[3412.5 → 3418.0]», a page number.
   *  Optional, and absent on every row migrated on 2026-08-05 — locating each
   *  tally in a two-hour transcript is work nobody has done, and inventing a
   *  timestamp would be the fabricated verification this split exists to
   *  prevent. */
  locator?: string
}

export interface VoteSourceRef extends VoteCitation {
  verification: VoteVerification
  /** Verbatim clause supporting the claim, READ OFF `verifiedAgainst` — not off
   *  the source being checked. Required when `verificado`. */
  quote?: string
  /** Curator signature. Required when `verificado` — never a script name. */
  verifiedBy?: string
  /**
   * The document the claim was cotejado AGAINST. Required when `verificado`,
   * and refused otherwise.
   *
   * This field is what makes «verificado» mean something. Before it existed the
   * flag needed only a quote and a name, neither of which said WHERE the quote
   * came from — so quoting the same Whisper transcript the tally was read off
   * passed the gate, and every surface then told the reader the claim had been
   * cotejado. `isIndependentVerificationSource` decides which pairs count; the
   * surfaces name this document rather than assuming it is the acta.
   */
  verifiedAgainst?: VoteCitation
}

/** Publisher string for the session transcripts this site generates. */
export const TRANSCRIPT_SOURCE_PUBLISHER =
  'CivicPulse — transcripción automática (Whisper) de la sesión'

/** Where a session transcript is published. One definition, shared by the
 *  migration, the promote CLI and the checker. */
export function transcriptRefUrl(plenoId: string): string {
  return `/data/pleno-transcripts/${plenoId}.txt`
}

/**
 * Which kind of source a URL is — or null when it is not one we recognise.
 *
 * Deliberately never guesses. Naming the wrong kind is exactly how a per-bloc
 * breakdown ends up attributed to a portal that publishes none, so an
 * unrecognised host returns null and every caller refuses rather than
 * defaulting.
 */
export function voteSourceKindForUrl(url: string): VoteSourceKind | null {
  if (url.startsWith('/data/pleno-transcripts/')) return 'transcripcion'
  let host: string
  try {
    host = new URL(url).host
  } catch {
    return null
  }
  // El acta firmada que regmeet aloja en la pestaña «Documentos» es un acta,
  // no el portal: publica el desglose por grupos. Sin esto, citarla para un
  // desglose se rechazaba por venir de un portal que no lo publica.
  if (esDocumentoDeSesionRegmeet(url)) return 'acta'
  if (host === 'regmeet.com') return 'regmeet'
  if (host === 'ribarroja.es' || host.endsWith('.ribarroja.es')) return 'acta'
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'video'
  return null
}

/**
 * The two halves of a vote record, each with its own source.
 *
 * `breakdown` is null exactly when no per-bloc tally is published (either the
 * row never had one, or a curator withdrew it). A citation left behind for a
 * tally that is gone would be a claim about nothing.
 */
export interface VoteProvenance {
  outcome: VoteSourceRef
  breakdown: VoteSourceRef | null
}

/**
 * La procedencia de un voto leído entero en UN documento: el mismo para el
 * resultado y para el desglose, y sin cotejar. O por qué ese documento no la da:
 * no se reconoce qué clase de fuente es, o no publica quién votó qué.
 *
 * La usan la forma corta de `npm run pleno-vote` y el formulario de GitHub. Quien
 * tiene el resultado de un documento y el desglose de otro usa `--file`.
 */
export function procedenciaDeUnDocumento(doc: {
  url: string
  conDesglose: boolean
  /** El día en que se consultó, AAAA-MM-DD. */
  retrievedAt: string
}): { provenance: VoteProvenance } | { rechazo: 'clase-desconocida' | 'sin-desglose' } {
  const kind = voteSourceKindForUrl(doc.url)
  if (kind == null) return { rechazo: 'clase-desconocida' }
  if (doc.conDesglose && !BREAKDOWN_SOURCE_KINDS.includes(kind)) return { rechazo: 'sin-desglose' }
  const ref: VoteSourceRef = {
    kind,
    url: doc.url,
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: doc.retrievedAt,
    verification: 'sin-verificar',
  }
  return { provenance: { outcome: ref, breakdown: doc.conDesglose ? ref : null } }
}

/** Per-bloc vote tuple. Every bloc that existed on the date of the session
 *  must appear exactly once (no duplicates, no gaps) — enforced at validate().
 *
 *  `bloc: null` means the source records the vote but does not say which group
 *  cast it. It is a gap, not a group: never a placeholder for a group the
 *  reader could name by elimination. At most one null tuple per vote — two
 *  unattributed tuples cannot be told apart, and the dedupe check treats them
 *  as duplicates. */
export interface VoteByBloc {
  bloc: VoteBloc | null
  direction: VoteDirection
  /** Optional: the seat count the bloc held on the date of this session.
   *  Used for UI display; not required for validation. */
  seats?: number
}

/**
 * The stamp a vote carries once its per-bloc breakdown has been WITHDRAWN but
 * the item and its outcome remain published.
 *
 * Present ⟺ `votes` is empty. The two halves are enforced against each other
 * in both directions (see `validateVote`): an empty breakdown with no stamp is
 * an unexplained hole, and a stamp next to a published tally is a claim that
 * contradicts itself.
 */
export interface VoteBreakdownRetractionStamp {
  /** Why the tally was withdrawn. ≥20 chars — this is a public correction. */
  reason: string
  /** Curator signature. Never a script name. */
  editor: string
  /** ISO timestamp of the withdrawal. */
  retractedAt: string
}

export interface PlenoVote {
  /** Stable id. Format: <plenoId>-<itemNumber>, e.g. "k4olcs-03". */
  id: string
  /** References plenos.json `items[].id`. */
  plenoId: string
  /** ISO session date (YYYY-MM-DD). Must match plenos.json. */
  plenoDate: string
  /** Orden del día item number. Matches plenos-agendas.json. */
  itemNumber: number
  /** Exact acuerdo title, verbatim from the acta. Required ≥20 chars. */
  title: string
  /** High-level tally: how the motion resolved. */
  outcome: VoteOutcome
  /**
   * Per-bloc breakdown. Sum of a_favor/en_contra/abstencion determines outcome.
   *
   * Empty ONLY when `votesRetracted` is set — a curator withdrew the tally and
   * signed for it. See `retractVoteBreakdown`.
   */
  votes: VoteByBloc[]
  /** Set ⟺ `votes` is empty: the tally was withdrawn, the item was not. */
  votesRetracted?: VoteBreakdownRetractionStamp
  /** Optional: department/concejalía that proposed the motion. */
  department?: string
  /** Optional: expediente number referenced in the acta. */
  expediente?: string
  /**
   * Optional: ISO date by which the approved motion is supposed to
   * complete. Sourced verbatim from the acta (e.g. "con plazo de
   * ejecución de 6 meses"). If present, `dueBySource` MUST also be set
   * and contain the ≥20-char verbatim clause. The CLI does not
   * synthesize this — a human curator types it from the acta.
   */
  dueBy?: string
  /**
   * Verbatim clause from the acta stating the plazo. Invariant: if
   * `dueBy` is set, this must be ≥20 chars. Mirrors the verbatim-quote
   * requirement on promises.ts evidence entries — stating a deadline
   * is legally material.
   */
  dueBySource?: string
  /**
   * Set ⟺ a curator withdrew this row's plazo and signed for it (`retract-vote
   * --plazo`). Never beside a `dueBy`: a withdrawn deadline cannot still be
   * published. Same stamp shape as `votesRetracted`.
   */
  dueByRetracted?: VoteBreakdownRetractionStamp
  /**
   * Per-claim citations: where the outcome came from, and where the breakdown
   * came from. Required on every row in `items[]` (enforced in
   * `validateSnapshot`, not here, so the pre-migration votes tombstoned inside
   * `retractions[].original` keep validating without being re-annotated).
   */
  provenance?: VoteProvenance
  /**
   * Source citation for the OUTCOME. Kept as the flat field five consumers and
   * three CLIs already read, and pinned by `validateVote` to
   * `provenance.outcome.url` so the two cannot drift into two truths.
   */
  sourceUrl: string
  /** Publisher of the source (typically "Ayuntamiento de Riba-roja de Túria"). */
  sourcePublisher: string
  /** ISO date (YYYY-MM-DD) when the source was retrieved. */
  retrievedAt: string
  /** Optional free-form note (e.g., "Votación nominal, no por blocos"). */
  note?: string
}

/**
 * What a retraction withdraws.
 *
 * `record`    — the whole vote. It leaves `items[]`, so every consumer that
 *               reads `items` stops counting it without being taught to: the
 *               department tallies, the «plazos vencidos» flag, /plenos'
 *               aprobado count, `tallyByBloc`. Withdrawal is structural, not a
 *               convention each reader has to remember.
 * `breakdown` — ONLY the per-bloc tally. The row stays in `items[]` with its
 *               item number, title, outcome and source intact.
 *
 * The second scope exists because the two halves of a vote record do not have
 * the same provenance. regmeet publishes the orden del día and the outcome; it
 * publishes no per-bloc breakdown at all, and the tallies here were read off an
 * uncited Whisper transcript. A CLI that could only withdraw the whole record
 * would force a curator to delete two facts the source does publish in order to
 * remove one it never did. qz6weg-14 is the live instance: its `rechazado` is
 * correct and sourced, and two of its five directions are inverted.
 *
 * `plazo`     — ONLY the deadline (`dueBy` + `dueBySource`). The row, its
 *               outcome and its tally stay; the date stops driving the
 *               «plazos vencidos» flag. The third scope exists for the same
 *               reason as the second, one level down: rx4hb4-11 published a
 *               `dueBy` whose «clause» paraphrased a Whisper line about the last
 *               day to apply to a funding call — not a deadline for carrying out
 *               the agreement, and not from an acta — while its outcome is
 *               sourced. Withdrawing the record to remove the date would delete
 *               a fact the source does publish.
 */
export type VoteRetractionScope = 'record' | 'breakdown' | 'plazo'

/**
 * A signed, permanent record that something published here was withdrawn.
 *
 * This is the tombstone half of the `apply-promise-draft --retract` idiom (the
 * row leaves the published list) carrying the field set of
 * `correct-pleno-finding` (`original` / `reason` / `editor` / timestamp), and
 * it lives in the same snapshot as `items[]` rather than in a sibling file so
 * that «is this id published?» and «was this id withdrawn?» cannot answer from
 * two files that have drifted apart.
 *
 * Retractions are never removed. Republishing a corrected record requires
 * `revoke`, which stamps this entry rather than deleting it — that is what
 * makes a reappearance impossible to do *silently*.
 */
export interface VoteRetraction {
  /** The withdrawn vote's id. */
  voteId: string
  scope: VoteRetractionScope
  /** Why. ≥20 chars — this concerns how named political groups voted. */
  reason: string
  /** Curator signature. Never a script name. */
  editor: string
  /** ISO timestamp of the withdrawal. */
  retractedAt: string
  /**
   * The published content exactly as it stood. `scope: 'record'` keeps the
   * whole vote; `scope: 'breakdown'` keeps only the withdrawn tuples.
   *
   * Yes, this republishes the erroneous content. That is deliberate and is
   * already this repo's idiom: `correct-pleno-finding` writes `original`
   * alongside `corrected` in a file Vercel serves. A correction that does not
   * say what it corrected is not auditable.
   */
  original: PlenoVote | null
  originalVotes: VoteByBloc[] | null
  /**
   * The withdrawn breakdown's citation, for `scope: 'breakdown'`.
   *
   * Optional because the three entries written before 2026-08-05 predate
   * per-claim provenance and are never re-annotated — a retraction ledger that
   * gets edited after the fact records nothing. The consequence is deliberate:
   * `revokeRetraction` refuses to restore a tally it cannot cite, so putting
   * one of those three back requires a curator to state where it comes from.
   */
  originalBreakdownSource?: VoteSourceRef | null
  /**
   * The withdrawn deadline, for `scope: 'plazo'`: the date and the clause it
   * was published with, so the ledger says exactly what readers were told and a
   * revocation can put both back.
   */
  originalPlazo?: { dueBy: string; dueBySource: string } | null
  /**
   * Set when a curator explicitly puts the id back into circulation. The entry
   * survives; only its blocking effect lifts. Absent = the retraction is live.
   */
  revokedAt?: string
  revokedBy?: string
  /** Why the id was returned to publication. ≥20 chars. */
  revokedReason?: string
}

/**
 * Una corrección firmada de un desglose publicado: la contrapartida del libro de
 * retiradas para el caso en que el desglose no sobra, sino que está mal.
 *
 * Existe por dos huecos que se vieron el 13-10-2026 con el acta de la sesión del
 * 09-02 en la mano (rx4hb4-10 y rx4hb4-11, PP y VOX al revés): `npm run
 * pleno-vote` sustituía la fila sin dejar rastro, y `retract-vote --breakdown`
 * seguido de `--unretract` devuelve el desglose VIEJO, no uno nuevo. Ninguna de
 * las dos vías dejaba dicho qué se publicó antes, quién lo cambió ni por qué.
 *
 * Como las retiradas, una corrección nunca se borra: guarda el desglose y la
 * fuente que sustituye, tal cual se publicaron, y `validateSnapshot` exige que la
 * fila coincida con la última corrección de su voto.
 */
export interface VoteBreakdownCorrection {
  voteId: string
  /** ISO timestamp. */
  correctedAt: string
  /** Firma del curador. Nunca el nombre de un script. */
  editor: string
  /** Qué estaba mal y de dónde sale lo nuevo. ≥ RETRACTION_REASON_MIN. Se publica. */
  reason: string
  /** El desglose publicado antes, tal cual. */
  originalVotes: VoteByBloc[]
  originalBreakdownSource: VoteSourceRef | null
  /** El desglose que lo sustituye y su fuente. */
  votes: VoteByBloc[]
  breakdownSource: VoteSourceRef
}

/**
 * Lo que corrige una entrada de `corrections[]`. Las de desglose no llevan
 * `scope`: son anteriores a que hubiera más de una clase, y un libro que se anota
 * después no prueba nada. Así que sin `scope`, desglose.
 */
export const CORRECTION_SCOPES = ['resultado'] as const

/**
 * Una corrección firmada del resultado, del título o de los dos. Cada pareja
 * (`originalOutcome`/`outcome`, `originalTitle`/`title`) está entera o no está.
 */
export interface VoteOutcomeCorrection {
  scope: (typeof CORRECTION_SCOPES)[number]
  voteId: string
  /** ISO timestamp. */
  correctedAt: string
  /** Firma del curador. Nunca el nombre de un script. */
  editor: string
  /** ≥ RETRACTION_REASON_MIN. Se publica. */
  reason: string
  originalOutcome?: VoteOutcome
  outcome?: VoteOutcome
  originalTitle?: string
  title?: string
  /** La fuente que se citaba para el resultado al corregir. */
  originalSource: VoteSourceRef
  /** El documento que dice lo nuevo. */
  source: VoteSourceRef
}

export type VoteCorrection = VoteBreakdownCorrection | VoteOutcomeCorrection

export const esCorreccionDeResultado = (c: VoteCorrection): c is VoteOutcomeCorrection =>
  'scope' in c

/** Lo que se puede actualizar de una cita sin cambiar qué documento es. */
const DE_UNA_CITA = [
  'retrievedAt',
  'locator',
  'verification',
  'quote',
  'verifiedBy',
  ...(['kind', 'url', 'publisher', 'retrievedAt', 'locator'] satisfies (keyof VoteCitation)[]).map(
    (c) => `verifiedAgainst.${c}`,
  ),
]

/**
 * Lo que `npm run pleno-vote` cambia, con firma, en una votación publicada: lo que
 * no es la afirmación, sino en qué área cuenta, cómo se cotejó y cuándo se
 * consultó. La lista es de lo que SE PUEDE: un campo que se añada al esquema se
 * rechaza hasta que alguien lo ponga aquí.
 */
export const CAMPOS_ACTUALIZABLES: ReadonlySet<string> = new Set([
  'department',
  'expediente',
  'note',
  'retrievedAt',
  ...['outcome', 'breakdown'].flatMap((m) => DE_UNA_CITA.map((c) => `provenance.${m}.${c}`)),
])

/** Un campo, por su ruta, y lo que decía antes y después; `null` es que no estaba. */
export interface VoteFieldChange {
  field: string
  before: string | null
  after: string | null
}

/**
 * Una actualización firmada de lo que no es la afirmación. Va en su propio libro y
 * no en `corrections[]`: lo que hay allí se le enseña al lector como una
 * corrección, y poner el área o cotejar un desglose no corrige lo publicado.
 */
export interface VoteUpdate {
  voteId: string
  /** ISO timestamp. */
  updatedAt: string
  /** Firma del curador. Nunca el nombre de un script. */
  editor: string
  /** ≥ RETRACTION_REASON_MIN. Se publica en el fichero. */
  reason: string
  changes: VoteFieldChange[]
}

export interface PlenoVotesSnapshot {
  generatedAt: string
  source: {
    description: string
    contract: string
  }
  stats: {
    total: number
    byOutcome: Record<VoteOutcome, number>
    byPleno: Record<string, number>
    /** Live (non-revoked) retractions, by scope. */
    retracted: Record<VoteRetractionScope, number>
  }
  items: PlenoVote[]
  /** Append-only. Never pruned; see `VoteRetraction`. */
  retractions: VoteRetraction[]
  /** Append-only. Never pruned; see `VoteBreakdownCorrection` and `VoteOutcomeCorrection`. */
  corrections: VoteCorrection[]
  /** Append-only, y ausente mientras no haya ninguna; see `VoteUpdate`. */
  updates?: VoteUpdate[]
}

/** A retraction still in force — `revoke` has not lifted it. */
export function isLiveRetraction(r: VoteRetraction): boolean {
  return !r.revokedAt
}

/**
 * Vote-bloc allow-list. Now exactly SPEAKER_GROUPS — one list, aliased, so the
 * two cannot be hand-edited apart. `null` is accepted by the validator but is
 * deliberately absent here: this array is the set of names a vote may be
 * *attributed* to, and "not identified" is not one of them.
 */
export const ALLOWED_BLOCS: readonly VoteBloc[] = SPEAKER_GROUPS

export const ALLOWED_DIRECTIONS: readonly VoteDirection[] = [
  'a_favor',
  'en_contra',
  'abstencion',
  'ausente',
]

export const ALLOWED_OUTCOMES: readonly VoteOutcome[] = [
  'aprobado',
  'rechazado',
  'retirado',
  'aplazado',
]

export const RETRACTION_SCOPES: readonly VoteRetractionScope[] = ['record', 'breakdown', 'plazo']

/** Minimum length of a retraction reason. Mirrors `dueBySource` and the IFCN
 *  corrections trail in `correct-pleno-finding`: a signature without a stated
 *  reason is not a record of anything. */
export const RETRACTION_REASON_MIN = 20

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/
const URL_RE = /^https?:\/\/\S+$/
/** http(s), or a site-absolute path — but not `//host`, which is a remote URL
 *  wearing a local path's clothes. */
const REF_URL_RE = /^(?:https?:\/\/\S+|\/(?!\/)\S*)$/
const ID_RE = /^[a-z0-9]+-\d{2,}$/

export class PlenoVoteValidationError extends Error {}

function must(cond: unknown, msg: string | null | undefined): asserts cond {
  if (!cond) throw new PlenoVoteValidationError(msg ?? '')
}

/** True when `url` points at an artefact this site publishes itself, so a
 *  checker can resolve it against the build instead of the network. */
export function isSiteRelativeRef(url: string): boolean {
  return url.startsWith('/')
}

/**
 * The fields every citation carries, wherever it appears — as the source of a
 * claim, or as the document a claim was cotejado against.
 *
 * `claim` decides which capability the kind must have — that is the whole
 * guard: `regmeet` passes as an outcome source and is REFUSED as a breakdown
 * source, because the portal publishes no per-bloc tally. The allowed sets are
 * derived from `VOTE_SOURCE_KINDS`, never listed here. It applies to the
 * verifying document too: you cannot cotejar a per-bloc tally against a portal
 * that publishes none, so the same gate runs on both.
 *
 * `role` only shapes the message — one set of rules, two places they are read.
 */
function validateCitation(
  raw: unknown,
  claim: 'outcome' | 'breakdown',
  role: string,
  ctx: string,
): VoteCitation {
  must(typeof raw === 'object' && raw !== null, `${claim} ${role} must be an object${ctx}`)
  const o = raw as Record<string, unknown>
  const allowed = claim === 'breakdown' ? BREAKDOWN_SOURCE_KINDS : OUTCOME_SOURCE_KINDS

  must(
    typeof o.kind === 'string' && VOTE_SOURCE_KIND_IDS.includes(o.kind as VoteSourceKind),
    `${claim} ${role} kind must be one of ${VOTE_SOURCE_KIND_IDS.join(',')}${ctx}`,
  )
  must(
    allowed.includes(o.kind as VoteSourceKind),
    `${claim} ${role} cannot be "${String(o.kind)}": ` +
      `${VOTE_SOURCE_KINDS[o.kind as VoteSourceKind].label} does not publish ` +
      `${claim === 'breakdown' ? 'a per-bloc breakdown' : 'an outcome'}. ` +
      `Allowed here: ${allowed.join(', ')}${ctx}`,
  )
  must(
    typeof o.url === 'string' && REF_URL_RE.test(o.url),
    `${claim} ${role} url must be http(s) or a site-absolute path${ctx}`,
  )
  must(
    typeof o.publisher === 'string' && o.publisher.trim().length > 0,
    `${claim} ${role} publisher required${ctx}`,
  )
  must(
    typeof o.retrievedAt === 'string' && ISO_DATE.test(o.retrievedAt),
    `${claim} ${role} retrievedAt must be ISO date${ctx}`,
  )
  if (o.locator !== undefined) {
    must(
      typeof o.locator === 'string' && o.locator.trim().length > 0,
      `${claim} ${role} locator must be a non-empty string when present${ctx}`,
    )
  }
  return {
    kind: o.kind as VoteSourceKind,
    url: o.url as string,
    publisher: (o.publisher as string).trim(),
    retrievedAt: o.retrievedAt as string,
    ...(o.locator !== undefined ? { locator: (o.locator as string).trim() } : {}),
  }
}

/**
 * Validate one per-claim citation, plus — when it claims to have been checked —
 * the citation it was checked against.
 */
export function validateSourceRef(
  raw: unknown,
  claim: 'outcome' | 'breakdown',
  ctx = '',
): VoteSourceRef {
  const cite = validateCitation(raw, claim, 'source', ctx)
  const o = raw as Record<string, unknown>

  must(
    typeof o.verification === 'string' &&
      (VOTE_VERIFICATIONS as readonly string[]).includes(o.verification),
    `${claim} source verification must be one of ${VOTE_VERIFICATIONS.join(',')}${ctx}`,
  )
  // «verificado» is the only value that upgrades what the reader is told, so it
  // is the only one that carries a burden: the words that support the claim,
  // the name of whoever read them, and — since 2026-08-09 — WHERE they read
  // them. Without this an automated pass could flip every row to verified and
  // change nothing else — rule 4 in docs/DATA_INTEGRITY.md, «nada automático
  // reescribe prosa publicada».
  let verifiedAgainst: VoteCitation | undefined
  if (o.verification === 'verificado') {
    must(
      typeof o.quote === 'string' && o.quote.trim().length >= VERIFIED_QUOTE_MIN,
      `${claim} source marked "verificado" needs a verbatim quote ≥${VERIFIED_QUOTE_MIN} chars${ctx}`,
    )
    must(
      typeof o.verifiedBy === 'string' && o.verifiedBy.trim().length > 0,
      `${claim} source marked "verificado" needs verifiedBy — a curator signature${ctx}`,
    )
    must(
      o.verifiedAgainst != null,
      `${claim} source marked "verificado" needs verifiedAgainst — the document it was ` +
        `cotejado against. A quote and a signature say a check happened; only this says ` +
        `what it was checked against, and without it re-reading the source the claim came ` +
        `from passes as a verification${ctx}`,
    )
    verifiedAgainst = validateCitation(o.verifiedAgainst, claim, 'verifiedAgainst', ctx)
    // Independence. See `isIndependentVerificationSource` for why same-kind is
    // refused whatever the URL, and why video-over-transcript is allowed.
    must(
      verifiedAgainst.url !== cite.url,
      `${claim} source claims to have been cotejado against itself (${cite.url}) — ` +
        `re-reading a document is not a check of it${ctx}`,
    )
    must(
      isIndependentVerificationSource(verifiedAgainst.kind, cite.kind),
      `${claim} source is cited to ${VOTE_SOURCE_KINDS[cite.kind].label} and claims to have ` +
        `been cotejado against ${VOTE_SOURCE_KINDS[verifiedAgainst.kind].label}, which is not ` +
        `independent of it` +
        (verifiedAgainst.kind === cite.kind
          ? ` — two documents of the same kind share the way of knowing, so they share the ` +
            `error too`
          : ` — it is produced from the very source it claims to check`) +
        `. Cotejar against a different kind of record that is not derived from this one. ` +
        `Lo coteja: ${quienCoteja(claim, cite.kind).join(', ')}${ctx}`,
    )
  } else {
    must(
      o.quote === undefined && o.verifiedBy === undefined && o.verifiedAgainst === undefined,
      `${claim} source carries quote/verifiedBy/verifiedAgainst but is not marked ` +
        `"verificado" — a signature beside an unverified claim reads as a verification that ` +
        `did not happen${ctx}`,
    )
  }

  return {
    ...cite,
    verification: o.verification as VoteVerification,
    ...(o.quote !== undefined ? { quote: (o.quote as string).trim() } : {}),
    ...(o.verifiedBy !== undefined ? { verifiedBy: (o.verifiedBy as string).trim() } : {}),
    ...(verifiedAgainst !== undefined ? { verifiedAgainst } : {}),
  }
}

export function validateVote(v: unknown, idx = -1): PlenoVote {
  const ctx = idx >= 0 ? ` (items[${idx}])` : ''
  must(typeof v === 'object' && v !== null, `vote must be an object${ctx}`)
  const o = v as Record<string, unknown>

  must(typeof o.id === 'string' && ID_RE.test(o.id), `id must match /^[a-z0-9]+-\\d{2,}$/${ctx}`)
  must(typeof o.plenoId === 'string' && o.plenoId.length > 0, `plenoId required${ctx}`)
  must(
    typeof o.plenoDate === 'string' && ISO_DATE.test(o.plenoDate),
    `plenoDate must be ISO date${ctx}`,
  )
  must(
    Number.isInteger(o.itemNumber) && (o.itemNumber as number) > 0,
    `itemNumber must be positive int${ctx}`,
  )
  // El id dice de qué punto de qué sesión es: por él casan los libros y los enlaces.
  const suId = `${o.plenoId}-${String(o.itemNumber).padStart(2, '0')}`
  must(
    o.id === suId,
    `id "${o.id}" no es el del punto ${String(o.itemNumber)} de ${o.plenoId}: "${suId}"${ctx}`,
  )
  must(typeof o.title === 'string' && o.title.trim().length >= 20, `title must be ≥20 chars${ctx}`)
  must(
    typeof o.outcome === 'string' && ALLOWED_OUTCOMES.includes(o.outcome as VoteOutcome),
    `outcome must be one of ${ALLOWED_OUTCOMES.join(',')}${ctx}`,
  )
  must(Array.isArray(o.votes), `votes must be an array${ctx}`)
  // An empty breakdown is publishable ONLY as a signed withdrawal. Both
  // directions are checked: a hole with no stamp is unexplained, and a stamp
  // beside a published tally claims to have withdrawn what it is still showing.
  const stamp = o.votesRetracted
  if (stamp !== undefined) {
    must(typeof stamp === 'object' && stamp !== null, `votesRetracted must be an object${ctx}`)
    const s = stamp as Record<string, unknown>
    must(
      typeof s.reason === 'string' && s.reason.trim().length >= RETRACTION_REASON_MIN,
      `votesRetracted.reason must be ≥${RETRACTION_REASON_MIN} chars${ctx}`,
    )
    must(
      typeof s.editor === 'string' && s.editor.trim().length > 0,
      `votesRetracted.editor required — a retraction carries a curator signature${ctx}`,
    )
    must(
      typeof s.retractedAt === 'string' && ISO_DATETIME.test(s.retractedAt),
      `votesRetracted.retractedAt must be an ISO timestamp${ctx}`,
    )
    must(
      (o.votes as unknown[]).length === 0,
      `votesRetracted is set but votes still lists ${(o.votes as unknown[]).length} tuple(s) — ` +
        `a withdrawn breakdown cannot still be published${ctx}`,
    )
  } else {
    must(
      (o.votes as unknown[]).length > 0,
      `votes must be non-empty array, or empty with a votesRetracted stamp${ctx}`,
    )
  }
  must(
    typeof o.sourceUrl === 'string' && URL_RE.test(o.sourceUrl),
    `sourceUrl must be http(s) URL${ctx}`,
  )
  must(
    typeof o.sourcePublisher === 'string' && o.sourcePublisher.trim().length > 0,
    `sourcePublisher required${ctx}`,
  )
  must(
    typeof o.retrievedAt === 'string' && ISO_DATE.test(o.retrievedAt),
    `retrievedAt must be ISO date${ctx}`,
  )

  // Per-claim provenance. Optional HERE so the pre-migration votes tombstoned
  // inside retractions[].original keep validating unchanged; required on every
  // published row by validateSnapshot.
  let provenance: VoteProvenance | undefined
  if (o.provenance !== undefined) {
    must(
      typeof o.provenance === 'object' && o.provenance !== null,
      `provenance must be an object${ctx}`,
    )
    const p = o.provenance as Record<string, unknown>
    const outcomeRef = validateSourceRef(p.outcome, 'outcome', ctx)
    // One URL, one truth. `sourceUrl` stays because five consumers read it;
    // letting it disagree with the outcome citation would just move the defect.
    must(
      outcomeRef.url === o.sourceUrl,
      `provenance.outcome.url (${outcomeRef.url}) ≠ sourceUrl (${String(o.sourceUrl)}) — ` +
        `the outcome has one source, not two${ctx}`,
    )
    // The pairing that makes the split real, checked BOTH ways: a published
    // tally with no breakdown citation is the 2026-08-05 defect itself, and a
    // breakdown citation with no tally cites something the page does not show.
    const tallyCount = (o.votes as unknown[]).length
    if (p.breakdown == null) {
      must(
        tallyCount === 0,
        `provenance.breakdown is null but ${tallyCount} per-bloc tuple(s) are ` +
          `published — a breakdown must name the source that carries it${ctx}`,
      )
      provenance = { outcome: outcomeRef, breakdown: null }
    } else {
      must(tallyCount > 0, `provenance.breakdown is set but no per-bloc tally is published${ctx}`)
      provenance = {
        outcome: outcomeRef,
        breakdown: validateSourceRef(p.breakdown, 'breakdown', ctx),
      }
    }
  }

  if (o.dueBy !== undefined) {
    must(typeof o.dueBy === 'string' && ISO_DATE.test(o.dueBy), `dueBy must be ISO date${ctx}`)
    must(
      typeof o.dueBySource === 'string' && o.dueBySource.trim().length >= 20,
      `dueBySource must be ≥20-char verbatim clause when dueBy is set${ctx}`,
    )
  } else if (o.dueBySource !== undefined) {
    must(
      typeof o.dueBySource === 'string' && o.dueBySource.trim().length >= 20,
      `dueBySource must be ≥20 chars when present${ctx}`,
    )
  }

  // A withdrawn plazo is publishable only as a signed stamp, and never beside a
  // date: the stamp says the deadline was withdrawn, so a `dueBy` next to it
  // would be the row contradicting itself.
  const plazoStamp = o.dueByRetracted
  if (plazoStamp !== undefined) {
    must(
      typeof plazoStamp === 'object' && plazoStamp !== null,
      `dueByRetracted must be an object${ctx}`,
    )
    const s = plazoStamp as Record<string, unknown>
    must(
      typeof s.reason === 'string' && s.reason.trim().length >= RETRACTION_REASON_MIN,
      `dueByRetracted.reason must be ≥${RETRACTION_REASON_MIN} chars${ctx}`,
    )
    must(
      typeof s.editor === 'string' && s.editor.trim().length > 0,
      `dueByRetracted.editor required — a retraction carries a curator signature${ctx}`,
    )
    must(
      typeof s.retractedAt === 'string' && ISO_DATETIME.test(s.retractedAt),
      `dueByRetracted.retractedAt must be an ISO timestamp${ctx}`,
    )
    must(
      o.dueBy === undefined && o.dueBySource === undefined,
      `dueByRetracted is set but the row still publishes a plazo — a withdrawn ` +
        `deadline cannot still be published${ctx}`,
    )
  }

  const seenBlocs = new Set<string>()
  const votes: VoteByBloc[] = (o.votes as unknown[]).map((raw, i) => {
    const vc = ` (items[${idx}].votes[${i}])`
    must(typeof raw === 'object' && raw !== null, `vote tuple must be object${vc}`)
    const vo = raw as Record<string, unknown>
    // Named before generic: "bloc must be one of PSOE,PP,…" does not tell a
    // curator *why* the value they typed is refused, and `Otro` is the one
    // value someone will reach for again.
    must(
      vo.bloc !== 'Otro',
      `bloc "Otro" is retired: it names no group, and with one councillor ` +
        `outside PSOE/PP/VOX/Compromís it identifies him by elimination. ` +
        `Use null for "the source does not say", or the real group name${vc}`,
    )
    must(
      vo.bloc === null ||
        (typeof vo.bloc === 'string' && ALLOWED_BLOCS.includes(vo.bloc as VoteBloc)),
      `bloc must be null or one of ${ALLOWED_BLOCS.join(',')}${vc}`,
    )
    must(
      typeof vo.direction === 'string' &&
        ALLOWED_DIRECTIONS.includes(vo.direction as VoteDirection),
      `direction must be one of ${ALLOWED_DIRECTIONS.join(',')}${vc}`,
    )
    // `null` gets its own dedupe key rather than the string "null", which a
    // bloc could never be: two unattributed tuples are indistinguishable, so
    // a second one is a duplicate exactly as a second PSOE row would be.
    const key = vo.bloc === null ? '\u0000sin-identificar' : (vo.bloc as string)
    must(
      !seenBlocs.has(key),
      `bloc ${vo.bloc === null ? '(sin identificar)' : vo.bloc} listed more than once${vc}`,
    )
    seenBlocs.add(key)
    if (vo.seats !== undefined) {
      must(
        Number.isInteger(vo.seats) && (vo.seats as number) >= 0,
        `seats must be non-negative int${vc}`,
      )
    }
    return {
      bloc: vo.bloc as VoteBloc | null,
      direction: vo.direction as VoteDirection,
      ...(vo.seats !== undefined ? { seats: vo.seats as number } : {}),
    }
  })

  return {
    id: o.id as string,
    plenoId: o.plenoId as string,
    plenoDate: o.plenoDate as string,
    itemNumber: o.itemNumber as number,
    title: (o.title as string).trim(),
    outcome: o.outcome as VoteOutcome,
    votes,
    ...(o.department ? { department: String(o.department) } : {}),
    ...(o.expediente ? { expediente: String(o.expediente) } : {}),
    ...(o.dueBy ? { dueBy: o.dueBy as string } : {}),
    ...(o.dueBySource ? { dueBySource: (o.dueBySource as string).trim() } : {}),
    ...(stamp !== undefined
      ? {
          votesRetracted: {
            reason: String((stamp as Record<string, unknown>).reason).trim(),
            editor: String((stamp as Record<string, unknown>).editor).trim(),
            retractedAt: (stamp as Record<string, unknown>).retractedAt as string,
          },
        }
      : {}),
    ...(plazoStamp !== undefined
      ? {
          dueByRetracted: {
            reason: String((plazoStamp as Record<string, unknown>).reason).trim(),
            editor: String((plazoStamp as Record<string, unknown>).editor).trim(),
            retractedAt: (plazoStamp as Record<string, unknown>).retractedAt as string,
          },
        }
      : {}),
    ...(provenance !== undefined ? { provenance } : {}),
    sourceUrl: o.sourceUrl as string,
    sourcePublisher: (o.sourcePublisher as string).trim(),
    retrievedAt: o.retrievedAt as string,
    ...(o.note ? { note: String(o.note) } : {}),
  }
}

export function validateRetraction(r: unknown, idx = -1): VoteRetraction {
  const ctx = idx >= 0 ? ` (retractions[${idx}])` : ''
  must(typeof r === 'object' && r !== null, `retraction must be an object${ctx}`)
  const o = r as Record<string, unknown>

  must(
    typeof o.voteId === 'string' && ID_RE.test(o.voteId),
    `voteId must match /^[a-z0-9]+-\\d{2,}$/${ctx}`,
  )
  must(
    typeof o.scope === 'string' && RETRACTION_SCOPES.includes(o.scope as VoteRetractionScope),
    `scope must be one of ${RETRACTION_SCOPES.join(',')}${ctx}`,
  )
  must(
    typeof o.reason === 'string' && o.reason.trim().length >= RETRACTION_REASON_MIN,
    `reason must be ≥${RETRACTION_REASON_MIN} chars — a withdrawal without a stated ` +
      `reason is not a record of anything${ctx}`,
  )
  must(
    typeof o.editor === 'string' && o.editor.trim().length > 0,
    `editor required — a retraction of a claim about how named political groups ` +
      `voted carries a curator signature${ctx}`,
  )
  must(
    typeof o.retractedAt === 'string' && ISO_DATETIME.test(o.retractedAt),
    `retractedAt must be an ISO timestamp${ctx}`,
  )

  const scope = o.scope as VoteRetractionScope
  // Nothing is deleted without a record: the withdrawn content is the record.
  let original: PlenoVote | null = null
  let originalVotes: VoteByBloc[] | null = null
  let originalPlazo: { dueBy: string; dueBySource: string } | null = null
  if (scope === 'record') {
    must(o.original != null, `scope "record" must keep the withdrawn vote in original${ctx}`)
    original = validateVote(o.original, idx)
    must(original.id === o.voteId, `original.id ${original.id} ≠ voteId ${String(o.voteId)}${ctx}`)
  } else if (scope === 'plazo') {
    // The withdrawn deadline travels whole — date and clause — or the ledger
    // cannot say what readers were told, and a revocation could not put it back.
    const p = o.originalPlazo as Record<string, unknown> | null | undefined
    must(
      p != null && typeof p === 'object',
      `scope "plazo" must keep the withdrawn deadline in originalPlazo${ctx}`,
    )
    must(
      typeof p.dueBy === 'string' && ISO_DATE.test(p.dueBy),
      `originalPlazo.dueBy must be an ISO date${ctx}`,
    )
    must(
      typeof p.dueBySource === 'string' && p.dueBySource.trim().length >= 20,
      `originalPlazo.dueBySource must be the ≥20-char clause it was published with${ctx}`,
    )
    originalPlazo = { dueBy: p.dueBy as string, dueBySource: (p.dueBySource as string).trim() }
  } else {
    must(
      Array.isArray(o.originalVotes) && (o.originalVotes as unknown[]).length > 0,
      `scope "breakdown" must keep the withdrawn tuples in originalVotes${ctx}`,
    )
    // Re-use the tuple rules (enum + dedupe + the retired `Otro` sentinel) by
    // validating the withdrawn tally as if it were a vote's own breakdown.
    originalVotes = validateVote(
      syntheticTupleCarrier(o.originalVotes as unknown[], o.voteId as string),
      idx,
    ).votes
  }
  // Present only on entries written after 2026-08-05. Absent is a fact about
  // when the entry was made, never something to backfill: see the field's doc
  // comment on `VoteRetraction`.
  let originalBreakdownSource: VoteSourceRef | null | undefined
  if (o.originalBreakdownSource !== undefined && o.originalBreakdownSource !== null) {
    must(
      scope === 'breakdown',
      `originalBreakdownSource belongs to a breakdown retraction, not a "${scope}" one${ctx}`,
    )
    originalBreakdownSource = validateSourceRef(o.originalBreakdownSource, 'breakdown', ctx)
  }
  must(
    o.originalPlazo == null || scope === 'plazo',
    `originalPlazo belongs to a plazo retraction, not a "${scope}" one${ctx}`,
  )

  const revokedFields = [o.revokedAt, o.revokedBy, o.revokedReason].filter((x) => x !== undefined)
  must(
    revokedFields.length === 0 || revokedFields.length === 3,
    `revokedAt, revokedBy and revokedReason travel together — a revocation with ` +
      `no signature or no reason is exactly the silent reappearance this field ` +
      `exists to prevent${ctx}`,
  )
  if (revokedFields.length === 3) {
    must(
      typeof o.revokedAt === 'string' && ISO_DATETIME.test(o.revokedAt),
      `revokedAt must be an ISO timestamp${ctx}`,
    )
    must(
      typeof o.revokedBy === 'string' && (o.revokedBy as string).trim().length > 0,
      `revokedBy required${ctx}`,
    )
    must(
      typeof o.revokedReason === 'string' &&
        (o.revokedReason as string).trim().length >= RETRACTION_REASON_MIN,
      `revokedReason must be ≥${RETRACTION_REASON_MIN} chars${ctx}`,
    )
  }

  return {
    voteId: o.voteId as string,
    scope,
    reason: (o.reason as string).trim(),
    editor: (o.editor as string).trim(),
    retractedAt: o.retractedAt as string,
    original,
    originalVotes,
    ...(originalBreakdownSource !== undefined ? { originalBreakdownSource } : {}),
    ...(scope === 'plazo' ? { originalPlazo } : {}),
    ...(revokedFields.length === 3
      ? {
          revokedAt: o.revokedAt as string,
          revokedBy: (o.revokedBy as string).trim(),
          revokedReason: (o.revokedReason as string).trim(),
        }
      : {}),
  }
}

/**
 * ¿Dicen dos desgloses lo mismo? Compara multiconjuntos de
 * `grupo|sentido|escaños`, sin mirar el orden: reordenar las tuplas no es
 * corregir nada, y cambiar un solo escaño sí.
 */
export function sameTally(a: readonly VoteByBloc[], b: readonly VoteByBloc[]): boolean {
  const clave = (v: VoteByBloc) =>
    `${v.bloc ?? '\u0000sin-identificar'}|${v.direction}|${v.seats ?? ''}`
  const xs = a.map(clave).sort()
  const ys = b.map(clave).sort()
  return xs.length === ys.length && xs.every((x, i) => x === ys[i])
}

/** Los escaños de cada grupo en una fecha, o `null` si no se saben. */
export type EscanosEn = (fecha: string) => readonly BlocSeats[] | null

const SIN_CORPORACION: EscanosEn = () => null

/** Lo que suma un reparto que desmiente el resultado, en escaños. */
export interface Desmentido {
  aFavor: number
  enContra: number
  /** Los de la corporación que el reparto no recoge. */
  sinListar: number
}

/**
 * ¿Desmiente el reparto ese resultado? Sólo un «aprobado» con tantos votos en contra
 * que ni con los escaños que el reparto no recoge, todos a favor, se igualarían.
 * Lo que depende de saber más no se juzga, y es `null`: un grupo sin escaños dichos,
 * una corporación que no conocemos, mayorías cualificadas, empates, ni un punto
 * rechazado con más votos a favor.
 */
export function contradiceElReparto(
  outcome: string,
  votes: readonly VoteByBloc[],
  corporacion: readonly BlocSeats[] | null,
): Desmentido | null {
  if (outcome !== 'aprobado' || !corporacion?.length) return null
  if (votes.some((v) => v.seats === undefined)) return null
  const suma = (filas: readonly { seats?: number }[]) =>
    filas.reduce((n, v) => n + (v.seats ?? 0), 0)
  const aFavor = suma(votes.filter((v) => v.direction === 'a_favor'))
  const enContra = suma(votes.filter((v) => v.direction === 'en_contra'))
  const sinListar = Math.max(0, suma(corporacion) - suma(votes))
  return enContra > aFavor + sinListar ? { aFavor, enContra, sinListar } : null
}

/**
 * Lo que falta para juzgar un «aprobado» frente a su reparto, o `null` si no falta nada.
 * El `null` de `contradiceElReparto` no distingue «cuadra» de «no se ha mirado».
 */
export function porQueNoSeJuzga(
  outcome: string,
  votes: readonly VoteByBloc[],
  corporacion: readonly BlocSeats[] | null,
): string | null {
  if (outcome !== 'aprobado' || votes.length === 0) return null
  if (!corporacion?.length) return 'no consta la corporación de esa fecha'
  const mudos = votes.filter((v) => v.seats === undefined)
  return mudos.length > 0
    ? `el reparto no dice los escaños de ${mudos.map((v) => v.bloc ?? 'un grupo sin identificar').join(', ')}`
    : null
}

/** Las cuentas, para quien escribe un resultado que el reparto desmiente. */
export const cuentasDe = ({ aFavor, enContra, sinListar }: Desmentido) =>
  `menos votos a favor que en contra: ${aFavor} a favor, ${enContra} en contra y ` +
  `${sinListar} de la corporación sin recoger`

/** Las votaciones publicadas cuyo reparto desmiente su resultado, con sus cuentas. */
export const desmentidas = (
  snap: Pick<PlenoVotesSnapshot, 'items'>,
  escanosEn: EscanosEn,
): ({ id: string } & Desmentido)[] =>
  snap.items.flatMap((v) => {
    const d = contradiceElReparto(v.outcome, v.votes, escanosEn(v.plenoDate))
    return d ? [{ id: v.id, ...d }] : []
  })

/**
 * Una orden no deja desmentida la votación que escribe. Se juzga ésa y no el fichero
 * entero: si la corporación cambia y desmiente otra, no puede impedir que se retire.
 */
export function exigirSuReparto(snap: PlenoVotesSnapshot, voteId: string, escanosEn: EscanosEn) {
  const d = desmentidas(snap, escanosEn).find((v) => v.id === voteId)
  must(d === undefined, d && DESMENTIDO(voteId, d))
}

export const DESMENTIDO = (id: string, d: Desmentido) =>
  `el resultado de "${id}" es «aprobado» y su reparto tiene ${cuentasDe(d)}`

const CAMPOS_DE_FUENTE: ReadonlySet<string> = new Set([
  'kind',
  'url',
  'publisher',
  'retrievedAt',
  'locator',
  'verification',
  'quote',
  'verifiedBy',
  'verifiedAgainst',
] satisfies (keyof VoteSourceRef)[])

const CAMPOS_DE_RESULTADO: ReadonlySet<string> = new Set([
  'scope',
  'voteId',
  'correctedAt',
  'editor',
  'reason',
  'originalOutcome',
  'outcome',
  'originalTitle',
  'title',
  'originalSource',
  'source',
] satisfies (keyof VoteOutcomeCorrection)[])

/** La mitad propia de una corrección de resultado o título; la firma ya está mirada. */
function validarCorreccionDeResultado(
  o: Record<string, unknown>,
  idx: number,
  ctx: string,
): VoteOutcomeCorrection {
  must(
    (CORRECTION_SCOPES as readonly unknown[]).includes(o.scope),
    `scope must be one of ${CORRECTION_SCOPES.join(',')}, or absent for a breakdown${ctx}`,
  )
  for (const k of Object.keys(o))
    must(CAMPOS_DE_RESULTADO.has(k), `una corrección de resultado no lleva «${k}»${ctx}`)
  const voteId = o.voteId as string
  // Las reglas del resultado y del título son las de `validateVote`, sobre el portador.
  const portador = syntheticTupleCarrier([{ bloc: null, direction: 'a_favor' }], voteId)
  const pareja = <K extends 'outcome' | 'title'>(campo: K, antes: string) => {
    must(
      (o[antes] === undefined) === (o[campo] === undefined),
      `${antes} y ${campo} van juntos${ctx}`,
    )
    if (o[campo] === undefined) return null
    const lee = (v: unknown) => validateVote({ ...portador, [campo]: v }, idx)[campo]
    const [original, nuevo] = [lee(o[antes]), lee(o[campo])]
    must(original !== nuevo, `la corrección no cambia nada: ${campo} es el mismo${ctx}`)
    return { [antes]: original, [campo]: nuevo }
  }
  const resultado = pareja('outcome', 'originalOutcome')
  const titulo = pareja('title', 'originalTitle')
  must(resultado || titulo, `una corrección de resultado corrige el resultado o el título${ctx}`)
  const fuente = (raw: unknown) => {
    const ref = validateSourceRef(raw, 'outcome', ctx)
    for (const k of Object.keys(raw as object))
      must(CAMPOS_DE_FUENTE.has(k), `la fuente de una corrección no lleva «${k}»${ctx}`)
    return ref
  }
  const source = fuente(o.source)
  const deLaUrl = voteSourceKindForUrl(source.url)
  must(
    deLaUrl === source.kind,
    `la fuente dice ser "${source.kind}" pero su url (${source.url}) es ` +
      `${deLaUrl == null ? 'de un sitio que no se reconoce' : `"${deLaUrl}"`}${ctx}`,
  )
  must(
    OFFICIAL_OUTCOME_KINDS.includes(source.kind),
    `la fuente "${source.kind}" no corrige un resultado publicado. ` +
      `Admitidas: ${OFFICIAL_OUTCOME_KINDS.join(', ')}${ctx}`,
  )
  return {
    scope: o.scope as VoteOutcomeCorrection['scope'],
    voteId,
    correctedAt: o.correctedAt as string,
    editor: (o.editor as string).trim(),
    reason: (o.reason as string).trim(),
    ...resultado,
    ...titulo,
    originalSource: fuente(o.originalSource),
    source,
  }
}

export function validateCorrection(raw: unknown, idx = -1): VoteCorrection {
  const ctx = idx >= 0 ? ` (corrections[${idx}])` : ''
  must(typeof raw === 'object' && raw !== null, `correction must be an object${ctx}`)
  const o = raw as Record<string, unknown>

  must(typeof o.voteId === 'string' && o.voteId.trim().length > 0, `voteId required${ctx}`)
  must(
    typeof o.correctedAt === 'string' && ISO_DATETIME.test(o.correctedAt),
    `correctedAt must be an ISO timestamp${ctx}`,
  )
  must(
    typeof o.editor === 'string' && o.editor.trim().length > 0,
    `editor required — una corrección de cómo votaron grupos con nombre lleva la firma ` +
      `de un curador${ctx}`,
  )
  must(
    typeof o.reason === 'string' && o.reason.trim().length >= RETRACTION_REASON_MIN,
    `reason must be ≥${RETRACTION_REASON_MIN} chars — una corrección sin motivo no ` +
      `deja constancia de nada${ctx}`,
  )
  if (o.scope !== undefined) return validarCorreccionDeResultado(o, idx, ctx)
  // Las reglas de las tuplas (enum, deduplicado, el centinela `Otro` retirado)
  // son las de `validateVote`, aplicadas sobre el mismo portador sintético que
  // usa el libro de retiradas: nunca se reescriben aquí (DATA_INTEGRITY, regla 1).
  must(Array.isArray(o.originalVotes), `originalVotes must be an array${ctx}`)
  must(Array.isArray(o.votes), `votes must be an array${ctx}`)
  const voteId = o.voteId as string
  const originalVotes = validateVote(
    syntheticTupleCarrier(o.originalVotes as unknown[], voteId),
    idx,
  ).votes
  const votes = validateVote(syntheticTupleCarrier(o.votes as unknown[], voteId), idx).votes
  const breakdownSource = validateSourceRef(o.breakdownSource, 'breakdown', ctx)
  const originalBreakdownSource =
    o.originalBreakdownSource == null
      ? null
      : validateSourceRef(o.originalBreakdownSource, 'breakdown', ctx)

  return {
    voteId,
    correctedAt: o.correctedAt as string,
    editor: (o.editor as string).trim(),
    reason: (o.reason as string).trim(),
    originalVotes,
    originalBreakdownSource,
    votes,
    breakdownSource,
  }
}

const CAMPOS_DE_ACTUALIZACION: ReadonlySet<string> = new Set([
  'voteId',
  'updatedAt',
  'editor',
  'reason',
  'changes',
] satisfies (keyof VoteUpdate)[])
const CAMPOS_DE_CAMBIO: ReadonlySet<string> = new Set([
  'field',
  'before',
  'after',
] satisfies (keyof VoteFieldChange)[])

export function validateUpdate(raw: unknown, idx = -1): VoteUpdate {
  const ctx = idx >= 0 ? ` (updates[${idx}])` : ''
  const objeto = (v: unknown, campos: ReadonlySet<string>) => {
    must(typeof v === 'object' && v !== null, `una actualización y sus cambios son objetos${ctx}`)
    for (const k of Object.keys(v)) {
      must(!CAMPOS_PROHIBIDOS.has(k), `una actualización no juzga ni nombra a nadie: «${k}»${ctx}`)
      must(campos.has(k), `una actualización no lleva «${k}»${ctx}`)
    }
    return v as Record<string, unknown>
  }
  const o = objeto(raw, CAMPOS_DE_ACTUALIZACION)
  must(
    typeof o.voteId === 'string' && ID_RE.test(o.voteId),
    `voteId must match /^[a-z0-9]+-\\d{2,}$/${ctx}`,
  )
  must(
    typeof o.updatedAt === 'string' && ISO_DATETIME.test(o.updatedAt),
    `updatedAt must be an ISO timestamp${ctx}`,
  )
  must(typeof o.editor === 'string' && o.editor.trim().length > 0, `editor required${ctx}`)
  must(
    typeof o.reason === 'string' && o.reason.trim().length >= RETRACTION_REASON_MIN,
    `reason must be ≥${RETRACTION_REASON_MIN} chars${ctx}`,
  )
  must(
    Array.isArray(o.changes) && o.changes.length > 0,
    `una actualización dice qué cambia: changes está vacío${ctx}`,
  )
  const vistos = new Set<string>()
  const changes = o.changes.map((c): VoteFieldChange => {
    const { field, before, after } = objeto(c, CAMPOS_DE_CAMBIO)
    must(
      typeof field === 'string' && CAMPOS_ACTUALIZABLES.has(field),
      `«${String(field)}» no se actualiza por esta vía${ctx}`,
    )
    must(!vistos.has(field), `${field} aparece dos veces en la misma actualización${ctx}`)
    vistos.add(field)
    const valor = (v: unknown): v is string | null =>
      v === null || (typeof v === 'string' && v.length > 0)
    must(valor(before) && valor(after), `${field}: before y after son un texto o null${ctx}`)
    must(before !== after, `la actualización no cambia nada: ${field} es el mismo${ctx}`)
    return { field, before, after }
  })
  return {
    voteId: o.voteId,
    updatedAt: o.updatedAt,
    editor: o.editor.trim(),
    reason: o.reason.trim(),
    changes,
  }
}

/**
 * Las hojas de un objeto, por su ruta. Un `null` es como si no estuviera. El valor va
 * con su tipo: pasar de `5` a `"5"` es un cambio, y `validateUpdate` no lo anota.
 */
function hojas(v: unknown, ruta = ''): [string, string][] {
  if (v === undefined || v === null) return []
  if (typeof v !== 'object') return [[ruta, v as string]]
  return Object.entries(v).flatMap(([k, x]) => hojas(x, ruta ? `${ruta}.${k}` : k))
}

/** Lo que cambia entre dos filas, salvo el reparto, que juzga `sameTally`. */
export function cambiosEntreFilas(publicada: PlenoVote, entrante: PlenoVote): VoteFieldChange[] {
  const [a, b] = [publicada, entrante].map((f) => new Map(hojas({ ...f, votes: undefined })))
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((field) => ({ field, before: a.get(field) ?? null, after: b.get(field) ?? null }))
    .filter((c) => c.before !== c.after)
}

/**
 * Cada «antes» de una actualización es lo que dejó el paso anterior por ese campo, y
 * la fila dice lo que dejó el último. Un paso es otra actualización o una corrección
 * que cambió la fuente entera, y con ella su cotejo. `item` falta si está retirada.
 */
function exigirCadena(
  id: string,
  suyas: readonly VoteUpdate[],
  correcciones: readonly VoteCorrection[],
  item: PlenoVote | undefined,
) {
  const pasos = [
    ...correcciones.flatMap((c) => {
      const [mitad, fuente] = !esCorreccionDeResultado(c)
        ? ['breakdown', c.breakdownSource]
        : ['outcome', c.outcome === undefined ? null : c.source]
      if (fuente == null) return []
      const deja = new Map(hojas({ provenance: { [mitad as string]: fuente } }))
      if (mitad === 'outcome') deja.set('retrievedAt', (fuente as VoteSourceRef).retrievedAt)
      return [{ at: c.correctedAt, mitad: `provenance.${String(mitad)}.`, deja, changes: null }]
    }),
    ...suyas.map((u) => ({ at: u.updatedAt, mitad: '', deja: null, changes: u.changes })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  const di = (v: string | null) => (v === null ? '(nada)' : `«${v}»`)
  const deLaFila = item && new Map(hojas({ ...item, votes: undefined }))
  for (const campo of new Set(suyas.flatMap((u) => u.changes.map((c) => c.field)))) {
    let ultimo: string | null | undefined
    for (const { at, mitad, deja, changes } of pasos) {
      if (deja) {
        if (campo.startsWith(mitad) || deja.has(campo)) ultimo = deja.get(campo) ?? null
        continue
      }
      const cambio = changes.find((c) => c.field === campo)
      if (!cambio) continue
      must(
        ultimo === undefined || cambio.before === ultimo,
        `la actualización de ${id} (${at}) dice que ${campo} decía ${di(cambio.before)}, y lo ` +
          `anterior dejó ${di(ultimo ?? null)}`,
      )
      ultimo = cambio.after
    }
    // Con el desglose retirado no hay fuente suya que comparar: está en su libro.
    if (!deLaFila || (item?.votesRetracted && campo.startsWith('provenance.breakdown.'))) continue
    must(
      (deLaFila.get(campo) ?? null) === ultimo,
      `${campo} de ${id} dice ${di(deLaFila.get(campo) ?? null)}, y su último cambio firmado dejó ` +
        `${di(ultimo ?? null)}. En una votación publicada sólo cambia con npm run pleno-vote -- ` +
        `--file <vote.json> --reason "…" --editor "…"; si vuelve de una retirada, publica la fila ` +
        `de retractions[].original`,
    )
  }
}

/** Minimal well-formed vote wrapper so a bare tuple array can be pushed through
 *  the tuple half of `validateVote` without restating its rules here — the
 *  hand-copied-shape trap in docs/DATA_INTEGRITY.md rule 1. */
function syntheticTupleCarrier(votes: unknown[], voteId: string) {
  return {
    id: voteId,
    plenoId: voteId.split('-')[0],
    plenoDate: '1970-01-01',
    itemNumber: Number(voteId.split('-')[1]),
    title: 'desglose retirado — portador sintético de validación',
    outcome: 'aprobado' as const,
    votes,
    sourceUrl: 'https://example.invalid/retracted',
    sourcePublisher: 'n/a',
    retrievedAt: '1970-01-01',
  }
}

/**
 * Una votación que ya tenía correcciones al retirarse vuelve como se retiró. Si
 * no, cambiaría un campo que nadie ha corregido sin dejar constancia. Lo que se
 * corrigió después de volver lo miran las guardas de su última corrección.
 */
function exigirQueVuelvaIgual(
  item: PlenoVote,
  { original, retractedAt }: VoteRetraction,
  todas: readonly VoteCorrection[],
  retiradas: readonly VoteRetraction[],
) {
  const suyas = todas.filter((c) => c.voteId === item.id)
  if (original == null || !suyas.some((c) => c.correctedAt <= retractedAt)) return
  const despues = suyas.filter((c) => c.correctedAt > retractedAt)
  const deResultado = despues.filter(esCorreccionDeResultado)
  // Una retirada parcial levantada después devuelve lo que ella archivó, y sólo eso.
  const devuelto = (scope: VoteRetractionScope) =>
    retiradas.findLast(
      (r) =>
        r.voteId === item.id &&
        r.scope === scope &&
        r.revokedAt !== undefined &&
        r.revokedAt > retractedAt,
    )
  const plazo = devuelto('plazo')?.originalPlazo ?? original
  const desglose = devuelto('breakdown')
  const votos = desglose?.originalVotes ?? original.votes
  const fuenteDeVotos = desglose?.originalBreakdownSource ?? original.provenance?.breakdown
  const cita = (r?: VoteSourceRef | null) => `${r?.kind} ${r?.url}`
  const resultadoLibre = deResultado.some((c) => c.outcome !== undefined)
  const desgloseLibre = item.votesRetracted != null || despues.some((c) => !('scope' in c))
  const distintos = [
    item.plenoDate !== original.plenoDate && 'la fecha de la sesión',
    !resultadoLibre && item.outcome !== original.outcome && 'el resultado',
    !resultadoLibre &&
      cita(item.provenance?.outcome) !== cita(original.provenance?.outcome) &&
      'la fuente del resultado',
    !deResultado.some((c) => c.title !== undefined) && item.title !== original.title && 'el título',
    !desgloseLibre && !sameTally(item.votes, votos) && 'el desglose',
    !desgloseLibre &&
      cita(item.provenance?.breakdown) !== cita(fuenteDeVotos) &&
      'la fuente del desglose',
    item.dueByRetracted == null &&
      (item.dueBy !== plazo.dueBy || item.dueBySource !== plazo.dueBySource) &&
      'el plazo',
  ].filter(Boolean)
  must(
    distintos.length === 0,
    `la votación ${item.id} tiene correcciones firmadas y vuelve como se retiró, y no coincide en: ` +
      `${distintos.join(', ')}. Publica la fila de retractions[].original; después, el resultado ` +
      `y el título se cambian con npm run corregir-resultado, y el desglose con npm run corregir-voto`,
  )
}

/**
 * No juzga el reparto contra el resultado: eso depende de la corporación, que está en
 * otro fichero y cambia sin que nadie toque éste (`desmentidas`, `exigirSuReparto`).
 */
export function validateSnapshot(raw: unknown): PlenoVotesSnapshot {
  must(typeof raw === 'object' && raw !== null, 'snapshot must be an object')
  const o = raw as Record<string, unknown>
  must(typeof o.generatedAt === 'string', 'generatedAt required')
  must(typeof o.source === 'object' && o.source !== null, 'source required')
  must(Array.isArray(o.items), 'items must be array')
  must(
    o.retractions === undefined || Array.isArray(o.retractions),
    'retractions must be an array when present',
  )
  must(
    o.corrections === undefined || Array.isArray(o.corrections),
    'corrections must be an array when present',
  )

  const seenIds = new Set<string>()
  const items: PlenoVote[] = (o.items as unknown[]).map((it, i) => {
    const v = validateVote(it, i)
    must(!seenIds.has(v.id), `duplicate id ${v.id}`)
    seenIds.add(v.id)
    // PUBLISHED rows must say where each half came from. Enforced here rather
    // than in validateVote so the pre-migration votes tombstoned inside
    // retractions[].original — which also go through validateVote — keep
    // validating without being retroactively annotated.
    must(
      v.provenance != null,
      `vote ${v.id} publishes no provenance: state where the outcome comes from ` +
        `and, if a per-bloc tally is published, where THAT comes from. ` +
        `Migrate with npx tsx scripts/migrate-vote-provenance.ts (items[${i}])`,
    )
    return v
  })

  // Lo retirado y devuelto se puede retirar otra vez: decir menos no se agota. En
  // vigor sólo hay una por votación y parte, y es siempre la última del libro.
  const seenRetractions = new Map<string, VoteRetraction>()
  const retractions: VoteRetraction[] = ((o.retractions as unknown[]) ?? []).map((r, i) => {
    const v = validateRetraction(r, i)
    const key = `${v.voteId}|${v.scope}`
    const anterior = seenRetractions.get(key)
    must(anterior == null || !isLiveRetraction(anterior), `duplicate retraction ${key}`)
    must(
      anterior?.revokedAt == null || anterior.revokedAt <= v.retractedAt,
      `las retiradas ${key} no están en orden: ${v.retractedAt} va detrás de una levantada el ` +
        `${anterior?.revokedAt}`,
    )
    seenRetractions.set(key, v)
    return v
  })

  const byId = new Map(items.map((it) => [it.id, it]))
  // Una retirada entera explica la ausencia también después de levantada: levantarla
  // no republica nada, y lo que se publique luego tiene que casar con lo corregido y
  // con las retiradas parciales, que siguen en vigor mientras tanto.
  // Con varias, el `Map` se queda con la última.
  const retiradasEnteras = new Map(
    retractions.filter((r) => r.scope === 'record').map((r) => [r.voteId, r]),
  )
  const esSuSello = (sello: VoteBreakdownRetractionStamp | undefined, r: VoteRetraction) =>
    sello?.reason === r.reason && sello.editor === r.editor && sello.retractedAt === r.retractedAt
  for (const r of retractions) {
    if (!isLiveRetraction(r)) continue
    if (r.scope === 'record') {
      // THE reappearance guard, and it sits on the WRITER, not on a checker
      // that runs later: `npm run pleno-vote` and `promote-vote` both go
      // through this function, so neither can put a withdrawn vote back
      // without an explicit, signed `retract-vote --unretract` first.
      must(
        !byId.has(r.voteId),
        `vote ${r.voteId} was retracted on ${r.retractedAt} by ${r.editor} but is ` +
          `published again in items[]. Republishing a withdrawn vote needs an ` +
          `explicit signed revocation: npm run retract-vote -- ${r.voteId} ` +
          `--unretract --reason "…" --editor "…"`,
      )
    } else if (r.scope === 'plazo') {
      const item = byId.get(r.voteId)
      if (item == null && retiradasEnteras.has(r.voteId)) continue
      must(
        item != null,
        `plazo retraction ${r.voteId} has no vote in items[] — withdrawing a ` +
          `deadline keeps the item published; use scope "record" to withdraw the whole vote`,
      )
      must(
        item.dueBy === undefined && item.dueByRetracted != null,
        `vote ${r.voteId} has a live plazo retraction but publishes a deadline again. ` +
          `Republishing it needs an explicit signed revocation: npm run retract-vote -- ` +
          `${r.voteId} --plazo --unretract --reason "…" --editor "…"`,
      )
      must(
        esSuSello(item.dueByRetracted, r),
        `el sello dueByRetracted de ${r.voteId} no dice lo que su retirada en retractions[]`,
      )
    } else {
      const item = byId.get(r.voteId)
      if (item == null && retiradasEnteras.has(r.voteId)) continue
      must(
        item != null,
        `breakdown retraction ${r.voteId} has no vote in items[] — withdrawing a ` +
          `tally keeps the item published; use scope "record" to withdraw the whole vote`,
      )
      must(
        item.votes.length === 0 && item.votesRetracted != null,
        `vote ${r.voteId} has a live breakdown retraction but publishes a tally again`,
      )
      must(
        esSuSello(item.votesRetracted, r),
        `el sello votesRetracted de ${r.voteId} no dice lo que su retirada en retractions[]`,
      )
    }
  }
  // The mirror direction: a stamp on an item must trace to a live ledger entry,
  // so hand-editing a stamp away — or in — cannot pass unrecorded.
  const liveBreakdowns = new Set(
    retractions.filter((r) => isLiveRetraction(r) && r.scope === 'breakdown').map((r) => r.voteId),
  )
  for (const it of items) {
    must(
      it.votesRetracted == null || liveBreakdowns.has(it.id),
      `vote ${it.id} carries a votesRetracted stamp with no live retraction in ` +
        `retractions[] — the withdrawn tuples would be unrecoverable`,
    )
  }
  const livePlazos = new Set(
    retractions.filter((r) => isLiveRetraction(r) && r.scope === 'plazo').map((r) => r.voteId),
  )
  for (const it of items) {
    must(
      it.dueByRetracted == null || livePlazos.has(it.id),
      `vote ${it.id} carries a dueByRetracted stamp with no live retraction in ` +
        `retractions[] — the withdrawn deadline would be unrecoverable`,
    )
  }

  // El libro de correcciones, y la guarda que lo hace valer en el ESCRITOR: un
  // desglose publicado que no coincide con la última corrección de su voto ha
  // cambiado sin dejar rastro. `pleno-vote`, `promote-vote`, `retract-vote` y
  // `corregir-voto` y `corregir-resultado` pasan todos por aquí.
  const corrections: VoteCorrection[] = ((o.corrections as unknown[]) ?? []).map(validateCorrection)
  const latestById = new Map<string, VoteCorrection>()
  for (const c of corrections) {
    const prev = latestById.get(c.voteId)
    must(
      prev == null || prev.correctedAt <= c.correctedAt,
      `las correcciones de ${c.voteId} no están en orden: ${c.correctedAt} va detrás de ` +
        `${prev?.correctedAt} — el libro sólo se amplía al final`,
    )
    latestById.set(c.voteId, c)
  }
  for (const [id, { correctedAt }] of latestById) {
    const item = byId.get(id)
    if (item == null) {
      must(
        retiradasEnteras.has(id),
        `la corrección de ${id} (${correctedAt}) no tiene voto en items[] ni una ` +
          `retirada entera que explique su ausencia`,
      )
      continue
    }
    // Lo mismo para el resultado y el título, cada uno con SU última corrección.
    const deResultado = correccionesDeResultado({ corrections }, id)
    // Cada «antes» es lo que dejó la corrección anterior de ese campo.
    for (const [antes, nuevo] of [
      ['originalOutcome', 'outcome'],
      ['originalTitle', 'title'],
    ] as const) {
      deResultado
        .filter((c) => c[nuevo] !== undefined)
        .forEach((c, i, cadena) =>
          must(
            i === 0 || c[antes] === cadena[i - 1][nuevo],
            `la corrección de ${id} (${c.correctedAt}) dice que antes decía «${c[antes]}», y la ` +
              `anterior dejó «${cadena[i - 1]?.[nuevo]}»`,
          ),
        )
    }
    const retirada = retiradasEnteras.get(id)
    if (retirada != null) exigirQueVuelvaIgual(item, retirada, corrections, retractions)
    const resultado = deResultado.filter((c) => c.outcome !== undefined).at(-1)
    must(
      resultado == null ||
        (item.outcome === resultado.outcome && item.sourceUrl === resultado.source.url),
      `el resultado de ${id}, o su fuente, difiere de su última corrección ` +
        `(${resultado?.correctedAt}). Sólo cambia con npm run corregir-resultado`,
    )
    const titulo = deResultado.filter((c) => c.title !== undefined).at(-1)
    must(
      titulo == null || item.title === titulo.title,
      `el título de ${id} difiere de su última corrección (${titulo?.correctedAt}). ` +
        `Sólo cambia con npm run corregir-resultado`,
    )
    const latest = latestCorrection({ corrections }, id)
    if (latest == null) continue
    // Un desglose retirado DESPUÉS de corregirse está en el libro de retiradas,
    // que guarda el corregido; aquí no hay tally que comparar. Retirar debilita, y
    // la corrección no puede bloquear la vía que debilita.
    if (item.votesRetracted != null) continue
    must(
      sameTally(latest.votes, item.votes) &&
        item.provenance?.breakdown?.url === latest.breakdownSource.url,
      `el desglose de ${id} difiere de su última corrección (${latest.correctedAt}). ` +
        `Un desglose publicado sólo cambia con npm run corregir-voto`,
    )
  }

  must(o.updates === undefined || Array.isArray(o.updates), 'updates must be an array when present')
  const updates = ((o.updates as unknown[]) ?? []).map(validateUpdate)
  for (const id of new Set(updates.map((u) => u.voteId))) {
    const suyas = updates.filter((u) => u.voteId === id)
    suyas.forEach((u, i) =>
      must(
        i === 0 || suyas[i - 1].updatedAt <= u.updatedAt,
        `las actualizaciones de ${id} no están en orden: el libro sólo se amplía al final`,
      ),
    )
    const item = byId.get(id)
    must(
      item != null || retiradasEnteras.has(id),
      `la actualización de ${id} no tiene voto en items[] ni una retirada entera que explique ` +
        `su ausencia`,
    )
    exigirCadena(
      id,
      suyas,
      corrections.filter((c) => c.voteId === id),
      item,
    )
  }

  const byOutcome: Record<VoteOutcome, number> = {
    aprobado: 0,
    rechazado: 0,
    retirado: 0,
    aplazado: 0,
  }
  const byPleno: Record<string, number> = {}
  for (const it of items) {
    byOutcome[it.outcome] += 1
    byPleno[it.plenoId] = (byPleno[it.plenoId] ?? 0) + 1
  }
  // Derived from the scope list, not spelled out: a new scope cannot be left
  // out of the count by forgetting this line.
  const retracted = Object.fromEntries(RETRACTION_SCOPES.map((s) => [s, 0])) as Record<
    VoteRetractionScope,
    number
  >
  for (const r of retractions) if (isLiveRetraction(r)) retracted[r.scope] += 1

  return {
    generatedAt: o.generatedAt as string,
    source: {
      description: String((o.source as Record<string, unknown>).description ?? ''),
      contract: String((o.source as Record<string, unknown>).contract ?? ''),
    },
    stats: { total: items.length, byOutcome, byPleno, retracted },
    items,
    retractions,
    corrections,
    // Sólo cuando hay alguna: un fichero sin ellas se vuelve a escribir igual.
    ...(updates.length > 0 ? { updates } : {}),
  }
}

// ── retraction: the pure half ────────────────────────────────────────────────
// A retraction is a WEAKENING. Every function below removes a claim from what
// readers see; none of them adds or alters one. `retractVoteBreakdown` and
// `retractVoteDueBy` are the only ones that write to a published row at all,
// and all they write is the signed reason what they withdrew is gone.
//
// IO, argument parsing and the re-validate-before-write live in
// scripts/retract-pleno-vote.ts, per this repo's parser/CLI split.

export class PlenoVoteRetractionError extends Error {}

function refuse(cond: unknown, msg: string | null): asserts cond {
  if (!cond) throw new PlenoVoteRetractionError(msg ?? '')
}

export interface RetractionSignature {
  reason: string
  editor: string
  /** ISO timestamp. Injected so callers and tests are deterministic. */
  at: string
}

function checkSignature({ reason, editor }: RetractionSignature) {
  refuse(
    reason.trim().length >= RETRACTION_REASON_MIN,
    `--reason must be ≥${RETRACTION_REASON_MIN} chars (got ${reason.trim().length})`,
  )
  refuse(editor.trim().length > 0, '--editor required: a retraction carries a curator signature')
}

/** Lo que vuelve al sitio o cambia en él lo firma una persona, y no una cuenta de rol. */
function firmaUnaPersona(sig: RetractionSignature) {
  checkSignature(sig)
  const rechazo = rechazoDeFirma(sig.editor)
  refuse(rechazo == null, `--editor: ${rechazo}`)
}

/** The live retraction for this id at this scope, if any. */
export function findLiveRetraction(
  snap: PlenoVotesSnapshot,
  voteId: string,
  scope: VoteRetractionScope,
): VoteRetraction | undefined {
  return snap.retractions.find(
    (r) => r.voteId === voteId && r.scope === scope && isLiveRetraction(r),
  )
}

/**
 * Withdraw a whole vote: it leaves `items[]` and its full content is tombstoned
 * into `retractions[]`.
 *
 * The caller must re-validate the result before writing — `validateSnapshot`
 * recomputes `stats` and enforces the reappearance invariant.
 */
export function retractVoteRecord(
  snap: PlenoVotesSnapshot,
  voteId: string,
  sig: RetractionSignature,
): PlenoVotesSnapshot {
  checkSignature(sig)
  const target = snap.items.find((v) => v.id === voteId)
  refuse(
    target != null,
    `vote "${voteId}" is not published in items[] — nothing to retract` +
      (findLiveRetraction(snap, voteId, 'record') ? ' (it is already retracted)' : ''),
  )
  return {
    ...snap,
    items: snap.items.filter((v) => v.id !== voteId),
    retractions: [
      ...snap.retractions,
      {
        voteId,
        scope: 'record',
        reason: sig.reason.trim(),
        editor: sig.editor.trim(),
        retractedAt: sig.at,
        original: target,
        originalVotes: null,
      },
    ],
  }
}

/**
 * Withdraw ONLY the per-bloc tally. Item number, title, outcome, expediente,
 * plazo and source stay published — they are what the cited source actually
 * carries. The tuples are tombstoned and the row is stamped so the surfaces can
 * say the breakdown was withdrawn instead of leaving a silent hole.
 */
export function retractVoteBreakdown(
  snap: PlenoVotesSnapshot,
  voteId: string,
  sig: RetractionSignature,
): PlenoVotesSnapshot {
  checkSignature(sig)
  const target = snap.items.find((v) => v.id === voteId)
  refuse(target != null, `vote "${voteId}" is not published in items[] — nothing to retract`)
  refuse(
    target.votes.length > 0,
    `vote "${voteId}" publishes no per-bloc breakdown — nothing to withdraw`,
  )
  const stamp: VoteBreakdownRetractionStamp = {
    reason: sig.reason.trim(),
    editor: sig.editor.trim(),
    retractedAt: sig.at,
  }
  const { votes: originalVotes, ...rest } = target
  // The tally's citation leaves with the tally. Leaving `provenance.breakdown`
  // behind would cite a source for something the page no longer shows; the
  // ledger keeps it so a revocation can put both back together.
  const originalBreakdownSource = target.provenance?.breakdown ?? null
  const withdrawnProvenance = target.provenance
    ? { outcome: target.provenance.outcome, breakdown: null }
    : undefined
  return {
    ...snap,
    items: snap.items.map((v) =>
      v.id === voteId
        ? {
            ...rest,
            ...(withdrawnProvenance ? { provenance: withdrawnProvenance } : {}),
            votes: [],
            votesRetracted: stamp,
          }
        : v,
    ),
    retractions: [
      ...snap.retractions,
      {
        voteId,
        scope: 'breakdown',
        reason: stamp.reason,
        editor: stamp.editor,
        retractedAt: sig.at,
        original: null,
        originalVotes,
        originalBreakdownSource,
      },
    ],
  }
}

/**
 * Withdraw ONLY the deadline. The row, its outcome, its tally and their sources
 * stay published — they are what the cited sources carry. The date and its
 * clause are tombstoned and the row is stamped, so the plazo stops driving the
 * «plazos vencidos» flag and the ledger still says what readers were told.
 */
export function retractVoteDueBy(
  snap: PlenoVotesSnapshot,
  voteId: string,
  sig: RetractionSignature,
): PlenoVotesSnapshot {
  checkSignature(sig)
  const target = snap.items.find((v) => v.id === voteId)
  refuse(target != null, `vote "${voteId}" is not published in items[] — nothing to retract`)
  refuse(
    target.dueBy != null && target.dueBySource != null,
    `vote "${voteId}" publishes no plazo — nothing to withdraw` +
      (findLiveRetraction(snap, voteId, 'plazo') ? ' (it is already withdrawn)' : ''),
  )
  const stamp: VoteBreakdownRetractionStamp = {
    reason: sig.reason.trim(),
    editor: sig.editor.trim(),
    retractedAt: sig.at,
  }
  const { dueBy, dueBySource, ...rest } = target
  return {
    ...snap,
    items: snap.items.map((v) => (v.id === voteId ? { ...rest, dueByRetracted: stamp } : v)),
    retractions: [
      ...snap.retractions,
      {
        voteId,
        scope: 'plazo',
        reason: stamp.reason,
        editor: stamp.editor,
        retractedAt: sig.at,
        original: null,
        originalVotes: null,
        originalPlazo: { dueBy: dueBy as string, dueBySource: dueBySource as string },
      },
    ],
  }
}

/** Lo que desmentiría al resultado si el desglose retirado en `r` volviera. */
const elQueVolveria = (fila: PlenoVote, r: VoteRetraction, escanosEn: EscanosEn) =>
  contradiceElReparto(fila.outcome, r.originalVotes ?? [], escanosEn(fila.plenoDate))

/**
 * Lift a retraction so a corrected record can be published again.
 *
 * The ledger entry is STAMPED, never removed: the id's history stays legible
 * and the act of returning it to publication is itself signed and dated. For a
 * `breakdown` revocation the stamp also comes off the row, which re-opens the
 * `votes` non-empty rule — so the very next `npm run pleno-vote` must supply a
 * real tally rather than leave an unexplained hole.
 */
export function revokeRetraction(
  snap: PlenoVotesSnapshot,
  voteId: string,
  scope: VoteRetractionScope,
  sig: RetractionSignature,
  escanosEn: EscanosEn = SIN_CORPORACION,
): PlenoVotesSnapshot {
  firmaUnaPersona(sig)
  const live = findLiveRetraction(snap, voteId, scope)
  refuse(live != null, `no live ${scope} retraction for "${voteId}"`)
  // Sin fila no hay adónde devolverlo: la entrada quedaría levantada, y la fila
  // volvería con un sello sin retirada que lo respalde.
  const publicada = snap.items.find((v) => v.id === voteId)
  refuse(
    scope === 'record' || publicada != null,
    `la votación "${voteId}" está retirada entera: su ${scope === 'plazo' ? 'plazo' : 'desglose'} ` +
      `sólo se devuelve con la votación publicada. Levanta antes la retirada entera con ` +
      `retract-vote --unretract y publica la fila de retractions[].original`,
  )
  // Restoring a tally re-asserts «this is how each group voted», so it has to
  // come back with the citation it was withdrawn with. The three entries
  // written before 2026-08-05 have none — they were retracted precisely
  // because their breakdown had no source that carried it — so a revocation
  // there stops here rather than republishing an uncited tally.
  if (scope === 'breakdown' && (live.originalVotes?.length ?? 0) > 0) {
    refuse(
      live.originalBreakdownSource != null,
      `the withdrawn tally for "${voteId}" was recorded without a breakdown source ` +
        `(retracted ${live.retractedAt}), so revoking would republish an uncited ` +
        `breakdown — the defect this ledger exists to record. It stays withdrawn: no ` +
        `command publishes it, because pleno-vote refuses a tally whose retraction is live.`,
    )
  }
  // Simétrico con el desglose: sin la fecha archivada, revocar quitaría el
  // sello y no devolvería nada, así que la fila se quedaría sin plazo Y sin
  // lápida — y `validateSnapshot` la aceptaría, porque la entrada ya estaría
  // revocada. El CLI no puede llegar aquí (`validateRetraction` exige
  // `originalPlazo`), pero este paso está exportado y lo puede llamar un
  // fichero escrito a mano.
  if (scope === 'plazo') {
    refuse(
      live.originalPlazo != null,
      `the withdrawn plazo for "${voteId}" was recorded without originalPlazo ` +
        `(retracted ${live.retractedAt}), so revoking would drop the stamp and restore ` +
        `nothing. It stays withdrawn: no command publishes it.`,
    )
  }
  if (scope === 'breakdown' && publicada) {
    const desmiente = elQueVolveria(publicada, live, escanosEn)
    refuse(
      desmiente == null,
      desmiente &&
        `con el desglose de vuelta, ${DESMENTIDO(voteId, desmiente)}. Si lo que está mal es el ` +
          `resultado, corrígelo antes con npm run corregir-resultado; si es el desglose, se queda ` +
          `retirado`,
    )
  }
  return {
    ...snap,
    items:
      scope === 'breakdown'
        ? snap.items.map((v) => {
            if (v.id !== voteId) return v
            const { votesRetracted: _dropped, ...rest } = v
            return {
              ...rest,
              ...(rest.provenance && live.originalBreakdownSource
                ? {
                    provenance: {
                      outcome: rest.provenance.outcome,
                      breakdown: live.originalBreakdownSource,
                    },
                  }
                : {}),
              votes: live.originalVotes ?? [],
            }
          })
        : scope === 'plazo'
          ? snap.items.map((v) => {
              if (v.id !== voteId) return v
              const { dueByRetracted: _dropped, ...rest } = v
              return {
                ...rest,
                ...(live.originalPlazo
                  ? {
                      dueBy: live.originalPlazo.dueBy,
                      dueBySource: live.originalPlazo.dueBySource,
                    }
                  : {}),
              }
            })
          : snap.items,
    retractions: snap.retractions.map((r) =>
      r === live
        ? {
            ...r,
            revokedAt: sig.at,
            revokedBy: sig.editor.trim(),
            revokedReason: sig.reason.trim(),
          }
        : r,
    ),
  }
}

// ── corrección: la mitad pura ────────────────────────────────────────────────
// A diferencia de las retiradas, esto SÍ cambia lo que se publica sobre cómo
// votaron grupos con nombre: es nivel C, lo ejecuta y lo firma un curador
// (`npm run corregir-voto`), nunca un proceso. Por eso no sustituye nada sin
// dejar en el libro lo que había y de dónde sale lo nuevo.

/** Las correcciones del resultado o del título de `voteId`, de la primera a la última. */
export const correccionesDeResultado = (
  snap: Pick<PlenoVotesSnapshot, 'corrections'>,
  voteId: string,
): VoteOutcomeCorrection[] =>
  (snap.corrections ?? []).filter(esCorreccionDeResultado).filter((c) => c.voteId === voteId)

/** La última corrección del desglose de `voteId`, o null si nunca se corrigió. */
export function latestCorrection(
  snap: Pick<PlenoVotesSnapshot, 'corrections'>,
  voteId: string,
): VoteBreakdownCorrection | null {
  return (
    (snap.corrections ?? [])
      .filter((c): c is VoteBreakdownCorrection => !esCorreccionDeResultado(c))
      .filter((c) => c.voteId === voteId)
      .at(-1) ?? null
  )
}

/**
 * ¿Lleva la votación a la vista algo corregido? El resultado, el título o el
 * desglose; éste, sólo mientras esté publicado.
 */
export const estaCorregida = (
  snap: Pick<PlenoVotesSnapshot, 'corrections'>,
  voto: { id: string; votesRetracted?: unknown },
): boolean =>
  correccionesDeResultado(snap, voto.id).length > 0 ||
  (voto.votesRetracted == null && latestCorrection(snap, voto.id) != null)

/**
 * Sustituir el desglose publicado de `voteId` por otro, citado a una fuente que
 * publica desglose, y anotar la sustitución en `corrections[]`.
 *
 * El resultado y su fuente no se tocan: corregir quién votó qué no es corregir
 * si se aprobó. Quien llama revalida la instantánea entera antes de escribir.
 */
export function correctVoteBreakdown(
  snap: PlenoVotesSnapshot,
  voteId: string,
  input: { votes: VoteByBloc[]; breakdownSource: VoteSourceRef },
  sig: RetractionSignature,
  escanosEn: EscanosEn = SIN_CORPORACION,
): PlenoVotesSnapshot {
  checkSignature(sig)
  const target = snap.items.find((v) => v.id === voteId)
  refuse(target != null, `el voto "${voteId}" no está publicado en items[] — nada que corregir`)
  const retirado = findLiveRetraction(snap, voteId, 'breakdown')
  if (retirado != null) {
    // El consejo tiene que servir: `revokeRetraction` no devuelve un desglose sin
    // fuente, ni uno que desmienta el resultado publicado.
    const noVuelve = elQueVolveria(target, retirado, escanosEn)
    throw new PlenoVoteRetractionError(
      `el desglose de "${voteId}" está retirado` +
        (retirado.originalBreakdownSource == null
          ? `, y se archivó sin fuente, así que ninguna orden lo devuelve ni lo corrige: se queda retirado`
          : noVuelve != null
            ? `, y no se puede devolver para corregirlo: con él, ${DESMENTIDO(voteId, noVuelve)}. Si lo ` +
              `que está mal es el resultado, corrígelo con npm run corregir-resultado, y entonces ` +
              `devuélvelo; si es el desglose, se queda retirado`
            : ` — devuélvelo antes con retract-vote --unretract --breakdown, y corrígelo después`),
    )
  }
  // Un primer desglose no es una corrección: no hay nada que archivar en
  // `originalVotes`, y el libro diría que se corrigió lo que nunca se publicó.
  // `validateSnapshot` no deja publicar `votes: []` sin su retirada, pero esta
  // función está exportada y la puede llamar una instantánea sin validar.
  refuse(
    target.votes.length > 0,
    `"${voteId}": no hay desglose publicado que corregir; publícalo con npm run pleno-vote -- --file`,
  )
  const { kind, url } = input.breakdownSource
  refuse(
    BREAKDOWN_SOURCE_KINDS.includes(kind),
    `la fuente "${kind}" no publica desglose por grupos; cita el acta. ` +
      `Admitidas: ${BREAKDOWN_SOURCE_KINDS.join(', ')}`,
  )
  const deLaUrl = voteSourceKindForUrl(url)
  refuse(
    deLaUrl === kind,
    `la fuente dice ser "${kind}" pero su url (${url}) es ` +
      `${deLaUrl == null ? 'de un sitio que no se reconoce' : `"${deLaUrl}"`}`,
  )
  refuse(
    input.votes.length > 0,
    `el desglose nuevo de "${voteId}" está vacío; para quitarlo, retract-vote --breakdown`,
  )
  refuse(
    !sameTally(input.votes, target.votes),
    `el desglose no cambia: "${voteId}" ya publica exactamente esas tuplas`,
  )
  const desmiente = contradiceElReparto(target.outcome, input.votes, escanosEn(target.plenoDate))
  refuse(
    desmiente == null,
    desmiente &&
      `con ese desglose, ${DESMENTIDO(voteId, desmiente)}. Si el desglose es el que dice el acta, ` +
        `corrige antes el resultado con npm run corregir-resultado`,
  )
  const correction: VoteBreakdownCorrection = {
    voteId,
    correctedAt: sig.at,
    editor: sig.editor.trim(),
    reason: sig.reason.trim(),
    originalVotes: target.votes,
    originalBreakdownSource: target.provenance?.breakdown ?? null,
    votes: input.votes.map((v) => ({ ...v })),
    breakdownSource: input.breakdownSource,
  }
  return {
    ...snap,
    items: snap.items.map((v) =>
      v.id === voteId
        ? {
            ...v,
            votes: correction.votes,
            ...(v.provenance
              ? { provenance: { outcome: v.provenance.outcome, breakdown: input.breakdownSource } }
              : {}),
          }
        : v,
    ),
    corrections: [...(snap.corrections ?? []), correction],
  }
}

/**
 * Corregir el resultado publicado de `voteId`, su título o los dos, citado a un
 * documento del Ayuntamiento, y anotarlo en `corrections[]`.
 *
 * El reparto, su fuente y el plazo no se tocan. Con el resultado cambia la fuente
 * que se cita para él; con el título solo, no: la fila diría que el resultado se
 * ha leído en un documento en el que nadie lo ha mirado. Quien llama revalida la
 * instantánea entera antes de escribir.
 */
export function correctVoteOutcome(
  snap: PlenoVotesSnapshot,
  voteId: string,
  input: { outcome?: VoteOutcome; title?: string; source: VoteSourceRef },
  sig: RetractionSignature,
  escanosEn: EscanosEn = SIN_CORPORACION,
): PlenoVotesSnapshot {
  checkSignature(sig)
  const { outcome, source } = input
  const title = input.title?.trim()
  refuse(
    findLiveRetraction(snap, voteId, 'record') == null,
    `la votación "${voteId}" está retirada: no hay nada publicado que corregir`,
  )
  const target = snap.items.find((v) => v.id === voteId)
  refuse(target != null, `la votación "${voteId}" no está publicada en items[]`)
  refuse(target.provenance != null, `"${voteId}" no dice de dónde sale su resultado`)
  refuse(
    outcome !== undefined || title !== undefined,
    'di qué se corrige: el resultado o el título',
  )
  refuse(outcome !== target.outcome, `no cambia nada: "${voteId}" ya dice «${target.outcome}»`)
  refuse(title !== target.title, `no cambia nada: "${voteId}" ya lleva ese título`)
  refuse(
    OFFICIAL_OUTCOME_KINDS.includes(source.kind),
    `la fuente "${source.kind}" no corrige un resultado publicado. ` +
      `Admitidas: ${OFFICIAL_OUTCOME_KINDS.join(', ')}`,
  )
  const deLaUrl = voteSourceKindForUrl(source.url)
  refuse(
    deLaUrl === source.kind,
    `la fuente dice ser "${source.kind}" pero su url (${source.url}) es ` +
      `${deLaUrl == null ? 'de un sitio que no se reconoce' : `"${deLaUrl}"`}`,
  )
  const desmiente = outcome
    ? contradiceElReparto(outcome, target.votes, escanosEn(target.plenoDate))
    : null
  refuse(
    desmiente == null,
    desmiente &&
      `el reparto publicado de "${voteId}" tiene ${cuentasDe(desmiente)}. Si está mal, corrígelo ` +
        `antes con npm run corregir-voto`,
  )
  const correction: VoteOutcomeCorrection = {
    scope: 'resultado',
    voteId,
    correctedAt: sig.at,
    editor: sig.editor.trim(),
    reason: sig.reason.trim(),
    ...(outcome !== undefined ? { originalOutcome: target.outcome, outcome } : {}),
    ...(title !== undefined ? { originalTitle: target.title, title } : {}),
    originalSource: target.provenance.outcome,
    source,
  }
  const nueva: PlenoVote = {
    ...target,
    ...(title !== undefined ? { title } : {}),
    ...(outcome !== undefined
      ? {
          outcome,
          provenance: { outcome: source, breakdown: target.provenance.breakdown },
          sourceUrl: source.url,
          sourcePublisher: source.publisher,
          retrievedAt: source.retrievedAt,
        }
      : {}),
  }
  return {
    ...snap,
    items: snap.items.map((v) => (v.id === voteId ? nueva : v)),
    corrections: [...(snap.corrections ?? []), correction],
  }
}

/**
 * Sustituir la fila publicada de `entrante.id` por `entrante` cuando sólo cambian
 * `CAMPOS_ACTUALIZABLES`, y anotar cada cambio en `updates[]`. Quien llama revalida
 * la instantánea entera antes de escribir.
 */
export function updateVote(
  snap: PlenoVotesSnapshot,
  entrante: PlenoVote,
  sig: RetractionSignature,
): PlenoVotesSnapshot {
  firmaUnaPersona(sig)
  const target = snap.items.find((v) => v.id === entrante.id)
  refuse(target != null, `la votación "${entrante.id}" no está publicada en items[]`)
  refuse(sameTally(target.votes, entrante.votes), `el reparto de "${entrante.id}" no es el mismo`)
  const changes = cambiosEntreFilas(target, entrante)
  refuse(changes.length > 0, `no cambia nada en "${entrante.id}"`)
  const ajeno = changes.find((c) => !CAMPOS_ACTUALIZABLES.has(c.field))
  refuse(ajeno === undefined, `«${ajeno?.field}» no se actualiza por esta vía`)
  for (const { field, after } of changes) {
    const rechazo = field.endsWith('.verifiedBy') && after !== null ? rechazoDeFirma(after) : null
    refuse(!rechazo, `${field}: ${rechazo}`)
  }
  return {
    ...snap,
    items: snap.items.map((v) => (v.id === entrante.id ? entrante : v)),
    updates: [
      ...(snap.updates ?? []),
      {
        voteId: entrante.id,
        updatedAt: sig.at,
        editor: sig.editor.trim(),
        reason: sig.reason.trim(),
        changes,
      },
    ],
  }
}

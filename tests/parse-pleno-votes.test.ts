import { describe, it, expect } from 'vitest'
import {
  validateVote,
  validateSnapshot,
  assertDerivationGraphIsSane,
  isIndependentlyVerified,
  isIndependentVerificationSource,
  voteSourceDerivedFrom,
  PlenoVoteValidationError,
  BREAKDOWN_SOURCE_KINDS,
  OUTCOME_SOURCE_KINDS,
  VOTE_SOURCE_KINDS,
  VOTE_SOURCE_KIND_IDS,
  procedenciaDeUnDocumento,
  voteSourceKindForUrl,
} from '../src/scraper/pleno-votes'

const baseVote = {
  id: 'k4olcs-03',
  plenoId: 'k4olcs',
  plenoDate: '2026-04-20',
  itemNumber: 3,
  title: 'Aprobación inicial del presupuesto municipal para 2026',
  outcome: 'aprobado',
  votes: [
    { bloc: 'PSOE', direction: 'a_favor', seats: 11 },
    { bloc: 'PP', direction: 'en_contra', seats: 7 },
    { bloc: 'VOX', direction: 'abstencion', seats: 2 },
    { bloc: 'Compromís', direction: 'a_favor', seats: 1 },
  ],
  department: 'Hacienda',
  expediente: '4305/2026/GEN',
  sourceUrl: 'http://www.ribarroja.es/plenos/2026/acta-20-abril',
  sourcePublisher: 'Ayuntamiento de Riba-roja de Túria',
  retrievedAt: '2026-04-20',
  // An acta is the one source kind that publishes BOTH the outcome and the
  // per-bloc tally, so this fixture cites it for both.
  provenance: {
    outcome: {
      kind: 'acta',
      url: 'http://www.ribarroja.es/plenos/2026/acta-20-abril',
      publisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: '2026-04-20',
      verification: 'sin-verificar',
    },
    breakdown: {
      kind: 'acta',
      url: 'http://www.ribarroja.es/plenos/2026/acta-20-abril',
      publisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: '2026-04-20',
      verification: 'sin-verificar',
    },
  },
}

describe('pleno-votes validator', () => {
  it('accepts a well-formed vote', () => {
    const v = validateVote(baseVote)
    expect(v.id).toBe('k4olcs-03')
    expect(v.votes).toHaveLength(4)
    expect(v.outcome).toBe('aprobado')
  })

  it('rejects invalid id format', () => {
    expect(() => validateVote({ ...baseVote, id: 'INVALID' })).toThrow(PlenoVoteValidationError)
  })

  it('rejects non-ISO plenoDate', () => {
    expect(() => validateVote({ ...baseVote, plenoDate: '20/04/2026' })).toThrow(/ISO/)
  })

  it('rejects title shorter than 20 chars', () => {
    expect(() => validateVote({ ...baseVote, title: 'Corto' })).toThrow(/20 chars/)
  })

  it('rejects outcome outside enum', () => {
    expect(() => validateVote({ ...baseVote, outcome: 'quizas' })).toThrow(/outcome/)
  })

  it('rejects bloc outside enum', () => {
    expect(() =>
      validateVote({ ...baseVote, votes: [{ bloc: 'PODEMOS', direction: 'a_favor' }] }),
    ).toThrow(/bloc/)
  })

  it('rejects duplicate blocs in votes array', () => {
    expect(() =>
      validateVote({
        ...baseVote,
        votes: [
          { bloc: 'PSOE', direction: 'a_favor' },
          { bloc: 'PSOE', direction: 'en_contra' },
        ],
      }),
    ).toThrow(/listed more than once/)
  })

  it('rejects invalid direction', () => {
    expect(() =>
      validateVote({ ...baseVote, votes: [{ bloc: 'PSOE', direction: 'maybe' }] }),
    ).toThrow(/direction/)
  })

  it('rejects non-http source URL', () => {
    expect(() => validateVote({ ...baseVote, sourceUrl: 'file:///tmp/acta.pdf' })).toThrow(/http/)
  })

  it('rejects empty votes array', () => {
    expect(() => validateVote({ ...baseVote, votes: [] })).toThrow(/non-empty/)
  })

  it('rejects negative or non-integer seats', () => {
    expect(() =>
      validateVote({ ...baseVote, votes: [{ bloc: 'PSOE', direction: 'a_favor', seats: -1 }] }),
    ).toThrow(/seats/)
    expect(() =>
      validateVote({ ...baseVote, votes: [{ bloc: 'PSOE', direction: 'a_favor', seats: 1.5 }] }),
    ).toThrow(/seats/)
  })

  it('aggregates stats correctly in a snapshot', () => {
    const snap = validateSnapshot({
      generatedAt: '2026-04-20T00:00:00Z',
      source: {
        description: 'Curated from published actas',
        contract: 'Human-edited; CLI-validated',
      },
      items: [
        baseVote,
        { ...baseVote, id: 'k4olcs-04', itemNumber: 4, outcome: 'rechazado' },
        { ...baseVote, id: 'ma87e0-01', itemNumber: 1, plenoId: 'ma87e0', plenoDate: '2026-03-16' },
      ],
    })
    expect(snap.stats.total).toBe(3)
    expect(snap.stats.byOutcome.aprobado).toBe(2)
    expect(snap.stats.byOutcome.rechazado).toBe(1)
    expect(snap.stats.byPleno.k4olcs).toBe(2)
    expect(snap.stats.byPleno.ma87e0).toBe(1)
  })

  it('rejects duplicate ids at the snapshot level', () => {
    expect(() =>
      validateSnapshot({
        generatedAt: '2026-04-20T00:00:00Z',
        source: { description: '', contract: '' },
        items: [baseVote, baseVote],
      }),
    ).toThrow(/duplicate id/)
  })

  it('accepts an empty snapshot (no votes registered yet)', () => {
    const snap = validateSnapshot({
      generatedAt: '2026-04-20T00:00:00Z',
      source: { description: 'empty', contract: 'empty' },
      items: [],
    })
    expect(snap.stats.total).toBe(0)
    expect(snap.items).toEqual([])
  })

  it('accepts dueBy when accompanied by a ≥20-char dueBySource verbatim clause', () => {
    const v = validateVote({
      ...baseVote,
      dueBy: '2026-10-20',
      dueBySource: 'con plazo de ejecución de 6 meses desde la aprobación',
    })
    expect(v.dueBy).toBe('2026-10-20')
    expect(v.dueBySource).toMatch(/plazo de ejecución/)
  })

  it('rejects dueBy without dueBySource (libel guardrail)', () => {
    expect(() => validateVote({ ...baseVote, dueBy: '2026-10-20' })).toThrow(/dueBySource/)
  })

  it('rejects dueBy with a too-short dueBySource', () => {
    expect(() => validateVote({ ...baseVote, dueBy: '2026-10-20', dueBySource: 'corto' })).toThrow(
      /≥20|20 chars/,
    )
  })

  it('rejects non-ISO dueBy', () => {
    expect(() =>
      validateVote({
        ...baseVote,
        dueBy: '20/10/2026',
        dueBySource: 'con plazo de ejecución de 6 meses desde la aprobación',
      }),
    ).toThrow(/ISO/)
  })
})

/**
 * A vote asserts two facts — «se aprobó» and «PSOE a favor, PP en contra» — and
 * until 2026-08-05 both hung off one `sourceUrl` that, on all 17 published
 * rows, pointed at regmeet. regmeet publishes the orden del día and the result
 * and NO per-bloc tally at all, so half of every row was attributed to a
 * document that does not contain it. `check:citations` could not see it: the
 * URL resolves, it simply does not carry the claim.
 *
 * These pin the guard where it belongs — on the writer. Every CLI runs
 * `validateSnapshot` before it writes, so the combination below cannot be
 * committed by a curator, a promotion or a merge.
 */
describe('provenance: one citation per claim', () => {
  const regmeetUrl = 'https://regmeet.com/aytoribarroja/participaciones/abc?idioma=castellano'
  const transcriptRef = {
    kind: 'transcripcion',
    url: '/data/pleno-transcripts/k4olcs.txt',
    publisher: 'CivicPulse — transcripción automática (Whisper) de la sesión',
    retrievedAt: '2026-08-01',
    verification: 'sin-verificar',
  }
  const regmeetRef = {
    kind: 'regmeet',
    url: regmeetUrl,
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: '2026-06-24',
    verification: 'sin-verificar',
  }
  const onRegmeet = { ...baseVote, sourceUrl: regmeetUrl }
  /** A citation with no `verification` of its own: it IS the check, not a claim
   *  waiting to be checked. */
  const actaCitation = {
    kind: 'acta',
    url: 'https://ribarroja.es/files/migrate/9001/filesGroup/acta-k4olcs.pdf',
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: '2026-08-09',
  }

  it('derives the allowed kinds from the capability table rather than a copy', () => {
    // The list a checker imports must be a function of the table, not a hand
    // -kept twin of it — the failure mode in docs/DATA_INTEGRITY.md rule 1.
    expect([...BREAKDOWN_SOURCE_KINDS].sort()).toEqual(
      VOTE_SOURCE_KIND_IDS.filter((k) => VOTE_SOURCE_KINDS[k].publishesBreakdown).sort(),
    )
    // …and the fact that makes this whole split necessary.
    expect(BREAKDOWN_SOURCE_KINDS).not.toContain('regmeet')
    expect(OUTCOME_SOURCE_KINDS).toContain('regmeet')
    // No kind may be inert in both roles: that would be a source nothing can cite.
    for (const k of VOTE_SOURCE_KIND_IDS) {
      expect(BREAKDOWN_SOURCE_KINDS.includes(k) || OUTCOME_SOURCE_KINDS.includes(k)).toBe(true)
    }
  })

  it('REFUSES a per-bloc breakdown attributed to regmeet — the original defect', () => {
    expect(() =>
      validateVote({
        ...onRegmeet,
        provenance: { outcome: regmeetRef, breakdown: regmeetRef },
      }),
    ).toThrow(/does not publish a per-bloc breakdown/)
  })

  it('accepts regmeet for the outcome and the transcript for the breakdown', () => {
    const v = validateVote({
      ...onRegmeet,
      provenance: { outcome: regmeetRef, breakdown: transcriptRef },
    })
    expect(v.provenance?.outcome.kind).toBe('regmeet')
    expect(v.provenance?.breakdown?.kind).toBe('transcripcion')
    // The field must survive the validator's rebuild — a citation silently
    // dropped on the way through is the same as no citation.
    expect(v.provenance?.breakdown?.url).toBe('/data/pleno-transcripts/k4olcs.txt')
  })

  it('refuses a published tally with no breakdown citation', () => {
    expect(() =>
      validateVote({ ...onRegmeet, provenance: { outcome: regmeetRef, breakdown: null } }),
    ).toThrow(/must name the source that carries it/)
  })

  it('refuses a breakdown citation with no tally to support', () => {
    expect(() =>
      validateVote({
        ...onRegmeet,
        votes: [],
        votesRetracted: {
          reason: 'el desglose procedía de una transcripción sin cotejar',
          editor: 'Curator',
          retractedAt: '2026-08-05T00:00:00.000Z',
        },
        provenance: { outcome: regmeetRef, breakdown: transcriptRef },
      }),
    ).toThrow(/no per-bloc tally is published/)
  })

  it('refuses an outcome citation that disagrees with sourceUrl', () => {
    expect(() =>
      validateVote({
        ...onRegmeet,
        provenance: {
          outcome: { ...regmeetRef, url: 'https://regmeet.com/aytoribarroja/otra-cosa' },
          breakdown: transcriptRef,
        },
      }),
    ).toThrow(/the outcome has one source, not two/)
  })

  it('gates "verificado" behind a verbatim quote and a signature', () => {
    const verified = { ...transcriptRef, verification: 'verificado' }
    expect(() =>
      validateVote({ ...onRegmeet, provenance: { outcome: regmeetRef, breakdown: verified } }),
    ).toThrow(/verbatim quote/)
    expect(() =>
      validateVote({
        ...onRegmeet,
        provenance: {
          outcome: regmeetRef,
          breakdown: { ...verified, quote: 'tretze vots en contra i huit a favor' },
        },
      }),
    ).toThrow(/verifiedBy/)
    const ok = validateVote({
      ...onRegmeet,
      provenance: {
        outcome: regmeetRef,
        breakdown: {
          ...verified,
          quote: 'tretze vots en contra i huit a favor',
          verifiedBy: 'Sergei Lutchenko',
          verifiedAgainst: actaCitation,
        },
      },
    })
    expect(ok.provenance?.breakdown?.verification).toBe('verificado')
  })

  it('refuses a signature beside a claim that is NOT marked verified', () => {
    // Otherwise a row could carry a curator's name while still declaring
    // itself unchecked — a verification that did not happen, in writing.
    expect(() =>
      validateVote({
        ...onRegmeet,
        provenance: {
          outcome: regmeetRef,
          breakdown: { ...transcriptRef, verifiedBy: 'Sergei Lutchenko' },
        },
      }),
    ).toThrow(/not marked "verificado"/)
  })

  it('requires provenance on every PUBLISHED row, but not on a tombstoned one', () => {
    // Published: refused.
    expect(() =>
      validateSnapshot({
        generatedAt: '2026-08-05T00:00:00.000Z',
        source: { description: 'x', contract: 'y' },
        items: [baseVote2WithoutProvenance()],
      }),
    ).toThrow(/publishes no provenance/)

    // Tombstoned inside retractions[]: accepted unchanged. The three entries
    // written before the migration must never be re-annotated — a ledger that
    // gets edited after the fact records nothing.
    const snap = validateSnapshot({
      generatedAt: '2026-08-05T00:00:00.000Z',
      source: { description: 'x', contract: 'y' },
      items: [],
      retractions: [
        {
          voteId: 'k4olcs-03',
          scope: 'record',
          reason: 'la transcripción invierte las direcciones publicadas en este punto',
          editor: 'Curator',
          retractedAt: '2026-08-05T00:00:00.000Z',
          original: baseVote2WithoutProvenance(),
          originalVotes: null,
        },
      ],
    })
    expect(snap.retractions[0].original?.provenance).toBeUndefined()
  })

  function baseVote2WithoutProvenance() {
    const { provenance: _dropped, ...rest } = baseVote
    return rest
  }
})

/**
 * «verificado» has to be a check, not a re-read.
 *
 * The reproducer is tiny and it shipped: flip `verification` on the transcript
 * ref a tally was read off, add any 20 characters of that same transcript and a
 * name, and the validator passed, check:relations went green, and every surface
 * told the reader the tally had been cotejado. The gate asked for a quote and a
 * signature and never for a second document.
 *
 * Every rejection below is paired with an acceptance of the SAME shape, because
 * "rejects everything" would satisfy a rejection-only suite. That is the pattern
 * docs/DATA_INTEGRITY.md was written about.
 */
describe('provenance: a verification must be independent of what it verifies', () => {
  const regmeetUrl = 'https://regmeet.com/aytoribarroja/participaciones/abc?idioma=castellano'
  const onRegmeet = { ...baseVote, sourceUrl: regmeetUrl }
  const regmeetRef = {
    kind: 'regmeet',
    url: regmeetUrl,
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: '2026-06-24',
    verification: 'sin-verificar',
  }
  const transcriptUrl = '/data/pleno-transcripts/k4olcs.txt'
  /** The tally's own origin, marked checked — quote and signature supplied. */
  const selfVerified = {
    kind: 'transcripcion',
    url: transcriptUrl,
    publisher: 'CivicPulse — transcripción automática (Whisper) de la sesión',
    retrievedAt: '2026-08-01',
    verification: 'verificado',
    quote: 'tretze vots en contra i huit a favor',
    verifiedBy: 'Sergei Lutchenko',
  }
  const cite = (kind: string, url: string) => ({
    kind,
    url,
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: '2026-08-09',
  })
  const actaCite = cite('acta', 'https://ribarroja.es/files/migrate/9001/filesGroup/acta.pdf')
  const videoCite = cite('video', 'https://youtu.be/abcdefghijk')

  const breakdown = (ref: unknown) =>
    validateVote({ ...onRegmeet, provenance: { outcome: regmeetRef, breakdown: ref } })

  it('accepts a breakdown cotejado against the acta — the positive control', () => {
    // Without this, every rejection below is also satisfied by a rule that
    // refuses all verification, which would be a different defect.
    const v = breakdown({ ...selfVerified, verifiedAgainst: actaCite })
    expect(v.provenance?.breakdown?.verification).toBe('verificado')
    expect(v.provenance?.breakdown?.verifiedAgainst?.kind).toBe('acta')
    // The citation must survive the validator's rebuild: a `verifiedAgainst`
    // silently dropped on the way through turns back into the unqualified
    // "verified" flag this field exists to replace.
    expect(v.provenance?.breakdown?.verifiedAgainst?.url).toBe(actaCite.url)
  })

  it('REFUSES a tally verified against the transcript it was read off', () => {
    // THE reproducer. Quote and signature are present and valid.
    expect(() => breakdown(selfVerified)).toThrow(/needs verifiedAgainst/)
    expect(() =>
      breakdown({ ...selfVerified, verifiedAgainst: cite('transcripcion', transcriptUrl) }),
    ).toThrow(/cotejado against itself/)
  })

  it('REFUSES a second document of the same kind, however different its URL', () => {
    // The edge that looks most like a second opinion and is not: two Whisper
    // runs over one recording share the failure mode they claim to rule out.
    expect(() =>
      breakdown({
        ...selfVerified,
        verifiedAgainst: cite('transcripcion', '/data/pleno-transcripts/k4olcs-rerun.txt'),
      }),
    ).toThrow(/same kind share the way of knowing/)
  })

  it('ACCEPTS the session video as a check on a transcript-derived tally', () => {
    // Decided deliberately, not by omission: the error a verification of a
    // Whisper tally exists to catch is the transcription step, and the video is
    // upstream of it. See isIndependentVerificationSource.
    const v = breakdown({ ...selfVerified, verifiedAgainst: videoCite })
    expect(v.provenance?.breakdown?.verifiedAgainst?.kind).toBe('video')
    expect(isIndependentVerificationSource('video', 'transcripcion')).toBe(true)
  })

  it('REFUSES the transcript as a check on a video-derived tally — the same pair, reversed', () => {
    // The asymmetry is the rule doing work rather than just comparing labels.
    expect(isIndependentVerificationSource('transcripcion', 'video')).toBe(false)
    expect(() =>
      breakdown({
        kind: 'video',
        url: 'https://youtu.be/abcdefghijk',
        publisher: 'Ayuntamiento de Riba-roja de Túria',
        retrievedAt: '2026-08-09',
        verification: 'verificado',
        quote: 'tretze vots en contra i huit a favor',
        verifiedBy: 'Sergei Lutchenko',
        verifiedAgainst: cite('transcripcion', transcriptUrl),
      }),
    ).toThrow(/produced from the very source it claims to check/)
  })

  it('REFUSES cotejar a tally against a source that publishes no tally', () => {
    // The capability table gates the verifying document too. regmeet publishes
    // the orden del día and the result; there is no per-bloc tally in it to
    // agree or disagree with.
    expect(() =>
      breakdown({ ...selfVerified, verifiedAgainst: cite('regmeet', regmeetUrl) }),
    ).toThrow(/does not publish a per-bloc breakdown/)
  })

  it('REFUSES verifiedAgainst on a claim that is not marked verificado', () => {
    const { verification: _v, quote: _q, verifiedBy: _b, ...unchecked } = selfVerified
    expect(() =>
      breakdown({ ...unchecked, verification: 'sin-verificar', verifiedAgainst: actaCite }),
    ).toThrow(/not marked "verificado"/)
  })

  it('applies the rule to the OUTCOME half as well, not only the breakdown', () => {
    const selfVerifiedOutcome = {
      ...regmeetRef,
      verification: 'verificado',
      quote: 'el punto queda aprobado por mayoría absoluta',
      verifiedBy: 'Sergei Lutchenko',
    }
    expect(() =>
      validateVote({
        ...onRegmeet,
        provenance: {
          outcome: { ...selfVerifiedOutcome, verifiedAgainst: cite('regmeet', regmeetUrl) },
          breakdown: null,
        },
        votes: [],
        votesRetracted: {
          reason: 'el desglose procedía de una transcripción sin cotejar',
          editor: 'Curator',
          retractedAt: '2026-08-05T00:00:00.000Z',
        },
      }),
    ).toThrow(/cotejado against itself/)
    // Positive control for the same half.
    const ok = validateVote({
      ...onRegmeet,
      provenance: {
        outcome: { ...selfVerifiedOutcome, verifiedAgainst: actaCite },
        breakdown: null,
      },
      votes: [],
      votesRetracted: {
        reason: 'el desglose procedía de una transcripción sin cotejar',
        editor: 'Curator',
        retractedAt: '2026-08-05T00:00:00.000Z',
      },
    })
    expect(ok.provenance?.outcome.verifiedAgainst?.kind).toBe('acta')
  })

  it('exposes ONE predicate, and the surfaces read it rather than the raw flag', () => {
    // /datos, VoteProvenance and check:relations all ask this. If they each
    // asked `verification === 'verificado'` instead, a self-verified row would
    // read as checked on three pages while the validator refused to write it.
    expect(isIndependentlyVerified({ ...selfVerified, verifiedAgainst: actaCite })).toBe(true)
    expect(isIndependentlyVerified(selfVerified)).toBe(false)
    expect(
      isIndependentlyVerified({ ...selfVerified, verifiedAgainst: cite('transcripcion', 'x') }),
    ).toBe(false)
    expect(isIndependentlyVerified({ kind: 'acta', verification: 'sin-verificar' })).toBe(false)
    expect(isIndependentlyVerified(null)).toBe(false)
  })

  it('keeps the derivation graph in a shape the independence rule can reason about', () => {
    // The rule only rules out ANCESTORS. Two kinds derived from one upstream
    // would be siblings — not independent either, and silently approved. This
    // fails the moment such an edge is added, which is the point.
    expect(() => assertDerivationGraphIsSane()).not.toThrow()
    for (const k of VOTE_SOURCE_KIND_IDS) {
      const from = voteSourceDerivedFrom(k)
      if (from != null) expect(VOTE_SOURCE_KIND_IDS).toContain(from)
      // Nothing is independent of itself, derived or not.
      expect(isIndependentVerificationSource(k, k)).toBe(false)
    }
  })
})

describe('voteSourceKindForUrl — actas alojadas en regmeet', () => {
  const ACTA =
    'https://regmeet.com/files/uploads/aytoribarroja/09-02-2026.Pleno2026-02-10_20-43-39/documentos/2026-07-30_13-45-56_0.pdf'
  it('un PDF de «Documentos» es un acta y puede sostener un desglose', () => {
    expect(voteSourceKindForUrl(ACTA)).toBe('acta')
    expect(BREAKDOWN_SOURCE_KINDS).toContain(voteSourceKindForUrl(ACTA))
  })
  it('la página de sesión sigue siendo regmeet, que no publica desglose', () => {
    const sesion =
      'https://regmeet.com/aytoribarroja/participaciones/c5b270a763686e776039618cc709f3a6?idioma=castellano'
    expect(voteSourceKindForUrl(sesion)).toBe('regmeet')
    expect(BREAKDOWN_SOURCE_KINDS).not.toContain('regmeet')
  })
})

describe('procedenciaDeUnDocumento', () => {
  const con = (url: string, conDesglose = true) =>
    procedenciaDeUnDocumento({ url, conDesglose, retrievedAt: '2026-05-02' })

  it.each([
    ['https://www.ribarroja.es/acta.pdf', 'acta'],
    ['https://www.youtube.com/watch?v=abc', 'video'],
  ])('%s sostiene las dos mitades, sin cotejar', (url, kind) => {
    const ref = {
      kind,
      url,
      publisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: '2026-05-02',
      verification: 'sin-verificar',
    }
    expect(con(url)).toEqual({ provenance: { outcome: ref, breakdown: ref } })
    expect(con(url, false)).toEqual({ provenance: { outcome: ref, breakdown: null } })
  })

  it('el portal de sesiones sostiene el resultado y no un desglose', () => {
    expect(con('https://regmeet.com/x')).toEqual({ rechazo: 'sin-desglose' })
    expect(con('https://regmeet.com/x', false)).toMatchObject({
      provenance: { outcome: { kind: 'regmeet' }, breakdown: null },
    })
  })

  it('una dirección que no se reconoce no recibe ninguna clase', () => {
    expect(con('https://ejemplo.test/acta.pdf')).toEqual({ rechazo: 'clase-desconocida' })
    expect(con('https://ejemplo.test/acta.pdf', false)).toEqual({ rechazo: 'clase-desconocida' })
  })
})

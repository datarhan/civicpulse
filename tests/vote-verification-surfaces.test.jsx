import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'

import { VoteProvenance } from '../src/components/plenos/VoteProvenance'
import { VoteBreakdownCorrected } from '../src/components/plenos/VoteBreakdownCorrected'
import { unverifiedBreakdownNote } from '../src/pages/Datos'
import {
  breakdownNeedsCaveat,
  OFFICIAL_OUTCOME_KINDS,
  VOTE_SOURCE_KINDS,
} from '../src/scraper/pleno-votes'

/**
 * One number, one named set — across two pages.
 *
 * /datos appended «· 16 desgloses sin cotejar» to a row headed «17 votaciones»,
 * while the vote cards on /plenos/:id and /departamentos/:slug marked all 17
 * rows uncotejado (the caveat was printed under the outcome row too). Two
 * surfaces, two sets, and a reader who subtracted them would conclude one vote
 * had been checked. None has.
 *
 * These run against the PUBLISHED snapshot rather than a fixture, because what
 * has to agree is what the site actually serves — and because a fixture would
 * have let both numbers be wrong together.
 */
const snapshot = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pleno-votes.json'), 'utf8'),
)

/** Every «sin cotejar …» clause the card renders for one vote. */
function caveatsOn(vote) {
  const { container } = render(<VoteProvenance provenance={vote.provenance} />)
  return [...container.querySelectorAll('span')]
    .map((s) => s.textContent)
    .filter((t) => /sin cotejar/.test(t))
}

describe('the /datos count and the vote cards describe the same set', () => {
  const withBreakdown = snapshot.items.filter((v) => (v.votes?.length ?? 0) > 0)
  const unverified = withBreakdown.filter((v) => breakdownNeedsCaveat(v.provenance?.breakdown))

  it('counts something at all — the set is not empty', () => {
    // Two suites in this repo have been green while measuring nothing. Every
    // assertion below is satisfied by an empty snapshot, so pin the size first.
    expect(snapshot.items.length).toBeGreaterThan(0)
    expect(withBreakdown.length).toBeGreaterThan(0)
    expect(unverified.length).toBeGreaterThan(0)
  })

  it('states the denominator, so the number cannot be read against the wrong set', () => {
    // «16 desgloses sin cotejar» beside «17 votaciones» invited exactly that
    // subtraction. The 17th row has no desglose at all — its tally was withdrawn.
    const note = unverifiedBreakdownNote(snapshot.items)
    expect(note).toBe(` · ${unverified.length} de ${withBreakdown.length} desgloses sin cotejar`)
    expect(note).toContain(` de ${withBreakdown.length} `)
    expect(withBreakdown.length).toBeLessThan(snapshot.items.length)
  })

  it('marks exactly the rows /datos counts, and no others', () => {
    const marked = snapshot.items.filter((v) => caveatsOn(v).length > 0).map((v) => v.id)
    expect(marked.sort()).toEqual(unverified.map((v) => v.id).sort())
  })

  it('marks each counted row once — not once per provenance row', () => {
    // The old component applied one caveat to both halves, so a card marked
    // twice what /datos counted once.
    for (const v of unverified) expect(caveatsOn(v)).toHaveLength(1)
  })

  it('never puts the acta caveat under an outcome regmeet publishes itself', () => {
    // Every outcome is `sin-verificar` and cites the portal, or the acta once
    // `corregir-resultado` has run: a whole-snapshot assertion, not a spot check.
    expect(
      snapshot.items.every((v) => OFFICIAL_OUTCOME_KINDS.includes(v.provenance?.outcome?.kind)),
    ).toBe(true)
    expect(
      snapshot.items.every((v) => v.provenance?.outcome?.verification === 'sin-verificar'),
    ).toBe(true)
    for (const v of snapshot.items) {
      const { container } = render(<VoteProvenance provenance={v.provenance} />)
      expect(container.textContent).not.toMatch(/sin cotejar con el acta/)
    }
    expect(VOTE_SOURCE_KINDS.regmeet.unverifiedNote).toBeNull()
  })

  it('drops a row from BOTH surfaces the moment it is independently cotejado', () => {
    // ABLATION for the three cases above: they would also pass if nothing could
    // ever leave the set. One verified row, and both the count and the marker
    // move together.
    const target = unverified[0]
    const verified = {
      ...target,
      provenance: {
        ...target.provenance,
        breakdown: {
          ...target.provenance.breakdown,
          verification: 'verificado',
          quote: 'tretze vots en contra i huit a favor',
          verifiedBy: 'Curator',
          verifiedAgainst: {
            kind: 'acta',
            url: 'https://ribarroja.es/files/migrate/9001/filesGroup/acta.pdf',
          },
        },
      },
    }
    const items = snapshot.items.map((v) => (v.id === target.id ? verified : v))
    expect(unverifiedBreakdownNote(items)).toBe(
      ` · ${unverified.length - 1} de ${withBreakdown.length} desgloses sin cotejar`,
    )
    expect(caveatsOn(verified)).toHaveLength(0)
  })
})

describe('un desglose citado al acta no lleva salvedad en ninguna de las dos páginas', () => {
  // Tras `corregir-voto`, el desglose queda citado al acta, `sin-verificar`.
  // La ficha no le pone salvedad (el acta no tiene nada encima con que
  // cotejarla: `VOTE_SOURCE_KINDS.acta.unverifiedNote` es null), y /datos lo
  // contaba igualmente «sin cotejar», porque preguntaba sólo
  // `isIndependentlyVerified`. Dos páginas, dos conjuntos: lo que la prueba de
  // arriba fija sobre el publicado se rompía al firmar la primera corrección.
  const transcrita = snapshot.items.find(
    (v) => (v.votes?.length ?? 0) > 0 && v.provenance?.breakdown?.kind === 'transcripcion',
  )
  const actaRef = {
    kind: 'acta',
    url: 'https://regmeet.com/files/uploads/aytoribarroja/09-02-2026.Pleno2026-02-10_20-43-39/documentos/2026-07-30_13-45-56_0.pdf',
    publisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: '2026-10-13',
    verification: 'sin-verificar',
  }

  it('hay una fila transcrita con que construir el caso', () => {
    expect(transcrita).toBeTruthy()
  })

  it('ni la ficha la marca ni /datos la cuenta', () => {
    const corregida = {
      ...transcrita,
      provenance: { ...transcrita.provenance, breakdown: actaRef },
    }
    const antes = snapshot.items.filter(
      (v) => (v.votes?.length ?? 0) > 0 && breakdownNeedsCaveat(v.provenance?.breakdown),
    ).length
    const items = snapshot.items.map((v) => (v.id === transcrita.id ? corregida : v))
    const conDesglose = items.filter((v) => (v.votes?.length ?? 0) > 0).length
    expect(caveatsOn(corregida)).toHaveLength(0)
    expect(breakdownNeedsCaveat(actaRef)).toBe(false)
    const esperado =
      antes - 1 === 0 ? '' : ` · ${antes - 1} de ${conDesglose} desgloses sin cotejar`
    expect(unverifiedBreakdownNote(items)).toBe(esperado)
  })

  it('el predicado sale de VOTE_SOURCE_KINDS: salvedad ⇔ nota no nula y sin cotejo independiente', () => {
    for (const kind of Object.keys(VOTE_SOURCE_KINDS)) {
      const ref = { ...actaRef, kind }
      expect(breakdownNeedsCaveat(ref)).toBe(VOTE_SOURCE_KINDS[kind].unverifiedNote != null)
    }
    expect(breakdownNeedsCaveat(null)).toBe(false)
  })
})

describe('VoteBreakdownCorrected', () => {
  it('dice que el desglose se corrigió, cuándo y por qué, junto a la barra', () => {
    const correction = {
      voteId: 'rx4hb4-11',
      correctedAt: '2026-10-13T12:00:00.000Z',
      editor: 'Sergei Lutchenko',
      reason:
        'El acta de la sesión recoge PP en contra y VOX abstención; publicábamos lo contrario.',
      originalVotes: [],
      originalBreakdownSource: null,
      votes: [],
      breakdownSource: {
        kind: 'acta',
        url: 'https://regmeet.com/files/uploads/aytoribarroja/x/documentos/y.pdf',
        publisher: 'Ayuntamiento de Riba-roja de Túria',
        retrievedAt: '2026-10-13',
        verification: 'sin-verificar',
      },
    }
    const { getByText } = render(<VoteBreakdownCorrected correction={correction} />)
    expect(getByText(/DESGLOSE POR GRUPOS CORREGIDO/)).toBeTruthy()
    expect(getByText(/2026-10-13/)).toBeTruthy()
    expect(getByText(/El acta de la sesión recoge/)).toBeTruthy()
  })
  it('no pinta nada sin corrección', () => {
    const { container } = render(<VoteBreakdownCorrected correction={null} />)
    expect(container.textContent).toBe('')
  })
})

/**
 * Una votación con el plazo o el desglose ya retirados se puede retirar entera, y
 * al volver no trae lo que se le quitó.
 *
 * Con copias en memoria de las dos votaciones publicadas que lo tienen: hasta
 * 12-2026 `retract-vote` se negaba con las dos y aconsejaba la orden recién dada.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { corporacionPublicada } from '../scripts/lib/corporacion'
import {
  correctVoteBreakdown,
  findLiveRetraction,
  latestCorrection,
  retractVoteRecord,
  revokeRetraction,
  validateRetraction,
  validateSnapshot,
  validateVote,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteRetractionScope,
} from '../src/scraper/pleno-votes'
import { runRelationsChecks } from '../src/scraper/relations-check'
import { makeVote } from './helpers/pleno-votes-snapshot'

const escanosEn = corporacionPublicada()
const valida = (s: unknown) => validateSnapshot(s, escanosEn)
const firma = (dia: string) => ({
  reason: 'La votación se retira entera para releerla con el acta delante.',
  editor: 'María de la Fuente Llorens',
  at: `2027-01-${dia}T10:00:00.000Z`,
})

/** Lo publicado, con `id` en su sitio aunque algún día se haya retirado de verdad. */
function publicado(id: string): PlenoVotesSnapshot {
  const real = valida(JSON.parse(readFileSync('public/data/pleno-votes.json', 'utf8')))
  const entera = real.retractions.find((r) => r.voteId === id && r.scope === 'record')
  if (!entera || real.items.some((v) => v.id === id)) return real
  return valida({
    ...real,
    items: [...real.items, entera.original],
    retractions: real.retractions.filter((r) => r !== entera),
  })
}
const relaciones = (s: PlenoVotesSnapshot) =>
  runRelationsChecks({ votes: s as never }).find((c) => c.name === 'votes-retractions')!

const PLAZO = {
  dueBy: '2026-02-14',
  dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
}
const conDesglose = (f: PlenoVote): PlenoVote => {
  const { votesRetracted: _sello, ...resto } = f
  const { votes } = makeVote('fixa-01')
  const acta = {
    ...f.provenance!.outcome,
    kind: 'acta' as const,
    url: 'https://www.ribarroja.es/acta.pdf',
  }
  return { ...resto, votes, provenance: { ...f.provenance!, breakdown: acta } }
}
const conPlazo = (f: PlenoVote): PlenoVote => {
  const { dueByRetracted: _sello, ...resto } = f
  return { ...resto, ...PLAZO }
}

describe.each<
  [
    string,
    Exclude<VoteRetractionScope, 'record'>,
    'dueByRetracted' | 'votesRetracted',
    (f: PlenoVote) => PlenoVote,
  ]
>([
  ['rx4hb4-11', 'plazo', 'dueByRetracted', conPlazo],
  ['qz6weg-14', 'breakdown', 'votesRetracted', conDesglose],
])('%s, con una retirada de %s en vigor', (id, scope, sello, conLoRetirado) => {
  const antes = publicado(id)
  const fila = antes.items.find((v) => v.id === id)!
  const fuera = () => valida(retractVoteRecord(antes, id, firma('02')))
  const levantada = () => valida(revokeRetraction(fuera(), id, 'record', firma('03')))
  const con = (v: PlenoVote) =>
    valida({ ...levantada(), items: [...levantada().items, validateVote(v)] })

  it('se retira entera, y la parcial sigue en vigor', () => {
    expect(fila[sello]).toBeDefined()
    expect(findLiveRetraction(antes, id, scope)).toBeDefined()
    const s = fuera()
    expect(s.items).toHaveLength(antes.items.length - 1)
    expect(s.items.some((v) => v.id === id)).toBe(false)
    expect(findLiveRetraction(s, id, scope)).toBeDefined()
    expect(s.stats.retracted.record).toBe(antes.stats.retracted.record + 1)
    for (const snap of [s, levantada()]) {
      expect(relaciones(snap).broken).toEqual([])
      expect(relaciones(snap).checked).toBeGreaterThanOrEqual(snap.retractions.length)
    }
  })

  it('sin la retirada entera, la falta de la fila sigue siendo un error', () => {
    const s = { ...antes, items: antes.items.filter((v) => v.id !== id) }
    expect(() => valida(s)).toThrow(id)
    expect(relaciones(s).broken.join()).toContain(id)
  })

  it('levantada, vuelve como se retiró, con la parcial en vigor', () => {
    const s = con(fila)
    expect(s.items.find((v) => v.id === id)).toEqual(fila)
    expect(findLiveRetraction(s, id, scope)).toBeDefined()
    expect(relaciones(s).broken).toEqual([])
  })

  it('no vuelve con lo que se le retiró, ni sin su sello, ni con otro', () => {
    expect(() => con(conLoRetirado(fila))).toThrow(new RegExp(id))
    const { [sello]: suyo, ...sinSello } = fila
    expect(() => con(sinSello as PlenoVote)).toThrow()
    expect(() =>
      con({ ...fila, [sello]: { ...suyo!, reason: 'otro motivo, que nadie ha firmado' } }),
    ).toThrow(/no dice lo que su retirada/)
  })

  it('la parcial no se levanta mientras la votación no esté publicada', () => {
    for (const s of [fuera(), levantada()])
      expect(() => revokeRetraction(s, id, scope, firma('04'), escanosEn)).toThrow(
        /está retirada entera.*con la votación publicada/,
      )
  })
})

it('el id dice de qué punto de qué sesión es, en lo publicado y en lo archivado', () => {
  const real = JSON.parse(readFileSync('public/data/pleno-votes.json', 'utf8'))
  expect(real.items.length).toBeGreaterThan(0)
  real.items.forEach((v: unknown) => expect(() => validateVote(v)).not.toThrow())
  real.retractions.forEach((r: unknown) => expect(() => validateRetraction(r)).not.toThrow())
  const [v] = real.items
  for (const otro of [{ plenoId: 'fixb' }, { itemNumber: v.itemNumber + 1 }])
    expect(() => validateVote({ ...v, ...otro })).toThrow(/no es el del punto/)
  // Las tuplas de los libros se miran con el punto de su voto, no con uno fijo.
  const s = publicado('rx4hb4-11')
  const c = latestCorrection(s, 'rx4hb4-11')!
  const votes = c.votes.map((t) => ({ ...t, direction: 'ausente' as const }))
  const corregida = correctVoteBreakdown(
    s,
    'rx4hb4-11',
    { votes, breakdownSource: c.breakdownSource },
    firma('05'),
  )
  expect(() => valida(corregida)).not.toThrow()
})

/**
 * Retirar es decir menos, y tiene que poder hacerse siempre: otra vez después de un
 * ciclo entero, y sobre una fila que el reparto desmiente. Y lo retirado por partes
 * puede volver después de una retirada entera, pero sólo a lo que decía.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  desmentidas,
  findLiveRetraction,
  retractVoteBreakdown,
  retractVoteDueBy,
  retractVoteRecord,
  revokeRetraction,
  validateSnapshot,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteRetractionScope,
} from '../src/scraper/pleno-votes'
import { runRelationsChecks } from '../src/scraper/relations-check'
import { mesaDeVotaciones } from './helpers/ordenes-de-votos'
import { CORPORACION, makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'

const EDITOR = 'María de la Fuente Llorens'
const firma = (dia: number) => ({
  reason: `La votación se relee con el acta delante, vuelta ${dia}.`,
  editor: EDITOR,
  at: `2027-02-${String(dia).padStart(2, '0')}T10:00:00.000Z`,
})
const real = () =>
  validateSnapshot(JSON.parse(readFileSync('public/data/pleno-votes.json', 'utf8')))
const fila = (s: PlenoVotesSnapshot, id: string) => s.items.find((v) => v.id === id)!
const RETIRA = {
  record: retractVoteRecord,
  breakdown: retractVoteBreakdown,
  plazo: retractVoteDueBy,
}
const retira = (s: PlenoVotesSnapshot, id: string, que: VoteRetractionScope, dia: number) =>
  validateSnapshot(RETIRA[que](s, id, firma(dia)))
const levanta = (s: PlenoVotesSnapshot, id: string, que: VoteRetractionScope, dia: number) =>
  validateSnapshot(revokeRetraction(s, id, que, firma(dia)))
const publica = (s: PlenoVotesSnapshot, v: PlenoVote) =>
  validateSnapshot({ ...s, items: [...s.items, v] })
const cambia = (s: PlenoVotesSnapshot, id: string, mas: Partial<PlenoVote>) => ({
  ...s,
  items: s.items.map((v) => (v.id === id ? { ...v, ...mas } : v)),
})
const relaciones = (s: unknown) =>
  runRelationsChecks({ votes: s as never }).find((c) => c.name === 'votes-retractions')!

describe('lo retirado por partes vuelve también después de una retirada entera', () => {
  const ID = 'rx4hb4-11'
  /** Con la parcial en vigor: retirada entera, levantada y publicada como se retiró. */
  const deVuelta = (s: PlenoVotesSnapshot) =>
    publica(levanta(retira(s, ID, 'record', 3), ID, 'record', 4), fila(s, ID))

  it('el plazo de rx4hb4-11, al que se archivó y a ningún otro', () => {
    const plazo = findLiveRetraction(real(), ID, 'plazo')!.originalPlazo!
    const s = levanta(deVuelta(real()), ID, 'plazo', 5)
    expect(fila(s, ID)).toMatchObject(plazo)
    expect(() => validateSnapshot(cambia(s, ID, { dueBy: '2027-06-30' }))).toThrow(/el plazo/)
    expect(() =>
      validateSnapshot(cambia(s, ID, { dueBy: undefined, dueBySource: undefined })),
    ).toThrow(/el plazo/)
    // Y no abre nada más.
    expect(() => validateSnapshot(cambia(s, ID, { outcome: 'rechazado' }))).toThrow(/el resultado/)
  })

  it('el desglose, lo mismo', () => {
    const antes = real()
    const { votes, provenance } = fila(antes, ID)
    const s = levanta(deVuelta(retira(antes, ID, 'breakdown', 1)), ID, 'breakdown', 5)
    expect(fila(s, ID)).toMatchObject({ votes, provenance })
    const otros = votes.map((v) => ({ ...v, direction: 'ausente' as const }))
    expect(() => validateSnapshot(cambia(s, ID, { votes: otros }))).toThrow(/el desglose/)
    expect(() => validateSnapshot(cambia(s, ID, { outcome: 'rechazado' }))).toThrow(/el resultado/)
  })
})

describe('se puede retirar otra vez', () => {
  const ID = 'fixa-01'
  const base = () => makeSnapshot([makeVote(ID), makeVote('fixa-02')])

  it('la votación entera, tras volver', () => {
    const s = base()
    let t = s
    for (const vuelta of [0, 1, 2]) {
      t = retira(t, ID, 'record', 1 + vuelta * 2)
      expect(t.stats.retracted.record).toBe(1)
      expect(findLiveRetraction(t, ID, 'record')!.retractedAt).toBe(firma(1 + vuelta * 2).at)
      expect(relaciones(t).broken).toEqual([])
      t = publica(levanta(t, ID, 'record', 2 + vuelta * 2), fila(s, ID))
    }
    expect(t.retractions).toHaveLength(3)
  })

  it('el desglose y el plazo, y la fila lleva el sello de la que está en vigor', () => {
    const plazo = {
      dueBy: '2026-09-12',
      dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
    }
    const s = makeSnapshot([makeVote(ID, plazo)])
    for (const [que, sello] of [
      ['breakdown', 'votesRetracted'],
      ['plazo', 'dueByRetracted'],
    ] as const) {
      const t = retira(levanta(retira(s, ID, que, 1), ID, que, 2), ID, que, 3)
      expect(t.retractions).toHaveLength(2)
      expect(fila(t, ID)[sello]!.retractedAt).toBe(firma(3).at)
      expect(findLiveRetraction(t, ID, que)!.retractedAt).toBe(firma(3).at)
      expect(relaciones(t).broken).toEqual([])
      expect(fila(levanta(t, ID, que, 4), ID)).toEqual(fila(s, ID))
    }
  })

  it('una corregida vuelve como en su ÚLTIMA retirada', () => {
    const ID_REAL = 'rx4hb4-10'
    const s = real()
    const una = publica(
      levanta(retira(s, ID_REAL, 'record', 1), ID_REAL, 'record', 2),
      fila(s, ID_REAL),
    )
    const dos = levanta(retira(una, ID_REAL, 'record', 3), ID_REAL, 'record', 4)
    expect(() => publica(dos, fila(s, ID_REAL))).not.toThrow()
    expect(() => publica(dos, { ...fila(s, ID_REAL), outcome: 'rechazado' })).toThrow(
      /el resultado/,
    )
  })

  it('en vigor sólo hay una, y el libro va en orden', () => {
    const una = retira(base(), ID, 'record', 1)
    const doble = { ...una, retractions: [una.retractions[0], una.retractions[0]] }
    expect(() => validateSnapshot(doble)).toThrow(/duplicate retraction/)
    expect(relaciones(doble).broken.join()).toMatch(/two live/)
    const dos = retira(publica(levanta(una, ID, 'record', 2), makeVote(ID)), ID, 'record', 3)
    expect(() => validateSnapshot({ ...dos, retractions: [...dos.retractions].reverse() })).toThrow(
      /duplicate retraction|orden/,
    )
    const antes = structuredClone(dos)
    antes.retractions[1].retractedAt = firma(1).at
    expect(() => validateSnapshot(antes)).toThrow(/orden/)
  })
})

describe('una fila que su reparto desmiente', () => {
  const ID = 'k4olcs-07'
  let mesa: ReturnType<typeof mesaDeVotaciones>
  const FIRMADO = ['--reason', firma(1).reason, '--editor', EDITOR]
  const acta =
    'https://regmeet.com/files/uploads/aytoribarroja/20-04-2026.Pleno2026-04-21/documentos/a.pdf'
  const EN_CONTRA = [
    { bloc: 'PSOE' as const, direction: 'en_contra' as const, seats: 11 },
    { bloc: 'PP' as const, direction: 'a_favor' as const, seats: 7 },
  ]
  const contradicha = () => cambia(real(), ID, { votes: EN_CONTRA })
  beforeEach(() => {
    mesa = mesaDeVotaciones()
    mesa.dato('pleno-actas.json', { items: [{ plenoId: 'k4olcs', url: acta }] })
    mesa.dato('pleno-votes.json', contradicha())
  })
  afterEach(() => mesa.cierra())
  const van = (r: ReturnType<typeof mesa.orden>) => {
    expect(r.status, r.stdout + r.stderr).toBe(0)
    expect(r.stderr).toMatch(new RegExp(`aviso.*"${ID}"`))
    return r
  }

  it('se retira, entera o el desglose', () => {
    van(mesa.orden('retract-pleno-vote.ts', ID, ...FIRMADO))
    mesa.dato('pleno-votes.json', contradicha())
    van(mesa.orden('retract-pleno-vote.ts', ID, '--breakdown', ...FIRMADO))
  })

  it('se corrige por el desglose o por el resultado', () => {
    const votos = 'PSOE:a_favor:11,PP:a_favor:7'
    const fuente = ['--fuente', acta, ...FIRMADO]
    van(mesa.orden('corregir-desglose-voto.ts', ID, '--votos', votos, ...fuente))
    mesa.dato('pleno-votes.json', contradicha())
    van(mesa.orden('corregir-resultado-voto.ts', ID, '--resultado', 'rechazado', ...fuente))
  })

  it('no estorba a las demás, y se avisa', () => {
    van(mesa.orden('retract-pleno-vote.ts', 'k4olcs-06', ...FIRMADO))
    van(mesa.publica({ ...fila(real(), '10yl550-06'), department: 'Cultura' }, ...FIRMADO))
    van(mesa.publica(makeVote('fixa-02')))
  })

  it('pero ninguna orden la deja como está ni crea otra', () => {
    const niega = (r: ReturnType<typeof mesa.orden>) => {
      expect(r.status, r.stdout).not.toBe(0)
      expect(r.stderr).toMatch(/menos votos a favor que en contra[^]*$/)
      expect(r.intacto).toBe(true)
    }
    niega(mesa.publica({ ...fila(contradicha(), ID), department: 'Cultura' }, ...FIRMADO))
    const titulo = ['--titulo', 'Un título corregido que sigue sin cuadrar']
    niega(mesa.orden('corregir-resultado-voto.ts', ID, ...titulo, '--fuente', acta, ...FIRMADO))
    // Con lo publicado bien, no hay aviso y nadie la crea.
    mesa.dato('pleno-votes.json', real())
    const votos = 'PSOE:en_contra:11,PP:a_favor:7'
    const r = mesa.orden(
      'corregir-desglose-voto.ts',
      ID,
      '--votos',
      votos,
      '--fuente',
      acta,
      ...FIRMADO,
    )
    niega(r)
    expect(r.stderr).not.toContain('aviso')
    niega(mesa.publica({ ...makeVote('fixa-02'), votes: EN_CONTRA }))
  })

  it('`desmentidas` las nombra, y no juzga sin corporación', () => {
    const s = contradicha()
    expect(desmentidas(s, () => CORPORACION)).toEqual([
      { id: ID, aFavor: 7, enContra: 11, sinListar: 3 },
    ])
    expect(desmentidas(s, () => null)).toEqual([])
  })

  it('check:votos-acta la nombra aparte, y sale con 1', () => {
    const r = mesa.orden('check-votos-acta.ts')
    expect(r.status).toBe(1)
    expect(r.stdout).toMatch(new RegExp(`desmentida\\s+${ID} .*11 en contra`))
    expect(r.stdout).toMatch(/desmentida 1/)
    expect(r.stderr).toMatch(/1 resultado\(s\) que su propio reparto desmiente/)
  })

  it('sin saber la corporación, check:votos-acta no lo da por mirado', () => {
    mesa.dato('officials.json', {})
    mesa.dato('pleno-votes.json', real())
    const r = mesa.orden('check-votos-acta.ts')
    expect(r.stdout).toMatch(/resultado frente a su reparto: 0 juzgados/)
    expect(r.status).toBe(1)
  })
})

it('un desglose retirado no se publica de nuevo sustituyendo la fila', () => {
  const mesa = mesaDeVotaciones()
  try {
    const s = makeSnapshot([makeVote('fixa-01')])
    mesa.dato('pleno-votes.json', retira(s, 'fixa-01', 'breakdown', 1))
    const r = mesa.publica({ ...makeVote('fixa-01'), title: 'Otro título que nadie ha corregido' })
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/title: /)
    expect(r.stderr).toMatch(/votesRetracted/)
    expect(r.stderr).toMatch(/--unretract --breakdown/)
    expect(r.intacto).toBe(true)
  } finally {
    mesa.cierra()
  }
})

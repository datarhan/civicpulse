/**
 * Una votación nueva es de un pleno de plenos.json, con su fecha. Con `--file` la
 * fecha la decía la propia fila: una inventada la sacaba del mandato, y nadie juzgaba
 * el reparto; un pleno inventado se cotejaba con el vídeo de la fecha que dijera.
 * Y lo que no se puede juzgar se dice.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { PlenoVote, VoteByBloc } from '../src/scraper/pleno-votes'
import {
  ACTA_DE_SESION,
  FECHA,
  mesaDeVotaciones,
  VIDEO_DE_SESION,
} from './helpers/ordenes-de-votos'
import { makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'

const EDITOR = 'María de la Fuente Llorens'
const FIRMADO = ['--reason', 'Leído en el acta de la sesión, punto por punto.', '--editor', EDITOR]
const EN_CONTRA: VoteByBloc[] = [
  { bloc: 'PSOE', direction: 'en_contra', seats: 11 },
  { bloc: 'PP', direction: 'a_favor', seats: 7 },
]

let mesa: ReturnType<typeof mesaDeVotaciones>
beforeEach(() => {
  mesa = mesaDeVotaciones()
  mesa.dato('pleno-votes.json', makeSnapshot([makeVote('fixa-01')]))
})
afterEach(() => mesa.cierra())

const niega = (r: ReturnType<typeof mesa.orden>, dice: RegExp) => {
  expect(r.status, r.stdout + r.stderr).toBe(1)
  expect(r.stderr).toMatch(dice)
  expect(r.stderr).not.toMatch(/^\s+at /m)
  expect(r.intacto).toBe(true)
}

describe('una votación nueva', () => {
  it('con otra fecha que la de su pleno no entra', () => {
    const v = { ...makeVote('fixa-93', { votes: EN_CONTRA }), plenoDate: '2019-01-01' }
    niega(mesa.publica(v), /"fixa".*2026-03-12.*2019-01-01/)
  })

  it('de un pleno que no existe no entra, aunque su fecha sea la de un vídeo del canal', () => {
    mesa.dato('pleno-videos.json', { items: [{ plenoDate: FECHA, ytId: 'C5ZVIzmEK4U' }] })
    const v = makeVote('zzzzzz-01')
    const breakdown = {
      ...v.provenance!.breakdown!,
      verification: 'verificado',
      quote: 'votan a favor los concejales del grupo socialista',
      verifiedBy: EDITOR,
      verifiedAgainst: {
        kind: 'video',
        url: VIDEO_DE_SESION,
        publisher: 'Ayuntamiento',
        retrievedAt: '2026-04-01',
      },
    }
    niega(
      mesa.publica({ ...v, provenance: { ...v.provenance, breakdown } }),
      /"zzzzzz".*plenos\.json/,
    )
    // Tecleada, lo mismo.
    const titulo = 'Aprobación del expediente de contratación de prueba'
    const args = ['zzzzzz', '1', 'aprobado', titulo, ACTA_DE_SESION, 'PSOE:a_favor']
    niega(mesa.orden('apply-pleno-vote.ts', ...args), /"zzzzzz".*plenos\.json/)
  })

  it('el vídeo del canal se busca por la fecha del pleno, no por la de la fila', () => {
    // Una fila ya publicada con la fecha mal, y el vídeo de esa otra fecha.
    const plenoDate = '2026-01-15'
    const fila = { ...makeVote('fixa-01'), plenoDate } as PlenoVote
    mesa.dato('pleno-votes.json', makeSnapshot([fila]))
    mesa.dato('pleno-videos-regmeet.json', { items: [] })
    mesa.dato('pleno-videos.json', { items: [{ plenoDate, ytId: 'C5ZVIzmEK4U' }] })
    const breakdown = {
      ...fila.provenance!.breakdown!,
      verification: 'verificado',
      quote: 'votan a favor los concejales del grupo socialista',
      verifiedBy: EDITOR,
      verifiedAgainst: {
        kind: 'video',
        url: VIDEO_DE_SESION,
        publisher: 'Ayuntamiento',
        retrievedAt: '2026-04-01',
      },
    }
    const marcada = { ...fila, provenance: { ...fila.provenance, breakdown } }
    niega(mesa.publica(marcada, ...FIRMADO), /ese vídeo no consta/)
  })

  it('las publicadas son todas de su pleno: cualquiera puede volver tras una retirada', () => {
    const lee = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8')).items
    const plenos: { id: string; date: string }[] = lee('plenos.json')
    const fechas = new Map(plenos.map((p) => [p.id, p.date]))
    const filas: PlenoVote[] = lee('pleno-votes.json')
    expect(filas.length).toBeGreaterThan(0)
    for (const v of filas) expect(fechas.get(v.plenoId), v.id).toBe(v.plenoDate)
  })
})

describe('lo que no se puede juzgar se dice, y la orden sigue', () => {
  const NO = 'no se ha podido comprobar el resultado frente al reparto'
  const SIN_CORPORACION = `"fixa-02": ${NO}: no consta la corporación de esa fecha`
  const avisa = (r: ReturnType<typeof mesa.orden>, texto: string) => {
    expect(r.status, r.stdout + r.stderr).toBe(0)
    expect(r.stderr).toContain(texto)
  }

  it('sin corporación, o con la sesión fuera del mandato', () => {
    mesa.dato('officials.json', {})
    avisa(mesa.publica(makeVote('fixa-02')), SIN_CORPORACION)
    mesa.cierra()
    mesa = mesaDeVotaciones()
    mesa.dato('pleno-votes.json', makeSnapshot([makeVote('fixa-01')]))
    mesa.dato('competencias.json', { mandato: { desde: '2027-06-17', hasta: null } })
    avisa(mesa.publica(makeVote('fixa-02')), SIN_CORPORACION)
  })

  it('con un grupo sin escaños dichos, también tecleada', () => {
    const votes: VoteByBloc[] = [
      { bloc: 'PSOE', direction: 'a_favor', seats: 11 },
      { bloc: 'PP', direction: 'en_contra' },
      { bloc: null, direction: 'en_contra' },
    ]
    avisa(
      mesa.publica(makeVote('fixa-02', { votes })),
      `"fixa-02": ${NO}: el reparto no dice los escaños de PP, un grupo sin identificar`,
    )
    const titulo = 'Aprobación del expediente de contratación de prueba'
    const args = ['fixa', '3', 'aprobado', titulo, ACTA_DE_SESION, 'PSOE:a_favor']
    avisa(
      mesa.orden('apply-pleno-vote.ts', ...args),
      `"fixa-03": ${NO}: el reparto no dice los escaños de PSOE`,
    )
  })

  it('las correcciones y la vuelta de un desglose también lo dicen; retirar, no', () => {
    mesa.dato('officials.json', {})
    const deFixa01 = SIN_CORPORACION.replace('fixa-02', 'fixa-01')
    const fuente = ['--fuente', ACTA_DE_SESION, ...FIRMADO]
    const votos = ['--votos', 'PSOE:a_favor:11,PP:abstencion:7']
    avisa(mesa.orden('corregir-desglose-voto.ts', 'fixa-01', ...votos, ...fuente), deFixa01)
    const titulo = ['--titulo', 'Un título corregido según el acta']
    avisa(mesa.orden('corregir-resultado-voto.ts', 'fixa-01', ...titulo, ...fuente), deFixa01)
    const retira = mesa.orden('retract-pleno-vote.ts', 'fixa-01', '--breakdown', ...FIRMADO)
    expect(retira.status, retira.stderr).toBe(0)
    expect(retira.stderr).not.toContain(NO)
    const vuelta = ['fixa-01', '--unretract', '--breakdown', ...FIRMADO]
    avisa(mesa.orden('retract-pleno-vote.ts', ...vuelta), deFixa01)
  })

  it('si se puede juzgar, o no hay nada que desmentir, no avisa', () => {
    expect(mesa.publica(makeVote('fixa-02')).stderr).toBe('')
    mesa.dato('officials.json', {})
    const r = mesa.publica(makeVote('fixa-03', { outcome: 'rechazado' }))
    expect(r.status, r.stderr).toBe(0)
    expect(r.stderr).not.toContain(NO)
  })
})

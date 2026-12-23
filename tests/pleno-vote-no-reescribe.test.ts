/**
 * `npm run pleno-vote` no reescribe sin rastro una votación publicada: ni el
 * resultado, ni el título, ni el plazo, ni la fuente. Lo que sí actualiza, lo dice.
 *
 * Se lanza en un directorio temporal, con filas que salen de los validadores de
 * producción; nunca contra el public/data/ del repositorio.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  correctVoteBreakdown,
  procedenciaDeUnDocumento,
  retractVoteBreakdown,
  retractVoteDueBy,
  validateSnapshot,
  type PlenoVote,
  type PlenoVotesSnapshot,
} from '../src/scraper/pleno-votes'
import { makeSnapshot, makeVote, rx4hb4Item11 } from './helpers/pleno-votes-snapshot'
import { TSX_DIRECTO } from './setup/tsx-directo'

const ACTA = 'https://www.ribarroja.es/actas/pleno.pdf'
const OTRA = 'https://www.ribarroja.es/actas/otra.pdf'
const TITULO = 'Moción sobre la cultura de la prevención'
const FIRMA = {
  reason: 'un motivo de prueba con más de veinte caracteres',
  editor: 'Test Curator',
  at: '2026-10-12T10:00:00.000Z',
}

const deUnDocumento = (url: string) => {
  const p = procedenciaDeUnDocumento({ url, conDesglose: true, retrievedAt: '2026-05-20' })
  if ('rechazo' in p) throw new Error(p.rechazo)
  return p.provenance
}

/** Como 10yl550-06: grupos sin escaños. Citada a un acta, que la forma corta admite. */
const sinEscanos = (cambios: Partial<PlenoVote> = {}) =>
  makeVote('fixa-06', {
    title: TITULO,
    votes: [
      { bloc: 'PSOE', direction: 'a_favor' },
      { bloc: 'PP', direction: 'en_contra' },
    ],
    provenance: deUnDocumento(ACTA),
    sourceUrl: ACTA,
    sourcePublisher: 'Ayuntamiento de Riba-roja de Túria',
    ...cambios,
  })

let d: string
const fichero = () => join(d, 'public/data/pleno-votes.json')

beforeEach(() => {
  d = mkdtempSync(join(tmpdir(), 'pleno-vote-'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  writeFileSync(
    join(d, 'public/data/plenos.json'),
    JSON.stringify({ items: [{ id: 'fixa', date: '2026-03-12' }] }),
  )
})
afterEach(() => rmSync(d, { recursive: true, force: true }))

function orden(script: string, argv: string[]) {
  return spawnSync(process.execPath, [...TSX_DIRECTO, resolve('scripts', script), ...argv], {
    cwd: d,
    encoding: 'utf8',
    timeout: 60_000,
  })
}

/** Publica `snap` y lanza la orden con esa fila, o con la forma corta. */
function lanza(snap: PlenoVotesSnapshot, entrante: PlenoVote | string[]) {
  const antes = JSON.stringify(snap, null, 2) + '\n'
  writeFileSync(fichero(), antes)
  let argv = entrante
  if (!Array.isArray(argv)) {
    writeFileSync(join(d, 'voto.json'), JSON.stringify(argv))
    argv = ['--file', 'voto.json']
  }
  const r = orden('apply-pleno-vote.ts', argv)
  const despues = readFileSync(fichero(), 'utf8')
  return { ...r, intacto: despues === antes, snap: JSON.parse(despues) as PlenoVotesSnapshot }
}

function rechaza(r: ReturnType<typeof lanza>, ...dice: string[]) {
  expect(r.status, r.stdout + r.stderr).toBe(1)
  expect(r.intacto).toBe(true)
  for (const x of dice) expect(r.stderr).toContain(x)
}

const conPlazo = {
  dueBy: '2026-09-12',
  dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
}

describe('lo que se niega a cambiar', () => {
  it('la forma corta, con el mismo reparto y otro resultado', () => {
    rechaza(
      lanza(makeSnapshot([sinEscanos()]), [
        'fixa',
        '6',
        'rechazado',
        TITULO,
        ACTA,
        'PSOE:a_favor,PP:en_contra',
      ]),
      'fixa-06 ya está publicado',
      'outcome: «aprobado» → «rechazado»',
      'No hay orden que corrija',
      'npm run retract-vote -- fixa-06 --reason',
      'npm run retract-vote -- fixa-06 --unretract',
    )
  })

  const deOtra = sinEscanos({ provenance: deUnDocumento(OTRA), sourceUrl: OTRA })
  it.each<[string, PlenoVote, PlenoVote, string[]]>([
    [
      'el título',
      sinEscanos(),
      sinEscanos({ title: `${TITULO} y otra cosa` }),
      [`title: «${TITULO}» → «${TITULO} y otra cosa»`],
    ],
    [
      'la fuente',
      sinEscanos(),
      deOtra,
      ['sourceUrl', 'provenance.outcome.url', 'provenance.breakdown.url'].map(
        (c) => `${c}: «${ACTA}» → «${OTRA}»`,
      ),
    ],
    [
      'la clase de la fuente',
      sinEscanos(),
      sinEscanos({
        provenance: {
          ...deUnDocumento(ACTA),
          breakdown: { ...deUnDocumento(ACTA).breakdown!, kind: 'video' },
        },
      }),
      ['provenance.breakdown.kind: «acta» → «video»'],
    ],
    ['un plazo nuevo', sinEscanos(), sinEscanos(conPlazo), ['dueBy: (nada) → «2026-09-12»']],
    [
      'la cláusula del plazo',
      sinEscanos(conPlazo),
      sinEscanos({ ...conPlazo, dueBySource: 'con plazo de un año desde la aprobación' }),
      ['dueBySource: «con plazo de ejecución', 'retract-vote -- fixa-06 --plazo'],
    ],
    [
      'la fecha de la sesión',
      sinEscanos(),
      sinEscanos({ plenoDate: '2026-03-13' }),
      ['plenoDate: «2026-03-12» → «2026-03-13»'],
    ],
  ])('un fichero con el mismo reparto que cambia %s', (_que, publicada, entrante, dice) => {
    rechaza(lanza(makeSnapshot([publicada]), entrante), ...dice)
  })

  // Como qz6weg-14: el desglose retirado, y el resultado publicado.
  it('una fila con el desglose retirado, y dice que ahí no hay salida', () => {
    const snap = validateSnapshot(
      retractVoteBreakdown(makeSnapshot([sinEscanos()]), 'fixa-06', FIRMA),
    )
    const [fila] = snap.items
    const r = lanza(snap, { ...fila, outcome: 'rechazado', title: 'Un título que nadie ha leído' })
    rechaza(r, 'outcome: «aprobado» → «rechazado»', 'title: ', 'tampoco sirve retirarla')
    expect(r.stderr).not.toContain('--unretract')
    // Ni el motivo firmado de la retirada.
    rechaza(
      lanza(snap, {
        ...fila,
        votesRetracted: { ...fila.votesRetracted!, reason: 'otro motivo, escrito a mano' },
      }),
      'votesRetracted.reason',
    )
  })

  it('otro reparto, o un primer reparto tras retirarlo, siguen negándose', () => {
    const votes: PlenoVote['votes'] = [{ bloc: 'PSOE', direction: 'en_contra' }]
    rechaza(
      lanza(makeSnapshot([sinEscanos()]), sinEscanos({ votes, outcome: 'rechazado' })),
      'ya está publicado con otro desglose',
    )
    const retirado = retractVoteBreakdown(makeSnapshot([sinEscanos()]), 'fixa-06', FIRMA)
    rechaza(lanza(validateSnapshot(retirado), sinEscanos()), 'publishes a tally again')
  })
})

describe('la vía que indica es la que hay', () => {
  it('retirar, levantar la retirada y publicar de nuevo deja el resultado nuevo y el rastro', () => {
    const nueva = sinEscanos({ outcome: 'rechazado' })
    rechaza(lanza(makeSnapshot([sinEscanos()]), nueva))
    const firma = ['--reason', FIRMA.reason, '--editor', FIRMA.editor]
    for (const extra of [[], ['--unretract']]) {
      const r = orden('retract-pleno-vote.ts', ['fixa-06', ...extra, ...firma])
      expect(r.status, r.stderr).toBe(0)
    }
    const r = orden('apply-pleno-vote.ts', ['--file', 'voto.json'])
    expect(r.status, r.stderr).toBe(0)
    const snap = JSON.parse(readFileSync(fichero(), 'utf8')) as PlenoVotesSnapshot
    expect(snap.items).toEqual([nueva])
    expect(snap.retractions[0]).toMatchObject({
      original: { outcome: 'aprobado' },
      revokedBy: FIRMA.editor,
    })
    // Una sola vez: el libro no admite otra retirada entera de la misma votación.
    const otra = lanza(snap, sinEscanos())
    rechaza(otra, 'tampoco sirve retirarla')
    expect(orden('retract-pleno-vote.ts', ['fixa-06', ...firma]).status).not.toBe(0)
  })

  const corregida = () => {
    const base = rx4hb4Item11()
    const fuente = { ...base.provenance!.breakdown!, kind: 'acta' as const, url: ACTA }
    const votes = [{ bloc: 'PSOE' as const, direction: 'a_favor' as const, seats: 11 }]
    return correctVoteBreakdown(
      makeSnapshot([base]),
      base.id,
      { votes, breakdownSource: fuente },
      FIRMA,
    )
  }
  it.each([
    ['corregida', corregida],
    [
      'con el plazo retirado',
      () => retractVoteDueBy(makeSnapshot([sinEscanos(conPlazo)]), 'fixa-06', FIRMA),
    ],
  ])('una votación %s no la admite, y lo dice', (_que, hacer) => {
    const snap = validateSnapshot(hacer())
    const r = lanza(snap, { ...snap.items[0], outcome: 'rechazado' })
    rechaza(r, 'tampoco sirve retirarla')
    expect(r.stderr).not.toContain('--unretract')
  })
})

describe('lo que sí actualiza', () => {
  it('la verificación, y dice qué campos cambian', () => {
    const p = deUnDocumento(ACTA)
    const cotejada = sinEscanos({
      provenance: {
        ...p,
        breakdown: {
          ...p.breakdown!,
          verification: 'verificado',
          quote: 'votan a favor los concejales del grupo socialista',
          verifiedBy: 'Test Curator',
          verifiedAgainst: {
            kind: 'video',
            url: 'https://www.youtube.com/watch?v=C5ZVIzmEK4U',
            publisher: 'Ayuntamiento',
            retrievedAt: '2026-05-21',
          },
        },
      },
      note: 'Votación nominal',
    })
    const r = lanza(makeSnapshot([sinEscanos({ department: 'Cultura' })]), cotejada)
    expect(r.status, r.stderr).toBe(0)
    expect(r.snap.items).toEqual([cotejada])
    expect(r.stdout).toContain('fixa-06 actualiza:')
    expect(r.stdout).toContain('provenance.breakdown.verification: «sin-verificar» → «verificado»')
    expect(r.stdout).toContain('note: (nada) → «Votación nominal»')
    expect(r.stdout).toContain('department: «Cultura» → (nada)')
    expect(r.stdout).not.toContain('outcome:')
  })

  it('una fila idéntica, aunque ordene los grupos de otra forma, no escribe', () => {
    const fila = sinEscanos()
    for (const votes of [fila.votes, [...fila.votes].reverse()]) {
      const r = lanza(makeSnapshot([fila]), { ...fila, votes })
      expect(r.status, r.stderr).toBe(0)
      expect(r.intacto).toBe(true)
      expect(r.stdout).toContain('no cambia nada')
    }
  })
})

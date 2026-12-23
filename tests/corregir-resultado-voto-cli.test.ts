/**
 * `npm run corregir-resultado`, de punta a punta en un directorio temporal: nunca
 * contra el public/data/ del repositorio.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  correccionesDeResultado,
  correctVoteBreakdown,
  retractVoteBreakdown,
  retractVoteDueBy,
  retractVoteRecord,
  validateSnapshot,
  type PlenoVotesSnapshot,
} from '../src/scraper/pleno-votes'
import { FICHEROS_DE_CORPORACION, makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'
import { TSX_DIRECTO } from './setup/tsx-directo'

const ID = 'fixa-01'
const DOCS = 'https://regmeet.com/files/uploads/aytoribarroja'
const ACTA = `${DOCS}/12-03-2026.Pleno2026-03-13/documentos/2026-07-30_13-45-56_0.pdf`
const OTRA_ACTA = `${DOCS}/12-03-2026.Pleno2026-03-13/documentos/inventada.pdf`
const PORTAL = 'https://regmeet.com/aytoribarroja/participaciones/abc?idioma=castellano'
const TITULO = 'Aprobación del expediente de contratación, título corregido'
const MOTIVO = 'El acta de la sesión recoge otra cosa en este punto.'
const FIRMA = {
  reason: MOTIVO,
  editor: 'María de la Fuente Llorens',
  at: '2026-10-01T10:00:00.000Z',
}

let d: string
const fichero = () => join(d, 'public/data/pleno-votes.json')
const lee = () => validateSnapshot(JSON.parse(readFileSync(fichero(), 'utf8')))
const fila = (s: PlenoVotesSnapshot) => s.items.find((v) => v.id === ID)!

function escribe(snap: PlenoVotesSnapshot, actas: { plenoId: string; url: string }[]) {
  const dato = (f: string, v: unknown) =>
    writeFileSync(join(d, 'public/data', f), JSON.stringify(v, null, 2) + '\n')
  dato('pleno-votes.json', snap)
  dato('pleno-actas.json', { items: actas })
  dato('plenos.json', { items: [{ id: 'fixa', date: '2026-03-12', link: PORTAL }] })
}

beforeEach(() => {
  d = mkdtempSync(join(tmpdir(), 'corregir-resultado-'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  for (const [f, v] of Object.entries(FICHEROS_DE_CORPORACION))
    writeFileSync(join(d, 'public/data', f), JSON.stringify(v))
})
afterEach(() => rmSync(d, { recursive: true, force: true }))

const orden = (script: string, argv: string[]) =>
  spawnSync(process.execPath, [...TSX_DIRECTO, resolve('scripts', script), ...argv], {
    cwd: d,
    encoding: 'utf8',
    timeout: 60_000,
  })
const corrige = (cambio: Record<string, string>, ...extra: string[]) =>
  orden('corregir-resultado-voto.ts', [
    ID,
    ...Object.entries({
      '--fuente': ACTA,
      '--reason': MOTIVO,
      '--editor': FIRMA.editor,
      ...cambio,
    }).flat(),
    ...extra,
  ])
const LISTADA = [{ plenoId: 'fixa', url: ACTA }]

const simple = () =>
  makeSnapshot([
    makeVote(ID, {
      dueBy: '2026-09-12',
      dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
    }),
    makeVote('fixa-02'),
  ])
const desgloseNuevo = {
  votes: [{ bloc: 'PSOE' as const, direction: 'a_favor' as const, seats: 11 }],
  breakdownSource: { ...fila(simple()).provenance!.breakdown!, url: ACTA },
}

describe('corrige y deja constancia', () => {
  it.each<[string, () => PlenoVotesSnapshot]>([
    ['una votación sin más', simple],
    ['con el desglose corregido', () => correctVoteBreakdown(simple(), ID, desgloseNuevo, FIRMA)],
    ['con el desglose retirado', () => retractVoteBreakdown(simple(), ID, FIRMA)],
    ['con el plazo retirado', () => retractVoteDueBy(simple(), ID, FIRMA)],
  ])('%s', (_que, hacer) => {
    const antes = validateSnapshot(hacer())
    escribe(antes, LISTADA)
    const r = corrige({ '--resultado': 'rechazado' })
    expect(r.status, r.stdout + r.stderr).toBe(0)
    expect(r.stdout).toContain('resultado: «aprobado» → «rechazado»')
    expect(r.stdout).toContain('npm run refresh')
    const s = lee()
    expect(fila(s)).toMatchObject({ outcome: 'rechazado', sourceUrl: ACTA })
    expect(fila(s).provenance!.outcome).toMatchObject({
      kind: 'acta',
      verification: 'sin-verificar',
    })
    for (const k of ['votes', 'votesRetracted', 'dueBy', 'dueByRetracted', 'title'] as const)
      expect(fila(s)[k]).toEqual(fila(antes)[k])
    expect(fila(s).provenance!.breakdown).toEqual(fila(antes).provenance!.breakdown)
    expect(s.retractions).toEqual(antes.retractions)
    expect(correccionesDeResultado(s, ID)).toHaveLength(1)
  })

  it('dos veces, con el portal y con el título, y `pleno-vote` no lo deshace', () => {
    escribe(simple(), LISTADA)
    writeFileSync(join(d, 'vieja.json'), JSON.stringify(fila(simple())))
    expect(corrige({ '--resultado': 'rechazado' }).status).toBe(0)
    const r = corrige({ '--resultado': 'aplazado', '--titulo': TITULO, '--fuente': PORTAL })
    expect(r.status, r.stderr).toBe(0)
    const s = lee()
    expect(fila(s)).toMatchObject({ outcome: 'aplazado', title: TITULO, sourceUrl: PORTAL })
    expect(correccionesDeResultado(s, ID).map((c) => c.originalOutcome)).toEqual([
      'aprobado',
      'rechazado',
    ])
    const antes = readFileSync(fichero(), 'utf8')
    const vieja = orden('apply-pleno-vote.ts', ['--file', 'vieja.json'])
    expect(vieja.status).toBe(1)
    expect(vieja.stderr).toContain('npm run corregir-resultado')
    expect(readFileSync(fichero(), 'utf8')).toBe(antes)
  })

  it('--dry-run enseña lo de antes y lo de después, y no escribe', () => {
    escribe(simple(), LISTADA)
    const antes = readFileSync(fichero(), 'utf8')
    const r = corrige({ '--resultado': 'rechazado', '--titulo': TITULO }, '--dry-run')
    expect(r.status, r.stderr).toBe(0)
    expect(r.stdout).toContain('resultado: «aprobado» → «rechazado»')
    expect(r.stdout).toContain(`título: «${fila(simple()).title}» → «${TITULO}»`)
    expect(readFileSync(fichero(), 'utf8')).toBe(antes)
  })
})

describe('se niega, y el fichero queda igual', () => {
  const desmentido = () =>
    makeSnapshot([
      makeVote(ID, {
        outcome: 'rechazado',
        votes: [
          { bloc: 'PSOE', direction: 'en_contra', seats: 11 },
          { bloc: 'PP', direction: 'a_favor', seats: 7 },
        ],
      }),
    ])
  const R = { '--resultado': 'rechazado' }
  it.each<[string, Record<string, string>, RegExp, (() => PlenoVotesSnapshot)?, object[]?]>([
    ['lo que ya dice', { '--resultado': 'aprobado' }, /no cambia nada/],
    ['un resultado que no existe', { '--resultado': 'ganado' }, /aprobado, rechazado/],
    ['sin nada que corregir', {}, /Uso:/],
    ['la cuenta de rol', { ...R, '--editor': 'civicpulse-curator' }, /--editor/],
    ['un motivo corto', { ...R, '--reason': 'corto' }, /--reason/],
    ['una dirección desconocida', { ...R, '--fuente': 'https://example.org/a.pdf' }, /--fuente/],
    ['un vídeo', { ...R, '--fuente': 'https://youtu.be/C5ZVIzmEK4U' }, /Admitidas: acta, regmeet/],
    ['otro PDF de la sesión', { ...R, '--fuente': OTRA_ACTA }, /no es el acta/],
    ['un acta que no está en la lista', R, /todavía no está en pleno-actas/, simple, []],
    [
      'el portal de otra sesión',
      { ...R, '--fuente': PORTAL.replace('abc', 'xyz') },
      /no es la página de la sesión/,
    ],
    ['una votación retirada', R, /está retirada/, () => retractVoteRecord(simple(), ID, FIRMA)],
    ['un reparto que lo desmiente', { '--resultado': 'aprobado' }, /corregir-voto/, desmentido],
    ['una opción que no conoce', { ...R, '--votos': 'PSOE:a_favor' }, /--votos/],
  ])('%s', (_que, cambio, dice, snap = simple, actas = LISTADA) => {
    escribe(validateSnapshot(snap()), actas as typeof LISTADA)
    const antes = readFileSync(fichero(), 'utf8')
    const r = corrige(cambio)
    expect(r.status, r.stdout).not.toBe(0)
    expect(r.stderr).toMatch(dice)
    expect(readFileSync(fichero(), 'utf8')).toBe(antes)
  })
})

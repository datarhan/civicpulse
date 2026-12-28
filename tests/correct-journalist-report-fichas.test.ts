/**
 * `correct-journalist-report`: fichas económicas, rótulo de cargo, rótulos de
 * relaciones y notas de curaduría.
 *
 * El 28-12-2026 se corrigió la narrativa de cuatro biografías y las fichas de al
 * lado siguieron diciendo lo mismo: la CLI no las alcanzaba. Las filas salen de
 * public/data/journalist-reports.json y las relee el validador de verdad.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { applyCorrection } from '../scripts/correct-journalist-report'
import {
  validateReportsSnapshot,
  type JournalistReport,
  type JournalistReportsSnapshot,
} from '../src/scraper/journalist'

const SNAP_TEXT = readFileSync(resolve(__dirname, '../public/data/journalist-reports.json'), 'utf8')
const snapshot = (): JournalistReportsSnapshot => JSON.parse(SNAP_TEXT)
const INFORME = 'a-juan-boix-bio'
const informe = (id = INFORME): JournalistReport => {
  const r = snapshot().items.find((x) => x.assignmentId === id)
  if (!r) throw new Error(`sin informe publicado ${id}`)
  return r
}
const NUEVO = 'Texto de prueba que no afirma nada de nadie.'
const revalida = (next: JournalistReport) => {
  const s = snapshot()
  s.items = s.items.map((r) => (r.id === next.id ? next : r))
  return validateReportsSnapshot(JSON.stringify(s)).items.find((r) => r.id === next.id)!
}
const seccion = (r: Pick<JournalistReport, 'sections'>, kind: string): any =>
  r.sections.find((s) => s.kind === kind)!.payload

const CASOS: Array<[string, (r: JournalistReport) => { get: string; set: (v: string) => void }]> = [
  [
    'financial[0].description',
    (r) => {
      const o = seccion(r, 'financial').items[0]
      return { get: o.description, set: (v) => (o.description = v) }
    },
  ],
  [
    'career-political[0].role',
    (r) => {
      const o = seccion(r, 'career-political').items[0]
      return { get: o.role, set: (v) => (o.role = v) }
    },
  ],
  [
    'relationships.nodes[1].label',
    (r) => {
      const o = seccion(r, 'relationships').nodes[1]
      return { get: o.label, set: (v) => (o.label = v) }
    },
  ],
  [
    'relationships.edges[1].relation',
    (r) => {
      const o = seccion(r, 'relationships').edges[1]
      return { get: o.relation, set: (v) => (o.relation = v) }
    },
  ],
  ['curatorNotes', (r) => ({ get: r.curatorNotes!, set: (v) => (r.curatorNotes = v) })],
]

describe.each(CASOS)('applyCorrection — %s', (campo, leer) => {
  it('cambia ese texto y nada más, y el validador lo acepta', () => {
    const r = informe()
    const { sections, curatorNotes, original } = applyCorrection(r, campo, `  ${NUEVO} `)
    expect(original).toBe(leer(informe()).get)
    const next = { ...r, sections, curatorNotes: curatorNotes ?? r.curatorNotes }
    const esperado = informe()
    leer(esperado).set(NUEVO)
    expect(next).toEqual(esperado)
    expect(leer(revalida(next)).get).toBe(NUEVO)
  })

  it('no cambia el informe que recibe', () => {
    const r = informe()
    applyCorrection(r, campo, NUEVO)
    expect(r).toEqual(informe())
  })

  it('rechaza un texto vacío y uno que no cambia nada', () => {
    const r = informe()
    expect(() => applyCorrection(r, campo, '  ')).toThrow(/blank/)
    expect(() => applyCorrection(r, campo, leer(r).get)).toThrow(/no-op/)
  })
})

describe('applyCorrection — límites de los campos nuevos', () => {
  it.each([
    'financial[99].description',
    'career-political[99].role',
    'relationships.nodes[99].label',
    'relationships.edges[99].relation',
  ])('%s: fuera de rango', (campo) => {
    expect(() => applyCorrection(informe(), campo, NUEVO)).toThrow(/out of range/)
  })

  // Un importe, un año o quién es cada nodo son otra afirmación, no su redacción.
  it.each([
    'financial[0].amountEuros',
    'financial[0].year',
    'financial.description',
    'career-political[0].org',
    'relationships.nodes[0].id',
    'relationships.edges[0].from',
    'curatorNotes.algo',
  ])('%s no es un campo corregible', (campo) => {
    expect(() => applyCorrection(informe(), campo, NUEVO)).toThrow()
  })

  it('sin sección de relaciones no corrige nada', () => {
    const r = informe()
    r.sections = r.sections.filter((s) => s.kind !== 'relationships')
    expect(() => applyCorrection(r, 'relationships.nodes[0].label', NUEVO)).toThrow(/exactly 1/)
  })
})

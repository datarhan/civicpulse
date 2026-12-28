/**
 * `correct-journalist-report --redact`: quitar un dato personal sin volver a
 * publicarlo en la bitácora.
 *
 * Una corrección ordinaria guarda el texto anterior entero en `original`, y la
 * página lo imprime. Con un dato personal eso lo publica otra vez. Las personas
 * y el documento de estas pruebas son inventados; las filas sobre las que se
 * plantan son las publicadas.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sha256Short } from '../src/scraper/hash'
import {
  validateReportsSnapshot,
  type JournalistReport,
  type JournalistReportsSnapshot,
} from '../src/scraper/journalist'
import { aplicarRedaccion, applyCorrection } from '../scripts/correct-journalist-report'
import { exportSoulMarkdown } from '../src/scraper/journalist-soul-export'

const SNAP = readFileSync(resolve(__dirname, '../public/data/journalist-reports.json'), 'utf8')
const snapshot = (): JournalistReportsSnapshot => JSON.parse(SNAP)
const EXTRACTO =
  'LISTA DE ADMITIDOS. FICTICIA INVENTADA, Aurelia ***1234** · Convocatoria de 2013 del Ministerio.'
const RECORTADO = 'LISTA DE ADMITIDOS. […] · Convocatoria de 2013 del Ministerio.'
const CUERPO =
  'Aparece Aurelia Ficticia Inventada en una lista de admitidos, que no es la concejal.'
const LIMPIO = 'Las menciones halladas son de otras personas.'
const firma = {
  reason: 'El texto reproducía datos de una persona ajena al informe.',
  editor: 'Aurora Quintana Vidal',
  correctedAt: '2026-12-28',
}

/** Un informe publicado con el dato inventado en una narrativa y en una fuente externa. */
function conDato(): { r: JournalistReport; campo: string; fuente: string } {
  const r = snapshot().items.find((x) => x.assignmentId === 'a-teresa-pozuelo-bio')!
  const nar = r.sections.find((s) => s.kind === 'narrative')!
  if (nar.kind !== 'narrative') throw new Error('sin narrativa')
  nar.payload.bodyMarkdown = CUERPO
  const f = r.sources.find((x) => x.kind !== 'local-snapshot')!
  f.excerpt = EXTRACTO
  return {
    r,
    campo: `narrative.${nar.payload.heading}.bodyMarkdown`,
    fuente: `sources.${f.id}.excerpt`,
  }
}
const revalida = (next: JournalistReport) => {
  const s = snapshot()
  s.items = s.items.map((x) => (x.id === next.id ? next : x))
  return validateReportsSnapshot(JSON.stringify(s)).items.find((x) => x.id === next.id)!
}

describe('--redact', () => {
  it('cambia el texto y deja en la bitácora su huella, no sus palabras', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    const fila = report.corrections.at(-1)!
    expect(fila).toEqual({
      field: campo,
      original: `texto · sha256:${sha256Short(JSON.stringify(CUERPO))}`,
      corrected: LIMPIO,
      ...firma,
    })
    expect(JSON.stringify([report.sections, report.corrections])).not.toMatch(/Aurelia|Ficticia/)
    expect(revalida(report).corrections.at(-1)).toEqual(fila)
  })

  it('barre las filas anteriores del mismo campo, que guardaban el texto', () => {
    const { r, campo } = conDato()
    const otra = { ...firma, field: 'curatorNotes', original: 'uno', corrected: 'dos' }
    r.corrections = [{ ...firma, field: campo, original: 'antes de todo', corrected: CUERPO }, otra]
    const { report, barridas } = aplicarRedaccion(r, campo, LIMPIO, firma)
    expect(barridas).toBe(1)
    expect(report.corrections[0].original).toMatch(/^texto · sha256:[0-9a-f]{12}$/)
    expect(report.corrections[0].corrected).toMatch(/^texto · sha256:[0-9a-f]{12}$/)
    expect(report.corrections[0].reason).toBe(firma.reason)
    expect(report.corrections[1]).toEqual(otra)
  })

  it('una segunda redacción no hace la huella de una huella', () => {
    const { r, campo } = conDato()
    const uno = aplicarRedaccion(r, campo, LIMPIO, firma).report
    const dos = aplicarRedaccion(uno, campo, 'No consta ninguna mención.', firma).report
    expect(dos.corrections.at(-2)!.original).toBe(uno.corrections.at(-1)!.original)
  })

  it('de un extracto externo sólo quita: lo que queda sigue siendo literal', () => {
    const { r, fuente } = conDato()
    const { report } = aplicarRedaccion(r, fuente, RECORTADO, firma)
    const id = fuente.split('.')[1]
    expect(report.sources.find((s) => s.id === id)!.excerpt).toBe(RECORTADO)
    for (const malo of [
      'LISTA DE EXCLUIDOS. […] · Convocatoria de 2013 del Ministerio.',
      '· Convocatoria de 2013 del Ministerio. […] LISTA DE ADMITIDOS.',
      'LISTA DE ADMITIDOS. · Convocatoria de 2013 del Ministerio.',
      '[…]',
    ])
      expect(() => aplicarRedaccion(r, fuente, malo, firma)).toThrow()
  })

  it('no deja que el motivo repita lo que quita', () => {
    const { r, campo } = conDato()
    expect(() =>
      aplicarRedaccion(r, campo, LIMPIO, {
        ...firma,
        reason: 'Se retira el nombre de Aurelia, ajena al informe.',
      }),
    ).toThrow(/reason/)
  })

  it('dice en qué otros campos del informe sigue el dato, sin repetirlo', () => {
    const { r, campo, fuente } = conDato()
    const { quedan } = aplicarRedaccion(r, campo, LIMPIO, firma)
    expect(quedan).toContain(fuente)
    expect(quedan.join(' ')).not.toMatch(/Aurelia|Ficticia/i)
    const limpio = aplicarRedaccion(r, fuente, RECORTADO, firma).report
    expect(aplicarRedaccion(limpio, campo, LIMPIO, firma).quedan).toEqual([])
  })

  // Con palabras sueltas señalaba una docena de campos sanos en el primer ensayo
  // (años, meses, los apellidos de la propia concejala), y un aviso así no se lee.
  it('no señala años, palabras sueltas ni el nombre de la persona del informe', () => {
    const { r, campo, fuente } = conDato()
    const nar = r.sections.find((s) => s.kind === 'narrative')!
    if (nar.kind !== 'narrative') throw new Error('sin narrativa')
    nar.payload.bodyMarkdown =
      'En 2013, Aurelia Pozuelo Martín figura en la lista de la Universidad.'
    expect(JSON.stringify(r.sections)).toMatch(/Pozuelo Mart[ií]n/)
    r.curatorNotes = 'Comprobado en 2013: la Universidad no lo confirma.'
    const limpio = { ...r, sources: r.sources.filter((s) => !fuente.includes(`.${s.id}.`)) }
    expect(aplicarRedaccion(limpio, campo, 'No consta ninguna mención.', firma).quedan).toEqual([])
    r.curatorNotes = 'La persona es Aurelia  Pozuelo.'
    expect(
      aplicarRedaccion({ ...limpio, curatorNotes: r.curatorNotes }, campo, 'Nada.', firma).quedan,
    ).toEqual(['curatorNotes'])
  })

  it('la firma una persona, y sólo sobre texto', () => {
    const { r, campo } = conDato()
    expect(() =>
      aplicarRedaccion(r, campo, LIMPIO, { ...firma, editor: 'civicpulse-curator' }),
    ).toThrow(/editor/)
    expect(() => aplicarRedaccion(r, 'career-political[0].endYear', '2025', firma)).toThrow(
      /--redact/,
    )
  })

  it('no cambia el informe que recibe', () => {
    const { r, campo } = conDato()
    const antes = JSON.stringify(r)
    aplicarRedaccion(r, campo, LIMPIO, firma)
    expect(JSON.stringify(r)).toBe(antes)
  })

  it('una huella mal escrita no valida', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    report.corrections.at(-1)!.original = 'texto · sha256:corta'
    expect(() => revalida(report)).toThrow(/huella/)
  })

  it('el soul.md dice que no lo reproduce, en vez de citar la huella como texto', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    const md = exportSoulMarkdown(report, { subjectName: 'Prueba' } as never)
    expect(md).toContain('antes: no se reproduce (texto · sha256:')
    expect(md).not.toMatch(/«texto · sha256/)
  })

  it('una corrección ordinaria de un extracto externo sigue rechazada', () => {
    const { r, fuente } = conDato()
    expect(() => applyCorrection(r, fuente, RECORTADO)).toThrow(/local-snapshot/)
  })
})

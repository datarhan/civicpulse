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
import { TEXTO_RETIRADO } from '../src/lib/texto-retirado.js'
import { loRetirado, rechazoDeRecorte, reproduce } from '../src/scraper/journalist/redaccion'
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
  it('cambia el texto y deja en la bitácora una marca, no sus palabras', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    const fila = report.corrections.at(-1)!
    expect(fila).toEqual({
      field: campo,
      original: TEXTO_RETIRADO,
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
    expect(report.corrections[0].original).toBe(TEXTO_RETIRADO)
    expect(report.corrections[0].corrected).toBe(TEXTO_RETIRADO)
    expect(report.corrections[0].reason).toBe(firma.reason)
    expect(report.corrections[1]).toEqual(otra)
  })

  it('una segunda redacción también barre la primera', () => {
    const { r, campo } = conDato()
    const uno = aplicarRedaccion(r, campo, LIMPIO, firma).report
    const dos = aplicarRedaccion(uno, campo, 'No consta ninguna mención.', firma).report
    expect(dos.corrections.at(-2)).toMatchObject({
      original: TEXTO_RETIRADO,
      corrected: TEXTO_RETIRADO,
    })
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

  it('reconoce el dato escrito de otra manera', () => {
    const quita = (antes: string, propio: string[] = []) => loRetirado(antes, 'Nada.', propio)
    for (const [antes, otro] of [
      ['Aurelia Ficticia Inventada', 'FICTICIA, Aurelia'],
      ['FICTICIA INVENTADA, Aurelia', 'aurelia ficticia'],
      ['Aurelia Ficticia-Inventada', 'Ficticia Inventada'],
      ['Aurelia M. Ficticia', 'Aurelia Ficticia'],
      ['Aurelia Ficticia', 'la señora Aurelia Ficti-\ncia'],
      ['Tel. 612 345 678', 'llame al 612345678'],
      ['DNI 12.345.678-Z', '12345678Z'],
      ['***1234**', 'acabado en ***1234**'],
      ['nació el 29-08-1950', '29/08/1950'],
      ['Escriba a a.f@ejemplo.test.', 'su correo («a.f@ejemplo.test»)'],
      ['+34 612 345 678', '612 345 678'],
      ['612 345 678', '612\u00a0345\u00a0678'],
      ['961234567', '(96) 123 45 67'],
      ['Aurelia Ficticia', 'FICTICIA INVENTADA, Aurelia'],
      ['nació el 29/8/1950', '29/08/1950'],
    ])
      expect(reproduce(otro, quita(antes)), otro).toBe(true)
    // Lo que no es de nadie no se señala.
    for (const x of ['2013-2017', '**2013**', '15-09-2023', '11.250 €', 'Partido Popular'])
      expect(reproduce(x, quita(`${x}, según consta`)), x).toBe(false)
    // Un familiar con los apellidos de la persona del informe.
    const hermana = quita('Aurelia Pozuelo Martín', ['teresa', 'pozuelo', 'martin'])
    expect(reproduce('POZUELO MARTÍN, Aurelia', hermana)).toBe(true)
    expect(reproduce('Teresa Pozuelo Martín, en 2013', hermana)).toBe(false)
    // Quitar una de dos menciones deja la otra a la vista.
    expect(
      reproduce(
        'Aurelia Ficticia',
        loRetirado('Aurelia Ficticia y Aurelia Ficticia', 'Aurelia Ficticia'),
      ),
    ).toBe(true)
  })

  it('un corte no parte palabras ni números, y admite el final corto', () => {
    expect(rechazoDeRecorte('inadmitido: Aurelia', '[…]admitido: […]')).not.toBeNull()
    expect(rechazoDeRecorte('Son 11.250 € para Aurelia', 'Son 11[…]250 € […]')).not.toBeNull()
    expect(rechazoDeRecorte('Admitida: Aurelia F. Inventada.', 'Admitida: […].')).toBeNull()
  })

  it('barre la bitácora aunque el campo ya esté limpio, y bajo su encabezado anterior', () => {
    const { r, campo } = conDato()
    const nar = r.sections.find((s) => s.kind === 'narrative')!
    if (nar.kind !== 'narrative') throw new Error('sin narrativa')
    nar.payload.bodyMarkdown = LIMPIO
    const h = nar.payload.heading
    r.corrections = [
      { ...firma, field: 'narrative.Antiguo.bodyMarkdown', original: CUERPO, corrected: LIMPIO },
      { ...firma, field: 'narrative.Antiguo.heading', original: 'Antiguo', corrected: h },
    ]
    const { report, barridas } = aplicarRedaccion(r, campo, LIMPIO, firma)
    expect(barridas).toBe(1)
    expect(JSON.stringify(report.corrections)).not.toMatch(/Aurelia/)
    expect(() => aplicarRedaccion(report, campo, LIMPIO, firma)).toThrow(/already/)
  })

  it('barre también donde una corrección que no cambia nada se rechaza', () => {
    const { r, fuente } = conDato()
    r.curatorNotes = LIMPIO
    r.sources = r.sources.map((s) =>
      fuente.includes(`.${s.id}.`) ? { ...s, excerpt: RECORTADO } : s,
    )
    const role = r.sections.find((s) => s.kind === 'career-political')!
    if (role.kind !== 'career-political') throw new Error('sin carrera')
    const campos: [string, string][] = [
      ['curatorNotes', LIMPIO],
      [fuente, RECORTADO],
      ['career-political[0].role', role.payload.items[0].role],
    ]
    for (const [field, limpio] of campos) {
      r.corrections = [{ ...firma, field, original: CUERPO, corrected: limpio }]
      const { report, barridas } = aplicarRedaccion(r, field, limpio, firma)
      expect(barridas, field).toBe(1)
      expect(JSON.stringify(report.corrections), field).not.toMatch(/Aurelia/)
    }
  })

  it('un encabezado que llevaba el nombre también sale de la bitácora', () => {
    const { r, campo } = conDato()
    const h = campo.slice('narrative.'.length, -'.bodyMarkdown'.length)
    r.corrections = [
      { ...firma, field: 'narrative.Aurelia Ficticia.bodyMarkdown', original: 'a', corrected: 'b' },
      {
        ...firma,
        field: 'narrative.Aurelia Ficticia.heading',
        original: 'Aurelia Ficticia',
        corrected: h,
      },
    ]
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    expect(JSON.stringify(report.corrections)).not.toMatch(/Aurelia/)
    expect(report.corrections.map((c) => c.field)).toEqual([campo, `narrative.${h}.heading`, campo])
  })

  it('un motivo corriente no se rechaza por sus palabras comunes', () => {
    const { r, campo } = conDato()
    const nar = r.sections.find((s) => s.kind === 'narrative')!
    if (nar.kind !== 'narrative') throw new Error('sin narrativa')
    nar.payload.bodyMarkdown = 'Para ello, Aurelia Ficticia firmó. Según consta, una vez.'
    const reason = 'Según el criterio de la casa, se quita para proteger a una persona ajena.'
    expect(() => aplicarRedaccion(r, campo, LIMPIO, { ...firma, reason })).not.toThrow()
  })

  it('no imprime el dato en la dirección del campo', () => {
    const { r } = conDato()
    const nar = r.sections.find((s) => s.kind === 'narrative')!
    if (nar.kind !== 'narrative') throw new Error('sin narrativa')
    nar.payload.heading = 'Aurelia Ficticia'
    expect(() =>
      aplicarRedaccion(r, 'narrative.Aurelia Ficticia.bodyMarkdown', LIMPIO, firma),
    ).toThrow(/address/)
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

  it('una marca mal escrita, o firmada por la cuenta de rol, no valida', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    report.corrections.at(-1)!.original = 'texto · otra cosa'
    expect(() => revalida(report)).toThrow(/marca/)
    report.corrections.at(-1)!.original = TEXTO_RETIRADO
    report.corrections.at(-1)!.editor = 'civicpulse-curator'
    expect(() => revalida(report)).toThrow(/persona/)
  })

  it('el soul.md dice que no lo reproduce, en vez de citar la marca como texto', () => {
    const { r, campo } = conDato()
    const { report } = aplicarRedaccion(r, campo, LIMPIO, firma)
    const md = exportSoulMarkdown(report, { subjectName: 'Prueba' } as never)
    expect(md).toContain('antes: no se reproduce')
    expect(md).not.toMatch(/«texto · /)
  })

  it('una corrección ordinaria de un extracto externo sigue rechazada', () => {
    const { r, fuente } = conDato()
    expect(() => applyCorrection(r, fuente, RECORTADO)).toThrow(/local-snapshot/)
  })
})

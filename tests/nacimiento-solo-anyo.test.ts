/**
 * De un nacimiento se publica sólo el año. La fecha de estas pruebas es
 * inventada y se planta en un informe publicado, en todas las formas en que las
 * biografías la escribían.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TEXTO_RETIRADO } from '../src/lib/texto-retirado.js'
import {
  dejarSoloAnyo,
  nacimientosEnteros,
  posiblesNacimientos,
} from '../src/scraper/journalist/nacimiento'
import { rechazoDeRecorte } from '../src/scraper/journalist/redaccion'
import { validateReportsSnapshot, type JournalistReport } from '../src/scraper/journalist'
import { exportSoulMarkdown } from '../src/scraper/journalist-soul-export'
import { aplicarSoloAnyo } from '../scripts/correct-journalist-report'

const SNAP = readFileSync(resolve(__dirname, '../public/data/journalist-reports.json'), 'utf8')
const DOB = '1950-08-03'
const EXTRACTO =
  'PRESENTACIÓN 3 de Agosto 1950 VALÈNCIA · (10) Fecha de nacimiento: 03/08/1950 · fin'
const firma = {
  reason: 'De la fecha de nacimiento se publica sólo el año.',
  editor: 'Aurora Quintana Vidal',
  correctedAt: '2026-12-29',
}
const FORMAS: [string, string][] = [
  [
    'Nació el 3 de agosto de 1950 en Valencia, según su propio CV.',
    'Nació en 1950 en Valencia, según su propio CV.',
  ],
  ['Alguien (Valencia, 3 de agosto de 1950) es concejal.', 'Alguien (Valencia, 1950) es concejal.'],
  ['CV leído (nacido 03-08-1950 València; ADE).', 'CV leído (nacido en 1950 València; ADE).'],
  ['CV leído: nacimiento 03-08-1950, taller.', 'CV leído: nacimiento 1950, taller.'],
  ['Nacida en Madrid el 3/8/1950; licenciada.', 'Nacida en Madrid en 1950; licenciada.'],
  ['El CV dice «3 AGOSTO 1950 VALÈNCIA».', 'El CV dice «[…] 1950 VALÈNCIA».'],
  ['Va nàixer el 3 d’agost de 1950.', 'Va nàixer en 1950.'],
  ['Dice «PRESENTACIÓN 3 AGOSTO 1950 X».', 'Dice «PRESENTACIÓN […] 1950 X».'],
  ['Nació el 3 ago. 1950.', 'Nació en 1950.'],
  ['Nació el 3º de agosto del año 1950.', 'Nació en 1950.'],
  ['Nació el día tres de agosto de 1950.', 'Nació en 1950.'],
  ['Nacido 1950/08/03, taller.', 'Nacido en 1950, taller.'],
]

function conFecha(prosa: string): JournalistReport {
  const r = JSON.parse(SNAP).items.find(
    (x: JournalistReport) => x.assignmentId === 'a-eva-lara-bio',
  ) as JournalistReport
  // El informe trae la suya, completa o ya recortada: se le pone la inventada.
  const suya = JSON.stringify(dejarSoloAnyo(r)?.report ?? r)
  const n = JSON.parse(suya) as JournalistReport
  for (const s of n.sections) {
    if (s.kind === 'identity') s.payload.dateOfBirth = DOB
    if (s.kind === 'timeline') s.payload.events[0].date = DOB
  }
  const nar = n.sections.find((s) => s.kind === 'narrative')!
  if (nar.kind === 'narrative') nar.payload.bodyMarkdown = prosa
  n.curatorNotes = prosa
  n.sources.find((s) => s.kind !== 'local-snapshot')!.excerpt = EXTRACTO
  n.corrections = [
    {
      ...firma,
      field: 'curatorNotes',
      original: prosa,
      corrected: `${prosa} Más.`,
      reason: 'Una corrección anterior de las notas.',
    },
  ]
  return n
}
const revalida = (next: JournalistReport) => {
  const s = JSON.parse(SNAP)
  s.items = s.items.map((x: JournalistReport) => (x.id === next.id ? next : x))
  return validateReportsSnapshot(JSON.stringify(s)).items.find((x) => x.id === next.id)!
}

describe('sólo el año de nacimiento', () => {
  it.each(FORMAS)('reescribe «%s»', (antes, despues) => {
    const { report } = dejarSoloAnyo(conFecha(antes))!
    const nar = report.sections.find((s) => s.kind === 'narrative')!
    expect(nar.kind === 'narrative' && nar.payload.bodyMarkdown).toBe(despues)
    expect(report.curatorNotes).toBe(despues)
  })

  it('la quita de la tarjeta, la cronología, el extracto y la bitácora, y valida', () => {
    const { report, campos } = aplicarSoloAnyo(conFecha(FORMAS[0][0]), firma)
    const r = revalida(report)
    expect(JSON.stringify(r)).not.toMatch(/1950-08-03|0?3[-/]0?8[-/]1950|3 (?:de )?agosto/i)
    const identidad = r.sections.find((s) => s.kind === 'identity')!
    expect(identidad.kind === 'identity' && identidad.payload.dateOfBirth).toBe('1950')
    const cron = r.sections.find((s) => s.kind === 'timeline')!
    expect(cron.kind === 'timeline' && cron.payload.events[0].date).toBe('1950')
    expect(r.corrections[0].original).toBe('Nació el […] 1950 en Valencia, según su propio CV.')
    expect(r.corrections.at(-1)).toMatchObject({
      field: 'identity.dateOfBirth',
      original: TEXTO_RETIRADO,
      corrected: '1950',
      editor: firma.editor,
    })
    expect(campos.length).toBeGreaterThanOrEqual(6)
    const soul = exportSoulMarkdown(r, { subjectName: 'Eva Lara Catalá' })
    expect(soul).toContain('**Año de nacimiento:** 1950')
    expect(soul).not.toMatch(/3 (?:de )?agosto|08-03/i)
  })

  it('en el extracto sólo quita, con el corte marcado', () => {
    const r = dejarSoloAnyo(conFecha('x'))!.report
    const e = r.sources.find((s) => s.kind !== 'local-snapshot')!.excerpt!
    expect(e).toBe('PRESENTACIÓN […] 1950 VALÈNCIA · (10) Fecha de nacimiento: […] 1950 · fin')
    expect(rechazoDeRecorte(EXTRACTO, e)).toBeNull()
  })

  it('no toca otra fecha del mismo año, ni la que la contiene', () => {
    const otra = 'Cargo desde el 4 de agosto de 1950, el 13/08/1950 y el 13 de agosto de 1950.'
    const nar = dejarSoloAnyo(conFecha(otra))!.report.sections.find((s) => s.kind === 'narrative')!
    expect(nar.kind === 'narrative' && nar.payload.bodyMarkdown).toBe(otra)
  })

  it('se para si la fecha queda en una dirección, si el motivo la repite o sin persona', () => {
    const r = conFecha('x')
    const enUrl = {
      ...r,
      sources: r.sources.map((s, i) => (i ? s : { ...s, url: `https://x.es/${DOB}` })),
    }
    expect(() => dejarSoloAnyo(enUrl)).toThrow(/still in: sources\.0\.url/)
    expect(() =>
      aplicarSoloAnyo(r, { ...firma, reason: 'Se quita el 3 de agosto de 1950.' }),
    ).toThrow(/repeats the date/)
    expect(() => aplicarSoloAnyo(r, { ...firma, editor: 'civicpulse-curator' })).toThrow(/editor/)
  })

  it('una segunda pasada no tiene nada que quitar', () => {
    const { report } = aplicarSoloAnyo(conFecha('x'), firma)
    expect(dejarSoloAnyo(report)).toBeNull()
    expect(() => aplicarSoloAnyo(report, firma)).toThrow(/nothing would change/)
  })

  it.each([
    'Nació en 1950, un 3 de agosto.',
    'Cada 3 de agosto cumple años.',
    'Nació: agosto 3, 1950.',
  ])('no da por quitado lo que no sabe quitar: «%s»', (prosa) => {
    expect(() => dejarSoloAnyo(conFecha(prosa))).toThrow(/still in/)
  })

  it('ve un nacimiento entero aunque la tarjeta no lo lleve', () => {
    const r = dejarSoloAnyo(conFecha('x'))!.report
    expect(nacimientosEnteros(r)).toEqual([])
    const n = { ...r, curatorNotes: 'CV leído: nacida en Madrid el 4 de mayo de 1951.' }
    expect(nacimientosEnteros(n)).toEqual(['curatorNotes'])
  })

  /** Un informe publicado con la tarjeta que se diga y esa frase en un extracto. */
  const conTarjeta = (dateOfBirth: string | null, excerpt: string) => {
    const r = dejarSoloAnyo(conFecha('x'))!.report
    for (const s of r.sections) if (s.kind === 'identity') s.payload.dateOfBirth = dateOfBirth
    r.sources = [{ ...r.sources.find((s) => s.kind !== 'local-snapshot')!, excerpt }]
    return r
  }

  it.each([
    'Alguien Apellido (Valencia, 11 de julio de 1951) es concejal.',
    'CURRÍCULUM 15 ENERO 1951 VALÈNCIA alguien@example.org',
    'CV · 15ENERO1951 · taller',
    'València, 3 d’agost de 1951. Estudis: ADE.',
    'Datos: 11/07/1951, casado.',
    'Datos: 1951-07-11, casado.',
    'Datos: 1.º de julio del año 1951.',
    'Datos: once de julio de 1951.',
    'Datos: julio 11, 1951.',
  ])('sin fecha en la tarjeta, para ante «%s»', (texto) => {
    const r = conTarjeta(null, texto)
    expect(nacimientosEnteros(r)).toEqual([])
    expect(posiblesNacimientos(r)).toEqual(['sources.0.excerpt'])
  })

  it('con el año en la tarjeta, sólo duda de las fechas de ese año y del paréntesis de lugar', () => {
    const acto = 'Gerente desde el 1 de marzo de 1986; BOP de 01-05-2007.'
    expect(posiblesNacimientos(conTarjeta('1951', acto))).toEqual([])
    expect(posiblesNacimientos(conTarjeta(null, acto))).toEqual(['sources.0.excerpt'])
    expect(posiblesNacimientos(conTarjeta('1951', `${acto} 15 ENERO 1951`))).toHaveLength(1)
    const otro = 'Alguien (Valencia, 11 de julio de 1985) es concejal.'
    expect(posiblesNacimientos(conTarjeta('1951', otro))).toHaveLength(1)
  })

  it('no duda de una fecha de este mandato, de un año suelto ni de las fechas de las fuentes', () => {
    const r = conTarjeta(null, 'Pleno del 17 de junio de 2023. Licenciada en 1998. Ley 7/1985.')
    r.sources[0].publishedAt = '2007-05-01'
    r.sources[0].url = 'https://x.es/2007-05-01/a'
    expect(posiblesNacimientos(r)).toEqual([])
  })

  it.each(['Nacida en Madrid', 'Nace', 'Nacimiento', 'Naix a València', 'Nació en Madrid'])(
    'en la cronología, «%s» con día es un nacimiento entero',
    (label) => {
      const r = conTarjeta(null, 'x')
      const cron = r.sections.find((s) => s.kind === 'timeline')!
      if (cron.kind === 'timeline')
        cron.payload.events[0] = { ...cron.payload.events[0], date: '1951-07-11', label }
      expect(nacimientosEnteros(r)).toHaveLength(1)
    },
  )

  it('ningún informe publicado da un nacimiento con día y mes', () => {
    const items = JSON.parse(SNAP).items as JournalistReport[]
    const conAnyo = items.filter((r) =>
      r.sections.some((s) => s.kind === 'identity' && s.payload.dateOfBirth),
    )
    // Que haya mirado algo: los quince que llevan su año.
    expect(conAnyo.length).toBeGreaterThanOrEqual(15)
    expect(items.flatMap((r) => nacimientosEnteros(r).map((c) => `${r.id} ${c}`))).toEqual([])
    expect(items.flatMap((r) => posiblesNacimientos(r).map((c) => `${r.id} ${c}`))).toEqual([])
  })
})

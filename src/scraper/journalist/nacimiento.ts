/**
 * De la fecha de nacimiento de un cargo se publica sólo el año: el día y el mes
 * no hacen falta para nada de lo que una biografía sostiene, y con el nombre
 * completo sirven para suplantar a alguien.
 *
 * `dejarSoloAnyo` los quita del informe ENTERO de una vez, porque la fecha se
 * copia: la tarjeta de identidad, la cronología, la frase que abre la biografía,
 * el extracto del CV, las notas y las filas de la bitácora que guardaban
 * versiones anteriores. La usan `correct-journalist-report --birth-year-only`
 * (lo publicado, firmado por una persona) y `promote-report` (lo que se publica).
 *
 * Quita el dato del sitio, no del repositorio ni del documento que se cita.
 */
import type { JournalistReport } from './types'

const MESES = [
  'enero|gener',
  'febrero|febrer',
  'marzo|març',
  'abril',
  'mayo|maig',
  'junio|juny',
  'julio|juliol',
  'agosto|agost',
  'septiembre|setiembre|setembre',
  'octubre',
  'noviembre|novembre',
  'diciembre|desembre',
]

const COMPLETA = /^(\d{4})-(\d{2})-(\d{2})/

/** Las formas de escribir ESA fecha; ninguna otra. */
function formasDe(iso: string): { anyo: string; fecha: string } | null {
  const m = COMPLETA.exec(iso)
  if (!m) return null
  const [, a, mes, dia] = m
  const d = `0?${Number(dia)}`
  const n = `0?${Number(mes)}`
  const nombre = `(?:${MESES[Number(mes) - 1]})`
  return {
    anyo: a,
    fecha:
      `(?<!\\d)(?:${a}-${mes}-${dia}(?:T[\\d:.]+Z?)?|` +
      `${d}\\s*[-/.]\\s*${n}\\s*[-/.]\\s*(?:${a}|${a.slice(2)})|` +
      `${d}\\s+(?:de\\s+|d[’']\\s*)?${nombre}(?:\\s+del?)?,?\\s+${a})(?!\\d)`,
  }
}

/** Las direcciones del informe no son prosa: cambiarlas rompería el enlace. */
const INTOCABLES = new Set(['url', 'localPath', 'cvUrl', 'photoUrl', 'id', 'sourceIds'])

export interface SoloAnyo {
  report: JournalistReport
  anyo: string
  /** Dónde estaba, por su dirección; nunca la fecha. */
  campos: string[]
}

/** `null` si el informe no trae la fecha completa: no hay nada que quitar. */
export function dejarSoloAnyo(report: JournalistReport): SoloAnyo | null {
  const identidad = report.sections.find((s) => s.kind === 'identity')
  const formas = formasDe(
    identidad?.kind === 'identity' ? (identidad.payload.dateOfBirth ?? '') : '',
  )
  if (!formas) return null
  const { anyo, fecha } = formas
  const sola = new RegExp(`^${fecha}$`, 'i')
  const campos: string[] = []

  /** En palabras ajenas o ya publicadas el corte se marca; en prosa nuestra se reescribe. */
  const cortar = (t: string) => t.replace(new RegExp(fecha, 'gi'), `[…] ${anyo}`)
  const redactar = (t: string) =>
    t
      .replace(new RegExp(`«${fecha}`, 'gi'), `«[…] ${anyo}`)
      .replace(new RegExp(`\\bel\\s+${fecha}`, 'gi'), `en ${anyo}`)
      .replace(new RegExp(`\\b(nacid[oa])\\s+${fecha}`, 'gi'), `$1 en ${anyo}`)
      .replace(new RegExp(fecha, 'gi'), anyo)

  const recorrer = (v: unknown, en: string, cambia: (t: string) => string): unknown => {
    if (typeof v === 'string') {
      const nuevo = sola.test(v) ? anyo : cambia(v)
      if (nuevo !== v) campos.push(en)
      return nuevo
    }
    if (Array.isArray(v)) return v.map((x, i) => recorrer(x, `${en}[${i}]`, cambia))
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [
          k,
          INTOCABLES.has(k) ? x : recorrer(x, `${en}.${k}`, cambia),
        ]),
      )
    return v
  }

  const next: JournalistReport = {
    ...report,
    sections: report.sections.map((s, i) => ({
      ...s,
      payload: recorrer(
        s.payload,
        s.kind === 'narrative' ? `narrative.${s.payload.heading}` : `${s.kind}[${i}]`,
        redactar,
      ),
    })) as JournalistReport['sections'],
    sources: report.sources.map(
      (s) => recorrer(s, `sources.${s.id}`, cortar) as JournalistReport['sources'][number],
    ),
    warnings: recorrer(report.warnings, 'warnings', redactar) as string[],
    ...(report.curatorNotes
      ? { curatorNotes: recorrer(report.curatorNotes, 'curatorNotes', redactar) as string }
      : {}),
    corrections: recorrer(
      report.corrections,
      'corrections',
      cortar,
    ) as JournalistReport['corrections'],
  }
  // La réplica son palabras de otra persona, y una dirección no se reescribe:
  // si la fecha queda en alguna, esto se para en vez de decir que la quitó.
  if (new RegExp(fecha, 'i').test(JSON.stringify(next)))
    throw new Error('the birth date is still in a URL, an id or the reply of this report')
  return { report: next, anyo, campos }
}

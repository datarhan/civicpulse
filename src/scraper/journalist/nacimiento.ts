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

/** Nombre entero o abreviado, en castellano, en valenciano y en inglés. */
const MESES = [
  'ene(?:ro)?|gen(?:er)?|jan(?:uary)?',
  'feb(?:rero|rer|ruary)?',
  'mar(?:zo|ç|ch)?',
  'abr(?:il)?|apr(?:il)?',
  'mayo?|maig',
  'juni?o?|juny|june',
  'juli?o?l?|july',
  'ago(?:sto|st)?|ag|aug(?:ust)?',
  'sept?(?:iembre|ember)?|setiembre|set(?:embre)?',
  'oct(?:ubre|ober)?',
  'nov(?:iembre|embre|ember)?',
  'dic(?:iembre)?|des(?:embre)?|dec(?:ember)?',
]
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
/** El día en letra, en castellano y en valenciano. */
const DIAS = [
  'primero|primer|uno|un|u',
  'dos',
  'tres',
  'cuatro|quatre',
  'cinco|cinc',
  'seis|sis',
  'siete|set',
  'ocho|huit|vuit',
  'nueve|nou',
  'diez|deu',
  'once|onze',
  'doce|dotze',
  'trece|tretze',
  'catorce|catorze',
  'quince|quinze',
  'diecis[eé]is|setze',
  'diecisiete|d[ei]sset|dèsset',
  'dieciocho|d[ií]huit|divuit',
  'diecinueve|d[eèi]nou',
  'veinte|vint',
  'veintiuno?|vint-i-une?',
  'veintid[oó]s|vint-i-dos',
  'veintitr[eé]s|vint-i-tres',
  'veinticuatro|vint-i-quatre',
  'veinticinco|vint-i-cinc',
  'veintis[eé]is|vint-i-sis',
  'veintisiete|vint-i-set',
  'veintiocho|vint-i-(?:h|v)uit',
  'veintinueve|vint-i-nou',
  'treinta|trenta',
  'treinta y uno?|trenta-un?',
]

/** Un PDF trae tildes sueltas y guiones largos: se comparan como los demás. */
const llana = (t: string) => t.normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-')

const COMPLETA = /^(\d{4})-(\d{2})-(\d{2})/
const S = '\\s*[-\u2010-\u2015\u2212/.\\s]\\s*'

interface Formas {
  anyo: string
  /** Las formas de escribir ESA fecha, con su año; ninguna otra. */
  fecha: string
  /** El día y el mes juntos, sin año o con el suyo: la red de lo que `fecha` no conoce. */
  resto: RegExp
}
function formasDe(iso: string): Formas | null {
  const m = COMPLETA.exec(iso)
  if (!m) return null
  const [, a, mes, dia] = m
  const d = `0?${Number(dia)}`
  const n = `(?:0?${Number(mes)}|${ROMANOS[Number(mes) - 1]})`
  const nombre = `(?:${MESES[Number(mes) - 1]})(?!\\p{L})\\.?`
  const diaEnPalabras = `(?:${d}(?:\\.?[ºª]|er)?|(?<!\\p{L})(?:${DIAS[Number(dia) - 1]}))`
  const conNombre = `${diaEnPalabras}[-/.\\s]*(?:de\\s*|d[’']\\s*)?${nombre}`
  return {
    anyo: a,
    fecha:
      `(?<!\\d)(?:${a}${S}${n}${S}${d}(?:T[\\d:.]+Z?)?|${a}${mes}${dia}|` +
      `${d}${S}${n}${S}(?:${a}|${a.slice(2)})|` +
      `${conNombre}(?:[-/.,\\s]*(?:del?\\s+)?(?:año\\s+|any\\s+)?)${a})(?!\\d)`,
    resto: new RegExp(
      `(?<!\\d)(?:${conNombre}(?![-/.,\\s]*(?:del?\\s+)?(?:19|20)\\d\\d)|` +
        `${conNombre}[^\\d]{0,12}${a}|${nombre}\\s*${d}(?!\\d)[^\\d]{0,4}${a}|` +
        `${mes}\\D?${dia}\\D?${a}|${a}\\D?${mes}\\D?${dia})(?!\\d)`,
      'iu',
    ),
  }
}

/** Las direcciones del informe no son prosa: cambiarlas rompería el enlace. */
const INTOCABLES = new Set([
  'url',
  'archiveUrl',
  'localPath',
  'cvUrl',
  'photoUrl',
  'id',
  'sourceIds',
])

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
  const { anyo, fecha, resto } = formas
  const sola = new RegExp(`^${fecha}$`, 'iu')
  const campos: string[] = []

  /** En palabras ajenas o ya publicadas el corte se marca; en prosa nuestra se reescribe. */
  const cortar = (t: string) => t.replace(new RegExp(fecha, 'giu'), `[…] ${anyo}`)
  const reescribir = (t: string) =>
    t
      .replace(new RegExp(`\\bdesde\\s+el\\s+${fecha}`, 'giu'), `desde ${anyo}`)
      .replace(new RegExp(`\\bdel\\s+${fecha}`, 'giu'), `de ${anyo}`)
      .replace(new RegExp(`\\b(?:el\\s+día|el|un)\\s+${fecha}`, 'giu'), `en ${anyo}`)
      .replace(new RegExp(`\\b(nacid[oa])\\s+${fecha}`, 'giu'), `$1 en ${anyo}`)
      .replace(new RegExp(fecha, 'giu'), anyo)
  const redactar = (t: string) =>
    t
      .split(/(«[^«»]*»)/)
      .map((x) => (x.startsWith('«') ? cortar(x) : reescribir(x)))
      .join('')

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
        s.kind === 'quote-card' ? cortar : redactar,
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
  // Lo que quede —una grafía que `fecha` no conoce, una dirección, la réplica, que
  // son palabras de otra persona— para esto en vez de decir que se quitó.
  const quedan = camposCon(
    next,
    (t) => new RegExp(fecha, 'iu').test(llana(t)) || resto.test(llana(t)),
  )
  if (quedan.length)
    throw new Error(`the day and month of birth are still in: ${quedan.join(' · ')}`)
  return { report: next, anyo, campos }
}

function camposCon(report: JournalistReport, tiene: (t: string) => boolean): string[] {
  const en: string[] = []
  const ver = (v: unknown, donde: string): void => {
    if (typeof v === 'string') {
      if (tiene(v)) en.push(donde)
    } else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) ver(x, donde ? `${donde}.${k}` : k)
  }
  ver(report, '')
  return en
}

const ANYO_VIEJO = '(?:1\\.?9[3-9]\\d|2\\.?00\\d)'
const UN_MES = `(?:${MESES.join('|')})(?!\\p{L})\\.?`
const UN_DIA = `(?:\\d{1,2}(?:\\.?[ºª]|er)?|(?<!\\p{L})(?:${DIAS.join('|')})(?!\\p{L}))`
const DIA_Y_MES = `${UN_DIA}[-/.\\s]*(?:de\\s*|d[’']\\s*)?${UN_MES}`
const DEL_ANYO = "[-/.,\\s(]*(?:de\\s*(?:l\\s*|l[’']\\s*)?)?(?:año\\s*|any\\s*)?"
const EN_CIFRA =
  `\\d{1,2}(?:\\s*[-/.]\\s*|\\s*(?:de\\s+|d[’']\\s*)|\\s+)` +
  `(?:\\d{1,2}(?=[-/.,\\s(]|${ANYO_VIEJO})|(?:${ROMANOS.join('|')})(?!\\p{L}))${DEL_ANYO}`
/** Un día entero de un año en que pudo nacer un cargo: 1930–2009. */
const ALGUN_DIA =
  `(?:(?:${DIA_Y_MES}${DEL_ANYO}|${EN_CIFRA}|${UN_MES}\\s*\\d{1,2}(?:\\s*,\\s*|\\s+)(?:de\\s+)?)${ANYO_VIEJO}|` +
  `${ANYO_VIEJO}\\s*[-/.]\\s*\\d{1,2}\\s*[-/.]\\s*\\d{1,2})(?!\\d)`
/** Lo que sólo es un nacimiento si el texto lo dice: año en dos cifras, todo junto o aparte. */
const TRAS_NACER =
  `(?:(?:${DIA_Y_MES}${DEL_ANYO}|${EN_CIFRA})[’']?(?:[3-9]\\d|0\\d)|` +
  `(?:19[3-9]\\d|200\\d)(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01]))(?!\\d)`
const APARTE = `${ANYO_VIEJO}\\s*,?\\s*\\(?(?:el\\s+|un\\s+)(?:día\\s+)?${DIA_Y_MES}(?!${DEL_ANYO}(?:19|20)\\d\\d)`
/** «Nace la plataforma…» no es una persona: esa fecha pasa por la duda, no por aquí. */
const NACER =
  '(?:nacid[oa]|naci[oó]|nace|nacimiento|naixement|naix|neix|nascut|nascuda|nasqué|n[aà]ixer|n[eé]ixer|(?:viene|vino) al mundo)' +
  '(?!\\p{L})(?!\\s+(?:la|las|los|una|unos|unas)\\s+\\p{L})'
const SIN_FICHA = new RegExp(
  `(?<!\\p{L})${NACER}[^.;\\d]{0,60}(?<!\\d)(?:${ALGUN_DIA}|${TRAS_NACER}|${APARTE})|PRESENTACIÓN\\s+${ALGUN_DIA}`,
  'iu',
)
const DICE_NACER = new RegExp(`(?<!\\p{L})${NACER}`, 'iu')

/**
 * Campos que dan un nacimiento con día y mes, esté o no en la tarjeta de identidad:
 * `dejarSoloAnyo` busca UNA fecha, la de la tarjeta, y sin ella no tiene qué buscar.
 */
export function nacimientosEnteros(report: JournalistReport): string[] {
  const en = camposCon(report, (t) => SIN_FICHA.test(llana(t)))
  report.sections.forEach((s, i) => {
    if (s.kind === 'identity' && COMPLETA.test(s.payload.dateOfBirth ?? ''))
      en.push(`sections.${i}.payload.dateOfBirth`)
    if (s.kind === 'timeline')
      s.payload.events.forEach((e, k) => {
        if (DICE_NACER.test(llana(e.label)) && COMPLETA.test(e.date))
          en.push(`sections.${i}.payload.events.${k}.date`)
      })
  })
  return en
}

const CUALQUIERA = new RegExp(`(?<!\\d)${ALGUN_DIA}`, 'giu')
/** Direcciones y campos de fecha: lo que dicen es cuándo se publicó o se leyó algo. */
const SIN_PROSA = new Set([
  ...INTOCABLES,
  'date',
  'publishedAt',
  'retrievedAt',
  'archivedAt',
  'generatedAt',
  'promotedAt',
  'correctedAt',
])

/**
 * Campos con una fecha que PUEDE ser el nacimiento sin que el texto lo diga: el
 * lugar y el día tras el nombre, o un día suelto en el extracto de un CV. Sin
 * fecha en la tarjeta vale cualquier día de 1930 a 2009; con el año, los de ese
 * año. No sabe si lo es —un nombramiento de 1986 también sale—, así que quien
 * promociona lo mira y lo dice (`--ack-not-birth-date`).
 */
export function posiblesNacimientos(report: JournalistReport): string[] {
  const identidad = report.sections.find((s) => s.kind === 'identity')
  const suyo = (identidad?.kind === 'identity' && identidad.payload.dateOfBirth) || null
  const anyo = suyo?.slice(0, 4)
  const seguros = new Set(nacimientosEnteros(report))
  return camposCon(report, (t) =>
    [...llana(t).matchAll(CUALQUIERA)].some(
      ([d]) => !anyo || d.replace(/(?<=^|\D)([12])\.(?=\d{3}$)/, '$1').includes(anyo),
    ),
  ).filter((c) => !seguros.has(c) && !SIN_PROSA.has(c.split('.').at(-1)!))
}

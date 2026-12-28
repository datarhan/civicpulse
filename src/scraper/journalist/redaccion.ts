/**
 * Redactar una biografía publicada: quitar un dato personal sin volver a
 * publicarlo en la bitácora. Lo aplica `aplicarRedaccion`
 * (scripts/correct-journalist-report.ts); aquí, las reglas puras.
 *
 * Una corrección ordinaria guarda el texto anterior en `original` y la página lo
 * imprime: es lo que permite comprobarla. Con un dato personal, esa misma fila
 * lo publicaría otra vez. Así que una redacción deja una marca fija
 * (`TEXTO_RETIRADO`) y barre las filas anteriores del mismo campo, que guardaban
 * versiones enteras.
 *
 * Quita el dato del sitio, no del repositorio: el historial de git es público y
 * lo conserva.
 */
import type { JournalistReport } from './types'

/** Campos de texto que admiten `--redact`. Una fecha o un rótulo de área, no. */
const REDACTABLES: readonly RegExp[] = [
  /^narrative\..+\.bodyMarkdown$/,
  /^warnings\[\d+\]$/,
  /^timeline\[\d+\]\.label$/,
  /^gaps\..+\.reason$/,
  /^financial\[\d+\]\.description$/,
  /^career-political\[\d+\]\.role$/,
  /^relationships\.nodes\[\d+\]\.label$/,
  /^relationships\.edges\[\d+\]\.relation$/,
  /^sources\.[A-Za-z0-9_-]+\.excerpt$/,
  /^curatorNotes$/,
]
export const esRedactable = (campo: string): boolean => REDACTABLES.some((re) => re.test(campo))

export const HUECO = '[…]'

/** Un corte dentro de una palabra o de un número deja otra: «inadmitido» → «admitido». */
const parteAlgo = (texto: string, en: number): boolean => {
  const a = texto.slice(0, en)
  const b = texto.slice(en)
  return (
    (/[\p{L}\p{N}]$/u.test(a) && /^[\p{L}\p{N}]/u.test(b)) ||
    (/\d[.,]$/.test(a) && /^\d/.test(b)) ||
    (/\d$/.test(a) && /^[.,]\d/.test(b))
  )
}

/**
 * Un extracto externo son las palabras del documento: sólo se le puede QUITAR.
 * Partido por `[…]`, cada trozo del nuevo tiene que estar en el anterior, en su
 * orden y con sus palabras enteras, y sólo puede faltar texto donde el hueco lo dice.
 */
export function rechazoDeRecorte(anterior: string, despues: string): string | null {
  const antes = anterior.trim()
  if (!despues.includes(HUECO)) return `the cut must be marked with ${HUECO}`
  const trozos = despues.split(HUECO).map((t) => t.trim())
  if (trozos.every((t) => !t)) return 'nothing of the excerpt is left: a citation needs its words'
  let desde = 0
  for (const [i, trozo] of trozos.entries()) {
    if (!trozo) continue
    const cabe = (en: number) => !parteAlgo(antes, en) && !parteAlgo(antes, en + trozo.length)
    let en: number
    if (i === 0) en = antes.startsWith(trozo) ? 0 : -1
    else if (i === trozos.length - 1) en = antes.endsWith(trozo) ? antes.length - trozo.length : -1
    else
      for (en = antes.indexOf(trozo, desde); en >= 0 && !cabe(en);)
        en = antes.indexOf(trozo, en + 1)
    if (en < desde || !cabe(en))
      return `what is left must be verbatim, whole words, in the order of the document, with ${HUECO} at every cut`
    desde = en + trozo.length
  }
  return null
}

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Las palabras: sin particiones de línea, guiones, partículas ni iniciales. */
const PARTICULA = /^(?:de|del|la|las|los|el|i|y|d)$/i
const palabras = (s: string): string[] =>
  (s.replace(/(\p{L})-\s*\n\s*(?=\p{L})/gu, '$1').match(/\p{L}[\p{L}\p{M}]+/gu) ?? []).filter(
    (p) => !PARTICULA.test(p),
  )
const clave = (a: string, b: string): string => [plegar(a), plegar(b)].sort().join(' ')
const parejasDe = (w: string[], alcance: number): string[][] =>
  w.flatMap((p, i) => w.slice(i + 1, i + 1 + alcance).map((q) => [p, q]))

const correos = (s: string): string[] =>
  (s.match(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu) ?? []).map(plegar)

const SEP = '[ \\u00a0\\u202f.\\-/]'
const ANYO = /^(?:19|20)\d\d$/
/** Un año, un periodo, un importe o la fecha de un acto: no son de nadie. */
const esDeNadie = (n: string, detras: string): boolean => {
  const limpio = n.replace(/\*\*/g, '')
  if (/^(?:19|20)\d\d(?:[-/](?:19|20)?\d\d)?$/.test(limpio)) return true
  const fecha = /^\d{1,2}[-/.]\d{1,2}[-/.](\d{4})$/.exec(limpio)
  return (fecha !== null && Number(fecha[1]) >= 2010) || /^(?:,\d+)?\s*(?:€|euros)/i.test(detras)
}
/** Los números sin sus separadores: «(96) 123 45 67», «12.345.678-Z» y «***1234**» → sus cifras. */
function numeros(texto: string): string[] {
  const s = texto.replace(/[()]/g, '')
  const out: string[] = []
  for (const m of s.matchAll(new RegExp(`[\\d*]+(?:${SEP}[\\d*]+)*`, 'g'))) {
    if (esDeNadie(m[0], s.slice(m.index + m[0].length))) continue
    const partes = m[0].split(new RegExp(SEP))
    // «29/8/1950» y «29/08/1950» son la misma fecha.
    const junto = (partes.length === 3 ? partes.map((p) => p.padStart(2, '0')) : partes)
      .join('')
      .replace(/\D/g, '')
    out.push(junto)
    if (partes.length > 1)
      out.push(...partes.filter((p) => !ANYO.test(p)).map((p) => p.replace(/\D/g, '')))
    // Un teléfono, con el prefijo de España o sin él.
    if (/^34\d{9}$/.test(junto)) out.push(junto.slice(2))
  }
  return out.filter((n) => n.length >= 4)
}
const soloCifras = (s: string): string =>
  s.replace(/[()]/g, '').replace(new RegExp(`(\\d)${SEP}(?=\\d)`, 'g'), '$1')

/** Palabras que llevan mayúscula sin ser el nombre de nadie. */
const COMUNES = new Set(
  (
    'para por con sin sobre segun tras desde hasta entre una uno unos unas este esta estos estas esa ese ' +
    'como cuando donde aunque pero tambien aparece figura consta partido grupo popular socialista ' +
    'ministerio universidad ayuntamiento diputacion boletin oficial comision pleno junta gobierno ' +
    'concejal concejala alcalde alcaldesa concejalia resolucion convocatoria lista generalitat'
  ).split(' '),
)
const esNombre = (p: string): boolean =>
  /^\p{Lu}/u.test(p) && p.length >= 3 && !COMUNES.has(plegar(p))

export interface Retirado {
  /** Correos enteros. */
  correos: Set<string>
  /** Números de cuatro cifras o más, sin separadores, que podrían ser de alguien. */
  numeros: Set<string>
  /** Palabras con mayúscula inicial, de tres letras o más. */
  nombres: Set<string>
  /** Dos de ellas juntas, en cualquier orden: así se reconoce un nombre en otro campo. */
  parejas: Set<string>
}

const cuenta = <T>(xs: T[]): Map<T, number> => {
  const m = new Map<T, number>()
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1)
  return m
}
/** Lo que aparece menos veces que antes. Quitar una de dos menciones también es quitar. */
const menos = (antes: string[], despues: string[]): Set<string> => {
  const d = cuenta(despues)
  return new Set([...cuenta(antes)].filter(([k, n]) => n > (d.get(k) ?? 0)).map(([k]) => k))
}

/**
 * Lo que la redacción quita y que podría identificar a alguien. `propio` es el
 * nombre de la persona del informe, que sale en todos sus campos y no es el dato;
 * el de un familiar con sus apellidos sí lo es, y se reconoce por el de pila.
 */
export function loRetirado(antes: string, despues: string, propio: string[] = []): Retirado {
  const suyo = new Set(propio.map(plegar))
  const nombresDe = (s: string) =>
    palabras(s)
      .filter(esNombre)
      .map(plegar)
      .filter((p) => !suyo.has(p))
  const parejas = (s: string) =>
    parejasDe(palabras(s), 2)
      .filter((ab) => ab.every(esNombre) && !ab.every((p) => suyo.has(plegar(p))))
      .map(([a, b]) => clave(a, b))
  return {
    correos: menos(correos(antes), correos(despues)),
    numeros: menos(numeros(antes), numeros(despues)),
    nombres: menos(nombresDe(antes), nombresDe(despues)),
    parejas: menos(parejas(antes), parejas(despues)),
  }
}

/** ¿Lleva este texto el dato? Un nombre son dos palabras juntas, en cualquier orden. */
export function reproduce(texto: string, r: Retirado): boolean {
  const suyos = new Set(numeros(texto))
  const cifras = soloCifras(texto)
  return (
    correos(texto).some((c) => r.correos.has(c)) ||
    [...r.numeros].some((n) => suyos.has(n) || (n.length >= 7 && cifras.includes(n))) ||
    parejasDe(palabras(texto), 2).some(([a, b]) => r.parejas.has(clave(a, b)))
  )
}

/** En el motivo basta una palabra: lo escribe quien redacta, y se imprime al lado. */
export const motivoReproduce = (motivo: string, r: Retirado): boolean =>
  reproduce(motivo, r) || palabras(motivo).some((p) => esNombre(p) && r.nombres.has(plegar(p)))

/** Los campos del informe donde sigue lo retirado, por su dirección; nunca el texto. */
export function dondeSigue(report: JournalistReport, r: Retirado): string[] {
  const en: string[] = []
  const mirar = (direccion: string, texto: string | undefined) => {
    if (texto && reproduce(texto, r)) en.push(direccion)
  }
  const recorrer = (direccion: string, v: unknown): void => {
    if (typeof v === 'string') mirar(direccion, v)
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) recorrer(`${direccion}.${k}`, x)
  }
  report.sections.forEach((s, i) => {
    if (s.kind === 'narrative') {
      mirar(`narrative.${s.payload.heading}.heading`, s.payload.heading)
      mirar(`narrative.${s.payload.heading}.bodyMarkdown`, s.payload.bodyMarkdown)
    } else recorrer(`sections[${i}]:${s.kind}`, s.payload)
  })
  for (const s of report.sources) {
    const { excerpt, ...resto } = s
    mirar(`sources.${s.id}.excerpt`, excerpt)
    recorrer(`sources.${s.id}`, resto)
  }
  report.warnings.forEach((w, i) => mirar(`warnings[${i}]`, w))
  mirar('curatorNotes', report.curatorNotes)
  report.corrections.forEach((c, i) => recorrer(`corrections[${i}]`, c))
  recorrer('response', report.response)
  return en
}

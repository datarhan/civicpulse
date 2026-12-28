/**
 * Redactar una biografía publicada: quitar un dato personal sin volver a
 * publicarlo en la bitácora. Lo aplica `aplicarRedaccion`
 * (scripts/correct-journalist-report.ts); aquí, las reglas puras.
 *
 * Una corrección ordinaria guarda el texto anterior en `original` y la página lo
 * imprime: es lo que permite comprobarla. Con un dato personal, esa misma fila
 * lo publicaría otra vez. Así que una redacción deja la HUELLA, como
 * `correct-pleno-finding --redact`, y barre las filas anteriores del mismo campo,
 * que guardaban versiones enteras.
 *
 * Quita el dato del sitio, no del repositorio: el historial de git es público y
 * lo conserva.
 */
import { esHuellaDeTexto } from '../../lib/huella-de-texto.js'
import { sha256Short } from '../hash'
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

/** La receta de las huellas de pleno-finding.ts, con su propia etiqueta. */
export const huellaDeTexto = (texto: string): string =>
  esHuellaDeTexto(texto) ? texto : `texto · sha256:${sha256Short(JSON.stringify(texto))}`

export const HUECO = '[…]'

/**
 * Un extracto externo son las palabras del documento: sólo se le puede QUITAR.
 * Partido por `[…]`, cada trozo del nuevo tiene que estar en el anterior, en su
 * orden, y sólo puede faltar texto donde el hueco lo dice.
 */
export function rechazoDeRecorte(antes: string, despues: string): string | null {
  if (!despues.includes(HUECO)) return `the cut must be marked with ${HUECO}`
  const trozos = despues.split(HUECO).map((t) => t.trim())
  if (trozos.every((t) => !t)) return 'nothing of the excerpt is left: a citation needs its words'
  let desde = 0
  for (const [i, trozo] of trozos.entries()) {
    if (!trozo) continue
    const en = antes.indexOf(trozo, desde)
    if (en < 0) return 'what is left must be verbatim and in the order of the document'
    if (i === 0 && antes.slice(0, en).trim()) return `the text cut at the start needs its ${HUECO}`
    desde = en + trozo.length
  }
  if (trozos.at(-1) && antes.slice(desde).trim())
    return `the text cut at the end needs its ${HUECO}`
  return null
}

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const palabras = (s: string): string[] => s.match(/[\p{L}\p{N}@._*+-]{3,}/gu) ?? []

export interface Retirado {
  /** Una sola basta para reconocer el dato: un correo, un número de cuatro cifras o más. */
  fuertes: Set<string>
  /** Palabras con mayúscula: un nombre se reconoce por dos juntas en el mismo campo. */
  nombres: Set<string>
}

/** Las palabras que la redacción quita y que podrían identificar a alguien. */
export function loRetirado(antes: string, despues: string): Retirado {
  const siguen = new Set(palabras(despues).map(plegar))
  const fuertes = new Set<string>()
  const nombres = new Set<string>()
  for (const p of palabras(antes)) {
    const w = plegar(p).replace(/^[.\-_]+|[.\-_]+$/g, '')
    if (!w || siguen.has(plegar(p)) || siguen.has(w)) continue
    if (/@/.test(w) || /\d{4}/.test(w)) fuertes.add(w)
    else if (w.length >= 4 && /^\p{Lu}/u.test(p)) nombres.add(w)
  }
  return { fuertes, nombres }
}

/** Con `minNombres` 1 para el motivo; 2 para el resto del informe. */
export function reproduce(texto: string, r: Retirado, minNombres: number): boolean {
  const hay = new Set(palabras(texto).map((p) => plegar(p).replace(/^[.\-_]+|[.\-_]+$/g, '')))
  if ([...r.fuertes].some((w) => hay.has(w))) return true
  return [...r.nombres].filter((w) => hay.has(w)).length >= minNombres
}

/** Los campos del informe donde sigue lo retirado, por su dirección; nunca el texto. */
export function dondeSigue(report: JournalistReport, r: Retirado): string[] {
  const en: string[] = []
  const mirar = (direccion: string, texto: string | undefined) => {
    if (texto && reproduce(texto, r, 2)) en.push(direccion)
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

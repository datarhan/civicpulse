/**
 * Saldo de obligaciones pendientes de aplicar al presupuesto (cuenta 413).
 *
 * Son obligaciones de gastos ya hechos o de bienes y servicios ya recibidos que
 * todavía no se han llevado al presupuesto cuando ya tocaba (subcuenta 4131,
 * Orden HAP/1781/2013). Lo publica el Ministerio de Hacienda con las cifras que
 * firma la intervención de cada ayuntamiento.
 *
 * Cuatro cosas que esta fuente pone fáciles de leer mal:
 *
 *  1. Un saldo negativo no trae su importe: la casilla dice «Saldo negativo». No
 *     es un cero. Y una casilla en blanco es que no se facilitó, tampoco un cero.
 *  2. El 4T y la «Liquidación» del mismo año son dos cifras distintas.
 *  3. Un trimestre no se compara con un cierre: son dos comunicaciones distintas,
 *     y los municipios de menos de 5.000 habitantes sólo están obligados a una.
 *  4. Es un saldo a una fecha, no un gasto del año: los años no se suman.
 *
 * Parser puro — la descarga vive en scripts/scrape-cuenta-413.ts.
 */
import * as XLSX from 'xlsx'
import { POBLACION } from './reparto-pares'

/** Hoja de ayuntamientos. La otra, `T_DD_…`, son diputaciones y cabildos. */
export const HOJA_AYUNTAMIENTOS = 'T_AA_final_publicar'

const CASA = 'https://www.hacienda.gob.es'
export const PAGINA_CUENTA_413 = `${CASA}/es-ES/CDI/Paginas/InformacionPresupuestaria/InformacionCCLLs/Saldo-cuenta-413.aspx`
/** Instrucción del modelo normal de contabilidad local: define la 4131. */
export const NORMA_CUENTA_413 = 'https://www.boe.es/buscar/act.php?id=BOE-A-2013-10268'

export const ESTADOS_SALDO = ['declarado', 'saldo-negativo', 'sin-dato'] as const
export type EstadoSaldo = (typeof ESTADOS_SALDO)[number]
export type TipoColumna = 'cierre' | 'trimestre'

export interface Columna {
  /** `2025` para un cierre, `2025-T3` para un trimestre. */
  id: string
  tipo: TipoColumna
}
export interface Saldo extends Columna {
  estado: EstadoSaldo
  /** `null` salvo que el saldo esté declarado. */
  euros: number | null
}
export interface Municipio413 {
  ine: string
  nombre: string
  poblacion: number
  saldos: Saldo[]
}
export interface Reparto413 {
  /** Municipios de la banda con el saldo declarado: los que se comparan. */
  n: number
  sinDato: number
  saldoNegativo: number
  aCero: number
  p25: number
  mediana: number
  p75: number
  maximo: number
}

const texto = (v: unknown): string =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()

export function normalizarColumna(raw: unknown): Columna | null {
  const s = texto(raw)
  const cierre = /^Liquidación (\d{4})$/.exec(s)
  if (cierre) return { id: cierre[1], tipo: 'cierre' }
  const t = /^([1-4])(?:er|do|º) Trimestre (\d{4})$/.exec(s)
  return t ? { id: `${t[2]}-T${t[1]}`, tipo: 'trimestre' } : null
}

export function leerSaldo(raw: unknown): { estado: EstadoSaldo; euros: number | null } {
  if (typeof raw === 'number' && Number.isFinite(raw))
    // La fuente escribe los negativos con palabras; si un día trae el número, es lo mismo.
    return raw < 0 ? { estado: 'saldo-negativo', euros: null } : { estado: 'declarado', euros: raw }
  const s = texto(raw)
  if (s === '') return { estado: 'sin-dato', euros: null }
  if (s === 'Saldo negativo') return { estado: 'saldo-negativo', euros: null }
  throw new Error(`[cuenta-413] una casilla dice «${s}» y no se sabe qué es`)
}

export function parseCuenta413(libro: Buffer): {
  situacionA: string
  columnas: Columna[]
  municipios: Municipio413[]
} {
  const wb = XLSX.read(libro, { type: 'buffer' })
  const hoja = wb.Sheets[HOJA_AYUNTAMIENTOS]
  if (!hoja) throw new Error(`[cuenta-413] el fichero no trae la hoja ${HOJA_AYUNTAMIENTOS}`)
  const filas: unknown[][] = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null })

  const iCab = filas.findIndex((f) => /^C[oó]digo de la entidad local$/i.test(texto(f[0])))
  if (iCab < 0) throw new Error('[cuenta-413] no aparece la cabecera de la tabla')
  const fecha = /Situación a (\d{2})\/(\d{2})\/(\d{4})/.exec(
    filas.slice(0, iCab).flat().map(texto).join(' '),
  )
  if (!fecha) throw new Error('[cuenta-413] el fichero no dice a qué fecha están los datos')

  // El código ocupa cuatro columnas: provincia, municipio y dos letras. Después
  // van nombre, provincia y población; de ahí en adelante, los saldos.
  const columnas = filas[iCab].flatMap((c, col) => {
    if (col < 7 || texto(c) === '') return []
    const columna = normalizarColumna(c)
    if (!columna) throw new Error(`[cuenta-413] columna desconocida: «${texto(c)}»`)
    return [{ ...columna, col }]
  })

  const municipios = filas.slice(iCab + 1).flatMap((f): Municipio413[] => {
    const [prov, mun] = [texto(f[0]), texto(f[1])]
    // Sin código es la fila de totales. Con uno que no se entiende, se para: saltarla
    // dejaría fuera a municipios y movería la mediana sin decir nada.
    if (prov === '' && mun === '') return []
    if (!/^\d{2}$/.test(prov) || !/^\d{3}$/.test(mun))
      throw new Error(`[cuenta-413] código de entidad que no se entiende: «${prov}» «${mun}»`)
    const poblacion = f[6]
    if (typeof poblacion !== 'number' || !(poblacion > 0))
      throw new Error(`[cuenta-413] ${prov}${mun} viene sin población`)
    return [
      {
        ine: prov + mun,
        nombre: texto(f[4]),
        poblacion,
        saldos: columnas.map(({ id, tipo, col }) => ({ id, tipo, ...leerSaldo(f[col]) })),
      },
    ]
  })
  return {
    situacionA: `${fecha[3]}-${fecha[2]}-${fecha[1]}`,
    columnas: columnas.map(({ id, tipo }) => ({ id, tipo })),
    municipios,
  }
}

/** Valencianos de la misma banda de población que el resto del sitio, el propio incluido. */
const comparables = (ms: Municipio413[]): Municipio413[] =>
  ms.filter(
    (m) => /^(03|12|46)/.test(m.ine) && m.poblacion >= POBLACION[0] && m.poblacion <= POBLACION[1],
  )

const saldoDe = (m: Municipio413, id: string) => m.saldos.find((s) => s.id === id)

const porHabitanteOrdenados = (ms: Municipio413[], id: string): number[] =>
  comparables(ms)
    .flatMap((m) => {
      const euros = saldoDe(m, id)?.euros
      return typeof euros === 'number' ? [euros / m.poblacion] : []
    })
    .sort((a, b) => a - b)

const cuantil = (v: number[], q: number): number => {
  const i = (v.length - 1) * q
  const lo = Math.floor(i)
  return v[lo] + ((v[Math.ceil(i)] ?? v[lo]) - v[lo]) * (i - lo)
}

/** Euros por habitante de la banda en un cierre. Sin saldo declarado no se entra. */
export function repartoDelCierre(ms: Municipio413[], id: string): Reparto413 | null {
  const v = porHabitanteOrdenados(ms, id)
  if (!v.length) return null
  const cuantos = (e: EstadoSaldo) =>
    comparables(ms).filter((m) => (saldoDe(m, id)?.estado ?? 'sin-dato') === e).length
  return {
    n: v.length,
    sinDato: cuantos('sin-dato'),
    saldoNegativo: cuantos('saldo-negativo'),
    aCero: v.filter((x) => x === 0).length,
    p25: cuantil(v, 0.25),
    mediana: cuantil(v, 0.5),
    p75: cuantil(v, 0.75),
    maximo: v[v.length - 1],
  }
}

/** Qué porcentaje de la banda tiene un saldo por habitante igual o menor. */
export function percentilDelCierre(ms: Municipio413[], id: string, valor: number): number | null {
  const v = porHabitanteOrdenados(ms, id)
  return v.length ? Math.round((100 * v.filter((x) => x <= valor).length) / v.length) : null
}

/** El fichero lleva la fecha en el nombre, así que se llega a él por la página. */
export function enlaceCuenta413(html: string): string {
  const urls = new Set(
    [...html.matchAll(/href="([^"]*saldo-cuenta-413[^"/]*\.xlsx)"/gi)]
      .map((m) => new URL(m[1], CASA))
      .filter((u) => u.origin === CASA)
      .map((u) => u.href),
  )
  if (urls.size !== 1)
    throw new Error(`[cuenta-413] la página enlaza ${urls.size} ficheros del saldo 413, no uno`)
  return [...urls][0]
}

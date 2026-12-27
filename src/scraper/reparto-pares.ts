/**
 * Qué parte del mismo dinero dedica a cada servicio un municipio parecido: la mediana de
 * los valencianos de 15.000 a 40.000 habitantes, con las mismas liquidaciones del
 * Ministerio, los mismos capítulos y el mismo mapa de servicios que Riba-roja, más los
 * códigos de `SOLO_PARES`. Como en Riba-roja, sólo cuenta lo que gasta el ayuntamiento: lo de
 * sus organismos dependientes viene en las mismas tablas, con otro `idente`, y no se suma.
 *
 * No se nombra a ninguno. El que trae un código sin servicio sale entero de ese
 * año y se cuenta: repartir lo demás sin él daría cuotas falsas.
 *
 * Las medianas de quince servicios no suman 100 %: cada una es de un municipio distinto.
 */
import { CODBDGEL } from './ejecucion-programas'
import { servicioDe, SERVICIOS, type ServicioId } from './servicios-municipales'

export interface FilaPar {
  id: string
  codbdgel: string
  poblacion: string
  funcional: { idente: string; cdcta: string; cdfgr: string; importe: string }[]
}

export interface ParesDelEjercicio {
  anio: number
  /** Los que cuentan en la mediana. */
  pares: number
  sinDatos: number
  codigoSinServicio: number
  repetidos: number
  mediana: Record<ServicioId, number>
}

/**
 * Grupos que Riba-roja no usa y otros sí, por su nombre oficial en la misma base de datos.
 * Van aparte del mapa de los servicios porque allí un código nuevo tiene que parar la pasada.
 * Sin ellos, en 2014 sólo quedaban siete municipios de cincuenta y nueve.
 */
export const SOLO_PARES: Readonly<Record<string, ServicioId | 'fuera'>> = {
  // Los dos primeros sólo existen en la clasificación de 2014.
  '169': 'calles-agua-urbanismo', // Otros servicios de bienestar comunitario
  '179': 'parques', // Otras actuaciones relacionadas con el medio ambiente
  '410': 'comercio-turismo', // Administración General de Agricultura, Ganadería y Pesca
  '412': 'comercio-turismo', // Mejora de las estructuras agropecuarias
  '415': 'comercio-turismo', // Protección y desarrollo de los recursos pesqueros
  '419': 'comercio-turismo', // Otras actuaciones en agricultura, ganadería y pesca
  '420': 'comercio-turismo', // Administración General de Industria y energía
  '439': 'comercio-turismo', // Otras actuaciones sectoriales
  '440': 'transporte', // Administración general del transporte
  '450': 'calles-agua-urbanismo', // Administración General de Infraestructuras
  '453': 'calles-agua-urbanismo', // Carreteras
  '463': 'informacion', // Investigación científica, técnica y aplicada
  '922': 'gobierno', // Coordinación y organización institucional de las entidades locales
  '923': 'gobierno', // Información básica y estadística
  '926': 'gobierno', // Comunicaciones internas
  '942': 'fuera', // Transferencias a Entidades Locales territoriales
  '944': 'fuera', // Transferencias a la Administración General del Estado
}

export const POBLACION = [15_000, 40_000] as const
export const MINIMO_PARES = 20

export const esPar = (codbdgel: string, poblacion: number): boolean =>
  /^(03|12|46)\d{3}AA000$/.test(codbdgel) &&
  codbdgel !== CODBDGEL &&
  poblacion >= POBLACION[0] &&
  poblacion <= POBLACION[1]

/** Las cuotas de uno, o por qué no cuenta. */
function cuotas(p: FilaPar): Map<ServicioId, number> | 'sinDatos' | 'codigoSinServicio' {
  const de = new Map<ServicioId, number>()
  let total = 0
  for (const { idente, cdcta, cdfgr, importe } of p.funcional) {
    if (idente !== p.id) continue
    // Las filas de una, dos y cuatro cifras son el mismo dinero sumado de otra forma.
    if (!/^\d{3}$/.test(cdfgr) || (cdcta !== '2' && cdcta !== '4')) continue
    if (cdcta === '4' && cdfgr === '136') continue
    let id: ServicioId | 'fuera'
    try {
      id = SOLO_PARES[cdfgr] ?? servicioDe(cdfgr)
    } catch {
      return 'codigoSinServicio'
    }
    const n = Number(importe)
    if (!Number.isFinite(n)) return 'sinDatos'
    if (id === 'fuera') continue
    de.set(id, (de.get(id) ?? 0) + n)
    total += n
  }
  if (total <= 0) return 'sinDatos'
  return new Map([...de].map(([id, n]) => [id, n / total]))
}

function mediana(v: number[]): number {
  const o = [...v].sort((a, b) => a - b)
  const m = o.length >> 1
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

export function paresDelEjercicio(anio: number, filas: FilaPar[]): ParesDelEjercicio {
  const veces = new Map<string, number>()
  for (const p of filas) veces.set(p.codbdgel, (veces.get(p.codbdgel) ?? 0) + 1)
  const cuenta = { sinDatos: 0, codigoSinServicio: 0 }
  const buenos: Map<ServicioId, number>[] = []
  for (const p of filas) {
    if (veces.get(p.codbdgel)! > 1) continue
    const c = cuotas(p)
    if (typeof c === 'string') cuenta[c]++
    else buenos.push(c)
  }
  if (buenos.length < MINIMO_PARES)
    throw new Error(
      `[pares] ${anio}: sólo ${buenos.length} municipios, y hacen falta ${MINIMO_PARES}`,
    )
  return {
    anio,
    pares: buenos.length,
    ...cuenta,
    repetidos: [...veces.values()].filter((n) => n > 1).length,
    mediana: Object.fromEntries(
      SERVICIOS.map(({ id }) => [id, mediana(buenos.map((c) => c.get(id) ?? 0))]),
    ) as Record<ServicioId, number>,
  }
}

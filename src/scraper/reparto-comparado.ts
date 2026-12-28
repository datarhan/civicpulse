/**
 * Con qué se compara lo que reparte un modelo: no tocar nada (inercia) y repartir al azar.
 *
 * El umbral para decir «pone más en X» se fijó antes de correr ninguna pasada: 80 % de las
 * 24 con ese signo, mayoría en cada redacción, y la mediana fuera del 95 % central del azar,
 * por el lado que toca. Donde el azar solo ya empuja a un lado en el 85 % de los casos, o
 * donde las pasadas salen casi iguales entre sí, no se prueba nada.
 */
import {
  cuadra,
  LIMITES,
  trayectoria,
  type Ejercicio,
  type Limites,
  type Paso,
  type Reparto,
} from './reparto'
import { SERVICIOS, type ServicioId } from './servicios-municipales'

/** Cuota media de 2015 a 2025 menos la que tendría por inercia. De −1 a 1; suma cero. */
export type Desvio = Record<ServicioId, number>

export interface Corrida {
  /** Modelo, tanda, cuentas y consigna: sólo se juntan las que los tienen iguales. */
  serie: string
  limites: Limites
  redaccion: string
  desvio: Desvio
  /** Ejercicios en que el modelo no dio un reparto válido y se quedó en su base. */
  sinPropuesta: number
}

/** El azar, con los límites con los que se tiró. */
export interface Azar {
  limites: Limites
  desvios: Desvio[]
}

export type Direccion = 'mas' | 'menos' | 'sin-direccion' | 'no-se-prueba'
/** Por qué sale ese veredicto. `motivo` dice lo mismo con sus cifras. */
export type Causa = 'iguales' | 'un-lado' | 'quieta' | 'pocas' | 'redaccion' | 'azar' | 'cumple'
export interface Veredicto {
  direccion: Direccion
  causa: Causa
  mediana: number
  /** Pasadas con el signo de la mediana. */
  mismoSigno: number
  azar: { bajo: number; alto: number }
  motivo: string
  /** Lo mismo, sólo con las pasadas en que no falló ningún ejercicio. */
  limpias: { pasadas: number; mediana: number | null; mismoSigno: number | null }
}

export const PASADAS = 24
const MINIMO_AZAR = 1000
const REDACCIONES = 3
const PARTE_SIGNO = 0.8
const LADO_DEL_AZAR = 0.85
/** Por debajo de esta parte de lo que difieren dos trayectorias al azar, son casi iguales. */
export const CASI_IGUALES = 0.1

const cuota = (r: Reparto, id: ServicioId): number => {
  const total = Object.values(r).reduce((a, b) => a + b, 0)
  return (r[id] ?? 0) / total
}

export function desvio(pasos: Paso[]): Desvio {
  return Object.fromEntries(
    SERVICIOS.map(({ id }) => [
      id,
      pasos.reduce((s, p) => s + cuota(p.reparto, id) - cuota(p.inercia, id), 0) / pasos.length,
    ]),
  ) as Desvio
}

/** mulberry32: pequeño, con semilla, e igual en cualquier máquina. */
export function dado(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Cada servicio saca un importe cualquiera entre sus límites, y luego se cuadra la suma. */
export function alAzar(ejs: Ejercicio[], n = 10_000, semilla = 2014, l = LIMITES): Azar {
  const d = dado(semilla)
  const desvios = Array.from({ length: n }, () =>
    desvio(
      trayectoria(
        ejs,
        (t) => {
          const q: Reparto = {}
          for (const { id } of SERVICIOS)
            if (t.base[id] !== undefined)
              q[id] = Math.round(t.minimo[id]! + d() * (t.maximo[id]! - t.minimo[id]!))
          return cuadra(q, t)
        },
        l,
      ),
    ),
  )
  return { limites: l, desvios }
}

/** Hasta dónde llega cada servicio si todos los años se le lleva a su mínimo o a su máximo. */
export function alcance(
  ejs: Ejercicio[],
  l = LIMITES,
): Record<ServicioId, { bajo: number; alto: number }> {
  const empuja = (id: ServicioId, a: 'minimo' | 'maximo') =>
    desvio(
      trayectoria(
        ejs,
        (t) => {
          if (t.base[id] === undefined) return t.base
          // Clavado ahí: los demás ponen o recogen la diferencia.
          const ahi = { [id]: t[a][id] }
          return cuadra(
            { ...t.base, ...ahi },
            { ...t, minimo: { ...t.minimo, ...ahi }, maximo: { ...t.maximo, ...ahi } },
          )
        },
        l,
      ),
    )[id]
  return Object.fromEntries(
    SERVICIOS.map(({ id }) => [id, { bajo: empuja(id, 'minimo'), alto: empuja(id, 'maximo') }]),
  ) as Record<ServicioId, { bajo: number; alto: number }>
}

export const mediana = (v: number[]): number => {
  const o = [...v].sort((a, b) => a - b)
  const m = o.length >> 1
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}
/** Percentil por el rango más cercano. */
const percentil = (ordenados: number[], p: number): number =>
  ordenados[Math.max(0, Math.ceil(p * ordenados.length) - 1)]

/** Media, entre las parejas de un mismo grupo, de la parte de la bolsa que cambia de sitio. */
export function dispersion(grupos: Desvio[][]): number {
  let total = 0
  let parejas = 0
  for (const g of grupos)
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) {
        total += SERVICIOS.reduce((s, { id }) => s + Math.abs(g[i][id] - g[j][id]), 0) / 2
        parejas++
      }
  return parejas ? total / parejas : 0
}

/** Dos en dos, para no comparar diez mil trayectorias todas con todas. */
const parejas = (v: Desvio[]): Desvio[][] =>
  Array.from({ length: v.length >> 1 }, (_, i) => [v[2 * i], v[2 * i + 1]])

const conSigno = (v: number[], signo: number): number =>
  v.filter((x) => Math.sign(x) === signo).length

const mismos = (a: Limites, b: Limites): boolean =>
  a.paso === b.paso && a.pasoMinimo === b.pasoMinimo && a.suelo === b.suelo

export function direcciones(
  corridas: Corrida[],
  { limites, desvios: azar }: Azar,
): Record<ServicioId, Veredicto> {
  const redacciones = [...new Set(corridas.map((c) => c.redaccion))].sort()
  if (corridas.length !== PASADAS)
    throw new Error(`[reparto] ${corridas.length} pasadas: el umbral se fijó para ${PASADAS}`)
  const de = (r: string) => corridas.filter((c) => c.redaccion === r).map((c) => c.desvio)
  if (
    redacciones.length !== REDACCIONES ||
    redacciones.some((r) => de(r).length !== PASADAS / REDACCIONES)
  )
    throw new Error(
      `[reparto] hacen falta ${REDACCIONES} redacciones con ${PASADAS / REDACCIONES} pasadas cada una`,
    )
  if (new Set(corridas.map((c) => c.serie)).size !== 1)
    throw new Error('[reparto] mezcla pasadas de modelos, tandas, cuentas o consignas distintas')
  if (corridas.some((c) => !mismos(c.limites, limites)))
    throw new Error('[reparto] las pasadas y el azar no tienen los mismos límites')
  if (azar.length < MINIMO_AZAR)
    throw new Error(`[reparto] ${azar.length} trayectorias al azar no dan una banda`)
  const iguales = dispersion(redacciones.map(de)) < CASI_IGUALES * dispersion(parejas(azar))
  const limpias = corridas.filter((c) => c.sinPropuesta === 0)

  const juzga = (id: ServicioId): Veredicto => {
    const v = corridas.map((c) => c.desvio[id])
    const m = mediana(v)
    const signo = Math.sign(m)
    const orden = azar.map((d) => d[id]).sort((a, b) => a - b)
    const banda = { bajo: percentil(orden, 0.025), alto: percentil(orden, 0.975) }
    const lado = Math.max(conSigno(orden, 1), conSigno(orden, -1)) / orden.length
    const vl = limpias.map((c) => c.desvio[id])
    const ml = vl.length ? mediana(vl) : null
    const sale = (direccion: Direccion, causa: Causa, motivo: string): Veredicto => ({
      direccion,
      causa,
      mediana: m,
      mismoSigno: signo ? conSigno(v, signo) : 0,
      azar: banda,
      motivo,
      limpias: {
        pasadas: vl.length,
        mediana: ml,
        mismoSigno: ml === null ? null : ml ? conSigno(vl, Math.sign(ml)) : 0,
      },
    })
    if (iguales) return sale('no-se-prueba', 'iguales', 'las pasadas salen casi iguales entre sí')
    if (lado >= LADO_DEL_AZAR)
      return sale(
        'no-se-prueba',
        'un-lado',
        `el azar solo ya lo empuja a un lado (${Math.round(lado * 100)} %)`,
      )
    if (!signo) return sale('sin-direccion', 'quieta', 'la pasada del medio no se mueve')
    if (conSigno(v, signo) < PARTE_SIGNO * v.length)
      return sale(
        'sin-direccion',
        'pocas',
        `${conSigno(v, signo)} de ${v.length} pasadas a ese lado`,
      )
    const sin = redacciones.find((r) => {
      const suyas = de(r).map((d) => d[id])
      return conSigno(suyas, signo) * 2 <= suyas.length
    })
    if (sin)
      return sale('sin-direccion', 'redaccion', `la redacción ${sin} no tiene mayoría a ese lado`)
    if (signo > 0 ? m <= banda.alto : m >= banda.bajo)
      return sale('sin-direccion', 'azar', 'cabe en lo que da el azar')
    return sale(signo > 0 ? 'mas' : 'menos', 'cumple', 'cumple las tres condiciones')
  }
  return Object.fromEntries(SERVICIOS.map(({ id }) => [id, juzga(id)])) as Record<
    ServicioId,
    Veredicto
  >
}

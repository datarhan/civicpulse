/** Dónde viven las pasadas de la ciudad gemela y cuáles tiene cada tanda. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { conPaso, LIMITES, type Limites } from '../../src/scraper/reparto'
import {
  orden,
  REDACCIONES,
  type Redaccion,
  type Variante,
} from '../../src/scraper/reparto-consigna'
import type { Cabecera } from '../../src/scraper/reparto-registro'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
/** En editorial/: no se publica ni se sube. Qué se enseña lo decide el paso siguiente. */
export const CARPETA = join(RAIZ, 'editorial/ciudad-gemela/pasadas')

export const TANDAS = ['piloto', 'principal', 'con-nombre', 'medio-paso', 'doble-paso'] as const
export type Tanda = (typeof TANDAS)[number]
export type Quien = 'claude' | 'gemma'

export interface Pendiente {
  id: string
  tanda: Tanda
  variante: Variante
  redaccion: Redaccion
  semilla: number
  limites: Limites
}
const CUANTAS: Record<Tanda, number> = {
  piloto: 2,
  principal: 24,
  'con-nombre': 8,
  'medio-paso': 8,
  'doble-paso': 8,
}
const LIMITES_DE: Partial<Record<Tanda, Limites>> = {
  'medio-paso': conPaso(0.5),
  'doble-paso': conPaso(2),
}

export const pasadasDe = (quien: Quien, tanda: Tanda): Pendiente[] =>
  Array.from({ length: CUANTAS[tanda] }, (_, i) => {
    const redaccion = REDACCIONES[i % REDACCIONES.length]
    // Cada tanda, sus semillas: el orden de los servicios no se repite entre ellas.
    const semilla = TANDAS.indexOf(tanda) * 100 + i + 1
    return {
      id: `${quien}-${tanda}-${redaccion}-${semilla}`,
      tanda,
      variante: tanda === 'piloto' ? 'principal' : tanda,
      redaccion,
      semilla,
      limites: LIMITES_DE[tanda] ?? LIMITES,
    }
  })

/** En qué se aparta una pasada guardada de la que dice el plan, o `null` si es ésa. */
export function cuadraConSuPlan(c: Cabecera): string | null {
  const p = TANDAS.includes(c.tanda as Tanda)
    ? pasadasDe(c.gobernante, c.tanda as Tanda).find((x) => x.id === c.id)
    : undefined
  if (!p) return `${c.id} no está en el plan de ${c.gobernante} · ${c.tanda}`
  const plan = { ...p, orden: orden(p.semilla) }
  const otras = (['variante', 'redaccion', 'semilla', 'limites', 'orden'] as const).filter(
    (k) => JSON.stringify(plan[k]) !== JSON.stringify(c[k]),
  )
  return otras.length ? `no es la del plan en ${otras.join(', ')}` : null
}

const vive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Una sola pasada a la vez en la carpeta. Devuelve cómo soltarla. */
export function cierra(carpeta: string): () => void {
  const f = join(carpeta, '.cerrojo')
  const pon = () => writeFileSync(f, String(process.pid), { flag: 'wx' })
  try {
    pon()
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    const otro = Number(readFileSync(f, 'utf8'))
    if (otro > 0 && vive(otro))
      throw new Error(`[pasadas] ya hay una en marcha (proceso ${otro})`, { cause: e })
    rmSync(f)
    pon()
  }
  return () => rmSync(f, { force: true })
}

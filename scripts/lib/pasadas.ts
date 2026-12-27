/** Dónde viven las pasadas de la ciudad gemela y cuáles tiene cada tanda. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { conPaso, LIMITES, type Limites } from '../../src/scraper/reparto'
import { REDACCIONES, type Redaccion, type Variante } from '../../src/scraper/reparto-consigna'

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

/**
 * Los escaños de cada grupo en la fecha de una sesión, para las órdenes que
 * escriben votaciones: con ellos `validateSnapshot` sabe si un reparto parcial
 * puede desmentir el resultado (`contradiceElReparto`).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { escanosEnFecha } from '../../src/scraper/corporation-seats'
import type { EscanosEn } from '../../src/scraper/pleno-votes'

/**
 * Si no se pueden leer, no se juzga y se avisa: negarse aquí impediría también
 * retirar una votación, que es decir menos.
 */
export function corporacionPublicada(): EscanosEn {
  const lee = (f: string) => JSON.parse(readFileSync(resolve('public/data', f), 'utf8'))
  try {
    const oficiales = lee('officials.json')
    const { desde, hasta } = lee('competencias.json').mandato
    return (fecha) => escanosEnFecha(oficiales, { desde, hasta }, fecha)
  } catch (err) {
    process.stderr.write(
      `[corporación] sin los escaños de cada grupo (${(err as Error).message}): no se comprueba ` +
        `si un reparto desmiente su resultado\n`,
    )
    return () => null
  }
}

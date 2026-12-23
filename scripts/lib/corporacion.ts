/**
 * Los escaños de cada grupo en la fecha de una sesión, para las órdenes que
 * escriben votaciones: con ellos se sabe si un reparto parcial puede desmentir el
 * resultado (`contradiceElReparto`).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { escanosEnFecha } from '../../src/scraper/corporation-seats'
import {
  desmentidas,
  DESMENTIDO,
  porQueNoSeJuzga,
  type EscanosEn,
  type PlenoVotesSnapshot,
} from '../../src/scraper/pleno-votes'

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

/**
 * Avisa de las votaciones ya desmentidas, sin parar la orden: se arreglan o se retiran
 * con estas mismas órdenes. La que se escribe la juzga `exigirSuReparto`.
 */
export function avisaDeDesmentidas(
  orden: string,
  snap: PlenoVotesSnapshot,
  escanosEn: EscanosEn,
): void {
  for (const { id, ...d } of desmentidas(snap, escanosEn))
    process.stderr.write(`[${orden}] aviso: ${DESMENTIDO(id, d)}\n`)
}

/** Avisa de que la votación que se escribe no se ha podido juzgar, y qué falta. */
export function avisaSiNoSeJuzga(
  orden: string,
  snap: PlenoVotesSnapshot,
  voteId: string,
  escanosEn: EscanosEn,
): void {
  const v = snap.items.find((x) => x.id === voteId)
  const falta = v && porQueNoSeJuzga(v.outcome, v.votes, escanosEn(v.plenoDate))
  if (falta)
    process.stderr.write(
      `[${orden}] aviso: "${voteId}": no se ha podido comprobar el resultado frente al reparto: ${falta}\n`,
    )
}

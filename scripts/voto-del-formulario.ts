/**
 * El voto de un issue ya leído, en el JSON que admite `npm run pleno-vote -- --file`.
 *
 *   npm run --silent voto:formulario > voto.json
 *
 * Lo llama `ingest-pleno-votes.yml`. Los campos llegan por el entorno, con el
 * nombre con que los deja `ingesta:replica` en mayúsculas. No escribe ningún
 * fichero: valida y publica la orden.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { FORMULARIOS } from './lib/ingesta-replica'
import { renglones } from './lib/ordenes-replica'
import { votoDelFormulario } from './lib/voto-formulario'

try {
  const campos = Object.fromEntries(
    FORMULARIOS['pleno-vote'].flatMap(({ salida }) => {
      if (!salida) return []
      const v = process.env[salida.toUpperCase()]
      if (v === undefined) throw new Error(`falta ${salida.toUpperCase()} en el entorno`)
      return [[salida, v]]
    }),
  )
  const filas = (f: string) =>
    JSON.parse(readFileSync(resolve('public/data', f), 'utf8')).items as never[]
  const sitio = {
    plenos: filas('plenos.json'),
    videos: [...filas('pleno-videos.json'), ...filas('pleno-videos-regmeet.json')],
  }
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
  process.stdout.write(`${JSON.stringify(votoDelFormulario(campos, sitio, hoy), null, 2)}\n`)
} catch (e) {
  process.stderr.write(`[voto:formulario]\n${renglones((e as Error).message)}\n`)
  process.exit(1)
}

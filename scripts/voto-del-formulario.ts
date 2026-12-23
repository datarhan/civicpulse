/**
 * El voto de un issue ya leído, en el JSON que admite `npm run pleno-vote -- --file`.
 *
 *   npm run --silent voto:formulario > voto.json
 *
 * Lo llama `ingest-pleno-votes.yml`. Los campos llegan por el entorno, con el
 * nombre con que los deja `ingesta:replica` en mayúsculas. No escribe ningún
 * fichero: valida y publica la orden.
 *
 * Si el formulario no vale, sale con SALIDA_FORMULARIO_RECHAZADO y el motivo en la
 * salida, en vez del voto; si la votación ya está publicada, con SALIDA_YA_PUBLICADA.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { escanosEnFecha } from '../src/scraper/corporation-seats'
import { FORMULARIOS } from './lib/ingesta-replica'
import { renglones } from './lib/ordenes-replica'
import {
  FormularioRechazado,
  SALIDA_FORMULARIO_RECHAZADO,
  SALIDA_YA_PUBLICADA,
  votoDelFormulario,
  YaPublicada,
  type Sitio,
} from './lib/voto-formulario'

try {
  const campos = Object.fromEntries(
    FORMULARIOS['pleno-vote'].flatMap(({ salida }) => {
      if (!salida) return []
      const v = process.env[salida.toUpperCase()]
      if (v === undefined) throw new Error(`falta ${salida.toUpperCase()} en el entorno`)
      return [[salida, v]]
    }),
  )
  const lee = (f: string) => JSON.parse(readFileSync(resolve('public/data', f), 'utf8'))
  const filas = (f: string) => lee(f).items as never[]
  const plenos: Sitio['plenos'] = filas('plenos.json')
  const fecha = plenos.find((p) => p.id === campos.pleno_id)?.date
  const publicado = lee('pleno-votes.json')
  const sitio: Sitio = {
    plenos,
    videos: [...filas('pleno-videos.json'), ...filas('pleno-videos-regmeet.json')],
    actas: filas('pleno-actas.json'),
    votos: publicado.items,
    retiradas: publicado.retractions,
    escanos: fecha
      ? escanosEnFecha(lee('officials.json'), lee('competencias.json').mandato, fecha)
      : null,
  }
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
  process.stdout.write(`${JSON.stringify(votoDelFormulario(campos, sitio, hoy), null, 2)}\n`)
} catch (e) {
  process.stderr.write(`[voto:formulario]\n${renglones((e as Error).message)}\n`)
  if (e instanceof YaPublicada) process.exit(SALIDA_YA_PUBLICADA)
  if (e instanceof FormularioRechazado) {
    process.stdout.write(e.message)
    process.exit(SALIDA_FORMULARIO_RECHAZADO)
  }
  process.exit(1)
}

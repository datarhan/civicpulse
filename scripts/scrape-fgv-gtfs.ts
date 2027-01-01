#!/usr/bin/env tsx
/**
 * El horario del metro en las cuatro estaciones del término municipal, del GTFS de FGV.
 *
 *   npm run scrape:fgv-gtfs
 *
 * Escribe dos ficheros:
 *   · public/data/metro-schedule.json — las salidas de cada estación, por cuadro horario, y qué
 *     cuadro rige cada fecha. Lo leen la portada y el globo de estación del mapa.
 *   · public/data/metro-dia.json — los viajes de una semana normal por esas paradas, y los de
 *     las fechas que se apartan de ella.
 *
 * Fuente: el feed que FGV publica en su propia web y, si no responde, la copia de
 * MobilityDatabase (mdb-1054). Esta cabecera decía que la dirección de FGV sólo se alcanzaba
 * «desde dentro de su CDN»: responde a cualquiera, y la dirección de la copia que leíamos
 * llevaba sin moverse desde noviembre de 2025.
 *
 * El análisis es de `src/scraper/fgv-gtfs.ts`; qué feed se usa lo decide
 * `src/scraper/fgv-gtfs-eleccion.ts`. Cuando ninguno sirve no escribe, y si además no se pudo
 * leer ninguno sale con error. El `generatedAt` se queda en la última lectura buena: su edad y
 * la validez que le queda las vigila `check:cadence`.
 */
import { execFileSync } from 'node:child_process'
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
} from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { enMadrid } from '../src/lib/horario-metro'
import { buildUA } from './lib/doc-fetch'
import { diaDeMetro, type Feed, horarioDeEstaciones, leeFeed } from '../src/scraper/fgv-gtfs'
import { type Candidato, elige } from '../src/scraper/fgv-gtfs-eleccion'

const HORARIO = resolve('public/data/metro-schedule.json')
const SEMANA = resolve('public/data/metro-dia.json')
/** El tope del fichero que se dibuja: lo baja un móvil. */
const TOPE_SEMANA = 110_000

const FUENTES: Pick<Candidato, 'origen' | 'url'>[] = [
  {
    origen: 'fgv',
    url: 'https://www.metrovalencia.es/google_transit_feed/google_transit.zip',
  },
  {
    origen: 'espejo',
    url: 'https://files.mobilitydatabase.org/mdb-1054/latest.zip',
  },
]

function descarga(url: string, carpeta: string): Feed {
  const zip = join(carpeta, 'feed.zip')
  execFileSync('curl', ['-fsSL', '--max-time', '60', '-A', buildUA('fgv-gtfs'), '-o', zip, url], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  // Una página de error con un 200 también se descarga entera.
  const firma = Buffer.alloc(4)
  const fd = openSync(zip, 'r')
  readSync(fd, firma, 0, 4, 0)
  closeSync(fd)
  if (firma.toString('latin1') !== 'PK\x03\x04') throw new Error('lo que responde no es un zip')
  return leeFeed((nombre) =>
    execFileSync('unzip', ['-p', zip, nombre], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
  )
}

function publicado(): { hasta: string } | null {
  if (!existsSync(HORARIO)) return null
  const d = JSON.parse(readFileSync(HORARIO, 'utf8')) as { validThrough?: string }
  return d.validThrough ? { hasta: d.validThrough } : null
}

type Leido = Candidato & { contenido?: ReturnType<typeof prepara> }

/** Los dos ficheros de un feed. Va dentro de cada intento: si no salen, se prueba el siguiente. */
function prepara(feed: Feed, url: string) {
  const { semana, fechas, stops } = horarioDeEstaciones(feed)
  const generatedAt = new Date().toISOString()
  const source = { feed: 'Metrovalencia (FGV) GTFS static', url }
  const horario = {
    generatedAt,
    source,
    validFrom: feed.desde,
    validThrough: feed.hasta,
    semana,
    fechas,
    stops,
  }
  const dia = JSON.stringify({ generatedAt, source, ...diaDeMetro(feed) }) + '\n'
  if (dia.length > TOPE_SEMANA)
    throw new Error(`metro-dia.json ocuparía ${dia.length} bytes; el tope son ${TOPE_SEMANA}`)
  return { horario, dia, cuadros: Object.keys(feed.cuadros).length }
}

async function main() {
  const carpeta = mkdtempSync(join(tmpdir(), 'fgv-gtfs-'))
  const hoy = enMadrid(Date.now()).fecha
  const candidatos: Leido[] = []
  let eleccion = elige([], publicado(), hoy)
  try {
    // De uno en uno: a la copia sólo se le pregunta si el de FGV no sirve.
    for (const fuente of FUENTES) {
      try {
        const feed = descarga(fuente.url, carpeta)
        candidatos.push({ ...fuente, feed, contenido: prepara(feed, fuente.url) })
      } catch (err) {
        const e = err as Error & { stderr?: Buffer }
        const error = (e.stderr?.toString().trim() || e.message).split('\n')[0]
        candidatos.push({ ...fuente, feed: null, error })
      }
      eleccion = elige(candidatos, publicado(), hoy)
      if (eleccion.usa !== null) break
    }
  } finally {
    rmSync(carpeta, { recursive: true, force: true })
  }

  console.log(`[fgv-gtfs] ${eleccion.motivo}`)
  if (eleccion.usa === null) {
    console.log('[fgv-gtfs] no se escribe nada')
    process.exitCode = eleccion.salida
    return
  }

  const { horario, dia, cuadros } = candidatos[eleccion.usa].contenido!
  await writeFile(HORARIO, JSON.stringify(horario) + '\n')
  await writeFile(SEMANA, dia)

  for (const [slug, e] of Object.entries(horario.stops)) {
    const partes = Object.values(e.lines)
      .flatMap((l) => l.directions)
      .map((d) => {
        const n = ([1, 5, 6, 7] as const).map((x) => d.departures[horario.semana[x]]?.length ?? 0)
        return `→${d.heading} L${n[0]} V${n[1]} S${n[2]} D${n[3]}`
      })
    console.log(`[fgv-gtfs]   ${slug}: ${partes.join(' · ')}`)
  }
  console.log(
    `[fgv-gtfs] ${cuadros} cuadros · ${Object.keys(horario.fechas).length} fechas con el suyo · ` +
      `del ${horario.validFrom} al ${horario.validThrough}`,
  )
}

main().catch((err) => {
  console.error('[fgv-gtfs] failed:', err)
  process.exit(1)
})

/**
 * Las cuatro fuentes de la ciudad gemela, una petición cada vez y con caché en
 * `.cache/ciudad/crudo/`. Lo crudo no se publica ni se comitea: la licencia del
 * Catastro sólo deja difundir productos transformados.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { REJILLA } from '../../../src/ciudad/formato'
import { hoyEnMadrid } from '../../../src/scraper/rendimiento-plenos'
import type { ElementoOsm } from './transforma'

const UA = 'CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)'
const PAUSA_MS = 1500
const PLAZO_MS = 180_000
const CRUDO = join(import.meta.dirname, '..', '..', '..', '.cache/ciudad/crudo')
const ACCESOS = join(CRUDO, 'accesos.json')

const x1 = REJILLA.oeste + REJILLA.columnas * REJILLA.lado
const y0 = REJILLA.norte - REJILLA.filas * REJILLA.lado
/** Sur, oeste, norte, este. Cubre el terreno entero. */
const CAJA = '39.4650,-0.6140,39.5650,-0.5180'
export const CONSULTA_OSM = `[out:json][timeout:120][bbox:${CAJA}];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|residential|unclassified|living_street|pedestrian|track)$"];
  way["railway"~"^(rail|subway)$"];
  wr["landuse"];
  wr["natural"~"^(water|wood|scrub|wetland)$"];
  wr["leisure"~"^(park|garden|pitch|sports_centre|swimming_pool|stadium)$"];
  wr["amenity"~"^(school|kindergarten|library|townhall|social_facility|community_centre|clinic|doctors|police)$"];
);
out geom;`

/** 46216 es el número del Catastro para Riba-roja; el 46214 allí es otro pueblo. */
const CATASTRO = 'A.ES.SDGC.BU.46216'

export const FUENTES = {
  catastro: {
    url: `https://www.catastro.hacienda.gob.es/INSPIRE/Buildings/46/46216-RIBA%20ROJA%20DE%20TURIA/${CATASTRO}.zip`,
    fichero: 'catastro.zip',
    firma: 'PK',
  },
  osm: {
    url: 'https://overpass-api.de/api/interpreter',
    fichero: 'osm.json',
    firma: '{',
  },
  relieve: {
    url: `https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&coverageId=Elevacion25830_5&format=image/tiff&subset=x(${REJILLA.oeste},${x1})&subset=y(${y0},${REJILLA.norte})`,
    fichero: 'mdt5.tif',
    firma: 'II',
  },
  inundacion: {
    url: 'https://terramapas.icv.gva.es/00_DANA2024?service=WFS&version=2.0.0&request=GetFeature&typeNames=ms:DANA2024.ZonasInundadas.HuellaInundacion&srsName=EPSG:25830',
    fichero: 'inundacion.gml',
    firma: '<?xml',
  },
} as const
export type Fuente = keyof typeof FUENTES

const accesos = (): Partial<Record<Fuente, string>> =>
  existsSync(ACCESOS) ? JSON.parse(readFileSync(ACCESOS, 'utf8')) : {}

let ultima = 0
async function baja(fuente: Fuente): Promise<Buffer> {
  const { url, firma } = FUENTES[fuente]
  const espera = ultima + PAUSA_MS - Date.now()
  if (espera > 0) await new Promise((r) => setTimeout(r, espera))
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(PLAZO_MS),
    ...(fuente === 'osm'
      ? { method: 'POST', body: new URLSearchParams({ data: CONSULTA_OSM }) }
      : {}),
  })
  ultima = Date.now()
  if (res.status !== 200) throw new Error(`[ciudad] ${fuente}: HTTP ${res.status}`)
  const b = Buffer.from(await res.arrayBuffer())
  if (!b.subarray(0, firma.length).equals(Buffer.from(firma)))
    throw new Error(`[ciudad] ${fuente}: la respuesta no es lo que se pidió`)
  return b
}

const GML = ['building', 'buildingpart'].map((n) => join('catastro', `${CATASTRO}.${n}.gml`))

/** Deja lo crudo en la caché. Devuelve el día en que se bajó. */
async function asegura(fuente: Fuente, refetch: boolean): Promise<string> {
  const quiero = fuente === 'catastro' ? GML : [FUENTES[fuente].fichero]
  const dia = accesos()[fuente]
  if (!refetch && dia && quiero.every((f) => existsSync(join(CRUDO, f)))) return dia
  const b = await baja(fuente)
  mkdirSync(join(CRUDO, 'catastro'), { recursive: true })
  const destino = join(CRUDO, FUENTES[fuente].fichero)
  // Aparte y luego se renombra: un corte no deja en la caché medio fichero.
  writeFileSync(destino + '.parcial', b)
  renameSync(destino + '.parcial', destino)
  if (fuente === 'catastro')
    execFileSync('unzip', [
      '-oq',
      destino,
      ...GML.map((f) => f.slice(9)),
      '-d',
      join(CRUDO, 'catastro'),
    ])
  const hoy = hoyEnMadrid(new Date())
  writeFileSync(ACCESOS, JSON.stringify({ ...accesos(), [fuente]: hoy }, null, 2) + '\n')
  return hoy
}

const lee = (f: string) => readFileSync(join(CRUDO, f), 'utf8')

export async function traeCatastro(refetch: boolean) {
  const consultado = await asegura('catastro', refetch)
  return { consultado, edificios: lee(GML[0]), partes: lee(GML[1]) }
}

export async function traeOsm(refetch: boolean) {
  const consultado = await asegura('osm', refetch)
  const r = JSON.parse(lee(FUENTES.osm.fichero)) as { remark?: string; elements: ElementoOsm[] }
  // Overpass contesta 200 con un aviso y media respuesta cuando se queda sin tiempo.
  if (r.remark) throw new Error(`[ciudad] osm: respuesta incompleta (${r.remark})`)
  return { consultado, elementos: r.elements }
}

export async function traeInundacion(refetch: boolean) {
  const consultado = await asegura('inundacion', refetch)
  return { consultado, gml: lee(FUENTES.inundacion.fichero) }
}

/** Alturas en metros, media de cada celda de 40 m, por filas desde el norte. */
export async function traeRelieve(refetch: boolean) {
  const consultado = await asegura('relieve', refetch)
  const dir = mkdtempSync(join(tmpdir(), 'ciudad-relieve-'))
  try {
    const sale = join(dir, 'mdt.raw')
    const { lado, oeste, norte } = REJILLA
    execFileSync(
      'gdalwarp',
      // prettier-ignore
      ['-q', '-tr', String(lado), String(lado), '-te', String(oeste), String(y0), String(x1), String(norte),
       '-r', 'average', '-ot', 'Float32', '-of', 'ENVI', join(CRUDO, FUENTES.relieve.fichero), sale],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    )
    const b = readFileSync(sale)
    const n = REJILLA.columnas * REJILLA.filas
    if (b.length !== n * 4) throw new Error(`[ciudad] relieve: ${b.length} bytes, no ${n * 4}`)
    return { consultado, alturas: Float32Array.from({ length: n }, (_, i) => b.readFloatLE(i * 4)) }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error('[ciudad] falta gdalwarp: brew install gdal', { cause: e })
    throw e
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

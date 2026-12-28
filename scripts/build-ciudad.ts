#!/usr/bin/env tsx
/**
 * Construye public/data/ciudad/: los ficheros con que se dibuja
 * /laboratorio/ciudad. Uno por fuente, porque cada una tiene su licencia y las
 * de OpenStreetMap (ODbL) no se mezclan con las del Catastro.
 *
 *   npm run build:ciudad               con lo que haya en .cache/ciudad/crudo/
 *   npm run build:ciudad -- --refetch  vuelve a bajar las cuatro fuentes
 *
 * No va en la nocturna: el pueblo cambia despacio y el Catastro son 94 MB. Se
 * corre a mano, una vez al año. Hace falta GDAL (`brew install gdal`).
 *
 * Todo o nada: si una comprobación falla se dice y no se escribe ningún fichero.
 * Si nada cambia tampoco: la fecha es la del último cambio.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type Edificio, REJILLA, type Tipo, codifica } from '../src/ciudad/formato'
import { FUENTES, traeCatastro, traeInundacion, traeOsm, traeRelieve } from './lib/ciudad/fuentes'
import { fichaDeHitos } from './lib/ciudad/hitos'
import { LUGARES } from './lib/ciudad/lugares'
import {
  type Punto,
  callesDeOsm,
  contornosDe,
  dentro,
  edificiosLimpios,
  enCiudad,
  inundacionDeGml,
  leeEdificios,
  leePartes,
  simplifica,
  sueloDeOsm,
} from './lib/ciudad/transforma'

const DATOS = join(dirname(fileURLToPath(import.meta.url)), '..', 'public/data')
const SALIDA = join(DATOS, 'ciudad')
const TOPE = 600_000

const cuarto = (p: Punto[]) => p.map(([x, y]) => [x, y].map((v) => Math.round(v * 4) / 4) as Punto)
const pares = (c: Float32Array) =>
  Array.from({ length: c.length / 2 }, (_, i): Punto => [c[i * 2], c[i * 2 + 1]])

/** Dónde está cada lugar, y si enciende algo. */
function sitios(
  elementos: Awaited<ReturnType<typeof traeOsm>>['elementos'],
  edificios: Edificio[],
) {
  const { pois } = JSON.parse(readFileSync(join(DATOS, 'civic-poi.json'), 'utf8')) as {
    pois: { id: string; lat: number; lng: number }[]
  }
  const fallos: string[] = []
  const lugares = LUGARES.map(({ osm, nombre, servicio }) => {
    const [tipo, id] = osm.split('/')
    const e = elementos.find((x) => x.type === tipo && x.id === Number(id))
    const poi = pois.find((p) => p.id === `${tipo}-${id}`)
    const c = e && contornosDe(e)[0]
    if (c && c.length > 3) return { nombre, servicio, contorno: cuarto(simplifica(c, 0.5)) }
    if (!poi) fallos.push(`${nombre}: ${osm} no está en OpenStreetMap`)
    else {
      const p = enCiudad({ lat: poi.lat, lon: poi.lng })
      if (!edificios.some((x) => dentro(...p, pares(x.contorno))))
        fallos.push(`${nombre}: su punto no cae en ningún edificio`)
      return { nombre, servicio, punto: cuarto([p])[0] }
    }
    return { nombre, servicio }
  })
  return { lugares, fallos }
}

async function main() {
  const args = process.argv.slice(2)
  const raros = args.filter((a) => a !== '--refetch')
  if (raros.length) throw new Error(`no entiendo ${raros.join(' ')}`)
  const refetch = args.includes('--refetch')

  const cat = await traeCatastro(refetch)
  const osm = await traeOsm(refetch)
  const mdt = await traeRelieve(refetch)
  const dana = await traeInundacion(refetch)

  const partes = leePartes(cat.partes)
  const { edificios, descartadas } = edificiosLimpios(leeEdificios(cat.edificios), partes)
  const calles = callesDeOsm(osm.elementos)
  const suelo = sueloDeOsm(osm.elementos)
  const inundacion = inundacionDeGml(dana.gml)
  const { lugares, fallos } = sitios(osm.elementos, edificios)
  const geo = JSON.parse(readFileSync(join(DATOS, 'geo.json'), 'utf8'))
  const termino = cuarto(
    simplifica(
      geo.boundary.polygon.map(([lat, lon]: [number, number]) => enCiudad({ lat, lon })),
      4,
    ),
  )

  const grupos = new Set(edificios.map((e) => e.grupo)).size
  const sinAnio = new Set(edificios.filter((e) => e.sinAnio).map((e) => e.grupo)).size
  if (grupos < 7000) fallos.push(`sólo ${grupos} edificios`)
  if (sinAnio / grupos > 0.05) fallos.push(`${sinAnio} de ${grupos} edificios sin año`)
  const raras = mdt.alturas.filter((h) => !(h >= 0 && h <= 600)).length
  if (raras) fallos.push(`${raras} celdas de relieve fuera de 0–600 m`)
  if (!inundacion.length) fallos.push('la inundación ha salido vacía')

  const bytes: Record<string, Uint8Array> = {
    'edificios.bin': codifica('edificios', edificios),
    'calles.bin': codifica('calles', calles),
    'suelo.bin': codifica('suelo', suelo),
    'relieve.bin': codifica('relieve', mdt.alturas),
    'inundacion.bin': codifica('inundacion', inundacion),
    'lugares.json': new TextEncoder().encode(JSON.stringify({ lugares, termino }) + '\n'),
  }
  const DE_OSM = {
    fuente: 'OpenStreetMap (Overpass)',
    url: 'https://www.openstreetmap.org/copyright',
    atribucion: '© colaboradores de OpenStreetMap',
    licencia: 'odbl',
    consultado: osm.consultado,
  }
  const ficha = (nombre: Tipo | 'lugares', ext: string, registros: number, de: object) => {
    const b = bytes[`${nombre}.${ext}`]
    const sha256 = createHash('sha256').update(b).digest('hex')
    return [nombre, { bytes: b.length, sha256, registros, ...de }] as const
  }
  // Los hace `build:ciudad-hitos`: aquí se quedan como están.
  const hitos = readFileSync(join(SALIDA, 'hitos.bin'))
  const manifiesto = {
    ficheros: Object.fromEntries([
      ficha('edificios', 'bin', edificios.length, {
        fuente: 'Dirección General del Catastro (INSPIRE, edificios)',
        url: FUENTES.catastro.url,
        atribucion: 'Elaboración propia a partir de datos de la D.G. del Catastro',
        licencia: 'propia',
        consultado: cat.consultado,
      }),
      ficha('calles', 'bin', calles.length, DE_OSM),
      ficha('suelo', 'bin', suelo.length, DE_OSM),
      ficha('relieve', 'bin', mdt.alturas.length, {
        fuente: 'Modelo Digital del Terreno, malla de 5 m (servicio WCS del IGN)',
        url: 'https://servicios.idee.es/wcs-inspire/mdt',
        atribucion: `Obra derivada de MDT05 (consultado el ${mdt.consultado}) CC-BY 4.0 scne.es`,
        licencia: 'cc-by-4.0',
        consultado: mdt.consultado,
      }),
      ficha('inundacion', 'bin', inundacion.length, {
        fuente: 'Huella de inundación de la DANA de 2024 (servicio WFS del ICV)',
        url: 'https://terramapas.icv.gva.es/00_DANA2024',
        atribucion: 'CC BY 4.0 Generalitat, publicado por el Institut Cartogràfic Valencià',
        licencia: 'cc-by-4.0',
        consultado: dana.consultado,
      }),
      ficha('lugares', 'json', lugares.length, DE_OSM),
      ['hitos', fichaDeHitos(hitos)],
    ]),
    /** En qué página oficial consta que cada lugar es municipal o que el Ayuntamiento lo lleva. */
    lugares: LUGARES.map(({ nombre, servicio, titularidad }) => ({
      nombre,
      servicio,
      ...titularidad,
    })),
    cobertura: {
      edificios: grupos,
      piezas: edificios.length,
      sinAnio,
      partesLeidas: partes.length,
      partesDescartadas: descartadas,
    },
  }
  const total = Object.values(bytes).reduce((s, b) => s + b.length, hitos.length)
  // El manifiesto también se descarga. 200 bytes de margen para su fecha.
  const peso = total + JSON.stringify(manifiesto, null, 2).length + 200
  if (peso > TOPE) fallos.push(`pesa ${peso} bytes, más de ${TOPE}`)

  console.log(
    `[ciudad] ${partes.length} partes del Catastro → ${edificios.length} piezas de ${grupos} edificios ` +
      `(descartadas: ${descartadas.pequenas} de menos de 14 m², ${descartadas.sinPlantas} sin plantas; ${sinAnio} edificios sin año)`,
  )
  console.log(
    `[ciudad] ${calles.length} tramos de calle · ${suelo.length} zonas de suelo · ` +
      `${REJILLA.columnas}×${REJILLA.filas} alturas · ${inundacion.length} zonas inundadas · ` +
      `${lugares.length} lugares · ${peso} bytes`,
  )
  if (fallos.length) throw new Error(`no se escribe nada:\n  ${fallos.join('\n  ')}`)

  const ruta = join(SALIDA, 'ciudad.json')
  if (existsSync(ruta)) {
    const { generatedAt: _, ...antes } = JSON.parse(readFileSync(ruta, 'utf8'))
    if (JSON.stringify(antes) === JSON.stringify(manifiesto)) {
      console.log('[ciudad] nada cambia: no se toca ningún fichero')
      return
    }
  }
  mkdirSync(SALIDA, { recursive: true })
  for (const [f, b] of Object.entries(bytes)) writeFileSync(join(SALIDA, f), b)
  writeFileSync(
    ruta,
    JSON.stringify({ generatedAt: new Date().toISOString(), ...manifiesto }, null, 2) + '\n',
  )
  console.log(`[ciudad] escrito en ${SALIDA}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

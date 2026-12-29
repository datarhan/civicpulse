#!/usr/bin/env tsx
/**
 * Escribe `public/data/ciudad-dia/`: los horarios de «Un día en Riba-roja», desde la
 * transcripción de `lib/ciudad/horarios.ts`, y los recorridos, desde OpenStreetMap.
 *
 *   npm run build:ciudad-horarios            los horarios, sin red
 *   npm run build:ciudad-horarios -- --osm   también los recorridos, en una sola petición
 *
 * Los recorridos no se pueden rehacer sin red, así que sólo se tocan cuando se piden. Dos
 * ficheros porque son dos licencias: los de OpenStreetMap son ODbL.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lee, type Recorridos, type Sitio } from '../src/ciudad/horarios'
import { HORARIOS, OSM } from './lib/ciudad/horarios'
import { enCiudad } from '../src/ciudad/proyeccion'
import { simplifica } from './lib/ciudad/transforma'

type LatLon = { lat: number; lon: number }

const SALIDA = join(dirname(fileURLToPath(import.meta.url)), '..', 'public/data/ciudad-dia')
/** Lo que puede separar el final de un tramo del comienzo del siguiente. */
const COSTURA = 2

export const serie = (x: unknown) => JSON.stringify(x) + '\n'

interface Elemento {
  type: string
  id: number
  lat?: number
  lon?: number
  center?: LatLon
  members?: { type: string; role: string; geometry?: (LatLon | null)[] }[]
}

const sitio = (p: LatLon): Sitio => enCiudad(p).map(Math.round) as Sitio

/** Los tramos de una relación, uno detrás de otro. Un salto la invalida: no se inventa el trozo. */
export function cose(tramos: Sitio[][], que: string): Sitio[] {
  const d = (a: Sitio, b: Sitio) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const fin = (t: Sitio[]) => t[t.length - 1]
  const [uno, dos] = tramos
  let r = [...uno]
  if (dos && Math.min(d(r[0], dos[0]), d(r[0], fin(dos))) < COSTURA) r.reverse()
  for (const t of tramos.slice(1)) {
    const sigue = d(fin(r), t[0]) <= d(fin(r), fin(t)) ? t : [...t].reverse()
    const salto = d(fin(r), sigue[0])
    if (salto > COSTURA) throw new Error(`${que}: un salto de ${Math.round(salto)} m`)
    r = r.concat(sigue.slice(1))
  }
  return r
}

export function recorridosDe(elementos: Elemento[], fecha: string): Recorridos {
  const busca = (que: string): Elemento => {
    const [tipo, id] = que.split('/')
    const e = elementos.find((x) => x.type === tipo && x.id === Number(id))
    if (!e) throw new Error(`OpenStreetMap ya no tiene ${que}`)
    return e
  }
  const punto = (que: string): Sitio => {
    const e = busca(que)
    const p = e.center ?? (e.lat === undefined ? null : { lat: e.lat, lon: e.lon! })
    if (!p) throw new Error(`${que} no tiene punto`)
    return sitio(p)
  }
  const cada = <T, U>(o: Record<string, T>, f: (v: T, k: string) => U) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]))
  return {
    fecha,
    vias: cada(OSM.vias, (id, k) => {
      const tramos = busca(`relation/${id}`)
        .members!.filter((m) => m.type === 'way' && !/platform|stop/.test(m.role))
        .map((m) => m.geometry!.map((g) => enCiudad(g!) as Sitio))
      return simplifica(cose(tramos, k), 1).map((p) => p.map(Math.round) as Sitio)
    }),
    paradas: cada(OSM.paradas, punto),
    areas: cada(OSM.areas, ([nombre, ...p]) => ({ nombre, p: p.map(punto) })),
    vecinas: OSM.vecinas.map(punto),
    centros: cada(OSM.centros, punto),
  }
}

async function traeOsm() {
  const de = (tipo: string) =>
    [
      ...Object.values(OSM.paradas),
      ...Object.values(OSM.areas).flatMap(([, ...p]) => p),
      ...OSM.vecinas,
      ...Object.values(OSM.centros),
    ]
      .filter((x) => x.startsWith(tipo + '/'))
      .map((x) => x.split('/')[1])
  const consulta =
    `[out:json][timeout:60];relation(id:${Object.values(OSM.vias)});out geom;` +
    `(node(id:${de('node')});way(id:${de('way')}););out center;`
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: {
      'User-Agent':
        'CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)',
    },
    body: new URLSearchParams({ data: consulta }),
    signal: AbortSignal.timeout(90_000),
  })
  if (!r.ok) throw new Error(`Overpass contesta ${r.status}`)
  const j = (await r.json()) as { osm3s: { timestamp_osm_base: string }; elements: Elemento[] }
  return recorridosDe(j.elements, j.osm3s.timestamp_osm_base.slice(0, 10))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  lee(HORARIOS)
  // Todo o nada: primero se tiene todo y luego se escribe.
  const recorridos = process.argv.includes('--osm') ? await traeOsm() : null
  mkdirSync(SALIDA, { recursive: true })
  writeFileSync(join(SALIDA, 'horarios.json'), serie(HORARIOS))
  if (recorridos) writeFileSync(join(SALIDA, 'recorridos.json'), serie(recorridos))
  console.log(
    `✓ ${HORARIOS.autobuses.length} cuadros de autobús, ${HORARIOS.zonas.length} zonas y ` +
      `${HORARIOS.centros.length} sitios, de ${HORARIOS.fuentes.length} fuentes` +
      (recorridos ? `; recorridos de OpenStreetMap a ${recorridos.fecha}` : ''),
  )
}

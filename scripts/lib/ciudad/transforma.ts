/**
 * De las fuentes a los registros de la ciudad gemela. Todo puro: ni red ni disco.
 *
 * Las coordenadas salen en metros desde `ORIGEN` (EPSG:25830).
 *
 * Los GML del Catastro son 94 MB de registros idénticos, así que se leen por
 * trozos y no con un árbol XML. A cambio, un registro que no se entiende para la
 * lectura en vez de perderse.
 */
import {
  type Area,
  type Calle,
  CLASES_CALLE,
  CLASES_SUELO,
  type Edificio,
  ORIGEN,
  REJILLA,
  USOS,
} from '../../../src/ciudad/formato'

/** Metros desde `ORIGEN`. */
export type Punto = [number, number]

export interface EdificioGml {
  ref: string
  uso: string | null
  anio: number | null
}
export interface ParteGml {
  ref: string
  plantas: number
  contorno: Punto[]
}
type LatLon = { lat: number; lon: number }
/** Un elemento de la respuesta de Overpass con `out geom`. */
export interface ElementoOsm {
  type: string
  id: number
  tags?: Record<string, string>
  geometry?: (LatLon | null)[]
  members?: { role: string; geometry?: (LatLon | null)[] }[]
}

const BORDE = {
  x0: REJILLA.oeste - ORIGEN.x,
  x1: REJILLA.oeste + REJILLA.columnas * REJILLA.lado - ORIGEN.x,
  y0: REJILLA.norte - REJILLA.filas * REJILLA.lado - ORIGEN.y,
  y1: REJILLA.norte - ORIGEN.y,
}

// ── proyección ──────────────────────────────────────────────────────────────

/** WGS84 → EPSG:25830, serie de Krüger de orden 4 sobre GRS80 (error < 1 mm). */
export function aUtm30(lat: number, lon: number): Punto {
  const a = 6378137
  const f = 1 / 298.257222101
  const n = f / (2 - f)
  const A = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64)
  const alfa = [
    n / 2 - (2 / 3) * n ** 2 + (5 / 16) * n ** 3 + (41 / 180) * n ** 4,
    (13 / 48) * n ** 2 - (3 / 5) * n ** 3 + (557 / 1440) * n ** 4,
    (61 / 240) * n ** 3 - (103 / 140) * n ** 4,
    (49561 / 161280) * n ** 4,
  ]
  const e = (2 * Math.sqrt(n)) / (1 + n)
  const fi = (lat * Math.PI) / 180
  const dl = ((lon + 3) * Math.PI) / 180
  const t = Math.sinh(Math.atanh(Math.sin(fi)) - e * Math.atanh(e * Math.sin(fi)))
  const xi = Math.atan2(t, Math.cos(dl))
  const eta = Math.atanh(Math.sin(dl) / Math.hypot(1, t))
  let x = eta
  let y = xi
  alfa.forEach((v, i) => {
    const k = 2 * (i + 1)
    x += v * Math.cos(k * xi) * Math.sinh(k * eta)
    y += v * Math.sin(k * xi) * Math.cosh(k * eta)
  })
  return [500000 + 0.9996 * A * x, 0.9996 * A * y]
}

export const enCiudad = ({ lat, lon }: LatLon): Punto => {
  const [x, y] = aUtm30(lat, lon)
  return [x - ORIGEN.x, y - ORIGEN.y]
}
const puntosDe = (g: (LatLon | null)[]): Punto[] =>
  g.filter((p): p is LatLon => p !== null).map(enCiudad)

// ── geometría ───────────────────────────────────────────────────────────────

const igual = (a: Punto, b: Punto) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05

/** Douglas-Peucker. */
export function simplifica(p: Punto[], tolerancia: number): Punto[] {
  if (p.length < 3) return p
  const [ax, ay] = p[0]
  const fin = p[p.length - 1]
  const dx = fin[0] - ax
  const dy = fin[1] - ay
  const L = Math.hypot(dx, dy)
  let m = 0
  let k = 0
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i]
    const d = L ? Math.abs((x - ax) * dy - (y - ay) * dx) / L : Math.hypot(x - ax, y - ay)
    if (d > m) {
      m = d
      k = i
    }
  }
  if (m <= tolerancia) return [p[0], fin]
  return [
    ...simplifica(p.slice(0, k + 1), tolerancia).slice(0, -1),
    ...simplifica(p.slice(k), tolerancia),
  ]
}

/** Simplifica un anillo; sale abierto. Vacío si se queda en menos de tres puntos. */
function anillo(p: Punto[], tolerancia: number): Punto[] {
  const a = p.length > 1 && igual(p[0], p[p.length - 1]) ? p.slice(0, -1) : p
  if (a.length < 3) return []
  let lejos = 0
  a.forEach((q, i) => {
    const d = (r: Punto) => Math.hypot(r[0] - a[0][0], r[1] - a[0][1])
    if (d(q) > d(a[lejos])) lejos = i
  })
  const sale = [
    ...simplifica(a.slice(0, lejos + 1), tolerancia).slice(0, -1),
    ...simplifica([...a.slice(lejos), a[0]], tolerancia).slice(0, -1),
  ]
  return sale.length < 3 ? [] : sale
}

export function superficie(p: Punto[]): number {
  let s = 0
  p.forEach(([x, y], i) => {
    const [a, b] = p.at(i - 1)!
    s += x * b - a * y
  })
  return Math.abs(s) / 2
}

export function dentro(x: number, y: number, p: Punto[]): boolean {
  let c = false
  p.forEach(([a, b], i) => {
    const [d, e] = p.at(i - 1)!
    if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c
  })
  return c
}

/** Recorta un anillo abierto al terreno (Sutherland-Hodgman). */
function recorta(p: Punto[]): Punto[] {
  const lados: [0 | 1, number, 1 | -1][] = [
    [0, BORDE.x0, 1],
    [0, BORDE.x1, -1],
    [1, BORDE.y0, 1],
    [1, BORDE.y1, -1],
  ]
  let q = p
  for (const [eje, v, s] of lados) {
    const entra = q
    q = []
    entra.forEach((b, i) => {
      const a = entra.at(i - 1)!
      const [ina, inb] = [(a[eje] - v) * s >= 0, (b[eje] - v) * s >= 0]
      if (ina !== inb) {
        const t = (v - a[eje]) / (b[eje] - a[eje])
        const c: Punto = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        c[eje] = v
        q.push(c)
      }
      if (inb) q.push(b)
    })
  }
  return q
}

/** El trozo de segmento que cae en el terreno, o `null` (Liang-Barsky). */
function trozo([ax, ay]: Punto, [bx, by]: Punto): [Punto, Punto] | null {
  let t0 = 0
  let t1 = 1
  const [dx, dy] = [bx - ax, by - ay]
  for (const [p, q] of [
    [-dx, ax - BORDE.x0],
    [dx, BORDE.x1 - ax],
    [-dy, ay - BORDE.y0],
    [dy, BORDE.y1 - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return null
    } else if (p < 0) t0 = Math.max(t0, q / p)
    else t1 = Math.min(t1, q / p)
  }
  if (t0 >= t1) return null
  const en = (t: number): Punto =>
    t === 0 ? [ax, ay] : t === 1 ? [bx, by] : [ax + dx * t, ay + dy * t]
  return [en(t0), en(t1)]
}

const plano = (p: Punto[]) => Float32Array.from(p.flat())

// ── edificios ───────────────────────────────────────────────────────────────

const USO_DE: Record<string, (typeof USOS)[number]> = {
  '1_residential': 'residencial',
  '2_agriculture': 'agrario',
  '3_industrial': 'industrial',
  '4_1_office': 'oficinas',
  '4_2_retail': 'comercio',
  '4_3_publicServices': 'publico',
}

const lista = (t: string): Punto[] => {
  const n = t.trim().split(/\s+/).map(Number)
  if (n.some(Number.isNaN)) throw new Error('coordenadas ilegibles')
  return Array.from({ length: n.length / 2 }, (_, i) => [
    n[i * 2] - ORIGEN.x,
    n[i * 2 + 1] - ORIGEN.y,
  ])
}

function registros<T>(gml: string, etiqueta: string, lee: (t: string) => T | null): T[] {
  const trozos = gml.split(`<bu-ext2d:${etiqueta} `).slice(1)
  const sale = trozos.map(lee).filter((x): x is T => x !== null)
  const hay = gml.split('<gml:featureMember>').length - 1
  if (sale.length !== hay || !hay)
    throw new Error(`${etiqueta}: el fichero tiene ${hay} registros y se entienden ${sale.length}`)
  return sale
}

export function leeEdificios(gml: string): EdificioGml[] {
  return registros(gml, 'Building', (t) => {
    const ref = /localId>([^<]+)</.exec(t)?.[1]
    if (!ref) return null
    const fecha = /beginning>(-?\d+)-/.exec(t.split('dateOfConstruction>')[1] ?? '')?.[1]
    const anio = Number(fecha)
    return {
      ref,
      uso: /<bu-ext2d:currentUse>([^<]+)</.exec(t)?.[1].trim() || null,
      // El Catastro rellena con años imposibles lo que no sabe.
      anio: fecha && anio >= 1000 ? anio : null,
    }
  })
}

export function leePartes(gml: string): ParteGml[] {
  return registros(gml, 'BuildingPart', (t) => {
    const ref = /localId>([^<]+)_part\d+</.exec(t)?.[1]
    // El primer anillo es el exterior: los patios no se dibujan.
    const puntos = /<gml:posList[^>]*>([^<]+)</.exec(t)?.[1]
    if (!ref || !puntos) return null
    const plantas = /numberOfFloorsAboveGround>(\d+)</.exec(t)?.[1]
    return { ref, plantas: Number(plantas ?? 0), contorno: lista(puntos) }
  })
}

/** La caja girada de menor superficie: [superficie, cos, sen, x0, x1, y0, y1]. */
function cajaMinima(ps: Punto[][]): number[] | null {
  let mejor: number[] | null = null
  for (const p of ps)
    p.forEach((q, i) => {
      const a = p.at(i - 1)!
      const l = Math.hypot(q[0] - a[0], q[1] - a[1])
      if (l < 1.5) return
      const [c, s] = [(q[0] - a[0]) / l, (q[1] - a[1]) / l]
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const r of ps)
        for (const [x, y] of r) {
          const [u, v] = [x * c + y * s, -x * s + y * c]
          x0 = Math.min(x0, u)
          x1 = Math.max(x1, u)
          y0 = Math.min(y0, v)
          y1 = Math.max(y1, v)
        }
      const A = (x1 - x0) * (y1 - y0)
      if (!mejor || A < mejor[0]) mejor = [A, c, s, x0, x1, y0, y1]
    })
  return mejor
}

/** Una caja de la misma superficie que los trozos, si se les parece bastante. */
function comoCaja(ps: Punto[][], parecido: number): Punto[] | null {
  const o = cajaMinima(ps)
  if (!o) return null
  const [A, c, s, x0, x1, y0, y1] = o
  const llena = ps.reduce((t, p) => t + superficie(p), 0) / A
  if (llena < parecido) return null
  const k = Math.min(1, Math.sqrt(llena))
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const [a, b] = [((x1 - x0) / 2) * k, ((y1 - y0) / 2) * k]
  if (Math.min(a, b) < 1.5) return null
  return [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b],
  ].map(([u, v]) => [(mx + u) * c - (my + v) * s, (mx + u) * s + (my + v) * c])
}

/** Rejilla de `lado` metros para no comparar todo con todo. */
function rejilla<T>(cosas: T[], contorno: (t: T) => Punto[], margen: number, lado: number) {
  const m = new Map<string, T[]>()
  for (const t of cosas) {
    const p = contorno(t)
    const xs = p.map((q) => q[0])
    const ys = p.map((q) => q[1])
    const celda = (v: number) => Math.floor(v / lado)
    for (let i = celda(Math.min(...xs) - margen); i <= celda(Math.max(...xs) + margen); i++)
      for (let j = celda(Math.min(...ys) - margen); j <= celda(Math.max(...ys) + margen); j++) {
        const k = `${i},${j}`
        m.set(k, [...(m.get(k) ?? []), t])
      }
  }
  return (x: number, y: number) => m.get(`${Math.floor(x / lado)},${Math.floor(y / lado)}`) ?? []
}

/**
 * Un modelo limpio por edificio: los trozos del Catastro se funden en cajas de
 * la misma superficie. Salen por año y, dentro del año, por su sitio en el mapa.
 */
export function edificiosLimpios(
  edificios: EdificioGml[],
  partes: ParteGml[],
): { edificios: Edificio[]; descartadas: { pequenas: number; sinPlantas: number } } {
  const ficha = new Map(edificios.map((e) => [e.ref, e]))
  const descartadas = { pequenas: 0, sinPlantas: 0 }
  const porEdificio = new Map<string, ParteGml[]>()
  const buenas: ParteGml[] = []
  for (const p of partes) {
    const contorno = anillo(p.contorno, 0.6)
    if (p.plantas < 1) descartadas.sinPlantas++
    else if (contorno.length < 3 || superficie(contorno) < 14) descartadas.pequenas++
    else {
      const q = { ...p, contorno }
      buenas.push(q)
      porEdificio.set(p.ref, [...(porEdificio.get(p.ref) ?? []), q])
    }
  }
  const vecinas = rejilla(buenas, (p) => p.contorno, 4, 30)

  const sale: (Omit<Edificio, 'grupo' | 'contorno'> & { ref: string; p: Punto[] })[] = []
  for (const [ref, todas] of porEdificio) {
    const e = ficha.get(ref)
    if (!e) throw new Error('una parte no tiene edificio')
    const uso = e.uso === null ? null : USO_DE[e.uso]
    if (uso === undefined) throw new Error(`uso desconocido: ${e.uso}`)

    const peso = (p: ParteGml) => superficie(p.contorno) * Math.sqrt(p.plantas)
    const mayor = todas.reduce((a, b) => (peso(b) > peso(a) ? b : a))
    const L = todas.filter(
      (p) => p === mayor || superficie(p.contorno) >= 34 || p.plantas > mayor.plantas,
    )
    const alturas = L.map((p) => p.plantas)
    const una =
      Math.max(...alturas) - Math.min(...alturas) <= 1
        ? comoCaja(
            L.map((p) => p.contorno),
            0.72,
          )
        : null
    const piezas: [number, Punto[]][] = []
    if (una) piezas.push([mayor.plantas, una])
    else
      for (const f of new Set(alturas)) {
        const ps = L.filter((p) => p.plantas === f).map((p) => p.contorno)
        const junta = comoCaja(ps, 0.8)
        if (junta) piezas.push([f, junta])
        else
          for (const p of ps) {
            const suave = anillo(p, 1.1)
            piezas.push([f, comoCaja([p], 0.74) ?? (suave.length ? suave : p)])
          }
      }

    for (const [plantas, p] of piezas) {
      sale.push({
        ref,
        p,
        aparece: Math.max(2014, e.anio ?? 2014),
        sinAnio: e.anio === null,
        uso,
        plantas,
        plantasMax: Math.min(15, Math.max(...todas.map((q) => q.plantas))),
        aislado: p.length === 4 && estaAislado(p, ref, vecinas),
      })
    }
  }

  const sitio = ({ p }: { p: Punto[] }) => Math.floor(p[0][1] / 200) * 1e5 + p[0][0]
  sale.sort((a, b) => a.aparece - b.aparece || sitio(a) - sitio(b))
  const grupos = new Map<string, number>()
  return {
    descartadas,
    edificios: sale.map(({ ref, p, ...resto }) => {
      if (!grupos.has(ref)) grupos.set(ref, grupos.size)
      return { ...resto, grupo: grupos.get(ref)!, contorno: plano(p) }
    }),
  }
}

/** Nada de otro edificio a 2,4 m de sus lados ni de sus esquinas. */
function estaAislado(p: Punto[], ref: string, vecinas: (x: number, y: number) => ParteGml[]) {
  const cx = p.reduce((s, q) => s + q[0], 0) / 4
  const cy = p.reduce((s, q) => s + q[1], 0) / 4
  const medios = p.map((q, i): Punto => {
    const r = p[(i + 1) % 4]
    return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]
  })
  return [...medios, ...p].every(([a, b]) => {
    const l = Math.hypot(a - cx, b - cy)
    const [x, y] = [a + ((a - cx) / l) * 2.4, b + ((b - cy) / l) * 2.4]
    return !vecinas(x, y).some((v) => v.ref !== ref && dentro(x, y, v.contorno))
  })
}

// ── OpenStreetMap ───────────────────────────────────────────────────────────

const CALLE_DE: Record<string, number> = {
  motorway: CLASES_CALLE.autovia,
  trunk: CLASES_CALLE.autovia,
  motorway_link: CLASES_CALLE.carretera,
  trunk_link: CLASES_CALLE.carretera,
  primary: CLASES_CALLE.carretera,
  primary_link: CLASES_CALLE.carretera,
  secondary: CLASES_CALLE.carretera,
  secondary_link: CLASES_CALLE.carretera,
  tertiary: CLASES_CALLE.principal,
  tertiary_link: CLASES_CALLE.principal,
  residential: CLASES_CALLE.calle,
  unclassified: CLASES_CALLE.calle,
  living_street: CLASES_CALLE.calle,
  pedestrian: CLASES_CALLE.peatonal,
  track: CLASES_CALLE.camino,
}
const VIA_DE: Record<string, number> = { subway: CLASES_CALLE.metro, rail: CLASES_CALLE.tren }

function claseDeCalle(t: Record<string, string>): number | null {
  if (t.railway) {
    if (!(t.railway in VIA_DE)) throw new Error(`vía desconocida: ${t.railway}`)
    return t.tunnel === 'yes' ? null : VIA_DE[t.railway]
  }
  if (!t.highway) return null
  if (!(t.highway in CALLE_DE)) throw new Error(`calle desconocida: ${t.highway}`)
  const c = CALLE_DE[t.highway]
  // La privada no se enciende con el gasto en calles. Se dibuja, como camino.
  const privada = t.access === 'private' || t.access === 'no'
  return privada && c >= CLASES_CALLE.calle ? CLASES_CALLE.camino : c
}

/** Con cruces: las clases que llevan aceras y pasos de cebra. */
const conCruces = (c: number) => c >= CLASES_CALLE.carretera && c <= CLASES_CALLE.calle

export function callesDeOsm(elementos: ElementoOsm[]): Calle[] {
  const vias: { clase: number; p: Punto[] }[] = []
  for (const e of elementos) {
    if (!e.geometry) continue
    const clase = claseDeCalle(e.tags ?? {})
    const p = clase === null ? [] : puntosDe(e.geometry)
    if (clase !== null && p.length > 1) vias.push({ clase, p })
  }
  const clave = ([x, y]: Punto) => `${Math.round(x * 10)},${Math.round(y * 10)}`
  const ramales = new Map<string, number>()
  for (const { clase, p } of vias)
    if (conCruces(clase))
      p.forEach((q, i) => {
        const k = clave(q)
        ramales.set(k, (ramales.get(k) ?? 0) + (i > 0 ? 1 : 0) + (i < p.length - 1 ? 1 : 0))
      })
  const esCruce = (clase: number, q: Punto) => conCruces(clase) && (ramales.get(clave(q)) ?? 0) > 2

  const sale: Calle[] = []
  const guarda = (clase: number, tramo: Punto[]) => {
    // Se simplifica entre cruce y cruce, para que ninguno se borre.
    const p: Punto[] = [tramo[0]]
    let desde = 0
    for (let i = 1; i < tramo.length; i++)
      if (i === tramo.length - 1 || esCruce(clase, tramo[i])) {
        p.push(...simplifica(tramo.slice(desde, i + 1), 1.2).slice(1))
        desde = i
      }
    for (let i = 0; i < p.length - 1; i += 30) {
      const q = p.slice(i, i + 31)
      const cruces = q.flatMap((r, k) => (esCruce(clase, r) ? [k] : []))
      sale.push({ clase, contorno: plano(q), cruces })
    }
  }
  for (const { clase, p } of vias) {
    let tramo: Punto[] = []
    for (let i = 1; i < p.length; i++) {
      const t = trozo(p[i - 1], p[i])
      if (t && tramo.length && igual(tramo[tramo.length - 1], t[0])) tramo.push(t[1])
      else {
        if (tramo.length) guarda(clase, tramo)
        tramo = t ? [...t] : []
      }
    }
    if (tramo.length) guarda(clase, tramo)
  }
  return sale
}

const S = CLASES_SUELO
const SUELO_DE: Record<string, number> = {
  farmland: S.cultivo,
  orchard: S.huerta,
  allotments: S.huerta,
  residential: S.residencial,
  industrial: S.industrial,
  retail: S.industrial,
  forest: S.bosque,
  wood: S.bosque,
  scrub: S.matorral,
  grass: S.hierba,
  recreation_ground: S.hierba,
  park: S.parque,
  garden: S.jardin,
  water: S.agua,
  reservoir: S.agua,
  wetland: S.agua,
  quarry: S.cantera,
  cemetery: S.cementerio,
  pitch: S.deporte,
  sports_centre: S.deporte,
  stadium: S.deporte,
}
/** De abajo arriba. */
const ORDEN: number[] = [
  S.residencial,
  S.industrial,
  S.cultivo,
  S.huerta,
  S.matorral,
  S.bosque,
  S.cantera,
  S.hierba,
  S.parque,
  S.jardin,
  S.cementerio,
  S.deporte,
  S.cauceSeco,
  S.agua,
]

/** Une por los extremos las vías que forman un mismo contorno. */
function cose(trozos: Punto[][]): Punto[][] {
  const quedan = trozos.map((t) => [...t])
  const sale: Punto[][] = []
  while (quedan.length) {
    const a = quedan.shift()!
    while (!igual(a[0], a[a.length - 1])) {
      const fin = a[a.length - 1]
      const k = quedan.findIndex((t) => igual(t[0], fin) || igual(t[t.length - 1], fin))
      if (k < 0) break
      const [b] = quedan.splice(k, 1)
      a.push(...(igual(b[0], fin) ? b : b.reverse()).slice(1))
    }
    sale.push(a)
  }
  return sale
}

/** El contorno exterior de un elemento, cosido si viene en varias vías. */
export function contornosDe(e: ElementoOsm): Punto[][] {
  if (e.geometry) return [puntosDe(e.geometry)]
  return cose(
    (e.members ?? []).flatMap((m) =>
      m.role === 'outer' && m.geometry ? [puntosDe(m.geometry)] : [],
    ),
  )
}

export function sueloDeOsm(elementos: ElementoOsm[]): Area[] {
  const sale: Area[] = []
  for (const e of elementos) {
    const t = e.tags ?? {}
    if (t.highway || t.railway || t.waterway || t.amenity || t.tunnel) continue
    const k = t.natural || t.leisure || t.landuse
    if (!k || !(k in SUELO_DE)) continue
    const clase = t.intermittent === 'yes' ? S.cauceSeco : SUELO_DE[k]
    for (const c of contornosDe(e)) {
      const p = anillo(recorta(anillo(c, 0)), 3)
      if (p.length > 2) sale.push({ clase, contorno: plano(p) })
    }
  }
  return sale.sort((a, b) => ORDEN.indexOf(a.clase) - ORDEN.indexOf(b.clase))
}

// ── inundación ──────────────────────────────────────────────────────────────

/** Clase 0, contorno; clase 1, hueco. */
export function inundacionDeGml(gml: string): Area[] {
  const sale: Area[] = []
  for (const [, tipo, dentroDe] of gml.matchAll(/<gml:(exterior|interior)>([\s\S]*?)<\/gml:\1>/g)) {
    const puntos = /<gml:posList[^>]*>([^<]+)</.exec(dentroDe)?.[1]
    if (!puntos) throw new Error('inundación: un anillo sin coordenadas')
    const p = anillo(recorta(anillo(lista(puntos), 0)), 5)
    if (p.length > 2 && superficie(p) > 400)
      sale.push({ clase: tipo === 'interior' ? 1 : 0, contorno: plano(p) })
  }
  return sale
}

/**
 * El horario del metro, del feed GTFS que publica FGV.
 *
 * Un feed no dice «laborable, sábado, domingo»: dice qué servicios circulan CADA FECHA
 * (`calendar.txt` más las altas y bajas de `calendar_dates.txt`). El lector anterior
 * clasificaba cada servicio en uno de esos tres tipos y descartaba el que mezclara. En el
 * feed de diciembre de 2026 el servicio del domingo circula también en los festivos entre
 * semana, así que se quedaba fuera: los domingos, cero trenes en las cuatro estaciones, con
 * el fichero bien formado. Aquí se lee fecha a fecha. Dos fechas con los mismos viajes son
 * el mismo «cuadro»; cada día de la semana usa uno, y las fechas que se apartan (festivos,
 * vísperas) dicen cuál es el suyo.
 *
 * Puro: ni red ni reloj. El que descarga es `scripts/scrape-fgv-gtfs.ts`.
 */

export type DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7 // lunes … domingo
export type Linea = 'L2' | 'L9'

/** Minutos desde el comienzo del día de servicio; 24:10 es 1450. */
export type Paso = [stopId: string, llega: number, sale: number]

export interface Viaje {
  linea: Linea
  /** El destino que escribe FGV. */
  destino: string
  /** Nuestras paradas y la de cada lado. */
  paradas: Paso[]
}

export interface Parada {
  nombre: string
  lat: number
  lon: number
}

export interface Feed {
  /** Primera y última fecha con trenes en nuestras paradas. */
  desde: string
  hasta: string
  cuadros: Record<string, Viaje[]>
  /** El cuadro que más fechas de ese día de la semana usan. Sin entrada: ese día no hay. */
  semana: Partial<Record<DiaSemana, string>>
  /** Sólo las fechas que no usan el de su día. */
  fechas: Record<string, string>
  paradas: Record<string, Parada>
  cuadroDe(fecha: string): string | undefined
}

/** Las estaciones del término municipal, por su clave en el sitio. */
export const PARADAS = {
  'riba-roja-de-turia': { id: '186', line: 'L9', label: 'Riba-roja de Túria' },
  'masia-de-traver': { id: '185', line: 'L9', label: 'Masia de Traver' },
  'valencia-la-vella': { id: '188', line: 'L9', label: 'València la Vella' },
  'el-clot': { id: '48', line: 'L2', label: 'El Clot' },
} as const satisfies Record<string, { id: string; line: Linea; label: string }>

export type Estacion = keyof typeof PARADAS

/** Un día de servicio sin ningún tren. No es «no lo sabemos»: el feed cubre la fecha. */
export const SIN_TRENES = 'ninguno'

const MIAS = new Map<string, Linea>(Object.values(PARADAS).map((p) => [p.id, p.line]))

// ─── Las tablas ─────────────────────────────────────────────────────────────

function campos(linea: string): string[] {
  const out: string[] = []
  let buf = ''
  let entre = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]
    if (entre) {
      if (c !== '"') buf += c
      else if (linea[i + 1] === '"') {
        buf += '"'
        i++
      } else entre = false
    } else if (c === ',') {
      out.push(buf.trim())
      buf = ''
    } else if (c === '"' && buf.trim() === '') entre = true
    else buf += c
  }
  out.push(buf.trim())
  return out
}

/** Las filas de un fichero, con las columnas pedidas; si falta una, no se adivina. */
function tabla<C extends string>(nombre: string, texto: string, columnas: C[]) {
  const lineas = texto
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
  const cabecera = campos(lineas[0] ?? '')
  const indice = columnas.map((c) => {
    const i = cabecera.indexOf(c)
    if (i < 0) throw new Error(`${nombre} no trae la columna ${c}`)
    return [c, i] as const
  })
  return lineas.slice(1).map((l) => {
    const v = campos(l)
    return Object.fromEntries(indice.map(([c, i]) => [c, v[i] ?? ''])) as Record<C, string>
  })
}

/** «25:03:00» son 1503: el tren de la 1:03 que aún pertenece al servicio del día anterior. */
export function minutos(hora: string): number {
  const m = hora.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!m || Number(m[2]) > 59) throw new Error(`no es una hora: «${hora}»`)
  return Number(m[1]) * 60 + Number(m[2])
}

// ─── Las fechas ─────────────────────────────────────────────────────────────

const DIA_MS = 86_400_000

function iso(compacta: string): string {
  if (!/^\d{8}$/.test(compacta)) throw new Error(`no es una fecha: «${compacta}»`)
  return `${compacta.slice(0, 4)}-${compacta.slice(4, 6)}-${compacta.slice(6)}`
}

export function diaDeLaSemana(fecha: string): DiaSemana {
  return (new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7) as DiaSemana
}

function fechasEntre(desde: string, hasta: string): string[] {
  const out: string[] = []
  const fin = Date.parse(`${hasta}T00:00:00Z`)
  for (let t = Date.parse(`${desde}T00:00:00Z`); t <= fin; t += DIA_MS)
    out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

const COLUMNAS_DIA = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

/** Qué servicios circulan cada fecha. */
function serviciosPorFecha(fichero: (n: string) => string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const de = (fecha: string) => {
    let s = out.get(fecha)
    if (!s) out.set(fecha, (s = new Set()))
    return s
  }
  for (const c of tabla('calendar.txt', fichero('calendar.txt'), [
    'service_id',
    ...COLUMNAS_DIA,
    'start_date',
    'end_date',
  ])) {
    if (!COLUMNAS_DIA.some((d) => c[d] === '1')) continue
    for (const f of fechasEntre(iso(c.start_date), iso(c.end_date)))
      if (c[COLUMNAS_DIA[diaDeLaSemana(f) - 1]] === '1') de(f).add(c.service_id)
  }
  for (const e of tabla('calendar_dates.txt', fichero('calendar_dates.txt'), [
    'service_id',
    'date',
    'exception_type',
  ])) {
    if (e.exception_type === '1') de(iso(e.date)).add(e.service_id)
    else if (e.exception_type === '2') de(iso(e.date)).delete(e.service_id)
    else throw new Error(`calendar_dates.txt: exception_type «${e.exception_type}»`)
  }
  return out
}

// ─── El feed ────────────────────────────────────────────────────────────────

/** Los viajes que pasan por nuestras paradas, por servicio, recortados a su tramo. */
function viajesPorServicio(fichero: (n: string) => string): Map<string, Viaje[]> {
  const pasos = new Map<string, { id: string; orden: number; llega: string; sale: string }[]>()
  const nuestros = new Set<string>()
  for (const s of tabla('stop_times.txt', fichero('stop_times.txt'), [
    'trip_id',
    'arrival_time',
    'departure_time',
    'stop_id',
    'stop_sequence',
  ])) {
    if (MIAS.has(s.stop_id)) nuestros.add(s.trip_id)
    const paso = {
      id: s.stop_id,
      orden: Number(s.stop_sequence),
      llega: s.arrival_time,
      sale: s.departure_time,
    }
    const lista = pasos.get(s.trip_id)
    if (lista) lista.push(paso)
    else pasos.set(s.trip_id, [paso])
  }

  const out = new Map<string, Viaje[]>()
  for (const t of tabla('trips.txt', fichero('trips.txt'), [
    'service_id',
    'trip_id',
    'trip_headsign',
  ])) {
    if (!nuestros.has(t.trip_id)) continue
    const lista = pasos.get(t.trip_id)!.sort((a, b) => a.orden - b.orden)
    const mias = lista.flatMap((p, i) => (MIAS.has(p.id) ? [i] : []))
    const viaje: Viaje = {
      linea: MIAS.get(lista[mias[0]].id)!,
      destino: t.trip_headsign,
      paradas: lista
        .slice(Math.max(0, mias[0] - 1), mias[mias.length - 1] + 2)
        .map((p) => [p.id, minutos(p.llega), minutos(p.sale)]),
    }
    const deEse = out.get(t.service_id)
    if (deEse) deEse.push(viaje)
    else out.set(t.service_id, [viaje])
  }
  return out
}

export function leeFeed(fichero: (nombre: string) => string): Feed {
  const viajes = viajesPorServicio(fichero)
  if (!viajes.size) throw new Error('el feed no trae ningún viaje por nuestras paradas')

  const conTrenes = [...serviciosPorFecha(fichero)]
    .map(([fecha, servicios]) => ({
      fecha,
      viajes: [...servicios].flatMap((s) => viajes.get(s) ?? []),
    }))
    .filter((d) => d.viajes.length > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (!conTrenes.length) throw new Error('ningún viaje por nuestras paradas tiene fecha')

  // Dos fechas con los mismos viajes son el mismo cuadro, se llamen como se llamen sus servicios.
  const cuadros: Record<string, Viaje[]> = {}
  const idPorHuella = new Map<string, string>()
  const usado = new Map<string, string>()
  for (const d of conTrenes) {
    const orden = d.viajes
      .map((v) => ({ v, clave: JSON.stringify([v.paradas[0][2], v.linea, v.destino, v.paradas]) }))
      .sort((a, b) => a.v.paradas[0][2] - b.v.paradas[0][2] || a.clave.localeCompare(b.clave))
    const huella = orden.map((o) => o.clave).join('|')
    let id = idPorHuella.get(huella)
    if (!id) {
      id = `c${idPorHuella.size + 1}`
      idPorHuella.set(huella, id)
      cuadros[id] = orden.map((o) => o.v)
    }
    usado.set(d.fecha, id)
  }

  const semana: Feed['semana'] = {}
  for (const dia of [1, 2, 3, 4, 5, 6, 7] as DiaSemana[]) {
    const cuenta = new Map<string, number>()
    for (const [f, id] of usado)
      if (diaDeLaSemana(f) === dia) cuenta.set(id, (cuenta.get(id) ?? 0) + 1)
    const [mas] = [...cuenta].sort((a, b) => b[1] - a[1])
    if (mas) semana[dia] = mas[0]
  }

  const desde = conTrenes[0].fecha
  const hasta = conTrenes[conTrenes.length - 1].fecha
  const fechas: Record<string, string> = {}
  for (const f of fechasEntre(desde, hasta)) {
    const suyo = semana[diaDeLaSemana(f)]
    if (!suyo) continue
    const id = usado.get(f) ?? SIN_TRENES
    if (id === SIN_TRENES) cuadros[SIN_TRENES] = []
    if (id !== suyo) fechas[f] = id
  }

  const usadas = new Set(
    [...viajes.values()].flat().flatMap((v) => v.paradas.map(([stopId]) => stopId)),
  )
  const paradas: Record<string, Parada> = {}
  for (const s of tabla('stops.txt', fichero('stops.txt'), [
    'stop_id',
    'stop_name',
    'stop_lat',
    'stop_lon',
  ]))
    if (usadas.has(s.stop_id))
      paradas[s.stop_id] = {
        nombre: s.stop_name,
        lat: Number(Number(s.stop_lat).toFixed(5)),
        lon: Number(Number(s.stop_lon).toFixed(5)),
      }
  for (const id of usadas) if (!paradas[id]) throw new Error(`stops.txt no trae la parada ${id}`)

  return {
    desde,
    hasta,
    cuadros,
    semana,
    fechas,
    paradas,
    cuadroDe: (fecha) => fechas[fecha] ?? semana[diaDeLaSemana(fecha)],
  }
}

// ─── Lo que se publica ──────────────────────────────────────────────────────

export type Sentido = 'ida' | 'vuelta'

/**
 * Hacia dónde va un tren que SALE de una parada, por la parada siguiente: «ida» es hacia
 * València. No sale del texto del destino, que FGV cambia cuando hay obras; el lector anterior
 * lo adivinaba y llamaba «Torrent Avinguda» a los trenes de la L2 que acaban en València Sud.
 */
const SIGUIENTE: Record<string, Record<string, Sentido>> = {
  '186': { '185': 'ida' },
  '185': { '188': 'ida', '186': 'vuelta' },
  '188': { '184': 'ida', '185': 'vuelta' },
  '48': { '65': 'ida', '49': 'vuelta' },
}

export interface Direccion {
  sentido: Sentido
  heading: string
  /** Por cuadro, los minutos de salida, en orden. */
  departures: Record<string, number[]>
}

export interface EstacionPublicada {
  id: string
  label: string
  line: Linea
  lines: Record<string, { directions: Direccion[] }>
}

export interface HorarioPublicado {
  semana: Record<DiaSemana, string>
  fechas: Record<string, string>
  stops: Record<Estacion, EstacionPublicada>
}

function semanaEntera(feed: Feed): Record<DiaSemana, string> {
  for (const d of [1, 2, 3, 4, 5, 6, 7] as DiaSemana[])
    if (!feed.semana[d]) throw new Error(`el feed no trae trenes para el día ${d} de la semana`)
  return feed.semana as Record<DiaSemana, string>
}

export function horarioDeEstaciones(feed: Feed): HorarioPublicado {
  const semana = semanaEntera(feed)
  const stops = {} as HorarioPublicado['stops']
  for (const [slug, p] of Object.entries(PARADAS) as [Estacion, (typeof PARADAS)[Estacion]][]) {
    const directions = new Map<string, Direccion>()
    for (const [cuadro, viajes] of Object.entries(feed.cuadros))
      for (const v of viajes) {
        const i = v.paradas.findIndex(([id]) => id === p.id)
        const sigue = v.paradas[i + 1]
        if (i < 0 || !sigue) continue // no pasa, o acaba aquí
        const sentido = SIGUIENTE[p.id]?.[sigue[0]]
        if (!sentido)
          throw new Error(`tras ${p.label} viene la parada ${sigue[0]}, que no conocemos`)
        // En la L9 se dice «València» o «Riba-roja»: es lo que buscan la portada y el globo.
        const heading = p.line === 'L9' ? (sentido === 'ida' ? 'València' : 'Riba-roja') : v.destino
        const clave = `${sentido}·${heading}`
        let d = directions.get(clave)
        if (!d) directions.set(clave, (d = { sentido, heading, departures: {} }))
        ;(d.departures[cuadro] ??= []).push(v.paradas[i][2])
      }
    if (!directions.size) throw new Error(`${p.label} se queda sin salidas`)
    const lista = [...directions.values()].sort((a, b) => a.heading.localeCompare(b.heading, 'es'))
    for (const d of lista)
      for (const [c, m] of Object.entries(d.departures))
        d.departures[c] = [...new Set(m)].sort((a, b) => a - b)
    stops[slug] = { ...p, lines: { [p.line]: { directions: lista } } }
  }
  return { semana, fechas: feed.fechas, stops }
}

export interface SemanaDeMetro {
  desde: string
  hasta: string
  paradas: Record<string, Parada>
  semana: Record<DiaSemana, string>
  /** Las fechas que se apartan de su día: «Ahora» necesita el tren de hoy, no el de un viernes. */
  fechas: Record<string, string>
  cuadros: Record<string, Viaje[]>
}

/** Los viajes de una semana normal, para dibujarlos, y los de las fechas que se apartan. */
export function diaDeMetro(feed: Feed): SemanaDeMetro {
  const semana = semanaEntera(feed)
  return {
    desde: feed.desde,
    hasta: feed.hasta,
    paradas: feed.paradas,
    semana,
    fechas: feed.fechas,
    cuadros: Object.fromEntries(
      [...new Set([...Object.values(semana), ...Object.values(feed.fechas)])].map((id) => [
        id,
        feed.cuadros[id],
      ]),
    ),
  }
}

import { salidas, vispera, type DiaSemana, type Paso } from './dia'
import { caducada, type Autobus, type Horarios } from './horarios'

/** Lo que se usa de `metro-dia.json`. */
export interface MetroDia {
  desde: string
  hasta: string
  paradas: Record<string, { nombre: string; lat: number; lon: number }>
  semana: Record<string, string>
  /** Las fechas que no usan el cuadro de su día de la semana. */
  fechas?: Record<string, string>
  cuadros: Record<string, { linea: string; destino: string; paradas: Paso[] }[]>
}
export interface Servicio {
  clave: string
  linea: string
  a: string
  /** De qué parada son las horas que se anuncian. */
  parada: string
  desde: string
  dibujada: boolean
  notas: string[]
  viajes: (d: DiaSemana) => Paso[][]
}

/** Las dos estaciones que usa el casco: la de la línea 9 y la de la 2, a la que lleva el autobús. */
const DEL_METRO = ['186', '48']
/** Dónde se espera cada autobús: la parada de Riba-roja, no la cabecera de otro pueblo. */
const ESPERA: Record<string, string> = {
  'CONectametro|Estació Metro': 'mas',
  "CONectametro|Mas d'Escoto": 'met',
  'CONectametro urbanizaciones|Metro Clot, línea 2': 'met',
  "CONectametro urbanizaciones|Pou d'Escoto": 'clot',
  'arRIBAbús|Polígonos': 'met',
  'arRIBAbús|Metro, línea 9': 'plv',
  'Metrobús 134A|Vilamarxant': 'mrr',
  'Metrobús 134A|Riba-roja de Túria': 'v117',
  'Metrobús 134N|València': 'v117',
}

const delCuadro = (m: MetroDia, d: DiaSemana) => m.cuadros[m.semana[d]] ?? []

/** Los viajes de metro que salen de una estación, por línea y destino. */
export function metroDesde(m: MetroDia, estacion: string): Servicio[] {
  const sale = new Map<string, Servicio>()
  for (const d of [1, 2, 3, 4, 5, 6, 7] as DiaSemana[])
    for (const { linea, destino, paradas } of delCuadro(m, d)) {
      const clave = `${linea}|${destino}|${estacion}`
      if (sale.has(clave) || !paradas.slice(0, -1).some(([id]) => id === estacion)) continue
      sale.set(clave, {
        clave,
        linea,
        a: destino,
        parada: estacion,
        desde: m.paradas[estacion].nombre,
        dibujada: linea === 'L9',
        notas: [],
        viajes: (q) =>
          delCuadro(m, q)
            .filter((v) => v.linea === linea && v.destino === destino)
            .map((v) => v.paradas),
      })
    }
  return [...sale.values()]
}

export function autobusesDe(h: Horarios): Servicio[] {
  const grupos = new Map<string, Autobus[]>()
  for (const b of h.autobuses) {
    const k = `${b.linea}|${b.a}`
    grupos.set(k, [...(grupos.get(k) ?? []), b])
  }
  return [...grupos].map(([clave, L]) => {
    const parada = ESPERA[clave] ?? L[0].viajes[0][0][0]
    return {
      clave,
      linea: L[0].linea,
      a: L[0].a,
      parada,
      desde: h.paradas[parada],
      dibujada: L[0].via !== null,
      notas: [...new Set(L.flatMap((b) => b.notas))],
      viajes: (d) => L.filter((b) => b.dias.includes(d)).flatMap((b) => b.viajes),
    }
  })
}

export const serviciosDe = (metro: MetroDia | null, h: Horarios | null): Servicio[] => [
  ...(metro ? DEL_METRO.flatMap((e) => metroDesde(metro, e)) : []),
  ...(h ? autobusesDe(h) : []),
]

/** Las que quedan ese día desde esa hora. También las de anoche que pasan de las doce. */
export const quedan = (s: Servicio, d: DiaSemana, min: number) =>
  salidas(s.viajes(d), s.viajes(vispera(d)), s.parada, min)

/** Los horarios sin lo que ha pasado de su último día, y lo que se ha quitado. */
export function vigentes(h: Horarios, hoy: string) {
  const vale = (f: { hasta: string | null }) => !caducada(f, hoy)
  const fuera = new Map<string, string>()
  for (const [nombre, f] of [
    ...h.autobuses.map((b) => [b.linea, b] as const),
    ...h.centros.map((c) => [c.nombre, c] as const),
  ])
    if (!vale(f)) fuera.set(nombre, f.hasta!)
  return {
    horarios: {
      ...h,
      autobuses: h.autobuses.filter(vale),
      zonas: h.zonas.filter(vale),
      centros: h.centros.filter(vale),
    } as Horarios,
    caducados: [...fuera].map(([nombre, hasta]) => ({ nombre, hasta })),
  }
}

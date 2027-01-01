/**
 * Los horarios de «Un día en Riba-roja»: lo que dicen los carteles y las webs oficiales,
 * copiado a mano en `scripts/lib/ciudad/horarios.ts`, y los recorridos, que son de
 * OpenStreetMap y van en su propio fichero por su licencia.
 */
import type { DiaSemana, Paso, Tramo } from './dia'

export interface Fuente {
  nombre: string
  url: string
  /** El día en que se abrió para copiarla. */
  comprobado: string
  /** El documento no dice de cuándo es. */
  sinFecha: boolean
  /** Las frases que tienen que seguir en la página, o la huella del fichero. */
  prueba: { literal: string[] } | { sha256: string }
}
interface Fila {
  /** Último día en que rige, si la fuente lo dice. */
  hasta: string | null
  fuente: number
}
export interface Autobus extends Fila {
  linea: string
  /** Cuál de los recorridos de `recorridos.json` sigue, o null: se lista y no se dibuja. */
  via: string | null
  de: string
  a: string
  dias: DiaSemana[]
  /** Claves de i18n. */
  notas: string[]
  viajes: Paso[][]
}
export const TAREAS = ['limpieza', 'poda', 'enseres'] as const
export type Tarea = (typeof TAREAS)[number]
export interface Zona extends Fila {
  tarea: Tarea
  dia: DiaSemana
  areas: string[]
  /** Nombres del cartel sin un sitio seguro en el mapa: se dicen y no se dibujan. */
  sinPunto: string[]
  /** El teléfono al que hay que llamar antes. */
  avisoPrevio: string | null
}
export interface Centro extends Fila {
  id: string
  servicio: string
  nombre: string
  tramos: Tramo[]
  /** El horario de siempre, cuando `tramos` lleva el de un día señalado. No está en el fichero. */
  normal?: Tramo[]
  siempre: 'urgencias' | 'operativa' | null
  /** Clave de i18n. */
  nota: string | null
  /** Lo que dice otra página oficial que no coincide. */
  otra: { tramos: Tramo[]; fuente: number } | null
  /** El municipio, si no es Riba-roja. */
  fuera: string | null
  /** Cuándo entra y sale el alumnado. Null: no se ha encontrado o no es un colegio. */
  entradas: Tramo[] | null
  enMapa: boolean
}
export interface Horarios {
  comprobado: string
  paradas: Record<string, string>
  autobuses: Autobus[]
  zonas: Zona[]
  /** Los dos documentos que dicen a qué hora de la víspera se sacan la poda y los muebles. */
  vispera: number[]
  centros: Centro[]
  noEncontrado: { familia: string; clave: string }[]
  enlaces: { familia: string; clave: string; fuente: number }[]
  fuentes: Fuente[]
}
/** Metros desde `ORIGEN`, con el norte arriba. */
export type Sitio = [x: number, y: number]
export interface Recorridos {
  /** El día de los datos de OpenStreetMap. */
  fecha: string
  vias: Record<string, Sitio[]>
  paradas: Record<string, Sitio>
  areas: Record<string, { nombre: string; p: Sitio[] }>
  /** Barrios que ningún cartel nombra: están para que sus calles no se las quede otro. */
  vecinas: Sitio[]
  centros: Record<string, Sitio>
}

/** `hoy` es «AAAA-MM-DD» en Madrid. */
export const caducada = (fila: { hasta: string | null }, hoy: string) =>
  fila.hasta !== null && hoy > fila.hasta

function exige(vale: unknown, que: string): asserts vale {
  if (!vale) throw new Error(`horarios: ${que}`)
}
const esDia = (d: unknown) => Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 7
const tramosBien = (T: Tramo[]) =>
  T.every(([d, a, b]) => d.length > 0 && d.every(esDia) && a >= 0 && a < b && b <= 1800)

/** Un fichero que no cuadra no llega a la página: se dice que no se ha podido leer. */
export function lee(json: unknown): Horarios {
  const h = json as Horarios
  exige(h && Array.isArray(h.fuentes) && h.fuentes.length, 'sin fuentes')
  h.fuentes.forEach((f) => {
    exige(f.nombre && /^https:\/\//.test(f.url), `fuente sin nombre o dirección: ${f.nombre}`)
    exige(/^\d{4}-\d\d-\d\d$/.test(f.comprobado), `fuente sin fecha: ${f.nombre}`)
  })
  const conFuente = (n: number) => exige(h.fuentes[n], `apunta a la fuente ${n}, que no está`)
  exige(h.autobuses?.length && h.zonas?.length && h.centros?.length, 'falta una familia entera')
  for (const b of h.autobuses) {
    conFuente(b.fuente)
    exige(b.dias.length && b.dias.every(esDia) && b.viajes.length, `${b.linea} sin días o viajes`)
    for (const v of b.viajes) {
      exige(v.length > 1, `${b.linea}: un viaje de una sola parada`)
      v.forEach(([id, llega, sale], i) => {
        exige(h.paradas[id], `${b.linea}: parada sin nombre, ${id}`)
        exige(llega <= sale && (!i || v[i - 1][2] <= llega), `${b.linea}: la hora va hacia atrás`)
      })
    }
  }
  for (const z of h.zonas) {
    conFuente(z.fuente)
    exige(TAREAS.includes(z.tarea) && esDia(z.dia), `zona rara: ${z.tarea} ${z.dia}`)
    exige(z.areas.length + z.sinPunto.length, `${z.tarea} sin ningún nombre el día ${z.dia}`)
    exige(z.tarea === 'limpieza' || z.avisoPrevio, `${z.tarea} sin el teléfono de aviso`)
  }
  for (const c of h.centros) {
    conFuente(c.fuente)
    if (c.otra) conFuente(c.otra.fuente)
    exige(c.siempre || c.tramos.length, `${c.id} sin horas`)
    exige(tramosBien(c.tramos) && tramosBien(c.entradas ?? []), `${c.id}: horas imposibles`)
  }
  h.enlaces.forEach((e) => conFuente(e.fuente))
  h.vispera.forEach(conFuente)
  return h
}

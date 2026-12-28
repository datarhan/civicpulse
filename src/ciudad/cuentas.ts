/**
 * Lo que la ciudad gemela enseña de un año. Sólo elige y suma lo publicado en
 * `ejecucion-programas.json`: no compara un año con otro ni rellena un hueco.
 */
import { type EjecucionProgramasPublicada, enCentimos } from '../scraper/ejecucion-programas'

export interface Tramo {
  desde: number
  hasta: number
}
export interface Partida {
  codigo: string
  nombre: string
  importe: number
}
export interface VistaServicio {
  id: string
  nombre: string
  /** `null`: ese año no hay ninguna fila suya. No es cero. */
  importe: number | null
  /** De lo gastado ese año en los 15 servicios, de 0 a 1. */
  parte: number | null
  grupos: Partida[]
  /** Los cambios de anotación de este servicio dentro del tramo. */
  avisos: string[]
}
export interface VistaAnio {
  anio: number
  provisional: boolean
  poblacion: number
  entro: number
  /** El capítulo 9 de ingresos. Va dentro de `entro`. */
  prestamos: number
  salio: number
  tramo: Tramo
  /** Qué cambió al empezar el tramo. */
  avisoTramo: string | null
  servicios: VistaServicio[]
  fuera: Partida[]
  remanente: { clave: string; nombre: string; importe: number | null }[]
  /** Sólo el año en que al remanente le falta una línea. */
  notaRemanente: string | null
}

const euros = (centimos: number) => centimos / 100
const suma = (l: { importe: number }[]) => euros(l.reduce((s, x) => s + enCentimos(x.importe), 0))

/** Los años entre dos cambios que afectan a todos los servicios. */
export function tramos(d: EjecucionProgramasPublicada): Tramo[] {
  const anios = d.ejercicios.map((e) => e.anio)
  const cortes = d.costuras.filter((c) => c.servicio === 'todos').map((c) => c.anio)
  const empiezan = [...new Set([Math.min(...anios), ...cortes])].sort((a, b) => a - b)
  return empiezan.map((desde, i) => ({
    desde,
    hasta: (empiezan[i + 1] ?? Math.max(...anios) + 1) - 1,
  }))
}

export function vistaDelAnio(d: EjecucionProgramasPublicada, anio: number): VistaAnio {
  const e = d.ejercicios.find((x) => x.anio === anio)
  if (!e) throw new Error(`no hay cuentas de ${anio}`)
  const tramo = tramos(d).find((t) => anio >= t.desde && anio <= t.hasta)!

  const partidas = e.gastos.programas.map((p): Partida => {
    const centimos = Object.values(p.porCapitulo).reduce((s, v) => s + enCentimos(v ?? 0), 0)
    return { codigo: p.codigo, nombre: p.nombre, importe: euros(centimos) }
  })
  const lista = d.servicios.lista.map((s) => {
    const grupos = partidas.filter((p) => s.grupos.includes(p.codigo))
    return {
      id: s.id,
      nombre: s.nombre,
      importe: grupos.length ? suma(grupos) : null,
      grupos,
      avisos: d.costuras
        .filter((c) => c.servicio === s.id && c.anio >= tramo.desde && c.anio <= tramo.hasta)
        .map((c) => c.nota),
    }
  })
  const enServicios = lista.reduce((s, x) => s + (x.importe ?? 0), 0)
  const deServicios = new Set(d.servicios.lista.flatMap((s) => s.grupos))

  const remanente = Object.entries(d.nombresRemanente).map(([clave, nombre]) => ({
    clave,
    nombre,
    importe: e.remanente[clave as keyof typeof e.remanente],
  }))
  return {
    anio,
    provisional: e.estado === 'avance',
    poblacion: e.poblacion,
    entro: e.ingresos.total,
    prestamos: suma(e.ingresos.capitulos.filter((c) => c.codigo === '9')),
    salio: e.gastos.total,
    tramo,
    avisoTramo:
      d.costuras.find((c) => c.servicio === 'todos' && c.anio === tramo.desde)?.nota ?? null,
    servicios: lista.map((s) => ({
      ...s,
      parte: s.importe === null ? null : s.importe / enServicios,
    })),
    fuera: partidas.filter((p) => !deServicios.has(p.codigo)),
    remanente,
    notaRemanente: remanente.some((r) => r.importe === null) ? d.notaRemanente : null,
  }
}

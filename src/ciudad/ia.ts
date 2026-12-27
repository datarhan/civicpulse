/**
 * Lo que la página dice de la ciudad con IA, a partir del fichero publicado. No vuelve a
 * juzgar nada: los veredictos vienen hechos, y aquí sólo se decide con qué reserva se dicen.
 */
import { ejerciciosDe } from '../scraper/reparto'
import type { EjecucionProgramasPublicada } from '../scraper/ejecucion-programas'
import type { CiudadIA, ModeloIA } from '../scraper/reparto-publica'
import { SERVICIOS, type ServicioId } from '../scraper/servicios-municipales'

/**
 * `periodo`: con 2015–2020 no sale lo mismo. `fallos`: sin las pasadas con fallos, tampoco.
 * `sinLimpias`: todas tuvieron alguno, y eso no se ha podido mirar.
 */
export type Reserva = 'periodo' | 'fallos' | 'sinLimpias'
interface ConReservas {
  id: ServicioId
  reservas: Reserva[]
}
export interface Titular {
  /** Las pasadas salen casi iguales entre sí: no se prueba nada. */
  iguales: boolean
  mas: ConReservas[]
  menos: ConReservas[]
  sinDireccion: number
  sinProbar: number
  /** No pasan la prueba, pero todas sus pasadas van al mismo lado: lo que falla es cuánto se mueven. */
  unanimes: number
  /** A menos de una décima de punto de donde acaba el azar: con otra tirada podría salir otra cosa. */
  alBorde: ServicioId[]
}
const AL_BORDE = 0.001

export function titular(m: ModeloIA): Titular {
  const v = SERVICIOS.map(({ id }) => ({ id, ...m.veredictos[id] }))
  const de = (d: 'mas' | 'menos') =>
    v
      .filter((x) => x.direccion === d)
      .map(({ id, hasta2020, limpias, mediana }) => ({
        id,
        reservas: [
          ...(hasta2020.direccion === d ? [] : ['periodo' as const]),
          ...(limpias.mediana === null
            ? ['sinLimpias' as const]
            : Math.sign(limpias.mediana) === Math.sign(mediana)
              ? []
              : ['fallos' as const]),
        ],
      }))
  return {
    iguales: v.every((x) => x.causa === 'iguales'),
    mas: de('mas'),
    menos: de('menos'),
    sinDireccion: v.filter((x) => x.direccion === 'sin-direccion').length,
    sinProbar: v.filter((x) => x.direccion === 'no-se-prueba').length,
    unanimes: v.filter((x) => x.causa === 'azar' && x.mismoSigno === m.pasadas).length,
    alBorde: v
      .filter(
        (x) =>
          (x.causa === 'azar' || x.causa === 'cumple') &&
          Math.abs(x.mediana - (x.mediana > 0 ? x.azar.alto : x.azar.bajo)) < AL_BORDE,
      )
      .map((x) => x.id),
  }
}

/** Un punto es 1 € de cada 100 de los que se reparten. */
export function puntos(parte: number): string {
  const n = Math.round(parte * 1000)
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${deCada100(Math.abs(parte))}`
}
/** Lo mismo sin signo. */
export const deCada100 = (parte: number): string =>
  (Math.round(parte * 1000) / 10).toLocaleString('es-ES', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })

/** Lo que gastó cada servicio en compras, contratos y ayudas según las cuentas de hoy. */
export const decidiblesDe = (cuentas: EjecucionProgramasPublicada) =>
  new Map(ejerciciosDe(cuentas).map((e) => [e.anio, e.reparto]))

/** Los años en que las cuentas de hoy ya no son las que se repartieron. */
export const movidas = (
  c: CiudadIA,
  m: ModeloIA,
  hoy: ReturnType<typeof decidiblesDe>,
): number[] => [
  ...(SERVICIOS.some(({ id }) => c.partida[id] !== hoy.get(2014)?.[id]) ? [2014] : []),
  ...m.ejercicios
    .filter((e) => SERVICIOS.some(({ id }) => e.servicios[id]?.real !== hoy.get(e.anio)?.[id]))
    .map((e) => e.anio),
]

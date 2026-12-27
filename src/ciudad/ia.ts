/**
 * Lo que la página dice de la ciudad con IA, a partir del fichero publicado. No vuelve a
 * juzgar nada: los veredictos vienen hechos, y aquí sólo se decide con qué reserva se dicen.
 */
import { ejerciciosDe } from '../scraper/reparto'
import type { EjecucionProgramasPublicada } from '../scraper/ejecucion-programas'
import type { ModeloIA } from '../scraper/reparto-publica'
import { SERVICIOS, type ServicioId } from '../scraper/servicios-municipales'

/** `periodo`: con 2015–2020 no sale lo mismo. `fallos`: sin las pasadas con fallos, tampoco. */
export type Reserva = 'periodo' | 'fallos'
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
}

export function titular(m: ModeloIA): Titular {
  const v = SERVICIOS.map(({ id }) => ({ id, ...m.veredictos[id] }))
  const de = (d: 'mas' | 'menos') =>
    v
      .filter((x) => x.direccion === d)
      .map(({ id, hasta2020, limpias, mediana }) => ({
        id,
        reservas: [
          ...(hasta2020.direccion === d ? [] : ['periodo' as const]),
          ...(Math.sign(limpias.mediana ?? 0) === Math.sign(mediana) ? [] : ['fallos' as const]),
        ],
      }))
  return {
    iguales: v.every((x) => x.causa === 'iguales'),
    mas: de('mas'),
    menos: de('menos'),
    sinDireccion: v.filter((x) => x.direccion === 'sin-direccion').length,
    sinProbar: v.filter((x) => x.direccion === 'no-se-prueba').length,
  }
}

/** Un punto es 1 € de cada 100 de los que se reparten. */
export function puntos(parte: number): string {
  const n = Math.round(parte * 1000) / 10
  const cifra = Math.abs(n).toLocaleString('es-ES', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${cifra}`
}

/** Lo que gastó cada servicio en compras, contratos y ayudas según las cuentas de hoy. */
export const decidiblesDe = (cuentas: EjecucionProgramasPublicada) =>
  new Map(ejerciciosDe(cuentas).map((e) => [e.anio, e.reparto]))

/** Los años en que las cuentas de hoy ya no son las que se repartieron. */
export const movidas = (m: ModeloIA, hoy: ReturnType<typeof decidiblesDe>): number[] =>
  m.ejercicios
    .filter((e) => SERVICIOS.some(({ id }) => e.servicios[id]?.real !== hoy.get(e.anio)?.[id]))
    .map((e) => e.anio)

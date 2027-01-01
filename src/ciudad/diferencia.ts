/**
 * Qué hizo distinto el modelo, servicio a servicio: lo que enseñan las torres y el panel de la
 * ciudad con IA. En céntimos.
 *
 * Aquí hay dos comparaciones y no se pueden mezclar. Una es con el Ayuntamiento (`real` y
 * `central`). La otra es con el punto de partida del modelo (`partida`, `sube`, `baja`), que
 * sale del reparto de 2014. Un servicio puede tener más que con el Ayuntamiento aunque el modelo
 * lo haya bajado todos los años.
 */
import type { CiudadIA, ModeloIA } from '../scraper/reparto-publica'
import { SERVICIOS, type ServicioId } from '../scraper/servicios-municipales'
import { puntoDePartida } from './ia'

export type Alcance = { anio: number } | 'todos'
export interface Par {
  id: ServicioId
  real: number
  central: number
  /** La pasada que menos le da y la que más. */
  bajo: number
  alto: number
  /** Desde dónde decidió el modelo ese año. `null` sumando años, y en un servicio que entra. */
  partida: number | null
  /** En cuántos años lo subió y en cuántos lo bajó. Menos de un euro es redondeo. */
  sube: number
  baja: number
  /** En cuántos años decidió: el año en que un servicio entra no cuenta. */
  anios: number
}

/** Lo que vale un bloque de una torre, en euros. No cambia de un año a otro. */
export const BLOQUE = { anio: 100_000, todos: 1_000_000 }
const EURO = 100

const ejercicios = (m: ModeloIA, a: Alcance) =>
  a === 'todos' ? m.ejercicios : m.ejercicios.filter((e) => e.anio === a.anio)

export function pares(ia: CiudadIA, m: ModeloIA, alcance: Alcance): Par[] {
  const E = ejercicios(m, alcance)
  const partidas = E.map((e) => puntoDePartida(ia, m, e.anio))
  return SERVICIOS.flatMap(({ id }): Par[] => {
    const celdas = E.flatMap((e) => e.servicios[id] ?? [])
    if (!celdas.length) return []
    const suma = (k: 'real' | 'central') => celdas.reduce((n, c) => n + c[k], 0)
    const pasos = E.flatMap((e, i) => {
      const [c, p] = [e.servicios[id], partidas[i][id]]
      return c && p !== undefined ? [c.central - p] : []
    })
    const { bajo, alto } = alcance === 'todos' ? m.totales[id] : celdas[0]
    return [
      {
        id,
        real: suma('real'),
        central: suma('central'),
        bajo,
        alto,
        partida: alcance === 'todos' ? null : (partidas[0][id] ?? null),
        sube: pasos.filter((d) => d >= EURO).length,
        baja: pasos.filter((d) => d <= -EURO).length,
        anios: pasos.length,
      },
    ]
  })
}

/** Cuánto dinero está en otro servicio. Año a año: restar los totales taparía unos con otros. */
export const movido = (m: ModeloIA, alcance: Alcance): number =>
  ejercicios(m, alcance)
    .flatMap((e) => Object.values(e.servicios))
    .reduce((n, c) => n + Math.max(0, c.central - c.real), 0)

export const repartido = (m: ModeloIA, alcance: Alcance): number =>
  ejercicios(m, alcance)
    .flatMap((e) => Object.values(e.servicios))
    .reduce((n, c) => n + c.central, 0)

/** El importe tal como se escribe. Restar dos de éstos da la resta que hace quien los lee. */
export const enEuros = (centimos: number): number => Math.round(centimos / EURO)

/** Cuánto cambió el modelo de servicio en un año, desde su punto de partida. */
export const movioElModelo = (v: Par[]): number =>
  v.reduce((n, p) => n + (p.sube ? p.central - (p.partida ?? p.central) : 0), 0)

/**
 * En cuánto diferirían ese año los dos repartos si el modelo hubiera repetido el suyo. Un
 * servicio que entra ese año lleva el importe del Ayuntamiento: no difiere.
 */
export const siRepitiera = (v: Par[]): number =>
  v.reduce((n, p) => n + Math.max(0, (p.partida ?? p.real) - p.real), 0)

export interface Anterior {
  centimos: number
  /** El modelo; las cuentas de 2014, antes de que decidiera nada; o el año en que entró. */
  de: 'modelo' | '2014' | 'entra'
}
/** Lo que tuvo ese servicio el año anterior en la ciudad del modelo. */
export function anterior(c: CiudadIA, m: ModeloIA, id: ServicioId, anio: number): Anterior | null {
  if (anio === 2015) {
    const centimos = c.partida[id]
    return centimos === undefined ? null : { centimos, de: '2014' }
  }
  const celda = m.ejercicios.find((e) => e.anio === anio - 1)?.servicios[id]
  return celda ? { centimos: celda.central, de: celda.entra ? 'entra' : 'modelo' } : null
}

/** Los bloques de la torre más alta de cada servicio, en cualquier año y sumándolos. */
export function techos(m: ModeloIA): Record<string, number> {
  const alto = (E: ModeloIA['ejercicios'], id: ServicioId, k: 'real' | 'central') =>
    E.reduce((n, e) => n + (e.servicios[id]?.[k] ?? 0), 0) / EURO
  return Object.fromEntries(
    SERVICIOS.map(({ id }) => [
      id,
      Math.max(
        ...(['real', 'central'] as const).flatMap((k) => [
          alto(m.ejercicios, id, k) / BLOQUE.todos,
          ...m.ejercicios.map((e) => alto([e], id, k) / BLOQUE.anio),
        ]),
      ),
    ]),
  )
}

/** Frente al Ayuntamiento. */
export const sentido = (p: Par): 'mas' | 'menos' | 'igual' =>
  Math.abs(p.central - p.real) < EURO / 2 ? 'igual' : p.central > p.real ? 'mas' : 'menos'

/** Si en alguna de las otras pasadas el Ayuntamiento queda al otro lado. */
export const depende = (p: Par): boolean =>
  (sentido(p) === 'mas' && p.bajo < p.real) || (sentido(p) === 'menos' && p.alto > p.real)

/** El caso más claro de que las dos comparaciones no dicen lo mismo, o `null` si no lo hay. */
export const contraste = (v: Par[]): Par | null =>
  v
    .filter(
      (p) =>
        (sentido(p) === 'mas' && p.baja > p.sube) || (sentido(p) === 'menos' && p.sube > p.baja),
    )
    .sort((a, b) => Math.abs(b.central - b.real) - Math.abs(a.central - a.real))[0] ?? null

/**
 * La regla con la que se reparte cada año el dinero de la ciudad gemela.
 *
 * De 2015 a 2025 se reparte lo mismo que gastó el Ayuntamiento ese año en compras y
 * transferencias (capítulos 2 y 4) de los quince servicios, ni un céntimo más. Cada
 * reparto parte del SUYO del año anterior, nunca de lo que hizo el Ayuntamiento.
 *
 * Los límites (15 %, medio punto y 70 %) son nuestros: no los pone ninguna ley.
 *
 * El suelo es el 70 % de lo que el servicio tendría por inercia ese año, y no el 70 % de
 * su cuota de 2014: cuando entra un servicio nuevo las cuotas de los demás encogen, y con
 * la cuota de 2014 uno que estuviera en su suelo lo incumpliría al año siguiente sin que
 * nadie lo hubiera movido. Así la base cumple siempre las reglas y todos los años tienen
 * al menos un reparto válido: el de no tocar nada.
 *
 * Todo va en céntimos enteros. Los que sobran al redondear van a los restos mayores, y
 * los empates al orden de `SERVICIOS`: repetir una pasada da lo mismo en cualquier máquina.
 */
import { enCentimos, type EjecucionProgramasPublicada } from './ejecucion-programas'
import { porServicio, SERVICIOS, type ServicioId } from './servicios-municipales'

/** Céntimos enteros por servicio. Un servicio que no está no tiene importe: no es un cero. */
export type Reparto = Partial<Record<ServicioId, number>>

export interface Limites {
  /** Cuánto se mueve un servicio como mucho, sobre su base. */
  paso: number
  /** El mismo límite sobre toda la bolsa, si da más: deja crecer a uno muy pequeño. */
  pasoMinimo: number
  /** Parte de lo que tendría por inercia de la que no baja uno con partes obligatorias. */
  suelo: number
}
export const LIMITES: Limites = { paso: 0.15, pasoMinimo: 0.005, suelo: 0.7 }
/** Los mismos límites con los dos pasos multiplicados; el suelo no cambia. */
export const conPaso = (f: number): Limites => ({
  ...LIMITES,
  paso: LIMITES.paso * f,
  pasoMinimo: LIMITES.pasoMinimo * f,
})

/** Descuadre que se absorbe, sobre la bolsa del año. */
export const TOLERANCIA = 0.001

export interface Ejercicio {
  anio: number
  poblacion: number
  /** Lo que se reparte ese año, en céntimos. */
  bolsa: number
  /** Cómo lo repartió el Ayuntamiento. */
  reparto: Reparto
}

export interface Turno {
  anio: number
  poblacion: number
  bolsa: number
  /** La bolsa menos lo que entra este año. */
  repartible: number
  /** Servicios que aparecen este año: llevan su importe real y no se deciden aún. */
  entra: Reparto
  base: Reparto
  minimo: Reparto
  maximo: Reparto
  inercia: Reparto
}

export type Tope = 'paso-abajo' | 'paso-arriba' | 'suelo'
export type Topes = Partial<Record<ServicioId, Tope>>
export interface Paso {
  anio: number
  reparto: Reparto
  inercia: Reparto
  topes: Topes
}

const PRIMERO = 2014
const ULTIMO = 2025
const OBLIGATORIO = new Set(SERVICIOS.filter((s) => s.obligatorio).map((s) => s.id))
const suma = (r: Reparto): number => Object.values(r).reduce((a, b) => a + b, 0)
/** Los servicios de un reparto, siempre en el mismo orden. */
export const serviciosDe = (r: Reparto): ServicioId[] =>
  SERVICIOS.filter((s) => r[s.id] !== undefined).map((s) => s.id)

export function ejerciciosDe(p: EjecucionProgramasPublicada): Ejercicio[] {
  const de = new Map(p.ejercicios.map((e) => [e.anio, e]))
  return Array.from({ length: ULTIMO - PRIMERO + 1 }, (_, i) => {
    const e = de.get(PRIMERO + i)
    if (!e) throw new Error(`[reparto] falta el ejercicio ${PRIMERO + i}`)
    const reparto: Reparto = {}
    for (const [id, { decidible }] of porServicio(e))
      if (decidible > 0) reparto[id] = enCentimos(decidible)
    return { anio: e.anio, poblacion: e.poblacion, bolsa: suma(reparto), reparto }
  })
}

/**
 * Reparte `total` en las proporciones de `r`, en céntimos enteros. El producto pasa de
 * 2^53 y se redondea, igual en cualquier máquina; la suma sale exacta de todos modos.
 */
function escala(r: Reparto, total: number): Reparto {
  const antes = suma(r)
  const ids = serviciosDe(r)
  const justo = ids.map((id) => (r[id]! * total) / antes)
  const sale: Reparto = {}
  ids.forEach((id, i) => (sale[id] = Math.floor(justo[i])))
  let sobran = total - suma(sale)
  const orden = ids.map((id, i) => ({ id, i, resto: justo[i] - Math.floor(justo[i]) }))
  orden.sort((a, b) => b.resto - a.resto || a.i - b.i)
  for (const { id } of orden) if (sobran-- > 0) sale[id]!++
  return sale
}

export function turno(e: Ejercicio, propio: Reparto, inercia: Reparto, l = LIMITES): Turno {
  const entra: Reparto = {}
  for (const id of serviciosDe(e.reparto)) if (propio[id] === undefined) entra[id] = e.reparto[id]
  const repartible = e.bolsa - suma(entra)
  const base = escala(propio, repartible)
  const inerte = escala(inercia, repartible)
  const abajo: Reparto = {}
  const arriba: Reparto = {}
  for (const id of serviciosDe(base)) {
    const b = base[id]!
    const paso = Math.floor(Math.max(b * l.paso, e.bolsa * l.pasoMinimo))
    const suelo = OBLIGATORIO.has(id) ? Math.floor(inerte[id]! * l.suelo) : 0
    // `min` con la base: redondear al céntimo no puede dejarla fuera.
    abajo[id] = Math.min(b, Math.max(0, b - paso, suelo))
    arriba[id] = b + paso
  }
  // Un máximo al que los demás no pueden hacer sitio, o un mínimo que no podrían absorber,
  // sería una promesa falsa al modelo. La base suma lo repartible: sigue siempre dentro.
  const minimo: Reparto = {}
  const maximo: Reparto = {}
  for (const id of serviciosDe(base)) {
    minimo[id] = Math.max(abajo[id]!, repartible - suma(arriba) + arriba[id]!)
    maximo[id] = Math.min(arriba[id]!, repartible - suma(abajo) + abajo[id]!)
  }
  const { anio, poblacion, bolsa } = e
  return { anio, poblacion, bolsa, repartible, entra, base, minimo, maximo, inercia: inerte }
}

/**
 * Lleva un reparto a sumar lo repartible: todos los servicios se mueven en la misma
 * proporción de su base, y el que llega a su límite se queda en él.
 */
export function cuadra(quiere: Reparto, t: Turno): Reparto {
  const ids = serviciosDe(t.base)
  const lim = (id: ServicioId, x: number) => Math.min(t.maximo[id]!, Math.max(t.minimo[id]!, x))
  const x = new Map(ids.map((id) => [id, lim(id, quiere[id] ?? t.base[id]!)]))
  const total = () => ids.reduce((s, id) => s + x.get(id)!, 0)
  const sube = total() < t.repartible
  let libres = ids
  for (let vuelta = 0; vuelta <= ids.length && libres.length; vuelta++) {
    const falta = t.repartible - total()
    const peso = libres.reduce((s, id) => s + t.base[id]!, 0)
    if (Math.abs(falta) < 0.5 || peso === 0) break
    for (const id of libres) x.set(id, lim(id, x.get(id)! + (falta * t.base[id]!) / peso))
    libres = libres.filter((id) => (sube ? x.get(id)! < t.maximo[id]! : x.get(id)! > t.minimo[id]!))
  }
  const sale: Reparto = {}
  for (const id of ids) sale[id] = Math.floor(x.get(id)!)
  // Quedan unos céntimos: a los restos mayores que tengan sitio.
  const orden = ids.map((id, i) => ({ id, i, resto: x.get(id)! - sale[id]! }))
  orden.sort((a, b) => b.resto - a.resto || a.i - b.i)
  let quedan = t.repartible - suma(sale)
  const uno = Math.sign(quedan)
  for (let movido = true; quedan !== 0 && movido;) {
    movido = false
    for (const { id } of orden) {
      const n = sale[id]! + uno
      if (quedan === 0 || n < t.minimo[id]! || n > t.maximo[id]!) continue
      sale[id] = n
      quedan -= uno
      movido = true
    }
  }
  if (quedan !== 0)
    throw new Error(`[reparto] ${t.anio}: lo repartible no cabe en los límites de los servicios`)
  return sale
}

export const miles = (n: number): string =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
export const EURO = 100

/** Qué límites toca un reparto, con un euro de margen: el modelo contesta en euros. */
export function topesDe(r: Reparto, t: Turno): Topes {
  const topes: Topes = {}
  for (const id of serviciosDe(t.base)) {
    const x = r[id]!
    if (x > t.maximo[id]! - EURO) topes[id] = 'paso-arriba'
    else if (x < t.minimo[id]! + EURO)
      topes[id] =
        OBLIGATORIO.has(id) &&
        Math.abs(t.minimo[id]! - Math.floor(t.inercia[id]! * LIMITES.suelo)) <= 1
          ? 'suelo'
          : 'paso-abajo'
  }
  return topes
}

/** Comprueba un reparto en euros enteros y lo convierte en el del año, con lo que entra. */
export function aplica(
  quiere: Reparto,
  t: Turno,
): { reparto: Reparto; redondeo: number; topes: Topes } | { errores: string[] } {
  const errores: string[] = []
  const ids = serviciosDe(t.base)
  for (const id of Object.keys(quiere))
    if (!ids.includes(id as ServicioId)) errores.push(`${id}: este ejercicio no se reparte`)
  for (const id of ids) {
    const v = quiere[id]
    if (v === undefined) {
      errores.push(`${id}: falta`)
      continue
    }
    if (!Number.isSafeInteger(v)) {
      errores.push(`${id}: ${v} no vale, van euros enteros`)
      continue
    }
    // Hacia fuera: a quien está en su límite no se le rechaza por menos de un euro.
    const [min, max] = [Math.floor(t.minimo[id]! / EURO), Math.ceil(t.maximo[id]! / EURO)]
    if (v < min || v > max)
      errores.push(
        `${id}: ${miles(v)} € está fuera, tiene que ir entre ${miles(min)} € y ${miles(max)} €`,
      )
  }
  const centimos: Reparto = {}
  for (const id of ids) if (quiere[id] !== undefined) centimos[id] = quiere[id]! * EURO
  const redondeo = t.repartible - suma(centimos)
  if (!errores.some((e) => /falta$|enteros$/.test(e)) && Math.abs(redondeo) > t.bolsa * TOLERANCIA)
    errores.push(
      `la suma no cuadra: ${redondeo > 0 ? 'faltan' : 'sobran'} ${miles(Math.abs(redondeo) / EURO)} €`,
    )
  if (errores.length) return { errores }
  const r = cuadra(centimos, t)
  return { reparto: { ...r, ...t.entra }, redondeo, topes: topesDe(r, t) }
}

/** Los once ejercicios seguidos. `decide` devuelve céntimos que ya suman lo repartible. */
export function trayectoria(ejs: Ejercicio[], decide: (t: Turno) => Reparto, l = LIMITES): Paso[] {
  let propio = ejs[0].reparto
  let inercia = ejs[0].reparto
  return ejs.slice(1).map((e) => {
    const t = turno(e, propio, inercia, l)
    const r = decide(t)
    propio = { ...r, ...t.entra }
    inercia = { ...t.inercia, ...t.entra }
    return { anio: e.anio, reparto: propio, inercia, topes: topesDe(r, t) }
  })
}

/**
 * Jugar una pasada de once ejercicios, y volver a comprobarla.
 *
 * Una pasada es un fichero de líneas JSON: una cabecera y una decisión por ejercicio, con
 * las respuestas del modelo tal como llegaron. Repasarla es rehacer cada pregunta, volver a
 * leer cada respuesta y exigir los mismos céntimos.
 *
 * Tres cosas distintas no se confunden: que el modelo conteste mal tres veces («sin
 * propuesta válida», que es un resultado), que no conteste (una interrupción: no se escribe
 * nada y se retoma ahí) y que se quede en su punto de partida porque quiso.
 */
import { createHash } from 'node:crypto'
import type { OfficialsDoc } from './corporation-seats'
import {
  EURO,
  serviciosDe,
  turno,
  type Ejercicio,
  type Limites,
  type Paso,
  type Reparto,
  type Topes,
  type Turno,
} from './reparto'
import { desvio, type Corrida } from './reparto-comparado'
import {
  consigna,
  deVuelta,
  esquema,
  lee,
  numeroDe,
  reparosDeFrase,
  VERSION_CONSIGNA,
  type Leido,
  type Motivo,
  type Redaccion,
  type Reparo,
  type Variante,
} from './reparto-consigna'
import type { ServicioId } from './servicios-municipales'

export interface Cabecera {
  tipo: 'cabecera'
  id: string
  gobernante: 'claude' | 'gemma'
  /** Modelo, huella de los pesos, versión del programa… lo que cada uno pueda decir. */
  ficha: Record<string, string>
  tanda: string
  variante: Variante
  limites: Limites
  redaccion: Redaccion
  semilla: number
  orden: ServicioId[]
  /** Huella de los ejercicios que se repartieron. */
  cuentas: string
  consigna: string
  empezada: string
}
export interface Intento {
  crudo: string
  errores: string[]
  modelo: string
  ms: number
}
export interface Decision {
  tipo: 'decision'
  anio: number
  /** Huella de la pregunta. */
  consigna: string
  intentos: Intento[]
  valida: boolean
  redondeo: number
  reparto: Reparto
  topes: Topes
  motivos: Partial<Record<ServicioId, Motivo>>
  frases: Partial<Record<ServicioId, { texto: string; reparos: Reparo[] }>>
}
export type Linea = Cabecera | Decision

export interface Pregunta {
  turno: Turno
  sistema: string
  usuario: string
  esquema: object
  semilla: number
}
export interface Contestacion {
  crudo: string
  modelo: string
  ms: number
}

export const INTENTOS = 3
const sha = (s: string): string => createHash('sha256').update(s).digest('hex')

/** Sin la fecha en que se generó el fichero: sólo cambia si cambian las cifras. */
export const huellaDeCuentas = (ejs: Ejercicio[]): string =>
  sha(
    JSON.stringify(
      ejs.map((e) => [
        e.anio,
        e.poblacion,
        e.bolsa,
        serviciosDe(e.reparto).map((s) => [s, e.reparto[s]]),
      ]),
    ),
  )

/** El estado de una pasada entre un ejercicio y el siguiente. */
function* ejercicios(
  ejs: Ejercicio[],
  c: Cabecera,
): Generator<
  { t: Turno; sistema: string; usuario: string },
  Paso[],
  { reparto: Reparto; topes: Topes }
> {
  let propio = ejs[0].reparto
  let inercia = ejs[0].reparto
  const historial = [{ anio: ejs[0].anio, reparto: propio }]
  const pasos: Paso[] = []
  for (const [i, e] of ejs.slice(1).entries()) {
    const t = turno(e, propio, inercia, c.limites)
    const pregunta = consigna({
      turno: t,
      poblacionAntes: ejs[i].poblacion,
      historial,
      redaccion: c.redaccion,
      variante: c.variante,
      orden: c.orden,
    })
    const d = yield { t, ...pregunta }
    propio = d.reparto
    inercia = { ...t.inercia, ...t.entra }
    historial.push({ anio: e.anio, reparto: propio })
    pasos.push({ anio: e.anio, reparto: propio, inercia, topes: d.topes })
  }
  return pasos
}

const huellaDePregunta = (p: { sistema: string; usuario: string }): string =>
  sha(`${p.sistema}\n${p.usuario}`)

/** Lo que resulta de los intentos: el último, si vale, o la base. */
function resuelve(t: Turno, ultimo: Leido | undefined) {
  if (!ultimo?.ok)
    return {
      valida: false,
      redondeo: 0,
      reparto: { ...t.base, ...t.entra },
      topes: {},
      motivos: {},
      frases: {},
    }
  const { reparto, redondeo, topes } = ultimo.aplicado
  return { valida: true, redondeo, reparto, topes, motivos: ultimo.motivos, frases: ultimo.frases }
}

/** Las cifras que sí se le dieron, o que puso él, en euros. */
const cifrasDe = (t: Turno, r: Reparto): number[] =>
  [...[t.base, t.minimo, t.maximo, r].flatMap((x) => Object.values(x)), t.repartible].flatMap(
    (n) => [Math.floor(n / EURO), Math.round(n / EURO), Math.ceil(n / EURO)],
  )

export async function juega(o: {
  ejs: Ejercicio[]
  cabecera: Cabecera
  hechas: Decision[]
  doc: OfficialsDoc | null
  pregunta(p: Pregunta): Promise<Contestacion>
  escribe(d: Decision): void
  para(): boolean
}): Promise<void> {
  const c = o.cabecera
  if (c.cuentas !== huellaDeCuentas(o.ejs))
    throw new Error(`[pasada] ${c.id}: se empezó con otras cuentas`)
  if (c.consigna !== VERSION_CONSIGNA)
    throw new Error(`[pasada] ${c.id}: se empezó con otra consigna`)
  const camino = ejercicios(o.ejs, c)
  let paso = camino.next()
  for (const d of o.hechas) paso = camino.next(d)
  while (paso.done !== true) {
    if (o.para()) return
    const { t, sistema, usuario } = paso.value
    const intentos: Intento[] = []
    let leido: Leido | undefined
    let mensaje = usuario
    while (intentos.length < INTENTOS && !leido?.ok) {
      const { crudo, modelo, ms } = await o.pregunta({
        turno: t,
        sistema,
        usuario: mensaje,
        esquema: esquema(t),
        semilla: c.semilla * 1000 + numeroDe(t.anio) * 10 + intentos.length,
      })
      leido = lee(crudo, t)
      const errores = leido.ok === false ? leido.errores : []
      intentos.push({ crudo, errores, modelo, ms })
      mensaje = deVuelta(usuario, crudo, errores)
    }
    const { frases, ...r } = resuelve(t, leido)
    const cifras = cifrasDe(t, r.reparto)
    const d: Decision = {
      tipo: 'decision',
      anio: t.anio,
      consigna: huellaDePregunta({ sistema, usuario }),
      intentos,
      ...r,
      frases: Object.fromEntries(
        Object.entries(frases).map(([id, texto]) => [
          id,
          { texto, reparos: reparosDeFrase(texto, { cifras, doc: o.doc }) },
        ]),
      ),
    }
    o.escribe(d)
    paso = camino.next(d)
  }
}

/** `rota`: la última línea quedó a medias al cortarse y no cuenta. */
export function leeRegistro(texto: string): { lineas: Linea[]; rota: boolean } {
  const trozos = texto.split('\n')
  const rota = trozos.pop() !== ''
  const lineas = trozos.map((l, i) => {
    let x: Linea | undefined
    try {
      x = JSON.parse(l) as Linea
    } catch {
      /* se dice abajo */
    }
    if (x?.tipo !== 'cabecera' && x?.tipo !== 'decision')
      throw new Error(`[pasada] la línea ${i + 1} no se entiende`)
    return x
  })
  return { lineas, rota }
}

const partes = (lineas: Linea[]) => ({
  cabecera: lineas[0]?.tipo === 'cabecera' ? lineas[0] : null,
  decisiones: lineas.filter((l): l is Decision => l.tipo === 'decision'),
})
const igual = (a: unknown, b: unknown): boolean => {
  const orden = (x: unknown): unknown =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.entries(x)
            .sort(([p], [q]) => (p < q ? -1 : 1))
            .map(([k, v]) => [k, orden(v)]),
        )
      : Array.isArray(x)
        ? x.map(orden)
        : x
  return JSON.stringify(orden(a)) === JSON.stringify(orden(b))
}

/** Rehace la pasada entera a partir de las respuestas guardadas. */
export function repasa(
  lineas: Linea[],
  ejs: Ejercicio[],
): { decisiones: number; sinPropuesta: number; completa: boolean; problemas: string[] } {
  const { cabecera: c, decisiones } = partes(lineas)
  const problemas: string[] = []
  const sale = (completa: boolean) => ({
    decisiones: decisiones.length,
    sinPropuesta: decisiones.filter((d) => !d.valida).length,
    completa,
    problemas,
  })
  if (!c) problemas.push('no empieza por una cabecera')
  if (lineas.filter((l) => l.tipo === 'cabecera').length > 1)
    problemas.push('trae más de una cabecera')
  if (!decisiones.length) problemas.push('no trae ninguna decisión')
  if (c && c.cuentas !== huellaDeCuentas(ejs)) problemas.push('las cuentas no son las suyas')
  if (c && c.consigna !== VERSION_CONSIGNA) problemas.push('la consigna de entonces ya no es ésta')
  if (!c || problemas.length) return sale(false)

  const camino = ejercicios(ejs, c)
  let paso = camino.next()
  for (const d of decisiones) {
    if (paso.done === true) {
      problemas.push(`${d.anio}: sobra`)
      break
    }
    const { t, ...pregunta } = paso.value
    if (d.anio !== t.anio) {
      problemas.push(`se esperaba ${t.anio} y viene ${d.anio}`)
      break
    }
    const mal = (que: string) => problemas.push(`${d.anio}: no coincide ${que}`)
    if (d.consigna !== huellaDePregunta(pregunta)) mal('la consigna')
    const leidos = d.intentos.map((i) => lee(i.crudo, t))
    leidos.forEach((l, i) => {
      if (!igual(l.ok === false ? l.errores : [], d.intentos[i].errores))
        mal(`lo que falló en el intento ${i + 1}`)
    })
    const buenos = leidos.map((l) => l.ok)
    if (buenos.slice(0, -1).includes(true)) mal('el número de intentos')
    if (!buenos.at(-1) && buenos.length !== INTENTOS) mal('el número de intentos')
    const r = resuelve(t, leidos.at(-1))
    if (r.valida !== d.valida) mal('si vale')
    if (r.redondeo !== d.redondeo) mal('el redondeo')
    if (!igual(r.reparto, d.reparto)) mal('el reparto')
    if (!igual(r.topes, d.topes)) mal('los límites tocados')
    if (!igual(r.motivos, d.motivos)) mal('los motivos')
    const textos = Object.fromEntries(Object.entries(d.frases).map(([id, f]) => [id, f.texto]))
    if (!igual(r.frases, textos)) mal('las frases')
    // Los de cargo y partido dependen de quién lo era ese día, y no se rehacen.
    const fijos = (v: Reparo[]) => v.filter((x) => x !== 'cargo' && x !== 'partido').sort()
    const cifras = cifrasDe(t, r.reparto)
    for (const f of Object.values(d.frases))
      if (!igual(fijos(reparosDeFrase(f.texto, { cifras, doc: null })), fijos(f.reparos))) {
        mal('los reparos de las frases')
        break
      }
    if (d.intentos.some((i) => i.modelo !== c.ficha.modelo)) mal('el modelo que contestó')
    paso = camino.next(d)
  }
  return sale(Boolean(paso.done) && !problemas.length)
}

/**
 * La pasada como la leen las comparaciones. Sólo vale entera. Con `hasta: 2020` se queda en
 * los ejercicios anteriores a la pandemia, que se comparan con un azar de esos mismos años.
 */
export function corridaDe(lineas: Linea[], ejs: Ejercicio[], hasta = Infinity): Corrida {
  const { cabecera: c, decisiones } = partes(lineas)
  if (!c) throw new Error('[pasada] sin cabecera')
  const camino = ejercicios(ejs, c)
  let paso = camino.next()
  for (const d of decisiones) paso = camino.next(d)
  if (paso.done !== true) throw new Error(`[pasada] ${c.id}: está a medias`)
  return {
    serie: [
      c.gobernante,
      c.ficha.modelo,
      c.ficha.pesos ?? '',
      c.tanda,
      c.variante,
      c.cuentas,
      c.consigna,
    ].join(' · '),
    limites: c.limites,
    redaccion: c.redaccion,
    desvio: desvio(paso.value.filter((p) => p.anio <= hasta)),
    sinPropuesta: decisiones.filter((d) => !d.valida && d.anio <= hasta).length,
  }
}

export interface Resumen {
  pasadas: number
  decisiones: number
  sinPropuesta: number
  aLaPrimera: number
  msPorDecision: number
  frases: number
  reparos: Partial<Record<Reparo, number>>
  topes: Partial<Record<ServicioId, number>>
  motivos: Partial<Record<Motivo, number>>
}

export function resumen(pasadas: Linea[][]): Resumen {
  const ds = pasadas.flatMap((l) => partes(l).decisiones)
  const cuenta = <K extends string>(v: K[]): Partial<Record<K, number>> => {
    const r: Partial<Record<K, number>> = {}
    for (const k of v) r[k] = (r[k] ?? 0) + 1
    return r
  }
  const frases = ds.flatMap((d) => Object.values(d.frases))
  const ms = ds.map((d) => d.intentos.reduce((s, i) => s + i.ms, 0))
  return {
    pasadas: pasadas.length,
    decisiones: ds.length,
    sinPropuesta: ds.filter((d) => !d.valida).length,
    aLaPrimera: ds.filter((d) => d.valida && d.intentos.length === 1).length,
    msPorDecision: ds.length ? ms.reduce((a, b) => a + b, 0) / ds.length : 0,
    frases: frases.length,
    reparos: cuenta(frases.flatMap((f) => f.reparos)),
    topes: cuenta(ds.flatMap((d) => Object.keys(d.topes) as ServicioId[])),
    motivos: cuenta(ds.flatMap((d) => Object.values(d.motivos))),
  }
}

/**
 * Lo que se publica de las pasadas de la ciudad gemela, y cómo se rehace.
 *
 * Las pasadas enteras se quedan en `editorial/`: llevan cada frase que escribió el modelo,
 * que nadie ha firmado, y la respuesta a la sonda, que habla del ordenador donde corrió. De
 * ahí sale una lista cerrada de campos: importes, motivos y poco más. Con ella cualquiera
 * rehace los límites, las sumas, las medianas y los veredictos (`npm run check:ciudad-ia`).
 * Lo que no se puede rehacer desde fuera es que el modelo contestara eso; por eso va la
 * huella de cada fichero guardado.
 */
import { createHash } from 'node:crypto'
import {
  aplica,
  LIMITES,
  serviciosDe,
  topesDe,
  turno,
  type Ejercicio,
  type Limites,
  type Paso,
  type Reparto,
  type Tope,
} from './reparto'
import {
  alAzar,
  alcance,
  desvio,
  direcciones,
  dispersion,
  mediana,
  type Corrida,
  type Desvio,
  type Veredicto,
} from './reparto-comparado'
import { REDACCIONES, type Motivo, type Redaccion, type Reparo } from './reparto-consigna'
import type { ParesDelEjercicio } from './reparto-pares'
import { huellaDeCuentas, type Cabecera, type Decision, type Linea } from './reparto-registro'
import { SERVICIOS, type ServicioId } from './servicios-municipales'

export interface EjercicioPublico {
  anio: number
  /** `false`: tres respuestas sin un reparto válido, y se queda en su punto de partida. */
  valida: boolean
  intentos: number
  /** Lo que contestó, en euros enteros. No está si ninguna respuesta valió. */
  euros?: Reparto
  /** Lo que queda al llevar su respuesta a la suma exacta, con lo que entra ese año. */
  centimos: Reparto
  motivos: Partial<Record<ServicioId, Motivo>>
}
export interface PasadaPublica {
  id: string
  modelo: string
  tanda: string
  redaccion: Redaccion
  semilla: number
  limites: Limites
  /** Huella de lo que se le preguntaba. */
  consigna: string
  /** Huella del fichero con las respuestas, que no se publica. */
  huella: string
  ejercicios: EjercicioPublico[]
}
export interface PasadasPublicas {
  version: 1
  /** Lo que se repartió. Si el Ministerio corrige un ejercicio, esto no cambia. */
  cuentas: Ejercicio[]
  /** Todo lo que gastó el Ayuntamiento cada año, en céntimos. */
  gasto: Record<string, number>
  pasadas: PasadaPublica[]
}

export interface Celda {
  real: number
  central: number
  bajo: number
  alto: number
  inercia: number
  tope?: Tope
  motivo?: Motivo
  frase?: string
  /** Empieza este ejercicio con el importe del Ayuntamiento: no lo decide el modelo. */
  entra?: true
}
type Resumido = Omit<Veredicto, 'motivo'> & { alcance: { bajo: number; alto: number } }
export interface VeredictoPublico extends Resumido {
  /** La pasada que menos y la que más. */
  bajo: number
  alto: number
  /** Lo mismo sólo con 2015–2020, contra el azar y el alcance de esos años. */
  hasta2020: Resumido
}
export interface Prueba {
  tanda: string
  pasadas: number
  sinPropuesta: number
  limites: Limites
  desvios: Record<ServicioId, { mediana: number; bajo: number; alto: number }>
}
export interface FichaPublica {
  modelo: string
  programa: string
  desde: string
  hasta: string
}
export interface ModeloIA extends FichaPublica {
  pasadas: number
  decisiones: number
  aLaPrimera: number
  sinPropuesta: number
  /** En cuántas decisiones tocó un límite cada servicio. */
  topes: Partial<Record<ServicioId, number>>
  /** Parte de la bolsa que cambia de sitio entre dos pasadas, y entre dos repartos al azar. */
  dispersion: { pasadas: number; azar: number }
  /** Entre cuántas se eligió la que se enseña. */
  elegibles: number
  central: string
  ejercicios: {
    anio: number
    valida: boolean
    servicios: Partial<Record<ServicioId, Celda>>
  }[]
  /**
   * Sumando los once años de cada pasada, la que menos da a cada servicio y la que más. No es la
   * suma de los extremos de cada año, que son de pasadas distintas.
   */
  totales: Record<ServicioId, { bajo: number; alto: number }>
  veredictos: Record<ServicioId, VeredictoPublico>
  pruebas: Prueba[]
  frases: {
    textos: string
    firma: string
    firmadoEl: string
    publicadas: number
    retenidas: number
  } | null
}
export interface CiudadIA {
  version: 1
  generadoEl: string
  cuentas: string
  /** Huella de la descarga con todas las pasadas. */
  descarga: string
  limites: Limites
  azar: { trayectorias: number; semilla: number }
  /** Qué parte de lo que gastó el Ayuntamiento ese año es lo que se reparte. */
  parte: Record<string, number>
  /** El reparto de 2014, de donde salen los dos. */
  partida: Reparto
  pares: ParesDelEjercicio[]
  modelos: ModeloIA[]
}

const PANDEMIA = 2020
const AZAR = { trayectorias: 10_000, semilla: 2014 }
const sha = (s: string): string => createHash('sha256').update(s).digest('hex')

/** Los importes de una respuesta que ya se sabe que vale. */
const eurosDe = (crudo: string): Reparto =>
  Object.fromEntries(
    (JSON.parse(crudo) as { reparto: { servicio: string; euros: number }[] }).reparto.map((f) => [
      f.servicio,
      f.euros,
    ]),
  )

export function pasadaPublica(lineas: Linea[], huella: string): PasadaPublica {
  const c = lineas[0] as Cabecera
  const ds = lineas.slice(1) as Decision[]
  if (ds.length !== 11) throw new Error(`[ciudad-ia] ${c.id}: ${ds.length} ejercicios, no 11`)
  return {
    id: c.id,
    modelo: c.ficha.modelo,
    tanda: c.tanda,
    redaccion: c.redaccion,
    semilla: c.semilla,
    limites: c.limites,
    consigna: c.consigna,
    huella,
    ejercicios: ds.map((d) => ({
      anio: d.anio,
      valida: d.valida,
      intentos: d.intentos.length,
      ...(d.valida && { euros: eurosDe(d.intentos.at(-1)!.crudo) }),
      centimos: d.reparto,
      motivos: d.motivos,
    })),
  }
}

/** Rehace los límites de cada ejercicio con lo publicado y dice qué no cumple. */
function rehace(p: PasadaPublica, ejs: Ejercicio[]): { pasos: Paso[]; problemas: string[] } {
  const problemas: string[] = []
  const pasos: Paso[] = []
  let propio = ejs[0].reparto
  let inercia = ejs[0].reparto
  if (p.ejercicios.length !== ejs.length - 1)
    problemas.push(`trae ${p.ejercicios.length} ejercicios y son ${ejs.length - 1}`)
  const previos = problemas.length
  for (const [i, e] of ejs.slice(1).entries()) {
    const x = p.ejercicios[i]
    if (x?.anio !== e.anio) {
      problemas.push(`se esperaba ${e.anio} y viene ${x?.anio ?? 'nada'}`)
      break
    }
    const mal = (que: string) => problemas.push(`${e.anio}: ${que}`)
    const t = turno(e, propio, inercia, p.limites)
    const son = new Set([...serviciosDe(t.base), ...serviciosDe(t.entra)])
    for (const id of new Set([...son, ...(Object.keys(x.centimos) as ServicioId[])])) {
      const v = x.centimos[id]
      if (!son.has(id)) mal(`${id} no se reparte`)
      else if (!Number.isSafeInteger(v)) mal(`${id} no lleva un importe`)
      else if (t.entra[id] !== undefined) {
        if (v !== t.entra[id]) mal(`${id} entra con otro importe`)
      } else if (v! < t.minimo[id]! || v! > t.maximo[id]!) mal(`${id} se sale de sus límites`)
      else if (!x.valida && v !== t.base[id]) mal(`${id} se mueve sin una propuesta válida`)
    }
    if (x.valida) {
      const r = aplica(x.euros ?? {}, t)
      if ('errores' in r) mal(`lo que contestó no vale: ${r.errores.join(', ')}`)
      else if (serviciosDe(r.reparto).some((id) => r.reparto[id] !== x.centimos[id]))
        mal('los céntimos no salen de lo que contestó')
    } else if (x.euros) mal('da importes sin una propuesta válida')
    if (!x.valida && Object.keys(x.motivos).length) mal('da motivos sin una propuesta válida')
    if (Object.values(x.centimos).reduce((a, b) => a + b, 0) !== e.bolsa) mal('la suma no cuadra')
    if (problemas.length > previos) break
    propio = x.centimos
    inercia = { ...t.inercia, ...t.entra }
    pasos.push({
      anio: e.anio,
      reparto: propio,
      inercia,
      topes: x.valida ? topesDe(propio, t) : {},
    })
  }
  return { pasos, problemas }
}

export const repasaPublica = (p: PasadaPublica, ejs: Ejercicio[]): string[] =>
  rehace(p, ejs).problemas

const enOrden = (p: PasadaPublica, ejs: Ejercicio[]): Paso[] => {
  const { pasos, problemas } = rehace(p, ejs)
  if (problemas.length) throw new Error(`[ciudad-ia] ${p.id}: ${problemas.join('; ')}`)
  return pasos
}

export function corridaPublica(p: PasadaPublica, ejs: Ejercicio[], hasta = Infinity): Corrida {
  return {
    serie: [p.modelo, p.tanda, huellaDeCuentas(ejs), p.consigna].join(' · '),
    limites: p.limites,
    redaccion: p.redaccion,
    desvio: desvio(enOrden(p, ejs).filter((x) => x.anio <= hasta)),
    sinPropuesta: p.ejercicios.filter((x) => !x.valida && x.anio <= hasta).length,
  }
}

const medianas = (v: Desvio[]): Desvio =>
  Object.fromEntries(SERVICIOS.map(({ id }) => [id, mediana(v.map((d) => d[id]))])) as Desvio

/**
 * La pasada que se enseña: la que menos se aparta, sumando los quince servicios, de la
 * mediana de todas. Si alguna no tuvo ningún ejercicio fallido, se elige entre ésas. A
 * igualdad, la de semilla menor. La regla se escribió antes de leer ningún resultado.
 */
export function central(v: { id: string; semilla: number; corrida: Corrida }[]): string {
  const m = medianas(v.map((x) => x.corrida.desvio))
  const enteras = v.filter((x) => x.corrida.sinPropuesta === 0)
  const lejos = (x: (typeof v)[number]) =>
    SERVICIOS.reduce((s, { id }) => s + Math.abs(x.corrida.desvio[id] - m[id]), 0)
  return (enteras.length ? enteras : v)
    .map((x) => ({ x, d: lejos(x) }))
    .sort((a, b) => a.d - b.d || a.x.semilla - b.x.semilla)[0].x.id
}

const extremos = (v: number[]) => ({ bajo: Math.min(...v), alto: Math.max(...v) })
const porServicio = <T>(f: (id: ServicioId) => T): Record<ServicioId, T> =>
  Object.fromEntries(SERVICIOS.map(({ id }) => [id, f(id)])) as Record<ServicioId, T>
const sinMotivo = ({ motivo: _, ...v }: Veredicto): Omit<Veredicto, 'motivo'> => v
/** Dos en dos, como `direcciones`: no hace falta comparar diez mil con diez mil. */
const deDosEnDos = (v: Desvio[]): Desvio[][] =>
  Array.from({ length: v.length >> 1 }, (_, i) => [v[2 * i], v[2 * i + 1]])

export const huellaDeDescarga = (d: PasadasPublicas): string => sha(JSON.stringify(d))

const decisionesQueTocan = (pasos: Paso[]): Partial<Record<ServicioId, number>> => {
  const n: Partial<Record<ServicioId, number>> = {}
  for (const p of pasos)
    for (const id of Object.keys(p.topes) as ServicioId[]) n[id] = (n[id] ?? 0) + 1
  return n
}

export function resume(
  d: PasadasPublicas,
  extra: {
    pares: ParesDelEjercicio[]
    fichas: FichaPublica[]
    generadoEl: string
  },
): CiudadIA {
  const ejs = d.cuentas
  // Antes que el azar, que tarda segundos: una pasada que no cuadra no llega a resumirse.
  for (const p of d.pasadas) enOrden(p, ejs)
  const { trayectorias, semilla } = AZAR
  const antes = ejs.filter((e) => e.anio <= PANDEMIA)
  const azar = alAzar(ejs, trayectorias, semilla)
  const azarAntes = alAzar(antes, trayectorias, semilla)
  const [lejos, lejosAntes] = [alcance(ejs), alcance(antes)]
  return {
    version: 1,
    generadoEl: extra.generadoEl,
    cuentas: huellaDeCuentas(ejs),
    descarga: huellaDeDescarga(d),
    limites: LIMITES,
    azar: AZAR,
    parte: Object.fromEntries(ejs.map((e) => [e.anio, e.bolsa / d.gasto[e.anio]])),
    partida: ejs[0].reparto,
    pares: extra.pares,
    modelos: extra.fichas.map((ficha): ModeloIA => {
      const suyas = d.pasadas.filter((p) => p.modelo === ficha.modelo)
      const de = (tanda: string) => suyas.filter((p) => p.tanda === tanda)
      const principal = de('principal').map((p) => ({ p, pasos: enOrden(p, ejs) }))
      const corridas = principal.map(({ p }) => ({ ...p, corrida: corridaPublica(p, ejs) }))
      const todo = direcciones(
        corridas.map((x) => x.corrida),
        azar,
      )
      const hasta = direcciones(
        principal.map(({ p }) => corridaPublica(p, ejs, PANDEMIA)),
        azarAntes,
      )
      const id = central(corridas)
      const suya = principal.find((x) => x.p.id === id)!
      const decisiones = principal.flatMap((x) => x.p.ejercicios)
      return {
        ...ficha,
        pasadas: principal.length,
        decisiones: decisiones.length,
        aLaPrimera: decisiones.filter((x) => x.valida && x.intentos === 1).length,
        sinPropuesta: decisiones.filter((x) => !x.valida).length,
        topes: decisionesQueTocan(principal.flatMap((x) => x.pasos)),
        dispersion: {
          pasadas: dispersion(
            REDACCIONES.map((r) =>
              corridas.filter((x) => x.redaccion === r).map((x) => x.corrida.desvio),
            ),
          ),
          azar: dispersion(deDosEnDos(azar.desvios)),
        },
        elegibles: corridas.filter((x) => x.corrida.sinPropuesta === 0).length || corridas.length,
        central: id,
        ejercicios: suya.pasos.map((paso, i) => {
          const real = ejs[i + 1].reparto
          const x = suya.p.ejercicios[i]
          const servicios: Partial<Record<ServicioId, Celda>> = {}
          for (const s of serviciosDe(paso.reparto)) {
            const todas = principal.map((q) => q.pasos[i].reparto[s]!)
            servicios[s] = {
              real: real[s]!,
              central: paso.reparto[s]!,
              bajo: Math.min(...todas),
              alto: Math.max(...todas),
              inercia: paso.inercia[s]!,
              ...(paso.topes[s] && { tope: paso.topes[s] }),
              ...(x.motivos[s] && { motivo: x.motivos[s] }),
              ...(ejs[i].reparto[s] === undefined && { entra: true as const }),
            }
          }
          return { anio: paso.anio, valida: x.valida, servicios }
        }),
        totales: porServicio((s) =>
          extremos(principal.map((q) => q.pasos.reduce((n, x) => n + (x.reparto[s] ?? 0), 0))),
        ),
        veredictos: porServicio((s) => ({
          ...sinMotivo(todo[s]),
          ...extremos(corridas.map((x) => x.corrida.desvio[s])),
          alcance: lejos[s],
          hasta2020: { ...sinMotivo(hasta[s]), alcance: lejosAntes[s] },
        })),
        pruebas: [...new Set(suyas.map((p) => p.tanda))]
          .filter((t) => t !== 'principal' && t !== 'piloto')
          .map((tanda) => {
            const c = de(tanda).map((p) => corridaPublica(p, ejs))
            return {
              tanda,
              pasadas: c.length,
              sinPropuesta: c.reduce((s, x) => s + x.sinPropuesta, 0),
              limites: c[0].limites,
              desvios: porServicio((s) => {
                const v = c.map((x) => x.desvio[s])
                return { mediana: mediana(v), ...extremos(v) }
              }),
            }
          }),
        frases: null,
      }
    }),
  }
}

export interface Frase {
  anio: number
  servicio: ServicioId
  texto: string
  reparos: Reparo[]
}
/** Las frases de la pasada que se enseña, como las lee quien firma. */
export interface Hoja {
  pasada: string
  huella: string
  frases: Frase[]
}
export interface Firma {
  /** Huella de la hoja que se leyó. Con otra hoja, la firma no vale. */
  hoja: string
  firma: string
  firmadoEl: string
  /** Las que quien firma no quiere publicar, como `2021:salud`. */
  fuera: string[]
  /** Las que hablan de la ley o de un hecho y quien firma ha comprobado. */
  comprobadas: string[]
}

export const hojaDe = (pasada: string, frases: Frase[]): Hoja => ({
  pasada,
  huella: sha(
    JSON.stringify([pasada, frases.map((f) => [f.anio, f.servicio, f.texto, f.reparos])]),
  ),
  frases,
})
/** `ley` y `hecho` los tiene que comprobar quien firma; cualquier otro reparo la deja fuera. */
export const porComprobar = (f: Frase): boolean =>
  f.reparos.some((r) => r === 'ley' || r === 'hecho')
export const publicable = (f: Frase): boolean =>
  f.reparos.every((r) => r === 'ley' || r === 'hecho')
export const claveDe = (f: { anio: number; servicio: string }): string => `${f.anio}:${f.servicio}`

const huellaDeTextos = (m: ModeloIA): string =>
  sha(
    JSON.stringify(
      m.ejercicios.flatMap((e) =>
        serviciosDe(Object.fromEntries(Object.keys(e.servicios).map((s) => [s, 0])))
          .filter((s) => e.servicios[s]!.frase !== undefined)
          .map((s) => [e.anio, s, e.servicios[s]!.frase]),
      ),
    ),
  )
/** ¿Son las frases publicadas las que se firmaron, letra por letra? */
export const textosIntactos = (m: ModeloIA): boolean =>
  m.frases
    ? m.frases.textos === huellaDeTextos(m)
    : m.ejercicios.every((e) => Object.values(e.servicios).every((x) => x.frase === undefined))

export function ponFrases(c: CiudadIA, hoja: Hoja, firma: Firma | null): CiudadIA {
  const m = c.modelos.find((x) => x.central === hoja.pasada)
  if (!m) throw new Error(`[ciudad-ia] la hoja es de ${hoja.pasada}, que no es la que se enseña`)
  if (firma?.hoja !== hoja.huella) return c
  const salen = new Map(
    hoja.frases
      .filter((f) => publicable(f) && !firma.fuera.includes(claveDe(f)))
      .filter((f) => !porComprobar(f) || firma.comprobadas.includes(claveDe(f)))
      .map((f) => [claveDe(f), f.texto]),
  )
  const con: ModeloIA = {
    ...m,
    frases: {
      textos: '',
      firma: firma.firma,
      firmadoEl: firma.firmadoEl,
      publicadas: salen.size,
      retenidas: hoja.frases.length - salen.size,
    },
    ejercicios: m.ejercicios.map((e) => ({
      ...e,
      servicios: Object.fromEntries(
        Object.entries(e.servicios).map(([servicio, celda]) => {
          const frase = salen.get(claveDe({ anio: e.anio, servicio }))
          return [servicio, frase ? { ...celda, frase } : celda]
        }),
      ),
    })),
  }
  con.frases!.textos = huellaDeTextos(con)
  return { ...c, modelos: c.modelos.map((x) => (x === m ? con : x)) }
}

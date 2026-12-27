/**
 * El formato de los ficheros de la ciudad gemela: lo escribe
 * `scripts/build-ciudad.ts` y lo lee la página.
 *
 * Todo en little-endian. Cabecera de 12 bytes: `FIRMA`, la versión, el tipo,
 * dos ceros y cuántos registros lleva. Las coordenadas son enteros de 16 bits
 * en cuartos de metro desde `ORIGEN`.
 *
 *  · edificios  año (4 bits) | plantas máximas (4) · uso (4) | sin año (1) |
 *               aislado (1) · plantas · grupo (16) · nº de puntos · puntos
 *  · calles     clase (3 bits) | nº de cruces (5) · nº de puntos · qué puntos
 *               son cruce · puntos
 *  · suelo e inundación   clase · nº de puntos (16) · puntos
 *  · relieve    decímetros (16), por filas de oeste a este desde el norte
 *
 * El alojamiento contesta 200 con el HTML de la página a un fichero que no
 * está. Por eso se comprueba la firma antes de leer nada.
 */
export const FIRMA = [0x43, 0x50, 0x43, 0x47] as const // «CPCG»
const VERSION = 1
const CABECERA = 12

export const TIPOS = ['edificios', 'calles', 'suelo', 'relieve', 'inundacion'] as const
export type Tipo = (typeof TIPOS)[number]

/** EPSG:25830. */
export const ORIGEN = { x: 709600, y: 4376700 }
export const REJILLA = { columnas: 250, filas: 315, lado: 40, oeste: 704600, norte: 4383000 }
/** El casco, en metros desde `ORIGEN`: la cámara no depende de ningún lugar. */
export const CENTRO = { x: -510, y: 3604 }

export const PRIMER_ANIO = 2014
export const USOS = [
  'residencial',
  'agrario',
  'industrial',
  'oficinas',
  'comercio',
  'publico',
] as const
const SIN_USO = 15

export const CLASES_CALLE = {
  autovia: 0,
  carretera: 1,
  principal: 2,
  calle: 3,
  peatonal: 4,
  camino: 5,
  metro: 6,
  tren: 7,
} as const

export const CLASES_SUELO = {
  cultivo: 0,
  huerta: 1,
  residencial: 2,
  industrial: 3,
  bosque: 4,
  matorral: 5,
  hierba: 6,
  parque: 7,
  agua: 8,
  cantera: 9,
  cementerio: 10,
  deporte: 11,
  cauceSeco: 12,
  jardin: 13,
} as const

export interface Edificio {
  /** 2014 es «2014 o antes»; desde 2015, el año. */
  aparece: number
  sinAnio: boolean
  /** `null`: el Catastro no lo da. Se enseña «uso no consta», nunca vacío. */
  uso: (typeof USOS)[number] | null
  plantas: number
  plantasMax: number
  aislado: boolean
  /** Las piezas de un edificio lo comparten. Es un orden, no un identificador. */
  grupo: number
  /** x, y en metros desde `ORIGEN`. */
  contorno: Float32Array
}
export interface Calle {
  clase: number
  contorno: Float32Array
  /** Qué vértices comparten tres o más ramales. */
  cruces: number[]
}
export interface Area {
  clase: number
  contorno: Float32Array
}
interface DatosDe {
  edificios: Edificio[]
  calles: Calle[]
  suelo: Area[]
  relieve: Float32Array
  inundacion: Area[]
}

function entero(n: number, max: number, que: string): number {
  if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`${que} fuera de alcance: ${n}`)
  return n
}

export function codifica<T extends Tipo>(tipo: T, datos: DatosDe[T]): Uint8Array {
  const lista = datos as ArrayLike<unknown>
  const partes: number[] = []
  const u8 = (n: number, que: string) => partes.push(entero(n, 255, que))
  const u16 = (n: number, que: string) => {
    entero(n, 65535, que)
    partes.push(n & 255, n >> 8)
  }
  const puntos = (c: Float32Array) => {
    for (const metros of c) {
      const n = Math.round(metros * 4)
      if (!(Math.abs(n) <= 32767)) throw new Error(`coordenada fuera de alcance: ${metros} m`)
      partes.push(n & 255, (n >> 8) & 255)
    }
  }
  for (let i = 0; i < lista.length; i++) {
    if (tipo === 'relieve') {
      u16(Math.round((lista[i] as number) * 10), 'altura')
    } else if (tipo === 'edificios') {
      const e = lista[i] as Edificio
      const anio = entero(e.aparece - PRIMER_ANIO, 15, `año ${e.aparece}`)
      const uso = e.uso === null ? SIN_USO : entero(USOS.indexOf(e.uso), 14, `uso ${e.uso}`)
      u8(anio | (entero(e.plantasMax, 15, 'plantas máximas') << 4), 'año')
      u8(uso | (e.sinAnio ? 16 : 0) | (e.aislado ? 32 : 0), 'uso')
      u8(e.plantas, 'plantas')
      u16(e.grupo, 'grupo')
      u8(e.contorno.length / 2, 'puntos')
      puntos(e.contorno)
    } else if (tipo === 'calles') {
      const c = lista[i] as Calle
      u8(entero(c.clase, 7, 'clase') | (entero(c.cruces.length, 31, 'cruces') << 3), 'clase')
      u8(c.contorno.length / 2, 'puntos')
      for (const k of c.cruces) u8(k, 'cruce')
      puntos(c.contorno)
    } else {
      const a = lista[i] as Area
      u8(a.clase, 'clase')
      u16(a.contorno.length / 2, 'puntos')
      puntos(a.contorno)
    }
  }
  const sale = new Uint8Array(CABECERA + partes.length)
  sale.set([...FIRMA, VERSION, TIPOS.indexOf(tipo)])
  new DataView(sale.buffer).setUint32(8, lista.length, true)
  sale.set(partes, CABECERA)
  return sale
}

export function descodifica<T extends Tipo>(tipo: T, b: ArrayBuffer): DatosDe[T] {
  const v = new DataView(b)
  if (b.byteLength < CABECERA || FIRMA.some((f, i) => v.getUint8(i) !== f))
    throw new Error(`${tipo}: no es un fichero de la ciudad`)
  if (v.getUint8(4) !== VERSION) throw new Error(`${tipo}: versión ${v.getUint8(4)} desconocida`)
  if (v.getUint8(5) !== TIPOS.indexOf(tipo))
    throw new Error(`${tipo}: el fichero es de ${TIPOS[v.getUint8(5)] ?? 'otro tipo'}`)

  let i = CABECERA
  const u8 = () => v.getUint8(i++)
  const u16 = () => {
    i += 2
    return v.getUint16(i - 2, true)
  }
  const puntos = (n: number) =>
    Float32Array.from({ length: n * 2 }, () => {
      i += 2
      return v.getInt16(i - 2, true) / 4
    })
  const lee = {
    relieve: () => u16() / 10,
    edificios: (): Edificio => {
      const a = u8()
      const u = u8()
      const plantas = u8()
      const grupo = u16()
      return {
        aparece: PRIMER_ANIO + (a & 15),
        sinAnio: (u & 16) > 0,
        uso: USOS[u & 15] ?? null,
        plantas,
        plantasMax: a >> 4,
        aislado: (u & 32) > 0,
        grupo,
        contorno: puntos(u8()),
      }
    },
    calles: (): Calle => {
      const c = u8()
      const n = u8()
      const cruces = Array.from({ length: c >> 3 }, u8)
      return { clase: c & 7, contorno: puntos(n), cruces }
    },
    suelo: (): Area => ({ clase: u8(), contorno: puntos(u16()) }),
    inundacion: (): Area => ({ clase: u8(), contorno: puntos(u16()) }),
  }[tipo] as () => unknown

  const n = v.getUint32(8, true)
  const sale: unknown[] = []
  try {
    for (let k = 0; k < n; k++) sale.push(lee())
  } catch {
    throw new Error(`${tipo}: fichero cortado`)
  }
  if (i !== b.byteLength) throw new Error(`${tipo}: fichero cortado o con sobrantes`)
  // Una cabecera correcta con otra medida daría alturas vacías y una ciudad rota sin avisar.
  const deben = REJILLA.columnas * REJILLA.filas
  if (tipo === 'relieve' ? n !== deben : n === 0)
    throw new Error(`${tipo}: ${n} registros${tipo === 'relieve' ? `, y son ${deben}` : ''}`)
  return (tipo === 'relieve' ? Float32Array.from(sale as number[]) : sale) as DatosDe[T]
}

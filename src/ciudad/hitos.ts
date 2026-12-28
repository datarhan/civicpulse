import { FIRMA } from './formato'

/**
 * Los monumentos y edificios que modelamos en Blender (`scripts/blender/hitos.py`).
 *
 * La misma cabecera que los demás ficheros de la ciudad, con un tipo más; después, lo que
 * mide un JSON con los nombres, los sitios y la paleta, ese JSON, y las formas: enteros en
 * centímetros, cada uno como diferencia con el anterior, de 7 en 7 bits. Una forma que se
 * repite (una ventana, un arco) va una vez y se dice dónde se pone.
 *
 * Ejes de cada forma: x e y en el suelo, z hacia arriba.
 */
export interface Pieza {
  /** x, y, z… en centímetros. */
  vertices: number[]
  /** Polígonos convexos, en el sentido contrario a las agujas del reloj vistos desde fuera. */
  caras: { color: number; v: number[] }[]
}
export interface Puesta {
  pieza: number
  x: number
  y: number
  z: number
  /** En 256 partes de vuelta. */
  giro: number
}
export interface Hito {
  nombre: string
  /** Metros desde `ORIGEN`, con el norte arriba. */
  x: number
  y: number
  /** Radianes, en el sentido contrario a las agujas del reloj. */
  giro: number
  /** A qué altura va el rótulo, en metros. */
  alto: number
  metro: boolean
  /** Se dibuja sin rótulo. */
  mudo: boolean
  /** Dónde está su cero: el suelo medio, el puente nuevo, la orilla alta del viejo o la vía. */
  apoyo: 'suelo' | 'tablero' | 'cauce' | 'via'
  /** Los edificios del Catastro que tienen el centro aquí dentro no se dibujan. */
  oculta: [number, number][][]
  puestas: Puesta[]
}
export interface Hitos {
  paleta: { color: string; textura: 'lisa' | 'piedra' | 'teja' }[]
  piezas: Pieza[]
  hitos: Hito[]
}

const VERSION = 1
/** Escrito y no contado: un tipo nuevo en `formato.ts` no puede cambiárselo. */
const TIPO = 5
const CABECERA = 12

export function codificaHitos({ paleta, piezas, hitos }: Hitos): Uint8Array {
  if (!hitos.length) throw new Error('hitos: no hay ninguno')
  const partes: number[] = []
  const n = (x: number) => {
    if (!Number.isSafeInteger(x)) throw new Error(`hitos: ${x} no es un entero`)
    let z = x < 0 ? -2 * x - 1 : 2 * x
    for (; z > 127; z = Math.floor(z / 128)) partes.push((z % 128) + 128)
    partes.push(z)
  }
  const indice = (i: number, tope: number, que: string) => n(revisa(i, tope, que))
  for (const { vertices, caras } of piezas) {
    const cuantos = vertices.length / 3
    n(cuantos)
    vertices.forEach((v, i) => n(v - (vertices[i - 3] ?? 0)))
    n(caras.length)
    for (const c of caras) {
      if (c.v.length < 3) throw new Error(`hitos: una cara de ${c.v.length} vértices`)
      indice(c.color, paleta.length, 'color')
      n(c.v.length)
      c.v.forEach((v, i) => {
        revisa(v, cuantos, 'vértice')
        n(v - (c.v[i - 1] ?? 0))
      })
    }
  }
  for (const h of hitos)
    for (const p of h.puestas) {
      indice(p.pieza, piezas.length, 'pieza')
      for (const v of [p.x, p.y, p.z, p.giro]) n(v)
    }
  const fichas = hitos.map(({ puestas, ...h }) => ({ ...h, puestas: puestas.length }))
  const json = new TextEncoder().encode(
    JSON.stringify({ paleta, piezas: piezas.length, hitos: fichas }),
  )
  const sale = new Uint8Array(CABECERA + 4 + json.length + partes.length)
  sale.set([...FIRMA, VERSION, TIPO])
  const v = new DataView(sale.buffer)
  v.setUint32(8, hitos.length, true)
  v.setUint32(CABECERA, json.length, true)
  sale.set(json, CABECERA + 4)
  sale.set(partes, CABECERA + 4 + json.length)
  return sale
}

export function descodificaHitos(b: ArrayBuffer): Hitos {
  const v = new DataView(b)
  if (
    b.byteLength < CABECERA + 4 ||
    FIRMA.some((f, i) => v.getUint8(i) !== f) ||
    v.getUint8(5) !== TIPO
  )
    throw new Error('hitos: no es el fichero de los monumentos')
  if (v.getUint8(4) !== VERSION) throw new Error(`hitos: versión ${v.getUint8(4)} desconocida`)
  const largo = v.getUint32(CABECERA, true)
  const { paleta, piezas, hitos } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(b, CABECERA + 4, largo)),
  )
  let i = CABECERA + 4 + largo
  const n = () => {
    let z = 0
    for (let k = 1; ; k *= 128) {
      const x = v.getUint8(i++)
      z += (x & 127) * k
      if (x < 128) return z % 2 ? -(z + 1) / 2 : z / 2
    }
  }
  const lista = <T>(cuantos: number, f: () => T): T[] => Array.from({ length: cuantos }, f)
  const pieza = (): Pieza => {
    const vertices: number[] = []
    for (let k = n() * 3; k > 0; k--) vertices.push(n() + (vertices.at(-3) ?? 0))
    const caras = lista(n(), () => {
      const color = revisa(n(), paleta.length, 'color')
      const c: number[] = []
      for (let k = n(); k > 0; k--)
        c.push(revisa(n() + (c.at(-1) ?? 0), vertices.length / 3, 'vértice'))
      return { color, v: c }
    })
    return { vertices, caras }
  }
  const sale: Hitos = {
    paleta,
    piezas: lista(piezas, pieza),
    hitos: hitos.map((h: Omit<Hito, 'puestas'> & { puestas: number }) => ({
      ...h,
      puestas: lista(h.puestas, () => ({
        pieza: revisa(n(), piezas, 'pieza'),
        x: n(),
        y: n(),
        z: n(),
        giro: n(),
      })),
    })),
  }
  if (i !== b.byteLength) throw new Error('hitos: fichero con sobrantes')
  return sale
}

function revisa(i: number, tope: number, que: string) {
  if (!(i >= 0 && i < tope)) throw new Error(`hitos: ${que} ${i}, y hay ${tope}`)
  return i
}

/** Los triángulos de un monumento, o de todos. */
export function triangulos({ piezas, hitos }: Hitos, cual?: number): number {
  const de = piezas.map((p) => p.caras.reduce((s, c) => s + c.v.length - 2, 0))
  return hitos
    .filter((_, i) => cual === undefined || i === cual)
    .flatMap((h) => h.puestas)
    .reduce((s, p) => s + de[p.pieza], 0)
}

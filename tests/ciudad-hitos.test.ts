import { describe, expect, it } from 'vitest'
import { TIPOS } from '../src/ciudad/formato'
import { type Hitos, codificaHitos, descodificaHitos, triangulos } from '../src/ciudad/hitos'

const CUBO = {
  vertices: [
    0, 0, 0, 100, 0, 0, 100, 100, 0, 0, 100, 0, 0, 0, 100, 100, 0, 100, 100, 100, 100, 0, 100, 100,
  ],
  caras: [
    [3, 2, 1, 0],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ].map((v, i) => ({ color: i % 2, v })),
}
const hito = {
  nombre: "Església de l'Assumpció",
  x: -582.25,
  y: 3646.5,
  giro: 0.39,
  alto: 33,
  metro: false,
  mudo: false,
  apoyo: 'suelo' as const,
  oculta: [
    [
      [-608, 3641],
      [-567, 3624],
      [-557, 3648],
    ],
  ] as [number, number][][],
  puestas: [{ pieza: 0, x: 0, y: 0, z: 0, giro: 0 }],
}
const TODO: Hitos = {
  paleta: [
    { color: '#efe0c2', textura: 'lisa' },
    { color: '#9a5a3e', textura: 'teja' },
  ],
  piezas: [CUBO],
  hitos: [
    hito,
    {
      ...hito,
      nombre: 'Ayuntamiento',
      puestas: [
        { pieza: 0, x: -30000, y: 12, z: 250, giro: 64 },
        { pieza: 0, x: 30000, y: 0, z: -300, giro: 255 },
      ],
    },
  ],
}
const bytes = (h = TODO) => codificaHitos(h).slice().buffer as ArrayBuffer
const con = (f: (h: Hitos) => void) => {
  const h = structuredClone(TODO)
  f(h)
  return () => bytes(h)
}

describe('el fichero de los monumentos', () => {
  it('ida y vuelta, con acentos y piezas repetidas', () =>
    expect(descodificaHitos(bytes())).toEqual(TODO))

  it('una pieza puesta dos veces cuenta dos veces', () => {
    expect(triangulos(TODO, 0)).toBe(12)
    expect(triangulos(TODO, 1)).toBe(24)
    expect(triangulos(TODO)).toBe(36)
  })

  it('una página HTML, otro fichero de la ciudad o uno cortado se rechazan', () => {
    const html = new TextEncoder().encode('<!doctype html><html></html>').buffer as ArrayBuffer
    expect(() => descodificaHitos(html)).toThrow(/no es/)
    const otro = new Uint8Array(bytes())
    otro[5] = 0
    expect(() => descodificaHitos(otro.buffer)).toThrow(/no es/)
    const vieja = new Uint8Array(bytes())
    vieja[4] = 9
    expect(() => descodificaHitos(vieja.buffer)).toThrow(/versión 9/)
    for (const n of [1, 5, 60]) expect(() => descodificaHitos(bytes().slice(0, -n))).toThrow()
    const largo = new Uint8Array(bytes().byteLength + 1)
    largo.set(new Uint8Array(bytes()))
    expect(() => descodificaHitos(largo.buffer)).toThrow(/sobrantes/)
  })

  it('un tipo nuevo de fichero no le cambia el número', () => {
    expect(new Uint8Array(bytes())[5]).toBe(5)
    expect(TIPOS).toHaveLength(5)
  })

  it('un índice que no existe tampoco se lee', () => {
    // El último byte es el giro de la última puesta; el primero de cada puesta, su pieza.
    const una = { ...TODO, hitos: [hito] }
    const b = new Uint8Array(bytes(una))
    b[b.length - 5] = 2
    expect(() => descodificaHitos(b.buffer)).toThrow(/pieza 1, y hay 1/)
  })

  it('lo que no encaja no se escribe', () => {
    expect(con((h) => (h.piezas[0].caras[0].v[0] = 8))).toThrow(/vértice/)
    expect(con((h) => (h.piezas[0].caras[0].color = 2))).toThrow(/color/)
    expect(con((h) => (h.piezas[0].caras[0].v.length = 2))).toThrow(/cara/)
    expect(con((h) => (h.hitos[0].puestas[0].pieza = 1))).toThrow(/pieza/)
    expect(con((h) => (h.piezas[0].vertices[0] = 0.5))).toThrow(/entero/)
    expect(con((h) => (h.hitos = []))).toThrow(/ninguno/)
  })
})

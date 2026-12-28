import { describe, expect, it } from 'vitest'
import { distanciaACalle, fachadaALaCalle, pasosDeCebra } from '../src/ciudad/escena/trazado'

const f = (...n) => Float32Array.from(n)
const calle = (clase, contorno, cruces = []) => ({ clase, contorno, cruces })
const casa = f(0, 0, 10, 0, 10, 8, 0, 8)

describe('la fachada mira a la calle', () => {
  it('el lado 0 es el más cercano a una calle, y el contorno sigue siendo el mismo', () => {
    const alNorte = distanciaACalle([calle(3, f(-50, 14, 50, 14))])
    expect([...fachadaALaCalle(casa, alNorte)]).toEqual([10, 8, 0, 8, 0, 0, 10, 0])
    const alSur = distanciaACalle([calle(3, f(-50, -6, 50, -6))])
    expect([...fachadaALaCalle(casa, alSur)]).toEqual([...casa])
  })
  it('un contorno que no es de cuatro lados se queda como está', () => {
    const p = f(0, 0, 10, 0, 10, 8, 5, 12, 0, 8)
    expect(fachadaALaCalle(p, distanciaACalle([calle(3, f(-50, 14, 50, 14))]))).toBe(p)
  })
  it('un camino o una vía de tren no son una calle', () => {
    expect(distanciaACalle([calle(5, f(-50, 1, 50, 1)), calle(7, f(-50, 1, 50, 1))])(0, 0)).toBe(99)
  })
})

describe('los pasos de cebra', () => {
  // Una T: la calle vertical muere en la horizontal.
  const te = [calle(3, f(-40, 0, 0, 0, 40, 0), [1]), calle(3, f(0, 0, 0, 40), [0])]
  const edificios = [{ contorno: f(5, 5, 12, 5, 12, 12, 5, 12) }]
  it('uno por ramal de cada cruce real', () => {
    const z = pasosDeCebra(te, edificios)
    expect(z).toHaveLength(3)
    for (const p of z) expect(Math.hypot(p.x, p.y)).toBeCloseTo(7.1, 1)
  })
  it('no se pintan en un cruce sin edificios alrededor', () => {
    expect(pasosDeCebra(te, [])).toEqual([])
  })
  it('dos ramales no son un cruce', () => {
    expect(pasosDeCebra([te[1]], edificios)).toEqual([])
  })
})

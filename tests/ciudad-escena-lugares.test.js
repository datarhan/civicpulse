import { describe, expect, it } from 'vitest'
import { asignaLugares } from '../src/ciudad/escena/lugares'

const pieza = (grupo, x, y, l = 10, uso = 'publico') => ({
  grupo,
  uso,
  contorno: Float32Array.from([x, y, x + l, y, x + l, y + l, x, y + l]),
})
const edificios = [pieza(1, 0, 0), pieza(1, 10, 0), pieza(2, 50, 0), pieza(3, 90, 0)]

describe('qué edificios son de un servicio', () => {
  it('un punto dentro de un edificio enciende todas sus piezas', () => {
    const m = asignaLugares(edificios, [{ servicio: 'gobierno', punto: [15, 5] }])
    expect([...m]).toEqual([[1, 'gobierno']])
  })
  it('un contorno enciende cada edificio cuyo centro queda dentro', () => {
    const contorno = [
      [45, -5],
      [120, -5],
      [120, 15],
      [45, 15],
      [45, -5],
    ]
    expect([...asignaLugares(edificios, [{ servicio: 'deporte', contorno }])]).toEqual([
      [2, 'deporte'],
      [3, 'deporte'],
    ])
  })
  it('dentro de un contorno, sólo los que el Catastro da como servicio público', () => {
    const contorno = [
      [-5, -5],
      [120, -5],
      [120, 15],
      [-5, 15],
    ]
    const mezcla = [pieza(1, 0, 0), pieza(2, 50, 0, 10, 'residencial'), pieza(3, 90, 0, 10, null)]
    expect([...asignaLugares(mezcla, [{ servicio: 'sociales', contorno }])]).toEqual([
      [1, 'sociales'],
    ])
  })
  it('un punto en la calle no enciende nada', () => {
    expect(asignaLugares(edificios, [{ servicio: 'cultura', punto: [30, 5] }]).size).toBe(0)
  })
})

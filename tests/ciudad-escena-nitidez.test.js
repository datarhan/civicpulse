import { describe, expect, it } from 'vitest'
import { regula } from '../src/ciudad/escena/nitidez'

/** Da `seg` segundos de imágenes de `ms` y devuelve los cambios. */
function corre(r, ms, seg) {
  const cambios = []
  for (let t = 0; t < seg * 1000; t += ms) {
    const n = r(ms)
    if (n) cambios.push(n)
  }
  return cambios
}

describe('la nitidez que aguanta el teléfono', () => {
  it('a 33,4 ms no toca nada, ni con un tirón suelto', () => {
    const r = regula(1.5, { minimo: 1 })
    expect(corre(r, 33.4, 60)).toEqual([])
    expect(r(200)).toBe(0)
    expect(corre(r, 33.4, 60)).toEqual([])
  })
  it('dos segundos malos seguidos bajan un escalón, y nunca pasa del mínimo', () => {
    expect(corre(regula(1.5, { minimo: 1 }), 47, 30)).toEqual([1.25, 1])
    expect(corre(regula(1.5, { minimo: 1.25 }), 47, 30)).toEqual([1.25])
    expect(corre(regula(1, { minimo: 1 }), 60, 30)).toEqual([])
  })
  it('un solo segundo malo no baja', () => {
    const r = regula(1.5, { minimo: 1 })
    corre(r, 16.7, 1)
    corre(r, 50, 1)
    expect(corre(r, 30, 20)).toEqual([])
  })
  it('una pausa para la cuenta sin borrarla: a ráfagas también baja', () => {
    const r = regula(1.5, { minimo: 1 })
    const cambios = []
    for (let i = 0; i < 3; i++) {
      cambios.push(...corre(r, 50, 1.5))
      r(900)
    }
    expect(cambios).toEqual([1.25])
  })
  it('sólo sube con tiempo de sobra demostrado, y no pasa de donde empezó', () => {
    const r = regula(1.5, { minimo: 1 })
    expect(corre(r, 47, 8)).toEqual([1.25, 1])
    expect(corre(r, 33.4, 60)).toEqual([])
    expect(corre(r, 16.7, 12)).toEqual([])
    expect(corre(r, 16.7, 60)).toEqual([1.25, 1.5])
  })
  it('si al subir vuelve a ir mal, baja y ya no insiste', () => {
    const r = regula(1.5, { minimo: 1.25 })
    corre(r, 47, 8)
    expect(corre(r, 16.7, 20)).toEqual([1.5])
    expect(corre(r, 47, 8)).toEqual([1.25])
    expect(corre(r, 16.7, 120)).toEqual([])
  })
})

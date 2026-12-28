import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { descodifica } from '../src/ciudad/formato'
import { asignaLugares } from '../src/ciudad/escena/lugares'
import { dentro, dentroDelTermino, parteVias } from '../src/ciudad/escena/trazado'

const D = 'public/data/ciudad/'
const lee = (tipo) => {
  const b = readFileSync(`${D}${tipo}.bin`)
  return descodifica(tipo, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const { termino, lugares } = JSON.parse(readFileSync(D + 'lugares.json', 'utf8'))
const plano = termino.flat()
const largo = (p) => {
  let l = 0
  for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
  return l
}

describe('lo que se enciende está en Riba-roja', () => {
  const cuadro = [0, 0, 10, 0, 10, 10, 0, 10]
  it('una calle que cruza el límite se parte, y su tramo de cruce queda fuera', () => {
    const v = { c: 3, p: [2, 5, 6, 5, 9, 5, 14, 5, 20, 5] }
    expect(parteVias([v], cuadro)).toEqual([
      { c: 3, suya: true, p: [2, 5, 6, 5, 9, 5] },
      { c: 3, suya: false, p: [9, 5, 14, 5, 20, 5] },
    ])
  })

  it('las calles publicadas: ni un vértice encendido fuera, ni un metro perdido', () => {
    const vias = lee('calles').map((c) => ({ c: c.clase, p: c.contorno }))
    const partes = parteVias(vias, plano)
    let miradas = 0
    for (const { suya, p } of partes)
      if (suya)
        for (let i = 0; i < p.length; i += 2) {
          miradas++
          expect(dentro(p[i], p[i + 1], plano)).toBe(true)
        }
    expect(miradas).toBeGreaterThan(5000)
    expect(partes.some((x) => !x.suya)).toBe(true)
    const suma = (l) => l.reduce((s, v) => s + largo(v.p), 0)
    expect(suma(partes)).toBeCloseTo(suma(vias), 0)
  })

  it('un parque sólo si cae entero dentro, y quedan bastantes', () => {
    const parques = lee('suelo').filter((s) => s.clase === 7)
    const suyos = parques.filter((s) => dentroDelTermino(s.contorno, plano))
    expect(suyos.length).toBeGreaterThan(15)
    expect(suyos.length).toBeLessThan(parques.length)
  })

  it('ningún lugar enciende una vivienda ni una nave de al lado', () => {
    const edificios = lee('edificios')
    const conContorno = lugares.filter((l) => l.contorno)
    const m = asignaLugares(edificios, conContorno)
    const usos = new Set(edificios.filter((e) => m.has(e.grupo)).map((e) => e.uso))
    expect(m.size).toBeGreaterThan(8)
    expect([...usos]).toEqual(['publico'])
  })
})

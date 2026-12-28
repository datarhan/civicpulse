import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { descodifica } from '../src/ciudad/formato'
import { mobiliario } from '../src/ciudad/escena/mobiliario'
import { dentro } from '../src/ciudad/escena/trazado'

const lee = (t) => {
  const b = readFileSync(`public/data/ciudad/${t}.bin`)
  return descodifica(t, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const [edificios, calles, suelo] = ['edificios', 'calles', 'suelo'].map(lee)
const m = mobiliario(edificios, calles, suelo, 3)

describe('farolas y árboles de calle', () => {
  it('hay miles y ninguno cae dentro de un edificio', () => {
    expect(m.length).toBeGreaterThan(5000)
    const celdas = new Map()
    for (const e of edificios) {
      const xs = e.contorno.filter((_, i) => i % 2 === 0)
      const ys = e.contorno.filter((_, i) => i % 2 === 1)
      for (let i = Math.floor(Math.min(...xs) / 50); i <= Math.max(...xs) / 50; i++)
        for (let j = Math.floor(Math.min(...ys) / 50); j <= Math.max(...ys) / 50; j++) {
          const k = `${i},${j}`
          celdas.set(k, [...(celdas.get(k) ?? []), e.contorno])
        }
    }
    let mirados = 0
    const malos = m.filter(({ x, y }) =>
      (celdas.get(`${Math.floor(x / 50)},${Math.floor(y / 50)}`) ?? []).some((c) => {
        mirados++
        return dentro(x, y, c)
      }),
    )
    expect(mirados).toBeGreaterThan(5000)
    expect(malos).toEqual([])
  })
  it('la misma semilla da lo mismo, y otra no', () => {
    expect(mobiliario(edificios, calles, suelo, 3)).toEqual(m)
    expect(mobiliario(edificios, calles, suelo, 4)).not.toEqual(m)
  })
})

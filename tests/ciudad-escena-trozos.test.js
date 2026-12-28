import { describe, expect, it } from 'vitest'
import { hasta, parte } from '../src/ciudad/escena/trozos'

const N = 1000
const pos = new Float32Array(N * 9)
{
  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < N; i++) {
    const x = r() * 9000
    const z = r() * 12000
    for (let v = 0; v < 3; v++) pos.set([x + r() * 20, r() * 30, z + r() * 20], i * 9 + v * 3)
  }
}
const tris = (l) =>
  l
    .flatMap((t) =>
      Array.from({ length: t.indice.length / 3 }, (_, i) =>
        [...t.indice.slice(i * 3, i * 3 + 3)].join(),
      ),
    )
    .sort()
const lejos = (t, i) =>
  Math.hypot(pos[i * 3] - t.centro[0], pos[i * 3 + 1] - t.centro[1], pos[i * 3 + 2] - t.centro[2])

describe('una malla partida en trozos', () => {
  it('no pierde ni repite ningún triángulo', () => {
    const T = parte(pos, null, 8)
    expect(T).toHaveLength(8)
    expect(tris(T)).toEqual(
      Array.from({ length: N }, (_, i) => [i * 3, i * 3 + 1, i * 3 + 2].join()).sort(),
    )
  })
  it('respeta un índice ya hecho', () => {
    expect(tris(parte(pos, [0, 1, 2, 9, 10, 11, 2, 1, 0], 2))).toEqual([
      '0,1,2',
      '2,1,0',
      '9,10,11',
    ])
  })
  it('la esfera de cada trozo contiene sus vértices, con el margen pedido', () => {
    let peor = -Infinity
    for (const t of parte(pos, null, 8, 34))
      for (const i of t.indice) peor = Math.max(peor, lejos(t, i) - (t.radio - 34))
    expect(peor).toBeLessThanOrEqual(0.01)
    expect(peor).toBeGreaterThan(-1)
  })
  it('salen parejos y más pequeños que el todo', () => {
    const todo = parte(pos, null, 1)[0]
    for (const t of parte(pos, null, 8)) {
      expect(t.indice).toHaveLength(375)
      expect(t.radio).toBeLessThan(todo.radio * 0.75)
    }
  })
  it('una malla vacía o de un triángulo no falla', () => {
    expect(parte(new Float32Array(0), null, 8)).toHaveLength(0)
    expect(parte(pos.slice(0, 9), null, 8)).toHaveLength(1)
  })
  it('un edificio que aún no existe no se dibuja', () => {
    for (const t of parte(pos, null, 8))
      for (const v of [0, 3, 900, 1500, N * 3])
        expect(hasta(t.indice, v)).toBe(t.indice.filter((i) => i < v).length)
    expect(hasta(new Uint32Array(0), 9)).toBe(0)
  })
})

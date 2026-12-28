/** El puente nuevo: por encima va la calzada, y ninguna acera que él no tenga. */
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { creaCalles } from '../src/ciudad/escena/calles'
import { creaMundo } from '../src/ciudad/escena/mundo'
import { descodifica } from '../src/ciudad/formato'

const lee = (f) => readFileSync(`public/data/ciudad/${f}`)
const ficheros = {
  lugares: JSON.parse(lee('lugares.json')),
  ...Object.fromEntries(
    ['edificios', 'calles', 'suelo', 'relieve', 'inundacion'].map((t) => [
      t,
      descodifica(t, new Uint8Array(lee(`${t}.bin`)).buffer),
    ]),
  ),
}

describe('el puente nuevo', () => {
  const esc = new THREE.Scene()
  const m = { ...creaMundo(ficheros, {}), esc, conGris: (x) => x }
  creaCalles(m)
  /** Lo que se alzan las cintas de un color sobre el tablero, lejos de sus extremos. */
  const cinta = (color) => {
    const c = new THREE.Color(color).getHex()
    return esc.children.filter((x) => x.material.color.getHex() === c)
  }
  const sobre = (color) => {
    const { a, b, y } = m.TAB
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    return cinta(color)
      .flatMap((x) => {
        const p = x.geometry.attributes.position
        return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)])
      })
      .filter(([x, h, z]) => {
        const t = (x - a[0]) * u[0] + (z - a[1]) * u[1]
        const d = Math.abs((x - a[0]) * u[1] - (z - a[1]) * u[0])
        return t > 8 && t < l - 8 && d < 9 && h > m.alt(x, z) - 1
      })
      .map(([, h]) => h - y)
  }

  it('lleva la calzada, a la altura para la que está hecho el modelo', () => {
    const h = sobre('#4d5056')
    expect(h.length).toBeGreaterThan(6)
    for (const v of h) expect(v).toBeCloseTo(1.21, 2)
  })

  it('no lleva las aceras del dibujo, ni colgando por debajo', () => {
    for (const color of ['#6d685f', '#b8ad9b', '#d9d2c2']) {
      expect(cinta(color), color).toHaveLength(1)
      expect(sobre(color), color).toEqual([])
    }
  })
})

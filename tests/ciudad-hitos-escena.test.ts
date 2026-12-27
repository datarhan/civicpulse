/** Cómo se asientan los monumentos en la escena, con los ficheros servidos. */
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { alarga, asiento, mallaDe, masCerca, sustituido } from '../src/ciudad/escena/hitos'
import { type Hito, descodificaHitos } from '../src/ciudad/hitos'

const H = descodificaHitos(new Uint8Array(readFileSync('public/data/ciudad/hitos.bin')).buffer)
const cual = (n: string) => H.hitos.findIndex((h) => h.nombre === n)
const malla = (n: string) => {
  const g = mallaDe(H, cual(n))
  g.computeBoundingBox()
  return g
}
const TAB = { a: [0, 0], b: [0, 100], y: 60 }
const en9 = () => [7, 8, 0.5]
const con = (alt: (x: number, z: number) => number) => ({ alt, TAB, en9, s9: () => 0 })

describe('un monumento en la escena', () => {
  it('el norte queda en −z: el frente de la iglesia mira al este', () => {
    const h = H.hitos[cual("Església de l'Assumpció")]
    const g = malla(h.nombre)
    const p = g.attributes.position
    const mundo = (i: number) => p.getX(i) * Math.cos(h.giro) + p.getZ(i) * Math.sin(h.giro)
    const este = (f: (y: number) => boolean) => {
      const v = Array.from({ length: p.count }, (_, i) => i).filter((i) => f(p.getY(i)))
      return v.reduce((s, i) => s + mundo(i), 0) / v.length
    }
    // Las cruces de las torres, más altas que la linterna, y todo lo demás.
    expect(este((y) => y > 32.8)).toBeGreaterThan(este((y) => y < 10) + 8)
  })

  it('en una cuesta se asienta en el suelo medio, y el zócalo llega al más bajo', () => {
    const cuesta = (x: number, z: number) => 80 + 0.1 * (x + z)
    for (const n of ['Castell de Riba-roja', 'Ayuntamiento', "Església de l'Assumpció"]) {
      const h = H.hitos[cual(n)]
      const g = malla(n)
      const s = asiento(h, g.boundingBox, con(cuesta))
      const p = alarga(g, s.zocalo).attributes.position
      let abajo = Infinity
      for (let i = 0; i < p.count; i++) {
        const [x, z] = [
          h.x + p.getX(i) * Math.cos(h.giro) + p.getZ(i) * Math.sin(h.giro),
          -h.y - p.getX(i) * Math.sin(h.giro) + p.getZ(i) * Math.cos(h.giro),
        ]
        if (p.getY(i) < 0.02) abajo = Math.min(abajo, cuesta(x, z) - (s.y + p.getY(i)))
        // Lo más enterrado de una puerta: el desnivel de media planta.
        expect(cuesta(x, z) - s.y, n).toBeLessThan(5.5)
      }
      expect(abajo, n).toBeGreaterThan(-0.3)
    }
  })

  it('el puente nuevo va de punta a punta del tablero, y las paradas sobre la vía', () => {
    const g = malla('Pont Nou')
    const s = asiento(
      H.hitos[cual('Pont Nou')],
      g.boundingBox,
      con(() => 0),
    )
    expect(s).toMatchObject({ x: 0, z: 50, y: 60 })
    const { max, min } = g.boundingBox!
    expect((max.x - min.x) * s.estira!).toBeCloseTo(100, 3)
    const m = H.hitos[cual('Metro Masia de Traver')]
    expect(
      asiento(
        m,
        malla(m.nombre).boundingBox,
        con(() => 40),
      ),
    ).toEqual({
      x: 7,
      z: 8,
      y: 40.3,
      giro: 0.5,
    })
  })

  it('tocar el patio del castillo es tocar el castillo', () => {
    const h = H.hitos[cual('Castell de Riba-roja')]
    const m = new THREE.Mesh(
      malla(h.nombre),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    )
    // El centro de la explanada, entre las dos naves.
    const desde = new THREE.Vector3(-380 - h.x, 100, -(3728 - h.y))
    const toca = new THREE.Raycaster(desde, new THREE.Vector3(0, -1, 0)).intersectObject(m)
    expect(toca.length).toBeGreaterThan(0)
    expect(toca[0].point.y).toBeCloseTo(3, 2)
  })

  it('una parada va al punto de la vía más cercano, no a la esquina más cercana', () => {
    // Un tramo recto de cien metros: la parada está a la mitad, no en una punta.
    const via = [
      [0, 0, 0],
      [100, 0, 100],
      [100, 50, 150],
    ]
    expect(masCerca(via, 45, 8)).toBeCloseTo(45, 6)
    expect(masCerca(via, 108, 30)).toBeCloseTo(130, 6)
    expect(masCerca(via, -20, 3)).toBe(0)
  })

  it('el puente viejo deja paso por debajo de sus arcos', () => {
    const h = H.hitos[cual('Pont Vell')]
    const s = asiento(
      h,
      malla('Pont Vell').boundingBox,
      con(() => 50),
    )
    // La clave de los arcos está 1,7 m por debajo del tablero.
    expect(s.y - 1.7 - 50).toBeGreaterThan(1.4)
  })

  it('sin fichero no se quita ningún edificio; con él, por su centro', () => {
    const h = {
      oculta: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      ],
    } as unknown as Hito
    expect(sustituido(5, 5, null)).toBe(false)
    expect(sustituido(5, 5, { hitos: [h] })).toBe(true)
    // Otra pieza del mismo edificio, con el centro fuera, se queda.
    expect(sustituido(15, 5, { hitos: [h] })).toBe(false)
  })
})

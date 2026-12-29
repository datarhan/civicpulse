/** La cámara de las torres: todo dentro del hueco, y sin quedarse más lejos de lo que hace falta. */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { encaja } from '../src/ciudad/escena/encaja.js'

const puntos = [
  [0, 0, 0],
  [900, 200, 100],
  [-300, 40, 700],
  [400, 320, -500],
]
const CASOS = [
  { w: 1160, h: 500, fov: 30, a: 2.3, p: 1.1, hueco: [190, 820, 100, 410] },
  { w: 351, h: 500, fov: 40, a: -1.15, p: 0.9, hueco: [8, 343, 150, 290] },
]

describe('encaja', () => {
  it.each(CASOS)('a $w px todos los puntos caen en el hueco, y tocan dos bordes', (o) => {
    const c = new THREE.Vector3(...encaja(puntos, o))
    const cam = new THREE.PerspectiveCamera(o.fov, o.w / o.h, 1, 1e5)
    cam.position.copy(c)
    const { a, p } = o
    const haciaAtras = new THREE.Vector3(
      Math.sin(p) * Math.sin(a),
      Math.cos(p),
      Math.sin(p) * Math.cos(a),
    )
    cam.lookAt(c.clone().sub(haciaAtras))
    cam.updateMatrixWorld()
    const v = puntos.map((q) => {
      const x = new THREE.Vector3(...q).project(cam)
      return [((x.x + 1) / 2) * o.w, ((1 - x.y) / 2) * o.h]
    })
    const [xs, ys] = [v.map((q) => q[0]), v.map((q) => q[1])]
    const sobra = [
      Math.min(...xs) - o.hueco[0],
      o.hueco[1] - Math.max(...xs),
      Math.min(...ys) - o.hueco[2],
      o.hueco[3] - Math.max(...ys),
    ]
    for (const s of sobra) expect(s).toBeGreaterThan(-0.01)
    expect(Math.min(sobra[0] + sobra[1], sobra[2] + sobra[3])).toBeLessThan(0.01)
  })
})

// @vitest-environment happy-dom
/** El vuelo a las torres: dónde acaba, y que al llegar no se mueva más, haya la cuesta que haya. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { creaCamara } from '../src/ciudad/escena/camara.js'

const alt = (x, z) => 100 + x / 40 - z / 60
let m
let camara

function monta(quieto) {
  const lienzo = document.createElement('canvas')
  const caja = document.createElement('div')
  caja.append(lienzo)
  document.body.append(caja)
  m = {
    cam: new THREE.PerspectiveCamera(30, 2, 1, 1e5),
    renderer: { domElement: lienzo, shadowMap: {} },
    alt,
    CENTRO: { x: 0, z: 0 },
    celda: { en: () => [] },
    suelo: [],
    lugares: [],
    movil: false,
    quieto,
    luz: { sol: new THREE.DirectionalLight(), dirSol: new THREE.Vector3(1, 1, 1) },
    est: { y: 2025 },
    caja,
    pinta() {},
  }
  camara = creaCamara(m)
  camara.vista(0, 0, 2000, -1, 1)
}
beforeEach(() => vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] }))
afterEach(() => {
  camara.destruye()
  vi.useRealTimers()
})

const META = [1500, 900, -1200]
const lejos = () => m.cam.position.distanceTo(new THREE.Vector3(...META))

describe('el vuelo a las torres', () => {
  it.each([true, false])('acaba en su sitio y ahí se queda (sin movimiento: %s)', (quieto) => {
    monta(quieto)
    camara.vuelaDesde(META, 2.3, 1.1)
    expect(camara.viajando()).toBe(!quieto)
    for (let n = 0; n < 200; n++) {
      vi.advanceTimersByTime(16)
      camara.paso(0.016)
    }
    expect(camara.viajando()).toBe(false)
    expect(lejos()).toBeLessThan(2)
    const v = m.cam.position.clone().sub(camara.ctl.target)
    expect(Math.atan2(v.x, v.z)).toBeCloseTo(2.3, 2)
    expect(Math.acos(v.y / v.length())).toBeCloseTo(1.1, 2)
  })
  it('acercar un paso no es un viaje: los letreros no se esconden', () => {
    monta(false)
    camara.enfoca('acerca')
    expect(camara.volando()).toBe(true)
    expect(camara.viajando()).toBe(false)
  })
})

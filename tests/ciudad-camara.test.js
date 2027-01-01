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
    alRozar: vi.fn(),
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

describe('con el dedo', () => {
  const lienzo = () => m.renderer.domElement
  const dedo = (que, x, y, mas = {}) =>
    lienzo().dispatchEvent(
      new PointerEvent(que, {
        pointerType: 'touch',
        pointerId: 1,
        isPrimary: true,
        clientX: x,
        clientY: y,
        bubbles: true,
        ...mas,
      }),
    )
  const toca = () => (dedo('pointerdown', 50, 50), dedo('pointerup', 51, 50))
  beforeEach(() => {
    monta(false)
    lienzo().setPointerCapture = lienzo().releasePointerCapture = () => {}
  })

  it('la página se desplaza hasta que se toca la ciudad, y otra vez al tocar fuera', () => {
    expect(lienzo().style.touchAction).toBe('pan-y')
    toca()
    expect(lienzo().style.touchAction).toBe('none')
    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
    )
    expect(lienzo().style.touchAction).toBe('pan-y')
  })

  it('pasar de largo ni la activa ni corta el vuelo, y avisa una vez', () => {
    camara.enfoca('casco')
    dedo('pointerdown', 50, 50)
    dedo('pointermove', 51, 40)
    dedo('pointercancel', 51, 30)
    expect(lienzo().style.touchAction).toBe('pan-y')
    expect(camara.volando()).toBe(true)
    expect(m.alRozar).toHaveBeenCalledTimes(1)
  })

  it('arrastrar de lado sí corta el vuelo', () => {
    camara.enfoca('casco')
    dedo('pointerdown', 50, 50)
    dedo('pointermove', 80, 52)
    expect(camara.volando()).toBe(false)
  })

  it('con el ratón no cambia nada: pulsar corta el vuelo', () => {
    camara.enfoca('casco')
    dedo('pointerdown', 50, 50, { pointerType: 'mouse' })
    expect(camara.volando()).toBe(false)
    expect(m.alRozar).not.toHaveBeenCalled()
    dedo('pointerup', 50, 50, { pointerType: 'mouse' })
    expect(lienzo().style.touchAction).toBe('pan-y')
  })

  it('al pellizcar, el segundo dedo ni la activa ni avisa', () => {
    dedo('pointerdown', 50, 50)
    dedo('pointerdown', 90, 50, { pointerId: 2, isPrimary: false })
    dedo('pointerup', 50, 50)
    expect(lienzo().style.touchAction).toBe('pan-y')
    expect(m.alRozar).not.toHaveBeenCalled()
  })
})

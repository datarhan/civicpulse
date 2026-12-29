// @vitest-environment happy-dom
/**
 * Los letreros de las torres con el DOM delante: que cada uno diga lo de su torre, y que se
 * aparten de un panel que se abre aunque la ciudad no deje de pintarse, como pasa con tráfico.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { creaRotulosPar } from '../src/ciudad/escena/rotulos-par.js'

const FILAS = [
  { id: 'gobierno', nombre: 'Gobierno', dif: '+1,5 M€', real: 100, central: 900 },
  { id: 'parques', nombre: 'Parques', dif: '−1,2 M€', real: 700, central: 100 },
]
const rect = (left, right, top, bottom) => () => ({ left, right, top, bottom })
let r
let marco
let viaja

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(120)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(28)
  vi.useFakeTimers({ toFake: ['performance'] })
  viaja = false
  marco = document.createElement('div')
  marco.className = 'cp-ciudad__marco'
  const caja = document.createElement('div')
  marco.append(caja)
  document.body.append(marco)
  caja.getBoundingClientRect = rect(0, 1000, 0, 500)
  Object.defineProperties(caja, { clientWidth: { value: 1000 }, clientHeight: { value: 500 } })
  const torre = (id, x) => ({ id, x, y: 300, i: x - 20, d: x + 20, s: 300, f: 400 })
  r = creaRotulosPar(
    { caja, movil: false, pinta() {}, camara: { dist: () => 3000, viajando: () => viaja } },
    { enPantalla: () => [torre('gobierno', 200), torre('parques', 700)], elegido: () => null },
    () => {},
  )
  r.pon(FILAS)
  r.paso()
})
afterEach(() => {
  r.destruye()
  marco.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const letrero = (id) => marco.querySelector(`.cp-ciudad__pares > [data-par="${id}"]`)

describe('los letreros de las torres', () => {
  it('cada uno dice el nombre y la cifra de su torre, y su tallo baja hasta ella', () => {
    expect(r.aLaVista().sort()).toEqual(['gobierno', 'parques'])
    for (const [f, x] of [
      [FILAS[0], 200],
      [FILAS[1], 700],
    ]) {
      const e = letrero(f.id)
      expect(e.textContent).toBe(f.nombre + f.dif)
      const [a, b] = e.style.transform.match(/[\d.-]+px/g).map(parseFloat)
      expect(a - 60 + parseFloat(e.style.getPropertyValue('--pie'))).toBe(x)
      expect(b + parseFloat(e.style.getPropertyValue('--tallo'))).toBe(300)
    }
  })
  it('pintando sin parar, se apartan del panel que se abre y vuelven cuando se cierra', () => {
    const panel = document.createElement('aside')
    panel.className = 'cp-ciudad__cristal'
    panel.getBoundingClientRect = rect(0, 400, 0, 500)
    marco.append(panel)
    vi.advanceTimersByTime(301)
    r.paso()
    expect(r.aLaVista()).toEqual(['parques'])
    expect(r.fuera()).toEqual(['gobierno'])
    expect(letrero('gobierno').style.visibility).toBe('hidden')
    expect(marco.querySelector('.cp-ciudad__fuera').textContent).toBe('Gobierno+1,5 M€')
    panel.remove()
    vi.advanceTimersByTime(301)
    r.paso()
    expect(r.aLaVista().sort()).toEqual(['gobierno', 'parques'])
    expect(r.fuera()).toEqual([])
  })
  it('en un vuelo largo no se enseñan', () => {
    viaja = true
    r.paso()
    expect(letrero('gobierno').parentElement.style.opacity).toBe('0')
    viaja = false
    r.paso()
    expect(letrero('gobierno').parentElement.style.opacity).toBe('1')
  })
})

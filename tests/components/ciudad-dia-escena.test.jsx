/**
 * La página y la escena de «Un día», con una escena de mentira que lleva el reloj como la de
 * verdad: lo que se mira es en qué orden se le dicen las cosas al ir y volver entre modos.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../../src/i18n'
import { invalidateSnapshots } from '../../src/lib/snapshot-store'
import Ciudad from '../../src/pages/Ciudad'

window.happyDOM.setViewport({ width: 1280 })
vi.mock('../../src/flags', async (o) => ({ ...(await o()), CIUDAD_IA_ENABLED: true }))

let api
let dicho
vi.mock('../../src/ciudad/escena/indice', () => ({
  montaCiudad: async (caja, ficheros, { alReloj }) => {
    const r = { datos: null, dia: 1, min: 560, v: 0 }
    const dice = () => r.datos && alReloj(Math.floor(r.min), r.dia)
    const suyo = {
      estado: () => ({ edificiosDibujados: 1, monumentos: 1 }),
      reloj: () => (r.datos ? { dia: r.dia, min: r.min } : undefined),
      ponDia(d, x) {
        dicho.push(['ponDia', !!d])
        r.datos = d
        if (d) r.dia = x
        dice()
      },
      ponReloj(a, v) {
        dicho.push(['ponReloj', a, v])
        r.v = v
        if (a !== null) r.min = a
        dice()
      },
      ponPares(p) {
        dicho.push(['ponPares', !!p])
      },
      pasan(segundos) {
        r.min += r.v * segundos
        dice()
      },
    }
    api = new Proxy(suyo, {
      get: (o, k) => o[k] ?? (k === 'then' ? undefined : () => {}),
    })
    return api
  },
}))

const pideAntes = HTMLCanvasElement.prototype.getContext
let espera
beforeEach(() => {
  dicho = []
  espera = null
  HTMLCanvasElement.prototype.getContext = () => ({
    getExtension: () => null,
    getParameter: () => 16384,
  })
  globalThis.fetch = vi.fn(async (input) => {
    const ruta = String(input)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]
    if (espera && /-dia/.test(ruta)) await espera
    if (ruta === '/data/promises.json') return new Response('{"frozenUntil":null}')
    return new Response(readFileSync(resolve('public', `.${ruta}`)))
  })
})
afterEach(() => {
  cleanup()
  HTMLCanvasElement.prototype.getContext = pideAntes
  localStorage.clear()
  invalidateSnapshots()
})

const modo = (k) => fireEvent.click(document.querySelector(`[data-ciudad="${k}"]`))
const hora = () => document.querySelector('[data-hora]').textContent
const dia = () => document.querySelector('.cp-ciudad__dias [aria-pressed="true"]').textContent
const anda = () =>
  document.querySelector('.cp-ciudad__andar').getAttribute('aria-label') === 'Parar el reloj'
const puesta = () => vi.waitFor(() => expect(document.querySelector('#horarios')).not.toBeNull())
async function pinta(busca = '') {
  localStorage.setItem('cp:lang', 'es')
  render(
    <MemoryRouter initialEntries={[`/laboratorio/ciudad${busca}`]}>
      <LocaleProvider>
        <Ciudad />
      </LocaleProvider>
    </MemoryRouter>,
  )
  await vi.waitFor(
    () => expect(document.querySelector('[data-escena]').dataset.fase).toBe('lista'),
    10_000,
  )
}

it('al volver al día, si el botón dice que anda, la escena anda', async () => {
  await pinta()
  modo('dia')
  await puesta()
  act(() => api.pasan(100))
  modo('real')
  modo('dia')
  await puesta()
  const antes = hora()
  expect(anda()).toBe(true)
  // Al ritmo de verdad: un minuto tarda sesenta segundos.
  act(() => api.pasan(61))
  expect(hora()).not.toBe(antes)
}, 20_000)

it('parar antes de que lleguen los ficheros no cambia el día', async () => {
  await pinta()
  let suelta
  espera = new Promise((r) => (suelta = r))
  modo('dia')
  const antes = [dia(), hora()]
  fireEvent.click(document.querySelector('.cp-ciudad__andar'))
  expect([dia(), hora()]).toEqual(antes)
  suelta()
  await puesta()
  expect([dia(), hora()]).toEqual(antes)
}, 20_000)

it('del día a la IA, primero se deja el día y luego se va a las torres; y al revés', async () => {
  await pinta()
  modo('ia')
  await vi.waitFor(() => expect(document.querySelector('[data-ciudad-ia="lista"]')).not.toBeNull())
  modo('dia')
  await puesta()
  dicho = []
  modo('ia')
  const orden = dicho.map((x) => x.slice(0, 2).join())
  expect(orden.indexOf('ponDia,false')).toBeGreaterThanOrEqual(0)
  expect(orden.indexOf('ponPares,true')).toBeGreaterThan(orden.indexOf('ponDia,false'))
  dicho = []
  modo('dia')
  const vuelta = dicho.map((x) => x.slice(0, 2).join())
  expect(vuelta.indexOf('ponPares,false')).toBeGreaterThanOrEqual(0)
  expect(vuelta.indexOf('ponDia,true')).toBeGreaterThan(vuelta.indexOf('ponPares,false'))
}, 20_000)

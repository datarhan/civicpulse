import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Escena from '../../src/components/ciudad/Escena'

const montaCiudad = vi.hoisted(() => vi.fn())
vi.mock('../../src/ciudad/escena/indice', () => ({ montaCiudad }))
vi.mock('../../src/ciudad/formato', () => ({ descodifica: () => ({}) }))
vi.mock('../../src/ciudad/hitos', () => ({ descodificaHitos: () => null }))

/** `con` dice si el navegador tiene tarjeta gráfica: sin ella sólo da contexto si se le fuerza. */
let con
beforeEach(() => {
  montaCiudad.mockReset().mockRejectedValue(new Error('aquí no se dibuja'))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    json: async () => ({}),
    arrayBuffer: async () => new ArrayBuffer(0),
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((_, o) =>
    con || !o?.failIfMajorPerformanceCaveat
      ? { getParameter: () => 16384, getExtension: () => null }
      : null,
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const nada = () => {}
const pinta = () =>
  render(
    <Escena
      anio={2025}
      capas={{ relieve: true, vida: false }}
      luz="dia"
      alCambiarFase={nada}
      alMontar={nada}
      alTocar={nada}
    />,
  )

it('sin tarjeta gráfica, si se pide dibujarla, se pide la ligera', async () => {
  con = false
  pinta()
  fireEvent.click(await screen.findByRole('button', { name: 'Dibujar la ciudad de todos modos' }))
  await waitFor(() => expect(montaCiudad).toHaveBeenCalled())
  expect(montaCiudad.mock.calls[0][2].software).toBe(true)
})

it('con ella, la completa', async () => {
  con = true
  pinta()
  await waitFor(() => expect(montaCiudad).toHaveBeenCalled())
  expect(montaCiudad.mock.calls[0][2].software).toBe(false)
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { SolicitudesEnviadas } from '../src/pages/reportajes/ConteoVisitantes'
import conteo from '../public/data/reportajes/conteo-visitantes.json'

/**
 * «Hoy» es un día de Riba-roja, no de Greenwich. El bloque de solicitudes lo
 * sacaba de `toISOString()`, que da el día UTC: entre la medianoche y la una
 * (las dos en verano) de la hora de allí, la página contaba los plazos con el
 * día de ayer, y una solicitud que venció ayer seguía diciendo «vence el …».
 *
 * La fila es la real de la Secretaría de Estado (registro 2026015109), cuyo
 * plazo termina el 9 de diciembre de 2026. A las 00:30 del 10 en Riba-roja
 * (23:30 UTC del 9) ya terminó.
 */
const fila = conteo.solicitudes.items.find((i) => i.registro === '2026015109')

afterEach(() => {
  vi.useRealTimers()
})

function pinta(instante) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(instante))
  return renderToStaticMarkup(
    <MemoryRouter>
      <SolicitudesEnviadas bloque={{ ...conteo.solicitudes, items: [fila] }} />
    </MemoryRouter>,
  )
}

describe('SolicitudesEnviadas cuenta los plazos con el día de Riba-roja', () => {
  it('la fila de la prueba es la que vence el 9 de diciembre', () => {
    expect(fila).toBeTruthy()
    expect(pinta('2026-12-09T10:00:00Z')).toContain('vence el 9 de diciembre de 2026')
  })

  it('a las 00:30 del 10 en Riba-roja (23:30 UTC del 9) ya no dice «vence»', () => {
    const html = pinta('2026-12-09T23:30:00Z')
    expect(html).not.toContain('vence el 9 de diciembre de 2026')
    expect(html).toContain('terminó el 9 de diciembre de 2026')
  })
})

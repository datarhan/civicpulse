/**
 * /empleo-publico · un proceso con el plazo reabierto: la tarjeta lo dice y
 * enlaza el documento, sin ninguna fecha ni «Plazo cerrado».
 */
import { afterEach, describe, it, expect } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import PlazoSolicitudes from '../src/components/EmpleoPublico/PlazoSolicitudes'

afterEach(cleanup)

const pinta = (reapertura) =>
  render(
    <PlazoSolicitudes
      plazo={null}
      motivo="reabierto"
      reapertura={reapertura}
      hoy="2026-12-14"
      de="https://www.ribarroja.es/p"
    />,
  ).container

describe('plazo reabierto', () => {
  it('lo dice, enlaza el documento y no da ninguna fecha', () => {
    const c = pinta({ url: 'https://www.ribarroja.es/r.pdf', literal: 'x' })
    expect(c.textContent).toMatch(/reabrir/)
    expect(c.textContent).not.toMatch(/cerrado|\d{4}/)
    expect(c.querySelector('a').getAttribute('href')).toBe('https://www.ribarroja.es/r.pdf')
    expect(c.querySelector('[data-motivo="reabierto"]')).not.toBeNull()
  })

  it('sin documento o con una URL que no es http, el texto va sin enlace', () => {
    for (const r of [null, { url: 'javascript:alert(1)', literal: 'x' }]) {
      const c = pinta(r)
      expect(c.textContent).toMatch(/reabrir/)
      expect(c.querySelector('a')).toBeNull()
      cleanup()
    }
  })
})

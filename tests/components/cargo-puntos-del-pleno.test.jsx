import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import CargoDetalle from '../../src/pages/CargoDetalle'
import { CATALOGUE, LocaleProvider } from '../../src/i18n'
import { installFetchMock } from '../setup/mockFetch'

/**
 * /cargos/:slug · la lista de puntos no dice que los llevó su concejalía.
 *
 * La ficha de un concejal listaba una moción del grupo de la oposición bajo
 * «Asuntos llevados al pleno por sus concejalías». Quién propone un punto no
 * consta: el área se deduce del título.
 */
const SLUG = 'ana-prueba'

function monta(lang) {
  localStorage.setItem('cp:lang', lang)
  installFetchMock({
    '/data/officials.json': {
      generatedAt: '2026-04-20T00:00:00Z',
      officials: [
        {
          slug: SLUG,
          name: 'Ana Prueba',
          role: 'concejal',
          party: 'PSOE',
          portfolios: ['Urbanismo'],
          photoUrl: '',
        },
      ],
    },
    '/data/promises.json': { items: [] },
    '/data/plenos-agendas.json': {
      plenos: [
        {
          id: 'p1',
          date: '2026-12-14',
          title: 'Sesión',
          agenda: [
            { number: 1, title: 'URBANISMO, Plan parcial', departmentSlug: 'urbanismo' },
            { number: 3, title: 'GESTIÓN TRIBUTARIA, Impuesto', departmentSlug: 'urbanismo' },
            {
              number: 2,
              title: 'Moción del Grupo Municipal Popular sobre urbanismo',
              departmentSlug: 'urbanismo',
            },
          ],
        },
        {
          id: 'p0',
          date: '2023-02-13',
          title: 'Sesión',
          agenda: [{ number: 1, title: 'URBANISMO, Antiguo', departmentSlug: 'urbanismo' }],
        },
      ],
    },
    '/data/pleno-votes.json': { items: [] },
    '/data/quejas.json': { stats: { total: 0 }, items: [] },
    '/data/tenders.json': { contracts: [] },
  })
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[`/cargos/${SLUG}`]}>
        <Routes>
          <Route path="/cargos/:slug" element={<CargoDetalle />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  )
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe.each(['es', 'ca'])('puntos del pleno en la ficha de un cargo · %s', (lang) => {
  it('lista y cuenta sólo los que quedan, y la nota dice cómo se eligen', async () => {
    monta(lang)
    await screen.findByText('URBANISMO, Plan parcial')
    expect(screen.queryByText(/Moción del Grupo/)).toBeNull()
    expect(screen.queryByText('URBANISMO, Antiguo')).toBeNull()
    expect(screen.queryByText('GESTIÓN TRIBUTARIA, Impuesto')).toBeNull()

    const rotulo = screen.getByText(CATALOGUE[lang]['cargos.detalle.stat.agendaItems'])
    expect(rotulo.parentElement.textContent).toMatch(/1/)

    expect(CATALOGUE[lang]['cargos.detalle.agenda.title']).not.toMatch(/llevad|portat/i)
    const texto = document.body.textContent
    expect(texto).not.toMatch(/proponente|proposant/)
    expect(texto).toMatch(lang === 'es' ? /17 de junio de 2023/ : /17 de juny del? 2023/)
    expect(texto).not.toMatch(/\{fecha\}/)
    // La nota de residuos es para quien tiene un área de medio ambiente.
    expect(texto).not.toContain(CATALOGUE[lang]['cargos.detalle.agenda.nota.residuos'])
  })
})

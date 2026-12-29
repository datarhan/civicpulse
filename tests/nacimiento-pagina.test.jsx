/**
 * Un nacimiento publicado lleva sólo el año, y `new Date('1966T12:00:00')` es el 1
 * de enero: la cronología habría dado a doce cargos una fecha de nacimiento falsa.
 */
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { ReportSectionRenderer } from '../src/components/journalist'
import { anyoDeNacimiento, formatEventDate } from '../src/components/journalist/Sections'

describe('el año de nacimiento en la página', () => {
  it('un año se pinta como año, y una fecha como fecha', () => {
    expect(formatEventDate('1950')).toBe('1950')
    expect(formatEventDate('2023-06-17')).toBe('17 jun 2023')
    expect(anyoDeNacimiento('1950-08-03')).toBe('1950')
  })

  it('la cronología no le inventa día ni mes', () => {
    const section = {
      kind: 'timeline',
      payload: {
        events: [
          { date: '2023-06-17', label: 'Toma de posesión', sourceIds: [] },
          { date: '1950', label: 'Nace en Valencia', sourceIds: [] },
        ],
      },
    }
    const { container } = render(<ReportSectionRenderer section={section} sourceMap={{}} />)
    const t = container.textContent
    expect(t).toContain('1950')
    expect(t).not.toMatch(/1 ene/)
    expect(t.indexOf('Nace en Valencia')).toBeLessThan(t.indexOf('Toma de posesión'))
  })
})

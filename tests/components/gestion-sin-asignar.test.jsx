import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { LibroGestion } from '../../src/components/eficiencia/LibroGestion'
import { PanelMunicipal } from '../../src/components/eficiencia/PanelMunicipal'
import { LocaleProvider } from '../../src/i18n'
import { indexarSinAsignar } from '../../src/hooks/useCompetencias'

const ID = 'pendiente-de-aplicar'
const municipales = JSON.parse(
  readFileSync('public/data/indicadores.json', 'utf8'),
).municipales.filter((m) => m.id === ID)
const motivos = indexarSinAsignar({ sinAsignar: [{ clave: ID, motivo: 'Motivo publicado.' }] })

const pinta = (el) =>
  render(
    <MemoryRouter>
      <LocaleProvider>{el}</LocaleProvider>
    </MemoryRouter>,
  ).container

describe('un indicador sin cargo asignado', () => {
  it('la tabla enlaza a la ficha, y la ficha dice el motivo', () => {
    expect(municipales).toHaveLength(1)
    const libro = pinta(<LibroGestion municipales={municipales} sinAsignar={motivos} conNombres />)
    expect(libro.querySelector('.cp-c-responde a').getAttribute('href')).toBe(`#m-${ID}`)
    const panel = pinta(<PanelMunicipal municipales={municipales} sinAsignar={motivos} />)
    expect(panel.textContent).toContain('Sin cargo asignado. Motivo publicado.')
  })

  it('con cargo asignado no se pinta el motivo', () => {
    const competencias = new Map([
      [
        ID,
        { clave: ID, oficial: 'x', nombre: 'X', cargo: 'C', partido: 'P', confianza: 'literal' },
      ],
    ])
    const panel = pinta(
      <PanelMunicipal municipales={municipales} competencias={competencias} sinAsignar={motivos} />,
    )
    expect(panel.textContent).not.toContain('Sin cargo asignado')
  })
})

import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'

import { VoteTallyBar } from '../../src/components/plenos/VoteTallyBar'

/**
 * La barra escribía el nombre de cada grupo DENTRO de su segmento, y el de un
 * grupo de un escaño mide 1/21 de la barra (14 px en un móvil): «VOX»,
 * «EU-Podem» y «Compromís» se imprimían unos encima de otros. Los nombres van
 * ahora debajo, por sentido. happy-dom no maqueta: que no se solapen se mira en
 * el navegador; aquí se comprueba que la barra no lleva texto y que nada se pierde.
 */
const VOTOS = [
  { bloc: 'PSOE', direction: 'a_favor', seats: 11 },
  { bloc: 'EU-Podem', direction: 'a_favor', seats: 1 },
  { bloc: 'Compromís', direction: 'a_favor', seats: 1 },
  { bloc: 'PP', direction: 'abstencion', seats: 7 },
  { bloc: 'VOX', direction: 'en_contra', seats: 1 },
]
const lineas = (c) =>
  [...c.querySelectorAll('[data-sentido]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim())

describe('VoteTallyBar', () => {
  it('la barra no lleva texto dentro: un segmento por grupo, con su color y su título', () => {
    const { container } = render(<VoteTallyBar tally={VOTOS} />)
    const barra = container.querySelector('[data-barra-votos]')
    expect(barra.children).toHaveLength(VOTOS.length)
    expect(barra.textContent).toBe('')
  })

  it('escribe debajo cada grupo con sus escaños, agrupado por el sentido de su voto', () => {
    const { container } = render(<VoteTallyBar tally={VOTOS} />)
    expect(lineas(container)).toEqual([
      'A favor PSOE 11 · EU-Podem 1 · Compromís 1',
      'Abstención PP 7',
      'En contra VOX 1',
    ])
  })

  it('no escribe escaños que la fuente no da', () => {
    const { container } = render(<VoteTallyBar tally={[{ bloc: 'PP', direction: 'en_contra' }]} />)
    expect(lineas(container)).toEqual(['En contra PP'])
    expect(container.querySelector('[title]').getAttribute('title')).toBe('PP · En contra')
  })

  it('un voto sin grupo se dice entero, también si hay dos', () => {
    const { container } = render(
      <VoteTallyBar
        tally={[
          { bloc: null, direction: 'a_favor', seats: 1 },
          { bloc: null, direction: 'en_contra', seats: 1 },
        ]}
      />,
    )
    expect(lineas(container)).toEqual([
      'A favor Grupo no identificado 1',
      'En contra Grupo no identificado 1',
    ])
  })
})

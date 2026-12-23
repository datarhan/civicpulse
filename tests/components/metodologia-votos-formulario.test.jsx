import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'

import Metodologia from '../../src/pages/Metodologia'
import { VALE } from '../../scripts/lib/voto-formulario'
import { CAMPOS_ACTUALIZABLES, procedenciaDeUnDocumento } from '../../src/scraper/pleno-votes'
import { installFetchMock } from '../setup/mockFetch'

/**
 * /metodologia dice que cada voto cita dos fuentes. El que entra por el
 * formulario de GitHub cita una sola, y la página lo cuenta al lado.
 */
describe('/metodologia — el voto que llega por el formulario', () => {
  it('dice que cita un solo documento, sin cotejar, y que lo aprueba una persona', () => {
    installFetchMock({})
    const { container } = render(<Metodologia />)
    const punto = [...container.querySelectorAll('li')].find((li) =>
      li.textContent.startsWith('Los votos de pleno son el hecho primario'),
    )
    expect(punto.textContent.replace(/\s+/g, ' ')).toContain(
      'La excepción es un voto que llegue por el formulario público de GitHub: sus dos mitades salen de un solo documento, que tiene que ser el acta de esa sesión que consta en nuestra lista o el vídeo que tenemos por el de esa sesión. Se publica cuando quien mantiene el sitio confirma el texto exacto, que aparece antes en un comentario del propio issue, y en el fichero de votos figura como «sin-verificar», también frente al portal, mientras nadie lo coteje.',
    )
  })

  it('dice que cambiar el área o el cotejo de una publicada se firma y queda escrito', () => {
    installFetchMock({})
    const { container } = render(<Metodologia />)
    const punto = [...container.querySelectorAll('li')].find((li) =>
      li.textContent.startsWith('Cotejar significa contra otro documento'),
    )
    expect(punto.textContent.replace(/\s+/g, ' ')).toContain(
      'En una votación ya publicada, levantarla o volver a ponerla, y también cambiar el área a la que se asigna, lo firma una persona con su motivo, y lo que decía antes queda en el mismo fichero de votos.',
    )
    // Y son campos que la orden sólo cambia anotándolos.
    for (const campo of ['department', 'provenance.breakdown.verification'])
      expect(CAMPOS_ACTUALIZABLES.has(campo)).toBe(true)
  })

  it('y es lo que hace el formulario', () => {
    const { provenance } = procedenciaDeUnDocumento({
      url: 'https://www.ribarroja.es/acta.pdf',
      conDesglose: true,
      retrievedAt: '2026-05-02',
    })
    expect(provenance.breakdown).toEqual(provenance.outcome)
    expect(provenance.outcome.verification).toBe('sin-verificar')
    expect(VALE.fuente.es('https://www.ribarroja.es/acta.pdf')).toBe(true)
    expect(VALE.fuente.es('https://www.youtube.com/watch?v=abc_def-123')).toBe(true)
    expect(VALE.fuente.es('/data/pleno-transcripts/k4olcs.txt')).toBe(false)
    expect(VALE.fuente.es('https://regmeet.com/aytoribarroja/participaciones/7479')).toBe(false)
  })
})

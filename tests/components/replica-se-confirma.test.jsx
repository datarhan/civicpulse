import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import AvisoLegal from '../../src/pages/AvisoLegal'
import Metodologia from '../../src/pages/Metodologia'
import { installFetchMock } from '../setup/mockFetch'

/**
 * Las dos páginas dicen cómo se publica una réplica que llega por GitHub. Que lo
 * hagan así los workflows lo prueban `tests/ingesta-aprobacion.test.js` y
 * `tests/ingesta-flujos.test.js`. Las de promesas y competencias no tienen
 * workflow: las publica una persona con su orden, sin ese comentario.
 */
describe('el texto exacto se confirma antes de publicarlo', () => {
  it.each([
    [
      '/aviso-legal',
      AvisoLegal,
      'Si llega por un formulario de GitHub, salvo los de promesas y competencias, el texto exacto que se publicaría aparece antes en un comentario del propio issue, y no se publica hasta que quien mantiene el sitio confirma ese texto.',
    ],
    [
      '/metodologia',
      Metodologia,
      'En los formularios de GitHub, salvo los de promesas y competencias, confirma además el texto exacto que se va a publicar, que aparece antes en un comentario del propio issue.',
    ],
  ])('%s lo dice', (_ruta, Pagina, frase) => {
    installFetchMock({})
    const { container } = render(
      <MemoryRouter>
        <Pagina />
      </MemoryRouter>,
    )
    expect(container.textContent.replace(/\s+/g, ' ')).toContain(frase)
  })
})

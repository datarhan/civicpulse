/**
 * /metodologia y el estado que declara la EIEL (calles, zonas verdes,
 * instalaciones deportivas y alumbrado).
 *
 * La página es el contrato publicado, y lo que aquí se fija es lo que la prosa
 * tiende a decir de más: que un grado declarado sea una «inspección» (el manual
 * dice que los datos se recogen en campo, así que tampoco vale negarlo), que
 * una cifra copiada a mano siga siendo cierta en la fase siguiente, y que estas
 * cifras se actualicen solas o cambien en veda.
 *
 * Se lee el texto RENDERIZADO, como en metodologia-cargos-nombrados.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'

import Metodologia from '../src/pages/Metodologia'

const realFetch = globalThis.fetch
let pagina
const texto = (nodo) => nodo.textContent.replace(/\s+/g, ' ')

beforeAll(() => {
  globalThis.fetch = async () => new Response('not found', { status: 404 })
  pagina = render(<Metodologia />).container.cloneNode(true)
})

afterAll(() => {
  globalThis.fetch = realFetch
  cleanup()
})

describe('/metodologia#estado-declarado', () => {
  it('existe, dentro del apartado de eficiencia, y dice qué es el dato', () => {
    const bloque = pagina.querySelector('#eficiencia #estado-declarado')
    expect(bloque).not.toBeNull()
    expect(texto(bloque)).toContain('Encuesta de Infraestructura y Equipamientos Locales (EIEL)')
    expect(texto(bloque)).toContain('no una medición ni una auditoría')
    expect(bloque.querySelector('a[href="/aviso-legal#rectificacion"]')).not.toBeNull()
  })

  it('no habla de inspecciones ni copia ninguna cifra', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    expect(t).not.toMatch(/inspecci/i)
    expect(t).not.toMatch(/\d/)
  })

  it('la frase sobre la entrega del ministerio se queda y enlaza el bloque', () => {
    expect(texto(pagina.querySelector('#eficiencia'))).toContain(
      'ni tasa de reciclaje, ni estado del firme',
    )
    expect(pagina.querySelector('#eficiencia a[href="#estado-declarado"]')).not.toBeNull()
  })
})

describe('/metodologia#politica-automatizacion', () => {
  it('nombra la orden de la EIEL y enlaza su bloque', () => {
    const politica = pagina.querySelector('#politica-automatizacion')
    const enlace = politica.querySelector('a[href="#estado-declarado"]')
    expect(enlace).not.toBeNull()
    const t = texto(enlace.closest('p'))
    expect(t).toContain('EIEL')
    expect(t).toContain('una persona')
    expect(t).toContain('sólo puede confirmar ese mismo avance')
    expect(t).toContain('veda electoral')
    expect(t).not.toMatch(/\d/)
  })
})

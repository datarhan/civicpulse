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
import { CATALOGUE } from '../src/i18n'
import { CAUSAL } from '../src/scraper/resultados'
import { RESPONDENTES } from '../src/scraper/eficiencia-finding'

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

  it('llama a quien elabora la encuesta igual que la línea de réplica de la ficha', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    const NOMBRE = 'la entidad que elabora la encuesta'
    expect(CATALOGUE.es['eficiencia.eiel.replica']).toContain(NOMBRE)
    expect(t.split(NOMBRE)).toHaveLength(3)
    expect(t).not.toContain('quienes elaboran')
  })

  it('dice cómo se publica una réplica, y que la publica una persona', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    expect(t).toContain(
      'un mantenedor publica su réplica íntegra, con sus propias palabras, junto a la cifra que contesta',
    )
    expect(t).toContain('sus réplicas son institucionales')
  })

  it('promete la réplica a quien la orden admite, y a nadie más', () => {
    // Un nombre por valor del enum: uno nuevo sin su nombre rompe la prueba.
    const NOMBRE = {
      ayuntamiento: 'el Ayuntamiento',
      intervencion: 'su Intervención',
      concesionario: 'una concesionaria',
      ministerio: 'un ministerio',
    }
    expect(Object.keys(NOMBRE).sort()).toEqual([...RESPONDENTES].sort())
    const frase = texto(pagina.querySelector('#estado-declarado')).match(
      /Si ([^.]*) contesta a un resultado/,
    )?.[1]
    expect(frase?.split(/, | o /)).toEqual(RESPONDENTES.map((r) => NOMBRE[r]))
  })

  it('no habla de inspecciones ni copia ninguna cifra', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    expect(t).not.toMatch(/inspecci/i)
    expect(t).not.toMatch(/\d/)
  })

  it('no opone la calidad del alumbrado a las farolas: el manual cuenta su deterioro', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    expect(t).not.toContain('no el estado de las farolas')
    expect(t).toContain('que no es sólo el estado de las farolas')
  })

  it('no explica ningún cambio, y dice desde qué fase se cuenta', () => {
    const t = texto(pagina.querySelector('#estado-declarado'))
    expect(t).not.toMatch(CAUSAL)
    expect(t).toContain('desde la primera fase que toma la fila')
  })

  it('la frase corta del apartado no niega las notas de la encuesta, sólo las nuestras', () => {
    expect(CATALOGUE.es['metodologia.frase.eficiencia']).toContain('ninguna nota nuestra')
    expect(CATALOGUE.ca['metodologia.frase.eficiencia']).toContain('cap nota nostra')
  })

  it('la frase sobre la entrega del ministerio se queda y enlaza el bloque', () => {
    expect(texto(pagina.querySelector('#eficiencia'))).toContain(
      'ni tasa de reciclaje, ni estado del firme',
    )
    const enlace = pagina.querySelector('#eficiencia a[href="#estado-declarado"]')
    expect(enlace).not.toBeNull()
    // La frase que lo enlaza dice de dónde sale el dato, no por qué está como está.
    const frase = texto(enlace.closest('p')).match(/El estado declarado del firme.*$/)?.[0]
    expect(frase).toContain('no de esa entrega')
    expect(frase).not.toMatch(CAUSAL)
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
    expect(t).toContain('encuesta de infraestructuras (EIEL)')
    expect(t).toContain('sólo puede confirmar esa misma vista previa')
    expect(t).not.toMatch(CAUSAL)
    expect(t).not.toMatch(/\d/)
  })

  it('en veda promete lo que el código cumple, ni más ni menos', () => {
    // «No escribe nada» a secas es falso: confirmar sin cambios vuelve a fechar.
    const t = texto(
      pagina.querySelector('#politica-automatizacion a[href="#estado-declarado"]').closest('p'),
    )
    expect(t).toContain('En veda electoral, el programa no escribe nada que cambie esas cifras')
    expect(t).toContain(
      'ni las listas de sitios que las acompañan, tampoco una primera publicación',
    )
    expect(t).toContain('el recálculo nocturno deja esas cifras como estaban')
  })
})

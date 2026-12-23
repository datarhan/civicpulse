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
 * Y que nada de eso se diga mientras no haya ninguna cifra publicada: la página
 * describiría algo que el lector no puede encontrar. Se prueban los dos estados.
 *
 * Se lee el texto RENDERIZADO, como en metodologia-cargos-nombrados.
 */
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'

import Metodologia from '../src/pages/Metodologia'
import { CATALOGUE } from '../src/i18n'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import { parsePaginaEiel } from '../src/scraper/eiel'
import { IDS_EIEL, construirEiel, resultadosEiel } from '../src/scraper/eiel-resultados'
import { MODOS_DE_DESCARGA, hayEstadoDeclarado } from '../src/scraper/eiel-servicios'
import { CAUSAL } from '../src/scraper/resultados'
import { RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { installFetchMock } from './setup/mockFetch'

const realFetch = globalThis.fetch
const texto = (nodo) => nodo.textContent.replace(/\s+/g, ' ')

const RUTA = '/data/indicadores.json'
const RUTA_EIEL = '/data/eiel.json'
const IND = JSON.parse(readFileSync('public/data/indicadores.json', 'utf8'))
/** Los publicados que no son de la encuesta: hoy, todos. */
const OTROS = IND.resultados.items.filter((r) => !IDS_EIEL.includes(r.id))
const DE_LA_ENCUESTA = resultadosEiel(
  construirEiel(
    ['INFRAESTR_VIARIA', 'PARQUE', 'INSTAL_DEPORTIVA', 'ALUMBRADO'].map((tabla) =>
      parsePaginaEiel(
        JSON.parse(readFileSync(`tests/fixtures/eiel_${tabla}-2025_2026-12-22.json`, 'utf8')),
        tabla,
        2025,
      ),
    ),
    { nombre: 'EIEL', url: 'https://ejemplo.test', atribucion: 'A', licencia: 'L' },
    '2026-12-22T00:00:00Z',
  ),
).items
const panel = (items) => ({ ...IND, resultados: { ...IND.resultados, items } })

/** La página cuando ya ha llegado lo que pide, y cómo estaba antes. */
async function pinta(datos, eiel) {
  invalidateSnapshots()
  const pedidas = installFetchMock({
    ...(datos ? { [RUTA]: datos } : {}),
    ...(eiel ? { [RUTA_EIEL]: eiel } : {}),
  })
  const { container } = render(<Metodologia />)
  const enElPrimerPintado = container.cloneNode(true)
  await waitFor(() => expect(pedidas.mock.calls.map(([u]) => String(u))).toContain(RUTA))
  await new Promise((r) => setTimeout(r, 20))
  const pagina = container.cloneNode(true)
  cleanup()
  return { pagina, enElPrimerPintado, pedidas: pedidas.mock.calls.map(([u]) => String(u)) }
}

/** Con las cifras de la encuesta publicadas. */
let pagina
beforeAll(async () => {
  pagina = (await pinta(panel([...OTROS, ...DE_LA_ENCUESTA]))).pagina
})

afterAll(() => {
  globalThis.fetch = realFetch
  cleanup()
})

/** Como /aviso-legal: se puede enviar igual, y se publica cuando termina. */
const ESPERA = 'También se puede enviar en periodo electoral, pero no se publica hasta que termina.'

/** Todo lo que habla de la encuesta como de algo publicado. */
const DE_LA_ENCUESTA_EN_PROSA =
  /EIEL|encuesta de infraestructuras?|Encuesta de Infraestructura|El estado declarado|declarad[oa]s? en mal estado|Qué entra en cada porcentaje|Qué no se hace con esos grados/

describe('sin ninguna cifra de la encuesta publicada', () => {
  it('sabe distinguirlas: la regla mira lo publicado, no un fichero', () => {
    expect(OTROS.length).toBeGreaterThan(0)
    expect(DE_LA_ENCUESTA.map((r) => r.id)).toEqual(IDS_EIEL)
    expect(hayEstadoDeclarado(OTROS)).toBe(false)
    for (const r of DE_LA_ENCUESTA) expect(hayEstadoDeclarado([r]), r.id).toBe(true)
    for (const nada of [null, undefined, []]) expect(hayEstadoDeclarado(nada)).toBe(false)
  })

  it.each([
    ['con los demás resultados publicados', () => panel(OTROS)],
    ['sin el fichero (404)', () => null],
  ])('ni el bloque, ni sus dos enlaces, ni una frase suya: %s', async (_caso, datos) => {
    const { pagina: p } = await pinta(datos())
    expect(p.querySelector('#eficiencia')).not.toBeNull()
    expect(p.querySelector('#estado-declarado')).toBeNull()
    expect(p.querySelectorAll('a[href="#estado-declarado"]')).toHaveLength(0)
    expect(texto(p)).not.toMatch(DE_LA_ENCUESTA_EN_PROSA)
    // El párrafo acaba donde faltaría la frase del firme, y empieza el siguiente.
    expect(texto(p.querySelector('#eficiencia'))).toContain(
      'junto al coste y nunca divididos por él: es el bloque siguiente.Qué entregas hay',
    )
  })

  it('mientras carga tampoco: no aparece un instante y se va', async () => {
    const { enElPrimerPintado: p } = await pinta(panel([...OTROS, ...DE_LA_ENCUESTA]))
    expect(p.querySelector('#estado-declarado')).toBeNull()
    expect(texto(p)).not.toMatch(DE_LA_ENCUESTA_EN_PROSA)
  })

  it('la réplica a un resultado se sigue diciendo: la admiten todos, no sólo los de la encuesta', async () => {
    const { pagina: p } = await pinta(panel(OTROS))
    const t = texto(p.querySelector('#eficiencia'))
    expect(t.split('un mantenedor publica su réplica íntegra')).toHaveLength(2)
    expect(t).toContain('sus réplicas son institucionales')
  })

  it('ese párrafo, solo, dice por dónde se envía y que en periodo electoral espera', async () => {
    const { pagina: p, pedidas } = await pinta(panel(OTROS))
    const parrafo = [...p.querySelectorAll('#eficiencia p')].find((n) =>
      texto(n).includes('publica su réplica íntegra'),
    )
    expect(parrafo.querySelectorAll('a[href="/aviso-legal#rectificacion"]')).toHaveLength(1)
    expect(texto(parrafo)).toContain('La réplica se envía por el cauce del aviso legal')
    expect(texto(parrafo)).toContain(ESPERA)
    // Y sin cifras de la encuesta no se pide su fichero, que aún no existe.
    expect(pedidas).not.toContain(RUTA_EIEL)
  })
})

describe('con ellas publicadas', () => {
  it('están el bloque, una sola vez, y sus dos enlaces', () => {
    expect(texto(pagina)).toMatch(DE_LA_ENCUESTA_EN_PROSA)
    expect(pagina.querySelectorAll('#estado-declarado')).toHaveLength(1)
    expect(pagina.querySelectorAll('a[href="#estado-declarado"]')).toHaveLength(2)
    expect(texto(pagina).split('un mantenedor publica su réplica íntegra')).toHaveLength(2)
  })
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
    // Un solo enlace: la frase de antes ya lo lleva.
    const bloque = pagina.querySelector('#estado-declarado')
    expect(bloque.querySelectorAll('a[href="/aviso-legal#rectificacion"]')).toHaveLength(1)
    expect(t).toContain('La réplica se envía por ese mismo cauce.')
    expect(t).toContain(ESPERA)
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

describe('cómo llegaron las respuestas', () => {
  const eiel = (descarga) => ({
    generatedAt: '2027-02-04T10:00:00Z',
    fuente: { nombre: 'EIEL', ...(descarga ? { descarga } : {}) },
  })
  const A_MANO = { modo: MODOS_DE_DESCARGA[0], el: '2027-02-03', vacias: [], sinFase: [] }
  const con = async (descarga) => {
    const { pagina: p } = await pinta(panel([...OTROS, ...DE_LA_ENCUESTA]), eiel(descarga))
    const politica = p.querySelector('#politica-automatizacion a[href="#estado-declarado"]')
    return {
      bloque: texto(p.querySelector('#estado-declarado')),
      politica: texto(politica.closest('p')),
    }
  }

  it('por la red no se habla de nadie que las guardara', async () => {
    const { bloque, politica } = await con(null)
    expect(bloque).not.toMatch(/a mano|guardó/)
    expect(politica).toContain('el primero lee las respuestas de la fuente')
  })

  it('a mano se dice, con su día, y nada sugiere que las pidiera un programa', async () => {
    const { bloque, politica } = await con(A_MANO)
    expect(bloque).toContain(
      'Las respuestas no las pidió un programa: una persona las consultó en la página pública ' +
        'del ministerio y las guardó a mano el 3 de febrero de 2027.',
    )
    expect(bloque).not.toMatch(/vacía|no ofrecía/)
    expect(politica).not.toContain('lee la fuente')
  })

  it('y si declaró vacías o fases que no se ofrecían, también', async () => {
    const vacias = (await con({ ...A_MANO, vacias: ['PARQUE-2016'] })).bloque
    expect(vacias).toContain('algunas tablas llegaron vacías en alguna fase')
    expect(vacias).not.toContain('no ofrecía')
    const una = (await con({ ...A_MANO, sinFase: [2026] })).bloque
    expect(una).toContain('la página no ofrecía la fase 2026')
    expect(una).not.toContain('vacías')
    const todo = (await con({ ...A_MANO, vacias: ['PARQUE-2016'], sinFase: [2017, 2026] })).bloque
    expect(todo).toContain('las fases 2017 y 2026')
    expect(todo).toContain('algunas tablas llegaron vacías en alguna fase')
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

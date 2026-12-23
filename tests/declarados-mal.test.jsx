import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { CATALOGUE, LOCALES, LocaleProvider } from '../src/i18n'
import { indexarCompetencias } from '../src/hooks/useCompetencias'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import { CuestaConsigueResponde } from '../src/components/eficiencia/CuestaConsigueResponde'
import { DeclaradosMal } from '../src/components/eficiencia/DeclaradosMal'
import ServicioDetalle from '../src/pages/ServicioDetalle'
import { parsePaginaEiel } from '../src/scraper/eiel'
import { construirEiel, resultadosEiel } from '../src/scraper/eiel-resultados'
import { TABLA_EIEL_DE_SERVICIO, listaDeclarada } from '../src/scraper/eiel-servicios'
import { installFetchMock } from './setup/mockFetch'

/**
 * La lista de los sitios que la encuesta declara en mal estado, al pie de la
 * ficha. El snapshot se construye aquí con las páginas reales de los fixtures,
 * nunca con un `eiel.json` publicado: la fase siguiente puede no declarar nada.
 */
const RUTA = '/data/eiel.json'
const ZONAS = 'a171-170p-coste-unitario'
const DEPORTES = 'a342-340p-coste-unitario'
const CALLES = 'a1532-150p-coste-unitario'

const pagina = (tabla, fase) =>
  parsePaginaEiel(
    JSON.parse(readFileSync(`tests/fixtures/eiel_${tabla}-${fase}_2026-12-22.json`, 'utf8')),
    tabla,
    fase,
  )
const FUENTE = {
  nombre: 'EIEL (prueba)',
  url: 'https://ejemplo.test/eiel',
  atribucion: null,
  licencia: null,
  licenciaComprobada: null,
}
const construir = (paginas, fuente = FUENTE) =>
  construirEiel(paginas, fuente, '2026-12-22T00:00:00Z')
const PAGINAS = [
  pagina('PARQUE', 2024),
  pagina('PARQUE', 2025),
  pagina('INSTAL_DEPORTIVA', 2024),
  pagina('INSTAL_DEPORTIVA', 2025),
  pagina('INFRAESTR_VIARIA', 2025),
]
const SNAP = construir(PAGINAS)
const ITEMS = resultadosEiel(SNAP).items
/** Como los filtra la ficha: sólo los del servicio. */
const resultadosDe = (id, items = ITEMS) => items.filter((r) => r.servicioRelacionado === id)

function pinta(servicioId, opciones = {}) {
  const { snap = SNAP } = opciones
  // `undefined` a propósito no es «el de por defecto»: hay una prueba que lo pasa.
  const resultados = 'resultados' in opciones ? opciones.resultados : resultadosDe(servicioId)
  const pedidas = installFetchMock(snap ? { [RUTA]: snap } : {})
  const { container } = render(
    <LocaleProvider>
      <DeclaradosMal servicioId={servicioId} resultados={resultados} />
    </LocaleProvider>,
  )
  return { container, pedidas }
}
const bloque = (c) => c.querySelector('[data-declarados-mal]')
const conBloque = async (...args) => {
  const { container } = pinta(...args)
  await waitFor(() => expect(bloque(container)).not.toBeNull())
  return bloque(container)
}
/** Deja que la petición termine y el componente se vuelva a pintar. */
const asentado = async (pedidas) => {
  await waitFor(() => expect(pedidas).toHaveBeenCalledTimes(1))
  await new Promise((r) => setTimeout(r, 20))
}

afterEach(() => {
  localStorage.clear()
  invalidateSnapshots()
})

describe('la lista de lo declarado en mal estado', () => {
  it('las zonas verdes de los fixtures: una fila por sitio, con nombre, entidad y superficie propia', async () => {
    const b = await conBloque(ZONAS)
    const { filas } = SNAP.tablas.zonasVerdes.ultimo
    const pintadas = [...b.querySelectorAll('li')]
    expect(pintadas).toHaveLength(16)
    filas.forEach((f, i) => {
      expect(pintadas[i].textContent).toContain(f.nombre ?? 'Sin nombre legible en la fuente')
      expect(pintadas[i].textContent).toContain(`entidad ${f.entidad}`)
      const m2 = f.m2Propia.toLocaleString('es-ES', { useGrouping: 'always' })
      expect(pintadas[i].querySelector('[data-superficie]').textContent).toBe(`${m2} m²`)
      expect(pintadas[i].querySelector('[data-superficie]').className).toContain('mono')
    })
    expect(b.querySelector('h3').textContent).toBe('Lo que la encuesta declara en mal estado')
    expect(b.textContent).toContain(
      'La fase 2025 de la encuesta declara en mal estado estas zonas verdes de titular ' +
        'municipal. Es lo que anota la encuesta: no es una medición ni una auditoría.',
    )
  })

  it('las deportivas llevan su palabra', async () => {
    const b = await conBloque(DEPORTES)
    expect(b.querySelectorAll('li')).toHaveLength(2)
    expect(b.textContent).toContain('estas instalaciones deportivas de titular municipal')
  })

  it('la superficie es la propia, no la parcela', async () => {
    const snap = structuredClone(SNAP)
    snap.tablas.zonasVerdes.ultimo.filas = [
      { nombre: 'Prueba', entidad: '0001', m2Propia: 5190, m2Parcela: 777777 },
    ]
    const b = await conBloque(ZONAS, { snap })
    expect(b.textContent).toContain('5.190 m²')
    expect(b.textContent).not.toContain('777')
  })

  it('un nombre retenido se dice, y su fila sigue', async () => {
    const snap = structuredClone(SNAP)
    snap.tablas.zonasVerdes.ultimo.filas[0].nombre = null
    const b = await conBloque(ZONAS, { snap })
    expect(b.querySelectorAll('li')).toHaveLength(16)
    expect(b.querySelector('li').textContent).toContain('Sin nombre legible en la fuente')
  })

  it('sin ninguno en mal estado lo dice, sin anunciar una lista', async () => {
    const snap = construir([pagina('PARQUE', 2024)])
    expect(snap.tablas.zonasVerdes.ultimo.filas).toEqual([])
    const b = await conBloque(ZONAS, {
      snap,
      resultados: resultadosDe(ZONAS, resultadosEiel(snap).items),
    })
    expect(b.textContent).toContain(
      'La fase 2024 no declara ninguna zona verde de titular municipal en mal estado.',
    )
    expect(b.textContent).not.toContain('declara en mal estado estas')
    expect(b.querySelector('ul')).toBeNull()
  })

  it('la réplica enlaza la rectificación, y la fuente sólo lleva lo que se sabe', async () => {
    const b = await conBloque(ZONAS)
    expect(b.querySelector('a[href="/aviso-legal#rectificacion"]')).not.toBeNull()
    const fuente = b.querySelector('[data-fuente]')
    expect(fuente.textContent).toBe('EIEL (prueba) ↗')
    expect(fuente.querySelector('a').getAttribute('href')).toBe(FUENTE.url)
  })

  it('cuando haya atribución y licencia, se pintan delante', async () => {
    const snap = construir(PAGINAS, { ...FUENTE, atribucion: 'Atribución', licencia: 'Licencia' })
    const b = await conBloque(ZONAS, { snap })
    expect(b.querySelector('[data-fuente]').textContent).toBe(
      'Atribución · Licencia · EIEL (prueba) ↗',
    )
  })

  it('en valenciano, el marco se traduce y los nombres no', async () => {
    localStorage.setItem('cp:lang', 'ca')
    const b = await conBloque(ZONAS)
    expect(b.textContent).toContain("El que l'enquesta declara en mal estat")
    expect(b.textContent).toContain('entitat ')
    expect(b.textContent).not.toContain('entidad ')
    expect(b.textContent).toContain(
      SNAP.tablas.zonasVerdes.ultimo.filas.find((f) => f.nombre).nombre,
    )
  })
})

describe('las frases concuerdan, en los dos idiomas', () => {
  const REPLICA = {
    es: 'Si el Ayuntamiento o la entidad que elabora la encuesta consideran que una declaración no refleja el estado actual, pueden pedir la rectificación por el cauce del aviso legal.',
    ca: "Si l'Ajuntament o l'entitat que elabora l'enquesta consideren que una declaració no reflectix l'estat actual, poden demanar la rectificació pel canal de l'avís legal.",
  }
  const FIN = {
    es: ' de titular municipal. Es lo que anota la encuesta: no es una medición ni una auditoría.',
    ca: " de titular municipal. És el que anota l'enquesta: no és un mesurament ni una auditoria.",
  }
  const INICIO = {
    es: 'La fase 2025 de la encuesta declara en mal estado ',
    ca: "La fase 2025 de l'enquesta declara en mal estat ",
  }
  it.each([
    [
      'es',
      ZONAS,
      'zonasVerdes',
      'estas zonas verdes',
      'esta zona verde',
      'La fase 2025 no declara ninguna zona verde de titular municipal en mal estado.',
    ],
    [
      'es',
      DEPORTES,
      'deportivas',
      'estas instalaciones deportivas',
      'esta instalación deportiva',
      'La fase 2025 no declara ninguna instalación deportiva de titular municipal en mal estado.',
    ],
    [
      'ca',
      ZONAS,
      'zonasVerdes',
      'estes zones verdes',
      'esta zona verda',
      'La fase 2025 no declara cap zona verda de titular municipal en mal estat.',
    ],
    [
      'ca',
      DEPORTES,
      'deportivas',
      'estes instal·lacions esportives',
      'esta instal·lació esportiva',
      'La fase 2025 no declara cap instal·lació esportiva de titular municipal en mal estat.',
    ],
  ])('%s · %s: varias, una y ninguna', async (idioma, servicio, clave, varias, una, ninguna) => {
    localStorage.setItem('cp:lang', idioma)
    const primerParrafo = async (n) => {
      const snap = structuredClone(SNAP)
      const { ultimo } = snap.tablas[clave]
      ultimo.filas = ultimo.filas.slice(0, n)
      expect(ultimo.filas).toHaveLength(n)
      invalidateSnapshots()
      const b = await conBloque(servicio, { snap })
      expect(b.querySelectorAll('li')).toHaveLength(n)
      expect(b.querySelector('a[href="/aviso-legal#rectificacion"]').textContent).toBe(
        REPLICA[idioma],
      )
      return b.querySelector('p').textContent
    }
    expect(await primerParrafo(2)).toBe(INICIO[idioma] + varias + FIN[idioma])
    expect(await primerParrafo(1)).toBe(INICIO[idioma] + una + FIN[idioma])
    expect(await primerParrafo(0)).toBe(ninguna)
  })

  it('ninguna frase habla de inspección: el manual dice que los datos se toman en campo', () => {
    for (const idioma of LOCALES) {
      const frases = Object.entries(CATALOGUE[idioma]).filter(([k]) =>
        /^eficiencia\.(eiel|ccr\.resultado)\./.test(k),
      )
      for (const familia of ['eficiencia.eiel.', 'eficiencia.ccr.resultado.'])
        expect(frases.some(([k]) => k.startsWith(familia))).toBe(true)
      for (const [k, v] of frases) expect(v, `${idioma} · ${k}`).not.toMatch(/inspecci/i)
    }
  })
})

describe('nunca sin el resultado de su fase', () => {
  it('sin resultado de la encuesta no pinta nada, ni pide el fichero', async () => {
    const sinEscala = [{ id: 'otro', servicioRelacionado: ZONAS, periodo: 'fase 2025' }]
    const ajeno = resultadosDe(DEPORTES)
    expect(ajeno).toHaveLength(1)
    for (const resultados of [[], undefined, sinEscala, ajeno]) {
      const { container, pedidas } = pinta(ZONAS, { resultados })
      await new Promise((r) => setTimeout(r, 20))
      expect(container.innerHTML).toBe('')
      expect(pedidas).not.toHaveBeenCalled()
    }
  })

  it('un servicio sin lista (las calles) no pinta nada, ni pide el fichero', async () => {
    expect(resultadosDe(CALLES)).toHaveLength(1)
    const { container, pedidas } = pinta(CALLES)
    await new Promise((r) => setTimeout(r, 20))
    expect(container.innerHTML).toBe('')
    expect(pedidas).not.toHaveBeenCalled()
  })

  it('con el resultado de otra fase no pinta nada', async () => {
    const resultados = resultadosDe(ZONAS).map((r) => ({ ...r, periodo: 'fase 2024' }))
    const { container, pedidas } = pinta(ZONAS, { resultados })
    await asentado(pedidas)
    expect(container.innerHTML).toBe('')
  })

  it.each([
    ['404', () => new Response('not found', { status: 404 })],
    ['500', () => new Response('error', { status: 500 })],
    ['HTML en vez de JSON', () => new Response('<!doctype html><html></html>', { status: 200 })],
    ['un JSON null', () => Response.json(null)],
    ['sin la tabla', () => Response.json({ ...SNAP, tablas: { viario: SNAP.tablas.viario } })],
    [
      'la tabla sin última fase',
      () => Response.json({ ...SNAP, tablas: { zonasVerdes: { porFase: [], ultimo: null } } }),
    ],
  ])('si el fichero falla (%s) no pinta nada ni rompe', async (_caso, respuesta) => {
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pedidas = vi.fn(async () => respuesta())
    globalThis.fetch = pedidas
    const { container } = render(
      <LocaleProvider>
        <DeclaradosMal servicioId={ZONAS} resultados={resultadosDe(ZONAS)} />
      </LocaleProvider>,
    )
    await asentado(pedidas)
    expect(container.innerHTML).toBe('')
    expect(errores).not.toHaveBeenCalled()
    errores.mockRestore()
  })

  it('listaDeclarada es la misma regla para la página y para quien la elige', () => {
    expect(Object.keys(TABLA_EIEL_DE_SERVICIO).sort()).toEqual([ZONAS, DEPORTES].sort())
    expect(listaDeclarada(ZONAS, ITEMS, SNAP)).toMatchObject({ clave: 'zonasVerdes', fase: 2025 })
    expect(listaDeclarada(CALLES, ITEMS, SNAP)).toBeNull()
    expect(listaDeclarada(ZONAS, resultadosDe(DEPORTES), SNAP)).toBeNull()
    expect(listaDeclarada(ZONAS, ITEMS, null)).toBeNull()
  })

  it('no nombra a nadie: no importa competencias ni cargos', () => {
    const codigo = readFileSync('src/components/eficiencia/DeclaradosMal.jsx', 'utf8')
    expect(codigo).toContain('useEiel')
    expect(codigo).not.toMatch(/useCompetencias|useOfficials|CompetenciaDelegada/)
  })
})

describe('en la ficha del servicio', () => {
  const IND = JSON.parse(readFileSync('public/data/indicadores.json', 'utf8'))
  const ficha = (id, items, ademas = {}) => {
    const pedidas = installFetchMock({
      '/data/indicadores.json': { ...IND, resultados: { items, ausencias: [] } },
      [RUTA]: SNAP,
      ...ademas,
    })
    const { container } = render(
      <LocaleProvider>
        <MemoryRouter initialEntries={[`/eficiencia/${id}`]}>
          <Routes>
            <Route path="/eficiencia/:id" element={<ServicioDetalle />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>,
    )
    return { container, pedidas }
  }

  it('la lista va detrás de su resultado', async () => {
    const { container } = ficha(ZONAS, ITEMS)
    await waitFor(() => expect(bloque(container)).not.toBeNull())
    const resultado = container.querySelector(`#r-${ZONAS}`)
    expect(
      resultado.compareDocumentPosition(bloque(container)) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it.each([
    ['es', 'con estado', ': no dice que el coste ni el estado declarado sean de nadie.'],
    [
      'es',
      'con calidad',
      ': no dice que el coste ni la calidad declarada del servicio sean de nadie.',
    ],
    [
      'ca',
      'con calidad',
      ': no diu que el cost ni la qualitat declarada del servei siguen de ningú.',
    ],
    ['es', 'sin estado', ': no dice que la cifra sea de nadie.'],
    ['ca', 'con estado', ": no diu que el cost ni l'estat declarat siguen de ningú."],
    ['ca', 'sin estado', ': no diu que la xifra siga de ningú.'],
  ])('la nota de quién responde, %s y %s al lado', async (lang, caso, fin) => {
    localStorage.setItem('cp:lang', lang)
    // «Quién responde» sólo está en la ficha con cociente, y una entrega puede
    // dejar a un servicio sin él: en la de 2025 los parques vienen con cero m².
    const id = [ZONAS, DEPORTES].find((s) =>
      IND.indicadores.some((i) => i.id === s && i.valor !== null),
    )
    expect(id, 'ninguno de los dos servicios tiene cociente').toBeTruthy()
    const [conEstado] = resultadosDe(id)
    expect(conEstado.declara).toBe('estado')
    const { declara: _d, ...sinEstado } = conEstado
    const RESULTADO = {
      'con estado': conEstado,
      'con calidad': { ...conEstado, declara: 'calidad' },
      'sin estado': sinEstado,
    }
    const COMP = JSON.parse(readFileSync('public/data/competencias.json', 'utf8'))
    expect(COMP.asignaciones.some((a) => a.clave === id)).toBe(true)
    const { container } = ficha(id, [RESULTADO[caso]], {
      '/data/competencias.json': COMP,
      // Sin veda: con ella no hay nombre ni nota.
      '/data/promises.json': { frozenUntil: null, items: [] },
    })
    const notas = () =>
      [...container.querySelectorAll('p')].filter((p) =>
        /a (quién|qui) preguntar/.test(p.textContent),
      )
    await waitFor(() => expect(notas()).toHaveLength(1))
    expect(notas()[0].textContent.endsWith(fin)).toBe(true)
  })

  describe('sin coste unitario, que es como están los parques', () => {
    const COMP = JSON.parse(readFileSync('public/data/competencias.json', 'utf8'))
    const FUENTE_Y_REPLICA = 'Fuente y réplica'
    /** El panel con ese servicio sin cociente, lo traiga o no la entrega de hoy. */
    const sinCociente = (id, items) => ({
      ...IND,
      indicadores: IND.indicadores.map((i) =>
        i.id === id
          ? {
              ...i,
              valor: null,
              pares: null,
              denominador: { ...i.denominador, valor: null, motivo: 'cero-sin-declarar' },
            }
          : i,
      ),
      resultados: { items, ausencias: [] },
    })
    const abre = async (id, items, panel = sinCociente(id, items)) => {
      const { container, pedidas } = ficha(id, items, {
        '/data/indicadores.json': panel,
        '/data/competencias.json': COMP,
        '/data/promises.json': { frozenUntil: null, items: [] },
      })
      await waitFor(() => expect(container.querySelector('h1')).not.toBeNull())
      const pedido = () => pedidas.mock.calls.map(([u]) => String(u))
      await waitFor(() => {
        for (const r of ['/data/competencias.json', '/data/promises.json', '/data/officials.json'])
          expect(pedido()).toContain(r)
      })
      await new Promise((r) => setTimeout(r, 20))
      return container
    }
    const tarjeta = (c, titulo) =>
      [...c.querySelectorAll('[data-tarjeta]')].find(
        (x) => x.querySelector('h2')?.textContent === titulo,
      )
    const nombreDe = (id) => COMP.asignaciones.find((a) => a.clave === id).nombre
    const conFuente = resultadosDe(ZONAS).map((r) => ({
      ...r,
      fuente: { ...r.fuente, atribucion: 'Atribución de prueba' },
    }))

    it('la lista de sitios no se queda sin fuente ni sin a dónde contestar', async () => {
      const c = await abre(ZONAS, conFuente)
      expect(c.textContent).toContain('Sin cociente posible.')
      expect(bloque(c).querySelectorAll('li').length).toBeGreaterThan(0)
      const t = tarjeta(c, FUENTE_Y_REPLICA)
      expect(t, FUENTE_Y_REPLICA).toBeTruthy()
      const [r] = conFuente
      expect(t.textContent).toContain(r.etiqueta)
      expect(t.textContent).toContain('Atribución de prueba')
      expect(t.querySelector(`a[href="${FUENTE.url}"]`)?.textContent).toBe('EIEL (prueba) ↗')
      expect(t.querySelector('a[href^="/aviso-legal"]')?.textContent).toBe('cómo responder')
      // El coste declarado se sigue diciendo, y su documento también está.
      const { citas } = IND.indicadores.find((i) => i.id === ZONAS)
      expect(t.querySelector(`a[href="${citas[0].url}"]`)).not.toBeNull()
      // Con el diseño de las dos columnas, que es quien las apila en el móvil.
      expect(t.closest('.cp-ficha-rail')?.parentElement.className).toBe('cp-ficha-cols')
    })

    it('no nombra a nadie: la salvedad de la tarjeta habla de un precio, y no lo hay', async () => {
      const c = await abre(ZONAS, conFuente)
      expect(c.textContent).not.toContain(nombreDe(ZONAS))
      expect(c.querySelector('a[href^="/cargos/"]')).toBeNull()
      expect(tarjeta(c, CATALOGUE.es['eficiencia.competencia.quien'])).toBeUndefined()
    })

    it('vale para cualquier resultado, no sólo los de la encuesta', async () => {
      const { declara: _d, ...otro } = conFuente[0]
      const c = await abre(ZONAS, [otro])
      expect(bloque(c)).toBeNull()
      expect(tarjeta(c, FUENTE_Y_REPLICA)).toBeTruthy()
    })

    it('sin ningún resultado la ficha sigue como estaba', async () => {
      const c = await abre(ZONAS, [])
      expect(c.querySelector('[data-tarjeta]')).toBeNull()
      expect(c.querySelector('.cp-ficha-cols')).toBeNull()
    })

    it('con coste unitario no cambia nada: fuente del coste, réplica y quién responde', async () => {
      // Una entrega puede dejar sin cociente a cualquiera de los dos.
      const id = [ZONAS, DEPORTES].find((s) =>
        IND.indicadores.some((i) => i.id === s && i.valor !== null),
      )
      expect(id, 'ninguno de los dos servicios tiene cociente').toBeTruthy()
      const c = await abre(id, resultadosDe(id), {
        ...IND,
        resultados: { items: resultadosDe(id), ausencias: [] },
      })
      expect(
        [...c.querySelectorAll('[data-tarjeta]')].map((x) => x.querySelector('h2').textContent),
      ).toEqual(expect.arrayContaining([FUENTE_Y_REPLICA, 'Quién responde de esta área']))
      // La fuente del resultado la dice su propio bloque; aquí sólo va la del coste.
      expect(tarjeta(c, FUENTE_Y_REPLICA).querySelector(`a[href="${FUENTE.url}"]`)).toBeNull()
      expect(c.textContent).toContain(nombreDe(id))
    })
  })

  it('sin resultado de la encuesta, la ficha está entera y no pide eiel.json', async () => {
    const { container, pedidas } = ficha(ZONAS, [])
    await waitFor(() => expect(container.querySelector('h1')).not.toBeNull())
    await new Promise((r) => setTimeout(r, 20))
    expect(bloque(container)).toBeNull()
    expect(pedidas.mock.calls.length).toBeGreaterThan(0)
    expect(pedidas.mock.calls.map(([u]) => String(u))).not.toContain(RUTA)
  })
})

/**
 * En la portada de /eficiencia la fila de los parques sí lleva a la persona, al lado
 * del estado declarado: la salvedad que nombra las dos cosas tiene que ir con ella,
 * también cuando la columna del coste no tiene serie que enseñar.
 */
describe('en «Cuesta, consigue, responde»', () => {
  const leer = (f) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
  const [IND, COMP] = [leer('indicadores'), leer('competencias')]

  it.each([
    ['con su serie de coste', false, 'Es un precio, no un rendimiento'],
    ['sin serie de coste', true, 'No hay serie de coste suficiente desde 2021.'],
  ])('los parques sin coste unitario, %s: nombre y salvedad juntos', (_caso, vacia, coste) => {
    installFetchMock({
      '/data/promises.json': { frozenUntil: null, items: [] },
      '/data/officials.json': { officials: [] },
    })
    const indicadores = IND.indicadores.map((i) =>
      i.id === ZONAS ? { ...i, valor: null, ...(vacia ? { serie: [] } : {}) } : i,
    )
    const { container } = render(
      <LocaleProvider>
        <CuestaConsigueResponde
          data={{ ...IND, indicadores, resultados: { items: ITEMS, ausencias: [] } }}
          competencias={COMP}
          porClave={indexarCompetencias(COMP)}
          nombresOn
        />
      </LocaleProvider>,
    )
    const [cuesta, consigue, responde] = container.querySelectorAll(
      `[data-ccr-servicio="${ZONAS}"] .cp-ccr-columnas > section`,
    )
    expect(cuesta.textContent).toContain(coste)
    expect(consigue.textContent).toContain('declarada en mal estado')
    const titular = COMP.asignaciones.find((a) => a.clave === ZONAS)
    expect(responde.textContent).toContain(titular.nombre)
    expect(responde.textContent).toContain(
      'a quién preguntar: no dice que el coste ni el estado declarado sean de nadie.',
    )
  })
})

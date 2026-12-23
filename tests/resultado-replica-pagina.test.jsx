import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { CATALOGUE, LOCALES, LocaleProvider } from '../src/i18n'
import { fmtDateLong } from '../src/lib/formatters'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import { CuestaConsigueResponde } from '../src/components/eficiencia/CuestaConsigueResponde'
import { institucionDeReplica } from '../src/components/eficiencia/institucionDeReplica'
import ServicioDetalle from '../src/pages/ServicioDetalle'
import { CLAVES_MINISTERIO, MINISTERIOS, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { validarReplicas } from '../src/scraper/resultado-replica'
import { installFetchMock } from './setup/mockFetch'

/**
 * La réplica a un resultado, donde se lee: en su fila de /eficiencia y en la
 * ficha del servicio, bajo la cifra que contesta y bajo ninguna otra. El panel es
 * el publicado; las réplicas, de prueba, pasan por el validador de verdad.
 */
const RUTA = '/data/resultados-replicas.json'
const IND = JSON.parse(readFileSync('public/data/indicadores.json', 'utf8'))
const AGUA = IND.resultados.items.find((r) => r.servicioRelacionado === 'a161-coste-unitario')
const BIBLIO = IND.resultados.items.filter(
  (r) => r.servicioRelacionado === 'a3321-330p-coste-unitario',
)
const CITA = `Primer párrafo de la respuesta.\n\n${'Un segundo párrafo largo. '.repeat(40)}Fin.`
const a = (r, extra = {}) => ({
  servicioId: r.servicioRelacionado,
  resultadoId: r.id,
  from: RESPONDENTES[0],
  quote: CITA,
  receivedAt: '2026-12-10',
  periodo: r.periodo,
  ...extra,
})
const conReplicas = (...items) =>
  validarReplicas({ schemaVersion: 1, updatedAt: '2026-12-11T00:00:00Z', items })

function fila(replicas) {
  const pedidas = installFetchMock(replicas ? { [RUTA]: replicas } : {})
  const { container, unmount } = render(
    <LocaleProvider>
      <CuestaConsigueResponde data={IND} competencias={null} porClave={new Map()} nombresOn />
    </LocaleProvider>,
  )
  return { container, pedidas, unmount }
}
function ficha(servicioId, replicas) {
  const pedidas = installFetchMock({
    '/data/indicadores.json': IND,
    ...(replicas ? { [RUTA]: replicas } : {}),
  })
  const { container } = render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[`/eficiencia/${servicioId}`]}>
        <Routes>
          <Route path="/eficiencia/:id" element={<ServicioDetalle />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  )
  return { container, pedidas }
}
const bloques = (c) => [...c.querySelectorAll('[data-replica-resultado]')]
const esperaBloques = (c, n) => waitFor(() => expect(bloques(c)).toHaveLength(n))
const pidioReplicas = (pedidas) =>
  waitFor(() => expect(pedidas.mock.calls.some(([u]) => String(u) === RUTA)).toBe(true))
const reposo = () => new Promise((r) => setTimeout(r, 30))

afterEach(() => {
  localStorage.clear()
  invalidateSnapshots()
  vi.restoreAllMocks()
})

describe('la réplica en la fila de /eficiencia', () => {
  it('va en «Consigue», entera, con institución, fecha, periodo y fuente', async () => {
    const url = 'https://ejemplo.test/nota'
    const { container } = fila(conReplicas(a(AGUA, { sourceUrl: url, periodo: '2019' })))
    await esperaBloques(container, 1)
    const b = bloques(container)[0]
    const suFila = container.querySelector(`[data-ccr-servicio="${AGUA.servicioRelacionado}"]`)
    expect(suFila.querySelectorAll('.cp-ccr-columnas > section')[1].contains(b)).toBe(true)
    expect(b.querySelector('blockquote').textContent).toBe(`«${CITA}»`)
    expect(b.textContent).toContain('Réplica · Ayuntamiento')
    expect(b.textContent).toContain('Recibida el 10 de diciembre de 2026')
    expect(b.textContent).toContain('Cifra contestada: 2019')
    expect(b.querySelector('a').getAttribute('href')).toBe(url)
  })

  it('sin enlace, no pinta ninguno', async () => {
    const { container } = fila(conReplicas(a(AGUA)))
    await esperaBloques(container, 1)
    expect(bloques(container)[0].querySelector('a')).toBeNull()
  })

  it('la de un resultado que ya no existe no se pinta en ninguna fila', async () => {
    const { container } = fila(
      conReplicas(
        a(AGUA),
        a(AGUA, { resultadoId: 'retirado' }),
        // El id existe, pero en otro servicio.
        a(AGUA, { resultadoId: BIBLIO[0].id }),
      ),
    )
    await esperaBloques(container, 1)
  })
})

describe('una réplica larga', () => {
  // happy-dom no maqueta: la altura se simula. Que se corte de verdad, en el navegador.
  const mide = (alto) => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(alto)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100)
  }
  const boton = (c) => bloques(c)[0].querySelector('button')

  it.each(LOCALES)('en la fila se pliega, y un botón la abre donde está (%s)', async (l) => {
    localStorage.setItem('cp:lang', l)
    mide(400)
    const { container } = fila(conReplicas(a(AGUA)))
    await waitFor(() => expect(boton(container)).not.toBeNull())
    const cita = bloques(container)[0].querySelector('blockquote')
    expect(cita.dataset.plegada).toBe('')
    // Plegada, el texto sigue entero en la página.
    expect(cita.textContent).toBe(`«${CITA}»`)
    expect(boton(container).textContent).toBe(CATALOGUE[l]['eficiencia.replica.entera'])
    expect(boton(container).getAttribute('aria-expanded')).toBe('false')
    expect(boton(container).getAttribute('aria-controls')).toBe(cita.id)

    fireEvent.click(boton(container))
    expect(cita.dataset.plegada).toBeUndefined()
    expect(boton(container).getAttribute('aria-expanded')).toBe('true')
    expect(boton(container).textContent).toBe(CATALOGUE[l]['eficiencia.replica.plegar'])
    fireEvent.click(boton(container))
    expect(cita.dataset.plegada).toBe('')
  })

  it('si cabe, no hay botón', async () => {
    mide(100)
    const { container } = fila(conReplicas(a(AGUA)))
    await esperaBloques(container, 1)
    await reposo()
    expect(boton(container)).toBeNull()
  })

  it('en la ficha del servicio va entera, sin botón', async () => {
    mide(400)
    const { container } = ficha(AGUA.servicioRelacionado, conReplicas(a(AGUA)))
    await esperaBloques(container, 1)
    await reposo()
    expect(boton(container)).toBeNull()
    expect(bloques(container)[0].querySelector('blockquote').dataset.plegada).toBeUndefined()
  })
})

describe('la réplica en la ficha del servicio', () => {
  it('va dentro del resultado que contesta, y no del otro del mismo servicio', async () => {
    expect(BIBLIO.length).toBeGreaterThan(1)
    const { container } = ficha(BIBLIO[1].servicioRelacionado, conReplicas(a(BIBLIO[1])))
    await esperaBloques(container, 1)
    const b = bloques(container)[0]
    expect(container.querySelector(`#r-${BIBLIO[1].id}`).contains(b)).toBe(true)
    expect(b.querySelector('blockquote').textContent).toBe(`«${CITA}»`)
  })
})

describe('sin réplicas que enseñar', () => {
  const html = () =>
    vi.fn(async () => new Response('<!doctype html><title>SPA</title>', { status: 200 }))

  it.each([
    ['la fila', () => fila(null)],
    ['la ficha', () => ficha(AGUA.servicioRelacionado, null)],
  ])('%s: un 404 no pinta nada ni ensucia la consola', async (_que, monta) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container, pedidas } = monta()
    await pidioReplicas(pedidas)
    await reposo()
    expect(bloques(container)).toHaveLength(0)
    expect(container.textContent).toContain(AGUA.comoSeLee)
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('el HTML de la SPA con un 200, tampoco', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pedidas = html()
    globalThis.fetch = pedidas
    const { container } = render(
      <LocaleProvider>
        <CuestaConsigueResponde data={IND} competencias={null} porClave={new Map()} nombresOn />
      </LocaleProvider>,
    )
    await pidioReplicas(pedidas)
    await reposo()
    expect(bloques(container)).toHaveLength(0)
    expect(container.textContent).toContain(AGUA.comoSeLee)
    expect(error).not.toHaveBeenCalled()
  })
})

describe('el fichero que falta se pide una vez por sesión', () => {
  const fila2 = () =>
    render(
      <LocaleProvider>
        <CuestaConsigueResponde data={IND} competencias={null} porClave={new Map()} nombresOn />
      </LocaleProvider>,
    )
  const veces = (pedidas) => pedidas.mock.calls.filter(([u]) => String(u) === RUTA).length

  it.each([
    ['con un 404', () => new Response('no', { status: 404 }), 1],
    // El alojamiento sirve la página del sitio para una ruta que no existe.
    ['con el HTML del sitio', () => new Response('<!doctype html>', { status: 200 }), 1],
    // Una avería no es «no hay fichero»: al volver se intenta otra vez.
    ['pero un 500 se reintenta', () => new Response('no', { status: 500 }), 2],
  ])('%s', async (_que, respuesta, esperadas) => {
    const pedidas = vi.fn(async () => respuesta())
    globalThis.fetch = pedidas
    const una = fila2()
    await pidioReplicas(pedidas)
    await reposo()
    una.unmount()
    fila2()
    await reposo()
    expect(veces(pedidas)).toBe(esperadas)
  })
})

describe('los rótulos, en los dos idiomas', () => {
  it('en valenciano se traduce el marco y nunca la cita', async () => {
    localStorage.setItem('cp:lang', 'ca')
    const { container } = fila(
      conReplicas(a(AGUA, { sourceUrl: 'https://ejemplo.test/nota', periodo: '2019' })),
    )
    await esperaBloques(container, 1)
    const b = bloques(container)[0]
    expect(b.textContent).toContain('Rèplica · Ajuntament')
    expect(b.textContent).toContain(`Rebuda el ${fmtDateLong('2026-12-10', 'ca')}`)
    expect(b.textContent).toContain('Xifra contestada: 2019')
    expect(b.textContent).toContain('Font de la rèplica')
    expect(b.querySelector('blockquote').textContent).toBe(`«${CITA}»`)
  })

  it.each(LOCALES)('la de un ministerio dice cuál, con su nombre oficial (%s)', async (l) => {
    localStorage.setItem('cp:lang', l)
    for (const clave of CLAVES_MINISTERIO) {
      invalidateSnapshots()
      const { container, unmount } = fila(
        conReplicas(a(AGUA, { from: 'ministerio', ministerio: clave })),
      )
      await esperaBloques(container, 1)
      const rotulo = l === 'ca' ? 'Rèplica' : 'Réplica'
      expect(bloques(container)[0].textContent).toContain(`${rotulo} · ${MINISTERIOS[clave]}«`)
      unmount()
    }
  })

  it('una clave que no es de la lista no se busca en lo que hereda todo objeto', () => {
    const t = (k) => CATALOGUE.es[k]
    for (const ministerio of ['toString', 'constructor', 'defensa'])
      expect(institucionDeReplica(t, { from: 'ministerio', ministerio })).toBe(
        CATALOGUE.es['eficiencia.replica.de.ministerio'],
      )
  })

  it('cada respondente del enum tiene nombre en cada idioma', () => {
    for (const l of LOCALES)
      for (const from of RESPONDENTES)
        expect(CATALOGUE[l][`eficiencia.replica.de.${from}`], from).toBeTruthy()
  })
})

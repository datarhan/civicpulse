/**
 * El panel y la ficha de «Ciudad con IA», con el fichero publicado: aquí se mira que las frases
 * digan lo que dicen las cifras. La escena es un hueco que apunta lo que recibe.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { movido, pares, repartido, sentido } from '../../src/ciudad/diferencia'
import { CATALOGUE, LocaleProvider } from '../../src/i18n'
import { euros, eurosBreves } from '../../src/lib/formatters'
import { invalidateSnapshots } from '../../src/lib/snapshot-store'
import Ciudad from '../../src/pages/Ciudad'
import { conAvance } from '../fixtures/cuentas-en-avance'

// En pantalla ancha: en una estrecha el panel nace cerrado.
window.happyDOM.setViewport({ width: 1280 })
let escena
vi.mock('../../src/components/ciudad/Escena', () => ({
  default: (p) => {
    escena = p
    return <div data-escena="" />
  },
}))

const ia = JSON.parse(readFileSync('public/data/ciudad-ia.json', 'utf8'))
const m = ia.modelos[0]
const ES = CATALOGUE.es
const TODOS = '2015–2025'
const CUENTAS = JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8'))
let cuentas

beforeEach(() => {
  cuentas = CUENTAS
  globalThis.fetch = vi.fn(async (input) => {
    const path = String(input)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]
    if (path === '/data/promises.json') return new Response('{"frozenUntil":null}')
    if (path === '/data/ejecucion-programas.json')
      return new Response(JSON.stringify(cuentas), {
        headers: { 'content-type': 'application/json' },
      })
    return new Response(readFileSync(resolve('public', `.${path}`)), {
      headers: { 'content-type': 'application/json' },
    })
  })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  invalidateSnapshots()
})

async function pinta(anio, idioma = 'es') {
  localStorage.setItem('cp:lang', idioma)
  render(
    <MemoryRouter initialEntries={[`/laboratorio/ciudad?anio=${anio}&ciudad=ia`]}>
      <LocaleProvider>
        <Ciudad />
      </LocaleProvider>
    </MemoryRouter>,
  )
  await screen.findByRole('region', { name: CATALOGUE[idioma]['ciudad.ia.titulo'] })
}
const panel = () => document.querySelector('#ciudad-panel')
const periodo = (n) => fireEvent.click(within(panel()).getByRole('button', { name: n }))
const lista = (k) =>
  [...panel().querySelectorAll(`[data-lista="${k}"] [data-servicio]`)].map(
    (b) => b.dataset.servicio,
  )
const fila = (id) => panel().querySelector(`[data-servicio="${id}"]`).textContent
const elige = (id) => fireEvent.click(panel().querySelector(`[data-servicio="${id}"]`))
const ficha = () => document.querySelector('[data-detalle]')

describe('el panel', () => {
  it.each([[2025], [2015], ['todos']])('la primera frase lleva las cifras de %s', async (a) => {
    await pinta(a === 'todos' ? 2025 : a)
    if (a === 'todos') periodo(TODOS)
    const alcance = a === 'todos' ? a : { anio: a }
    const frase = panel().querySelector('[data-frase]').textContent
    expect(frase).toContain(eurosBreves(movido(m, alcance) / 100))
    expect(frase).toContain(eurosBreves(repartido(m, alcance) / 100))
  })
  it.each([[2016], [2025], ['todos']])('las listas de %s van de más a menos', async (a) => {
    await pinta(a === 'todos' ? 2025 : a)
    if (a === 'todos') periodo(TODOS)
    const v = pares(ia, m, a === 'todos' ? a : { anio: a })
    for (const k of ['mas', 'menos', 'igual'])
      expect(lista(k), k).toEqual(
        v
          .filter((p) => sentido(p) === k)
          .sort((x, y) => Math.abs(y.central - y.real) - Math.abs(x.central - x.real))
          .map((p) => p.id),
      )
    if (a === 2016) expect(lista('igual')).toEqual(['transporte'])
  })
  it('Gobierno en 2025: más que el Ayuntamiento, y el modelo lo bajó', async () => {
    await pinta(2025)
    const g = pares(ia, m, { anio: 2025 }).find((p) => p.id === 'gobierno')
    expect(lista('mas')).toContain('gobierno')
    expect(fila('gobierno')).toMatch(/y lo bajó/)
    expect(fila('gobierno')).toContain(euros(g.partida / 100))
    const ojo = panel().querySelector('[data-ojo]').textContent
    expect(ojo).toMatch(/no dice si el modelo lo subió o lo bajó/)
    expect(ojo).toMatch(/Gobierno.*más que el Ayuntamiento.*lo bajó/)
  })
  it('en todos los años dice en cuántos subió y en cuántos bajó, y por qué no suma', async () => {
    await pinta(2025)
    periodo(TODOS)
    expect(fila('gobierno')).toMatch(
      /De 11 años, por encima de su punto de partida en 0 y por debajo en 11/,
    )
    expect(fila('parques')).toMatch(
      /De 11 años, por encima de su punto de partida en 10 y por debajo en 0/,
    )
    expect(fila('transporte')).toMatch(/De 9 años/) // en 2016 entra con el importe del Ayuntamiento
    expect(panel().textContent).toContain(ES['ciudad.ia.dif.partida.todos'])
    expect(panel().textContent).toContain(ES['ciudad.ia.dif.resta'])
  })
  it('si un año de la suma es un avance, lo dice; si ninguno lo es, no', async () => {
    cuentas = conAvance(CUENTAS, 2025)
    await pinta(2025)
    periodo(TODOS)
    expect(panel().querySelector('[data-provisional]').textContent).toMatch(/2025/)
    cleanup()
    invalidateSnapshots()
    cuentas = conAvance(CUENTAS, null)
    await pinta(2025)
    periodo(TODOS)
    expect(panel().querySelector('[data-provisional]')).toBeNull()
  })
  it('en 2014 no hay torres ni listas, y dice por qué', async () => {
    await pinta(2014)
    expect(panel().textContent).toContain(ES['ciudad.ia.hecho.2014'])
    expect(panel().querySelector('[data-servicio]')).toBeNull()
    // Vacío, no `null`: no se ha salido de la ciudad con IA y la cámara no se mueve.
    expect(escena.pares).toEqual([])
  })
  it('un servicio sin importe ese año se dice, y no sale como un cero', async () => {
    await pinta(2015)
    expect(panel().querySelector('[data-servicio="transporte"]')).toBeNull()
    expect(panel().textContent).toMatch(/Sin importe en 2015: Transporte/)
  })
  it('cerrado, el resumen también dice que no se sabe cuál es mejor', async () => {
    await pinta(2025)
    fireEvent.click(within(panel()).getByRole('button', { name: /panel/ }))
    const t = document.querySelector('[data-resumen]').textContent
    expect(t).toContain(eurosBreves(movido(m, { anio: 2025 }) / 100))
    expect(t).toContain(ES['ciudad.ia.fija'])
  })
  it('la ficha se cierra en un año sin esa torre, y no vuelve sola', async () => {
    await pinta(2016)
    elige('transporte')
    const mando = screen.getByRole('slider')
    mando.focus()
    for (const anio of ['2015', '2016']) fireEvent.change(mando, { target: { value: anio } })
    expect(ficha()).toBeNull()
    expect(document.activeElement).toBe(mando)
  })
  it('mover el año vuelve a la vista de un año', async () => {
    await pinta(2025)
    periodo(TODOS)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2019' } })
    expect(panel().querySelector('[data-frase]').textContent).toMatch(/2019/)
    expect(escena.bloque).toBe(100_000)
  })
})

describe('lo que recibe la escena', () => {
  it('cada letrero, su cifra con signo; y el bloque del periodo', async () => {
    await pinta(2025)
    const v = pares(ia, m, { anio: 2025 })
    expect(escena.pares.map((p) => p.id)).toEqual(v.map((p) => p.id))
    for (const [i, p] of v.entries()) {
      const d = p.central - p.real
      expect(escena.pares[i]).toMatchObject({ real: p.real, central: p.central })
      if (sentido(p) !== 'igual')
        expect(escena.pares[i].dif).toBe(`${d > 0 ? '+' : '−'}${eurosBreves(Math.abs(d) / 100)}`)
    }
    expect(escena.pares.find((p) => p.id === 'calles-agua-urbanismo').nombre).toBe('Calles')
    periodo(TODOS)
    expect(escena.bloque).toBe(1_000_000)
  })
  it('en la ciudad real no recibe torres', async () => {
    await pinta(2025)
    elige('gobierno')
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.modo.real'] }))
    expect(escena.pares).toBeNull()
    expect(escena.par).toBeNull()
    expect(escena.servicio).toBeNull()
  })
  it('tocar una torre abre su ficha, y volver deja el foco en su fila', async () => {
    await pinta(2025)
    act(() => escena.alTocar({ tipo: 'par', id: 'sociales' }))
    expect(ficha().dataset.detalle).toBe('sociales')
    expect(escena.par).toBe('sociales')
    expect(document.activeElement).toBe(ficha().querySelector('h2'))
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.dif.volver'] }))
    expect(ficha()).toBeNull()
    expect(document.activeElement.dataset.servicio).toBe('sociales')
  })
})

describe('la ficha', () => {
  it('de cada servicio y año, en orden: importes, frase o motivo, partida, horquilla y aviso', async () => {
    let conFrase = 0
    let conMotivo = 0
    for (const anio of [2016, 2025]) {
      await pinta(anio)
      const { servicios } = m.ejercicios.find((e) => e.anio === anio)
      for (const p of pares(ia, m, { anio })) {
        const c = servicios[p.id]
        elige(p.id)
        const t = ficha().textContent
        const trozos = [euros(p.real / 100), euros(p.central / 100)]
        // El porqué va antes que lo que hace falta para medirlo.
        if (c.frase) trozos.push(`«${c.frase}»`)
        else if (c.motivo) trozos.push(ES[`ciudad.ia.motivo.${c.motivo}`])
        if (p.partida !== null)
          trozos.push(
            `Partía de ${euros(p.partida / 100)}`,
            'no frente al Ayuntamiento',
            'En las 24 pasadas',
          )
        trozos.push(ES['ciudad.ia.fija'])
        if (c.frase) conFrase++
        else if (c.motivo) conMotivo++
        let desde = 0
        for (const x of trozos) {
          const i = t.indexOf(x, desde)
          expect(i, `${anio} ${p.id}: ${x}`).toBeGreaterThanOrEqual(desde)
          desde = i
        }
        // El año en que entra no decide: ni horquilla ni límites.
        if (p.partida === null) {
          expect(t).not.toMatch(/pasadas/)
          expect(ficha().querySelector('details')).toBeNull()
          fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.dif.volver'] }))
          continue
        }
        expect(t).toContain(euros(p.bajo / 100))
        expect(t).toContain(euros(p.alto / 100))
        expect(/al revés/.test(t), p.id).toBe(
          sentido(p) !== 'igual' && p.bajo < p.real && p.alto > p.real,
        )
        // La inercia y los límites, plegados.
        const plegado = ficha().querySelector('details')
        expect(plegado.open).toBe(false)
        expect(plegado.textContent).toContain(euros(c.inercia / 100))
        fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.dif.volver'] }))
      }
      cleanup()
    }
    expect(conFrase).toBeGreaterThan(3)
    expect(conMotivo).toBeGreaterThan(3)
    // Abre la ficha de cada servicio en dos años: con la máquina cargada pasa de los 5 s.
  }, 30_000)
  it('sumando los años no enseña un motivo, que es de un año', async () => {
    await pinta(2025)
    periodo(TODOS)
    elige('gobierno')
    expect(ficha().textContent).toMatch(/por debajo en 11/)
    expect(ficha().textContent).toContain(ES['ciudad.ia.dif.motivos'])
    expect(ficha().querySelector('details')).toBeNull()
    // Cada año es un botón que lleva a su motivo, sin salir de la ficha.
    fireEvent.click(within(ficha()).getByRole('button', { name: '2019' }))
    expect(ficha().dataset.detalle).toBe('gobierno')
    expect(ficha().querySelector('h2').textContent).toMatch(/2019/)
    expect(ficha().textContent).toContain(ES['ciudad.ia.dif.porque'])
    expect(document.activeElement).toBe(ficha().querySelector('h2'))
  })
})

describe('las palabras', () => {
  it('ninguna dice que una ciudad sea mejor, salvo la que dice que no se sabe', () => {
    let miradas = 0
    for (const l of ['es', 'ca'])
      for (const [k, v] of Object.entries(CATALOGUE[l])) {
        if (!k.startsWith('ciudad.ia.') || k === 'ciudad.ia.fija') continue
        expect(v, `${l} ${k}`).not.toMatch(
          /mejor|peor|ahorr|derroch|millor|pitjor|estalvi|malbarat/i,
        )
        miradas++
      }
    expect(miradas).toBeGreaterThan(200)
  })
  it('en valenciano no queda un hueco sin rellenar ni una clave', async () => {
    await pinta(2025, 'ca')
    expect(panel().textContent).not.toMatch(/\{\w+\}|ciudad\.ia\./)
    elige('gobierno')
    expect(ficha().textContent).not.toMatch(/\{\w+\}|ciudad\.ia\./)
    expect(ficha().textContent).toMatch(/va baixar/)
  })
})

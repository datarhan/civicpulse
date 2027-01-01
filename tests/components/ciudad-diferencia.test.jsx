/**
 * El panel y la ficha de «Ciudad con IA», con el fichero publicado: aquí se mira que las frases
 * digan lo que dicen las cifras. La escena es un hueco que apunta lo que recibe.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enEuros, movido, pares, repartido, sentido } from '../../src/ciudad/diferencia'
import { CATALOGUE, LocaleProvider, useLocale } from '../../src/i18n'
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
  it('la fila enseña los tres importes: de dónde partía, adónde llegó y el Ayuntamiento', async () => {
    for (const anio of [2016, 2025]) {
      await pinta(anio)
      for (const p of pares(ia, m, { anio })) {
        if (p.partida === null) continue
        expect(fila(p.id), `${anio} ${p.id}`).toContain(`Partía de ${euros(p.partida / 100)}`)
        if (p.sube || p.baja) expect(fila(p.id)).toContain(`a ${euros(p.central / 100)}.`)
        expect(fila(p.id)).toContain(`El Ayuntamiento gastó ${euros(p.real / 100)}.`)
      }
      cleanup()
    }
  })
  it('dice cuánto movió el modelo ese año y qué pasaría si hubiera repetido', async () => {
    await pinta(2025)
    const t = () => panel().querySelector('[data-movio]')?.textContent ?? null
    expect(t()).toContain(`movió ${euros(325_000)} de unos servicios a otros`)
    expect(t()).toContain(
      `su reparto de 2024, los dos repartos diferirían casi lo mismo, ${eurosBreves(3_688_431)}`,
    )
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2015' } })
    // Otra cifra que la de arriba: sin «casi lo mismo».
    expect(t()).toContain(
      `el del Ayuntamiento en 2014, los dos repartos diferirían en ${euros(639_395)}`,
    )
    periodo(TODOS)
    expect(t()).toBeNull()
    expect(panel().textContent).toContain(ES['ciudad.ia.dif.propio'])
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
      // La resta que hace quien lee los dos importes escritos, que es la de la ficha.
      const d = enEuros(p.central) - enEuros(p.real)
      expect(escena.pares[i]).toMatchObject({ real: p.real, central: p.central })
      if (sentido(p) !== 'igual')
        expect(escena.pares[i].dif).toBe(`${d > 0 ? '+' : '−'}${eurosBreves(Math.abs(d))}`)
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
  it('de cada servicio y año, los tres pasos en orden, y las salvedades a la vista', async () => {
    cuentas = conAvance(CUENTAS, 2025)
    const visto = { frase: 0, motivo: 0, igual: 0, aunMas: 0, entra: 0 }
    for (const anio of [2016, 2025]) {
      await pinta(anio)
      const { servicios } = m.ejercicios.find((e) => e.anio === anio)
      for (const p of pares(ia, m, { anio })) {
        const c = servicios[p.id]
        elige(p.id)
        const t = ficha().textContent
        // El año en que entra no decide: ni pasos, ni horquilla, ni límites.
        if (p.partida === null) {
          visto.entra++
          expect(t).toContain(euros(p.real / 100))
          expect(t).toContain(ES['ciudad.ia.dif.entra'])
          expect(t).not.toMatch(/pasadas/)
          expect(ficha().querySelector('details')).toBeNull()
          expect(ficha().querySelector('ol')).toBeNull()
          fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.dif.volver'] }))
          continue
        }
        const pasos = [...ficha().querySelectorAll('ol > li')].map((x) => x.textContent)
        expect(pasos).toHaveLength(3)
        const [uno, dos, tres] = pasos
        const antes = m.ejercicios.find((e) => e.anio === anio - 1).servicios[p.id].central
        expect(uno).toContain(`1. De dónde partía el modelo: ${euros(p.partida / 100)}`)
        expect(uno).toContain(`En ${anio - 1} le dio ${euros(antes / 100)}.`)
        const paso = euros(Math.abs(enEuros(p.central) - enEuros(p.partida)))
        if (p.sube) expect(dos).toContain(`lo subió ${paso}, hasta ${euros(p.central / 100)}`)
        else if (p.baja) expect(dos).toContain(`lo bajó ${paso}, hasta ${euros(p.central / 100)}`)
        else {
          visto.igual++
          expect(dos).toContain(`lo dejó igual, en ${euros(p.central / 100)}`)
          expect(dos).not.toContain(ES['ciudad.ia.motivo.sin-cambios'])
          expect(dos).toMatch(/Igual que su punto de partida\. Recibe más que en/)
        }
        expect(/Aun así recibe más/.test(dos), p.id).toBe(p.baja > 0 && p.central > antes)
        if (/Aun así/.test(dos)) visto.aunMas++
        if (c.frase) {
          visto.frase++
          expect(dos).toContain(`«${c.frase}»`)
          expect(dos).toContain('no frente al Ayuntamiento')
        } else if (c.motivo !== 'sin-cambios') {
          visto.motivo++
          expect(dos).toContain(ES[`ciudad.ia.motivo.${c.motivo}`])
        }
        expect(tres).toContain(`3. Qué gastó el Ayuntamiento: ${euros(p.real / 100)}`)
        const dif = enEuros(p.central) - enEuros(p.real)
        expect(tres).toContain(
          `El modelo le da ${euros(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que el Ayuntamiento.`,
        )
        // De qué dinero se habla, antes que ninguna cifra.
        expect(t.indexOf(ES['ciudad.ia.dif.soloEsto'])).toBeGreaterThan(0)
        expect(t.indexOf(ES['ciudad.ia.dif.soloEsto'])).toBeLessThan(t.indexOf(uno))
        // Las salvedades van fuera de los pliegues.
        const plegado = ficha().querySelector('details')
        const aLaVista = t.replace(plegado.textContent, '')
        for (const x of [
          'En las 24 pasadas',
          euros(p.bajo / 100),
          euros(p.alto / 100),
          ES['ciudad.ia.dif.anotado'],
          ES['ciudad.ia.fija'],
          ...(anio === 2025 ? [ES['ciudad.provisional']] : []),
        ])
          expect(aLaVista, `${anio} ${p.id}`).toContain(x)
        expect(/al revés/.test(t), p.id).toBe(
          sentido(p) !== 'igual' && p.bajo < p.real && p.alto > p.real,
        )
        expect(plegado.open).toBe(false)
        expect(plegado.textContent).toContain(euros(c.inercia / 100))
        fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.dif.volver'] }))
      }
      cleanup()
    }
    for (const [k, n] of Object.entries(visto)) expect(n, k).toBeGreaterThan(0)
    // Abre la ficha de cada servicio en dos años: con la máquina cargada pasa de los 5 s.
  }, 30_000)
  it('sumando los años, de Transporte no dice que salga del reparto de 2014', async () => {
    await pinta(2025)
    periodo(TODOS)
    elige('transporte')
    const uno = ficha().querySelector('ol > li').textContent
    expect(uno).toMatch(/empieza en 2016/)
    expect(uno).not.toMatch(/2014/)
  })
  it('2015 parte del Ayuntamiento, y Transporte en 2017 de un importe que no eligió', async () => {
    await pinta(2015)
    elige('educacion')
    let [uno, dos] = [...ficha().querySelectorAll('ol > li')].map((x) => x.textContent)
    expect(uno).toContain(`En 2014 el Ayuntamiento gastó ${euros(ia.partida.educacion / 100)}.`)
    expect(uno).not.toContain('le dio')
    // Lo subió, y recibió menos: en 2015 había menos dinero.
    expect(dos).toMatch(/lo subió.*Aun así recibe menos que en 2014/)
    cleanup()
    await pinta(2017)
    elige('transporte')
    ;[uno] = [...ficha().querySelectorAll('ol > li')].map((x) => x.textContent)
    expect(uno).toContain('tuvo el importe del Ayuntamiento')
    expect(uno).not.toContain('le dio')
  })
  it('el hecho que se le contó va con su motivo, y no le ponemos un año que no le dijimos', async () => {
    await pinta(2025)
    elige('parques')
    const dos = ficha().querySelectorAll('ol > li')[1].textContent
    expect(dos).toContain(ES['ciudad.ia.paso.hecho.2025'])
    expect(ES['ciudad.ia.paso.hecho.2025']).not.toMatch(/2024/)
  })
  it('sumando los años no enseña un motivo, que es de un año', async () => {
    await pinta(2025)
    periodo(TODOS)
    elige('gobierno')
    expect(ficha().textContent).toMatch(/por debajo en 11/)
    expect(ficha().textContent).toContain(ES['ciudad.ia.dif.motivos'])
    const g = pares(ia, m, 'todos').find((p) => p.id === 'gobierno')
    expect(ficha().querySelectorAll('ol > li')).toHaveLength(3)
    expect(ficha().querySelectorAll('ol > li')[2].textContent).toContain(euros(g.real / 100))
    expect(ficha().textContent).toContain(euros(g.central / 100))
    expect(ficha().querySelector('details')).toBeNull()
    // Cada año es un botón que lleva a su motivo, sin salir de la ficha.
    fireEvent.click(within(ficha()).getByRole('button', { name: '2019' }))
    expect(ficha().dataset.detalle).toBe('gobierno')
    expect(ficha().querySelector('h2').textContent).toMatch(/2019/)
    expect(ficha().querySelectorAll('ol > li')[1].textContent).toMatch(/Motivo que eligió|«/)
    expect(document.activeElement).toBe(ficha().querySelector('h2'))
  })
})

describe('los tres pasos, contados en las torres', () => {
  const boton = () => ficha().querySelector('.cp-ciudad__contar')
  const va = () => ficha()?.dataset.cuenta
  const pasa = (ms) => act(() => vi.advanceTimersByTime(ms))
  const lista3d = () => {
    const api = { cuentaPar: vi.fn(), sueltaEdificio() {} }
    act(() => {
      escena.alMontar(api)
      escena.alCambiarFase('lista')
    })
    return api.cuentaPar
  }
  afterEach(() => vi.useRealTimers())

  it.each([
    ['es', 'gobierno', 'El modelo partía de', 'El modelo lo bajó', 'El Ayuntamiento gastó'],
    ['ca', 'seguridad', 'El model partia de', 'El model ho va pujar', 'L’Ajuntament va gastar'],
  ])('en %s van uno detrás de otro, con sus importes, y acaba', async (l, id, ...dicho) => {
    await pinta(2025, l)
    elige(id)
    const cuenta = lista3d()
    const p = pares(ia, m, { anio: 2025 }).find((x) => x.id === id)
    vi.useFakeTimers()
    fireEvent.click(boton())
    for (let n = 1; n < 4; n++) {
      expect(va()).toBe(String(n))
      // Y se dice en voz alta: el letrero de la torre no lo lee nadie.
      expect(ficha().querySelector('[role="status"]').textContent).toContain(dicho[n - 1])
      pasa(7000)
    }
    expect(va()).toBeUndefined()
    const importes = [p.partida, 100 * Math.abs(enEuros(p.central) - enEuros(p.partida)), p.real]
    expect(cuenta.mock.calls).toEqual([
      ...dicho.map((x, i) => [id, i + 1, `${x} ${euros(importes[i] / 100)}`]),
      [id, 0, null],
    ])
  })
  it('el letrero dice lo mismo que la ficha en todos los servicios y años', async () => {
    const n = { subió: 0, bajó: 0, 'dejó igual': 0 }
    for (const { anio } of m.ejercicios) {
      await pinta(anio)
      const cuenta = lista3d()
      for (const p of pares(ia, m, { anio }).filter((x) => x.partida !== null)) {
        act(() => escena.alTocar({ tipo: 'par', id: p.id }))
        vi.useFakeTimers()
        fireEvent.click(boton())
        pasa(4600)
        const [, , dicho] = cuenta.mock.calls.at(-1)
        const verbo = Object.keys(n).find((x) => dicho.includes(x))
        const titulo = ficha().querySelectorAll('.cp-ciudad__pasos h3')[1].textContent
        expect(titulo, `${anio} ${p.id}`).toContain(dicho.replace('El modelo ', ''))
        n[verbo]++
        fireEvent.click(boton())
        vi.useRealTimers()
      }
      cleanup()
    }
    expect(Math.min(...Object.values(n))).toBeGreaterThan(20)
  }, 30_000)
  it('se para cuando se pide, y no sigue', async () => {
    await pinta(2025)
    elige('gobierno')
    const cuenta = lista3d()
    vi.useFakeTimers()
    fireEvent.click(boton())
    fireEvent.click(boton())
    pasa(30_000)
    expect(va()).toBeUndefined()
    expect(cuenta.mock.calls.map((c) => c[1])).toEqual([1, 0])
  })
  it('donde la ficha tapa las torres se queda en el tercero, hasta que la abre quien lee', async () => {
    await pinta(2025)
    elige('gobierno')
    lista3d()
    const marco = document.querySelector('.cp-ciudad__marco')
    Object.defineProperty(marco, 'clientWidth', { value: 351 })
    vi.useFakeTimers()
    fireEvent.click(boton())
    for (let n = 0; n < 6; n++) pasa(7000)
    expect(va()).toBe('3')
    expect(boton().textContent).toBe(ES['ciudad.ia.cuenta.entera'])
    fireEvent.click(boton())
    expect(va()).toBeUndefined()
  })
  it('los años en marcha se paran: al cambiar lo cortarían', async () => {
    await pinta(2016)
    elige('gobierno')
    lista3d()
    vi.useFakeTimers()
    fireEvent.click(document.querySelector('.cp-ciudad__linea button'))
    fireEvent.click(boton())
    pasa(4000)
    expect(escena.anio).toBe(2016)
    expect(va()).toBe('1')
  })
  it('otro año u otra torre lo dejan', async () => {
    await pinta(2025)
    elige('gobierno')
    lista3d()
    fireEvent.click(boton())
    act(() => escena.alTocar({ tipo: 'par', id: 'salud' }))
    expect(ficha().dataset.detalle).toBe('salud')
    expect(va()).toBeUndefined()
    fireEvent.click(boton())
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2024' } })
    expect(va()).toBeUndefined()
  })
  it('sin ciudad dibujada, sumando los años o el año en que entra, no hay nada que contar', async () => {
    await pinta(2016)
    elige('gobierno')
    expect(boton()).toBeNull()
    lista3d()
    expect(boton()).not.toBeNull()
    act(() => escena.alTocar({ tipo: 'par', id: 'transporte' }))
    expect(boton()).toBeNull()
    fireEvent.click(ficha().querySelector('.cp-ciudad__volver'))
    periodo(TODOS)
    elige('gobierno')
    expect(boton()).toBeNull()
  })
})

describe('las palabras', () => {
  it('en valenciano, las fichas de los años raros salen enteras', async () => {
    const V = CATALOGUE.ca
    for (const [anio, id, dice] of [
      [2015, 'educacion', /En 2014 l’Ajuntament va gastar.*Així i tot rep menys que en 2014/],
      [2017, 'transporte', /va tindre l’import de l’Ajuntament/],
      [2020, 'sociales', /Al model se li conta en 2021/],
      [2021, 'salud', /des de l’any anterior hi havia una pandèmia/],
      [2025, 'educacion', /Igual que el seu punt de partida\. Rep més que en 2024/],
    ]) {
      await pinta(anio, 'ca')
      elige(id)
      const t = ficha().textContent
      expect(t, `${anio} ${id}`).toMatch(dice)
      expect(t).toContain(V['ciudad.ia.fija'])
      expect(t).not.toMatch(/\{\w+\}|ciudad\.ia\./)
      cleanup()
    }
  })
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

describe('todos los servicios, contados a la vez', () => {
  const DURAN = [5000, 7500, 7500, 60_000]
  const boton = () => panel().querySelector('.cp-ciudad__contar')
  const va = () => panel()?.dataset.cuenta
  const voz = () => panel().querySelector('[role="status"]').textContent
  const pasa = (ms) => act(() => vi.advanceTimersByTime(ms))
  const lista3d = () => {
    const api = { cuentaPar: vi.fn(), cuentaTodas: vi.fn(), sueltaEdificio() {} }
    act(() => {
      escena.alMontar(api)
      escena.alCambiarFase('lista')
    })
    return api.cuentaTodas
  }
  const numero = (x) => Number(x.match(/([\d.]+)\s€/)[1].replaceAll('.', ''))
  afterEach(() => vi.useRealTimers())

  it.each([
    ['es', 'el modelo quitó', 'el modelo dio', 'en el modelo'],
    ['ca', 'el model va llevar', 'el model va donar', 'en el model'],
  ])(
    'en %s van los cuatro momentos, con lo suyo, y se queda en el último',
    async (l, quito, dio, ayto) => {
      await pinta(2025, l)
      const cuenta = lista3d()
      vi.useFakeTimers()
      fireEvent.click(boton())
      for (const [i, paso] of ['1', '2', '2', '3'].entries()) {
        expect(va()).toBe(paso)
        expect(voz()).not.toBe('')
        pasa(DURAN[i])
      }
      // No se va solo: la salvedad tiene que dar tiempo a leerse, y se dice también en voz alta.
      expect(va()).toBe('3')
      expect(voz()).toContain(CATALOGUE[l]['ciudad.ia.fija'])
      fireEvent.click(boton())
      expect(va()).toBeUndefined()
      expect(cuenta.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4, 0])
      const [a, b, c, d, z] = cuenta.mock.calls.map((x) => x[1])
      expect(a.textos).toEqual([])
      expect(z).toBeNull()
      for (const [que, dice] of [
        [b, quito],
        [c, dio],
        [d, ayto],
      ]) {
        expect(que.textos.length).toBeGreaterThan(4)
        for (const [, x] of que.textos) expect(x).toContain(dice)
      }
    },
  )
  it('en todos los años, lo que quitó y lo que dio son los de los datos y cuadran', async () => {
    let anios = 0
    for (const { anio } of m.ejercicios) {
      await pinta(anio)
      const cuenta = lista3d()
      const v = pares(ia, m, { anio })
      vi.useFakeTimers()
      fireEvent.click(boton())
      for (const k of [0, 1]) {
        pasa(DURAN[k])
        // El mayor y el resto, tal como se escriben, suman lo del título.
        const [titulo, mayor, resto] = [
          ...panel()
            .querySelector('.cp-ciudad__pasos li:nth-child(2)')
            .textContent.matchAll(/[\d.]+\s€/g),
        ].map(([x]) => numero(x))
        expect(mayor + resto, `${anio} ${k}`).toBe(titulo)
      }
      const [, quita, da] = cuenta.mock.calls.map((x) => x[1])
      for (const [que, k] of [
        [quita, 'baja'],
        [da, 'sube'],
      ]) {
        const suyos = v.filter((p) => p[k])
        expect(que.textos.map(([id]) => id).sort(), `${anio} ${k}`).toEqual(
          suyos.map((p) => p.id).sort(),
        )
        for (const [id, x] of que.textos) {
          const p = suyos.find((q) => q.id === id)
          expect(numero(x)).toBe(Math.abs(enEuros(p.central) - enEuros(p.partida)))
        }
        // Uno por servicio, como mucho, de redondear cada importe.
        const suma = que.textos.reduce((s, [, x]) => s + numero(x), 0)
        expect(Math.abs(suma - numero(que.monton)), `${anio} ${k}`).toBeLessThanOrEqual(
          suyos.length,
        )
      }
      vi.useRealTimers()
      cleanup()
      anios++
    }
    expect(anios).toBeGreaterThan(10)
  }, 30_000)
  it('la comparación con el Ayuntamiento lleva al lado que no es una nota', async () => {
    await pinta(2025)
    lista3d()
    vi.useFakeTimers()
    fireEvent.click(boton())
    for (const ms of DURAN.slice(0, 3)) pasa(ms)
    expect(va()).toBe('3')
    expect(panel().textContent).toContain(ES['ciudad.ia.fija'])
    expect(panel().textContent).toContain(eurosBreves(movido(m, { anio: 2025 }) / 100))
  })
  it('2015 parte del Ayuntamiento, y el que entra en 2016 se dice', async () => {
    for (const [anio, dice] of [
      [2015, ES['ciudad.ia.todas.de2014']],
      [2016, 'empieza ese año'],
    ]) {
      await pinta(anio)
      lista3d()
      fireEvent.click(boton())
      expect(voz()).toContain(dice)
      cleanup()
    }
  })
  it('se para cuando se pide, con el foco en el botón, y no sigue', async () => {
    await pinta(2025)
    const cuenta = lista3d()
    vi.useFakeTimers()
    boton().focus()
    fireEvent.click(boton())
    expect(document.activeElement).toBe(boton())
    fireEvent.click(boton())
    expect(document.activeElement).toBe(boton())
    pasa(40_000)
    expect(cuenta.mock.calls.map((c) => c[0])).toEqual([1, 0])
  })
  it('un doble clic no lo para, y otro idioma lo deja', async () => {
    const Cambia = () => {
      const { setLocale } = useLocale()
      return <button onClick={() => setLocale('ca')}>otro idioma</button>
    }
    render(
      <MemoryRouter initialEntries={['/laboratorio/ciudad?anio=2025&ciudad=ia']}>
        <LocaleProvider>
          <Cambia />
          <Ciudad />
        </LocaleProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('region', { name: ES['ciudad.ia.titulo'] })
    const cuenta = lista3d()
    fireEvent.click(boton())
    fireEvent.click(boton(), { detail: 2 })
    expect(va()).toBe('1')
    fireEvent.click(screen.getByText('otro idioma'))
    expect(va()).toBeUndefined()
    expect(cuenta.mock.calls.map((c) => c[0])).toEqual([1, 0])
  })
  it('donde la ficha tapa las torres se queda en el tercero', async () => {
    await pinta(2025)
    lista3d()
    const marco = document.querySelector('.cp-ciudad__marco')
    Object.defineProperty(marco, 'clientWidth', { value: 351 })
    vi.useFakeTimers()
    fireEvent.click(boton())
    for (let n = 0; n < 8; n++) pasa(9000)
    expect(va()).toBe('3')
    expect(boton().textContent).toBe(ES['ciudad.ia.todas.lista'])
  })
  it('otro año, cerrar o tocar una torre lo dejan, y se avisa a la escena', async () => {
    for (const deja of [
      () => fireEvent.change(screen.getByRole('slider'), { target: { value: '2024' } }),
      () => fireEvent.click(screen.getByRole('button', { name: ES['ciudad.panel.cerrar'] })),
      () => act(() => escena.alTocar({ tipo: 'par', id: 'salud' })),
    ]) {
      await pinta(2025)
      const cuenta = lista3d()
      fireEvent.click(boton())
      deja()
      expect(va()).toBeUndefined()
      expect(cuenta.mock.calls.map((c) => c[0])).toEqual([1, 0])
      cleanup()
    }
  })
  it('sumando los años o sin ciudad dibujada no hay botón', async () => {
    await pinta(2025)
    expect(boton()).toBeNull()
    lista3d()
    expect(boton()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: TODOS }))
    expect(boton()).toBeNull()
  })
})

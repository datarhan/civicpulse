/**
 * La ciudad con IA dentro de /laboratorio/ciudad. El reparto es inventado (ninguna cifra de
 * aquí es un resultado); las cuentas y los cargos son los publicados.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import { deCada100, puntoDePartida, puntos, titular } from '../../src/ciudad/ia'
import Ciudad from '../../src/pages/Ciudad'
import { CATALOGUE, LocaleProvider } from '../../src/i18n'
import { euros } from '../../src/lib/formatters'
import { invalidateSnapshots } from '../../src/lib/snapshot-store'
import { MOTIVOS, reparosDeFrase } from '../../src/scraper/reparto-consigna'
import { resume } from '../../src/scraper/reparto-publica'
import { ejerciciosDe, trayectoria } from '../../src/scraper/reparto'
import { SERVICIOS } from '../../src/scraper/servicios-municipales'
import { extra, publicas } from '../fixtures/ciudad-ia-falsa'
import { conAvance } from '../fixtures/cuentas-en-avance'

vi.mock('../../src/components/ciudad/Escena', () => ({ default: () => <div data-escena="" /> }))

// En pantalla ancha: en una estrecha el panel nace cerrado.
window.happyDOM.setViewport({ width: 1280 })
const CUENTAS = readFileSync('public/data/ejecucion-programas.json', 'utf8')
const SITIO = '<!doctype html><title>CivicPulse</title>'
const FIJA = CATALOGUE.es['ciudad.ia.fija']
let c
beforeAll(() => {
  c = JSON.parse(JSON.stringify(resume(publicas, extra)))
}, 60_000)

let pedidos
function pinta({
  anio = 2019,
  modo = 'ia',
  idioma = 'es',
  ia = () => c,
  veda = null,
  cuentas = CUENTAS,
} = {}) {
  localStorage.setItem('cp:lang', idioma)
  invalidateSnapshots()
  pedidos = []
  globalThis.fetch = vi.fn(async (input) => {
    const path = String(input)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]
    pedidos.push(path)
    if (path === '/data/ejecucion-programas.json') return new Response(cuentas)
    if (path === '/data/promises.json')
      return veda === 'caido'
        ? new Response('no', { status: 500 })
        : new Response(JSON.stringify({ frozenUntil: veda }))
    if (path === '/data/ciudad-ia.json') {
      const x = ia()
      return new Response(typeof x === 'string' ? x : JSON.stringify(x), {
        headers: { 'content-type': typeof x === 'string' ? 'text/html' : 'application/json' },
      })
    }
    return new Response(readFileSync(resolve('public', `.${path}`)))
  })
  return render(
    <MemoryRouter
      initialEntries={[`/laboratorio/ciudad?anio=${anio}${modo ? `&ciudad=${modo}` : ''}`]}
    >
      <LocaleProvider>
        <Ciudad />
      </LocaleProvider>
    </MemoryRouter>,
  )
}
const seccion = () => screen.findByRole('region', { name: CATALOGUE.es['ciudad.ia.titulo'] })
const reales = () => screen.findByRole('heading', { name: /En qué se gastó/ })
const fila = (tabla, id) => document.querySelector(`[data-tabla="${tabla}"] [data-fila="${id}"]`)

afterEach(() => {
  cleanup()
  localStorage.clear()
  invalidateSnapshots()
})

describe('el titular', () => {
  const con = (cambia) => {
    const m = structuredClone(c.modelos[0])
    for (const { id } of SERVICIOS) {
      const v = m.veredictos[id]
      Object.assign(v, { direccion: 'sin-direccion', causa: 'azar' }, cambia[id] ?? cambia.todos)
      v.limpias = { pasadas: 24, mediana: v.mediana, mismoSigno: 20, ...cambia[id]?.limpias }
      Object.assign(v, { mismoSigno: 20, azar: { bajo: -0.5, alto: 0.5 } }, cambia[id])
      v.hasta2020 = { ...v.hasta2020, direccion: v.direccion, ...cambia[id]?.hasta2020 }
    }
    return titular(m)
  }
  const mas = { direccion: 'mas', causa: 'cumple', mediana: 0.02 }
  it('una dirección que aguanta va sin reserva', () => {
    expect(con({ salud: mas })).toEqual({
      iguales: false,
      mas: [{ id: 'salud', reservas: [] }],
      menos: [],
      sinDireccion: 14,
      sinProbar: 0,
      unanimes: 0,
      alBorde: [],
    })
  })
  it('la que no se repite en 2015–2020 o sin las pasadas con fallos lo dice', () => {
    const otra = { ...mas, hasta2020: { direccion: 'sin-direccion' } }
    expect(con({ salud: otra }).mas[0].reservas).toEqual(['periodo'])
    expect(con({ salud: { ...mas, limpias: { mediana: null } } }).mas[0].reservas).toEqual([
      'sinLimpias',
    ])
    for (const mediana of [-0.01, 0])
      expect(con({ salud: { ...mas, limpias: { mediana } } }).mas[0].reservas).toEqual(['fallos'])
  })
  it('cuenta aparte las que no se prueban, y si todas salen iguales lo dice', () => {
    const no = { direccion: 'no-se-prueba', causa: 'un-lado' }
    expect(con({ parques: no })).toMatchObject({ sinDireccion: 14, sinProbar: 1 })
    expect(con({ todos: { ...no, causa: 'iguales' } })).toMatchObject({ iguales: true })
  })
  it('cuenta las que van todas al mismo lado y sólo fallan por lo que da el azar', () => {
    const todas = { mismoSigno: c.modelos[0].pasadas }
    expect(
      con({ salud: todas, deporte: todas, fiestas: { ...todas, causa: 'pocas' } }),
    ).toMatchObject({ unanimes: 2 })
  })
  it('dice cuál queda al borde de lo que da el azar, por dentro y por fuera', () => {
    const azar = { bajo: -0.03, alto: 0.04485 }
    const dentro = { mediana: 0.04448, azar }
    expect(con({ sociales: dentro }).alBorde).toEqual(['sociales'])
    expect(con({ sociales: { ...mas, mediana: 0.0455, azar } }).alBorde).toEqual(['sociales'])
    expect(con({ sociales: { ...dentro, mediana: -0.0295 } }).alBorde).toEqual(['sociales'])
    for (const otra of [{ mediana: 0.04 }, { causa: 'pocas' }])
      expect(con({ sociales: { ...dentro, ...otra } }).alBorde).toEqual([])
  })
  it('nadie que vaya siempre al mismo lado se queda en «sin dirección»', () => {
    for (const [l, no] of [
      ['es', /sin dirección/i],
      ['ca', /sense direcció/i],
    ])
      for (const [k, v] of Object.entries(CATALOGUE[l]))
        if (k.startsWith('ciudad.ia.')) expect(v, k).not.toMatch(no)
  })
  it('dice con qué se compara: con el reparto de 2014, nunca con el Ayuntamiento', () => {
    for (const l of ['es', 'ca'])
      for (const k of ['titular.mas', 'titular.menos', 'causa.mas', 'causa.menos']) {
        expect(CATALOGUE[l][`ciudad.ia.${k}`], k).toMatch(/2014/)
        expect(CATALOGUE[l][`ciudad.ia.${k}`], k).not.toMatch(/A(yunta|junta)ment/)
      }
  })
  it('los puntos llevan su signo', () => {
    expect([0.0004, 0.09].map(deCada100)).toEqual(['0,0', '9,0'])
    expect([0.0244, -0.05, 0, 0.0001].map(puntos)).toEqual(['+2,4', '−5,0', '0,0', '0,0'])
  })
})

describe('cuándo se enseña', () => {
  it('sin pedirla no se carga, y el botón la pide', async () => {
    pinta({ modo: null })
    await reales()
    expect(pedidos).not.toContain('/data/ciudad-ia.json')
    const boton = (n) => screen.getByRole('button', { name: n })
    expect(boton('Ciudad real').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(boton('Ciudad con IA'))
    await seccion()
    expect(boton('Ciudad con IA').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(boton('Ciudad real'))
    await reales()
    expect(document.querySelector('[data-tabla]')).toBeNull()
  })
  it('en veda dice que se retira, no la pide y deja la ciudad real', async () => {
    pinta({ veda: '2999-01-01' })
    await screen.findByText(CATALOGUE.es['ciudad.ia.veda'])
    await reales()
    expect(pedidos).not.toContain('/data/ciudad-ia.json')
    expect(document.querySelector('[data-tabla]')).toBeNull()
  })
  it.each([
    ['no se sabe si hay veda', { veda: 'caido' }],
    ['la fecha no se entiende', { veda: 'junio' }],
    ['el sitio contesta su HTML', { ia: () => SITIO }],
  ])('si %s, no habla de elecciones: dice que no se ha podido cargar', async (_, o) => {
    pinta(o)
    await screen.findByText(CATALOGUE.es['ciudad.ia.fallo'])
    await reales()
    expect(document.body.textContent).not.toMatch(/periodo electoral/)
  })
})

describe('lo que se lee', () => {
  it('cada servicio, con lo del Ayuntamiento, lo del modelo y lo que va entre medias', async () => {
    pinta({ anio: 2019 })
    await seccion()
    const { servicios } = c.modelos[0].ejercicios.find((e) => e.anio === 2019)
    for (const { id } of SERVICIOS) {
      const x = servicios[id]
      const t = fila('anio', id).textContent
      for (const k of ['real', 'central', 'inercia', 'bajo', 'alto'])
        expect(t, `${id} ${k}`).toContain(euros(x[k] / 100))
      expect(fila('direcciones', id), id).not.toBeNull()
      expect(fila('pruebas', id), id).not.toBeNull()
    }
    expect(document.querySelectorAll('[data-tabla="anio"] tbody tr')).toHaveLength(15)
  })
  it('el punto de partida es el que vio el modelo, en todos los años', () => {
    // Lo que se ve en la página se calcula desde el fichero; el motor lo da año a año.
    const m = c.modelos[0]
    const vistos = {}
    trayectoria(ejerciciosDe(JSON.parse(CUENTAS)), (t) => {
      vistos[t.anio] = t.base
      const { servicios } = m.ejercicios.find((e) => e.anio === t.anio)
      return Object.fromEntries(Object.keys(t.base).map((id) => [id, servicios[id].central]))
    })
    expect(Object.keys(vistos)).toHaveLength(11)
    for (const [anio, base] of Object.entries(vistos))
      expect(puntoDePartida(c, m, Number(anio)), anio).toEqual(base)
    expect(puntoDePartida(c, m, 2014)).toEqual({})
    expect(puntoDePartida(c, m, 2016).transporte).toBeUndefined()
  })
  it.each([
    [2015, /reparto del Ayuntamiento en 2014 con el dinero de 2015/],
    [2019, /su reparto de 2018 con el dinero de 2019/],
  ])('en %i el detalle enseña el punto de partida y dice qué es', async (anio, que) => {
    pinta({ anio })
    await seccion()
    fireEvent.click(document.querySelector('[data-servicio="cultura"]'))
    const d = document.querySelector('[data-detalle="cultura"]').textContent
    expect(d).toContain(euros(puntoDePartida(c, c.modelos[0], anio).cultura / 100))
    expect(d).toMatch(que)
    expect(d).toMatch(/No le dijimos cuánto gastó el Ayuntamiento/)
  })
  it('quien entra ese año no tiene punto de partida', async () => {
    pinta({ anio: 2016 })
    await seccion()
    fireEvent.click(document.querySelector('[data-servicio="transporte"]'))
    expect(document.querySelector('[data-detalle="transporte"]').textContent).not.toMatch(
      /[Pp]unto de partida/,
    )
  })
  it('transporte no existe en 2015 y en 2016 empieza con lo del Ayuntamiento', async () => {
    pinta({ anio: 2015 })
    await seccion()
    expect(fila('anio', 'transporte').textContent).toMatch(/sin importe en ese ejercicio/)
    expect(fila('anio', 'transporte').textContent).not.toMatch(/€/)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2016' } })
    expect(fila('anio', 'transporte').textContent).toMatch(/empieza con el importe/)
    expect(fila('anio', 'transporte').textContent).not.toMatch(/(^|\D)0 €/)
  })
  it('la advertencia va en el panel y con la tabla, y la diferencia no lleva color', async () => {
    pinta()
    const s = await seccion()
    expect(within(s).getByText(FIJA)).toBeTruthy()
    const panel = document.querySelector('#ciudad-panel')
    expect(within(panel).getByText(FIJA)).toBeTruthy()
    const difs = document.querySelectorAll('[data-dif]')
    expect(difs.length).toBeGreaterThan(25)
    for (const d of difs) expect(d.getAttribute('style')).toBeNull()
  })
  it.each([
    [2014, /empiezan iguales/],
    [2020, /pandemia/],
    [2021, /pandemia/],
    [2024, /29 de octubre/],
    [2025, /inundación/],
  ])('%i dice qué pasó', async (anio, que) => {
    pinta({ anio })
    await seccion()
    for (const e of document.querySelectorAll('[data-hecho]')) expect(e.textContent).toMatch(que)
    expect(document.querySelectorAll('[data-hecho]')).toHaveLength(2)
  })
  it('la columna de no tocar nada dice que es el reparto de 2014, no el año anterior', async () => {
    pinta()
    await seccion()
    const cabeza = [...document.querySelectorAll('[data-tabla="anio"] thead th')]
    expect(cabeza[4].textContent).toMatch(/reparto de 2014/)
  })
  it('dice qué años son un avance, y calla si no hay ninguno', async () => {
    const con = (anio) => JSON.stringify(conAvance(JSON.parse(CUENTAS), anio))
    pinta({ cuentas: con(2025) })
    await seccion()
    expect(document.querySelector('#reparto-ia').textContent).toMatch(/2025 son un avance/)
    cleanup()
    pinta({ cuentas: con(null) })
    await seccion()
    expect(document.querySelector('#reparto-ia').textContent).not.toMatch(/son un avance/)
  })
  it('de qué lado van las pasadas, aunque la del medio se redondee a cero', async () => {
    const otra = structuredClone(c)
    Object.assign(otra.modelos[0].veredictos.transporte, { mediana: -0.0004, mismoSigno: 16 })
    pinta({ ia: () => otra })
    await seccion()
    expect(fila('direcciones', 'transporte').textContent).toMatch(/16 \/ \d+ a menos/)
  })
  it('si todas las pasadas son del mismo día, dice un día; si no, los dos', async () => {
    pinta()
    await seccion()
    const texto = () => document.querySelector('#reparto-ia').textContent
    expect(texto()).toMatch(/de su programa, el 27 de diciembre de 2026\./)
    cleanup()
    const otra = structuredClone(c)
    otra.modelos[0].hasta = '2026-12-29'
    pinta({ ia: () => otra })
    await seccion()
    expect(texto()).toMatch(/entre el 27 de diciembre de 2026 y el 29 de diciembre de 2026\./)
  })
  it('un año sin respuesta válida lo dice', async () => {
    const otra = structuredClone(c)
    otra.modelos[0].ejercicios.find((e) => e.anio === 2019).valida = false
    pinta({ ia: () => otra })
    await seccion()
    expect(document.body.textContent).toMatch(/no valió ninguna de las tres respuestas/)
  })
  it('una frase sólo sale si está firmada, y dice de quién es', async () => {
    const otra = structuredClone(c)
    otra.modelos[0].ejercicios.find((e) => e.anio === 2019).servicios.sociales.frase =
      'Se refuerza la atención.'
    otra.modelos[0].frases = {
      textos: 'x',
      firma: 'Ana P.',
      firmadoEl: '2026-12-28',
      publicadas: 1,
      retenidas: 3,
    }
    pinta({ ia: () => otra })
    await seccion()
    fireEvent.click(document.querySelector('[data-servicio="sociales"]'))
    expect(document.querySelector('[data-detalle="sociales"]').textContent).toMatch(
      /escribió el modelo.*Se refuerza la atención\./,
    )
    expect(document.body.textContent).toMatch(/Ana P\./)
    cleanup()
    pinta()
    await seccion()
    expect(document.body.textContent).toMatch(/nadie las ha revisado/)
  })
  it('si las cuentas de hoy son otras, dice qué años', async () => {
    const otra = structuredClone(c)
    otra.modelos[0].ejercicios.find((e) => e.anio === 2017).servicios.cultura.real += 100
    pinta({ ia: () => otra })
    await seccion()
    expect(document.querySelector('[data-movidas]').textContent).toMatch(/2017/)
    cleanup()
    pinta({ ia: () => ({ ...c, partida: { ...c.partida, cultura: 1 } }) })
    await seccion()
    expect(document.querySelector('[data-movidas]').textContent).toMatch(/: 2014\./)
    cleanup()
    pinta()
    await seccion()
    expect(document.querySelector('[data-movidas]')).toBeNull()
  })
  it('en valenciano no queda castellano del sitio', async () => {
    pinta({ idioma: 'ca' })
    await screen.findByRole('region', { name: CATALOGUE.ca['ciudad.ia.titulo'] })
    expect(document.body.textContent).not.toMatch(/\{\w+\}|ciudad\.ia\./)
    expect(document.body.textContent).toContain(CATALOGUE.ca['ciudad.ia.fija'])
  })
})

describe('las palabras', () => {
  const claves = (l) => Object.keys(CATALOGUE[l]).filter((k) => k.startsWith('ciudad.ia.'))
  it('las mismas claves en los dos idiomas, y un rótulo por motivo', () => {
    expect(claves('ca').sort()).toEqual(claves('es').sort())
    for (const m of MOTIVOS) expect(claves('es')).toContain(`ciudad.ia.motivo.${m}`)
  })
  it('nada juzga, salvo la línea que dice que no se sabe', () => {
    let miradas = 0
    for (const k of claves('es').filter((x) => x !== 'ciudad.ia.fija')) {
      const t = CATALOGUE.es[k]
      expect(reparosDeFrase(t, { cifras: [], doc: null }), k).not.toContain('palabra')
      expect(t, k).not.toMatch(/acierta|acert|debería|el modelo gast|gastó el modelo|gestiona/i)
      miradas++
    }
    expect(miradas).toBeGreaterThan(50)
  })
})

/**
 * /laboratorio/ciudad sin 3D: lo que lee quien abre la página. La escena se
 * sustituye por una que dice estar dibujada, para que salgan sus controles; las
 * cuentas son las publicadas, servidas del disco.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import Ciudad from '../../src/pages/Ciudad'
import { CATALOGUE, LocaleProvider } from '../../src/i18n'
import { euros } from '../../src/lib/formatters'
import { invalidateSnapshots } from '../../src/lib/snapshot-store'

// En pantalla ancha: en una estrecha el panel nace cerrado.
window.happyDOM.setViewport({ width: 1280 })
let escena // lo último que recibió la escena
vi.mock('../../src/components/ciudad/Escena', async () => {
  const { useEffect } = await import('react')
  return {
    default: (p) => {
      escena = p
      const { alCambiarFase } = p
      useEffect(() => alCambiarFase('lista'), [alCambiarFase])
      return <div data-escena="" />
    },
  }
})

const CUENTAS = JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8'))
const NOMBRES = CUENTAS.servicios.lista.map((s) => s.nombre)

function pinta({ ruta = '/laboratorio/ciudad', idioma = 'es', fallan = false } = {}) {
  localStorage.setItem('cp:lang', idioma)
  invalidateSnapshots()
  globalThis.fetch = vi.fn(async (input) => {
    const path = String(input)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]
    const f = resolve('public', `.${path}`)
    if (!fallan && path.startsWith('/data/') && existsSync(f))
      return new Response(readFileSync(f), { status: 200 })
    return new Response('no', { status: 500 })
  })
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <LocaleProvider>
        <Ciudad />
      </LocaleProvider>
    </MemoryRouter>,
  )
}
const llano = (s) => s.replace(/\s/g, ' ')
const CERO = /(^|[^\d.,])0(,00)? €/
const deslizador = () => screen.findByRole('slider')
const boton = (nombre) => screen.getByRole('button', { name: nombre })
const servicio = (id) => document.querySelector(`[data-servicio="${id}"]`)

afterEach(() => {
  cleanup()
  localStorage.clear()
  invalidateSnapshots()
})

describe('el año', () => {
  it('sale de la dirección, y el deslizador lo dice', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2019' })
    expect((await deslizador()).getAttribute('aria-valuetext')).toBe('2019')
  })

  it.each(['1999', 'hola', ''])('un año que no existe («%s») abre el último', async (a) => {
    pinta({ ruta: `/laboratorio/ciudad?anio=${a}` })
    const ultimo = CUENTAS.ejercicios.at(-1).anio
    expect((await deslizador()).getAttribute('aria-valuetext')).toMatch(new RegExp(`^${ultimo}`))
  })

  it('el ejercicio en avance se dice', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2025' })
    await deslizador()
    expect(document.querySelector('[data-provisional]').textContent).toMatch(/avance/)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2024' } })
    expect(document.querySelector('[data-provisional]')).toBeNull()
  })

  it('cada año dice con cuáles no se compara', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2016' })
    await deslizador()
    const tramo = () => document.querySelector('[data-tramo]').textContent
    expect(tramo()).toMatch(/No compares los servicios de 2015–2018/)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2014' } })
    expect(tramo()).toMatch(/No compares los servicios de 2014 con/)
  })
})

describe('el dinero', () => {
  it('la prueba del cero sabe fallar', () => {
    expect(CERO.test(llano('gastó 0 €'))).toBe(true)
    expect(CERO.test(llano('gastó 0,00 €'))).toBe(true)
    expect(CERO.test(llano('gastó 100 € y 1.000 €'))).toBe(false)
  })

  it('transporte en 2014 no tiene importe, y ningún importe es cero', async () => {
    const { container } = pinta({ ruta: '/laboratorio/ciudad?anio=2014' })
    await deslizador()
    fireEvent.click(servicio('transporte'))
    expect(servicio('transporte').textContent).toContain('sin importe en ese ejercicio')
    expect(servicio('transporte').textContent).not.toMatch(/€|%/)
    expect(container.textContent.length).toBeGreaterThan(5000)
    expect(llano(container.textContent)).not.toMatch(CERO)
  })

  it('los únicos porcentajes son las partes de los servicios', async () => {
    const { container } = pinta({ ruta: '/laboratorio/ciudad?anio=2019' })
    await deslizador()
    expect(container.textContent.match(/%/g)).toHaveLength(15)
  })

  it('al abrir un servicio salen sus grupos, y el aviso de su tramo', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2018' })
    await deslizador()
    fireEvent.click(servicio('cultura'))
    expect(servicio('cultura').getAttribute('aria-expanded')).toBe('true')
    const detalle = document.querySelector('[data-detalle="cultura"]').textContent
    expect(detalle).toMatch(/desaparece Administración General de Cultura/)
    expect(detalle).toContain('332')
  })

  it('el préstamo sale dentro de lo que entró, sólo si lo hubo', async () => {
    const { container } = pinta({ ruta: '/laboratorio/ciudad?anio=2021' })
    await deslizador()
    const prestamo = () => container.querySelector('[data-prestamos]')?.textContent
    expect(prestamo()).toContain(euros(4500000))
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2016' } })
    expect(prestamo()).toBeUndefined()
  })

  it('si las cuentas no cargan se dice, y no se dibuja ningún importe', async () => {
    const { container } = pinta({ fallan: true })
    await waitFor(() => expect(container.querySelector('[role="alert"]')).not.toBeNull())
    expect(container.textContent).not.toMatch(/\d €/)
  })
})

describe('las palabras', () => {
  const claves = Object.keys(CATALOGUE.es).filter((k) => k.startsWith('ciudad.'))

  it('ninguna valora, en ninguno de los dos idiomas', () => {
    expect(claves.length).toBeGreaterThan(30)
    for (const l of ['es', 'ca'])
      for (const k of claves) {
        expect(CATALOGUE[l][k], `${l} ${k}`).toBeTruthy()
        // La única que dice las palabras, para decir que no se sabe.
        if (k === 'ciudad.ia.fija') continue
        expect(CATALOGUE[l][k], `${l} ${k}`).not.toMatch(
          /\b(mejor|peor|ahorro|derroche|millor|pitjor|estalvi|malbaratament)\b/i,
        )
      }
  })

  it('nunca «cartografía catastral»', () => {
    for (const l of ['es', 'ca'])
      for (const k of claves)
        expect(CATALOGUE[l][k]).not.toMatch(/cartograf[ií]a\s+c(at|ad)astral/i)
  })

  it('en valencià cambian los rótulos y no los nombres de los servicios', async () => {
    pinta({ idioma: 'ca' })
    await deslizador()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ciutat bessona')
    for (const n of NOMBRES) expect(screen.getAllByText(n).length).toBeGreaterThan(0)
  })

  it('las fuentes salen siempre a la vista, con el enlace que pide OpenStreetMap', async () => {
    const { container } = pinta()
    await deslizador()
    const c = container.querySelector('[data-creditos]')
    expect(c.closest('details')).toBeNull()
    expect(c.textContent).toMatch(/elaboración propia a partir de datos de la D\.G\. del Catastro/)
    expect(c.querySelector('a[href="https://www.openstreetmap.org/copyright"]')).not.toBeNull()
  })
})

describe('los controles', () => {
  it('avanza de año en año, para al final, y no empieza solo', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2023' })
    await deslizador()
    vi.useFakeTimers()
    try {
      const anio = () => screen.getByRole('slider').value
      act(() => vi.advanceTimersByTime(5000))
      expect(anio()).toBe('2023')
      expect(boton('Reproducir los años')).toBeTruthy()
      fireEvent.click(boton('Reproducir los años'))
      act(() => vi.advanceTimersByTime(1450))
      expect(anio()).toBe('2024')
      act(() => vi.advanceTimersByTime(6000))
      expect(anio()).toBe('2025')
      expect(boton('Reproducir los años')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('en el mapa', () => {
  const detalle = (id) => document.querySelector(`[data-detalle="${id}"]`).textContent

  it('cada servicio dice qué se enciende, o que no tiene sitio', async () => {
    pinta()
    await deslizador()
    let sinSitio = 0
    for (const { id } of CUENTAS.servicios.lista) {
      fireEvent.click(servicio(id))
      if (/Este gasto no tiene un sitio en el mapa/.test(detalle(id))) sinSitio++
      else expect(detalle(id), id).toMatch(/Dice dónde, no cuánto/)
    }
    expect(sinSitio).toBe(6)
    fireEvent.click(servicio('calles-agua-urbanismo'))
    expect(detalle('calles-agua-urbanismo')).toMatch(/El mapa no dice de quién es cada calle/)
    fireEvent.click(servicio('educacion'))
    expect(detalle('educacion')).toMatch(
      /el Ayuntamiento mantiene sus edificios\. El conservatorio y la escuela infantil son municipales/,
    )
  })

  it('sin la ciudad dibujada no se habla de lo encendido', async () => {
    pinta()
    await deslizador()
    act(() => escena.alCambiarFase('sinTarjeta'))
    fireEvent.click(servicio('educacion'))
    expect(detalle('educacion')).not.toMatch(/mapa|Dice dónde/)
  })

  it('la inundación es de 2024: lleva a ese año, quita el tráfico y se apaga al salir', async () => {
    pinta({ ruta: '/laboratorio/ciudad?anio=2017' })
    await deslizador()
    const capa = () => boton('Zona inundada en octubre de 2024')
    fireEvent.click(capa())
    expect(screen.getByRole('slider').value).toBe('2024')
    expect(capa().getAttribute('aria-pressed')).toBe('true')
    expect(escena.capas).toMatchObject({ inundacion: true, vida: false })
    expect(document.querySelector('[data-inundacion]').textContent).toMatch(
      /según la Generalitat Valenciana.*No indica daños en un edificio/,
    )
    act(() => escena.alTocar({ tipo: 'edificio', uso: 'residencial', plantas: 3 }))
    expect(document.querySelector('[data-tarjeta]')).toBeNull()
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2023' } })
    expect(capa().getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('[data-inundacion]')).toBeNull()
  })

  it('la ficha de un edificio lleva su uso y sus plantas, y nada más', async () => {
    pinta()
    await deslizador()
    const ficha = () => document.querySelector('[data-tarjeta]')
    const datos = () => [...ficha().querySelectorAll('dt, dd')].map((e) => e.textContent)
    act(() => escena.alTocar({ tipo: 'edificio', uso: 'residencial', plantas: 3 }))
    expect(datos()).toEqual(['Uso', 'Vivienda', 'Plantas, en su parte más alta', '3'])
    act(() => escena.alTocar({ tipo: 'edificio', uso: null, plantas: 1 }))
    expect(datos()).toEqual(['Uso', 'uso no consta', 'Plantas, en su parte más alta', '1'])
    act(() => escena.alTocar({ tipo: 'hito', nombre: 'Pont Vell' }))
    expect(ficha().textContent).toMatch(/Pont Vell/)
    fireEvent.click(boton('Cerrar la ficha'))
    expect(ficha()).toBeNull()
    act(() => escena.alTocar({ tipo: 'hito', nombre: 'Pont Vell' }))
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2015' } })
    expect(ficha()).toBeNull()
  })
})

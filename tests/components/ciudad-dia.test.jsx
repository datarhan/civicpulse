/**
 * «Un día en Riba-roja» con los ficheros publicados: el panel, la ficha y la tabla dicen lo que
 * dicen los horarios. La escena es un hueco que apunta lo que recibe.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hhmm } from '../../src/ciudad/dia'
import { autobusesDe } from '../../src/ciudad/salidas-dia'
import { CATALOGUE, LocaleProvider } from '../../src/i18n'
import { invalidateSnapshots } from '../../src/lib/snapshot-store'
import Ciudad from '../../src/pages/Ciudad'

window.happyDOM.setViewport({ width: 1280 })
let escena
vi.mock('../../src/components/ciudad/Escena', () => ({
  default: (p) => {
    escena = p
    return <div data-escena="" />
  },
}))

const lee = (f) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
const metro = lee('metro-dia')
const horarios = lee('ciudad-dia/horarios')
const ES = CATALOGUE.es
const TRES = ['metro-dia', 'ciudad-dia/horarios', 'ciudad-dia/recorridos']
let cambia
let pedidos

beforeEach(() => {
  // Un martes de curso, dentro de todos los plazos.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-29T18:00:00Z') })
  cambia = {}
  pedidos = []
  globalThis.fetch = vi.fn(async (input) => {
    const path = String(input)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]
    pedidos.push(path)
    const suyo = Object.keys(cambia).find((k) => path === `/data/${k}.json`)
    if (suyo && cambia[suyo] === null) return new Response('', { status: 500 })
    if (suyo) return Response.json(cambia[suyo])
    if (path === '/data/promises.json') return new Response('{"frozenUntil":null}')
    return new Response(readFileSync(resolve('public', `.${path}`)), {
      headers: { 'content-type': 'application/json' },
    })
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
  invalidateSnapshots()
})

let direccion
function Mira() {
  direccion = useLocation().search
  return null
}
async function pinta(busca = '?ciudad=dia', idioma = 'es') {
  localStorage.setItem('cp:lang', idioma)
  render(
    <MemoryRouter initialEntries={[`/laboratorio/ciudad${busca}`]}>
      <LocaleProvider>
        <Ciudad />
        <Mira />
      </LocaleProvider>
    </MemoryRouter>,
  )
  await vi.waitFor(() => expect(tabla()).not.toBeNull())
}
const tabla = () => document.querySelector('#horarios')
const panel = () => document.querySelector('#ciudad-panel')
const pestana = (n) => fireEvent.click(within(panel()).getByRole('tab', { name: n }))
const hora = () => document.querySelector('[data-hora]').textContent
const elegido = () =>
  within(screen.getByRole('group', { name: ES['ciudad.dia.semana'] })).getByRole('button', {
    pressed: true,
  })

describe('el reloj', () => {
  it('abre en el día y la hora de ahora en Madrid, y andando', async () => {
    await pinta()
    expect(elegido().getAttribute('aria-label')).toBe('martes')
    expect(hora()).toBe('19:00')
    expect(screen.getByRole('button', { name: ES['ciudad.dia.parar'] })).toBeTruthy()
    expect(direccion).toBe('?ciudad=dia')
  })
  it('un momento compartido se abre parado en ese momento', async () => {
    await pinta('?ciudad=dia&dia=7&hora=11:00')
    expect(elegido().getAttribute('aria-label')).toBe('domingo')
    expect(hora()).toBe('11:00')
    expect(screen.getByRole('button', { name: ES['ciudad.dia.andar'] })).toBeTruthy()
  })
  it.each(['&dia=9&hora=25:00', '&dia=x&hora=9', '&dia=0&hora=12:60'])(
    'lo que no se entiende en la dirección se deja de lado: %s',
    async (mal) => {
      await pinta(`?ciudad=dia${mal}`)
      expect(elegido().getAttribute('aria-label')).toBe('martes')
      expect(hora()).toBe('19:00')
    },
  )
  it('la dirección cambia al parar, al elegir día y al soltar la hora; nunca andando', async () => {
    await pinta('?ciudad=dia&dia=2&hora=11:00')
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.dia.andar'] }))
    act(() => escena.dia.alReloj(700, 2))
    expect(hora()).toBe('11:40')
    expect(decodeURIComponent(direccion)).toContain('hora=11:00')
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.dia.parar'] }))
    expect(direccion).toContain('dia=2')
    expect(decodeURIComponent(direccion)).toContain('hora=11:40')
    fireEvent.click(screen.getByRole('button', { name: 'sábado' }))
    expect(direccion).toContain('dia=6')
    const regla = screen.getByRole('slider', { name: ES['ciudad.dia.hora'] })
    fireEvent.change(regla, { target: { value: '75' } })
    expect(decodeURIComponent(direccion)).toContain('hora=11:40')
    fireEvent.pointerUp(regla)
    expect(decodeURIComponent(direccion)).toContain('hora=01:15')
  })
})

describe('ahora', () => {
  const ya = () => screen.getByRole('button', { name: ES['ciudad.ahora.boton'] })
  const aviso = () => panel().querySelector('[data-hoy]')
  const dia = (t) => vi.setSystemTime(Date.parse(t))

  it('sigue al reloj de verdad, y tocarlo lo saca de la hora', async () => {
    await pinta()
    expect(ya().getAttribute('aria-pressed')).toBe('true')
    dia('2026-12-29T18:07:00Z')
    await vi.waitFor(() => expect(hora()).toBe('19:07'), 3000)
    fireEvent.click(screen.getByRole('button', { name: 'sábado' }))
    expect(ya().getAttribute('aria-pressed')).toBe('false')
    expect(aviso()).toBeNull()
    fireEvent.click(ya())
    expect(elegido().getAttribute('aria-label')).toBe('martes')
    expect(hora()).toBe('19:07')
    expect(direccion).toBe('?ciudad=dia')
    expect(aviso()).not.toBeNull()
  })

  it('en festivo la escena y el panel llevan lo de hoy, y la tabla dice que es la de otro día', async () => {
    dia('2027-01-01T11:00:00Z')
    await pinta()
    const H = escena.dia.datos.horarios
    expect(new Set(H.autobuses.map((b) => b.linea))).toEqual(
      new Set(['Metrobús 134A', 'Metrobús 134N']),
    )
    expect(H.centros.some((c) => c.servicio === 'educacion')).toBe(false)
    expect(escena.dia.datos.metro.semana[5]).toBe(metro.fechas['2027-01-01'])
    expect(aviso().dataset.hoy).toBe('festivo')
    expect(aviso().textContent).toContain('Año Nuevo')
    expect(document.querySelector('[data-no-es-hoy]')).not.toBeNull()
    expect(document.querySelector('[data-ahora]').textContent).toContain('Viernes, 12:00')
    // Parar no cambia de día; seguir es volver a la hora de verdad.
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.dia.parar'] }))
    expect(ya().getAttribute('aria-pressed')).toBe('false')
    expect(aviso().dataset.hoy).toBe('festivo')
    expect(escena.dia.datos.horarios).toBe(H)
    expect(direccion).toBe('?ciudad=dia')
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.dia.andar'] }))
    expect(ya().getAttribute('aria-pressed')).toBe('true')
    // Al mover el reloj vuelve la semana normal, con todo.
    fireEvent.click(screen.getByRole('button', { name: 'lunes' }))
    expect(escena.dia.datos.horarios.autobuses).toHaveLength(horarios.autobuses.length)
    expect(document.querySelector('[data-no-es-hoy]')).toBeNull()
  })

  it('con varios cambios, se pliegan y las salidas siguen a la vista', async () => {
    dia('2027-01-05T11:00:00Z')
    await pinta()
    expect(aviso().querySelectorAll('details p').length).toBe(5)
    expect(aviso().querySelectorAll(':scope > p')).toHaveLength(1)
    expect(aviso().textContent).toContain('sobre un martes normal')
  })

  it('un día corriente no cambia nada', async () => {
    dia('2027-01-13T11:00:00Z')
    await pinta()
    expect(aviso().dataset.hoy).toBe('corriente')
    expect(escena.dia.datos.horarios.centros).toHaveLength(horarios.centros.length)
    expect(document.querySelector('[data-no-es-hoy]')).toBeNull()
  })

  it('el tiempo que no llega no se dice, y el que llega va con su fuente y sus nubes', async () => {
    await pinta()
    expect(document.querySelector('[data-ahora]').textContent).not.toContain('°C')
    expect(escena.nubes).toBe(0)
    cleanup()
    const antes = globalThis.fetch
    globalThis.fetch = vi.fn(async (u) =>
      String(u).includes('open-meteo')
        ? Response.json({ current: { temperature_2m: 13.3, weather_code: 3 } })
        : antes(u),
    )
    await pinta()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-ahora]').textContent).toContain('13 °C, nublado'),
    )
    expect(document.querySelector('[data-ahora] a').href).toContain('open-meteo.com')
    expect(escena.nubes).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'lunes' }))
    expect(escena.nubes).toBe(0)
  })

  it('la ciudad real se abre con la luz de esta hora, con el tema que sea', async () => {
    localStorage.setItem('cp:lang', 'es')
    for (const [t, luz] of [
      ['2027-01-13T11:00:00Z', 'dia'],
      ['2027-01-13T22:00:00Z', 'noche'],
    ]) {
      dia(t)
      render(
        <MemoryRouter initialEntries={['/laboratorio/ciudad']}>
          <LocaleProvider>
            <Ciudad />
          </LocaleProvider>
        </MemoryRouter>,
      )
      await vi.waitFor(() => expect(document.querySelector('.cp-ciudad').dataset.luz).toBe(luz))
      cleanup()
    }
  })
})

describe('el panel', () => {
  it('el próximo tren de la línea 9 es el del fichero', async () => {
    await pinta('?ciudad=dia&dia=7&hora=11:00')
    const primero = metro.cuadros[metro.semana[7]]
      .filter((v) => v.linea === 'L9' && v.destino === 'Alboraia Peris Aragó')
      .map((v) => v.paradas.find(([id]) => id === '186')[2])
      .filter((m) => m >= 660)
      .sort((a, b) => a - b)[0]
    const fila = panel().querySelector('[data-salida="L9|Alboraia Peris Aragó|186"]')
    expect(fila.querySelector('b').textContent.split(' ')[0]).toBe(hhmm(primero))
  })
  it('a las 3:00 el centro de salud está abierto por urgencias', async () => {
    await pinta('?ciudad=dia&dia=3&hora=03:00')
    pestana('Centros')
    const salud = document.querySelector('#ciudad-centro-salud')
    expect(salud.dataset.abierto).toBe('true')
    expect(salud.textContent).toMatch(/urgencias 24 h/)
  })
  it('dice qué toca, nunca que se esté limpiando, y con qué teléfono se avisa', async () => {
    for (const d of [1, 7]) {
      await pinta(`?ciudad=dia&dia=${d}&hora=10:00`)
      pestana('Limpieza')
      const texto = panel().textContent
      expect(texto).toContain('Hoy toca')
      expect(texto).not.toMatch(/se está limpiando/)
      for (const k of ['poda', 'enseres'])
        expect(panel().querySelector(`[data-tarea=${k}]`).textContent).toContain('900 714 318')
      cleanup()
    }
  })
  it('las tres pestañas acaban con lo que no se ha encontrado, entero entre las tres', async () => {
    await pinta()
    const dicho = []
    for (const p of ['Transporte', 'Limpieza', 'Centros']) {
      pestana(p)
      dicho.push(...[...panel().querySelectorAll('[data-sin] li')].map((x) => x.textContent))
    }
    for (const { clave } of horarios.noEncontrado)
      expect(dicho).toContain(ES[`ciudad.dia.sin.${clave}`])
    expect(dicho).toHaveLength(horarios.noEncontrado.length + 1)
  })
  it('junto a los colegios dice que la gente es ilustración, sólo a esa hora', async () => {
    await pinta('?ciudad=dia&dia=1&hora=09:15')
    expect(panel().querySelector('[data-entrada]').textContent).toMatch(/Eres Altes.*ilustración/)
    fireEvent.click(screen.getByRole('button', { name: 'sábado' }))
    expect(panel().querySelector('[data-entrada]')).toBeNull()
  })
  it('y lo dice igual con el panel cerrado, mientras haya figuras', async () => {
    await pinta('?ciudad=dia&dia=1&hora=09:15')
    const aviso = () => document.querySelector('[data-ilustracion]')
    act(() => escena.alCambiarFase('lista'))
    expect(aviso()).toBeNull()
    fireEvent.click(within(panel()).getByRole('button', { name: ES['ciudad.panel.cerrar'] }))
    expect(aviso().textContent).toMatch(/ilustración/)
    fireEvent.click(document.querySelector('[data-capa=centros]'))
    expect(aviso()).toBeNull()
    fireEvent.click(document.querySelector('[data-capa=centros]'))
    fireEvent.click(screen.getByRole('button', { name: 'sábado' }))
    expect(aviso()).toBeNull()
  })
  it('donde otra página oficial dice otra cosa a esa hora, la lista avisa', async () => {
    await pinta('?ciudad=dia&dia=7&hora=11:00')
    pestana('Centros')
    const eco = () => document.querySelector('#ciudad-centro-ecoparque').textContent
    expect(eco()).toMatch(/este día no abre \(otra página oficial/)
    fireEvent.click(screen.getByRole('button', { name: 'lunes' }))
    expect(eco()).not.toMatch(/otra página/)
  })
  it('la poda y los muebles se sacan la tarde anterior, en el panel y en la tabla', async () => {
    await pinta('?ciudad=dia&dia=1&hora=10:00')
    pestana('Limpieza')
    expect(panel().textContent).toContain(ES['ciudad.dia.vispera'])
    expect(tabla().textContent).toContain(ES['ciudad.dia.vispera'])
  })
  it('las pestañas van con las flechas', async () => {
    await pinta()
    fireEvent.keyDown(within(panel()).getByRole('tab', { selected: true }), { key: 'ArrowRight' })
    const ya = within(panel()).getByRole('tab', { selected: true })
    expect(ya.textContent).toBe('Limpieza')
    expect(document.activeElement).toBe(ya)
  })
})

describe('la ficha de un sitio', () => {
  it('si dos páginas oficiales no coinciden, da las dos con su enlace', async () => {
    await pinta('?ciudad=dia&dia=7&hora=11:00')
    pestana('Centros')
    fireEvent.click(document.querySelector('#ciudad-centro-ecoparque'))
    const ficha = document.querySelector('[data-centro=ecoparque]')
    expect(ficha.textContent).toContain(ES['ciudad.dia.otra'])
    expect(ficha.textContent).toMatch(/de lunes a sábado.*todos los días/)
    expect(ficha.querySelectorAll('a[href^=https]')).toHaveLength(2)
    expect(escena.dia.centro).toBe('ecoparque')
    fireEvent.click(within(ficha).getByRole('button', { name: ES['ciudad.dia.volver'] }))
    expect(document.activeElement.id).toBe('ciudad-centro-ecoparque')
  })
})

describe('lo que falta o ha caducado', () => {
  it('un centro pasado de fecha se nombra con su fecha y no llega a la escena', async () => {
    const h = structuredClone(horarios)
    h.centros.find((c) => c.id === 'trinquet').hasta = '2026-12-01'
    cambia['ciudad-dia/horarios'] = h
    await pinta()
    pestana('Centros')
    expect(panel().querySelector('[data-caducados]').textContent).toMatch(
      /Biblioteca del Trinquet.*1 de diciembre de 2026/,
    )
    expect(document.querySelector('#ciudad-centro-trinquet')).toBeNull()
    expect(escena.dia.datos.horarios.centros.some((c) => c.id === 'trinquet')).toBe(false)
  })
  it('con el metro caducado no hay trenes y se dice hasta cuándo regía', async () => {
    cambia['metro-dia'] = { ...metro, hasta: '2026-12-20' }
    await pinta()
    expect(panel().querySelector('[data-metro-caducado]').textContent).toMatch(
      /20 de diciembre de 2026/,
    )
    expect(panel().querySelector('[data-salida^=L9]')).toBeNull()
    expect(panel().querySelector('[data-salida^=CONectametro]')).not.toBeNull()
    expect(escena.dia.datos.metro).toBeNull()
  })
  it.each(TRES)('si falta %s, lo dice y sigue lo demás', async (f) => {
    cambia[f] = null
    await pinta()
    const clave = { 'metro-dia': 'metro', 'ciudad-dia/horarios': 'horarios' }[f] ?? 'recorridos'
    expect(panel().textContent).toContain(ES[`ciudad.dia.falta.${clave}`])
    expect(!!panel().querySelector('[data-salida^=L9]')).toBe(clave !== 'metro')
    expect(!!panel().querySelector('[data-salida^=arRIBA]')).toBe(clave !== 'horarios')
  })
  it('unos horarios rotos no se enseñan a medias', async () => {
    const h = structuredClone(horarios)
    h.centros[0].fuente = 99
    cambia['ciudad-dia/horarios'] = h
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await pinta()
    expect(panel().textContent).toContain(ES['ciudad.dia.falta.horarios'])
  })
})

describe('la tabla', () => {
  it('lleva una fila por centro, por tarea y por línea y sentido, todos los días', async () => {
    await pinta()
    for (const d of ['lunes', 'viernes', 'domingo']) {
      fireEvent.click(screen.getByRole('button', { name: d }))
      const filas = [...tabla().querySelectorAll('[data-fila]')].map((x) => x.dataset.fila)
      for (const c of horarios.centros) expect(filas).toContain(c.id)
      for (const k of ['limpieza', 'poda', 'enseres']) expect(filas).toContain(k)
      for (const s of autobusesDe(horarios)) expect(filas).toContain(s.clave)
      expect(new Set(filas).size).toBe(filas.length)
    }
  })
  it('al abrir una línea sale cada parada de cada viaje', async () => {
    await pinta('?ciudad=dia&dia=1&hora=10:00')
    for (const s of autobusesDe(horarios)) {
      const linea = tabla().querySelector(`details[data-fila="${s.clave}"]`)
      linea.open = true
      fireEvent(linea, new Event('toggle'))
      const casillas = [...linea.querySelectorAll('td')].filter((x) => x.textContent !== '—')
      const pasos = s.viajes(1).flat()
      expect(casillas.map((x) => x.textContent).sort()).toEqual(pasos.map((p) => hhmm(p[1])).sort())
    }
  })
  it('la fila de cada parada lleva su nombre y las horas de esa parada, en orden', async () => {
    await pinta('?ciudad=dia&dia=1&hora=10:00')
    const s = autobusesDe(horarios).find((x) => x.clave === 'arRIBAbús|Metro, línea 9')
    const linea = tabla().querySelector(`details[data-fila="${s.clave}"]`)
    linea.open = true
    fireEvent(linea, new Event('toggle'))
    const filas = [...linea.querySelectorAll('tr')]
    expect(filas[0].querySelector('th').textContent).toBe('PLV')
    expect(filas.at(-1).querySelector('th').textContent).toBe('Estació Metro')
    const poli = filas.find((x) => x.querySelector('th').textContent === 'Poliesportiu')
    const horas = [...poli.querySelectorAll('td')].map((x) => x.textContent)
    expect(horas.filter((x) => x !== '—')).toEqual(['18:45'])
    expect(horas.indexOf('18:45')).toBe(6)
  })
  it('un viaje que no sale de donde los demás dice de dónde sale', async () => {
    await pinta('?ciudad=dia&dia=1&hora=10:00')
    const linea = tabla().querySelector('details[data-fila="arRIBAbús|Metro, línea 9"]')
    expect(linea.querySelector('summary').textContent).toContain('11:30 (desde Residencial Reva)')
  })
  it('la limpieza va con el nombre de la zona, no con su clave', async () => {
    await pinta('?ciudad=dia&dia=1&hora=10:00')
    const { areas } = lee('ciudad-dia/recorridos')
    const zona = horarios.zonas.find((z) => z.tarea === 'limpieza' && z.dia === 1)
    const fila = tabla().querySelector('[data-fila=limpieza] td').textContent
    expect(fila).toContain(zona.areas.map((a) => areas[a].nombre).join(', '))
  })
  it('enlaza todas las fuentes', async () => {
    await pinta()
    const van = [...tabla().querySelectorAll('[data-fuentes] a')].map((a) => a.href)
    expect(van).toHaveLength(horarios.fuentes.length)
  })
})

describe('las tres ciudades', () => {
  it('en un día no hay dinero, ni años, ni IA; al salir vuelven', async () => {
    await pinta('?ciudad=dia&dia=7&hora=11:00')
    expect(screen.getByRole('link', { name: ES['ciudad.dia.verTabla'] })).toBeTruthy()
    expect(document.querySelector('#cuentas')).toBeNull()
    expect(document.querySelector('.cp-ciudad__totales')).toBeNull()
    expect(screen.queryByRole('slider', { name: ES['ciudad.anio'] })).toBeNull()
    expect(document.querySelector('.cp-ciudad').textContent).not.toMatch(/€/)
    fireEvent.click(screen.getByRole('button', { name: ES['ciudad.ia.modo.real'] }))
    expect(document.querySelector('#cuentas')).not.toBeNull()
    expect(direccion).not.toMatch(/dia|hora/)
    expect(escena.dia).toBeNull()
  })
  it('fuera del día no se pide ninguno de sus ficheros', async () => {
    localStorage.setItem('cp:lang', 'es')
    render(
      <MemoryRouter initialEntries={['/laboratorio/ciudad']}>
        <LocaleProvider>
          <Ciudad />
        </LocaleProvider>
      </MemoryRouter>,
    )
    await vi.waitFor(() => expect(document.querySelector('#cuentas')).not.toBeNull())
    for (const f of TRES) expect(pedidos).not.toContain(`/data/${f}.json`)
  })
  it('en valenciano no queda castellano del reloj ni claves sin texto', async () => {
    await pinta('?ciudad=dia&dia=5&hora=16:00', 'ca')
    const CA = CATALOGUE.ca
    for (const p of ['transporte', 'limpieza', 'centros']) {
      pestana(CA[`ciudad.dia.capa.${p}`])
      expect(panel().textContent).not.toMatch(/ciudad\.dia\./)
    }
    expect(tabla().textContent).not.toMatch(
      /ciudad\.dia\.|de lunes a viernes:|todos los días|no circula hoy/,
    )
    expect(tabla().textContent).toMatch(/divendres/)
  })
})

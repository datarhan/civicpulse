/**
 * El próximo tren, sobre el horario que publicamos y a horas concretas.
 *
 * Cada instante lleva su desfase, así que la prueba significa lo mismo en el reloj de Madrid,
 * en el UTC de la CI y en Nueva York. Las horas esperadas salen del recorte del feed de FGV.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { cuadroDe, proximas } from '../../src/lib/horario-metro'
import { horarioDeEstaciones, leeFeed } from '../../src/scraper/fgv-gtfs'

const DIR = join(import.meta.dirname, '../fixtures/fgv-gtfs_2026-12-13')
const horario = horarioDeEstaciones(leeFeed((n) => readFileSync(join(DIR, n), 'utf8')))
const TZ = process.env.TZ

const alas = (iso, slug = 'riba-roja-de-turia') => proximas(horario, slug, new Date(iso))
const primera = (cuadro, desde = 0) =>
  horario.stops['riba-roja-de-turia'].lines.L9.directions[0].departures[cuadro].find(
    (m) => m >= desde,
  )
const hhmm = (m) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

describe('cuadroDe: qué horario rige una fecha', () => {
  it('el de su día, salvo que FGV diga otro', () => {
    expect(cuadroDe(horario, '2027-01-11')).toBe(horario.semana[1])
    expect(cuadroDe(horario, '2027-01-06')).toBe(horario.semana[7])
  })
})

describe('proximas', () => {
  it('a media mañana, el siguiente de hoy', () => {
    const [p] = alas('2027-01-11T10:00:00+01:00')
    const m = primera(horario.semana[1], 600)
    expect(p).toMatchObject({ linea: 'L9', heading: 'València', label: hhmm(m), manana: false })
    expect(p.minutos).toBe(m - 600)
  })

  it('el que sale en este minuto todavía cuenta: «ahora»', () => {
    const m = primera(horario.semana[1], 600)
    expect(alas(`2027-01-11T${hhmm(m)}:40+01:00`)[0]).toMatchObject({ label: hhmm(m), minutos: 0 })
  })

  it('un viernes a las 23:50 da el de pasada la medianoche; a las 00:05, la cola del viernes', () => {
    // El sábado a las 00:05 todavía circula el servicio del viernes: contestar con el
    // primero del sábado escondería los trenes de la noche.
    const cola = primera(horario.semana[5], 1445)
    expect(cola).toBeGreaterThan(1445)
    expect(cola).toBeLessThan(1440 + 300)
    const antes = alas('2027-01-15T23:50:00+01:00')[0]
    const despues = alas('2027-01-16T00:05:00+01:00')[0]
    expect(antes).toMatchObject({ label: hhmm(primera(horario.semana[5], 1430)), manana: true })
    expect(despues).toMatchObject({ label: hhmm(cola), manana: false, minutos: cola - 1445 })
  })

  it('un lunes no ofrece los trenes que sólo circulan los viernes', () => {
    const deNoche = alas('2027-01-11T23:50:00+01:00')[0]
    expect(deNoche.label).toBe(hhmm(primera(horario.semana[2])))
    expect(deNoche.manana).toBe(true)
  })

  it('un domingo hay trenes, y el día de Reyes lleva los del domingo', () => {
    const domingo = alas('2027-01-10T10:00:00+01:00')[0]
    const reyes = alas('2027-01-06T10:00:00+01:00')[0]
    expect(domingo.label).toBe(hhmm(primera(horario.semana[7], 600)))
    expect(reyes).toEqual(domingo)
  })

  it('la noche del cambio de hora da la hora del reloj, y la espera de verdad', () => {
    // El 28-03-2027 a las 2:00 pasan a ser las 3:00.
    const c = cuadroDe(horario, '2027-03-28')
    const m = primera(c, 210)
    expect(alas('2027-03-28T03:30:00+02:00')[0]).toMatchObject({
      label: hhmm(m),
      minutos: m - 210,
      manana: false,
    })
  })

  it('contesta lo mismo en el reloj de Nueva York', () => {
    const instantes = [
      '2027-01-11T10:00:00+01:00',
      '2027-01-16T00:05:00+01:00',
      '2027-06-20T23:55:00+02:00',
    ]
    const aqui = instantes.map((i) => alas(i))
    process.env.TZ = 'America/New_York'
    expect(new Date('2027-01-11T12:00:00Z').getTimezoneOffset()).toBe(300)
    expect(instantes.map((i) => alas(i))).toEqual(aqui)
  })
  afterAll(() => {
    if (TZ === undefined) delete process.env.TZ
    else process.env.TZ = TZ
  })

  it('en El Clot no sale un destino al que le faltan horas si otro del mismo sentido sale ya', () => {
    // València Sud tiene uno o dos trenes al día, y los de Torrent también pasan por allí:
    // «704 min» al lado de «25 min» no le sirve a nadie.
    const a = (iso) => alas(iso, 'el-clot').map((x) => x.heading)
    expect(a('2027-01-11T10:00:00+01:00')).toEqual(['Llíria', 'Torrent Avinguda'])
    expect(a('2027-01-11T23:50:00+01:00')).toEqual(['Llíria', 'Torrent Avinguda'])
    // Y cuando de verdad va a salir, sale con su destino.
    expect(a('2027-01-11T22:50:00+01:00')).toContain('València Sud')
  })

  it('ausencia no es cero: sin estación, sin horario o con el formato viejo, nada', () => {
    expect(alas('2027-01-11T10:00:00+01:00', 'no-existe')).toEqual([])
    expect(proximas(null, 'el-clot', new Date())).toEqual([])
    expect(
      proximas(
        {
          stops: { x: { lines: { L9: { directions: [{ departures: { weekday: ['06:06'] } }] } } } },
        },
        'x',
        new Date('2027-01-11T05:00:00Z'),
      ),
    ).toEqual([])
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  type DiaSemana,
  diaDeMetro,
  horarioDeEstaciones,
  leeFeed,
  minutos,
  PARADAS,
  SIN_TRENES,
} from '../src/scraper/fgv-gtfs'

/**
 * El feed que FGV publicó el 13-12-2026, recortado a los viajes que pasan por las cuatro
 * paradas del municipio. El calendario va entero: es donde estaba el defecto.
 */
const DIR = join(import.meta.dirname, 'fixtures/fgv-gtfs_2026-12-13')
const fichero = (n: string) => readFileSync(join(DIR, n), 'utf8')
const feed = leeFeed(fichero)
const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7]

describe('leeFeed: qué trenes circulan cada fecha', () => {
  it('cada día de la semana tiene los suyos, y el domingo también', () => {
    // El lector anterior repartía los servicios en laborable, sábado y domingo y descartaba
    // el que mezclara: el del domingo circula también en festivos, así que se quedaba fuera.
    expect(DIAS.map((d) => feed.cuadros[feed.semana[d]!].length)).toEqual([
      152, 152, 152, 152, 162, 118, 98,
    ])
  })

  it('de lunes a jueves es el mismo cuadro, y el viernes otro', () => {
    expect(new Set([1, 2, 3, 4].map((d) => feed.semana[d as DiaSemana])).size).toBe(1)
    expect(feed.semana[5]).not.toBe(feed.semana[4])
  })

  it('un festivo entre semana lleva el cuadro que FGV le pone', () => {
    expect(feed.fechas['2027-01-06']).toBe(feed.semana[7])
    expect(feed.fechas['2027-01-05']).toBe(feed.semana[5])
    expect(DIAS.map((d) => feed.semana[d])).not.toContain(feed.fechas['2026-12-25'])
    // La que sigue a su día de la semana no va en las excepciones.
    expect(feed.fechas['2027-01-11']).toBeUndefined()
  })

  it('la validez son la primera y la última fecha con trenes', () => {
    expect([feed.desde, feed.hasta]).toEqual(['2026-12-13', '2027-06-30'])
  })

  it('una hora pasada la medianoche sigue contando, y los espacios del calendario no estorban', () => {
    expect(minutos('25:03:00')).toBe(1503)
    expect(minutos(' 6:05:59')).toBe(365)
    expect(() => minutos('mañana')).toThrow(/hora/)
    // En este feed los días van a cero y todo lo manda calendar_dates; en otro puede no ser así.
    const conDias = leeFeed((n) =>
      n === 'calendar.txt'
        ? 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
          '3091, 1, 1, 1, 1, 0, 0, 0, 20270104, 20270117\n'
        : n === 'calendar_dates.txt'
          ? 'service_id,date,exception_type\n3091,20270106,2\n3078,20270106,1\n'
          : fichero(n),
    )
    expect([conDias.desde, conDias.hasta]).toEqual(['2027-01-04', '2027-01-14'])
    expect(conDias.cuadros[conDias.semana[1]!]).toHaveLength(152)
    expect(conDias.cuadros[conDias.cuadroDe('2027-01-06')!]).toHaveLength(98)
    expect(conDias.semana[7]).toBeUndefined()
  })

  it('el orden de las paradas lo da stop_sequence, no el del fichero', () => {
    const alReves = leeFeed((n) => {
      if (n !== 'stop_times.txt') return fichero(n)
      const [cabecera, ...filas] = fichero(n).trim().split('\n')
      return [cabecera, ...filas.reverse()].join('\n')
    })
    expect(alReves.cuadros).toEqual(feed.cuadros)
  })

  it('un feed que no dice lo que hace falta para, no publica un horario vacío', () => {
    expect(() =>
      leeFeed((n) => (n === 'stop_times.txt' ? fichero(n).split('\n')[0] + '\n' : fichero(n))),
    ).toThrow(/ningún viaje/)
    expect(() =>
      leeFeed((n) =>
        n === 'trips.txt' ? fichero(n).replace('service_id', 'servicio') : fichero(n),
      ),
    ).toThrow(/trips\.txt.*service_id/)
  })
})

describe('lo que se publica', () => {
  const h = horarioDeEstaciones(feed)

  it('las cuatro estaciones tienen salidas los siete días, en los dos sentidos', () => {
    expect(Object.keys(h.stops)).toEqual(Object.keys(PARADAS))
    let mirados = 0
    for (const [slug, e] of Object.entries(h.stops))
      for (const d of DIAS)
        for (const sentido of ['ida', 'vuelta']) {
          if (slug === 'riba-roja-de-turia' && sentido === 'vuelta') continue // ahí acaban
          const n = Object.values(e.lines)
            .flatMap((l) => l.directions)
            .filter((x) => x.sentido === sentido)
            .reduce((s, x) => s + (x.departures[h.semana[d]]?.length ?? 0), 0)
          expect(n, `${slug} ${d} ${sentido}`).toBeGreaterThan(20)
          mirados++
        }
    expect(mirados).toBe(49)
  })

  it('el final del trayecto no es una salida', () => {
    const d = h.stops['riba-roja-de-turia'].lines.L9.directions
    expect(d.map((x) => x.heading)).toEqual(['València'])
  })

  it('la L2 dice dónde acaba cada tren: València Sud no es Torrent', () => {
    const d = h.stops['el-clot'].lines.L2.directions
    expect(d.map((x) => [x.sentido, x.heading])).toEqual([
      ['vuelta', 'Llíria'],
      ['ida', 'Torrent Avinguda'],
      ['ida', 'València Sud'],
    ])
  })

  it('el destino es el que escribe FGV, y una parada siguiente desconocida para', () => {
    const conObras = leeFeed((n) =>
      n === 'trips.txt' ? fichero(n).replaceAll('Llíria', 'Paterna') : fichero(n),
    )
    const d = horarioDeEstaciones(conObras).stops['el-clot'].lines.L2.directions
    expect(d.map((x) => [x.sentido, x.heading])).toContainEqual(['vuelta', 'Paterna'])
    // Y con una estación nueva entre medias el sentido no se adivina.
    const nueva = leeFeed((n) =>
      n === 'stop_times.txt'
        ? fichero(n).replaceAll(',49,', ',499,')
        : n === 'stops.txt'
          ? fichero(n).replace('\n49,', '\n499,')
          : fichero(n),
    )
    expect(() => horarioDeEstaciones(nueva)).toThrow(/499/)
  })

  it('un día sin trenes dentro de la validez se dice, no se rellena con otro', () => {
    const f = leeFeed((n) =>
      n === 'calendar_dates.txt'
        ? fichero(n)
            .split('\n')
            .filter((l) => !l.includes('20270113'))
            .join('\n')
        : fichero(n),
    )
    expect(f.cuadroDe('2027-01-13')).toBe(SIN_TRENES)
    expect(f.cuadros[SIN_TRENES]).toEqual([])
  })

  it('la semana de la ciudad lleva los mismos viajes, y cabe', () => {
    const s = diaDeMetro(feed)
    expect(DIAS.map((d) => s.cuadros[s.semana[d]].length)).toEqual([
      152, 152, 152, 152, 162, 118, 98,
    ])
    for (const v of Object.values(s.cuadros).flat()) {
      expect(v.paradas.length).toBeGreaterThan(1)
      let antes = -1
      for (const [id, llega, sale] of v.paradas) {
        expect(s.paradas[id]).toBeDefined()
        expect(llega).toBeGreaterThanOrEqual(antes)
        expect(sale).toBeGreaterThanOrEqual(llega)
        antes = sale
      }
    }
    expect(JSON.stringify(s).length).toBeLessThanOrEqual(110_000)
  })
})

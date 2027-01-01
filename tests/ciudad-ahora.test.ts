import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ahora,
  avisosDe,
  CALENDARIO,
  deHoy,
  diaDe,
  jornadaDe,
  nubesDe,
  solDe,
} from '../src/ciudad/ahora'
import { luzDe } from '../src/ciudad/escena/viajes'
import { lee } from '../src/ciudad/horarios'
import { autobusesDe, metroDesde, quedan } from '../src/ciudad/salidas-dia'
import { estado } from '../src/ciudad/dia'
import { CATALOGUE } from '../src/i18n'

const json = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
const metro = json('metro-dia')
const H = lee(json('ciudad-dia/horarios'))

describe('el día y la hora', () => {
  it('son los de Madrid, no los del aparato ni los de Greenwich', () => {
    const a = ahora(Date.parse('2026-12-31T23:30:30Z'))
    expect(a).toEqual({ fecha: '2027-01-01', dia: 5, min: 30.5 })
    // En verano, dos horas más.
    expect(ahora(Date.parse('2027-07-04T22:05:00Z'))).toEqual({
      fecha: '2027-07-05',
      dia: 1,
      min: 5,
    })
  })

  it('el sol sale y se pone cuando dice Open-Meteo, a dos minutos', () => {
    // Consultado el 1-01-2027: 8:22 y 17:48.
    const [sale, sePone] = solDe('2027-01-01')
    expect(Math.abs(sale - (8 * 60 + 22))).toBeLessThanOrEqual(2)
    expect(Math.abs(sePone - (17 * 60 + 48))).toBeLessThanOrEqual(2)
  })

  it('a las ocho y media de la tarde es de día en junio y de noche en enero', () => {
    const t = 20 * 60 + 30
    expect(luzDe(t, solDe('2027-06-21'))).toBeLessThan(1)
    expect(luzDe(t, solDe('2027-01-01'))).toBe(2)
    for (const f of ['2027-01-01', '2027-06-21'])
      for (let m = 1; m < 1440; m++)
        expect(Math.abs(luzDe(m, solDe(f)) - luzDe(m - 1, solDe(f)))).toBeLessThan(0.03)
  })
})

describe('qué día es', () => {
  it('doce festivos comunes y dos locales en 2027, todos con su nombre', () => {
    const de2027 = Object.entries(CALENDARIO.festivos).filter(([f]) => f.startsWith('2027'))
    expect(de2027).toHaveLength(14)
    for (const clave of Object.values(CALENDARIO.festivos))
      for (const l of ['es', 'ca'] as const)
        expect(CATALOGUE[l][`ciudad.ahora.festivo.${clave}`], `${l} ${clave}`).toBeTruthy()
  })

  it('distingue festivo, vacaciones, clase y no se sabe', () => {
    expect(jornadaDe('2027-01-01')).toMatchObject({ festivo: 'anioNuevo', clase: false })
    expect(jornadaDe('2027-01-04')).toMatchObject({ festivo: null, clase: false })
    expect(jornadaDe('2027-01-07')).toMatchObject({ festivo: null, clase: true })
    expect(jornadaDe('2027-06-15')).toMatchObject({ festivo: null, clase: null })
    expect(jornadaDe('2028-02-01')).toMatchObject({ festivo: undefined, clase: null })
  })
})

describe('los horarios de hoy', () => {
  const lineas = (f: string) => new Set(deHoy(metro, H, f).horarios!.autobuses.map((b) => b.linea))

  it('un día corriente son los de siempre, sin tocar', () => {
    const r = deHoy(metro, H, '2027-01-13')
    expect(r.horarios).toBe(H)
    expect(r.metro).toBe(metro)
  })

  it('un festivo sólo circulan el metro de esa fecha, el 134A del domingo y el nocturno', () => {
    const f = '2027-01-01'
    const r = deHoy(metro, H, f)
    expect(lineas(f)).toEqual(new Set(['Metrobús 134A', 'Metrobús 134N']))
    const salidas = (h: typeof H, d: 5 | 7) =>
      autobusesDe(h)
        .filter((s) => s.linea === 'Metrobús 134A')
        .map((s) => s.viajes(d).length)
    expect(salidas(r.horarios!, 5)).toEqual(salidas(H, 7))
    expect(salidas(r.horarios!, 5)).not.toEqual(salidas(H, 5))
    expect(metro.fechas[f]).toBeTruthy()
    expect(r.metro!.cuadros[r.metro!.semana[5]]).toBe(metro.cuadros[metro.fechas[f]])
    expect(r.metro!.cuadros[r.metro!.semana[5]].length).toBeLessThan(
      metro.cuadros[metro.semana[5]].length,
    )
    expect(r.horarios!.zonas.some((z) => z.dia === 5)).toBe(false)
    // Lo que no cierra nunca, y lo que dice qué hace ese día.
    expect(new Set(r.horarios!.centros.map((c) => c.id))).toEqual(
      new Set(['salud', 'policia', 'estudio', 'parque-natural', 'cementerio']),
    )
  })

  it('de madrugada, tras un festivo, no salen los autobuses de una noche corriente', () => {
    const r = deHoy(metro, H, '2027-01-02')
    for (const b of r.horarios!.autobuses)
      if (!b.linea.startsWith('Metrobús 134')) expect(b.dias).not.toContain(5)
    expect(lineas('2027-01-02')).toContain('CONectametro')
    const l9 = metroDesde(r.metro!, '186')
    expect(l9.length).toBeGreaterThan(0)
    for (const s of l9) expect(quedan(s, 6, 0).every((m, i, a) => !i || a[i - 1] <= m)).toBe(true)
  })

  it('en vacaciones no hay colegios, y lo demás sigue', () => {
    const r = deHoy(metro, H, '2027-01-04').horarios!
    expect(r.centros.some((c) => c.servicio === 'educacion')).toBe(false)
    expect(r.centros.some((c) => c.id === 'registro')).toBe(true)
    expect(r.zonas).toEqual(H.zonas)
  })

  const abierto = (f: string, id: string, min: number) => {
    const c = deHoy(metro, H, f).horarios!.centros.find((x) => x.id === id)!
    return estado(c.tramos, false, diaDe(f), min).abierto
  }

  it('los días señalados, cada centro abre lo que dice su cartel', () => {
    for (const f of ['2027-01-01', '2027-01-05', '2027-01-06']) {
      expect([479, 480, 779, 780].map((m) => abierto(f, 'cementerio', m))).toEqual([
        false,
        true,
        true,
        false,
      ])
    }
    expect(abierto('2027-01-01', 'estudio', 600)).toBe(false)
    expect(abierto('2027-01-06', 'parque-natural', 600)).toBe(false)
    expect([509, 510, 869, 870].map((m) => abierto('2027-01-05', 'estudio', m))).toEqual([
      false,
      true,
      true,
      false,
    ])
    // Del 5 de enero, el parque no dice nada.
    expect(abierto('2027-01-05', 'parque-natural', 600)).toBe(true)
  })

  it('la madrugada siguiente a un día cerrado, el estudio sigue cerrado', () => {
    expect(abierto('2027-01-13', 'estudio', 30)).toBe(true)
    for (const f of ['2027-01-02', '2027-01-06', '2027-01-07'])
      expect(abierto(f, 'estudio', 30), f).toBe(false)
    expect(abierto('2027-01-02', 'estudio', 600)).toBe(true)
  })

  it('el nocturno sale también las vísperas de festivo', () => {
    const noche = (f: string, d: number) =>
      deHoy(metro, H, f).horarios!.autobuses.some(
        (b) => b.linea === 'Metrobús 134N' && b.dias.includes(d as 1),
      )
    expect(noche('2027-01-05', 2)).toBe(true)
    // La madrugada del propio festivo, que es la noche de la víspera.
    expect(noche('2027-01-06', 2)).toBe(true)
    expect(noche('2027-05-01', 5)).toBe(true)
    expect(noche('2027-01-12', 2)).toBe(false)
  })

  it('dice lo que cambia hoy, y sólo si cambia', () => {
    const A = (f: string, m = metro) => avisosDe(m, H, f)
    expect(A('2027-01-13')).toEqual([])
    expect(A('2027-01-02')).toEqual([])
    expect(A('2027-06-12')).toEqual([])
    expect(A('2027-01-01')).toEqual(['festivoMetro', 'festivoBus', 'festivoResto'])
    // Con el horario de metro caducado no se promete.
    expect(A('2027-09-14', null)).not.toContain('festivoMetro')
    expect(A('2027-01-05')).toEqual(['otroMetro', 'vacaciones', 'otraHora', 'visperaFestivo'])
    expect(A('2027-06-15')).toEqual(['sinClase'])
    expect(A('2028-02-01')).toEqual(['sinClase', 'sinCalendario'])
    // Y al revés: todo día de 2027 con horarios cambiados para hoy lleva su aviso.
    const hoyEs = (h: typeof H, d: number) =>
      JSON.stringify([
        autobusesDe(h)
          .map((s) => [s.linea, s.viajes(d as 1)])
          .filter(([, v]) => v.length),
        h.centros.map((c) => [
          c.id,
          c.tramos.filter(([x]) => x.includes(d as 1)).map(([, a, b]) => [a, b]),
        ]),
      ])
    let cambiados = 0
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 86_400_000) {
      const f = new Date(t).toISOString().slice(0, 10)
      const d = diaDe(f)
      if (hoyEs(deHoy(metro, H, f).horarios!, d) === hoyEs(H, d) && !metro.fechas[f]) continue
      cambiados++
      expect(A(f).length, f).toBeGreaterThan(0)
    }
    expect(cambiados).toBeGreaterThan(20)
    for (const k of [
      'limite',
      'detalle',
      ...A('2027-01-01'),
      ...A('2027-01-05'),
      ...A('2028-02-01'),
    ])
      for (const l of ['es', 'ca'] as const)
        expect(CATALOGUE[l][`ciudad.ahora.${k}`], `${l} ${k}`).toBeTruthy()
  })

  it('el cuadro de cada fecha que se aparta está en el fichero', () => {
    expect(Object.keys(metro.fechas).length).toBeGreaterThan(0)
    for (const [f, c] of Object.entries(metro.fechas as Record<string, string>)) {
      expect(metro.cuadros[c], f).toBeDefined()
      expect(metro.semana[diaDe(f)], f).not.toBe(c)
    }
  })
})

it('las nubes van con el código, y sin dato no se inventan', () => {
  expect([null, undefined, 0, 1, 2, 3, 61].map(nubesDe)).toEqual([0, 0, 0, 0, 0.4, 1, 1])
})

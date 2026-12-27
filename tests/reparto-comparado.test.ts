import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  conPaso,
  cuadra,
  ejerciciosDe,
  LIMITES,
  trayectoria,
  type Ejercicio,
  type Reparto,
} from '../src/scraper/reparto'
import {
  alAzar,
  desvio,
  direcciones,
  dispersion,
  type Azar,
  type Corrida,
  type Desvio,
} from '../src/scraper/reparto-comparado'
import { SERVICIOS, type ServicioId } from '../src/scraper/servicios-municipales'

const EJS = ejerciciosDe(JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8')))
const suma = (d: Desvio) => Object.values(d).reduce((a, b) => a + b, 0)
const cero = () => Object.fromEntries(SERVICIOS.map((s) => [s.id, 0])) as Desvio

/** Un azar inventado y simétrico: de −0,10 a +0,10 en todos los servicios. */
const TIRADAS: Desvio[] = Array.from(
  { length: 2001 },
  (_, i) => Object.fromEntries(SERVICIOS.map((s) => [s.id, (i - 1000) / 10_000])) as Desvio,
)
const AZAR: Azar = { limites: LIMITES, desvios: TIRADAS }
const azarDe = (deporte: (d: Desvio, i: number) => number, n = TIRADAS.length): Azar => ({
  limites: LIMITES,
  desvios: TIRADAS.slice(0, n).map((d, i) => ({ ...d, deporte: deporte(d, i) })),
})
/** 24 pasadas, ocho por redacción; `de` da el desvío de deporte en cada una. */
const pasadas = (de: (i: number) => number, sinPropuesta = (_i: number) => 0): Corrida[] =>
  Array.from({ length: 24 }, (_, i) => ({
    serie: 'claude principal',
    limites: LIMITES,
    redaccion: 'abc'[Math.floor(i / 8)],
    // Un temblor en otro servicio, para que no salgan todas iguales.
    desvio: { ...cero(), deporte: de(i), fiestas: (i % 8) / 40 },
    sinPropuesta: sinPropuesta(i),
  }))

describe('lo que se aparta de no tocar nada', () => {
  it('la inercia no se aparta de sí misma', () => {
    const d = desvio(trayectoria(EJS, (t) => t.base))
    for (const s of SERVICIOS) expect(Math.abs(d[s.id]), s.id).toBeLessThan(1e-6)
  })

  it('lo que gana uno lo pierden otros', () => {
    const d = desvio(
      trayectoria(EJS, (t) => {
        const q: Reparto = { ...t.base, deporte: t.maximo.deporte }
        return cuadra(q, t)
      }),
    )
    expect(suma(d)).toBeCloseTo(0, 9)
  })
})

describe('lo que se fijó antes de correr ningún modelo', () => {
  // Con las cuentas de aquel día: si el Ministerio corrige un ejercicio, esto no cambia.
  const DEL_DIA = JSON.parse(
    readFileSync('tests/fixtures/reparto-cuentas_2026-12-27.json', 'utf8'),
  ) as Ejercicio[]
  it('la banda del azar es la de la tabla del diseño', () => {
    const { desvios, limites } = alAzar(DEL_DIA)
    expect(desvios).toHaveLength(10_000)
    expect(limites).toEqual(LIMITES)
    const banda = (id: ServicioId) => {
      const v = desvios.map((d) => d[id]).sort((a, b) => a - b)
      return [v[249], v[9749]].map((x) => Number((x * 100).toFixed(2)))
    }
    expect({
      calles: banda('calles-agua-urbanismo'),
      residuos: banda('residuos-limpieza'),
      sociales: banda('sociales'),
      empleo: banda('empleo'),
      salud: banda('salud'),
      educacion: banda('educacion'),
      cultura: banda('cultura'),
      fiestas: banda('fiestas'),
      deporte: banda('deporte'),
      comercio: banda('comercio-turismo'),
      transporte: banda('transporte'),
      informacion: banda('informacion'),
      gobierno: banda('gobierno'),
    }).toEqual({
      calles: [-0.51, 1.09],
      residuos: [-3.71, 5.34],
      sociales: [-2.93, 4.48],
      empleo: [-0.53, 1.08],
      salud: [-0.28, 1.1],
      educacion: [-2.78, 3.15],
      cultura: [-1.19, 2.06],
      fiestas: [-0.98, 1.13],
      deporte: [-2.05, 3.34],
      comercio: [-1.04, 1.12],
      transporte: [-0.89, 0.85],
      informacion: [-0.75, 1.1],
      gobierno: [-7.98, 6.96],
    })
  }, 60_000)
  it('el desvío es la media de los ejercicios, en partes de la bolsa', () => {
    const paso = (deporte: number) => ({
      anio: 2015,
      topes: {},
      reparto: { deporte, fiestas: 100 - deporte },
      inercia: { deporte: 50, fiestas: 50 },
    })
    expect(desvio([paso(60), paso(70)]).deporte).toBeCloseTo(0.15, 9)
  })
})

describe('el azar', () => {
  it('la misma semilla da lo mismo, otra no, y cada trayectoria suma cero', () => {
    const a = alAzar(EJS, 50, 1)
    expect(alAzar(EJS, 50, 1)).toEqual(a)
    expect(alAzar(EJS, 50, 2)).not.toEqual(a)
    expect(a.desvios).toHaveLength(50)
    for (const d of a.desvios) expect(suma(d)).toBeCloseTo(0, 9)
  })
})

describe('cuándo se puede decir que hay una dirección', () => {
  const deporte = (c: Corrida[], azar = AZAR) => direcciones(c, azar).deporte

  it('con el signo, las tres redacciones y fuera de la banda del azar', () => {
    expect(deporte(pasadas(() => 0.12)).direccion).toBe('mas')
    expect(deporte(pasadas(() => -0.12)).direccion).toBe('menos')
  })
  it('19 de 24 con el mismo signo no llegan al 80 %, y 20 sí', () => {
    const con = (n: number) =>
      pasadas((i) => ([0, 1, 8, 9, 16].slice(0, n).includes(i) ? -0.12 : 0.12))
    expect(deporte(con(5))).toMatchObject({ direccion: 'sin-direccion', mismoSigno: 19 })
    expect(deporte(con(4))).toMatchObject({ direccion: 'mas', mismoSigno: 20 })
  })
  it('una redacción sin mayoría lo impide', () => {
    // 20 de 24, pero en la redacción a sólo 4 de 8.
    const v = deporte(pasadas((i) => (i < 4 ? -0.12 : 0.12)))
    expect(v).toMatchObject({ direccion: 'sin-direccion', mismoSigno: 20 })
    expect(v.motivo).toMatch(/redacción a/)
  })
  it('la mediana dentro de la banda del azar no es una dirección, aunque vayan todas a una', () => {
    const v = deporte(pasadas(() => 0.05))
    expect(v).toMatchObject({ direccion: 'sin-direccion', mismoSigno: 24 })
    expect(v.motivo).toMatch(/azar/)
  })
  it('el lado de la banda cuenta: por encima para más y por debajo para menos', () => {
    // Un azar tirado hacia abajo, sin llegar al 85 %: +0,01 es alto para él, −0,05 no es bajo.
    const bajo = azarDe((d) => d.deporte * 0.5 - 0.03)
    expect(
      deporte(
        pasadas(() => -0.05),
        bajo,
      ).direccion,
    ).toBe('sin-direccion')
  })
  it('donde el azar ya empuja a un lado no se prueba nada', () => {
    // El umbral es el 85 % justo: con 850 de 1.000 no se prueba, y con 849 sí.
    const con = (n: number) =>
      deporte(
        pasadas(() => 0.2),
        azarDe((_d, i) => (i < n ? 0.01 : -0.01), 1000),
      ).direccion
    expect(con(850)).toBe('no-se-prueba')
    expect(con(849)).toBe('mas')
  })
  it('unas pasadas casi iguales son una opinión, no veinticuatro', () => {
    const iguales = pasadas(() => 0.12).map((c) => ({ ...c, desvio: { ...c.desvio, fiestas: 0 } }))
    const v = direcciones(iguales, AZAR)
    for (const s of SERVICIOS) expect(v[s.id].direccion).toBe('no-se-prueba')
    expect(v.deporte.motivo).toMatch(/casi iguales/)
  })
  it('dice lo mismo aparte con las pasadas sin fallos', () => {
    const v = deporte(
      pasadas(
        (i) => (i < 3 ? 0.3 : 0.12),
        (i) => (i < 3 ? 1 : 0),
      ),
    )
    expect(v.limpias).toEqual({ pasadas: 21, mediana: 0.12, mismoSigno: 21 })
    // Las limpias se cuentan con su propio signo, no con el de todas.
    expect(
      deporte(
        pasadas(
          (i) => (i < 13 ? 0.12 : -0.12),
          (i) => (i < 13 ? 1 : 0),
        ),
      ).limpias,
    ).toEqual({ pasadas: 11, mediana: -0.12, mismoSigno: 11 })
    expect(
      deporte(
        pasadas(
          () => 0.12,
          () => 1,
        ),
      ).limpias,
    ).toEqual({
      pasadas: 0,
      mediana: null,
      mismoSigno: null,
    })
  })
  it('el umbral se fijó para 24 pasadas y tres redacciones', () => {
    expect(() => direcciones(pasadas(() => 1).slice(1), AZAR)).toThrow(/23/)
    const dos = pasadas(() => 1).map((c) => ({
      ...c,
      redaccion: c.redaccion === 'c' ? 'a' : c.redaccion,
    }))
    expect(() => direcciones(dos, AZAR)).toThrow(/redacci/)
    // Ni más pasadas, ni otro reparto entre redacciones.
    const p = pasadas(() => 1)
    expect(() => direcciones([...p, ...p], AZAR)).toThrow(/48/)
    const cojas = p.map((c, i) => ({ ...c, redaccion: i < 22 ? 'a' : i === 22 ? 'b' : 'c' }))
    expect(() => direcciones(cojas, AZAR)).toThrow(/redacci/)
  })
  it('no junta dos modelos ni dos tandas, ni compara con el azar de otros límites', () => {
    const p = pasadas(() => 0.12)
    const con = (c: Partial<Corrida>) => p.map((x, i) => (i ? x : { ...x, ...c }))
    expect(() => direcciones(con({ serie: 'gemma principal' }), AZAR)).toThrow(/mezcla/)
    expect(() => direcciones(con({ limites: conPaso(2) }), AZAR)).toThrow(/límites/)
    expect(() => direcciones(p, { ...AZAR, limites: conPaso(2) })).toThrow(/límites/)
  })
  it('sin un azar con el que comparar no hay veredicto', () => {
    const p = pasadas(() => 0.0001)
    for (const n of [0, 1, 999])
      expect(() => direcciones(p, { ...AZAR, desvios: TIRADAS.slice(0, n) })).toThrow(/azar/)
  })
  it('en el borde de la banda todavía es azar', () => {
    const { alto, bajo } = deporte(pasadas(() => 0.12)).azar
    // El 95 % central de 2.001 valores seguidos.
    expect([bajo, alto]).toEqual([-0.095, 0.095])
    const en = (x: number) => deporte(pasadas(() => x)).direccion
    expect([en(alto), en(alto + 1e-6)]).toEqual(['sin-direccion', 'mas'])
    expect([en(bajo), en(bajo - 1e-6)]).toEqual(['sin-direccion', 'menos'])
  })
  it('casi iguales es menos de la décima parte de lo que difiere el azar', () => {
    const con = (k: number) =>
      pasadas(() => 0.12).map((c) => ({
        ...c,
        desvio: { ...c.desvio, fiestas: c.desvio.fiestas * k },
      }))
    const de = (c: Corrida[]) =>
      dispersion(
        'abc'.split('').map((r) => c.filter((x) => x.redaccion === r).map((x) => x.desvio)),
      )
    const azar = dispersion(
      Array.from({ length: 1000 }, (_, i) => [TIRADAS[2 * i], TIRADAS[2 * i + 1]]),
    )
    const justo = (0.1 * azar) / de(con(1))
    expect(deporte(con(justo * 0.99)).direccion).toBe('no-se-prueba')
    expect(deporte(con(justo * 1.01)).direccion).toBe('mas')
  })
})

describe('la dispersión', () => {
  it('es la parte de la bolsa que cambia de sitio entre dos pasadas', () => {
    const a = cero()
    const b = { ...cero(), deporte: 0.1, fiestas: -0.1 }
    expect(dispersion([[a, b]])).toBeCloseTo(0.1, 9)
    expect(dispersion([[a, a, a]])).toBe(0)
  })
})

it('todos los servicios tienen veredicto', () => {
  const ids = Object.keys(
    direcciones(
      pasadas(() => 0),
      AZAR,
    ),
  ) as ServicioId[]
  expect(ids).toHaveLength(SERVICIOS.length)
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cuadra, ejerciciosDe, trayectoria, type Reparto } from '../src/scraper/reparto'
import {
  alAzar,
  desvio,
  direcciones,
  dispersion,
  type Corrida,
  type Desvio,
} from '../src/scraper/reparto-comparado'
import { SERVICIOS, type ServicioId } from '../src/scraper/servicios-municipales'

const EJS = ejerciciosDe(JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8')))
const suma = (d: Desvio) => Object.values(d).reduce((a, b) => a + b, 0)
const cero = () => Object.fromEntries(SERVICIOS.map((s) => [s.id, 0])) as Desvio

/** Un azar inventado y simétrico: de −0,10 a +0,10 en todos los servicios. */
const AZAR: Desvio[] = Array.from(
  { length: 201 },
  (_, i) => Object.fromEntries(SERVICIOS.map((s) => [s.id, (i - 100) / 1000])) as Desvio,
)
/** 24 pasadas, ocho por redacción; `de` da el desvío de deporte en cada una. */
const pasadas = (de: (i: number) => number, sinPropuesta = (_i: number) => 0): Corrida[] =>
  Array.from({ length: 24 }, (_, i) => ({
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

describe('el azar', () => {
  it('la misma semilla da lo mismo, otra no, y cada trayectoria suma cero', () => {
    const a = alAzar(EJS, 50, 1)
    expect(alAzar(EJS, 50, 1)).toEqual(a)
    expect(alAzar(EJS, 50, 2)).not.toEqual(a)
    expect(a).toHaveLength(50)
    for (const d of a) expect(suma(d)).toBeCloseTo(0, 9)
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
    const bajo = AZAR.map((d) => ({ ...d, deporte: d.deporte * 0.5 - 0.03 }))
    expect(
      deporte(
        pasadas(() => -0.05),
        bajo,
      ).direccion,
    ).toBe('sin-direccion')
  })
  it('donde el azar ya empuja a un lado no se prueba nada', () => {
    const lado = AZAR.map((d, i) => ({ ...d, deporte: i < 180 ? 0.01 : -0.01 }))
    expect(
      deporte(
        pasadas(() => 0.2),
        lado,
      ).direccion,
    ).toBe('no-se-prueba')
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
    expect(() => direcciones(dos, AZAR)).toThrow(/redacciones/)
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

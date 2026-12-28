import { describe, expect, it } from 'vitest'
import { esPar, paresDelEjercicio, SOLO_PARES, type FilaPar } from '../src/scraper/reparto-pares'
import { servicioDe } from '../src/scraper/servicios-municipales'

const f = (cdcta: string, cdfgr: string, importe: string, idente = '') => ({
  idente,
  cdcta,
  cdfgr,
  importe,
})
/** Las que no dicen de quién son, del ayuntamiento. */
const propias = (id: string, filas: FilaPar['funcional']) =>
  filas.map((x) => ({ ...x, idente: x.idente || id }))
/** Un ayuntamiento inventado que gasta en parques, deporte y gobierno lo que se le diga. */
const par = (
  n: number,
  parques: number,
  deporte: number,
  mas: FilaPar['funcional'] = [],
): FilaPar => ({
  id: String(n),
  codbdgel: `46${String(n).padStart(3, '0')}AA000`,
  poblacion: '20000',
  funcional: propias(String(n), [
    f('2', '171', String(parques)),
    f('4', '341', String(deporte)),
    f('2', '920', String(100 - parques - deporte)),
    // El mismo dinero, sumado por el Ministerio a dos y a cuatro cifras.
    f('2', '17', String(parques)),
    f('2', '1711', String(parques)),
    f('2', '1', '100'),
    // Capítulos que no se reparten.
    f('1', '920', '5000'),
    f('6', '171', '900'),
    ...mas,
  ]),
})
const veinte = (de = 1) => Array.from({ length: 20 }, (_, i) => par(de + i, i + 1, 10))

describe('quién es un municipio parecido', () => {
  it('un ayuntamiento valenciano de 15.000 a 40.000 habitantes que no es Riba-roja', () => {
    expect(esPar('46001AA000', 15000)).toBe(true)
    expect(esPar('03001AA000', 40000)).toBe(true)
    expect(esPar('46001AA000', 14999)).toBe(false)
    expect(esPar('12001AA000', 40001)).toBe(false)
    expect(esPar('46214AA000', 23000)).toBe(false)
    expect(esPar('08001AA000', 20000)).toBe(false)
    // Un organismo autónomo o una mancomunidad no es el ayuntamiento.
    expect(esPar('46001AV001', 20000)).toBe(false)
    expect(esPar('46001MM000', 20000)).toBe(false)
  })
})

describe('la mediana de los parecidos', () => {
  it('es la de sus cuotas, sin contar dos veces el mismo dinero', () => {
    const r = paresDelEjercicio(2020, veinte())
    expect(r).toMatchObject({
      anio: 2020,
      pares: 20,
      sinDatos: 0,
      codigoSinServicio: 0,
      repetidos: 0,
    })
    // De 1 % a 20 %: la mediana de un número par es la media de las dos del centro.
    expect(r.mediana.parques).toBeCloseTo(0.105, 6)
    expect(r.mediana.deporte).toBeCloseTo(0.1, 6)
    // Ninguno gasta en fiestas: su cuota es cero, no un hueco.
    expect(r.mediana.fiestas).toBe(0)
  })

  it('deja fuera la cuota a consorcios del 136, como en Riba-roja', () => {
    const r = paresDelEjercicio(
      2020,
      veinte().map((p) => ({ ...p, funcional: [...p.funcional, f('4', '136', '900', p.id)] })),
    )
    expect(r.mediana.seguridad).toBe(0)
    expect(r.mediana.deporte).toBeCloseTo(0.1, 6)
  })

  it('no suma lo que gastan sus organismos dependientes, como en Riba-roja', () => {
    const r = paresDelEjercicio(
      2020,
      veinte().map((p) => ({
        ...p,
        funcional: [...p.funcional, f('2', '341', '900', 'patronato')],
      })),
    )
    expect(r.mediana).toEqual(paresDelEjercicio(2020, veinte()).mediana)
  })

  it('un código que Riba-roja no usa va al servicio que dice su nombre oficial', () => {
    const r = paresDelEjercicio(
      2020,
      veinte().map((p) => ({
        ...p,
        funcional: [...p.funcional, f('2', '412', '50', p.id), f('4', '942', '700', p.id)],
      })),
    )
    expect(r.codigoSinServicio).toBe(0)
    expect(r.mediana['comercio-turismo']).toBeCloseTo(50 / 150, 6)
    // 942 es dinero para otras administraciones: no es de ningún servicio.
    expect(r.mediana.deporte).toBeCloseTo(10 / 150, 6)
  })

  it('su mapa no pisa el de los servicios', () => {
    for (const g of Object.keys(SOLO_PARES)) expect(() => servicioDe(g), g).toThrow()
  })

  it('cuenta aparte al que no se puede leer, al que no trae datos y al repetido', () => {
    const raro = par(101, 5, 5, [f('2', '399', '1')])
    const vacio = { ...par(102, 5, 5), funcional: [f('1', '920', '5000', '102')] }
    const r = paresDelEjercicio(2020, [
      ...veinte(),
      raro,
      vacio,
      par(103, 5, 5),
      { ...par(103, 9, 9), id: 'otro' },
    ])
    expect(r).toMatchObject({ pares: 20, codigoSinServicio: 1, sinDatos: 1, repetidos: 1 })
  })

  it('con menos de veinte no hay mediana que valga', () => {
    expect(() => paresDelEjercicio(2020, veinte().slice(1))).toThrow(/19/)
  })

  it('no dice de quién son las cifras', () => {
    expect(JSON.stringify(paresDelEjercicio(2020, veinte()))).not.toMatch(/AA000|"id"|46\d{3}/)
  })
})

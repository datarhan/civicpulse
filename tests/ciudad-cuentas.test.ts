/** Lo que enseñan el panel y la tabla de la ciudad, sobre el fichero publicado. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { tramos, vistaDelAnio } from '../src/ciudad/cuentas'
import type { EjecucionProgramasPublicada } from '../src/scraper/ejecucion-programas'
import { conAvance } from './fixtures/cuentas-en-avance'

const D = JSON.parse(
  readFileSync('public/data/ejecucion-programas.json', 'utf8'),
) as EjecucionProgramasPublicada
const ANIOS = D.ejercicios.map((e) => e.anio)
const servicio = (anio: number, id: string) =>
  vistaDelAnio(D, anio).servicios.find((s) => s.id === id)!
const centimos = (n: number) => Math.round(n * 100)
const suma = (l: { importe: number | null }[]) =>
  l.reduce((s, x) => s + centimos(x.importe ?? 0), 0)

describe('los años que se comparan entre sí', () => {
  it('los tramos salen de las costuras', () => {
    expect(tramos(D)).toEqual([
      { desde: 2014, hasta: 2014 },
      { desde: 2015, hasta: 2018 },
      { desde: 2019, hasta: 2025 },
    ])
  })

  it('cada año dice el suyo, y qué cambió al empezar', () => {
    expect(vistaDelAnio(D, 2017).tramo).toEqual({ desde: 2015, hasta: 2018 })
    expect(vistaDelAnio(D, 2014).avisoTramo).toBeNull()
    expect(vistaDelAnio(D, 2025).avisoTramo).toMatch(/2019/)
  })

  it('una costura de servicio se avisa sólo en su tramo', () => {
    const avisos = [2014, 2016, 2017, 2018, 2019].map((a) => servicio(a, 'cultura').avisos.length)
    expect(avisos).toEqual([0, 1, 1, 1, 0])
  })
})

describe('las cifras de un año', () => {
  it.each(ANIOS)('%i: servicios y lo de fuera suman todo lo gastado, al céntimo', (a) => {
    const v = vistaDelAnio(D, a)
    expect(v.servicios).toHaveLength(15)
    expect(suma(v.servicios) + suma(v.fuera)).toBe(centimos(v.salio))
    for (const s of v.servicios) expect(suma(s.grupos), s.id).toBe(centimos(s.importe ?? 0))
  })

  it.each(ANIOS)('%i: las partes de los 15 servicios suman 1', (a) => {
    const total = vistaDelAnio(D, a).servicios.reduce((s, x) => s + (x.parte ?? 0), 0)
    expect(total).toBeCloseTo(1, 9)
  })

  it('transporte en 2014 y 2015 no tiene importe, no cero', () => {
    for (const a of [2014, 2015])
      expect(servicio(a, 'transporte')).toMatchObject({ importe: null, parte: null, grupos: [] })
    expect(servicio(2016, 'transporte').importe).toBeGreaterThan(0)
  })

  it('los préstamos se ven dentro de lo que entró', () => {
    const p = (a: number) => vistaDelAnio(D, a).prestamos
    expect([2016, 2021, 2022, 2025].map(p)).toEqual([0, 4500000, 4500000, 1783564.73])
  })

  it('el remanente negativo de 2023 conserva su signo y su nombre oficial', () => {
    const r = vistaDelAnio(D, 2023).remanente.find((x) => x.clave === 'gastosGenerales')
    expect(r).toEqual({
      clave: 'gastosGenerales',
      nombre: 'Remanente de Tesorería para gastos generales',
      importe: -973445.62,
    })
  })

  it('2014 no tiene partidas pendientes, y la nota explica por qué', () => {
    const v = vistaDelAnio(D, 2014)
    expect(v.remanente.find((x) => x.clave === 'partidasPendientes')!.importe).toBeNull()
    expect(v.notaRemanente).toMatch(/2014/)
    expect(vistaDelAnio(D, 2015).notaRemanente).toBeNull()
  })

  it('el ejercicio en avance lo dice, y sale del fichero', () => {
    const abierto = conAvance(D, 2025) as EjecucionProgramasPublicada
    expect(vistaDelAnio(abierto, 2025).provisional).toBe(true)
    expect(vistaDelAnio(abierto, 2024).provisional).toBe(false)
    for (const e of D.ejercicios)
      expect(vistaDelAnio(D, e.anio).provisional, `${e.anio}`).toBe(e.estado === 'avance')
  })

  it('un año que no está falla', () => {
    expect(() => vistaDelAnio(D, 2013)).toThrow(/2013/)
  })
})

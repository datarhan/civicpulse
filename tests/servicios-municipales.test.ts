import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  enCentimos,
  leerEjercicio,
  type EjercicioProgramas,
  type FilasConprel,
} from '../src/scraper/ejecucion-programas'
import {
  COSTURAS,
  FUERA,
  porServicio,
  servicioDe,
  SERVICIOS,
} from '../src/scraper/servicios-municipales'

const F: Record<string, FilasConprel> = JSON.parse(
  readFileSync(
    join(__dirname, 'fixtures', 'conprel_liquidaciones_ribarroja_2014-2017-2024-2025.json'),
    'utf8',
  ),
)
const leer = (a: 2014 | 2017 | 2025) => leerEjercicio(a, a === 2025 ? 'avance' : 'definitiva', F[a])
const redondo = (s?: { total: number; decidible: number }) =>
  s && { total: Math.round(s.total), decidible: Math.round(s.decidible) }

describe('el mapa de servicios', () => {
  it('cada grupo está en un sitio y sólo en uno', () => {
    const g = [...SERVICIOS.flatMap((s) => s.grupos), ...Object.keys(FUERA)]
    expect(new Set(g).size).toBe(g.length)
    expect(g.every((x) => /^\d{3}$/.test(x))).toBe(true)
    expect(SERVICIOS).toHaveLength(15)
    expect(SERVICIOS.filter((s) => s.obligatorio)).toHaveLength(7)
  })
  it('un grupo desconocido para la pasada', () => {
    expect(() => servicioDe('999')).toThrow(/999/)
    expect(() => servicioDe('toString')).toThrow(/toString/)
  })
  it('lo que queda fuera lleva su motivo', () => {
    expect(servicioDe('011')).toBe('fuera')
    expect(Object.values(FUERA).every((m) => m.length > 10)).toBe(true)
  })
  it('las costuras son de servicios que existen', () => {
    const ids = SERVICIOS.map((s) => s.id)
    expect(COSTURAS.map((c) => [c.servicio, c.anio])).toEqual([
      ['residuos-limpieza', 2014],
      ['todos', 2015],
      ['transporte', 2016],
      ['seguridad', 2017],
      ['cultura', 2017],
      ['educacion', 2017],
      ['todos', 2019],
      ['calles-agua-urbanismo', 2023],
    ])
    expect(COSTURAS.every((c) => c.servicio === 'todos' || ids.includes(c.servicio))).toBe(true)
  })
})

describe('porServicio', () => {
  it('2025: total y parte decidible', () => {
    const s = porServicio(leer(2025))
    expect(redondo(s.get('educacion'))).toEqual({ total: 6631417, decidible: 1654540 })
    expect(redondo(s.get('gobierno'))).toEqual({ total: 6226969, decidible: 1899230 })
  })
  it('2017: las subvenciones del 136 no se reparten', () => {
    expect(redondo(porServicio(leer(2017)).get('seguridad'))).toEqual({
      total: 1783915,
      decidible: 209214,
    })
  })
  it('2014: el transporte no existe, no vale cero', () => {
    expect(porServicio(leer(2014)).has('transporte')).toBe(false)
  })
  it.each([2014, 2017, 2025] as const)('%i: servicios más lo de fuera suman el gasto', (a) => {
    const e: EjercicioProgramas = leer(a)
    const dentro = [...porServicio(e).values()].reduce((s, x) => s + enCentimos(x.total), 0)
    const fuera = e.gastos.programas
      .filter((p) => servicioDe(p.codigo) === 'fuera')
      .flatMap((p) => Object.values(p.porCapitulo))
      .reduce((s, v) => s + enCentimos(v), 0)
    expect(fuera).toBeGreaterThan(0)
    expect(dentro + fuera).toBe(enCentimos(e.gastos.total))
  })
})

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  cambios,
  comprobarEjercicio,
  EJERCICIOS,
  ESTADOS,
  type EjecucionProgramasPublicada,
} from '../src/scraper/ejecucion-programas'
import { COSTURAS, porServicio, servicioDe, SERVICIOS } from '../src/scraper/servicios-municipales'

const lee = (f: string) =>
  JSON.parse(readFileSync(join(__dirname, '..', 'public', 'data', f), 'utf8'))
const D: EjecucionProgramasPublicada = lee('ejecucion-programas.json')
const anios = D.ejercicios.map((e) => e.anio)

describe('ejecucion-programas.json', () => {
  it('todos los ejercicios declarados, seguidos, y sólo el último puede ser un avance', () => {
    expect(anios).toEqual([...EJERCICIOS])
    expect(anios[0]).toBe(2014)
    expect(anios.every((a, i) => a === 2014 + i)).toBe(true)
    expect(anios.length).toBeGreaterThanOrEqual(12)
    const avance = D.ejercicios.filter((e) => e.estado === 'avance').map((e) => e.anio)
    expect(avance.every((a) => a === anios.at(-1))).toBe(true)
    expect(D.ejercicios.every((e) => ESTADOS.includes(e.estado))).toBe(true)
    expect(D.stats).toEqual({ ejercicios: anios.length, enAvance: avance.length })
  })
  it('cada ejercicio cuadra consigo mismo y todos sus grupos tienen servicio', () => {
    for (const e of D.ejercicios) {
      const suyo = { gastos: e.gastos.total, ingresos: e.ingresos.total }
      expect(comprobarEjercicio(e, suyo)).toEqual([])
      expect(e.gastos.programas.length).toBeGreaterThan(40)
      for (const p of e.gastos.programas) expect(() => servicioDe(p.codigo)).not.toThrow()
      expect(e.huella).toMatch(/^[0-9a-f]{64}$/)
      expect(e.descargado).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(new Set(D.ejercicios.map((e) => e.huella)).size).toBe(anios.length)
  })
  it('cada servicio es continuo desde su primer año, y si no empieza en 2014 hay costura', () => {
    const presentes = D.ejercicios.map((e) => porServicio(e))
    for (const { id } of SERVICIOS) {
      const suyos = anios.filter((_, i) => presentes[i].has(id))
      expect(suyos.length, id).toBeGreaterThan(0)
      expect(suyos, id).toEqual(anios.filter((a) => a >= suyos[0]))
      if (suyos[0] !== 2014)
        expect(
          COSTURAS.some((c) => c.servicio === id && c.anio === suyos[0]),
          id,
        ).toBe(true)
    }
  })
  it('publica el mapa de servicios con que se agrupa, y dice que es nuestro', () => {
    expect(D.servicios.lista).toEqual(SERVICIOS)
    expect(D.servicios.nota).toMatch(/CivicPulse/)
    expect(D.costuras).toEqual(COSTURAS)
  })
  it('coincide con la ejecución que publica el Ayuntamiento para los cierres de 2024 y 2025', () => {
    const { periods } = lee('budget-execution.json')
    for (const a of [2024, 2025]) {
      const cierre = periods.find(
        (p: { year: number; trimestre: number }) => p.year === a && p.trimestre === 4,
      )
      const e = D.ejercicios.find((x) => x.anio === a)
      expect(cierre.gastos.total.ejecutado, String(a)).toBe(e?.gastos.total)
      expect(cierre.ingresos.total.ejecutado, String(a)).toBe(e?.ingresos.total)
    }
  })
  it('la población es la del padrón', () => {
    const padron = new Map(
      lee('padron.json').series.total.map((f: { year: number; value: number }) => [
        f.year,
        f.value,
      ]),
    )
    expect(D.ejercicios.map((e) => e.poblacion)).toEqual(anios.map((a) => padron.get(a)))
  })
})

describe('cambios', () => {
  const con = (anio: number, toca: (e: (typeof D.ejercicios)[number]) => void) => {
    const d = structuredClone(D)
    toca(d.ejercicios.find((e) => e.anio === anio)!)
    return d
  }
  it('dice qué cifra publicada se mueve, y de cuánto a cuánto', () => {
    const otro = con(2023, (e) => (e.gastos.programas[0].porCapitulo['9'] = 1.5))
    expect(cambios(D, otro)).toEqual([expect.stringMatching(/^2023 · .*→ 1\.50$/)])
    expect(cambios(D, D)).toEqual([])
  })
  it('una partida que desaparece se dice, no pasa a cero', () => {
    const otro = con(2023, (e) => e.gastos.programas.pop())
    expect(cambios(D, otro).length).toBeGreaterThan(0)
    expect(cambios(D, otro).every((m) => /→ no consta$/.test(m))).toBe(true)
  })
  it('el paso de avance a definitiva y un ejercicio nuevo también', () => {
    const ultimo = anios.at(-1)!
    const otro = con(ultimo, (e) => (e.estado = e.estado === 'avance' ? 'definitiva' : 'avance'))
    expect(cambios(D, otro)).toEqual([expect.stringMatching(`^${ultimo} · estado: `)])
    const sin = { ...D, ejercicios: D.ejercicios.slice(0, -1) }
    expect(cambios(sin, D)).toEqual([`${ultimo} · ejercicio nuevo`])
    expect(cambios(D, sin)).toEqual([`${ultimo} · el ejercicio desaparece`])
  })
  it('una descarga nueva con las mismas cifras no es un cambio', () => {
    const otro = con(2023, (e) => (e.descargado = '2030-01-01'))
    expect(cambios(D, otro)).toEqual([])
  })
})

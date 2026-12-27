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
  it('dice que las partes del remanente de 2014 no se comparan', () => {
    expect(D.notaRemanente).toMatch(/2014/)
    const nulos = D.ejercicios.filter((e) => e.remanente.partidasPendientes === null)
    expect(nulos.map((e) => e.anio)).toEqual([2014])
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

/** Las notas de COSTURAS llevan cifras y hechos: aquí se miden sobre lo publicado. */
describe('lo que dicen las costuras', () => {
  const de = (anio: number, grupo: string) =>
    D.ejercicios.find((e) => e.anio === anio)!.gastos.programas.find((p) => p.codigo === grupo)
  const cap = (anio: number, grupo: string, c: string) => de(anio, grupo)?.porCapitulo[c]
  const nota = (servicio: string, anio: number) =>
    COSTURAS.find((c) => c.servicio === servicio && c.anio === anio)!.nota
  const millones = (n: number) => (n / 1e6).toFixed(1).replace('.', ',')

  it('2019: el personal sale del 920 y sube en todos los demás, con el total casi igual', () => {
    const personal = (a: number) =>
      D.ejercicios.find((e) => e.anio === a)!.gastos.capitulos.find((c) => c.codigo === '1')!
        .importe
    expect(Math.abs(personal(2019) / personal(2018) - 1)).toBeLessThan(0.02)
    expect(nota('todos', 2019)).toContain(
      `${millones(cap(2018, '920', '1')! - cap(2019, '920', '1')!)} M€`,
    )
    const otros = D.ejercicios
      .find((e) => e.anio === 2018)!
      .gastos.programas.filter((p) => p.codigo !== '920' && p.porCapitulo['1'])
    expect(otros.length).toBeGreaterThan(20)
    for (const p of otros)
      expect(cap(2019, p.codigo, '1'), p.codigo).toBeGreaterThan(p.porCapitulo['1'])
  })
  it('2017: desaparecen 320 y 330, y el personal aparece en 323, 326 y 332 a 334', () => {
    for (const g of ['320', '330']) {
      expect(cap(2016, g, '1'), g).toBeGreaterThan(0)
      expect(de(2017, g), g).toBeUndefined()
    }
    for (const g of ['323', '326', '332', '333', '334']) {
      expect(cap(2016, g, '1'), g).toBeUndefined()
      expect(cap(2017, g, '1'), g).toBeGreaterThan(0)
    }
  })
  it('2017: el 136 empieza ese año', () => {
    expect(de(2016, '136')).toBeUndefined()
    expect(cap(2017, '136', '4')).toBeGreaterThan(0)
  })
  it('2023: la inversión en alumbrado no se repite y las compras siguen altas', () => {
    const n = nota('calles-agua-urbanismo', 2023)
    const m2 = (x: number) => (x / 1e6).toFixed(2).replace('.', ',')
    expect(n).toContain(m2(cap(2023, '165', '6')!))
    expect(n).toContain(m2(cap(2022, '165', '2')!))
    expect(n).toContain(m2(cap(2023, '165', '2')!))
    for (const a of [2024, 2025]) {
      expect(cap(a, '165', '6')).toBeUndefined()
      expect(cap(a, '165', '2')).toBeGreaterThan(2 * cap(2022, '165', '2')!)
    }
  })
  it('2015: los códigos que nombra cambian de nombre', () => {
    const n = nota('todos', 2015)
    for (const g of ['134', '324']) {
      expect(n).toContain(g)
      expect(de(2014, g)?.nombre).toBeTruthy()
      expect(de(2024, g)?.nombre).toBeTruthy()
      expect(de(2024, g)?.nombre, g).not.toBe(de(2014, g)?.nombre)
    }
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

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  centimos,
  comprobarEjercicio,
  cotejarConAyuntamiento,
  leerEjercicio,
  NOMBRES_REMANENTE,
  type EjercicioProgramas,
  type FilasConprel,
} from '../src/scraper/ejecucion-programas'

/** Filas reales de las bases de datos de CONPREL, sólo las de Riba-roja. */
const F: Record<string, FilasConprel> = JSON.parse(
  readFileSync(
    join(__dirname, 'fixtures', 'conprel_liquidaciones_ribarroja_2014-2017-2024-2025.json'),
    'utf8',
  ),
)
const leer = (a: 2014 | 2017 | 2024 | 2025) =>
  leerEjercicio(a, a === 2025 ? 'avance' : 'definitiva', F[a])
const euros = (e: EjercicioProgramas, cod: string, cap: string) =>
  e.gastos.programas.find((p) => p.codigo === cod)?.porCapitulo[cap]

describe('centimos', () => {
  it('lee importes con punto y con signo, sin perder un céntimo', () => {
    expect(centimos('844837.00')).toBe(84483700)
    expect(centimos('-1783564.73')).toBe(-178356473)
    expect(centimos('0.29')).toBe(29)
  })
  it.each(['12abc', '', '1.234,56', '1e3', '12.345'])('lanza con «%s»', (t) => {
    expect(() => centimos(t)).toThrow()
  })
})

describe('leerEjercicio', () => {
  it.each([
    [2014, 21099456.12, 24489737.84, 21499, 49],
    [2017, 27591752.59, 29281190.46, 21626, 47],
    [2024, 37738690.08, 36845461.01, 24230, 52],
    [2025, 40344388.83, 58166697.85, 24616, 54],
  ] as const)('%i: totales, habitantes y programas', (a, gasto, ingreso, hab, n) => {
    const e = leer(a)
    expect([e.gastos.total, e.ingresos.total, e.poblacion]).toEqual([gasto, ingreso, hab])
    expect(e.gastos.programas).toHaveLength(n)
    expect(e.gastos.programas.every((p) => /^\d{3}$/.test(p.codigo))).toBe(true)
  })
  it('la cuenta de una partida concreta', () => {
    expect(euros(leer(2017), '136', '4')).toBe(152848.35)
    expect(euros(leer(2017), '943', '4')).toBe(86185.79)
  })
  it('un capítulo sin importe no aparece, no sale a cero', () => {
    expect(euros(leer(2017), '136', '1')).toBeUndefined()
  })
  it('un cero que la fuente sí escribe se conserva', () => {
    const f = structuredClone(F[2025])
    const fila = f.funcional.find((r) => r.cdfgr === '132')!
    fila.importe = '0.00'
    expect(euros(leerEjercicio(2025, 'avance', f), '132', fila.cdcta)).toBe(0)
  })
  it('remanente: los códigos, con su signo', () => {
    expect(leer(2025).remanente).toMatchObject({
      total: 29515133.33,
      gastosGenerales: 3338606.87,
      partidasPendientes: -585906.34,
    })
  })
  it('remanente negativo: conserva el signo', () => {
    expect(leer(2024).remanente).toMatchObject({
      gastosGenerales: -1783564.73,
      gastosGeneralesAjustado: -3959424.27,
    })
  })
  it('2014 no trae partidas pendientes: null, no cero', () => {
    expect(leer(2014).remanente.partidasPendientes).toBeNull()
  })
  it('cada parte del remanente tiene su nombre oficial', () => {
    expect(Object.keys(NOMBRES_REMANENTE).sort()).toEqual(Object.keys(leer(2025).remanente).sort())
  })
  it.each([
    ['ninguna fila del municipio', (f: FilasConprel) => (f.inventario = [])],
    [
      'dos fichas del municipio',
      (f: FilasConprel) => f.inventario.push({ ...f.inventario[0], id: '9' }),
    ],
    ['una ficha que no está completa', (f: FilasConprel) => (f.inventario[0].estado = 'P')],
    ['un importe ilegible', (f: FilasConprel) => (f.funcional[0].importe = '12abc')],
    ['una partida repetida', (f: FilasConprel) => f.funcional.push({ ...f.funcional[0] })],
    ['un ente dependiente entre las filas', (f: FilasConprel) => (f.funcional[0].idente = '9')],
    ['sin remanente', (f: FilasConprel) => (f.remanente = [])],
    ['un programa sin nombre', (f: FilasConprel) => delete f.nombresPrograma['132']],
  ])('se para con %s', (_n, rompe) => {
    const f = structuredClone(F[2025])
    rompe(f)
    expect(() => leerEjercicio(2025, 'avance', f)).toThrow()
  })
})

describe('comprobarEjercicio', () => {
  const R = { gastos: 40344388.83, ingresos: 58166697.85 }
  it('cuadra con el resumen, y lo dice si falta un céntimo', () => {
    expect(comprobarEjercicio(leer(2025), R)).toEqual([])
    expect(comprobarEjercicio(leer(2025), { ...R, gastos: 40344388.82 })).toHaveLength(1)
    expect(comprobarEjercicio(leer(2025), { ...R, ingresos: 58166697.86 })).toHaveLength(1)
  })
  it.each([
    [
      'un programa movido de capítulo',
      (e: EjercicioProgramas) => {
        const p = e.gastos.programas.find((x) => x.porCapitulo['1'] && x.porCapitulo['2'])!
        p.porCapitulo['1'] += 1
        p.porCapitulo['2'] -= 1
      },
      /cap[ií]tulo/i,
    ],
    [
      'un artículo de ingresos',
      (e: EjercicioProgramas) => (e.ingresos.articulos[0].importe += 0.01),
      /artículo/i,
    ],
    [
      'la suma del remanente',
      (e: EjercicioProgramas) => (e.remanente.fondosLiquidos += 1),
      /remanente/i,
    ],
    [
      'el remanente para gastos generales',
      (e: EjercicioProgramas) => (e.remanente.dudosoCobro += 1),
      /remanente/i,
    ],
    [
      'el remanente ajustado',
      (e: EjercicioProgramas) => (e.remanente.obligacionesSinAplicar += 1),
      /remanente/i,
    ],
  ])('avisa de %s', (_n, rompe, mensaje) => {
    const e = leer(2025)
    rompe(e)
    const avisos = comprobarEjercicio(e, R)
    expect(avisos.length).toBeGreaterThan(0)
    expect(avisos.join('\n')).toMatch(mensaje)
  })
  it.each([
    [2014, 21099456.12, 24489737.84],
    [2017, 27591752.59, 29281190.46],
    [2024, 37738690.08, 36845461.01],
  ] as const)('%i cuadra consigo mismo', (a, gastos, ingresos) => {
    expect(comprobarEjercicio(leer(a), { gastos, ingresos })).toEqual([])
  })
})

describe('cotejarConAyuntamiento', () => {
  const cierre = (year: number, gastos: number, ingresos: number, trimestre = 4) => ({
    year,
    trimestre,
    gastos: { total: { ejecutado: gastos } },
    ingresos: { total: { ejecutado: ingresos } },
  })
  const desenlace = (periodos: ReturnType<typeof cierre>[]) =>
    cotejarConAyuntamiento([leer(2025)], periodos)
  it('tres desenlaces, sin confundir «no hay cierre» con «coincide»', () => {
    expect(desenlace([cierre(2025, 40344388.83, 58166697.85)])).toEqual([
      { anio: 2025, resultado: 'coincide' },
    ])
    expect(desenlace([cierre(2025, 40344388.83, 58166697.84)])).toEqual([
      { anio: 2025, resultado: 'difiere', gastos: 40344388.83, ingresos: 58166697.84 },
    ])
    expect(desenlace([])).toEqual([{ anio: 2025, resultado: 'sin-cierre' }])
    expect(desenlace([cierre(2025, 1, 1, 2)])).toEqual([{ anio: 2025, resultado: 'sin-cierre' }])
  })
})

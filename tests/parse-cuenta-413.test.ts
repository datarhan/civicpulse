import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as XLSX from 'xlsx'
import {
  ESTADOS_SALDO,
  enlaceCuenta413,
  leerSaldo,
  normalizarColumna,
  parseCuenta413,
  repartoDelCierre,
} from '../src/scraper/cuenta-413'

// Filas reales del Ministerio, recortadas a la Comunitat Valenciana. Cabeceras,
// notas y valores tal cual; sin la autoría del fichero.
const FIXTURE = join(__dirname, 'fixtures', 'cuenta_413_cv_2026-12.xlsx')
const libro = readFileSync(FIXTURE)
const { situacionA, columnas, municipios } = parseCuenta413(libro)
const rr = municipios.find((m) => m.ine === '46214')!
const en = (id: string) => rr.saldos.find((s) => s.id === id)

describe('scraper/cuenta-413', () => {
  it('lee la hoja de los ayuntamientos entera, y de qué día es', () => {
    expect(municipios).toHaveLength(542)
    expect(municipios.every((m) => /^(03|12|46)\d{3}$/.test(m.ine))).toBe(true)
    expect(situacionA).toBe('2026-12-18')
    expect(rr).toMatchObject({ nombre: 'Riba-roja de Túria', poblacion: 24616 })
  })

  it('separa los cierres de los trimestres: el 4T no es la liquidación', () => {
    expect(columnas.filter((c) => c.tipo === 'cierre').map((c) => c.id)).toEqual([
      '2022',
      '2023',
      '2024',
      '2025',
    ])
    expect(columnas.filter((c) => c.tipo === 'trimestre')).toHaveLength(15)
    expect(en('2025')).toEqual({
      id: '2025',
      tipo: 'cierre',
      estado: 'declarado',
      euros: 607769.41,
    })
    expect(en('2025-T4')).toMatchObject({ tipo: 'trimestre', euros: 209742.52 })
  })

  it('«Saldo negativo» no es un cero ni un hueco', () => {
    expect(en('2024-T3')).toEqual({
      id: '2024-T3',
      tipo: 'trimestre',
      estado: 'saldo-negativo',
      euros: null,
    })
  })

  it('distingue el cero de la casilla en blanco, y no traga un texto nuevo', () => {
    expect(leerSaldo(0)).toEqual({ estado: 'declarado', euros: 0 })
    expect(leerSaldo('')).toEqual({ estado: 'sin-dato', euros: null })
    expect(leerSaldo(null)).toEqual({ estado: 'sin-dato', euros: null })
    expect(leerSaldo(-1234.5)).toEqual({ estado: 'saldo-negativo', euros: null })
    expect(() => leerSaldo('Pendiente')).toThrow(/Pendiente/)
  })

  it('los tres estados existen en la fuente: ninguno está de adorno', () => {
    const vistos = new Set(municipios.flatMap((m) => m.saldos.map((s) => s.estado)))
    expect([...vistos].sort()).toEqual([...ESTADOS_SALDO].sort())
  })

  it('lee las tres formas de la cabecera, y nada más', () => {
    expect(normalizarColumna('Liquidación 2022')).toEqual({ id: '2022', tipo: 'cierre' })
    expect(normalizarColumna('1er Trimestre 2023')).toEqual({ id: '2023-T1', tipo: 'trimestre' })
    expect(normalizarColumna('4º Trimestre 2025')).toEqual({ id: '2025-T4', tipo: 'trimestre' })
    expect(normalizarColumna('Población')).toBeNull()
  })

  it('se para si falta la hoja, la cabecera o la fecha, o si aparece una columna que no conoce', () => {
    const vacio = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(vacio, XLSX.utils.aoa_to_sheet([['x']]), 'Otra')
    const escribir = (wb: XLSX.WorkBook) => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
    expect(() => parseCuenta413(escribir(vacio))).toThrow(/hoja/)

    const cambiar = (de: RegExp, a: string) => {
      const wb = XLSX.read(libro, { type: 'buffer' })
      const hoja = wb.Sheets[wb.SheetNames[0]]
      const celda = Object.keys(hoja).find((k) => k[0] !== '!' && de.test(String(hoja[k].v)))!
      expect(celda).toBeDefined()
      hoja[celda] = { t: 's', v: a }
      return escribir(wb)
    }
    expect(() => parseCuenta413(cambiar(/^Situaci|Situación a/, 'Saldo'))).toThrow(/fecha/)
    expect(() => parseCuenta413(cambiar(/^03$/, '3'))).toThrow(/código de entidad/)
    expect(() => parseCuenta413(cambiar(/^Codigo de la entidad/, 'x'))).toThrow(/cabecera/)
    expect(() => parseCuenta413(cambiar(/^Liquidación 2025$/, 'Cierre 2025'))).toThrow(
      /Cierre 2025/,
    )
  })
})

describe('repartoDelCierre', () => {
  it('compara por habitante con los de la misma banda, y cuenta a quien queda fuera', () => {
    const r = repartoDelCierre(municipios, '2025')!
    expect(r).toMatchObject({ n: 60, sinDato: 0, saldoNegativo: 0, aCero: 5 })
    expect(r.mediana).toBeCloseTo(15.9, 1)
    expect(r.p25).toBeLessThan(r.mediana)
    expect(r.p75).toBeGreaterThan(r.mediana)
    expect(r.maximo).toBeGreaterThan(r.p75)
  })

  it('un saldo negativo o en blanco no cuenta como cero', () => {
    const m = (ine: string, saldo: unknown) => ({
      ine,
      nombre: ine,
      poblacion: 20000,
      saldos: [{ id: '2025', tipo: 'cierre' as const, ...leerSaldo(saldo) }],
    })
    const r = repartoDelCierre(
      [m('46001', 20000), m('46002', 'Saldo negativo'), m('46003', ''), m('46004', 60000)],
      '2025',
    )!
    expect(r).toMatchObject({ n: 2, sinDato: 1, saldoNegativo: 1, aCero: 0, mediana: 2 })
  })

  it('sin nadie que comparar no hay reparto', () => {
    expect(repartoDelCierre([], '2025')).toBeNull()
  })
})

describe('enlaceCuenta413', () => {
  const a = (f: string) => `<a href="/cdi/presupuestos/informacioneell/${f}">x</a>`
  const xlsx = 'saldo-cuenta-413-l2025-3tp2026-publicacion-20261230.xlsx'
  it('encuentra el fichero por la página, porque su nombre cambia en cada publicación', () => {
    expect(enlaceCuenta413(a('c413-nota.pdf') + a(xlsx) + a(xlsx))).toBe(
      `https://www.hacienda.gob.es/cdi/presupuestos/informacioneell/${xlsx}`,
    )
  })
  it('con ninguno, con dos distintos o en otra casa, se para', () => {
    expect(() => enlaceCuenta413(a('c413-nota.pdf'))).toThrow(/413/)
    expect(() => enlaceCuenta413(a(xlsx) + a('saldo-cuenta-413-otra.xlsx'))).toThrow(/413/)
    expect(() => enlaceCuenta413(`<a href="https://otra.test/${xlsx}">x</a>`)).toThrow(/413/)
  })
})

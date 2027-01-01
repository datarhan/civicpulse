import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as XLSX from 'xlsx'
import {
  CACHE,
  ejerciciosEnAvance,
  filasDelMunicipio,
  resumenDelMinisterio,
  traer,
  urlConprel,
} from '../scripts/lib/conprel-fetch'

/** El trozo de la página de CONPREL del 27-12-2026 que anuncia los avances, sin los iconos. */
const PAGINA = `
  <h2 class="titulo"><span>Novedades</span></h2>
  <b>Se publican los datos avance de la liquidación de los presupuestos del ejercicio 2025 (30/11/2026)</b>
  <h2 class="titulo"><span>Consulta datos avance</span></h2>
  <div class="col-md-4 negrita">Liquidaciones de los presupuestos del ejercicio 2025</div>
  <a onclick = "DescargarFicheroAvance('2025', 'Liquidaciones')" style = "cursor: pointer">EXCEL</a>
  <a onclick = "DescargarFicheroAccess('2025', 'Liquidaciones')" style = "cursor: pointer">ACCESS</a>
  <div class="col-md-4 negrita">Presupuestos del ejercicio 2026</div>
  <a onclick = "DescargarFicheroAvance('2026', 'Presupuestos')" style = "cursor: pointer">EXCEL</a>
  <h2 class="titulo"><span>Consulta datos definitivos</span></h2>
  <a onclick = "DescargarFicheroAvance('2019', 'Liquidaciones')">esto ya no es el bloque de avances</a>`

const U = 'https://ejemplo.test/fichero'
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])

let dir: string
let destino: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'conprel-test-'))
  destino = join(dir, 'cache', 'fichero')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const nada = () => expect(existsSync(destino) || existsSync(destino + '.parcial')).toBe(false)

describe('ejerciciosEnAvance', () => {
  it('lee qué ejercicio es avance, y no confunde presupuestos con liquidaciones', () => {
    expect(ejerciciosEnAvance(PAGINA)).toEqual([2025])
  })
  it('sin el bloque de avances, lanza: no es lo mismo que «ninguno»', () => {
    expect(() => ejerciciosEnAvance('<html>mantenimiento</html>')).toThrow(/avance/)
  })
  // Recorte de la página del 01-01-2027: publicada la liquidación definitiva de
  // 2025 y los presupuestos de 2026, el Ministerio quitó el bloque de avances entero.
  const SIN_AVANCES = `
  <h2 class="titulo"><span>Novedades</span></h2>
  <h2 class="titulo"><span>Consulta datos definitivos</span></h2>
  <select id="EjercicioSeleccionado" name="EjercicioSeleccionado"><option selected="selected" value="2026">2026</option>
  <option value="2025">2025</option></select>
  <script>function DescargarFicheroAvance(ejercicio, tipoDato) {}</script>`
  it('sin el bloque, pero con la consulta de definitivos entera: ninguno es avance', () => {
    expect(ejerciciosEnAvance(SIN_AVANCES)).toEqual([])
  })
  it('sin el bloque y con un avance suelto en otra parte, lanza: la página cambió', () => {
    const suelto = `${SIN_AVANCES}<a onclick="DescargarFicheroAvance('2026', 'Liquidaciones')">x</a>`
    expect(() => ejerciciosEnAvance(suelto)).toThrow(/avance/)
  })
  it.each([
    [
      'con las comillas escapadas',
      'onclick="DescargarFicheroAvance(&#39;2026&#39;, &#39;Liq&#39;)"',
    ],
    ['sin comillas en el año', `onclick="DescargarFicheroAvance(2026, 'Liquidaciones')"`],
    ['con un enlace directo', 'href="/x?Ejercicio=2026&amp;TipoPublicacion=Avance"'],
  ])('sin el bloque y con un avance suelto %s, lanza también', (_, atributo) => {
    expect(() => ejerciciosEnAvance(`${SIN_AVANCES}<a ${atributo}>x</a>`)).toThrow(/avance/)
  })
  it('lee el avance aunque cambien las comillas del enlace', () => {
    const [simple, doble] = ["'2025', 'Liquidaciones'", '"2025", "Liquidaciones"']
    for (const otra of [doble, simple.replace(/'/g, '&#39;'), doble.replace(/"/g, '&quot;')]) {
      const pagina = PAGINA.replace(`Avance(${simple})`, `Avance(${otra})`)
      expect(pagina).not.toBe(PAGINA)
      expect(ejerciciosEnAvance(pagina)).toEqual([2025])
    }
  })
  it('con el bloque y un avance que no se sabe leer, lanza: no es «ninguno»', () => {
    const rara = PAGINA.replace("Avance('2025', 'Liquidaciones')", 'Avance(ejercicio)')
    expect(rara).not.toBe(PAGINA)
    expect(() => ejerciciosEnAvance(rara)).toThrow(/avance/)
  })
  it('sin el bloque y sin los ejercicios definitivos, lanza', () => {
    const vacia = SIN_AVANCES.replace(/<option.*<\/option>/g, '')
    expect(vacia).not.toBe(SIN_AVANCES)
    expect(() => ejerciciosEnAvance(vacia)).toThrow(/avance/)
  })
  it('con el bloque y sin liquidaciones, ninguno', () => {
    expect(ejerciciosEnAvance(PAGINA.replace("'2025', 'Liq", "'2025', 'Otr"))).toEqual([])
  })
})

describe('CACHE', () => {
  it('el avance y la definitiva de un ejercicio no comparten fichero', () => {
    expect(CACHE.access(2025, 'avance')).not.toBe(CACHE.access(2025, 'definitiva'))
    expect(CACHE.hoja(2025, 'avance')).not.toBe(CACHE.hoja(2025, 'definitiva'))
  })
})

describe('urlConprel', () => {
  it('la base de datos, la hoja definitiva y la del avance', () => {
    const q = (a: number, que: 'access' | 'definitiva' | 'avance') =>
      Object.fromEntries(new URL(urlConprel(a, que)).searchParams)
    const comun = { TipoDato: 'Liquidaciones', Ejercicio: '2025' }
    expect(q(2025, 'access')).toEqual({ ...comun, CCAA: '', TipoPublicacion: 'Access' })
    expect(q(2025, 'definitiva')).toEqual({ ...comun, CCAA: '17', TipoPublicacion: 'Definitiva' })
    expect(q(2025, 'avance')).toEqual({ ...comun, CCAA: '', TipoPublicacion: 'Avance' })
  })
})

describe('traer', () => {
  const o = { refetch: false, pausaMs: 0 }
  it('guarda lo que baja, identificado', async () => {
    const pedir = vi.fn(async () => new Response(ZIP))
    expect(await traer(U, destino, { ...o, firma: 'zip', fetch: pedir })).toEqual(ZIP)
    expect(readFileSync(destino)).toEqual(ZIP)
    expect(readdirSync(join(dir, 'cache'))).toEqual(['fichero'])
    const [, init] = pedir.mock.calls[0] as unknown as [string, RequestInit]
    expect(new Headers(init.headers).get('user-agent')).toMatch(/^CivicPulse\/1\.0 /)
  })
  it('un 500 con HTML se para y no deja nada en la caché', async () => {
    const pedir = async () => new Response('<html>', { status: 500 })
    await expect(traer(U, destino, { ...o, firma: 'hoja', fetch: pedir })).rejects.toThrow(/500/)
    nada()
  })
  it('un 200 que no es lo que dice ser tampoco se guarda', async () => {
    const pedir = async () => new Response('<html>')
    await expect(traer(U, destino, { ...o, firma: 'zip', fetch: pedir })).rejects.toThrow(/zip/)
    nada()
  })
  it('una descarga cortada a medias no deja nada', async () => {
    const cortada = new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array(ZIP))
        c.error(new Error('terminated'))
      },
    })
    const pedir = async () => new Response(cortada)
    await expect(traer(U, destino, { ...o, firma: 'zip', fetch: pedir })).rejects.toThrow(
      /terminated/,
    )
    nada()
  })
  it('lo que ya está en la caché no se vuelve a pedir, salvo con refetch', async () => {
    await traer(U, destino, { ...o, firma: 'zip', fetch: async () => new Response(ZIP) })
    const pedir = vi.fn(async () => {
      throw new Error('no había que salir a la red')
    })
    expect(await traer(U, destino, { ...o, firma: 'zip', fetch: pedir })).toEqual(ZIP)
    expect(pedir).not.toHaveBeenCalled()
    await expect(
      traer(U, destino, { ...o, refetch: true, firma: 'zip', fetch: pedir }),
    ).rejects.toThrow(/no había que salir/)
    expect(readFileSync(destino)).toEqual(ZIP)
  })
  it('una página de error guardada en la caché no se da por buena', async () => {
    await traer(U, destino, { ...o, firma: 'zip', fetch: async () => new Response(ZIP) })
    writeFileSync(destino, '<!DOCTYPE html>')
    const pedir = vi.fn(async () => new Response(ZIP))
    expect(await traer(U, destino, { ...o, firma: 'zip', fetch: pedir })).toEqual(ZIP)
    expect(pedir).toHaveBeenCalledOnce()
  })
})

describe('resumenDelMinisterio', () => {
  /** Una fila con las columnas que documenta `parseConprelBudget`. */
  const libro = (hoja: string, gastos: number | null = 10): Buffer => {
    const fila: unknown[] = Array(33).fill(0)
    Object.assign(fila, { 0: 46, 1: 214, 3: 'Riba-roja de Túria', 4: 100, 15: 20, 25: gastos })
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([fila]), hoja)
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  }
  it('el nombre de la hoja cambia entre definitiva y avance', () => {
    const esperado = { gastos: 10, ingresos: 20 }
    expect(resumenDelMinisterio(libro('Comunitat Valenciana'), 2024, 'definitiva')).toEqual(
      esperado,
    )
    expect(resumenDelMinisterio(libro('Com. Valenciana-Entidades'), 2025, 'avance')).toEqual(
      esperado,
    )
  })
  it('sin la hoja, o sin un total legible, lanza', () => {
    expect(() => resumenDelMinisterio(libro('Otra'), 2025, 'avance')).toThrow(/2025/)
    expect(() =>
      resumenDelMinisterio(libro('Comunitat Valenciana', null), 2024, 'definitiva'),
    ).toThrow(/2024/)
  })
})

describe('filasDelMunicipio', () => {
  it('un zip cortado dice qué fichero hay que borrar', async () => {
    const roto = join(dir, 'roto.zip')
    writeFileSync(roto, ZIP)
    await expect(filasDelMunicipio(roto)).rejects.toThrow(/roto\.zip.*bórralo/)
  })
  it('un zip sin base de datos se para, y no deja la carpeta temporal', async () => {
    const antes = readdirSync(tmpdir()).filter((n) => n.startsWith('conprel-access-'))
    writeFileSync(join(dir, 'leeme.txt'), 'nada')
    execFileSync('zip', ['-q', '-j', join(dir, 'a.zip'), join(dir, 'leeme.txt')])
    await expect(filasDelMunicipio(join(dir, 'a.zip'))).rejects.toThrow(/base de datos/)
    expect(readdirSync(tmpdir()).filter((n) => n.startsWith('conprel-access-'))).toEqual(antes)
  })
})

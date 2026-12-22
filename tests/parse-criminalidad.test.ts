import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  parseBalanceMunicipal,
  unirBalances,
  clavesNombre,
  indicePorNombre,
  respuestaDelPortal,
  TOTAL_2022_EN_ADELANTE,
  TOTAL_2021,
} from '../src/scraper/criminalidad'

// Rebanadas reales de los ficheros Jaxi del Portal Estadístico de Criminalidad
// (balance T4 = año natural completo), una por cada era del esquema:
//   2024 — las filas de municipio llevan código INE («46214 Riba-roja de Túria»)
//   2022 — el único con TRES años en cabecera (2019, 2021, 2022).
//   2021 — sólo nombre («-Municipio de Riba-roja de Túria»), árbol de
//          categorías distinto y SIN el desglose convencional/ciber.
// Cabecera y filas verbatim; una comunidad autónoma entera (Andalucía) dentro
// para que el filtrado municipal tenga algo que filtrar.
const f24 = readFileSync(join(__dirname, 'fixtures', 'crimen_municipal_2024T4_slice.csv'), 'utf8')
const f22 = readFileSync(join(__dirname, 'fixtures', 'crimen_municipal_2022T4_slice.csv'), 'utf8')
const f21 = readFileSync(join(__dirname, 'fixtures', 'crimen_municipal_2021T4_slice.csv'), 'utf8')

describe('scraper/criminalidad', () => {
  const filas24 = parseBalanceMunicipal(f24, { anioActual: 2024 })
  const filas21 = parseBalanceMunicipal(f21, { anioActual: 2021 })

  it('leyó municipios con su código INE en la era nueva', () => {
    const rr = filas24.find((m) => m.ine === '46214')!
    expect(rr).toBeDefined()
    expect(rr.nombre).toMatch(/Riba-roja de Túria/)
    // El total anual del propio fichero, cotejado a mano contra el CSV.
    expect(rr.totales[2024]).toBe(1417)
    // Y el año ANTERIOR sale del mismo fichero: cada balance trae dos columnas.
    expect(rr.totales[2023]).toBe(1441)
  })

  it('la era sin código INE resuelve por nombre, y trae 2020', () => {
    const rr = filas21.find((m) => /Riba-roja de Túria/.test(m.nombre))!
    expect(rr).toBeDefined()
    expect(rr.ine).toBeNull()
    expect(rr.totales[2021]).toBe(1141)
    expect(rr.totales[2020]).toBe(1040)
  })

  it('una comunidad autónoma NO es un municipio', () => {
    // Andalucía está entera en la rebanada: si el filtrado municipal se
    // relajara, entraría con cientos de miles de infracciones y reventaría
    // cualquier banda de comparación.
    for (const filas of [filas24, filas21]) {
      expect(filas.some((m) => /ANDALUC/i.test(m.nombre))).toBe(false)
    }
  })

  it('los totales usan la fila TOTAL de su era, no una suma propia', () => {
    // Las dos eras etiquetan el total distinto; sumarlo nosotros contaría los
    // sub-epígrafes (5.1, 7.1) dos veces.
    expect(TOTAL_2022_EN_ADELANTE).toMatch(/III\. TOTAL/)
    expect(TOTAL_2021).toBe('TOTAL INFRACCIONES PENALES')
    const quart = filas24.find((m) => m.ine === '46102')!
    expect(quart.totales[2024]).toBeGreaterThan(0)
  })

  it('las dos eras se unen en UN municipio, con la serie entera', () => {
    // La rotura silenciosa que ya ocurrió: con el INE de clave, la fila con
    // código (2024) y la fila por nombre (2021) eran dos municipios distintos
    // y la serie perdía sus tres primeros años sin decir nada.
    const unidos = unirBalances([
      { anioActual: 2021, filas: filas21 },
      { anioActual: 2024, filas: filas24 },
    ])
    const rr = unidos.find((m) => m.ine === '46214')!
    expect(rr).toBeDefined()
    expect(Object.keys(rr.totales).map(Number).sort()).toEqual([2020, 2021, 2023, 2024])
    expect(rr.totales[2020]).toBe(1040)
    expect(rr.totales[2024]).toBe(1417)
    // Y no hay un doble fantasma por nombre.
    expect(unidos.filter((m) => /riba-?roja/i.test(m.nombre))).toHaveLength(1)
  })

  it('los miles con punto y los decimales con coma se leen como números', () => {
    // «1.417» es mil cuatrocientos diecisiete, no 1,417.
    const rr = filas24.find((m) => m.ine === '46214')!
    expect(Number.isInteger(rr.totales[2024])).toBe(true)
    expect(rr.totales[2024]).toBeGreaterThan(1000)
  })

  it('cada cifra va al año que dice su cabecera, no a su posición', () => {
    // El balance de 2022 compara con 2019 y con 2021. Leído por posición, el
    // 1.243 de 2019 se publicó como 2021 hasta el 22-12-2026.
    const rr = parseBalanceMunicipal(f22, { anioActual: 2022 }).find((m) =>
      /Riba-roja/.test(m.nombre),
    )!
    expect(rr.totales).toEqual({ 2019: 1243, 2021: 1141, 2022: 1365 })
  })

  it('dos balances que traen el mismo año coinciden en él', () => {
    const f22rr = parseBalanceMunicipal(f22, { anioActual: 2022 })
    const de21 = filas21.find((m) => /Riba-roja/.test(m.nombre))!.totales[2021]
    const de22 = f22rr.find((m) => /Riba-roja/.test(m.nombre))!.totales[2021]
    expect(de22).toBe(de21)
  })

  it('sin años en la cabecera, o sin el año pedido, no adivina: falla', () => {
    const sinCabecera = f22.replace(/Enero-diciembre \d{4}/g, 'Periodo')
    expect(() => parseBalanceMunicipal(sinCabecera, { anioActual: 2022 })).toThrow(/cabecera/)
    expect(() => parseBalanceMunicipal(f24, { anioActual: 2025 })).toThrow(/2025/)
    const unaDistinta = f22.replace('Enero-diciembre 2019', 'Enero - diciembre 2019')
    expect(() => parseBalanceMunicipal(unaDistinta, { anioActual: 2022 })).toThrow(/sin entender/)
  })

  it('un nombre doble casa aunque la otra fuente lo escriba al revés o a medias', () => {
    // Las cuatro parejas reales portal ↔ INE que se quedaban fuera.
    for (const [portal, ine] of [
      ['Jávea/Xàbia', 'Xàbia/Jávea'],
      ['Benicasim/Benicàssim', 'Benicàssim/Benicasim'],
      ['Villajoyosa/Vila Joiosa (la)', 'Vila Joiosa, la/Villajoyosa'],
      ['Moncada', 'Montcada/Moncada'],
    ]) {
      const comunes = clavesNombre(portal).filter((c) => clavesNombre(ine).includes(c))
      expect(comunes.length, `${portal} ↔ ${ine}`).toBeGreaterThan(0)
    }
    expect(clavesNombre('Montserrat').some((c) => clavesNombre('Moncada').includes(c))).toBe(false)
  })

  it('la página de error del portal no es un balance, aunque llegue con un 200', () => {
    const csv = { status: 200, url: 'https://x/1509012.csv', contentType: 'text/plain' }
    expect(respuestaDelPortal(csv)).toBe('fichero')
    // Lo que contestó el 22-12-2026 al pedir el balance de 2026.
    expect(
      respuestaDelPortal({
        status: 200,
        url: 'https://estadisticasdecriminalidad.ses.mir.es/error/404.html',
        contentType: 'text/html; charset=UTF-8',
      }),
    ).toBe('no-publicado')
    expect(respuestaDelPortal({ ...csv, contentType: 'text/html' })).toBe('fallo')
    expect(respuestaDelPortal({ ...csv, status: 503 })).toBe('fallo')
  })

  it('una mitad de nombre que comparten dos entradas no casa con ninguna', () => {
    const indice = indicePorNombre([
      { nombre: 'Alicante/Alacant', valor: 'provincia' },
      { nombre: 'Alacant/Alicante', valor: 'ciudad' },
      { nombre: 'Valencia/València', valor: 'provincia' },
      { nombre: 'València', valor: 'ciudad' },
      { nombre: 'Montcada/Moncada', valor: 'moncada' },
    ])
    expect(indice.get('alacant')).toBeUndefined()
    // El portal llama «Alicante/Alacant» a la ciudad: el nombre entero tampoco vale.
    expect(indice.get('alicantealacant')).toBeUndefined()
    expect(indice.get('alacantalicante')).toBeUndefined()
    expect(indice.get('valencia')).toBe('ciudad')
    expect(indice.get('moncada')).toBe('moncada')
  })
})

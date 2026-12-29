import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contraste, movido, pares, repartido, sentido, type Par } from '../src/ciudad/diferencia'
import type { CiudadIA, PasadasPublicas } from '../src/scraper/reparto-publica'
import { SERVICIOS } from '../src/scraper/servicios-municipales'

/** Lo que cuentan las torres y el panel, sobre el fichero publicado. */
const lee = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const ia: CiudadIA = lee('public/data/ciudad-ia.json')
const d: PasadasPublicas = lee('public/data/ciudad-ia-pasadas.json')
const m = ia.modelos[0]
const ANIOS = m.ejercicios.map((e) => e.anio)
const de = (alcance: Parameters<typeof pares>[2]) =>
  Object.fromEntries(pares(ia, m, alcance).map((p) => [p.id, p])) as Record<string, Par>
const suma = (v: number[]) => v.reduce((a, b) => a + b, 0)

describe('los dos repartos, servicio a servicio', () => {
  it('cada año reparten lo mismo, y es lo que dice la página que se reparte', () => {
    expect(ANIOS).toHaveLength(11)
    for (const anio of ANIOS) {
      const p = pares(ia, m, { anio })
      expect(suma(p.map((x) => x.real)), String(anio)).toBe(suma(p.map((x) => x.central)))
      expect(repartido(m, { anio })).toBe(suma(p.map((x) => x.real)))
    }
    expect(repartido(m, 'todos')).toBe(suma(ANIOS.map((anio) => repartido(m, { anio }))))
  })
  it('Transporte no está en 2015, nunca como un cero, y en 2016 empieza igual', () => {
    expect(pares(ia, m, { anio: 2015 })).toHaveLength(14)
    expect(de({ anio: 2015 }).transporte).toBeUndefined()
    for (const anio of ANIOS.slice(1)) expect(pares(ia, m, { anio })).toHaveLength(15)
    expect(pares(ia, m, 'todos').map((p) => p.id)).toEqual(SERVICIOS.map((s) => s.id))
    const t = de({ anio: 2016 }).transporte
    expect(t).toMatchObject({ partida: null, sube: 0, baja: 0 })
    expect(sentido(t)).toBe('igual')
  })
  it('en 2014 no hay nada que comparar', () => {
    expect(pares(ia, m, { anio: 2014 })).toEqual([])
    expect(movido(m, { anio: 2014 })).toBe(0)
  })
})

describe('cuánto difieren', () => {
  it('un euro que cambia de sitio se cuenta una vez', () => {
    const p = pares(ia, m, { anio: 2025 })
    expect(movido(m, { anio: 2025 })).toBe(
      suma(p.filter((x) => x.central > x.real).map((x) => x.central - x.real)),
    )
  })
  it('sumando los años no se tapa lo que uno sube con lo que otro baja', () => {
    expect(movido(m, 'todos')).toBe(suma(ANIOS.map((anio) => movido(m, { anio }))))
    const restando = suma(pares(ia, m, 'todos').map((p) => Math.abs(p.central - p.real))) / 2
    expect(movido(m, 'todos')).toBeGreaterThan(restando)
  })
  it('menos de 50 céntimos es igual', () => {
    const p = { real: 100, central: 149 } as Par
    expect(sentido(p)).toBe('igual')
    expect(sentido({ ...p, central: 150 })).toBe('mas')
    expect(sentido({ ...p, central: 50 })).toBe('menos')
  })
})

describe('más que el Ayuntamiento no es que el modelo lo subiera', () => {
  it('Gobierno en 2025: más que el Ayuntamiento, y el modelo lo bajó', () => {
    const g = de({ anio: 2025 }).gobierno
    expect(sentido(g)).toBe('mas')
    expect(g.central).toBeLessThan(g.partida!)
    expect(g).toMatchObject({ sube: 0, baja: 1 })
  })
  it('en los once años Gobierno siempre baja y Parques nunca; céntimos de redondeo no cuentan', () => {
    const p = de('todos')
    expect(p.gobierno).toMatchObject({ sube: 0, baja: 11, partida: null })
    expect(p.parques).toMatchObject({ sube: 10, baja: 0 })
    const x = de({ anio: 2021 }).parques
    expect(x.central).not.toBe(x.partida)
    expect(x).toMatchObject({ sube: 0, baja: 0 })
  })
  it('el caso que se enseña es el mayor de los que van al revés', () => {
    expect(contraste(pares(ia, m, 'todos'))?.id).toBe('gobierno')
    for (const anio of ANIOS) {
      const c = contraste(pares(ia, m, { anio }))
      if (c) expect(sentido(c)).toBe(c.baja ? 'mas' : 'menos')
    }
    expect(contraste([])).toBeNull()
    const p = { id: 'salud', real: 1000, central: 2000, sube: 1, baja: 0 } as Par
    expect(contraste([p])).toBeNull()
  })
})

describe('la que menos y la que más de las 24 pasadas', () => {
  it('sumando los años salen de cada pasada entera, no de los extremos de cada año', () => {
    const principal = d.pasadas.filter((p) => p.tanda === 'principal' && p.modelo === m.modelo)
    expect(principal).toHaveLength(24)
    let otros = 0
    for (const p of pares(ia, m, 'todos')) {
      const suyos = principal.map((q) => suma(q.ejercicios.map((e) => e.centimos[p.id] ?? 0)))
      expect([p.bajo, p.alto], p.id).toEqual([Math.min(...suyos), Math.max(...suyos)])
      expect(p.central).toBeGreaterThanOrEqual(p.bajo)
      expect(p.central).toBeLessThanOrEqual(p.alto)
      const cada = ANIOS.map((anio) => de({ anio })[p.id]).filter(Boolean)
      if (p.bajo !== suma(cada.map((x) => x.bajo))) otros++
    }
    expect(otros).toBeGreaterThan(10)
  })
})

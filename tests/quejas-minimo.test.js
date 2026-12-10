import { describe, expect, it } from 'vitest'
import { MINIMO_QUEJAS_PARA_CIFRAS, hayQuejasParaCifras } from '../src/lib/quejas-minimo'
import { CATALOGUE } from '../src/i18n'

describe('quejas-minimo', () => {
  it('el mínimo es un entero mayor que uno', () => {
    expect(Number.isInteger(MINIMO_QUEJAS_PARA_CIFRAS)).toBe(true)
    expect(MINIMO_QUEJAS_PARA_CIFRAS).toBeGreaterThan(1)
  })

  it('cifras desde el mínimo, no antes', () => {
    expect(hayQuejasParaCifras(MINIMO_QUEJAS_PARA_CIFRAS - 1)).toBe(false)
    expect(hayQuejasParaCifras(MINIMO_QUEJAS_PARA_CIFRAS)).toBe(true)
    expect(hayQuejasParaCifras(MINIMO_QUEJAS_PARA_CIFRAS + 50)).toBe(true)
  })

  it('un total que no es un recuento no enseña cifras', () => {
    for (const x of [undefined, null, NaN, 12.5, '12']) expect(hayQuejasParaCifras(x)).toBe(false)
  })

  it('cada forma de la frase existe en las dos lenguas, con sus huecos', () => {
    const claves = [
      'quejas.pocas.publicadas.una',
      'quejas.pocas.publicadas',
      'quejas.pocas.registradas.ninguna',
      'quejas.pocas.registradas.una',
      'quejas.pocas.registradas',
    ]
    for (const idioma of ['es', 'ca']) {
      const t = CATALOGUE[idioma]
      expect(t['quejas.pocas.frase']).toMatch(/\{publicadas\}.*\{registradas\}.*\{min\}/)
      for (const c of claves) expect(t[c], `${idioma}:${c}`).toBeTruthy()
      expect(t['quejas.pocas.publicadas']).toContain('{n}')
      expect(t['quejas.pocas.registradas']).toContain('{n}')
    }
  })
})

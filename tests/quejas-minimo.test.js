import { describe, expect, it } from 'vitest'
import {
  MINIMO_QUEJAS_PARA_CIFRAS,
  hayQuejasParaCifras,
  registradasCiertas,
} from '../src/lib/quejas-minimo'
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

  describe('registradasCiertas', () => {
    const q = (cambios = {}) => ({ status: 'capturada', registered_at: null, ...cambios })
    const de = (items, total = items.length) => ({ stats: { total }, items })
    const REG = {
      status: 'registrada',
      registro_entry_number: 'RE-1',
      registered_at: '2026-08-20T10:00:00.000Z',
    }

    it('cuenta las registradas con fecha legible', () => {
      expect(registradasCiertas(de([q()]))).toBe(0)
      expect(registradasCiertas(de([q(), q(REG), q(REG)]))).toBe(2)
    })
    it('null si una tiene número de registro y fecha ilegible', () => {
      expect(registradasCiertas(de([q({ ...REG, registered_at: '09/28/2026' })]))).toBeNull()
    })
    it('null si una está en un estado posterior al registro sin fecha', () => {
      expect(registradasCiertas(de([q({ status: 'en_tramite' })]))).toBeNull()
      expect(registradasCiertas(de([q({ status: 'resuelta' })]))).toBeNull()
    })
    it('null si el listado no está entero o falta', () => {
      expect(registradasCiertas(de([q()], 2))).toBeNull()
      expect(registradasCiertas({ stats: { total: 1 } })).toBeNull()
      expect(registradasCiertas(null)).toBeNull()
    })
    it('las cerradas sin registrar no son registradas, y no impiden contar', () => {
      expect(registradasCiertas(de([q({ status: 'cerrada_no_registrada' })]))).toBe(0)
    })
  })

  it('la frase sin registro existe en las dos lenguas, sin {registradas}', () => {
    for (const idioma of ['es', 'ca']) {
      const f = CATALOGUE[idioma]['quejas.pocas.frase.sinRegistro']
      expect(f).toMatch(/\{publicadas\}.*\{min\}/)
      expect(f).not.toContain('{registradas}')
    }
  })
})

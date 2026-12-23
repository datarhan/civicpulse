/**
 * La etiqueta de posición de una ficha firmada compara con UNA entrega. Sin
 * fecha, «por encima de casi todos sus pares» seguía en la tarjeta de los
 * denominadores cuando el panel de la misma página ya publicaba la entrega
 * siguiente, en la que deja de ser verdad.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { HallazgosEficiencia } from '../../src/components/eficiencia/HallazgosEficiencia'

const EF = JSON.parse(readFileSync(resolve('public/data/eficiencia-findings.json'), 'utf8'))
const conPosicion = EF.items.filter((f) => f.motivos.some((m) => m.startsWith('posicion-')))
const pinta = (f) => render(<HallazgosEficiencia data={{ ...EF, items: [f] }} />).container

afterEach(() => cleanup())

describe('la etiqueta de posición lleva el periodo de su medición', () => {
  it('hay fichas publicadas con esa etiqueta (si no, esto no mide nada)', () => {
    expect(conPosicion.length).toBeGreaterThan(0)
  })

  it('cada una nombra el periodo congelado', () => {
    for (const f of conPosicion) {
      expect(pinta(f).textContent, f.id).toContain(`casi todos sus pares en ${f.medicion.periodo}`)
      cleanup()
    }
  })

  it('las etiquetas que no comparan con los pares se quedan sin fecha', () => {
    const f = { ...conPosicion[0], motivos: ['umbral-legal'] }
    expect(pinta(f).textContent).not.toContain(`supera un límite legal en ${f.medicion.periodo}`)
  })
})

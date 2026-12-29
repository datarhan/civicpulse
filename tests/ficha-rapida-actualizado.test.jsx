/**
 * «Actualizado» era la última pasada del agente: el 29-12-2026 decía 2026-07-31
 * en fichas con correcciones firmadas en diciembre, dos tarjetas más abajo.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { FactsSidebar } from '../src/components/journalist'

afterEach(cleanup)

const informe = JSON.parse(readFileSync('public/data/journalist-reports.json', 'utf8')).items.find(
  (r) => r.corrections?.length,
)

const texto = (corrections, lastRunAt) =>
  render(
    <FactsSidebar
      report={{ ...informe, corrections }}
      subjectName="X"
      assignment={lastRunAt ? { lastRunAt } : undefined}
    />,
  ).container.textContent

describe('«Actualizado» en la ficha rápida', () => {
  it('es la corrección más reciente cuando es posterior a la pasada', () => {
    const ultima = informe.corrections
      .map((c) => c.correctedAt.slice(0, 10))
      .sort()
      .at(-1)
    expect(ultima > '2020-01-01').toBe(true)
    expect(texto(informe.corrections, '2020-01-01T08:00:00Z')).toContain(`Actualizado${ultima}`)
  })

  it('es la pasada cuando es posterior, o cuando no hay correcciones', () => {
    expect(texto(informe.corrections, '2099-01-01T08:00:00Z')).toContain('Actualizado2099-01-01')
    expect(texto(undefined, '2026-07-31T08:00:00Z')).toContain('Actualizado2026-07-31')
  })

  it('sin ninguna de las dos fechas no sale', () => {
    expect(texto([], undefined)).not.toContain('Actualizado')
  })
})

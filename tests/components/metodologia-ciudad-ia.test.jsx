import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CiudadIa, { LO_QUE_SE_LE_DICE } from '../../src/components/metodologia/CiudadIa'
import { BLOQUE } from '../../src/ciudad/diferencia'
import { DONDE } from '../../src/ciudad/donde'
import { PASADAS } from '../../src/scraper/reparto-comparado'
import { LIMITES } from '../../src/scraper/reparto'

const pinta = () => {
  render(
    <MemoryRouter>
      <CiudadIa />
    </MemoryRouter>,
  )
  return document.querySelector('#ciudad-ia').textContent
}

describe('/metodologia#ciudad-ia', () => {
  it('lo que dice que se le escribe es lo que se le escribe', () => {
    const consigna = readFileSync('src/scraper/reparto-consigna.ts', 'utf8')
    pinta()
    for (const x of LO_QUE_SE_LE_DICE) {
      expect(consigna).toContain(`'${x}'`)
      expect(screen.getByText(x)).toBeTruthy()
    }
    expect(LO_QUE_SE_LE_DICE).toHaveLength(7)
  })
  it('los límites y las pasadas son los del programa', () => {
    const t = pinta()
    const pct = (x) => `${(x * 100).toLocaleString('es-ES')} %`
    for (const x of [LIMITES.paso, LIMITES.pasoMinimo, LIMITES.suelo]) expect(t).toContain(pct(x))
    expect(t).toContain(`${PASADAS} pasadas`)
  })
  it('las torres son las de la página', () => {
    const t = pinta()
    for (const v of Object.values(BLOQUE)) expect(t).toContain(v.toLocaleString('es-ES'))
    expect(Object.values(DONDE).filter((x) => x === null)).toHaveLength(6)
    expect(t).toMatch(/seis servicios sin un sitio en el mapa/)
  })
  it('no lleva ningún resultado: se queda publicado en veda', () => {
    expect(pinta()).not.toMatch(/€|puntos/)
    expect(readFileSync('src/components/metodologia/CiudadIa.jsx', 'utf8')).not.toMatch(
      /ciudad-ia(-pasadas)?\.json|useJsonFetch/,
    )
  })
})

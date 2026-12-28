/**
 * Las fechas de /laboratorio/ciudad salen en el idioma de la página: el día en que se
 * firmaron las frases, los de las pasadas y los de consulta de cada fuente. Salían en
 * castellano también en valenciano.
 */
import { readFileSync } from 'node:fs'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { Creditos, Fuentes } from '../src/components/ciudad/Fuentes'
import RepartoIa from '../src/components/ciudad/RepartoIa'
import { LocaleProvider } from '../src/i18n'
import { fmtDateLong } from '../src/lib/formatters'

const lee = (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const ia = lee('ciudad-ia.json')
const m = {
  ...ia.modelos[0],
  desde: '2026-01-02',
  hasta: '2026-01-03',
  frases: { firma: 'Ana Prova', firmadoEl: '2026-01-04', publicadas: 1, retenidas: 1 },
}
const servicios = Object.keys(m.ejercicios[0].servicios).map((id) => ({ id, nombre: id }))
const ciudad = {
  ficheros: { edificios: { consultado: '2026-01-05', licencia: 'cc-by-4.0', url: '#' } },
}

const pinta = (idioma) => {
  localStorage.setItem('cp:lang', idioma)
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <RepartoIa ia={ia} m={m} anio={2019} servicios={servicios} hoy={new Map()} avances={[]} />
        <Creditos ciudad={ciudad} />
        <Fuentes ciudad={ciudad} />
      </LocaleProvider>
    </MemoryRouter>,
  ).container.textContent
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('las fechas de la ciudad', () => {
  it.each([
    ['es', /de enero/g, /de gener/],
    ['ca', /de gener/g, /de enero/],
  ])('en %s, todas en su idioma', (idioma, suyo, ajeno) => {
    const texto = pinta(idioma)
    expect(texto).toContain(fmtDateLong('2026-01-04', idioma))
    // firma, dos de las pasadas y dos de consulta
    expect(texto.match(suyo)).toHaveLength(5)
    expect(texto).not.toMatch(ajeno)
  })
})

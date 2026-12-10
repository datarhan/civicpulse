import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import Laboratorio from '../src/pages/LaboratorioPrensa'
import { CATALOGUE } from '../src/i18n'
import { installFetchMock } from './setup/mockFetch'

/**
 * Las casillas de tasa de /laboratorio/prensa no se pintan sin valor.
 *
 * Arriba de la página había cuatro casillas que decían «aquí no hay nada» de
 * cuatro maneras: «TASA DE DISCREPANCIA —», con «0 de 0 resueltas» debajo, al
 * lado de una verificación del 0 % (auditoría de las dos lecturas, §23). Un «—»
 * en una casilla de cifra se lee como una medida. Ahora la casilla sin valor no
 * sale, y el aviso de debajo dice por qué falta la de discrepancia. Lo que sí
 * es una medida —el 0 % de verificación sobre afirmaciones extraídas, un cero
 * de triangulación contado— se sigue pintando.
 */
const ROOT = join(__dirname, '..')
const leer = (f) => JSON.parse(readFileSync(join(ROOT, 'tests/fixtures', f), 'utf8'))
const PRESS = leer('press_2026-09-28.json')
const VERIFICADAS = leer('press-claims-verified_2026-09-28.json')
const ES = CATALOGUE.es

const ROTULOS = {
  verificacion: ES['laboratorio.prensa.kpi.verificacion'],
  discrepancia: ES['laboratorio.prensa.kpi.discrepancia'],
  triangulacion: ES['laboratorio.prensa.kpi.triangulacion'],
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-09-29T09:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const conVeredicto = (fila, verdict) => ({
  ...fila,
  verification: { ...fila.verification, verdict },
})

async function pagina({ verificadas = VERIFICADAS, triangulacion = null } = {}) {
  installFetchMock({
    '/data/press.json': PRESS,
    '/data/press-claims-verified.json': verificadas,
    ...(triangulacion ? { '/data/press-triangulation.json': triangulacion } : {}),
  })
  render(
    <MemoryRouter>
      <Laboratorio />
    </MemoryRouter>,
  )
  // La primera casilla siempre tiene cifra: es la señal de que la fila ya pintó.
  await screen.findByText(ES['laboratorio.prensa.kpi.monitorizados'])
}

/** El valor de una casilla por su rótulo, o `null` si la casilla no está. */
function valor(rotulo) {
  const r = screen.queryByText(rotulo, { selector: 'div' })
  return r ? r.nextElementSibling.textContent : null
}

/** Los valores de todas las casillas pintadas: la fila de arriba de la página. */
function valores() {
  const fila = screen.getByText(ES['laboratorio.prensa.kpi.monitorizados']).parentElement
    .parentElement
  return [...fila.children].map((c) => c.children[1]?.textContent)
}

describe('/laboratorio/prensa no pinta una casilla de tasa sin valor', () => {
  it('mide algo: el fixture tiene afirmaciones y ninguna resuelta', () => {
    expect(VERIFICADAS.items.length).toBeGreaterThan(0)
    const resueltas = VERIFICADAS.items.filter((f) =>
      ['verificado', 'contradicho'].includes(f.verification?.verdict),
    )
    expect(resueltas).toEqual([])
  })

  it('sin nada resuelto, no hay casilla de discrepancia, y el aviso dice por qué', async () => {
    await pagina()
    expect(valor(ROTULOS.discrepancia)).toBeNull()
    // La de verificación sí: «0 de N» es una cobertura medida, no un hueco.
    expect(valor(ROTULOS.verificacion)).toBe('0%')
    expect(document.body.textContent).toContain('no hay tasa de discrepancia')
    expect(document.body.textContent).not.toContain('aparece como «—»')
  })

  it('con una resuelta, la casilla de discrepancia vuelve con su cifra', async () => {
    const items = VERIFICADAS.items.map((f, i) => (i === 0 ? conVeredicto(f, 'verificado') : f))
    await pagina({ verificadas: { ...VERIFICADAS, items } })
    expect(valor(ROTULOS.discrepancia)).toBe('0%')
    expect(valor(ROTULOS.verificacion)).not.toBeNull()
  })

  it('sin ninguna afirmación, tampoco hay casilla de verificación', async () => {
    await pagina({ verificadas: { ...VERIFICADAS, items: [] } })
    expect(valor(ROTULOS.verificacion)).toBeNull()
    expect(valor(ROTULOS.discrepancia)).toBeNull()
  })

  // El cero contado, que sí se pinta, lo fija tests/laboratorio-triangulacion.test.jsx.
  it('sin el fichero de triangulación no hay casilla', async () => {
    await pagina()
    expect(valor(ROTULOS.triangulacion)).toBeNull()
  })

  it('ninguna casilla pintada lleva «—» ni va vacía', async () => {
    await pagina({ verificadas: { ...VERIFICADAS, items: [] } })
    const vs = valores()
    // Las de recuento siempre están: titulares, artículos y hallazgos.
    expect(vs.length).toBeGreaterThanOrEqual(3)
    for (const v of vs) {
      expect(v).toBeTruthy()
      expect(v).not.toBe('—')
    }
  })
})

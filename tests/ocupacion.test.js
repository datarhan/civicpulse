import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ocupacionLegible } from '../src/lib/ocupacion'

// Las de hoy, del snapshot servido: la función se mide contra lo que pinta.
const { items } = JSON.parse(readFileSync('public/data/empleo.json', 'utf8'))
const NOMBRES = [
  ...new Set(items.flatMap((o) => (o.detail?.ocupaciones ?? []).map((x) => x.nombre))),
]

describe('ocupacionLegible', () => {
  it('mide algo: el snapshot trae ocupaciones, y en mayúsculas', () => {
    expect(NOMBRES.length).toBeGreaterThan(0)
    expect(NOMBRES.every((n) => n === n.toUpperCase())).toBe(true)
  })

  it('pasa a mayúscula de frase cada ocupación del snapshot, letra a letra igual', () => {
    for (const n of NOMBRES) {
      const out = ocupacionLegible(n)
      // Sólo cambia la caja: mismas letras, mismos signos, mismo orden.
      expect(out.toLocaleUpperCase('es')).toBe(n)
      expect(out.charAt(0)).toBe(n.charAt(0))
      expect(out).not.toBe(n)
    }
  })

  it('casos de la fuente', () => {
    expect(ocupacionLegible('OPERADORES TORNEROS-FRESADORES (FABRICACIÓN)')).toBe(
      'Operadores torneros-fresadores (fabricación)',
    )
    expect(ocupacionLegible('CONDUCTORES DE CAMIÓN, EN GENERAL')).toBe(
      'Conductores de camión, en general',
    )
  })

  it('las siglas siguen siendo siglas', () => {
    expect(ocupacionLegible('MONTADORES DE CARPINTERÍA METÁLICA, ALUMINIO Y P.V.C')).toBe(
      'Montadores de carpintería metálica, aluminio y P.V.C',
    )
    expect(ocupacionLegible('TÉCNICO CNC NIVEL II')).toBe('Técnico CNC nivel II')
    expect(ocupacionLegible('ÉLITE S.L.')).toBe('Élite S.L.')
  })

  it('una palabra de una letra no es sigla («Y», «A»)', () => {
    expect(ocupacionLegible('PEONES Y AYUDANTES A DOMICILIO')).toBe(
      'Peones y ayudantes a domicilio',
    )
  })

  it('la mayúscula inicial cae en la primera letra, aunque haya un signo delante', () => {
    expect(ocupacionLegible('(ÁREA) PRUEBA')).toBe('(Área) prueba')
  })

  it('un texto que ya trae minúsculas no se toca', () => {
    expect(ocupacionLegible('Peones de la industria')).toBe('Peones de la industria')
    expect(ocupacionLegible('peones')).toBe('peones')
  })

  it('vacío o ausente da vacío, nunca «undefined»', () => {
    expect(ocupacionLegible('')).toBe('')
    expect(ocupacionLegible(undefined)).toBe('')
    expect(ocupacionLegible(null)).toBe('')
  })
})

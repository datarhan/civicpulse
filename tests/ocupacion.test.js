import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ocupacionLegible } from '../src/lib/ocupacion'

// Las seis que traía el snapshot el 2026-12-10, copiadas tal cual: el contrato
// no depende de que la próxima actualización traiga ocupaciones.
const DE_LA_FUENTE = [
  'MONTADORES DE CARPINTERÍA METÁLICA, ALUMINIO Y P.V.C',
  'MONTADORES DE MUEBLES DE MADERA O SIMILARES',
  'CONDUCTORES DE CAMIÓN, EN GENERAL',
  'OPERADORES DE PLANTA DE PROSPECCIONES Y SONDEOS',
  'AUXILIARES DE ENFERMERÍA DE GERIATRÍA',
  'OPERADORES TORNEROS-FRESADORES (FABRICACIÓN)',
]

// Y las de hoy, del snapshot servido. Puede no traer ninguna, o traer alguna
// ya en minúsculas (la función la deja como está): la prueba no se pone roja
// por eso, sólo por una que cambie algo más que la caja.
const { items } = JSON.parse(readFileSync('public/data/empleo.json', 'utf8'))
const DEL_SNAPSHOT = [
  ...new Set(items.flatMap((o) => (o.detail?.ocupaciones ?? []).map((x) => x.nombre))),
]

/** Sólo cambia la caja: mismas letras, mismos signos, mismo orden. */
const soloCambiaLaCaja = (n) => {
  const out = ocupacionLegible(n)
  expect(out.toLocaleUpperCase('es'), n).toBe(n.toLocaleUpperCase('es'))
  return out
}

describe('ocupacionLegible', () => {
  it('cada ocupación de la fuente sale en mayúscula de frase, y nada más cambia', () => {
    for (const n of DE_LA_FUENTE) {
      const out = soloCambiaLaCaja(n)
      expect(out.charAt(0)).toBe(n.charAt(0))
      expect(out, `«${n}» siguió en mayúsculas`).not.toBe(n)
    }
  })

  it('las del snapshot de hoy sólo cambian de caja', () => {
    for (const n of DEL_SNAPSHOT) soloCambiaLaCaja(n)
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

  it('carnés, niveles y grupos: la letra de la clase sigue en mayúscula', () => {
    expect(ocupacionLegible('CONDUCTORES CON CARNÉ C')).toBe('Conductores con carné C')
    expect(ocupacionLegible('CARNET C+E')).toBe('Carnet C+E')
    expect(ocupacionLegible('GRUPO C1')).toBe('Grupo C1')
    expect(ocupacionLegible('NIVEL B2 DE INGLÉS')).toBe('Nivel B2 de inglés')
    expect(ocupacionLegible('TÉCNICOS EN I+D')).toBe('Técnicos en I+D')
    expect(ocupacionLegible('OFICIAL DE 1ª')).toBe('Oficial de 1ª')
  })

  it('una abreviatura con punto no es sigla, y tras un punto vuelve la mayúscula', () => {
    expect(ocupacionLegible('DR. EN MEDICINA')).toBe('Dr. en medicina')
    expect(ocupacionLegible('EN GENERAL. OTROS')).toBe('En general. Otros')
    expect(ocupacionLegible('A.T.S./D.U.E.')).toBe('A.T.S./D.U.E.')
  })

  it('valenciano: la elisión es palabra y el punt volat se conserva', () => {
    expect(ocupacionLegible("TÈCNICS D'ATENCIÓ")).toBe("Tècnics d'atenció")
    expect(ocupacionLegible('AGÈNCIA DE COL·LOCACIÓ')).toBe('Agència de col·locació')
  })

  it('una vocal sola o la «Y» no son sigla', () => {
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

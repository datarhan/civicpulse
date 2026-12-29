/**
 * Ningún texto público promete que el sitio se congela por unas elecciones.
 *
 * El operador lo decidió el 29-12-2026: `frozenUntil` sigue en el código, sin
 * usar, y /aviso-legal dice que el sitio no se congela. La promesa estaba en una
 * decena de sitios y al retirarla quedó en dos (README y la copia del blog).
 *
 * Los rótulos que sólo se pintan con el interruptor puesto se quedan, y van
 * aquí uno a uno: uno nuevo que hable de elecciones se mira antes de añadirlo.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATALOGUE } from '../src/i18n.jsx'

const RAIZ = join(import.meta.dirname, '..')
const PROMESA =
  /per[ií]od[oe] electoral|LOREG art\. 50|LOREG\)|LOREG freeze|veda electoral|suspensi[oó]n electoral|electoral[- ](silence|campaign)|frozenUntil/i

/** Sin comentarios y con los espacios plegados: lo que se pinta. */
const pintado = (ruta) =>
  readFileSync(join(RAIZ, ruta), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ')
    .replace(/\s+/g, ' ')

const SOLO_CON_EL_INTERRUPTOR = [
  'cargos.enBreve.buscador.congelado',
  'ciudad.ia.veda',
  'eficiencia.ccr.responde.loreg',
]

describe('ningún texto público promete congelar el sitio por unas elecciones', () => {
  const formularios = readdirSync(join(RAIZ, '.github/ISSUE_TEMPLATE')).map(
    (f) => `.github/ISSUE_TEMPLATE/${f}`,
  )
  it('hay formularios que mirar', () => expect(formularios.length).toBeGreaterThan(6))

  it.each([
    'README.md',
    'src/pages/Metodologia.jsx',
    'src/components/metodologia/CiudadIa.jsx',
    ...formularios,
  ])('%s', (ruta) => {
    const t = pintado(ruta)
    expect(t.length).toBeGreaterThan(200)
    expect(t).not.toMatch(PROMESA)
  })

  it.each([
    'src/pages/blog/BuildingCivicPulse.jsx',
    'docs/blog/2026-building-a-town-watchdog-solo-with-ai.md',
  ])('%s sólo lo nombra en su corrección', (ruta) => {
    const t = pintado(ruta)
    const i = t.indexOf('29 December 2026.')
    const j = t.indexOf('works the same way during elections', i)
    expect(i).toBeGreaterThan(-1)
    expect(j).toBeGreaterThan(i)
    expect(t.slice(0, i) + t.slice(j)).not.toMatch(
      /its own (legally-mandated )?freeze|goes read-only|electoral[- ]campaign|LOREG/i,
    )
  })

  it('/aviso-legal sólo lo nombra en el apartado que lo niega', () => {
    const t = pintado('src/pages/AvisoLegal.jsx')
    const i = t.indexOf('Esta web no se congela en periodo electoral')
    const j = t.indexOf('</Card>', i)
    expect(i).toBeGreaterThan(-1)
    expect(t.slice(0, i) + t.slice(j)).not.toMatch(PROMESA)
  })

  it('el aviso de /promesas tampoco', () => {
    const { legalNotice } = JSON.parse(
      readFileSync(join(RAIZ, 'public/data/promises.json'), 'utf8'),
    )
    expect(legalNotice.length).toBeGreaterThan(80)
    expect(legalNotice).not.toMatch(PROMESA)
  })

  it('en los dos idiomas, sólo los rótulos que piden el interruptor', () => {
    for (const [idioma, textos] of Object.entries(CATALOGUE)) {
      const claves = Object.keys(textos).filter((k) => PROMESA.test(String(textos[k])))
      expect(claves.sort(), idioma).toEqual(SOLO_CON_EL_INTERRUPTOR)
    }
  })
})

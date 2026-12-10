import { describe, expect, it } from 'vitest'
import { CATALOGUE } from '../src/i18n'
import { fraseVeredictos, pressLabSummary } from '../src/lib/press-lab'
import { frases, palabras } from './e2e/_frases'

/**
 * La entradilla de /laboratorio/prensa cabe en una lectura en TODOS sus estados.
 *
 * La entradilla lleva dentro `fraseVeredictos`, que cambia con el dato: la e2e
 * (`tests/e2e/laboratorio-frases.spec.ts`) sólo mide el estado de la noche en que
 * corre. Aquí se mide cada rama, en los dos idiomas, con la misma regla de partir
 * frases. Al revisarlo, la rama «alguna resuelta y alguna parcial» tenía 39
 * palabras: la habría puesto roja la primera noche que se resolviera una.
 */
const MAXIMO = 35
const tDe = (idioma) => (clave) => CATALOGUE[idioma][clave] ?? CATALOGUE.es[clave]

const fila = (verdict) => ({
  claim: { articleId: 'a1', articleDate: new Date().toISOString() },
  verification: { verdict },
})
const resumen = (veredictos) => pressLabSummary({ press: [], verified: veredictos.map(fila) })
const varias = (n, v) => Array.from({ length: n }, () => v)

// Una muestra por rama de `fraseVeredictos`, con cifras de varias cifras.
const ESTADOS = {
  sinAfirmaciones: [],
  parcialSinResueltas: [...varias(120, 'sin-datos'), ...varias(12, 'parcial')],
  parcialConResueltas: [
    ...varias(100, 'sin-datos'),
    ...varias(11, 'verificado'),
    ...varias(12, 'parcial'),
  ],
  ninguna: varias(64, 'sin-datos'),
  todas: varias(10, 'verificado'),
  mitad: [...varias(5, 'verificado'), ...varias(5, 'sin-datos')],
  mayoriaSin: [...varias(2, 'contradicho'), ...varias(30, 'sin-datos')],
  mayoriaCon: [...varias(30, 'verificado'), ...varias(2, 'sin-datos')],
}

describe('la entradilla de /laboratorio/prensa: ninguna frase de más de 35 palabras', () => {
  for (const idioma of ['es', 'ca']) {
    const t = tDe(idioma)
    for (const [estado, filas] of Object.entries(ESTADOS)) {
      it(`${idioma} · ${estado}`, () => {
        const veredictos = fraseVeredictos(resumen(filas), t)
        const texto = t('laboratorio.prensa.intro')
          .replace('{veredictos}', veredictos)
          .replace('{trust}', 'Trust Project')
          .replace('{bellingcat}', 'Bellingcat')
        expect(texto).not.toMatch(/\{\w+\}/)
        const largas = frases(texto).filter((f) => palabras(f) > MAXIMO)
        expect(largas.map((f) => `${palabras(f)}: ${f}`)).toEqual([])
      })
    }
  }

  it('mide algo: cada muestra cae en su rama, y son ocho ramas distintas', () => {
    const t = tDe('es')
    const salidas = Object.entries(ESTADOS).map(([estado, filas]) => {
      const frase = fraseVeredictos(resumen(filas), t)
      if (!estado.startsWith('parcial')) {
        expect(frase).toBe(t(`laboratorio.prensa.veredictos.${estado}`))
      }
      return frase
    })
    expect(new Set(salidas).size).toBe(Object.keys(ESTADOS).length)
    expect(salidas[1]).toContain('12')
    expect(salidas[2]).toContain('11')
  })
})

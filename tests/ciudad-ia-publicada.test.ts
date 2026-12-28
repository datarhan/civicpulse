import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compara, DESCARGA, RESUMEN } from '../scripts/lib/ciudad-ia'

/**
 * Los dos ficheros publicados, rehechos en la CI. No están en la lista de curados: si alguien
 * cambia una cifra a mano, esto es lo que lo dice.
 */
describe('la ciudad con IA publicada', () => {
  const lee = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
  const doc = lee('public/data/officials.json')

  it('están los dos ficheros, y cada cifra sale de la descarga', () => {
    expect([RESUMEN, DESCARGA].map(existsSync)).toEqual([true, true])
    expect(compara(lee(RESUMEN), lee(DESCARGA), doc)).toEqual([])
  }, 60_000)

  it('una cifra cambiada a mano no pasa', () => {
    const c = lee(RESUMEN)
    c.modelos[0].ejercicios[3].servicios.cultura.central += 100
    expect(compara(c, lee(DESCARGA), doc).join()).toMatch(/cultura\/central/)
  }, 60_000)

  it('no llevan rutas, correos ni la consigna', () => {
    for (const f of [RESUMEN, DESCARGA]) {
      const t = readFileSync(f, 'utf8')
      expect(t.length).toBeGreaterThan(10_000)
      expect(t).not.toMatch(/\/(Users|private|tmp)\/|@|Reparte el dinero/)
    }
  })
})

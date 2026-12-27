/** Los ficheros servidos de la ciudad gemela, no el código que los escribe. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TIPOS, descodifica } from '../src/ciudad/formato'
import { SERVICIOS } from '../src/scraper/servicios-municipales'

const DIR = 'public/data/ciudad'
const lee = (f: string) => readFileSync(`${DIR}/${f}`)
const manifiesto = JSON.parse(lee('ciudad.json').toString())
const registros = (t: (typeof TIPOS)[number]) => {
  const b = lee(`${t}.bin`)
  return descodifica(t, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const edificios = registros('edificios') as import('../src/ciudad/formato').Edificio[]

describe('los ficheros de la ciudad', () => {
  it('cada uno es el que dice el manifiesto', () => {
    expect(Object.keys(manifiesto.ficheros).sort()).toEqual([...TIPOS, 'lugares'].sort())
    for (const [nombre, f] of Object.entries<Record<string, unknown>>(manifiesto.ficheros)) {
      const b = lee(nombre === 'lugares' ? 'lugares.json' : `${nombre}.bin`)
      expect(b.length, nombre).toBe(f.bytes)
      expect(createHash('sha256').update(b).digest('hex'), nombre).toBe(f.sha256)
      const n =
        nombre === 'lugares'
          ? JSON.parse(b.toString()).lugares.length
          : registros(nombre as 'suelo').length
      expect(n, nombre).toBe(f.registros)
      expect(n, nombre).toBeGreaterThan(0)
      expect(f.consultado, nombre).toMatch(/^20\d\d-\d\d-\d\d$/)
    }
  })

  it('el Ayuntamiento se enlaza a su portada, no a la página de una concejalía', () => {
    const l = manifiesto.lugares.find((x: { nombre: string }) => x.nombre === 'Ayuntamiento')
    expect(l.url).toBe('https://www.ribarroja.es/es/')
  })

  it('caben en el presupuesto, todos juntos', () => {
    const total = readdirSync(DIR).reduce((s, f) => s + statSync(`${DIR}/${f}`).size, 0)
    expect(total).toBeLessThanOrEqual(600_000)
    expect(lee('relieve.bin').length).toBeLessThan(100_000)
  })

  it('hay edificios de después de 2014, y casi todos tienen año', () => {
    expect(edificios.some((e) => e.aparece > 2014)).toBe(true)
    expect(edificios.filter((e) => e.sinAnio).length / edificios.length).toBeLessThan(0.05)
  })

  it('un edificio no lleva nada que lo identifique', () => {
    const campos = 'aislado aparece contorno grupo plantas plantasMax sinAnio uso'
    expect(new Set(edificios.map((e) => Object.keys(e).sort().join(' ')))).toEqual(
      new Set([campos]),
    )
  })

  // Sólo donde está el fichero crudo, que no se comitea.
  const crudo = '.cache/ciudad/crudo/catastro/A.ES.SDGC.BU.46216.building.gml'
  it.skipIf(!existsSync(crudo))('ninguna referencia catastral del original se publica', () => {
    const refs = [...readFileSync(crudo, 'utf8').matchAll(/localId>([^<]{14})</g)].map((m) => m[1])
    expect(refs.length).toBeGreaterThan(7000)
    for (const f of readdirSync(DIR)) {
      const t = lee(f).toString('latin1')
      expect(
        refs.filter((r) => t.includes(r)),
        f,
      ).toEqual([])
    }
  })

  it('cada lugar es de uno de los servicios, y está en algún sitio', () => {
    const ids = new Set<string>(SERVICIOS.map((s) => s.id))
    const { lugares, termino } = JSON.parse(lee('lugares.json').toString())
    for (const l of lugares) {
      expect(ids.has(l.servicio), l.nombre).toBe(true)
      expect(Boolean(l.punto) !== Boolean(l.contorno), l.nombre).toBe(true)
    }
    expect(termino.length).toBeGreaterThan(20)
  })
})

/** Los ficheros servidos de la ciudad gemela, no el código que los escribe. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TIPOS, descodifica } from '../src/ciudad/formato'
import { type Hito, descodificaHitos, triangulos } from '../src/ciudad/hitos'
import { dentro } from '../src/ciudad/escena/trazado'
import { SERVICIOS } from '../src/scraper/servicios-municipales'

const DIR = 'public/data/ciudad'
const lee = (f: string) => readFileSync(`${DIR}/${f}`)
const manifiesto = JSON.parse(lee('ciudad.json').toString())
const registros = (t: (typeof TIPOS)[number]) => {
  const b = lee(`${t}.bin`)
  return descodifica(t, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const edificios = registros('edificios') as import('../src/ciudad/formato').Edificio[]

const alBorde = (x: number, y: number, p: number[]) => {
  let m = Infinity
  for (let i = 0; i < p.length; i += 2) {
    const [a, b, c, d] = [p[i], p[i + 1], p[(i + 2) % p.length], p[(i + 3) % p.length]]
    const l = (c - a) ** 2 + (d - b) ** 2 || 1
    const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l))
    m = Math.min(m, Math.hypot(x - a - t * (c - a), y - b - t * (d - b)))
  }
  return m
}
let leidos: ReturnType<typeof descodificaHitos>
const hitos = () => (leidos ??= descodificaHitos(new Uint8Array(lee('hitos.bin')).buffer))

describe('los ficheros de la ciudad', () => {
  it('cada uno es el que dice el manifiesto', () => {
    expect(Object.keys(manifiesto.ficheros).sort()).toEqual([...TIPOS, 'lugares', 'hitos'].sort())
    for (const [nombre, f] of Object.entries<Record<string, unknown>>(manifiesto.ficheros)) {
      const b = lee(nombre === 'lugares' ? 'lugares.json' : `${nombre}.bin`)
      expect(b.length, nombre).toBe(f.bytes)
      expect(createHash('sha256').update(b).digest('hex'), nombre).toBe(f.sha256)
      const n =
        nombre === 'lugares'
          ? JSON.parse(b.toString()).lugares.length
          : nombre === 'hitos'
            ? hitos().hitos.length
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

describe('los monumentos', () => {
  const SUELO = [
    "Església de l'Assumpció",
    'Castell de Riba-roja',
    'Ayuntamiento',
    'Antiga Estació',
  ]
  const uno = (nombre: string) => hitos().hitos.find((h) => h.nombre === nombre)!
  /** Los puntos de un monumento en los ejes de la ciudad: este, norte y altura. */
  const puntos = (h: Hito, colores?: string[]) => {
    const { paleta, piezas } = hitos()
    const vale = (c: number) => !colores || colores.includes(paleta[c].color)
    return h.puestas.flatMap((p) => {
      const { vertices: v, caras } = piezas[p.pieza]
      const usados = new Set(caras.filter((c) => vale(c.color)).flatMap((c) => c.v))
      const g = (p.giro / 128) * Math.PI
      return [...usados].map((i) => {
        const [a, b] = [v[3 * i], v[3 * i + 1]]
        const x = (a * Math.cos(g) - b * Math.sin(g) + p.x) / 100
        const y = (a * Math.sin(g) + b * Math.cos(g) + p.y) / 100
        const [c, s] = [Math.cos(h.giro), Math.sin(h.giro)]
        return [h.x + x * c - y * s, h.y + x * s + y * c, (v[3 * i + 2] + p.z) / 100]
      })
    })
  }
  const media = (p: number[][], k: number) => p.reduce((s, q) => s + q[k], 0) / p.length
  const centro = (e: (typeof edificios)[number]) => {
    const p = Array.from(e.contorno)
    const de = (k: number) => p.filter((_, i) => i % 2 === k)
    return [0, 1].map((k) => de(k).reduce((s, v) => s + v, 0) / (p.length / 2)) as [number, number]
  }
  const ocultos = (h: Hito) =>
    edificios.filter((e) => h.oculta.some((o) => dentro(...centro(e), o.flat())))

  it('son estos ocho', () =>
    expect(hitos().hitos.map((h) => h.nombre)).toEqual([
      "Església de l'Assumpció",
      'Castell de Riba-roja',
      'Ayuntamiento',
      'Pont Vell',
      'Pont Nou',
      'Antiga Estació',
      'Metro Riba-roja de Túria',
      'Metro Masia de Traver',
    ]))

  it('no pesan más de lo que se dibuja sin esfuerzo en un teléfono', () => {
    const h = hitos()
    expect(lee('hitos.bin').length).toBeLessThanOrEqual(60_000)
    expect(triangulos(h)).toBeLessThanOrEqual(40_000)
    h.hitos.forEach((x, i) => expect(triangulos(h, i), x.nombre).toBeLessThanOrEqual(9_000))
  })

  it('cada uno quita lo que sustituye, y ninguna casa', () => {
    for (const h of hitos().hitos) {
      const fuera = ocultos(h)
      expect(fuera.length > 0, h.nombre).toBe(SUELO.includes(h.nombre))
      expect(new Set(fuera.map((e) => e.grupo)).size, h.nombre).toBeLessThanOrEqual(1)
      expect(
        fuera.some((e) => e.uso === 'residencial'),
        h.nombre,
      ).toBe(false)
    }
  })

  it('no se salen de lo que sustituyen ni entran en las casas de al lado', () => {
    // Lo que el Catastro deja sin construir en su contorno: los patios del castillo, y el
    // hueco de la torre del Ayuntamiento entre sus dos piezas y la casa vecina.
    const HUECO: Record<string, number> = { 'Castell de Riba-roja': 8, Ayuntamiento: 5.5 }
    for (const nombre of SUELO) {
      const h = uno(nombre)
      const suyos = ocultos(h)
      const planta = suyos.map((e) => Array.from(e.contorno))
      // La marquesina de la estación no está en el Catastro.
      const p = puntos(h).filter(([, y]) => nombre !== 'Antiga Estació' || y > 3305)
      const lejos = (x: number, y: number) =>
        Math.min(...planta.map((q) => (dentro(x, y, q) ? 0 : alBorde(x, y, q))))
      expect(p.length, nombre).toBeGreaterThan(50)
      expect(Math.max(...p.map(([x, y]) => lejos(x, y))), nombre).toBeLessThan(HUECO[nombre] ?? 2.5)
      const cerca = edificios.filter(
        (e) => !suyos.includes(e) && Math.hypot(e.contorno[0] - h.x, e.contorno[1] - h.y) < 120,
      )
      expect(cerca.length, nombre).toBeGreaterThan(5)
      for (const e of cerca) {
        const q = Array.from(e.contorno)
        const hondo = p.map(([x, y]) => (dentro(x, y, q) ? alBorde(x, y, q) : 0))
        expect(Math.max(...hondo), `${nombre} en ${e.grupo}`).toBeLessThan(1.5)
      }
    }
  })

  it('la iglesia mira a la plaza: las torres, al este de la cúpula', () => {
    const h = uno("Església de l'Assumpció")
    const cupula = puntos(h, ['#35406f'])
    const torres = puntos(h).filter((p) => p[2] > 24.8 && Math.abs(p[0] - media(cupula, 0)) > 9)
    expect(cupula.length).toBeGreaterThan(50)
    expect(torres.length).toBeGreaterThan(50)
    expect(Math.min(...torres.map((p) => p[0]))).toBeGreaterThan(media(cupula, 0) + 10)
  })

  it('el Ayuntamiento mira a la plaza, al oeste, con la torre al norte', () => {
    const h = uno('Ayuntamiento')
    const banderas = puntos(h, ['#26489b', '#f2c230'])
    expect(media(banderas, 0)).toBeLessThan(h.x)
    const torre = puntos(h).filter((p) => p[2] > 13)
    expect(media(torre, 1)).toBeGreaterThan(h.y + 2)
    // El anexo del este no tiene fotografías: sigue siendo del Catastro.
    const fuera = ocultos(h)
    const suyos = edificios.filter((e) => e.grupo === fuera[0].grupo)
    expect(suyos.length).toBeGreaterThan(fuera.length)
  })

  it('el Pont Vell mide lo que en la ortofoto', () => {
    // El pretil: las rampas de los extremos no son del puente.
    const p = puntos(uno('Pont Vell'), ['#d9bd88'])
    const largo = Math.max(...p.map((a) => Math.hypot(a[0] - p[0][0], a[1] - p[0][1])))
    expect(largo).toBeGreaterThan(60)
    expect(largo).toBeLessThan(75)
  })

  it('el manifiesto dice de quién son las fotografías que se miraron, y de cuándo', () => {
    const { fotografias, licencia } = manifiesto.ficheros.hitos
    expect(licencia).toBe('propia')
    expect(fotografias.length).toBeGreaterThan(4)
    for (const f of fotografias) {
      expect(f.autor.length).toBeGreaterThan(3)
      expect(f.licencia).toMatch(/^CC(0| BY-SA [234]\.[05])$/)
      expect(f.desde <= f.hasta && f.desde > 2000 && f.hasta <= 2026, f.autor).toBe(true)
    }
  })
})

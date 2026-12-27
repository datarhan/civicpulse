import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { EjecucionProgramasPublicada } from '../src/scraper/ejecucion-programas'
import {
  aplica,
  conPaso,
  cuadra,
  ejerciciosDe,
  LIMITES,
  trayectoria,
  turno,
  type Ejercicio,
  type Reparto,
  type Turno,
} from '../src/scraper/reparto'
import { SERVICIOS, type ServicioId } from '../src/scraper/servicios-municipales'

const PUBLICADO: EjecucionProgramasPublicada = JSON.parse(
  readFileSync('public/data/ejecucion-programas.json', 'utf8'),
)
const EJS = ejerciciosDe(PUBLICADO)
const suma = (r: Reparto) => Object.values(r).reduce((a, b) => a + b, 0)
const ids = (r: Reparto) => Object.keys(r) as ServicioId[]
const euros = (t: Turno, r: Reparto) => {
  // Lo que contestaría un modelo que suma bien: euros enteros dentro de los límites.
  const e = Object.fromEntries(
    ids(r).map((s) => [
      s,
      Math.min(
        Math.floor(t.maximo[s]! / 100),
        Math.max(Math.ceil(t.minimo[s]! / 100), Math.round(r[s]! / 100)),
      ),
    ]),
  ) as Reparto
  return e
}

/** Un generador propio de la prueba: no el del motor. */
const dado = (semilla: number) => {
  let x = semilla
  return () => ((x = (x * 48271) % 2147483647) - 1) / 2147483646
}

describe('los ejercicios que se reparten', () => {
  it('son los doce, seguidos, y después de 2014 sólo entra transporte, en 2016', () => {
    expect(EJS.map((e) => e.anio)).toEqual([
      2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
    ])
    const vistos = new Set(ids(EJS[0].reparto))
    const entran: string[] = []
    for (const e of EJS.slice(1))
      for (const s of ids(e.reparto))
        if (!vistos.has(s)) {
          vistos.add(s)
          entran.push(`${s} ${e.anio}`)
        }
    expect(entran).toEqual(['transporte 2016'])
    for (const e of EJS) expect(suma(e.reparto)).toBe(e.bolsa)
  })

  it('no se salta un ejercicio que falta', () => {
    const roto = { ...PUBLICADO, ejercicios: PUBLICADO.ejercicios.filter((e) => e.anio !== 2020) }
    expect(() => ejerciciosDe(roto)).toThrow(/2020/)
  })
})

describe('el turno de un ejercicio', () => {
  it('parte de lo que el propio reparto dejó, no de lo que hizo el Ayuntamiento', () => {
    const t = turno(EJS[1], EJS[0].reparto, EJS[0].reparto)
    const cuota = EJS[0].reparto.deporte! / EJS[0].bolsa
    expect(t.base.deporte! / t.repartible).toBeCloseTo(cuota, 6)
    expect(suma(t.base)).toBe(t.repartible)
    expect(t.maximo.deporte).toBe(t.base.deporte! + Math.floor(t.base.deporte! * 0.15))
  })

  it('un servicio pequeño puede crecer medio punto de la bolsa, y ninguno baja de cero', () => {
    const e: Ejercicio = { anio: 2015, poblacion: 1, bolsa: 1_000_000_00, reparto: {} }
    const r: Reparto = { fiestas: 100_00, gobierno: 999_900_00 }
    const t = turno({ ...e, reparto: r }, r, r)
    expect(t.maximo.fiestas).toBe(100_00 + 5_000_00)
    expect(t.minimo.fiestas).toBe(0)
  })

  it('lo que entra ese año no se reparte, y al siguiente sí', () => {
    const t = turno(EJS[2], EJS[1].reparto, EJS[1].reparto)
    expect(t.entra).toEqual({ transporte: EJS[2].reparto.transporte })
    expect(t.repartible).toBe(EJS[2].bolsa - EJS[2].reparto.transporte!)
    expect(t.base.transporte).toBeUndefined()
    const pasos = trayectoria(EJS, (x) => x.base)
    expect(pasos[1].reparto.transporte).toBe(EJS[2].reparto.transporte)
    expect(pasos[2].inercia.transporte).toBeGreaterThan(0)
  })
})

describe('la base siempre es válida', () => {
  // Con el suelo contado sobre la cuota de 2014, un servicio que estaba en su suelo
  // en 2016 quedaba por debajo en 2017 sin que nadie lo moviera.
  it('también si se hunden cada año todos los servicios con partes obligatorias', () => {
    const obligatorios = new Set(SERVICIOS.filter((s) => s.obligatorio).map((s) => s.id))
    let turnos = 0
    let enSuelo = 0
    trayectoria(EJS, (t) => {
      turnos++
      for (const s of ids(t.base)) {
        expect(t.base[s], `${t.anio} ${s}`).toBeGreaterThanOrEqual(t.minimo[s]!)
        expect(t.base[s], `${t.anio} ${s}`).toBeLessThanOrEqual(t.maximo[s]!)
      }
      const quiere: Reparto = {}
      for (const s of ids(t.base)) quiere[s] = obligatorios.has(s) ? t.minimo[s] : t.maximo[s]
      const r = cuadra(quiere, t)
      for (const s of obligatorios) {
        if (!r[s]) continue
        const suelo = 0.7 * t.inercia[s]!
        expect(r[s], `${t.anio} ${s}`).toBeGreaterThan(suelo - 100)
        if (r[s]! < suelo + 100) enSuelo++
      }
      return r
    })
    expect(turnos).toBe(11)
    expect(enSuelo).toBeGreaterThan(5)
  })

  it.each([
    ['paso normal', 1],
    ['medio paso', 0.5],
    ['doble paso', 2],
  ])('con %s, 2.000 trayectorias al azar cumplen las reglas', (_n, f) => {
    const l = conPaso(f)
    expect(l.suelo).toBe(LIMITES.suelo)
    const d = dado(7 + f * 10)
    let decisiones = 0
    let malas = 0
    for (let n = 0; n < 2000; n++) {
      const pasos = trayectoria(
        EJS,
        (t) => {
          const q: Reparto = {}
          for (const s of ids(t.base))
            q[s] = Math.round(t.minimo[s]! + d() * (t.maximo[s]! - t.minimo[s]!))
          const r = cuadra(q, t)
          decisiones++
          if (suma(r) !== t.repartible || ids(r).length !== ids(t.base).length) malas++
          for (const s of ids(t.base))
            if (
              !Number.isInteger(r[s]) ||
              r[s]! < t.minimo[s]! ||
              r[s]! > t.maximo[s]! ||
              r[s]! < 0
            )
              malas++
          return r
        },
        l,
      )
      for (const [i, p] of pasos.entries()) if (suma(p.reparto) !== EJS[i + 1].bolsa) malas++
    }
    expect(decisiones).toBe(22_000)
    expect(malas).toBe(0)
  })
})

describe('lo que se acepta', () => {
  const t = turno(EJS[1], EJS[0].reparto, EJS[0].reparto)
  const bien = euros(t, t.base)

  it('un reparto que suma bien, y dice qué límites tocó', () => {
    const arriba = { ...bien, deporte: Math.floor(t.maximo.deporte! / 100) }
    const resta = arriba.deporte! - bien.deporte!
    arriba.gobierno = bien.gobierno! - resta
    const r = aplica(arriba, t)
    if ('errores' in r) throw new Error(r.errores.join())
    expect(suma(r.reparto)).toBe(t.bolsa)
    expect(r.topes).toEqual({ deporte: 'paso-arriba' })
  })

  it('absorbe un descuadre de hasta el 0,1 % y lo anota; más no', () => {
    const pide = (parte: number) => {
      const falta = Math.round((t.bolsa / 100) * parte)
      return aplica({ ...bien, gobierno: bien.gobierno! - falta }, t)
    }
    const poco = pide(0.0009)
    if ('errores' in poco) throw new Error(poco.errores.join())
    expect(suma(poco.reparto)).toBe(t.bolsa)
    expect(poco.redondeo / t.bolsa).toBeCloseTo(0.0009, 5)
    const mucho = pide(0.0011)
    if (!('errores' in mucho)) throw new Error('debía rechazarlo')
    expect(mucho.errores.join()).toMatch(/faltan 7[.\d]* €/)
  })

  it('dice todo lo que está mal de una vez, con el servicio y sus límites', () => {
    const { fiestas: _f, ...sinFiestas } = bien
    const r = aplica(
      { ...sinFiestas, deporte: 10_000_000, cultura: 1.5, transporte: 5, playa: 3 } as Reparto,
      t,
    )
    if (!('errores' in r)) throw new Error('debía rechazarlo')
    const todo = r.errores.join('\n')
    expect(todo).toMatch(/fiestas: falta/)
    expect(todo).toMatch(/deporte: 10\.000\.000 €.*entre [\d.]+ € y [\d.]+ €/)
    expect(todo).toMatch(/cultura: .*euros enteros/)
    expect(todo).toMatch(/transporte: .*no se reparte/)
    expect(todo).toMatch(/playa: .*no se reparte/)
  })

  it('no rechaza por menos de un euro a un servicio que ya está en su límite', () => {
    const enSuelo: Turno = { ...t, minimo: { ...t.minimo, cultura: t.base.cultura! - 1 } }
    const pide = { ...bien, cultura: Math.floor(t.base.cultura! / 100) }
    pide.gobierno = bien.gobierno! + bien.cultura! - pide.cultura!
    const r = aplica(pide, enSuelo)
    if ('errores' in r) throw new Error(r.errores.join())
    expect(r.reparto.cultura).toBeGreaterThanOrEqual(enSuelo.minimo.cultura!)
  })

  it('un máximo es siempre alcanzable: los demás pueden ceder lo que falta', () => {
    // Gobierno al máximo cada año: desde 2018 los demás no tenían de dónde.
    let ajustados = 0
    trayectoria(EJS, (x) => {
      for (const s of ids(x.base)) {
        const otros = ids(x.base).filter((o) => o !== s)
        const caben = (l: Reparto) => x.repartible - otros.reduce((a, o) => a + l[o]!, 0)
        expect(x.maximo[s], `${x.anio} ${s}`).toBeLessThanOrEqual(caben(x.minimo))
        expect(x.minimo[s], `${x.anio} ${s}`).toBeGreaterThanOrEqual(caben(x.maximo))
      }
      if (x.maximo.gobierno! < x.base.gobierno! + Math.floor(x.base.gobierno! * 0.15)) ajustados++
      const quiere: Reparto = {}
      for (const s of ids(x.base)) quiere[s] = s === 'gobierno' ? x.maximo[s] : x.minimo[s]
      const r = cuadra(quiere, x)
      expect(r.gobierno).toBe(x.maximo.gobierno)
      return r
    })
    expect(ajustados).toBeGreaterThan(3)
  })

  it('en el año en que entra un servicio, sale con su importe y cuenta en la bolsa', () => {
    const x = turno(EJS[2], EJS[1].reparto, EJS[1].reparto)
    const r = aplica(euros(x, x.base), x)
    if ('errores' in r) throw new Error(r.errores.join())
    expect(r.reparto.transporte).toBe(EJS[2].reparto.transporte)
    expect(suma(r.reparto)).toBe(EJS[2].bolsa)
    // El medio punto es de toda la bolsa, también lo que entra.
    expect(x.maximo.parques! - x.base.parques!).toBe(Math.floor(EJS[2].bolsa * 0.005))
  })

  it('distingue el suelo de lo que se puede bajar en un año', () => {
    const vistos = new Set<string>()
    for (const p of trayectoria(EJS, (x) => {
      const q: Reparto = {}
      for (const s of ids(x.base)) q[s] = s === 'gobierno' ? x.maximo[s] : x.minimo[s]
      return cuadra(q, x)
    }))
      for (const [s, tope] of Object.entries(p.topes)) vistos.add(`${s} ${tope}`)
    expect(vistos).toContain('deporte suelo')
    expect(vistos).toContain('fiestas paso-abajo')
    expect(vistos).not.toContain('fiestas suelo')
  })

  it('un céntimo suelto va al primero de la lista de servicios', () => {
    const r: Reparto = { deporte: 50, fiestas: 50 }
    const x = turno({ anio: 2015, poblacion: 1, bolsa: 101, reparto: r }, r, r)
    const primero = SERVICIOS.find((s) => s.id === 'deporte' || s.id === 'fiestas')!.id
    expect(x.base[primero]).toBe(51)
  })

  it('no inventa una suma imposible', () => {
    expect(() => cuadra({}, { ...t, repartible: t.repartible * 2 })).toThrow(/no cabe/)
  })
})

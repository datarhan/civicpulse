import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  conPaso,
  cuadra,
  LIMITES,
  trayectoria,
  type Ejercicio,
  type Turno,
} from '../src/scraper/reparto'
import { alcance, dado, type Corrida, type Desvio } from '../src/scraper/reparto-comparado'
import {
  huellaDeCuentas,
  corridaDe,
  type Cabecera,
  type Linea,
} from '../src/scraper/reparto-registro'
import {
  central,
  corridaPublica,
  hojaDe,
  pasadaPublica,
  ponFrases,
  repasaPublica,
  resume,
  type CiudadIA,
  type PasadaPublica,
} from '../src/scraper/reparto-publica'
import { SERVICIOS, type ServicioId } from '../src/scraper/servicios-municipales'

const EJS = JSON.parse(
  readFileSync('tests/fixtures/reparto-cuentas_2026-12-27.json', 'utf8'),
) as Ejercicio[]
const suma = (r: object) => Object.values(r).reduce((a: number, b: number) => a + b, 0)

/** Pasadas inventadas: empujan servicios sociales arriba y gobierno abajo, con ruido. */
const decide = (semilla: number, empuje = 1) => {
  const d = dado(semilla)
  return (t: Turno) => {
    const q = { ...t.base }
    for (const { id } of SERVICIOS)
      if (q[id] !== undefined)
        q[id] = Math.round(q[id]! + (d() - 0.5) * 0.2 * (t.maximo[id]! - t.minimo[id]!))
    q.sociales = Math.round(t.base.sociales! + empuje * (t.maximo.sociales! - t.base.sociales!))
    q.gobierno = Math.round(t.base.gobierno! - empuje * (t.base.gobierno! - t.minimo.gobierno!))
    return cuadra(q, t)
  }
}
const falsa = (i: number, tanda = 'principal', l = LIMITES): PasadaPublica => ({
  id: `claude-${tanda}-${'abc'[i % 3]}-${100 + i}`,
  modelo: 'claude-sonnet-5-6',
  tanda,
  redaccion: 'abc'[i % 3] as 'a',
  semilla: 100 + i,
  limites: l,
  consigna: 'c'.repeat(64),
  huella: 'h'.repeat(64),
  ejercicios: trayectoria(EJS, decide(i, 0.9), l).map((p) => ({
    anio: p.anio,
    valida: true,
    intentos: 1,
    centimos: p.reparto,
    motivos: { sociales: 'atender-necesidad' },
  })),
})
const principal = Array.from({ length: 24 }, (_, i) => falsa(i))
const publicas = {
  version: 1 as const,
  cuentas: EJS,
  pasadas: [
    ...principal,
    ...Array.from({ length: 8 }, (_, i) => falsa(i, 'medio-paso', conPaso(0.5))),
  ],
}
const ficha = {
  modelo: 'claude-sonnet-5-6',
  programa: '2.1',
  desde: '2026-12-27',
  hasta: '2026-12-27',
}
const extra = {
  pares: [],
  parte: { 2015: 0.3 },
  fichas: [ficha],
  generadoEl: '2026-12-27T00:00:00Z',
}

describe('hasta dónde puede llegar un servicio', () => {
  it('es la columna del diseño', () => {
    const a = alcance(EJS)
    const puntos = (id: ServicioId) => [a[id].bajo, a[id].alto].map((x) => +(x * 100).toFixed(1))
    expect(puntos('residuos-limpieza')).toEqual([-5, 24.4])
    expect(puntos('sociales')).toEqual([-3.9, 20.6])
    expect(puntos('transporte')).toEqual([-1.5, 2.5])
    expect(puntos('gobierno')).toEqual([-18.4, 23.5])
  })
})

describe('la pasada que se enseña', () => {
  const con = (semilla: number, deporte: number, sinPropuesta = 0) => ({
    id: `p${semilla}`,
    semilla,
    corrida: {
      desvio: Object.fromEntries(
        SERVICIOS.map((s) => [s.id, s.id === 'deporte' ? deporte : 0]),
      ) as Desvio,
      sinPropuesta,
    } as Corrida,
  })
  it('es la más cercana a las medianas', () => {
    expect(central([con(1, 0), con(2, 0.5), con(3, 0.6)])).toBe('p2')
  })
  it('no es una con un ejercicio fallido, si hay otra', () => {
    expect(central([con(1, 0), con(2, 0.5, 1), con(3, 0.6)])).toBe('p3')
    expect(central([con(1, 0, 1), con(2, 0.5, 1), con(3, 0.6, 2)])).toBe('p2')
  })
  it('en un empate, la de semilla menor, vengan en el orden que vengan', () => {
    expect(central([con(9, 0.2), con(4, 0.2)])).toBe('p4')
  })
})

describe('lo que sale de una pasada guardada', () => {
  const cabecera: Cabecera = {
    tipo: 'cabecera',
    id: 'claude-piloto-a-1',
    gobernante: 'claude',
    ficha: { modelo: 'claude-sonnet-5-6', programa: '2.1', contexto: '/Users/alguien secreto' },
    tanda: 'piloto',
    variante: 'principal',
    limites: LIMITES,
    redaccion: 'a',
    semilla: 1,
    orden: SERVICIOS.map((s) => s.id),
    cuentas: huellaDeCuentas(EJS),
    consigna: 'v',
    empezada: '2026-12-27T00:00:00Z',
  }
  const lineas = [
    cabecera,
    ...trayectoria(EJS, decide(3)).map((p) => ({
      tipo: 'decision' as const,
      anio: p.anio,
      consigna: 'x',
      intentos: [{ crudo: 'CRUDO', errores: [], modelo: 'claude-sonnet-5-6', ms: 5 }],
      valida: true,
      redondeo: 0,
      reparto: p.reparto,
      topes: p.topes,
      motivos: { sociales: 'prevenir' as const },
      frases: { sociales: { texto: 'UNA FRASE', reparos: [] } },
    })),
  ] as Linea[]
  it('no lleva respuestas, frases ni nada de este ordenador', () => {
    const texto = JSON.stringify(pasadaPublica(lineas, 'h'))
    for (const x of ['CRUDO', 'FRASE', 'secreto', 'Users', 'contexto', 'empezada'])
      expect(texto).not.toContain(x)
  })
  it('se compara igual que la guardada', () => {
    for (const hasta of [Infinity, 2020]) {
      const p = corridaPublica(pasadaPublica(lineas, 'h'), EJS, hasta)
      expect(p.desvio).toEqual(corridaDe(lineas, EJS, hasta).desvio)
    }
  })
  it('una a medias no se publica', () => {
    expect(() => pasadaPublica(lineas.slice(0, -1), 'h')).toThrow(/ejercicios/)
  })
})

describe('repasar una pasada publicada', () => {
  const toca = (f: (p: PasadaPublica) => void) => {
    const p = structuredClone(principal[0])
    f(p)
    return repasaPublica(p, EJS).join(' | ')
  }
  it('una buena no tiene problemas', () => expect(repasaPublica(principal[0], EJS)).toEqual([]))
  it('ve un céntimo de más', () => {
    expect(toca((p) => p.ejercicios[2].centimos.fiestas!++)).toMatch(/2017.*suma/)
  })
  it('ve un importe fuera de sus límites aunque la suma cuadre', () => {
    expect(
      toca((p) => {
        p.ejercicios[0].centimos.gobierno! -= 90_000_000
        p.ejercicios[0].centimos.sociales! += 90_000_000
      }),
    ).toMatch(/2015.*límites/)
  })
  it('ve un ejercicio que falta y un servicio que no tocaba', () => {
    expect(toca((p) => p.ejercicios.splice(4, 1))).toMatch(/2019 y viene 2020/)
    expect(toca((p) => (p.ejercicios[0].centimos.transporte = 1))).toMatch(/2015.*transporte/)
  })
  it('un ejercicio sin propuesta se queda en su punto de partida, y sin motivos', () => {
    expect(toca((p) => (p.ejercicios[1].valida = false))).toMatch(/2016/)
  })
  it('lo que entra nuevo lleva el importe del Ayuntamiento', () => {
    expect(
      toca((p) => {
        p.ejercicios[1].centimos.transporte!--
        p.ejercicios[1].centimos.sociales!++
      }),
    ).toMatch(/2016.*transporte/)
  })
})

describe('el resumen que lee la página', () => {
  let r: CiudadIA
  beforeAll(() => {
    r = resume(publicas, extra)
  }, 60_000)
  it('la pasada que se enseña suma la bolsa de cada año', () => {
    const m = r.modelos[0]
    expect(m.central).toMatch(/^claude-principal/)
    for (const e of m.ejercicios) {
      const real = EJS.find((x) => x.anio === e.anio)!
      const filas = Object.values(e.servicios)
      expect(suma(filas.map((f) => f!.central)), String(e.anio)).toBe(real.bolsa)
      expect(suma(filas.map((f) => f!.real)), String(e.anio)).toBe(real.bolsa)
      expect(suma(filas.map((f) => f!.inercia)), String(e.anio)).toBe(real.bolsa)
      for (const f of filas) {
        expect(f!.bajo).toBeLessThanOrEqual(f!.central)
        expect(f!.alto).toBeGreaterThanOrEqual(f!.central)
      }
    }
  })
  it('en 2015 no hay transporte, y no es un cero', () => {
    const [e2015, e2016] = r.modelos[0].ejercicios
    expect(e2015.servicios.transporte).toBeUndefined()
    expect(e2016.servicios.transporte).toMatchObject({ entra: true })
  })
  it('da los quince veredictos, también los de 2015 a 2020, con su azar y su alcance', () => {
    const v = r.modelos[0].veredictos
    expect(Object.keys(v)).toHaveLength(15)
    expect(v.sociales.direccion).toBe('mas')
    expect(v.seguridad).toMatchObject({ direccion: 'no-se-prueba', causa: 'un-lado' })
    expect(v.sociales.hasta2020.azar).not.toEqual(v.sociales.azar)
    expect(v.sociales.alcance.alto).toBeGreaterThan(v.sociales.mediana)
  })
  it('de las pruebas da las medianas y ningún veredicto', () => {
    const [p] = r.modelos[0].pruebas
    expect(p).toMatchObject({ tanda: 'medio-paso', pasadas: 8 })
    expect(p.mediana.sociales).toBeGreaterThan(0)
    expect(JSON.stringify(p)).not.toContain('direccion')
  })
  it('se niega a resumir una pasada que no cuadra', () => {
    const mala = structuredClone(publicas)
    mala.pasadas[0].ejercicios[0].centimos.fiestas!++
    expect(() => resume(mala, extra)).toThrow(/claude-principal-a-100/)
  })
  it('las frases sólo salen con la firma de esa hoja', () => {
    const frases = [
      { anio: 2015, servicio: 'sociales' as const, texto: 'Buena.', reparos: [] },
      { anio: 2016, servicio: 'sociales' as const, texto: 'De ley.', reparos: ['ley' as const] },
      { anio: 2017, servicio: 'sociales' as const, texto: 'Mejor.', reparos: ['palabra' as const] },
      { anio: 2018, servicio: 'sociales' as const, texto: 'Fuera.', reparos: [] },
    ]
    const hoja = hojaDe(r.modelos[0].central, frases)
    const firma = {
      hoja: hoja.huella,
      firma: 'Ana P.',
      firmadoEl: '2026-12-28',
      fuera: ['2018:sociales'],
    }
    const de = (c: CiudadIA) =>
      c.modelos[0].ejercicios.map((e) => e.servicios.sociales!.frase).filter(Boolean)
    expect(de(ponFrases(r, hoja, null))).toEqual([])
    expect(ponFrases(r, hoja, null).modelos[0].frases).toBeNull()
    const puesta = ponFrases(r, hoja, firma)
    expect(de(puesta)).toEqual(['Buena.', 'De ley.'])
    expect(puesta.modelos[0].frases).toEqual({
      firma: 'Ana P.',
      firmadoEl: '2026-12-28',
      publicadas: 2,
      retenidas: 2,
    })
    const otra = hojaDe(hoja.pasada, [{ ...frases[0], texto: 'Buena!' }, ...frases.slice(1)])
    expect(otra.huella).not.toBe(hoja.huella)
    expect(de(ponFrases(r, otra, firma))).toEqual([])
    expect(() => ponFrases(r, { ...hoja, pasada: 'otra' }, firma)).toThrow(/otra/)
  })
})

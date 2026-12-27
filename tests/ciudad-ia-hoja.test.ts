import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { conFrases, firmaDe, frasesDe, hojaEscrita } from '../scripts/lib/ciudad-ia'
import { hojaDe, type CiudadIA, type Frase } from '../src/scraper/reparto-publica'
import type { Linea } from '../src/scraper/reparto-registro'

const doc = JSON.parse(readFileSync('public/data/officials.json', 'utf8'))
const F: Frase[] = [
  { anio: 2015, servicio: 'sociales', texto: 'Se amplía el apoyo.', reparos: [] },
  { anio: 2021, servicio: 'salud', texto: 'La pandemia obliga.', reparos: ['hecho', 'ley'] },
  { anio: 2022, servicio: 'deporte', texto: 'Se ahorra.', reparos: ['palabra'] },
]
const HOJA = hojaDe('claude-principal-a-101', F)
const firma = (o: object) =>
  firmaDe(HOJA, { firma: 'Ana Pérez', fuera: '', comprobadas: '', dia: '2026-12-28', ...o })

describe('la hoja que lee quien firma', () => {
  it('trae todas las frases, su clave, sus marcas y la huella', () => {
    const t = hojaEscrita(HOJA)
    for (const f of F) {
      expect(t).toContain(f.texto)
      expect(t).toContain(`${f.anio}:${f.servicio}`)
    }
    expect(t).toContain(HOJA.huella)
    expect(t).toMatch(/2021:salud.*comprobar/i)
    expect(t).toMatch(/2022:deporte.*no se publica/i)
  })
  it('cambia de huella con una letra o una marca', () => {
    const otra = (x: Partial<Frase>) => hojaDe(HOJA.pasada, [{ ...F[0], ...x }, F[1], F[2]]).huella
    expect(otra({})).toBe(HOJA.huella)
    expect(otra({ texto: 'Se amplía el apoyo' })).not.toBe(HOJA.huella)
    expect(otra({ reparos: ['cargo'] })).not.toBe(HOJA.huella)
  })
  it('marca con los cargos de hoy, no con los del día de la pasada', () => {
    const cargo = doc.officials[0].name
    const lineas = [
      { tipo: 'cabecera' },
      {
        tipo: 'decision',
        anio: 2015,
        frases: { sociales: { texto: `Lo pidió ${cargo}.`, reparos: ['ley'] } },
      },
    ] as unknown as Linea[]
    const [f] = frasesDe(lineas, doc)
    expect(f.reparos).toContain('cargo')
    expect(f.reparos).toContain('ley')
  })
})

describe('las frases que salen', () => {
  const vacia = {
    modelos: [
      {
        central: HOJA.pasada,
        frases: null,
        ejercicios: F.map((f) => ({ anio: f.anio, servicios: { [f.servicio]: { real: 1 } } })),
      },
    ],
  } as unknown as CiudadIA
  const salen = (c: CiudadIA) =>
    c.modelos[0].ejercicios.flatMap((e) => Object.values(e.servicios).map((x) => x.frase))
  it('sólo las de la firma: una puesta a mano desaparece al rehacerlas', () => {
    const tocada = structuredClone(vacia)
    tocada.modelos[0].ejercicios[0].servicios.sociales!.frase = 'Colada.'
    expect(salen(conFrases(tocada, [HOJA], null))).toEqual([undefined, undefined, undefined])
    expect(salen(conFrases(tocada, [HOJA], firma({ comprobadas: '2021:salud' })))).toEqual([
      F[0].texto,
      F[1].texto,
      undefined,
    ])
  })
})

describe('firmar la hoja', () => {
  it('guarda quién, cuándo y la huella de lo que leyó', () => {
    expect(firma({ fuera: '2015:sociales', comprobadas: '2021:salud' })).toEqual({
      hoja: HOJA.huella,
      firma: 'Ana Pérez',
      firmadoEl: '2026-12-28',
      fuera: ['2015:sociales'],
      comprobadas: ['2021:salud'],
    })
  })
  it('no acepta un hueco sin rellenar', () => {
    for (const x of ['', '<tu nombre>', '…']) expect(() => firma({ firma: x }), x).toThrow()
  })
  it('no acepta una frase que no está en la hoja', () => {
    expect(() => firma({ fuera: '2015:salud' })).toThrow(/2015:salud/)
    expect(() => firma({ comprobadas: '2021:saluz' })).toThrow(/2021:saluz/)
  })
  it('dar por comprobada una que no se puede publicar es un error, no un permiso', () => {
    expect(() => firma({ comprobadas: '2022:deporte' })).toThrow(/2022:deporte/)
  })
})

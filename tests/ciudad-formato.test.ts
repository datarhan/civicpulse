import { describe, expect, it } from 'vitest'
import {
  type Area,
  type Calle,
  type Edificio,
  REJILLA,
  TIPOS,
  codifica,
  descodifica,
} from '../src/ciudad/formato'

const punto = (...n: number[]) => Float32Array.from(n)
const casa: Edificio = {
  aparece: 2019,
  sinAnio: false,
  uso: 'residencial',
  plantas: 2,
  plantasMax: 3,
  aislado: true,
  grupo: 7,
  contorno: punto(0, 0, 10.25, 0, 10.25, -8.5),
}
const EJEMPLO: { [t: string]: Edificio[] | Calle[] | Area[] | Float32Array } = {
  edificios: [casa, { ...casa, aparece: 2014, sinAnio: true, uso: null, aislado: false, grupo: 8 }],
  calles: [
    { clase: 3, contorno: punto(0, 0, 5, 5, 20, 5), cruces: [1] },
    { clase: 7, contorno: punto(1, 1, 2, 2), cruces: [] },
  ],
  suelo: [{ clase: 12, contorno: punto(0, 0, 4, 0, 4, 4) }],
  relieve: Float32Array.from(
    { length: REJILLA.columnas * REJILLA.filas },
    (_, i) => (i % 900) / 10,
  ),
  inundacion: [{ clase: 1, contorno: punto(0, 0, 4, 0, 4, 4) }],
}
const bytes = (t: (typeof TIPOS)[number]) => codifica(t, EJEMPLO[t]).buffer as ArrayBuffer

describe('formato de la ciudad', () => {
  it.each(TIPOS)('%s: ida y vuelta', (t) =>
    expect(descodifica(t as 'edificios', bytes(t))).toEqual(EJEMPLO[t]),
  )

  // El alojamiento contesta 200 con el index.html a un fichero que no está.
  it('una página HTML no pasa por ciudad', () => {
    const html = new TextEncoder().encode('<!doctype html><html></html>').buffer as ArrayBuffer
    expect(() => descodifica('edificios', html)).toThrow(/no es un fichero de la ciudad/)
  })

  it('una cabecera correcta con otra medida también se rechaza', () => {
    const corto = codifica(
      'relieve',
      Float32Array.from({ length: 10 }, () => 50),
    )
    expect(() => descodifica('relieve', corto.slice().buffer)).toThrow(/10 registros/)
    expect(() => descodifica('edificios', codifica('edificios', []).slice().buffer)).toThrow(
      /0 reg/,
    )
  })

  it('un fichero vacío, de otro tipo, de otra versión o cortado se rechaza', () => {
    expect(() => descodifica('edificios', new ArrayBuffer(0))).toThrow(
      /no es un fichero de la ciudad/,
    )
    expect(() => descodifica('calles', bytes('edificios'))).toThrow(/edificios/)
    const otra = new Uint8Array(bytes('edificios').slice(0))
    otra[4] = 9
    expect(() => descodifica('edificios', otra.buffer)).toThrow(/versión/)
    for (const t of TIPOS)
      expect(() => descodifica(t as 'edificios', bytes(t).slice(0, -2))).toThrow(/cortado/)
  })

  it('el relieve guarda diferencias: aguanta un salto de lado a lado y ocupa menos de dos bytes', () => {
    const n = REJILLA.columnas * REJILLA.filas
    const h = Float32Array.from({ length: n }, (_, i) => (i % 900) / 10)
    h[5] = 600
    h[6] = 0
    h[REJILLA.columnas] = 6553.5
    const b = codifica('relieve', h)
    expect(descodifica('relieve', b.buffer as ArrayBuffer)).toEqual(h)
    expect(b.length).toBeLessThan(1.2 * n)
  })

  it('un relieve de la versión anterior se rechaza, no se lee mal', () => {
    const b = new Uint8Array(bytes('relieve').slice(0))
    b[4] = 1
    expect(() => descodifica('relieve', b.buffer)).toThrow(/versión 1 desconocida/)
  })

  it('una coordenada fuera de alcance falla, no da la vuelta', () => {
    const lejos = [{ clase: 0, contorno: punto(0, 0, 8200, 0, 0, 5) }]
    expect(() => codifica('suelo', lejos)).toThrow(/alcance/)
  })

  it('2029 cabe y 2030 falla', () => {
    const con = (aparece: number) =>
      descodifica('edificios', codifica('edificios', [{ ...casa, aparece }]).buffer as ArrayBuffer)
    expect(con(2029)[0].aparece).toBe(2029)
    expect(() => con(2030)).toThrow(/2030/)
    expect(() => con(2013)).toThrow(/2013/)
  })
})

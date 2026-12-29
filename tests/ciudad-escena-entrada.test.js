import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { descodifica } from '../src/ciudad/formato'
import { COCHES, GENTE, gentio, llegada, puerta } from '../src/ciudad/escena/entrada'
import { ANCHO } from '../src/ciudad/escena/calles'
import { caja, dentro, rejilla } from '../src/ciudad/escena/trazado'

const D = 'public/data/'
const trae = (tipo) => {
  const b = readFileSync(`${D}ciudad/${tipo}.bin`)
  return descodifica(tipo, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const alSur = (p) => Array.from(p, (n, i) => (i % 2 ? -n : n))
const horarios = JSON.parse(readFileSync(D + 'ciudad-dia/horarios.json', 'utf8'))
const recorridos = JSON.parse(readFileSync(D + 'ciudad-dia/recorridos.json', 'utf8'))
const colegios = horarios.centros.filter((c) => c.entradas)
const h = (a, b = 0) => a * 60 + b

describe('a qué hora hay gente en la puerta', () => {
  const E = colegios[0].entradas
  it('llega en el cuarto de hora de antes y no queda nadie un cuarto de hora después', () => {
    expect(gentio(E, 1, h(9, 0))).toBe(0)
    expect(gentio(E, 1, h(9, 8))).toBeGreaterThan(0.5)
    expect(gentio(E, 1, h(9, 15))).toBe(1)
    expect(gentio(E, 1, h(9, 30))).toBe(0)
    expect(gentio(E, 1, h(16, 30))).toBe(1)
    expect(gentio(E, 1, h(11))).toBe(0)
  })
  it('el viernes sale a otra hora, y sábado y domingo no hay nadie', () => {
    expect(gentio(E, 5, h(13, 15))).toBe(1)
    expect(gentio(E, 5, h(16, 30))).toBe(0)
    for (const d of [6, 7]) for (let m = 0; m < 1440; m++) expect(gentio(E, d, m)).toBe(0)
  })
  it('donde el colegio no publica su hora no se dibuja a nadie', () => {
    for (let m = 0; m < 1440; m++) expect(gentio(null, 1, m)).toBe(0)
    expect(horarios.centros.filter((c) => !c.entradas && c.servicio === 'educacion')).toHaveLength(
      2,
    )
  })
})

describe('las figuras', () => {
  const vias = trae('calles').map((c) => ({ c: c.clase, p: alSur(c.contorno) }))
  const casas = rejilla(40)
  for (const e of trae('edificios')) {
    const p = alSur(e.contorno)
    casas.pon(caja(p), { p })
  }
  const puertas = colegios.map((c) => {
    const [x, y] = recorridos.centros[c.id]
    return puerta([x, -y], vias, casas.en, ANCHO)
  })
  it('son las mismas en todos: el tamaño no puede leerse como matrícula', () => {
    expect(puertas.length).toBeGreaterThan(1)
    for (const p of puertas) {
      expect(p.gente).toHaveLength(GENTE)
      expect(p.coches).toHaveLength(COCHES)
    }
  })
  it('nadie está dentro de una casa', () => {
    for (const { gente } of puertas)
      for (const [x, z] of gente) expect(casas.en(x, z).some((e) => dentro(x, z, e.p))).toBe(false)
  })
  it('llegan andando y de uno en uno', () => {
    const s = puertas[0].gente[0]
    expect(llegada(s, 30, GENTE, 0.5)).toBeNull()
    expect(llegada(s, 0, GENTE, 1).slice(0, 2)).toEqual(s.slice(0, 2))
    expect(llegada(s, 29, GENTE, 0.5).slice(0, 2)).not.toEqual(s.slice(0, 2))
  })
})

it('ningún fichero dice nada del autobús escolar', () => {
  const todo = JSON.stringify([horarios, recorridos])
  expect(todo).not.toMatch(/escolar|monitor|alumn/i)
})

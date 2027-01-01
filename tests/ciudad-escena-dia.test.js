import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DIAS, hhmm } from '../src/ciudad/dia'
import { descodifica } from '../src/ciudad/formato'
import { lee } from '../src/ciudad/horarios'
import { FLOTA } from '../src/ciudad/escena/flota'
import { parteVias, viaDeMetro } from '../src/ciudad/escena/trazado'
import {
  callesDeZona,
  creaCamino,
  creaViajes,
  hayCamiones,
  luzDe,
} from '../src/ciudad/escena/viajes'

const json = (f) => JSON.parse(readFileSync('public/data/' + f, 'utf8'))
const horarios = lee(json('ciudad-dia/horarios.json'))
const recorridos = json('ciudad-dia/recorridos.json')
const metro = json('metro-dia.json')
const b = readFileSync('public/data/ciudad/calles.bin')
const alSur = (p) => Array.from(p, (n, i) => (i % 2 ? -n : n))
const vias = descodifica('calles', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).map(
  (c) => ({ c: c.clase, p: alSur(c.contorno) }),
)
const viajes = creaViajes({ metro, horarios, recorridos }, viaDeMetro(vias))

describe('un camino', () => {
  const c = creaCamino([
    [0, 0],
    [100, 0],
    [100, 50],
    [0, 50],
    [0, 4],
  ])
  it('dice el punto y el rumbo a tantos metros', () => {
    expect(c.en(100 + 25).slice(0, 2)).toEqual([100, 25])
    expect(c.largo).toBe(296)
  })
  it('una ruta que vuelve por donde salió no confunde la ida con la vuelta', () => {
    expect(
      c
        .metros([
          [50, 0],
          [100, 50],
          [0, 4],
        ])
        .map(Math.round),
    ).toEqual([50, 150, 296])
    // La misma parada, al salir y al volver.
    expect(
      c
        .metros([
          [0, 0],
          [0, 4],
        ])
        .map(Math.round),
    ).toEqual([0, 296])
  })
})

describe('los que circulan', () => {
  it('nunca hacen falta más de los que hay dibujados', () => {
    const tope = { bus: 0, tren: 0 }
    for (const d of DIAS)
      for (let min = 0; min < 1440; min++) {
        const n = { bus: 0, tren: 0 }
        for (const { v } of viajes.enMarcha(d, min)) n[v.clase]++
        for (const k in n) tope[k] = Math.max(tope[k], n[k])
      }
    expect(tope.bus).toBeGreaterThan(2)
    expect(tope.tren).toBeGreaterThan(0)
    expect(FLOTA.bus, `hacen falta ${tope.bus}`).toBe(tope.bus + 1)
    expect(FLOTA.tren, `hacen falta ${tope.tren}`).toBe(tope.tren + 1)
  })
  it('a la hora de una parada están en la parada', () => {
    let vistos = 0
    for (const d of DIAS)
      for (const v of viajes.del(d))
        v.viaje.forEach(([, , sale], i) => {
          expect(viajes.donde(v, sale)).toBeCloseTo(v.m[i], 6)
          vistos++
        })
    expect(vistos).toBeGreaterThan(1000)
  })
  it('ninguno pasa de lo que corre: 90 km/h un autobús y 120 un tren', () => {
    for (const d of [1, 5, 6, 7])
      for (const v of viajes.del(d)) {
        const [a, z] = [v.viaje[0][2], v.viaje.at(-1)[1]]
        for (let m = a; m + 1 / 60 <= z; m += 1 / 6) {
          const paso = viajes.donde(v, m + 1 / 60) - viajes.donde(v, m)
          // La vía es una sola: en un sentido los metros bajan. Un autobús nunca va hacia atrás.
          const kmh = (v.clase === 'tren' ? Math.abs(paso) : paso) * 3.6
          const cual = `${v.linea} → ${v.a} de las ${hhmm(a)}, a las ${hhmm(m)}`
          expect(kmh, cual).toBeGreaterThanOrEqual(0)
          expect(kmh, cual).toBeLessThanOrEqual(v.clase === 'bus' ? 90 : 120)
        }
      }
  })
  it('el del viernes a las 25:43 circula el sábado de madrugada', () => {
    const vila = viajes.enMarcha(6, 1 * 60 + 50).filter(({ v }) => v.linea === 'Metrobús 134A')
    expect(vila.some(({ v }) => v.viaje[0][2] === 25 * 60 + 43)).toBe(true)
    expect(viajes.enMarcha(2, 1 * 60 + 50).some(({ v }) => v.clase === 'bus')).toBe(false)
  })
  it('sin metro hay autobuses, y sin recorridos hay trenes', () => {
    const via = viaDeMetro(vias)
    const clases = (x) =>
      new Set(
        creaViajes(x, via)
          .del(1)
          .map((v) => v.clase),
      )
    expect([...clases({ metro: null, horarios, recorridos })]).toEqual(['bus'])
    expect([...clases({ metro, horarios, recorridos: null })]).toEqual(['tren'])
  })
})

describe('las calles que toca', () => {
  const partidas = parteVias(vias, alSur(json('ciudad/lugares.json').termino.flat()))
  const zonas = callesDeZona(partidas, recorridos)
  it('cada zona tiene calles, y todas son del término, residenciales o peatonales', () => {
    for (const [id, L] of zonas) {
      expect(L.length, id).toBeGreaterThan(3)
      for (const v of L) expect(v.suya && (v.c === 3 || v.c === 4)).toBe(true)
    }
  })
  it('las de un barrio que ningún cartel nombra no se encienden ningún día', () => {
    const encendidas = new Set([...zonas.values()].flat())
    const sinNombre = callesDeZona(partidas, {
      areas: { x: { p: recorridos.vecinas } },
      vecinas: [],
    })
    let cerca = 0
    for (const v of sinNombre.get('x')) {
      const i = (v.p.length >> 2) * 2
      const d = (q) => Math.hypot(q[0] - v.p[i], -q[1] - v.p[i + 1])
      const suya = Math.min(...recorridos.vecinas.map(d))
      if (Math.min(...Object.values(recorridos.areas).flatMap((a) => a.p.map(d))) < suya) continue
      cerca++
      expect(encendidas.has(v)).toBe(false)
    }
    expect(cerca).toBeGreaterThan(50)
  })
  it('los camiones, sólo de día', () => {
    expect([419, 420, 1259, 1260].map(hayCamiones)).toEqual([false, true, true, false])
  })
})

describe('la luz', () => {
  it('va de noche a noche sin saltos', () => {
    expect([0, 9.5 * 60, 12 * 60, 23 * 60].map((m) => luzDe(m))).toEqual([2, 0, 0, 2])
    for (let m = 1; m < 1440; m++) expect(Math.abs(luzDe(m) - luzDe(m - 1))).toBeLessThan(0.03)
  })
})

/**
 * Pasadas inventadas de la ciudad con IA, para las pruebas. Ninguna cifra de aquí es un
 * resultado: las hace un dado que empuja servicios sociales arriba y gobierno abajo.
 */
import { readFileSync } from 'node:fs'
import {
  aplica,
  conPaso,
  cuadra,
  LIMITES,
  trayectoria,
  type Ejercicio,
  type Reparto,
  type Turno,
} from '../../src/scraper/reparto'
import { dado } from '../../src/scraper/reparto-comparado'
import type { PasadaPublica } from '../../src/scraper/reparto-publica'
import { SERVICIOS } from '../../src/scraper/servicios-municipales'

export const EJS = JSON.parse(
  readFileSync('tests/fixtures/reparto-cuentas_2026-12-27.json', 'utf8'),
) as Ejercicio[]

/** Pasadas inventadas: empujan servicios sociales arriba y gobierno abajo, con ruido. */
export const decide = (semilla: number, empuje = 1) => {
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
/** Los once ejercicios como los jugaría un modelo: contesta euros enteros y se cuadran. */
export const juega = (semilla: number, empuje: number, l = LIMITES) => {
  const contesta: Reparto[] = []
  const pasos = trayectoria(
    EJS,
    (t) => {
      const q = decide(semilla, empuje)(t)
      const euros = Object.fromEntries(
        Object.entries(q).map(([id, c]) => [id, Math.round(c / 100)]),
      )
      contesta.push(euros)
      const r = aplica(euros, t)
      if ('errores' in r) throw new Error(r.errores.join())
      return Object.fromEntries(Object.entries(r.reparto).filter(([id]) => id in q))
    },
    l,
  )
  return pasos.map((p, i) => ({ ...p, euros: contesta[i] }))
}
export const falsa = (i: number, tanda = 'principal', l = LIMITES): PasadaPublica => ({
  id: `claude-${tanda}-${'abc'[i % 3]}-${100 + i}`,
  modelo: 'claude-sonnet-5-6',
  tanda,
  redaccion: 'abc'[i % 3] as 'a',
  semilla: 100 + i,
  limites: l,
  consigna: 'c'.repeat(64),
  huella: 'h'.repeat(64),
  ejercicios: juega(i, 0.9, l).map((p) => ({
    anio: p.anio,
    valida: true,
    intentos: 1,
    euros: p.euros,
    centimos: p.reparto,
    motivos: { sociales: 'atender-necesidad' },
  })),
})
export const principal = Array.from({ length: 24 }, (_, i) => falsa(i))
export const publicas = {
  version: 1 as const,
  gasto: Object.fromEntries(EJS.map((e) => [e.anio, e.bolsa * 3])),
  cuentas: EJS,
  pasadas: [
    ...principal,
    ...Array.from({ length: 8 }, (_, i) => falsa(i, 'medio-paso', conPaso(0.5))),
  ],
}
export const ficha = {
  modelo: 'claude-sonnet-5-6',
  programa: '2.1',
  desde: '2026-12-27',
  hasta: '2026-12-27',
}
export const extra = {
  pares: [],
  fichas: [ficha],
  generadoEl: '2026-12-27T00:00:00Z',
}


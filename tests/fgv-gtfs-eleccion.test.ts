import { describe, expect, it } from 'vitest'
import { type Candidato, elige } from '../src/scraper/fgv-gtfs-eleccion'

const HOY = '2026-12-29'
const fgv = (desde: string, hasta: string): Candidato => ({
  origen: 'fgv',
  url: 'https://fgv.example',
  feed: { desde, hasta },
})
const espejo = (desde: string, hasta: string): Candidato => ({
  origen: 'espejo',
  url: 'https://espejo.example',
  feed: { desde, hasta },
})
const caido = (origen: Candidato['origen']): Candidato => ({
  origen,
  url: `https://${origen}.example`,
  feed: null,
  error: 'timeout',
})

describe('elige: de qué feed sale el horario', () => {
  it('el de FGV, si se lee y está en vigor, aunque el espejo acabe más tarde', () => {
    const r = elige(
      [fgv('2026-12-13', '2027-06-30'), espejo('2026-12-13', '2027-12-31')],
      null,
      HOY,
    )
    expect(r).toMatchObject({ usa: 0, salida: 0 })
  })

  it('el de FGV en vigor sustituye al publicado aunque acabe antes: puede ser una corrección', () => {
    expect(elige([fgv('2026-12-13', '2027-03-31')], { hasta: '2027-06-30' }, HOY).usa).toBe(0)
  })

  it('con FGV caído y el espejo caducado se queda el publicado, y se dice', () => {
    const r = elige(
      [caido('fgv'), espejo('2025-06-01', '2025-12-31')],
      { hasta: '2027-06-30' },
      HOY,
    )
    // Sale con error: no haber podido leer nada no es una pasada buena, aunque el fichero valga.
    expect(r).toMatchObject({ usa: null, salida: 1 })
    expect(r.motivo).toMatch(/timeout/)
    expect(r.motivo).toMatch(/2025-12-31/)
  })

  it('el espejo en vigor sólo sustituye al publicado si acaba después', () => {
    const e = [caido('fgv'), espejo('2026-12-13', '2027-06-30')]
    // Leída y conforme con lo publicado: nada que escribir, y no es un fallo.
    expect(elige(e, { hasta: '2027-06-30' }, HOY)).toMatchObject({ usa: null, salida: 0 })
    expect(elige(e, { hasta: '2025-12-31' }, HOY).usa).toBe(1)
  })

  it('sin nada en vigor en ningún sitio no escribe, y sale con error', () => {
    const r = elige(
      [caido('fgv'), espejo('2025-06-01', '2025-12-31')],
      { hasta: '2025-12-31' },
      HOY,
    )
    expect(r).toMatchObject({ usa: null, salida: 1 })
  })

  it('un feed que aún no ha empezado no se usa, y dice desde cuándo', () => {
    const r = elige([fgv('2027-01-10', '2027-06-30')], { hasta: '2026-12-31' }, HOY)
    expect(r).toMatchObject({ usa: null, salida: 0 })
    expect(r.motivo).toMatch(/2027-01-10/)
  })

  it('el último día y el primero todavía valen', () => {
    expect(elige([fgv(HOY, HOY)], null, HOY).usa).toBe(0)
  })

  it('una fecha publicada ilegible no es vigencia', () => {
    expect(elige([caido('fgv')], { hasta: 'pronto' }, HOY).salida).toBe(1)
  })
})

import { afterAll, describe, expect, it, vi } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  retenerSubidasSinFirma,
  type Overlay,
  type VerifiedItem,
} from '../src/scraper/verified-merge'

/**
 * Una recomposición no sube ningún veredicto publicado sin la firma de una persona.
 *
 * El caso, medido en git el 26-12-2026: la tubería de /hallazgos subió tres
 * declaraciones de «sin datos» a «parcial» (k4olcs-092-cit-706832 y
 * rx4hb4-136-cit-13fd3c el 09-11, c8kr44-200-pro-281aac el 07-12) mientras
 * /aviso-legal decía que las revisiones automáticas «sólo pueden bajar un
 * veredicto, nunca subirlo». Las dos primeras casaron con la LIMPIEZA del
 * colegio del que hablaban. La guarda que había miraba sólo las acusaciones.
 */

vi.setConfig({ testTimeout: 60_000 })

type Veredicto = 'sin-datos' | 'parcial' | 'verificado' | 'contradicho' | 'promesa-repetida'

const item = (id: string, verdict: Veredicto, type = 'cita_obra', summary: string = verdict) =>
  ({
    claim: { id, type },
    verification: { claimId: id, verdict, summary, evidence: [], checkedAgainst: ['tenders'] },
  }) as unknown as VerifiedItem

const EVIDENCIA = [{ kind: 'tender', ref: 'https://contrataciondelestado.es/x', snippet: 'Obra' }]
const entrada = (id: string, verdict: Veredicto, source: string, editor: string) => ({
  verification: { claimId: id, verdict, summary: 'x', evidence: [], checkedAgainst: [source] },
  source,
  reason: 'un motivo de más de veinte caracteres',
  editor,
  appliedAt: '2026-10-05T00:00:00.000Z',
})
const overlay = (entries: Record<string, unknown> = {}) =>
  ({ version: 1, generatedAt: '', entries }) as unknown as Overlay

describe('retenerSubidasSinFirma', () => {
  it('retiene la subida: publica la verificación ENTERA que ya se servía', () => {
    const antes = [item('a', 'sin-datos')]
    const { items, retenidas } = retenerSubidasSinFirma(antes, [item('a', 'parcial')], overlay())
    expect(items[0].verification).toEqual(antes[0].verification)
    expect(retenidas).toEqual([{ id: 'a', publica: 'sin-datos', propone: 'parcial' }])
  })

  it.each([
    ['sin-datos', 'verificado'],
    ['sin-datos', 'contradicho'],
    ['parcial', 'verificado'],
    ['verificado', 'contradicho'],
    ['parcial', 'promesa-repetida'],
  ] as const)('%s → %s también es una subida', (de, a) => {
    const r = retenerSubidasSinFirma([item('a', de)], [item('a', a)], overlay())
    expect(r.items[0].verification.verdict).toBe(de)
    expect(r.retenidas).toHaveLength(1)
  })

  it('deja bajar, y deja cambiar la explicación sin mover el veredicto', () => {
    const r = retenerSubidasSinFirma(
      [item('a', 'verificado'), item('b', 'parcial', 'cita_obra', 'vieja')],
      [item('a', 'parcial'), item('b', 'parcial', 'cita_obra', 'nueva')],
      overlay(),
    )
    expect(r.items.map((i) => i.verification.summary)).toEqual(['parcial', 'nueva'])
    expect(r.retenidas).toEqual([])
  })

  it.each(['promesa-repetida', 'contradicho', 'verificado', 'parcial'] as const)(
    '%s → sin-datos se publica siempre: retirar nunca espera',
    (de) => {
      // `esSubida` llama subida a todo lo que `isDowngrade` no sabe bajar, y
      // «promesa-repetida» no tiene rango: retenerla habría dejado sin efecto
      // la retirada que firma una persona.
      const retirada = overlay({ a: entrada('a', 'sin-datos', 'curator-downgrade', 'x') })
      for (const o of [overlay(), retirada]) {
        const r = retenerSubidasSinFirma([item('a', de)], [item('a', 'sin-datos')], o)
        expect(r.items[0].verification.verdict).toBe('sin-datos')
        expect(r.retenidas).toEqual([])
      }
    },
  )

  it('una declaración que se publica por primera vez no tiene de qué subir', () => {
    const r = retenerSubidasSinFirma([], [item('nueva', 'parcial')], overlay())
    expect(r.items[0].verification.verdict).toBe('parcial')
    expect(r.retenidas).toEqual([])
  })

  it('pasa la subida que firmó una persona, y no la que sólo dice serlo', () => {
    const subida = (editor: string) =>
      retenerSubidasSinFirma(
        [item('a', 'sin-datos')],
        [item('a', 'parcial')],
        overlay({ a: entrada('a', 'parcial', 'curator-upgrade', editor) }),
      )
    expect(subida('María de la Fuente Llorens').items[0].verification.verdict).toBe('parcial')
    expect(subida('civicpulse-curator').items[0].verification.verdict).toBe('sin-datos')
  })

  it('una entrada automática no abre la puerta: queda por encima de lo publicado y se retiene', () => {
    const r = retenerSubidasSinFirma(
      [item('a', 'sin-datos')],
      [item('a', 'parcial')],
      overlay({ a: entrada('a', 'parcial', 'verdict-engine', 'modelo') }),
    )
    expect(r.items[0].verification.verdict).toBe('sin-datos')
  })

  it('conserva la declaración compuesta: un reanclaje firmado no se pierde con el veredicto', () => {
    const nueva = item('a', 'parcial')
    ;(nueva.claim as unknown as { verbatim: string }).verbatim = 'el literal corregido'
    const r = retenerSubidasSinFirma([item('a', 'sin-datos')], [nueva], overlay())
    expect((r.items[0].claim as unknown as { verbatim: string }).verbatim).toBe(
      'el literal corregido',
    )
  })

  it('las acusaciones no pasan por aquí: ésas paran la recomposición entera', () => {
    const r = retenerSubidasSinFirma(
      [item('a', 'sin-datos', 'acusacion_publica')],
      [item('a', 'parcial', 'acusacion_publica')],
      overlay(),
    )
    expect(r.items[0].verification.verdict).toBe('parcial')
    expect(r.retenidas).toEqual([])
  })
})

// ── Los guiones de verdad, en una caja de arena ──────────────────────────────

const TSX = resolve('node_modules/.bin/tsx')
const REBUILD = pathToFileURL(resolve('scripts/verified-rebuild.ts')).href
const CHECK = resolve('scripts/check-veredictos.ts')
const SELLO = '2026-12-07T08:00:00.000Z'
const ID = 'p1-092-cit-aaaaaa'
const OTRA = 'p1-093-cit-bbbbbb'

const fila = (id: string, verdict: Veredicto) => ({
  claim: { id, plenoId: 'p1', type: 'cita_obra', verbatim: `lo dicho en ${id}` },
  verification: {
    claimId: id,
    verdict,
    summary: verdict,
    evidence: verdict === 'sin-datos' ? [] : EVIDENCIA,
    checkedAgainst: ['tenders'],
  },
})

const cajas: string[] = []
afterAll(() => {
  for (const c of cajas) rmSync(c, { recursive: true, force: true })
})

/** Se publicaba `ID` en sin-datos; la base de hoy la casa con un contrato, y `OTRA` baja. */
function caja(publicado: unknown[] | null, entries: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'subidas-sin-firma-'))
  cajas.push(dir)
  const data = join(dir, 'public/data')
  mkdirSync(join(data, 'pleno-claims'), { recursive: true })
  const escribir = (ruta: string, v: unknown) =>
    writeFileSync(join(data, ruta), JSON.stringify(v, null, 2) + '\n')
  escribir('pleno-claims-verified-base.json', {
    generatedAt: SELLO,
    items: [fila(ID, 'parcial'), fila(OTRA, 'sin-datos')],
  })
  escribir('pleno-claims-overlay.json', { version: 1, generatedAt: SELLO, entries })
  if (publicado) escribir('pleno-claims-verified.json', { generatedAt: SELLO, items: publicado })
  escribir('pleno-claims/p1.json', { plenoId: 'p1', items: publicado ?? [] })
  escribir('pleno-claims/index.json', { plenos: [] })
  return dir
}

function correr(dir: string, args: string[]) {
  const r = spawnSync(TSX, args, {
    cwd: dir,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
    timeout: 60_000,
  })
  return { status: r.status, stderr: r.stderr, salida: r.stdout + r.stderr }
}

const rebuild = [
  '-e',
  `import(${JSON.stringify(REBUILD)}).then((m) => m.rebuildVerified({ refreshChunks: false }))`,
]
const publicadoEn = (dir: string) =>
  JSON.parse(readFileSync(join(dir, 'public/data/pleno-claims-verified.json'), 'utf8')) as {
    stats: { byVerdict: Record<string, number> }
    items: { claim: { id: string }; verification: { verdict: string; evidence: unknown[] } }[]
  }

describe('rebuildVerified · la subida espera a una persona y lo demás se publica', () => {
  it('no se niega: retiene ésa, publica la bajada, la cuenta y la nombra', () => {
    const dir = caja([fila(ID, 'sin-datos'), fila(OTRA, 'parcial')])
    const r = correr(dir, rebuild)
    expect(r.status, r.salida).toBe(0)
    const p = publicadoEn(dir)
    expect(p.items.map((i) => i.verification.verdict)).toEqual(['sin-datos', 'sin-datos'])
    expect(p.items[0].verification.evidence).toEqual([])
    // El recuento describe lo que se publica, no lo que proponía la base.
    expect(p.stats.byVerdict).toMatchObject({ 'sin-datos': 2, parcial: 0 })
    expect(r.stderr).toMatch(new RegExp(`1 subida.*sin firma`))
    expect(r.stderr).toContain(`${ID}: sin-datos → parcial`)
  })

  it('la segunda pasada la sigue reteniendo: no se gasta con la primera', () => {
    const dir = caja([fila(ID, 'sin-datos'), fila(OTRA, 'parcial')])
    correr(dir, rebuild)
    const r = correr(dir, rebuild)
    expect(r.status, r.salida).toBe(0)
    expect(publicadoEn(dir).items[0].verification.verdict).toBe('sin-datos')
  })

  it('sin lo publicado, o con un fichero sin declaraciones, se niega: soltaría todo lo retenido', () => {
    const sin = caja(null)
    const r = correr(sin, rebuild)
    expect(r.status, r.salida).not.toBe(0)
    expect(r.stderr).toMatch(/falta o no trae declaraciones/)
    const roto = caja([])
    const ruta = join(roto, 'public/data/pleno-claims-verified.json')
    writeFileSync(ruta, '{}')
    expect(correr(roto, rebuild).status).not.toBe(0)
    expect(readFileSync(ruta, 'utf8')).toBe('{}')
  })

  it('una declaración con id nuevo estrena su veredicto, y se cuenta', () => {
    const r = correr(caja([fila(OTRA, 'sin-datos')]), rebuild)
    expect(r.status, r.salida).toBe(0)
    expect(r.stderr).toMatch(new RegExp(`1 declaración.*id nuevo[^]*${ID}`))
  })
})

describe('verify:pleno-claims:llm · la pasada retirada no escribe en lo publicado', () => {
  it('se niega y no toca nada', () => {
    const dir = caja([fila(ID, 'sin-datos'), fila(OTRA, 'parcial')])
    const antes = publicadoEn(dir)
    const r = correr(dir, [resolve('scripts/verify-pleno-claims-llm.ts')])
    expect(r.status, r.salida).toBe(1)
    expect(r.stderr).toMatch(/pasada retirada/)
    expect(publicadoEn(dir)).toEqual(antes)
  })
})

describe('check:veredictos · las subidas que esperan firma se ven', () => {
  it('las lista y sale 0: esperar a una persona no es una avería', () => {
    const r = correr(caja([fila(ID, 'sin-datos'), fila(OTRA, 'parcial')]), [CHECK])
    expect(r.status, r.salida).toBe(0)
    expect(r.salida).toMatch(/1 subida\(s\) retenida\(s\)/)
    expect(r.salida).toContain(`${ID} sin-datos→parcial`)
  })
})

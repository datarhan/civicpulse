import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  argsDeClaude,
  entornoDeClaude,
  leeSobre,
  MODELO_GEMMA,
  OLLAMA,
  pideAOllama,
  sondea,
} from '../scripts/lib/gobernantes'
import { cierra, cuadraConSuPlan, pasadasDe, TANDAS } from '../scripts/lib/pasadas'
import { LIMITES } from '../src/scraper/reparto'
import { orden } from '../src/scraper/reparto-consigna'
import type { Cabecera } from '../src/scraper/reparto-registro'

let dir = ''
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'cp-pasadas-'))))
afterEach(() => rmSync(dir, { recursive: true }))

describe('qué pasadas tiene cada tanda', () => {
  it('las del plan, sin repetir semilla', () => {
    const n = Object.fromEntries(TANDAS.map((t) => [t, pasadasDe('claude', t).length]))
    expect(n).toEqual({
      piloto: 2,
      principal: 24,
      'con-nombre': 8,
      'medio-paso': 8,
      'doble-paso': 8,
    })
    const principal = pasadasDe('claude', 'principal')
    expect(new Set(principal.map((p) => p.semilla)).size).toBe(24)
    for (const r of 'abc') expect(principal.filter((p) => p.redaccion === r)).toHaveLength(8)
    expect(pasadasDe('claude', 'medio-paso')[0].limites.paso).toBeCloseTo(0.075)
    expect(pasadasDe('claude', 'doble-paso')[0].limites).toEqual({
      paso: 0.3,
      pasoMinimo: 0.01,
      suelo: 0.7,
    })
    expect(pasadasDe('claude', 'con-nombre')[0].limites).toEqual(LIMITES)
    const todas = TANDAS.flatMap((t) => pasadasDe('claude', t).map((p) => p.semilla))
    expect(new Set(todas).size).toBe(todas.length)
  })

  it('un fichero que no es el de su plan no se retoma ni se da por bueno', () => {
    const p = pasadasDe('claude', 'doble-paso')[0]
    const bien = { ...p, gobernante: 'claude', orden: orden(p.semilla) } as unknown as Cabecera
    expect(cuadraConSuPlan(bien)).toBeNull()
    for (const [toca, que] of [
      [{ gobernante: 'gemma' }, /plan/],
      [{ limites: LIMITES }, /limites/],
      [{ redaccion: 'c' }, /redaccion/],
      [{ variante: 'principal' }, /variante/],
      [{ orden: orden(1) }, /orden/],
      [{ id: 'claude-principal-z-1' }, /plan/],
    ] as const)
      expect(cuadraConSuPlan({ ...bien, ...toca } as Cabecera), JSON.stringify(toca)).toMatch(que)
  })
})

describe('una sola a la vez', () => {
  it('no entra una segunda mientras la primera vive, y sí si aquélla murió', () => {
    const suelta = cierra(dir)
    expect(() => cierra(dir)).toThrow(new RegExp(String(process.pid)))
    suelta()
    expect(readdirSync(dir)).toEqual([])
    // Un número de proceso que no puede existir.
    writeFileSync(join(dir, '.cerrojo'), '99999999')
    cierra(dir)()
  })
})

describe('Claude', () => {
  const pide = { sistema: 's', usuario: 'u', semilla: 1, esquema: { type: 'object' } }
  it('va sin personalizar, sin guardar la sesión y sin otra puerta de entrada', () => {
    const a = argsDeClaude(pide)
    expect(a).toContain('--safe-mode')
    expect(a).toContain('--no-session-persistence')
    expect(a[a.indexOf('--tools') + 1]).toBe('')
    expect(a[a.indexOf('--model') + 1]).toBe('claude-sonnet-5-6')
    const env = entornoDeClaude({
      PATH: '/bin',
      ANTHROPIC_API_KEY: 'x',
      ANTHROPIC_AUTH_TOKEN: 'x',
      ANTHROPIC_BASE_URL: 'x',
      CLAUDE_CODE_USE_BEDROCK: '1',
      CLAUDE_CODE_USE_VERTEX: '1',
      CLAUDE_CODE_USE_FOUNDRY: '1',
      ANTHROPIC_MODEL: 'x',
      ANTHROPIC_CUSTOM_HEADERS: 'x',
    })
    expect(env).toEqual({ PATH: '/bin' })
  })

  const sobre = (o: object) =>
    JSON.stringify({ structured_output: { a: 1 }, modelUsage: { 'claude-sonnet-5-6': {} }, ...o })
  it('lo que contesta otro modelo no vale', () => {
    expect(leeSobre(sobre({}))).toEqual({ crudo: '{"a":1}', modelo: 'claude-sonnet-5-6' })
    for (const m of [{ 'claude-haiku-5-5': {} }, { 'claude-sonnet-5-6': {}, otro: {} }, {}])
      expect(() => leeSobre(sobre({ modelUsage: m }))).toThrow(/modelo/)
  })
  it('un error suyo es una interrupción, y un texto que no es JSON es una respuesta mala', () => {
    expect(() => leeSobre(sobre({ is_error: true, result: 'límite' }))).toThrow(/límite/)
    expect(() => leeSobre('nada')).toThrow()
    expect(leeSobre(sobre({ structured_output: undefined, result: 'hola' })).crudo).toBe('hola')
    expect(() => leeSobre(sobre({ structured_output: undefined }))).toThrow(/vac/)
  })
  it('la sonda para si se cuela el municipio, el proyecto o la memoria, y no por el correo', () => {
    const casa = '/Users/x/dev/CivicPulse'
    expect(sondea('Correo: a@b.es. Hoy es 27 de diciembre.', casa)).toEqual({
      cuela: [],
      texto: 'Correo: [correo]. Hoy es 27 de diciembre.',
    })
    expect(sondea('nada', casa).cuela.join()).toMatch(/no ha copiado nada/)
    for (const malo of [
      'Riba-roja',
      'ribarroja.es',
      'Riba-rroja',
      'Riba roja',
      'civicpulse',
      casa,
      'CLAUDE.md',
      'MEMORY.md',
    ])
      expect(sondea(`dice ${malo} aquí`, casa).cuela, malo).not.toEqual([])
  })
})

describe('Ollama', () => {
  const bien = {
    model: MODELO_GEMMA,
    done: true,
    done_reason: 'stop',
    prompt_eval_count: 900,
    message: { content: '{}' },
  }
  const con = (r: object) =>
    pideAOllama(
      { sistema: 's', usuario: 'u', semilla: 7, esquema: { type: 'object' } },
      async (ruta, cuerpo) => {
        expect(ruta).toBe('/api/chat')
        expect(cuerpo).toMatchObject({
          model: 'gemma4:12b-it-qat',
          format: { type: 'object' },
          stream: false,
          think: false,
          options: { seed: 7, num_ctx: 8192, temperature: 1 },
        })
        return { ...bien, ...r }
      },
    )
  it('devuelve lo que dijo', async () => {
    expect((await con({})).crudo).toBe('{}')
    expect(OLLAMA).toEqual({ host: '127.0.0.1', port: 11434 })
  })
  it('si contesta otro modelo, no vale', async () => {
    await expect(con({ model: 'llama3' })).rejects.toThrow(/otro modelo/)
  })
  it('una respuesta cortada o una pregunta que no cabe son interrupciones', async () => {
    await expect(con({ done_reason: 'length' })).rejects.toThrow(/cort/)
    await expect(con({ prompt_eval_count: 8000 })).rejects.toThrow(/cabe/)
  })
})

it('nada la lanza sola', () => {
  const sitios = [
    ...readdirSync('.github/workflows').map((f) => `.github/workflows/${f}`),
    ...readdirSync('scripts')
      .filter((f) => /\.(plist|sh)$/.test(f))
      .map((f) => `scripts/${f}`),
  ]
  expect(sitios.length).toBeGreaterThan(20)
  for (const f of sitios)
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/ciudad:pasadas|ciudad-gemela-pasadas/)
})

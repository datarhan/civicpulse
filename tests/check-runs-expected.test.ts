import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { EXPECTED_PASSES, overduePasses, unrealExpectations } from '../scripts/check-runs'
import { CONSTANCIA_COLA_VACIA } from '../src/scraper/extraccion-pendiente'
import type { RunManifest } from '../src/scraper/run-manifest'

const HOUR = 3600_000
const NOW = Date.parse('2026-08-11T12:00:00.000Z')

const manifest = (script: string, hoursAgo: number): RunManifest =>
  ({
    script,
    runId: `${script}-${hoursAgo}`,
    startedAt: new Date(NOW - hoursAgo * HOUR).toISOString(),
    endedAt: new Date(NOW - hoursAgo * HOUR + 1000).toISOString(),
    backend: null,
    model: null,
    attempted: 1,
    judged: 1,
    neverAttempted: 0,
    skipped: {},
    outcome: {},
    llm: { calls: 0, promptTokens: 0, completionTokens: 0, errors: 0 },
    exitCode: 0,
  }) as unknown as RunManifest

const daily = [{ script: 'nightly', everyHours: 48, scheduler: 'un cron' }]

describe('overduePasses', () => {
  /**
   * The defect this exists for. On 2026-08-11 `extract-pleno-claims` had last
   * run on 08-03 — the morning the cron began deferring because it could not
   * reach the keychain — and `check:runs` reported the absence and exited 0.
   * Nine days with no transcription, no extraction and no findings, while
   * `monitor:health` printed «✓ sin avisos» because it measures source
   * freshness and the deterministic scrapers kept running.
   */
  it('reports a scheduled pass that has not run in nine days', () => {
    const out = overduePasses([manifest('nightly', 193)], daily, NOW)
    expect(out).toHaveLength(1)
    expect(out[0].script).toBe('nightly')
    expect(Math.floor(out[0].hoursAgo!)).toBe(193)
  })

  it('is quiet for a pass that ran inside its budget', () => {
    expect(overduePasses([manifest('nightly', 20)], daily, NOW)).toEqual([])
  })

  /** One missed night is quiet, two are loud — that is what the slack is for. */
  it.each([
    ['one missed night', 30, 0],
    ['two missed nights', 50, 1],
  ])('%s → %i overdue', (_label, hoursAgo, expected) => {
    expect(overduePasses([manifest('nightly', hoursAgo)], daily, NOW)).toHaveLength(expected)
  })

  it('reads the NEWEST run, not the first one it finds', () => {
    const out = overduePasses([manifest('nightly', 200), manifest('nightly', 3)], daily, NOW)
    expect(out).toEqual([])
  })

  /** Never having run at all is the loudest case, not an exemption. */
  it('reports a pass with no manifest ever', () => {
    const out = overduePasses([manifest('otra-cosa', 1)], daily, NOW)
    expect(out).toHaveLength(1)
    expect(out[0].lastRun).toBeNull()
    expect(out[0].hoursAgo).toBeNull()
  })

  it('ignores runs of other scripts entirely', () => {
    expect(overduePasses([manifest('otra-cosa', 500)], [], NOW)).toEqual([])
  })
})

/**
 * El 26-12-2026 la extracción llevaba 226 h «vencida». Había corrido el 21 y el
 * 24, con el modelo contestando y la cola en cero: no tenía sesión que extraer,
 * así que el extractor no arrancó y no quedó manifiesto. «Miró y no había nada»
 * se leía como «no corrió».
 */
describe('overduePasses con constancia de cola vacía', () => {
  const conCola = [{ ...daily[0], constancia: 'nightly-cola' }]

  it('una cola vacía medida dentro del plazo no es una pasada perdida', () => {
    const out = overduePasses(
      [manifest('nightly', 226), { ...manifest('nightly-cola', 20), owed: 0 }],
      conCola,
      NOW,
    )
    expect(out).toEqual([])
  })

  it('una constancia vieja no la salva, y cuenta desde ella', () => {
    const out = overduePasses(
      [manifest('nightly', 226), { ...manifest('nightly-cola', 60), owed: 0 }],
      conCola,
      NOW,
    )
    expect(out).toHaveLength(1)
    expect(Math.floor(out[0].hoursAgo!)).toBe(60)
  })

  it.each([
    ['con trabajo pendiente', { owed: 1 }],
    ['sin decir cuánto había', {}],
    ['que salió con error', { owed: 0, exitCode: 1 }],
  ])('una constancia %s no acredita nada', (_n, extra) => {
    const out = overduePasses(
      [manifest('nightly', 226), { ...manifest('nightly-cola', 1), ...extra }],
      conCola,
      NOW,
    )
    expect(out).toHaveLength(1)
    expect(Math.floor(out[0].hoursAgo!)).toBe(226)
  })

  it('sin declararla en la tabla, la constancia de otro no cuenta', () => {
    const cola = { ...manifest('nightly-cola', 1), owed: 0 }
    expect(overduePasses([manifest('nightly', 226), cola], daily, NOW)).toHaveLength(1)
  })
})

describe('unrealExpectations', () => {
  /**
   * A typo in the table would be indistinguishable from a pass that never
   * runs, and would red the build forever for a reason nobody could act on —
   * which is how a check gets switched off.
   */
  it('catches an expectation naming a script that never wrote a manifest', () => {
    expect(
      unrealExpectations(
        [manifest('nightly', 1)],
        [{ script: 'nihgtly', everyHours: 48, scheduler: 'un cron' }],
      ),
    ).toEqual(['nihgtly'])
  })

  it('accepts one that has run at some point, however long ago', () => {
    expect(unrealExpectations([manifest('nightly', 5000)], daily)).toEqual([])
  })
})

describe('EXPECTED_PASSES, as shipped', () => {
  /**
   * Only instrumented passes may be listed. `verify:pleno-claims` and the
   * whole press-lab chain are deliberately absent: they do not call
   * `startRun`, so listing them would be permanently overdue.
   *
   * Checked against the SOURCE, not against the manifests on this disk.
   * `.run-manifests/` is gitignored, so a manifest-based assertion passes on
   * the laptop and fails in CI — measured: with the directory moved aside,
   * this test went red and `check:runs` exited 2. Reading the script is both
   * checkout-independent and the stronger claim.
   */
  it('names only scripts that exist and call startRun', () => {
    expect(EXPECTED_PASSES.length).toBeGreaterThan(0)
    for (const e of EXPECTED_PASSES) {
      const path = resolve(`scripts/${e.script}.ts`)
      expect(existsSync(path), `${e.script}: no existe scripts/${e.script}.ts`).toBe(true)
      expect(
        readFileSync(path, 'utf8').includes('startRun('),
        `${e.script}: no está instrumentado (no llama a startRun)`,
      ).toBe(true)
    }
  })

  it('la constancia declarada es la que escribe extraccion-pendiente', () => {
    const conConstancia = EXPECTED_PASSES.filter((e) => e.constancia)
    expect(conConstancia.map((e) => e.script)).toEqual(['extract-pleno-claims'])
    expect(conConstancia[0].constancia).toBe(CONSTANCIA_COLA_VACIA)
    expect(readFileSync(resolve('scripts/extraccion-pendiente.ts'), 'utf8')).toContain(
      'startRun(CONSTANCIA_COLA_VACIA',
    )
    // Ni el del extractor (daría por resuelto un fallo suyo) ni el de un script.
    expect(existsSync(resolve(`scripts/${CONSTANCIA_COLA_VACIA}.ts`))).toBe(false)
  })

  it('una ventana con sólo una constancia sigue siendo «no instrumented runs»', () => {
    const dir = mkdtempSync(join(tmpdir(), 'check-runs-'))
    try {
      const hace = (h: number) => new Date(Date.now() - h * HOUR).toISOString()
      const pon = (script: string, h: number, extra = {}) =>
        writeFileSync(
          join(dir, `${script}.json`),
          JSON.stringify({ ...manifest(script, 0), startedAt: hace(h), ...extra }),
        )
      for (const e of EXPECTED_PASSES) pon(e.script, 100)
      pon('extract-pleno-claims', 226)
      pon(CONSTANCIA_COLA_VACIA, 1, { owed: 0 })
      const r = spawnSync(
        resolve('node_modules/.bin/tsx'),
        [resolve('scripts/check-runs.ts'), '--since', '6'],
        { encoding: 'utf8', env: { ...process.env, CI: '', RUN_MANIFEST_DIR: dir } },
      )
      expect(r.stdout).toMatch(/no instrumented runs/)
      expect(r.stdout).toMatch(/0 vencida\(s\)/)
      expect(r.status, r.stderr).toBe(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)

  /** The positive control for the line above: a real script that is NOT instrumented. */
  it('and that check can tell the difference', () => {
    expect(readFileSync(resolve('scripts/verify-pleno-claims.ts'), 'utf8')).not.toContain(
      'startRun(',
    )
  })

  it('gives every pass real slack over its nominal period', () => {
    for (const e of EXPECTED_PASSES) {
      expect(e.everyHours, `${e.script}`).toBeGreaterThanOrEqual(24)
      expect(e.scheduler.trim().length, `${e.script} no dice quién lo lanza`).toBeGreaterThan(5)
    }
  })
})

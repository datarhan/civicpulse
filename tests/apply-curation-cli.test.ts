import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

import { TSX_DIRECTO } from './setup/tsx-directo'

/** Una réplica la publica su orden, que mira la veda; nunca un borrador de la cola. */
it('apply-curation publica el borrador sin la réplica que traiga', () => {
  const d = mkdtempSync(join(tmpdir(), 'curacion-'))
  try {
    mkdirSync(join(d, 'public/data'), { recursive: true })
    mkdirSync(join(d, 'editorial'))
    const HALLAZGOS = join(d, 'public/data/pleno-findings.json')
    const snap = JSON.parse(readFileSync(resolve('public/data/pleno-findings.json'), 'utf8'))
    const [modelo] = snap.items
    writeFileSync(HALLAZGOS, JSON.stringify({ ...snap, items: [] }))
    const response = {
      from: 'PSOE',
      quote: 'Una respuesta que nadie ha aprobado como réplica.',
      respondedAt: '2026-12-01',
    }
    writeFileSync(
      join(d, 'editorial/auto-curation-queue-pending-measurement.json'),
      JSON.stringify({ items: [{ ref: 'r1', finding: { ...modelo, response }, checks: [] }] }),
    )
    writeFileSync(
      join(d, 'editorial/curation-decisions.json'),
      JSON.stringify({
        decisions: [{ ref: 'r1', telegram_user_id: 1, decision: 'approve', note: null }],
      }),
    )
    const r = spawnSync(process.execPath, [...TSX_DIRECTO, resolve('scripts/apply-curation.ts')], {
      cwd: d,
      encoding: 'utf8',
    })
    expect(r.status, r.stderr).toBe(0)
    const texto = readFileSync(HALLAZGOS, 'utf8')
    const [publicado] = JSON.parse(texto).items
    expect(publicado.id).toBe(modelo.id)
    expect(publicado.response ?? null).toBeNull()
    expect(texto).not.toContain(response.quote)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})

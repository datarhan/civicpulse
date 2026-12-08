/**
 * El backend claude-code es la sesión de `claude` ($0), nunca una clave del entorno.
 *
 * Los planificadores cargan el `.env` con `set -a`, y `claude -p` prefiere una
 * ANTHROPIC_API_KEY del entorno a su sesión. El 07-12-2026 esa clave estaba
 * rechazada y dos pasadas de /hallazgos salieron DEGRADADAS con «Invalid API
 * key · Fix external API key». La extracción se protegía con
 * `env -u ANTHROPIC_API_KEY` en el guion; cualquier otra llamada claude-code
 * (auto-curación, atribución, votos) heredaba la clave. Con la clave válida el
 * fallo es otro y peor: lo que se rotula $0 se cobra por token.
 *
 * El modelo falso es lo único falso: un `claude` en disco que apunta si vio la clave.
 */
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { callLLM, loadConfigFromEnv, resetBudget, type ClientConfig } from '../../src/llm/client'

let caja = ''

beforeEach(() => {
  caja = mkdtempSync(join(tmpdir(), 'claude-sin-clave-'))
  resetBudget(1_000_000)
})

afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(caja, { recursive: true, force: true })
})

function claudeQueApunta(): string {
  const bin = join(caja, 'claude')
  const sobre = JSON.stringify({
    is_error: false,
    structured_output: { reply: 'ok' },
    total_cost_usd: 0,
    usage: { input_tokens: 1, output_tokens: 1 },
  })
  writeFileSync(
    bin,
    `#!/bin/sh\nprintf '%s' "\${ANTHROPIC_API_KEY-AUSENTE}" > "${caja}/clave"\ncat <<'EOF'\n${sobre}\nEOF\n`,
  )
  chmodSync(bin, 0o755)
  return bin
}

describe('callLLM · claude-code no hereda ANTHROPIC_API_KEY', () => {
  it('lanza claude sin la clave aunque el proceso la tenga', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-rechazada')
    const config: ClientConfig = {
      ...loadConfigFromEnv(),
      backend: 'claude-code',
      claudeCodeBin: claudeQueApunta(),
      claudeCodeModel: 'sonnet',
      zeroCostOnly: true,
      cacheDir: join(caja, 'cache'),
    }
    const r = await callLLM({
      systemPrompt: 's',
      userPrompt: 'u',
      maxRetries: 0,
      config,
      promptVersion: 'sin-clave-v1',
      schema: z.object({ reply: z.string() }),
      input: { id: 'x' },
    })
    expect(r).toEqual({ reply: 'ok' }) // control: contestó el claude falso
    expect(readFileSync(join(caja, 'clave'), 'utf8')).toBe('AUSENTE')
    expect(process.env.ANTHROPIC_API_KEY).toBe('sk-ant-rechazada') // el proceso no se toca
  })
})

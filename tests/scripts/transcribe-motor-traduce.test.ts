import { describe, it, expect, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Los motores locales no transcriben un pleno: lo traducen.
 *
 * `mlx` y `local` corren large-v3 con `language='es'`, y lo dicho en valenciano
 * sale en castellano. La puerta `literal-traducido` no lo ve, porque necesita una
 * transcripción mejor de la misma sesión con la que comparar. La cabecera de
 * scripts/lib/motor-transcripcion.sh lleva la medida.
 *
 * Se ejecutan los guiones DE VERDAD, con un `npx` falso delante que falla: lo
 * primero que hacen tras la guarda es pedirle el vídeo, así que «video
 * resolution failed» es la señal de que la guarda dejó pasar. Nada toca la red.
 */
const RAIZ = join(__dirname, '../..')
const bin = mkdtempSync(join(tmpdir(), 'motor-'))
writeFileSync(join(bin, 'npx'), '#!/bin/sh\nexit 1\n')
chmodSync(join(bin, 'npx'), 0o755)
afterAll(() => rmSync(bin, { recursive: true, force: true }))

function corre(guion: string, args: string[], env: Record<string, string> = {}) {
  const limpio = { ...process.env }
  delete limpio.WHISPER_ENGINE
  delete limpio.TRANSCRIBE_ALLOW_TRANSLATING
  const r = spawnSync('/bin/bash', [join(RAIZ, guion), ...args], {
    encoding: 'utf8',
    env: { ...limpio, PATH: `${bin}:${process.env.PATH}`, ...env },
  })
  return { rc: r.status, salida: `${r.stdout}${r.stderr}` }
}
const pleno = (env?: Record<string, string>) =>
  corre('scripts/transcribe-pleno.sh', ['no-existe'], env)
const PASO = 'video resolution failed'

describe('transcribe-pleno.sh · un motor que traduce no publica un pleno', () => {
  it.each([
    ['mlx', { WHISPER_ENGINE: 'mlx' }],
    ['local', { WHISPER_ENGINE: 'local' }],
    ['sin motor (el valor por defecto es local)', {}],
    ['una errata, que caía en local sin decirlo', { WHISPER_ENGINE: 'opneai' }],
  ])('rechaza %s antes de buscar el vídeo, y dice qué usar', (_n, env) => {
    const r = pleno(env as Record<string, string>)
    expect(r.rc, r.salida).toBe(2)
    expect(r.salida).not.toContain(PASO)
    expect(r.salida).toContain('WHISPER_ENGINE=openai')
    expect(r.salida).toContain('TRANSCRIBE_ALLOW_TRANSLATING=1')
  })

  it.each(['openai', 'gemini'])('deja pasar %s (el control)', (motor) => {
    expect(pleno({ WHISPER_ENGINE: motor }).salida).toContain(PASO)
  })

  it('deja pasar mlx si quien lo lanza lo pide a sabiendas, y lo avisa', () => {
    const r = pleno({ WHISPER_ENGINE: 'mlx', TRANSCRIBE_ALLOW_TRANSLATING: '1' })
    expect(r.salida).toContain(PASO)
    expect(r.salida).toContain('TRADUCE')
  })

  it('ni la excepción deja pasar una errata', () => {
    const r = pleno({ WHISPER_ENGINE: 'opneai', TRANSCRIBE_ALLOW_TRANSLATING: '1' })
    expect(r.rc).toBe(2)
    expect(r.salida).not.toContain(PASO)
  })
})

describe('transcribe-pleno-batch.sh', () => {
  it('se para al principio, no sesión por sesión', () => {
    const r = corre('scripts/transcribe-pleno-batch.sh', ['--force', '--limit', '1'])
    expect(r.rc, r.salida).toBe(2)
    expect(r.salida).not.toContain('transcribing')
    expect(r.salida).toContain('WHISPER_ENGINE=openai')
  })

  it('--dry-run sigue diciendo qué falta sin elegir motor', () => {
    const r = corre('scripts/transcribe-pleno-batch.sh', ['--force', '--limit', '1', '--dry-run'])
    expect(r.rc, r.salida).toBe(0)
  })
})

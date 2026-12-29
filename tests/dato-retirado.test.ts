import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { speakerMapBacklog } from '../scripts/speaker-map-backlog'
import { DATO_RETIRADO, sesionesConDatosRetirados } from '../src/scraper/dato-retirado'

/**
 * Las sesiones con un dato personal retirado conservan sus huecos y ningún guion
 * las regenera, tampoco si falta su fichero. No dice qué se retiró; sólo cuántos
 * huecos hay: no puede ver una mención que se haya escapado.
 */
const DIR = 'public/data/pleno-transcripts'
const LISTA = sesionesConDatosRetirados()
const huecos = (f: string) => readFileSync(join(DIR, f), 'utf8').split(DATO_RETIRADO).length - 1

describe('datos personales retirados de las transcripciones', () => {
  it('la lista y los ficheros dicen las mismas sesiones y los mismos huecos', () => {
    const enFicheros = readdirSync(DIR)
      .filter((f) => f.endsWith('.txt') && huecos(f) > 0)
      .map((f) => [f.replace('.txt', ''), huecos(f)])
    expect(LISTA.size).toBeGreaterThan(0)
    expect(Object.fromEntries(enFicheros)).toEqual(Object.fromEntries(LISTA))
  })

  it.each([...LISTA.keys()])('fetch-pleno-actas --force no baja %s, aunque falte', (id) => {
    const dir = mkdtempSync(join(tmpdir(), 'dato-retirado-'))
    mkdirSync(join(dir, DIR), { recursive: true })
    // Un enlace que no resuelve: si la guarda no parase antes, saldría «failed».
    const pleno = { date: '2024-01-01', kind: 'ordinario', link: 'http://127.0.0.1:9/' }
    const items = [id, 'x1'].map((x) => ({ ...pleno, id: x }))
    writeFileSync(join(dir, 'public/data/plenos.json'), JSON.stringify({ items }))
    const corre = (cual: string) =>
      spawnSync(
        process.execPath,
        [
          '--import',
          resolve('node_modules/tsx/dist/loader.mjs'),
          resolve('scripts/fetch-pleno-actas.ts'),
          cual,
          '--force',
        ],
        { cwd: dir, encoding: 'utf8' },
      )
    const r = corre(id)
    expect(r.stderr).toContain('no se regenera')
    expect(r.stdout).toContain('failed=0 skipped=1')
    // Y otra sesión sí la intenta: lo que la para es la lista.
    expect(corre('x1').stdout).toContain('failed=1')
  })

  it('transcribe-pleno.sh para antes de bajar el audio', () => {
    const guion = readFileSync('scripts/transcribe-pleno.sh', 'utf8')
    const i = guion.indexOf('# Una transcripción con un dato personal retirado')
    const bloque = guion.slice(i, guion.indexOf('\nfi\n', i) + 4)
    expect(guion.search(/^PLENO_ID=/m)).toBeGreaterThan(0)
    expect(i).toBeGreaterThan(guion.search(/^PLENO_ID=/m))
    expect(i).toBeLessThan(guion.indexOf('downloading audio via yt-dlp'))
    const corre = (id: string, raiz = '.') =>
      spawnSync('/bin/bash', [
        '-c',
        `set -euo pipefail\nPLENO_ID=${id}\nREPO_ROOT=${raiz}\n${bloque}\necho sigue`,
      ])
    for (const id of LISTA.keys()) expect(corre(id).status).toBe(2)
    expect(corre('x1').stdout.toString()).toContain('sigue')
    // Sin lista no se sabe: tampoco sigue.
    expect(corre('x1', '/no-existe').status).toBe(2)
  })

  it('no se mapean sus voces: ni la cola las pone ni el extractor las oye', () => {
    const cola = speakerMapBacklog().map((e) => e.plenoId)
    expect(cola.length).toBeGreaterThan(0)
    for (const id of LISTA.keys()) {
      expect(cola).not.toContain(id)
      const r = spawnSync(
        process.execPath,
        [
          '--import',
          resolve('node_modules/tsx/dist/loader.mjs'),
          'scripts/extract-speaker-map.ts',
          id,
        ],
        { encoding: 'utf8', env: { ...process.env, SPEAKER_MAP_BACKEND: '', GEMINI_API_KEY: '' } },
      )
      expect(r.stderr).toContain('no se oye otra vez')
      expect(r.status).toBe(2)
    }
  })

  it('la cola de la tubería no la pone aunque falte su fichero', () => {
    const guion = readFileSync('scripts/hallazgos-pipeline.sh', 'utf8')
    const programa = guion.match(/TARGETS=\$\(TRANSCRIBE_BLOCKLIST[^']*'([^']+)'\s*\)/)?.[1] ?? ''
    expect(programa).toContain('pleno-videos.json')
    const dir = mkdtempSync(join(tmpdir(), 'dato-retirado-cola-'))
    mkdirSync(join(dir, DIR), { recursive: true })
    mkdirSync(join(dir, 'scripts/lib'), { recursive: true })
    const lista = 'scripts/lib/sesiones-con-datos-retirados.txt'
    copyFileSync(lista, join(dir, lista))
    const ids = [...LISTA.keys(), 'x1']
    const pon = (f: string, items: object[]) =>
      writeFileSync(join(dir, 'public/data', f), JSON.stringify({ items }))
    pon('plenos.json', ids.map((id) => ({ id, date: '2024-01-01' }))) // prettier-ignore
    pon('pleno-videos.json', [{ plenoDate: '2024-01-01' }])
    const r = spawnSync(process.execPath, ['-e', programa], { cwd: dir, encoding: 'utf8' })
    expect(r.stderr).toBe('')
    expect(r.stdout).toBe('x1')
  })
})

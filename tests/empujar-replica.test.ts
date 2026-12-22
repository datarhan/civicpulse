import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

/** `scripts/empujar-replica.sh` con git de verdad: un remoto y dos clones, sin red. */
const GUION = resolve('scripts/empujar-replica.sh')
const temporales: string[] = []
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

const env: NodeJS.ProcessEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'x',
  GIT_AUTHOR_EMAIL: 'x@x',
  GIT_COMMITTER_NAME: 'x',
  GIT_COMMITTER_EMAIL: 'x@x',
}
for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GITHUB_REF_NAME']) delete env[k]

function monta() {
  const d = mkdtempSync(join(tmpdir(), 'empujar-'))
  temporales.push(d)
  const git = (donde: string, ...a: string[]) =>
    execFileSync('git', a, { cwd: join(d, donde), env, encoding: 'utf8', stdio: 'pipe' }).trim()
  const comitea = (donde: string, fichero: string, texto: string) => {
    writeFileSync(join(d, donde, fichero), texto)
    git(donde, 'add', fichero)
    git(donde, 'commit', '-q', '-m', `${donde}: ${fichero}`)
  }
  git('.', 'init', '-q', '--bare', '-b', 'main', 'remoto.git')
  git('.', 'clone', '-q', 'remoto.git', 'otro')
  git('otro', 'checkout', '-q', '-B', 'main')
  comitea('otro', 'replicas.json', 'inicio\n')
  git('otro', 'push', '-q', 'origin', 'main')
  git('.', 'clone', '-q', 'remoto.git', 'ingesta')
  comitea('ingesta', 'replicas.json', 'la réplica\n')

  mkdirSync(join(d, 'bin'))
  const log = join(d, 'gh.log')
  writeFileSync(join(d, 'bin/gh'), `#!/bin/sh\necho "$@" >> "${log}"\n`, { mode: 0o755 })
  const empuja = () => {
    const r = spawnSync('bash', [GUION], {
      cwd: join(d, 'ingesta'),
      encoding: 'utf8',
      env: { ...env, PATH: `${join(d, 'bin')}:${env.PATH}`, ISSUE_NUMBER: '7', ESPERA: '0' },
    })
    return {
      codigo: r.status,
      salida: `${r.stdout}${r.stderr}`,
      comentarios: existsSync(log) ? readFileSync(log, 'utf8') : '',
    }
  }
  const publicado = (f: string) => git('remoto.git', 'show', `main:${f}`)
  return { d, git, comitea, empuja, publicado }
}

describe('empujar-replica.sh', () => {
  it('empuja, y no comenta nada', () => {
    const m = monta()
    const r = m.empuja()
    expect(r.codigo, r.salida).toBe(0)
    expect(m.publicado('replicas.json')).toBe('la réplica')
    expect(r.comentarios).toBe('')
  })

  it('si main se ha movido, rebasa y publica las dos cosas', () => {
    const m = monta()
    m.comitea('otro', 'nocturna.json', 'datos\n')
    m.git('otro', 'push', '-q', 'origin', 'main')
    // Con algo sin comitear en el árbol, como deja `npm ci` o un derivado.
    writeFileSync(join(m.d, 'ingesta/replicas.json'), 'la réplica\nsin comitear\n')
    const r = m.empuja()
    expect(r.codigo, r.salida).toBe(0)
    expect(m.publicado('replicas.json')).toBe('la réplica')
    expect(m.publicado('nocturna.json')).toBe('datos')
    expect(r.comentarios).toBe('')
  })

  it('si choca, no fuerza nada: sale con 1 y lo dice en el issue', () => {
    const m = monta()
    m.comitea('otro', 'replicas.json', 'otra réplica\n')
    m.git('otro', 'push', '-q', 'origin', 'main')
    const r = m.empuja()
    expect(r.codigo).toBe(1)
    expect(m.publicado('replicas.json')).toBe('otra réplica')
    expect(existsSync(join(m.d, 'ingesta/.git/rebase-merge'))).toBe(false)
    expect(r.comentarios).toContain('issue comment 7')
    expect(r.comentarios).toContain('No se ha publicado: otro cambio')
    expect(r.comentarios).toContain('leerla otra vez')
  })

  it('si nunca lo aceptan, para a los cinco intentos y lo dice', () => {
    const m = monta()
    mkdirSync(join(m.d, 'remoto.git/hooks'), { recursive: true })
    writeFileSync(join(m.d, 'remoto.git/hooks/pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    const r = m.empuja()
    expect(r.codigo).toBe(1)
    expect(r.salida.match(/::warning::empujón/g)).toHaveLength(5)
    expect(m.publicado('replicas.json')).toBe('inicio')
    expect(r.comentarios.match(/No se ha publicado/g)).toHaveLength(1)
  })
})

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { PROMESAS, SALIDA_VEDA } from '../scripts/lib/veda'
import { TSX_DIRECTO } from './setup/tsx-directo'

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
    mkdirSync(dirname(join(d, donde, fichero)), { recursive: true })
    writeFileSync(join(d, donde, fichero), texto)
    git(donde, 'add', fichero)
    git(donde, 'commit', '-q', '-m', `${donde}: ${fichero}`)
  }
  git('.', 'init', '-q', '--bare', '-b', 'main', 'remoto.git')
  git('.', 'clone', '-q', 'remoto.git', 'otro')
  git('otro', 'checkout', '-q', '-B', 'main')
  comitea('otro', 'replicas.json', 'inicio\n')
  comitea('otro', PROMESAS, JSON.stringify({ frozenUntil: null }))
  git('otro', 'push', '-q', 'origin', 'main')
  git('.', 'clone', '-q', 'remoto.git', 'ingesta')
  comitea('ingesta', 'replicas.json', 'la réplica\n')

  mkdirSync(join(d, 'bin'))
  const log = join(d, 'gh.log')
  writeFileSync(join(d, 'bin/gh'), `#!/bin/sh\necho "$@" >> "${log}"\n`, { mode: 0o755 })
  // `npx tsx <guion> …`, con el tsx de aquí.
  writeFileSync(
    join(d, 'bin/npx'),
    `#!/bin/sh\nshift\nexec "${process.execPath}" ${TSX_DIRECTO.map((a) => `"${a}"`).join(' ')} "$@"\n`,
    { mode: 0o755 },
  )
  const empuja = (extra: NodeJS.ProcessEnv = {}, ...args: string[]) => {
    const r = spawnSync('bash', [GUION, ...args], {
      cwd: join(d, 'ingesta'),
      encoding: 'utf8',
      env: {
        ...env,
        PATH: `${join(d, 'bin')}:${env.PATH}`,
        ISSUE_NUMBER: '7',
        ESPERA: '0',
        ...extra,
      },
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

  it.each([
    ['empieza la veda', JSON.stringify({ frozenUntil: '2999-06-06' }), SALIDA_VEDA],
    ['no se puede saber si la hay', '{', 1],
  ])('si mientras tanto %s, no empuja y lo dice', (_que, promesas, codigo) => {
    const m = monta()
    m.comitea('otro', PROMESAS, promesas)
    m.git('otro', 'push', '-q', 'origin', 'main')
    const antes = m.git('remoto.git', 'rev-parse', 'main')
    // La copia de trabajo no cuenta: cuenta lo que hay en main.
    writeFileSync(join(m.d, 'ingesta/otro.txt'), 'sin comitear')
    const r = m.empuja()
    expect(r.codigo, r.salida).toBe(codigo)
    expect(m.git('remoto.git', 'rev-parse', 'main')).toBe(antes)
    expect(r.comentarios.match(/No se ha publicado/g)).toHaveLength(1)
    expect(r.comentarios).toContain('issue comment 7')
    expect(r.comentarios.includes('Acaba de empezar el periodo electoral')).toBe(
      codigo === SALIDA_VEDA,
    )
    expect(r.comentarios).toMatch(/le(er|erla) otra vez/)
  })

  // `npm run pleno-vote` no mira la veda, y el empujón no añade una regla que no hay.
  const VOTOS = 'public/data/pleno-votes.json'
  const conVotos = (...items: object[]) => {
    const m = monta()
    m.comitea('otro', VOTOS, JSON.stringify({ items }))
    return m
  }
  const DEL_VOTO = { PLENO_ID: 'k4olcs', ITEM: '6' }

  it('con «voto», la veda de main no lo para, y si choca habla del formulario', () => {
    const m = conVotos({ plenoId: 'k4olcs', itemNumber: 7 }, { plenoId: 'otro', itemNumber: 6 })
    m.comitea('otro', PROMESAS, JSON.stringify({ frozenUntil: '2999-06-06' }))
    m.git('otro', 'push', '-q', 'origin', 'main')
    const r = m.empuja(DEL_VOTO, 'voto')
    expect(r.codigo, r.salida).toBe(0)
    expect(m.publicado('replicas.json')).toBe('la réplica')
    expect(r.comentarios).toBe('')

    const n = conVotos()
    n.comitea('otro', 'replicas.json', 'otra cosa\n')
    n.git('otro', 'push', '-q', 'origin', 'main')
    const choca = n.empuja(DEL_VOTO, 'voto')
    expect(choca.codigo).toBe(1)
    expect(choca.comentarios).toContain('No se ha publicado: otro cambio')
    expect(choca.comentarios).toContain('leerlo otra vez entero')
    expect(choca.comentarios).not.toContain('réplica')
    expect(n.empuja({}, 'otra').codigo).toBe(2)
  })

  it.each([
    [
      'ya tiene ese voto',
      JSON.stringify({ items: [{ plenoId: 'k4olcs', itemNumber: 6 }] }),
      /ya está publicada.*#rectificacion/,
    ],
    ['no se puede leer', '{', /no se ha podido comprobar si esa votación ya está publicada/],
  ])('con «voto», si main %s, no empuja aunque no choque', (_que, votos, motivo) => {
    const m = monta()
    m.comitea('otro', VOTOS, votos)
    m.git('otro', 'push', '-q', 'origin', 'main')
    const antes = m.git('remoto.git', 'rev-parse', 'main')
    const r = m.empuja(DEL_VOTO, 'voto')
    expect(r.codigo, r.salida).toBe(1)
    expect(m.git('remoto.git', 'rev-parse', 'main')).toBe(antes)
    expect(r.comentarios).toMatch(motivo)
    expect(r.comentarios.match(/No se ha publicado/g)).toHaveLength(1)
  })

  it('empuja la rama que tiene puesta, y no la del evento', () => {
    const m = monta()
    m.git('ingesta', 'branch', 'de-otro-sitio')
    const r = m.empuja({ GITHUB_REF_NAME: 'de-otro-sitio' })
    expect(r.codigo, r.salida).toBe(0)
    expect(m.publicado('replicas.json')).toBe('la réplica')
    expect(m.git('remoto.git', 'branch', '--list', 'de-otro-sitio')).toBe('')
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

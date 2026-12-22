import { afterEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load } from 'js-yaml'

/**
 * ¿Qué hace `cesel-entrega.yml` cuando GitHub no le deja abrir la PR?
 *
 * El 14-12-2026 trajo la entrega de 2025, la comprobó, empujó la rama y murió en
 * `gh pr create`: el repositorio no permite a Actions crear PRs. El lunes
 * siguiente la rama ya existía, nadie lo miraba, y volvió a bajar los 45 MB para
 * morir en el push. El desenlace era un rojo sin explicación.
 *
 * Se ejecutan los guiones de verdad, sacados del YAML, con `bash -e` como el
 * runner y `git` y `gh` falsos.
 */
const pasos = load(
  readFileSync(join(__dirname, '..', '.github', 'workflows', 'cesel-entrega.yml'), 'utf8'),
).jobs.entrega.steps
const paso = (nombre) => {
  const p = pasos.find((s) => s.name === nombre)
  if (!p) throw new Error(`el workflow ya no tiene un paso «${nombre}»`)
  return p.run
}

const cajas = []
afterEach(() => cajas.splice(0).forEach((c) => rmSync(c, { recursive: true, force: true })))

function correr(guion, { gh = '', git = '' }) {
  const d = mkdtempSync(join(tmpdir(), 'cesel-'))
  cajas.push(d)
  for (const [nombre, cuerpo] of Object.entries({ gh, git })) {
    const ruta = join(d, nombre)
    writeFileSync(ruta, `#!/usr/bin/env bash\necho "${nombre} $*" >> "${d}/llamadas"\n${cuerpo}\n`)
    chmodSync(ruta, 0o755)
  }
  // El guion lee /tmp/guardas.txt, que en el runner escribe el paso anterior.
  const guardas = join(d, 'guardas.txt')
  writeFileSync(guardas, '### check:indicadores\n-> OK\n')
  const r = spawnSync('bash', ['-e', '-c', guion.replaceAll('/tmp/guardas.txt', guardas)], {
    encoding: 'utf8',
    env: {
      PATH: `${d}:${process.env.PATH}`,
      TMPDIR: d,
      GITHUB_OUTPUT: join(d, 'salida'),
      GITHUB_STEP_SUMMARY: join(d, 'resumen'),
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'datarhan/civicpulse',
      NUEVAS: '2025',
      RAMA: 'cesel-entrega-2025',
      ROJAS: '',
    },
  })
  const leer = (f) => (existsSync(join(d, f)) ? readFileSync(join(d, f), 'utf8') : '')
  return { ...r, salida: leer('salida'), resumen: leer('resumen'), llamadas: leer('llamadas') }
}

const ENLACE = 'https://github.com/datarhan/civicpulse/pull/new/cesel-entrega-2025'

describe('cesel-entrega: ¿ya hay una PR abierta?', () => {
  const guion = paso('¿Ya hay una PR abierta para esto?')

  it('sin rama ni PR, sigue adelante', () => {
    const r = correr(guion, {})
    expect(r.status, r.stderr).toBe(0)
    expect(r.salida).toMatch(/^ya=no$/m)
  })

  it('con la PR abierta, no abre otra y sale en verde', () => {
    const r = correr(guion, { gh: 'echo 632', git: 'echo "abc refs/heads/cesel-entrega-2025"' })
    expect(r.status, r.stderr).toBe(0)
    expect(r.salida).toMatch(/^ya=si$/m)
  })

  it('con la rama empujada y sin PR, se para antes de descargar y dice dónde abrirla', () => {
    const r = correr(guion, { git: 'echo "abc refs/heads/cesel-entrega-2025"' })
    expect(r.status).toBe(1)
    expect(r.salida).not.toMatch(/^ya=/m)
    expect(r.stdout).toContain('::error::')
    expect(r.stdout).toContain(ENLACE)
  })

  it.each([
    ['las PR', { gh: 'exit 1', git: 'echo "abc refs/heads/cesel-entrega-2025"' }],
    ['la rama', { git: 'exit 128' }],
  ])('si no se puede consultar %s, se para sin decir que no hay', (_que, falsos) => {
    const r = correr(guion, falsos)
    expect(r.status).toBe(1)
    expect(r.salida).not.toMatch(/^ya=/m)
    expect(r.stdout).toContain('::error::No se pudo consultar')
    expect(r.stdout).not.toContain('no tiene PR')
  })
})

describe('cesel-entrega: abrir la PR', () => {
  const guion = paso('Abrir la PR')
  // `git diff --cached --quiet` sale 1 cuando hay cambios que comitear.
  const git = '[ "$1" = diff ] && exit 1\nexit 0'

  it('si GitHub la abre, sale en verde', () => {
    const r = correr(guion, { git })
    expect(r.status, r.stderr).toBe(0)
    expect(r.llamadas).toMatch(/gh pr create .*--head cesel-entrega-2025/)
  })

  it('si GitHub la niega, sale en rojo con el enlace y guarda el veredicto en el resumen', () => {
    const r = correr(guion, { git, gh: 'echo "not permitted to create" >&2; exit 1' })
    expect(r.status).toBe(1)
    expect(r.stdout).toContain('::error::')
    expect(r.stdout).toContain(ENLACE)
    expect(r.resumen).toContain('check:indicadores')
  })
})

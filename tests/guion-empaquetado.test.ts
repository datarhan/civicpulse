/**
 * Un guion empaquetado es el guion de hoy, y hace lo mismo que con tsx.
 *
 * Las pruebas de las ingestas y de la veda lanzan así las órdenes de réplica: si el
 * paquete fuera otra cosa, o uno viejo, seguirían en verde midiendo lo que no es.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import { NODE_DE_LOS_PASOS, empaqueta } from './setup/guion-empaquetado'
import { TSX_DIRECTO } from './setup/tsx-directo'

const dir = mkdtempSync(join(tmpdir(), 'guion-empaquetado-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const lanza = (programa: string, ...args: string[]) => {
  const { stdout, stderr, status } = spawnSync(programa, args, { cwd: dir, encoding: 'utf8' })
  return { stdout, stderr, status }
}

const GUION = join(dir, 'guion.ts')
const escribe = (n: number) => {
  writeFileSync(join(dir, 'util.ts'), `export const doble = (n: number): number => n * ${n}\n`)
  writeFileSync(
    GUION,
    `import { doble } from './util'
interface Salida { argv: string[]; doble: number }
const salida: Salida = { argv: process.argv.slice(2), doble: doble(21) }
console.log(JSON.stringify(salida))
console.error('por stderr')
process.exit(7)
`,
  )
}
escribe(2)
const primero = empaqueta([GUION])(GUION)
// Lo que cambia es un módulo del guion, y no el guion.
escribe(3)
const segundo = empaqueta([GUION])(GUION)

describe('empaqueta', () => {
  const ARGV = ['posicional', '--dry-run', 'con espacios']

  it('compila la fuente de ahora, y no una copia de antes', () => {
    expect(JSON.parse(lanza(process.execPath, primero).stdout).doble).toBe(42)
    expect(JSON.parse(lanza(process.execPath, segundo).stdout).doble).toBe(63)
  })

  it('da lo mismo que tsx: salida, errores y código', () => {
    const r = lanza(process.execPath, segundo, ...ARGV)
    expect(r.status).toBe(7)
    expect(JSON.parse(r.stdout).argv).toEqual(ARGV)
    expect(r).toEqual(lanza(process.execPath, ...TSX_DIRECTO, GUION, ...ARGV))
  })

  const DE_VERDAD = ['scripts/ingesta-replica.ts', 'scripts/reply-resultado.ts']
  const paquete = empaqueta(DE_VERDAD)
  it.each(DE_VERDAD)('también con uno del repositorio: %s', (guion) => {
    const r = lanza(process.execPath, paquete(guion))
    expect(r.status).toBeGreaterThan(0)
    expect(r.stderr).not.toBe('')
    expect(r).toEqual(lanza(process.execPath, ...TSX_DIRECTO, resolve(guion)))
  })

  it('se niega si un módulo mira su propia ruta, y no da un guion que no compiló', () => {
    writeFileSync(join(dir, 'ruta.ts'), 'export const aqui = import.meta.url\n')
    const mira = join(dir, 'mira.ts')
    writeFileSync(mira, `import { aqui } from './ruta'\nconsole.log(aqui)\n`)
    expect(() => empaqueta([mira])).toThrow(/ruta\.ts mira su propia ruta/)
    expect(() => paquete('scripts/pleno-vote.ts')).toThrow(/no se ha empaquetado/)
    expect(existsSync(paquete(DE_VERDAD[0]))).toBe(true)
  })
})

describe('el `node` de los pasos', () => {
  const NODE = join(dir, 'node')
  writeFileSync(NODE, NODE_DE_LOS_PASOS, { mode: 0o755 })
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\n$/

  it('da una marca como la de Node, y otra cada vez', () => {
    const marcas = [NODE, NODE, process.execPath].map((n) => lanza(n, '-p', 'crypto.randomUUID()'))
    for (const m of marcas) expect(m).toEqual({ stdout: m.stdout, stderr: '', status: 0 })
    for (const m of marcas) expect(m.stdout).toMatch(UUID)
    expect(new Set(marcas.map((m) => m.stdout)).size).toBe(3)
  })

  it('lo demás es Node', () => {
    expect(lanza(NODE, '-p', '6 * 7').stdout).toBe('42\n')
    expect(lanza(NODE, '-e', 'process.exit(5)', 'crypto.randomUUID()').status).toBe(5)
  })
})

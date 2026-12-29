import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

/**
 * Los tres barridos, corridos de verdad en un repositorio de usar y tirar. El
 * fallo y su medida, en `scripts/lib/ficheros-de-git.ts`.
 */
// Partidas para que los barridos no se paren en este fichero.
const CLAVE = `AIza${'x'.repeat(30)}`
const PRIVADO = `// NLnet\npresentada: { ${'ref'}: '2099-99-0z9' },`

let repo: string
// Un gancho exporta GIT_DIR y GIT_INDEX_FILE: heredados, git miraría el
// repositorio de verdad y no éste.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' })

function pon(ruta: string, texto: string) {
  mkdirSync(dirname(join(repo, ruta)), { recursive: true })
  writeFileSync(join(repo, ruta), texto)
}

function corre(barrido: string, ...args: string[]) {
  const r = spawnSync(
    process.execPath,
    [
      '--import',
      resolve('node_modules/tsx/dist/loader.mjs'),
      resolve(`scripts/check-${barrido}.ts`),
      ...args,
    ],
    { cwd: repo, env, encoding: 'utf8' },
  )
  return { salida: r.status, texto: r.stdout + r.stderr }
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'barridos-'))
  git('init', '-q')
  pon('tests/fixtures/editorial-rastreado-linea-base.txt', '')
  git('add', '.')
})
afterEach(() => rmSync(repo, { recursive: true, force: true }))

const CASOS = [
  ['secrets', 'datos/contraseña.txt', CLAVE],
  ['privado', 'datos/petición.ts', PRIVADO],
  ['editorial', 'editorial/muñoz.md', 'borrador'],
  ['editorial', 'pleno-speakers/sesión.json', '{}'],
  ['editorial', 'EDITORIAL/x.md', 'borrador'],
] as const

describe('barridos previos al commit', () => {
  for (const [barrido, ruta, texto] of CASOS) {
    it(`check:${barrido} para ${ruta}, estampado y rastreado`, () => {
      expect(corre(barrido, '--staged').salida).toBe(0)
      pon(ruta, texto)
      git('add', '-f', ruta)
      for (const args of [['--staged'], []]) {
        const r = corre(barrido, ...args)
        expect(r.salida, r.texto).toBe(1)
        expect(r.texto).toContain(ruta)
      }
    })
  }

  for (const [barrido, ruta, texto] of CASOS.slice(0, 2)) {
    it(`check:${barrido} lee lo que se comitea, no el disco`, () => {
      pon(ruta, texto)
      git('add', ruta)
      pon(ruta, 'limpio')
      expect(corre(barrido, '--staged').salida).toBe(1)
      rmSync(join(repo, ruta))
      expect(corre(barrido, '--staged').salida).toBe(1)
      // Y al revés: lo que sólo está en el disco no se va a comitear.
      pon(ruta, 'limpio')
      git('add', ruta)
      pon(ruta, texto)
      expect(corre(barrido, '--staged').salida).toBe(0)
    })

    it(`check:${barrido} mira también lo modificado, un enlace vuelto fichero y «0:x»`, () => {
      pon('x.txt', 'limpio')
      symlinkSync('x.txt', join(repo, 'enlace.txt'))
      git('add', '.')
      git('-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qm', 'x')
      for (const nombre of ['x.txt', 'enlace.txt', '0:x.txt']) {
        rmSync(join(repo, nombre), { force: true })
        pon(nombre, texto)
        git('add', '.')
        const r = corre(barrido, '--staged')
        expect(r.salida, `${nombre}: ${r.texto}`).toBe(1)
        expect(r.texto).toContain(nombre)
        git('reset', '-q', '--hard')
      }
    })

    it(`check:${barrido} no aprueba un estampado que no puede leer`, () => {
      // Un submódulo: está en el índice y no hay blob que leer.
      git('update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},ajeno`)
      const r = corre(barrido, '--staged')
      expect(r.salida, r.texto).toBe(1)
      expect(r.texto).toContain('ajeno')
      expect(r.texto).not.toMatch(/ 0 (secret|dato)/)
    })
  }
})

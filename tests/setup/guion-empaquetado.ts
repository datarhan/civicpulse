/**
 * Lanzar un guion del repositorio sin que tsx lo traduzca en cada arranque.
 *
 * `TSX_DIRECTO` ya ahorra un Node, pero el que queda carga tsx y traduce los
 * treinta módulos del guion cada vez. Una prueba que ejecuta workflows enteros lo
 * lanza cientos de veces: medido el 23-12-2026, `ingesta-replica.ts` tarda 108 ms
 * en arrancar con tsx y 41 ya empaquetado, y `tests/ingesta-flujos.test.js` lo
 * lanza más de doscientas cincuenta.
 *
 * Es la misma fuente, compilada UNA vez por fichero de prueba y con el esbuild del
 * propio tsx: nada se sustituye, y los paquetes de npm se cargan de node_modules
 * como siempre. Se compila siempre, en una carpeta nueva que se borra al acabar:
 * no hay copia vieja que se pueda leer. `tests/guion-empaquetado.test.ts` lo fija.
 *
 *   const paquete = empaqueta(['scripts/reply-resultado.ts'])
 *   spawnSync(process.execPath, [paquete('scripts/reply-resultado.ts'), ...argv], { … })
 *
 * Lo que cambia es dónde está el fichero, así que un guion que busca algo a partir
 * de su propia ruta (`import.meta.url`) hay que copiarlo a donde toque, y un módulo
 * suyo que lo haga no se puede empaquetar: se niega.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { afterAll } from 'vitest'

const desdeAqui = createRequire(import.meta.url)
const { buildSync } = createRequire(desdeAqui.resolve('tsx'))('esbuild') as {
  buildSync(o: object): { metafile: { inputs: Record<string, unknown> } }
}
const RAIZ = resolve(__dirname, '../..')
const MIRA_SU_RUTA = /\bimport\.meta\b|\b__dirname\b|\b__filename\b|\bprocess\.argv\[1\]/

/** Compila los guiones y devuelve dónde ha quedado cada uno. Se llama fuera de los `it`. */
export function empaqueta(guiones: readonly string[]): (guion: string) => string {
  // Dentro del repositorio, para que `import 'xlsx'` encuentre su node_modules; y no
  // en node_modules/.cache, que en un worktree puede ser el de otro.
  mkdirSync(join(RAIZ, '.cache'), { recursive: true })
  const carpeta = mkdtempSync(join(RAIZ, '.cache/guiones-de-prueba-'))
  afterAll(() => rmSync(carpeta, { recursive: true, force: true }))

  const entradas = [...new Set(guiones.map((g) => resolve(RAIZ, g)))]
  const { metafile } = buildSync({
    absWorkingDir: RAIZ,
    entryPoints: entradas,
    outdir: carpeta,
    entryNames: '[name]',
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    // Como tsx: las funciones conservan su nombre.
    keepNames: true,
    metafile: true,
    logLevel: 'error',
  })
  for (const f of Object.keys(metafile.inputs))
    if (
      !entradas.includes(resolve(RAIZ, f)) &&
      MIRA_SU_RUTA.test(sinComentarios(resolve(RAIZ, f)))
    ) {
      rmSync(carpeta, { recursive: true, force: true })
      throw new Error(`${f} mira su propia ruta: empaquetado buscaría en otro sitio`)
    }

  return (guion) => {
    if (!entradas.includes(resolve(RAIZ, guion))) throw new Error(`${guion} no se ha empaquetado`)
    return join(carpeta, `${basename(guion).replace(/\.ts$/, '')}.mjs`)
  }
}

const sinComentarios = (f: string) =>
  readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')

/**
 * Un `node` para poner delante en el PATH de los pasos de un workflow. Los de las
 * ingestas piden una marca con `node -p 'crypto.randomUUID()'`, un Node entero (23
 * ms) por paso: esa orden, y sólo escrita exactamente así, la contesta la shell. Lo
 * demás va al Node de verdad.
 */
export const NODE_DE_LOS_PASOS = `#!/bin/bash
if [ "$#" = 2 ] && [ "$1" = -p ] && [ "$2" = 'crypto.randomUUID()' ]; then
  h() { printf '%04x' $(((RANDOM << 1) ^ RANDOM)); }
  h; h; printf -- -; h
  printf -- '-4%03x-a%03x-' $((RANDOM & 4095)) $((RANDOM & 4095))
  h; h; h; echo
  exit
fi
exec "${process.execPath}" "$@"
`

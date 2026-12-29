/**
 * Qué ficheros mira un barrido (`check:secrets`, `check:privado`,
 * `check:editorial`) y qué texto lee de cada uno.
 *
 * Las tres partían por líneas lo que lista git. Sin `-z`, git
 * entrecomilla y escapa todo nombre que no sea ASCII, así que un nombre con
 * acento llegaba como `"editorial/mu\303\261oz.md"`: no empezaba por
 * `editorial/` y no se podía abrir. Medido el 2026-12-29: un borrador así y una
 * clave en un fichero así pasaban con salida 0.
 *
 * Y las dos que leen el contenido leían el DISCO. Lo que se comitea es el
 * índice: una clave estampada y borrada después sólo del disco entraba igual,
 * con «0 secretos». De lo estampado se lee el índice.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const git = (args: string[]) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

/** `d`: todo menos lo borrado. Con `ACMR`, un enlace cambiado por un fichero no salía. */
export function ficherosDeGit(soloEstampado: boolean): string[] {
  const args = soloEstampado
    ? ['diff', '--cached', '--name-only', '-z', '--diff-filter=d']
    : ['ls-files', '-z']
  return git(args).split('\0').filter(Boolean)
}

/**
 * El texto que se va a comitear, o el del disco en una auditoría. `null`: no se
 * pudo leer. El `:0:` va entero: con `:` solo, git lee `0:x.txt` como `x.txt`.
 */
export function leerDeGit(ruta: string, soloEstampado: boolean): string | null {
  try {
    return soloEstampado ? git(['cat-file', 'blob', `:0:${ruta}`]) : readFileSync(ruta, 'utf8')
  } catch {
    return null
  }
}

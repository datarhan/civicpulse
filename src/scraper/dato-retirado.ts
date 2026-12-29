/**
 * Una transcripción de la que una persona ha retirado un dato personal no se
 * vuelve a generar sola.
 *
 * `fetch-pleno-actas --force` baja otra vez el PDF y `transcribe-pleno.sh` oye
 * otra vez el audio: los dos traen el texto entero, con lo retirado dentro.
 * `extract-speaker-map.ts` también lo oye, y guarda lo que oye en
 * `pleno-speaker-map/`, que está en el repositorio. Los tres, la cola de mapas y
 * la de `hallazgos-pipeline.sh` consultan antes la lista de
 * `scripts/lib/sesiones-con-datos-retirados.txt`. Es una lista de sesiones y no
 * la marca dentro del fichero porque la cola busca justo las que NO tienen
 * fichero: borrado éste, la marca no pararía a nadie y el texto se publicaría
 * antes de que corriera ninguna prueba. La lista no dice QUÉ se quitó; ni eso ni
 * su huella se guardan, que sería volver a publicarlo.
 *
 * Para rehacer una de estas sesiones: se genera fuera de `public/`, se retira a
 * mano el dato en cada sitio donde salga y sólo entonces se sustituye el
 * fichero, con su número de huecos en la lista. `tests/dato-retirado.test.ts`
 * cuenta los huecos; no puede saber si se escapó una mención.
 */
import { readFileSync } from 'node:fs'

export const DATO_RETIRADO = '[dato personal retirado]'

const LISTA = new URL('../../scripts/lib/sesiones-con-datos-retirados.txt', import.meta.url)

/** Sesión → huecos que tiene que haber en su transcripción. */
export function sesionesConDatosRetirados(): Map<string, number> {
  const filas = readFileSync(LISTA, 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.trim().split(/\s+/))
  return new Map(filas.map(([id, n]) => [id, Number(n)]))
}

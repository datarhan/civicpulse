/**
 * Lo que comparten todas las órdenes que publican una réplica: la lista de
 * cuáles son, la parada por veda electoral y cómo leen un enlace y una fecha.
 *
 * La veda se mira a través de esta lista: `pararReplicaEnVeda` sólo admite una
 * orden que esté en ella, y `tests/replicas-en-veda.test.ts` lanza cada una en
 * veda y fuera de ella. Una orden nueva que escriba una réplica sin pasar por
 * aquí rompe esa prueba.
 */
import { esEnlace, esDia } from '../../src/scraper/resultado-replica'
import { hoyEnMadrid } from '../../src/scraper/rendimiento-plenos'
import { SALIDA_VEDA, vedaActiva } from './veda'

/** Por orden: el guion que la ejecuta y el fichero curado que escribe. */
export const ORDENES_DE_REPLICA = {
  reply: { guion: 'scripts/apply-promise-response.ts', escribe: 'promises.json' },
  'queja-reply': { guion: 'scripts/apply-queja-response.ts', escribe: 'quejas-responses.json' },
  'finding-reply': { guion: 'scripts/apply-finding-response.ts', escribe: 'pleno-findings.json' },
  'competencia-reply': {
    guion: 'scripts/apply-competencia-response.ts',
    escribe: 'competencias.json',
  },
  'journalist-reply': {
    guion: 'scripts/apply-journalist-response.ts',
    escribe: 'journalist-reports.json',
  },
  'indicador-reply': { guion: 'scripts/reply-indicador.ts', escribe: 'eficiencia-findings.json' },
  'resultado-reply': { guion: 'scripts/reply-resultado.ts', escribe: 'resultados-replicas.json' },
  /** Estas dos no son órdenes de package.json, sino opciones de otra. */
  'opinion replica': { guion: 'scripts/opinion.ts', escribe: 'opiniones-editor.json' },
  'roster-correction --reply': {
    guion: 'scripts/apply-officials-correction.ts',
    escribe: 'officials-corrections.json',
  },
} as const satisfies Record<string, { guion: string; escribe: string }>
export type OrdenDeReplica = keyof typeof ORDENES_DE_REPLICA

/** Las órdenes de package.json que hablan de réplicas y no publican ninguna. */
export const NO_PUBLICAN_REPLICA: Readonly<Record<string, string>> = {
  'ingesta:replica': 'lee el issue y pasa los campos a la orden; no escribe en public/data',
  'check:resultados-replicas': 'comprueba las publicadas; no escribe nada',
}

/**
 * Para una orden de réplica si hay veda electoral. /aviso-legal dice que todo el
 * proceso se detiene durante el periodo electoral, y hasta el 22-12-2026 ninguna
 * de estas órdenes lo miraba. Se llama después de mirar los argumentos y antes
 * de leer el fichero que se va a escribir.
 *
 * Los workflows `ingest-*` distinguen `SALIDA_VEDA` para decirle a quien envió la
 * réplica que espera al fin del periodo, y no que la rechazó el validador.
 */
export function pararReplicaEnVeda(orden: OrdenDeReplica, ruta?: string): void {
  let hasta: string | null
  try {
    hasta = vedaActiva(ruta)
  } catch (err) {
    process.stderr.write(`[${orden}] ${(err as Error).message}\n`)
    process.exit(1)
  }
  if (!hasta) return
  process.stderr.write(
    `[${orden}] periodo electoral (LOREG) hasta ${hasta}: no se publica ninguna réplica. ` +
      'Ésta se conserva donde llegó y se puede publicar cuando termine, repitiendo la orden. ' +
      'No se ha escrito nada.\n',
  )
  process.exit(SALIDA_VEDA)
}

/**
 * Un texto ajeno para la salida: sus líneas van sangradas. Actions lee como
 * orden suya cualquier línea que empiece por «::», y la réplica la escribe quien
 * quiere: `::error::…` se leería como un error nuestro.
 */
export const renglones = (texto: string): string =>
  texto.split(/\r\n|[\r\n\u2028\u2029]/).join('\n    ')

/** Un argumento que no es lo que va en su sitio. */
export class ArgumentoMalo extends Error {}

/** El enlace a la fuente, o `undefined` si va en blanco. Una fecha no es un enlace. */
export function enlaceDeFuente(v: string | undefined): string | undefined {
  const url = v?.trim()
  if (!url) return undefined
  if (!esEnlace(url)) throw new ArgumentoMalo(`«${url}» no es un enlace http(s)`)
  return url
}

/** El día de la réplica; sin él, hoy en Madrid, que a medianoche no es el de UTC. */
export function diaDeReplica(v: string | undefined, ahora = new Date()): string {
  if (!v?.trim()) return hoyEnMadrid(ahora)
  if (!esDia(v.trim())) throw new ArgumentoMalo(`«${v}» no es una fecha AAAA-MM-DD`)
  return v.trim()
}

/** Una cita sin comillas llega partida: se publicaría su primera palabra. */
export function sinSobras(sobra: string[]): void {
  if (sobra.length > 0)
    throw new ArgumentoMalo('sobran argumentos: el texto va entero entre comillas')
}

/** Ejecuta la orden; lo que lance se dice sangrado: 2 si es un argumento, 1 si no. */
export async function ejecutar(
  orden: OrdenDeReplica,
  main: () => void | Promise<void>,
): Promise<void> {
  try {
    await main()
  } catch (e) {
    process.stderr.write(`[${orden}] ${renglones((e as Error).message)}\n`)
    process.exit(e instanceof ArgumentoMalo ? 2 : 1)
  }
}

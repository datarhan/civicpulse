/**
 * ¿Hay veda electoral (LOREG) ahora mismo? Lo pregunta cada script que escribe
 * a qué grupo municipal se atribuye una cita (`speakerGroup`) o el mapa de
 * voces del que sale y, desde el 22-12-2026, cada orden que publica una réplica.
 *
 * Hasta el 22-11-2026 sólo `relabel-attribution.ts`, `extract-speaker-map-texto.ts`
 * y el auto-curador (con su copia local) miraban `frozenUntil`. El mapa de voces
 * por audio, la extracción de declaraciones, el arrastre de atribución, la
 * reconciliación con `--apply` y la tubería nocturna no lo miraban, aunque
 * /metodologia ya prometía que en veda no se retira nada automáticamente. En
 * veda, una pasada nocturna podía volver a atribuir grupos a citas de
 * candidatos sin que nadie lo viera.
 *
 * Usa el `isFrozen` de promises.ts, el mismo que lee /promesas: dos copias de la
 * regla acaban discrepando en un borde (la del auto-curador comparaba cadenas
 * de fecha; ésta, instantes).
 *
 * Falla CERRADO: si `promises.json` no se puede leer, no se sabe si hay veda, y
 * «no lo sé» no es «no hay» (regla 3 de DATA_INTEGRITY). Lanza, y el script se
 * para sin escribir nada. Un `frozenUntil` que no es una fecha cuenta como veda.
 *
 * Una prueba (`tests/veda-escritores-atribucion.test.ts`) falla si un script
 * escribe `speakerGroup` sin pasar por aquí o por `isFrozen`, salvo que figure
 * en su lista de exentos con el motivo.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { isFrozen } from '../../src/scraper/promises'

export const PROMESAS = 'public/data/promises.json'

/** La fecha de fin de la veda si está activa; `null` si no la hay. */
export function vedaActiva(ruta: string = resolve(PROMESAS), ahora = new Date()): string | null {
  let crudo: { frozenUntil?: string | null }
  try {
    crudo = JSON.parse(readFileSync(ruta, 'utf8'))
  } catch (err) {
    throw new Error(
      `no se pudo leer ${ruta} para saber si hay veda electoral (${(err as Error).message}); ` +
        'sin saberlo no se escribe nada',
    )
  }
  const frozenUntil = crudo?.frozenUntil ?? null
  // Una fecha que no se entiende tampoco es «no hay veda»: `isFrozen` compara con
  // NaN y diría que no. Se trata como veda, con la fecha tal cual.
  if (
    frozenUntil != null &&
    (typeof frozenUntil !== 'string' || Number.isNaN(new Date(frozenUntil).getTime()))
  )
    return String(frozenUntil)
  return isFrozen({ frozenUntil }, ahora) ? frozenUntil : null
}

/** Con lo que sale una orden que se niega por la veda; las demás negativas usan 1 y 2. */
export const SALIDA_VEDA = 3

/**
 * Para una orden de réplica si hay veda electoral. /aviso-legal dice que todo el
 * proceso se detiene durante el periodo electoral, y hasta el 22-12-2026 ninguna
 * de estas órdenes lo miraba. Se llama después de mirar los argumentos y antes
 * de leer el fichero que se va a escribir.
 *
 * Los workflows `ingest-*` distinguen `SALIDA_VEDA` para decirle a quien envió la
 * réplica que espera al fin del periodo, y no que la rechazó el validador
 * (`tests/replicas-en-veda.test.ts` ejecuta los dos lados).
 */
export function pararReplicaEnVeda(orden: string, ruta?: string): void {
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

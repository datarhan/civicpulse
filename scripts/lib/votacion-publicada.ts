/**
 * Qué puede cambiar `npm run pleno-vote` en una votación que ya está publicada.
 *
 * Sustituía la fila entera: con el mismo reparto, un resultado, un título o una
 * fuente distintos entraban sin dejar constancia de lo que se publicaba antes.
 * Ahora sólo actualiza lo que no es la afirmación —cómo se cotejó, cuándo se
 * consultó, el área, el expediente, la nota—, y dice qué. La lista es de lo que SE
 * PUEDE: un campo que se añada al esquema se rechaza hasta que alguien lo ponga aquí.
 */
import {
  retractVoteRecord,
  revokeRetraction,
  validateSnapshot,
  type PlenoVote,
  type PlenoVotesSnapshot,
} from '../../src/scraper/pleno-votes'

const ACTUALIZABLE =
  /^(department|expediente|note|retrievedAt|provenance\.(outcome|breakdown)\.(retrievedAt|locator|verification|quote|verifiedBy|verifiedAgainst\..+))$/

export interface Cambio {
  campo: string
  /** «publicado» → «entrante», para leerlo. */
  texto: string
}

/** Las hojas de una fila, por su ruta. Un `null` es como si no estuviera. */
function hojas(v: unknown, ruta = ''): [string, string][] {
  if (v === undefined || v === null) return []
  if (typeof v !== 'object') return [[ruta, String(v)]]
  return Object.entries(v).flatMap(([k, x]) => hojas(x, ruta ? `${ruta}.${k}` : k))
}

/** Lo que cambia entre dos filas, salvo el reparto, que juzga `sameTally`. */
export function cambiosDeFila(
  publicada: PlenoVote,
  entrante: PlenoVote,
): { rechazados: Cambio[]; actualizados: Cambio[] } {
  const [a, b] = [publicada, entrante].map((f) => new Map(hojas({ ...f, votes: undefined })))
  const di = (v: string | undefined) => (v === undefined ? '(nada)' : `«${v}»`)
  const cambios = [...new Set([...a.keys(), ...b.keys()])]
    .filter((campo) => a.get(campo) !== b.get(campo))
    .map((campo) => ({ campo, texto: `${campo}: ${di(a.get(campo))} → ${di(b.get(campo))}` }))
  return {
    rechazados: cambios.filter((c) => !ACTUALIZABLE.test(c.campo)),
    actualizados: cambios.filter((c) => ACTUALIZABLE.test(c.campo)),
  }
}

/**
 * Cómo publicar `entrante` dejando constancia, o por qué hoy no se puede.
 *
 * `corregir-voto` sólo cambia el reparto, y su fuente con él. Para lo demás la vía
 * es retirar la votación entera, levantar la retirada y publicarla otra vez; pero
 * el libro no la admite si ya tiene una corrección u otra retirada. En vez de
 * repetir aquí esas reglas, se ensaya en memoria con las funciones de verdad.
 */
export function viaConRastro(
  snap: PlenoVotesSnapshot,
  entrante: PlenoVote,
  rechazados: readonly Cambio[],
): string {
  const { id } = entrante
  const firma = '--reason "…" --editor "…"'
  const plazo =
    rechazados.some((c) => c.campo.startsWith('dueBy')) &&
    snap.items.some((v) => v.id === id && v.dueBy !== undefined)
      ? `Para quitar sólo el plazo: npm run retract-vote -- ${id} --plazo ${firma}\n`
      : ''
  const sola =
    'No hay orden que corrija estos campos en una votación publicada: corregir-voto sólo ' +
    'cambia el desglose, y su fuente con él.\n'
  try {
    const sig = {
      reason: 'ensayo en memoria, no se escribe',
      editor: 'ensayo',
      at: new Date().toISOString(),
    }
    const retirada = validateSnapshot(retractVoteRecord(snap, id, sig))
    const levantada = validateSnapshot(revokeRetraction(retirada, id, 'record', sig))
    validateSnapshot({ ...levantada, items: [...levantada.items, entrante] })
  } catch (err) {
    return `${sola}Con esta votación tampoco sirve retirarla y volver a publicarla: ${(err as Error).message}\n${plazo}`
  }
  return (
    `${sola}Con rastro, retírala entera, levanta la retirada y publícala de nuevo ` +
    `(una sola vez por votación; entretanto no se ve en el sitio):\n` +
    `  npm run retract-vote -- ${id} ${firma}\n` +
    `  npm run retract-vote -- ${id} --unretract ${firma}\n` +
    `  npm run pleno-vote -- --file <vote.json>\n${plazo}`
  )
}

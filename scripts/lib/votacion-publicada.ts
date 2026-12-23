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
  contradiceElReparto,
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

/** Lo que arregla `corregir-resultado`: con el resultado cambia también su fuente. */
const DEL_RESULTADO = /^(outcome|title|sourceUrl|sourcePublisher|provenance\.outcome\..+)$/

/**
 * Cómo publicar `entrante` dejando constancia, o por qué hoy no se puede.
 *
 * El resultado y el título tienen su orden. Para lo demás la vía es retirar la
 * votación entera, levantar la retirada y publicarla otra vez; pero el libro no
 * siempre la admite. En vez de repetir aquí esas reglas, se ensaya en memoria con
 * las funciones de verdad.
 */
export function viaConRastro(
  snap: PlenoVotesSnapshot,
  entrante: PlenoVote,
  rechazados: readonly Cambio[],
): string {
  const { id } = entrante
  const firma = '--reason "…" --editor "…"'
  const cambia = (campo: string) => rechazados.some((c) => c.campo === campo)
  const publicada = snap.items.find((v) => v.id === id)!
  // `corregir-resultado` no admite un «aprobado» que el reparto publicado desmiente.
  const antesElReparto =
    cambia('outcome') && contradiceElReparto(entrante.outcome, publicada.votes)
      ? `El reparto publicado tiene menos votos a favor que en contra: si «${entrante.outcome}» es ` +
        `lo que dice el acta, corrige antes el reparto con npm run corregir-voto.\n`
      : ''
  const opciones = [
    cambia('outcome') ? ` --resultado ${entrante.outcome}` : '',
    cambia('title') ? ' --titulo "…"' : '',
  ].join('')
  const corregir = opciones
    ? `${antesElReparto}Un resultado o un título se corrigen con firma, y la página dice qué decían antes:\n` +
      `  npm run corregir-resultado -- ${id}${opciones} --fuente <acta o página de la sesión> ${firma}\n`
    : ''
  const resto = rechazados.filter(
    (c) => !(cambia('outcome') ? DEL_RESULTADO.test(c.campo) : c.campo === 'title'),
  )
  if (resto.length === 0) return corregir
  const plazo =
    resto.some((c) => c.campo.startsWith('dueBy')) &&
    snap.items.some((v) => v.id === id && v.dueBy !== undefined)
      ? `Para quitar sólo el plazo: npm run retract-vote -- ${id} --plazo ${firma}\n`
      : ''
  const sola =
    `${corregir}No hay orden que corrija ${resto.map((c) => c.campo).join(', ')} en una votación ` +
    `publicada: corregir-voto cambia el desglose, y su fuente con él.\n`
  // Si además cambian el resultado o el título, van antes por su orden.
  const candidata = { ...entrante, outcome: publicada.outcome, title: publicada.title }
  try {
    const sig = {
      reason: 'ensayo en memoria, no se escribe',
      editor: 'ensayo',
      at: new Date().toISOString(),
    }
    const retirada = validateSnapshot(retractVoteRecord(snap, id, sig))
    const levantada = validateSnapshot(revokeRetraction(retirada, id, 'record', sig))
    validateSnapshot({ ...levantada, items: [...levantada.items, candidata] })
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

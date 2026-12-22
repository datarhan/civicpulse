/**
 * La réplica a un RESULTADO de /eficiencia: esquema, incorporación y cotejo.
 *
 * Las fichas firmadas llevan su `response` dentro (`eficiencia-finding.ts`). Un
 * resultado no puede: vive en `indicadores.json`, que se recalcula entero cada
 * noche y se llevaría la réplica por delante. Por eso las réplicas viven aparte,
 * en `resultados-replicas.json`, y se unen al pintar por servicio + resultado.
 *
 * Qué identifica a un resultado: su `id` («agua-nitrato-red-principal»), que el
 * código escribe a mano y no cambia de una noche a otra. Si alguien lo cambia, o
 * el resultado o su servicio dejan de publicarse, la réplica se queda sin cifra a la que
 * contestar: la página no la pinta y `check:resultados-replicas` sale 1.
 *
 * Reglas encodadas:
 *
 *  · Responde una institución (`RESPONDENTES`), nunca una persona ni un grupo.
 *    Se rechazan los campos prohibidos de las dos familias vecinas y, además,
 *    cualquier clave que no sea del esquema: no hay dónde poner un juicio.
 *  · La de un ministerio dice cuál (`MINISTERIOS`), y ninguna otra lo lleva.
 *  · La cita se publica íntegra. No hay tope de longitud.
 *  · Una réplica por resultado. La nueva sustituye a la anterior, como en
 *    `reply-indicador.ts`; el historial de git conserva todas.
 *
 * Falta a propósito un respondente para la entidad que elabora la encuesta de
 * infraestructuras (EIEL): qué organismo es depende de una respuesta que aún no
 * ha llegado. Cuando se sepa, se añade a `RESPONDENTES` en
 * `eficiencia-finding.ts` (y al desplegable de su plantilla de GitHub, que una
 * prueba compara con él). Hasta entonces, una réplica suya no se puede publicar
 * por esta vía, y no se cuela bajo el nombre de otra institución.
 *
 * En veda electoral no se publica: `resultado-reply` se niega, como las demás
 * órdenes de réplica (`pararReplicaEnVeda`, scripts/lib/ordenes-replica.ts).
 *
 * Módulo puro: sin red, sin ficheros y sin reloj. Importa `eficiencia-finding`,
 * que usa node:crypto: el navegador no debe importarlo.
 */
import {
  CAMPOS_PROHIBIDOS as PROHIBIDOS_FICHA,
  RESPONDENTES,
  type Respondente,
} from './eficiencia-finding'
import { falloDeMinisterio, leFaltaElMinisterio, type Ministerio } from './ministerios'
import { hoyEnMadrid } from './rendimiento-plenos'
import { CAMPOS_PROHIBIDOS as PROHIBIDOS_RESULTADO } from './resultados'

export const VERSION_REPLICAS = 1
export const MINIMO_CITA = 20

export interface ReplicaResultado {
  /** El id del servicio en el panel, el de su fila y su ficha. */
  servicioId: string
  /** El `id` del resultado dentro de ese servicio. */
  resultadoId: string
  from: Respondente
  /** Cuál, cuando responde un ministerio; en las demás, ausente. */
  ministerio?: Ministerio
  /** Literal y entera. */
  quote: string
  sourceUrl?: string
  /** El día en que llegó la réplica, AAAA-MM-DD. */
  receivedAt: string
  /**
   * El periodo de la cifra que la institución contestó. Lo dice quien publica la
   * réplica y no se deduce del panel: entre que llega y se publica, la cifra
   * puede haber avanzado de periodo, y la réplica quedaría puesta a otra.
   */
  periodo?: string
}

export interface ReplicasSnapshot {
  schemaVersion: typeof VERSION_REPLICAS
  updatedAt: string
  items: ReplicaResultado[]
}

const CLAVES_SNAPSHOT = ['schemaVersion', 'updatedAt', 'items']
const CLAVES_REPLICA = [
  'servicioId',
  'resultadoId',
  'from',
  'ministerio',
  'quote',
  'sourceUrl',
  'receivedAt',
  'periodo',
]
const PROHIBIDOS: readonly string[] = [...PROHIBIDOS_FICHA, ...PROHIBIDOS_RESULTADO]

function exige(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`resultados-replicas.json: ${msg}`)
}

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const esTexto = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** Un día del calendario, AAAA-MM-DD: el 30 de febrero no lo es. */
export function esDia(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** Un enlace http(s) entero. */
export function esEnlace(v: unknown): v is string {
  return typeof v === 'string' && /^https?:\/\/\S+$/.test(v) && URL.canParse(v)
}

const esRespondente = (v: unknown): v is Respondente =>
  (RESPONDENTES as readonly unknown[]).includes(v)

function clavesConocidas(o: Record<string, unknown>, admitidas: string[], donde: string): void {
  for (const k of Object.keys(o)) {
    exige(
      !PROHIBIDOS.includes(k),
      `${donde} trae «${k}»: la réplica a un resultado no lleva personas, grupos ni juicios`,
    )
    exige(admitidas.includes(k), `${donde} trae «${k}», que no es del esquema`)
  }
}

function validarReplica(raw: unknown, i: number): ReplicaResultado {
  const donde = `items[${i}]`
  exige(esObjeto(raw), `${donde} no es un objeto`)
  clavesConocidas(raw, CLAVES_REPLICA, donde)
  const { servicioId, resultadoId, from, ministerio, quote, sourceUrl, receivedAt, periodo } = raw
  exige(esTexto(servicioId), `${donde}.servicioId es obligatorio`)
  exige(esTexto(resultadoId), `${donde}.resultadoId es obligatorio`)
  exige(
    esRespondente(from),
    `${donde}.from debe ser uno de ${RESPONDENTES.join(', ')}: instituciones, no personas`,
  )
  const fallo = falloDeMinisterio(from, ministerio)
  exige(
    !fallo,
    `${donde}.ministerio: ${fallo}. Se corrige con npm run resultado-reply -- ` +
      `${servicioId} ${resultadoId} ${from} "<cita>" [url] --periodo <p>` +
      (from === 'ministerio' ? ' --ministerio <clave>' : ''),
  )
  exige(
    typeof quote === 'string' && quote.trim().length >= MINIMO_CITA,
    `${donde}.quote debe ser literal y de al menos ${MINIMO_CITA} caracteres`,
  )
  exige(sourceUrl === undefined || esEnlace(sourceUrl), `${donde}.sourceUrl debe ser http(s)`)
  exige(esDia(receivedAt), `${donde}.receivedAt debe ser un día, AAAA-MM-DD`)
  exige(periodo === undefined || esTexto(periodo), `${donde}.periodo no puede ir vacío`)
  return {
    servicioId,
    resultadoId,
    from,
    ...(ministerio !== undefined ? { ministerio: ministerio as Ministerio } : {}),
    quote,
    ...(esEnlace(sourceUrl) ? { sourceUrl } : {}),
    receivedAt,
    ...(esTexto(periodo) ? { periodo } : {}),
  }
}

const mismaCifra = (a: ReplicaResultado, b: ReplicaResultado): boolean =>
  a.servicioId === b.servicioId && a.resultadoId === b.resultadoId

/** Valida el fichero entero y lo devuelve tipado, o lanza diciendo qué falla. */
export function validarReplicas(raw: unknown): ReplicasSnapshot {
  exige(esObjeto(raw), 'no es un objeto')
  clavesConocidas(raw, CLAVES_SNAPSHOT, 'el fichero')
  exige(raw.schemaVersion === VERSION_REPLICAS, `schemaVersion debe ser ${VERSION_REPLICAS}`)
  const { updatedAt } = raw
  exige(
    typeof updatedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}/.test(updatedAt) &&
      !Number.isNaN(Date.parse(updatedAt)),
    'updatedAt debe ser una fecha ISO',
  )
  exige(Array.isArray(raw.items), 'items debe ser una lista')
  const items = raw.items.map(validarReplica)
  items.forEach((r, i) => {
    exige(
      items.findIndex((o) => mismaCifra(o, r)) === i,
      `items[${i}] está repetida: «${r.resultadoId}» de «${r.servicioId}» ya tiene réplica`,
    )
  })
  return { schemaVersion: VERSION_REPLICAS, updatedAt, items }
}

interface ResultadoDelPanel {
  id: string
  servicioRelacionado: string | null
  periodo: string
  serie?: { anio: number }[]
}

/**
 * Los servicios y resultados de `indicadores.json`. Un panel del que no sale
 * ninguno lanza: «no lo pude leer» no es «ese resultado ya no existe».
 */
function leerPanel(panel: unknown): { servicios: string[]; resultados: ResultadoDelPanel[] } {
  const p = panel as {
    indicadores?: { id: string }[]
    resultados?: { items?: ResultadoDelPanel[] }
  } | null
  const servicios = Array.isArray(p?.indicadores) ? p.indicadores.map((i) => i.id) : []
  const resultados = Array.isArray(p?.resultados?.items) ? p.resultados.items : []
  if (servicios.length === 0 || resultados.length === 0) {
    throw new Error(
      'no pude leer ningún servicio con resultados en indicadores.json: no se ha comprobado nada',
    )
  }
  return { servicios, resultados }
}

/** Lo que llega a la orden, sin validar. */
export interface PeticionReplica {
  servicioId: string
  resultadoId: string
  from: string
  ministerio?: string
  quote: string
  sourceUrl?: string
  receivedAt: string
  periodo?: string
}

/**
 * El fichero sin la réplica que se va a sustituir, si es de un ministerio y no
 * dice cuál. Con ella dentro no valida, y la orden que la arregla no podría ni
 * leerlo. Cualquier otro defecto se queda: eso no lo arregla sustituirla.
 */
export function sinLaQueSeCorrige(raw: unknown, servicioId: string, resultadoId: string): unknown {
  if (!esObjeto(raw) || !Array.isArray(raw.items)) return raw
  return {
    ...raw,
    items: raw.items.filter(
      (r) =>
        !(leFaltaElMinisterio(r) && r.servicioId === servicioId && r.resultadoId === resultadoId),
    ),
  }
}

/** Una petición que no se publica. `codigo` 2: mal escrita; 1: no hay a qué contestar. */
export class ReplicaRechazada extends Error {
  constructor(
    readonly codigo: 1 | 2,
    msg: string,
  ) {
    super(msg)
  }
}

/**
 * Pone la réplica en el snapshot (o crea uno) y revalida el conjunto. No toca
 * `previo`. `ahora` llega de fuera: este módulo no mira el reloj.
 */
export function incorporarReplica(
  previo: ReplicasSnapshot | null,
  panel: unknown,
  peticion: PeticionReplica,
  ahora: Date,
): { snapshot: ReplicasSnapshot; replica: ReplicaResultado; sustituida: ReplicaResultado | null } {
  const { servicioId, resultadoId, from, ministerio, sourceUrl, receivedAt, periodo } = peticion
  const quote = peticion.quote.trim()
  if (!esRespondente(from)) {
    throw new ReplicaRechazada(
      2,
      `«${from}» no es un respondente válido. Sólo instituciones: ${RESPONDENTES.join(', ')}. ` +
        'Un resultado no nombra a personas ni a grupos, y tampoco les atribuye respuestas.',
    )
  }
  const fallo = falloDeMinisterio(from, ministerio)
  if (fallo) throw new ReplicaRechazada(2, `--ministerio: ${fallo}`)
  if (quote.length < MINIMO_CITA) {
    throw new ReplicaRechazada(
      2,
      `la cita debe ser literal y de al menos ${MINIMO_CITA} caracteres`,
    )
  }
  if (sourceUrl !== undefined && !esEnlace(sourceUrl)) {
    throw new ReplicaRechazada(2, `«${sourceUrl}» no es un enlace http(s)`)
  }
  if (!esDia(receivedAt)) {
    throw new ReplicaRechazada(2, `«${receivedAt}» no es una fecha AAAA-MM-DD`)
  }
  if (receivedAt > hoyEnMadrid(ahora)) {
    throw new ReplicaRechazada(2, `la fecha de recepción ${receivedAt} es futura`)
  }

  const { servicios, resultados } = leerPanel(panel)
  if (!servicios.includes(servicioId)) {
    throw new ReplicaRechazada(
      1,
      `«${servicioId}» no es un servicio del panel. Hay: ${servicios.join(', ')}`,
    )
  }
  const suyos = resultados.filter((r) => r.servicioRelacionado === servicioId)
  const resultado = suyos.find((r) => r.id === resultadoId)
  if (!resultado) {
    throw new ReplicaRechazada(
      1,
      suyos.length === 0
        ? `«${servicioId}» no tiene ningún resultado publicado al que replicar`
        : `«${resultadoId}» no es un resultado de «${servicioId}». Tiene: ${suyos.map((r) => r.id).join(', ')}`,
    )
  }
  const periodos = [
    ...new Set([...(resultado.serie ?? []).map((p) => String(p.anio)), resultado.periodo]),
  ].sort()
  if (!periodo || !periodos.includes(periodo)) {
    throw new ReplicaRechazada(
      2,
      `${periodo ? `«${periodo}» no es un periodo de «${resultadoId}»` : 'falta el periodo de la cifra que se contesta'}: ` +
        `--periodo admite ${periodos.join(', ')}`,
    )
  }

  const replica: ReplicaResultado = {
    servicioId,
    resultadoId,
    from,
    ...(ministerio !== undefined ? { ministerio: ministerio as Ministerio } : {}),
    quote,
    ...(sourceUrl !== undefined ? { sourceUrl } : {}),
    receivedAt,
    periodo,
  }
  const anteriores = previo?.items ?? []
  const snapshot = validarReplicas({
    schemaVersion: VERSION_REPLICAS,
    updatedAt: ahora.toISOString(),
    items: [...anteriores.filter((r) => !mismaCifra(r, replica)), replica],
  })
  return { snapshot, replica, sustituida: anteriores.find((r) => mismaCifra(r, replica)) ?? null }
}

export interface ReplicaViva {
  replica: ReplicaResultado
  periodoActual: string
  /** La cifra publicada ya es de otro periodo que el que contestó la réplica. */
  otroPeriodo: boolean
}

/** Qué réplicas tienen todavía su resultado en el panel y cuáles no. */
export function cotejarReplicas(
  snap: ReplicasSnapshot,
  panel: unknown,
): { vivas: ReplicaViva[]; huerfanas: ReplicaResultado[] } {
  const { servicios, resultados } = leerPanel(panel)
  const vivas: ReplicaViva[] = []
  const huerfanas: ReplicaResultado[] = []
  for (const replica of snap.items) {
    // Con el servicio fuera del panel, el resultado sigue en el fichero pero no
    // hay fila ni ficha donde pintarlo.
    const r =
      servicios.includes(replica.servicioId) &&
      resultados.find(
        (x) => x.id === replica.resultadoId && x.servicioRelacionado === replica.servicioId,
      )
    if (!r) huerfanas.push(replica)
    else
      vivas.push({
        replica,
        periodoActual: r.periodo,
        otroPeriodo: replica.periodo !== undefined && replica.periodo !== r.periodo,
      })
  }
  return { vivas, huerfanas }
}

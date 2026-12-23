/**
 * El formulario `pleno-vote.yml`: qué vale en cada campo y el voto que sale.
 *
 * Casi todos sus campos son datos —un número, una fecha, un grupo— y no prosa:
 * cada uno se lee como lo que es y cualquier otra cosa se rechaza, en vez de
 * buscar trucos en el texto. Lo usa `ingesta-replica.ts`, que lee el issue, y
 * `scripts/voto-del-formulario.ts`, que escribe el JSON de `npm run pleno-vote`.
 */
import {
  ALLOWED_BLOCS,
  ALLOWED_DIRECTIONS,
  ALLOWED_OUTCOMES,
  procedenciaDeUnDocumento,
  type VoteBloc,
  type VoteByBloc,
  type VoteDirection,
} from '../../src/scraper/pleno-votes'
import { esDia, esEnlace } from '../../src/scraper/resultado-replica'

/** «PSOE:a_favor:11», una por línea; `null` si alguna no lo es o un grupo se repite. */
export function votosDelCampo(texto: string): VoteByBloc[] | null {
  const vistos = new Set<string>()
  const votos: VoteByBloc[] = []
  for (const linea of texto.split('\n')) {
    const [bloc, direction, escanos, ...sobra] = linea.split(':').map((s) => s.trim())
    if (
      !(ALLOWED_BLOCS as readonly string[]).includes(bloc) ||
      !(ALLOWED_DIRECTIONS as readonly string[]).includes(direction) ||
      (escanos !== undefined && !/^(?:0|[1-9]\d?)$/.test(escanos)) ||
      sobra.length > 0 ||
      vistos.has(bloc)
    )
      return null
    vistos.add(bloc)
    votos.push({
      bloc: bloc as VoteBloc,
      direction: direction as VoteDirection,
      ...(escanos !== undefined ? { seats: Number(escanos) } : {}),
    })
  }
  return votos
}

/** Las fuentes que sostienen un voto entero: el formulario siempre pide los votos por grupo. */
const FUENTES =
  'un documento de ribarroja.es, el PDF del acta en la pestaña «Documentos» de la sesión en regmeet.com, o el vídeo de la sesión en YouTube'

/** La procedencia que sale de la dirección, con la regla de la orden. */
const procedencia = (url: string, retrievedAt: string) =>
  procedenciaDeUnDocumento({ url, conDesglose: true, retrievedAt })

/** Qué vale en un campo, y cómo se dice lo que tenía que ser. */
export interface Vale {
  es: (valor: string) => boolean
  que: string
}

export const VALE = {
  pleno: { es: (v) => /^[a-z0-9]{1,16}$/.test(v), que: 'un id de pleno (letras y números)' },
  punto: {
    es: (v) => /^[1-9]\d{0,2}$/.test(v),
    que: 'un número de punto, sólo la cifra y sin ceros delante',
  },
  resultado: {
    es: (v) => (ALLOWED_OUTCOMES as readonly string[]).includes(v),
    que: `uno de ${ALLOWED_OUTCOMES.join(', ')}`,
  },
  votos: {
    es: (v) => votosDelCampo(v) !== null,
    que: `una línea por grupo, sin repetir ninguno, con la forma GRUPO:sentido o GRUPO:sentido:escaños (grupos: ${ALLOWED_BLOCS.join(', ')}; sentidos: ${ALLOWED_DIRECTIONS.join(', ')})`,
  },
  fuente: {
    es: (v) => esEnlace(v) && 'provenance' in procedencia(v, ''),
    que: `un enlace a una de las fuentes que se admiten: ${FUENTES}. La página de la sesión en regmeet.com no vale, porque no publica quién votó qué`,
  },
  expediente: {
    es: (v) => /^\d{1,7}\/\d{4}(?:\/[A-Z]{1,8})?$/.test(v),
    que: 'un número de expediente como 4305/2026/GEN',
  },
  dia: { es: esDia, que: 'una fecha AAAA-MM-DD' },
} as const satisfies Record<string, Vale>

/** Un vídeo que el sitio ya tiene por el de una sesión, por su fecha o por su id. */
export interface VideoDeSesion {
  ytId?: string | null
  plenoDate?: string
  plenoId?: string
}

/** El id del vídeo en una dirección de YouTube, o `null`. */
function idDeVideo(url: string): string | null {
  const { host, pathname, searchParams } = new URL(url)
  if (host === 'youtu.be') return pathname.slice(1)
  return /^\/live\/([^/]+)$/.exec(pathname)?.[1] ?? searchParams.get('v')
}

/**
 * El voto que se le pasa a la orden. El formulario pide UN documento, así que ese
 * se cita para el resultado y para el desglose, sin cotejar y con el día en que
 * dice haberlo consultado quien lo rellena.
 *
 * La dirección de un vídeo no dice quién lo publica: sólo vale el que consta en
 * `pleno-videos.json` (el canal del Ayuntamiento) o en `pleno-videos-regmeet.json`
 * (el que incrusta la sesión) como el de ese pleno.
 */
export function votoDelFormulario(
  campos: Record<string, string>,
  sitio: {
    plenos: readonly { id: string; date: string }[]
    videos: readonly VideoDeSesion[]
  },
  hoy: string,
): Record<string, unknown> {
  const pleno = sitio.plenos.find((p) => p.id === campos.pleno_id)
  if (!pleno) throw new Error(`el pleno «${campos.pleno_id}» no está en plenos.json`)
  const votes = votosDelCampo(campos.votes)
  if (!votes) throw new Error('los votos por grupo no se entienden')
  if (campos.consultado < pleno.date)
    throw new Error(`la fecha de consulta es anterior al pleno, que fue el ${pleno.date}`)
  if (campos.consultado > hoy) throw new Error('la fecha de consulta todavía no ha llegado')
  const leida = procedencia(campos.source_url, campos.consultado)
  if ('rechazo' in leida) throw new Error(`la fuente no es ninguna de las admitidas: ${FUENTES}`)
  const { provenance } = leida
  if (provenance.outcome.kind === 'video') {
    const id = idDeVideo(campos.source_url)
    const suyo = sitio.videos.some(
      (v) => v.ytId && v.ytId === id && (v.plenoId === pleno.id || v.plenoDate === pleno.date),
    )
    if (!suyo)
      throw new Error(
        'el enlace no consta como el vídeo de esa sesión en pleno-videos.json ni en pleno-videos-regmeet.json',
      )
  }
  return {
    id: `${pleno.id}-${campos.item.padStart(2, '0')}`,
    plenoId: pleno.id,
    plenoDate: pleno.date,
    itemNumber: Number(campos.item),
    title: campos.title,
    outcome: campos.outcome,
    votes,
    provenance,
    sourceUrl: provenance.outcome.url,
    sourcePublisher: provenance.outcome.publisher,
    retrievedAt: provenance.outcome.retrievedAt,
    ...(campos.department ? { department: campos.department } : {}),
    ...(campos.expediente ? { expediente: campos.expediente } : {}),
    ...(campos.note ? { note: campos.note } : {}),
    ...(campos.due_by ? { dueBy: campos.due_by } : {}),
    ...(campos.due_by_source ? { dueBySource: campos.due_by_source } : {}),
  }
}

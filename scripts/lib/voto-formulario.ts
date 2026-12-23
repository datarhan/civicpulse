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
  voteSourceKindForUrl,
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
    es: (v) => esEnlace(v) && voteSourceKindForUrl(v) !== null,
    que: 'un enlace a un acta, al portal de sesiones o al vídeo de la sesión',
  },
  expediente: {
    es: (v) => /^\d{1,7}\/\d{4}(?:\/[A-Z]{1,8})?$/.test(v),
    que: 'un número de expediente como 4305/2026/GEN',
  },
  dia: { es: esDia, que: 'una fecha AAAA-MM-DD' },
} as const satisfies Record<string, Vale>

/**
 * El voto que se le pasa a la orden, con los campos que ha tenido siempre. No
 * lleva `provenance`: el formulario no pregunta de qué documento sale el
 * desglose, y la orden rechaza un voto que no lo diga (desde el 05-08-2026).
 */
export function votoDelFormulario(
  campos: Record<string, string>,
  plenos: readonly { id: string; date: string }[],
  hoy: string,
): Record<string, unknown> {
  const pleno = plenos.find((p) => p.id === campos.pleno_id)
  if (!pleno) throw new Error(`el pleno «${campos.pleno_id}» no está en plenos.json`)
  const votes = votosDelCampo(campos.votes)
  if (!votes) throw new Error('los votos por grupo no se entienden')
  return {
    id: `${pleno.id}-${campos.item.padStart(2, '0')}`,
    plenoId: pleno.id,
    plenoDate: pleno.date,
    itemNumber: Number(campos.item),
    title: campos.title,
    outcome: campos.outcome,
    votes,
    sourceUrl: campos.source_url,
    sourcePublisher: 'Ayuntamiento de Riba-roja de Túria',
    retrievedAt: hoy,
    ...(campos.department ? { department: campos.department } : {}),
    ...(campos.expediente ? { expediente: campos.expediente } : {}),
    ...(campos.note ? { note: campos.note } : {}),
    ...(campos.due_by ? { dueBy: campos.due_by } : {}),
    ...(campos.due_by_source ? { dueBySource: campos.due_by_source } : {}),
  }
}

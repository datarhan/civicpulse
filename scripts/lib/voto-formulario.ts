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
  isLiveRetraction,
  procedenciaDeUnDocumento,
  type VoteBloc,
  type VoteByBloc,
  type VoteDirection,
  type VoteProvenance,
  type VoteRetraction,
} from '../../src/scraper/pleno-votes'
import type { BlocSeats } from '../../src/scraper/corporation-seats'
import { DEPARTMENT_LABEL } from '../../src/scraper/departments'
import { porQueNoEsSuActa, type FilaDeActa } from '../../src/scraper/regmeet-documentos'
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
  'el PDF del acta en la pestaña «Documentos» de la sesión en regmeet.com, o el vídeo de la sesión en YouTube (youtube.com/watch?v=…, youtube.com/live/… o youtu.be/…)'

/**
 * El id del vídeo en una dirección de YouTube, o `null`. Sólo las tres formas que
 * dicen un id y uno solo: `/watch?v=`, `/live/` y `youtu.be/`.
 */
function idDeVideo(url: string): string | null {
  const { host, pathname, searchParams } = new URL(url)
  const v = searchParams.getAll('v')
  let id: string | undefined
  if (host === 'youtu.be' && v.length === 0) id = pathname.slice(1)
  else if (host === 'youtube.com' || host === 'www.youtube.com') {
    if (pathname === '/watch' && v.length === 1) id = v[0]
    else if (v.length === 0) id = /^\/live\/([^/]+)$/.exec(pathname)?.[1]
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

/** La procedencia que sale de la dirección, con la regla de la orden, o `null`. */
function procedencia(url: string, retrievedAt: string): VoteProvenance | null {
  const leida = procedenciaDeUnDocumento({ url, conDesglose: true, retrievedAt })
  if ('rechazo' in leida) return null
  if (leida.provenance.outcome.kind !== 'video') return leida.provenance
  // Se cita la dirección que sale del id, y no la que se escribió.
  const id = idDeVideo(url)
  if (!id) return null
  const canonica = procedenciaDeUnDocumento({
    url: `https://www.youtube.com/watch?v=${id}`,
    conDesglose: true,
    retrievedAt,
  })
  return 'provenance' in canonica ? canonica.provenance : null
}

/** Qué vale en un campo, y cómo se dice lo que tenía que ser. */
export interface Vale {
  es: (valor: string) => boolean
  que: string
}

const AREAS = Object.values(DEPARTMENT_LABEL).map((l) => l.es)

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
    es: (v) => esEnlace(v) && procedencia(v, '') !== null,
    que: `un enlace a una de las fuentes que se admiten: ${FUENTES}. La página de la sesión en regmeet.com no vale, porque no publica quién votó qué`,
  },
  expediente: {
    es: (v) => /^\d{1,7}\/\d{4}(?:\/[A-Z]{1,8})?$/.test(v),
    que: 'un número de expediente como 4305/2026/GEN',
  },
  // Un área y no texto libre: se publica, y ahí cabía el nombre de cualquiera.
  area: {
    es: (v) => AREAS.includes(v),
    que: `una de las áreas del sitio (${AREAS.join(', ')})`,
  },
  dia: { es: esDia, que: 'una fecha AAAA-MM-DD' },
} as const satisfies Record<string, Vale>

/** Un vídeo que el sitio ya tiene por el de una sesión, por su fecha o por su id. */
export interface VideoDeSesion {
  ytId?: string | null
  plenoDate?: string
  plenoId?: string
}

/** Lo que ya hay en el sitio y con lo que se coteja el formulario. */
export interface Sitio {
  plenos: readonly { id: string; date: string }[]
  videos: readonly VideoDeSesion[]
  actas: readonly FilaDeActa[]
  votos: readonly { plenoId: string; itemNumber: number }[]
  retiradas: readonly VoteRetraction[]
  /** Los escaños de cada grupo el día de ese pleno; `null` si no se sabe. */
  escanos: readonly BlocSeats[] | null
}

/** El formulario no vale por algo que se le puede decir a quien lo envió, tal cual. */
export class FormularioRechazado extends Error {}
/** Esa votación ya está publicada: el formulario añade, no corrige. */
export class YaPublicada extends Error {}
/** Con qué salen las órdenes en cada caso; el workflow comenta según cuál. */
export const SALIDA_YA_PUBLICADA = 4
export const SALIDA_FORMULARIO_RECHAZADO = 5

export const yaPublicada = (votos: Sitio['votos'], plenoId: string, punto: string): boolean =>
  votos.some((v) => v.plenoId === plenoId && v.itemNumber === Number(punto))

/** Por qué ese documento no es de ese pleno, o `null`. */
function deOtraSesion(
  { kind, url }: VoteProvenance['outcome'],
  pleno: Sitio['plenos'][number],
  sitio: Sitio,
): string | null {
  if (kind === 'video') {
    const id = idDeVideo(url)
    // Manda el que incrusta la página de esa sesión. El del canal se empareja por
    // la fecha de su título, y sólo cuenta si de la página no hay nada leído.
    const suyos = sitio.videos.filter((v) => v.plenoId === pleno.id)
    const valen =
      suyos.length > 0
        ? suyos
        : sitio.videos.filter((v) => v.plenoId === undefined && v.plenoDate === pleno.date)
    return valen.some((v) => v.ytId === id)
      ? null
      : 'ese vídeo no consta como el vídeo de esa sesión en nuestras listas'
  }
  // La fecha de la carpeta, que a `corregir-voto` le vale a falta de fila, aquí no:
  // la dirección la escribe cualquiera, y se publicaría como «Acta oficial».
  if (!sitio.actas.some((a) => a.plenoId === pleno.id))
    return 'el acta de esa sesión todavía no está en nuestra lista, así que no se puede comprobar que ese documento lo sea'
  return porQueNoEsSuActa(url, pleno, sitio.actas) === null
    ? null
    : 'ese documento no es el acta de esa sesión'
}

/**
 * Por qué ese reparto no puede ser, o `null`. No juzga lo que depende de saber
 * más: ni las mayorías cualificadas, ni los empates, ni las abstenciones, ni un
 * punto rechazado con más votos a favor que en contra. Sin los escaños de todos
 * los grupos, tampoco compara el reparto con el resultado.
 */
function noCuadra(
  votos: readonly VoteByBloc[],
  resultado: string,
  escanos: Sitio['escanos'],
): string | null {
  if (!escanos)
    return 'no tenemos la composición de la corporación en la fecha de ese pleno, así que no se pueden comprobar los votos'
  for (const { bloc, seats } of votos) {
    const tenia = escanos.find((e) => e.bloc === bloc)?.seats ?? 0
    if (tenia === 0) return `${bloc} no tenía escaños en la corporación en la fecha de ese pleno`
    if (seats !== undefined && seats > tenia)
      return `${bloc} aparece con más escaños de los que tenía: ${seats}, y tenía ${tenia}`
  }
  if (resultado !== 'aprobado' || votos.some((v) => v.seats === undefined)) return null
  const suma = (d: VoteDirection) =>
    votos.filter((v) => v.direction === d).reduce((n, v) => n + (v.seats ?? 0), 0)
  return suma('a_favor') < suma('en_contra')
    ? 'el resultado dice «aprobado» y hay menos votos a favor que en contra'
    : null
}

/**
 * El voto que se le pasa a la orden. El formulario pide UN documento, así que ese
 * se cita para el resultado y para el desglose, sin cotejar y con el día en que
 * dice haberlo consultado quien lo rellena. La dirección no basta: el documento
 * tiene que constar como el acta o el vídeo de ESE pleno.
 *
 * Sólo vale para una votación nueva. Rehacer una publicada cambiaría lo que se
 * dice de cómo votó un grupo sin pasar por las correcciones ni dejar constancia.
 */
export function votoDelFormulario(
  campos: Record<string, string>,
  sitio: Sitio,
  hoy: string,
): Record<string, unknown> {
  if (yaPublicada(sitio.votos, campos.pleno_id, campos.item))
    throw new YaPublicada(`${campos.pleno_id}, punto ${campos.item}: ya está publicada`)
  const id = `${campos.pleno_id}-${campos.item.padStart(2, '0')}`
  if (sitio.retiradas.some((r) => r.scope === 'record' && r.voteId === id && isLiveRetraction(r)))
    throw new FormularioRechazado(
      'esa votación fue retirada; no se vuelve a publicar por formulario',
    )
  const pleno = sitio.plenos.find((p) => p.id === campos.pleno_id)
  if (!pleno) throw new FormularioRechazado(`el pleno «${campos.pleno_id}» no está en plenos.json`)
  const votes = votosDelCampo(campos.votes)
  if (!votes) throw new FormularioRechazado('los votos por grupo no se entienden')
  if (campos.consultado < pleno.date)
    throw new FormularioRechazado(
      `la fecha de consulta es anterior al pleno, que fue el ${pleno.date}`,
    )
  if (campos.consultado > hoy)
    throw new FormularioRechazado('la fecha de consulta todavía no ha llegado')
  const provenance = procedencia(campos.source_url, campos.consultado)
  if (!provenance)
    throw new FormularioRechazado(`la fuente no es ninguna de las admitidas: ${FUENTES}`)
  const ajeno = deOtraSesion(provenance.outcome, pleno, sitio)
  if (ajeno) throw new FormularioRechazado(ajeno)
  const mal = noCuadra(votes, campos.outcome, sitio.escanos)
  if (mal) throw new FormularioRechazado(mal)
  return {
    id,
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
  }
}

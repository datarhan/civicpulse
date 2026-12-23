/**
 * Qué puede cambiar `npm run pleno-vote` en una votación que ya está publicada.
 *
 * Sustituía la fila entera: con el mismo reparto, un resultado, un título o una
 * fuente distintos entraban sin dejar constancia de lo que se publicaba antes.
 * Ahora sólo actualiza `CAMPOS_ACTUALIZABLES`, con firma y motivo, y lo anota en
 * `updates[]`: el área decide en qué página cuenta un voto, y «verificado» le quita
 * al lector una salvedad.
 */
import {
  CAMPOS_ACTUALIZABLES,
  cambiosEntreFilas,
  contradiceElReparto,
  cuentasDe,
  exigirSuReparto,
  quienCoteja,
  retractVoteRecord,
  revokeRetraction,
  validateSnapshot,
  voteSourceKindForUrl,
  type EscanosEn,
  type PlenoVote,
  type PlenoVotesSnapshot,
} from '../../src/scraper/pleno-votes'
import { ALLOWED_DEPARTMENT_SLUGS, DEPARTMENT_LABEL } from '../../src/scraper/departments'
import { rechazoDeFirma } from '../../src/scraper/firma-de-persona'
import { deOtraSesion, type DocumentosDelSitio } from './documento-de-sesion'

export interface Cambio {
  campo: string
  /** «publicado» → «entrante», para leerlo. */
  texto: string
}

/** Lo que cambia entre dos filas, salvo el reparto, que juzga `sameTally`. */
export function cambiosDeFila(
  publicada: PlenoVote,
  entrante: PlenoVote,
): { rechazados: Cambio[]; actualizados: Cambio[] } {
  const di = (v: string | null) => (v === null ? '(nada)' : `«${v}»`)
  const cambios = cambiosEntreFilas(publicada, entrante).map((c) => ({
    campo: c.field,
    texto: `${c.field}: ${di(c.before)} → ${di(c.after)}`,
  }))
  return {
    rechazados: cambios.filter((c) => !CAMPOS_ACTUALIZABLES.has(c.campo)),
    actualizados: cambios.filter((c) => CAMPOS_ACTUALIZABLES.has(c.campo)),
  }
}

/** Por qué no se puede poner esa área, o `null`: una del sitio, como en el formulario. */
export function rechazoDeArea(area: string | undefined): string | null {
  if (area === undefined) return null
  const vale = ALLOWED_DEPARTMENT_SLUGS.some((s) => area === s || area === DEPARTMENT_LABEL[s].es)
  return vale
    ? null
    : `department «${area}» no es un área del sitio: ` +
        ALLOWED_DEPARTMENT_SLUGS.map((s) => DEPARTMENT_LABEL[s].es).join(', ')
}

/**
 * Por qué no se puede dar por cotejada una mitad de `voto`, o `null`. Lo mira la
 * orden y no el validador, que juzga también lo ya escrito. El documento tiene que ser
 * de esa sesión; `sitio` se lee sólo si hay algo cotejado que mirar.
 */
export function rechazoDeCotejo(
  voto: PlenoVote,
  sitio: () => DocumentosDelSitio,
  mitades: readonly ('outcome' | 'breakdown')[] = ['outcome', 'breakdown'],
): string | null {
  for (const mitad of mitades) {
    const ref = voto.provenance?.[mitad]
    if (ref?.verification !== 'verificado') continue
    const donde = `provenance.${mitad}`
    const firma = rechazoDeFirma(ref.verifiedBy ?? '')
    if (firma) return `${donde}.verifiedBy: ${firma}`
    const contra = ref.verifiedAgainst
    const deLaUrl = contra ? voteSourceKindForUrl(contra.url) : null
    if (!contra || deLaUrl !== contra.kind)
      return (
        `${donde}.verifiedAgainst dice ser "${contra?.kind}" pero su url (${contra?.url}) es ` +
        `${deLaUrl == null ? 'de un sitio que no se reconoce' : `"${deLaUrl}"`}`
      )
    const cotejan = quienCoteja(mitad, ref.kind)
    if (!cotejan.includes(contra.kind))
      return `${donde}.verifiedAgainst: "${contra.kind}" no coteja esta mitad. Lo coteja: ${cotejan.join(', ')}`
    let documentos: DocumentosDelSitio
    try {
      documentos = sitio()
    } catch (err) {
      return `${donde}.verifiedAgainst: no se puede comprobar de qué sesión es (${(err as Error).message})`
    }
    const pleno = { id: voto.plenoId, date: voto.plenoDate }
    const ajeno = deOtraSesion(contra, pleno, documentos)
    if (ajeno) return `${donde}.verifiedAgainst (${contra.url}): ${ajeno}`
  }
  return null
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
  escanosEn: EscanosEn,
): string {
  const { id } = entrante
  const firma = '--reason "…" --editor "…"'
  const cambia = (campo: string) => rechazados.some((c) => c.campo === campo)
  const publicada = snap.items.find((v) => v.id === id)!
  // `corregir-resultado` no admite un «aprobado» que el reparto publicado desmiente.
  const desmiente = cambia('outcome')
    ? contradiceElReparto(entrante.outcome, publicada.votes, escanosEn(publicada.plenoDate))
    : null
  const antesElReparto = desmiente
    ? `El reparto publicado tiene ${cuentasDe(desmiente)}: si «${entrante.outcome}» es lo que dice ` +
      `el acta, corrige antes el reparto con npm run corregir-voto.\n`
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
      // Con forma de persona, que es lo que pide levantarla.
      editor: 'Ana Ensayo',
      at: new Date().toISOString(),
    }
    const retirada = validateSnapshot(retractVoteRecord(snap, id, sig))
    const levantada = validateSnapshot(revokeRetraction(retirada, id, 'record', sig))
    const vuelta = validateSnapshot({ ...levantada, items: [...levantada.items, candidata] })
    exigirSuReparto(vuelta, id, escanosEn)
  } catch (err) {
    return `${sola}Con esta votación tampoco sirve retirarla y volver a publicarla: ${(err as Error).message}\n${plazo}`
  }
  return (
    `${sola}Con rastro, retírala entera, levanta la retirada y publícala de nuevo ` +
    `(entretanto no se ve en el sitio):\n` +
    `  npm run retract-vote -- ${id} ${firma}\n` +
    `  npm run retract-vote -- ${id} --unretract ${firma}\n` +
    `  npm run pleno-vote -- --file <vote.json>\n${plazo}`
  )
}

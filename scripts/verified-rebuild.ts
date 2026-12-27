/**
 * Rebuild the published pleno-claims-verified.json from the deterministic base
 * + the second-pass/curator overlay (P2). IO orchestrator — pure merge logic
 * lives in src/scraper/verified-merge.ts.
 *
 *   base (pleno-claims-verified-base.json, gitignored — reproducible)
 *   ⊕ overlay (pleno-claims-overlay.json, committed — precious)
 *   → pleno-claims-verified.json (published monolith) → chunks
 *
 * Two stamps, because one field cannot answer two questions — the lesson this
 * repo just paid for in `checkedAgainst`:
 *
 *   generatedAt  copied from the base. LINEAGE, not freshness. `cotejarCompose`
 *                requires exact equality with the base and reads "published
 *                newer than base" as `contradice`, so this must never be
 *                touched here. The overlay tracks its own timestamp separately.
 *   composedAt   when THIS file was written. An overlay change rewrites the
 *                published file with the base standing still, so without it the
 *                monolith dates its own content with somebody else's stamp —
 *                which is what `check:stamps` caught on 2026-08-27 after
 *                `retirar-pasada` dropped the 87 retired-pass entries.
 *
 * Consequence, stated rather than discovered: a rebuild is no longer a byte-for-
 * byte no-op — `composedAt` moves every time. That is the honest reading, since
 * the file really was rewritten.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  desenlacesDeAtribucionFirmada,
  escanosDe,
  fuenteDelTramo,
  motivoCitaElLiteral,
  validarAtribucionesFirmadas,
  type AtribucionesFirmadas,
  type Escanos,
} from '../src/scraper/atribucion-firmada'
import type { PlenoClaim } from '../src/scraper/pleno-claim'
import { subidasSobreAcusaciones } from '../src/scraper/subida-firmada'
import { archivosDe } from '../src/scraper/superseded-archive'
import { SUPERSEDED_DIR, TRANSCRIPTS_DIR } from './lib/transcript-corpus'
import {
  mergeVerified,
  esSubida,
  validateOverlay,
  validateReclassifications,
  validateReanchors,
  reclassificationOutcomes,
  reanchorOutcomes,
  overlayOutcomes,
  retenerSubidasSinFirma,
  type Overlay,
  type Reclassifications,
  type Reanchors,
  type VerifiedItem,
} from '../src/scraper/verified-merge'
import type { ClaimVerdict } from '../src/scraper/claim-verifier'
import { resumirSinDatos } from '../src/scraper/claim-verdicts'
import { huellaDelBase } from './lib/huella-base'
import { vedaActiva } from './lib/veda'

const DATA = resolve('public/data')
export const BASE = resolve(DATA, 'pleno-claims-verified-base.json')
export const OVERLAY = resolve(DATA, 'pleno-claims-overlay.json')
export const RECLASSIFICATIONS = resolve(DATA, 'pleno-claim-reclassifications.json')
export const REANCHORS = resolve(DATA, 'pleno-claim-reanchors.json')
export const RELABELS = resolve(DATA, 'pleno-claim-relabels.json')
export const OFFICIALS = resolve(DATA, 'officials.json')
export const VERIFIED = resolve(DATA, 'pleno-claims-verified.json')

interface Snapshot {
  generatedAt: string
  source?: unknown
  stats?: unknown
  items: VerifiedItem[]
}

/** Cuántas de estas citas llevan un bloc atribuido. */
export function atribucionesDeBloc(items: VerifiedItem[]): number {
  return items.reduce((n, it) => n + (it?.claim?.speakerGroup ? 1 : 0), 0)
}

/**
 * ¿Este rebuild publicaría un corpus con menos atribución que el que sustituye?
 *
 * La atribución de bloc vive en `claim.speakerGroup`, o sea en la BASE — que es
 * gitignorada y «reproducible»— y no en el overlay, que es el que está
 * declarado precioso. Ahí está el agujero: el overlay protege los VEREDICTOS de
 * un `verify:pleno-claims`, y a nadie protege de que una base regenerada traiga
 * menos atribución que la publicada.
 *
 * Estado del repositorio el 2026-08-14, que es lo que destapó esto: la base
 * (13-ago) traía 101 citas con bloc; el fichero publicado (1-ago) traía 1.362.
 * O sea que CUALQUIER rebuild —un `downgrade-verdict` de un curador, una pasada
 * de verificación— publicaba en silencio un corpus con 1.261 atribuciones
 * menos. Se descubrió al aplicar cuatro correcciones de veredicto por la vía
 * sancionada y ver que el diff se llevaba por delante 667 atribuciones en los
 * chunks y añadía tres plenos que nunca habían sido públicos.
 *
 * «Attribution is bloc-level until a curator promotes it» es una de las reglas
 * legalmente materiales de este repositorio. Perderla al por mayor no es una
 * degradación cosmética: es dejar de poder decir quién dijo qué.
 *
 * Falla CERRADO. Un rebuild que empobrece la atribución se niega y lo explica;
 * quien de verdad quiera hacerlo pone la variable y queda escrito.
 */
export function rebuildEmpobreceAtribucion(antes: number, despues: number): boolean {
  return despues < antes
}

/**
 * En veda electoral (LOREG), las declaraciones a las que este rebuild PONDRÍA o
 * CAMBIARÍA un grupo respecto de lo publicado. Quitarlo (→ null) no cuenta: eso
 * lo hace una persona por su CLI, y la guarda de pérdida de arriba ya lo vigila.
 *
 * Decisión 4.4 (22-11-2026). Sin esto, una re-atribución hecha justo antes de la
 * veda cuya verificación falló se publicaba en la primera pasada de la veda que
 * verificara un pleno nuevo, y /metodologia promete que en veda ninguna
 * atribución publicada cambia.
 */
export function atribucionesQueCambianEnVeda(
  publicado: readonly { claim?: { id?: string; speakerGroup?: string | null } }[],
  nuevos: readonly { claim?: { id?: string; speakerGroup?: string | null } }[],
): { id: string; de: string | null; a: string }[] {
  const antes = new Map<string, string | null>()
  for (const it of publicado)
    if (it?.claim?.id) antes.set(it.claim.id, it.claim.speakerGroup ?? null)
  const out: { id: string; de: string | null; a: string }[] = []
  for (const it of nuevos) {
    const id = it?.claim?.id
    const a = it?.claim?.speakerGroup ?? null
    if (!id || !a) continue
    const de = antes.has(id) ? (antes.get(id) ?? null) : null
    if (de !== a) out.push({ id, de, a })
  }
  return out
}

/** Escotilla documentada, para cuando la pérdida sea la intención. */
export const ANULAR_GUARDA_ATRIBUCION = 'CLAIMS_REBUILD_ALLOW_ATTRIBUTION_LOSS'

/**
 * ¿Qué ACUSACIONES sube este rebuild respecto a lo ya publicado?
 *
 * La regla de la casa es que lo automático sólo puede ir a la baja, y hasta
 * ahora vivía repartida: `isDowngrade` la aplica al CLI del curador y al motor
 * de veredictos, pero nadie miraba el resultado agregado de un rebuild. Así se
 * coló lo que destapó la revisión independiente del 2026-08-18: un arreglo del
 * emparejador (dejar de casar por importe cuando el objeto no coincide) hizo
 * caer esas afirmaciones a la vía sólo-entidad, que compara TÍTULOS y sí
 * devolvía `verificado` — y una acusación pública del PP subió de `parcial` a
 * `verificado` sobre un contrato que no acredita lo que denuncia. El arreglo
 * medía la distribución agregada, que bajaba, y no la dirección FILA A FILA.
 *
 * Sólo las acusaciones PARAN el rebuild: es la dirección que agrava lo que se
 * afirma de alguien, y merece que una persona la mire antes de publicar nada.
 * Las demás subidas sin firma tampoco se publican, pero no paran: se retienen
 * una a una (`retenerSubidasSinFirma`, verified-merge.ts), porque un contrato
 * nuevo casa cada poco y abortar por eso entrenaría a poner la escotilla cada
 * noche. Hasta el 26-12-2026 aquí ponía que ésas podían subir solas.
 *
 * Falla CERRADO, como su hermana de arriba.
 */
export function acusacionesQueSuben(
  antes: VerifiedItem[],
  despues: VerifiedItem[],
): Array<{ id: string; de: string; a: string }> {
  const previo = new Map(antes.map((it) => [it.claim.id, it.verification?.verdict]))
  const out: Array<{ id: string; de: string; a: string }> = []
  for (const it of despues) {
    if (it.claim?.type !== 'acusacion_publica') continue
    const de = previo.get(it.claim.id)
    const a = it.verification?.verdict
    if (de == null || a == null) continue // fila nueva: no hay «antes» que subir
    if (esSubida(de, a)) out.push({ id: it.claim.id, de, a })
  }
  return out
}

/**
 * Acusaciones que ESTRENAN id publicando por encima de `sin-datos`.
 *
 * El punto ciego de la guarda de arriba: una fila sin «antes» no puede subir,
 * y una re-extracción rehace los ids en bloque (este mismo trabajo cambió dos
 * plenos enteros: 369 ids nuevos, 155 de ellos acusaciones). No se bloquea
 * —una sesión recién transcrita tiene que poder publicar lo que diga el
 * cotejo— pero se CUENTA y se dice, que es lo que distingue «no había nada»
 * de «no lo miré».
 */
export function acusacionesNuevasFundadas(
  antes: VerifiedItem[],
  despues: VerifiedItem[],
): string[] {
  const conocidos = new Set(antes.map((it) => it.claim?.id))
  return despues
    .filter(
      (it) =>
        it.claim?.type === 'acusacion_publica' &&
        !conocidos.has(it.claim.id) &&
        it.verification?.verdict != null &&
        it.verification.verdict !== 'sin-datos',
    )
    .map((it) => it.claim.id)
}

/** Escotilla documentada, para cuando la subida sea deliberada y revisada. */
export const ANULAR_GUARDA_ACUSACIONES = 'CLAIMS_REBUILD_ALLOW_ACCUSATION_RAISE'

export function loadOverlay(): Overlay {
  if (!existsSync(OVERLAY)) return { version: 1, generatedAt: '', entries: {} }
  const o = JSON.parse(readFileSync(OVERLAY, 'utf8')) as Overlay
  validateOverlay(o)
  return o
}

/**
 * Validado también AL LEER: un sidecar editado a mano con una entrada HACIA
 * `acusacion_publica` revienta aquí cualquier rebuild antes de publicar nada —
 * la inyección de fallo que este mecanismo promete.
 */
export function loadReclassifications(): Reclassifications {
  if (!existsSync(RECLASSIFICATIONS)) return { version: 1, generatedAt: '', entries: {} }
  const r = JSON.parse(readFileSync(RECLASSIFICATIONS, 'utf8')) as Reclassifications
  validateReclassifications(r)
  return r
}

/** Igual que `loadReclassifications`, y validado al leer por lo mismo. */
export function loadReanchors(): Reanchors {
  if (!existsSync(REANCHORS)) return { version: 1, generatedAt: '', entries: {} }
  const r = JSON.parse(readFileSync(REANCHORS, 'utf8')) as Reanchors
  validateReanchors(r)
  return r
}

/**
 * Los grupos de un escaño y los de varios, de officials.json; `null` si no está
 * o no trae la composición (`escanosDe`), y quien la necesite falla cerrado.
 */
export function escanosEnDisco(): Escanos | null {
  if (!existsSync(OFFICIALS)) return null
  return escanosDe(JSON.parse(readFileSync(OFFICIALS, 'utf8')))
}

/**
 * Las atribuciones firmadas, validadas al leer como sus hermanos: una entrada
 * editada a mano con un grupo de un escaño o una firma que no es de una persona
 * revienta aquí cualquier recomposición antes de publicar nada.
 */
export function loadAtribucionesFirmadas(): AtribucionesFirmadas {
  if (!existsSync(RELABELS)) return { version: 1, generatedAt: '', entries: {} }
  const doc = JSON.parse(readFileSync(RELABELS, 'utf8')) as AtribucionesFirmadas
  validarAtribucionesFirmadas(doc, Object.keys(doc.entries ?? {}).length ? escanosEnDisco() : null)
  return doc
}

/** Las transcripciones de una sesión, la vigente primero, con el nombre que guarda `fuente`. */
export function textosDeLaSesion(plenoId: string): Array<{ fuente: string; texto: string }> {
  const out: Array<{ fuente: string; texto: string }> = []
  const vigente = resolve(TRANSCRIPTS_DIR, `${plenoId}.txt`)
  if (existsSync(vigente)) out.push({ fuente: 'current', texto: readFileSync(vigente, 'utf8') })
  const sustituidas = resolve(SUPERSEDED_DIR)
  if (!existsSync(sustituidas)) return out
  for (const nombre of archivosDe(readdirSync(sustituidas), plenoId)) {
    out.push({
      fuente: `superseded/${nombre}`,
      texto: readFileSync(resolve(sustituidas, nombre), 'utf8'),
    })
  }
  return out
}

/**
 * Lo que la recomposición comprueba de las firmas contra las declaraciones,
 * porque el validador sólo tiene la huella del literal y no su texto:
 *
 *  · un motivo que reimprime el literal —de la base o publicado— revienta, como
 *    cualquier fichero mal formado: la CLI nunca lo escribe;
 *  · un tramo que ya no contiene las palabras en ninguna transcripción de la
 *    sesión —se re-transcribió, se perdió el fichero— NO revienta: es el mundo
 *    que se movió, y la entrada pasa a obsoleta (`tramoPerdido`).
 *
 * `publicadas` son las declaraciones ya corregidas por los otros estratos: un
 * reanclaje cambia el literal publicado, y ése es el que se escuchó.
 */
export function comprobarFirmasAlLeer(
  firmadas: AtribucionesFirmadas,
  baseItems: VerifiedItem[],
  publicadas: ReadonlyMap<string, PlenoClaim>,
  textosDe: (plenoId: string) => Array<{ fuente: string; texto: string }> = textosDeLaSesion,
): Set<string> {
  const base = new Map(baseItems.map((it) => [it.claim.id, it.claim]))
  const textos = new Map<string, Array<{ fuente: string; texto: string }>>()
  const tramoPerdido = new Set<string>()
  for (const [id, e] of Object.entries(firmadas.entries ?? {})) {
    const publicada = publicadas.get(id)
    if (!publicada) continue
    if (motivoCitaElLiteral(e.reason, [base.get(id)?.verbatim ?? '', publicada.verbatim])) {
      throw new Error(
        `[relabel] ${id}: el motivo reimprime el literal de la declaración, y el fichero se sirve`,
      )
    }
    if (!textos.has(publicada.plenoId)) textos.set(publicada.plenoId, textosDe(publicada.plenoId))
    if (fuenteDelTramo(publicada.verbatim, textos.get(publicada.plenoId)!, e.segundos) === null) {
      tramoPerdido.add(id)
    }
  }
  return tramoPerdido
}

/** Los cuatro ficheros que se componen encima de la base, validados al leer. */
export interface Capas {
  overlay: Overlay
  reclas: Reclassifications
  reanclajes: Reanchors
  firmadas: AtribucionesFirmadas
}

export function cargarCapas(): Capas {
  return {
    overlay: loadOverlay(),
    reclas: loadReclassifications(),
    reanclajes: loadReanchors(),
    firmadas: loadAtribucionesFirmadas(),
  }
}

/**
 * La composición, sin escribir nada: los cinco estratos y lo que se comprueba
 * de las firmas contra las transcripciones. La usan las CLIs de las firmas
 * (`relabel-attribution`, `subir-veredicto`) para ver el alcance de un cambio
 * antes de hacerlo.
 *
 * Se niega si una subida firmada cae sobre una acusación pública: la CLI nunca
 * la escribe —mira el tipo publicado—, así que es un overlay editado a mano o un
 * tipo que cambió debajo, y subir una acusación sigue las reglas de /hallazgos
 * (src/scraper/subida-firmada.ts).
 */
export function componer(
  baseItems: VerifiedItem[],
  { overlay, reclas, reanclajes, firmadas }: Capas,
): { items: VerifiedItem[]; tramoPerdido: Set<string> } {
  // Sin firmas no hay nada que comprobar contra las transcripciones: ni se leen.
  let tramoPerdido = new Set<string>()
  if (Object.keys(firmadas.entries ?? {}).length > 0) {
    const sinFirmas = mergeVerified(baseItems, overlay, reclas, reanclajes)
    tramoPerdido = comprobarFirmasAlLeer(
      firmadas,
      baseItems,
      new Map(sinFirmas.map((it) => [it.claim.id, it.claim])),
    )
  }
  const items = mergeVerified(baseItems, overlay, reclas, reanclajes, firmadas, tramoPerdido)
  const sobreAcusaciones = subidasSobreAcusaciones(overlay, items)
  if (sobreAcusaciones.length > 0) {
    throw new Error(
      `[rebuild] ${sobreAcusaciones.length} subida(s) firmada(s) sobre una acusación pública ` +
        `(${sobreAcusaciones.join(', ')}): subir una acusación sigue las reglas de /hallazgos, ` +
        'no las de `subir-veredicto`. Retírala (`npm run subir-veredicto -- --retirar`) antes ' +
        'de recomponer.',
    )
  }
  return { items, tramoPerdido }
}

/**
 * Los ids cuya fila compuesta difiere de la publicada, en cualquier byte. Es el
 * alcance que comprueban las CLIs de las firmas antes de escribir: firmar una
 * declaración no puede republicar otra que nadie ha mirado.
 */
export function declaracionesCambiadas(
  publicadas: VerifiedItem[],
  compuestas: VerifiedItem[],
): string[] {
  const antes = new Map(publicadas.map((it) => [it.claim.id, JSON.stringify(it)]))
  const out: string[] = []
  for (const it of compuestas)
    if (antes.get(it.claim.id) !== JSON.stringify(it)) out.push(it.claim.id)
  const ahora = new Set(compuestas.map((it) => it.claim.id))
  for (const id of antes.keys()) if (!ahora.has(id)) out.push(id)
  return out
}

export async function rebuildVerified(
  opts: {
    refreshChunks?: boolean
    /**
     * Las declaraciones cuya atribución firmada se retira en esta misma
     * recomposición (`relabel-attribution --retirar`). Su grupo se pierde a
     * propósito, y la guarda de pérdida de atribución no las cuenta.
     */
    firmasRetiradas?: ReadonlySet<string>
  } = {},
): Promise<{
  total: number
  byVerdict: Record<ClaimVerdict, number>
  overlayApplied: number
  reclassApplied: number
  reanchorApplied: number
  firmadasApplied: number
  subidasRetenidas: number
}> {
  if (!existsSync(BASE)) {
    throw new Error(
      `[rebuild] ${BASE} missing — run \`npm run migrate:verified-split\` or \`npm run verify:pleno-claims\``,
    )
  }
  const base = JSON.parse(readFileSync(BASE, 'utf8')) as Snapshot
  const capas = cargarCapas()
  const { overlay, reclas, reanclajes, firmadas } = capas
  const { items: compuestas, tramoPerdido } = componer(base.items, capas)

  // Lo que la composición subiría sin la firma de nadie se queda como estaba.
  // Antes que las guardas y los recuentos: los dos miran lo que se publica.
  // Sin publicado no hay «antes», y soltaría de golpe todo lo que espera firma:
  // va comiteado, así que se recupera en vez de componer a ciegas.
  const publicadas = existsSync(VERIFIED)
    ? (JSON.parse(readFileSync(VERIFIED, 'utf8')) as Partial<Snapshot>).items
    : undefined
  if (!Array.isArray(publicadas)) {
    throw new Error(
      `[rebuild] ABORTADO: ${VERIFIED} falta o no trae declaraciones, y sin él no se ve qué ` +
        'veredictos subirían. Va comiteado: recupéralo de git antes de recomponer.',
    )
  }
  const { items, retenidas } = retenerSubidasSinFirma(publicadas, compuestas, overlay)
  const conocidas = new Set(publicadas.map((it) => it.claim.id))
  const estrenan = items.filter(
    (it) =>
      !conocidas.has(it.claim.id) &&
      it.claim.type !== 'acusacion_publica' && // ésas las cuenta su propio aviso, abajo
      it.verification.verdict !== 'sin-datos',
  )
  if (estrenan.length > 0) {
    process.stderr.write(
      `[rebuild] AVISO: ${estrenan.length} declaración(es) con id nuevo estrenan veredicto por ` +
        'encima de sin-datos, sin un estado anterior con que compararlas: ' +
        `${estrenan
          .slice(0, 5)
          .map((it) => it.claim.id)
          .join(', ')}${estrenan.length > 5 ? '…' : ''}\n`,
    )
  }
  if (retenidas.length > 0) {
    process.stderr.write(
      `[rebuild] ${retenidas.length} subida(s) de veredicto sin firma, retenida(s): se publica lo ` +
        'que ya se servía. Las mira una persona: se suben con `npm run subir-veredicto` o, si lo ' +
        'publicado ya no se sostiene, se bajan con `npm run downgrade-verdict`\n' +
        retenidas.map((r) => `  · ${r.id}: ${r.publica} → ${r.propone}\n`).join(''),
    )
  }

  // Los tres desenlaces de cada atribución firmada. Una obsoleta publica la
  // declaración sin el grupo firmado —y sin ninguno que lo contradiga—, así que
  // tiene que verse: una persona la vuelve a firmar o la retira.
  const firmOutcomes = desenlacesDeAtribucionFirmada(base.items, firmadas, tramoPerdido)
  for (const id of firmOutcomes.sinClaim) {
    process.stderr.write(
      `[rebuild] atribución firmada de ${id}: la declaración ya no está en la base\n`,
    )
  }
  const POR_QUE: Record<string, string> = {
    grupo: 'la base ya no dice el grupo registrado en from',
    literal: 'el literal de la base ya no es el que se firmó',
    tramo: 'el tramo firmado ya no contiene sus palabras en ninguna transcripción',
  }
  for (const { id, porque } of firmOutcomes.obsoletas) {
    process.stderr.write(
      `[rebuild] atribución firmada de ${id}: OBSOLETA — ${POR_QUE[porque]}. Sale sin el grupo ` +
        'firmado y sin ninguno que lo contradiga; la vuelve a firmar o la retira una persona ' +
        '(`npm run relabel-attribution`)\n',
    )
  }

  // Los tres desenlaces de cada reclasificación, a la vista en cada rebuild:
  // «no encontrada» u «obsoleta» plegadas en «aplicada» serían el verde hueco
  // de siempre (DATA_INTEGRITY regla 2).
  const reclasOutcomes = reclassificationOutcomes(base.items, reclas)
  for (const id of reclasOutcomes.sinClaim) {
    process.stderr.write(`[rebuild] reclasificación de ${id}: el claim ya no está en la base\n`)
  }
  for (const id of reclasOutcomes.obsoletas) {
    process.stderr.write(
      `[rebuild] reclasificación de ${id}: OBSOLETA — la base ya no dice el tipo registrado en from\n`,
    )
  }

  // Los mismos tres desenlaces para los reanclajes. Una entrada obsoleta —la
  // base cambió el literal por su cuenta— tiene que verse: significa que la
  // declaración volvió a quedarse sin la corrección que un curador firmó.
  const reancOutcomes = reanchorOutcomes(base.items, reanclajes)
  for (const id of reancOutcomes.sinClaim) {
    process.stderr.write(`[rebuild] reanclaje de ${id}: el claim ya no está en la base\n`)
  }
  for (const id of reancOutcomes.obsoletas) {
    process.stderr.write(
      `[rebuild] reanclaje de ${id}: OBSOLETO — la base ya no dice el literal registrado en from\n`,
    )
  }

  // Y lo que el overlay publica por encima de la base que se compone ahora:
  // una entrada juzgada contra otra base, que ésta dejó por encima. Contra
  // `base.items` y no contra lo fusionado, donde la entrada ya pisó a la base.
  // Avisa y no se niega: es un estado que ya estaba, no algo que haga este
  // rebuild, y negarse retendría cualquier otra bajada hasta que una persona
  // decida ésta. Lo detalla `check:veredictos`; nada automático lo toca. Las
  // subidas firmadas no salen aquí: están por encima a propósito y las decidió
  // una persona (`subidasFirmadas`, verified-merge.ts).
  for (const p of overlayOutcomes(base.items, overlay).porEncima) {
    process.stderr.write(
      `[rebuild] overlay de ${p.id}: POR ENCIMA de su base — publica ${p.publica} y la base dice ` +
        `${p.base} (${p.source}). Lo decide una persona; lo detalla \`npm run check:veredictos\`\n`,
    )
  }

  const byVerdict: Record<ClaimVerdict, number> = {
    verificado: 0,
    parcial: 0,
    contradicho: 0,
    'sin-datos': 0,
    'promesa-repetida': 0,
  }
  for (const it of items)
    byVerdict[it.verification.verdict] = (byVerdict[it.verification.verdict] ?? 0) + 1

  // Antes de escribir nada: ¿esto SUBE alguna acusación ya publicada?
  if (existsSync(VERIFIED) && !process.env[ANULAR_GUARDA_ACUSACIONES]) {
    const publicado = JSON.parse(readFileSync(VERIFIED, 'utf8')) as Snapshot
    const nuevas = acusacionesNuevasFundadas(publicado.items ?? [], items)
    if (nuevas.length > 0) {
      // No se bloquea: una sesión recién transcrita tiene derecho a publicar lo
      // que diga el cotejo. Pero se dice, porque la guarda de abajo no puede
      // verlas y «no había nada que mirar» y «no lo miré» no son lo mismo.
      process.stderr.write(
        `[rebuild] AVISO: ${nuevas.length} acusación(es) con id nuevo publican por encima de ` +
          `sin-datos y ninguna guarda las compara con un estado anterior: ${nuevas
            .slice(0, 5)
            .join(', ')}${nuevas.length > 5 ? '…' : ''}\n`,
      )
    }
    const suben = acusacionesQueSuben(publicado.items ?? [], items)
    if (suben.length > 0) {
      throw new Error(
        `[rebuild] ABORTADO: este rebuild subiría ${suben.length} acusación(es) pública(s) ya ` +
          'publicadas, y lo automático aquí sólo puede ir a la baja.\n' +
          suben.map((s) => `  · ${s.id}: ${s.de} → ${s.a}\n`).join('') +
          '  Si la subida es correcta, la firma una persona: revísala y publícala por su vía, o\n' +
          `  pon ${ANULAR_GUARDA_ACUSACIONES}=1 y queda escrito.`,
      )
    }
  }

  // En veda, ningún grupo nuevo ni cambiado llega a lo publicado. Sin escotilla:
  // la veda acaba sola, y lo que espera se publica en la primera pasada tras ella.
  // La veda se pregunta sólo si hay algo que pondría o cambiaría un grupo: así
  // un rebuild que no toca atribuciones no depende de promises.json.
  const publicadoVeda = existsSync(VERIFIED)
    ? ((JSON.parse(readFileSync(VERIFIED, 'utf8')) as Snapshot).items ?? [])
    : []
  const cambian = atribucionesQueCambianEnVeda(publicadoVeda, items)
  if (cambian.length > 0) {
    const veda = vedaActiva()
    if (veda) {
      throw new Error(
        `[rebuild] ABORTADO: veda electoral hasta ${veda}, y este rebuild pondría o cambiaría el ` +
          `grupo de ${cambian.length} declaración(es):\n` +
          cambian
            .slice(0, 10)
            .map((c) => `  · ${c.id}: ${c.de ?? '—'} → ${c.a}\n`)
            .join('') +
          '  En veda no se atribuye nada. La base que lo trae espera al fin de la veda.',
      )
    }
  }

  // Y antes de escribir nada: ¿esto empobrece lo que ya está publicado?
  if (existsSync(VERIFIED) && !process.env[ANULAR_GUARDA_ATRIBUCION]) {
    const publicado = JSON.parse(readFileSync(VERIFIED, 'utf8')) as Snapshot
    // Una firma que se retira en esta misma recomposición pierde su grupo a
    // propósito: no cuenta, ni antes ni después.
    const fuera = opts.firmasRetiradas ?? new Set<string>()
    const contadas = (xs: VerifiedItem[]) => xs.filter((it) => !fuera.has(it?.claim?.id))
    const antes = atribucionesDeBloc(contadas(publicado.items ?? []))
    const despues = atribucionesDeBloc(contadas(items))
    if (rebuildEmpobreceAtribucion(antes, despues)) {
      const obsoletas = firmOutcomes.obsoletas.map((o) => o.id)
      throw new Error(
        `[rebuild] ABORTADO: publicar esto dejaría el corpus con ${despues} citas atribuidas a un ` +
          `bloc donde ahora hay ${antes} (${antes - despues} menos).\n` +
          `  La atribución vive en claim.speakerGroup, o sea en la BASE, que el overlay NO protege.\n` +
          `  Base: ${BASE}\n` +
          (obsoletas.length > 0
            ? `  ${obsoletas.length} atribución(es) firmada(s) OBSOLETA(S) salen sin grupo: ` +
              `${obsoletas.join(', ')}. Una persona la(s) vuelve a firmar o la(s) retira ` +
              '(`npm run relabel-attribution`).\n'
            : '') +
          `  Si la base se regeneró sin el mapeo de voces, regenérala CON él en vez de publicar esto.\n` +
          `  Si la pérdida es lo que quieres, ${ANULAR_GUARDA_ATRIBUCION}=1 y queda escrito.`,
      )
    }
  }

  const out = {
    // Puntero de LINAJE, no fecha de escritura: `cotejarCompose` exige que sea
    // exactamente el del base y llama `contradice` a que lo publicado sea más
    // nuevo. Moverlo aquí rompería la única señal que detecta un republicado
    // que se quedó atrás.
    generatedAt: base.generatedAt,
    // El linaje por CONTENIDO: el sello dice de qué base salió en la copia
    // donde se compuso, y el base está gitignorado, así que otra copia tiene
    // otro. `cotejarCompose` casa esta huella con la del base en disco y sólo
    // usa los sellos para ordenar el desacuerdo (scripts/lib/cotejo-compose.ts).
    baseHuella: huellaDelBase(base),
    // Cuándo se escribió ESTO. Un cambio en el overlay reescribe el publicado
    // sin que el base se mueva —una retirada de pasada lo hizo el 27 de agosto—
    // y sin este campo el fichero fecha su contenido con el sello de otro.
    // `check:stamps` juzga por aquí en cuanto lo encuentra.
    composedAt: new Date().toISOString(),
    source: base.source,
    stats: {
      total: items.length,
      byVerdict,
      // Desde los items YA fusionados, para que el desglose describa lo que
      // se publica y no lo que dijo la pasada determinista.
      sinDatosPorque: resumirSinDatos(items.map((it) => it.verification)),
    },
    items,
  }
  writeFileSync(VERIFIED, JSON.stringify(out, null, 2) + '\n')

  const baseIds = new Set(base.items.map((it) => it.claim.id))
  const overlayApplied = Object.keys(overlay.entries).filter((id) => baseIds.has(id)).length

  if (opts.refreshChunks !== false) {
    const { rewriteChunksFromMonolith } = await import('./chunk-pleno-claims')
    rewriteChunksFromMonolith()
  }
  return {
    total: items.length,
    byVerdict,
    overlayApplied,
    reclassApplied: reclasOutcomes.aplicadas.length,
    reanchorApplied: reancOutcomes.aplicadas.length,
    firmadasApplied: firmOutcomes.aplicadas.length,
    subidasRetenidas: retenidas.length,
  }
}

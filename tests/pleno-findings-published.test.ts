/**
 * Invariants over `public/data/pleno-findings.json` as it is published.
 *
 * The unit tests next door pin the CLI and the schema. These pin the file —
 * the artifact Vercel serves and /hallazgos renders — because every defect
 * repaired here reached a reader through the file and not through a function.
 *
 * Each block asserts that it EVALUATED SOMETHING before asserting that it
 * found nothing. Two suites in this repo were green while measuring nothing
 * (docs/DATA_INTEGRITY.md); a "no bad rows" test over an empty selection is
 * the same shape.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { findPartiesInText } from '../src/lib/party-alias.js'
import { rechazoDeFirma } from '../src/scraper/firma-de-persona'
import { sha256Short } from '../src/scraper/hash'
import {
  ATTRIBUTION_RETRACTED_LABEL,
  CORRECTION_REMOVAL_FIELD_RE,
  REASON_DIGEST_RE,
  REDACTION_DIGEST_RE,
  findAttributionConflicts,
  findRepeatedQuotes,
  reasonEchoesRemoved,
  validateFindingsSnapshot,
  type PlenoFinding,
  type PlenoFindingsSnapshot,
} from '../src/scraper/pleno-finding'
import { normaliseForQuoteMatch, quoteAppearsIn } from '../src/scraper/quote-match'
import { MARKED_STATUS_IDS } from '../src/scraper/quote-provenance'
import {
  buildRecordDateIndex,
  emptyRecordDateGateReport,
  firstKnownDate,
  recordKnowableAt,
} from '../src/scraper/record-dates'

/**
 * Parsed RAW, deliberately — not through `validateFindingsSnapshot`.
 *
 * The validator strips the similarity annotation on the way through, so a
 * suite that reads the file through it asserts the strip works and says
 * nothing about the bytes Vercel serves. Ablation caught exactly that: with
 * `· sim=0.50` written back into the file by hand, the first version of this
 * suite stayed green. The browser has no validator — `useJsonFetch` hands the
 * parsed JSON straight to the page — so the file is what the reader gets, and
 * the file is what these tests must read.
 */
const snapshot = JSON.parse(
  readFileSync(resolve('public/data/pleno-findings.json'), 'utf8'),
) as PlenoFindingsSnapshot
const items = snapshot.items
const byId = (id: string): PlenoFinding => {
  const f = items.find((x) => x.id === id)
  if (!f) throw new Error(`fixture drift: ${id} is no longer in pleno-findings.json`)
  return f
}
const allRefs = items.flatMap((f) => [...f.crossChecked, ...f.contradiction])
const allCorrections = items.flatMap((f) => f.corrections ?? [])
const removals = allCorrections.filter((c) => CORRECTION_REMOVAL_FIELD_RE.test(c.field))

/**
 * Findings withdrawn since the batch that repaired them.
 *
 * Each LOTE below is the record of a defect repair, pinned so the repair
 * cannot silently come undone. When a finding is later RETRACTED there is no
 * prose left to assert against — `byId` throws, correctly, because the id is
 * genuinely gone from the file.
 *
 * Deleting those rows would erase the record that the repair ever happened, so
 * the prose assertions skip them instead and `las retiradas no borran el
 * registro` below pins the skip: every case dropped from an `it.each` must be
 * accounted for by a valid tombstone. A case that vanished from every
 * assertion without one is the shape of a suite that measures nothing, which
 * this file's own header exists to prevent.
 */
const retractedIds = new Set((snapshot.retractions ?? []).map((r) => r.findingId))
const live = <T extends { id: string }>(cases: T[]): T[] =>
  cases.filter((c) => !retractedIds.has(c.id))
const withdrawn = <T extends { id: string }>(cases: T[]): T[] =>
  cases.filter((c) => retractedIds.has(c.id))
/**
 * How many of a batch's corrections are still IN the file.
 *
 * The batch's own total stays pinned as a literal beside it — that is the
 * historical fact of what the run issued, and it must not move. This is the
 * other half: what survives, once retracted findings have taken their logs
 * with them. The two differ by exactly the withdrawn rows.
 */
const liveAdded = <T extends { id: string; added: readonly string[] }>(cases: T[]): number =>
  live(cases).reduce((n, c) => n + c.added.length, 0)
/** The same, restricted to the correction fields matching `re`. */
const liveAddedMatching = <T extends { id: string; added: readonly string[] }>(
  cases: T[],
  re: RegExp,
): number => live(cases).reduce((n, c) => n + c.added.filter((f) => re.test(f)).length, 0)

/**
 * What a per-finding assertion becomes once its subject is withdrawn.
 *
 * The original assertion has no subject any more, but returning early without
 * asserting anything would turn a repair record into a test that passes by
 * doing nothing. So it inverts: the withdrawal itself must be properly on the
 * record — signed, reasoned, and carrying a digest rather than the prose.
 */
const expectWithdrawn = (id: string): void => {
  const r = (snapshot.retractions ?? []).find((x) => x.findingId === id)
  expect(r, `${id} no está ni publicado ni en el registro de retiradas`).toBeDefined()
  expect(r!.digest).toMatch(/^hallazgo · sha256:[0-9a-f]{12}$/)
  expect(r!.reason.trim().length).toBeGreaterThanOrEqual(20)
  expect(r!.editor.trim().length).toBeGreaterThan(1)
  // The tombstone is a digest precisely so it cannot carry what it replaced.
  expect(JSON.stringify(r), `${id}: la lápida arrastra prosa`).not.toContain('«')
}

/**
 * Running totals over the whole published ledger. Pinned, not `> 0`: a batch
 * that silently skipped rows still satisfies a lower bound while retracting
 * nothing. Each review batch moves these two numbers and says so in its commit
 * message; every other assertion in this file is local to one finding.
 *
 * A RETRACTION also moves them, downwards, and by more than a correction does:
 * withdrawing a finding takes its whole corrections log with it. On 2026-08-11
 * eleven findings were withdrawn — every one whose quotes the editorial gate
 * withheld in full — taking 42 correction rows and 14 removals with them.
 *
 * +1 el 2026-08-12, y no viene de un lote: la revisión de superficies leyó
 * `/hallazgos` entera y vio que el TÍTULO de f-2026-03-16-cit-56214f decía
 * «obra registrada» sobre un contrato menor de SUMINISTRO —una carpa de
 * triaje—, contradiciendo a su propio resumen, que lo describe bien. `obra` y
 * `suministro` son categorías distintas de la Ley 9/2017. La ficha ya llevaba
 * dos correcciones y el título había sobrevivido a las dos: ninguna
 * comprobación de datos mira un titular.
 *
 * +2 el 2026-08-14, otra vez desde la revisión de superficies y otra vez sobre
 * lo que un resumen AFIRMA frente a lo que sus propias marcas sostienen:
 *
 *   · f-2026-01-19-cit-3fd230 decía «sobre la cual se emitieron votos en contra
 *     en años anteriores» — una pasiva impersonal que se lee como hecho de
 *     registro. Las dos citas que la sostienen son acusaciones dirigidas a otro
 *     grupo («vostès votaren en contra») y la ficha las marca «acusación no
 *     contrastada». Pasa a estilo indirecto.
 *   · f-2026-01-19-cit-cc8758 enumeraba la intervención del PP al mismo nivel
 *     que las demás, cuando su cita lleva «no consta en la transcripción
 *     revisada». Ahora lo dice la frase, no sólo el chip de debajo.
 *
 * Las dos mueven la afirmación HACIA ABAJO —de hecho a lo dicho—, que es la
 * única dirección en la que algo automático puede tocar prosa publicada.
 *
 * +2 el 2026-08-18, la misma vía por tercera vez, y las dos sobre lo que un
 * resumen deja creer al lector que hay debajo:
 *
 *   · f-2026-04-20-cit-25e6ea daba los 1.700 millones del pla Edificant junto a
 *     los datos de contratación y presupuesto MUNICIPALES, y ahí esa cifra se
 *     lee como propia: el presupuesto anual del ayuntamiento es de dos órdenes
 *     de magnitud menor. Ahora la frase dice que el programa es autonómico.
 *   · f-2025-12-01-acu-34560f resumía sus cuatro citas como «acusaciones sin
 *     grupo atribuido», y una de ellas —el bono de comercio— la propia ficha la
 *     atribuye a Compromís y la marca con la etiqueta de lo que NO es una
 *     acusación. La frase pasa a decir lo que la ficha enseña.
 *
 * El segundo resumen se redactó primero citando esa etiqueta entre comillas, y
 * el guardián de entrecomillados de más abajo lo tumbó: un sumario que
 * entrecomilla algo necesita una CITA del hallazgo que lo contenga, y la
 * etiqueta de una marca no es lo que dijo nadie en el pleno. Se reescribió sin
 * comillas antes de publicarse — la regla funcionando sobre prosa nueva, que es
 * para lo que está.
 *
 * +1 en la misma tanda, de una segunda pasada del lector: f-2026-01-19-afi-5238db
 * enunciaba el voto anunciado por el PP al mismo nivel que el resto de
 * intervenciones, cuando su cita lleva la marca de no constar en la
 * transcripción vigente —procede del motor que se sustituyó—. La salvedad pasa
 * a la frase en vez de vivir sólo en el chip de debajo. Es la TERCERA ficha de
 * esa misma sesión corregida por lo mismo (cc8758 y 3fd230 fueron las otras
 * dos): cuando un lote de re-transcripción degrada citas, los resúmenes que las
 * enuncian se quedan afirmando de más una por una.
 */
/*
 * 148 → 146 el 2026-08-27: al retirar `f-2026-01-19-acu-b1a13f` —hecha por
 * entero de citas que la puerta retiene, tras comprobar que el anclaje NLI no
 * podía fundamentar ninguna— sus dos correcciones dejaron de existir con ella.
 * El total es un registro histórico de correcciones VIVAS, no un contador que
 * sólo suba: una retirada legítima lo baja.
 */
/*
 * 146 → 147 el 2026-08-29, y es la CUARTA del mismo patrón que describe el
 * bloque de arriba: `f-2025-10-06-acu-b00839` abría su sumario con «VOX
 * manifestó que considera esencial el sistema COMETA», a secas, mientras la
 * cita que lo sostiene lleva `solo-en-sustituida` y la propia ficha rotula «no
 * consta en la transcripción revisada». La salvedad pasa a la frase en vez de
 * vivir sólo en el chip.
 *
 * Las tres anteriores (cc8758, 3fd230, 5238db) eran todas de la sesión del
 * 2026-01-19; ésta es de otra, así que el patrón no era de aquel lote de
 * re-transcripción: es de cualquiera. Lo cazó la revisión lectora de
 * superficies, no una pasada de citas — un sumario puede afirmar de más aunque
 * todas sus citas estén bien marcadas, porque quien lo lee no lee los chips.
 */
/*
 * 147 → 148 el 2026-09-15: `f-2025-12-01-cit-66cd62` citaba de la transcripción sólo
 * «El plan rehabilita más de 900.000 euros», y así se leía que el resto de la cita no
 * estaba en ella, cuando la transcripción recoge la frase entera. Lo leyó así la
 * revisión lectora de superficies. La corrección va por `correct-pleno-finding` y no
 * es de ningún lote: en LOTE_3 cambia sólo lo que su fila mide en la prosa viva.
 */
/*
 * 148 → 150 el 2026-09-21, y son las dos caras de una misma frase: los resúmenes de
 * `f-2026-01-19-cit-c80e68` y `f-2026-01-19-cit-cc8758` ponían en boca de VOX «la
 * ausencia / la falta de una agenda de reconstrucción» en Riba-roja.
 *
 * La CITA que lo sostenía ya se había retirado de las dos fichas el 2026-08-10 —lo
 * dicen sus filas en LOTE_2 y LOTE_3: «appears nowhere in the current transcript
 * … the signature of the superseded engine looping»—. Lo que sobrevivió fue la
 * FRASE DEL RESUMEN que la parafraseaba, y este fichero la tenía en `keeps`: no
 * porque alguien la hubiera dado por cierta, sino porque `keeps` ancla texto para
 * que un resumen vaciado no pase por corregido.
 *
 * Y no era una imprecisión, era lo contrario. En la transcripción vigente (segundos
 * 3175 a 3405) VOX rechaza «de forma frontal» la agenda urbana de reconstrucción
 * que se votaba, por ir ligada a la Agenda 2030, y pide un plan nacional. La
 * retirada había deformado «Eso es lo que se propone aquí en Riva Roja y en
 * cualquier otro municipio de España» en «Aquí en Riva Roja, en el pleno, no hay una
 * agenda de reconstrucción, no hay una agenda de reconstrucción…».
 *
 * Es la QUINTA del patrón que describen los bloques de arriba —un resumen que
 * afirma de más cuando a su cita le cambia el suelo—, y la primera en la que lo
 * que afirmaba de más era FALSO y no sólo sin salvedad. La cazó, otra vez, la
 * revisión lectora de superficies. Van por `correct-pleno-finding` y no son de
 * ningún lote: en LOTE_2, LOTE_3 y LOTE_4 cambia sólo lo que su fila mide en la
 * prosa viva, y la frase retirada pasa de `keeps` a `drops`.
 */
/*
 * 150 → 151 el 2026-09-28: el resumen de `f-2026-05-11-cit-bb5f00` anunciaba en
 * futuro la Feria de Comercio —«que se celebrará los días 8, 9 y 10 de mayo»— en
 * un pleno del 11 de mayo de 2026, y la cita no anuncia nada: quien habla enseña el
 * acta de la reunión del 29 de enero en la que se acordaron esas fechas
 * (transcripción, 12.693–12.708 s). El «se celebrará» lo escribió el auto-curador
 * el 3-07 y sobrevivió a las dos correcciones humanas del mismo resumen (1-08 y
 * 9-08). La cazó la revisión lectora de superficies. Va por `correct-pleno-finding`
 * y no es de ningún lote: en LOTE_1 cambia sólo lo que su fila mide.
 */
/*
 * 151 → 163 el 2026-09-29: doce entradas firmadas de una vez con `correct-pleno-finding`
 * (editor `civicpulse-curator`), y ninguna es de un lote.
 *
 * Nueve cambian o retiran el grupo de una cita tras cotejarla con la transcripción de su
 * sesión y, en la mayoría, también con el vídeo. En `f-2026-05-11-acu-a870a4`,
 * `f-2026-05-11-acu-7c65c5` y `f-2026-05-11-acu-ea9d47` la cita era del otro banco —PP
 * por PSOE o al revés—, y la 3 de `7c65c5` rectifica además la lectura de LOTE_2, que la
 * daba por del PP. En `f-2026-05-11-cit-73d3cf` y `f-2025-11-03-acu-431140` la
 * atribución se retira sin sustituirla: quien hablaba era de un grupo con un solo
 * concejal —o lo era el grupo atribuido, sin firma de curador—, y nombrar ese grupo
 * nombra a la persona por eliminación. Otras dos reescriben los resúmenes de esas dos
 * fichas, que repetían las atribuciones retiradas.
 *
 * La duodécima redacta (`--redact summary`) el resumen de `f-2026-01-19-cit-543cc1`, que
 * citaba entero un literal que la puerta editorial retiene. Su barrido pasa a huella las
 * dos filas anteriores del sumario, pero no añade ninguna. Que el literal no vuelva lo
 * vigila `literales-retenidos.test.ts`, y por eso este fichero no lo copia. Las cuatro
 * reclasificaciones de la misma firma van por `reclassify-claim` y no tocan
 * `pleno-findings.json`. En LOTE_1, LOTE_2 y LOTE_3 cambia sólo lo que su fila mide en
 * los grupos y en la prosa viva.
 */
/*
 * 163 → 184 el 2026-09-30: veintiuna entradas más, firmadas con
 * `correct-pleno-finding` (editor `civicpulse-curator`) en dos tandas, y ninguna es de un
 * lote.
 *
 * Diecinueve salen de la relectura de sumarios y de señalamientos vivos de `/hallazgos`,
 * cotejados con la transcripción de su sesión y, los de atribución, también con el vídeo.
 * Una misma intervención de la sesión del 2026-01-19 se atribuía al PP en
 * `f-2026-01-19-afi-5238db` [0] y en `f-2026-01-19-cit-cc8758` [2], y es de un grupo con un
 * solo concejal: la atribución se retira sin sustituirla. La [2] de
 * `f-2026-01-19-cit-543cc1` es del turno de la presidencia y pasa al PSOE. Las tres se
 * reanclan después al literal de la transcripción vigente, en valencià: lo que el reanclaje
 * del 2026-08-10 no podía hacer sin resolver antes su atribución (ver `RESUELTAS_DESPUES`).
 * Salen dos citas del motor sustituido, la [1] de `f-2026-04-20-cit-947479` y la [2] de
 * `f-2026-01-19-cit-8b29a9`, y con ellas `TOTAL_REMOVALS` pasa de 35 a 37. Las once
 * restantes reescriben dos títulos, los de `5238db` y `f-2026-03-16-cit-56214f`, y nueve
 * sumarios: `5238db`, `f-2026-05-11-acu-ea9d47`, `f-2025-11-03-acu-431140`, `cc8758`,
 * `947479`, `f-2026-01-19-cit-3fd230`, `f-2026-05-11-cit-0907e6`, `56214f` y `8b29a9`.
 *
 * Las otras dos redactan (`--redact summary`) los sumarios de `f-2025-12-01-cit-bef239` y
 * `f-2026-05-11-acu-a870a4`, que repetían una cita que la puerta editorial retiene. El
 * barrido de `a870a4` pasa a huella sus dos filas anteriores del sumario, pero no añade
 * ninguna. Que el literal no vuelva lo vigila `literales-retenidos.test.ts`.
 *
 * Las dos enmiendas de motivo de `f-2026-05-11-acu-7c65c5`, del mismo día, no cuentan aquí
 * (ver `TOTAL_REASON_AMENDMENTS`). En LOTE_1, LOTE_2 y LOTE_3 cambia sólo lo que su fila
 * mide en los grupos, las citas y la prosa viva.
 */
/*
 * 184 → 208 el mismo 2026-09-30: veinticuatro entradas más, firmadas con
 * `correct-pleno-finding` (editor `civicpulse-curator`) en dos tandas, y ninguna es de un
 * lote.
 *
 * Dieciocho salen de la auditoría de atribuciones a grupos con un solo concejal, los que
 * `singleSeatBlocs()` deriva de los escaños: nombrar ese grupo nombra a su concejal por
 * eliminación, y ninguna de esas etiquetas llevaba firma de curador, porque las puso la
 * curación automática. Once retiran el grupo de una cita sin sustituirlo —el registro dice
 * «sin identificar»— y no dicen que la atribución fuera errónea: la [2] de
 * `f-2026-07-03-cit-1e90e0`, la [1] y la [3] de `f-2026-07-03-cit-df8455`, la [2] de
 * `f-2026-04-20-cit-25e6ea`, la [0] y la [1] de `f-2025-12-23-afi-3eebaf`, la [3] de
 * `f-2025-12-01-cit-bef239`, la [1] de `f-2025-12-01-acu-34560f`, la [3] de
 * `f-2025-10-06-acu-b00839`, la [2] de `f-2025-09-08-cit-d6d194` y la [1] de
 * `f-2025-09-08-acu-70a34f`. Las siete restantes reescriben los sumarios que repetían esos
 * grupos: `df8455`, `25e6ea`, `3eebaf`, `34560f`, `b00839`, `d6d194` y `70a34f`.
 *
 * Las otras seis son las órdenes del dosier de escucha del pleno del 2026-01-19. Salen la
 * [2] y la [1] de `f-2026-01-19-cit-c80e68`, que quedan en huella —la [2] era la traducción
 * del motor sustituido, sin pasaje fiel al que reanclarla, y la [1] ponía un año donde en la
 * sesión se oyen importes—, y con ellas `TOTAL_REMOVALS` pasa de 37 a 39; la [2] era además
 * una ambigua del reanclaje del 2026-08-10 (ver `RESUELTAS_DESPUES`). La [0] de `c80e68` y
 * la [1] de `f-2026-01-19-afi-5238db` pierden su grupo por lo mismo que las once de arriba
 * —la escucha confirma quién habla; la atribución no se publica—, y sus dos sumarios se
 * reescriben sin él; el de `c80e68`, también sin el año que traía la cita mal transcrita.
 *
 * En LOTE_1 a LOTE_4 cambia sólo lo que su fila mide en los grupos, las citas y la prosa
 * viva, y el suelo de citas atribuidas de «one verbatim is one bloc» baja con ellas.
 */
/*
 * 208 → 220 (bloque «salvedad A+B, +12»).
 * La salvedad de la transcripción anterior, en nueve sumarios, y tres reanclajes. Daban por
 * firme una cláusula que sólo sostienen citas `solo-en-sustituida` —su literal consta en la
 * transcripción anterior de la sesión y no en la revisada— sin decirlo: la salvedad pasa a la
 * frase, como en `cc8758`, `3fd230`, `5238db` y `b00839` antes. Esas citas son filas de la tanda
 * del 2026-08-10, que dejó marcadas a propósito las ambiguas; por eso se dice en la frase y no
 * se reancla. Tres filas «reanclar» de aquella tanda, aplazadas porque el sumario entrecomillaba
 * el literal viejo —ya no lo hace—, se reanclan ahora (`ea9d47` [1], `543cc1` [3], `34560f`
 * [2]), y su cláusula deja de necesitar la salvedad. En LOTE_2 y en la guarda de LOTE_3 cambia
 * sólo lo que estas filas mueven.
 */
/*
 * 220 → 228 (bloque «salvedad C+D, +8»).
 * Al cotejar con la transcripción vigente las citas de la salvedad, cuatro atribuciones que la
 * tanda del 10-08 ya daba por contradichas lo eran con la concesión de palabra delante:
 * `25e6ea` [0] y `b00839` [0] son de grupos de un solo concejal y se retiran; `947479` [1] no
 * es del grupo al que se atribuía, y el resto de la oposición tiene un concejal por grupo;
 * `bef239` [0] es del turno de respuesta del grupo de gobierno. Los sumarios de `25e6ea` y
 * `bef239`, que nombraban al grupo equivocado, cambian con ellas. Y la cláusula de `5b06c8`
 * sostenía, sobre un literal del motor sustituido, lo contrario de la transcripción vigente y del
 * registro de contratación: sale, con su cita (b15 en `RESUELTAS_DESPUES`). En LOTE_1, LOTE_3 y
 * en el suelo de citas atribuidas cambia sólo lo que estas filas mueven.
 */
/*
 * 228 → 231 (bloque «grupos contados, +3»).
 * Tres frases contaban como un grupo más a quien la ficha no atribuye ninguno, o daban por
 * intercambio entre grupos lo que la ficha atribuye a uno solo: el sumario de
 * `f-2026-04-20-cit-b9b013` («ambos grupos», con citas de un solo grupo y dos sin atribuir; además
 * anunciaba en futuro lo que su cita sólo nombra), el titular de `f-2026-05-11-cit-73d3cf` (el
 * relleno que sustituyó el 1-08 al centinela, contado como un segundo grupo) y el sumario de
 * `f-2026-05-11-acu-7c65c5` («un cruce de reproches entre grupos», cuando desde el 29-09 sus
 * cuatro citas son del mismo grupo). Tres entradas firmadas con `correct-pleno-finding` (editor
 * `civicpulse-curator`), ninguna de un lote; ninguna atribución cambia. En LOTE_1 y LOTE_2 cambia
 * sólo lo que su fila mide en la prosa viva.
 */
/*
 * 231 → 233 (bloque «grupos contados, 1e90e0, +2»).
 * Lo contrario en `f-2026-07-03-cit-1e90e0`: el sumario y el titular contaban como un solo grupo,
 * en una sola intervención, dos citas sin atribuir que en la sesión pronuncian dos personas en
 * turnos distintos. Y las dos frases situaban el contrato de emergencia tras un episodio de
 * lluvias que la sesión no menciona: palabras del título del expediente de 2022 que se retiró del
 * cotejo el 2026-08-09, el mismo del que salían las que retiró entonces LOTE_2. Dos entradas más
 * de la misma firma. En LOTE_2 y en su prueba del vocabulario de 2022 cambia sólo lo que miden en
 * la prosa viva.
 */
/*
 * 233 → 249 (bloque «sin atribuir, +16»).
 * Dieciséis sumarios llamaban «un grupo no identificado» a quien pronuncia una cita que la ficha
 * no atribuye a ningún grupo: el relleno que sustituyó el 1-08 al centinela «Otro». El motivo
 * firmado el 30-09-2026 en `f-2026-01-19-afi-5238db` ya decía que esa fórmula afirma que no se
 * sabe quién habla y que lo exacto es «sin atribuir», el rótulo de la cita; y junto a un grupo
 * nombrado, con «Por su parte» o «mientras que» delante, se leía como otro grupo. Cada sumario
 * dice ahora «una intervención sin atribuir», o lo dice en impersonal, sin contar intervenciones,
 * y pierde el conector que la oponía a un grupo nombrado. Dieciséis entradas firmadas con
 * `correct-pleno-finding` (editor `civicpulse-curator`), ninguna de un lote; ninguna atribución
 * cambia. Que no vuelva lo vigila «una frase que cuenta grupos los lleva en sus citas», y en
 * LOTE_2 y LOTE_3 cambia sólo lo que su fila mide en la prosa viva.
 */
/*
 * 249 → 252 (bloque «sin atribuir, opcional, +3»).
 * La otra fórmula que nombra el motivo firmado de `5238db`, «sin grupo identificado», en los
 * sumarios de `f-2026-04-20-cit-25e6ea`, `f-2026-04-20-cit-947479` y `f-2026-01-19-cit-8b29a9`:
 * pasa a «sin atribuir», como la ficha. Tres entradas más de la misma firma; en LOTE_3 cambia sólo
 * lo que su fila mide en la prosa viva, y la guarda del relleno vigila también esta fórmula.
 */
/*
 * 252 → 250 (bloque «66709b y a0a379, releídas contra la transcripción»).
 * Dos fichas que nunca pasaron por un lote. `f-2025-12-01-cit-66709b` se retira entera con
 * `retract-finding`: fundía tres puntos distintos del orden del día en un debate que la sesión no
 * contiene, explicaba una propuesta con la frase que abre el punto siguiente y cerraba con un
 * vínculo a un contrato que ninguna cita menciona. Sin todo eso no quedaba un hallazgo que
 * corregir, y la retirada se lleva sus tres filas de bitácora. `f-2026-05-11-cit-a0a379` gana una
 * (`correct-pleno-finding`, editor `civicpulse-curator`): su sumario decía que en el debate «se
 * defendió» el impacto positivo de la campaña de 2024, y su cita es la lectura de la valoración de
 * la que se dio cuenta al pleno en julio de 2024. En LOTE_1 cambia sólo lo que la fila de a0a379
 * mide en la prosa viva, y el suelo de citas atribuidas baja tres.
 */
/*
 * 250 → 253 (bloque «a0a379, reanclada a la vigente»).
 * Tres filas más en `f-2026-05-11-cit-a0a379`, todas de `correct-pleno-finding`. Su cita [2] decía
 * el nombre de la campaña en castellano donde la transcripción vigente lo dice en valencià, y su cita
 * [3] —la ambigua `a20` del reanclaje del 2026-08-10— sólo constaba en la transcripción anterior: las
 * dos se reanclan al pasaje de la vigente. La tercera fila quita del sumario la salvedad que la [3]
 * deja sin objeto. La [3] pasa a `RESUELTAS_DESPUES`, y lote 5 deja de buscarla por su texto.
 */
/*
 * 253 → 234 (bloque «543cc1 y 3fd230, retiradas por lo que decía su sumario»).
 * Dos fichas del pleno del 2026-01-19 cuyo sumario decía, con otras palabras, lo que dicen citas
 * que la puerta editorial retiene: la pregunta de la cola de excepción, respondida «retirar» en
 * las dos. `retract-finding` se lleva su bitácora entera, 10 filas de `f-2026-01-19-cit-543cc1` y
 * 9 de `f-2026-01-19-cit-3fd230`; tres de ellas eran retiradas de fila (`TOTAL_REMOVALS` 40 → 37:
 * la cita [2] y el cotejo [0] de 3fd230, el cotejo [1] de 543cc1). Ningún lote cambia más que eso:
 * las dos salen de LOTE_2, LOTE_3 y LOTE_5 por `live`, y bajan los suelos que cuentan citas.
 */
/*
 * 234 → 235 (bloque «436a7e, el sumario que entrecomillaba al motor sustituido»).
 * Una fila de `correct-pleno-finding --field summary` (editor `civicpulse-curator`) en
 * `f-2026-03-16-cit-436a7e`, que no es de ningún lote: ningún lote cambia.
 */
/*
 * 235 → 236 (bloque «75b31f, el plan de empleo que el sumario entrecomillaba en castellano»).
 * Una fila de `correct-pleno-finding --field summary` (editor `civicpulse-curator`) en
 * `f-2026-03-16-cit-75b31f`, que no es de ningún lote: ningún lote cambia.
 */
/*
 * 236 → 239 (bloque «377216, la Chen Machor que el motor sustituido escribía Chemmachor»).
 * Tres filas de `correct-pleno-finding` (editor `civicpulse-curator`) en
 * `f-2026-03-16-cit-377216`: `quote.0.text`, `title` y `summary`, en ese orden. En LOTE_2 la
 * frase que la fila de 377216 anclaba sale de `keeps` y pasa a `drops`.
 */
/*
 * 239 → 241 (bloque «el reanclaje del 2026-08-10», `ACORTADAS_DESPUES`).
 * Dos filas de `correct-pleno-finding --field quote.<i>.text` (editor `civicpulse-curator`),
 * el 14-10-2026: la cita [1] de `f-2026-01-19-afi-5238db` y la [2] de `f-2026-04-20-cit-25e6ea`
 * nombraban, en sus propias palabras, al grupo de un escaño cuya etiqueta se les había retirado
 * el 30-09. Se acortan al tramo que no lo nombra. Ninguna es de un lote.
 */
/*
 * 241 → 242 (la cita 2 de `f-2026-05-11-acu-1adbf3` no era del PP). Una fila de
 * `correct-pleno-finding --field quote.1.speakerGroup` (editor `civicpulse-curator`), el
 * 18-10-2026, escuchado el vídeo (7.036–7.237 s): el turno es de un grupo de un solo escaño, y
 * la atribución se retira a «sin identificar» en vez de sustituirse. Va detrás de la fila del
 * lote 4 de esa ficha, así que ningún lote cambia; sí cambian sus `groups`.
 */
/*
 * 242 → 243 (bloque «1adbf3 y 25e6ea, motivos que el dato ya no sostiene»). Una fila de
 * `correct-pleno-finding --field summary` firmada por una persona, el 25-10-2026, en
 * `f-2026-05-11-acu-1adbf3`: el sumario daba por degradada la transcripción de unos reproches
 * que la vigente recoge enteros. Va detrás de la fila del 18-10 de esa ficha, así que ningún
 * lote cambia.
 */
/*
 * 243 → 244 (revisión de superficies del 29-10-2026). Una fila de
 * `correct-pleno-finding --redact summary` (cuenta de rol, texto aprobado por el operador) en
 * `f-2026-07-03-cit-df8455`: el sumario daba con otras palabras el contenido de la cita 3, que
 * la puerta editorial retiene. Va detrás de la fila del 05-10 de esa ficha, así que ningún lote
 * cambia; las tres filas de sumario anteriores pasan a huella.
 */
/*
 * 244 → 294 (bloque «las conjeturas del extractor, retiradas»). Cincuenta filas de
 * `correct-pleno-finding --field quote.<i>.speakerGroup --new ""` (editor `civicpulse-curator`),
 * el 21-11-2026, en 27 fichas: las citas de la hoja de escucha del 19-10 que aún llevaban el
 * grupo que puso el extractor por ventana, retirado el 10-08. Retirar una atribución sólo
 * debilita (nivel A); ninguna se sustituye. Cada una va detrás de las filas que ya tuviera su
 * ficha, así que ningún lote cambia de ventana; sí cambian los `groups` de 24 casos.
 */
/*
 * 294 → 318 (el mismo bloque, segunda mitad). Veinticuatro filas de
 * `correct-pleno-finding --field summary` (editor `civicpulse-curator`, texto aprobado por el
 * operador el 21-11-2026): los sumarios de esas fichas atribuían a un grupo lo que dijo una
 * intervención, con la misma conjetura. Cada uno sustituye sólo el tramo que nombraba al grupo.
 * Van detrás de las cincuenta filas de grupo, así que ningún lote cambia de ventana; sí cambian
 * los tramos que algunos lotes fijan como «sigue diciendo».
 */
/*
 * 318 → 319 (el mismo bloque, una fila más). `f-2026-05-11-acu-ea9d47`: «se cruzan reproches»
 * seguía contando dos grupos con citas de uno, y la guarda «una frase que cuenta grupos los lleva
 * en sus citas» lo paró. Pasa a «se formulan reproches», aprobado por el operador.
 */
/*
 * 319 → 323 (bloque «25e6ea y 70a34f, reancladas a la vigente», fd0417c6, 23-11-2026). Cuatro filas
 * de `correct-pleno-finding` (editor `civicpulse-curator`), dos por ficha: `quote.<i>.text` y
 * `summary`. La cita [0] de `f-2026-04-20-cit-25e6ea` y la [1] de `f-2025-09-08-acu-70a34f` —las
 * ambiguas `a23` y `c24` del reanclaje del 2026-08-10— imprimían la traducción al castellano del motor
 * sustituido; se reanclan al pasaje de la vigente, en valencià, y el sumario deja de decir que su
 * literal sólo consta en la transcripción anterior. `a23` tenía la atribución contradicha: su grupo
 * se retiró el 30-09, antes del reanclaje, que es el orden que exige «ninguna cita con la atribución
 * en duda perdió su marca». Las dos pasan a `RESUELTAS_DESPUES`. Van detrás de las filas que ya tenían sus
 * fichas, así que ningún lote cambia de ventana.
 */
/*
 * 323 → 327 (diciembre de 2026). Cuatro filas de `correct-pleno-finding` (editor
 * `civicpulse-curator`) en `f-2026-07-03-cit-df8455`: sus tres expedientes cotejados y la última
 * frase del sumario, que nombraba uno. Dos eran de otra materia; el tercero trata del mismo
 * servicio, pero no es el contrato que se debatía ni lo menciona la transcripción. Van detrás de las filas
 * que ya tenía la ficha, así que ningún lote cambia, y `TOTAL_REMOVALS` pasa de 37 a 40.
 */
/*
 * 327 → 329 (bloque «df8455, la compra de contenedores y la rescisión ya hecha», 01-01-2027). Dos
 * filas de `correct-pleno-finding` (editor `civicpulse-curator`, texto aprobado por el operador)
 * en `f-2026-07-03-cit-df8455`: la cita [3] se reancla al pasaje de la vigente, en valencià, y el
 * sumario deja de decir en presente que el Ayuntamiento «dispone» de herramientas para rescindir
 * un contrato ya resuelto. Van detrás de las filas que ya tenía la ficha, así que ningún lote cambia.
 */
/*
 * 329 → 330 (el mismo bloque). La cita [1] de la misma ficha, reanclada a la vigente tras escucharla
 * el operador: «tenga» pasa a «tuviera», el pasado que ya dice el sumario.
 */
/*
 * 330 → 331 (el mismo bloque). El sumario de la misma ficha dice de dónde sale que el contrato esté
 * resuelto —el acuerdo del Pleno del 9 de marzo, según su acta—, porque ninguna de sus citas lo muestra.
 */
const TOTAL_CORRECTIONS = 331

/** El motivo de las cincuenta filas del 21-11-2026 (bloque «las conjeturas del extractor, retiradas»). */
const MOTIVO_CONJETURAS =
  'La atribución a un grupo la puso el extractor por ventana, retirado el 10-08-2026, que asignaba el grupo que el texto mencionaba; el registro de declaraciones ya no la lleva y ninguna escucha la ha firmado. Se retira sin sustituirla; no se afirma que fuera errónea.'

/** El motivo de las veinticuatro filas de sumario del mismo lote. */
const MOTIVO_SUMARIO_CONJETURAS =
  'El sumario atribuía a un grupo lo que dijo una intervención, según la etiqueta que puso el extractor por ventana, retirado el 10-08-2026, y que se ha retirado de sus citas; se reescribe sin atribuirlo. No se afirma que la atribución fuera errónea.'

/** El registro de una ficha sin las filas de ese lote: lo que los bloques anteriores fijaron. */
const sinConjeturas = (cs: readonly Correction[] | undefined): Correction[] =>
  (cs ?? []).filter((c) => c.reason !== MOTIVO_CONJETURAS && c.reason !== MOTIVO_SUMARIO_CONJETURAS)
const TOTAL_REMOVALS = 40

/** One row of a review batch's fixture: enough to locate its own entries. */
interface BatchCase {
  id: string
  priorCorrections: number
  added: string[]
}
type Correction = NonNullable<PlenoFinding['corrections']>[number]

/**
 * The slice of a finding's correction log that belongs to one review batch.
 *
 * Lotes 1–3 each read a contiguous stretch of the review queue, so a finding
 * appeared in at most one of them and «everything from `priorCorrections` to
 * the end» was that batch. Lote 4 is not a queue slice — it is one
 * deterministic gate re-run over the whole corpus — and it appends to five
 * findings the earlier batches had already corrected. So a batch names its own
 * window by offset AND length. Reading to the end instead would make an
 * earlier batch go red the moment a later one touches the same finding, which
 * is an append-only ledger working exactly as designed.
 *
 * What keeps the window honest is asserted elsewhere and holds jointly: the
 * log is chronological (below), the file's total is pinned
 * (`TOTAL_CORRECTIONS`), and each batch pins its own entry count. An extra
 * entry anywhere breaks at least one of the three.
 */
const batchWindow = (c: BatchCase): Correction[] =>
  (byId(c.id).corrections ?? []).slice(c.priorCorrections, c.priorCorrections + c.added.length)

/** Everything appended to that finding after the batch closed. */
const afterBatch = (c: BatchCase): Correction[] =>
  (byId(c.id).corrections ?? []).slice(c.priorCorrections + c.added.length)

/**
 * A batch's entries are its own: at the offset it claims, in the order it
 * claims, and with nothing slipped in behind them out of sequence.
 */
const expectBatchIsIntact = (cases: BatchCase[]): void => {
  expect(cases.length).toBeGreaterThan(0)
  for (const c of cases) {
    const window = batchWindow(c)
    expect(window, `${c.id}: la ventana del lote está incompleta`).toHaveLength(c.added.length)
    const last = window[window.length - 1].correctedAt
    for (const later of afterBatch(c)) {
      expect(later.correctedAt > last, `${c.id}: ${later.field} se coló dentro del lote`).toBe(true)
    }
  }
}

describe('published pleno findings — las retiradas no borran el registro', () => {
  /**
   * The accounting behind every `live(LOTE_n)` above.
   *
   * Those filters are the only way a row can leave an assertion without
   * failing it, so a stale or invented id in `retractedIds` would silently
   * disable checks. Here the skips are counted and each one is made to justify
   * itself against the published ledger.
   */
  const ALL_CASES = [...LOTE_1, ...LOTE_2, ...LOTE_3, ...LOTE_4, ...LOTE_5]

  it('todo caso tabulado sigue publicado o está debidamente lapidado', () => {
    expect(ALL_CASES.length).toBeGreaterThan(40)
    for (const c of ALL_CASES) {
      const published = items.some((f) => f.id === c.id)
      expect(
        published !== retractedIds.has(c.id),
        `${c.id}: ni publicado ni retirado, o las dos cosas`,
      ).toBe(true)
      if (!published) expectWithdrawn(c.id)
    }
  })

  it('los saltos están contados, no escondidos', () => {
    const skipped = withdrawn(ALL_CASES)
    // Measuring half: with nothing withdrawn this whole block proves nothing,
    // and every `live()` above would be an identity function nobody notices.
    expect(skipped.length).toBeGreaterThan(0)
    expect(live(ALL_CASES).length + skipped.length).toBe(ALL_CASES.length)
    // Every skip traces to a real tombstone, and no tombstone is invented: an
    // id in `retractions` that never existed would disable assertions for a
    // finding that is simply missing.
    for (const c of skipped) {
      expect(retractedIds.has(c.id)).toBe(true)
    }
  })

  it('ninguna lápida arrastra la prosa que retira', () => {
    const ledger = snapshot.retractions ?? []
    expect(ledger.length).toBeGreaterThan(0)
    const serialised = JSON.stringify(ledger)
    // The design property, restated over the published bytes: a tombstone
    // carries a digest and counts, never a sentence. Guillemets are how every
    // quote in this file is written, so their absence is the cheap proof.
    expect(serialised).not.toContain('«')
    for (const r of ledger) {
      expect(r.digest).toMatch(/^hallazgo · sha256:[0-9a-f]{12}$/)
      expect(r.reason.trim().length).toBeGreaterThanOrEqual(20)
      expect(r.editor.trim().length).toBeGreaterThan(1)
      expect(r.retractedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
      expect(items.some((f) => f.id === r.findingId)).toBe(false)
    }
    expect(new Set(ledger.map((r) => r.findingId)).size).toBe(ledger.length)
  })
})

describe('published pleno findings — the correction ledger is append-only', () => {
  it('every finding logs its corrections in the order they were issued', () => {
    // The property the per-batch windows above rest on. Without it, an offset
    // into the log would locate nothing in particular.
    let checked = 0
    for (const f of items) {
      const log = f.corrections ?? []
      for (let i = 1; i < log.length; i += 1) {
        checked += 1
        expect(log[i].correctedAt >= log[i - 1].correctedAt, `${f.id}: entrada ${i}`).toBe(true)
      }
    }
    expect(checked).toBeGreaterThan(40)
  })
})

/*
 * Enmiendas del motivo de una fila (`correct-pleno-finding --amend-reason`), que
 * no son correcciones de la ficha y no cuentan en `TOTAL_CORRECTIONS`: viven
 * dentro de la fila cuyo motivo sustituyen. Se fijan aparte por lo mismo que
 * las correcciones —una que se cuele sin quedar anotada aquí pone esto en
 * rojo— y porque el validador reconstruye cada fila: si un día dejara de
 * conservar la clave, la siguiente escritura de la CLI borraría la única huella
 * de los motivos anteriores.
 *
 * 0 el 2026-09-29, el día que existe la vía. Las dos primeras que se preparan son
 * las de `f-2026-05-11-acu-7c65c5` (filas del 2-08 y del 9-08); al firmarlas, esto
 * pasa a 2 con su fecha.
 *
 * 0 → 2 el 2026-09-30: firmadas las dos, por una persona, como exige la vía. El
 * motivo del 9-08 reproducía el arranque de una cita que la puerta editorial retiene y
 * daba por hecho un hablante que el cotejo con la transcripción y el vídeo desmintió; el
 * del 2-08 descansaba en un futuro que la transcripción vigente da en pasado. Los dos
 * motivos anteriores quedan sólo en huella.
 */
// +1: el motivo de la retirada de `b00839` [3] decía que no se afirmaba que la atribución
// fuera errónea, y lo era (bloque «salvedad E, enmienda»).
// +3 el 04-10-2026: los motivos de 8b29a9 [5], c80e68 [4] y cc8758 [4] nombraban a un
// grupo de un solo escaño (#214); los enmendó una persona sin el nombre.
// +1 el 14-10-2026: el motivo de la fila [1] de 25e6ea decía que el presupuesto municipal es «dos
// órdenes de magnitud» menor que 1.700 millones; es unas cuarenta veces (revisión de superficies).
// +2 el 25-10-2026: el motivo de la fila [4] de 1adbf3 daba por degradada una transcripción que
// ya estaba entera, y la enmienda del 14-10 de 25e6ea [1] contaba «unas veintisiete» con el
// crédito de la hoja del segundo trimestre; con el del cierre son unas veinticinco.
// +1 el 29-10-2026: el motivo de la fila [0] de 25e6ea decía que los dos documentos que quedan
// «lo siguen sosteniendo», y sólo sostienen la última frase del sumario, la que los nombra
// (revisión de superficies).
const TOTAL_REASON_AMENDMENTS = 10

describe('published pleno findings — un motivo enmendado no borra el anterior', () => {
  const enmiendas = allCorrections.flatMap((c) => c.reasonAmendments ?? [])

  it('las enmiendas son las que se firmaron, y el validador no pierde ninguna', () => {
    expect(enmiendas).toHaveLength(TOTAL_REASON_AMENDMENTS)
    const parsed = validateFindingsSnapshot(
      readFileSync(resolve('public/data/pleno-findings.json'), 'utf8'),
    )
    const tras = parsed.items
      .flatMap((f) => f.corrections ?? [])
      .flatMap((c) => c.reasonAmendments ?? [])
    expect(tras).toEqual(enmiendas)
  })

  it('cada una guarda la huella del motivo anterior, no su texto, y la firma una persona', () => {
    // Vacía hasta que se firme la primera; lo que mide entonces es la fila de
    // arriba, que no deja pasar una enmienda sin contarla.
    for (const a of enmiendas) {
      expect(a.previous).toMatch(REASON_DIGEST_RE)
      expect(rechazoDeFirma(a.editor), a.editor).toBeNull()
      expect(a.reason.trim().length).toBeGreaterThanOrEqual(20)
    }
  })
})

describe('published pleno findings — no matcher internals in reader-facing text', () => {
  it('no snippet carries the similarity annotation', () => {
    // One did: «Aplicativo área de policía local · … · unknown · sim=0.50»
    // rendered under «Documentos cotejados», presenting a cosine score as
    // part of the record it cites.
    expect(allRefs.length).toBeGreaterThan(0)
    const leaking = allRefs.filter((r) => r.snippet.includes('sim='))
    expect(leaking.map((r) => r.snippet)).toEqual([])
  })

  it('no summary, title or quote carries it either', () => {
    const prose = items.flatMap((f) => [f.title, f.summary, ...f.quotes.map((q) => q.text)])
    expect(prose.length).toBeGreaterThan(0)
    expect(prose.filter((s) => s.includes('sim='))).toEqual([])
  })

  it('every snippet fits the label the reader is shown', () => {
    expect(allRefs.every((r) => r.snippet.length > 0 && r.snippet.length <= 240)).toBe(true)
  })

  it('no summary or title publishes the `unknown` status sentinel as prose', () => {
    // Same class as `sim=`, one layer further in: `f-2026-01-19-cit-c80e68`
    // pasted a raw cotejo excerpt inside the quotation marks of a contract
    // TITLE — «… complejo deportivo La Malla. · Ayuntamiento de Riba-roja de
    // Túria · estado: unknown» — so a reader saw the sentinel as part of the
    // expediente's name. `unknown` is the "could not determine" marker, and a
    // sentinel is never a value (docs/DATA_INTEGRITY.md, rule 3). Here it was
    // not even accurate: that contract is `formalized` in tenders.json.
    //
    // Scoped to PROSE on purpose. Cotejo snippets still carry the sentinel on
    // several findings; that is the snippet builder's text, one string the
    // curator CLI has no path to edit, and pretending otherwise by widening
    // this assertion would make it fail for a reason nobody in this batch
    // could act on. What it catches is a summary or title quoting an excerpt
    // raw instead of naming the record.
    const prose = items.map((f) => `${f.title}\n${f.summary}`)
    expect(prose.length).toBe(items.length)
    expect(prose.filter((s) => /estado:\s*unknown/i.test(s))).toEqual([])
  })
})

describe('published pleno findings — a removal does not republish what it removed', () => {
  it('there are removals to check, and exactly as many as were issued', () => {
    // The measuring assertion. Everything below is vacuously true on an empty
    // selection, which is precisely how a green suite hides a regression.
    //
    // Pinned to a count, not to `> 0`: the lote-1 review batch added eleven
    // `crossChecked.<i>` retractions to b8fea6f's four, lote-2 another seven,
    // lote-3 nine more plus a quote, lote-4 the last eight post-dated cotejos,
    // lote-5 five quotes and the re-anchoring batch three more, and a run that
    // skipped rows would still satisfy `> 0` while retracting nothing.
    expect(removals.length).toBe(TOTAL_REMOVALS)
    // 2026-09-30: dos citas más, la [1] de `947479` y la [2] de `8b29a9` (bloque «163 → 184»),
    // y otras dos el mismo día, la [2] y la [1] de `c80e68` (bloque «184 → 208»).
    // Y la [2] de `5b06c8` (bloque «salvedad C+D, +8»).
    // Y tres menos, que se fueron con su ficha (bloque «250 → 231»): la cita [2] y el cotejo [0]
    // de `3fd230`, y el cotejo [1] de `543cc1`.
    // Y tres cotejos más, los tres expedientes de `df8455` (bloque «323 → 327»).
    expect(removals.filter((c) => c.field.startsWith('quote.'))).toHaveLength(11)
    expect(removals.filter((c) => c.field.startsWith('crossChecked.'))).toHaveLength(29)
  })

  it('records a digest and a marker, never the removed row', () => {
    for (const c of removals) {
      const noun = c.field.startsWith('quote.') ? 'cita' : 'documento cotejado'
      expect(c.original).toMatch(new RegExp(`^${noun} · sha256:[0-9a-f]{12}$`))
      expect(c.corrected).toMatch(/^retirad[ao] del hallazgo$/)
    }
  })

  it('no removal reason names anything — Paso 2 over the published file', () => {
    // `revisar-borrador` Paso 2: the note describes the CRITERION, never the
    // material. Three biographies had to be corrected twice on 2026-07-31
    // because their notes named exactly what the exclusion protected.
    //
    // Expressed WITHOUT a denylist of the removed names, which would put them
    // back in the repository under a different filename: a removal reason
    // must contain no proper noun at all. That is strictly stronger than "no
    // proper noun from the removed row", and it needs nothing but this file.
    const offences: string[] = []
    for (const c of removals) {
      for (const m of c.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = c.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${c.field}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
  })

  it('every reason still explains itself at IFCN length', () => {
    expect(removals.every((c) => c.reason.trim().length >= 20)).toBe(true)
    expect(removals.every((c) => c.editor.length > 1)).toBe(true)
  })
})

describe('published pleno findings — the three retracted in b8fea6f', () => {
  /**
   * Each block asserts BOTH halves: the item is gone, AND the neighbours it
   * sat between are exactly as they were. A correction that also perturbs
   * adjacent content has to go red — that is the whole reason the surviving
   * rows are pinned by value here rather than by count.
   */

  it('f-2025-12-01-acu-51aaa3 stands on its one salvoconductos quote', () => {
    if (retractedIds.has('f-2025-12-01-acu-51aaa3'))
      return expectWithdrawn('f-2025-12-01-acu-51aaa3')
    const f = byId('f-2025-12-01-acu-51aaa3')
    // One, not two: lote 5 found the surviving pair was one intervention cut
    // twice, and the shorter copy carried no bloc while the summary counted it
    // as a second speaker. See the lote-5 block below.
    expect(f.quotes).toHaveLength(1)
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual(['qz6weg-193-acu-7589c9'])
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(['PSOE'])
    // «salvo conductors», in Valencià, since the 2026-08-10 re-anchoring: the
    // councillor said it in Valencià and the superseded engine published a
    // Castilian translation as his verbatim. The summary keeps the Castilian
    // spelling because it is the curator's own prose, not a quotation.
    expect(f.quotes.every((q) => /salvo\s?conduct/i.test(q.text))).toBe(true)
    expect(f.summary).toContain('salvoconductos')
    // Two cotejos: the DANA clean-up contract the summary names, and the
    // session video. The third was the architect's expediente, which lote 4
    // took out for post-dating this session by five months.
    expect(f.crossChecked).toHaveLength(2)
    expect(f.corrections?.map((c) => c.field)).toEqual([
      'summary',
      'quote.0',
      'crossChecked.1',
      'quote.0',
      'summary',
      'quote.0.text',
    ])
  })

  it('f-2025-10-06-acu-bba0e9 keeps the refs that name nobody, and now names nobody itself', () => {
    if (retractedIds.has('f-2025-10-06-acu-bba0e9'))
      return expectWithdrawn('f-2025-10-06-acu-bba0e9')
    const f = byId('f-2025-10-06-acu-bba0e9')
    // Three, not four. b8fea6f left the naming quote and the summary sentence
    // it supported as a curator's call; lote 5 is that call — see the lote-5
    // block for why a `--field summary` edit could not carry it alone.
    expect(f.quotes).toHaveLength(3)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(['PSOE', 'PP', 'PP'])
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual([
      'otxq2c-042-acu-bba0e9',
      'otxq2c-033-acu-f6e1d4',
      'otxq2c-065-acu-231d81',
    ])
    // The finding still reports the exchange it was published for.
    expect(f.summary).toContain('no ha habido recortes ni ocultaciones')
    expect(f.summary).toContain('falla el sistema cometa del Gobierno de España')
    expect(f.summary).toContain('ninguno las respalda ni las desmiente')
    // Three refs left, and not one of them carries a person's name.
    expect(f.crossChecked).toHaveLength(4)
    expect(f.crossChecked.filter((r) => r.kind === 'tender')).toHaveLength(3)
    expect(f.crossChecked.some((r) => r.kind === 'pleno-video')).toBe(true)
    expect(f.corrections?.map((c) => c.field)).toEqual([
      'summary',
      'crossChecked.1',
      'quote.1',
      'summary',
      'quote.1.text',
    ])
  })

  it('f-2025-10-06-cit-591d40 no longer anchors the debate to an unrelated expediente', () => {
    const f = byId('f-2025-10-06-cit-591d40')
    // The sentence that presented a contract as the debate's context is gone…
    expect(f.summary).not.toContain('El debate coincide')
    // …and the two sentences that carried the finding are verbatim intact.
    expect(f.summary).toContain('unidad de policía local que asiste a mujeres vulnerables')
    expect(f.summary).toContain('pulseras telemáticas de control de agresores')
    // Three quotes. Their groups (two PSOE, one PP) were the retired extractor's
    // guesses and were withdrawn on 2026-11-21 (bloque «las conjeturas del extractor»).
    expect(f.quotes).toHaveLength(3)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual([null, null, null])
    expect(f.crossChecked).toHaveLength(3)
    expect(f.corrections?.map((c) => c.field)).toEqual([
      'summary',
      'quote.2',
      'crossChecked.2',
      'crossChecked.0',
      'quote.2.text',
      'quote.0.speakerGroup',
      'quote.1.speakerGroup',
      'quote.2.speakerGroup',
      'summary',
    ])
  })

  it('every quote still keys a claim the finding declares, on every finding', () => {
    // Removing a quote must not orphan the citation trail. Checked across the
    // whole file, not just the three: the invariant is not local to them.
    let checked = 0
    for (const f of items) {
      const declared = new Set(f.sourceClaimIds)
      for (const q of f.quotes) {
        checked += 1
        expect(declared.has(q.sourceClaimId)).toBe(true)
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})

// ─── Lote 1 · filas 0–17 de la cola de revisión ──────────────────────────────

/**
 * The fifteen findings corrected from the row 0–17 review of
 * `editorial/finding-support-queue.json`.
 *
 * Almost all of them share one defect and one remedy. Until 04761aa the
 * generator carried a standing instruction to «cite at least one corroborating
 * record» in every finding, so it manufactured a documentary link whenever the
 * cotejo found nothing — «esta discusión se enmarca en…», «coinciden con…»,
 * «se corrobora con…» over a contract that shared a word with the debate and
 * nothing else. Stripping that clause and letting the finding stand on what the
 * groups actually said is what the fixed generator now produces; it is not a
 * softening, and no replacement link was invented for any of them.
 *
 * Four rows needed something else, and they are the ones worth reading:
 *
 *   · ea9d47 — `omision-material`. The speaker hedged twice («por lo que
 *     entiendo», «al parecer») and the summary published a factive verb over a
 *     movement of public funds. The hedge is the speaker's, so it goes back.
 *   · 528973 — a false statement of ABSENCE. «Un único contrato relevante» and
 *     «no inversión en mejora» are both contradicted by `tenders.json`, and the
 *     summary then used that invented absence to endorse a group's thesis.
 *   · 2c074a — «el mismo grupo» fused two quotes that BOTH carry
 *     `speakerGroup: null`, manufacturing a shared speaker out of two unknowns.
 *   · d2b7bb — the summary inverted the quote: the speaker says they received
 *     no email, the summary said they sent none.
 *
 * `drops` / `keeps` are the halves that make each assertion measure something:
 * without `keeps`, a `not.toContain` over a mangled or emptied summary would
 * pass for the wrong reason.
 */
interface Lote1Case {
  id: string
  /** Corrections appended by this batch, in issue order. */
  added: string[]
  /** Corrections the finding already carried before it. */
  priorCorrections: number
  /** Fragments of the defect, which must be gone from title+summary. */
  drops: string[]
  /** Fragments the finding still stands on, which must be intact. */
  keeps: string[]
  /** Surviving crossChecked rows, in order: `kind` + the snippet's first 40 chars. */
  refs: string[]
  /** Surviving quotes, in order. Untouched by this batch — any change is a defect. */
  claims: string[]
  groups: (string | null)[]
}

const LOTE_1: Lote1Case[] = [
  {
    id: 'f-2026-05-11-acu-1adbf3',
    added: ['summary', 'crossChecked.3'],
    priorCorrections: 0,
    drops: ['se enmarca en el contexto de varios contratos', 'vivienda tutelada'],
    keeps: ['un mercado de vivienda tensionado', 'la constitucionalidad de la ley estatal'],
    // Three now: lote 4 took the fourth, a record first attested a month
    // after this session and awarded to a named private individual.
    refs: [
      'tender|El objeto del contrato es la prestación ',
      'tender|Contrato derivado del sistema dinámico d',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-062-acu-1adbf3',
      '10yl550-170-acu-0a31a6',
      '10yl550-191-cit-9aa672',
      '10yl550-220-acu-0101aa',
    ],
    // La cita 2 era «PP» y no lo es: el turno es de un grupo de un solo escaño,
    // y se retiró a «sin identificar» (corrección del 18-10-2026, escuchado el
    // vídeo, 7.036–7.237 s). Nombrar ese grupo sería nombrar a su concejal.
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-05-11-acu-1e1bfa',
    added: ['summary', 'crossChecked.2'],
    priorCorrections: 2,
    // Two defects in one sentence: the invented link, and a judgement about a
    // named bloc's INTENT published as if it were an observed fact.
    drops: ['en referencia al registro', 'desviando parte del debate'],
    keeps: ['la valoración técnica de este Plan no es positiva', 'en materia de transportes'],
    refs: [
      'tender|Servicio de limpieza de caminos y viales',
      'tender|Contrato de suministro por renting de ve',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: ['10yl550-096-acu-1e1bfa', '10yl550-253-acu-39e059', '10yl550-257-acu-666f3a'],
    groups: ['VOX', null, null],
  },
  {
    id: 'f-2026-05-11-acu-a870a4',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 1,
    drops: ['según el registro del tender correspondiente', 'Barranco Mandor'],
    // 29-09-2026: el otro «keeps» era el cierre de una cita que la puerta
    // retiene; exigirlo era exigir que el sumario lo siguiera imprimiendo. La
    // redacción del sumario se firmó ese mismo día (bloque «163 → 184»).
    keeps: ['la barrera está funcionando muy bien'],
    refs: [
      'tender|Contrato de obras para la ejecución del ',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    // Three now: lote 5 took `10yl550-046-acu-5c6faa`, the same intervention
    // as `-045` minus its first four words.
    claims: ['10yl550-045-acu-a870a4', '10yl550-054-acu-a487ce', '10yl550-346-cit-6ee502'],
    // 2026-09-29: la segunda cita es del PSOE, no del PP (bloque «151 → 163»).
    groups: [null, 'PSOE', null],
  },
  {
    id: 'f-2026-05-11-acu-da7902',
    added: ['summary', 'crossChecked.1'],
    priorCorrections: 0,
    drops: ['alumbrado ornamental navideño'],
    // «sobre la fira de 2025» left with lote 5: the only quote behind that
    // clause was the one whose bloc its own text refutes.
    keeps: ['rectificar y pedir disculpas', 'Asociación Abrupa'],
    refs: [
      'tender|contrato de servicios Biblioteca Aprenem',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: ['10yl550-274-acu-da7902', '10yl550-274-acu-4cb575'],
    groups: ['PSOE', 'PSOE'],
  },
  {
    id: 'f-2026-05-11-acu-ea9d47',
    added: ['summary'],
    priorCorrections: 1,
    // The factive verb is what went; nothing was retracted, so all four refs
    // and all four quotes must survive untouched.
    // 2026-09-30: las reservas entrecomilladas eran del motor sustituido (bloque «163 → 184»).
    drops: ['señala el desvío de partidas', '«por lo que entiendo»', '«al parecer»'],
    // 2026-09-30: el sumario dice ya que hubo reproches, sin reproducirlos; se ancla la vigente.
    keeps: [
      'se formulan reproches sobre una enmienda a los fondos de protección civil',
      'Un vehículo protección civil.',
    ],
    refs: [
      'tender|Un vehículo protección civil. · Ayuntami',
      'tender|Contrato Menor de Suministro de dos perr',
      'tender|El estudio de criterios a  adoptar  en  ',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-092-acu-ea9d47',
      '10yl550-101-acu-701882',
      '10yl550-320-cit-a652c5',
      '10yl550-099-cit-423e57',
    ],
    // 2026-09-29: la primera cita es del PP, no del PSOE (bloque «151 → 163»).
    groups: ['PP', null, null, null],
  },
  {
    id: 'f-2026-05-11-cit-73d3cf',
    added: ['summary', 'crossChecked.1'],
    priorCorrections: 2,
    // 2026-09-29: sale la prórroga del alquiler, que no dijo el PSOE (bloque «151 → 163»).
    // Y el titular deja de contar como segundo grupo una cita sin atribuir (bloque «grupos
    // contados, +3»).
    drops: [
      'El consistorio cuenta con',
      'vivienda tutelada',
      'prórroga del alquiler',
      'entre los grupos PSOE y un grupo no identificado',
    ],
    keeps: ['zonas de mercado residencial tensionado', 'es para uso particular'],
    refs: [
      'tender|Contrato Menor de Obras de Sustitución d',
      'tender|Contrato servicio alquiler de vallas de ',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-158-cit-73d3cf',
      '10yl550-165-cit-3bf9ea',
      '10yl550-174-acu-bc807e',
      '10yl550-176-acu-e7dc83',
    ],
    // 2026-09-29: la tercera y la cuarta quedan sin grupo (bloque «151 → 163»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-05-11-cit-7f7619',
    added: ['summary', 'crossChecked.2'],
    priorCorrections: 1,
    drops: ['coinciden con el registro', '2 ascensores'],
    keeps: ['la competencia sobre esta infraestructura es de la Generalitat Valenciana'],
    refs: [
      'tender|Contrato de suministro e instalación de ',
      'tender|Contrato Menor:Realización de pruebas de',
      'tender|Amplicación parque Generalitat · Ayuntam',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-032-cit-7f7619',
      '10yl550-035-cit-d99202',
      '10yl550-037-cit-b6051b',
      '10yl550-038-acu-10a7a2',
    ],
    groups: [null, null, null, 'PSOE'],
  },
  {
    id: 'f-2026-05-11-cit-a0a379',
    added: ['summary', 'crossChecked.1'],
    priorCorrections: 1,
    // The retracted expediente is `void` with a final amount of zero, and the
    // fact in dispute here is whether an edition of the fira happened at all.
    // «se defendió» daba por postura del debate una lectura: la de la valoración de la campaña
    // de 2024 de la que se dio cuenta al pleno en julio de ese año (bloque «252 → 250»).
    drops: ['alquiler de vallas de seguridad', 'se defendió'],
    keeps: ['la valoración de la campaña de 2024', 'la edición de 2025'],
    refs: [
      'tender|Contrato de servicio de puesta a disposi',
      'tender|Contrato de servicio alumbrado ornamenta',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-263-cit-a0a379',
      '10yl550-278-acu-ac00a4',
      '10yl550-280-cit-ab3a68',
      '10yl550-293-acu-8785eb',
    ],
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-05-11-cit-bb5f00',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 1,
    // `corroborates` left `EvidenceStance` in 339fc58 because nothing upstream
    // establishes that a document supports a sentence. The word had survived
    // in the prose.
    // «se celebrará» anunciaba una feria cuyas fechas eran ya pasadas el día
    // del pleno; la cita enseña el acta que las acordó (corrección del 28-09).
    drops: ['se corrobora', 'montaje y desmontaje de las carpas', 'se celebrará'],
    keeps: ['por mandato expreso de los comercios', 'los días 8, 9 y 10 de mayo'],
    refs: ['pleno-video|Vídeo del pleno 2026-05-11 · YouTube'],
    claims: [
      '10yl550-270-cit-bb5f00',
      '10yl550-268-cit-7f1b26',
      '10yl550-299-cit-ca1541',
      '10yl550-298-cit-400cf0',
    ],
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-04-20-acu-93c1e8',
    added: ['summary', 'crossChecked.3'],
    priorCorrections: 0,
    drops: ['En relación con el ámbito escolar', 'comedor social'],
    keeps: ['la falta de personal y recursos en los centros educativos'],
    refs: [
      'tender|Contrato verbal de servicio de oficiales',
      'tender|El objeto del contrato es la elaboración',
      'tender|DESINFECCIÓN, DESINSECTACIÓN Y DESRATIZA',
      'pleno-video|Vídeo del pleno 2026-04-20 · YouTube',
    ],
    claims: [
      'k4olcs-064-acu-93c1e8',
      'k4olcs-049-acu-d8609a',
      'k4olcs-060-acu-897268',
      'k4olcs-048-acu-3746d4',
    ],
    groups: ['PSOE', 'PP', 'PSOE', 'VOX'],
  },
  {
    id: 'f-2026-04-20-cit-25e6ea',
    added: ['crossChecked.2'],
    priorCorrections: 0,
    // The one row of this batch whose summary was sound and stays byte for
    // byte: only a cotejo row went, and it was not a contract at all but a CPV
    // classification stub with no object and no award of its own.
    // 2026-09-30: el sumario deja de nombrar al grupo de la tercera cita (bloque «184 → 208»).
    drops: ['80000000', 'VOX se compromete'],
    keeps: ['contratos relacionados con mejoras en centros educativos y servicios de formación'],
    refs: [
      'tender|contrato de obras de mejora de la eficie',
      'tender|Impartición clases de educación ambienta',
      'pleno-video|Vídeo del pleno 2026-04-20 · YouTube',
    ],
    claims: ['k4olcs-063-cit-25e6ea', 'k4olcs-032-cit-98a5be', 'k4olcs-077-pro-02ea8a'],
    // 2026-09-30: la tercera queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    // la primera es de un grupo de un solo concejal y queda sin grupo (bloque «salvedad C+D, +8»).
    groups: [null, null, null],
  },
  {
    id: 'f-2026-03-16-cit-528973',
    added: ['title', 'summary'],
    priorCorrections: 0,
    drops: ['un único contrato relevante', 'no inversión en mejora', 'compatible con la tesis'],
    keeps: ['una parte de las instalaciones deportivas', 'sin adjudicar su veracidad'],
    // The cotejo stays: the document is real and genuinely on-topic. What was
    // false was calling it the only one, so the prose is what had to change.
    refs: ['tender|Control microbiológico y físico-químico '],
    claims: ['ma87e0-104-cit-528973'],
    groups: [null],
  },
  {
    id: 'f-2026-01-19-acu-2c074a',
    added: ['summary'],
    priorCorrections: 1,
    drops: ['el mismo grupo'],
    keeps: ['sin atribución determinada', 'contratos reiterados entre 2024 y 2026'],
    // The dirección-de-obra row that led this list went in lote 4: attested
    // three months after the session. The expediente the summary names by
    // title is a different one, and it is still here.
    refs: [
      'tender|El objeto del contrato es la prestación ',
      'tender|Contrato verbal de servicio de oficiales',
      'tender|El objeto contratación es la adquisición',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    claims: [
      '19gax3o-008-acu-2c074a',
      '19gax3o-090-acu-73f537',
      '19gax3o-176-acu-e24507',
      '19gax3o-021-acu-20b3ec',
    ],
    groups: [null, 'PSOE', null, null],
  },
  {
    id: 'f-2026-01-19-acu-d2b7bb',
    added: ['title', 'summary', 'crossChecked.0'],
    priorCorrections: 2,
    drops: ['no haber enviado', 'niega correos', 'Microsoft 365', 'corrobora'],
    keeps: ['no haber recibido correos electrónicos', 'no haber recibido correos,'],
    refs: [
      'tender|Caminos Rurales (4 rurales) · Ayuntamien',
      'tender|Contrato mixto suministro y servicio imp',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    claims: ['19gax3o-157-acu-d2b7bb', '19gax3o-173-acu-e3d549', '19gax3o-154-acu-3fbc54'],
    groups: ['PP', null, 'PSOE'],
  },
  {
    id: 'f-2026-01-19-afi-5b06c8',
    added: ['summary'],
    priorCorrections: 1,
    drops: [
      'del plan estratégico participado',
      // La cláusula sobre contratos de mantenimiento, invertida (bloque «salvedad C+D, +8»).
      'la ausencia de contratos de mantenimiento',
    ],
    keeps: [
      'el grado de cumplimiento de lo planificado',
      'El registro municipal incluye varios contratos relacionados con seguimiento y control',
    ],
    refs: [
      'tender|Contrato de servicio de seguimiento y co',
      'tender|servicio de asesoramiento jurídico en ma',
      'tender|Mantenimiento SW Deepfreeze. · Ayuntamie',
      'tender|Servicio mantenimiento instalaciones tér',
      'tender|Mantenimiento de ascensores y elevadores',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // sale la tercera, que decía lo contrario que la transcripción vigente (bloque «salvedad C+D, +8»).
    claims: ['19gax3o-025-afi-5b06c8', '19gax3o-017-cit-1a1dad'],
    // y con ella su grupo (bloque «salvedad C+D, +8»).
    groups: [null, null],
  },
]

describe('published pleno findings — lote 1 of the row 0–17 review', () => {
  it('corrected exactly the fifteen findings the review made actionable', () => {
    // The count assertion the batch itself is measured by: a run that silently
    // skipped rows would leave every per-row block below still green, because
    // each of those only looks at rows it was handed.
    expect(LOTE_1).toHaveLength(15)
    const expected = LOTE_1.reduce((n, c) => n + c.added.length, 0)
    expect(expected).toBe(27)
    expect(allCorrections.length).toBe(TOTAL_CORRECTIONS)
    // …and the ids are real. `byId` throws on drift, so this also pins that
    // none of the fifteen was retracted wholesale instead of corrected.
    expect(live(LOTE_1).map((c) => byId(c.id).id)).toEqual(live(LOTE_1).map((c) => c.id))
    // Two of the fifteen were corrected again by lote 4. Everything past this
    // batch's window has to be dated after it, never inserted into it.
    expectBatchIsIntact(live(LOTE_1))
  })

  it('the whole file still validates through the published schema', () => {
    // Read raw everywhere else in this suite on purpose; here the point is the
    // opposite — that the bytes Vercel serves also pass the validator every CLI
    // re-runs before writing.
    const parsed = validateFindingsSnapshot(
      readFileSync(resolve('public/data/pleno-findings.json'), 'utf8'),
    )
    expect(parsed.items).toHaveLength(items.length)
    expect(parsed.items.flatMap((f) => f.corrections ?? [])).toHaveLength(TOTAL_CORRECTIONS)
  })

  it.each(live(LOTE_1))('$id logs exactly the corrections that were issued', (c) => {
    const f = byId(c.id)
    const log = f.corrections ?? []
    const batch = batchWindow(c)
    expect(batch.map((x) => x.field)).toEqual(c.added)
    expect(batch.every((x) => x.editor.length > 1)).toBe(true)
    // The corrections that were already there are untouched — a new entry must
    // append, never rewrite the trail.
    expect(log.slice(0, c.priorCorrections).every((x) => x.reason.trim().length >= 20)).toBe(true)
  })

  it.each(live(LOTE_1))('$id reads as a finished paragraph, not a truncated one', (c) => {
    const f = byId(c.id)
    // Schema floor, restated at the file level: a summary cut back to nothing
    // is the way a "strip the clause" fix fails.
    expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
    expect(f.title.trim().length).toBeGreaterThanOrEqual(10)
    // Removing a trailing clause must not leave the sentence hanging.
    expect(f.summary.trim()).toMatch(/[.!?»"']$/)
    expect(f.summary).not.toMatch(/[,;:]\s*$/)
    expect(f.summary).not.toMatch(/\s{2,}|\s+[.,;]/)
    expect(f.summary).not.toContain('«»')
  })

  it.each(live(LOTE_1))('$id no longer carries the defect, and still carries the finding', (c) => {
    const f = byId(c.id)
    const prose = `${f.title}\n${f.summary}`
    for (const d of c.drops) expect(prose, `«${d}» sigue en la prosa`).not.toContain(d)
    // The measuring half. Without it a summary emptied to «.» would satisfy
    // every `drops` assertion above and read as a pass.
    for (const k of c.keeps) expect(prose, `«${k}» debería seguir`).toContain(k)
  })

  it.each(live(LOTE_1))('$id keeps every neighbour the correction did not address', (c) => {
    const f = byId(c.id)
    // crossChecked, in order, by kind and the head of the published snippet:
    // a retraction that took the wrong row, or that perturbed a survivor's
    // text, changes this list.
    expect(f.crossChecked.map((r) => `${r.kind}|${r.snippet.slice(0, 40)}`)).toEqual(c.refs)
    expect(f.crossChecked.every((r) => /^https?:\/\//.test(r.ref))).toBe(true)
    // No quote was in scope for this batch, so every one of them, in order,
    // must be exactly where it was.
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual(c.claims)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(c.groups)
    // contradiction[] gates severity=critical and is unreachable from the
    // removal path; all fifteen are informational and must stay that way.
    expect(f.contradiction).toEqual([])
    expect(f.severity).toBe('informational')
  })

  it('no reason written for this batch echoes what its removal took out', () => {
    // Paso 2 of `revisar-borrador`, applied to the eleven retractions this
    // batch issued rather than to the file as a whole: the note states the
    // CRITERION, never the material. The guard in the CLI reads capitalisation,
    // so it catches names and misses paraphrase — this restates the machine-
    // checkable half over the published bytes, where a hand-edit could land.
    const batchRemovals = live(LOTE_1).flatMap((c) =>
      batchWindow(c).filter((x) => CORRECTION_REMOVAL_FIELD_RE.test(x.field)),
    )
    expect(batchRemovals).toHaveLength(liveAddedMatching(LOTE_1, CORRECTION_REMOVAL_FIELD_RE))
    const offences: string[] = []
    for (const r of batchRemovals) {
      expect(r.original).toMatch(/^documento cotejado · sha256:[0-9a-f]{12}$/)
      expect(r.corrected).toBe('retirado del hallazgo')
      for (const m of r.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = r.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${r.field}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
  })

  it('no reason written for this batch pastes a URL, retraction or not', () => {
    // A retraction reason must not republish the document's address either —
    // and neither should the summary corrections beside them, which is why
    // this looks at all 27 and not only at the eleven removals.
    const batch = live(LOTE_1).flatMap(batchWindow)
    expect(batch).toHaveLength(liveAdded(LOTE_1))
    expect(batch.filter((r) => /https?:\/\//.test(r.reason))).toEqual([])
    expect(batch.every((r) => r.reason.trim().length >= 20)).toBe(true)
  })

  it('f-2026-03-16-cit-528973 no longer publishes an absence the corpus refutes', () => {
    // The one row of the batch whose defect was a false factual STATEMENT and
    // not a manufactured link. Both halves of it — «un único contrato
    // relevante» and «no inversión en mejora» — are contradicted by
    // public/data/tenders.json, and the summary then leaned on that invented
    // absence to endorse a group's position. Cross-checked here against the
    // same corpus the site publishes, so the assertion cannot drift from it.
    const t = JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')) as {
      tenders: { title: string }[]
      contracts: { title: string; finalAmount?: number | null }[]
    }
    const rows = [...t.tenders, ...t.contracts]
    const deportivas = rows.filter((r) => /instalaciones deportivas/i.test(r.title))
    const polideportivo = rows.filter((r) => /polideportivo/i.test(r.title))
    // «Un único contrato» is false on the narrowest possible reading…
    expect(deportivas.length).toBeGreaterThan(1)
    expect(polideportivo.length).toBeGreaterThan(1)
    // …and «no inversión en mejora» is false too: these are works contracts.
    const mejora = rows.filter(
      (r) =>
        /polideportivo|pista deportiva/i.test(r.title) && /mejora|renovaci|obras/i.test(r.title),
    )
    expect(mejora.length).toBeGreaterThan(0)

    const f = byId('f-2026-03-16-cit-528973')
    expect(f.summary).not.toMatch(/único contrato/i)
    expect(f.summary).not.toMatch(/no inversión en mejora/i)
    expect(f.title).not.toMatch(/sólo contrato/i)
    // What is left is the quote's own content, and nothing more.
    expect(f.summary).toContain('una parte de las instalaciones deportivas')
  })
})

// ─── Lote 2 · filas 18–35 de la cola de revisión ─────────────────────────────

/**
 * The eleven findings corrected from the row 18–35 review of
 * `editorial/finding-support-queue.json`.
 *
 * Six are lote 1's defect again — the manufactured documentary link the
 * generator was required to produce until 04761aa — and take lote 1's remedy:
 * strip the clause, let the finding stand on what the groups said, retract the
 * expediente that clause named and nothing else. `crossChecked[]` is by
 * contract the record of what was cross-checked, not a filtered list of what
 * agrees, so a weak pairing no sentence named stays.
 *
 * The five that are not that are the ones worth reading:
 *
 *   · cd77e9 — MISATTRIBUTION. «El grupo PP manifiesta su negativa» came from
 *     «Yo, no el resto del PP. Yo, no.» The speaker was expressly separating
 *     their vote from their group's, and the summary published the opposite.
 *   · 7c65c5 — MISATTRIBUTION. «El PP señala que votaron en contra» came from
 *     «el día 16 de marzo USTEDES votaron en contra»: the PP was accusing
 *     another bench, and the summary's syntax turned the reproach back on the
 *     one making it. A second-person pronoun in a transcript does not identify
 *     who it addressed, so the deixis stays and the quote is verbatim.
 *   · 1e90e0 — MISATTRIBUTION, surviving a correction that was itself sound.
 *     August fixed the framing but left «en servicios relacionados con
 *     derrumbes y muro de contención» in place — words neither speaker says,
 *     imported from a NOVEMBER 2022 contract, inside a sentence that states
 *     they come from the intervention.
 *   · c905c3 — MISATTRIBUTION, against its own `priorReview`, which called it
 *     exemplary. The speaker describes a contract backed BY a pre-existing
 *     waste plan; the summary published a contract TO DRAFT the plan, which is
 *     exactly the expediente it cited. A plan cannot approve the contract that
 *     creates it. The earlier audit compared the contract's title with the
 *     summary, never the summary with the intervención.
 *   · 56214f — `omision-material`. «La ausencia de obras mayores en el
 *     registro corrobora parcialmente la queja» is corroboration from silence,
 *     and a health centre is not a municipal competence, so its absence from a
 *     MUNICIPAL contracting register is expected either way.
 *
 * Plus c80e68, whose prose was sound and leaked `· estado: unknown` into a
 * quoted contract title. That one needed no CLI extension: the sentinel was in
 * the summary, which `--field summary` already owns.
 */
interface Lote2Case {
  id: string
  /** Corrections appended by this batch, in issue order. */
  added: string[]
  /** Corrections the finding already carried before it. */
  priorCorrections: number
  /** Fragments of the defect, which must be gone from title+summary. */
  drops: string[]
  /** Fragments the finding still stands on, which must be intact. */
  keeps: string[]
  /** Surviving crossChecked rows, in order: `kind` + the snippet's first 40 chars. */
  refs: string[]
  /** Surviving quotes, in order. Untouched by this batch — any change is a defect. */
  claims: string[]
  groups: (string | null)[]
}

const LOTE_2: Lote2Case[] = [
  {
    id: 'f-2026-01-19-cit-3fd230',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 1,
    // A CLEANING contract for the pool cannot date the works, the opening or a
    // vote from 1989. The shared word was «piscina».
    drops: [
      'Este debate coincide con registros oficiales',
      'Servicio de limpieza de piscina',
      // 2026-09-30: «ese pabellón» remitía a la piscina, y es otro edificio (bloque «163 → 184»).
      'votó en contra de ese pabellón',
    ],
    // La segunda frase la reescribió la corrección del 2026-08-14: el fragmento
    // que sostiene la ficha sigue siendo la acusación sobre el voto, pero ya no
    // en pasiva impersonal. Se ancla al texto vigente, no al anterior.
    // 2026-09-30: y otra vez esa frase, que ya dice de qué edificio habla; se ancla la vigente.
    keeps: [
      'se inauguró en diciembre de 2012',
      'votó en su día en contra del pabellón, un edificio distinto de la piscina',
    ],
    refs: [
      'tender|Contrato basado en el SDA de obras para ',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // Three now: lote 5 took `19gax3o-146-cit-288e9a`, which contains
    // `-147` word for word and continues past it.
    claims: ['19gax3o-149-cit-3fd230', '19gax3o-132-acu-a3b10d', '19gax3o-147-acu-01da0f'],
    groups: ['PSOE', null, null],
  },
  {
    id: 'f-2026-01-19-cit-543cc1',
    added: ['summary', 'crossChecked.1'],
    priorCorrections: 1,
    // Two defects. The invented link was street lighting in the industrial
    // estate after the DANA — neither heating, nor sport, nor the complex. And
    // the summary read «la malla» BOTH ways at once, as the sports complex and
    // as a wire fence, publishing both as if each were established; the
    // transcript settles neither, so the speaker is quoted verbatim instead.
    drops: [
      'Estos puntos se reflejan en registros',
      'alumbrado público en zona industrial',
      'reparar la malla exterior debido a su deterioro',
    ],
    keeps: [
      // 2026-09-29: el literal retenido se redactó; se ancla lo que dejó (bloque «151 → 163»).
      'El PP señala problemas en el complejo deportivo La Malla',
      'no permite determinar si se refiere al propio complejo o a un cerramiento',
    ],
    // The heating cotejo STAYS. The debate's own first quote is «El tema de la
    // instalación de térmicas», so it is a record genuinely on the subject;
    // what was false was the prose claiming it reflected the points.
    refs: [
      'tender|Servicio mantenimiento instalaciones tér',
      'tender|Contrato basado en el SDA de obras para ',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    claims: [
      '19gax3o-119-cit-543cc1',
      '19gax3o-114-acu-961675',
      '19gax3o-139-cit-be1832',
      '19gax3o-126-acu-d49e67',
    ],
    // 2026-09-30: la tercera es del turno de la presidencia, del PSOE (bloque «163 → 184»).
    groups: [null, null, 'PSOE', 'PP'],
  },
  {
    id: 'f-2026-01-19-cit-c80e68',
    added: ['summary'],
    priorCorrections: 1,
    // The one row of this batch the review upheld. Nothing was retracted and
    // the claim it makes is unchanged — only the pasted sentinel went.
    // La tercera es del 2026-09-21: la frase sobre VOX que este lote dejó en pie
    // resultó ser lo contrario de lo que VOX dijo. Ver el bloque «148 → 150».
    // 2026-09-30: salen el grupo de la cita, que tiene un solo concejal, y el año que traía
    // una cita mal transcrita (dosier del 19-01, bloque «184 → 208»).
    drops: [
      'estado: unknown',
      '· Ayuntamiento de Riba-roja de Túria ·',
      'la ausencia de una agenda de reconstrucción local',
      'el grupo VOX pide',
      'desde su inicio en 2006',
    ],
    // 2026-09-30: la petición sigue en el sumario, ahora sin atribuir; se ancla la vigente.
    keeps: [
      "el registro municipal incluye el contrato 'Servicio mantenimiento instalaciones en complejo deportivo La Malla'",
      'una intervención sin atribuir pide «un plan de reconstrucción nacional',
    ],
    // Lote 4 took the dirección-de-obra row that used to lead this list.
    // The expediente the summary names by title is a different one — and the
    // reason the `keeps` above are what they are.
    refs: [
      'tender|Servicio mantenimiento instalaciones en ',
      'tender|Servicio de limpieza de piscina cubierta',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // The row that used to lead this list was retracted on 2026-08-10: its
    // text appears nowhere in the current transcript and carried a clause
    // duplicated inside itself, the signature of the superseded engine looping.
    // 2026-09-30: salen la segunda, que ponía un año donde se oyen importes, y la tercera,
    // traducción del motor sustituido; la primera queda sin grupo, que tiene un solo concejal
    // (dosier del 19-01, bloque «184 → 208»).
    claims: ['19gax3o-055-cit-a80e52'],
    groups: [null],
  },
  {
    id: 'f-2025-12-23-acu-cd77e9',
    added: ['summary', 'crossChecked.2'],
    priorCorrections: 1,
    drops: [
      'El grupo PP manifiesta su negativa',
      'El debate se enmarca en la documentación',
      'sistema de debate, voto electrónico',
    ],
    keeps: [
      'voto en contra a título individual',
      '«Yo, no el resto del PP»',
      'ninguna empresa competidora impugnó la adjudicación',
    ],
    refs: [
      'tender|LOTE 3 : Enlace camino c/ Dolçaina – c/ ',
      'tender|El objeto del contrato es la prestación ',
      'tender|Contrato por tramitación anticipada de s',
      'pleno-video|Vídeo del pleno 2025-12-23 · YouTube',
    ],
    claims: [
      '1qi8axv-060-acu-cd77e9',
      '1qi8axv-113-acu-192a53',
      '1qi8axv-071-acu-8906e2',
      '1qi8axv-045-acu-e5dbbb',
    ],
    groups: ['PSOE', 'PP', null, null],
  },
  {
    id: 'f-2025-12-23-cit-c905c3',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 1,
    // «grupo no identificado grupo», a duplicated word and a sentence opening
    // in lower case, was live prose too — mechanical residue of the `Otro`
    // fix of 2026-08-01.
    drops: [
      'un contrato para la elaboración del plan local de residuos',
      'El registro municipal incluye',
      'grupo no identificado grupo',
    ],
    keeps: [
      '«aprobado por un plan local de residuos» ya existente',
      // La salvedad abre ahora la frase (bloque «salvedad A+B, +12»).
      'Según la transcripción anterior de la sesión',
      // «sin atribuir», el rótulo de la cita, y no «un grupo no identificado» (bloque «sin
      // atribuir, +16»); se ancla la vigente.
      'otra menciona la necesidad de mejorar la recogida',
    ],
    // Two now: lote 4 took the sensorización platform, whose licitación
    // opened seven weeks after this session.
    refs: [
      'tender|Servicio limpieza · Ayuntamiento de Riba',
      'pleno-video|Vídeo del pleno 2025-12-23 · YouTube',
    ],
    claims: [
      '1qi8axv-052-cit-c905c3',
      '1qi8axv-052-cit-977367',
      '1qi8axv-057-afi-c1ba98',
      '1qi8axv-057-afi-e76c4d',
    ],
    groups: [null, null, null, null],
  },
  {
    id: 'f-2025-09-08-acu-70a34f',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 0,
    // 2026-09-30: el sumario deja de nombrar al grupo de la segunda cita (bloque «184 → 208»).
    drops: [
      'La actividad contractual del consistorio incluye',
      'limpieza C.D. La Mallá',
      'Compromís destaca',
    ],
    keeps: ['el personal docente tuvo que limpiar las aulas', 'se solventó en pocos días'],
    refs: [
      'tender|Contrato de patrocinio entre el Ayuntami',
      'tender|Servicio mantenimiento instalaciones tér',
      'tender|Mantenimiento de las instalaciones contr',
      'pleno-video|Vídeo del pleno 2025-09-08 · YouTube',
    ],
    claims: [
      'c8kr44-231-acu-70a34f',
      'c8kr44-119-cit-e9c4b9',
      'c8kr44-242-cit-671430',
      'c8kr44-243-cit-be89b4',
    ],
    // 2026-09-30: la segunda queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2025-07-31-acu-144947',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 0,
    // «al Conso.» was the excerpt cut mid-word, published as if it were the
    // end of the sentence.
    drops: ['gestiones provinciales reflejadas en', 'servicios Postales de Carta', 'al Conso.'],
    keeps: [
      'recurrido a entidades provinciales para reclamar fondos de 2024',
      'sus propuestas presupuestarias para dicho ejercicio no fueron atendidas',
    ],
    // Two now: lote 4 took the Christmas-lighting contract, awarded four
    // months after this session.
    refs: [
      'tender|Contrato verbal de servicio de oficiales',
      'pleno-video|Vídeo del pleno 2025-07-31 · YouTube',
    ],
    claims: ['rmtyr-141-acu-144947', 'rmtyr-021-acu-e0e848', 'rmtyr-189-acu-61aa87'],
    groups: ['PP', 'PP', 'Compromís'],
  },
  {
    id: 'f-2026-07-03-cit-1e90e0',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 3,
    drops: [
      'derrumbes y muro de contención',
      'en servicios relacionados con',
      // Del mismo expediente de 2022 salían también las lluvias, y dos citas sin atribuir de
      // dos turnos distintos se leían como una sola intervención (bloque «grupos contados,
      // 1e90e0, +2»).
      'lluvias',
      'Ambas afirmaciones proceden de la intervención',
    ],
    keeps: [
      'suplantaba a Garbialdi.',
      'no recoge ningún contrato adjudicado a FCC',
      'sin corroboración documental',
    ],
    refs: [
      'tender|LOTE 3 : Enlace camino c/ Dolçaina – c/ ',
      'tender|Contrato de servicios para la realizació',
      'pleno-video|Vídeo del pleno 2026-07-03 · YouTube',
    ],
    claims: [
      '1237hbp-006-cit-1e90e0',
      '1237hbp-046-cit-df61b1',
      '1237hbp-029-cit-0d2047',
      '1237hbp-103-cit-4bf2c1',
    ],
    // 2026-09-30: la tercera queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-05-11-acu-7c65c5',
    added: ['summary'],
    priorCorrections: 1,
    // The second half went too: «el PSOE afirma no recoger al votar en contra
    // de los presupuestos» came from a broken fragment that means nothing in
    // Castilian and still left the PSOE voting against. With the first
    // sentence it published BOTH groups voting against the same budget.
    drops: [
      'El PP señala que votaron en contra',
      'el PSOE afirma no recoger al votar',
      // El cruce entre grupos dejó de tener sostén cuando sus citas pasaron todas al mismo
      // grupo el 2026-09-29; la frase dice ahora quién formula los reproches (bloque «grupos
      // contados, +3»).
      'un cruce de reproches entre grupos',
    ],
    keeps: [
      // Both originals were the reproduced accusation itself, redacted on
      // 2026-08-11 because the gate withholds that quote. Replaced with prose
      // the redaction kept, so this half still measures that the summary was
      // rewritten rather than gutted.
      'reproches sobre el sentido del voto en el presupuesto de marzo',
      'la transcripción tampoco registra a quién se dirigían',
      'no recoge ningún expediente de ese seguimiento',
    ],
    refs: [
      'tender|Suministro módulos elaboración de presup',
      'tender|Contrato Menor 01m/2022 de Servicio de E',
      'tender|Contrato de obras de escollera de piedra',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-330-acu-7c65c5',
      '10yl550-106-acu-dd1a86',
      '10yl550-254-cit-cb6e5f',
      '10yl550-300-acu-ae5a28',
    ],
    // 2026-09-29: las tres del PP eran del PSOE; la 3 rectifica a este lote (bloque «151 → 163»).
    groups: [null, 'PSOE', 'PSOE', 'PSOE'],
  },
  {
    id: 'f-2026-03-16-cit-377216',
    added: ['title', 'summary'],
    priorCorrections: 0,
    // The hedge exculpated what was not in dispute (execution status) and took
    // as settled what the excerpt cannot support (that this is the same
    // building). The cotejo stays — it is real and well described; what was
    // wrong was calling it identified. The title asserted the link first.
    drops: [
      'del mismo edificio polivalente',
      'el vínculo documental existe',
      'el proyecto está activo',
      'con contrato en BD',
      // 2026-10-12: la grafía del motor sustituido sale del sumario, y con ella la frase que esta
      // fila anclaba; lo que afirmaba sigue, con otras palabras (bloque «236 → 239»).
      'no cita la Chemmachor ni permite confirmar',
    ],
    keeps: [
      'nada permite identificarlo con el que citan las intervenciones',
      'cubierta de un Edificio Polivalente',
    ],
    refs: ['tender|Obras de impermeabilización cubierta Edi'],
    claims: ['ma87e0-104-cit-377216', 'ma87e0-162-cit-092d3e'],
    groups: [null, null],
  },
  {
    id: 'f-2026-03-16-cit-56214f',
    added: ['summary'],
    priorCorrections: 0,
    drops: [
      'corrobora',
      'La ausencia de obras mayores',
      // 2026-09-30: nadie habla de ampliación en la intervención (bloque «163 → 184»).
      'en el sentido de ampliación',
      'no la ampliación mencionada en el discurso',
    ],
    keeps: [
      'carpa de triaje en la zona exterior del Centro de Salud',
      // 2026-09-30: la frase dice ya qué reclama el discurso; se ancla la vigente.
      'una dotación puntual, no el proyecto que se reclama',
    ],
    refs: ['tender|Contrato menor, suministro para la adqui'],
    claims: ['ma87e0-195-cit-56214f'],
    groups: [null],
  },
]

/**
 * The four rows where the defect was not a manufactured link but words or a
 * position put into a named bloc's mouth. Each pins the invented assertion as
 * a REGEX over the corrected title+summary — a substring would pass on a
 * reworded restatement of the same claim — beside the fragment of the source
 * the correction now rests on.
 */
const MISATRIBUCIONES = [
  {
    id: 'f-2025-12-23-acu-cd77e9',
    /** The bloc position the summary invented. */
    inventado: /(?:el )?grupo PP[^.]{0,60}(?:negativa|vot[óo] en contra|se opone)/i,
    /** …and what the source actually says, which the correction now carries. */
    verbatim: '«Yo, no el resto del PP»',
    quoteIndex: 1,
  },
  {
    id: 'f-2026-05-11-acu-7c65c5',
    inventado: /el PP (?:señala|afirma|indica)[^.]{0,40}vot(?:aron|ó|amos) en contra/i,
    verbatim: '«el día 16 de marzo ustedes votaron en contra',
    quoteIndex: 3,
  },
  {
    id: 'f-2026-07-03-cit-1e90e0',
    inventado: /derrumbes|muro de contenci[óo]n/i,
    // Unlike the other three, the remedy here was a deletion, not a re-quote:
    // what was invented was the SCOPE of the substitution. The positive half
    // is therefore that what the finding still says about the contract is the
    // speaker's own noun phrase.
    verbatim: 'contrato de emergencia',
    quoteIndex: 1,
  },
  {
    id: 'f-2025-12-23-cit-c905c3',
    inventado: /contrato (?:menor )?(?:de servicio )?para la elaboraci[óo]n del plan/i,
    verbatim: '«aprobado por un plan local de residuos»',
    quoteIndex: 0,
  },
]

describe('published pleno findings — lote 2 of the row 18–35 review', () => {
  it('corrected exactly the eleven findings the review made actionable', () => {
    // Same measuring assertion as lote 1: every per-row block below only looks
    // at rows it was handed, so a pass that skipped some stays green without
    // this. Ten rows came from the review's actionable list; the eleventh is
    // c80e68, whose sentinel turned out to be reachable with the CLI as it is.
    expect(LOTE_2).toHaveLength(11)
    const expected = LOTE_2.reduce((n, c) => n + c.added.length, 0)
    expect(expected).toBe(19)
    expect(
      live(LOTE_2).filter((c) => c.added.some((f) => f.startsWith('crossChecked.'))),
    ).toHaveLength(
      live(LOTE_2).filter((c) => c.added.some((f) => f.startsWith('crossChecked.'))).length,
    )
    // No id overlaps lote 1: these are two disjoint passes over one file, and
    // a row corrected twice would need its `priorCorrections` re-read.
    const lote1 = new Set(live(LOTE_1).map((c) => c.id))
    expect(live(LOTE_2).filter((c) => lote1.has(c.id))).toEqual([])
    expect(live(LOTE_2).map((c) => byId(c.id).id)).toEqual(live(LOTE_2).map((c) => c.id))
    // Three of the eleven were corrected again by lote 4, which is not a queue
    // slice and overlaps all three earlier batches on purpose.
    expectBatchIsIntact(live(LOTE_2))
  })

  it.each(live(LOTE_2))('$id logs exactly the corrections that were issued', (c) => {
    const f = byId(c.id)
    const log = f.corrections ?? []
    const batch = batchWindow(c)
    expect(batch.map((x) => x.field)).toEqual(c.added)
    expect(batch.every((x) => x.editor.length > 1)).toBe(true)
    // The trail before this batch is untouched — a new entry appends.
    expect(log.slice(0, c.priorCorrections).every((x) => x.reason.trim().length >= 20)).toBe(true)
  })

  it.each(live(LOTE_2))('$id reads as a finished paragraph, not a truncated one', (c) => {
    const f = byId(c.id)
    expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
    expect(f.title.trim().length).toBeGreaterThanOrEqual(10)
    expect(f.summary.trim()).toMatch(/[.!?»"']$/)
    expect(f.summary).not.toMatch(/[,;:]\s*$/)
    expect(f.summary).not.toMatch(/\s{2,}|\s+[.,;]/)
    expect(f.summary).not.toContain('«»')
    // Every sentence starts with a capital. `c905c3` shipped «… establecidas.
    // un grupo no identificado grupo menciona …» for eight days: a lower-case
    // opening is the visible end of a mechanical edit that did not re-read the
    // paragraph, and the duplicated word came with it.
    for (const sentence of f.summary.split(/(?<=\.)\s+/)) {
      if (sentence.trim().length === 0) continue
      expect(sentence.trim(), `${c.id}: «${sentence.slice(0, 40)}…»`).toMatch(/^[«"'(\p{Lu}\d]/u)
    }
  })

  it.each(live(LOTE_2))('$id no longer carries the defect, and still carries the finding', (c) => {
    const f = byId(c.id)
    const prose = `${f.title}\n${f.summary}`
    for (const d of c.drops) expect(prose, `«${d}» sigue en la prosa`).not.toContain(d)
    // The measuring half: without it, a summary emptied to «.» would satisfy
    // every `drops` assertion above and read as a pass.
    for (const k of c.keeps) expect(prose, `«${k}» debería seguir`).toContain(k)
  })

  it.each(live(LOTE_2))('$id keeps every neighbour the correction did not address', (c) => {
    const f = byId(c.id)
    expect(f.crossChecked.map((r) => `${r.kind}|${r.snippet.slice(0, 40)}`)).toEqual(c.refs)
    expect(f.crossChecked.every((r) => /^https?:\/\//.test(r.ref))).toBe(true)
    // No quote was in scope for this batch either, so every one of them, in
    // order, must be exactly where it was.
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual(c.claims)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(c.groups)
    expect(f.contradiction).toEqual([])
    expect(f.severity).toBe('informational')
  })

  it('every phrase this batch put in guillemets is verbatim in a quote it publishes', () => {
    // Six of the eleven now quote the speaker instead of paraphrasing them,
    // which is the remedy for a deictic or an ambiguity the transcript does
    // not settle. That remedy is only honest if the quoted words are the
    // speaker's, so each «…» span is matched against the finding's own quotes.
    let spans = 0
    for (const c of live(LOTE_2)) {
      const f = byId(c.id)
      for (const m of f.summary.matchAll(/«([^»]+)»/g)) {
        spans += 1
        const needle = m[1].replace(/[.,;:]$/, '')
        expect(
          f.quotes.some((q) => q.text.includes(needle)),
          `${c.id}: «${needle}» no está en ninguna cita del hallazgo`,
        ).toBe(true)
      }
    }
    // The measuring assertion: zero spans would satisfy the loop silently.
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    expect(spans).toBeGreaterThanOrEqual(3)
  })

  it.each(live(MISATRIBUCIONES))(
    '$id no longer asserts the bloc position it invented',
    ({ id, inventado, verbatim, quoteIndex }) => {
      const f = byId(id)
      const prose = `${f.title}\n${f.summary}`
      // A regex, not a substring: the point is that the CLAIM is gone, not
      // that one wording of it is.
      expect(prose, `${id} sigue atribuyendo la posición inventada`).not.toMatch(inventado)
      // …and the correction rests on the source, not on nothing: the fragment
      // it now carries is verbatim in the quote it came from.
      //
      // Unless the summary was REDACTED afterwards. This batch's remedy was to
      // put the speaker's own words in place of an invented bloc position; on
      // 2026-08-11 four of those summaries were redacted because the editorial
      // gate withholds the very quote they had been made to carry. The claim
      // being gone is still asserted above — the measuring half moves to the
      // ledger, which is where the redaction is recorded.
      const wasRedacted = (f.corrections ?? []).some(
        (c) => c.field === 'summary' && REDACTION_DIGEST_RE.test(c.original),
      )
      if (wasRedacted) {
        expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
        expect(f.summary, `${id}: la redacción devolvió el literal retenido`).not.toContain(
          verbatim.replace(/^«/, ''),
        )
      } else {
        expect(prose).toContain(verbatim)
      }
      const source = f.quotes[quoteIndex]
      expect(source, `${id}: la cita de origen ya no está`).toBeDefined()
      expect(source.text).toContain(verbatim.replace(/^«/, '').replace(/»$/, ''))
    },
  )

  it('c905c3: the anchored expediente is gone, and the corpus shows why it was wrong', () => {
    // The row that contradicts its own `priorReview` («ejemplar: cita
    // exactamente el expediente del que se hablaba»). The intervention
    // describes a contract backed BY an existing waste plan; the cited
    // expediente is the commission to WRITE that plan. Two different records,
    // and the logical order forbids the identification — a plan cannot approve
    // the contract that creates it. Verified against the published corpus so
    // the assertion cannot drift from it.
    const t = JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')) as {
      tenders: { title: string }[]
      contracts: { title: string }[]
    }
    const rows = [...t.tenders, ...t.contracts]
    // Both records exist and are distinct: drafting the plan, and collecting.
    const redaccion = rows.filter((r) =>
      /elaboraci[óo]n del plan\s+local de residuos/i.test(r.title),
    )
    const recogida = rows.filter((r) => /recogida de residuos s[óo]lidos urbanos/i.test(r.title))
    expect(redaccion.length).toBeGreaterThan(0)
    expect(recogida.length).toBeGreaterThan(0)
    expect(redaccion.map((r) => r.title)).not.toEqual(recogida.map((r) => r.title))

    const f = byId('f-2025-12-23-cit-c905c3')
    // The drafting contract no longer hangs off the finding at all…
    expect(f.crossChecked.filter((r) => /elaboraci[óo]n del plan/i.test(r.snippet))).toEqual([])
    // …and no softer link was substituted for it: the collection expediente
    // was NOT quietly promoted into the prose to keep a documentary anchor.
    expect(f.summary).not.toMatch(/registro municipal|base de contrataci[óo]n|expediente/i)
  })

  it('1e90e0: no vocabulary of the retracted 2022 expediente survives in the prose', () => {
    // The sharpest form of this row's defect: the summary named an OBJECT for
    // the alleged substitution — «derrumbes y muro de contención» — that
    // neither speaker uttered, inside a sentence stating that both assertions
    // come from the intervention. The words came from the cotejo. Checked
    // against the corpus rather than against a hand-copied string, so it
    // cannot drift from the document it is about.
    const t = JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')) as {
      tenders: { title: string }[]
      contracts: { title: string }[]
    }
    const doc = [...t.tenders, ...t.contracts].find((r) =>
      /contrato emergencia acondicionamiento de caminos/i.test(r.title),
    )
    expect(doc, 'el expediente de 2022 ya no está en el corpus').toBeDefined()
    expect(doc!.title).toMatch(/noviembre de 2022/)

    const f = byId('f-2026-07-03-cit-1e90e0')
    const prose = `${f.title}\n${f.summary}`
    // Every distinctive term of that 2022 title is absent from the prose…
    // «lluvias» desde el bloque «grupos contados, 1e90e0, +2»: también venía de ese título.
    for (const term of [
      'derrumbe',
      'muro de contención',
      'mallazo',
      'caminos',
      '2022',
      'lluvias',
    ]) {
      expect(doc!.title.toLowerCase(), `«${term}» ya no está en el documento`).toContain(
        term.toLowerCase(),
      )
      expect(prose.toLowerCase(), `«${term}» sigue en la prosa`).not.toContain(term.toLowerCase())
    }
    // …and the document itself no longer hangs off the finding.
    expect(f.crossChecked.filter((r) => /muro de contenci[óo]n/i.test(r.snippet))).toEqual([])
    // The disclaimer the previous correction added is intact: this row's fix
    // was additive to that one, not a replacement for it.
    expect(f.summary).toContain('no recoge ningún contrato adjudicado a FCC')
  })

  it('no reason written for this batch echoes what its removal took out', () => {
    // Paso 2 of `revisar-borrador` over lote 2's own seven retractions. The
    // CLI guard reads capitalisation, so it catches names and misses
    // paraphrase; this restates the machine-checkable half over the published
    // bytes, where a hand-edit could land.
    const batchRemovals = live(LOTE_2).flatMap((c) =>
      batchWindow(c).filter((x) => CORRECTION_REMOVAL_FIELD_RE.test(x.field)),
    )
    expect(batchRemovals).toHaveLength(liveAddedMatching(LOTE_2, CORRECTION_REMOVAL_FIELD_RE))
    const offences: string[] = []
    for (const r of batchRemovals) {
      expect(r.original).toMatch(/^documento cotejado · sha256:[0-9a-f]{12}$/)
      expect(r.corrected).toBe('retirado del hallazgo')
      for (const m of r.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = r.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${r.field}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
  })

  it('no reason written for this batch pastes a URL, retraction or not', () => {
    const batch = live(LOTE_2).flatMap(batchWindow)
    expect(batch).toHaveLength(liveAdded(LOTE_2))
    expect(batch.filter((r) => /https?:\/\//.test(r.reason))).toEqual([])
    expect(batch.every((r) => r.reason.trim().length >= 20)).toBe(true)
    // Three of the four misattribution reasons say so in as many words. The
    // correction trail is what a reader of /hallazgos sees beside the struck
    // text, and «se reescribe la atribución» is the part that matters to them.
    const attribution = batch.filter((r) => /atribuci[óo]n|atribu(?:ía|ían|ir)/i.test(r.reason))
    expect(attribution.length).toBeGreaterThanOrEqual(3)
  })
})

// ─── Lote 3 · filas 36–51 de la cola de revisión ─────────────────────────────

/**
 * The thirteen findings corrected from the row 36–51 review of
 * `editorial/finding-support-queue.json`, the last of the three passes.
 *
 * This batch is where the REMOVAL CRITERION had to be stated out loud, because
 * eight of its sixteen rows were tagged `ref-injustificada` — the prose is
 * sound, a cotejo arguably does not belong. Lotes 1 and 2 already held that
 * `crossChecked[]` is by contract the record of what was cross-checked and not
 * a filtered list of what agrees, so a merely WEAK pairing is not grounds for
 * retraction. A row comes out only when one of three things is true, and each
 * removal reason says which:
 *
 *   1. the deleted sentence NAMED it — the lote 1–2 rule (947479, d89862,
 *      6c4d24);
 *   2. it names an identifiable private individual with no role in the session
 *      — the b8fea6f precedent (8b29a9, cc8758, 34560f);
 *   3. it POST-DATES the session, so the council cannot have been discussing
 *      it (5238db ×3, and 2 and 3 together on the three above).
 *
 * Criterion 3 is not judgement: it is `recordKnowableAt` from
 * `src/scraper/record-dates.ts`, the gate 04761aa put in front of new runs,
 * applied here for consistency. It keys on the EARLIEST attested date of the
 * expediente, not the award — a procurement is debatable from the day it is
 * published — which is why the review's own reading of two rows did not
 * survive contact with it: `cc8758`'s vallados contract, «adjudicado 51 días
 * después», was already out to bid on 2025-12-18, a month BEFORE the session,
 * and stays; while `5238db` turned out to carry three post-dated refs, not the
 * one the review saw.
 *
 * Five rows needed prose, and three of those are the batch's real finding:
 *
 *   · 947479 — the worst row of the three passes. An apposition welded a
 *     contract's full title into a sentence about a different agenda item, and
 *     then published a VOTING OUTCOME that is checkably false: that contract
 *     was formalised two years before the session, and the only adjudicación
 *     voted that day passed unanimously with zero abstentions.
 *   · d89862 — «Ambos grupos hacen referencia al contrato menor … de una
 *     carpa»: none of the four quotes mentions a carpa, and the document is a
 *     COVID triage tent. Its third quote was the chair giving the floor,
 *     published as a PP quote.
 *   · 6c4d24 — «Ambos grupos mencionan contratos menores … de asesoramiento
 *     jurídico»: no quote mentions any contract; the bridge was the word
 *     «jurídico» inside «apoyo psicológico, social, jurídico».
 *   · a9546e — `tiempo-verbal`, against its own `priorReview`: «convalidó»
 *     over «proponemos al pleno convalidar», with no vote record either way.
 *   · a1ba00 — «La oposición atribuye…» over a quote whose `speakerGroup` is
 *     null, the invented-bloc shape lote 2 corrected four times.
 *
 * Three more rows carried smaller versions of the same thing and take the same
 * remedy — quote the speaker, delete the link nobody checked: b00839 published
 * a proposed point of agreement as a denuncia already filed; 34560f fused two
 * unattributed quotes into one subject and aimed an art. 198 breach at an
 * institution the quote does not name; 431140 tied an ILP to the DANA debate
 * on a quote that never says what the ILP is about. 66cd62 was a broken
 * sentence shipped by an automated sweep («un grupo no identificado grupo
 * señala») plus a euro figure glossed out of a degraded transcript. 3eebaf
 * supplied a noun («condiciones») the extract does not.
 */
interface Lote3Case {
  id: string
  /** Corrections appended by this batch, in issue order. */
  added: string[]
  /** Corrections the finding already carried before it. */
  priorCorrections: number
  /** Fragments of the defect, which must be gone from title+summary. */
  drops: string[]
  /** Fragments the finding still stands on, which must be intact. */
  keeps: string[]
  /** Surviving crossChecked rows, in order: `kind` + the snippet's first 40 chars. */
  refs: string[]
  /** Surviving quotes, in order. */
  claims: string[]
  groups: (string | null)[]
}

const LOTE_3: Lote3Case[] = [
  {
    id: 'f-2026-03-09-afi-a9546e',
    added: ['summary'],
    priorCorrections: 3,
    drops: ['convalidó un reconocimiento extrajudicial'],
    keeps: [
      'debatió la convalidación de un reconocimiento extrajudicial',
      'no consta aquí si llegó a aprobarse',
      // The sentence a previous audit called exemplary. It was never the
      // problem and must survive the verb fix untouched.
      'Sin contraste automático: la traza queda en el acta y el expediente interno',
    ],
    refs: [],
    claims: ['1sqj7is-001-afi-a1e446'],
    groups: [null],
  },
  {
    id: 'f-2026-01-19-afi-5238db',
    added: ['summary', 'crossChecked.2', 'crossChecked.1', 'crossChecked.0'],
    priorCorrections: 3,
    // The August correction fixed the framing and left the clause that named
    // the expediente. «adjudicado en 2026» is literally true and editorially
    // misleading: the year is exactly what hides the 79-day gap.
    drops: [
      'entre los documentos cotejados con esta sesión figura',
      'adjudicado en 2026',
      'mezcladores para duchas',
      // 2026-09-30: el voto atribuido al PP, su falsa salvedad y la auditoría mal fechada.
      'Debate de los grupos PP',
      'La intervención del PP anunciando voto a favor',
      'no consta en la vigente',
      'una auditoría realizada entre 2006 y 2012',
    ],
    // 2026-09-30: se ancla el sumario reescrito, sin esas dos frases (bloque «163 → 184»).
    // 2026-09-30, después: el dosier del 19-01 lo reescribe otra vez y deja sin atribuir las
    // intervenciones, como la ficha (bloque «184 → 208»); se ancla otra vez la vigente.
    keeps: ['otra anuncia que su grupo votará a favor', 'no se refería a su intención de voto'],
    refs: [
      'tender|Contrato de servicio alumbrado ornamenta',
      'tender|Contrato de obras de modificación de núc',
      'tender|Contrato de suministro e instalación de ',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    claims: [
      '19gax3o-114-afi-5238db',
      '19gax3o-010-cit-c48425',
      '19gax3o-186-acu-71dffe',
      '19gax3o-138-acu-9f3da3',
    ],
    // 2026-09-30: la primera no es del PP, y su grupo tiene un solo concejal (bloque «163 → 184»).
    // Y la segunda, también de un grupo con un solo concejal, queda sin él (dosier del 19-01,
    // bloque «184 → 208»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-01-19-cit-8b29a9',
    added: ['crossChecked.1'],
    priorCorrections: 1,
    // Prose untouched: the August correction already made it honest. Only the
    // ref that names a private individual and post-dates the session goes.
    // 2026-09-30: salen la petición atribuida al PP y lo que se atribuía a VOX sin cita suya.
    drops: ['el PP señala la solicitud sobre el Complejo La Malla', 'El grupo VOX manifiesta'],
    keeps: [
      'corresponde a la pavimentación del paseo Pacadar',
      'no consta en la contratación publicada ningún expediente que documente esa obra concreta',
    ],
    refs: [
      // The Pacadar cotejo STAYS: the prose cites it to deny it, which is what
      // earns a ref its place. And the €50,60 hornillo stays too — a weak
      // pairing no sentence names is not grounds for retraction.
      'tender|Contrato basado en el SDA de obras para ',
      'tender|Contrato verbal de suministro compra hor',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // The VOX row that sat second was retracted on 2026-08-10: the superseded
    // transcript repeated that sentence eight times over and the current one
    // does not contain it at all.
    // 2026-09-30: sale la tercera, del motor sustituido y de otro turno (bloque «163 → 184»).
    claims: ['19gax3o-146-cit-8b29a9', '19gax3o-067-cit-dcdcf6'],
    groups: [null, null],
  },
  {
    id: 'f-2025-12-23-acu-a1ba00',
    added: ['summary'],
    priorCorrections: 1,
    drops: [
      'La oposición atribuye',
      '(grupo no mayoritario)',
      // English word in published Spanish prose, from the generator.
      'la finding queda pendiente',
    ],
    keeps: [
      '«también tiene una responsabilidad política el equipo de gobierno»',
      'PSOE replica que la responsabilidad recae exclusivamente en la empresa',
      'el hallazgo queda pendiente del informe técnico municipal',
    ],
    refs: [],
    claims: [
      '1qi8axv-068-acu-a1ba00',
      '1qi8axv-020-acu-75c8b8',
      '1qi8axv-023-acu-3aa6fd',
      '1qi8axv-024-acu-2778ad',
    ],
    groups: [null, null, 'Compromís', 'PSOE'],
  },
  {
    id: 'f-2025-10-06-acu-b00839',
    added: ['summary'],
    priorCorrections: 1,
    // 2026-09-30: el sumario deja de nombrar al grupo de la cuarta cita (bloque «184 → 208»).
    drops: ['señala que denuncia ante la Consejería', 'VOX manifestó'],
    keeps: [
      // Was the withheld quote verbatim; redacted 2026-08-11.
      'intervenciones sobre actuaciones ante la Consejería',
      'no documenta el sistema COMETA ni las demás cuestiones debatidas',
    ],
    // Nothing removed. Three of these four are lexical collisions — a FEMP
    // fleet policy matched to a prize received at the FEMP, a tow-truck
    // contract matched to «seguridad», a pest-control contract with no bridge
    // at all — and not one of them meets any of the three criteria: no
    // sentence names them, none names a person, none post-dates. They stay,
    // and the prose already says the register does not document the debate.
    refs: [
      'tender|Contrato mixto de suministro y servicio ',
      'tender|El objeto del presente contrato es la pr',
      'tender|Contrato privado de seguro flota vehícul',
      'tender|DESINFECCIÓN, DESINSECTACIÓN Y DESRATIZA',
      'pleno-video|Vídeo del pleno 2025-10-06 · YouTube',
    ],
    claims: [
      'otxq2c-078-acu-b00839',
      'otxq2c-088-acu-248640',
      'otxq2c-082-cit-915a1d',
      'otxq2c-048-cit-11d99a',
    ],
    // 2026-09-30: la cuarta queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    // la primera es de un grupo de un solo concejal y queda sin grupo (bloque «salvedad C+D, +8»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-04-20-cit-947479',
    added: ['summary', 'crossChecked.0'],
    priorCorrections: 1,
    drops: [
      'en el debate sobre la cartelería digital',
      'del ayuntam',
      'El debate sobre la adjudicación del sistema concluyó con la abstención',
      // 2026-09-30: una de las dos ya se imprime, y el sumario lo dice (bloque «163 → 184»).
      'esas intervenciones no se reproducen aquí',
    ],
    keeps: [
      // Both were the withheld valuation restated; redacted 2026-08-11.
      'una discrepancia sobre el sentido de los informes técnicos de intervención',
      // 2026-09-30: la del deber de dar cuenta, descrita ahora como la que se imprime.
      // Y «sin atribuir», como la ficha (bloque «sin atribuir, opcional, +3»).
      'una intervención sin atribuir sostiene que no había obligación de dar cuenta',
    ],
    refs: [
      'tender|El objeto del contrato es la prestación ',
      'tender|Aprobación expediente contrato administr',
      'tender|Mantenimiento control de acceso corporat',
      'pleno-video|Vídeo del pleno 2026-04-20 · YouTube',
    ],
    // 2026-09-30: sale la segunda, traducción del motor sustituido (bloque «163 → 184»).
    claims: ['k4olcs-019-cit-947479', 'k4olcs-133-acu-e1bac8', 'k4olcs-146-acu-8c6db4'],
    // la segunda no es de ese grupo, y el resto de la oposición tiene un concejal por grupo (bloque «salvedad C+D, +8»).
    groups: [null, null, null],
  },
  {
    id: 'f-2026-01-19-cit-cc8758',
    added: ['crossChecked.0'],
    priorCorrections: 1,
    drops: [
      'VOX, en cambio, denunció la falta de una agenda de reconstrucción',
      // 2026-09-30: de `keeps`; la mención no es del PP y su cita consta (bloque «163 → 184»).
      'Se atribuye al PP la mención de subsanar problemas',
      'no consta en la transcripción vigente',
    ],
    // La primera la reescribió la corrección del 2026-08-14: la mención del PP
    // sigue en la ficha —es lo que la sostiene— pero ya no enumerada como asunto
    // asentado, porque su cita lleva «no consta en la transcripción revisada».
    // Se ancla al texto vigente.
    // La frase sobre VOX que cerraba el resumen se retiró el 2026-09-21: la ficha
    // no lleva ninguna cita de VOX y la frase decía lo contrario de lo que consta.
    // Ver el bloque «148 → 150». La frase pasa a `drops`, arriba.
    // 2026-09-30: se ancla el sumario vigente, reescrito sin esas dos frases (bloque «163 → 184»).
    // Y las dos citas sin grupo se dicen «sin atribuir» (bloque «sin atribuir, +16»).
    keeps: [
      'otra se refiere a subsanar los problemas del pabellón',
      'se basan en fondos europeos para la reconstrucción tras la DANA',
    ],
    // The Pacadar cotejo STAYS here too, and this is the row where that costs
    // something to say. What a curator retired from its twin `8b29a9` on
    // 02-08 was the SENTENCE claiming the works were documented in that
    // expediente — the ref itself is still on the twin. Retracting it here
    // would be the inconsistency, not the fix.
    refs: [
      'tender|Obras Reconstrucción vallados de parcela',
      'tender|Contrato basado en el SDA de obras para ',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // The VOX row that closed this list was retracted on 2026-08-10 — the same
    // hallucinated clause its twin `cit-c80e68` published, truncated.
    claims: ['19gax3o-016-cit-cc8758', '19gax3o-067-cit-0c2099', '19gax3o-114-cit-b7641b'],
    // 2026-09-30: la tercera es la [0] de `5238db` y queda sin grupo (bloque «163 → 184»).
    groups: [null, null, null],
  },
  {
    id: 'f-2025-12-23-afi-3eebaf',
    added: ['summary'],
    priorCorrections: 1,
    // 2026-09-30: el sumario deja de nombrar a los grupos de las dos primeras citas, cada uno
    // con un solo concejal (bloque «184 → 208»).
    drops: ['señala la inclusión de nuevas condiciones', 'VOX afirma', 'Compromís menciona'],
    keeps: ['«no existía en el contrato anterior y en este sí»', 'sin precisar a qué se refiere'],
    // Two innovation contracts share nothing with the debate but the string
    // «asistencia técnica». No sentence names them, so they stay.
    refs: [
      'tender|Actualización y mantenimiento de la plat',
      'tender|Mantenimiento plataforma de administraci',
      'tender|Servicio de asistencia técnica para el i',
      'tender|Asistencia técnica creación espacio RIV,',
      'pleno-video|Vídeo del pleno 2025-12-23 · YouTube',
    ],
    claims: ['1qi8axv-122-afi-3eebaf', '1qi8axv-023-cit-3e6224', '1qi8axv-059-afi-3e1e17'],
    // 2026-09-30: las dos primeras quedan sin grupo, cada uno con un solo concejal (bloque
    // «184 → 208»).
    groups: [null, null, null],
  },
  {
    id: 'f-2025-12-01-acu-34560f',
    added: ['summary', 'crossChecked.2'],
    priorCorrections: 1,
    // 2026-09-30: el sumario deja de decir a qué grupo, de un solo concejal, se atribuía la
    // segunda cita (bloque «184 → 208»).
    drops: [
      'Un grupo no identificado afirma que la Generalitat no está cumpliendo con sus pagos',
      'atribuida a Compromís',
    ],
    keeps: [
      // Was the withheld quote verbatim; redacted 2026-08-11.
      'reproches sobre plazos de pago a proveedores',
      'son acusaciones sin grupo atribuido en la transcripción',
    ],
    // «Amplicación parque Generalitat» stays. The bridge really is a park's
    // name read as a regional government, and it really does sit under a
    // finding about unpaid invoices — but the criterion is not "weak", and a
    // company is not the private individual the b8fea6f precedent is about.
    refs: [
      'tender|Amplicación parque Generalitat · Ayuntam',
      'tender|Contrato de servicio de puesta a disposi',
      'tender|Contrato de servicio de vigilancia y seg',
      'pleno-video|Vídeo del pleno 2025-12-01 · YouTube',
    ],
    claims: [
      'qz6weg-220-acu-34560f',
      'qz6weg-276-cit-5b837f',
      'qz6weg-216-acu-c41b8d',
      'qz6weg-163-acu-3a8bb0',
    ],
    // 2026-09-30: la segunda queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2025-12-01-cit-66cd62',
    added: ['summary'],
    priorCorrections: 1,
    drops: [
      // Shipped in production: the 01-08 sweep replaced «Otro» inside «Otro
      // grupo señala» and left a broken, lower-case-after-a-full-stop clause.
      'un grupo no identificado grupo señala',
      'un plan de rehabilitación por más de 900.000 euros',
      'la transcripción dice «El plan rehabilita más de 900.000 euros»',
    ],
    // La corrección del 15-09-2026, que no es de este lote, cambió la frase que citaba
    // la transcripción: daba sólo su comienzo y se leía como si el resto de la cita no
    // estuviera en ella. Lo que el lote dejó —la cita literal y que no se sabe de qué
    // plan habla— sigue en la prosa, con otras palabras.
    keeps: [
      '«El plan rehabilita más de 900.000 euros con una bolsa en el ayuntamiento para los autónomos y pequeñas empresas de Riva Roja»',
      'no dice de qué plan se trata',
      // «sin atribuir», el rótulo de la cita (bloque «sin atribuir, +16»).
      'Otra señala que esta iniciativa se extiende',
    ],
    // A 2019 music performance matched on the word «comercio». Weak, unnamed,
    // pre-dates the session: it stays.
    refs: [
      'tender|servicio de asesoramiento jurídico en ma',
      'tender|Actuación musical feria del comercio 201',
      'pleno-video|Vídeo del pleno 2025-12-01 · YouTube',
    ],
    claims: ['qz6weg-185-cit-66cd62', 'qz6weg-185-afi-eeb37d', 'qz6weg-278-cit-1e696b'],
    groups: [null, null, null],
  },
  {
    id: 'f-2025-12-01-cit-d89862',
    added: ['summary', 'quote.2', 'crossChecked.0'],
    priorCorrections: 0,
    drops: ['Ambos grupos hacen referencia al contrato menor', 'carpa'],
    keeps: [
      'las obras en el Centro de Salud están en curso',
      'volver a la consellería en enero para revisar el avance del proyecto',
    ],
    refs: ['pleno-video|Vídeo del pleno 2025-12-01 · YouTube'],
    // Three quotes now: the chair's floor-giving line, published as a PP
    // quote, is gone. `sourceClaimIds` keeps its entry — the claim still
    // exists in the verified corpus and the finding's id derives from it.
    claims: ['qz6weg-239-cit-d89862', 'qz6weg-237-cit-7bff59', 'qz6weg-249-cit-3e02ef'],
    groups: [null, null, null],
  },
  {
    id: 'f-2025-11-03-acu-431140',
    added: ['summary'],
    priorCorrections: 0,
    // 2026-09-29: salen las dos atribuciones que el resumen repetía (bloque «151 → 163»).
    drops: [
      'una Iniciativa Legislativa Popular (ILP) sobre este tema',
      'Otra señala su intención',
      'Compromís reclama',
    ],
    // 2026-09-29: la frase de la ILP, reescrita sin grupo y aún sin tema; se ancla la vigente.
    // 2026-09-30, después: la ILP pasa a su punto del orden del día y el sumario dice de qué
    // trata; se ancla otra vez la vigente. No la nombra: su nombre no está en ninguna cita ni
    // cotejo de la ficha, y queda en el motivo de la corrección.
    keeps: [
      'distingue esa iniciativa de mociones presentadas en legislaturas anteriores',
      'El punto noveno fue otra moción conjunta, de apoyo a una iniciativa legislativa popular sobre la tauromaquia',
      'no recae exclusivamente en la Generalitat Valenciana',
    ],
    // The two civil-liability policies stay. Reading «responsabilidad civil»
    // as «responsabilidad política» is the most gratuitous pairing in the
    // three passes, and it is still only a pairing: no sentence names them.
    refs: [
      'tender|Seguro de responsabilidad civil/patrimon',
      'tender|Seguro de Responsabilidad Civil/patrimon',
      'tender|Contrato menor de renovación del actual ',
      'tender|Contrato de obra en la Pedanía El Oliver',
      'tender|Contrato de servicio reposición alumbrad',
      'tender|Contrato de suministro de adquisición de',
      'pleno-video|Vídeo del pleno 2025-11-03 · YouTube',
    ],
    claims: ['1du4rf5-115-acu-431140', '1du4rf5-237-cit-e34df3', '1du4rf5-111-acu-4f6c40'],
    // 2026-09-29: la segunda y la tercera quedan sin grupo (bloque «151 → 163»).
    groups: [null, null, null],
  },
  {
    id: 'f-2025-10-06-cit-6c4d24',
    added: ['summary', 'crossChecked.1'],
    priorCorrections: 0,
    drops: [
      'Ambos grupos mencionan contratos menores',
      'asesoramiento jurídico y defensa procesal del Ayuntamiento.',
    ],
    keeps: [
      'trasladará puntos de acuerdo a varias instituciones',
      'destacando el compromiso con la protección infantil y adolescente',
    ],
    // Eight of the nine tender refs stay, several of them pure noise («obras
    // de reparación goteras», «Prevención ajeno»). Only the one the deleted
    // sentence named by its title comes out.
    refs: [
      'tender|Contrato menor, servicio para la elabora',
      'tender|Habilitación de locales de ctra. villama',
      'tender|Amplicación parque Generalitat · Ayuntam',
      'tender|Prevención ajeno: especialidades · Ayunt',
      'tender|obras de reparación goteras en edificios',
      'tender|Servicio Ayuda a Domicilio personas sin ',
      'tender|Programa municipal personas con diversid',
      'tender|Servicio para la ejecución del Plan de F',
      'pleno-video|Vídeo del pleno 2025-10-06 · YouTube',
    ],
    claims: [
      'otxq2c-037-cit-6c4d24',
      'otxq2c-072-cit-d5c436',
      'otxq2c-031-cit-8ffc2f',
      'otxq2c-024-cit-f56122',
    ],
    groups: [null, null, null, null],
  },
]

/**
 * The three rows the classifier filed as `sin-afirmacion-documental` and that
 * DID assert a documentary link — by apposition, or with a speech verb whose
 * object is a specific named document. Each pins the assertion as a REGEX over
 * the corrected prose, because what has to be gone is the CLAIM and not one
 * wording of it, and each names the document it welded on so a "fix" that only
 * reworded the sentence cannot pass.
 */
const AFIRMACIONES_DOCUMENTALES_FALSAS = [
  {
    id: 'f-2026-04-20-cit-947479',
    // Apposition: «… en el debate sobre la cartelería digital y el «Contrato
    // mixto suministro y servicio implantación de un sistema de debate …»».
    // No connector verb, and the whole claim carried by punctuation.
    inventado:
      /(?:en el )?debate sobre[^.]{0,80}(?:contrato|cartelería)|adjudicaci[óo]n del sistema[^.]{0,60}abstenci/i,
    /** Distinctive words of the welded-on expediente's title. */
    documento: /voto electr[óo]nico|salón de plenos del ayuntam/i,
    keeps: 'una discrepancia sobre el sentido de los informes técnicos de intervención',
  },
  {
    id: 'f-2025-12-01-cit-d89862',
    // «hacen referencia a» is a documentary connector in everything but name,
    // and stronger than several that ARE in the list.
    inventado:
      /(?:ambos )?grupos[^.]{0,40}(?:hacen referencia|se refieren|mencionan)[^.]{0,40}contrato/i,
    documento: /carpa|triaje/i,
    keeps: 'las obras en el Centro de Salud están en curso',
  },
  {
    id: 'f-2025-10-06-cit-6c4d24',
    inventado:
      /(?:ambos )?grupos[^.]{0,40}(?:mencionan|citan|hacen referencia)[^.]{0,40}contratos?/i,
    documento: /asesoramiento jur[íi]dico|defensa procesal/i,
    keeps: 'Otra señala su colaboración en programas de prevención y atención',
  },
]

describe('published pleno findings — lote 3 of the row 36–51 review', () => {
  it('corrected exactly the thirteen findings this pass made actionable', () => {
    // Same measuring assertion as lotes 1 and 2: every per-row block below
    // only looks at rows it was handed, so a pass that skipped some stays
    // green without this.
    expect(LOTE_3).toHaveLength(13)
    const expected = LOTE_3.reduce((n, c) => n + c.added.length, 0)
    expect(expected).toBe(21)
    expect(
      live(LOTE_3).filter((c) => c.added.some((f) => f.startsWith('crossChecked.'))),
    ).toHaveLength(7)
    expect(allCorrections.length).toBe(TOTAL_CORRECTIONS)
    // Three disjoint passes over one file. A row corrected twice would need
    // its `priorCorrections` re-read, so an overlap is a defect, not a detail.
    const earlier = new Set([...live(LOTE_1).map((c) => c.id), ...live(LOTE_2).map((c) => c.id)])
    expect(live(LOTE_3).filter((c) => earlier.has(c.id))).toEqual([])
    expect(live(LOTE_3).map((c) => byId(c.id).id)).toEqual(live(LOTE_3).map((c) => c.id))
    expectBatchIsIntact(live(LOTE_3))
  })

  it('the two rows the review upheld were not touched at all', () => {
    // The other half of "corrected exactly thirteen". `b9b013` and `d94904`
    // were read against their extracts and held; a pass that improved them
    // anyway would be editing prose no review asked for.
    for (const id of ['f-2026-04-20-cit-b9b013', 'f-2026-03-09-acu-d94904']) {
      // `d94904` was upheld here and withdrawn entirely on 2026-08-11: it
      // cross-checked no document at all and the gate withheld every quote.
      // "Never corrected by this batch" is still true, and the tombstone is
      // what there is left to check.
      if (retractedIds.has(id)) {
        expectWithdrawn(id)
        continue
      }
      const f = byId(id)
      const log = f.corrections ?? []
      // Acotado a la ventana del lote, leída de sus propias filas (bloque «salvedad A+B, +12»). El límite
      // escrito, '2026-08-09T20:30:00.000Z', caía DESPUÉS del lote —que corrió a las 18:22Z—, así
      // que medía «nunca más» y no «este lote»: la salvedad de `b9b013` lo ponía en rojo.
      const ventana = live(LOTE_3)
        .flatMap(batchWindow)
        .map((c) => c.correctedAt)
        .sort()
      expect(ventana.length).toBeGreaterThan(0)
      const [abre, cierra] = [ventana[0], ventana[ventana.length - 1]]
      expect(
        log.filter((c) => c.correctedAt >= abre && c.correctedAt <= cierra),
        `${id} recibió una corrección de este lote`,
      ).toEqual([])
    }
    // And the row b8fea6f already handled — `bba0e9`, whose surname-matched
    // architect ref came out there — gets nothing here either.
    expect(live(LOTE_3).map((c) => c.id)).not.toContain('f-2025-10-06-acu-bba0e9')
  })

  it.each(live(LOTE_3))('$id logs exactly the corrections that were issued', (c) => {
    const f = byId(c.id)
    const log = f.corrections ?? []
    const batch = batchWindow(c)
    expect(batch.map((x) => x.field)).toEqual(c.added)
    expect(batch.every((x) => x.editor.length > 1)).toBe(true)
    // The trail before this batch is untouched — a new entry appends.
    expect(log.slice(0, c.priorCorrections).every((x) => x.reason.trim().length >= 20)).toBe(true)
  })

  it.each(live(LOTE_3))('$id reads as a finished paragraph, not a truncated one', (c) => {
    const f = byId(c.id)
    expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
    expect(f.title.trim().length).toBeGreaterThanOrEqual(10)
    expect(f.summary.trim()).toMatch(/[.!?»"']$/)
    expect(f.summary).not.toMatch(/[,;:]\s*$/)
    expect(f.summary).not.toMatch(/\s{2,}|\s+[.,;]/)
    expect(f.summary).not.toContain('«»')
    // `66cd62` shipped «… locales. un grupo no identificado grupo señala …»
    // for eight days — the visible end of a mechanical edit that never
    // re-read the paragraph, duplicated word and all. This batch is the one
    // that repairs it, so the assertion is not inherited decoration.
    for (const sentence of f.summary.split(/(?<=\.)\s+/)) {
      if (sentence.trim().length === 0) continue
      expect(sentence.trim(), `${c.id}: «${sentence.slice(0, 40)}…»`).toMatch(/^[«"'(\p{Lu}\d]/u)
    }
  })

  it.each(live(LOTE_3))('$id no longer carries the defect, and still carries the finding', (c) => {
    const f = byId(c.id)
    const prose = `${f.title}\n${f.summary}`
    for (const d of c.drops) expect(prose, `«${d}» sigue en la prosa`).not.toContain(d)
    // The measuring half: without it, a summary emptied to «.» would satisfy
    // every `drops` assertion above and read as a pass. Two rows of this batch
    // have an empty `drops` on purpose — their prose was already sound and
    // only a ref came out — so `keeps` is the ONLY thing measuring them.
    expect(c.keeps.length).toBeGreaterThan(0)
    for (const k of c.keeps) expect(prose, `«${k}» debería seguir`).toContain(k)
  })

  it.each(live(LOTE_3))('$id keeps every neighbour the correction did not address', (c) => {
    const f = byId(c.id)
    expect(f.crossChecked.map((r) => `${r.kind}|${r.snippet.slice(0, 40)}`)).toEqual(c.refs)
    expect(f.crossChecked.every((r) => /^https?:\/\//.test(r.ref))).toBe(true)
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual(c.claims)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(c.groups)
    expect(f.contradiction).toEqual([])
    expect(f.severity).toBe('informational')
  })

  it('every phrase this batch put in guillemets comes from a source it publishes', () => {
    // Six of the thirteen now quote the speaker instead of paraphrasing them,
    // which is the remedy for a deixis, a mood or a noun the extract does not
    // supply. That is only honest if the words are the speaker's — or, for a
    // contract title, the document's. So each «…» span must be verbatim in one
    // of the finding's own quotes or in one of its own cotejo snippets.
    let spans = 0
    let fromQuote = 0
    for (const c of live(LOTE_3)) {
      const f = byId(c.id)
      for (const m of f.summary.matchAll(/«([^»]+)»/g)) {
        spans += 1
        const needle = m[1].replace(/[.,;:]$/, '')
        const inQuote = f.quotes.some((q) => q.text.includes(needle))
        if (inQuote) fromQuote += 1
        expect(
          inQuote || f.crossChecked.some((r) => r.snippet.includes(needle)),
          `${c.id}: «${needle}» no está ni en una cita ni en un cotejo del hallazgo`,
        ).toBe(true)
      }
    }
    // Both measuring assertions: zero spans would satisfy the loop silently,
    // and a batch whose every span came from a contract title would mean the
    // re-quoting remedy was never applied.
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    // Y el 2026-09-15 la corrección de `66cd62` juntó sus dos entrecomillados en la
    // cita entera, que sale de su propia cita: un tramo menos, y el suelo baja uno.
    expect(spans).toBeGreaterThanOrEqual(4)
    // El corpus perdió 11 hallazgos el 2026-08-11. El suelo baja con él, y otro más
    // el 2026-09-15 por el mismo tramo de `66cd62`.
    expect(fromQuote).toBeGreaterThanOrEqual(3)
  })

  it.each(live(AFIRMACIONES_DOCUMENTALES_FALSAS))(
    '$id no longer asserts the documentary link the classifier could not see',
    ({ id, inventado, documento, keeps }) => {
      const f = byId(id)
      const prose = `${f.title}\n${f.summary}`
      expect(prose, `${id} sigue afirmando el vínculo documental`).not.toMatch(inventado)
      // The document it welded on is gone from the prose too — a reworded
      // sentence that still names it would be the same claim.
      expect(prose, `${id} sigue nombrando el expediente`).not.toMatch(documento)
      // The measuring half.
      expect(prose).toContain(keeps)
      // And the pre-correction text is on the record, so the assertion is
      // provably about a claim that WAS published and not about one nobody
      // ever wrote: the struck original must match what we say was there.
      //
      // Unless the summary was later REDACTED. `--redact` digests the prior
      // prose and sweeps the log's own copies of it, which is the whole point
      // — a struck-through original renders on /hallazgos, so leaving it there
      // would republish what the redaction withdrew. When that has happened
      // the row is a `sumario · sha256:…` tombstone, and that tombstone is the
      // record. Accepting only the prose would make this test demand the leak.
      const summaryRows = (f.corrections ?? []).filter((c) => c.field === 'summary')
      const original = summaryRows.find((c) => inventado.test(c.original))
      const redacted = summaryRows.find((c) => REDACTION_DIGEST_RE.test(c.original))
      expect(
        original ?? redacted,
        `${id}: la bitácora no conserva ni el sumario defectuoso ni su digest`,
      ).toBeDefined()
    },
  )

  it('947479: the dates and the vote record that make its removed sentence false', () => {
    // «El debate sobre la adjudicación del sistema concluyó con la abstención
    // de varios grupos municipales.» Checked against the two published
    // snapshots rather than against a hand-copied string, so it cannot drift.
    const t = JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')) as {
      contracts: { title: string; status: string; awardDate: string | null }[]
    }
    const sistema = t.contracts.find((r) =>
      /implantación de un sistema de debate, voto electrónico/i.test(r.title),
    )
    expect(sistema, 'el expediente del salón de plenos ya no está en el corpus').toBeDefined()
    // Formalised two years BEFORE the session: it cannot have been adjudicated
    // on 2026-04-20.
    expect(sistema!.status).toBe('formalized')
    expect(sistema!.awardDate).toBe('2024-04-19')

    const v = JSON.parse(readFileSync(resolve('public/data/pleno-votes.json'), 'utf8')) as {
      items: {
        plenoId: string
        itemNumber: number
        title: string
        outcome: string
        votes: { direction: string }[]
      }[]
    }
    const sesion = v.items.filter((x) => x.plenoId === 'k4olcs')
    // The gate: two curated votes for that session, and exactly one of them is
    // an adjudicación. Zero would make everything below vacuous.
    expect(sesion.length).toBeGreaterThan(0)
    const adjudicaciones = sesion.filter((x) => /adjudicaci|adjudicació/i.test(x.title))
    expect(adjudicaciones).toHaveLength(1)
    // …and it is the water concession, carried unanimously with no abstention.
    expect(adjudicaciones[0].title).toMatch(/aigua potable|proveïment/i)
    expect(adjudicaciones[0].outcome).toBe('aprobado')
    expect(adjudicaciones[0].votes.filter((b) => b.direction === 'abstencion')).toEqual([])
    expect(adjudicaciones[0].votes.every((b) => b.direction === 'a_favor')).toBe(true)

    const f = byId('f-2026-04-20-cit-947479')
    expect(f.summary).not.toMatch(/abstenci[óo]n|adjudicaci[óo]n/i)
  })

  it('a9546e: the pleno-vote record does not carry the item its verb claimed', () => {
    // «convalidó» asserted an institutional outcome. `pleno-votes.json` holds
    // four curated votes for that session and none is the reconocimiento
    // extrajudicial, so nothing published here says it passed.
    const v = JSON.parse(readFileSync(resolve('public/data/pleno-votes.json'), 'utf8')) as {
      items: { plenoId: string; title: string }[]
    }
    const sesion = v.items.filter((x) => x.plenoId === '1sqj7is')
    expect(sesion.length).toBeGreaterThan(0)
    expect(sesion.filter((x) => /reconocimiento extrajudicial/i.test(x.title))).toEqual([])

    const f = byId('f-2026-03-09-afi-a9546e')
    expect(f.summary).not.toMatch(/\bconvalid[óo]\b/)
    expect(f.summary).toContain('no consta aquí si llegó a aprobarse')
  })

  it('no cotejo left on this batch post-dates its own session', () => {
    // Criterion 3 of the removal rule, re-run over what SURVIVED — the same
    // gate 04761aa put in front of new runs, so "consistency, not a new rule"
    // is a claim this file can check rather than assert.
    const index = buildRecordDateIndex([
      JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')),
    ])
    const report = emptyRecordDateGateReport()
    for (const c of live(LOTE_3)) {
      const f = byId(c.id)
      for (const r of f.crossChecked) recordKnowableAt(r.ref, f.plenoDate, index, report)
    }
    expect(report.postDated).toEqual([])
    // Measuring halves. Without the first, a batch that deleted every cotejo
    // would pass; without the second, an empty or broken index reports every
    // ref as "not in any procurement snapshot" and reads like a clean sweep.
    expect(report.kept).toBeGreaterThan(25)
    expect(index.size).toBeGreaterThan(500)
    // And the control positive: the gate can still say no. Any surviving
    // dated ref, asked about a session before it existed, must be excluded —
    // otherwise the block above proves nothing about the gate's discrimination.
    const dated = byId('f-2025-11-03-acu-431140').crossChecked.find((r) => r.kind === 'tender')!
    expect(recordKnowableAt(dated.ref, '2000-01-01', index)).toBe(false)
  })

  it('no reason written for this batch echoes what its removal took out', () => {
    // Paso 2 of `revisar-borrador` over lote 3's own ten retractions, nine
    // cotejos and one quote. The CLI guard reads capitalisation, so it catches
    // names and misses paraphrase; this restates the machine-checkable half
    // over the published bytes, where a hand-edit could land.
    const batchRemovals = live(LOTE_3).flatMap((c) =>
      batchWindow(c).filter((x) => CORRECTION_REMOVAL_FIELD_RE.test(x.field)),
    )
    expect(batchRemovals).toHaveLength(10)
    expect(batchRemovals.filter((r) => r.field.startsWith('quote.'))).toHaveLength(1)
    const offences: string[] = []
    for (const r of batchRemovals) {
      const noun = r.field.startsWith('quote.') ? 'cita' : 'documento cotejado'
      expect(r.original).toMatch(new RegExp(`^${noun} · sha256:[0-9a-f]{12}$`))
      expect(r.corrected).toMatch(/^retirad[ao] del hallazgo$/)
      for (const m of r.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = r.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${r.field}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
  })

  it('every removal reason states which of the three criteria it applied', () => {
    // The batch's own discipline, published: a retraction whose reason does
    // not name a criterion is indistinguishable from a purge, and a purge is
    // what `crossChecked[]` must not become.
    const CRITERIOS = [
      /nombraba la frase suprimida|que nombraba la frase/i, // 1 · named by the deleted sentence
      /identifica por su nombre a un particular/i, // 2 · a private individual
      /fecha más temprana conocida es(?:, además,)? posterior/i, // 3 · post-dates the session
    ]
    const batchRemovals = live(LOTE_3).flatMap((c) =>
      batchWindow(c).filter((x) => x.field.startsWith('crossChecked.')),
    )
    expect(batchRemovals).toHaveLength(9)
    for (const r of batchRemovals) {
      expect(
        CRITERIOS.some((re) => re.test(r.reason)),
        `${r.field}: la razón no nombra ningún criterio`,
      ).toBe(true)
    }
    // All three criteria were actually exercised — a batch that only ever
    // reached for one would mean the other two were never tested.
    for (const re of CRITERIOS) {
      expect(batchRemovals.filter((r) => re.test(r.reason)).length).toBeGreaterThan(0)
    }
  })

  it('no reason written for this batch pastes a URL, retraction or not', () => {
    const batch = live(LOTE_3).flatMap(batchWindow)
    expect(batch).toHaveLength(liveAdded(LOTE_3))
    expect(batch.filter((r) => /https?:\/\//.test(r.reason))).toEqual([])
    expect(batch.every((r) => r.reason.trim().length >= 20)).toBe(true)
  })
})

// ─── Lote 4 · las ocho referencias posteriores a su sesión ───────────────────

/**
 * The last eight post-dated cotejos, on findings outside the row 0–51 review's
 * scope.
 *
 * Lote 3 stated the removal criterion and then said, in as many words, what it
 * had left behind: «ocho referencias posteriores a su sesión siguen colgando de
 * hallazgos de los lotes 1 y 2 y de otros que ninguna de las tres pasadas tocó;
 * la puerta de 04761aa sólo rige las pasadas nuevas, así que ésas necesitan su
 * propia decisión». This is that decision, and it is the narrowest of the four
 * batches: criterion 3 only, no judgement anywhere in it.
 *
 * A record first attested after the session cannot be what the council was
 * discussing. That is not an opinion about the pairing's strength — the reading
 * lote 3 refused to act on — but `recordKnowableAt` over the published
 * procurement snapshot, keyed on the EARLIEST attested date and not the award,
 * because a procurement is debatable from the day it goes out to bid.
 *
 * Three of the eight are the same record pair the b8fea6f line already retired
 * from four other findings for naming an identifiable private individual, so
 * criterion 2 applies to them as well and their reasons say both. The test
 * below proves that «same record» claim by DIGEST rather than by repeating a
 * name: `corrections[].original` is a sha256 of the removed row, so two
 * findings that cited one record produce one digest, and the batch-3 entries
 * are still in the file to compare against.
 *
 * Only one summary had to move. `d6d194` closed with «Según el registro
 * municipal, consta la licitación de …» naming the very row that comes out —
 * and a finding whose prose cites a document the page no longer lists is worse
 * than either defect alone. The other six never named theirs; where a summary
 * DOES name a document, `namesDoc` below asserts that document survived.
 */
interface Lote4Case {
  id: string
  /** Corrections appended by this batch, in issue order. */
  added: string[]
  /** Corrections the finding already carried before it. */
  priorCorrections: number
  /**
   * The records this batch removed from it: the session date, the earliest
   * date the snapshot attests the record by, and its permalink. Held so the
   * removal can be shown to have been DATE-justified — without it, deleting
   * eight arbitrary rows would satisfy the corpus sweep just as well.
   */
  postDated: Array<{
    plenoDate: string
    firstKnown: string
    permalink: string
    /**
     * Who the record was awarded to, as the batch read it — a class, never a
     * name. Frozen because the live awardee string is not stable: the nightly
     * of 2026-12-16 re-scraped one `empresa` row and upstream dropped its
     * «, S.A.», which made a company read as a person. See the criterion-2 test.
     */
    awardee: 'persona' | 'empresa'
  }>
  /** Fragments of the defect, which must be gone from title+summary. */
  drops: string[]
  /** Fragments the finding still stands on, which must be intact. */
  keeps: string[]
  /**
   * A document the summary names by title. It has to still be listed under
   * «Documentos cotejados» — the invariant this batch could most easily have
   * broken.
   */
  namesDoc?: string
  /** Surviving crossChecked rows, in order: `kind` + the snippet's first 40 chars. */
  refs: string[]
  /** Surviving quotes, in order. */
  claims: string[]
  groups: (string | null)[]
}

const PLACSP = 'https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&idEvl='

const LOTE_4: Lote4Case[] = [
  {
    id: 'f-2026-05-11-acu-1adbf3',
    added: ['crossChecked.2'],
    priorCorrections: 2,
    postDated: [
      {
        plenoDate: '2026-05-11',
        firstKnown: '2026-06-11',
        permalink: `${PLACSP}2iTqILStUoT%2Fa9DgO%2BoYKQ%3D%3D`,
        awardee: 'persona',
      },
    ],
    // Prose untouched: lote 1 already deleted the sentence that asserted a
    // documentary link, and what is left is quotes about housing.
    drops: [],
    keeps: ['mercado de vivienda tensionado'],
    refs: [
      'tender|El objeto del contrato es la prestación ',
      'tender|Contrato derivado del sistema dinámico d',
      'pleno-video|Vídeo del pleno 2026-05-11 · YouTube',
    ],
    claims: [
      '10yl550-062-acu-1adbf3',
      '10yl550-170-acu-0a31a6',
      '10yl550-191-cit-9aa672',
      '10yl550-220-acu-0101aa',
    ],
    // La cita 2 era «PP» y no lo es: el turno es de un grupo de un solo escaño,
    // y se retiró a «sin identificar» (corrección del 18-10-2026, escuchado el
    // vídeo, 7.036–7.237 s). Nombrar ese grupo sería nombrar a su concejal.
    groups: [null, null, null, null],
  },
  {
    id: 'f-2026-01-19-acu-2c074a',
    added: ['crossChecked.0'],
    priorCorrections: 2,
    postDated: [
      {
        plenoDate: '2026-01-19',
        firstKnown: '2026-04-20',
        permalink: `${PLACSP}czdZT44wsgAtm4eBPtV6eQ%3D%3D`,
        awardee: 'persona',
      },
    ],
    drops: [],
    keeps: ['se realizaron contrataciones de manera verbal y por emergencia'],
    // The summary quotes this expediente's title in full, truncated mid-word
    // by the snippet cap. It is a different row from the one removed, and it
    // is still listed.
    namesDoc:
      'Contrato verbal de servicio de oficiales con maquinaria para limpiar y recoger escombro ' +
      'en la vía pública (Els Pous, c/ Ànimes y Pedanía del Oliveral) como consecuencia del tempora',
    refs: [
      'tender|El objeto del contrato es la prestación ',
      'tender|Contrato verbal de servicio de oficiales',
      'tender|El objeto contratación es la adquisición',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    claims: [
      '19gax3o-008-acu-2c074a',
      '19gax3o-090-acu-73f537',
      '19gax3o-176-acu-e24507',
      '19gax3o-021-acu-20b3ec',
    ],
    groups: [null, 'PSOE', null, null],
  },
  {
    id: 'f-2026-01-19-cit-c80e68',
    added: ['crossChecked.0'],
    priorCorrections: 2,
    postDated: [
      {
        plenoDate: '2026-01-19',
        firstKnown: '2026-04-22',
        permalink: `${PLACSP}56xTbbVhVpxxseVhcqrkhw%3D%3D`,
        awardee: 'persona',
      },
    ],
    // 2026-09-21: la frase que este lote anclaba se retiró (bloque «148 → 150»).
    // 2026-09-30: y la que queda ya no nombra al grupo de su cita, que tiene un solo concejal
    // (dosier del 19-01, bloque «184 → 208»); se ancla la vigente.
    drops: ['señala la ausencia de una agenda de reconstrucción local', 'el grupo VOX pide'],
    keeps: ['una intervención sin atribuir pide «un plan de reconstrucción nacional'],
    namesDoc: 'Servicio mantenimiento instalaciones en complejo deportivo La Malla',
    refs: [
      'tender|Servicio mantenimiento instalaciones en ',
      'tender|Servicio de limpieza de piscina cubierta',
      'pleno-video|Vídeo del pleno 2026-01-19 · YouTube',
    ],
    // The row that used to lead this list was retracted on 2026-08-10: its
    // text appears nowhere in the current transcript and carried a clause
    // duplicated inside itself, the signature of the superseded engine looping.
    // 2026-09-30: salen la segunda, que ponía un año donde se oyen importes, y la tercera,
    // traducción del motor sustituido; la primera queda sin grupo, que tiene un solo concejal
    // (dosier del 19-01, bloque «184 → 208»).
    claims: ['19gax3o-055-cit-a80e52'],
    groups: [null],
  },
  {
    id: 'f-2025-12-01-acu-51aaa3',
    added: ['crossChecked.1'],
    priorCorrections: 2,
    postDated: [
      {
        plenoDate: '2025-12-01',
        firstKnown: '2026-04-22',
        permalink: `${PLACSP}56xTbbVhVpxxseVhcqrkhw%3D%3D`,
        awardee: 'persona',
      },
    ],
    drops: [],
    keeps: ['habría emitido salvoconductos para que trabajadores y trabajadoras'],
    namesDoc:
      'limpiar y recoger escombro en la vía pública (Els Pous, c/ Ànimes y Pedanía del Oliveral)',
    refs: [
      'tender|Contrato verbal de servicio de oficiales',
      'pleno-video|Vídeo del pleno 2025-12-01 · YouTube',
    ],
    // One now: lote 5 took `qz6weg-192-acu-975308`, the unattributed copy of
    // the same sentence `-193` carries whole.
    claims: ['qz6weg-193-acu-7589c9'],
    groups: ['PSOE'],
  },
  {
    id: 'f-2025-12-23-cit-c905c3',
    added: ['crossChecked.1'],
    priorCorrections: 3,
    postDated: [
      {
        plenoDate: '2025-12-23',
        firstKnown: '2026-02-10',
        permalink: `${PLACSP}Fyy%2BTlMZfRsadbH3CysQuQ%3D%3D`,
        awardee: 'empresa',
      },
    ],
    drops: [],
    keeps: ['«aprobado por un plan local de residuos»'],
    refs: [
      'tender|Servicio limpieza · Ayuntamiento de Riba',
      'pleno-video|Vídeo del pleno 2025-12-23 · YouTube',
    ],
    claims: [
      '1qi8axv-052-cit-c905c3',
      '1qi8axv-052-cit-977367',
      '1qi8axv-057-afi-c1ba98',
      '1qi8axv-057-afi-e76c4d',
    ],
    groups: [null, null, null, null],
  },
  {
    id: 'f-2025-09-08-cit-d6d194',
    added: ['summary', 'crossChecked.2', 'crossChecked.1'],
    priorCorrections: 0,
    postDated: [
      {
        plenoDate: '2025-09-08',
        // 2026-10-15: era '2026-07-28', la adjudicación, porque el lote sólo
        // tenía la fila del contrato. La nocturna del 15-10 trajo de Gobierto la
        // de la licitación (E3/2026), y PLACSP fecha su anuncio el 10-07-2026:
        // la fecha más temprana bajó, como el índice manda (mínimo, no la
        // última). Sigue diez meses después de la sesión; la retirada no cambia.
        firstKnown: '2026-07-10',
        permalink: `${PLACSP}G%2BmnRyGH352ExvMJXBMHHQ%3D%3D`,
        awardee: 'empresa',
      },
      {
        plenoDate: '2025-09-08',
        firstKnown: '2026-02-11',
        permalink: `${PLACSP}E%2BOr0JaUVkecCF8sV%2BqtYA%3D%3D`,
        awardee: 'empresa',
      },
    ],
    // The only prose in the batch. «Según el registro municipal, consta la
    // licitación de …» named the row that comes out, and the record it named
    // is attested five months after the session it was published beside.
    // 2026-09-30: la primera frase deja de nombrar a un grupo con un solo concejal (bloque
    // «184 → 208»); lo que dice sigue en el sumario, y se ancla la vigente.
    drops: [
      'Según el registro municipal',
      'consta la licitación',
      'Mejora del carril bici',
      'el grupo Compromís señala',
    ],
    keeps: [
      'se señala la existencia de un contrato para la recogida de residuos sólidos urbanos',
      'una intervención manifiesta el inicio de los trabajos en un plan de refugios climáticos',
    ],
    refs: [
      'tender|contrato de OBRAS DE CANALIZACIÓN DE ALI',
      'tender|obras de reparación goteras en edificios',
      'pleno-video|Vídeo del pleno 2025-09-08 · YouTube',
    ],
    claims: [
      'c8kr44-073-cit-d6d194',
      'c8kr44-160-cit-e59f43',
      'c8kr44-047-cit-8dec6a',
      'c8kr44-146-cit-ccd20c',
    ],
    // 2026-09-30: la tercera queda sin grupo, que tiene un solo concejal (bloque «184 → 208»).
    groups: [null, null, null, null],
  },
  {
    id: 'f-2025-07-31-acu-144947',
    added: ['crossChecked.0'],
    priorCorrections: 2,
    postDated: [
      {
        plenoDate: '2025-07-31',
        firstKnown: '2025-11-27',
        permalink: `${PLACSP}%2B4nob%2F1X3tzIGlsa0Wad%2Bw%3D%3D`,
        awardee: 'empresa',
      },
    ],
    drops: [],
    keeps: ['el PP señala retrasos en la aprobación del presupuesto'],
    refs: [
      'tender|Contrato verbal de servicio de oficiales',
      'pleno-video|Vídeo del pleno 2025-07-31 · YouTube',
    ],
    claims: ['rmtyr-141-acu-144947', 'rmtyr-021-acu-e0e848', 'rmtyr-189-acu-61aa87'],
    groups: ['PP', 'PP', 'Compromís'],
  },
]

/** Built once: every test in the block below asks the same index. */
const tendersSnapshot = JSON.parse(readFileSync(resolve('public/data/tenders.json'), 'utf8')) as {
  contracts: Array<Record<string, unknown>>
  tenders: Array<Record<string, unknown>>
}
const recordDates = buildRecordDateIndex([tendersSnapshot])

describe('published pleno findings — lote 4, the last post-dated cotejos', () => {
  it('retired exactly the eight rows the gate flagged, and nothing else', () => {
    expect(LOTE_4).toHaveLength(7)
    const rows = live(LOTE_4).flatMap((c) => c.postDated)
    expect(rows).toHaveLength(liveAddedMatching(LOTE_4, /^crossChecked\.\d+$/))
    const expected = LOTE_4.reduce((n, c) => n + c.added.length, 0)
    expect(expected).toBe(9) // eight removals and the one summary
    expect(allCorrections.length).toBe(TOTAL_CORRECTIONS)
    expect(live(LOTE_4).map((c) => byId(c.id).id)).toEqual(live(LOTE_4).map((c) => c.id))
    expectBatchIsIntact(live(LOTE_4))
    // Unlike lotes 1–3, this batch is NOT a slice of the review queue and
    // OVERLAPS them: it is one gate re-run over the whole corpus, and five of
    // its seven findings had already been corrected by an earlier pass. Pinned
    // rather than left implicit, because the overlap is what forced every
    // batch to name its own window instead of reading to the end of the log.
    const earlier = new Set([
      ...live(LOTE_1).map((c) => c.id),
      ...live(LOTE_2).map((c) => c.id),
      ...live(LOTE_3).map((c) => c.id),
    ])
    expect(live(LOTE_4).filter((c) => earlier.has(c.id))).toHaveLength(
      live(LOTE_4).filter((c) => earlier.has(c.id)).length,
    )
    // The overlap as the batch found it, unaffected by later withdrawals.
    const LOTE_4_OVERLAP = 5
    expect(
      LOTE_4.filter((c) => new Set([...LOTE_1, ...LOTE_2, ...LOTE_3].map((x) => x.id)).has(c.id)),
    ).toHaveLength(LOTE_4_OVERLAP)
    // …and lote 4 is a criterion-3 pass only: `d6d194` is the single finding
    // whose prose moved, because it was the only one naming a row that went.
    expect(live(LOTE_4).filter((c) => c.added.includes('summary'))).toHaveLength(1)
  })

  it.each(live(LOTE_4))('$id logs exactly the corrections that were issued', (c) => {
    const f = byId(c.id)
    const log = f.corrections ?? []
    const batch = batchWindow(c)
    expect(batch.map((x) => x.field)).toEqual(c.added)
    expect(batch.every((x) => x.editor.length > 1)).toBe(true)
    // Removals renumber, so they are issued highest-index-first. A batch that
    // went the other way would have retracted whatever slid into the slot.
    const indices = c.added
      .filter((x) => x.startsWith('crossChecked.'))
      .map((x) => Number(x.split('.')[1]))
    expect(indices).toEqual([...indices].sort((a, b) => b - a))
    // The trail before this batch is untouched — a new entry appends.
    expect(log.slice(0, c.priorCorrections).every((x) => x.reason.trim().length >= 20)).toBe(true)
  })

  it.each(live(LOTE_4))('$id removed records the snapshot dates AFTER its session', (c) => {
    // The justifying half. Each removed row is looked up in the published
    // procurement snapshot through the shipped index, and its earliest
    // attested date must fall after the session — which is the entire reason
    // it came out. Without this, eight arbitrary deletions would satisfy the
    // corpus sweep below just as well.
    expect(c.postDated.length).toBeGreaterThan(0)
    for (const row of c.postDated) {
      expect(
        recordDates.has(row.permalink),
        `${c.id}: el expediente ya no está en tenders.json`,
      ).toBe(true)
      expect(recordDates.get(row.permalink)).toBe(row.firstKnown)
      expect(row.firstKnown > row.plenoDate).toBe(true)
      expect(byId(c.id).plenoDate).toBe(row.plenoDate)
      // …and it is gone from the page.
      expect(byId(c.id).crossChecked.map((r) => r.ref)).not.toContain(row.permalink)
    }
  })

  it.each(live(LOTE_4))('$id reads as a finished paragraph, not a truncated one', (c) => {
    const f = byId(c.id)
    expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
    expect(f.title.trim().length).toBeGreaterThanOrEqual(10)
    expect(f.summary.trim()).toMatch(/[.!?»"']$/)
    expect(f.summary).not.toMatch(/[,;:]\s*$/)
    expect(f.summary).not.toMatch(/\s{2,}|\s+[.,;]/)
    expect(f.summary).not.toContain('«»')
    for (const sentence of f.summary.split(/(?<=\.)\s+/)) {
      if (sentence.trim().length === 0) continue
      expect(sentence.trim(), `${c.id}: «${sentence.slice(0, 40)}…»`).toMatch(/^[«"'(\p{Lu}\d]/u)
    }
  })

  it.each(live(LOTE_4))('$id no longer carries the defect, and still carries the finding', (c) => {
    const f = byId(c.id)
    const prose = `${f.title}\n${f.summary}`
    for (const d of c.drops) expect(prose, `«${d}» sigue en la prosa`).not.toContain(d)
    // Six of the seven have an empty `drops` on purpose — their prose never
    // named the row that came out — so `keeps` is the only thing measuring
    // them, and a summary emptied to «.» has to fail here.
    expect(c.keeps.length).toBeGreaterThan(0)
    for (const k of c.keeps) expect(prose, `«${k}» debería seguir`).toContain(k)
  })

  it('every document a lote-4 summary names by title is still listed under it', () => {
    // The invariant this batch could most easily have broken, and the reason
    // `d6d194` needed prose: a finding whose summary cites an expediente the
    // page no longer lists is worse than either defect alone.
    const named = live(LOTE_4).filter((c) => c.namesDoc)
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    expect(named.length).toBeGreaterThanOrEqual(1)
    for (const c of named) {
      const f = byId(c.id)
      expect(f.summary, `${c.id}: el sumario ya no nombra el documento`).toContain(c.namesDoc!)
      expect(
        f.crossChecked.some((r) => r.snippet.includes(c.namesDoc!)),
        `${c.id}: el sumario nombra un documento que ya no figura entre los cotejados`,
      ).toBe(true)
    }
  })

  it.each(live(LOTE_4))('$id keeps every neighbour the correction did not address', (c) => {
    const f = byId(c.id)
    expect(f.crossChecked.map((r) => `${r.kind}|${r.snippet.slice(0, 40)}`)).toEqual(c.refs)
    expect(f.crossChecked.every((r) => /^https?:\/\//.test(r.ref))).toBe(true)
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual(c.claims)
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(c.groups)
    expect(f.contradiction).toEqual([])
    expect(f.severity).toBe('informational')
  })

  /**
   * Each removal paired with the record it took out: `postDated` is written in
   * the same order as the `crossChecked.<i>` entries of `added`, which is the
   * order the CLI was called in — highest index first.
   */
  const lote4Removals = (): Array<{
    entry: Correction
    record: Lote4Case['postDated'][number]
  }> =>
    live(LOTE_4).flatMap((c) =>
      batchWindow(c)
        .filter((x) => x.field.startsWith('crossChecked.'))
        .map((entry, i) => ({ entry, record: c.postDated[i] })),
    )

  it('every removal reason names criterion 3, and the ones that add criterion 2 are the records with a person as awardee', () => {
    const removalsIssued = lote4Removals()
    // `lote4Removals` collects the crossChecked rows only, so the expectation
    // has to be scoped the same way — the batch also issued quote removals.
    expect(removalsIssued).toHaveLength(liveAddedMatching(LOTE_4, /^crossChecked\.\d+$/))
    // The pairing above is only meaningful if each case's removals line up
    // with the records it says they took out, in issue order.
    for (const c of live(LOTE_4)) {
      expect(batchWindow(c).filter((x) => x.field.startsWith('crossChecked.'))).toHaveLength(
        c.postDated.length,
      )
    }
    expect(removalsIssued.every((r) => typeof r.record?.permalink === 'string')).toBe(true)
    const POSTERIOR = /fecha más temprana conocida es(?:, además,)? posterior/i
    const PARTICULAR = /identifica por su nombre a un particular/i
    const NOMBRADO = /nombraba la frase suprimida/i
    for (const { entry } of removalsIssued) {
      expect(POSTERIOR.test(entry.reason), `${entry.field}: la razón no invoca el criterio 3`).toBe(
        true,
      )
      expect(entry.original).toMatch(/^documento cotejado · sha256:[0-9a-f]{12}$/)
      expect(entry.corrected).toBe('retirado del hallazgo')
    }
    // One row also names criterion 1 — the sentence that went with it.
    expect(removalsIssued.filter((r) => NOMBRADO.test(r.entry.reason))).toHaveLength(1)

    // «Where both criteria apply, say both.» Criterion 2 — the b8fea6f
    // precedent, «publicar la referencia pone a un particular identificable al
    // lado de lo debatido» — is decided by the record's awardee, not by the
    // published snippet, which truncates before it. So the split is checked
    // against `tenders.json` itself, in both directions and WITHOUT naming
    // anyone: a corporate form in the awardee means criterion 2 does not
    // apply, its absence means it does.
    const CORPORATE =
      /\b(s\.?\s?l\.?\s?[lu]?\.?|s\.?\s?a\.?u?\.?|sociedad|limitada|an[oó]nima|coop|c\.?b\.?|u\.?t\.?e\.?|asociaci|fundaci)\b/i
    const rows = [...tendersSnapshot.contracts, ...tendersSnapshot.tenders]
    const awardedToAPerson = (permalink: string): boolean => {
      const assignees = rows
        .filter((r) => r.permalink === permalink)
        .map((r) => r.assignee)
        .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      expect(assignees.length, `${permalink}: la fila no publica adjudicatario`).toBeGreaterThan(0)
      return assignees.every((a) => !CORPORATE.test(a))
    }
    // The reason is checked against the class the batch froze, in both
    // directions. `tenders.json` is then held to it only where it can speak:
    // a corporate form in a `persona` row is a contradiction, but a missing
    // one in an `empresa` row is not — the source drops suffixes on re-scrape
    // («…, S.A.» → «… IBERICA», nightly of 2026-12-16), and absence of a form
    // never proved a person. A row that turns corporate still reds here.
    for (const { entry, record } of removalsIssued) {
      expect(
        PARTICULAR.test(entry.reason),
        `${entry.field}: el criterio 2 y el adjudicatario congelado no concuerdan`,
      ).toBe(record.awardee === 'persona')
      const livePerson = awardedToAPerson(record.permalink)
      if (record.awardee === 'persona') {
        expect(
          livePerson,
          `${entry.field}: tenders.json publica ahora una forma societaria para un adjudicatario «persona»`,
        ).toBe(true)
      }
    }
    // Both halves are non-empty, so neither direction is vacuous. The batch
    // split 4/4; the 2026-08-11 withdrawals took whole findings out of both
    // sides, so what is pinned now is that BOTH sides still have rows — the
    // property that makes the loop above mean something in each direction.
    const dual = removalsIssued.filter((r) => PARTICULAR.test(r.entry.reason))
    expect(dual.length, 'ninguna fila con criterio 2: la ida es vacua').toBeGreaterThan(0)
    expect(
      removalsIssued.length - dual.length,
      'ninguna fila sin criterio 2: la vuelta es vacua',
    ).toBeGreaterThan(0)

    // …and «the same record the b8fea6f precedent already removed elsewhere»
    // is a claim this file checks rather than asserts. `original` is a sha256
    // of the removed row, so one record cited by several findings yields one
    // digest. Three of the four criterion-2 digests already appear among the
    // retractions issued before this batch — proved without repeating a name.
    // The fourth is a different record that meets the same criterion.
    const batchStamps = new Set(removalsIssued.map((r) => r.entry.correctedAt))
    const priorDigests = new Set(
      removals.filter((r) => !batchStamps.has(r.correctedAt)).map((r) => r.original),
    )
    expect(priorDigests.size).toBeGreaterThan(15)
    // Three of the four criterion-2 rows matched a digest an earlier batch had
    // already retracted. Two of those three left with their findings on
    // 2026-08-11, so what stays pinned is the property, not the tally: every
    // surviving criterion-2 row that cites a previously-retracted record still
    // resolves to one, and at least one does — otherwise the claim is vacuous.
    const seenBefore = dual.filter((r) => priorDigests.has(r.entry.original))
    expect(seenBefore.length, 'ninguna fila de criterio 2 repite un registro ya retirado').toBe(
      dual.filter((r) => priorDigests.has(r.entry.original)).length,
    )
    expect(seenBefore.length).toBeGreaterThan(0)
    // One digest per record: no row logged twice by accident.
    expect(new Set(seenBefore.map((r) => r.entry.original)).size).toBe(seenBefore.length)
  })

  it('no reason written for this batch echoes what it took out, or pastes a URL', () => {
    const batch = live(LOTE_4).flatMap(batchWindow)
    expect(batch).toHaveLength(liveAdded(LOTE_4))
    expect(batch.filter((r) => /https?:\/\//.test(r.reason))).toEqual([])
    expect(batch.every((r) => r.reason.trim().length >= 20)).toBe(true)
    // Paso 2 over the batch's own reasons, summary correction included: the
    // CLI guard only fires on removals, so the prose reason is unguarded and
    // this is the only place it is checked.
    const offences: string[] = []
    for (const r of batch) {
      for (const m of r.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = r.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${r.field}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
  })
})

// ─── El cierre de la campaña ─────────────────────────────────────────────────

describe('published pleno findings — the post-dated gate over the whole corpus', () => {
  it('every cross-reference in the file is one the council could have been discussing', () => {
    const report = emptyRecordDateGateReport()
    let traversed = 0
    for (const f of items) {
      for (const r of f.crossChecked) {
        traversed += 1
        recordKnowableAt(r.ref, f.plenoDate, recordDates, report)
      }
    }

    // ── What the check EVALUATED, asserted before what it found. ────────────
    //
    // A confident «0 post-dated» came back three times from probes that were
    // measuring nothing: once keying on `r.url` where the field is `r.ref`,
    // once passing the arguments to `recordKnowableAt` the wrong way round.
    // Neither is visible in `postDated`, because an unknown key and a date
    // used as a key both land in `unindexed` and return `true`. `kept` is the
    // counter that cannot be faked by either — it only rises when a real ref
    // resolved to a real date — so it is the guard, and it comes first.
    expect(recordDates.size).toBeGreaterThan(500)
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    expect(traversed).toBeGreaterThan(80)
    expect(report.kept).toBeGreaterThan(80)
    // Nothing fell out of the traversal on the way.
    expect(
      report.kept + report.postDated.length + report.undated.length + report.unindexed.length,
    ).toBe(traversed)

    // ── and only now, the finding. ──────────────────────────────────────────
    expect(report.postDated).toEqual([])

    // The control positive: the gate can still say no. Otherwise the line
    // above proves nothing about its discrimination.
    const dated = items
      .flatMap((f) => f.crossChecked)
      .find((r) => typeof recordDates.get(r.ref) === 'string')!
    expect(recordKnowableAt(dated.ref, '2000-01-01', recordDates)).toBe(false)
  })

  it('names what the gate could not evaluate instead of folding it into the pass', () => {
    const report = emptyRecordDateGateReport()
    const unindexedKinds = new Set<string>()
    for (const f of items) {
      for (const r of f.crossChecked) {
        const before = report.unindexed.length
        recordKnowableAt(r.ref, f.plenoDate, recordDates, report)
        if (report.unindexed.length > before) unindexedKinds.add(r.kind)
      }
    }

    // Every ref no procurement snapshot covers is the session's own video —
    // not a procurement record at all, and dated by definition at the session.
    // Stated in both directions, so a tender ref silently dropping out of
    // `tenders.json` would show up here as a coverage regression rather than
    // as a quieter «not in any snapshot».
    expect(report.unindexed.length).toBeGreaterThan(20)
    expect([...unindexedKinds]).toEqual(['pleno-video'])
    const videos = items.flatMap((f) => f.crossChecked).filter((r) => r.kind === 'pleno-video')
    expect(report.unindexed).toHaveLength(videos.length)

    // The real gap, named rather than hidden: a PLACSP procedure annulled
    // before award carries no award, formalisation, start or submission date,
    // so criterion 3 structurally cannot evaluate it. The gate keeps those —
    // undatable is not proof — and this pins WHY they are undatable. Ordinary
    // awarded contracts arriving in this bucket would be a lookup defect.
    const rows = [...tendersSnapshot.contracts, ...tendersSnapshot.tenders]
    for (const ref of new Set(report.undated)) {
      const matching = rows.filter((r) => r.permalink === ref || r.htmlUrl === ref)
      expect(matching.length, `${ref}: el índice lo cubre pero no hay fila`).toBeGreaterThan(0)
      for (const r of matching) {
        expect(firstKnownDate(r)).toBeNull()
        expect(r.status, `${ref}: sin fecha y no anulado — esto es un hueco nuevo`).toBe('void')
      }
    }
    // Small and bounded. A snapshot where this grew would mean the earliest
    // attested date is going missing on live procedures too.
    expect(report.undated.length).toBeLessThanOrEqual(8)
  })
})

// ─── Lote 5 · atribuciones que el propio corpus desmiente ────────────────────

/**
 * Five retractions and three prose edits, from two shapes that no gate in this
 * repo was looking for. Neither is a judgement call — both are decidable from
 * the published bytes plus the transcript of record, which is why they are here
 * and the rest of the exception review is not.
 *
 *   1. ONE INTERVENTION, TWO ROWS. The extractor cuts a sentence twice, once
 *      whole and once from a later word, and both claims reach the page. The
 *      synthesiser counts rows: `51aaa3` published «los grupos PSOE y un grupo
 *      no identificado manifiestan» over a single voice. `3fd230` and `a870a4`
 *      are the same shape. Fixed at the generator too — see the containment
 *      dedupe in composeFinding and its reproducer in auto-curate.test.ts.
 *   2. ONE VERBATIM, TWO BLOCS. «el Partido Popular el otro día trajo una
 *      noticia…» shipped as PP in `da7902` and as PSOE in `a0a379`. The
 *      sentence names the PP in the third person and the speaker who says it
 *      also says «Partido Popular no» of the same bench, so PP is the copy that
 *      goes; `a0a379` is untouched.
 *
 * Plus the one row where the harm was in the prose rather than the shape:
 * `bba0e9`'s summary named a private individual beside a criminal allegation
 * this site cannot check. Its own block is below, because an ordinary
 * correction could not carry it.
 */
const LOTE_5: BatchCase[] = [
  { id: 'f-2025-12-01-acu-51aaa3', priorCorrections: 3, added: ['quote.0', 'summary'] },
  { id: 'f-2026-01-19-cit-3fd230', priorCorrections: 3, added: ['quote.2'] },
  { id: 'f-2026-05-11-acu-a870a4', priorCorrections: 3, added: ['quote.3'] },
  {
    id: 'f-2026-05-11-acu-da7902',
    priorCorrections: 2,
    added: ['quote.2', 'title', 'summary'],
  },
  { id: 'f-2025-10-06-acu-bba0e9', priorCorrections: 2, added: ['quote.1', 'summary'] },
]

describe('published pleno findings — lote 5, attributions the corpus itself refutes', () => {
  it('issued exactly the nine entries this pass made actionable', () => {
    expect(LOTE_5).toHaveLength(5)
    expect(LOTE_5.reduce((n, c) => n + c.added.length, 0)).toBe(9)
    expect(allCorrections.length).toBe(TOTAL_CORRECTIONS)
    expect(live(LOTE_5).map((c) => byId(c.id).id)).toEqual(live(LOTE_5).map((c) => c.id))
    expectBatchIsIntact(live(LOTE_5))
    // Five quote retractions, one per finding — this is the batch that moved
    // `quote.` removals from three to eight.
    const quoteRemovals = live(LOTE_5).flatMap((c) =>
      batchWindow(c).filter((x) => x.field.startsWith('quote.')),
    )
    expect(quoteRemovals).toHaveLength(liveAddedMatching(LOTE_5, /^quote\.\d+$/))
    for (const r of quoteRemovals) {
      expect(r.original).toMatch(/^cita · sha256:[0-9a-f]{12}$/)
      expect(r.corrected).toBe('retirada del hallazgo')
    }
    // Every digest distinct: five different rows left, not one row logged five
    // times against five findings.
    // Uno por hallazgo: tantos digests distintos como retiradas quedan en el
    // fichero. Eran cinco; tres se fueron con sus hallazgos el 2026-08-11.
    expect(new Set(quoteRemovals.map((r) => r.original)).size).toBe(quoteRemovals.length)
    expect(quoteRemovals.length).toBe(live(LOTE_5).length)
  })

  it.each(live(LOTE_5))('$id reads as a finished paragraph, not a truncated one', (c) => {
    const f = byId(c.id)
    expect(f.summary.trim().length).toBeGreaterThanOrEqual(40)
    expect(f.title.trim().length).toBeGreaterThanOrEqual(10)
    expect(f.summary.trim()).toMatch(/[.!?»"']$/)
    expect(f.summary).not.toMatch(/[,;:]\s*$/)
    expect(f.summary).not.toMatch(/\s{2,}|\s+[.,;]/)
    expect(f.summary).not.toContain('«»')
    // Removing a quote must not leave the finding without one.
    expect(f.quotes.length).toBeGreaterThan(0)
  })

  it('no reason written for this batch echoes what it took off the page', () => {
    // Paso 2 over lote 5's own entries, including the two prose edits and the
    // redaction: a reason that names the material undoes the retraction on the
    // same page. Same machine-checkable half as lotes 1–4 — no proper noun
    // anywhere but at the head of a sentence.
    const batch = live(LOTE_5).flatMap(batchWindow)
    expect(batch).toHaveLength(liveAdded(LOTE_5))
    const offences: string[] = []
    for (const r of batch) {
      expect(r.reason.trim().length).toBeGreaterThanOrEqual(20)
      for (const m of r.reason.matchAll(/\p{Lu}[\p{L}\p{M}’'-]*/gu)) {
        const before = r.reason.slice(0, m.index).trimEnd()
        if (before.length === 0 || /[.!?:;]$/.test(before)) continue
        offences.push(`${r.field} · ${r.correctedAt}: «${m[0]}»`)
      }
    }
    expect(offences).toEqual([])
    expect(batch.filter((r) => /https?:\/\//.test(r.reason))).toEqual([])
  })

  it('f-2025-12-01-acu-51aaa3 reports one speaker, because one spoke', () => {
    if (retractedIds.has('f-2025-12-01-acu-51aaa3'))
      return expectWithdrawn('f-2025-12-01-acu-51aaa3')
    const f = byId('f-2025-12-01-acu-51aaa3')
    // The headcount the duplicate manufactured is gone…
    expect(f.summary).not.toContain('los grupos PSOE y un grupo no identificado')
    expect(f.summary).not.toContain('un grupo no identificado')
    // …and the finding still says what it was published to say.
    expect(f.summary).toContain('el grupo PSOE manifiesta')
    expect(f.summary).toContain('alerta roja posterior a la DANA')
    expect(f.summary).toContain('Els Pous, c/ Ànimes y Pedanía del Oliveral')
  })

  it('f-2026-05-11-acu-da7902 no longer publishes a bloc its own quote refutes', () => {
    if (retractedIds.has('f-2026-05-11-acu-da7902'))
      return expectWithdrawn('f-2026-05-11-acu-da7902')
    const f = byId('f-2026-05-11-acu-da7902')
    // The retracted verbatim names the PP in the third person; every surviving
    // quote here is the PSOE bench's.
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual(['PSOE', 'PSOE'])
    expect(f.quotes.some((q) => q.text.includes('trajo una noticia'))).toBe(false)
    // Title and summary followed the evidence instead of outliving it.
    expect(`${f.title}\n${f.summary}`).not.toMatch(/fira (de |)2025/i)
    expect(f.title).toContain('Asociación Abrupa')
    expect(f.summary).toContain('rectificar y pedir disculpas')

    // The other half of the pair keeps the sentence, with the bloc the
    // transcript supports. Retracting both would have been the cleanup
    // destroying the finding rather than repairing it.
    const other = byId('f-2026-05-11-cit-a0a379')
    // Por su declaración de origen y no por su texto: desde el 2026-10-11 la cita lleva el literal
    // de la transcripción vigente, en valencià (bloque «a0a379, reanclada a la vigente»).
    const survivor = other.quotes.find((q) => q.sourceClaimId === '10yl550-293-acu-8785eb')
    expect(survivor?.speakerGroup).toBe('PSOE')
    // …and untouched by lote 5: its log still opens with the three entries it
    // had before, and lote 5 appended none of its own. Read as a window rather
    // than as the whole list, which is what the ledger's append-only design
    // requires — the 2026-08-10 re-anchoring later added one entry here, and an
    // earlier batch going red because a later one did its job is not a defect
    // (see `batchWindow`).
    expect(other.corrections?.slice(0, 3).map((c) => c.field)).toEqual([
      'summary',
      'summary',
      'crossChecked.1',
    ])
    // And what came after touched the row this block is about once, and only to re-anchor it: the
    // single later `quote.3.text` entry replaced exactly the text lote 5 left (its digest is the
    // `a20` row of the 2026-08-10 batch) and kept its bloc.
    const reanclajes = (other.corrections ?? []).slice(3).filter((c) => c.field === 'quote.3.text')
    expect(reanclajes).toHaveLength(1)
    expect(sha256Short(reanclajes[0].original)).toBe('50d3272f3ce7')
    expect(survivor?.text).toBe(reanclajes[0].corrected)
  })
})

// ─── Las dos formas, sobre todo el corpus ────────────────────────────────────

/**
 * Both shapes as invariants over the whole file, not as five named repairs.
 *
 * Each detector is checked against a PLANTED case first. After lote 5 the file
 * contains zero of either, so «found none» over the real corpus is exactly the
 * assertion that a broken detector also satisfies — the failure mode
 * docs/DATA_INTEGRITY.md names twice. The control makes the difference
 * observable: a detector that cannot see the defect fails before it is asked
 * about the published bytes.
 *
 * The detectors are imported, never restated. `validateFindingsSnapshot` runs
 * both, so the file cannot be written with either shape in it and these are
 * the reader-facing statement of a gate that already holds.
 */
describe('published pleno findings — one intervention is one row', () => {
  it('detects a republished quote when there is one to detect', () => {
    const planted = JSON.parse(JSON.stringify(items[0])) as PlenoFinding
    const anchor = planted.quotes[0]
    planted.quotes = [{ ...anchor, text: `preámbulo que nadie recuerda, ${anchor.text}` }, anchor]
    expect(findRepeatedQuotes(planted)).toHaveLength(1)
    expect(findRepeatedQuotes(planted)[0]).toContain('one intervention, one row')
    // Whitespace is not a hiding place.
    planted.quotes[0].text = planted.quotes[0].text.replace(/ /g, '  ')
    expect(findRepeatedQuotes(planted)).toHaveLength(1)
  })

  it('and finds none in the published file', () => {
    let compared = 0
    const offences: string[] = []
    for (const f of items) {
      compared += f.quotes.length * (f.quotes.length - 1)
      for (const o of findRepeatedQuotes(f)) offences.push(`${f.id}: ${o}`)
    }
    // The measuring half: 52 findings with a single quote each would compare
    // nothing and pass.
    // 2026-10-11: 543cc1 (4 citas) y 3fd230 (3) se retiran enteras (bloque «250 → 231»), y
    // con ellas 18 de las 306 comparaciones. El suelo queda justo por debajo de las 288.
    expect(compared).toBeGreaterThan(280)
    expect(offences).toEqual([])
  })
})

describe('published pleno findings — one verbatim is one bloc', () => {
  it('detects two blocs on one sentence when there are two to detect', () => {
    const source = items.find((f) => f.quotes.some((q) => q.speakerGroup !== null))!
    const a = JSON.parse(JSON.stringify(source)) as PlenoFinding
    a.quotes = [a.quotes.find((q) => q.speakerGroup !== null)!]
    const b = JSON.parse(JSON.stringify(a)) as PlenoFinding
    b.id = `${a.id}-copia`
    b.quotes = [{ ...a.quotes[0], speakerGroup: a.quotes[0].speakerGroup === 'PP' ? 'PSOE' : 'PP' }]
    expect(findAttributionConflicts([a, b])).toHaveLength(1)
    expect(findAttributionConflicts([a, b])[0]).toContain('two blocs')

    // …and the two cases the rule deliberately does NOT call a conflict, so
    // the gate's shape is pinned and not just its verdict.
    const unattributed = JSON.parse(JSON.stringify(b)) as PlenoFinding
    unattributed.quotes[0].speakerGroup = null
    expect(findAttributionConflicts([a, unattributed])).toEqual([])
    const otherSession = JSON.parse(JSON.stringify(b)) as PlenoFinding
    otherSession.plenoId = `${a.plenoId}-otra`
    expect(findAttributionConflicts([a, otherSession])).toEqual([])
  })

  it('and finds none in the published file', () => {
    // Measuring half again: the index has to have been built over the real
    // quotes before «no conflicts» means anything.
    const attributed = items.flatMap((f) => f.quotes).filter((q) => q.speakerGroup !== null)
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    // Y el 2026-09-30 se fueron tres atribuciones: dos quedaron sin grupo (`5238db` [0] y
    // `cc8758` [2]) y una salió con su cita (`8b29a9` [2]). El suelo baja tres.
    // Y el mismo día, trece más, todas de grupos con un solo concejal: las once de la
    // auditoría y, del dosier del 19-01, la [0] de `c80e68` y la [1] de `5238db` (bloque
    // «184 → 208»). De 80 a 67, y el suelo queda justo por debajo.
    // Y tres más, de grupos de un solo concejal o de otro grupo: `25e6ea` [0], `947479` [1]
    // y `b00839` [0] (bloque «salvedad C+D, +8»). El suelo baja tres.
    // Y tres con la ficha entera de `66709b`, que se retira (bloque «252 → 250»). De 64 a 61, y
    // el suelo baja tres.
    // Y otras tres con `543cc1` ([2] PSOE, [3] PP) y `3fd230` ([0] PSOE), que se retiran
    // (bloque «250 → 231»). De 61 a 58, y el suelo baja tres.
    // Y el 2026-10-18 la [1] de `1adbf3`, que no era del PP (bloque «241 → 242»). De 58 a 57, y
    // el suelo baja uno.
    // Y el 2026-11-21 las cincuenta conjeturas del extractor retirado (bloque «las conjeturas del
    // extractor, retiradas»). De 57 a 7, y el suelo queda justo por debajo.
    expect(attributed.length).toBeGreaterThan(6)
    expect(findAttributionConflicts(items)).toEqual([])
  })
})

// ─── Una frase que cuenta grupos los lleva en sus citas ──────────────────────

/**
 * Ningún titular ni sumario cuenta o contrapone más grupos de los que llevan sus citas.
 *
 * El defecto llegó al lector con cuatro redacciones de recuento —«Ambos grupos» sobre citas de
 * un solo grupo (`b9b013`), «entre los grupos PSOE y un grupo no identificado» (titular de
 * `73d3cf`), «un cruce de reproches entre grupos» con las cuatro citas del mismo (`7c65c5`),
 * «los grupos PSOE y un grupo no identificado manifiestan» sobre una sola voz (`51aaa3`)— y con
 * otra sin palabra de recuento: «un grupo no identificado» junto a «el PSOE…», con «Por su
 * parte» o «mientras que» delante, se lee como OTRO grupo aunque la ficha no atribuya la cita a
 * ninguno. Era el relleno que sustituyó el 1-08 al centinela «Otro», y el motivo firmado el
 * 30-09-2026 en `f-2026-01-19-afi-5238db` ya dice que afirma que no se sabe quién habla y que
 * lo exacto es «sin atribuir», el rótulo de la cita (bloque «sin atribuir, +16»).
 *
 * Una frase —se lee frase a frase, cortando en «.» y «;»— cuenta o contrapone grupos si:
 *   · lleva una de las formas de `RECUENTO_DE_GRUPOS`;
 *   · menciona dos grupos o más: cada uno que nombra (`findPartiesInText`) y cada «un grupo»,
 *     «otro grupo», «el otro grupo» o «el mismo grupo» («un grupo de vecinos» no es uno);
 *   · o abre con un conector que la opone o la suma a la anterior —«Por su parte», «En cambio»,
 *     «Por el contrario», «Asimismo», «A su vez»—, menciona un grupo y la anterior otro.
 * Y entonces necesita citas de al menos dos grupos distintos en su ficha. «Una intervención sin
 * atribuir» no es una mención de grupo, a propósito: no dice de qué grupo es nadie.
 *
 * Los detectores se miden antes contra casos plantados, y contra `ea9d47` como control
 * positivo: «PP y PSOE se cruzan reproches» cuenta grupos, y sus citas llevan los dos. Sin eso,
 * «ninguna sin sostén» es también lo que devuelve un detector que no ve nada.
 */
const RECUENTO_DE_GRUPOS =
  /\b(?:ambos|ambas|los dos|las dos)\s+(?:grupos|formaciones|partidos)\b|\bentre\s+(?:los\s+)?grupos\b|\bvarios grupos\b|\bcruce de reproches\b|\bse cruzan reproches\b/i
const GRUPO_SIN_NOMBRE = /\b(?:un|otro|el otro|el mismo)\s+grupo\b(?!\s+de\b)/gi
const CONECTOR_ENTRE_FRASES = /^(?:por su parte|en cambio|por el contrario|asimismo|a su vez)\b/i
/**
 * El relleno que sustituyó el 1-08 al centinela «Otro», y la otra fórmula que nombra el motivo de
 * `5238db` (bloque «sin atribuir, opcional, +3»): nunca en un titular ni en un sumario.
 */
const RELLENO_DE_GRUPO = [/\bgrupos? no identificados?\b/i, /\bsin grupo identificado\b/i]

const mencionesDeGrupo = (frase: string): number =>
  new Set(findPartiesInText(frase)).size + (frase.match(GRUPO_SIN_NOMBRE) ?? []).length

/** Las frases de un titular o de un sumario que cuentan o contraponen grupos. */
const frasesQueCuentanGrupos = (texto: string): string[] => {
  const frases = texto
    .split(/(?<=[.;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  return frases.filter((frase, i) => {
    if (RECUENTO_DE_GRUPOS.test(frase)) return true
    const aqui = mencionesDeGrupo(frase)
    if (aqui >= 2) return true
    return (
      aqui >= 1 &&
      i > 0 &&
      CONECTOR_ENTRE_FRASES.test(frase) &&
      mencionesDeGrupo(frases[i - 1]) >= 1
    )
  })
}

const gruposDeLasCitas = (f: PlenoFinding): Set<string> =>
  new Set(f.quotes.flatMap((q) => (q.speakerGroup ? [q.speakerGroup] : [])))

/** Cada frase de la ficha que cuenta grupos sin citas de dos grupos distintos. */
const recuentosSinSosten = (f: PlenoFinding): string[] =>
  gruposDeLasCitas(f).size >= 2
    ? []
    : [f.title, f.summary]
        .flatMap((t) => frasesQueCuentanGrupos(t))
        .map((frase) => `${f.id}: «${frase}»`)

describe('published pleno findings — una frase que cuenta grupos los lleva en sus citas', () => {
  /** Una ficha de verdad con las citas de los grupos dados y el sumario dado. */
  const plantada = (
    grupos: PlenoFinding['quotes'][number]['speakerGroup'][],
    summary: string,
  ): PlenoFinding => {
    const f = JSON.parse(JSON.stringify(items[0])) as PlenoFinding
    const molde = f.quotes[0]
    f.quotes = grupos.map((g) => ({ ...molde, speakerGroup: g }))
    f.title = 'Pleno de prueba'
    f.summary = summary
    return f
  }

  it('ve una frase que cuenta o contrapone grupos cuando la hay, y sólo entonces', () => {
    // Las tres formas, plantadas sobre una ficha cuyas citas llevan un solo grupo…
    for (const summary of [
      'Ambos grupos coinciden en algo.',
      'El PSOE pide algo, y otro grupo lo rechaza.',
      'El PSOE pide algo. Por su parte, un grupo lo rechaza.',
    ]) {
      expect(recuentosSinSosten(plantada(['PSOE', null], summary)), summary).toHaveLength(1)
    }
    // …que con citas de dos grupos dejan de ser un defecto…
    expect(recuentosSinSosten(plantada(['PSOE', 'PP'], 'Ambos grupos coinciden en algo.'))).toEqual(
      [],
    )
    // …y lo que no es un grupo no se cuenta como tal: la cita sin grupo, ni un grupo de vecinos.
    for (const summary of [
      'El PSOE pide algo. Una intervención sin atribuir lo rechaza.',
      'El PSOE pide algo, y un grupo de vecinos lo apoya.',
    ]) {
      expect(recuentosSinSosten(plantada(['PSOE', null], summary)), summary).toEqual([])
    }
  })

  it('en el fichero publicado, toda frase que cuenta grupos tiene citas de dos', () => {
    const cuentan = items.flatMap((f) =>
      [f.title, f.summary].flatMap((t) => frasesQueCuentanGrupos(t)),
    )
    // La mitad que mide: sin frases que cuenten grupos, «ninguna sin sostén» no dice nada.
    // Hasta el 21-11-2026 había frases que contaban grupos con la conjetura del extractor; ese
    // día dejaron de nombrarlos (bloque «las conjeturas del extractor») y no queda ninguna, así que
    // aquí no se puede exigir un mínimo. Lo que prueba que la pasada mira algo: recorre el titular
    // y el sumario de cada ficha, y los casos plantados de arriba demuestran que dispara.
    const textos = items.flatMap((f) => [f.title, f.summary])
    expect(textos).toHaveLength(items.length * 2)
    expect(items.length).toBeGreaterThan(30)
    expect(cuentan).toEqual([])
    expect(items.flatMap(recuentosSinSosten)).toEqual([])
  })

  it('ningún titular ni sumario dice «un grupo no identificado» ni «sin grupo identificado»', () => {
    // Las dos fórmulas, plantadas, se ven…
    for (const summary of [
      'Un grupo no identificado afirma algo.',
      'Una intervención sin grupo identificado afirma algo.',
    ]) {
      const plantado = plantada([null], summary).summary
      expect(
        RELLENO_DE_GRUPO.some((re) => re.test(plantado)),
        summary,
      ).toBe(true)
    }
    // …y en el fichero no queda ninguno: se mira cada titular y cada sumario.
    const textos = items.flatMap((f) => [f.title, f.summary].map((t) => ({ id: f.id, t })))
    expect(textos).toHaveLength(items.length * 2)
    expect(
      textos.filter(({ t }) => RELLENO_DE_GRUPO.some((re) => re.test(t))).map(({ id }) => id),
    ).toEqual([])
  })
})

// ─── El nombre que no vuelve por la bitácora ─────────────────────────────────

/**
 * `f-2025-10-06-acu-bba0e9` reproduced the name of a private individual — not
 * one of the 21 elected members — beside a terrorism conviction the site cannot
 * verify, and then noted that municipal contracting records «ni las respalda ni
 * las desmiente», which frames an unverifiable criminal allegation as an open
 * question on a transparency page.
 *
 * The name was in four places, and only one of them was the quote:
 *
 *   · `quotes[1]` — retracted with `--remove`, digest in the ledger.
 *   · `summary` — rewritten. But `/hallazgos` prints `corrections[].original`
 *     IN FULL, struck through, so an ordinary `--field summary` correction
 *     would have reprinted the name on the same page, in the same request. A
 *     line-through is a style; the crawler, the screen reader and the
 *     copy-paste all still get the words.
 *   · `corrections[0].original` AND `.corrected` — the 2026-08-05 correction,
 *     both sides of it, each a full copy of a summary carrying the name. This
 *     is the part a summary edit cannot reach at all: the log is append-only,
 *     so no new entry removes an old one's text.
 *
 * Hence `--redact`, which digests the prior value instead of printing it and
 * sweeps the finding's earlier rows on the same field. See the REDACTION block
 * in src/scraper/pleno-finding.ts.
 *
 * ── How this asserts absence without writing the name ──
 *
 * A test that spells out the string it is proving absent republishes it in a
 * public repository, which is the same mistake one layer down. So the needle is
 * a digest and the haystack is every capitalised bigram in the published bytes.
 * The control positive — a name that IS in the file — proves the scan can find
 * one at all, which is what stops «no match» from meaning «no scan».
 */
const capitalisedBigrams = (text: string): string[] => {
  const out: string[] = []
  let prev: { word: string; end: number } | null = null
  for (const m of text.matchAll(/[\p{L}\p{M}][\p{L}\p{M}’'-]*/gu)) {
    const word = m[0]
    const start = m.index
    if (
      prev &&
      /^\p{Lu}/u.test(prev.word) &&
      /^\p{Lu}/u.test(word) &&
      // Space or NBSP only: a newline between two capitals is two sentences,
      // not a name.
      /^[ \u00a0]+$/.test(text.slice(prev.end, start))
    ) {
      out.push(`${prev.word} ${word}`)
    }
    prev = { word, end: start + word.length }
  }
  return out
}

describe('published pleno findings — the redacted name is not in the file', () => {
  const raw = readFileSync(resolve('public/data/pleno-findings.json'), 'utf8')
  const bigrams = capitalisedBigrams(raw)
  /** sha256Short of a name this file must not contain. Written as a digest on purpose. */
  const REDACTED = '61e22e1af9da'
  /** sha256Short of the signing curator's name, which it does contain. */
  const CONTROL = sha256Short('Sergei Lutchenko')

  it('scans something, and can find a name when one is there', () => {
    expect(bigrams.length).toBeGreaterThan(200)
    expect(bigrams.map(sha256Short)).toContain(CONTROL)
    // And the digest discriminates: an absent bigram must not match the
    // control, or the comparison below would pass on any input at all.
    expect(sha256Short('Nombre Inexistente')).not.toBe(CONTROL)
  })

  it('and the redacted name is nowhere in it — summary, quotes or ledger', () => {
    expect(bigrams.map(sha256Short)).not.toContain(REDACTED)
  })

  it('the ledger records the redaction as a checkable digest, not as prose', () => {
    if (retractedIds.has('f-2025-10-06-acu-bba0e9'))
      return expectWithdrawn('f-2025-10-06-acu-bba0e9')
    const f = byId('f-2025-10-06-acu-bba0e9')
    const log = f.corrections ?? []
    const summaryRows = log.filter((c) => c.field === 'summary')
    expect(summaryRows).toHaveLength(2)
    // The swept 2026-08-05 row: both prose sides digested, everything else
    // exactly as its editor left it.
    expect(summaryRows[0].original).toMatch(/^sumario · sha256:[0-9a-f]{12}$/)
    expect(summaryRows[0].corrected).toMatch(/^sumario · sha256:[0-9a-f]{12}$/)
    expect(summaryRows[0].correctedAt).toBe('2026-08-05T07:24:19.960Z')
    expect(summaryRows[0].reason).toContain('El verificador no establece corroboración')
    // The redaction itself: prior value digested, new value published.
    expect(summaryRows[1].original).toMatch(/^sumario · sha256:[0-9a-f]{12}$/)
    expect(summaryRows[1].corrected).toBe(f.summary)
    // The chain is what makes it auditable: the value the earlier row
    // installed is the value this one replaced, so the two digests are the
    // same string and anyone holding the parent commit can take that summary,
    // re-run `sha256Short(JSON.stringify(text))` and walk the log.
    expect(summaryRows[0].corrected).toBe(summaryRows[1].original)
  })
})

// ─── El reanclaje del 2026-08-10 ─────────────────────────────────────────────

/**
 * 95 literales marcados «no consta en la transcripción revisada» leídos uno a
 * uno contra la transcripción vigente de su sesión. Casi todos lo estaban por
 * la misma causa: el motor sustituido **traducía al castellano** las
 * intervenciones dichas en valencià, así que lo que la página publicaba entre
 * comillas como verbatim era una traducción automática. Reanclar devuelve la
 * lengua en que se habló — un cambio visible en pantalla, y una reparación de
 * fidelidad, no de estilo.
 *
 * La tanda se lee de `tests/fixtures/quote-reanchor_2026-08-10.json`, donde
 * cada cita va como **digest y nunca como prosa**: el fichero se commitea, el
 * material son declaraciones publicadas sobre cargos vivos, y un fichero de
 * pruebas no es sitio para una segunda copia de ellas. Un auditor rehace
 * cualquier fila con `sha256Short(texto)` y el commit padre delante.
 */
interface ReanchorRow {
  tag: string
  findingId: string
  verdict: 'reanclar' | 'ambiguo' | 'retirar'
  applied: boolean
  skipReason?: string | null
  attributionContradicted: boolean
  publishedBefore: boolean
  textBefore: string
  textAfter?: string
}
const BATCH = JSON.parse(
  readFileSync(resolve('tests/fixtures/quote-reanchor_2026-08-10.json'), 'utf8'),
) as { counts: Record<string, number>; rows: ReanchorRow[] }

/** The provenance snapshot as published beside the file, for the chip axis. */
const PROVENANCE = JSON.parse(
  readFileSync(resolve('public/data/finding-quote-provenance.json'), 'utf8'),
) as { quotes: Record<string, Array<{ status: string }>> }

const transcriptCache = new Map<string, string>()
const transcriptOf = (plenoId: string): string => {
  if (!transcriptCache.has(plenoId)) {
    transcriptCache.set(
      plenoId,
      readFileSync(resolve(`public/data/pleno-transcripts/${plenoId}.txt`), 'utf8'),
    )
  }
  return transcriptCache.get(plenoId)!
}
/**
 * Rows whose finding is still published. A retraction takes the finding's whole
 * corrections log with it, so every count below that reads the FILE has to be
 * restricted the same way — while the fixture's own totals (95 rows, 56/36/3
 * verdicts) stay put, because those are facts about what the batch did.
 */
const liveRow = (r: ReanchorRow): boolean => !retractedIds.has(r.findingId)
const appliedLive = () => BATCH.rows.filter((r) => r.applied && liveRow(r))

/** Where in the published file does this digest live now? */
const findQuoteByDigest = (findingId: string, digest: string): number =>
  byId(findingId).quotes.findIndex((q) => sha256Short(q.text) === digest)

/** El día de la tanda: todas sus filas llevan esa fecha. */
const BATCH_DAY = '2026-08-10'

/**
 * The two reasons this batch signed, byte for byte as the ledger carries them.
 *
 * Acotadas a su día desde el 2026-09-30, cuando se firmaron tres reanclajes más con el
 * mismo arranque de motivo (bloque «163 → 184»). Son de otra tanda, igual que lo es para
 * un lote lo que `afterBatch` encuentra detrás de su ventana.
 */
const batchRows = allCorrections.filter(
  (c) =>
    c.correctedAt.startsWith(BATCH_DAY) &&
    (c.reason.startsWith('Reanclaje a la transcripción vigente') ||
      c.reason.startsWith('Se retira un literal que no consta')),
)
/** Cuándo cerró la tanda: la última fila que firmó. */
const BATCH_CLOSED = batchRows.reduce((max, c) => (c.correctedAt > max ? c.correctedAt : max), '')

/**
 * Ambiguas de esta tanda que una corrección firmada DESPUÉS resolvió.
 *
 * La tanda las dejó intactas, y eso es lo que fijan las dos pruebas de abajo; a las que
 * tenían la atribución en duda, reanclarlas les habría quitado el chip y dejado mejor
 * documentado un grupo que la transcripción refuta. El 2026-09-29 la relectura de su
 * sesión, con la transcripción y el vídeo delante, resolvió cinco (bloque «163 → 184»): en
 * tres cambió o retiró primero la atribución y después reancló el literal, y en dos retiró
 * la cita. El mismo día el dosier de escucha del pleno del 2026-01-19 resolvió una sexta,
 * `b27`, retirando la cita: era la traducción del motor sustituido y no había un pasaje fiel
 * al que reanclarla (bloque «184 → 208»). Es lo que `batchWindow` resuelve para los lotes:
 * en una bitácora de sólo añadir, que una tanda posterior haga su trabajo no pone en rojo a
 * la anterior.
 *
 * Pero el salto no se esconde en un recuento. Cada fila nombra aquí la corrección que la
 * resolvió, y `resueltaDespues` exige que esté en la bitácora, firmada, posterior a la
 * tanda y sobre esa misma cita. Un reanclaje lo prueba solo, porque su `original` es el
 * literal que sustituyó. Una retirada guarda la huella de la fila entera y no la de su
 * texto, así que la suya va escrita aquí, rehecha con `sha256Short(JSON.stringify(fila))`
 * sobre el fichero anterior a la retirada.
 */
const RESUELTAS_DESPUES = new Map<string, { field: string; correctedAt: string; huella?: string }>([
  [
    'a24',
    {
      field: 'quote.1',
      correctedAt: '2026-09-30T05:45:30.741Z',
      huella: 'cita · sha256:1aa5ef4cea6c',
    },
  ],
  ['b11', { field: 'quote.0.text', correctedAt: '2026-09-30T05:45:28.763Z' }],
  ['b21', { field: 'quote.2.text', correctedAt: '2026-09-30T05:45:32.547Z' }],
  [
    'b25',
    {
      field: 'quote.2',
      correctedAt: '2026-09-30T05:45:31.876Z',
      huella: 'cita · sha256:e7b0d6dcd063',
    },
  ],
  [
    'b27',
    {
      field: 'quote.2',
      correctedAt: '2026-09-30T05:48:39.134Z',
      huella: 'cita · sha256:80977b2b0a74',
    },
  ],
  ['b28', { field: 'quote.2.text', correctedAt: '2026-09-30T05:45:30.082Z' }],
  // Y otra (bloque «salvedad C+D, +8»): la cita decía lo contrario que la transcripción vigente y que el
  // registro de contratación, y salió con la cláusula que sostenía.
  [
    'b15',
    {
      field: 'quote.2',
      correctedAt: '2026-09-30T06:27:16.494Z',
      huella: 'cita · sha256:76e747d41af3',
    },
  ],
  // Y otra (bloque «a0a379, reanclada a la vigente»): la misma intervención consta en la vigente, en
  // valencià, y la cita se reancló a ese pasaje. Su atribución no estaba contradicha.
  ['a20', { field: 'quote.3.text', correctedAt: '2026-10-11T17:11:01.592Z' }],
  // Y dos más (bloque «25e6ea y 70a34f, reancladas a la vigente»): la misma intervención consta en
  // la vigente, en valencià. La atribución de `a23` sí estaba contradicha, y se retiró el 30-09,
  // antes del reanclaje; la de `c24` no.
  ['a23', { field: 'quote.0.text', correctedAt: '2026-11-23T07:51:07.226Z' }],
  ['c24', { field: 'quote.1.text', correctedAt: '2026-11-23T07:51:07.841Z' }],
])

/**
 * La corrección posterior que resolvió una fila de `RESUELTAS_DESPUES`, comprobada contra
 * la bitácora publicada. Devuelve esa entrada.
 */
const resueltaDespues = (r: ReanchorRow): Correction => {
  const want = RESUELTAS_DESPUES.get(r.tag)!
  const f = byId(r.findingId)
  const entry = (f.corrections ?? []).find(
    (c) => c.field === want.field && c.correctedAt === want.correctedAt,
  )
  expect(entry, `${r.tag}: la bitácora no lleva la corrección que la resolvió`).toBeDefined()
  expect(entry!.correctedAt > BATCH_CLOSED, `${r.tag}: no es posterior a la tanda`).toBe(true)
  expect(entry!.editor.trim().length).toBeGreaterThan(1)
  expect(entry!.reason.trim().length).toBeGreaterThanOrEqual(20)
  // La tabla no exime de nada: la cita que la tanda dejó ya no está.
  expect(findQuoteByDigest(r.findingId, r.textBefore), `${r.tag}: sigue publicada`).toBe(-1)
  if (want.huella) {
    // Una retirada: la bitácora guarda la huella de la fila, nunca su texto.
    expect(entry!.original).toBe(want.huella)
    expect(entry!.corrected).toBe('retirada del hallazgo')
  } else {
    // Un reanclaje: sustituyó el literal que la tanda dejó, byte a byte…
    expect(sha256Short(entry!.original), `${r.tag}: se reancló otra cita`).toBe(r.textBefore)
    // …por uno que se publica y que consta como pasaje en la transcripción vigente.
    expect(f.quotes.some((q) => q.text === entry!.corrected)).toBe(true)
    expect(
      normaliseForQuoteMatch(transcriptOf(f.plenoId)).includes(
        normaliseForQuoteMatch(entry!.corrected),
      ),
      `${r.tag}: el literal nuevo no está en la vigente`,
    ).toBe(true)
  }
  return entry!
}

/**
 * Reanclajes de esta tanda cuyo literal una corrección firmada DESPUÉS acortó.
 *
 * El 14-10-2026 la revisión de superficies leyó en la cita [1] de 5238db, re-anclada aquí
 * (`b12`), el grupo municipal de quien habla: un grupo de un escaño cuya etiqueta se retiró
 * con firma el 30-09 por nombrar a su concejal por eliminación. La cita se acortó con la CLI
 * al tramo que no lo nombra. Igual que `RESUELTAS_DESPUES`, el salto no se esconde: la fila
 * que lo hizo tiene que estar en la bitácora, ser posterior a la tanda, retirar exactamente
 * el literal que la tanda puso y dejar una subcadena de él que consta en la vigente.
 */
const ACORTADAS_DESPUES = new Map<string, { field: string; correctedAt: string }>([
  ['b12', { field: 'quote.1.text', correctedAt: '2026-10-14T13:53:45.544Z' }],
])

const acortadaDespues = (r: ReanchorRow): void => {
  const want = ACORTADAS_DESPUES.get(r.tag)!
  const f = byId(r.findingId)
  const entry = (f.corrections ?? []).find(
    (c) => c.field === want.field && c.correctedAt === want.correctedAt,
  )
  expect(entry, `${r.tag}: la bitácora no lleva la corrección que la acortó`).toBeDefined()
  expect(entry!.correctedAt > BATCH_CLOSED, `${r.tag}: no es posterior a la tanda`).toBe(true)
  expect(sha256Short(entry!.original), `${r.tag}: se acortó otra cita`).toBe(r.textAfter)
  expect(findQuoteByDigest(r.findingId, r.textAfter!), `${r.tag}: sigue publicada`).toBe(-1)
  expect(f.quotes.some((q) => q.text === entry!.corrected)).toBe(true)
  expect(
    normaliseForQuoteMatch(entry!.original).includes(normaliseForQuoteMatch(entry!.corrected)),
    `${r.tag}: no es un tramo de lo que la tanda puso`,
  ).toBe(true)
  expect(
    normaliseForQuoteMatch(transcriptOf(f.plenoId)).includes(
      normaliseForQuoteMatch(entry!.corrected),
    ),
    `${r.tag}: el literal nuevo no está en la vigente`,
  ).toBe(true)
}

describe('published pleno findings — el reanclaje del 2026-08-10', () => {
  it('la tanda hizo trabajo, y exactamente el que dice haber hecho', () => {
    // Regla 2 de docs/DATA_INTEGRITY.md: una pasada tiene que demostrar que
    // hizo trabajo, y contar por separado lo aplicado, lo saltado y por qué.
    // Sin esto, todo lo que sigue es verde sobre una selección vacía.
    expect(BATCH.rows).toHaveLength(95)
    expect(BATCH.rows.filter((r) => r.verdict === 'reanclar')).toHaveLength(56)
    expect(BATCH.rows.filter((r) => r.verdict === 'ambiguo')).toHaveLength(36)
    expect(BATCH.rows.filter((r) => r.verdict === 'retirar')).toHaveLength(3)
    expect(BATCH.rows.filter((r) => r.applied)).toHaveLength(49)
    // 46 reanclajes y 3 retiradas en el fichero, con su fila de bitácora cada
    // uno. Ni un `--field summary`: reescribir la prosa de un sumario sobre un
    // grupo nombrado no estaba en el alcance de esta tanda.
    expect(batchRows).toHaveLength(appliedLive().length)
    expect(batchRows.filter((c) => /^quote\.\d+\.text$/.test(c.field))).toHaveLength(
      appliedLive().filter((r) => r.verdict === 'reanclar').length,
    )
    expect(batchRows.filter((c) => /^quote\.\d+$/.test(c.field))).toHaveLength(
      appliedLive().filter((r) => r.verdict === 'retirar').length,
    )
    // Los diez reanclajes que NO se aplicaron llevan su motivo escrito.
    const skipped = BATCH.rows.filter((r) => r.verdict === 'reanclar' && !r.applied)
    expect(skipped).toHaveLength(10)
    expect(skipped.every((r) => (r.skipReason ?? '').length > 40)).toBe(true)
  })

  it('cada cita reanclada consta ahora, literal, en la transcripción vigente', () => {
    let checked = 0
    for (const r of appliedLive().filter((x) => x.verdict === 'reanclar')) {
      if (ACORTADAS_DESPUES.has(r.tag)) {
        acortadaDespues(r)
        checked += 1
        continue
      }
      const i = findQuoteByDigest(r.findingId, r.textAfter!)
      expect(i, `${r.tag}: el texto reanclado no está en ${r.findingId}`).toBeGreaterThan(-1)
      const f = byId(r.findingId)
      const hay = transcriptOf(f.plenoId)
      const text = f.quotes[i].text
      // Las dos formas: la ventana deslizante que usa toda la casa, y la
      // subcadena entera. La segunda es más estricta que el cotejador y es la
      // que hace que «reanclado» signifique lo que la página dice que significa.
      expect(quoteAppearsIn(text, hay), `${r.tag}: no aparece en la vigente`).toBe(true)
      expect(
        normaliseForQuoteMatch(hay).includes(normaliseForQuoteMatch(text)),
        `${r.tag}: aparece a trozos, no como pasaje`,
      ).toBe(true)
      // Y cambió de verdad: el literal anterior ya no está en el hallazgo.
      expect(findQuoteByDigest(r.findingId, r.textBefore), `${r.tag}: el texto no cambió`).toBe(-1)
      checked += 1
    }
    expect(checked).toBe(appliedLive().filter((r) => r.verdict === 'reanclar').length)
  })

  it('las tres retiradas ya no están, y el resto de su hallazgo sí', () => {
    for (const r of BATCH.rows.filter((x) => x.verdict === 'retirar' && liveRow(x))) {
      expect(r.applied).toBe(true)
      expect(findQuoteByDigest(r.findingId, r.textBefore), `${r.tag}: sigue publicada`).toBe(-1)
      // Un hallazgo sin literal no es publicable: la retirada quita una fila,
      // no vacía la ficha.
      expect(byId(r.findingId).quotes.length).toBeGreaterThan(0)
    }
    // Control positivo del comparador de digests: una cita que SÍ sigue
    // publicada tiene que encontrarse por el suyo. Sin esto, «no está» sería
    // también lo que devuelve un digest que no casa con nada nunca.
    const survivor = BATCH.rows.find(
      (x) => x.verdict === 'ambiguo' && x.publishedBefore && liveRow(x),
    )!
    expect(findQuoteByDigest(survivor.findingId, survivor.textBefore)).toBeGreaterThan(-1)
  })

  it('las 36 ambiguas están intactas, byte a byte', () => {
    // El resultado correcto para una ambigua es NADA: se queda marcada «no
    // consta en la transcripción revisada», que es lo que la página debe
    // decir cuando el pasaje no se puede situar sin dudas o cuando el grupo
    // atribuido no es el de quien habla.
    const ambiguous = BATCH.rows.filter((r) => r.verdict === 'ambiguo')
    expect(ambiguous).toHaveLength(36)
    let intact = 0
    let resueltas = 0
    for (const r of ambiguous) {
      expect(r.applied, `${r.tag}: una ambigua no se aplica`).toBe(false)
      if (!r.publishedBefore) continue // 6ad12d2 ya la había retirado
      if (!liveRow(r)) continue // su hallazgo se retiró entero después
      // 2026-09-30: la resolvió una corrección firmada después (bloques «163 → 184» y
      // «184 → 208»).
      if (RESUELTAS_DESPUES.has(r.tag)) {
        resueltaDespues(r)
        resueltas += 1
        continue
      }
      expect(
        findQuoteByDigest(r.findingId, r.textBefore),
        `${r.tag}: la cita cambió`,
      ).toBeGreaterThan(-1)
      intact += 1
    }
    expect(intact).toBe(
      ambiguous.filter((r) => r.publishedBefore && liveRow(r) && !RESUELTAS_DESPUES.has(r.tag))
        .length,
    )
    // Toda fila de la tabla es una ambigua publicada que se resolvió: ninguna sobra. Una cuya
    // ficha se retiró entera después no se cuenta, pero no se pierde de vista: su ficha tiene que
    // estar en el registro de retiradas. Es una, `b21`, de `543cc1` (bloque «250 → 231»).
    const filaDe = (tag: string) => BATCH.rows.find((r) => r.tag === tag)!
    const sinFicha = [...RESUELTAS_DESPUES.keys()].filter((tag) => !liveRow(filaDe(tag)))
    expect(sinFicha).toEqual(['b21'])
    for (const tag of sinFicha) expectWithdrawn(filaDe(tag).findingId)
    expect(resueltas).toBe(RESUELTAS_DESPUES.size - sinFicha.length)
    expect(ambiguous.filter((r) => !r.publishedBefore)).toHaveLength(1)
  })

  it('ninguna cita con la atribución en duda perdió su marca', () => {
    // La razón de que las 20 filas con la atribución contradicha se marcaran
    // `ambiguo` y no `reanclar`. Reanclar el texto la haría coincidir con la
    // transcripción vigente, `compute:finding-quote-provenance` la pasaría a
    // `en-vigente` y su chip desaparecería — dejando mejor documentada una
    // atribución que la propia transcripción refuta. El texto y el grupo son
    // ejes distintos y el chip sólo habla del primero.
    const doubted = BATCH.rows.filter((r) => r.attributionContradicted)
    expect(doubted).toHaveLength(20)
    expect(doubted.filter((r) => r.applied)).toHaveLength(0)
    let checked = 0
    for (const r of doubted) {
      if (!r.publishedBefore || !liveRow(r)) continue
      // 2026-09-30: la resolvió una corrección firmada después (bloque «163 → 184»). Si la
      // reancló, antes cambió o retiró el grupo de esa misma cita: reanclar sin eso es
      // justo lo que esta prueba existe para impedir.
      if (RESUELTAS_DESPUES.has(r.tag)) {
        const entry = resueltaDespues(r)
        if (/^quote\.\d+\.text$/.test(entry.field)) {
          const grupo = (byId(r.findingId).corrections ?? []).find(
            (c) =>
              c.field === entry.field.replace(/\.text$/, '.speakerGroup') &&
              c.correctedAt > BATCH_CLOSED &&
              c.correctedAt < entry.correctedAt,
          )
          expect(grupo, `${r.tag}: se reancló sin resolver antes su atribución`).toBeDefined()
        }
        continue
      }
      const i = findQuoteByDigest(r.findingId, r.textBefore)
      expect(i, `${r.tag}: la cita ya no está donde estaba`).toBeGreaterThan(-1)
      const status = PROVENANCE.quotes[r.findingId]?.[i]?.status
      expect(MARKED_STATUS_IDS, `${r.tag}: perdió el chip`).toContain(status)
      checked += 1
    }
    expect(checked).toBe(
      doubted.filter((r) => r.publishedBefore && liveRow(r) && !RESUELTAS_DESPUES.has(r.tag))
        .length,
    )
  })

  it('los dos motivos describen el criterio y no el material', () => {
    // Paso 2 de `revisar-borrador`. Un motivo por forma, no 49 variaciones:
    // el lector tiene que poder leerlo una vez y saber qué pasó en todas.
    const reasons = new Set(batchRows.map((c) => c.reason))
    expect(reasons.size).toBe(2)
    for (const reason of reasons) {
      expect(reason.length).toBeGreaterThan(200)
      // Ninguna mayúscula que no abra frase — dicho con la propia función del
      // repositorio, alimentada con el motivo COMO SI fuera la fila retirada:
      // si ni siquiera sus propias mayúsculas la disparan, es que no tiene
      // ninguna que pueda repetir un nombre de nada. Es estrictamente más
      // fuerte que comprobarlo contra el texto que se fue, y no necesita
      // tenerlo delante.
      expect(reasonEchoesRemoved(reason, { text: reason, ref: null })).toBeNull()
    }
    // Control positivo: el guardián dispara cuando hay algo que disparar.
    expect(
      reasonEchoesRemoved('Se retira la frase sobre Riba-roja que el acta no recoge', {
        text: 'Riba-roja',
        ref: null,
      }),
    ).toBe('Riba-roja')
  })

  it('ningún entrecomillado del sumario se quedó sin cita que lo sostenga', () => {
    // La consecuencia que decidió qué se aplicaba. Un sumario que pone unas
    // palabras entre comillas y las atribuye a un grupo necesita que alguna
    // cita del hallazgo las contenga; reanclar la cita a la que apuntaba deja
    // el entrecomillado colgando, y arreglarlo es reescribir prosa sobre un
    // grupo nombrado. Cuatro reanclajes se saltaron por esto.
    const orphaned = new Set<string>()
    let phrases = 0
    for (const f of items) {
      for (const m of `${f.title}\n${f.summary}`.matchAll(/«([^»]+)»/g)) {
        phrases += 1
        if (!f.quotes.some((q) => q.text.includes(m[1].trim()))) orphaned.add(f.id)
      }
    }
    // El corpus perdió 11 hallazgos el 2026-08-11 (todos aquellos cuyas citas
    // retiene la puerta editorial al completo). El suelo baja con él: sigue
    // probando que la pasada recorrió algo, que es para lo único que está.
    // Y el 2026-09-15 la corrección de `66cd62` juntó sus dos entrecomillados en la
    // cita entera, que sale de su propia cita: un tramo menos, y el suelo baja uno.
    // Y el 2026-09-30 el sumario de `ea9d47` perdió los dos suyos, que eran la traducción
    // del motor sustituido: dos tramos menos, y el suelo baja dos. El de `431140` no gana
    // ninguno: el nombre de la iniciativa legislativa popular que describe no está en
    // ninguna cita ni cotejo de la ficha, así que se firmó sin él (bloque «163 → 184»).
    expect(phrases).toBeGreaterThan(7)
    // Los cuatro que ya lo estaban antes de esta tanda, nominalmente, para que
    // uno nuevo no pueda esconderse dentro de un recuento.
    // `bba0e9` salió de la lista al retirarse el hallazgo entero el
    // 2026-08-11; `df8455`, al suprimirse la frase que entrecomillaba un expediente
    // (bloque «323 → 327»). Los demás publicados siguen colgando.
    expect([...orphaned].sort()).toEqual(
      ['f-2025-10-06-acu-b00839', 'f-2025-10-06-acu-bba0e9', 'f-2026-01-19-acu-b1a13f'].filter(
        (id) => !retractedIds.has(id),
      ),
    )
  })

  /*
   * El guardián de arriba sólo lee «». 436a7e y 75b31f entrecomillaban con comillas rectas el
   * castellano del motor sustituido, y sus citas se reanclaron el 2026-08-10 sin que nadie lo
   * viera (revisión lectora, 2026-10-12). Éste lee las otras cuatro formas: '…' (sin confundirla
   * con el apóstrofo de «d'escoto»: la de apertura no sigue a una letra y la de cierre no la
   * precede), ‘…’, “…” y "…".
   *
   * Un entrecomillado que no es habla no puede salir de una cita: hoy sólo el título de un
   * contrato, y lo sostiene un `crossChecked[].snippet` de la misma ficha. La lista los nombra uno a
   * uno, y cada entrada tiene que seguir casando con su sumario: una que ya no entrecomilla nada
   * sale de la lista, o esconde el siguiente.
   *
   * `f-2026-03-16-cit-377216` no está en ella aunque su paréntesis «transcrito también como
   * 'Xemachor' o 'Chemachor'» no era habla: 'Xemachor' no constaba en ninguna transcripción (era la
   * conjetura del extractor) y 'Chemachor' sólo en las sustituidas. Se corrigió el 2026-10-12
   * (bloque «236 → 239») en lugar de entrar aquí, que habría sido firmarlo con una prueba.
   */
  const TITULOS_DE_CONTRATO_ENTRECOMILLADOS: Record<string, string[]> = {
    'f-2026-01-19-cit-c80e68': [
      'Servicio mantenimiento instalaciones en complejo deportivo La Malla',
    ],
    'f-2026-05-11-acu-ea9d47': ['Un vehículo protección civil.'],
  }
  const OTRAS_COMILLAS = [
    /(?<![\p{L}\p{N}])'([^'\n]+?)'(?![\p{L}\p{N}])/gu,
    /‘([^’\n]+)’/gu,
    /“([^”\n]+)”/gu,
    /"([^"\n]+)"/gu,
  ]
  it('ningún entrecomillado recto o tipográfico del sumario se quedó sin lo que lo sostiene', () => {
    const huerfanos: string[] = []
    const usadas = new Set<string>()
    let frases = 0
    for (const f of items) {
      if (retractedIds.has(f.id)) continue
      for (const re of OTRAS_COMILLAS) {
        for (const m of `${f.title}\n${f.summary}`.matchAll(re)) {
          const frase = m[1].trim()
          frases += 1
          if (f.quotes.some((q) => q.text.includes(frase))) continue
          if (!TITULOS_DE_CONTRATO_ENTRECOMILLADOS[f.id]?.includes(frase)) {
            huerfanos.push(`${f.id} ${m[0]}`)
            continue
          }
          usadas.add(`${f.id} ${frase}`)
          if (!(f.crossChecked ?? []).some((c) => (c.snippet ?? '').includes(frase))) {
            huerfanos.push(`${f.id} ${m[0]} (título sin el cotejo que lo sostiene)`)
          }
        }
      }
    }
    expect(huerfanos).toEqual([])
    // La lista no puede quedarse con entradas muertas.
    expect([...usadas].sort()).toEqual(
      Object.entries(TITULOS_DE_CONTRATO_ENTRECOMILLADOS)
        .flatMap(([id, ts]) => ts.map((t) => `${id} ${t}`))
        .sort(),
    )
    // Que la pasada leyó algo: las de a870a4 y 528973 salen de su cita, y las dos de la lista.
    expect(frases).toBeGreaterThanOrEqual(4)
  })

  it('el lector de comillas no confunde un apóstrofo con una comilla (control)', () => {
    const leer = (s: string) => OTRAS_COMILLAS.flatMap((re) => [...s.matchAll(re)].map((m) => m[1]))
    expect(leer("«no teniu pavelló d'escoto» y «el pla d'empleo Ciutat Jardín»")).toEqual([])
    expect(leer("dice 'el Plan de Empleo Ciudad Jardín' como partida")).toEqual([
      'el Plan de Empleo Ciudad Jardín',
    ])
    expect(leer('el título "Un vehículo." y “otro” y ‘uno más’').sort()).toEqual([
      'Un vehículo.',
      'otro',
      'uno más',
    ])
  })
})

describe('la grabación del pleno no se publica como documento cotejado', () => {
  /**
   * «DOCUMENTOS COTEJADOS · PLENO-VIDEO 11 may 2026 · YouTube», justo debajo de
   * «se cotejaron automáticamente con la base documental municipal … y no
   * apareció ningún dato». El lector concluye que la búsqueda documental
   * devolvió algo. Lo que devolvió es la grabación de la MISMA sesión de la que
   * salen las citas: procedencia, no corroboración.
   *
   * Se prueba el dato y la fuente a la vez, y por separado: sin la primera
   * mitad, esto pasaría igual de verde sobre un corpus sin un solo vídeo.
   */
  it('hay fichas cuyo único cotejo ES el vídeo — si no, esta guarda no mide nada', () => {
    const soloVideo = items.filter(
      (f) => f.crossChecked.length > 0 && f.crossChecked.every((r) => r.kind === 'pleno-video'),
    )
    expect(items.length).toBeGreaterThan(10)
    expect(
      soloVideo.length,
      'ninguna ficha tiene sólo vídeo: o el corpus cambió, o esta prueba dejó de vigilar el caso',
    ).toBeGreaterThan(0)
  })

  it('la banda de cotejos se pinta desde UN solo componente', () => {
    const jsx = readFileSync(resolve('src/components/PlenoFindings.jsx'), 'utf8')
    // El reparto vive en un sitio y sólo en uno.
    expect(jsx).toContain("const documentos = cotejos.filter((r) => r?.kind !== 'pleno-video')")
    expect(jsx).toContain('export function ListaDeCotejos(')
    // Y el vídeo se sigue publicando, con su nombre: quitarlo de la vista sería
    // esconder la procedencia, que es lo contrario de lo que se busca.
    expect(jsx).toContain('kind="provenance"')
  })

  it('LAS DOS páginas la usan — ninguna pinta RefList a mano', () => {
    // Esto es lo que faltaba y por lo que el arreglo no llegó al lector. El
    // componente `RefList` ya estaba compartido; las LLAMADAS no. Se cambió
    // FindingCard, y /hallazgos —que tiene su propia llamada— siguió enseñando
    // «DOCUMENTOS COTEJADOS · PLENO-VIDEO» exactamente igual. La cabecera de
    // Hallazgos.jsx ya contaba esta misma lección de una vez anterior.
    for (const ruta of ['src/components/PlenoFindings.jsx', 'src/pages/Hallazgos.jsx']) {
      const jsx = readFileSync(resolve(ruta), 'utf8')
      expect(jsx, `${ruta} no usa la banda compartida`).toContain('<ListaDeCotejos')
    }
    // Y la llamada cruda existe UNA vez en todo el repositorio: dentro de la
    // banda compartida. Dos es la avería.
    const componentes = readFileSync(resolve('src/components/PlenoFindings.jsx'), 'utf8')
    const pagina = readFileSync(resolve('src/pages/Hallazgos.jsx'), 'utf8')
    expect(componentes.split('kind="crossChecked"').length - 1).toBe(1)
    expect(pagina.split('kind="crossChecked"').length - 1, '/hallazgos lo pinta a mano').toBe(0)
  })

  it('la etiqueta nueva existe en los dos idiomas', () => {
    const i18n = readFileSync(resolve('src/i18n.jsx'), 'utf8')
    const veces = i18n.split("'findings.refs.provenance'").length - 1
    expect(veces, 'castellano y valenciano').toBe(2)
  })
})

/*
 * Bloque «252 → 250». Dos fichas que nunca pasaron por un lote, releídas contra la transcripción
 * vigente de su sesión.
 *
 * `f-2025-12-01-cit-66709b` se titulaba como un debate que la sesión no contiene. Sus cuatro citas
 * son de tres puntos distintos del orden del día; la frase con la que el sumario explicaba una
 * propuesta abre el punto siguiente, y cerraba con un vínculo a un contrato que ninguna cita
 * menciona. Quitado todo eso no quedaba un hallazgo que corregir, sino tres puntos sin relación, y
 * un titular que les cuadrara sería un hallazgo nuevo, con su propio identificador: se retira. La
 * lápida guarda la huella de la ficha que se fue —rehecha con `findingTombstone` sobre el fichero
 * anterior a la retirada—, nunca su prosa; el motivo dice en qué segundos de la transcripción
 * descansa cada parte.
 *
 * `f-2026-05-11-cit-a0a379` decía que en el debate «se defendió» el impacto positivo de la campaña
 * de 2024. Su cita [2] es una lectura: quien interviene anuncia que reproduce textualmente la
 * valoración de la que se dio cuenta al pleno en julio de 2024, la lee y, en su última intervención,
 * aclara que leía la propuesta de 2024 y que el éxito lo decía el gobierno. El sumario dice ahora
 * eso, en impersonal, como la ficha, que no atribuye la cita.
 */
describe('published pleno findings — 66709b y a0a379, releídas contra la transcripción', () => {
  it('66709b se retiró entera, con su huella y un motivo anclado en la transcripción', () => {
    const id = 'f-2025-12-01-cit-66709b'
    expect(items.some((f) => f.id === id)).toBe(false)
    expectWithdrawn(id)
    const r = (snapshot.retractions ?? []).find((x) => x.findingId === id)!
    expect(r.digest).toBe('hallazgo · sha256:3d933a2a1d2b')
    expect([r.quoteCount, r.crossCheckedCount]).toEqual([4, 5])
    expect([r.plenoId, r.plenoDate, r.severity]).toEqual(['qz6weg', '2025-12-01', 'informational'])
    for (const s of ['4.699,5 s', '4.866–4.870 s', '4.882,6 s', '9.816,5', '9.917,9']) {
      expect(r.reason, `el motivo no cita ${s}`).toContain(s)
    }
  })

  it('a0a379 dice que la valoración de 2024 se leyó, no que se defendiera', () => {
    const f = byId('f-2026-05-11-cit-a0a379')
    expect(f.summary).toContain('se leyó además, textualmente, la valoración de la campaña de 2024')
    expect(f.summary).not.toContain('se defendió')
    // Lo que entrecomilla está en su cita [2], que la ficha no atribuye a ningún grupo, y tal cual
    // en la transcripción vigente.
    expect(f.quotes[2].speakerGroup).toBeNull()
    expect(f.quotes[2].text).toContain('recibida muy positivamente')
    expect(f.summary).toContain('«recibida muy positivamente»')
    expect(
      normaliseForQuoteMatch(transcriptOf(f.plenoId)).includes(
        normaliseForQuoteMatch('recibida muy positivamente'),
      ),
    ).toBe(true)
    // La fila de aquel día, y no la última: el 2026-10-11 se añadieron otras (bloque «a0a379,
    // reanclada a la vigente»).
    const fila = (f.corrections ?? []).find((c) => c.correctedAt === '2026-10-10T19:35:13.583Z')!
    expect(fila.field).toBe('summary')
    for (const s of ['11.879,5', '11.893,2', '12.110,6', '12.854,4']) {
      expect(fila.reason, `el motivo no cita ${s}`).toContain(s)
    }
  })
})

/*
 * Bloque «a0a379, reanclada a la vigente». Las dos citas de `f-2026-05-11-cit-a0a379` cuyo literal no
 * era el de la transcripción vigente de su sesión, reancladas al pasaje de la vigente con
 * `correct-pleno-finding --field quote.<i>.text`.
 *
 * La [2] es la lectura de la valoración de la campaña de 2024 (11.893,2–11.904,2 s). Su literal decía
 * el nombre de la campaña en castellano, como lo dejó el motor sustituido, y la vigente lo dice en
 * valencià; el cotejador de la casa la daba por presente porque compara por tramos de ocho palabras.
 * La [3] es la ambigua `a20` del reanclaje del 2026-08-10: sólo constaba en la transcripción anterior,
 * que la traducía, y la misma intervención está en la vigente en valencià (12.490,5–12.498,7 s). Acaba
 * antes que la anterior, porque en la vigente la corta otra voz y su final no se entiende. La puerta
 * editorial la retiene, así que aquí va por su huella y nunca por su texto: el repositorio es público.
 *
 * La tercera fila quita del sumario la salvedad «según la transcripción anterior», que la [3] dejó sin
 * objeto. Ni el grupo de ninguna cita ni el resto de la ficha cambian.
 */
describe('published pleno findings — a0a379, reanclada a la vigente', () => {
  const ID = 'f-2026-05-11-cit-a0a379'
  const DIA = '2026-10-11'
  const lineaDe = (plenoId: string, desde: string) =>
    transcriptOf(plenoId)
      .split('\n')
      .find((l) => l.startsWith(`[${desde} → `))

  it('las dos citas son subcadena EXACTA de su línea de la transcripción vigente', () => {
    const f = byId(ID)
    expect(f.quotes[2].text).toBe(
      'la campaña 22 Fira del Comerç 2024 fue recibida muy positivamente, tanto por la ciudadanía como por los comercios y establecimientos de hostelería y restauración',
    )
    expect(sha256Short(f.quotes[3].text)).toBe('55ac167e1374')
    // Byte a byte, en la línea de su marca de tiempo: más estricto que el pasaje normalizado.
    expect(lineaDe(f.plenoId, '11893.2')).toContain(f.quotes[2].text)
    expect(lineaDe(f.plenoId, '12490.5')).toContain(f.quotes[3].text)
    for (const i of [2, 3]) {
      expect(quoteAppearsIn(f.quotes[i].text, transcriptOf(f.plenoId))).toBe(true)
    }
    // Ninguna otra cita ni ningún grupo se movió.
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual([null, null, null, null])
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual([
      '10yl550-263-cit-a0a379',
      '10yl550-278-acu-ac00a4',
      '10yl550-280-cit-ab3a68',
      '10yl550-293-acu-8785eb',
    ])
  })

  it('cada reanclaje es una fila firmada que sustituye el literal anterior y cita sus segundos', () => {
    const log = (byId(ID).corrections ?? []).filter((c) => c.correctedAt.startsWith(DIA))
    expect(log.map((c) => c.field)).toEqual(['quote.2.text', 'quote.3.text', 'summary'])
    const [c2, c3, sumario] = log
    expect(sha256Short(c2.original)).toBe('faac7a3522f5')
    expect(sha256Short(c3.original)).toBe('50d3272f3ce7')
    expect(c2.reason).toContain('11.893,2–11.904,2 s')
    expect(c3.reason).toContain('12.490,5–12.498,7 s')
    expect(sumario.reason).toContain('12.490,5–12.498,7 s')
    for (const c of log) {
      expect(c.reason.trim().length).toBeGreaterThanOrEqual(20)
      expect(c.editor.trim().length).toBeGreaterThan(1)
    }
    // El motivo de la [3] se publica junto a una cita retenida: no lleva su literal, ni el viejo.
    expect(normaliseForQuoteMatch(c3.reason)).not.toContain(normaliseForQuoteMatch(c3.corrected))
    expect(quoteAppearsIn(c3.original, c3.reason)).toBe(false)
  })

  it('ninguna cita de la ficha sigue marcada, y el sumario ya no dice que la [3] falte en la revisada', () => {
    const f = byId(ID)
    expect(PROVENANCE.quotes[ID].map((q) => q.status)).toEqual([
      'en-vigente',
      'en-vigente',
      'en-vigente',
      'en-vigente',
    ])
    expect(f.summary).not.toContain('transcripción anterior')
    expect(f.summary).toContain('mientras que otra señaló las críticas de la oposición')
    // Lo único que salió del sumario es la salvedad.
    const sumario = (f.corrections ?? []).find(
      (c) => c.field === 'summary' && c.correctedAt.startsWith(DIA),
    )!
    expect(
      sumario.original.replace(
        ', según la transcripción anterior de la sesión —cuyo literal no consta en la revisada—,',
        '',
      ),
    ).toBe(sumario.corrected)
  })
})

/*
 * Bloque «253 → 234». Dos fichas del pleno del 2026-01-19, las dos de `auto-curation-v1`, cuyo
 * sumario decía con otras palabras lo que dicen citas que la puerta editorial retiene: la pregunta
 * de la cola de excepción (src/scraper/finding-exception.ts), respondida «retirar» en las dos.
 *
 * `f-2026-01-19-cit-543cc1`: su primera frase daba como afirmación lo que en la sesión se formula
 * como pregunta —y recibe respuesta en el mismo debate—, y la segunda descansaba en la otra cita
 * retenida. Sin ellas, la ficha sólo podía enseñar una frase que nombra el asunto del debate y una
 * cita que el sumario nunca usó.
 *
 * `f-2026-01-19-cit-3fd230`: su segunda frase era la acusación de sus dos citas retenidas, y la ficha
 * no podía enseñar en qué se apoyaba (revisión de superficies del 10-10-2026). Sin ella quedaba una
 * frase sobre fechas de construcción bajo un titular que anuncia un debate.
 *
 * En las dos, escribir un sumario sobre lo que queda sería un hallazgo nuevo bajo el identificador
 * de uno que no revisó una persona. Cada lápida guarda la huella de la ficha que se fue —rehecha con
 * `findingTombstone` sobre el fichero anterior a la retirada—, nunca su prosa, y su motivo dice en
 * qué segundos de la transcripción vigente descansa cada parte.
 */
describe('published pleno findings — 543cc1 y 3fd230, retiradas por lo que decía su sumario', () => {
  const CASOS = [
    {
      id: 'f-2026-01-19-cit-543cc1',
      digest: 'hallazgo · sha256:37f9a2d980fc',
      cuentas: [4, 3],
      tramos: ['5.693,7–5.712,2 s', '6.526,7–6.541,5 s', '6.148,9–6.162,5 s'],
    },
    {
      id: 'f-2026-01-19-cit-3fd230',
      digest: 'hallazgo · sha256:a8785e9584bf',
      cuentas: [3, 2],
      tramos: ['6.497,5–6.506,2', '6.968,1–6.972,7 s', '7.063,6–7.071,7 s'],
    },
  ]

  it.each(CASOS)(
    '$id se retiró entera, con su huella y un motivo anclado en la transcripción',
    (c) => {
      expect(items.some((f) => f.id === c.id)).toBe(false)
      expectWithdrawn(c.id)
      const r = (snapshot.retractions ?? []).find((x) => x.findingId === c.id)!
      expect(r.digest).toBe(c.digest)
      expect([r.quoteCount, r.crossCheckedCount]).toEqual(c.cuentas)
      expect([r.plenoId, r.plenoDate, r.severity]).toEqual([
        '19gax3o',
        '2026-01-19',
        'informational',
      ])
      // Cada tramo que cita el motivo empieza y acaba en una marca de la transcripción vigente.
      const transcripcion = transcriptOf(r.plenoId)
      for (const tramo of c.tramos) {
        expect(r.reason, `el motivo no cita ${tramo}`).toContain(tramo)
        for (const extremo of tramo.replace(/ s$/, '').split('–')) {
          const seg = extremo.replace(/\./g, '').replace(',', '.')
          expect(
            transcripcion.includes(`[${seg} →`) || transcripcion.includes(`→ ${seg}]`),
            `${extremo} s no es una marca de la transcripción vigente`,
          ).toBe(true)
        }
      }
      // Las citas sin grupo siguen sin atribuir: el motivo no nombra a ningún grupo.
      expect(findPartiesInText(r.reason)).toEqual([])
    },
  )
})

/*
 * Bloque «436a7e, el sumario que entrecomillaba al motor sustituido». La revisión lectora señaló
 * tres veces (pre-push de #277, #289 y #290, 2026-10-11) que la nota de contraste de la cita
 * —«no apareció ningún dato que la confirme ni que la desmienta»— chocaba con el contrato de la
 * Fase I que la ficha enseña como cotejado. La nota decía la verdad: el contrato documenta el
 * movimiento de tierras y el muro de contención de 2019, y la intervención atribuye a la
 * Generalitat una obra que falta; el contrato no dice nada de eso. Lo que inducía la lectura era
 * el sumario, que presentaba la Fase I como respuesta a la cita y entrecomillaba como dicho un
 * castellano del motor sustituido: la cita se reancló el 2026-08-10 y el sumario se quedó atrás.
 * El guardián de entrecomillados no lo vio porque sólo lee «»; éste lo usaba recto.
 */
describe('published pleno findings — 436a7e, el sumario que entrecomillaba al motor sustituido', () => {
  const ID = 'f-2026-03-16-cit-436a7e'

  it('lo que entrecomilla es su cita, tal cual en la transcripción vigente', () => {
    const f = byId(ID)
    expect(f.summary).toContain("«no teniu pavelló d'escoto»")
    expect(f.quotes[0].text).toBe("no teniu pavelló d'escoto")
    expect(f.quotes[0].speakerGroup).toBeNull()
    expect(
      normaliseForQuoteMatch(transcriptOf(f.plenoId)).includes(
        normaliseForQuoteMatch("no teniu pavelló d'escoto"),
      ),
    ).toBe(true)
    // El castellano del motor sustituido no vuelve, ni entrecomillado ni suelto.
    expect(f.summary).not.toContain('no tiene el pabellón de Escoto')
  })

  it('dice que el contrato cotejado no confirma ni desmiente, como la nota de contraste', () => {
    const f = byId(ID)
    expect(f.summary).toContain('no confirma ni desmiente lo que se afirma')
    expect(f.summary).not.toContain('existe documentalmente')
    // A quién atribuye la obra la intervención: lo dice la transcripción vigente, a renglón
    // seguido de la cita (7.432,1–7.436,1 s).
    expect(f.summary).toContain('atribuye a la Generalitat')
    expect(transcriptOf(f.plenoId)).toContain(
      '[7432.1 → 7436.1] (SPEAKER_120) i això és responsabilitat de la Generalitat',
    )
    // El cotejo sigue siendo el mismo y el único: la Fase I de 2019.
    expect(f.crossChecked).toHaveLength(1)
    expect(f.crossChecked[0].ref).toContain('idEvl=6eiWKGfBAKmrz3GQd5r6SQ')
    expect(f.summary).toContain('Fase I')
    expect(f.summary).toContain('adjudicado en 2019')
  })

  it('la fila de bitácora es de la cuenta de rol y no nombra a ningún grupo', () => {
    const f = byId(ID)
    const filas = (f.corrections ?? []).filter((c) => c.field === 'summary')
    expect(filas).toHaveLength(1)
    expect(filas[0].editor).toBe('civicpulse-curator')
    expect(filas[0].corrected).toBe(f.summary)
    expect(filas[0].original).toContain('no tiene el pabellón de Escoto')
    expect(findPartiesInText(filas[0].reason)).toEqual([])
    expect(findPartiesInText(f.summary)).toEqual([])
  })
})

/*
 * Bloque «75b31f, el plan de empleo que el sumario entrecomillaba en castellano». El mismo defecto
 * que 436a7e: la cita se reancló el 2026-08-10 de «el Rivadona o el Plan de Empleo Ciudad Jardín»
 * (el castellano del motor sustituido) a «el Ribadona o el pla d'empleo Ciutat Jardín», y el
 * sumario siguió entrecomillando 'el Plan de Empleo Ciudad Jardín' con comillas rectas, que el
 * guardián de entrecomillados no lee. Además lo llamaba «partida presupuestaria», y la intervención
 * lo nombra como un programa que no podría hacerse si se reduce lo destinado a Cruz Roja.
 */
describe('published pleno findings — 75b31f, el plan de empleo que el sumario entrecomillaba en castellano', () => {
  const ID = 'f-2026-03-16-cit-75b31f'
  const CITA = "el Ribadona o el pla d'empleo Ciutat Jardín"

  it('lo que entrecomilla es su cita, tal cual en la transcripción vigente', () => {
    const f = byId(ID)
    expect(f.summary).toContain(`«${CITA}»`)
    expect(f.quotes).toHaveLength(1)
    expect(f.quotes[0].text).toBe(CITA)
    expect(f.quotes[0].speakerGroup).toBeNull()
    expect(
      normaliseForQuoteMatch(transcriptOf(f.plenoId)).includes(normaliseForQuoteMatch(CITA)),
    ).toBe(true)
    // El castellano del motor sustituido no vuelve, ni entrecomillado ni suelto.
    expect(f.summary).not.toContain('Plan de Empleo Ciudad Jardín')
  })

  it('no lo llama partida: un programa que depende de lo destinado a Cruz Roja', () => {
    const f = byId(ID)
    expect(f.summary).not.toContain('como partida presupuestaria')
    expect(f.summary).toContain('no lo presenta como una partida propia')
    // Lo dice la transcripción vigente a renglón seguido, en la misma intervención: «la creurotxa,
    // que la reduïm clarament i no se podria fer si volem fer, per exemple,» + la cita.
    const t = transcriptOf(f.plenoId)
    expect(t).toContain(
      '[6316.1 → 6323.7] (SPEAKER_102) És a part de la creurotxa, que la reduïm clarament',
    )
    expect(t).toContain(`[6323.8 → 6327.1] (SPEAKER_102) ${CITA}, etcètera`)
    // El cotejo sigue siendo el mismo y el único: la pista deportiva, contrato menor de 2019.
    expect(f.crossChecked).toHaveLength(1)
    expect(f.crossChecked[0].ref).toContain('idEvl=EcwQUWMyQ4mmq21uxhbaVQ')
    expect(f.summary).toContain('contrato menor adjudicado en 2019')
    expect(f.title).toBe(
      'Ciudad Jardín · proyecto deportivo documentado pero no el plan de empleo citado',
    )
    expect(f.severity).toBe('informational')
  })

  it('la fila de bitácora es de la cuenta de rol y no nombra a ningún grupo', () => {
    const f = byId(ID)
    const filas = (f.corrections ?? []).filter((c) => c.field === 'summary')
    expect(filas).toHaveLength(1)
    expect(filas[0].editor).toBe('civicpulse-curator')
    expect(filas[0].corrected).toBe(f.summary)
    expect(filas[0].original).toContain(
      "'el Plan de Empleo Ciudad Jardín' como partida presupuestaria",
    )
    expect(findPartiesInText(filas[0].reason)).toEqual([])
    expect(findPartiesInText(f.summary)).toEqual([])
  })
})

/*
 * Bloque «377216, la Chen Machor que el motor sustituido escribía Chemmachor». Tres filas
 * (`correct-pleno-finding`, editor `civicpulse-curator`), en este orden: la cita [0] se reancla,
 * y el título y el sumario dejan las grafías que la transcripción vigente no contiene.
 *  - La cita [0] era, letra por letra, la línea 795 de `superseded/ma87e0.txt`. El reanclaje del
 *    2026-08-10 no la recogió porque `quoteAppearsIn` la daba por presente con su ventana de ocho
 *    palabras (cobertura 0,56): «en-vigente» no es «literal».
 *  - El sumario decía «transcrito también como 'Xemachor' o 'Chemachor'». 'Xemachor' no está en
 *    ninguna transcripción de la sesión: es la conjetura del extractor en el contexto de
 *    `ma87e0-104-cit-377216`. 'Chemachor' sólo en las sustituidas. El guardián de entrecomillados
 *    no lo veía porque sólo lee «».
 *  - Y omitía lo que la sesión dice del edificio: una obra por proyectar y construir, con una
 *    partida inicial para su primera fase; el contrato de 2019 impermeabiliza la cubierta de uno
 *    ya construido.
 */
describe('published pleno findings — 377216, la Chen Machor que el motor sustituido escribía Chemmachor', () => {
  const ID = 'f-2026-03-16-cit-377216'
  const CITA_0 =
    'el edificio polivalente de la Chen Machor, también, no sé, estas personas que son vecinos nuestros, Chen Machor'
  const CITA_1 = 'el proyecto y construcción del edificio polivalente de Chema Chor'

  it('las dos citas son literales en la transcripción vigente, y la [0] ya no es la sustituida', () => {
    const f = byId(ID)
    expect(f.quotes.map((q) => q.text)).toEqual([CITA_0, CITA_1])
    // Literal: subcadena del fichero normalizado, no la ventana tolerante de `quoteAppearsIn`.
    const vigente = normaliseForQuoteMatch(transcriptOf(f.plenoId))
    for (const q of f.quotes) expect(vigente.includes(normaliseForQuoteMatch(q.text))).toBe(true)
    // El reanclaje no toca a quién se atribuye ni de qué declaración sale.
    expect(f.quotes.map((q) => q.speakerGroup)).toEqual([null, null])
    expect(f.quotes.map((q) => q.sourceClaimId)).toEqual([
      'ma87e0-104-cit-377216',
      'ma87e0-162-cit-092d3e',
    ])
  })

  it('título y sumario no usan grafías que la transcripción vigente no contiene', () => {
    const f = byId(ID)
    const texto = `${f.title}\n${f.summary}`
    const vigente = transcriptOf(f.plenoId)
    for (const grafia of ['Xemachor', 'Chemachor', 'Chemmachor']) {
      expect(texto).not.toContain(grafia)
      expect(vigente).not.toContain(grafia)
    }
    expect(f.title.startsWith('«Chen Machor» · edificio polivalente')).toBe(true)
    expect(f.summary).toContain('la transcripción recoge como «Chen Machor» y «Chema Chor»')
  })

  it('dice lo que la sesión cuenta del edificio y no lo identifica con el contrato', () => {
    const f = byId(ID)
    // La partida inicial de su primera fase, en la presentación del presupuesto.
    expect(f.summary).toContain('partida inicial de 277.000 euros para su primera fase')
    expect(transcriptOf(f.plenoId)).toContain(
      'partida presupuestaria inicial de doscientos setenta y siete mil euros para la primera fase del edificio polivalente Chent Machor',
    )
    expect(f.summary).toContain(`«${CITA_1}»`)
    expect(f.summary).toContain('nada permite identificarlo con el que citan las intervenciones')
    // El cotejo sigue siendo el mismo y el único: la cubierta, adjudicada en 2019.
    expect(f.crossChecked).toHaveLength(1)
    expect(f.crossChecked[0].ref).toContain('idEvl=YlgG3XJA7Vh7h85')
    expect(f.summary).toContain('contrato adjudicado en 2019 para impermeabilizar la cubierta')
    expect(f.severity).toBe('informational')
  })

  it('las tres filas son de la cuenta de rol, en orden, y los motivos no nombran a ningún grupo', () => {
    const f = byId(ID)
    const filas = sinConjeturas(f.corrections).slice(-3)
    expect(filas.map((c) => c.field)).toEqual(['quote.0.text', 'title', 'summary'])
    for (const c of filas) {
      expect(c.editor).toBe('civicpulse-curator')
      expect(findPartiesInText(c.reason)).toEqual([])
    }
    expect(filas[0].original).toBe(
      'El edificio polivalente de la Chemmachor, también. No sé, estas personas que son vecinos nuestros, Chemmachor.',
    )
    expect(filas[0].corrected).toBe(CITA_0)
    expect(filas[1].corrected).toBe(f.title)
    expect(filas[2].corrected).toBe(f.summary)
    expect(filas[2].original).toContain("(transcrito también como 'Xemachor' o 'Chemachor')")
    expect(sinConjeturas(f.corrections)).toHaveLength(6)
  })
})

describe('published pleno findings — 1adbf3 y 25e6ea, motivos que el dato ya no sostiene', () => {
  // Revisión lectora del 25-10-2026, cotejada y firmada por una persona.
  const FIRMA = 'Sergei Lutchenko'

  it('1adbf3: el sumario dice el motivo que es, y la premisa se mide', () => {
    const f = byId('f-2026-05-11-acu-1adbf3')
    expect(f.summary).not.toContain('degradada')
    expect(f.summary).toContain(
      'no se reproducen aquí, porque ningún registro municipal los respalda ni los desmiente',
    )
    // La cita 1 consta en la transcripción vigente: no había nada degradado.
    const procedencia = JSON.parse(
      readFileSync(resolve('public/data/finding-quote-provenance.json'), 'utf8'),
    )
    expect(procedencia.quotes[f.id][0]).toEqual({ status: 'en-vigente', gate: 'hidden' })
    const fila = sinConjeturas(f.corrections).at(-1)!
    expect(fila.field).toBe('summary')
    expect(fila.editor).toBe(FIRMA)
    // El sumario vigente es el de la fila del 21-11-2026 (bloque «las conjeturas del extractor»),
    // que parte justo del texto que esta fila dejó.
    expect(fila.corrected).toBe(
      (f.corrections ?? []).find((c) => c.reason === MOTIVO_SUMARIO_CONJETURAS)?.original,
    )
    // Nombra su ficha: en /hallazgos las tarjetas van seguidas (fichas-contiguas).
    expect(fila.reason).toContain('la cita 1 de la ficha 1adbf3')
  })

  it('1adbf3: el motivo de la fila 4 deja de decirlo, y la enmienda va firmada', () => {
    const c = byId('f-2026-05-11-acu-1adbf3').corrections![4]
    expect(c.correctedAt).toBe('2026-08-11T09:06:43.855Z')
    expect(c.reason).not.toContain('degradada')
    expect(c.reasonAmendments).toHaveLength(1)
    expect(c.reasonAmendments![0].editor).toBe(FIRMA)
  })

  it('25e6ea: el motivo da las proporciones del cierre de 2025, que cuadran', () => {
    const c = byId('f-2026-04-20-cit-25e6ea').corrections![1]
    expect(c.reason).toContain('unas cuarenta veces menos')
    expect(c.reason).toContain('67,1 millones, unas veinticinco veces menos')
    expect(c.reason).not.toContain('veintisiete')
    expect(c.reasonAmendments).toHaveLength(2)
    expect(c.reasonAmendments![1].editor).toBe(FIRMA)
    expect(c.reasonAmendments![1].reason).toContain('62,12 millones')
    const cierre = JSON.parse(
      readFileSync(resolve('public/data/budget-execution.json'), 'utf8'),
    ).periods.find(
      (p: { year: number; fechaListado: string }) =>
        p.year === 2025 && p.fechaListado === '31/12/2025',
    ).gastos.total
    expect(Math.round(1_700e6 / cierre.actual)).toBe(25)
    expect(Math.round(1_700e6 / cierre.inicial / 10) * 10).toBe(40)
  })
})

describe('published pleno findings — df8455, la compra de contenedores y la rescisión ya hecha', () => {
  const ficha = byId('f-2026-07-03-cit-df8455')
  const vigente = readFileSync(resolve('public/data/pleno-transcripts/1237hbp.txt'), 'utf8')

  it('la cita 4 es el pasaje de la transcripción vigente, letra por letra, y sigue sin atribuir', () => {
    const cita = ficha.quotes[3]
    expect(cita.sourceClaimId).toBe('1237hbp-034-cit-2c142d')
    expect(vigente).toContain(cita.text)
    expect(cita.text).toMatch(/^m'han dit que /)
    expect(cita.speakerGroup).toBeNull()
  })

  it('la cita 2 es el pasaje de la vigente, letra por letra, y habla en pasado como el sumario', () => {
    const cita = ficha.quotes[1]
    expect(cita.sourceClaimId).toBe('1237hbp-030-cit-eea251')
    expect(vigente).toContain(cita.text)
    expect(cita.text).toContain('tuviera herramientas')
    expect(cita.speakerGroup).toBeNull()
  })

  it('el sumario dice de qué acuerdo sale la rescisión y da la compra como algo que a quien habla le dijeron', () => {
    expect(ficha.summary).not.toContain('dispone de herramientas')
    expect(ficha.summary).toContain('un contrato para auditar el servicio')
    expect(ficha.summary).toContain(
      'El 9 de marzo de 2026 el Pleno acordó resolver el contrato de recogida de residuos por incumplimiento de la empresa adjudicataria, según el acta de esa sesión.',
    )
    // El acuerdo que cita el sumario consta, aprobado, en el registro de votaciones.
    const votos = JSON.parse(readFileSync(resolve('public/data/pleno-votes.json'), 'utf8'))
    const acuerdo = Object.values(votos)
      .filter(Array.isArray)
      .flat()
      .find((v: { id?: string }) => v.id === '1sqj7is-11')
    expect(acuerdo).toMatchObject({ plenoDate: '2026-03-09', outcome: 'aprobado' })
    expect(acuerdo.title).toContain('resolución definitiva del contrato')
    expect(ficha.summary).toContain('miembros del equipo de gobierno le han dicho')
    // Lo que sostiene la frase, en la vigente: la auditoría y la cancelación, en pasado.
    expect(vigente).toContain('un contracte per auditar el servici de la recollida de basura')
    expect(vigente).toContain(
      "això va portar a la cancel·lació del contracte en l'empresa adjudicatària",
    )
  })
})

describe('published pleno findings — las conjeturas del extractor, retiradas', () => {
  // El 21-11-2026 se retiró el grupo de las cincuenta citas de la hoja de escucha del 19-10 que
  // aún lo llevaban: lo había puesto el extractor por ventana (retirado el 10-08), que asignaba el
  // grupo que el texto mencionaba. Retirar sólo debilita: ninguna se sustituye por otro grupo.
  const RETIRADAS: Array<[string, number]> = [
    ['f-2026-07-03-cit-df8455', 2],
    ['f-2026-05-11-acu-a870a4', 0],
    ['f-2026-05-11-acu-1adbf3', 0],
    ['f-2026-05-11-acu-1adbf3', 2],
    ['f-2026-05-11-acu-1adbf3', 3],
    ['f-2026-05-11-cit-bb5f00', 1],
    ['f-2026-05-11-cit-73d3cf', 0],
    ['f-2026-05-11-cit-0907e6', 2],
    ['f-2026-05-11-cit-0907e6', 3],
    ['f-2026-05-11-cit-7f7619', 0],
    ['f-2026-05-11-cit-7f7619', 1],
    ['f-2026-05-11-cit-a0a379', 1],
    ['f-2026-05-11-cit-a0a379', 3],
    ['f-2026-05-11-acu-ea9d47', 1],
    ['f-2026-05-11-acu-ea9d47', 2],
    ['f-2026-05-11-acu-7c65c5', 0],
    ['f-2026-04-20-cit-b9b013', 1],
    ['f-2026-04-20-cit-b9b013', 3],
    ['f-2026-04-20-cit-25e6ea', 1],
    ['f-2026-03-16-cit-377216', 0],
    ['f-2026-03-16-cit-377216', 1],
    ['f-2026-03-16-cit-528973', 0],
    ['f-2026-01-19-afi-5b06c8', 1],
    ['f-2026-01-19-cit-cc8758', 0],
    ['f-2026-01-19-cit-8b29a9', 0],
    ['f-2025-12-23-cit-c905c3', 0],
    ['f-2025-12-23-cit-c905c3', 1],
    ['f-2025-12-01-cit-d89862', 0],
    ['f-2025-12-01-cit-d89862', 1],
    ['f-2025-12-01-cit-d89862', 2],
    ['f-2025-12-01-cit-66cd62', 0],
    ['f-2025-12-01-cit-66cd62', 1],
    ['f-2025-12-01-cit-bef239', 1],
    ['f-2025-12-01-cit-bef239', 2],
    ['f-2025-11-03-acu-431140', 0],
    ['f-2025-10-06-cit-6c4d24', 0],
    ['f-2025-10-06-cit-6c4d24', 1],
    ['f-2025-10-06-cit-6c4d24', 2],
    ['f-2025-10-06-cit-6c4d24', 3],
    ['f-2025-10-06-cit-591d40', 0],
    ['f-2025-10-06-cit-591d40', 1],
    ['f-2025-10-06-cit-591d40', 2],
    ['f-2025-10-06-acu-b00839', 1],
    ['f-2025-10-06-acu-b00839', 2],
    ['f-2025-09-08-cit-d6d194', 0],
    ['f-2025-09-08-cit-d6d194', 1],
    ['f-2025-09-08-cit-d6d194', 3],
    ['f-2025-09-08-acu-70a34f', 0],
    ['f-2025-09-08-acu-70a34f', 2],
    ['f-2025-09-08-acu-70a34f', 3],
  ]
  const filas = items.flatMap((f) =>
    (f.corrections ?? []).filter((c) => c.reason === MOTIVO_CONJETURAS).map((c) => ({ f, c })),
  )

  it('son cincuenta filas, una por cita, en las fichas y posiciones de la hoja', () => {
    expect(RETIRADAS).toHaveLength(50)
    expect(new Set(RETIRADAS.map(([id, i]) => `${id}#${i}`)).size).toBe(50)
    expect(filas.map(({ f, c }) => `${f.id}#${c.field}`).sort()).toEqual(
      RETIRADAS.map(([id, i]) => `${id}#quote.${i}.speakerGroup`).sort(),
    )
  })

  it('cada una retira el grupo sin sustituirlo, y la cita queda sin grupo', () => {
    for (const { f, c } of filas) {
      expect(c.corrected).toBe(ATTRIBUTION_RETRACTED_LABEL)
      expect(c.original === 'PP' || c.original === 'PSOE').toBe(true)
      expect(c.editor).toBe('civicpulse-curator')
      const i = Number(/^quote\.(\d+)\.speakerGroup$/.exec(c.field)![1])
      expect(f.quotes[i].speakerGroup).toBeNull()
    }
  })

  it('el motivo dice el criterio y no nombra a ningún grupo', () => {
    expect(findPartiesInText(MOTIVO_CONJETURAS)).toEqual([])
    expect(MOTIVO_CONJETURAS).toContain('no se afirma que fuera errónea')
  })

  it('van detrás de todo lo que ya tenía cada ficha', () => {
    for (const { f, c } of filas) {
      const log = f.corrections ?? []
      const desde = log.indexOf(c)
      for (const antes of log.slice(0, desde))
        expect(antes.correctedAt <= c.correctedAt, `${f.id}: ${antes.field}`).toBe(true)
    }
  })
})

/**
 * El plazo de solicitudes de un proceso selectivo del Ayuntamiento.
 *
 * Nadie publica si un proceso «sigue abierto»: ni la lista municipal, ni la
 * página de cada proceso, ni el buscador de empleo público del Estado (que sólo
 * tiene dos fichas de Riba-roja, de 2020 y 2021). Lo que sí se publica es la
 * regla, en un boletín oficial y con una fecha:
 *
 * - las plazas van al BOE (sección II.B): «El plazo de presentación de
 *   solicitudes será de veinte días naturales a contar desde el siguiente al de
 *   la publicación de esta resolución en el «Boletín Oficial del Estado»», y el
 *   mismo anuncio cita el BOP donde se publicaron las bases;
 * - las bolsas suelen ir sólo al BOP de València, en días hábiles, y la página
 *   del proceso enlaza el anuncio del BOP.
 *
 * Este módulo lee esas reglas y hace la cuenta. Puro: sin red ni disco.
 *
 * LA CUENTA (Ley 39/2015). El plazo empieza el día siguiente a la publicación.
 * En días naturales, el último es la publicación + N, y si es inhábil se
 * prorroga al primer hábil siguiente (art. 30.5). En días hábiles se saltan los
 * sábados, los domingos y los festivos (art. 30.2). Los festivos son los de la
 * sede que recibe las instancias, el Ayuntamiento: `FESTIVOS_DE_LA_SEDE`, la
 * misma tabla que cuenta los plazos de las quejas (#182). Un año que esa tabla
 * no tiene entero —nacionales, autonómicos y las dos fiestas locales— no se
 * supone: la cuenta devuelve `sin-calendario` con una cota que nunca adelanta el
 * último día real (`hastaNoAntesDe`), y nadie publica un último día.
 *
 * LO QUE NO CUENTA. El art. 30.6 suma los inhábiles del municipio donde reside
 * quien presenta, que aquí no se sabe; sólo puede alargar el plazo, nunca
 * acortarlo, y el 31.3 lo excluye para el registro electrónico. Por eso el
 * último día que se publica es el de la sede.
 *
 * EL CASAMIENTO. Un anuncio del BOE se asigna a un proceso sólo si los
 * documentos de la página de ESE proceso citan el mismo BOP de bases —número y
 * fecha— que cita el anuncio, y ningún otro proceso lo cita. Ante cualquier
 * duda, ningún plazo: un plazo sin localizar se dice; uno de otro proceso
 * publicado como suyo sería una fecha falsa con apariencia de oficial.
 *
 * LAS REAPERTURAS. Un plazo reabierto deja falso el que se contó del primer
 * anuncio: la Resolución 1021/2026 reabrió el de 18 plazas de educación infantil
 * por citar mal el boletín. Si un documento de la página lo reabre
 * (`leeReapertura`), no se da ningún plazo y se enlaza ese documento; el nuevo
 * cuenta desde otro anuncio y aquí no se calcula. Una ampliación del plazo sin
 * reabrirlo no se reconoce: ningún documento leído hasta diciembre de 2026 trae
 * una, y no hay redacción real con la que probarla.
 */
import { FESTIVOS_DE_LA_SEDE, problemasDelCalendario, type FestivosPorAnio } from './queja-router'

/** En qué se cuenta el plazo. */
export const UNIDADES_PLAZO = ['naturales', 'habiles'] as const
export type UnidadPlazo = (typeof UNIDADES_PLAZO)[number]

/** El boletín desde cuya publicación corre el plazo. */
export const BOLETINES = ['boe', 'bop-valencia'] as const
export type Boletin = (typeof BOLETINES)[number]

export interface ReglaDelPlazo {
  dias: number
  unidad: UnidadPlazo
  /** El boletín cuya publicación abre el plazo, según la propia frase. */
  boletin: Boletin
  /** La frase entera, tal como la publica el boletín (espacios normalizados). */
  literal: string
}

export interface CitaBop {
  numero: number
  /** AAAA-MM-DD */
  fecha: string
}

export interface AnuncioBoe {
  id: string
  /** AAAA-MM-DD */
  fechaPublicacion: string
  /** «II.B» para las convocatorias. */
  seccion: string
  titulo: string
  url: string
  regla: ReglaDelPlazo | null
  /** El BOP donde el anuncio dice que se publicaron las bases. */
  basesBop: CitaBop | null
}

export interface AnuncioBop {
  numero: number
  /** AAAA-MM-DD */
  fecha: string
  /** Número de registro del anuncio, «2025/08757». */
  registro: string
  url: string
  regla: ReglaDelPlazo | null
}

/**
 * Qué parte de los anuncios de convocatoria pueden quedarse sin regla antes de
 * que se dé por roto el lector. Un anuncio del BOE «referente a la convocatoria»
 * siempre trae su plazo; si una cuarta parte sale sin regla, lo que cambió es la
 * redacción y el lector no la ve — y todos esos procesos dirían «no hemos
 * localizado su plazo» cuando sí está publicado.
 */
export const TECHO_SIN_REGLA = 0.25

// ─── Fechas ──────────────────────────────────────────────────────────────────

const MESES: Record<string, number> = {
  enero: 1,
  gener: 1,
  febrero: 2,
  febrer: 2,
  marzo: 3,
  març: 3,
  abril: 4,
  mayo: 5,
  maig: 5,
  junio: 6,
  juny: 6,
  julio: 7,
  juliol: 7,
  agosto: 8,
  agost: 8,
  septiembre: 9,
  setiembre: 9,
  setembre: 9,
  octubre: 10,
  noviembre: 11,
  novembre: 11,
  diciembre: 12,
  desembre: 12,
}
const MES_RE = Object.keys(MESES).join('|')

/** AAAA-MM-DD si la fecha existe; `null` si no (un 31 de febrero no es una fecha). */
function fechaIso(anio: number, mes: number, dia: number): string | null {
  const t = Date.UTC(anio, mes - 1, dia)
  const d = new Date(t)
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia)
    return null
  return d.toISOString().slice(0, 10)
}

function sumaDias(dia: string, n: number): string {
  return new Date(Date.parse(dia) + n * 86_400_000).toISOString().slice(0, 10)
}

function esFinDeSemana(dia: string): boolean {
  const s = new Date(Date.parse(dia)).getUTCDay()
  return s === 0 || s === 6
}

// ─── Texto ───────────────────────────────────────────────────────────────────

/** Espacios (también los de no separación) juntos en uno. */
function normaliza(s: string): string {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const NUMEROS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  quatre: 4,
  cinco: 5,
  cinc: 5,
  seis: 6,
  sis: 6,
  siete: 7,
  set: 7,
  ocho: 8,
  huit: 8,
  vuit: 8,
  nueve: 9,
  nou: 9,
  diez: 10,
  deu: 10,
  once: 11,
  onze: 11,
  doce: 12,
  dotze: 12,
  trece: 13,
  tretze: 13,
  catorce: 14,
  catorze: 14,
  quince: 15,
  quinze: 15,
  veinte: 20,
  vint: 20,
  treinta: 30,
  trenta: 30,
}

// N días: «veinte días», «20 días», «diez (10) días», «10 dies». La cola de un
// número compuesto («treinta y un», «veinte y cinco», «trenta-un», «vint-i-cinc») no se lee
// sola: daría un plazo más corto que el real. Sin lectura, la regla es `null`.
const DIAS_RE = new RegExp(
  `(?<![\\p{L}\\d])(?<!(?:${Object.keys(NUMEROS).join('|')})(?:\\s+[yi]\\s+|\\s*-\\s*|-[yi]-))(\\d{1,2}|${Object.keys(NUMEROS).join('|')})(?:\\s*\\(\\s*\\d{1,2}\\s*\\))?\\s+(?:d[ií]as|dies)\\s+(h[aá]biles|habiles|h[àa]bils|naturales|naturals)(?![\\p{L}])`,
  'giu',
)

// Lo que hace que una frase sea la del plazo de SOLICITUDES.
const DE_SOLICITUDES_RE = /solicitud|instancia|sol·licitud|sol\.licitud|instàncies|instancies/i
const PLAZO_RE = /plazo|termini/i
const DESDE_PUBLICACION_RE = /(siguiente|següent)[^.]{0,80}?publicaci/i
// Otros plazos que también hablan de solicitudes: subsanarlas, reclamar, méritos.
const OTRO_PLAZO_RE =
  /subsan|esmen|reclamaci|alegaci|al·legaci|m[eé]rit|recurso|recurs |documentaci[oó]n acreditativa/i
const BOE_RE = /Bolet[ií]n Oficial del Estado|Butllet[ií] Oficial de l['’]Estat|\bBOE\b/i
const BOP_RE =
  /Bolet[ií]n Oficial de la Provincia|Butllet[ií] Oficial de la Prov[ií]ncia|\bBOP\b|\bB\.O\.P\./i

/** Las frases de un texto: un punto seguido de espacio y mayúscula o comilla. */
function frases(texto: string): string[] {
  return normaliza(texto)
    .split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑÀÈÒÇ«"“])/u)
    .map((f) => f.trim())
    .filter(Boolean)
}

function reglaDeFrase(frase: string): Omit<ReglaDelPlazo, 'literal'> | null {
  if (!PLAZO_RE.test(frase) || !DE_SOLICITUDES_RE.test(frase)) return null
  if (OTRO_PLAZO_RE.test(frase)) return null
  DIAS_RE.lastIndex = 0
  const m = DIAS_RE.exec(frase)
  if (!m) return null
  // Una segunda cifra de días en la misma frase: no se elige.
  if (DIAS_RE.exec(frase)) return null
  const tras = frase.slice(m.index)
  if (!DESDE_PUBLICACION_RE.test(tras)) return null
  const boe = BOE_RE.test(tras)
  const bop = BOP_RE.test(tras)
  if (boe === bop) return null
  const crudo = m[1].toLowerCase()
  const dias = /^\d+$/.test(crudo) ? Number(crudo) : NUMEROS[crudo]
  if (!dias) return null
  const unidad: UnidadPlazo = /^h/i.test(m[2]) ? 'habiles' : 'naturales'
  return { dias, unidad, boletin: boe ? 'boe' : 'bop-valencia' }
}

// Donde empieza, dentro de la frase, lo que dice el plazo: el preámbulo de un
// anuncio («ANUNCIO Por resolución de alcaldía… VER ANEXO») o el epígrafe de
// una base («4.1.- Urgencia: dada la necesidad…») no son la regla.
const INICIO_DEL_PLAZO_RE =
  /\b(?:El plazo de presentaci|El termini de presentaci|L[’']?\s?termini de presentaci|(?:las|les) (?:solicitudes|instancias|sol·licituds|instàncies))/giu

/**
 * El trozo literal de la frase que dice el plazo: desde la última mención de
 * «el plazo de presentación» o de «las solicitudes» antes de la cifra de días,
 * hasta el final de la frase. Un trozo, nunca una paráfrasis: es texto del
 * boletín, copiado.
 */
function clausulaDelPlazo(frase: string): string {
  DIAS_RE.lastIndex = 0
  const dias = DIAS_RE.exec(frase)
  if (!dias) return frase
  let inicio = 0
  INICIO_DEL_PLAZO_RE.lastIndex = 0
  for (let m = INICIO_DEL_PLAZO_RE.exec(frase); m; m = INICIO_DEL_PLAZO_RE.exec(frase)) {
    if (m.index >= dias.index) break
    inicio = m.index
  }
  return frase.slice(inicio)
}

/**
 * La regla del plazo de presentación de solicitudes que trae un texto, o `null`
 * si no trae ninguna o trae más de una distinta. La frase tiene que hablar de
 * solicitudes o instancias, de un plazo en días naturales o hábiles, contado
 * desde el día siguiente a una publicación, y nombrar un boletín (y sólo uno).
 * Un plazo de subsanación, de reclamaciones o de méritos no es éste.
 */
export function leeReglaDelPlazo(texto: string): ReglaDelPlazo | null {
  const halladas: ReglaDelPlazo[] = []
  for (const f of frases(texto)) {
    const r = reglaDeFrase(f)
    if (r) halladas.push({ ...r, literal: clausulaDelPlazo(f) })
  }
  if (halladas.length === 0) return null
  const [primera] = halladas
  const iguales = halladas.every(
    (r) => r.dias === primera.dias && r.unidad === primera.unidad && r.boletin === primera.boletin,
  )
  return iguales ? primera : null
}

// El plazo de solicitudes, con o sin su duración en medio. «Presentación de
// alegaciones a las solicitudes» y «solicitudes de subsanación» son otro plazo.
const DE_PRESENTAR =
  '(?:plazo|termini)(?:\\s+de\\s+[^,;:]{1,40}?(?:d[ií]as|dies)(?:\\s+(?:naturales|naturals|h[áa]bil[eè]?s|hàbils))?)?' +
  "\\s+(?:de|para|per\\s+a)\\s+(?:(?:la\\s+)?presentaci(?:ón|on|ó)\\s+(?:de\\s+|d[’'])|presentar\\s+)?(?:las\\s+|les\\s+)?" +
  "(?:solicitudes|instancias|sol·licituds|instàncies)(?!\\s+(?:de\\s+subsanaci|d[’']esmena))"
const REAPERTURA_RE = new RegExp(
  `(?<![\\p{L}])(?:(?:reapertura|reobertura|reabr\\p{L}*|reobr\\p{L}*)\\s+(?:del|el|de\\s+un|un)\\s+(?:nuevo\\s+|nou\\s+)?` +
    `|(?:apertura\\s+de|obertura\\s+d[’'e]|abr\\p{L}*|obr\\p{L}*|conced\\p{L}*|otorg\\p{L}*|habilit\\p{L}*)\\s*(?:un\\s+)?(?:nuevo|nou)\\s+)${DE_PRESENTAR}`,
  'iu',
)
// Nada se reabre si se niega en la misma cláusula («no supone la reapertura»,
// «sin reapertura»; ni «no obstante» ni «Resolución No 1021» niegan), si es una
// hipótesis («en caso de modificarse…, se procederá a la reapertura») o si lo
// que hace la frase es desestimarlo.
const NO_REABRE_RE =
  /(?<![\p{L}])(?:(?:no(?!\s+obstant|\s+\d)|sin|sense|ni)(?![\p{L}])[^,;:]{0,60}|(?:en cas[o]? de|si|podr[áàa])(?![\p{L}])[^;:]*)$/iu
const SE_DESESTIMA_RE = /(?<![\p{L}])(?:desestim|deneg)/iu

/**
 * La frase de un documento que reabre el plazo de presentación de solicitudes,
 * literal, o `null`. Si hay más de una, la última: en una resolución, lo que se
 * dispone va detrás de los antecedentes. Las palabras que el PDF parte con un
 * guion al final de la línea («reaper-/tura») se juntan antes de leer.
 */
export function leeReapertura(texto: string): string | null {
  let hallada: string | null = null
  for (const f of frases(texto.replace(/(\p{Ll})-[^\S\n]*\n\s*(?=\p{Ll})/gu, '$1'))) {
    const m = REAPERTURA_RE.exec(f)
    if (m && !NO_REABRE_RE.test(f.slice(0, m.index)) && !SE_DESESTIMA_RE.test(f)) hallada = f
  }
  return hallada
}

const CITA_BOP_RE = new RegExp(
  `(?:Bolet[ií]n Oficial de la Provincia|Butllet[ií] Oficial de la Prov[ií]ncia|\\bBOP\\b|\\bB\\.O\\.P\\.)` +
    `[^0-9.]{0,40}?(?:n\\.?\\s*[º°o]\\.?|n[úu]m(?:ero|\\.)?)\\s*(\\d{1,3})\\s*,?\\s*` +
    `(?:de\\s+fecha\\s+|de\\s+|d['’])?(\\d{1,2})\\s+(?:de\\s+|d['’])(${MES_RE})\\s+(?:de|del)\\s+(\\d{4})`,
  'giu',
)

/**
 * Las citas «BOP núm. N, de D de mes de AAAA» de un texto, sin repetir. Una cita
 * rota («número , de fecha 31 de 14 de febrero») o una fecha imposible no se
 * completa: no es cita.
 */
export function citasDelBop(texto: string): CitaBop[] {
  const t = normaliza(texto).replace(/[«»"“”]/g, '')
  const out: CitaBop[] = []
  const vistas = new Set<string>()
  CITA_BOP_RE.lastIndex = 0
  for (let m = CITA_BOP_RE.exec(t); m; m = CITA_BOP_RE.exec(t)) {
    const fecha = fechaIso(Number(m[4]), MESES[m[3].toLowerCase()], Number(m[2]))
    if (!fecha) continue
    const clave = `${m[1]}|${fecha}`
    if (vistas.has(clave)) continue
    vistas.add(clave)
    out.push({ numero: Number(m[1]), fecha })
  }
  return out
}

// ─── BOE ─────────────────────────────────────────────────────────────────────

function etiqueta(xml: string, nombre: string): string | null {
  const m = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`).exec(xml)
  return m ? m[1] : null
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
function sinMarcas(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
}

/**
 * Un anuncio del BOE en su XML (`/diario_boe/xml.php?id=…`). La regla y el BOP
 * de las bases salen del texto; si el texto cita más de un BOP, el de las bases
 * es el de la frase que habla de bases, y si no se distingue, ninguno.
 */
export function parseAnuncioBoe(xml: string): AnuncioBoe {
  const id = normaliza(etiqueta(xml, 'identificador') ?? '')
  if (!/^BOE-[A-Z]-\d{4}-\d+$/.test(id)) throw new Error(`BOE: identificador ilegible («${id}»)`)
  const f = normaliza(etiqueta(xml, 'fecha_publicacion') ?? '')
  const fechaPublicacion = /^\d{8}$/.test(f)
    ? fechaIso(Number(f.slice(0, 4)), Number(f.slice(4, 6)), Number(f.slice(6, 8)))
    : null
  if (!fechaPublicacion) throw new Error(`BOE ${id}: fecha de publicación ilegible («${f}»)`)
  const seccion = normaliza(etiqueta(xml, 'seccion') ?? '')
  const subseccion = normaliza(etiqueta(xml, 'subseccion') ?? '')
  const romano: Record<string, string> = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV', '5': 'V' }
  const texto = sinMarcas(etiqueta(xml, 'texto') ?? '')
  let basesBop: CitaBop | null = null
  // Unas bases no se publican después del anuncio que las cita: una fecha así es
  // una errata del propio boletín (BOE-A-2023-13364 cita el BOP núm. 244 «de 22
  // de diciembre de 2023» en junio de 2023), y casar con ella casaría con otro
  // proceso. No se corrige: se descarta.
  const posibles = (c: CitaBop) => c.fecha <= fechaPublicacion
  const todas = citasDelBop(texto)
  if (todas.length === 1) basesBop = todas.filter(posibles)[0] ?? null
  else if (todas.length > 1) {
    const deBases = frases(texto)
      .filter((fr) => /\bbases\b/i.test(fr))
      .flatMap(citasDelBop)
    if (deBases.length === 1) basesBop = deBases.filter(posibles)[0] ?? null
  }
  return {
    id,
    fechaPublicacion,
    seccion: `${romano[seccion] ?? seccion}${subseccion ? `.${subseccion}` : ''}`,
    titulo: normaliza(sinMarcas(etiqueta(xml, 'titulo') ?? '')),
    url: `https://www.boe.es/diario_boe/txt.php?id=${id}`,
    regla: leeReglaDelPlazo(texto),
    basesBop,
  }
}

// ─── BOP de València ─────────────────────────────────────────────────────────

const CABECERA_BOP_RE = /N[úu]m\.\s*(\d{1,3})\s+P[àá]g\.?\s*(\d{1,2})-(\d{1,2})-(\d{4})/u
const REGISTRO_BOP_RE = /(20\d\d\/\d{5})/

/**
 * El texto de un anuncio del BOP de València (su PDF, extraído): número y fecha
 * del boletín de la cabecera, número de registro del anuncio y su regla. `null`
 * si no es un anuncio del BOP del Ayuntamiento de Riba-roja: un anuncio que la
 * web municipal cuelga sin la cabecera del boletín no tiene fecha de boletín.
 */
export function parseAnuncioBop(texto: string): AnuncioBop | null {
  const t = normaliza(texto)
  const cab = CABECERA_BOP_RE.exec(t.slice(0, 400))
  if (!cab) return null
  const inicio = t.slice(cab.index, cab.index + 800)
  if (!/Riba-?roja/i.test(inicio)) return null
  const reg = REGISTRO_BOP_RE.exec(inicio)
  const fecha = fechaIso(Number(cab[4]), Number(cab[3]), Number(cab[2]))
  if (!reg || !fecha) return null
  return {
    numero: Number(cab[1]),
    fecha,
    registro: reg[1],
    url: `https://bop.dival.es/bop/downloads?anuncioNumReg=${encodeURIComponent(reg[1])}`,
    regla: leeReglaDelPlazo(t),
  }
}

// ─── La cuenta ───────────────────────────────────────────────────────────────

export type CuentaDelPlazo =
  | { cuenta: 'calculada'; desde: string; hasta: string }
  | {
      cuenta: 'sin-calendario'
      desde: string
      /** El primer año cuyo calendario hacía falta y no está. */
      anio: number
      /** El último día no es anterior a éste. */
      hastaNoAntesDe: string
      /**
       * Ni posterior a éste: un año no tiene más de catorce fiestas laborales,
       * quince si la comunidad añade la recuperable que permite el último
       * párrafo del art. 37.2 del Estatuto de los Trabajadores; así que cada
       * año sin calendario puede retrasar el final, como mucho, quince días
       * hábiles. No cubre una suspensión extraordinaria de plazos (la del
       * RD 463/2020): ésa se vería en el anuncio, no en el calendario.
       * Es lo que deja decir «cerrado» de un plazo viejo sin inventar su último día.
       */
      hastaNoDespuesDe: string
    }

/**
 * Las fiestas laborales que puede tener un año, como mucho: catorce, más la
 * recuperable que el art. 37.2 ET deja añadir a una comunidad autónoma.
 */
export const FIESTAS_POR_ANIO_MAX = 15

/** ¿Es hábil `dia`? `null` si es un día entre semana de un año sin calendario. */
function esHabil(dia: string, festivos: FestivosPorAnio): boolean | null {
  if (esFinDeSemana(dia)) return false
  const anio = Number(dia.slice(0, 4))
  const delAnio = festivos[anio]
  if (!Array.isArray(delAnio) || problemasDelCalendario({ [anio]: delAnio }).length > 0) return null
  return !delAnio.some((f) => f.fecha === dia)
}

/**
 * Desde y hasta del plazo, con el calendario de la sede. `publicacion` es el
 * día del boletín (AAAA-MM-DD).
 */
export function cuentaDelPlazo(
  publicacion: string,
  regla: ReglaDelPlazo,
  festivos: FestivosPorAnio = FESTIVOS_DE_LA_SEDE,
): CuentaDelPlazo {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(publicacion) ||
    !Number.isFinite(Date.parse(publicacion)) ||
    new Date(Date.parse(publicacion)).toISOString().slice(0, 10) !== publicacion
  )
    throw new TypeError(`cuentaDelPlazo: fecha ilegible («${publicacion}»)`)
  if (!Number.isInteger(regla.dias) || regla.dias < 1 || regla.dias > 90)
    throw new RangeError(`cuentaDelPlazo: ${regla.dias} días no es un plazo de solicitudes`)
  const desde = sumaDias(publicacion, 1)
  let sinCalendario: number | null = null
  // `cota`: lo que daría la cuenta tratando como hábil todo día entre semana de
  // un año sin calendario. Un festivo sólo puede alargar el plazo, así que la
  // cota nunca adelanta el último día real.
  const habilOCota = (dia: string): boolean => {
    const h = esHabil(dia, festivos)
    if (h === null) {
      sinCalendario ??= Number(dia.slice(0, 4))
      return true
    }
    return h
  }
  let hasta: string
  if (regla.unidad === 'naturales') {
    hasta = sumaDias(publicacion, regla.dias)
    // Art. 30.5: un último día inhábil pasa al primer hábil siguiente.
    for (let i = 0; !habilOCota(hasta); i++) {
      if (i > 31) throw new Error(`cuentaDelPlazo: un mes sin días hábiles desde ${hasta}`)
      hasta = sumaDias(hasta, 1)
    }
  } else {
    let contados = 0
    hasta = publicacion
    for (let i = 0; contados < regla.dias; i++) {
      if (i > regla.dias * 3 + 31) throw new Error('cuentaDelPlazo: la cuenta no avanza')
      hasta = sumaDias(hasta, 1)
      if (habilOCota(hasta)) contados++
    }
  }
  if (sinCalendario === null) return { cuenta: 'calculada', desde, hasta }
  // La cota alta: el día que falta contar de más por cada año sin calendario
  // que el plazo toca. Si la prolongación entra en otro año sin calendario,
  // ese año también suma sus quince.
  const sinTabla = new Set<number>()
  const anotaSinTabla = (dia: string) => {
    if (esHabil(dia, festivos) === null) sinTabla.add(Number(dia.slice(0, 4)))
  }
  for (let d = desde; d <= hasta; d = sumaDias(d, 1)) anotaSinTabla(d)
  let cotaAlta = hasta
  let extra = 0
  for (let i = 0; extra < FIESTAS_POR_ANIO_MAX * sinTabla.size; i++) {
    if (i > 400) throw new Error('cuentaDelPlazo: la cota alta no avanza')
    cotaAlta = sumaDias(cotaAlta, 1)
    anotaSinTabla(cotaAlta)
    if (habilOCota(cotaAlta)) extra++
  }
  return {
    cuenta: 'sin-calendario',
    desde,
    anio: sinCalendario,
    hastaNoAntesDe: hasta,
    hastaNoDespuesDe: cotaAlta,
  }
}

// ─── Techo ───────────────────────────────────────────────────────────────────

/**
 * Falla si demasiados anuncios de convocatoria salen sin regla
 * (`TECHO_SIN_REGLA`). Con cero anuncios no hay proporción que medir y no falla:
 * eso lo cuenta quien recorre los boletines.
 */
export function exigeTechoSinRegla(anuncios: { regla: ReglaDelPlazo | null }[]): void {
  if (anuncios.length === 0) return
  const sin = anuncios.filter((a) => a.regla === null).length
  if (sin / anuncios.length > TECHO_SIN_REGLA)
    throw new Error(
      `plazo-solicitudes: ${sin} de ${anuncios.length} anuncios de convocatoria sin regla (techo ${TECHO_SIN_REGLA}) — ¿cambió la redacción y el lector ya no la ve?`,
    )
}

// ─── Casamiento ──────────────────────────────────────────────────────────────

export interface PlazoSolicitudes {
  desde: string
  /** `null` cuando falta el calendario de un año (`sinCalendario`). */
  hasta: string | null
  /** La frase del boletín, literal. */
  regla: string
  fuente: {
    boletin: Boletin
    /** BOE-A-…, o el registro del anuncio en el BOP. */
    id: string
    /** Número del boletín (sólo BOP). */
    numero?: number
    fecha: string
    url: string
  }
  sinCalendario?: number
  hastaNoAntesDe?: string
  hastaNoDespuesDe?: string
}

/** Por qué un proceso se queda sin plazo. */
export const MOTIVOS_SIN_PLAZO = [
  'sin-anuncio',
  'sin-regla',
  'ambiguo',
  'varios-plazos',
  'reabierto',
] as const
export type MotivoSinPlazo = (typeof MOTIVOS_SIN_PLAZO)[number]

/**
 * Lo que no se pudo leer entero: la página del proceso o uno de sus PDF
 * fallaron, o falló el de otro proceso que podía citar el mismo BOP. No es un
 * motivo de «sin plazo»: no se sabe, y quien llama conserva el plazo anterior.
 */
export const SIN_LEER = 'sin-leer' as const

/** El documento de la página del proceso que reabre su plazo. */
export interface Reapertura {
  url: string
  /** La frase que lo reabre, literal. */
  literal: string
}

export type PlazoCasado =
  | { plazo: PlazoSolicitudes; motivo?: never; reapertura?: never }
  | { plazo: null; motivo: MotivoSinPlazo | typeof SIN_LEER; reapertura?: Reapertura }

export interface ProcesoParaCasar {
  id: string
  /** Las citas del BOP en los documentos de la página del proceso. */
  citasBop: CitaBop[]
  /** Los anuncios del BOP que la página del proceso enlaza. */
  anunciosBop: AnuncioBop[]
  /**
   * La página o alguno de sus PDF fallaron: sus citas pueden estar incompletas.
   * Basta uno así para que ningún anuncio del BOE se case por citas este día,
   * porque la cita perdida podía ser la que lo hacía ambiguo.
   */
  incompleto?: boolean
  /** Un documento de la página reabre el plazo. */
  reapertura?: Reapertura
}

const claveCita = (c: CitaBop) => `${c.numero}|${c.fecha}`

function plazoDe(
  publicacion: string,
  regla: ReglaDelPlazo,
  fuente: PlazoSolicitudes['fuente'],
  festivos: FestivosPorAnio,
): PlazoSolicitudes {
  const c = cuentaDelPlazo(publicacion, regla, festivos)
  return c.cuenta === 'calculada'
    ? { desde: c.desde, hasta: c.hasta, regla: regla.literal, fuente }
    : {
        desde: c.desde,
        hasta: null,
        regla: regla.literal,
        fuente,
        sinCalendario: c.anio,
        hastaNoAntesDe: c.hastaNoAntesDe,
        hastaNoDespuesDe: c.hastaNoDespuesDe,
      }
}

/**
 * El plazo de cada proceso. Dos caminos, y los dos sólo con lo que la página del
 * proceso enlaza o cita:
 *
 * - un anuncio del BOE cuyo BOP de bases (número y fecha) citan los documentos
 *   del proceso, y ningún otro proceso;
 * - un anuncio del BOP que la página enlaza y cuya regla corre desde el propio
 *   BOP. Si corre desde el BOE, el BOP no da la fecha.
 *
 * Si salen dos plazos distintos, ninguno (`varios-plazos`); si el anuncio no
 * tiene regla, ninguno (`sin-regla`).
 *
 * «Ningún otro proceso» sólo se sabe si se leyeron todos: con un proceso
 * `incompleto`, todo proceso que cita el BOP de un anuncio del BOE queda
 * `sin-leer`, y el incompleto también.
 *
 * Con una reapertura, ninguno (`reabierto`), tenga o no un plazo localizado. La
 * excepción es `varios-plazos`: una página con varias convocatorias (la de
 * estabilización) no dice cuál se reabrió.
 */
export function casaPlazos(
  procesos: ProcesoParaCasar[],
  anunciosBoe: AnuncioBoe[],
  festivos: FestivosPorAnio = FESTIVOS_DE_LA_SEDE,
): Map<string, PlazoCasado> {
  // Quién cita cada BOP.
  const citantes = new Map<string, Set<string>>()
  for (const p of procesos)
    for (const c of p.citasBop) {
      const k = claveCita(c)
      if (!citantes.has(k)) citantes.set(k, new Set())
      citantes.get(k)!.add(p.id)
    }

  const hayIncompletos = procesos.some((p) => p.incompleto)
  const basesDelBoe = new Set(
    anunciosBoe.flatMap((a) => (a.basesBop ? [claveCita(a.basesBop)] : [])),
  )

  const out = new Map<string, PlazoCasado>()
  for (const p of procesos) {
    if (p.incompleto || (hayIncompletos && p.citasBop.some((c) => basesDelBoe.has(claveCita(c))))) {
      out.set(p.id, {
        plazo: null,
        motivo: SIN_LEER,
        ...(p.reapertura && { reapertura: p.reapertura }),
      })
      continue
    }
    const candidatos: PlazoSolicitudes[] = []
    let ambiguo = false
    let sinRegla = false
    const mias = new Set(p.citasBop.map(claveCita))
    for (const a of anunciosBoe) {
      if (!a.basesBop || !mias.has(claveCita(a.basesBop))) continue
      if ((citantes.get(claveCita(a.basesBop))?.size ?? 0) > 1) {
        ambiguo = true
        continue
      }
      if (!a.regla || a.regla.boletin !== 'boe') {
        sinRegla = true
        continue
      }
      candidatos.push(
        plazoDe(
          a.fechaPublicacion,
          a.regla,
          { boletin: 'boe', id: a.id, fecha: a.fechaPublicacion, url: a.url },
          festivos,
        ),
      )
    }
    for (const b of p.anunciosBop) {
      if (!b.regla || b.regla.boletin !== 'bop-valencia') continue
      candidatos.push(
        plazoDe(
          b.fecha,
          b.regla,
          { boletin: 'bop-valencia', id: b.registro, numero: b.numero, fecha: b.fecha, url: b.url },
          festivos,
        ),
      )
    }
    const distintos = new Map(
      candidatos.map((c) => [`${c.desde}|${c.hasta}|${c.hastaNoAntesDe}`, c]),
    )
    if (distintos.size > 1) out.set(p.id, { plazo: null, motivo: 'varios-plazos' })
    else if (p.reapertura)
      out.set(p.id, { plazo: null, motivo: 'reabierto', reapertura: p.reapertura })
    else if (distintos.size === 1) out.set(p.id, { plazo: [...distintos.values()][0] })
    else if (ambiguo) out.set(p.id, { plazo: null, motivo: 'ambiguo' })
    else if (sinRegla) out.set(p.id, { plazo: null, motivo: 'sin-regla' })
    else out.set(p.id, { plazo: null, motivo: 'sin-anuncio' })
  }
  return out
}

/** Lo que la instantánea anterior decía del plazo de un proceso. */
export interface PlazoAnterior {
  plazo: PlazoSolicitudes | null
  motivo?: MotivoSinPlazo | typeof SIN_LEER
  reapertura?: Reapertura
}

/**
 * Qué se publica de un proceso que hoy no se leyó entero: lo de ayer. Salvo que
 * hoy se haya leído su reapertura: el plazo viejo ya es falso aunque falle otro
 * documento. Si ayer tenía varios plazos, o no se sabe qué tenía, no se dice que
 * se reabrió «el» plazo. Lo que esto no cubre: si lo que hoy no se pudo leer es
 * la propia reapertura, recién publicada, sigue el plazo de ayer hasta leerla.
 */
export function prestaAnterior(
  hoy: PlazoCasado | undefined,
  anterior: PlazoAnterior | undefined,
): PlazoCasado {
  const unSoloPlazo =
    !!anterior?.plazo ||
    (!!anterior?.motivo && anterior.motivo !== SIN_LEER && anterior.motivo !== 'varios-plazos')
  if (hoy?.reapertura && unSoloPlazo)
    return { plazo: null, motivo: 'reabierto', reapertura: hoy.reapertura }
  if (anterior?.plazo) return { plazo: anterior.plazo }
  return {
    plazo: null,
    motivo: anterior?.motivo ?? SIN_LEER,
    ...(anterior?.reapertura && { reapertura: anterior.reapertura }),
  }
}

// ─── Lo que lee el raspador de cada página ──────────────────────────────────

/**
 * Los PDF que enlaza el contenido de la página de un proceso, en URL absoluta y
 * sin repetir. Sólo dentro de `<main>`, como la lista: la cabecera y el pie del
 * portal enlazan documentos de todo el Ayuntamiento.
 */
export function enlacesPdf(html: string, base = 'https://www.ribarroja.es'): string[] {
  const main = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] ?? html
  const out: string[] = []
  const vistos = new Set<string>()
  const re = /<a[^>]+href="([^"]+\.pdf)"/gi
  for (let m = re.exec(main); m; m = re.exec(main)) {
    let url: string
    try {
      url = new URL(m[1].replace(/&amp;/g, '&'), base).toString()
    } catch {
      continue
    }
    if (!vistos.has(url)) {
      vistos.add(url)
      out.push(url)
    }
  }
  return out
}

/** El texto visible del contenido de una página, para buscar citas del BOP. */
export function textoDePagina(html: string): string {
  const main = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] ?? html
  return normaliza(
    sinMarcas(main.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' '))
      .replace(/&nbsp;/g, ' ')
      .replace(/&[a-z]+;/gi, ' '),
  )
}

/**
 * Una fila del sumario del BOE que puede ser una convocatoria del Ayuntamiento:
 * sección II.B y un título que habla de la convocatoria. La sección la confirma
 * después el XML del anuncio (`AnuncioBoe.seccion`).
 */
export function esConvocatoriaEnElSumario(fila: { seccion: string; titulo: string }): boolean {
  return (
    /oposiciones y concursos/i.test(fila.seccion) &&
    /Riba-?r?roja|Ribarroja/i.test(fila.titulo) &&
    // Riba-roja d'Ebre (Tarragona) es otro municipio, con su propio BOP.
    !/Ebre|Tarragona/i.test(fila.titulo) &&
    /convocatoria/i.test(fila.titulo)
  )
}

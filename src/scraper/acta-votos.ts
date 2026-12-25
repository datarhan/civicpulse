/**
 * Votaciones de un acta de pleno de Riba-roja, leídas de su texto (pdftotext).
 *
 * El acta es la única fuente que publica el desglose por grupos con autoridad:
 * «por 13 votos a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1
 * Compromís…) y 7 abstenciones (7 PP) y 1 voto en contra (1 VOX), acordó».
 * Los asuntos de urgencia llevan DOS votaciones —la declaración de urgencia y
 * el fondo— y sólo la de fondo es «cómo votó cada grupo el asunto»: confundirlas
 * es exactamente el tipo de cruce que corrompió rx4hb4-10/-11. Un asunto sin
 * dictaminar lleva igual una votación previa («Previa ratificación de su
 * inclusión en el orden del día…, acordó pasar a continuación al fondo»), y en el
 * acta del 27-07-2026 su fondo no tiene votación transcrita: leerla como fondo
 * publicaría la ratificación como el voto del asunto.
 *
 * Tres cosas del texto real que este parser tiene en cuenta, cada una fijada en
 * `tests/acta-votos.test.ts`:
 *  - Las listas numeradas dentro de un punto («1.- Informe…», «4.- Propuesta de
 *    Acuerdo al Pleno.», «7.» en línea suelta, «3. SERVICIOS PÚBLICOS (SP)») no son
 *    encabezados: sólo cuenta el siguiente número al último (N = anterior + 1) con
 *    el título de un punto (un expediente, «Asuntos de urgencia», «Ruegos y
 *    preguntas»…), haya o no línea en blanco delante (`encabezadosActa`).
 *  - Las urgencias no llevan número propio: van todas bajo «Asuntos de Urgencia».
 *  - El acta a veces no cierra un paréntesis («(11 PSOE y 7 PP y 3 abstenciones
 *    (1 VOX, …)»): el tramo se cierra donde empieza el siguiente sentido de voto.
 *
 * Puro. No decide nada: lo usa `check:votos-acta`, que sólo informa.
 */
import { SPEAKER_GROUPS, type VoteBloc, type VoteByBloc, type VoteDirection } from './pleno-votes'

/**
 * `urgencia`: la declaración de urgencia de un asunto fuera del orden del día.
 * `ratificacion`: cualquier otra votación previa que acuerda «pasar a continuación
 * al fondo» (hoy, la ratificación de un asunto sin dictaminar). `fondo`: el
 * asunto. Sólo `fondo` dice cómo votó cada grupo el asunto.
 */
export type FaseVotacion = 'urgencia' | 'ratificacion' | 'fondo'

export interface VotacionActa {
  itemNumber: number | null
  fase: FaseVotacion
  unanimidad: boolean
  /** Vacío cuando `unanimidad`. Un grupo que no se reconoce va con `bloc: null`. */
  blocs: Array<VoteByBloc & { seats: number }>
  /** Nombres del paréntesis que no casan con ningún SPEAKER_GROUP (y trozos ilegibles). */
  sinMapear: string[]
  /** La cláusula «por … acordó», con el espacio en blanco colapsado. */
  literal: string
}

const ALIAS: Array<[RegExp, VoteBloc]> = [
  [/\bPSOE\b|socialista/i, 'PSOE'],
  [/^\s*PP\b|partido popular|\bpopular\b/i, 'PP'],
  [/\bVOX\b/i, 'VOX'],
  [/EUPV|unides podem|unidas podemos|esquerra unida|podem/i, 'EU-Podem'],
  [/compromís|compromis/i, 'Compromís'],
  [/ciudadanos|\bCs\b/i, 'Ciudadanos'],
]

/** El grupo que nombra el acta, o null: nunca un grupo por descarte (regla 3). */
export function blocDeActa(nombre: string): VoteBloc | null {
  for (const [re, b] of ALIAS) if (re.test(nombre)) return SPEAKER_GROUPS.includes(b) ? b : null
  return null
}

const SENTIDO: Array<[RegExp, VoteDirection]> = [
  [/a favor/i, 'a_favor'],
  [/en contra/i, 'en_contra'],
  [/abstenci/i, 'abstencion'],
]

/**
 * «por … acordó/acuerda» — la cláusula de una votación del pleno. También «adoptó
 * el siguiente acuerdo» (rmtyr, 31-07-2025: la RPT y la aprobación inicial del
 * presupuesto 2025) y «se pronuncia a favor de la urgencia», con que una sesión
 * extraordinaria y urgente vota su propia urgencia (fase `urgencia`, nunca fondo):
 * sin ellos esa sesión entera salía sin votaciones. El verbo va DESPUÉS del
 * recuento: un acuerdo citado en los antecedentes («el Ayuntamiento Pleno… adoptó
 * el siguiente acuerdo: … por 11 votos») lo lleva antes y no casa. La cola nominal
 * se acota: una votación citada en los antecedentes («por 8 votos a favor, 6 en
 * contra y 7 abstenciones y continuar…») no lleva «acordó» cerca y no debe
 * alcanzar el de un párrafo lejano. Sin `\b` al final: en JS «ó» no es carácter
 * de palabra y `acordó\b` no casaría nunca ante «:».
 */
/**
 * La unanimidad y lo que el acta le cuelga antes del verbo: «de los presentes», un
 * inciso entre paréntesis («(la Concejala Sra. … se encontraba ausente…)», 1sqj7is-6)
 * y «, y previa aceptación por el proponente de la enmienda…» (1ue92u4-5, 1du4rf5-7).
 * Fuera del paréntesis no cruza un punto: «ratificado por unanimidad en la mesa de
 * negociación. […] acordó» son dos frases y no una cláusula.
 */
const UNANIME = String.raw`unanimi(?:dad|tat)[^,.:;()]{0,60}?(?:\s*\([^()]{0,200}\)[^,.:;()]{0,40}?)?(?:\s*,?\s*y\s+previa\s+aceptaci[oó]n\s[^.:;]{0,320}?)?`
/**
 * El arranque nominal: «13 votos a favor…», «20 vots a favor…» (valenciano) y «el
 * voto a favor de todos los presentes (…)» (19xkzxw-7).
 */
const NOMINAL = String.raw`(?:\d+\s+vot[oe]?s?\s|el\s+voto\s+a\s+favor\s+de\s+todos\s)[\s\S]{0,700}?`
/**
 * El verbo que cierra. En valenciano, «va acordar» y «acorda». El parser no da el
 * resultado, sólo el reparto; por eso el literal de un rechazo llega hasta donde se
 * ve que lo es: «acordó desestimar la moción», «va acordar desestimar la moció»,
 * «desestima la moción» (otxq2c-6) y «no aprueba el acuerdo» (1qi8axv-4, sin el
 * quórum). No se admite «aprueba» ni «desestima» a secas: son palabras corrientes
 * del cuerpo de un punto y alcanzarían un recuento citado.
 */
const VERBO = String.raw`(?:(?:acord[óo]|acuerda|acorda|va\s+acordar)(?:\s+desestimar\s+la\s+moci[oó]n?)?|adopt[óo]\s+el\s+siguiente\s+acuerdo|se\s+pronuncia\s+a\s+favor\s+de\s+la\s+urgencia|desestima\s+la\s+moci[oó]n|no\s+aprueba\s+el\s+acuerdo)`
/**
 * «por»/«per». Y «miedo»: el acta del 07-07-2025 escribe «miedo 13 votos a favor» en
 * dos mociones (1sk3q3c-14 y -15), errata suya donde iba «por».
 */
const CLAUSULA = new RegExp(
  String.raw`\b(?:p[oe]r|miedo)\s+(${UNANIME}|${NOMINAL})\s*,?\s*(?<![a-záéíóúñ])${VERBO}(?![a-záéíóúñ])`,
  'gi',
)
/** «…, va acordar per unanimitat:» (1qisc4g-3): el verbo va delante y no hay reparto. */
const VA_ACORDAR_UNANIMITAT = /\bva\s+acordar\s+per\s+unanimitat\b/gi
/** «fue aprobada por unanimidad» — el acta anterior, sin «acordó». */
const APROBADA_UNANIMIDAD = /\baprobad[ao]s?\s+por\s+unanimidad[^,.:;]{0,60}/gi

const SENTIDO_RE = String.raw`(?:a favor|en contra|abstenci[oó](?:n(?:e?s)?)?)`
/**
 * Un tramo: «13 votos a favor (…)», «20 vots a favor (…)», «el voto a favor de todos
 * los presentes (…)» —sin cifra propia—. El paréntesis acaba en «)» o, si el acta no
 * lo cierra, donde empieza el siguiente tramo («… y 3 abstenciones (»).
 */
const TRAMO = new RegExp(
  String.raw`(?:(\d+)\s+(?:vot[oe]?s?\s+)?|el\s+voto\s+)(${SENTIDO_RE})(?:\s+de\s+todos\s+los\s+presentes)?\s*\(([^()]*?)(?:\)|(?=(?:\s*,\s*(?:[yi]\s+)?|\s+[yi]\s+)\d+\s+(?:vot[oe]?s?\s+)?${SENTIDO_RE}))`,
  'gi',
)

/**
 * Cualquier «N.» seguido de texto, con o sin separador («2.INTERVENCIÓN, …»). Un
 * dígito pegado al punto sólo vale si abre un expediente («8.26/2024/PGRU»): si
 * no, es una cifra («2.940,81») o un apartado («9.1 SECRETARÍA»).
 */
const NUMERADA = /^\s*(\d{1,2})\s*\.(?:(?=\d+\/\d{4}\/)|(?!\d))(?:\s*[-–]\s*|\s*)(\S.*)$/
/** «8 Asuntos de urgencia.» (otxq2c) y «9- Ruegos y preguntas.» (of2npg): sin el punto. */
const NUMERADA_SIN_PUNTO =
  /^\s*(\d{1,2})\s*[-–]?\s+((?:(?:asuntos?|despacho) de urgencia|ruegos y preguntas).*)$/i
/**
 * «2- RECURSOS HUMANOS, Expediente: …» (rmtyr, ma87e0, 1pe6awk): guion sin punto. */
const NUMERADA_GUION = /^\s*(\d{1,2})\s*[-–]\s*(\S.*)$/
/**
 * Lo que sólo trae el título de un punto del orden del día: un expediente
 * («Expediente», «1926/2026/GEN», «13/2026/PGRU»; con mayúscula, porque «del
 * expediente de imposición» en el cuerpo de un punto no lo es) o uno de los
 * puntos fijos del orden (los de una sesión extraordinaria incluidos: «1.- Ratificar el
 * carácter urgente de la sesión», «1.- Confirmación de asistencia…»).
 */
const EXPEDIENTE = /\b(?:Expediente|EXPEDIENTE)\b|\b\d+\/\d{4}\/[A-Z]{2,}\b/
const PUNTO_FIJO =
  /^(?:(?:asuntos?|despacho) de urgencia|aprobaci[oó]n (?:de(?:l| las?)? )?actas?\b|ruegos y preguntas|dar cuenta\b|daci[oó]n (?:de )?cuenta\b|moci[oó]n?(?![a-záéíóúñ])|ratifica(?:r|ci[oó]n)\b|confirmaci[oó]n de asistencia)/i

export interface OpcionesActa {
  /**
   * Número del primer punto que se espera en el texto (1 por omisión). Sólo para
   * un extracto que empieza a mitad del acta: el acta entera empieza en el 1, y
   * un texto que empezara con una lista «3.» no debe poder saltarse el 1 y el 2.
   */
  desde?: number
}

interface Candidata {
  n: number
  /** Lleva el título de un punto (`EXPEDIENTE` o `PUNTO_FIJO`). */
  titulo: boolean
}

const enBlanco = (linea: string | undefined) => linea == null || linea.replace(/[\s\f]/g, '') === ''

/**
 * Un título partido en varias líneas («5.SECRETARÍA» / «(GESTIÓN» / «PATRIMONIAL),» /
 * «EXPEDIENTE» / «514/2025/GEN,», en hp3y4s; «1- INTERVENCIÓN,» / «Municipal 2024» /
 * «Expediente:», con líneas en blanco entre medias, en 1pe6awk): si la línea del
 * número es corta y va tras una en blanco o es un departamento en mayúsculas, el
 * expediente se busca en sus cuatro líneas no vacías siguientes (dentro de diez).
 */
function candidata(lineas: string[], i: number): Candidata | null {
  const m =
    NUMERADA.exec(lineas[i]) ?? NUMERADA_SIN_PUNTO.exec(lineas[i]) ?? NUMERADA_GUION.exec(lineas[i])
  if (!m) return null
  let titulo = EXPEDIENTE.test(m[2]) || PUNTO_FIJO.test(m[2])
  const enMayusculas = !/[a-záéíóúñü]/.test(m[2])
  if (!titulo && (enBlanco(lineas[i - 1]) || enMayusculas) && m[2].length <= 40) {
    const siguientes: string[] = []
    for (let j = i + 1; j <= i + 10 && siguientes.length < 4 && j < lineas.length; j++) {
      if (!enBlanco(lineas[j])) siguientes.push(lineas[j])
    }
    titulo = EXPEDIENTE.test(siguientes.join(' '))
  }
  return { n: Number(m[1]), titulo }
}

/**
 * Los encabezados de punto, en orden. Una línea lo es si es el siguiente número
 * (N = anterior + 1) y lleva el título de un punto, haya o no línea en blanco
 * delante: pdftotext no siempre la deja, y un encabezado perdido arrastraba todos
 * los puntos siguientes al anterior (10yl550, k4olcs, qz6weg, 1du4rf5, rmtyr).
 *
 * Sin título no hay encabezado, aunque tenga la forma «N.-» tras una línea en
 * blanco: así se leían como puntos la carta de servicios de k4olcs («3. SERVICIOS
 * PÚBLICOS (SP)» … «27.») y los apartados de un informe en 1pe6awk («3.- Cabe
 * reseñar…», «4.- El informe emitido…»), y sus votaciones iban al punto que no era.
 * Un punto sin título queda sin número —«no encontrada» en `check:votos-acta`—,
 * que se ve; una votación en el punto equivocado no.
 */
export function encabezadosActa(
  texto: string,
  opciones: OpcionesActa = {},
): Array<{ n: number; at: number }> {
  const lineas = texto.split('\n')
  const out: Array<{ n: number; at: number }> = []
  let ultimo = (opciones.desde ?? 1) - 1
  let at = 0
  lineas.forEach((linea, i) => {
    const c = candidata(lineas, i)
    if (c?.titulo && c.n === ultimo + 1) {
      ultimo = c.n
      out.push({ n: c.n, at })
    }
    at += linea.length + 1
  })
  return out
}

function faseDe(texto: string, at: number, fin: number): FaseVotacion {
  if (/a\s+favor\s+de\s+la\s+urgencia$/i.test(texto.slice(at, fin))) return 'urgencia'
  const despues = texto.slice(fin, fin + 80).replace(/\s+/g, ' ')
  if (
    !/^\s*(?:pasar\s+a\s+continuaci[oó]n\s+al\s+fondo|passar\s+a\s+continuaci[oó]\s+al\s+fons)/i.test(
      despues,
    )
  )
    return 'fondo'
  const antes = texto.slice(Math.max(0, at - 500), at).replace(/\s+/g, ' ')
  return /declaraci[oó]n? (?:de|d['’]) ?(?:la )?urg[eè]ncia/i.test(antes)
    ? 'urgencia'
    : 'ratificacion'
}

/**
 * Si un trozo sin cifra nombra UN grupo y nada más. «VOX y PP» son dos, y «VOX y un
 * concejal no adscrito» también, aunque el segundo no sea un grupo que se reconozca:
 * con una conjunción dentro no se atribuye nada.
 */
const nombraUnSoloGrupo = (trozo: string) =>
  blocDeActa(trozo.trim()) != null && !/\s[yie]\s/i.test(trozo)

/** Marca en `sinMapear` de una cláusula no unánime de la que no se leyó ningún grupo. */
export const SIN_DESGLOSE = '(cláusula sin desglose legible)'

/** El pie de cada página («URL https://…verifyDocs.jsp Identificador MicM e0JW … zBc=»), que pdftotext mete donde caiga (otxq2c-4, 1wqaaog-4). */
const PIE_DE_PAGINA = /URL\s+https?:\S+\s+Identificador\s+(?:\S{4}\s+){6}\S{3}=/g
/** Una nota dentro del paréntesis: «(6 PP (estando ausente … el Sr. …) y 1 Compromís…)» (hp3y4s-7). */
const NOTA_ANIDADA = /(\([^()]*)\((?!\s*\d)[^()]*\)(?=[^()]*\))/g
/** Lo que el acta declara por sentido, con o sin paréntesis detrás. */
const DECLARADO = new RegExp(String.raw`(\d+)\s+(?:vot[oe]?s?\s+)?(${SENTIDO_RE})`, 'gi')
const ROTULO: Record<string, string> = {
  a_favor: 'a favor',
  en_contra: 'en contra',
  abstencion: 'abstención',
}

/**
 * Los sentidos cuyos escaños leídos no suman lo que el acta declara. Un reparto que
 * perdía un grupo salía como leído entero y nada lo decía (cinco, el 25-12-2026).
 */
function descuadres(plano: string, blocs: VotacionActa['blocs']): string[] {
  const declarado = new Map<VoteDirection, number>()
  for (const m of plano.matchAll(DECLARADO)) {
    const d = SENTIDO.find(([re]) => re.test(m[2]))![1]
    declarado.set(d, (declarado.get(d) ?? 0) + Number(m[1]))
  }
  const arranque = /^\s*(\d+)\s+vot[oe]?s?\s/i.exec(plano)
  const conSentido = new RegExp(String.raw`^\s*\d+\s+vot[oe]?s?\s+${SENTIDO_RE}`, 'i')
  if (arranque && !conSentido.test(plano)) return [`(${arranque[1]} votos sin sentido legible)`]
  return [...declarado].flatMap(([d, n]) => {
    const leidos = blocs.reduce((s, b) => s + (b.direction === d ? (b.seats ?? 0) : 0), 0)
    return leidos === n ? [] : [`(${ROTULO[d]}: el acta declara ${n} y se leen ${leidos})`]
  })
}

function blocsDe(clausula: string): Pick<VotacionActa, 'blocs' | 'sinMapear'> {
  const blocs: VotacionActa['blocs'] = []
  const sinMapear: string[] = []
  const plano = clausula
    .replace(PIE_DE_PAGINA, ' ')
    .replace(/\s+/g, ' ')
    .replace(NOTA_ANIDADA, '$1')
  for (const t of plano.matchAll(TRAMO)) {
    const direction = SENTIDO.find(([re]) => re.test(t[2]))![1]
    // «…, 1 EUPV- Unides Podem, y 1 VOX)» (qz6weg, punto 10): la «y» tras la coma
    // también separa, o «y 1 VOX» se quedaría sin número delante.
    // En valenciano separa «i», y el acta la pega a la cifra: «(7 PP i1 VOX)» (1080zow-4).
    // Y a veces falta la coma: «7 PP 1 Compromís» (brxx5g-11).
    const partes = t[3]
      .split(/\s*,\s*(?:[yi]\s*(?=\d))?|\s+[yi]\s*(?=\d)|\s+(?=\d+\s+[A-ZÁÉÍÓÚÑ])/)
      .filter((x) => x.trim())
    for (const parte of partes) {
      let pm = /^\s*(\d+)\s+(.+?)\s*$/.exec(parte)
      // «1 abstención ( EUPV – Unides Podem per Riba-roja)» (19xkzxw-7): un solo grupo
      // sin cifra toma la del tramo. Con dos o más no se reparte: se declaran.
      if (!pm && partes.length === 1 && t[1] != null && nombraUnSoloGrupo(parte)) {
        pm = /^(\d+)\s+(.+)$/.exec(`${t[1]} ${parte.trim()}`)
      }
      if (!pm) {
        // Un trozo sin número no se pega a ningún grupo: se declara.
        sinMapear.push(parte.trim())
        continue
      }
      const bloc = blocDeActa(pm[2])
      if (bloc == null) sinMapear.push(pm[2])
      blocs.push({ bloc, direction, seats: Number(pm[1]) })
    }
  }
  // Una cláusula nominal sin ningún tramo legible no es «nadie votó»: se declara.
  if (blocs.length === 0) sinMapear.push(SIN_DESGLOSE)
  else sinMapear.push(...descuadres(plano, blocs))
  return { blocs, sinMapear }
}

interface Hallada {
  at: number
  fin: number
  votacion: VotacionActa
}

export function parseVotacionesActa(texto: string, opciones: OpcionesActa = {}): VotacionActa[] {
  return halladasDe(texto, encabezadosActa(texto, opciones)).map((h) => h.votacion)
}

function halladasDe(texto: string, heads: Array<{ n: number; at: number }>): Hallada[] {
  const puntoEn = (at: number) => [...heads].reverse().find((h) => h.at < at)?.n ?? null

  const halladas: Hallada[] = []
  for (const m of texto.matchAll(CLAUSULA)) {
    const at = m.index!
    const fin = at + m[0].length
    const literal = m[0].replace(/\s+/g, ' ').trim()
    const unanimidad = /^p[oe]r\s+unanimi(?:dad|tat)/i.test(literal)
    const { blocs, sinMapear } = unanimidad ? { blocs: [], sinMapear: [] } : blocsDe(m[1])
    halladas.push({
      at,
      fin,
      votacion: {
        itemNumber: puntoEn(at),
        fase: faseDe(texto, at, fin),
        unanimidad,
        blocs,
        sinMapear,
        literal,
      },
    })
  }
  for (const m of [
    ...texto.matchAll(APROBADA_UNANIMIDAD),
    ...texto.matchAll(VA_ACORDAR_UNANIMITAT),
  ]) {
    const at = m.index!
    const fin = at + m[0].length
    if (halladas.some((h) => at < h.fin && fin > h.at)) continue
    halladas.push({
      at,
      fin,
      votacion: {
        itemNumber: puntoEn(at),
        fase: 'fondo',
        unanimidad: true,
        blocs: [],
        sinMapear: [],
        literal: m[0].replace(/\s+/g, ' ').trim(),
      },
    })
  }
  return halladas.sort((a, b) => a.at - b.at)
}

/**
 * Qué se sabe de la votación de fondo de un punto. `votado`: se leyó al menos una.
 * `sin-votacion-declarada`: el acta dice por qué no la hay («se deja sobre la mesa»).
 * `sin-fondo-esperado`: el punto es de una clase que no se vota (dación de cuenta,
 * ruegos y preguntas, ratificar la urgencia de la sesión, el contenedor de urgencias…).
 * `sin-leer`: nada de lo anterior — lo mira una persona. No es «no se votó»: es «no
 * se leyó votación ni motivo», y un centinela nunca es un valor (regla 3).
 */
export const DESENLACES_COMPLETITUD = [
  'votado',
  'sin-votacion-declarada',
  'sin-fondo-esperado',
  'sin-leer',
] as const
export type DesenlaceCompletitud = (typeof DESENLACES_COMPLETITUD)[number]

export interface PuntoActa {
  itemNumber: number
  /** Las primeras líneas del punto, en una, recortadas: para que una persona lo reconozca. */
  titulo: string
  desenlace: DesenlaceCompletitud
  /** La frase del acta (declarada) o la clase de punto (sin fondo esperado). */
  motivo?: string
  /**
   * Tramos del texto del punto que parecen una votación y que ninguna cláusula
   * leída cubre: la fórmula «El Pleno, tras el debate…», un desglose con paréntesis
   * («20 vots a favor (11 PSOE…») o un «El Pleno… por unanimidad». No pasan por el
   * verbo que cierra la cláusula, que es lo que al parser se le escapa. Un indicio
   * no es una votación: una cita en los antecedentes también lo deja. Y no ve un
   * recuento sin paréntesis ni fórmula.
   */
  indicios: number
  /** Votaciones leídas del punto con algo en `sinMapear`: se leyeron, pero no enteras. */
  repartosIncompletos: number
}

export interface CompletitudActa {
  puntos: PuntoActa[]
  /** No se numeró ningún punto: no hay nada que dar por completo. */
  sinEncabezados: boolean
  /** Hay algo que una persona tiene que mirar antes de dar el acta por leída. */
  aRevisar: boolean
}

/**
 * «El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, …»
 * (y «El Ple, després del debat…»): la fórmula con que el acta abre una votación.
 * Vale aunque lo que siga no sea «N votos a favor (» ni «por unanimidad» —«por el
 * voto a favor de todos los presentes (…)», 19xkzxw-7—. «En el Pleno, tras el
 * debate…, se procedió a dar cuenta» es la de una dación y no cuenta.
 */
const FORMULA =
  /(?<!\bEn\s)\bEl\s+Ple(?:no)?\s*,\s*(?:tras\s+el\s+debate|despr[eé]s\s+del\s+debat)\b/gi
/** Un desglose con paréntesis, o «El Pleno… por unanimidad», fuera de la fórmula. */
const RECUENTO =
  /\b\d+\s+vot[oe]?s?\s+a\s+favor\s*\(|\bEl\s+Ple(?:no)?\b[^.]{0,160}?\bp[oe]r\s+unanimi(?:dad|tat)/gi
/** Hasta dónde puede quedar, tras la fórmula, el «por» de su cláusula («…previa aceptación por el proponente…, por unanimidad»). */
const ALCANCE_FORMULA = 400
/** El acta DICE que el punto no se vota. «Pide dejar sobre la mesa» no lo dice. */
const SOBRE_LA_MESA =
  /[^.\n]*(?:(?:se\s+deja|queda)\s+sobre\s+la\s+mesa|se\s+retira\s+(?:el\s+(?:asunto|punto)|del\s+orden\s+del\s+d[ií]a))[^.]*\.?/i
const SIN_FONDO =
  /dar\s+cuenta|daci[oó]n\s+(?:de\s+)?cuenta|ruegos\s+y\s+preguntas|confirmaci[oó]n\s+de\s+asistencia|(?:asuntos?|despacho)\s+de\s+urgencia|ratifica(?:r|ci[oó]n)\s+(?:el\s+car[aá]cter\s+urgente|del\s+orden\s+del\s+d[ií]a)|toma\s+de\s+(?:raz[oó]n|posesi[oó]n)/i

/**
 * Tramos del punto que parecen una votación y que ninguna cláusula leída cubre.
 * Una fórmula sin cláusula leída a continuación cuenta uno, y los recuentos que le
 * siguen dentro de su alcance son esa misma votación, no otra.
 */
function indiciosDe(cuerpo: string, base: number, halladas: Hallada[]): number {
  const sueltas: number[] = []
  for (const m of cuerpo.matchAll(FORMULA)) {
    const at = base + m.index!
    if (!halladas.some((x) => x.at >= at && x.at - at <= ALCANCE_FORMULA)) sueltas.push(at)
  }
  let n = sueltas.length
  for (const m of cuerpo.matchAll(RECUENTO)) {
    const at = base + m.index!
    const fin = at + m[0].length
    if (halladas.some((x) => at < x.fin && fin > x.at)) continue
    if (sueltas.some((f) => fin > f && at - f <= ALCANCE_FORMULA)) continue
    n += 1
  }
  return n
}

/**
 * De cada punto que numera `encabezadosActa`, si tiene votación de fondo leída o
 * un motivo para no tenerla. Puro; no decide nada: `check:votos-acta` lo imprime.
 *
 * Existe porque el parser acierta donde lee y calla donde no: de la sesión del
 * 31-07-2025 devolvía cero votaciones (ver `CLAUSULA`) y nada lo decía. No es una
 * cuenta independiente del parser ni prueba que un acta esté completa: `votado`
 * sale de lo que él leyó —incluido un «aprobada por unanimidad» que puede ser una
 * cita—, y los puntos, de sus encabezados: uno que no se numera no sale, y por eso
 * `sinEncabezados` se dice aparte. Lo que añade son los `indicios`.
 */
export function completitudActa(texto: string, opciones: OpcionesActa = {}): CompletitudActa {
  const heads = encabezadosActa(texto, opciones)
  const halladas = halladasDe(texto, heads)
  const puntos = heads.map((h, i): PuntoActa => {
    const fin = heads[i + 1]?.at ?? texto.length
    const cuerpo = texto.slice(h.at, fin)
    const titulo = cuerpo
      .split('\n')
      .filter((l) => !enBlanco(l))
      .slice(0, 3)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160)
    const indicios = indiciosDe(cuerpo, h.at, halladas)
    const repartosIncompletos = halladas.filter(
      (x) => x.votacion.itemNumber === h.n && x.votacion.sinMapear.length > 0,
    ).length
    const base = { itemNumber: h.n, titulo, indicios, repartosIncompletos }
    if (halladas.some((x) => x.votacion.itemNumber === h.n && x.votacion.fase === 'fondo')) {
      return { ...base, desenlace: 'votado' }
    }
    // Con un indicio en el punto, la frase no basta: puede haberse votado después.
    const mesa = indicios === 0 ? SOBRE_LA_MESA.exec(cuerpo) : null
    if (mesa) {
      const motivo = mesa[0].replace(/\s+/g, ' ').trim().slice(0, 200)
      return { ...base, desenlace: 'sin-votacion-declarada', motivo }
    }
    const clase = SIN_FONDO.exec(titulo)
    if (clase) return { ...base, desenlace: 'sin-fondo-esperado', motivo: clase[0] }
    return { ...base, desenlace: 'sin-leer' }
  })
  const sinEncabezados = puntos.length === 0
  return {
    puntos,
    sinEncabezados,
    aRevisar:
      sinEncabezados ||
      puntos.some((p) => p.desenlace === 'sin-leer' || p.indicios > 0 || p.repartosIncompletos > 0),
  }
}

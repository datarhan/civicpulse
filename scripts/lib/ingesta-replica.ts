/**
 * Leer una réplica del cuerpo de su issue, para las cinco ingestas de réplicas y
 * la de votos de pleno, que lee su formulario con las mismas reglas.
 *
 * Lo que se aprueba es el extracto que sale de aquí, y no el issue: se enseña en
 * un comentario con su huella, y publicar es confirmar esa huella (abajo, «El
 * extracto y su confirmación»).
 *
 * Antes hay un filtro: GitHub pinta el issue y esto lee el texto en crudo, y donde
 * las dos lecturas pueden diferir no se sigue. Sólo pasa el texto corriente. Un
 * comentario HTML, que no se ve, movía el corte de un campo; un rótulo repetido o
 * escrito dentro de la réplica se hacía pasar por otro campo. Hasta el 22-12-2026
 * lo cortaba un `awk` copiado en cada workflow, que además acababa la réplica en
 * silencio en la primera línea que empezara por «### » o a las 40 o 60 líneas.
 *
 * Los rótulos son los de `.github/ISSUE_TEMPLATE/`, en su orden:
 * `tests/ingesta-replica.test.ts` compara las dos listas.
 *
 * Sin red y sin escribir nada: eso es de `scripts/ingesta-replica.ts`.
 */
import { createHash } from 'node:crypto'

import { VALE, type Vale } from './voto-formulario'

/**
 * Se enseña a quien envió la réplica. La línea va aparte y no en el mensaje: el
 * mensaje también sale por la consola de Actions, y la línea la escribe otro.
 */
export class ReplicaIlegible extends Error {
  constructor(
    mensaje: string,
    readonly linea?: { numero: number; texto: string },
  ) {
    super(mensaje)
  }
}

interface Campo {
  rotulo: string
  /** Con qué nombre lo lee el workflow; sin él, el campo no se publica. */
  salida?: string
  /** Las casillas que pinta el formulario: bajo su rótulo no puede haber otra cosa. */
  casillas?: readonly string[]
  /**
   * `linea` (por defecto) es un valor de una línea. `parrafos` conserva el texto
   * como se escribió, `seguido` lo junta en un párrafo y `lineas` quita las
   * líneas en blanco: lo que cada orden ha recibido siempre.
   */
  forma?: 'parrafos' | 'seguido' | 'lineas'
  obligatorio?: true
  /** Si es un dato y no prosa, qué dato: cualquier otra cosa se rechaza. */
  vale?: Vale
}

const URL_FUENTE: Campo = { rotulo: 'URL de la fuente (opcional)', salida: 'source_url' }
const TEXTO = 'Texto literal de la réplica (verbatim, ≥20 caracteres)'
const CITA = 'Cita literal de la réplica (verbatim, ≥20 caracteres)'
/** Sin `obligatorio`: hay issues de antes del campo, y la orden lo pide si hace falta. */
const MINISTERIO: Campo = { rotulo: 'Qué ministerio', salida: 'ministerio' }

/** Por plantilla (nombre del fichero, sin extensión). */
export const FORMULARIOS: Record<string, readonly Campo[]> = {
  'finding-response': [
    { rotulo: 'ID del hallazgo', salida: 'finding_id', obligatorio: true },
    { rotulo: 'Grupo que responde', salida: 'party', obligatorio: true },
    { rotulo: 'Portavoz o firmante (opcional)' },
    { rotulo: CITA, salida: 'quote', forma: 'seguido', obligatorio: true },
    URL_FUENTE,
  ],
  'journalist-report-response': [
    { rotulo: 'ID del informe', salida: 'report_id', obligatorio: true },
    { rotulo: 'Quién responde', salida: 'from', obligatorio: true },
    { rotulo: 'Nombre que se publica (sólo si eliges «aludido»)', salida: 'nombre' },
    { rotulo: 'Portavoz o firmante (opcional)' },
    { rotulo: CITA, salida: 'quote', forma: 'seguido', obligatorio: true },
    URL_FUENTE,
  ],
  'eficiencia-finding-response': [
    { rotulo: 'ID de la ficha', salida: 'finding_id', obligatorio: true },
    { rotulo: 'Quién responde', salida: 'respondente', obligatorio: true },
    MINISTERIO,
    { rotulo: 'Firmante (opcional)' },
    { rotulo: TEXTO, salida: 'quote', forma: 'seguido', obligatorio: true },
    URL_FUENTE,
  ],
  'resultado-response': [
    { rotulo: 'ID del servicio', salida: 'servicio_id', obligatorio: true },
    { rotulo: 'ID del resultado', salida: 'resultado_id', obligatorio: true },
    { rotulo: 'Periodo de la cifra que se contesta', salida: 'periodo', obligatorio: true },
    { rotulo: 'Quién responde', salida: 'respondente', obligatorio: true },
    MINISTERIO,
    URL_FUENTE,
    { rotulo: 'Fecha de la réplica (opcional)', salida: 'recibida' },
    { rotulo: TEXTO, salida: 'quote', forma: 'parrafos', obligatorio: true },
  ],
  'queja-response': [
    { rotulo: 'ID de la queja', salida: 'qid', obligatorio: true },
    { rotulo: 'Rol del firmante', salida: 'role', obligatorio: true },
    { rotulo: 'Nombre del firmante', salida: 'firmante', obligatorio: true },
    {
      rotulo: 'Texto de la respuesta (verbatim)',
      salida: 'text',
      forma: 'lineas',
      obligatorio: true,
    },
    { rotulo: 'URL de fuente primaria (opcional)', salida: 'url' },
    {
      rotulo: 'Confirmaciones',
      casillas: [
        'Confirmo que el texto es verbatim y que autorizo su publicación sin edición.',
        'El firmante asume la responsabilidad sobre la veracidad de los hechos.',
      ],
    },
  ],
  'pleno-vote': [
    { rotulo: 'ID del pleno', salida: 'pleno_id', vale: VALE.pleno, obligatorio: true },
    {
      rotulo: 'Número de punto en el orden del día',
      salida: 'item',
      vale: VALE.punto,
      obligatorio: true,
    },
    {
      rotulo: 'Resultado de la votación',
      salida: 'outcome',
      vale: VALE.resultado,
      obligatorio: true,
    },
    {
      rotulo: 'Título del acuerdo (verbatim)',
      salida: 'title',
      forma: 'seguido',
      obligatorio: true,
    },
    {
      rotulo: 'Votos por grupo',
      salida: 'votes',
      forma: 'lineas',
      vale: VALE.votos,
      obligatorio: true,
    },
    {
      rotulo: 'URL del acta oficial',
      salida: 'source_url',
      vale: VALE.fuente,
      obligatorio: true,
    },
    {
      rotulo: 'Día en que consultaste ese documento (AAAA-MM-DD)',
      salida: 'consultado',
      vale: VALE.dia,
      obligatorio: true,
    },
    { rotulo: 'Departamento / concejalía (opcional)', salida: 'department', vale: VALE.area },
    { rotulo: 'Expediente (opcional)', salida: 'expediente', vale: VALE.expediente },
  ],
}

/** Las etiquetas que pone cada plantilla y que enrutan su ingesta: las del `if` de su trabajo. */
export const ETIQUETAS: Record<string, readonly string[]> = {
  'finding-response': ['derecho-replica', 'hallazgo'],
  'journalist-report-response': ['derecho-replica', 'periodista'],
  'eficiencia-finding-response': ['derecho-replica', 'eficiencia'],
  'resultado-response': ['derecho-replica', 'resultado'],
  'queja-response': ['queja-response'],
  'pleno-vote': ['pleno-vote'],
}

const PLAZO =
  'este formulario ya no recoge plazos: un plazo sólo entra cuando quien mantiene el sitio publica la votación a mano, con su cláusula copiada del acta'
/** Rótulos que tuvo una plantilla y ya no: por qué, si llega uno en un issue de entonces. */
const RETIRADOS: Record<string, Readonly<Record<string, string>>> = {
  'pleno-vote': {
    'Plazo de ejecución (opcional, ISO YYYY-MM-DD)': PLAZO,
    'Cita literal del plazo (obligatoria si hay fecha, ≥20 caracteres)': PLAZO,
    'Nota editorial (opcional)': 'este formulario ya no recoge una nota editorial',
  },
}

/** Los saltos de línea que manda el navegador (CRLF), como los demás. */
export const normaliza = (cuerpo: string) => cuerpo.replace(/\r\n?/g, '\n').trim()

/** Lo que mete una línea en una cita o en una lista, a cualquier profundidad. */
const CONTENEDOR = /^(?:[ \t]|>|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t]))+/
const sinContenedor = (linea: string) => linea.replace(CONTENEDOR, '')

/**
 * ¿Puede ser código por su sangría? Cuatro espacios seguidos, o un tabulador, en
 * cualquier punto antes del texto. También es así una lista anidada a cuatro
 * espacios, que no es código: en la duda, no pasa.
 */
const sangradaComoCodigo = (linea: string) =>
  linea.trim() !== '' && / {4}|\t/.test(linea.match(CONTENEDOR)?.[0] ?? '')

/**
 * ¿Subraya esta línea a la de encima? Se mira sin quitar marcas de lista: «- » es
 * a la vez un punto de lista vacío y un subrayado, y bajo un párrafo es lo segundo.
 */
const SUBRAYADO = /^[\s>]*(?:-+|=+)[ \t]*$/

/**
 * Lo que un texto corriente no necesita y GitHub puede no enseñar, o enseñar de
 * otra manera. Se rechaza por su sintaxis y no por una lista de trucos conocidos,
 * y en la duda se rechaza: una réplica rechazada cuesta volver a enviarla; una
 * publicada que no es la que se leyó no se puede retirar sin más.
 */
const EN_EL_TEXTO: readonly [RegExp, string][] = [
  [/<!--/, 'un comentario HTML («<!--»)'],
  // Todo «<» que pueda abrir algo, salvo un enlace o un correo y nada más que eso.
  [
    /<(?!https?:\/\/[^\s<>]+>|[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+>)[!?/a-z]/i,
    'un «<» que puede abrir una etiqueta HTML',
  ],
  // Una definición no se pinta, y su rótulo y su destino pueden ir en varias líneas.
  [/\]:/, 'una definición de enlace o una nota al pie («[x]: …»)'],
  // El destino, el título y el texto alternativo no se leen en la página.
  [/\][([]/, 'un enlace o una imagen con formato («[x](…)»)'],
  [/&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i, 'un carácter escrito como código («&…;»)'],
  [/\$[^$]*\$/, 'una fórmula («$…$»)'],
  // Con una virgulilla o con dos, GitHub tacha.
  [/~~|~[^\s~](?:[^~]*[^\s~])?~/, 'un texto tachado («~~x~~»)'],
  // Empuja el resto de la línea fuera de lo que se ve.
  [/[^\S\n]{8,}/, 'muchos espacios seguidos'],
  [
    /(?!\n|\t|\u{FE0F})[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\u{2800}]/u,
    'un carácter que no se ve, de los que deja copiar de un PDF',
  ],
]
/** Lo mismo, línea a línea y ya fuera de citas y listas. */
const EN_LA_LINEA: readonly [RegExp, string][] = [
  // Una línea larga de código no se parte: su final queda fuera de la vista.
  [/^(?:`{3}|~{3})/, 'un bloque de código («```»)'],
  // Sólo el formulario pone títulos: uno que se le parezca, con una letra de otro
  // alfabeto, se leería como un campo más.
  [/^#/, 'una línea que empieza por «#»'],
  [/^\[[ x]\](?:\s|$)/i, 'una casilla de tareas'],
  [/^\[!/, 'un aviso («[!…]»)'],
  // Las celdas que sobran en una fila no se pintan.
  [/^(?=.*-)(?=.*[|:])[\s|:-]+$/, 'una tabla'],
]

/** El número con que empieza una línea de lista, dentro o no de citas y viñetas. */
const NUMERADA = /^(?:[\s>]|[-*+](?=\s))*(\d{1,9})([.)])(?=\s|$)(.*)$/

/**
 * ¿Enseña GitHub otro número? En una lista sólo cuenta el primero: «3., 5.» se
 * lee «3., 4.». Devuelve una función que se llama con cada línea, en orden.
 */
function numeracion(): (linea: string) => boolean {
  let siguiente: { signo: string; numero: number } | null = null
  let blanca = true
  return (linea) => {
    const m = linea.match(NUMERADA)
    const tras = blanca
    blanca = linea.trim() === ''
    if (!m) {
      // Un párrafo aparte, sin sangría, acaba la lista.
      if (tras && /^[^\s>*+-]/.test(linea)) siguiente = null
      return false
    }
    const numero = Number(m[1])
    const cambia =
      String(numero) !== m[1] ||
      NUMERADA.test(m[3]) ||
      (siguiente?.signo === m[2] && siguiente.numero !== numero)
    siguiente = { signo: m[2], numero: numero + 1 }
    return cambia
  }
}

const rechaza = (que: string, lineas: string[], i: number): never => {
  throw new ReplicaIlegible(
    `el texto lleva ${que}, y quien lo revisa podría no verlo como está escrito`,
    { numero: i + 1, texto: lineas[i] },
  )
}

/** Lanza por lo que puede ir en varias líneas. */
function exigirTexto(lineas: string[]): void {
  // Nada se quita antes de mirar: una línea con sólo un espacio de ancho cero no
  // es para GitHub una línea en blanco, y sin él la comprobación vería otra cosa.
  const texto = lineas.join('\n')
  for (const [patron, que] of EN_EL_TEXTO) {
    const m = patron.exec(texto)
    if (!m) continue
    // El que no se ve hay que decirlo: en la línea citada no se encuentra.
    const cual =
      [...m[0]].length === 1
        ? ` (U+${m[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`
        : ''
    rechaza(`${que}${cual}`, lineas, texto.slice(0, m.index).split('\n').length - 1)
  }
}

/** Lanza línea a línea. `suyas` son las que pone el formulario. */
function exigirLineas(lineas: string[], suyas: ReadonlySet<number>): void {
  const no = (que: string, i: number) => rechaza(que, lineas, i)
  const cambiaDeNumero = numeracion()
  lineas.forEach((cruda, i) => {
    if (suyas.has(i)) return
    const linea = sinContenedor(cruda)
    for (const [patron, que] of EN_LA_LINEA) if (patron.test(linea)) no(que, i)
    if (sangradaComoCodigo(cruda)) no('una línea sangrada con cuatro espacios o un tabulador', i)
    if (cambiaDeNumero(cruda)) no('una lista numerada con números salteados', i)
    // Con «---» o «===» debajo, un párrafo entero se pinta como título.
    if (
      i > 0 &&
      /[^\s>]/.test(lineas[i - 1]) &&
      (SUBRAYADO.test(cruda) || /^(?:-+|=+)\s*$/.test(linea))
    )
      no('guiones o iguales justo debajo de un texto, que lo convierten en título', i)
  })
}

const daForma = (lineas: string[], forma: Campo['forma']): string => {
  if (forma === 'parrafos')
    return lineas
      .slice(lineas.findIndex((l) => l.trim()))
      .join('\n')
      .trimEnd()
  if (forma === 'seguido') return lineas.join(' ').replace(/\s+/g, ' ').trim()
  return lineas.filter((l) => l.trim()).join('\n')
}

/**
 * Los campos de una réplica, por su nombre de salida; en blanco, ''.
 * Lanza `ReplicaIlegible` si el cuerpo no es el que escribe el formulario.
 */
export function leerReplica(cuerpo: string, plantilla: string): Record<string, string> {
  if (!Object.hasOwn(FORMULARIOS, plantilla))
    throw new Error(`formulario desconocido: ${plantilla}`)
  const campos = FORMULARIOS[plantilla]
  const lineas = normaliza(cuerpo).split('\n')
  const retirados = RETIRADOS[plantilla] ?? {}
  lineas.forEach((texto, i) => {
    const rotulo = texto.slice('### '.length)
    if (texto.startsWith('### ') && Object.hasOwn(retirados, rotulo))
      throw new ReplicaIlegible(retirados[rotulo], { numero: i + 1, texto })
  })
  exigirTexto(lineas)
  const donde = campos.map(() => -1)
  let ultimo = -1
  lineas.forEach((texto, i) => {
    const c = campos.findIndex(({ rotulo }) => texto === `### ${rotulo}`)
    if (c < 0) return
    const linea = { numero: i + 1, texto }
    const { rotulo } = campos[c]
    if (donde[c] >= 0)
      throw new ReplicaIlegible(
        `el rótulo «${rotulo}» del formulario aparece más de una vez`,
        linea,
      )
    if (c < ultimo)
      throw new ReplicaIlegible(`el rótulo «${rotulo}» no está donde lo pone el formulario`, linea)
    donde[c] = i
    ultimo = c
  })
  const tramo = (c: number): number[] => {
    if (donde[c] < 0) return []
    const fin = donde.find((d) => d > donde[c]) ?? lineas.length
    return Array.from({ length: fin - donde[c] - 1 }, (_, k) => donde[c] + 1 + k)
  }

  // Lo que pone el formulario y no quien replica: rótulos y casillas.
  const suyas = new Set(donde.filter((d) => d >= 0))
  campos.forEach(({ casillas }, c) => {
    for (const i of casillas ? tramo(c) : [])
      if (casillas!.some((x) => /^- \[[ x]\] /i.test(lineas[i]) && lineas[i].slice(6) === x))
        suyas.add(i)
  })
  exigirLineas(lineas, suyas)

  const primero = donde.find((d) => d >= 0) ?? lineas.length
  const antes = lineas.findIndex((l, i) => i < primero && l.trim())
  if (antes >= 0)
    throw new ReplicaIlegible('hay texto antes del primer campo del formulario', {
      numero: antes + 1,
      texto: lineas[antes],
    })

  const salidas: Record<string, string> = {}
  const faltan: string[] = []
  campos.forEach((campo, c) => {
    const escritas = tramo(c).filter((i) => lineas[i].trim())
    // «_No response_» es lo que escribe GitHub bajo un campo en blanco.
    const vacio =
      escritas.length === 0 || (escritas.length === 1 && lineas[escritas[0]] === '_No response_')
    const deMas = campo.casillas ? escritas.find((i) => !suyas.has(i)) : escritas[1]
    if (!vacio && !campo.forma && deMas !== undefined)
      throw new ReplicaIlegible(
        campo.casillas
          ? `bajo «${campo.rotulo}» sólo van las casillas del formulario`
          : `el campo «${campo.rotulo}» tiene más de una línea`,
        { numero: deMas + 1, texto: lineas[deMas] },
      )
    if (!campo.salida) return
    if (vacio && campo.obligatorio) faltan.push(`«${campo.rotulo}»`)
    const valor = vacio
      ? ''
      : campo.forma
        ? daForma(
            tramo(c).map((i) => lineas[i]),
            campo.forma,
          )
        : lineas[escritas[0]].replace(/\s+/g, ' ').trim()
    if (!vacio && campo.vale && !campo.vale.es(valor))
      throw new ReplicaIlegible(`el campo «${campo.rotulo}» no es ${campo.vale.que}`, {
        numero: escritas[0] + 1,
        texto: escritas.map((i) => lineas[i]).join('\n'),
      })
    salidas[campo.salida] = campo === MINISTERIO && valor === 'no aplica' ? '' : valor
  })
  if (faltan.length > 0)
    throw new ReplicaIlegible(`faltan campos obligatorios: ${faltan.join(', ')}`)
  return salidas
}

/*
 * El extracto y su confirmación.
 *
 * Hasta el 23-12-2026 la etiqueta «publicar» publicaba sin que quien la ponía
 * hubiera visto lo que se iba a escribir, y lo sostenían una lista de sintaxis
 * prohibida y las fechas de edición del issue. Ahora la etiqueta sólo enseña el
 * extracto; publica quien confirma su código. Con eso sobran las fechas: da igual
 * cuándo se editó el issue si lo que se escribe es, letra a letra, lo enseñado.
 *
 * El código sale de la huella y de un número al azar que se sortea cada vez que se
 * enseña. Los primeros dígitos de la huella solos los elige quien escribe el texto:
 * probando, da con dos que empiecen igual, y quien aprueba vería el mismo código.
 */

/** Un bloque de código que ninguna línea del contenido puede cerrar. */
export function bloque(contenido: string): string {
  const mas = Math.max(2, ...[...contenido.matchAll(/`+/g)].map((m) => m[0].length))
  const valla = '`'.repeat(mas + 1)
  return `${valla}text\n${contenido}\n${valla}`
}

/**
 * SHA-256 de lo que se publicaría: el formulario, el issue y cada campo con su
 * nombre, en el orden del formulario. JSON separa los campos sin ambigüedad.
 */
export function huella(campos: Record<string, string>, plantilla: string, issue: number): string {
  const pares = FORMULARIOS[plantilla].flatMap(({ salida }) => {
    if (!salida) return []
    if (typeof campos[salida] !== 'string') throw new Error(`falta el campo ${salida}`)
    return [[salida, campos[salida]]]
  })
  return createHash('sha256')
    .update(JSON.stringify(['civicpulse/extracto/1', plantilla, issue, pares]))
    .digest('hex')
}

const INICIO = '**Todavía no se ha publicado nada.**'
const FINAL =
  /\nSHA-256 de este extracto: `([0-9a-f]{64})`\n\nNúmero al azar de este extracto: `([0-9a-f]{32})`\s*$/

/** Lo más largo que admite GitHub en un comentario. */
export const MAX_COMENTARIO = 65_536

/** Lo que se copia al confirmar: 16 cifras de la huella entera con su número al azar. */
export const codigoDe = (nonce: string, sha: string) =>
  createHash('sha256').update(`${nonce}${sha}`).digest('hex').slice(0, 16)

/** Los caracteres que se ven a lo ancho sin desplazar el bloque. */
const ANCHO = 90

/**
 * El texto con las líneas largas partidas por un espacio, para leerlo sin desplazarse.
 * No se pierde nada: cada `corte` está donde había un espacio. En un texto de varias
 * líneas lleva una marca, para que no se confunda con los saltos que se publican.
 */
export function envuelve(valor: string): { texto: string; corte: string } {
  let marca = '↪'
  while (valor.includes(marca)) marca += '↪'
  const corte = valor.includes('\n') ? `\n${marca} ` : '\n'
  const parte = (linea: string) => {
    const trozos: string[] = []
    let resto = linea
    while (resto.length > ANCHO) {
      let i = resto.lastIndexOf(' ', ANCHO)
      // Nada delante, o sólo la sangría: se corta detrás de la palabra, aunque no quepa.
      if (i < 0 || !resto.slice(0, i).trim()) i = resto.indexOf(' ', ANCHO)
      if (i < 0) break
      trozos.push(resto.slice(0, i))
      resto = resto.slice(i + 1)
    }
    return [...trozos, resto].join(corte)
  }
  return { texto: valor.split('\n').map(parte).join('\n'), corte }
}

/** Letras que ocupan dos columnas: las del este de Asia, las de ancho completo y los emojis. */
const DOBLE =
  /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF01-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u
/** Lo que ocupa una línea a la vista; una tilde suelta va encima de su letra. */
// Sólo se descuentan las marcas que no ocupan sitio (Mn, Me). Una marca con
// espacio propio (Mc) cuenta una columna: descontarlas todas dejaba pasar sin
// aviso una línea larga hecha de ellas.
const columnas = (linea: string) =>
  [...linea.replace(/[\p{Mn}\p{Me}]/gu, '')].reduce((n, c) => n + (DOBLE.test(c) ? 2 : 1), 0)

/** Un campo del extracto: cuánto mide, y su texto en un bloque propio. */
function campoMostrado(rotulo: string, valor: string): string {
  if (!valor) return `**${rotulo}**\n\n_(en blanco)_`
  const { texto, corte } = envuelve(valor)
  const largo = [...valor].length
  const notas = [`${largo} ${largo === 1 ? 'carácter' : 'caracteres'}`]
  if (texto !== valor)
    notas.push(
      corte === '\n'
        ? 'es un solo párrafo: los cortes de línea son sólo para leerlo aquí'
        : `una línea que empieza por «${corte.trim()}» sigue a la de encima`,
    )
  if (texto.split('\n').some((l) => columnas(l) > ANCHO + corte.length))
    notas.push('hay una línea que no cabe: hay que desplazarla hasta el final')
  return `**${rotulo}** · ${notas.join(' · ')}\n\n${bloque(texto)}`
}

/** El comentario que enseña, campo a campo, lo que se publicaría, y cómo se confirma. */
export function extracto(
  campos: Record<string, string>,
  plantilla: string,
  sha: string,
  nonce: string,
): string {
  // Un bloque por campo: en uno para todos, un texto podría imitar el rótulo del siguiente.
  const partes = FORMULARIOS[plantilla].flatMap(({ rotulo, salida }) =>
    salida ? [campoMostrado(rotulo, campos[salida])] : [],
  )
  // Las demás réplicas llevan la fecha que les pone la orden al escribirlas.
  const fecha =
    plantilla === 'pleno-vote' || 'recibida' in campos
      ? []
      : ['Se publicará con la fecha del día en que se confirme.']
  return [
    `${INICIO} Esto es, letra por letra, lo que se ha leído de este issue y lo que se publicaría. Quien mantiene el sitio tiene que leerlo entero aquí, y no arriba: el formulario puede verse de otra manera.`,
    ...partes,
    ...fecha,
    'Para publicarlo, quien mantiene el sitio escribe en este issue un comentario con esta línea y nada más:',
    bloque(`/publicar ${codigoDe(nonce, sha)}`),
    'El código sólo vale para este extracto y mientras el issue lleve la etiqueta «publicar». Si cambia algo de lo que se publica, hay que quitar la etiqueta y volver a ponerla para ver otro extracto, con otro código.',
    `SHA-256 de este extracto: \`${sha}\``,
    `Número al azar de este extracto: \`${nonce}\``,
  ].join('\n\n')
}

export interface Mostrado {
  sha: string
  nonce: string
}

/**
 * El último extracto que enseñó el workflow, o `null`. Sólo cuentan sus comentarios,
 * y enteros: quien abrió el issue podría imitar uno, o hacer que se lo citemos al
 * rechazarle una línea.
 */
export function extractoMostrado(
  comentarios: readonly { body: string; viewerDidAuthor: unknown }[],
): Mostrado | null {
  const nuestros = comentarios.flatMap(({ body, viewerDidAuthor }) => {
    const m = viewerDidAuthor === true && body.startsWith(INICIO) && body.match(FINAL)
    return m ? [{ sha: m[1], nonce: m[2] }] : []
  })
  return nuestros.at(-1) ?? null
}

/** El código de un comentario que es la orden y nada más; si no lo es, `null`. */
export function codigoConfirmado(comentario: string): string | null {
  // Lo que sobra detrás no se ve y no dice nada: lo deja quien pega el bloque.
  return comentario.trimEnd().match(/^\/publicar ([0-9a-f]{16})$/)?.[1] ?? null
}

/** ¿Empieza como la orden, sin serlo? Quien puede publicar tiene que saber por qué no pasa nada. */
export const esOrdenMalEscrita = (comentario: string) =>
  /^\s*\/publicar/i.test(comentario) && codigoConfirmado(comentario) === null

/**
 * Por qué un código no autoriza a publicar lo que dice ahora el issue, o `null`.
 *
 * El código dice qué extracto se aprueba; lo que se compara con el texto de ahora es
 * la huella entera de ese extracto.
 */
export function motivoParaNoConfirmar(
  codigo: string,
  mostrado: Mostrado | null,
  actual: string,
): string | null {
  if (mostrado === null) return 'en este issue no hay ningún extracto que confirmar'
  if (codigoDe(mostrado.nonce, mostrado.sha) !== codigo)
    return 'ese código no es el del último extracto que se enseñó en este issue'
  if (mostrado.sha !== actual)
    return 'lo que se publicaría ha cambiado desde que se enseñó el extracto'
  return null
}

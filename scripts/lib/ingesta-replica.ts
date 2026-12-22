/**
 * Leer una réplica del cuerpo de su issue, para las cinco ingestas de réplicas.
 *
 * Quien aprueba lee el issue como lo pinta GitHub; esto lee el texto en crudo.
 * Donde las dos lecturas pueden diferir, no se publica: sólo pasa el texto
 * corriente. Un comentario HTML, que no se ve, movía el corte de un campo; un rótulo repetido o escrito dentro de la
 * réplica se hacía pasar por otro campo. Hasta el 22-12-2026 lo cortaba un `awk`
 * copiado en cada workflow, que además acababa la réplica en silencio en la
 * primera línea que empezara por «### » o a las 40 o 60 líneas.
 *
 * Los rótulos son los de `.github/ISSUE_TEMPLATE/`, en su orden:
 * `tests/ingesta-replica.test.ts` compara las dos listas.
 *
 * Sin red y sin escribir nada: eso es de `scripts/ingesta-replica.ts`.
 */

/** Se enseña a quien envió la réplica, tal cual. */
export class ReplicaIlegible extends Error {}

interface Campo {
  rotulo: string
  /** Con qué nombre lo lee el workflow; sin él, el campo no se usa. */
  salida?: string
  /**
   * `linea` (por defecto) es un valor de una línea. `parrafos` conserva el texto
   * como se escribió, `seguido` lo junta en un párrafo y `lineas` quita las
   * líneas en blanco: lo que cada orden ha recibido siempre.
   */
  forma?: 'parrafos' | 'seguido' | 'lineas'
  obligatorio?: true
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
    { rotulo: 'Confirmaciones' },
  ],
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
  // Todo «<» que pueda abrir algo, salvo un enlace automático y nada más que eso.
  [/<(?!https?:\/\/[^\s<>]+>)[!?/a-z]/i, 'un «<» que puede abrir una etiqueta HTML'],
  // Una definición no se pinta, y su rótulo y su destino pueden ir en varias líneas.
  [/\]:/, 'una definición de enlace o una nota al pie («[x]: …»)'],
  // El destino, el título y el texto alternativo no se leen en la página.
  [/\][([]/, 'un enlace o una imagen con formato («[x](…)»)'],
  [/&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i, 'un carácter escrito como código («&…;»)'],
  [/\$[^$]*\$/, 'una fórmula («$…$»)'],
  // Empuja el resto de la línea fuera de lo que se ve.
  [/[^\S\n]{8,}/, 'muchos espacios seguidos'],
  [
    /(?!\n|\t|\u{FE0F})[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\u{2800}]/u,
    'un carácter invisible',
  ],
]
/** Lo mismo, línea a línea y ya fuera de citas y listas. */
const EN_LA_LINEA: readonly [RegExp, string][] = [
  // Una línea larga de código no se parte: su final queda fuera de la vista.
  [/^(?:`{3}|~{3})/, 'un bloque de código («```»)'],
  // Las celdas que sobran en una fila no se pintan.
  [/^(?=.*-)(?=.*[|:])[\s|:-]+$/, 'una tabla'],
]

/** Por qué el texto puede no verse como está escrito, o `null`. */
function loQueNoSeVe(texto: string): string | null {
  for (const [patron, que] of EN_EL_TEXTO) if (patron.test(texto)) return que
  let anterior = ''
  for (const cruda of texto.split('\n')) {
    const linea = sinContenedor(cruda)
    for (const [patron, que] of EN_LA_LINEA) if (patron.test(linea)) return que
    if (sangradaComoCodigo(cruda)) return 'una línea sangrada con cuatro espacios o un tabulador'
    // Con «---» o «===» debajo, un párrafo entero se pinta como título.
    if (/[^\s>]/.test(anterior) && (SUBRAYADO.test(cruda) || /^(?:-+|=+)\s*$/.test(linea)))
      return 'un título subrayado'
    anterior = cruda
  }
  return null
}

/** El rótulo de un título, sin las marcas con que se puede disfrazar, o `null`. */
function comoTitulo(linea: string): string | null {
  const m = sinContenedor(linea).match(/^#{1,6}\s+(.*)$/)
  return (
    m &&
    m[1]
      .replace(/\s+/g, ' ')
      .replace(/ #+ ?$/, '')
      .replace(/[*_`~\\]/g, '')
      .trim()
      .toLowerCase()
  )
}

const daForma = (lineas: string[], forma: Campo['forma']): string => {
  if (forma === 'parrafos')
    return lineas
      .slice(lineas.findIndex((l) => l.trim()))
      .join('\n')
      .trimEnd()
  if (forma === 'seguido') return lineas.join(' ').replace(/\s+/g, ' ').trim()
  return lineas.filter((l) => l.trim() && l !== '```').join('\n')
}

/**
 * Los campos de una réplica, por su nombre de salida; en blanco, ''.
 * Lanza `ReplicaIlegible` si el cuerpo no es el que escribe el formulario.
 */
export function leerReplica(cuerpo: string, plantilla: string): Record<string, string> {
  if (!Object.hasOwn(FORMULARIOS, plantilla))
    throw new Error(`formulario desconocido: ${plantilla}`)
  const campos = FORMULARIOS[plantilla]
  const texto = normaliza(cuerpo)
  const oculto = loQueNoSeVe(texto)
  if (oculto)
    throw new ReplicaIlegible(`el texto lleva ${oculto}, y quien lo revisa podría no verlo entero`)

  const lineas = texto.split('\n')
  const titulos = campos.map((c) => comoTitulo(`### ${c.rotulo}`))
  const donde = campos.map(() => -1)
  let ultimo = -1
  lineas.forEach((linea, i) => {
    const titulo = comoTitulo(linea)
    const c = titulo === null ? -1 : titulos.indexOf(titulo)
    if (c < 0) return
    const { rotulo } = campos[c]
    if (donde[c] >= 0)
      throw new ReplicaIlegible(`el rótulo «${rotulo}» del formulario aparece más de una vez`)
    if (linea !== `### ${rotulo}` || c < ultimo)
      throw new ReplicaIlegible(`el rótulo «${rotulo}» no está donde lo pone el formulario`)
    donde[c] = i
    ultimo = c
  })

  const salidas: Record<string, string> = {}
  const faltan: string[] = []
  campos.forEach((campo, c) => {
    const fin = donde.find((d) => d > donde[c]) ?? lineas.length
    const suyas = donde[c] < 0 ? [] : lineas.slice(donde[c] + 1, fin)
    const escritas = suyas.filter((l) => l.trim())
    // «_No response_» es lo que escribe GitHub bajo un campo en blanco.
    const vacio = escritas.length === 0 || escritas.join('\n').trim() === '_No response_'
    if (!campo.salida) return
    if (vacio && campo.obligatorio) faltan.push(`«${campo.rotulo}»`)
    if (!campo.forma && escritas.length > 1)
      throw new ReplicaIlegible(`el campo «${campo.rotulo}» tiene más de una línea`)
    const valor = vacio
      ? ''
      : campo.forma
        ? daForma(suyas, campo.forma)
        : escritas[0].replace(/\s+/g, ' ').trim()
    salidas[campo.salida] = campo === MINISTERIO && valor === 'no aplica' ? '' : valor
  })
  if (faltan.length > 0)
    throw new ReplicaIlegible(`faltan campos obligatorios: ${faltan.join(', ')}`)
  return salidas
}

/** Lo que GitHub sabe del issue, leído por la API al ir a publicar. */
export interface EstadoDelIssue {
  cuerpo: string
  /** Última edición del cuerpo; `null` si nunca se ha editado. */
  editado: string | null
  /** Última vez que se puso la etiqueta `publicar`; `null` si no consta. */
  aprobado: string | null
}

/**
 * Por qué lo que se va a publicar puede no ser lo que se aprobó, o `null`.
 *
 * `cuerpoEvento` es la foto que trae el evento de la etiqueta; a mano
 * (`workflow_dispatch`) no la hay. La API da segundos enteros, así que una
 * edición en el mismo segundo que la etiqueta cuenta como posterior.
 */
export function motivoParaNoFiarse(
  { cuerpo, editado, aprobado }: EstadoDelIssue,
  cuerpoEvento: string | null,
): string | null {
  const cuando = aprobado === null ? NaN : Date.parse(aprobado)
  if (Number.isNaN(cuando)) return 'no consta cuándo se puso la etiqueta «publicar»'
  if (editado !== null) {
    const edicion = Date.parse(editado)
    if (Number.isNaN(edicion)) return 'no se ha podido saber cuándo se editó el texto'
    if (edicion >= cuando) return 'el texto se editó después de ponerle la etiqueta «publicar»'
  }
  if (cuerpoEvento !== null && normaliza(cuerpoEvento) !== normaliza(cuerpo))
    return 'el texto ya no es el que había al ponerle la etiqueta «publicar»'
  return null
}

/** Un bloque de código que ninguna línea del contenido puede cerrar. */
export function bloque(contenido: string): string {
  const mas = Math.max(2, ...[...contenido.matchAll(/`+/g)].map((m) => m[0].length))
  const valla = '`'.repeat(mas + 1)
  return `${valla}text\n${contenido}\n${valla}`
}

/** El comentario que deja constancia, campo a campo, de lo que se pasa a la orden. */
export function constancia(campos: Record<string, string>, plantilla: string): string {
  const partes = FORMULARIOS[plantilla].flatMap((c) =>
    c.salida ? [`${c.rotulo}:\n${campos[c.salida] || '(en blanco)'}`] : [],
  )
  return `Esto es, exactamente, lo que se ha leído de este issue y lo que se manda publicar:\n\n${bloque(partes.join('\n\n'))}`
}

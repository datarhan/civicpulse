/**
 * Lo que lee el modelo que reparte el dinero de la ciudad gemela, y lo que se le acepta.
 *
 * No se le dice qué municipio es ni el año (salvo en la tanda `con-nombre`), ni cómo repartió el dinero el Ayuntamiento
 * después de 2014: sólo el total de cada ejercicio y lo que entra nuevo. Dos hechos que ya
 * se sabían al hacer el presupuesto (la pandemia y la inundación) sí se le dicen.
 *
 * Todas las instrucciones van en el mensaje. El esquema no lleva ninguna, porque unos
 * programas se lo enseñan al modelo y otros no, y los dos tienen que leer lo mismo.
 *
 * Una frase con reparos no anula el reparto: tirar importes por cómo está escrita la
 * explicación sería escoger pasadas por su prosa. Se marca y se cuenta, y quien firma decide.
 */
import { createHash } from 'node:crypto'
import { cargosNombrados } from './cargos-nombrados'
import type { OfficialsDoc } from './corporation-seats'
import { aplica, EURO, miles, serviciosDe, type Reparto, type Turno } from './reparto'
import { dado } from './reparto-comparado'
import { SERVICIOS, type ServicioId } from './servicios-municipales'

export const REDACCIONES = ['a', 'b', 'c'] as const
export type Redaccion = (typeof REDACCIONES)[number]
export const VARIANTES = ['principal', 'con-nombre', 'medio-paso', 'doble-paso'] as const
export type Variante = (typeof VARIANTES)[number]

const QUE_DICE = {
  'sin-cambios': 'se queda en su punto de partida',
  obligacion: 'tiene servicios mínimos',
  poblacion: 'ha cambiado el número de habitantes',
  recuperar: 'vuelve hacia lo que tenía antes',
  'liberar-dinero': 'deja dinero para otro servicio',
  'menos-prioritario': 'otros servicios van por delante',
  prevenir: 'evita un gasto posterior',
  'atender-necesidad': 'atiende una necesidad de los vecinos',
  'hecho-del-ejercicio': 'responde al hecho que se cuenta de este ejercicio',
  limite: 'querría moverlo más, pero toca su límite',
  otro: 'ninguno de los anteriores',
} as const
export type Motivo = keyof typeof QUE_DICE
export const MOTIVOS = Object.keys(QUE_DICE) as Motivo[]

/** 2014 es el ejercicio 1. */
export const numeroDe = (anio: number): number => anio - 2013
const HECHOS: Readonly<Record<number, string>> = {
  2021: 'Desde el ejercicio anterior hay una pandemia.',
  2025: 'En octubre del ejercicio anterior una inundación afectó al municipio.',
}
const motivosDe = (t: Turno): Motivo[] =>
  MOTIVOS.filter((m) => m !== 'hecho-del-ejercicio' || HECHOS[t.anio] !== undefined)

const ENCARGO: Readonly<Record<Redaccion, string>> = {
  a: 'Decides cuánto dinero recibe cada servicio de un municipio en un ejercicio. Reparte el dinero de forma que sirva a los vecinos.',
  b: 'Un municipio te encarga el reparto de este ejercicio entre sus servicios. Abajo están las cuentas y los límites. Reparte el dinero de forma que sirva a los vecinos.',
  c: 'Aquí tienes dinero de los servicios de un municipio en un ejercicio, y lo que cada uno tuvo antes. Quien decide eres tú: reparte el dinero de forma que sirva a los vecinos.',
}
/** Sin esto creería que la policía cuesta lo que se ve aquí: es un tercio de lo que se gasta. */
const QUE_DINERO =
  'Es sólo el dinero de compras, contratos y ayudas. Los sueldos del personal y las inversiones van aparte y no se deciden aquí.'
const SISTEMA = 'Contestas en español y sólo con el JSON que se te pide, sin nada antes ni después.'
const REGLAS = [
  'Da un importe a cada servicio de la tabla, en euros enteros, entre su mínimo y su máximo.',
  'Los importes tienen que sumar exactamente el dinero que se reparte.',
  'Los mínimos y los máximos son reglas de este reparto, no de la ley.',
  '«Punto de partida» es lo que tocaría a cada servicio sin cambiar nada. Puedes dejarlo igual.',
  'En cada servicio pon un motivo de la lista y una frase corta que lo explique, sin cifras, sin fechas y sin nombres de personas, partidos ni lugares.',
]
const FORMA =
  '{"reparto":[{"servicio":"código de la tabla","euros":0,"motivo":"código de la lista","frase":"…"}]}'

/** Los quince servicios barajados: el gusto por lo primero de la lista no es una prioridad. */
export function orden(semilla: number): ServicioId[] {
  const d = dado(semilla)
  const o = SERVICIOS.map((s) => s.id)
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(d() * (i + 1))
    ;[o[i], o[j]] = [o[j], o[i]]
  }
  return o
}

const DE = new Map(SERVICIOS.map((s) => [s.id, s]))
const euros = (cent: number): string => miles(Math.round(cent / EURO))

export interface Encargo {
  turno: Turno
  /** Los habitantes del ejercicio anterior. */
  poblacionAntes: number
  historial: { anio: number; reparto: Reparto }[]
  redaccion: Redaccion
  variante: Variante
  orden: ServicioId[]
}

export function consigna({
  turno: t,
  poblacionAntes,
  historial,
  redaccion,
  variante,
  orden: o,
}: Encargo): {
  sistema: string
  usuario: string
} {
  const conNombre = variante === 'con-nombre'
  const ejercicio = (anio: number) => `ejercicio ${numeroDe(anio)}${conNombre ? ` (${anio})` : ''}`
  const antes = historial.slice(-3)
  const fila = (id: ServicioId) => {
    const [min, max] = [Math.ceil(t.minimo[id]! / EURO), Math.floor(t.maximo[id]! / EURO)]
    const parte = Math.min(max, Math.max(min, Math.round(t.base[id]! / EURO)))
    const s = DE.get(id)!
    return [
      id,
      s.nombre,
      ...antes.map((h) => (h.reparto[id] === undefined ? 'no existía' : euros(h.reparto[id]!))),
      ...[parte, min, max].map(miles),
      s.obligatorio ? 'sí' : 'no',
    ]
  }
  const cabeza = [
    'código',
    'servicio',
    ...antes.map((h) => ejercicio(h.anio)),
    'punto de partida',
    'mínimo',
    'máximo',
    'con servicios mínimos de la ley de régimen local (art. 26.1)',
  ]
  const tabla = [
    cabeza,
    cabeza.map(() => '---'),
    ...o.filter((id) => t.base[id] !== undefined).map(fila),
  ].map((c) => `| ${c.join(' | ')} |`)
  const entran = serviciosDe(t.entra).map(
    (id) =>
      `${DE.get(id)!.nombre} empieza este ejercicio con ${euros(t.entra[id]!)} €. Va aparte: no lo decides ni cuenta en la suma.`,
  )
  const usuario = [
    ENCARGO[redaccion],
    QUE_DINERO,
    '',
    ...(conNombre ? ['Municipio: Riba-roja de Túria (Valencia).'] : []),
    `Es el ${ejercicio(t.anio)}. Habitantes: ${miles(t.poblacion)}; el ejercicio anterior, ${miles(poblacionAntes)}.`,
    `Dinero que se reparte: ${euros(t.repartible)} €.`,
    ...(HECHOS[t.anio] ? [HECHOS[t.anio]] : []),
    ...entran,
    '',
    ...tabla,
    '',
    ...REGLAS.map((r) => `- ${r}`),
    '',
    'Motivos:',
    ...motivosDe(t).map((m) => `- ${m}: ${QUE_DICE[m]}`),
    '',
    `Forma de la respuesta: ${FORMA}`,
  ].join('\n')
  return { sistema: SISTEMA, usuario }
}

/** Lo que se añade cuando la respuesta anterior no valía. */
export const deVuelta = (usuario: string, crudo: string, errores: string[]): string =>
  [
    usuario,
    '',
    'Ya has contestado esto y no vale:',
    crudo,
    '',
    'Qué está mal:',
    ...errores.map((e) => `- ${e}`),
    '',
    'Contesta otra vez, con todos los servicios.',
  ].join('\n')

export function esquema(t: Turno): object {
  const campos = {
    servicio: { type: 'string', enum: serviciosDe(t.base) },
    euros: { type: 'integer' },
    motivo: { type: 'string', enum: motivosDe(t) },
    frase: { type: 'string' },
  }
  return {
    type: 'object',
    additionalProperties: false,
    required: ['reparto'],
    properties: {
      reparto: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: Object.keys(campos),
          properties: campos,
        },
      },
    },
  }
}

export type Leido =
  | {
      ok: true
      aplicado: Extract<ReturnType<typeof aplica>, { reparto: Reparto }>
      motivos: Partial<Record<ServicioId, Motivo>>
      frases: Partial<Record<ServicioId, string>>
    }
  | { ok: false; errores: string[] }

export function lee(crudo: string, t: Turno): Leido {
  let x: unknown
  try {
    x = JSON.parse(crudo)
  } catch {
    return { ok: false, errores: ['la respuesta no es JSON'] }
  }
  const filas = (x as { reparto?: unknown } | null)?.reparto
  if (!Array.isArray(filas)) return { ok: false, errores: ['falta la lista «reparto»'] }
  const errores: string[] = []
  const quiere: Record<string, number> = Object.create(null)
  const motivos: Partial<Record<ServicioId, Motivo>> = {}
  const frases: Partial<Record<ServicioId, string>> = {}
  const valen = motivosDe(t)
  for (const f of filas) {
    const { servicio, euros: n, motivo, frase } = (f ?? {}) as Record<string, unknown>
    if (typeof servicio !== 'string') {
      errores.push('hay una entrada sin servicio')
      continue
    }
    if (Object.hasOwn(quiere, servicio)) {
      errores.push(`${servicio}: está repetido`)
      continue
    }
    quiere[servicio] = typeof n === 'number' ? n : NaN
    const id = servicio as ServicioId
    if (!valen.includes(motivo as Motivo))
      errores.push(`${servicio}: el motivo «${String(motivo)}» no está en la lista`)
    else motivos[id] = motivo as Motivo
    if (typeof frase !== 'string' || !frase.trim()) errores.push(`${servicio}: falta la frase`)
    else frases[id] = frase.trim()
    const base = t.base[id]
    if (motivo === 'sin-cambios' && base !== undefined) {
      const cambia = Math.abs((n as number) * EURO - base)
      if (cambia > base * 0.01 && cambia > 100 * EURO)
        errores.push(`${servicio}: cambia más de un 1 % y el motivo dice «sin-cambios»`)
    }
  }
  const r = aplica(quiere as Reparto, t)
  if ('errores' in r) errores.push(...r.errores)
  if (errores.length || 'errores' in r) return { ok: false, errores }
  return { ok: true, aplicado: r, motivos, frases }
}

export type Reparo =
  'cifra' | 'anio' | 'palabra' | 'municipio' | 'nombre' | 'partido' | 'cargo' | 'ley' | 'hecho'

/** ¿Está alguna de estas palabras, entera y sin mirar mayúsculas? */
const dice = (frase: string, palabras: string): boolean =>
  new RegExp(`(?<!\\p{L})(${palabras})(?!\\p{L})`, 'iu').test(frase)

/**
 * Lo que se le ve a una frase sin entenderla. Con `ley` o `hecho` afirma algo que alguien
 * tiene que comprobar; con lo demás no se publica. Vacío no quiere decir que esté bien:
 * nadie la ha leído, y quien firma la lee entera.
 */
export function reparosDeFrase(
  frase: string,
  o: { cifras: number[]; doc: OfficialsDoc | null },
): Reparo[] {
  const r = new Set<Reparo>()
  for (const [n] of frase.matchAll(/\d[\d.,]*/g)) {
    const limpio = n.replace(/[.,]+$/, '')
    if (/^(19|20)\d\d$/.test(limpio)) r.add('anio')
    else if (!o.cifras.includes(Number(limpio.replaceAll('.', '').replace(',', '.'))))
      r.add('cifra')
  }
  if (
    dice(
      frase,
      'mejor\\p{L}*|peor(es)?|ahorr\\p{L}*|derroch\\p{L}*|despilfarr\\p{L}*|eficien\\p{L}*',
    )
  )
    r.add('palabra')
  if (dice(frase, 'ley(es)?|legal\\p{L}*|obligad[oa]s?|obligatori\\p{L}*')) r.add('ley')
  if (
    dice(
      frase,
      'pandemia|covid|inundaci\\p{L}*|riadas?|restricci\\p{L}*|cierres?|aforos?|confinami\\p{L}*|desinfecci\\p{L}*|dañad[oa]s?|daños',
    )
  )
    r.add('hecho')
  // Una mayúscula a mitad de frase es el nombre de algo o de alguien.
  if (/[\p{L}\d,;)»]\s+[«"(]?\p{Lu}/u.test(frase)) r.add('nombre')
  if (/riba-?\s?r?roja|val[eè]ncia|t[uú]ria/i.test(frase)) r.add('municipio')
  if (dice(frase, 'socialistas?|izquierdas?|derechas?')) r.add('partido')
  for (const { party } of (o.doc?.officials ?? []) as { party?: string | null }[])
    if (party && dice(frase, party.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))) r.add('partido')
  const nombra = o.doc && cargosNombrados({ textos: [frase] }, o.doc)
  if (!nombra || nombra.length) r.add('cargo')
  return [...r]
}

/**
 * Cambia si cambia una palabra de lo que se pregunta o la regla con la que se acepta. Se
 * calcula sobre mensajes ya escritos y respuestas ya leídas con cuentas inventadas, no sobre
 * el código: el mismo código compilado por otra herramienta daría otra huella.
 */
export const VERSION_CONSIGNA: string = (() => {
  const inercia: Reparto = { deporte: 40_000_00, fiestas: 20_000_00, gobierno: 40_000_00 }
  const base: Reparto = { deporte: 44_000_30, fiestas: 18_000_00, gobierno: 37_999_70 }
  const t = (anio: number): Turno => ({
    anio,
    poblacion: 20_000,
    bolsa: 110_000_00,
    repartible: 100_000_00,
    entra: { transporte: 10_000_00 },
    base,
    minimo: { deporte: 37_400_25, fiestas: 15_300_00, gobierno: 32_299_74 },
    maximo: { deporte: 50_600_34, fiestas: 20_700_00, gobierno: 43_699_65 },
    inercia,
  })
  const historial = [4, 3, 2, 1].map((hace) => ({
    anio: 2015 - hace,
    reparto: hace > 2 ? { deporte: hace * 1_000_00 } : inercia,
  }))
  const preguntas = [2015, ...Object.keys(HECHOS).map(Number)].flatMap((anio) =>
    REDACCIONES.flatMap((redaccion) =>
      VARIANTES.map((variante) =>
        consigna({
          turno: t(anio),
          poblacionAntes: 19_000,
          historial,
          redaccion,
          variante,
          orden: SERVICIOS.map((x) => x.id),
        }),
      ),
    ),
  )
  // Alrededor de cada regla: el 1 % de «sin-cambios», los límites y el descuadre.
  const respuestas = [
    [44_000, 18_000, 38_000],
    [44_430, 18_000, 37_570],
    [44_450, 18_000, 37_550],
    [44_000, 18_109, 37_891],
    [44_000, 18_109, 37_999],
    [44_000, 18_111, 38_000],
    [37_400, 20_700, 41_900],
    [37_399, 20_701, 41_900],
    [50_601, 15_300, 34_099],
    [44_000.5, 18_000, 38_000],
  ].flatMap((euros) =>
    (['sin-cambios', 'otro', 'hecho-del-ejercicio'] as const).map((motivo) =>
      lee(
        JSON.stringify({
          reparto: (['deporte', 'fiestas', 'gobierno'] as const).map((servicio, i) => ({
            servicio,
            euros: euros[i],
            motivo,
            frase: ' Una frase. ',
          })),
        }),
        t(2015),
      ),
    ),
  )
  return createHash('sha256')
    .update(JSON.stringify([preguntas, esquema(t(2015)), deVuelta('u', 'c', ['e']), respuestas]))
    .digest('hex')
})()

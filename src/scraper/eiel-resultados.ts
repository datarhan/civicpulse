/**
 * De las páginas leídas de la EIEL (`eiel.ts`) al snapshot, y del snapshot a los
 * resultados que van junto a sus tarjetas de coste de `/eficiencia`. Al final,
 * cuándo se escribe el snapshot (`decidirEscritura`) y qué pasa a indicadores.json.
 *
 * Tres reglas que explican la forma:
 *
 *  1. **Toda frase sale del dato que recibe.** Ninguna fase, cuenta ni fecha
 *     está escrita aquí: una entrega nueva no puede dejar falsa una nota vieja,
 *     y cada nota desaparece con su condición.
 *  2. **El peso de un equipamiento es su superficie propia**, no su parcela
 *     (`m2Parcela` viaja en el snapshot y no entra en ningún porcentaje): en la
 *     pista de un colegio la parcela es el solar del colegio entero.
 *  3. **Lo que falta se dice.** Una tabla sin fases con datos o sin nada
 *     valorado no da un 0 %: sale en `omitidas` con su motivo.
 *
 * Los rótulos y el porqué de cada código, en la cabecera de `eiel.ts`.
 *
 * Módulo puro: sin red, sin ficheros, sin reloj.
 */
import { fmt } from './bibliotecas'
import { ultimoCambioImpreso } from './cuesta-consigue'
import {
  GRADOS_VALORADOS,
  ROTULO_ESTADO,
  TABLAS_EIEL,
  TITULAR_MUNICIPAL,
  agregarAlumbrado,
  agregarEquipamiento,
  agregarViario,
  huellaDeFase,
  type AgregadoAlumbrado,
  type AgregadoEquipamiento,
  type AgregadoViario,
  type FilaAlumbrado,
  type FilaEquipamiento,
  type FilaViario,
  type PaginaEiel,
  type TablaEiel,
} from './eiel'
import { rechazoDeFirma } from './firma-de-persona'
import { sha256Short } from './hash'
import { hoyEnMadrid } from './rendimiento-plenos'
import { esDia } from './resultado-replica'
import { validarResultados, type Declarado, type IndicadorResultado } from './resultados'

// ── El snapshot ──────────────────────────────────────────────────────────────

type Fase<T> = { fase: number; huella: string } & T

interface TablaEquipamiento {
  porFase: Fase<Omit<AgregadoEquipamiento, 'malos'>>[]
  /** Los declarados en mal estado en la última fase con datos. */
  ultimo: { fase: number; filas: AgregadoEquipamiento['malos'] } | null
}

/** Dónde se leyó, qué dice y cuándo se comprobó. */
export interface Comprobacion {
  donde: string
  texto: string
  fecha: string
}

/**
 * El permiso para PUBLICAR. `null` hasta que el ministerio diga las condiciones
 * de reutilización: su respuesta la rellena, junto con `atribucion` y `licencia`
 * en `scripts/lib/eiel-orden.ts`. Mientras sea `null`, `decidirEscritura` no deja
 * escribir ningún snapshot.
 */
export const licenciaComprobada: Comprobacion | null = null

/**
 * El permiso para PREGUNTAR. `null` hasta que el ministerio diga que SÍ admite
 * que un programa consulte el sitio. Aquí sólo cabe ese sí, con dónde y cuándo
 * lo dijo: una negativa o un silencio se quedan en `null`, nunca se apuntan como
 * «respuesta», porque el paso sólo mira que no sea `null`. Es otra respuesta, no
 * la de la licencia: puede dar una y callar, o negar, la otra. Mientras sea
 * `null`, el avance (el único paso que sale a la red) se para antes de la
 * primera petición.
 */
export const consultaAutomatizadaAdmitida: Comprobacion | null = null

/** Cómo se consiguieron las respuestas cuando no las pidió el programa. */
export const MODOS_DE_DESCARGA = ['descargado a mano'] as const

/**
 * Cómo y qué día se guardaron las respuestas, tal como se publica. Sólo está si las
 * guardó una persona (`--de-carpeta`): sin ella, las pidió el programa.
 *
 * Sin el nombre a propósito: `eiel.json` se sirve, y a quien lee le basta con saber
 * que se descargaron a mano y cuándo.
 */
export interface DescargaPublicada {
  modo: (typeof MODOS_DE_DESCARGA)[number]
  /** AAAA-MM-DD. */
  el: string
  /**
   * `TABLA-fase` de las respuestas que llegaron vacías, según quien las guardó: una
   * vacía no trae ni municipio ni fase, así que sin esto «no la identifico» pasaría
   * por «no hay datos».
   */
  vacias: string[]
  /** Las fases que la página pública no ofrecía ese día, según quien consultó. */
  sinFase: number[]
}

/** La primera fase que se pide; la última es la del año en que se consulta. */
export const PRIMERA_FASE = 2016

/** Por qué esas dos declaraciones no valen, o `null`. `hasta` es la última fase que se pide. */
function rechazoDeDeclarado(vacias: unknown, sinFase: unknown, hasta: number): string | null {
  const seSale = (f: number) => f < PRIMERA_FASE || f > hasta
  const rango = `de las que se piden, de ${PRIMERA_FASE} a ${hasta}`
  if (!Array.isArray(sinFase)) return '--sin-fase: no es una lista'
  if (new Set(sinFase).size !== sinFase.length) return '--sin-fase: hay una fase dos veces'
  for (const f of sinFase) {
    if (!Number.isInteger(f) || seSale(f)) return `--sin-fase: ${String(f)} no es una fase ${rango}`
  }
  if (!Array.isArray(vacias)) return '--vacias: no es una lista'
  if (new Set(vacias).size !== vacias.length) return '--vacias: hay una respuesta dos veces'
  for (const v of vacias) {
    const [, tabla, fase] = /^([A-Z_]+)-(\d{4})$/.exec(typeof v === 'string' ? v : '') ?? []
    if (!(TABLAS_EIEL as readonly string[]).includes(tabla) || seSale(Number(fase))) {
      return `--vacias: ${String(v)} no es una respuesta ${rango} (TABLA-AAAA)`
    }
    if (sinFase.includes(Number(fase))) {
      return `--vacias: ${v} es de una fase declarada con --sin-fase, que no se guarda`
    }
  }
  return null
}

/** La misma, con quién lo hizo: sólo en `avance.json`, que ni se versiona ni se sirve. */
export interface DescargaAMano extends DescargaPublicada {
  por: string
}

/**
 * Por qué esa procedencia no se puede publicar, o `null`. `hoy` es el último día
 * admitido. Un `por` se rechaza como cualquier otra clave de más.
 */
export function rechazoDeDescarga(v: unknown, hoy: string): string | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'no es un objeto'
  const { modo, el, vacias, sinFase, ...sobra } = v as Record<string, unknown>
  const [extra] = Object.keys(sobra)
  if (extra !== undefined) return `trae «${extra}», que no es del esquema`
  if (!(MODOS_DE_DESCARGA as readonly unknown[]).includes(modo)) {
    return `el modo «${String(modo)}» no es ninguno de ${MODOS_DE_DESCARGA.join(', ')}`
  }
  if (!esDia(el)) return `--el: «${String(el)}» no es un día, AAAA-MM-DD`
  if (el > hoy) return `--el: ${el} es una fecha futura`
  return rechazoDeDeclarado(vacias, sinFase, Number(el.slice(0, 4)))
}

/** Lo mismo para la del avance, que además tiene que decir qué persona fue. */
export function rechazoDeDescargaFirmada(v: unknown, hoy: string): string | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'no es un objeto'
  const { por, ...publicada } = v as Record<string, unknown>
  const firma = rechazoDeFirma(por as string)
  return firma ? `--descargado-por: ${firma}` : rechazoDeDescarga(publicada, hoy)
}

export interface EielSnapshot {
  generatedAt: string
  fuente: {
    nombre: string
    url: string
    /** `null`: todavía no se sabe. Así no se escribe, y el validador no la publica. */
    atribucion: string | null
    licencia: string | null
    licenciaComprobada: Comprobacion | null
    descarga?: DescargaPublicada
  }
  /** Una fase tiene datos si alguna tabla los trae. */
  fases: { fase: number; estado: PaginaEiel['estado'] }[]
  tablas: {
    viario: { porFase: Fase<AgregadoViario>[] }
    zonasVerdes: TablaEquipamiento
    deportivas: TablaEquipamiento
    alumbrado: { porFase: Fase<AgregadoAlumbrado>[] }
  }
  stats: {
    fasesConDatos: number[]
    fasesSinDatos: number[]
    /** Fases en que una tabla leída trae datos y otra tabla leída viene vacía. */
    fasesParciales: number[]
    paginas: number
    /** Filas leídas de cada tabla, sumadas todas sus fases. */
    filas: Record<TablaEiel, number>
  }
}

export const CLAVE_DE_TABLA: Record<TablaEiel, keyof EielSnapshot['tablas']> = {
  INFRAESTR_VIARIA: 'viario',
  PARQUE: 'zonasVerdes',
  INSTAL_DEPORTIVA: 'deportivas',
  ALUMBRADO: 'alumbrado',
}

/** Suma una página; si la suma se niega (viario `OT`), el error dice la fase. */
function agregarPagina<F, A>(p: PaginaEiel, agregar: (filas: F[]) => A): Fase<A> {
  try {
    return { fase: p.fase, huella: huellaDeFase(p.filas), ...agregar(p.filas as F[]) }
  } catch (e) {
    const motivo = (e instanceof Error ? e.message : String(e)).replace(/^\[eiel\] /, '')
    throw new Error(`[eiel] fase ${p.fase} · ${motivo}`, { cause: e })
  }
}

function tablaEquipamiento(paginas: PaginaEiel[]): TablaEquipamiento {
  const leidas = paginas.map((p) => agregarPagina(p, agregarEquipamiento))
  const ultima = leidas.at(-1)
  return {
    porFase: leidas.map(({ malos: _malos, ...resto }) => resto),
    ultimo: ultima ? { fase: ultima.fase, filas: ultima.malos } : null,
  }
}

/**
 * El snapshot de las páginas que se le den. Una página que no se pidió no está;
 * una pedida y vacía es una fase sin datos de esa tabla, nunca un cero.
 */
export function construirEiel(
  paginas: PaginaEiel[],
  fuente: EielSnapshot['fuente'],
  generatedAt: string,
): EielSnapshot {
  const vistas = new Set<string>()
  for (const { tabla, fase } of paginas) {
    const clave = `${tabla} fase ${fase}`
    if (vistas.has(clave)) throw new Error(`[eiel] ${clave}: la página llega dos veces`)
    vistas.add(clave)
  }
  const ordenadas = [...paginas].sort((a, b) => a.fase - b.fase)
  const llenas = (tabla: TablaEiel) =>
    ordenadas.filter((p) => p.tabla === tabla && p.estado === 'con-datos')

  const todas = [...new Set(ordenadas.map((p) => p.fase))]
  const hay = (fase: number, estado: PaginaEiel['estado']) =>
    paginas.some((p) => p.fase === fase && p.estado === estado)
  const fasesConDatos = todas.filter((f) => hay(f, 'con-datos'))

  const filas = Object.fromEntries(
    TABLAS_EIEL.map((t) => [t, llenas(t).reduce((n, p) => n + p.filas.length, 0)]),
  ) as Record<TablaEiel, number>

  return {
    generatedAt,
    fuente,
    fases: todas.map((fase) => ({
      fase,
      estado: fasesConDatos.includes(fase) ? 'con-datos' : 'sin-datos',
    })),
    tablas: {
      viario: {
        porFase: llenas('INFRAESTR_VIARIA').map((p) =>
          agregarPagina<FilaViario, AgregadoViario>(p, agregarViario),
        ),
      },
      zonasVerdes: tablaEquipamiento(llenas('PARQUE')),
      deportivas: tablaEquipamiento(llenas('INSTAL_DEPORTIVA')),
      alumbrado: {
        porFase: llenas('ALUMBRADO').map((p) =>
          agregarPagina<FilaAlumbrado, AgregadoAlumbrado>(p, agregarAlumbrado),
        ),
      },
    },
    stats: {
      fasesConDatos,
      fasesSinDatos: todas.filter((f) => !fasesConDatos.includes(f)),
      fasesParciales: fasesConDatos.filter((f) => hay(f, 'sin-datos')),
      paginas: paginas.length,
      filas,
    },
  }
}

// ── Los resultados ───────────────────────────────────────────────────────────

/** Las tablas cuyos códigos se leyeron en el manual y el diccionario del ministerio. */
export const TABLAS_CON_RESULTADO: readonly TablaEiel[] = [
  'INFRAESTR_VIARIA',
  'PARQUE',
  'INSTAL_DEPORTIVA',
  'ALUMBRADO',
]

const ID_DE_TABLA: Record<TablaEiel, string> = {
  INFRAESTR_VIARIA: 'viario-declarado-mal-estado',
  PARQUE: 'zonas-verdes-declaradas-mal-estado',
  INSTAL_DEPORTIVA: 'deportivas-declaradas-mal-estado',
  ALUMBRADO: 'alumbrado-declarado-mal-estado',
}
export const IDS_EIEL: readonly string[] = TABLAS_EIEL.map((t) => ID_DE_TABLA[t])

type PorGrado = AgregadoViario['metros']

/** Lo que cada tabla pone de su parte; lo común se escribe una vez, abajo. */
interface Pieza {
  servicioRelacionado: string
  etiqueta: string
  decimales: number
  /**
   * Lo que la tabla valora. En el alumbrado es la calidad del servicio, que no es
   * sólo el estado de las farolas: el deterioro de los elementos es uno de los
   * criterios del manual (p. 97).
   */
  frases: {
    declara: Declarado
    apertura: string
    cambio: string
    anotado: string
    cierre: string
    /** El rótulo de la encuesta, concordado con lo que se valora. */
    grado: (rotulo: string) => string
  }
  /** Lo que se valora, para decir que falta. */
  loValorado: string
  /** Lo que tiene una fase con grado y sin peso, con la unidad de la tabla. */
  gradoSinPeso: string
  lecturas: {
    fase: number
    huella: string
    /** El peso del porcentaje. */
    peso: PorGrado
    /** Cuántas filas de lo que se mide llevan grado, pesen o no. */
    conGrado: number
  }[]
  /** De la última fase con datos. */
  absoluto: () => string
  notas: () => string[]
  nombresRetenidos: () => number
}

const total = (p: PorGrado) => GRADOS_VALORADOS.reduce((s, g) => s + p[g], 0)
/** Una fase con datos y sin ningún peso con grado no da ninguna cifra. */
const conPeso = (l: Pieza['lecturas'][number]) => total(l.peso) > 0
const enLista = (xs: (string | number)[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs.join('')
/** Sólo las notas cuya condición se cumple. */
const siHay = (...notas: [number, string][]) => notas.filter(([n]) => n > 0).map(([, t]) => t)

const DE_ESTADO: Pieza['frases'] = {
  declara: 'estado',
  apertura: 'Es el estado',
  cambio: 'cambio de estado',
  anotado: 'el estado de cada sitio',
  grado: (rotulo) => rotulo.toLowerCase(),
  cierre:
    'El estado no depende sólo de lo que gasta el ayuntamiento: se publica junto al coste, ' +
    'nunca dividido por él.',
}
const DE_CALIDAD: Pieza['frases'] = {
  declara: 'calidad',
  apertura: 'Es la calidad del servicio',
  cambio: 'cambio de calidad',
  anotado: 'la de cada tramo',
  // «La calidad», femenina: «Bueno» → «buena»; «Regular» no cambia.
  grado: (rotulo) => rotulo.toLowerCase().replace(/o$/, 'a'),
  cierre:
    'Esa calidad no depende sólo de lo que gasta el ayuntamiento: se publica junto al coste, ' +
    'nunca dividida por él.',
}

function piezaViario({ porFase }: EielSnapshot['tablas']['viario']): Pieza {
  const ultima = porFase.at(-1)
  return {
    servicioRelacionado: 'a1532-150p-coste-unitario',
    etiqueta: 'Longitud de calles y plazas declarada en mal estado',
    decimales: 2,
    frases: DE_ESTADO,
    loValorado: 'metros de calle con grado',
    gradoSinPeso: 'calles o plazas con grado, pero sin metros anotados',
    lecturas: porFase.map((f) => ({ ...f, peso: f.metros, conGrado: f.tramosConGrado })),
    absoluto: () => {
      const { sinPavimentar, travesias, enEjecucion } = ultima.aparte
      const aparte = siHay(
        [sinPavimentar.metros, `${fmt(sinPavimentar.metros)} m sin pavimentar`],
        [travesias.metros, `${fmt(travesias.metros)} m de travesías`],
        [enEjecucion.metros, `${fmt(enEjecucion.metros)} m en ejecución`],
      )
      return (
        `${fmt(ultima.metros.M)} m de ${fmt(total(ultima.metros))} m valorados` +
        (aparte.length ? ` · aparte, ${enLista(aparte)}` : '')
      )
    },
    notas: () => {
      const { sinPavimentar, travesias, enEjecucion } = ultima.aparte
      const viviendas = sinPavimentar.viviendas === 1 ? 'vivienda' : 'viviendas'
      return [
        // El diccionario (p. 69) y el manual (p. 25) no las miden igual: no se dice cómo.
        'Las plazas entran con la longitud que les da la encuesta, no con la de un eje de calle.',
        ...siHay(
          [
            sinPavimentar.metros,
            `${ROTULO_ESTADO.NP}: ${fmt(sinPavimentar.metros)} m, con ` +
              `${fmt(sinPavimentar.viviendas)} ${viviendas} sin acceso pavimentado. ` +
              'No entran en el porcentaje.',
          ],
          [
            travesias.metros,
            `Travesías (tramos urbanos de carretera): ${fmt(travesias.metros)} m, contadas aparte.`,
          ],
          [
            enEjecucion.metros,
            `${ROTULO_ESTADO.E}: ${fmt(enEjecucion.metros)} m, contados aparte.`,
          ],
          [
            ultima.metros.R,
            `${ultima.metros.R === 1 ? 'Declarado' : 'Declarados'} en estado regular: ` +
              `${fmt(ultima.metros.R)} m.`,
          ],
        ),
      ]
    },
    nombresRetenidos: () => 0,
  }
}

function piezaEquipamiento(
  { porFase }: TablaEquipamiento,
  textos: {
    servicioRelacionado: string
    etiqueta: string
    uno: string
    varios: string
    /** Lo que sigue al nombre en la cuenta, si algo le falta por decir. */
    calificador?: string
    notaPropia?: string
  },
): Pieza {
  const ultima = porFase.at(-1)
  const cuantas = (n: number) => `${fmt(n)} ${n === 1 ? textos.uno : textos.varios}`
  return {
    servicioRelacionado: textos.servicioRelacionado,
    etiqueta: textos.etiqueta,
    decimales: 1,
    frases: DE_ESTADO,
    loValorado: 'superficie propia de titular municipal con grado',
    gradoSinPeso: 'sitios con grado, pero sin superficie propia anotada',
    lecturas: porFase.map((f) => ({ ...f, peso: f.m2Propia, conGrado: total(f.n) })),
    // La superficie primero: es la que da el porcentaje; el número solo daría otro.
    absoluto: () =>
      `${fmt(ultima.m2Propia.M)} m² de ${fmt(total(ultima.m2Propia))} m² valorados · ` +
      `${fmt(ultima.n.M)} de ${cuantas(total(ultima.n))}${textos.calificador ?? ''}`,
    notas: () => {
      const { n, enEjecucion, otrosTitulares } = ultima
      return [
        ...siHay(
          [
            enEjecucion,
            `${ROTULO_ESTADO.E}: ${cuantas(enEjecucion)}, ` +
              `${enEjecucion === 1 ? 'contada' : 'contadas'} aparte.`,
          ],
          [n.R, `${n.R === 1 ? 'Declarada' : 'Declaradas'} en estado regular: ${cuantas(n.R)}.`],
          [
            otrosTitulares,
            `${cuantas(otrosTitulares)} ` +
              (otrosTitulares === 1
                ? 'figura con otro titular en la encuesta y no se cuenta.'
                : 'figuran con otro titular en la encuesta y no se cuentan.'),
          ],
        ),
        'El porcentaje pesa por la superficie propia de cada sitio (cubierta más al aire libre), ' +
          'no por su parcela.',
        ...(textos.notaPropia ? [textos.notaPropia] : []),
      ]
    },
    nombresRetenidos: () => ultima.nombresRetenidos,
  }
}

function piezaAlumbrado({ porFase }: EielSnapshot['tablas']['alumbrado']): Pieza {
  const ultima = porFase.at(-1)
  const luces = (n: number) => `${fmt(n)} ${n === 1 ? 'punto' : 'puntos'} de luz`
  return {
    servicioRelacionado: 'a165-coste-unitario',
    etiqueta: 'Puntos de luz con calidad de servicio declarada mala',
    decimales: 1,
    frases: DE_CALIDAD,
    loValorado: 'puntos de luz con grado',
    gradoSinPeso: 'tramos de alumbrado con grado, pero sin puntos de luz anotados',
    lecturas: porFase.map((f) => ({ ...f, peso: f.puntos, conGrado: f.tramosConGrado })),
    absoluto: () => `${fmt(ultima.puntos.M)} de ${luces(total(ultima.puntos))}`,
    notas: () => {
      const { puntos, enEjecucion } = ultima
      return siHay(
        [
          enEjecucion,
          `${ROTULO_ESTADO.E}: ${luces(enEjecucion)}, ` +
            `${enEjecucion === 1 ? 'contado' : 'contados'} aparte.`,
        ],
        // Con la palabra de esta tabla: su grado es de calidad del servicio, que abarca
        // más que el estado de las farolas (manual, p. 97).
        [
          puntos.R,
          `${puntos.R === 1 ? 'Declarado' : 'Declarados'} con calidad de servicio regular: ` +
            `${luces(puntos.R)}.`,
        ],
      )
    },
    nombresRetenidos: () => 0,
  }
}

const PIEZA: Record<TablaEiel, (t: EielSnapshot['tablas']) => Pieza> = {
  INFRAESTR_VIARIA: (t) => piezaViario(t.viario),
  PARQUE: (t) =>
    piezaEquipamiento(t.zonasVerdes, {
      servicioRelacionado: 'a171-170p-coste-unitario',
      etiqueta: 'Superficie de zonas verdes municipales declarada en mal estado',
      uno: 'zona verde',
      varios: 'zonas verdes',
      // El título del cuadro 53 (manual, p. 109), que abarca más que «zona verde».
      notaPropia:
        'La tabla de la encuesta se titula «Parques, jardines y áreas naturales»; aquí no se quita ' +
        'ninguna fila por el tipo de espacio.',
    }),
  INSTAL_DEPORTIVA: (t) =>
    piezaEquipamiento(t.deportivas, {
      servicioRelacionado: 'a342-340p-coste-unitario',
      etiqueta:
        'Superficie de instalaciones deportivas de titular municipal declarada en mal estado',
      uno: 'instalación',
      varios: 'instalaciones',
      // La fila de /eficiencia no enseña las salvedades: que entran los patios
      // de los colegios tiene que ir en la propia cuenta.
      calificador: ' de titular municipal, incluidas las de centros docentes',
      // Regla del manual (pp. 100–101), no un recuento.
      notaPropia:
        'La encuesta incluye entre las instalaciones deportivas las de los centros docentes ' +
        'públicos que pueden usarse fuera del horario lectivo.',
    }),
  ALUMBRADO: (t) => piezaAlumbrado(t.alumbrado),
}

function comoSeLee(pieza: Pieza): string {
  const { lecturas, frases } = pieza
  // La escala entera, no los grados vistos: que no haya ningún «regular» también es un dato.
  const grados = GRADOS_VALORADOS.map((g) => frases.grado(ROTULO_ESTADO[g]))
  // Las que traen la cifra, que son las de la serie; las demás van en una nota.
  const fases = lecturas.filter(conPeso).map((l) => l.fase)
  const leidas =
    fases.length > 1 ? `se leen las fases ${enLista(fases)}` : `se lee la fase ${fases[0]}`
  return (
    `${frases.apertura} que anota la entidad que elabora la Encuesta de Infraestructura y Equipamientos Locales ` +
    `(${enLista(grados)}), con los criterios de su manual: no es una medición ni una auditoría, ` +
    'y el dato no trae la fecha en que se anotó. La encuesta se entrega al ministerio por fases; ' +
    // Sin la fecha de constitución de la corporación: junto a una cifra de estado
    // invita a atribuírsela a alguien, y eso es lo que estos resultados no hacen.
    `aquí ${leidas}. ${frases.cierre}`
  )
}

/**
 * La fase del último cambio que el lector puede ver, con la misma comparación y
 * las mismas fases que la fila «Consigue» (`ultimoCambioImpreso`): un cambio
 * anterior a la base de la fila no se nombra.
 */
function contexto(
  serie: IndicadorResultado['serie'],
  { decimales, frases }: Pieza,
): string | undefined {
  const fase = ultimoCambioImpreso(serie, decimales)
  if (fase === null) return undefined
  return (
    `El último cambio de esta cifra aparece en la fase ${fase}. La encuesta no dice la ` +
    `causa de ningún ${frases.cambio} ni cuándo se anotó ${frases.anotado}: puede reflejar un ` +
    'cambio real o una revisión del inventario.'
  )
}

/** Las notas que salen de comparar fases y de los nombres, iguales para todas las tablas. */
function notasComunes({ lecturas, nombresRetenidos, gradoSinPeso }: Pieza): string[] {
  const repetidas = lecturas
    .filter((l, i) => i > 0 && conPeso(l) && l.huella === lecturas[i - 1].huella)
    .map((l) => l.fase)
  /** «La fase 2024 tiene», «Las fases 2023 y 2024 tienen». */
  const lasFases = (fases: number[], una: string, varias: string) =>
    fases.length === 1 ? `La fase ${fases[0]} ${una}` : `Las fases ${enLista(fases)} ${varias}`
  const nombres = nombresRetenidos()
  // Sin peso no hay porcentaje, pero no es lo mismo que no haya grado: se dice cuál.
  const sinPeso = lecturas.filter((l) => !conPeso(l))
  const sinGrado = sinPeso.filter((l) => l.conGrado === 0).map((l) => l.fase)
  const soloGrado = sinPeso.filter((l) => l.conGrado > 0).map((l) => l.fase)
  return siHay(
    [
      sinGrado.length,
      `${lasFases(sinGrado, 'tiene', 'tienen')} datos, pero ninguno con grado en lo que aquí se mide.`,
    ],
    [
      soloGrado.length,
      `${lasFases(soloGrado, 'tiene', 'tienen')} ${gradoSinPeso}, y no ` +
        `${soloGrado.length === 1 ? 'da' : 'dan'} un porcentaje.`,
    ],
    [
      repetidas.length,
      `${lasFases(repetidas, 'trae', 'traen')}, en lo que aquí se mide, los mismos datos que la fase leída anterior.`,
    ],
    [
      nombres,
      nombres === 1
        ? '1 nombre no se publica porque llega ilegible; su fila se cuenta igual.'
        : `${fmt(nombres)} nombres no se publican porque llegan ilegibles; sus filas se cuentan igual.`,
    ],
  )
}

/**
 * Un `eiel.json` escrito antes de que existieran `tramosConGrado` o `nombreUnico`
 * no trae con qué decir por qué una fase no da porcentaje, ni si un nombre se
 * repite. Sin esto pasaría en silencio y sin la salvedad.
 */
function exigirEsquemaActual({ tablas }: EielSnapshot): void {
  const falta = (clave: string, campo: string): never => {
    throw new Error(
      `[eiel] tablas.${clave} viene sin «${campo}»: eiel.json es de un esquema anterior. ` +
        'Hay que volver a hacer el avance (npm run scrape:eiel) y, leído, confirmarlo ' +
        '(npm run scrape:eiel -- --confirmar), que lo escribe entero. No hay que borrarlo',
    )
  }
  for (const clave of ['viario', 'alumbrado'] as const) {
    if (!tablas[clave].porFase.every((f) => Number.isInteger(f.tramosConGrado)))
      falta(clave, 'tramosConGrado')
  }
  for (const clave of ['zonasVerdes', 'deportivas'] as const) {
    if (!(tablas[clave].ultimo?.filas ?? []).every((m) => typeof m.nombreUnico === 'boolean'))
      falta(clave, 'nombreUnico')
  }
}

/** La procedencia, si la trae: un `eiel.json` retocado con otra no da resultados. */
function exigirDescargaValida({ fuente, generatedAt }: EielSnapshot): void {
  if (fuente.descarga === undefined) return
  const rechazo = rechazoDeDescarga(fuente.descarga, hoyEnMadrid(new Date(generatedAt)))
  if (rechazo) throw new Error(`[eiel] fuente.descarga: ${rechazo}`)
}

export function resultadosEiel(snap: EielSnapshot): {
  items: IndicadorResultado[]
  omitidas: { tabla: TablaEiel; motivo: string }[]
} {
  exigirEsquemaActual(snap)
  exigirDescargaValida(snap)
  const items: IndicadorResultado[] = []
  const omitidas: { tabla: TablaEiel; motivo: string }[] = []

  for (const tabla of TABLAS_EIEL) {
    const omitir = (motivo: string) => omitidas.push({ tabla, motivo })
    if (!TABLAS_CON_RESULTADO.includes(tabla)) {
      omitir('sus códigos no se han leído en la documentación del ministerio')
      continue
    }
    const pieza = PIEZA[tabla](snap.tablas)
    const ultima = pieza.lecturas.at(-1)
    if (!ultima) {
      omitir('ninguna fase leída trae datos')
      continue
    }
    if (total(ultima.peso) === 0) {
      omitir(`la fase ${ultima.fase} no trae ${pieza.loValorado}`)
      continue
    }
    // Una fase antigua sin nada valorado no es un 0 %: no es un punto.
    const serie = pieza.lecturas
      .filter(conPeso)
      .map((l) => ({ anio: l.fase, valor: (100 * l.peso.M) / total(l.peso) }))
    const deCambio = contexto(serie, pieza)

    items.push({
      id: ID_DE_TABLA[tabla],
      servicioRelacionado: pieza.servicioRelacionado,
      etiqueta: pieza.etiqueta,
      valor: serie.at(-1).valor,
      unidad: '%',
      decimales: pieza.decimales,
      escala: 'porcentaje',
      declara: pieza.frases.declara,
      absoluto: pieza.absoluto(),
      periodo: `fase ${ultima.fase}`,
      serie,
      pares: null,
      ...(deCambio ? { contexto: deCambio } : {}),
      comoSeLee: comoSeLee(pieza),
      caveats: [...pieza.notas(), ...notasComunes(pieza)],
      fuente: {
        nombre: snap.fuente.nombre,
        url: snap.fuente.url,
        // Sin ellas queda vacía, y el validador rechaza el resultado.
        atribucion: [snap.fuente.atribucion, snap.fuente.licencia].filter(Boolean).join(' · '),
      },
    })
  }
  return { items, omitidas }
}

// ── La orden en dos pasos: leer el avance y confirmarlo ──────────────────────

/** JSON con las claves en orden: dos objetos iguales dan el mismo texto. */
const canonico = (x: unknown): string =>
  JSON.stringify(x, (_k, v) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  )

/** La huella de lo que se publicaría: todo el snapshot menos `generatedAt`. */
export function huellaDeSnapshot({ generatedAt: _fecha, ...resto }: EielSnapshot): string {
  return sha256Short(canonico(resto))
}

type Malo = AgregadoEquipamiento['malos'][number]
/** La fila entera, no sólo el nombre: dos nombres que se cruzan son otra lista. */
const filaEscrita = (m: Malo) =>
  `${m.nombre === null ? '[nombre ilegible]' : `«${m.nombre}»`} (${m.entidad}) · ` +
  `${fmt(m.m2Propia)} m², parcela de ${fmt(m.m2Parcela)} m²`

/** Los sitios que la página listaría por su nombre, para que se lean antes de confirmar. */
export function listaDeMalos(s: EielSnapshot): string[] {
  return (['PARQUE', 'INSTAL_DEPORTIVA'] as const).flatMap((tabla) => {
    const { ultimo } = s.tablas[CLAVE_DE_TABLA[tabla]] as TablaEquipamiento
    return (ultimo?.filas ?? []).map((m) => `${tabla} · fase ${ultimo.fase}: ${filaEscrita(m)}`)
  })
}

/**
 * Lo que está en `xs` y no en `ys`, contando repetidos. Que un nombre deje de ser
 * único no saca a nadie de la lista: eso no se mira.
 */
function menos(xs: Malo[], ys: Malo[]): Malo[] {
  const clave = ({ nombreUnico: _u, ...fila }: Malo) => canonico(fila)
  const quedan = ys.map(clave)
  return xs.filter((x) => {
    const i = quedan.indexOf(clave(x))
    if (i >= 0) quedan.splice(i, 1)
    return i < 0
  })
}

/**
 * Qué es ahora de un sitio que ya no está en la lista, según las filas de la fase
 * nueva. La lista no guarda más clave que el nombre y la entidad, así que sólo se
 * dice si ese nombre es único en su entidad entre TODAS las filas de las dos
 * páginas: la de antes ya no está, y por eso su fila lo trae apuntado
 * (`nombreUnico`). Con un tocayo se diría de un sitio lo que es del otro. Nunca
 * por qué cambió.
 */
function queFueDe(m: Malo, filas: FilaEquipamiento[] | null): string {
  if (filas && m.nombre !== null) {
    const ahora = filas.filter((f) => f.nombre === m.nombre && f.ent === m.entidad)
    if (!m.nombreUnico || ahora.length > 1) {
      return 'no se puede saber qué fue de él: su nombre no es único'
    }
    const [f] = ahora
    if (!f) return 'en esa fase ya no aparece ningún sitio con ese nombre en esa entidad'
    if (f.titular !== TITULAR_MUNICIPAL) {
      return 'en esa fase figura con otro titular y no se cuenta'
    }
    return f.estado === 'M'
      ? 'sigue declarado en mal estado en esa fase, con otra superficie u otra parcela'
      : `ya no se declara en mal estado en esa fase: consta como «${ROTULO_ESTADO[f.estado]}»`
  }
  return (
    'esa fila ya no está en la lista; con lo leído no se sabe si cambió de grado o de medidas, ' +
    'o si ya no aparece'
  )
}

/**
 * Lo que cambia en una tabla: las fases cuyas medidas se mueven, las filas de la
 * lista y los nombres ilegibles. `resto` dice si cambia algo más que esas líneas no
 * cuentan: una fase que vuelve a entregarse no puede tapar otro cambio.
 */
function cambiosDeTabla(
  tabla: TablaEiel,
  previo: EielSnapshot | null,
  nuevo: EielSnapshot,
  paginas: PaginaEiel[],
): { lineas: string[]; resto: boolean } {
  interface Leida {
    porFase: Fase<{ nombresRetenidos?: number }>[]
    ultimo?: TablaEquipamiento['ultimo']
  }
  const vacia: Leida = { porFase: [] }
  const antes: Leida = previo?.tablas[CLAVE_DE_TABLA[tabla]] ?? vacia
  const ahora: Leida = nuevo.tablas[CLAVE_DE_TABLA[tabla]]
  const de = (t: Leida, fase: number) => t.porFase.find((f) => f.fase === fase)

  const movidas = [...new Set([...antes.porFase, ...ahora.porFase].map((f) => f.fase))]
    .sort((a, b) => a - b)
    .filter((fase) => de(antes, fase)?.huella !== de(ahora, fase)?.huella)
  const deFases = movidas.flatMap((fase) => {
    const [a, b] = [de(antes, fase), de(ahora, fase)]
    const donde = `${tabla} · fase ${fase}:`
    if (!a) return [`${donde} nueva`]
    if (!b) return [`${donde} tenía datos y ahora no`]
    return [
      `${donde} vuelve a entregarse con otras medidas`,
      ...(a.nombresRetenidos === b.nombresRetenidos
        ? []
        : [`${donde} nombres ilegibles, ${a.nombresRetenidos} → ${b.nombresRetenidos}`]),
    ]
  })

  const [malosAntes, malosAhora] = [antes, ahora].map((t) => t.ultimo?.filas ?? [])
  const faseDe = (t: Leida) => t.ultimo?.fase ?? null
  const [faseAntes, fase] = [faseDe(antes), faseDe(ahora)]
  const lista = `${tabla} · ${fase === null ? '' : `fase ${fase}, `}declarados en mal estado:`
  const venia = fase === faseAntes ? '' : ` (estaba en la de la fase ${faseAntes})`
  const pagina = paginas.find((p) => p.tabla === tabla && p.fase === fase)
  const filas = pagina ? (pagina.filas as FilaEquipamiento[]) : null
  const sale = (m: Malo) =>
    fase === null ? 'ninguna fase leída trae ya datos de esta tabla' : queFueDe(m, filas)
  const deLaLista = previo
    ? [
        ...menos(malosAntes, malosAhora).map(
          (m) => `${lista} sale ${filaEscrita(m)}${venia}: ${sale(m)}`,
        ),
        ...menos(malosAhora, malosAntes).map((m) => `${lista} entra ${filaEscrita(m)}`),
      ]
    : []

  // Con las mismas filas aún puede cambiar su orden, o la fase de la que se dice que son.
  const otraFase = movidas.includes(faseAntes) || movidas.includes(fase)
  const sinContar = (t: Leida) =>
    canonico({
      porFase: t.porFase.filter((f) => !movidas.includes(f.fase)),
      fase: otraFase ? null : faseDe(t),
      filas: deLaLista.length ? null : (t.ultimo?.filas ?? null),
    })
  return { lineas: [...deFases, ...deLaLista], resto: sinContar(antes) !== sinContar(ahora) }
}

function cambiosDeValores(previo: EielSnapshot | null, nuevo: EielSnapshot): string[] {
  const valores = (s: EielSnapshot | null) =>
    new Map((s ? resultadosEiel(s).items : []).map((r) => [r.id, r.valor]))
  const [antes, ahora] = [valores(previo), valores(nuevo)]
  const cifra = (n: number | undefined) =>
    n === undefined
      ? 'sin resultado'
      : `${n.toLocaleString('es-ES', { maximumFractionDigits: 4 })} %`
  return IDS_EIEL.filter((id) => antes.get(id) !== ahora.get(id)).map(
    (id) => `${id}: ${cifra(antes.get(id))} → ${cifra(ahora.get(id))}`,
  )
}

/**
 * Lo que cambiaría en el sitio, una línea por cambio. Lo que ninguna otra línea
 * cuenta (la fuente, una fase consultada y vacía) sale en la última: un avance
 * con cambios nunca los calla.
 */
function cambiosEntre(
  previo: EielSnapshot | null,
  nuevo: EielSnapshot,
  paginas: PaginaEiel[],
): string[] {
  const porTabla = TABLAS_EIEL.map((tabla) => ({
    clave: CLAVE_DE_TABLA[tabla],
    ...cambiosDeTabla(tabla, previo, nuevo, paginas),
  }))
  const otros = previo
    ? [
        ...(['fuente', 'fases', 'stats'] as const).filter(
          (k) => canonico(previo[k]) !== canonico(nuevo[k]),
        ),
        ...porTabla.filter((t) => t.resto).map((t) => `tablas.${t.clave}`),
      ]
    : []
  const cambios = [
    ...porTabla.flatMap((t) => t.lineas),
    ...cambiosDeValores(previo, nuevo),
    ...(otros.length ? [`también cambia: ${otros.join(', ')}`] : []),
  ]
  // Lo que garantiza que «ninguno» quiera decir ninguno, venga lo que venga en `previo`.
  if (!cambios.length && previo && huellaDeSnapshot(previo) !== huellaDeSnapshot(nuevo)) {
    return ['cambia algo que este avance no sabe nombrar']
  }
  return cambios
}

/** ¿Falta la licencia comprobada, o alguno de los dos textos que la acompañan? */
export function faltaLaLicencia(f: EielSnapshot['fuente']): boolean {
  return !f.licenciaComprobada || !f.atribucion || !f.licencia
}

/**
 * ¿Se escribe `eiel.json`? Las reglas van en este orden:
 *
 *  1. sin la licencia comprobada y sus textos, nunca;
 *  2. si nada cambia, confirmar vuelve a fechar y repite el recálculo: las cifras
 *     son las mismas, y por eso vale también en veda;
 *  3. en veda electoral, nada que cambie: ni una fase nueva, ni una que vuelve a
 *     entregarse, ni la primera escritura;
 *  4. lo demás, sólo si una persona confirma el avance que leyó.
 */
export function decidirEscritura(a: {
  /** `null`: no hay `eiel.json`. Uno que no se puede leer no es `null`. */
  previo: EielSnapshot | null
  nuevo: EielSnapshot
  /** Las páginas de `nuevo`, para decir qué es ahora de un sitio que sale de la lista. */
  paginas?: PaginaEiel[]
  licencia: Comprobacion | null
  veda: boolean
  confirmar: boolean
}): {
  escribir: boolean
  motivo: 'sin-licencia' | 'veda' | 'sin-confirmar' | 'sin-cambios' | 'confirmado'
  cambios: string[]
} {
  const { previo, nuevo, paginas = [], licencia, veda, confirmar } = a
  const cambios = cambiosEntre(previo, nuevo, paginas)
  if (faltaLaLicencia({ ...nuevo.fuente, licenciaComprobada: licencia })) {
    return { escribir: false, motivo: 'sin-licencia', cambios }
  }
  if (previo && huellaDeSnapshot(previo) === huellaDeSnapshot(nuevo)) {
    return { escribir: confirmar, motivo: 'sin-cambios', cambios }
  }
  if (veda) return { escribir: false, motivo: 'veda', cambios }
  if (!confirmar) return { escribir: false, motivo: 'sin-confirmar', cambios }
  return { escribir: true, motivo: 'confirmado', cambios }
}

/** Páginas vacías en todas las fases son una sesión rota, no una encuesta sin nada. */
export function exigirAlgunDato(snap: EielSnapshot): void {
  if (!snap.stats.fasesConDatos.length) {
    throw new Error('[eiel] ninguna fase de ninguna tabla trae datos: la lectura no vale')
  }
}

/** Lo que el primer paso deja escrito para que el segundo sólo pueda confirmar eso. */
export interface AvanceEiel {
  huella: string
  consultadoEl: string
  /** Si las respuestas no las pidió el programa. */
  descarga?: DescargaAMano
}
export const HORAS_DE_AVANCE = 24

/**
 * El snapshot del avance, rehecho de la caché. Lanza si no hay avance, si ha
 * caducado o si lo rehecho no es lo que se leyó en el primer paso.
 */
export async function confirmarAvance(a: {
  /** Lo leído de `avance.json`, sin validar; `null` si no está. */
  avance: unknown
  ahora: Date
  reconstruir: (
    consultadoEl: string,
    descarga?: DescargaAMano,
  ) => EielSnapshot | Promise<EielSnapshot>
}): Promise<EielSnapshot> {
  const negar = (motivo: string): never => {
    throw new Error(`[eiel] no se confirma: ${motivo}. Primero, el avance: npm run scrape:eiel`)
  }
  if (a.avance === null) negar('no hay ningún avance que confirmar')
  const { huella, consultadoEl, descarga } = a.avance as Partial<AvanceEiel>
  const leido = typeof consultadoEl === 'string' ? Date.parse(consultadoEl) : NaN
  if (typeof huella !== 'string' || Number.isNaN(leido)) negar('avance.json no es un avance')
  const horas = (a.ahora.getTime() - leido) / 3_600_000
  if (horas < 0 || horas >= HORAS_DE_AVANCE) {
    negar(`el avance es del ${consultadoEl} y sólo vale ${HORAS_DE_AVANCE} horas`)
  }
  const rechazo = descarga && rechazoDeDescargaFirmada(descarga, hoyEnMadrid(a.ahora))
  if (rechazo) negar(rechazo)
  const snap = await a.reconstruir(consultadoEl, descarga)
  if (huellaDeSnapshot(snap) !== huella) negar('lo guardado en la caché ya no es ese avance')
  return snap
}

// ── Hacia indicadores.json ───────────────────────────────────────────────────

/**
 * Los resultados, ya pasados por el validador que usa `compute:indicadores`. Los
 * dos pasos de la orden la llaman: lo que no se podría publicar no llega ni a avance.
 */
export function resultadosPublicables(snap: EielSnapshot): ReturnType<typeof resultadosEiel> {
  const r = resultadosEiel(snap)
  validarResultados({ items: r.items, ausencias: [] })
  return r
}

/** Los resultados de la EIEL que ya están publicados, tal cual. */
function publicadosEn(indicadores: unknown): IndicadorResultado[] {
  const items = (indicadores as { resultados?: { items?: IndicadorResultado[] } } | null)
    ?.resultados?.items
  if (!Array.isArray(items)) {
    throw new Error(
      '[eiel] el indicadores.json en disco no trae resultados.items: no se sabe qué hay publicado',
    )
  }
  return items.filter((i) => IDS_EIEL.includes(i.id))
}

/**
 * Los resultados que `compute-indicadores.ts` publica. Los ficheros llegan como
 * funciones para no abrir el que no toca, y lo que ellas lancen sube tal cual:
 * un fichero que está y no se puede leer no es «sin resultado».
 *
 * En veda electoral no se recalcula nada: se arrastra, letra por letra, lo que
 * ya estaba publicado. La pasada nocturna no mueve estas cifras ni su prosa.
 *
 * Por la veda sólo se pregunta si hay algo de la EIEL que decidir. Preguntar
 * falla cerrado si `promises.json` no se lee, y una pasada sin nada de la EIEL no
 * tiene por qué caer por eso.
 */
export function eielParaIndicadores(a: {
  /** ¿Existe `eiel.json`? */
  hayFichero: boolean
  snapshot: () => EielSnapshot
  /** El `indicadores.json` que hay en disco; `null` sólo si no existe. */
  indicadores: () => unknown
  /** `vedaActiva()`: la fecha de fin de la veda, o `null` si no la hay. */
  veda: () => string | null
}): { items: IndicadorResultado[]; avisos: string[] } {
  const sinResultado = { items: [], avisos: ['sin resultado de EIEL — no hay eiel.json'] }
  if (!a.hayFichero && nadaPublicado(a.indicadores)) return sinResultado

  const veda = a.veda()
  if (veda !== null) {
    const items = publicadosEn(a.indicadores())
    return {
      items,
      avisos: [
        `EIEL: veda electoral hasta ${veda} — no se recalcula; ` +
          `se conservan los resultados ya publicados (${items.length})`,
      ],
    }
  }
  if (!a.hayFichero) return sinResultado
  const { items, omitidas } = resultadosEiel(a.snapshot())
  return {
    items,
    avisos: omitidas.map((o) => `EIEL: sin resultado de ${o.tabla} — ${o.motivo}`),
  }
}

/** Sólo si se sabe: un fichero ilegible no dice que no hubiera nada, y manda la veda. */
function nadaPublicado(indicadores: () => unknown): boolean {
  try {
    const enDisco = indicadores()
    return enDisco === null || publicadosEn(enDisco).length === 0
  } catch {
    return false
  }
}

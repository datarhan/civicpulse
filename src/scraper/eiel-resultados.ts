/**
 * De las páginas leídas de la EIEL (`eiel.ts`) al snapshot, y del snapshot a los
 * resultados que van junto a sus tarjetas de coste de `/eficiencia`.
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
import {
  GRADOS_VALORADOS,
  ROTULO_ESTADO,
  TABLAS_EIEL,
  agregarAlumbrado,
  agregarEquipamiento,
  agregarViario,
  huellaDeFase,
  type AgregadoAlumbrado,
  type AgregadoEquipamiento,
  type AgregadoViario,
  type FilaAlumbrado,
  type FilaViario,
  type PaginaEiel,
  type TablaEiel,
} from './eiel'
import type { IndicadorResultado } from './resultados'

// ── El snapshot ──────────────────────────────────────────────────────────────

type Fase<T> = { fase: number; huella: string } & T

interface TablaEquipamiento {
  porFase: Fase<Omit<AgregadoEquipamiento, 'malos'>>[]
  /** Los declarados en mal estado en la última fase con datos. */
  ultimo: { fase: number; filas: AgregadoEquipamiento['malos'] } | null
}

export interface EielSnapshot {
  generatedAt: string
  fuente: {
    nombre: string
    url: string
    atribucion: string
    licencia: string
    licenciaComprobada: { donde: string; texto: string; fecha: string }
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
  /** Lo que la tabla valora; en el alumbrado, la calidad del servicio y no un estado. */
  frases: { apertura: string; cambio: string; anotado: string; cierre: string }
  /** Lo que se valora, para decir que falta. */
  loValorado: string
  lecturas: {
    fase: number
    huella: string
    /** El peso del porcentaje. */
    peso: PorGrado
  }[]
  /** De la última fase con datos. */
  absoluto: () => string
  notas: () => string[]
  nombresRetenidos: () => number
}

const total = (p: PorGrado) => GRADOS_VALORADOS.reduce((s, g) => s + p[g], 0)
const enLista = (xs: (string | number)[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs.join('')
/** Sólo las notas cuya condición se cumple. */
const siHay = (...notas: [number, string][]) => notas.filter(([n]) => n > 0).map(([, t]) => t)

const DE_ESTADO: Pieza['frases'] = {
  apertura: 'Es el estado que anotan',
  cambio: 'cambio de estado',
  anotado: 'el estado de cada sitio',
  cierre:
    'El estado no depende sólo de lo que gasta el ayuntamiento: se publica junto al coste, ' +
    'nunca dividido por él.',
}
const DE_CALIDAD: Pieza['frases'] = {
  apertura: 'Es la calidad del servicio que anotan',
  cambio: 'cambio de calidad',
  anotado: 'la de cada tramo',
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
    lecturas: porFase.map((f) => ({ ...f, peso: f.metros })),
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
          [ultima.metros.R, `Declarados en estado regular: ${fmt(ultima.metros.R)} m.`],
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
    lecturas: porFase.map((f) => ({ ...f, peso: f.m2Propia })),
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
          [n.R, `Declaradas en estado regular: ${cuantas(n.R)}.`],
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
    lecturas: porFase.map((f) => ({ ...f, peso: f.puntos })),
    absoluto: () => `${fmt(ultima.puntos.M)} de ${luces(total(ultima.puntos))}`,
    notas: () => {
      const { puntos, enEjecucion } = ultima
      return siHay(
        [
          enEjecucion,
          `${ROTULO_ESTADO.E}: ${luces(enEjecucion)}, ` +
            `${enEjecucion === 1 ? 'contado' : 'contados'} aparte.`,
        ],
        // «Calidad de servicio» y no «estado»: es lo que esta tabla valora.
        [puntos.R, `Declarados con calidad de servicio regular: ${luces(puntos.R)}.`],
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
      calificador: ' de titular municipal',
      // Regla del manual (pp. 100–101), no un recuento.
      notaPropia:
        'La encuesta incluye entre las instalaciones deportivas las de los centros docentes ' +
        'públicos que pueden usarse fuera del horario lectivo.',
    }),
  ALUMBRADO: (t) => piezaAlumbrado(t.alumbrado),
}

/** «2023-06-17» → «17 de junio de 2023». */
function fechaLarga(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  // El segundo control caza el 31 de febrero, que `Date` corre a marzo.
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    throw new Error(`[eiel] mandatoDesde «${iso}» no es una fecha AAAA-MM-DD`)
  }
  return d.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function comoSeLee(pieza: Pieza, mandatoDesde: string): string {
  const { lecturas, frases } = pieza
  // La escala entera, no los grados vistos: que no haya ningún «regular» también es un dato.
  const grados = GRADOS_VALORADOS.map((g) => ROTULO_ESTADO[g].toLowerCase())
  const fases = lecturas.map((l) => l.fase)
  const leidas =
    fases.length > 1 ? `se leen las fases ${enLista(fases)}` : `se lee la fase ${fases[0]}`
  const constituida = fechaLarga(mandatoDesde)
  return (
    `${frases.apertura} quienes elaboran la Encuesta de Infraestructura y Equipamientos Locales ` +
    `(${enLista(grados)}), con los criterios de su manual: no es una medición ni una auditoría, ` +
    'y el dato no trae la fecha en que se anotó. La encuesta se entrega al ministerio por fases; ' +
    `aquí ${leidas}. ${frases.cierre}` +
    // El hecho, sin asignar ninguna fase a nadie: una fase no es un año natural.
    (fases[0] < Number(mandatoDesde.slice(0, 4))
      ? ` La corporación actual se constituyó el ${constituida}.`
      : '')
  )
}

/**
 * La fase del último cambio que el lector puede ver: hay cambio si las dos cifras
 * se IMPRIMEN distintas. Mismo formato que la página, no `toFixed`: los empates
 * no redondean igual.
 */
function contexto(
  serie: IndicadorResultado['serie'],
  { decimales, frases }: Pieza,
): string | undefined {
  const impreso = (n: number) =>
    n.toLocaleString('es-ES', {
      minimumFractionDigits: decimales,
      maximumFractionDigits: decimales,
    })
  const cambio = serie.findLast((p, i) => i > 0 && impreso(p.valor) !== impreso(serie[i - 1].valor))
  if (!cambio) return undefined
  return (
    `El último cambio de esta cifra aparece en la fase ${cambio.anio}. La encuesta no dice la ` +
    `causa de ningún ${frases.cambio} ni cuándo se anotó ${frases.anotado}: puede reflejar un ` +
    'cambio real o una revisión del inventario.'
  )
}

/** Las notas que salen de comparar fases y de los nombres, iguales para todas las tablas. */
function notasComunes({ lecturas, nombresRetenidos }: Pieza): string[] {
  const repetidas = lecturas
    .filter((l, i) => i > 0 && l.huella === lecturas[i - 1].huella)
    .map((l) => l.fase)
  const sujeto =
    repetidas.length === 1
      ? `La fase ${repetidas[0]} trae`
      : `Las fases ${enLista(repetidas)} traen`
  const nombres = nombresRetenidos()
  return siHay(
    [
      repetidas.length,
      `${sujeto}, en lo que aquí se mide, los mismos datos que la fase leída anterior.`,
    ],
    [
      nombres,
      nombres === 1
        ? '1 nombre no se publica porque llega ilegible; su fila se cuenta igual.'
        : `${fmt(nombres)} nombres no se publican porque llegan ilegibles; sus filas se cuentan igual.`,
    ],
  )
}

export function resultadosEiel(
  snap: EielSnapshot,
  { mandatoDesde }: { mandatoDesde: string },
): { items: IndicadorResultado[]; omitidas: { tabla: TablaEiel; motivo: string }[] } {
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
      .filter((l) => total(l.peso) > 0)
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
      absoluto: pieza.absoluto(),
      periodo: `fase ${ultima.fase}`,
      serie,
      pares: null,
      ...(deCambio ? { contexto: deCambio } : {}),
      comoSeLee: comoSeLee(pieza, mandatoDesde),
      caveats: [...pieza.notas(), ...notasComunes(pieza)],
      fuente: {
        nombre: snap.fuente.nombre,
        url: snap.fuente.url,
        atribucion: `${snap.fuente.atribucion} · ${snap.fuente.licencia}`,
      },
    })
  }
  return { items, omitidas }
}

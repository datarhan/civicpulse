/**
 * Encuesta de Infraestructura y Equipamientos Locales (EIEL) — el estado que la
 * encuesta DECLARA para las calles, las zonas verdes, las instalaciones
 * deportivas y el alumbrado de Riba-roja (46/214). La publica el ministerio por
 * fases; sus requisitos de entrega de la fase 2026 piden la base entera («se
 * remitirá la base de datos total»). El grado es el que figura en la encuesta:
 * la página no dice cuándo se anotó.
 *
 * La fuente responde JSON, una página por tabla y fase; el CLI
 * (`scripts/scrape-eiel.ts`) hace los GET y este módulo sólo la lee y la suma.
 *
 * Los códigos son los dominios oficiales enteros, no sólo los vistos: manual de
 * instrucciones V.3 (28-03-2025) y diccionario de términos (31-03-2011), que el
 * ministerio mantiene como referencia para las fases 2025 y 2026.
 *
 *   · viario: diccionario p. 69, manual pp. 24–25;
 *   · parques: diccionario pp. 107–109, manual pp. 109–112;
 *   · instalaciones deportivas: diccionario pp. 72–74, manual pp. 100–104;
 *   · alumbrado: diccionario p. 2, manual pp. 96–97. Ahí `calidad` es la calidad
 *     del SERVICIO: el deterioro de farolas y cableado es sólo uno de sus criterios.
 *
 * Tres decisiones que parecen sobrar y no sobran:
 *
 *  1. **Las travesías (`TR`) van aparte**, sea cual sea su estado. Son tramos
 *     urbanos de carretera y la tabla no tiene campo de titular: no puede
 *     mostrar de quién son. Eso basta para no sumarlas junto al coste del
 *     ayuntamiento, y NO basta para escribir que no son municipales.
 *  2. **Cada equipamiento lleva dos superficies.** `s_sola` es la parcela
 *     catastral, no lo que se valora: en la pista de un colegio es el solar del
 *     colegio entero. La propia es `s_cubi + s_aire`.
 *  3. **Lo que no es de titular municipal se aparta lo primero**: cuenta en
 *     `otrosTitulares` y en nada más, ni en ejecución ni con el nombre roto.
 *
 * Y lo que el contrato (`tests/parse-eiel.test.ts`) fija de la lectura:
 *
 *   · una fase sin filas responde 200 con `content: []`: es «sin-datos»,
 *     nunca cero, y sólo si el sobre de la página llega entero;
 *   · se exige la página completa: lo que no se entiende rompe la lectura;
 *   · un nombre no es una clave. Si llega roto se retiene (`null`) y su fila
 *     sigue contando.
 *
 * Módulo puro: sin red, sin ficheros, sin reloj.
 */
import { sha256Short } from './hash'

// ── Los códigos ──────────────────────────────────────────────────────────────

export const TABLAS_EIEL = ['INFRAESTR_VIARIA', 'PARQUE', 'INSTAL_DEPORTIVA', 'ALUMBRADO'] as const
export type TablaEiel = (typeof TABLAS_EIEL)[number]

/** Los estados que valoran algo. Los demás («en ejecución», «no pavimentado») van aparte. */
export const GRADOS_VALORADOS = ['B', 'R', 'M'] as const
type Grado = (typeof GRADOS_VALORADOS)[number]

const ESTADOS_COMUNES = [...GRADOS_VALORADOS, 'E'] as const
const ESTADOS_VIARIO = [...ESTADOS_COMUNES, 'NP'] as const
type EstadoComun = (typeof ESTADOS_COMUNES)[number]
type EstadoViario = (typeof ESTADOS_VIARIO)[number]

export const ESTADOS_POR_TABLA: Record<TablaEiel, readonly EstadoViario[]> = {
  INFRAESTR_VIARIA: ESTADOS_VIARIO,
  PARQUE: ESTADOS_COMUNES,
  INSTAL_DEPORTIVA: ESTADOS_COMUNES,
  ALUMBRADO: ESTADOS_COMUNES,
}

export const ROTULO_ESTADO: Record<EstadoViario, string> = {
  B: 'Bueno',
  R: 'Regular',
  M: 'Malo',
  E: 'En ejecución',
  NP: 'No pavimentado',
}

/** Sólo de PARQUE e INSTAL_DEPORTIVA: en otras tablas las mismas letras significan otra cosa. */
export const TITULARES = ['CA', 'CO', 'EM', 'EP', 'MA', 'MU', 'OT', 'PR', 'PV', 'VE'] as const
type Titular = (typeof TITULARES)[number]
export const TITULAR_MUNICIPAL: Titular = 'MU'

/** Calles y plazas · travesías · otros viarios. */
export const TIPOS_VIARIO = ['CA', 'TR', 'OT'] as const
type TipoViario = (typeof TIPOS_VIARIO)[number]

// ── Lo leído ─────────────────────────────────────────────────────────────────

export interface FilaViario {
  ent: string
  nucleo: string
  tipo: TipoViario
  estado: EstadoViario
  metros: number
  /** «Viviendas sin acceso pavimentado»: la encuesta sólo las admite en tramos `NP`. */
  viviendas: number
}

export interface FilaEquipamiento {
  ent: string
  poblamiento: string
  orden: string
  /** El de la instalación, como lo escribe la fuente; null si llega ilegible. */
  nombre: string | null
  titular: Titular
  estado: EstadoComun
  /** `s_cubi + s_aire`. */
  m2Propia: number
  /** `s_sola`: la parcela catastral. */
  m2Parcela: number
}

export interface FilaAlumbrado {
  ent: string
  nucleo: string
  calidad: EstadoComun
  puntos: number
}

export type FilaEiel = FilaViario | FilaEquipamiento | FilaAlumbrado

export interface PaginaEiel {
  tabla: TablaEiel
  fase: number
  estado: 'con-datos' | 'sin-datos'
  filas: FilaEiel[]
}

const PROVINCIA = '46'
const MUNICIPIO = '214'

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** El valor ofensor, en una línea y corto. */
const visto = (v: unknown) => `«${(JSON.stringify(v) ?? String(v)).slice(0, 80)}»`

function falla(donde: string, que: string): never {
  throw new Error(`[eiel] ${donde}: ${que}`)
}

function texto(fila: Objeto, campo: string, donde: string): string {
  const v = fila[campo]
  if (typeof v !== 'string' || v.trim() === '') falla(donde, `${campo} ${visto(v)} no es un código`)
  return v
}

function peso(fila: Objeto, campo: string, donde: string): number {
  const v = fila[campo]
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    falla(donde, `${campo} ${visto(v)} no es una cantidad`)
  }
  return v
}

function codigo<T extends string>(
  fila: Objeto,
  campo: string,
  dominio: readonly T[],
  donde: string,
): T {
  const v = fila[campo]
  const hallado = dominio.find((c) => c === v)
  if (hallado === undefined) {
    falla(donde, `${campo} ${visto(v)} no está en su dominio (${dominio.join(', ')})`)
  }
  return hallado
}

/** `orden_parq` llega como número; `orden_instal`, como texto con ceros que se conservan. */
function orden(fila: Objeto, campo: string, donde: string): string {
  const v = fila[campo]
  return typeof v === 'number' && Number.isInteger(v) ? String(v) : texto(fila, campo, donde)
}

/** Vacío, sólo cifras o con la codificación rota (UTF-8 leído como Latin-1, U+FFFD) → null. */
function nombreLegible(fila: Objeto, donde: string): string | null {
  const v = fila.nombre
  if (v === null) return null
  if (typeof v !== 'string') falla(donde, `nombre ${visto(v)} no es un texto`)
  return /^[\d\s]*$/.test(v) || /[ÃÂ\uFFFD]/.test(v) ? null : v
}

function leerViario(f: Objeto, donde: string): FilaViario {
  const estado = codigo(f, 'estado', ESTADOS_VIARIO, donde)
  const viviendas = peso(f, 'viv_afecta', donde)
  // La suma sólo mira las viviendas de los tramos NP: en otro se perderían sin aviso.
  if (viviendas > 0 && estado !== 'NP') {
    falla(donde, `viv_afecta ${viviendas} en un tramo ${estado}: sólo cabe en los NP`)
  }
  return {
    ent: texto(f, 'ent', donde),
    nucleo: texto(f, 'nucleo', donde),
    tipo: codigo(f, 'tipo_infr', TIPOS_VIARIO, donde),
    estado,
    metros: peso(f, 'longitud', donde),
    viviendas,
  }
}

function leerEquipamiento(f: Objeto, campoOrden: string, donde: string): FilaEquipamiento {
  return {
    ent: texto(f, 'ent', donde),
    poblamiento: texto(f, 'poblamiento', donde),
    orden: orden(f, campoOrden, donde),
    nombre: nombreLegible(f, donde),
    titular: codigo(f, 'titular', TITULARES, donde),
    estado: codigo(f, 'estado', ESTADOS_COMUNES, donde),
    m2Propia: peso(f, 's_cubi', donde) + peso(f, 's_aire', donde),
    m2Parcela: peso(f, 's_sola', donde),
  }
}

function leerAlumbrado(f: Objeto, donde: string): FilaAlumbrado {
  return {
    ent: texto(f, 'ent', donde),
    nucleo: texto(f, 'nucleo', donde),
    calidad: codigo(f, 'calidad', ESTADOS_COMUNES, donde),
    puntos: peso(f, 'puntos_luz', donde),
  }
}

const LECTOR: Record<TablaEiel, (f: Objeto, donde: string) => FilaEiel> = {
  INFRAESTR_VIARIA: leerViario,
  PARQUE: (f, donde) => leerEquipamiento(f, 'orden_parq', donde),
  INSTAL_DEPORTIVA: (f, donde) => leerEquipamiento(f, 'orden_instal', donde),
  ALUMBRADO: leerAlumbrado,
}

/** Las filas de una página, sólo si el sobre dice que están todas. */
function contenidoCompleto(json: unknown, donde: string): unknown[] {
  if (!esObjeto(json)) falla(donde, `la respuesta ${visto(json)} no es una página`)
  const { content, last, totalElements } = json
  if (!Array.isArray(content)) falla(donde, `content ${visto(content)} no es una lista`)
  // Que falte el campo no dice que falten filas: tampoco se sabe, y rompe igual.
  if (last === undefined) falla(donde, 'falta el campo last')
  if (last !== true) falla(donde, `last ${visto(last)}: no es la última página, faltan filas`)
  if (totalElements === undefined) falla(donde, 'falta el campo totalElements')
  if (totalElements !== content.length) {
    falla(donde, `totalElements ${visto(totalElements)} y ${content.length} filas`)
  }
  return content
}

/** El año de la fila: cuatro cifras, en texto o en número. Nada que haya que convertir. */
function faseDeFila(v: unknown, donde: string): number {
  if (v === undefined) falla(donde, 'falta el campo fase')
  const cifras = typeof v === 'number' ? String(v) : v
  if (typeof cifras !== 'string' || !/^\d{4}$/.test(cifras)) {
    falla(donde, `fase ${visto(v)} no es un año de cuatro cifras`)
  }
  return Number(cifras)
}

/** La fila entera, sin error de la fuente, y del municipio y la fase que se pidieron. */
function filaPropia(fila: unknown, fase: number, donde: string): Objeto {
  if (!esObjeto(fila)) falla(donde, `${visto(fila)} no es una fila`)
  if (fila.truncado !== false) falla(donde, `truncado ${visto(fila.truncado)}`)
  for (const campo of ['mensajeError', 'errorRegistroId']) {
    // Sin la clave no se sabe si hubo error: callar no es decir que no.
    if (!(campo in fila)) falla(donde, `falta la clave ${campo}`)
    if (fila[campo] != null) falla(donde, `${campo} ${visto(fila[campo])}`)
  }
  if (fila.prov !== PROVINCIA || fila.mun !== MUNICIPIO) {
    falla(donde, `prov ${visto(fila.prov)}, mun ${visto(fila.mun)}: es de otro municipio`)
  }
  if (faseDeFila(fila.fase, donde) !== fase) {
    falla(donde, `fase ${visto(fila.fase)}: es de otra fase`)
  }
  return fila
}

/** Un equipamiento es `ent + poblamiento + orden`: repetido, contaría dos veces. */
function sinRepetidas(filas: FilaEiel[], donde: string): void {
  const vistas = new Map<string, number>()
  filas.forEach((f, i) => {
    if (!('orden' in f)) return
    const clave = [f.ent, f.poblamiento, f.orden].join(' · ')
    if (vistas.has(clave)) {
      falla(
        `${donde}, fila ${i + 1}`,
        `clave ${clave} repetida (ya en la fila ${vistas.get(clave)})`,
      )
    }
    vistas.set(clave, i + 1)
  })
}

export function parsePaginaEiel(json: unknown, tabla: TablaEiel, fase: number): PaginaEiel {
  const donde = `${tabla} fase ${fase}`
  const filas = contenidoCompleto(json, donde).map((cruda, i) => {
    const dondeFila = `${donde}, fila ${i + 1}`
    return LECTOR[tabla](filaPropia(cruda, fase, dondeFila), dondeFila)
  })
  sinRepetidas(filas, donde)
  return { tabla, fase, estado: filas.length ? 'con-datos' : 'sin-datos', filas }
}

// ── Lo sumado ────────────────────────────────────────────────────────────────

type PorGrado = Record<Grado, number>
const aCero = (): PorGrado => ({ B: 0, R: 0, M: 0 })

export interface AgregadoViario {
  /** Calles y plazas con grado. */
  metros: PorGrado
  /** Las filas que suman en `metros`: con 0 metros en todas siguen teniendo grado. */
  tramosConGrado: number
  aparte: {
    sinPavimentar: { metros: number; viviendas: number }
    enEjecucion: { metros: number }
    travesias: { metros: number }
  }
}

export function agregarViario(filas: FilaViario[]): AgregadoViario {
  const metros = aCero()
  let tramosConGrado = 0
  const sinPavimentar = { metros: 0, viviendas: 0 }
  const enEjecucion = { metros: 0 }
  const travesias = { metros: 0 }
  for (const f of filas) {
    if (f.tipo === 'OT') {
      falla(
        'INFRAESTR_VIARIA',
        `tipo OT («otros viarios») en ent ${f.ent}, núcleo ${f.nucleo}, ${f.metros} m: ` +
          'no había aparecido nunca y una persona decide si se valora',
      )
    }
    if (f.tipo === 'TR') travesias.metros += f.metros
    else if (f.estado === 'NP') {
      sinPavimentar.metros += f.metros
      sinPavimentar.viviendas += f.viviendas
    } else if (f.estado === 'E') enEjecucion.metros += f.metros
    else {
      metros[f.estado] += f.metros
      tramosConGrado += 1
    }
  }
  return { metros, tramosConGrado, aparte: { sinPavimentar, enEjecucion, travesias } }
}

export interface AgregadoEquipamiento {
  n: PorGrado
  m2Propia: PorGrado
  m2Parcela: PorGrado
  /** Filas municipales en ejecución: no se valoran. */
  enEjecucion: number
  otrosTitulares: number
  /** Filas municipales cuyo nombre llega ilegible; cuentan en todo lo demás. */
  nombresRetenidos: number
  /** Las municipales en `M`, de mayor a menor superficie propia. `entidad` es el código. */
  malos: {
    nombre: string | null
    entidad: string
    m2Propia: number
    m2Parcela: number
    /**
     * ¿Es el único sitio con ese nombre en su entidad, entre TODAS las filas de la
     * página? La lista sólo guarda los `M`, y sin esto un tocayo en `B` no se ve.
     */
    nombreUnico: boolean
  }[]
}

export function agregarEquipamiento(filas: FilaEquipamiento[]): AgregadoEquipamiento {
  const municipales = filas.filter((f) => f.titular === TITULAR_MUNICIPAL)
  const a: AgregadoEquipamiento = {
    n: aCero(),
    m2Propia: aCero(),
    m2Parcela: aCero(),
    enEjecucion: 0,
    otrosTitulares: filas.length - municipales.length,
    nombresRetenidos: municipales.filter((f) => f.nombre === null).length,
    malos: municipales
      .filter((f) => f.estado === 'M')
      .map(({ nombre, ent, m2Propia, m2Parcela }) => ({
        nombre,
        entidad: ent,
        m2Propia,
        m2Parcela,
        nombreUnico:
          nombre !== null && filas.filter((f) => f.ent === ent && f.nombre === nombre).length === 1,
      }))
      .sort((x, y) => y.m2Propia - x.m2Propia),
  }
  for (const f of municipales) {
    if (f.estado === 'E') {
      a.enEjecucion += 1
      continue
    }
    a.n[f.estado] += 1
    a.m2Propia[f.estado] += f.m2Propia
    a.m2Parcela[f.estado] += f.m2Parcela
  }
  return a
}

export interface AgregadoAlumbrado {
  puntos: PorGrado
  /** Las filas que suman en `puntos`: con 0 puntos en todas siguen teniendo grado. */
  tramosConGrado: number
  /** Puntos de luz en ejecución: no se valoran. */
  enEjecucion: number
}

export function agregarAlumbrado(filas: FilaAlumbrado[]): AgregadoAlumbrado {
  const puntos = aCero()
  let tramosConGrado = 0
  let enEjecucion = 0
  for (const f of filas) {
    if (f.calidad === 'E') enEjecucion += f.puntos
    else {
      puntos[f.calidad] += f.puntos
      tramosConGrado += 1
    }
  }
  return { puntos, tramosConGrado, enEjecucion }
}

/**
 * La huella de lo que se mide: todos los campos de la fila menos `nombre`, sin
 * mirar el orden de las filas. Dos fases con la misma huella miden lo mismo
 * aunque la fuente haya cambiado otra cosa.
 */
export function huellaDeFase(filas: FilaEiel[]): string {
  const lineas = filas.map((f) =>
    JSON.stringify(
      Object.entries(f)
        .filter(([campo]) => campo !== 'nombre')
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
  )
  return sha256Short(lineas.sort().join('\n'))
}

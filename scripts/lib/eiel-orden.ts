/**
 * La pasada de la EIEL entera, aparte del CLI para que una prueba pueda correr el
 * mismo montaje que él con un `fetch` de mentira.
 *
 * Son dos permisos, y ninguno vale por el otro:
 *   · preguntar a la fuente (`consulta`): lo necesita el avance que sale a la red.
 *     El que lee una carpeta de respuestas guardadas a mano (`aMano`,
 *     `eiel-a-mano.ts`) no pregunta nada, y no lo mira;
 *   · publicar (`fuente`, con su licencia y su atribución): lo necesita escribir.
 *     `--confirmar` sólo lee la caché, así que sólo mira éste.
 *
 * Sólo `correrEiel` sale de aquí para correr, y mira el permiso antes de leer.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  TABLAS_EIEL,
  parsePaginaEiel,
  type PaginaEiel,
  type TablaEiel,
} from '../../src/scraper/eiel'
import {
  confirmarAvance,
  construirEiel,
  consultaAutomatizadaAdmitida,
  decidirEscritura,
  exigirAlgunDato,
  faltaLaLicencia,
  huellaDeSnapshot,
  licenciaComprobada,
  listaDeMalos,
  MODOS_DE_DESCARGA,
  rechazoDeDescargaFirmada,
  resultadosEiel,
  resultadosPublicables,
  type AvanceEiel,
  type Comprobacion,
  type DescargaAMano,
  type DescargaPublicada,
  type EielSnapshot,
} from '../../src/scraper/eiel-resultados'
import { hoyEnMadrid } from '../../src/scraper/rendimiento-plenos'
import { NO_LLM_STATS, startRun, type RunRecorder } from '../../src/scraper/run-manifest'
import { CarpetaIncompleta, leerCarpeta, type PeticionAMano } from './eiel-a-mano'
import { ficheroEiel, pedirEiel } from './eiel-fetch'
import { vedaActiva } from './veda'

const PRIMERA_FASE = 2016

/** `atribucion` y `licencia` las escribe la respuesta del ministerio, como `licenciaComprobada`. */
const FUENTE: EielSnapshot['fuente'] = {
  nombre: 'Encuesta de Infraestructura y Equipamientos Locales (EIEL)',
  url: 'https://eiel.mpt.es/descarga-informes',
  atribucion: null,
  licencia: null,
  licenciaComprobada,
}

export interface PermisosEiel {
  fuente: EielSnapshot['fuente']
  consulta: Comprobacion | null
}
/** Los de verdad: los dos los rellena la respuesta del ministerio. */
export const PERMISOS: PermisosEiel = { fuente: FUENTE, consulta: consultaAutomatizadaAdmitida }

export interface EntornoEiel {
  /** Carpeta de las respuestas guardadas y del avance. */
  cache: string
  /** `eiel.json`. */
  out: string
  promesas: string
  pausaMs: number
  pedir: typeof fetch
  /** `compute:indicadores`. */
  recalcular: () => void
}

interface Pasada {
  confirmar: boolean
  /** El avance lee esta carpeta en vez de preguntar. */
  aMano?: PeticionAMano | null
  permisos: PermisosEiel
  rec: RunRecorder
  entorno: EntornoEiel
}

export const SIN_CONSULTA =
  'no se pregunta: no consta que el ministerio admita que un programa consulte el sitio'
export const SIN_LICENCIA =
  'no se escribe: falta comprobar la licencia y su atribución (la respuesta del ministerio)'

/**
 * La marca se pone antes de escribir eiel.json, así que no dice que se escribiera:
 * pudo fallar eso mismo. Ni que indicadores.json esté viejo: alguien pudo lanzar
 * compute:indicadores a mano, y esta orden no se entera.
 */
export const PENDIENTE =
  'una confirmación anterior no terminó: no consta que eiel.json se llegara a escribir ni que ' +
  'compute:indicadores corriera después, e indicadores.json puede no llevar esas cifras. Lo ' +
  'rehace npm run scrape:eiel -- --confirmar; en periodo electoral, cuando la veda termine'

const MOTIVO: Record<ReturnType<typeof decidirEscritura>['motivo'], string> = {
  'sin-licencia': SIN_LICENCIA,
  veda: 'no se escribe: hay veda electoral y algo cambiaría',
  'sin-confirmar':
    'no se escribe todavía: si el avance es correcto, npm run scrape:eiel -- --confirmar',
  'sin-cambios':
    'nada cambia respecto a eiel.json; confirmar vuelve a fecharlo y rehace indicadores.json',
  confirmado: 'avance confirmado',
}

const rutaAvance = (e: EntornoEiel) => join(e.cache, 'avance.json')
/** Está mientras se escribe y se recalcula: si algo falla en medio, se queda. */
const rutaPendiente = (e: EntornoEiel) => join(e.cache, 'recalculo-pendiente')
const enCache = (e: EntornoEiel, tabla: TablaEiel, fase: number) =>
  join(e.cache, ficheroEiel(tabla, fase))

/** El manifiesto de la pasada. Ni confirmar ni leer una carpeta son un `fetch`. */
export const empezarPasada = (confirmar: boolean, aMano = false): RunRecorder =>
  startRun('scrape-eiel', {
    mode: confirmar ? 'confirmar' : aMano ? 'a-mano' : 'fetch',
    getStats: () => NO_LLM_STATS,
  })

/** Un GET por página, con pausa entre ellos. Guarda la respuesta antes de que nadie la lea. */
function lectorDeRed(e: EntornoEiel) {
  let ultimaPeticion = 0
  return async (tabla: TablaEiel, fase: number): Promise<string> => {
    const espera = ultimaPeticion + e.pausaMs - Date.now()
    if (espera > 0) await new Promise((r) => setTimeout(r, espera))
    ultimaPeticion = Date.now()
    const cuerpo = await pedirEiel(tabla, fase, e.pedir)
    await writeFile(enCache(e, tabla, fase), cuerpo)
    return cuerpo
  }
}

/** El año en que se consultó: la última fase que se pide. */
const anioDe = (fecha: string) => new Date(fecha).getUTCFullYear()
const fasesHasta = (anio: number) =>
  Array.from({ length: Math.max(0, anio - PRIMERA_FASE + 1) }, (_, i) => PRIMERA_FASE + i)

function leerPagina(cuerpo: string, tabla: TablaEiel, fase: number): PaginaEiel {
  let json: unknown
  try {
    json = JSON.parse(cuerpo)
  } catch (e) {
    const que = /^\s*</.test(cuerpo) ? 'es una página HTML, no JSON' : 'no es JSON'
    throw new Error(`[eiel] ${tabla} fase ${fase}: la respuesta ${que}`, { cause: e })
  }
  return parsePaginaEiel(json, tabla, fase)
}

/** Todas las tablas, de la primera fase a la del año `hasta`, por donde diga `traer`. */
async function leerPaginas(
  hasta: number,
  traer: (tabla: TablaEiel, fase: number) => string | Promise<string>,
  rec: RunRecorder,
): Promise<PaginaEiel[]> {
  const paginas: PaginaEiel[] = []
  for (const tabla of TABLAS_EIEL) {
    for (const fase of fasesHasta(hasta)) {
      rec.attempt()
      const pagina = leerPagina(await traer(tabla, fase), tabla, fase)
      rec.judge()
      rec.record(pagina.estado)
      paginas.push(pagina)
      console.log(`[eiel] ${tabla} ${fase}: ${pagina.filas.length || 'sin datos'}`)
    }
  }
  return paginas
}

/** Lo leído y lo sumado: las páginas dicen de cada sitio lo que el snapshot no guarda. */
interface Leido {
  nuevo: EielSnapshot
  paginas: PaginaEiel[]
  /** Con el nombre, que `nuevo` no lleva: `eiel.json` se sirve. */
  descarga?: DescargaAMano
}

/** Lo que va al snapshot: cómo y cuándo, nunca quién. */
const publicable = ({ modo, el }: DescargaAMano): DescargaPublicada => ({ modo, el })

function construir(
  paginas: PaginaEiel[],
  fuente: EielSnapshot['fuente'],
  consultadoEl: string,
): EielSnapshot {
  const snap = construirEiel(paginas, fuente, consultadoEl)
  exigirAlgunDato(snap)
  return snap
}

/** Primer paso: siempre pregunta a la fuente. */
async function avanzar({ entorno: e, permisos, rec }: Pasada): Promise<Leido> {
  const consultadoEl = new Date().toISOString()
  await mkdir(e.cache, { recursive: true })
  // El avance de antes deja de valer en cuanto se empieza a pisar su caché.
  await rm(rutaAvance(e), { force: true })
  const paginas = await leerPaginas(anioDe(consultadoEl), lectorDeRed(e), rec)
  return { nuevo: construir(paginas, permisos.fuente, consultadoEl), paginas }
}

/** Quién y cuándo, o el motivo por el que no vale. */
function exigirDescarga({ por, el }: PeticionAMano, ahora: Date): DescargaAMano {
  const descarga = { modo: MODOS_DE_DESCARGA[0], por: por.trim().replace(/\s+/g, ' '), el }
  const rechazo =
    rechazoDeDescargaFirmada(descarga, hoyEnMadrid(ahora)) ??
    (anioDe(el) < PRIMERA_FASE
      ? `--el: ${el} es anterior a la primera fase que se pide, la de ${PRIMERA_FASE}`
      : null)
  if (rechazo) throw new Error(`[eiel] ${rechazo}`)
  return descarga
}

/**
 * El primer paso sin red: las respuestas que una persona guardó en una carpeta.
 * La caché sólo se pisa cuando todas se han leído, así que un fallo no deja nada a
 * medias, y el avance que hubiera sigue siendo el de su caché.
 */
async function avanzarAMano(
  { entorno: e, permisos, rec }: Pasada,
  peticion: PeticionAMano,
): Promise<Leido> {
  const ahora = new Date()
  const descarga = exigirDescarga(peticion, ahora)
  rec.sign(descarga.por)
  const hasta = anioDe(descarga.el)
  const deCarpeta = await leerCarpeta({
    carpeta: peticion.carpeta,
    cache: e.cache,
    fases: fasesHasta(hasta),
    pagina: permisos.fuente.url,
  }).catch((err) => {
    if (err instanceof CarpetaIncompleta) rec.record('carpeta-incompleta')
    throw err
  })
  let leyendo = ''
  const paginas = await leerPaginas(
    hasta,
    (tabla, fase) => {
      leyendo = ficheroEiel(tabla, fase)
      return deCarpeta(tabla, fase)
    },
    rec,
  ).catch((err) => {
    const motivo = (err as Error).message.replace(/^\[eiel\] /, '')
    throw new Error(`[eiel] fichero ${leyendo}: ${motivo}`, { cause: err.cause })
  })
  const fuente = { ...permisos.fuente, descarga: publicable(descarga) }
  const nuevo = construir(paginas, fuente, ahora.toISOString())

  await mkdir(e.cache, { recursive: true })
  await rm(rutaAvance(e), { force: true })
  for (const { tabla, fase } of paginas) {
    await writeFile(enCache(e, tabla, fase), deCarpeta(tabla, fase))
  }
  const vacias = paginas.filter((p) => p.estado === 'sin-datos').length
  if (vacias) {
    console.log(
      `[eiel] ${vacias} respuestas vacías no traen ni municipio ni fase: de cuál es cada una ` +
        'sólo lo dice el nombre de su fichero',
    )
  }
  return { nuevo, paginas, descarga }
}

/** Segundo paso: rehace el avance de la caché, sin preguntar a nadie. */
async function rehacer({ entorno: e, permisos, rec }: Pasada): Promise<Leido> {
  const ruta = rutaAvance(e)
  const avance: unknown = existsSync(ruta) ? JSON.parse(await readFile(ruta, 'utf8')) : null
  const deCache = (t: TablaEiel, f: number) => readFile(enCache(e, t, f), 'utf8')
  let paginas: PaginaEiel[] = []
  let descarga: DescargaAMano | undefined
  const nuevo = await confirmarAvance({
    avance,
    ahora: new Date(),
    reconstruir: async (consultadoEl, firmada) => {
      descarga = firmada
      if (descarga) rec.sign(descarga.por)
      paginas = await leerPaginas(anioDe(descarga?.el ?? consultadoEl), deCache, rec)
      const fuente = descarga
        ? { ...permisos.fuente, descarga: publicable(descarga) }
        : permisos.fuente
      return construir(paginas, fuente, consultadoEl)
    },
  })
  return { nuevo, paginas, descarga }
}

/** Con lo ya leído: qué cambiaría y, si se confirma y se puede, escribirlo. */
async function resolver(
  { nuevo, paginas, descarga }: Leido,
  { confirmar, permisos, rec, entorno }: Pasada,
): Promise<void> {
  const { out } = entorno
  if (descarga) console.log(`[eiel] ${descarga.modo} por ${descarga.por} el ${descarga.el}`)
  // Un eiel.json que está y no se puede leer rompe aquí: no es una primera escritura.
  const previo: EielSnapshot | null = existsSync(out)
    ? JSON.parse(await readFile(out, 'utf8'))
    : null
  const { escribir, motivo, cambios } = decidirEscritura({
    previo,
    nuevo,
    paginas,
    licencia: permisos.fuente.licenciaComprobada,
    veda: vedaActiva(entorno.promesas) !== null,
    confirmar,
  })
  // Con el validador de compute:indicadores: un avance que no se podría publicar cae aquí.
  // Sin licencia no se le pasa: rechazaría la atribución vacía, y ya no se va a escribir.
  const { items, omitidas } = faltaLaLicencia(permisos.fuente)
    ? resultadosEiel(nuevo)
    : resultadosPublicables(nuevo)

  for (const i of items) console.log(`[eiel] ${i.id} (${i.periodo}): ${i.absoluto}`)
  const malos = listaDeMalos(nuevo)
  console.log(`[eiel] saldrían por su nombre: ${malos.length || 'ninguno'}`)
  for (const m of malos) console.log(`  ${m}`)
  console.log(`[eiel] cambios: ${cambios.length || 'ninguno'}`)
  for (const c of cambios) console.log(`  ${c}`)
  for (const o of omitidas) console.log(`[eiel] sin resultado de ${o.tabla}: ${o.motivo}`)
  const { fasesParciales } = nuevo.stats
  if (fasesParciales.length) {
    console.log(`[eiel] fases con alguna tabla vacía: ${fasesParciales.join(', ')}`)
  }

  if (!confirmar) {
    const avance: AvanceEiel = {
      huella: huellaDeSnapshot(nuevo),
      consultadoEl: nuevo.generatedAt,
      ...(descarga ? { descarga } : {}),
    }
    await writeFile(rutaAvance(entorno), JSON.stringify(avance, null, 2) + '\n')
  }
  rec.record(motivo)
  console.log(`[eiel] ${MOTIVO[motivo]}`)
  if (!escribir) return

  await writeFile(rutaPendiente(entorno), nuevo.generatedAt + '\n')
  await writeFile(out, JSON.stringify(nuevo, null, 2) + '\n')
  console.log(`[eiel] → ${out}`)
  try {
    entorno.recalcular()
  } catch (e) {
    throw new Error(
      '[eiel] eiel.json está escrito y compute:indicadores ha fallado: indicadores.json sigue ' +
        'como estaba. Arréglalo y repite npm run scrape:eiel -- --confirmar',
      { cause: e },
    )
  }
  await rm(rutaPendiente(entorno), { force: true })
  // Lo último que se lee: eiel.json no dice quién, y el avance y el manifiesto no se versionan.
  if (descarga) {
    console.log(
      `[eiel] di en el mensaje del commit quién descargó las respuestas: ${descarga.por}, ` +
        `el ${descarga.el}. Queda ahí y no en eiel.json, que se publica`,
    )
  }
}

/** El orden: primero el permiso del paso que toca y sólo después leer. */
export async function correrEiel(
  a: Omit<Pasada, 'permisos'> & { permisos?: PermisosEiel },
): Promise<void> {
  const p: Pasada = { ...a, permisos: a.permisos ?? PERMISOS }
  const { aMano } = p
  if (p.confirmar && aMano) {
    throw new Error('[eiel] --confirmar no lee ninguna carpeta: sólo confirma el avance')
  }
  if (existsSync(rutaPendiente(p.entorno))) console.log(`[eiel] ${PENDIENTE}`)
  if (p.confirmar ? faltaLaLicencia(p.permisos.fuente) : !aMano && !p.permisos.consulta) {
    p.rec.record(p.confirmar ? 'sin-licencia' : 'sin-consulta')
    console.log(`[eiel] ${p.confirmar ? SIN_LICENCIA : SIN_CONSULTA}`)
    return
  }
  const leido = p.confirmar
    ? await rehacer(p)
    : aMano
      ? await avanzarAMano(p, aMano)
      : await avanzar(p)
  await resolver(leido, p)
}

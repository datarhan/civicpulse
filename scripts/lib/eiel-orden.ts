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
  PRIMERA_FASE,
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
import {
  CarpetaIncompleta,
  DIAS_DE_DESCARGA,
  comoGuardarlaEntera,
  exigirVaciasDeclaradas,
  fasesHasta,
  leerCarpeta,
  type PeticionAMano,
} from './eiel-a-mano'
import { ficheroEiel, pedirEiel } from './eiel-fetch'
import { vedaActiva } from './veda'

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
  /** La del repositorio: ahí dentro no se admite ninguna carpeta de respuestas. */
  raiz: string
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

/** Al escribir lo descargado a mano. No pide el nombre en el commit: eso lo publicaría. */
export const DONDE_QUEDA_QUIEN =
  'quién descargó las respuestas queda en el manifiesto de esta pasada (.run-manifests/) y en ' +
  '.cache/eiel/avance.json, sólo en este equipo; el historial del repositorio también es público'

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

/** Todas las tablas de esas fases, por donde diga `traer`. */
async function leerPaginas(
  fases: readonly number[],
  traer: (tabla: TablaEiel, fase: number) => string | Promise<string>,
  rec: RunRecorder,
): Promise<PaginaEiel[]> {
  const paginas: PaginaEiel[] = []
  for (const tabla of TABLAS_EIEL) {
    for (const fase of fases) {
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
  /** Lo que queda por guardar en la caché; se hace cuando ya nada puede fallar. */
  guardar?: () => Promise<void>
}

/** Lo que va al snapshot: cómo, cuándo y lo que declaró, nunca quién. */
const publicable = ({ modo, el, vacias, sinFase }: DescargaAMano): DescargaPublicada => ({
  modo,
  el,
  vacias,
  sinFase,
})
/** Lo que apunta el manifiesto junto al nombre. */
const declarado = ({ el, vacias, sinFase }: DescargaAMano) => ({ el, vacias, sinFase })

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
  const paginas = await leerPaginas(fasesHasta(anioDe(consultadoEl)), lectorDeRed(e), rec)
  return { nuevo: construir(paginas, permisos.fuente, consultadoEl), paginas }
}

/** Quién y cuándo, o el motivo por el que no vale. */
function exigirDescarga({ por, el, vacias, sinFase }: PeticionAMano, ahora: Date): DescargaAMano {
  const descarga = {
    modo: MODOS_DE_DESCARGA[0],
    por: por.trim().replace(/\s+/g, ' '),
    el,
    vacias,
    sinFase,
  }
  const hoy = hoyEnMadrid(ahora)
  const dias = (Date.parse(hoy) - Date.parse(el)) / 86_400_000
  const rechazo =
    (dias > DIAS_DE_DESCARGA
      ? `--el: ${el} es de hace más de ${DIAS_DE_DESCARGA} días. Vuelve a guardar las respuestas`
      : null) ?? rechazoDeDescargaFirmada(descarga, hoy)
  if (rechazo) throw new Error(`[eiel] ${rechazo}`)
  return descarga
}

/**
 * El primer paso sin red: las respuestas que una persona guardó en una carpeta.
 * Aquí no se escribe nada: la caché la pisa `guardar`, que `resolver` llama cuando ya ha
 * comprobado todo lo demás. Hasta entonces, un fallo deja el avance que hubiera con su
 * caché. Si lo que falla es ese guardado, no queda ningún avance que confirmar.
 */
async function avanzarAMano(
  { entorno: e, permisos, rec }: Pasada,
  peticion: PeticionAMano,
): Promise<Leido> {
  const ahora = new Date()
  const descarga = exigirDescarga(peticion, ahora)
  rec.sign(descarga.por, declarado(descarga))
  const { sinFase } = descarga
  const hasta = anioDe(descarga.el)
  const deCarpeta = await leerCarpeta({
    carpeta: peticion.carpeta,
    raiz: e.raiz,
    cache: e.cache,
    hasta,
    sinFase,
    pagina: permisos.fuente.url,
  }).catch((err) => {
    if (err instanceof CarpetaIncompleta) rec.record('carpeta-incompleta')
    throw err
  })
  let leyendo: [TablaEiel, number] = [TABLAS_EIEL[0], PRIMERA_FASE]
  const paginas = await leerPaginas(
    fasesHasta(hasta, sinFase),
    (tabla, fase) => {
      leyendo = [tabla, fase]
      return deCarpeta(tabla, fase)
    },
    rec,
  ).catch((err) => {
    const motivo = (err as Error).message.replace(/^\[eiel\] /, '')
    throw new Error(
      `[eiel] fichero ${ficheroEiel(...leyendo)}: ${motivo}` +
        comoGuardarlaEntera(motivo, ...leyendo),
      { cause: err.cause },
    )
  })
  exigirVaciasDeclaradas(paginas, descarga.vacias)
  const fuente = { ...permisos.fuente, descarga: publicable(descarga) }
  const nuevo = construir(paginas, fuente, ahora.toISOString())

  const vacias = paginas.filter((p) => p.estado === 'sin-datos')
  if (vacias.length) {
    console.log(
      `[eiel] ${vacias.length} respuestas vacías no traen ni municipio ni fase: de cuál es cada ` +
        'una sólo lo dice el nombre de su fichero, y lo declara quien las guardó',
    )
    for (const tabla of TABLAS_EIEL) {
      const suyas = vacias.filter((p) => p.tabla === tabla)
      if (suyas.length) console.log(`  ${tabla}`)
      for (const p of suyas) console.log(`    ${ficheroEiel(tabla, p.fase)}`)
    }
  }
  if (sinFase.length) {
    console.log(
      `[eiel] la página no ofrece estas fases, según quien las guardó: ${sinFase.join(', ')}`,
    )
  }
  const guardar = async () => {
    await mkdir(e.cache, { recursive: true })
    await rm(rutaAvance(e), { force: true })
    for (const { tabla, fase } of paginas) {
      await writeFile(enCache(e, tabla, fase), deCarpeta(tabla, fase))
    }
  }
  return { nuevo, paginas, descarga, guardar }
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
      if (descarga) rec.sign(descarga.por, declarado(descarga))
      const como = descarga ? `${descarga.modo} el ${descarga.el}` : 'consultado por la red'
      console.log(`[eiel] se confirma el avance del ${consultadoEl}, ${como}`)
      const fases = fasesHasta(anioDe(descarga?.el ?? consultadoEl), descarga?.sinFase)
      paginas = await leerPaginas(fases, deCache, rec)
      const fuente = descarga
        ? { ...permisos.fuente, descarga: publicable(descarga) }
        : permisos.fuente
      return construir(paginas, fuente, consultadoEl)
    },
  })
  return { nuevo, paginas, descarga }
}

/** Lo que hay que saber antes de leer nada: si no se puede leer, no se toca la caché. */
interface Punto {
  previo: EielSnapshot | null
  veda: boolean
}
async function puntoDePartida({ out, promesas }: EntornoEiel): Promise<Punto> {
  return {
    // Un eiel.json que está y no se puede leer rompe aquí: no es una primera escritura.
    previo: existsSync(out) ? JSON.parse(await readFile(out, 'utf8')) : null,
    veda: vedaActiva(promesas) !== null,
  }
}

/** Con lo ya leído: qué cambiaría y, si se confirma y se puede, escribirlo. */
async function resolver(
  { nuevo, paginas, descarga, guardar }: Leido,
  { previo, veda }: Punto,
  { confirmar, permisos, rec, entorno }: Pasada,
): Promise<void> {
  const { out } = entorno
  if (descarga) console.log(`[eiel] ${descarga.modo} por ${descarga.por} el ${descarga.el}`)
  const { escribir, motivo, cambios } = decidirEscritura({
    previo,
    nuevo,
    paginas,
    licencia: permisos.fuente.licenciaComprobada,
    veda,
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
    await guardar?.()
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
  if (descarga) console.log(`[eiel] ${DONDE_QUEDA_QUIEN}`)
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
  const punto = await puntoDePartida(p.entorno)
  const leido = p.confirmar
    ? await rehacer(p)
    : aMano
      ? await avanzarAMano(p, aMano)
      : await avanzar(p)
  await resolver(leido, punto, p)
}

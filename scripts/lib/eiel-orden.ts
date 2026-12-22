/**
 * La pasada de la EIEL entera, aparte del CLI para que una prueba pueda correr el
 * mismo montaje que él con un `fetch` de mentira.
 *
 * Son dos permisos, y ninguno vale por el otro:
 *   · preguntar a la fuente (`consulta`): lo necesita el avance, que es el único
 *     paso que sale a la red;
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
  resultadosEiel,
  resultadosPublicables,
  type AvanceEiel,
  type Comprobacion,
  type EielSnapshot,
} from '../../src/scraper/eiel-resultados'
import type { RunRecorder } from '../../src/scraper/run-manifest'
import { pedirEiel } from './eiel-fetch'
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
  permisos: PermisosEiel
  rec: RunRecorder
  entorno: EntornoEiel
}

export const SIN_CONSULTA =
  'no se pregunta: no consta que el ministerio admita que un programa consulte el sitio'
export const SIN_LICENCIA =
  'no se escribe: falta comprobar la licencia y su atribución (la respuesta del ministerio)'

const MOTIVO: Record<ReturnType<typeof decidirEscritura>['motivo'], string> = {
  'sin-licencia': SIN_LICENCIA,
  veda: 'no se escribe: hay veda electoral y algo cambiaría',
  'sin-confirmar':
    'no se escribe todavía: si el avance es correcto, npm run scrape:eiel -- --confirmar',
  'sin-cambios': 'nada cambia respecto a lo publicado; confirmar sólo vuelve a fechar',
  confirmado: 'avance confirmado',
}

const rutaAvance = (e: EntornoEiel) => join(e.cache, 'avance.json')
const enCache = (e: EntornoEiel, tabla: TablaEiel, fase: number) =>
  join(e.cache, `${tabla}-${fase}.json`)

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

/** Todas las tablas, de la primera fase al año de la consulta, por donde diga `traer`. */
async function leerPaginas(
  consultadoEl: string,
  traer: (tabla: TablaEiel, fase: number) => Promise<string>,
  rec: RunRecorder,
): Promise<PaginaEiel[]> {
  const paginas: PaginaEiel[] = []
  for (const tabla of TABLAS_EIEL) {
    for (let fase = PRIMERA_FASE; fase <= new Date(consultadoEl).getUTCFullYear(); fase++) {
      rec.attempt()
      const cuerpo = await traer(tabla, fase)
      let json: unknown
      try {
        json = JSON.parse(cuerpo)
      } catch (e) {
        throw new Error(`[eiel] ${tabla} fase ${fase}: la respuesta no es JSON`, { cause: e })
      }
      const pagina = parsePaginaEiel(json, tabla, fase)
      rec.judge()
      rec.record(pagina.estado)
      paginas.push(pagina)
      console.log(`[eiel] ${tabla} ${fase}: ${pagina.filas.length || 'sin datos'}`)
    }
  }
  return paginas
}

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
async function avanzar({ entorno: e, permisos, rec }: Pasada): Promise<EielSnapshot> {
  const consultadoEl = new Date().toISOString()
  await mkdir(e.cache, { recursive: true })
  // El avance de antes deja de valer en cuanto se empieza a pisar su caché.
  await rm(rutaAvance(e), { force: true })
  const paginas = await leerPaginas(consultadoEl, lectorDeRed(e), rec)
  return construir(paginas, permisos.fuente, consultadoEl)
}

/** Segundo paso: rehace el avance de la caché, sin preguntar a nadie. */
async function rehacer({ entorno: e, permisos, rec }: Pasada): Promise<EielSnapshot> {
  const ruta = rutaAvance(e)
  const avance: unknown = existsSync(ruta) ? JSON.parse(await readFile(ruta, 'utf8')) : null
  const deCache = (t: TablaEiel, f: number) => readFile(enCache(e, t, f), 'utf8')
  return confirmarAvance({
    avance,
    ahora: new Date(),
    reconstruir: async (consultadoEl) =>
      construir(await leerPaginas(consultadoEl, deCache, rec), permisos.fuente, consultadoEl),
  })
}

/** Con lo ya leído: qué cambiaría y, si se confirma y se puede, escribirlo. */
async function resolver(
  nuevo: EielSnapshot,
  { confirmar, permisos, entorno }: Pasada,
): Promise<void> {
  const { out } = entorno
  // Un eiel.json que está y no se puede leer rompe aquí: no es una primera escritura.
  const previo: EielSnapshot | null = existsSync(out)
    ? JSON.parse(await readFile(out, 'utf8'))
    : null
  const { escribir, motivo, cambios } = decidirEscritura({
    previo,
    nuevo,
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
    }
    await writeFile(rutaAvance(entorno), JSON.stringify(avance, null, 2) + '\n')
  }
  console.log(`[eiel] ${MOTIVO[motivo]}`)
  if (!escribir) return

  await writeFile(out, JSON.stringify(nuevo, null, 2) + '\n')
  console.log(`[eiel] → ${out}`)
  try {
    entorno.recalcular()
  } catch (e) {
    throw new Error(
      '[eiel] eiel.json está escrito y compute:indicadores ha fallado: indicadores.json sigue ' +
        'como estaba. Arréglalo y lanza npm run compute:indicadores',
      { cause: e },
    )
  }
}

/** El orden: primero el permiso del paso que toca y sólo después leer. */
export async function correrEiel(
  a: Omit<Pasada, 'permisos'> & { permisos?: PermisosEiel },
): Promise<void> {
  const p: Pasada = { ...a, permisos: a.permisos ?? PERMISOS }
  if (p.confirmar ? faltaLaLicencia(p.permisos.fuente) : !p.permisos.consulta) {
    console.log(`[eiel] ${p.confirmar ? SIN_LICENCIA : SIN_CONSULTA}`)
    return
  }
  await resolver(p.confirmar ? await rehacer(p) : await avanzar(p), p)
}

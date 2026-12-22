#!/usr/bin/env tsx
/**
 * Construye public/data/eiel.json — el estado que la Encuesta de Infraestructura
 * y Equipamientos Locales (EIEL) declara para calles, zonas verdes, instalaciones
 * deportivas y alumbrado de Riba-roja, fase a fase.
 *
 * Son DOS pasos, y el segundo sólo puede confirmar el primero:
 *
 *   npm run scrape:eiel                  el avance: pregunta a la fuente, dice qué
 *                                        cambiaría y no escribe nada en public/
 *   npm run scrape:eiel -- --confirmar   escribe ESE avance, leyendo sólo la
 *                                        caché, y rehace indicadores.json
 *
 * Un ministerio puede volver a entregar una fase cerrada, y aquí eso movería
 * cifras ya publicadas: una persona lee el avance antes. Cuándo se escribe y
 * cuándo no lo decide `decidirEscritura` (`src/scraper/eiel-resultados.ts`); en
 * veda electoral, nada que cambie.
 *
 * **Hoy no hace nada, ni pregunta.** La licencia espera la respuesta del
 * ministerio (`licenciaComprobada` es `null`), y tampoco se sabe si el sitio
 * admite que lo lea un programa: hasta entonces los dos pasos dicen el motivo y
 * salen con 0 antes de cualquier petición.
 *
 * Fallar antes que publicar a medias: una respuesta que no es 200, un plazo
 * agotado, una página que el parser no entiende o todas vacías salen con 1 y
 * `eiel.json` sigue como estaba.
 *
 * Cortés: User-Agent del proyecto, un GET por tabla y fase con pausa entre
 * ellos, y lo respondido se guarda en `.cache/eiel/`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TABLAS_EIEL, parsePaginaEiel, type PaginaEiel, type TablaEiel } from '../src/scraper/eiel'
import {
  confirmarAvance,
  construirEiel,
  decidirEscritura,
  exigirAlgunDato,
  faltaLaLicencia,
  huellaDeSnapshot,
  licenciaComprobada,
  listaDeMalos,
  resultadosPublicables,
  type AvanceEiel,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import { startRun, NO_LLM_STATS, type RunRecorder } from '../src/scraper/run-manifest'
import { pedirEiel } from './lib/eiel-fetch'
import { PROMESAS, vedaActiva } from './lib/veda'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const CACHE = join(ROOT, '.cache/eiel')
const AVANCE = join(CACHE, 'avance.json')
const OUT = join(ROOT, 'public/data/eiel.json')

const PAUSA_MS = 3000
const PRIMERA_FASE = 2016

/** `atribucion` y `licencia` las escribe la respuesta del ministerio, como `licenciaComprobada`. */
const FUENTE: EielSnapshot['fuente'] = {
  nombre: 'Encuesta de Infraestructura y Equipamientos Locales (EIEL)',
  url: 'https://eiel.mpt.es/descarga-informes',
  atribucion: null,
  licencia: null,
  licenciaComprobada,
}

const MOTIVO: Record<ReturnType<typeof decidirEscritura>['motivo'], string> = {
  'sin-licencia':
    'no se pregunta ni se escribe: falta comprobar la licencia y su atribución (la respuesta del ministerio)',
  veda: 'no se escribe: hay veda electoral y algo cambiaría',
  'sin-confirmar':
    'no se escribe todavía: si el avance es correcto, npm run scrape:eiel -- --confirmar',
  'sin-cambios': 'nada cambia respecto a lo publicado; confirmar sólo vuelve a fechar',
  confirmado: 'avance confirmado',
}

const enCache = (tabla: TablaEiel, fase: number) => join(CACHE, `${tabla}-${fase}.json`)

let ultimaPeticion = 0
/** Un GET a la fuente, con su pausa. Guarda la respuesta tal cual antes de que nadie la lea. */
async function pedir(tabla: TablaEiel, fase: number): Promise<string> {
  const espera = ultimaPeticion + PAUSA_MS - Date.now()
  if (espera > 0) await new Promise((r) => setTimeout(r, espera))
  ultimaPeticion = Date.now()
  const cuerpo = await pedirEiel(tabla, fase, fetch)
  await writeFile(enCache(tabla, fase), cuerpo)
  return cuerpo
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

function construir(paginas: PaginaEiel[], consultadoEl: string): EielSnapshot {
  const snap = construirEiel(paginas, FUENTE, consultadoEl)
  exigirAlgunDato(snap)
  return snap
}

/** Primer paso: siempre pregunta a la fuente. */
async function avanzar(rec: RunRecorder): Promise<EielSnapshot> {
  const consultadoEl = new Date().toISOString()
  await mkdir(CACHE, { recursive: true })
  // El avance de antes deja de valer en cuanto se empieza a pisar su caché.
  await rm(AVANCE, { force: true })
  return construir(await leerPaginas(consultadoEl, pedir, rec), consultadoEl)
}

/** Segundo paso: rehace el avance de la caché, sin preguntar a nadie. */
async function rehacer(rec: RunRecorder): Promise<EielSnapshot> {
  const avance: unknown = existsSync(AVANCE) ? JSON.parse(await readFile(AVANCE, 'utf8')) : null
  return confirmarAvance({
    avance,
    ahora: new Date(),
    reconstruir: async (consultadoEl) =>
      construir(
        await leerPaginas(consultadoEl, (t, f) => readFile(enCache(t, f), 'utf8'), rec),
        consultadoEl,
      ),
  })
}

async function pasada(rec: RunRecorder, confirmar: boolean): Promise<void> {
  // Lo primero, antes de la red y de la caché: sin licencia no hay nada que leer.
  if (faltaLaLicencia(FUENTE)) {
    console.log(`[eiel] ${MOTIVO['sin-licencia']}`)
    return
  }
  const nuevo = confirmar ? await rehacer(rec) : await avanzar(rec)
  // Un eiel.json que está y no se puede leer rompe aquí: no es una primera escritura.
  const previo: EielSnapshot | null = existsSync(OUT)
    ? JSON.parse(await readFile(OUT, 'utf8'))
    : null
  const { escribir, motivo, cambios } = decidirEscritura({
    previo,
    nuevo,
    licencia: licenciaComprobada,
    veda: vedaActiva(join(ROOT, PROMESAS)) !== null,
    confirmar,
  })
  // Con el validador de compute:indicadores: un avance que no se podría publicar cae aquí.
  const { items, omitidas } = resultadosPublicables(nuevo)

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
    await writeFile(AVANCE, JSON.stringify(avance, null, 2) + '\n')
  }
  console.log(`[eiel] ${MOTIVO[motivo]}`)
  if (!escribir) return

  await writeFile(OUT, JSON.stringify(nuevo, null, 2) + '\n')
  console.log(`[eiel] → ${OUT}`)
  try {
    execFileSync('npm', ['run', 'compute:indicadores'], { cwd: ROOT, stdio: 'inherit' })
  } catch (e) {
    throw new Error(
      '[eiel] eiel.json está escrito y compute:indicadores ha fallado: indicadores.json sigue ' +
        'como estaba. Arréglalo y lanza npm run compute:indicadores',
      { cause: e },
    )
  }
}

async function main() {
  // Un «--confirmr» no puede acabar lanzando el avance, que es el que pregunta fuera.
  const sobran = process.argv.slice(2).filter((a) => a !== '--confirmar')
  if (sobran.length) throw new Error(`[eiel] no entiendo «${sobran.join(' ')}»: sólo --confirmar`)
  const confirmar = process.argv.includes('--confirmar')
  const rec = startRun('scrape-eiel', { mode: 'fetch', getStats: () => NO_LLM_STATS })
  try {
    await pasada(rec, confirmar)
  } catch (err) {
    rec.finish({ exitCode: 1 })
    throw err
  }
  rec.finish()
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})

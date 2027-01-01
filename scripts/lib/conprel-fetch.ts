/**
 * La descarga de las liquidaciones completas de CONPREL: una base de datos
 * Access por ejercicio, con toda España, y la hoja resumen con la que se coteja.
 *
 * Tres trampas de la fuente:
 *
 * - Pedir como `Definitiva` un ejercicio que aún es avance contesta 500 con una
 *   página HTML. Por eso se mira el estado y también los primeros bytes, antes
 *   de guardar y al leer de la caché.
 * - La base de datos no dice que un ejercicio sea provisional: el de avance trae
 *   el mismo `estado` que los demás. Sólo lo dice la página.
 * - El orden de las columnas cambia de un año a otro: se leen por su nombre.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import MDBReader from 'mdb-reader'
import { parseConprelBudget } from '../../src/scraper/budget'
import { CODBDGEL, type Estado, type FilasConprel } from '../../src/scraper/ejecucion-programas'
import { esPar, type FilaPar } from '../../src/scraper/reparto-pares'

export const PAGINA_CONPREL = 'https://serviciostelematicosext.hacienda.gob.es/SGFAL/CONPREL'
const UA = 'CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)'
const PLAZO_MS = 300_000
const PAUSA_MS = 1_500
const INE = '46214'

const DIR = join('.cache', 'conprel')
export const CACHE = {
  /** El avance y la definitiva no comparten nombre: uno en caché no vale por el otro. */
  access: (a: number, e: Estado): string =>
    join(DIR, `liquidaciones-${a}-access${e === 'avance' ? '-avance' : ''}.zip`),
  hoja: (a: number, e: Estado): string =>
    join(DIR, e === 'avance' ? `liquidaciones-${a}-avance.xlsx` : `Liquidaciones_${a}.xls`),
}

const sinEntidades = (html: string): string =>
  html
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')

/** Las llamadas que descargan un avance; la definición de la función no es una. */
const llamadasDeAvance = (html: string): string[] =>
  [...html.matchAll(/(?<!function\s+)DescargarFicheroAvance\(([^)]*)\)/g)].map((m) => m[1])

/**
 * La página cuando no queda ningún avance: la consulta de definitivos, con sus
 * ejercicios, y ni un enlace de avance en ninguna parte.
 */
function sinNingunAvance(html: string): boolean {
  const desde = html.indexOf('Consulta datos definitivos')
  return (
    desde >= 0 &&
    /<option[^>]*value="\d{4}"/.test(html.slice(desde)) &&
    llamadasDeAvance(html).length === 0 &&
    !/Ejercicio=\d{4}&TipoPublicacion=Avance/.test(html)
  )
}

/**
 * Los ejercicios cuya liquidación es todavía un avance, según la página de CONPREL.
 *
 * Cuando todo es definitivo el Ministerio no deja el bloque vacío: lo quita
 * (visto el 01-01-2027). Que falte sólo vale por «ninguno» si el resto de la
 * página está; si no, es una página que no sabemos leer, y se lanza.
 */
export function ejerciciosEnAvance(pagina: string): number[] {
  const html = sinEntidades(pagina)
  const desde = html.indexOf('Consulta datos avance')
  if (desde < 0) {
    if (sinNingunAvance(html)) return []
    throw new Error('la página de CONPREL no trae el bloque «Consulta datos avance»')
  }
  const hasta = html.indexOf('<h2', desde)
  const anios = new Set<number>()
  for (const args of llamadasDeAvance(html.slice(desde, hasta < 0 ? undefined : hasta))) {
    const m = /^\s*['"]?(\d{4})['"]?\s*,\s*['"](\w+)['"]\s*$/.exec(args)
    if (!m) throw new Error(`la página de CONPREL enlaza un avance que no se sabe leer: ${args}`)
    if (m[2] === 'Liquidaciones') anios.add(Number(m[1]))
  }
  return [...anios].sort((a, b) => a - b)
}

export function urlConprel(anio: number, que: 'access' | Estado): string {
  const [ccaa, tipo] = {
    access: ['', 'Access'],
    definitiva: ['17', 'Definitiva'],
    avance: ['', 'Avance'],
  }[que]
  return `${PAGINA_CONPREL}/Consulta/DescargaFichero?CCAA=${ccaa}&TipoDato=Liquidaciones&Ejercicio=${anio}&TipoPublicacion=${tipo}`
}

const FIRMAS = {
  zip: [Buffer.from([0x50, 0x4b])],
  // .xlsx es un zip; .xls, un contenedor OLE.
  hoja: [Buffer.from([0x50, 0x4b]), Buffer.from([0xd0, 0xcf])],
}
const esUn = (firma: keyof typeof FIRMAS, b: Buffer): boolean =>
  FIRMAS[firma].some((f) => b.subarray(0, f.length).equals(f))

let ultima = 0
/** Una petición cada vez, con pausa entre una y la siguiente. */
export async function pedirConprel(
  url: string,
  pedir: typeof fetch,
  pausaMs = PAUSA_MS,
): Promise<Buffer> {
  const espera = ultima + pausaMs - Date.now()
  if (espera > 0) await new Promise((r) => setTimeout(r, espera))
  try {
    const res = await pedir(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(PLAZO_MS),
    })
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  } catch (e) {
    throw new Error(`[conprel] ${url}: ${e instanceof Error ? e.message : String(e)}`, { cause: e })
  } finally {
    ultima = Date.now()
  }
}

export async function traer(
  url: string,
  destino: string,
  o: { firma: keyof typeof FIRMAS; fetch: typeof fetch; refetch: boolean; pausaMs?: number },
): Promise<Buffer> {
  if (!o.refetch && existsSync(destino)) {
    const guardado = readFileSync(destino)
    if (esUn(o.firma, guardado)) return guardado
  }
  const b = await pedirConprel(url, o.fetch, o.pausaMs)
  if (!esUn(o.firma, b))
    throw new Error(`[conprel] ${url}: la respuesta no es un fichero de tipo ${o.firma}`)
  mkdirSync(dirname(destino), { recursive: true })
  // Se escribe aparte y se renombra: un corte a medias no deja en la caché un
  // fichero roto que la pasada siguiente daría por bueno.
  writeFileSync(destino + '.parcial', b)
  renameSync(destino + '.parcial', destino)
  return b
}

const limpia = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim())

type Lee = <C extends string>(tabla: string, columnas: readonly C[]) => Record<C, string>[]

/** Abre la base de datos de un zip de la caché, y borra lo descomprimido al acabar. */
function conBase<T>(zip: string, usa: (lee: Lee, huella: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'conprel-access-'))
  try {
    try {
      execFileSync('unzip', ['-q', '-j', zip, '-d', dir], { timeout: PLAZO_MS, stdio: 'pipe' })
    } catch (e) {
      throw new Error(
        `[conprel] ${zip} no se abre: si está cortado, bórralo y la pasada siguiente lo baja otra vez`,
        { cause: e },
      )
    }
    const bases = readdirSync(dir).filter((n) => /^\.(accdb|mdb)$/i.test(extname(n)))
    if (bases.length !== 1)
      throw new Error(
        `[conprel] ${zip}: ${bases.length} ficheros de base de datos, se esperaba uno`,
      )
    const bytes = readFileSync(join(dir, bases[0]))
    const base = new MDBReader(bytes)
    const tablas = new Set(base.getTableNames())
    const lee = <C extends string>(tabla: string, columnas: readonly C[]): Record<C, string>[] => {
      if (!tablas.has(tabla)) throw new Error(`[conprel] ${zip}: falta la tabla ${tabla}`)
      return base
        .getTable(tabla)
        .getData({ columns: [...columnas] })
        .map((r) => Object.fromEntries(columnas.map((c) => [c, limpia(r[c])])) as Record<C, string>)
    }
    return usa(lee, createHash('sha256').update(bytes).digest('hex'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Las filas de este Ayuntamiento, y la huella (sha256) de la base de datos de
 * la que salen. `zip` es el fichero de la caché.
 */
export async function filasDelMunicipio(
  zip: string,
): Promise<{ filas: FilasConprel; huella: string }> {
  return conBase(zip, (lee, huella) => {
    const inventario = lee('tb_inventario', [
      'id',
      'codbdgel',
      'codente',
      'nombreente',
      'poblacion',
      'estado',
    ]).filter((r) => r.codbdgel === CODBDGEL)
    const ids = new Set(inventario.map((r) => r.id))
    const suyas = <T extends { id: string }>(filas: T[]): T[] => filas.filter((r) => ids.has(r.id))
    const nombres = (filas: { clave: string; nombre: string }[]) =>
      Object.fromEntries(filas.map((r) => [r.clave, r.nombre]))

    return {
      filas: {
        inventario,
        funcional: suyas(lee('tb_funcional', ['id', 'idente', 'cdcta', 'cdfgr', 'importe'])),
        economica: suyas(
          lee('tb_economica', ['id', 'idente', 'tipreig', 'cdcta', 'importer']),
        ) as FilasConprel['economica'],
        remanente: suyas(lee('tb_remanente', ['id', 'idente', 'cdrmte', 'importe'])),
        nombresPrograma: nombres(
          lee('tb_cuentasProgramas', ['cdfgr', 'nombre']).map((r) => ({
            clave: r.cdfgr,
            nombre: r.nombre,
          })),
        ),
        nombresEconomica: nombres(
          lee('tb_cuentasEconomica', ['tipreig', 'cdcta', 'nombre']).map((r) => ({
            clave: r.tipreig + r.cdcta,
            nombre: r.nombre,
          })),
        ),
      },
      huella,
    }
  })
}

/** Las filas de gasto por programa de los municipios parecidos, para comparar cuotas. */
export function filasDeLosPares(zip: string): { filas: FilaPar[]; huella: string } {
  return conBase(zip, (lee, huella) => {
    const pares = lee('tb_inventario', ['id', 'codbdgel', 'poblacion']).filter((r) =>
      esPar(r.codbdgel, Number(r.poblacion)),
    )
    // El inventario repite el `id` del ayuntamiento por cada organismo suyo; aquí sale una vez.
    const de = new Map<string, FilaPar>(pares.map((r) => [r.id, { ...r, funcional: [] }]))
    for (const { id, ...f } of lee('tb_funcional', ['id', 'idente', 'cdcta', 'cdfgr', 'importe']))
      de.get(id)?.funcional.push(f)
    return { filas: [...de.values()], huella }
  })
}

/** Los dos totales de la hoja resumen, que el Ministerio publica en otro fichero. */
export function resumenDelMinisterio(
  hoja: Buffer,
  anio: number,
  estado: Estado,
): { gastos: number; ingresos: number } {
  const r = parseConprelBudget(hoja, {
    ineCode: INE,
    year: anio,
    sheetName: estado === 'avance' ? 'Com. Valenciana-Entidades' : 'Comunitat Valenciana',
  })
  if (!r) throw new Error(`[conprel] ${anio}: la hoja resumen no trae la fila de ${INE}`)
  if (r.totalExpense === null || r.totalRevenue === null)
    throw new Error(`[conprel] ${anio}: la hoja resumen trae un total que no se puede leer`)
  return { gastos: r.totalExpense, ingresos: r.totalRevenue }
}

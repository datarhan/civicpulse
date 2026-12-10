/**
 * Red y disco para el plazo de solicitudes (el parser, puro, es
 * plazo-solicitudes.ts). Tres cosas, las tres con caché en `.cache/`, que está
 * en .gitignore: lo que ya se leyó no se vuelve a pedir.
 *
 * - Los PDF que enlaza la página de cada proceso, como texto (pdf-parse). Un
 *   PDF publicado no cambia bajo la misma URL en este portal: cuando el
 *   Ayuntamiento corrige algo, cuelga otro documento con otra fecha.
 * - El sumario diario del BOE, de cada día sólo sus filas de Riba-roja. Un día
 *   pasado no cambia; el de hoy y el de ayer no se guardan, por si el BOE aún
 *   no lo ha cerrado.
 * - El XML de cada anuncio del BOE.
 *
 * Cortesía: identificación en el User-Agent, una petición cada vez, con pausa.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseBoeSumario, type ApiSumarioResponse, type BoeRow } from './boe'
import { esPaginaDelPortal } from './procesos-selectivos'

const UA = 'Mozilla/5.0 (compatible; CivicPulse/0.1; +https://github.com/datarhan/civicpulse)'
const PAUSA_MS = 1500
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const clave = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 24)

async function leeCache(ruta: string): Promise<string | null> {
  return existsSync(ruta) ? readFile(ruta, 'utf8') : null
}

async function escribeCache(ruta: string, contenido: string): Promise<void> {
  await mkdir(join(ruta, '..'), { recursive: true })
  await writeFile(ruta, contenido)
}

export type ResultadoPdf = { texto: string; deCache: boolean } | { error: string }

/**
 * El texto de un PDF del portal. Sólo `https://www.ribarroja.es`
 * (`esPaginaDelPortal`): una página que enlace a otro sitio no hace pedir nada.
 */
export async function textoDePdf(url: string, cacheDir: string): Promise<ResultadoPdf> {
  if (!esPaginaDelPortal(url)) return { error: 'host-ajeno' }
  const ruta = join(cacheDir, 'procesos-pdf', `${clave(url)}.txt`)
  const enCache = await leeCache(ruta)
  if (enCache !== null) return { texto: enCache, deCache: true }
  await sleep(PAUSA_MS)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*' },
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
    })
    if (res.status >= 300 && res.status < 400) return { error: `redireccion ${res.status}` }
    if (!res.ok) return { error: `HTTP ${res.status}` }
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return { error: 'no es un PDF' }
    const mod = (await import('pdf-parse')) as unknown as {
      default: (b: Buffer) => Promise<{ text: string }>
    }
    const { text } = await mod.default(buf)
    await escribeCache(ruta, text)
    return { texto: text, deCache: false }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

const SUMARIO_URL = (yyyymmdd: string) =>
  `https://www.boe.es/datosabiertos/api/boe/sumario/${yyyymmdd}`

export type DiaDelBoe =
  | { estado: 'leido'; filas: BoeRow[]; deCache: boolean }
  | { estado: 'sin-sumario' }
  | { estado: 'fallido'; error: string }

/**
 * Las filas de Riba-roja del sumario de un día (AAAA-MM-DD). `sin-sumario` es
 * un 404 (los domingos no hay BOE); cualquier otro fallo es `fallido`, que no es
 * lo mismo: un día fallido no se ha mirado.
 */
export async function diaDelBoe(dia: string, cacheDir: string, hoy: string): Promise<DiaDelBoe> {
  const stamp = dia.replace(/-/g, '')
  const ruta = join(cacheDir, 'boe-sumarios', `${stamp}.json`)
  const enCache = await leeCache(ruta)
  if (enCache !== null) {
    const c = JSON.parse(enCache) as { sinSumario?: boolean; filas?: BoeRow[] }
    return c.sinSumario
      ? { estado: 'sin-sumario' }
      : { estado: 'leido', filas: c.filas ?? [], deCache: true }
  }
  // Hoy y ayer no se guardan: el sumario puede no estar aún.
  const cerrado = Date.parse(dia) <= Date.parse(hoy) - 2 * 86_400_000
  await sleep(600)
  try {
    const res = await fetch(SUMARIO_URL(stamp), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })
    if (res.status === 404) {
      if (cerrado) await escribeCache(ruta, JSON.stringify({ sinSumario: true }))
      return { estado: 'sin-sumario' }
    }
    if (!res.ok) return { estado: 'fallido', error: `HTTP ${res.status}` }
    const payload = (await res.json()) as ApiSumarioResponse
    if (payload?.status?.code !== '200')
      return { estado: 'fallido', error: `status ${payload?.status?.code ?? '?'}` }
    const filas = parseBoeSumario(payload)
    if (cerrado) await escribeCache(ruta, JSON.stringify({ filas }))
    return { estado: 'leido', filas, deCache: false }
  } catch (e) {
    return { estado: 'fallido', error: (e as Error).message }
  }
}

/** El XML de un anuncio del BOE, por su identificador. */
export async function xmlDelBoe(
  id: string,
  cacheDir: string,
): Promise<{ xml: string; deCache: boolean } | { error: string }> {
  if (!/^BOE-[A-Z]-\d{4}-\d+$/.test(id)) return { error: 'identificador ilegible' }
  const ruta = join(cacheDir, 'boe-xml', `${id}.xml`)
  const enCache = await leeCache(ruta)
  if (enCache !== null) return { xml: enCache, deCache: true }
  await sleep(PAUSA_MS)
  try {
    const res = await fetch(`https://www.boe.es/diario_boe/xml.php?id=${id}`, {
      headers: { 'User-Agent': UA, Accept: 'application/xml' },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return { error: `HTTP ${res.status}` }
    const xml = await res.text()
    if (!xml.includes(`<identificador>${id}</identificador>`)) return { error: 'no es su XML' }
    await escribeCache(ruta, xml)
    return { xml, deCache: false }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

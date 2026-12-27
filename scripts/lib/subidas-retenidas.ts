/**
 * Las subidas de veredicto que esperan la firma de una persona, con lo que hay
 * en disco: lo que la base de hoy subiría y `rebuildVerified` retiene.
 *
 * La preguntan `check:veredictos`, que las lista y sale 0, y el parte de la
 * salud, que las pinta como una cola. Sin la cola no las veía nadie: el parte
 * descarta la salida de una guarda que sale 0.
 */
import { existsSync, readFileSync } from 'node:fs'
import {
  mergeVerified,
  retenerSubidasSinFirma,
  type SubidaRetenida,
  type VerifiedItem,
} from '../../src/scraper/verified-merge'
import { BASE, VERIFIED, loadOverlay, loadReclassifications } from '../verified-rebuild'

function filas(path: string): VerifiedItem[] | null {
  if (!existsSync(path)) return null
  try {
    const items = (JSON.parse(readFileSync(path, 'utf8')) as { items?: unknown }).items
    return Array.isArray(items) ? (items as VerifiedItem[]) : null
  } catch {
    return null
  }
}

/** `null` es «no se ha podido mirar» (falta la base o lo publicado), no «ninguna». */
export function subidasRetenidasEnDisco(): SubidaRetenida[] | null {
  const base = filas(BASE)
  const publicado = filas(VERIFIED)
  if (!base || !publicado) return null
  const overlay = loadOverlay()
  const compuestas = mergeVerified(base, overlay, loadReclassifications())
  return retenerSubidasSinFirma(publicado, compuestas, overlay).retenidas
}

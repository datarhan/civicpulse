/**
 * El GET a la fuente de la EIEL: una tabla y una fase. Quien llama pasa el
 * `fetch`: así una prueba no puede salir a la red por descuido.
 *
 * Todo fallo dice qué se estaba pidiendo. «fetch failed» a secas, con decenas de
 * peticiones por pasada, no deja saber dónde se paró.
 */
import type { TablaEiel } from '../../src/scraper/eiel'

const UA = 'CivicPulse/1.0 (monitor cívico Riba-roja; +https://github.com/datarhan/civicpulse)'
const BASE = 'https://eiel.mpt.es/api/prc/encuesta/v1'
const PLAZO_MS = 120_000

export async function pedirEiel(
  tabla: TablaEiel,
  fase: number,
  pedir: typeof fetch,
): Promise<string> {
  const donde = `[eiel] ${tabla} fase ${fase}`
  let status: number
  let cuerpo: string
  try {
    const res = await pedir(`${BASE}/${tabla}?operacion=I`, {
      headers: { 'User-Agent': UA, ineCode: '46', municipio: '214', fase: String(fase) },
      signal: AbortSignal.timeout(PLAZO_MS),
    })
    status = res.status
    // Dentro del mismo `try`: el plazo también puede agotarse a mitad del cuerpo.
    cuerpo = await res.text()
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e)
    throw new Error(`${donde}: no se pudo leer la fuente (${motivo})`, { cause: e })
  }
  if (status !== 200) throw new Error(`${donde}: HTTP ${status}`)
  return cuerpo
}

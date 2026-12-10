/**
 * GET contra www.ine.es con la cadena TLS completa.
 *
 * Desde el 2026-12-03 (primera nocturna en que falló scrape:padron) www.ine.es sirve sólo su hoja,
 * sin el intermedio «AC Componentes Informáticos» de la FNMT. Un navegador lo
 * descarga del AIA y no se nota; Node no lo hace, y `fetch` cae con «unable to
 * verify the first certificate». Pasa desde los runners de GitHub y desde casa
 * por igual: no es un bloqueo de IP, así que el adaptador no va a
 * `scrape-ci-blocked.sh`. servicios.ine.es (Tempus3 JSON) sí manda la cadena.
 *
 * Arreglo: las raíces de Node MÁS ese intermedio, fijado en
 * `certs/fnmt-ac-componentes-informaticos.pem`. No añade confianza: el
 * intermedio sólo vale si lo firma «AC RAIZ FNMT-RCM», raíz que Node ya trae, y
 * la hoja se sigue verificando entera. Nunca `rejectUnauthorized: false` ni
 * NODE_TLS_REJECT_UNAUTHORIZED: un adaptador que no comprueba de quién lee no
 * puede citar su fuente.
 *
 * Si el INE arregla su servidor esto sigue funcionando (un intermedio de más
 * no estorba). El intermedio caduca el 2028-06-24; entonces el error volverá
 * a ser el de arriba, y este fichero dice dónde buscar el nuevo.
 */
import { readFileSync } from 'node:fs'
import { request } from 'node:https'
import { rootCertificates } from 'node:tls'

const PEM_PATH = new URL('./certs/fnmt-ac-componentes-informaticos.pem', import.meta.url)

/** El bloque PEM del intermedio, sin la cabecera de comentarios. */
export function intermedioFnmt(): string {
  const texto = readFileSync(PEM_PATH, 'utf8')
  const m = texto.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)
  if (!m) throw new Error(`[ine-fetch] ${PEM_PATH.pathname} no contiene un certificado PEM`)
  return m[0] + '\n'
}

/** Raíces de Node + el intermedio que falta. */
export function caConIntermedio(): string[] {
  return [...rootCertificates, intermedioFnmt()]
}

export interface IneFetchOpts {
  userAgent: string
  accept?: string
  timeoutMs?: number
  maxRedirects?: number
}

/**
 * Las opciones de cada petición, aparte para que la prueba vea el `ca` que de
 * verdad viaja: sin él, la nocturna vuelve a caer y nada más lo notaría.
 */
export function opcionesPeticion(opts: IneFetchOpts) {
  return {
    method: 'GET' as const,
    ca: caConIntermedio(),
    headers: { 'User-Agent': opts.userAgent, Accept: opts.accept ?? '*/*' },
    // `timeout` de https es de socket inactivo; el plazo total va aparte.
    timeout: opts.timeoutMs ?? 120_000,
  }
}

export async function fetchIneText(url: string, opts: IneFetchOpts): Promise<string> {
  const max = opts.maxRedirects ?? 3
  // Plazo TOTAL, como el AbortSignal.timeout del fetch anterior: un servidor
  // que suelta un byte cada poco nunca dispara el de socket inactivo.
  const limite = Date.now() + (opts.timeoutMs ?? 120_000)
  let actual = url
  for (let salto = 0; salto <= max; salto++) {
    const r = await getUna(actual, opts, limite)
    if (r.location) {
      actual = new URL(r.location, actual).toString()
      continue
    }
    return r.body
  }
  throw new Error(`[ine-fetch] más de ${max} redirecciones desde ${url}`)
}

function getUna(
  url: string,
  opts: IneFetchOpts,
  limite: number,
): Promise<{ body: string; location?: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, opcionesPeticion(opts), (res) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        resolve({ body: '', location: res.headers.location })
        return
      }
      if (status < 200 || status >= 300) {
        res.resume()
        reject(new Error(`INE returned ${status} ${res.statusMessage ?? ''}`.trim()))
        return
      }
      const trozos: Buffer[] = []
      res.on('data', (c: Buffer) => trozos.push(c))
      res.on('end', () => resolve({ body: Buffer.concat(trozos).toString('utf8') }))
      res.on('error', reject)
    })
    const total = setTimeout(
      () => req.destroy(new Error(`[ine-fetch] plazo total agotado ${url}`)),
      Math.max(0, limite - Date.now()),
    )
    req.on('close', () => clearTimeout(total))
    req.on('timeout', () => req.destroy(new Error(`[ine-fetch] socket inactivo ${url}`)))
    req.on('error', reject)
    req.end()
  })
}

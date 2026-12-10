/**
 * El intermedio FNMT que www.ine.es no envía (scripts/lib/ine-fetch.ts).
 *
 * Sin red: comprueba que el fichero fijado es el eslabón que la hoja del INE
 * pide (huella fijada; su SKI 19:F8:58:… = el AKI de la hoja, medido con
 * openssl el 2026-12-10), que lo firma una raíz
 * que Node ya trae —es decir, que no añadimos confianza propia— y que no ha
 * caduca en menos de 30 días —se pone rojo antes que la nocturna— y que la
 * petición lleva de verdad ese `ca`.
 */
import { X509Certificate } from 'node:crypto'
import { rootCertificates } from 'node:tls'
import { describe, expect, it } from 'vitest'
import { caConIntermedio, intermedioFnmt, opcionesPeticion } from '../scripts/lib/ine-fetch'

describe('ine-fetch: intermedio FNMT fijado', () => {
  const cert = new X509Certificate(intermedioFnmt())

  it('es una CA y es el emisor que la hoja de www.ine.es declara', () => {
    expect(cert.ca).toBe(true)
    expect(cert.subject).toContain('OU=AC Componentes Informáticos')
    expect(
      cert.fingerprint256,
      'si cambia la huella, alguien cambió el fichero: vuelve a medirlo',
    ).toBe(
      'F0:38:42:1F:07:F2:0D:63:A2:0D:36:91:E5:A1:78:AB:84:59:EB:E5:70:C1:64:7B:76:90:55:4E:F2:38:76:AB',
    )
  })

  it('lo firma una raíz que Node ya trae (no añade confianza)', () => {
    const raices = rootCertificates.map((p) => new X509Certificate(p))
    const firmante = raices.filter((r) => cert.checkIssued(r) && cert.verify(r.publicKey))
    expect(firmante.map((r) => r.subject)).toEqual([expect.stringContaining('OU=AC RAIZ FNMT-RCM')])
  })

  it('le quedan más de 30 días (rojo antes que la nocturna)', () => {
    const margen = 30 * 24 * 3600 * 1000
    expect(new Date(cert.validTo).getTime()).toBeGreaterThan(Date.now() + margen)
  })

  it('la petición lleva ese ca, no el de serie', () => {
    const o = opcionesPeticion({ userAgent: 'x' })
    expect(o.ca).toContain(intermedioFnmt())
    expect(o.ca.length).toBe(rootCertificates.length + 1)
  })

  it('va junto a TODAS las raíces de Node, no en su lugar', () => {
    const ca = caConIntermedio()
    expect(ca.length).toBe(rootCertificates.length + 1)
    expect(ca.at(-1)).toBe(intermedioFnmt())
  })
})

// @ts-check
import { MINISTERIOS } from '../../scraper/ministerios'

/**
 * Quién firma una réplica, para su rótulo: el ministerio por su nombre oficial,
 * que es dato y va igual en los dos idiomas; las demás, del catálogo.
 *
 * El validador no deja publicar una de un ministerio sin decir cuál. Si aun así
 * llegara, el rótulo dice «Ministerio», nunca el código.
 *
 * @param {(clave: string) => string} t
 * @param {{ from: string, ministerio?: string }} r
 */
export function institucionDeReplica(t, { from, ministerio }) {
  return (
    (from === 'ministerio' &&
      ministerio &&
      Object.hasOwn(MINISTERIOS, ministerio) &&
      MINISTERIOS[ministerio]) ||
    t(`eficiencia.replica.de.${from}`)
  )
}

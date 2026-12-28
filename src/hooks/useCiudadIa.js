// @ts-check
import { CIUDAD_IA_ENABLED } from '../flags'
import { estadoDeVeda } from '../lib/ciudad-ia-visible'
import { useJsonFetch } from './useJsonFetch'

/**
 * La ciudad con IA (`npm run build:ciudad-ia`), sólo si se pide y consta que no hay veda.
 * En el sitio, además, los ficheros no están: esto cubre un `dist` hecho antes de la veda.
 *
 * @param {boolean} pedida
 * @returns {{ estado: 'no' | 'cargando' | 'veda' | 'fallo' | 'lista', ia: any }}
 */
export function useCiudadIa(pedida) {
  const quiere = pedida && CIUDAD_IA_ENABLED
  const promesas = useJsonFetch(quiere ? '/data/promises.json' : null)
  const veda = estadoDeVeda(promesas.data)
  const ia = useJsonFetch(quiere && veda === 'no' ? '/data/ciudad-ia.json' : null, null, {
    htmlEsAusente: true,
  })
  if (!quiere) return { estado: 'no', ia: null }
  if (promesas.loading) return { estado: 'cargando', ia: null }
  if (veda !== 'no') return { estado: veda === 'si' ? 'veda' : 'fallo', ia: null }
  if (ia.loading) return { estado: 'cargando', ia: null }
  return ia.data?.modelos?.length ? { estado: 'lista', ia: ia.data } : { estado: 'fallo', ia: null }
}

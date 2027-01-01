// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Saldo de obligaciones pendientes de aplicar al presupuesto
// (`npm run scrape:cuenta-413`, refresco manual). Lo consume el catálogo de
// /datos; /gestion lee la copia que compute:indicadores deja en indicadores.json.
const EMPTY = { cierres: [], trimestres: [], stats: null }

export function useCuenta413() {
  return useJsonFetch('/data/cuenta-413.json', EMPTY)
}

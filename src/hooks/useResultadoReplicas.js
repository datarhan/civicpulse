// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Réplicas de instituciones a los resultados de /eficiencia. Las escribe una
// persona con `npm run resultado-reply` (src/scraper/resultado-replica.ts valida
// el fichero), y el fichero no existe hasta la primera. Tanto un 404 como el HTML
// del sitio que el alojamiento sirve en su lugar cuentan como «no hay réplicas», y
// la respuesta se guarda para toda la sesión: hay un componente por cada cifra.
const EMPTY = { items: [] }

export function useResultadoReplicas() {
  return useJsonFetch('/data/resultados-replicas.json', EMPTY, { htmlEsAusente: true })
}

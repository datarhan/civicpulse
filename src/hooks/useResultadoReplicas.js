// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Réplicas de instituciones a los resultados de /eficiencia. Las escribe una
// persona con `npm run resultado-reply` (src/scraper/resultado-replica.ts valida
// el fichero), y el fichero no existe hasta la primera: un 404 cae en EMPTY, y el
// HTML que el alojamiento puede servir en su lugar llega como `error`.
const EMPTY = { items: [] }

export function useResultadoReplicas() {
  return useJsonFetch('/data/resultados-replicas.json', EMPTY)
}

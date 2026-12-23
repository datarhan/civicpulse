// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Estado que la encuesta de infraestructuras (EIEL) declara para calles, zonas
// verdes, deportes y alumbrado, fase a fase (`npm run scrape:eiel`, en dos
// pasos). El fichero no existe hasta que se confirme el primer avance; el bloque
// de resultado de /eficiencia lee la copia que compute:indicadores incrusta.
const EMPTY = { fuente: null, fases: [], tablas: null, stats: null }

export function useEiel() {
  return useJsonFetch('/data/eiel.json', EMPTY)
}

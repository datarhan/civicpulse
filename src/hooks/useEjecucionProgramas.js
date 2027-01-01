// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Ingresos y gastos liquidados por programa, un ejercicio por entrada
// (`npm run scrape:ejecucion-programas`, a mano, con el avance de
// noviembre y con la definitiva). Son obligaciones y derechos reconocidos, no los créditos del presupuesto.
const EMPTY = { ejercicios: [], servicios: null, costuras: [], stats: null }

export function useEjecucionProgramas() {
  return useJsonFetch('/data/ejecucion-programas.json', EMPTY)
}

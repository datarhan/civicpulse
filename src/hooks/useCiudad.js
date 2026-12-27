// @ts-check
import { useJsonFetch } from './useJsonFetch'

// Qué ficheros componen la ciudad gemela, con su tamaño, su fuente y su
// licencia (`npm run build:ciudad`, a mano una vez al año).
export function useCiudad() {
  return useJsonFetch('/data/ciudad/ciudad.json')
}

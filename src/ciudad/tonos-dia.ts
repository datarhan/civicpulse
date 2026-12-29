import type { Tarea } from './horarios'

/** Los colores del día, los mismos en el mapa, en su leyenda y en el panel. */
export const TONO_TAREA: Record<Tarea, string> = {
  limpieza: '#3fe3cf',
  poda: '#9be84a',
  enseres: '#e08bff',
}
export const TONO_LINEA: Record<string, string> = {
  CONectametro: '#ffb52e',
  'Metrobús 134A': '#ff5a4d',
  L9: '#d9a94f',
  L2: '#d98ab9',
}

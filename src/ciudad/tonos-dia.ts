import type { Tarea } from './horarios'

/**
 * De 0 a 1: cuánto se apaga el color de una calle al mirarla desde `metros`. De lejos es el de la
 * leyenda; de cerca hay coches y gente encima, y a plena intensidad no se verían.
 */
export const apagado = (metros: number) => Math.max(0, Math.min(1, (1500 - metros) / 800))

/** Los colores del día, los mismos en el mapa, en su leyenda y en el panel. */
export const TONO_TAREA: Record<Tarea, string> = {
  limpieza: '#3fe3cf',
  poda: '#9be84a',
  enseres: '#e08bff',
}
export const TONO_LINEA: Record<string, string> = {
  CONectametro: '#5aa9ff',
  'Metrobús 134A': '#ff5a4d',
  L9: '#d9a94f',
  L2: '#d98ab9',
}

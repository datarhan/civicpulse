/**
 * Dónde se ve cada servicio en el mapa. Dice dónde ocurre, nunca cuánto se gasta en
 * cada sitio: las cuentas no lo desglosan.
 *
 *  · calles   sólo calles residenciales y peatonales. Las carreteras quedan fuera:
 *             muchas son del Estado, de la Generalitat o de la Diputación.
 *  · parques  sólo los parques; un jardín del mapa puede ser privado.
 *  · lugares  los edificios de `lugares.json`.
 *  · null     un gasto sin sitio en el mapa.
 */
export type Donde = 'calles' | 'parques' | 'lugares' | null

export const DONDE: Record<string, Donde> = {
  seguridad: 'lugares',
  'calles-agua-urbanismo': 'calles',
  'residuos-limpieza': 'calles',
  parques: 'parques',
  sociales: 'lugares',
  empleo: null,
  salud: null,
  educacion: 'lugares',
  cultura: 'lugares',
  fiestas: null,
  deporte: 'lugares',
  'comercio-turismo': null,
  transporte: null,
  informacion: null,
  gobierno: 'lugares',
}

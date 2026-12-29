/**
 * El reloj de «Un día en Riba-roja», sin pantalla: qué está abierto, por dónde va cada viaje y
 * qué sale después. Las horas son minutos desde el comienzo del día de servicio, y pueden pasar
 * de 1440: un autobús del viernes a las 25:43 circula el sábado a la 1:43, y es del viernes.
 */
export type DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7 // lunes … domingo
export type Paso = [parada: string, llega: number, sale: number]
/** `cierra` puede pasar de 1440. */
export type Tramo = [dias: DiaSemana[], abre: number, cierra: number]
export type Estado =
  | { abierto: true; hasta: number | null } // null: las 24 horas
  | { abierto: false; abre: number | null } // null: hoy ya no abre

export const DIA = 1440
export const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7]
export const vispera = (d: DiaSemana) => (((d + 5) % 7) + 1) as DiaSemana
export const siguiente = (d: DiaSemana) => ((d % 7) + 1) as DiaSemana

export function hhmm(min: number): string {
  const q = ((Math.floor(min) % DIA) + DIA) % DIA
  return `${String(Math.floor(q / 60)).padStart(2, '0')}:${String(q % 60).padStart(2, '0')}`
}

/** `min` va de 0 a 1439: es la hora del reloj de ese día. */
export function estado(tramos: Tramo[], siempre: boolean, d: DiaSemana, min: number): Estado {
  if (siempre) return { abierto: true, hasta: null }
  const hoy = [
    ...tramos.filter(([dias]) => dias.includes(d)).map(([, a, b]) => [a, b]),
    ...tramos.filter(([dias]) => dias.includes(vispera(d))).map(([, a, b]) => [a - DIA, b - DIA]),
  ].sort((p, q) => p[0] - q[0])
  let hasta: number | null = null
  for (const [a, b] of hoy) if (min < b && a <= (hasta ?? min)) hasta = Math.max(hasta ?? b, b)
  if (hasta !== null) return { abierto: true, hasta }
  return { abierto: false, abre: hoy.find(([a]) => a > min)?.[0] ?? null }
}

/** De qué parada ha salido y cuánto lleva hasta la siguiente (0…1), o null si no circula. */
export function posicion(viaje: Paso[], min: number): { parada: number; avance: number } | null {
  if (min < viaje[0][2] || min > viaje[viaje.length - 1][1]) return null
  let i = viaje.length - 1
  while (viaje[i][1] > min) i--
  const [, , sale] = viaje[i]
  if (min <= sale || i === viaje.length - 1) return { parada: i, avance: 0 }
  return { parada: i, avance: (min - sale) / (viaje[i + 1][1] - sale) }
}

/** Los que circulan a esa hora: los de hoy y los de anoche que pasan de las doce. */
export function enMarcha(
  viajes: Paso[][],
  ayer: Paso[][],
  min: number,
): { i: number; de: 'hoy' | 'ayer' }[] {
  const de = (V: Paso[][], m: number, cual: 'hoy' | 'ayer') =>
    V.flatMap((v, i) => (posicion(v, m) ? [{ i, de: cual }] : []))
  return [...de(viajes, min, 'hoy'), ...de(ayer, min + DIA, 'ayer')]
}

/** Las salidas de una parada desde esa hora. Donde el viaje acaba, no sale nada. */
export function salidas(viajes: Paso[][], ayer: Paso[][], parada: string, min: number): number[] {
  const de = (V: Paso[][], quita: number) =>
    V.flatMap((v) => v.slice(0, -1).filter(([id]) => id === parada)).map(([, , s]) => s - quita)
  return [...de(viajes, 0), ...de(ayer, DIA)].filter((m) => m >= min).sort((a, b) => a - b)
}

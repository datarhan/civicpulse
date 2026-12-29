import { dentro } from './trazado'

/**
 * La entrada y la salida de los colegios. La hora la publica cada colegio; la gente, los coches
 * y los autobuses son ilustración: no cuentan alumnado ni dicen por dónde pasa nadie, y el sitio
 * donde se juntan es inventado: la calle más cercana al centro del edificio. Por eso
 * hay las mismas figuras en todos, y el autobús escolar no tiene parada, línea ni hora en
 * ningún fichero.
 */
export const GENTE = 60
export const COCHES = 10
/** Minutos antes de abrir en que empieza a llegar gente, y después en que ya no queda. */
const RATO = 15

/** De 0 a 1: cuántas de las figuras se dibujan a esa hora. */
export function gentio(entradas, d, min) {
  let g = 0
  for (const [dias, abre, cierra] of entradas ?? [])
    if (dias.includes(d))
      for (const h of [abre, cierra]) g = Math.max(g, 1 - Math.abs(min - h) / RATO)
  return Math.min(1, g * 1.5)
}

/**
 * Los sitios más cercanos al centro del colegio, en sus aceras y en su calzada. No es la
 * entrada: ningún dato nuestro dice dónde está.
 *
 * @param {[number, number]} punto x, z
 * @param {{ c: number, p: ArrayLike<number> }[]} vias
 * @param {(x: number, z: number) => { p: number[] }[]} casasEn
 * @param {number[]} ancho de cada clase de vía
 * @returns {{ gente: number[][], coches: number[][] }} [x, z, giro, dx, dz]
 */
export function puerta([X, Z], vias, casasEn, ancho) {
  const gente = []
  const coches = []
  const libre = (x, z) => !casasEn(x, z).some((e) => dentro(x, z, e.p))
  for (const { c, p } of vias) {
    if (c < 1 || c > 4) continue
    let resto = 0
    for (let i = 2; i < p.length; i += 2) {
      const [ax, az] = [p[i - 2], p[i - 1]]
      const [dx, dz] = [p[i] - ax, p[i + 1] - az]
      const l = Math.hypot(dx, dz)
      if (!l || Math.hypot(ax - X, az - Z) > 260 + l) continue
      const [ux, uz] = [dx / l, dz / l]
      const giro = Math.atan2(-uz, ux)
      let s = resto
      for (let n = 0; s < l; s += 1.9, n++)
        for (const lado of [-1, 1]) {
          // Desordenados a propósito, pero siempre igual: no se sortea nada en cada visita.
          const o = lado * (ancho[c] / 2 + 0.8 + ((n * 7) % 5) * 0.35)
          const [x, z] = [ax + ux * s - uz * o, az + uz * s + ux * o]
          const lejos = Math.hypot(x - X, z - Z)
          if (lejos < 200 && libre(x, z)) gente.push([lejos, x, z, giro + n * 1.7, ux, uz])
          if (c < 4 && n % 4 === 0) {
            const q = lado * ancho[c] * 0.24
            const [a, b] = [ax + ux * s - uz * q, az + uz * s + ux * q]
            const d = Math.hypot(a - X, b - Z)
            if (d < 240) coches.push([d, a, b, giro + (lado < 0 ? Math.PI : 0), ux, uz])
          }
        }
      resto = s - l
    }
  }
  const cerca = (L, n) =>
    L.sort((a, b) => a[0] - b[0])
      .slice(0, n)
      .map((q) => q.slice(1))
  // Dos coches no se pisan aunque sus calles se crucen.
  const sueltos = []
  for (const q of coches.sort((a, b) => a[0] - b[0]))
    if (!sueltos.some((r) => Math.hypot(r[1] - q[1], r[2] - q[2]) < 9)) sueltos.push(q)
  return { gente: cerca(gente, GENTE), coches: cerca(sueltos, COCHES) }
}

/** Dónde está la figura `i` de `n`: null si aún no ha llegado; al llegar, viene andando. */
export function llegada(sitio, i, n, g) {
  const k = Math.min(1, (g * n - i) / 6)
  if (!sitio || k <= 0) return null
  const [x, z, giro, ux, uz] = sitio
  const falta = (1 - k) * 22
  return [x - ux * falta, z - uz * falta, giro]
}

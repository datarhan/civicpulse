import { CLASES_SUELO } from '../formato'
import { dado } from './azar'
import { caja, crucesDe, dentro, distanciaACalle, hayEdificioCerca, rejilla } from './trazado'

const ACERA = { 1: 6.8, 2: 5.8, 3: 4.8, 4: 4.1 }

/**
 * Farolas y árboles de calle y de jardín, que son ilustración: ninguna fuente dice
 * dónde están. No caen dentro de un edificio, ni en un cruce, ni en la calzada.
 *
 * @returns {{x: number, y: number, que: 'farola' | 'arbol' | 'palmera' | 'jardin'}[]}
 */
export function mobiliario(edificios, calles, suelo, semilla) {
  const tira = dado(semilla)
  const cerca = hayEdificioCerca(edificios)
  const distancia = distanciaACalle(calles)
  const casas = rejilla(30)
  for (const { contorno } of edificios) {
    const [a, b, c, d] = caja(contorno)
    casas.pon([a - 3, b + 3, c - 3, d + 3], contorno)
  }
  const choca = (x, y) =>
    casas
      .en(x, y)
      .some(
        (p) =>
          dentro(x, y, p) ||
          dentro(x + 1.6, y, p) ||
          dentro(x - 1.6, y, p) ||
          dentro(x, y + 1.6, p) ||
          dentro(x, y - 1.6, p),
      )
  const cruces = rejilla(30)
  for (const { x, y } of crucesDe(calles)) cruces.pon([x - 9, x + 9, y - 9, y + 9], [x, y])
  const enCruce = (x, y) => cruces.en(x, y).some(([a, b]) => Math.hypot(x - a, y - b) <= 9)

  const sale = []
  for (const { clase, contorno: p } of calles) {
    const w = ACERA[clase]
    if (!w) continue
    let s = 6
    let lado = 1
    let j = 0
    for (let i = 2; i < p.length; i += 2) {
      const [ax, ay] = [p[i - 2], p[i - 1]]
      const [dx, dy] = [p[i] - ax, p[i + 1] - ay]
      const l = Math.hypot(dx, dy)
      while (s < l) {
        const [px, py] = [ax + (dx * s) / l, ay + (dy * s) / l]
        const [x, y] = [px - (dy / l) * w * lado, py + (dx / l) * w * lado]
        if (cerca(px, py) && !choca(x, y) && !enCruce(x, y) && distancia(x, y) > 0.7)
          sale.push({
            x,
            y,
            que: j % 4 === 0 ? 'farola' : clase < 3 && j % 2 ? 'palmera' : 'arbol',
          })
        s += 7
        lado = -lado
        j++
      }
      s -= l
    }
  }

  const puestos = new Set()
  for (const { clase, contorno: p } of suelo) {
    if (clase !== CLASES_SUELO.residencial) continue
    const [x0, x1, y0, y1] = caja(p).map((n) => Math.floor(n / 9))
    for (let i = x0; i <= x1; i++)
      for (let j = y0; j <= y1; j++) {
        const k = `${i},${j}`
        if (puestos.has(k) || tira() > 0.62) continue
        puestos.add(k)
        const x = (i + tira()) * 9
        const y = (j + tira()) * 9
        if (
          dentro(x, y, p) &&
          !choca(x, y) &&
          !choca(x + 2, y + 2) &&
          !choca(x - 2, y - 2) &&
          distancia(x, y) > 3
        )
          sale.push({ x, y, que: 'jardin' })
      }
  }
  return sale
}

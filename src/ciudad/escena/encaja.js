/**
 * Dónde poner la cámara para que unos puntos quepan enteros en un rectángulo de la pantalla, lo
 * más cerca posible y mirando hacia donde se diga. Sin tantear: con la dirección fija, cada
 * borde del rectángulo es una recta, y la cámara más cercana es la que toca dos.
 *
 * @param {number[][]} puntos [x, y, z]
 * @param {object} o
 * @param {number} o.a acimut, y `o.p` inclinación desde la vertical: los de `camara.js`
 * @param {number} o.p
 * @param {number} o.fov vertical, en grados
 * @param {number} o.w lo que mide la pantalla, y `o.h`
 * @param {number} o.h
 * @param {number[]} o.hueco [izquierda, derecha, arriba, abajo], en píxeles
 * @returns {number[]} la posición
 */
export function encaja(puntos, { a, p, fov, w, h, hueco: [izq, der, sup, inf] }) {
  const atras = [Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a)]
  const lado = [Math.cos(a), 0, -Math.sin(a)]
  const arriba = [-Math.cos(p) * Math.sin(a), Math.sin(p), -Math.cos(p) * Math.cos(a)]
  const sobre = (q, e) => q[0] * e[0] + q[1] * e[1] + q[2] * e[2]
  const k = (2 * Math.tan((fov * Math.PI) / 360)) / h
  // En cada eje: la distancia mínima y, a cada distancia, el centro.
  const eje = (e, desde, hasta) => {
    const A = Math.max(...puntos.map((q) => sobre(q, e) + hasta * sobre(q, atras)))
    const B = Math.min(...puntos.map((q) => sobre(q, e) + desde * sobre(q, atras)))
    return { min: (A - B) / (hasta - desde), en: (c) => (A - hasta * c + B - desde * c) / 2 }
  }
  const x = eje(lado, (izq - w / 2) * k, (der - w / 2) * k)
  const y = eje(arriba, (h / 2 - inf) * k, (h / 2 - sup) * k)
  const c = Math.max(x.min, y.min)
  return [0, 1, 2].map((i) => lado[i] * x.en(c) + arriba[i] * y.en(c) + atras[i] * c)
}

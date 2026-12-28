/**
 * Una malla fija en hasta `n` trozos (potencia de dos) con los mismos triángulos cada
 * uno, partiendo siempre por el lado más largo: la gráfica se salta lo que la cámara
 * no ve. Los vértices no se mueven ni se copian, sólo cambia el índice.
 *
 * @returns {{indice: Uint32Array, centro: number[], radio: number}[]}
 */
export function parte(pos, indice, n, margen = 0) {
  const total = (indice ? indice.length : pos.length / 3) / 3
  const v = indice ? (i) => indice[i] : (i) => i
  const cx = new Float32Array(total)
  const cz = new Float32Array(total)
  for (let t = 0; t < total; t++)
    for (let k = 0; k < 3; k++) {
      const i = v(t * 3 + k) * 3
      cx[t] += pos[i] / 3
      cz[t] += pos[i + 2] / 3
    }

  const sale = []
  const corta = (lista, q) => {
    if (!lista.length) return
    if (q > 1 && lista.length > 1) {
      let [a, b, c, d] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const t of lista) {
        a = Math.min(a, cx[t])
        b = Math.max(b, cx[t])
        c = Math.min(c, cz[t])
        d = Math.max(d, cz[t])
      }
      const eje = b - a > d - c ? cx : cz
      lista.sort((x, y) => eje[x] - eje[y])
      const mitad = lista.length >> 1
      corta(lista.slice(0, mitad), q / 2)
      corta(lista.slice(mitad), q / 2)
      return
    }
    lista.sort() // el orden de pintado de siempre
    const ix = new Uint32Array(lista.length * 3)
    const lo = [Infinity, Infinity, Infinity]
    const hi = [-Infinity, -Infinity, -Infinity]
    lista.forEach((t, j) => {
      for (let k = 0; k < 3; k++) {
        const i = v(t * 3 + k)
        ix[j * 3 + k] = i
        for (let e = 0; e < 3; e++) {
          lo[e] = Math.min(lo[e], pos[i * 3 + e])
          hi[e] = Math.max(hi[e], pos[i * 3 + e])
        }
      }
    })
    const centro = lo.map((p, e) => (p + hi[e]) / 2)
    let radio = 0
    for (const i of ix)
      radio = Math.max(
        radio,
        Math.hypot(pos[i * 3] - centro[0], pos[i * 3 + 1] - centro[1], pos[i * 3 + 2] - centro[2]),
      )
    sale.push({ indice: ix, centro, radio: radio + margen })
  }
  corta(
    Uint32Array.from({ length: total }, (_, i) => i),
    n,
  )
  return sale
}

/**
 * Cuántos índices del trozo son menores que el vértice `v`: así no se dibujan los
 * edificios que aún no existen. Vale porque cada trozo guarda el orden original.
 */
export function hasta(indice, v) {
  let a = 0
  let b = indice.length
  while (a < b) {
    const m = (a + b) >> 1
    if (indice[m] < v) a = m + 1
    else b = m
  }
  return a
}

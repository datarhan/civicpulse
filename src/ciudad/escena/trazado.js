/**
 * Cuentas sobre el plano, sin three: calles, cruces y fachadas.
 *
 * Todo en metros desde `ORIGEN`, con la y hacia el norte. Los vecinos se buscan en
 * una rejilla: comparar todo con todo era casi toda la espera en el teléfono.
 */

/** Media calzada de las clases que se tratan como calle: carretera, principal, calle, peatonal. */
const MEDIA = { 1: 5.5, 2: 4.5, 3: 3.5, 4: 2.8 }
const LEJOS = 99

export function dentro(x, y, p) {
  let c = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (
      p[i + 1] > y !== p[j + 1] > y &&
      x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
    )
      c = !c
  return c
}

/** [x mínima, x máxima, y mínima, y máxima] */
export function caja(p) {
  const q = [Infinity, -Infinity, Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 2) {
    q[0] = Math.min(q[0], p[i])
    q[1] = Math.max(q[1], p[i])
    q[2] = Math.min(q[2], p[i + 1])
    q[3] = Math.max(q[3], p[i + 1])
  }
  return q
}

/** Cosas por celdas de `lado` metros. Lo que ocupa varias, está en todas. */
export function rejilla(lado) {
  const celdas = new Map()
  const clave = (x, y) => Math.floor(x / lado) * 100003 + Math.floor(y / lado)
  const NADA = []
  return {
    pon([x0, x1, y0, y1], v) {
      for (let i = Math.floor(x0 / lado); i <= Math.floor(x1 / lado); i++)
        for (let j = Math.floor(y0 / lado); j <= Math.floor(y1 / lado); j++) {
          const k = i * 100003 + j
          const c = celdas.get(k)
          if (c) c.push(v)
          else celdas.set(k, [v])
        }
    },
    en: (x, y) => celdas.get(clave(x, y)) ?? NADA,
  }
}

export function tramoMasCercano(x, y, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0
  return Math.hypot(x - ax - dx * t, y - ay - dy * t)
}

/** → (x, y) => metros hasta el borde de la calle más cercana; 99 si no hay ninguna cerca. */
export function distanciaACalle(calles) {
  const g = rejilla(40)
  for (const { clase, contorno: p } of calles) {
    const media = MEDIA[clase]
    if (!media) continue
    for (let i = 2; i < p.length; i += 2) {
      const [ax, ay, bx, by] = [p[i - 2], p[i - 1], p[i], p[i + 1]]
      g.pon(
        [
          Math.min(ax, bx) - 30,
          Math.max(ax, bx) + 30,
          Math.min(ay, by) - 30,
          Math.max(ay, by) + 30,
        ],
        [ax, ay, bx, by, media],
      )
    }
  }
  return (x, y) => {
    let m = LEJOS
    for (const [ax, ay, bx, by, media] of g.en(x, y))
      m = Math.min(m, tramoMasCercano(x, y, ax, ay, bx, by) - media)
    return m
  }
}

/** El mismo contorno, empezando por el lado que da a la calle más cercana. */
export function fachadaALaCalle(p, distancia) {
  if (p.length !== 8) return p
  let mejor = 0
  let menos = Infinity
  for (let k = 0; k < 4; k++) {
    const q = (k + 1) % 4
    const d = distancia((p[k * 2] + p[q * 2]) / 2, (p[k * 2 + 1] + p[q * 2 + 1]) / 2)
    if (d < menos) {
      menos = d
      mejor = k
    }
  }
  if (!mejor) return p
  return Float32Array.from({ length: 8 }, (_, i) => p[(i + mejor * 2) % 8])
}

/** → (x, y) => si hay algún edificio a una o dos casas de distancia. */
export function hayEdificioCerca(edificios) {
  const g = rejilla(30)
  for (const { contorno } of edificios) {
    const [a, b, c, d] = caja(contorno)
    g.pon([a - 33, b + 33, c - 33, d + 33], true)
  }
  return (x, y) => g.en(x, y).length > 0
}

/** Los puntos donde se juntan tres o más ramales, con sus ramales hacia fuera. */
export function crucesDe(calles) {
  const nodos = new Map()
  for (const { clase, contorno: p, cruces } of calles) {
    if (clase < 1 || clase > 3) continue
    for (const i of cruces) {
      const k = `${p[i * 2]},${p[i * 2 + 1]}`
      if (!nodos.has(k)) nodos.set(k, { x: p[i * 2], y: p[i * 2 + 1], ramales: [] })
      const { ramales } = nodos.get(k)
      if (i) ramales.push({ clase, p, desde: i, paso: -1 })
      if (i < p.length / 2 - 1) ramales.push({ clase, p, desde: i, paso: 1 })
    }
  }
  return [...nodos.values()].filter((n) => n.ramales.length >= 3)
}

/** Uno por ramal. El cruce es real; que esté pintado, no. */
export function pasosDeCebra(calles, edificios) {
  const cerca = hayEdificioCerca(edificios)
  const sale = []
  for (const { x, y, ramales } of crucesDe(calles)) {
    if (!cerca(x, y)) continue
    ramales.forEach(({ clase, p, desde, paso }, n) => {
      const d = Math.max(...ramales.filter((_, k) => k !== n).map((r) => MEDIA[r.clase])) + 3.6
      let hecho = 0
      for (let i = desde; i + paso >= 0 && i + paso < p.length / 2; i += paso) {
        const [ax, ay] = [p[i * 2], p[i * 2 + 1]]
        const [bx, by] = [p[(i + paso) * 2], p[(i + paso) * 2 + 1]]
        const l = Math.hypot(bx - ax, by - ay)
        if (hecho + l >= d + 0.1) {
          const t = (d - hecho) / l
          sale.push({
            clase,
            x: ax + (bx - ax) * t,
            y: ay + (by - ay) * t,
            angulo: Math.atan2(by - ay, bx - ax),
          })
          break
        }
        hecho += l
      }
    })
  }
  return sale
}

/** ¿Cae entero dentro del término? `termino` es el contorno seguido: x, y, x, y… */
export function dentroDelTermino(p, termino) {
  for (let i = 0; i < p.length; i += 2) if (!dentro(p[i], p[i + 1], termino)) return false
  return true
}

/**
 * Parte cada vía donde sale del término. El mapa enseña también lo que rodea a Riba-roja,
 * y una calle de otro municipio no se enciende: el tramo que cruza el límite cuenta fuera.
 */
export function parteVias(vias, termino) {
  const sale = []
  for (const { c, p } of vias) {
    let va = null
    let antes = dentro(p[0], p[1], termino)
    for (let i = 2; i < p.length; i += 2) {
      const ahora = dentro(p[i], p[i + 1], termino)
      const suya = antes && ahora
      if (va?.suya !== suya) sale.push((va = { c, suya, p: [p[i - 2], p[i - 1]] }))
      va.p.push(p[i], p[i + 1])
      antes = ahora
    }
  }
  return sale
}

/** La vía de la línea 9, cosida desde sus tramos: [x, z, metros desde el comienzo]. */
export function viaDeMetro(vias) {
  let L = vias
    .filter((v) => v.c === 6)
    .map((v) => {
      const a = []
      for (let i = 0; i < v.p.length; i += 2) a.push([v.p[i], v.p[i + 1]])
      return a
    })
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  let C = L.reduce(
    (m, l) => {
      const k = Math.min(...l.map((p) => d(p, [120, -3215])))
      return k < m[0] ? [k, l] : m
    },
    [1e9],
  )[1]
  L = L.filter((l) => l !== C)
  for (let ok = true; ok;) {
    ok = false
    for (const l of L) {
      const e = C.at(-1),
        i = C[0]
      if (d(e, l[0]) < 2) C = [...C, ...l.slice(1)]
      else if (d(e, l.at(-1)) < 2) C = [...C, ...l.slice(0, -1).reverse()]
      else if (d(i, l.at(-1)) < 2) C = [...l.slice(0, -1), ...C]
      else if (d(i, l[0]) < 2) C = [...l.slice(1).reverse(), ...C]
      else continue
      L = L.filter((x) => x !== l)
      ok = true
      break
    }
  }
  let s = 0
  return C.map((p, i) => {
    if (i) s += d(p, C[i - 1])
    return [...p, s]
  })
}

import * as THREE from 'three'
import { SERVICIO } from '../iconos'
import { dentro } from './trazado'

/** Lo que la página pone encima de la ciudad: [izquierda, derecha, arriba, abajo]. */
export function tapasDe(marco, caja) {
  const o = caja.getBoundingClientRect()
  return [...marco.querySelectorAll('.cp-ciudad__cristal, .cp-ciudad__mando')].map((e) => {
    const r = e.getBoundingClientRect()
    return [r.left - o.left, r.right - o.left, r.top - o.top, r.bottom - o.top]
  })
}

/** Los nombres sobre la ciudad. Uno que caería detrás de un panel no se pinta. */
export function creaRotulos(m) {
  const { cam, alt, celda, est, caja } = m
  const capa = document.createElement('div')
  capa.className = 'cp-ciudad__rotulos'
  caja.append(capa)
  const marco = caja.closest('.cp-ciudad__marco') ?? caja
  const v = new THREE.Vector3()
  let marcas = []
  let tapas = []
  let medidas = -Infinity

  /**
   * @param {object} l nombre y, si lo tiene, `clase` (bus, tren, abierto, cerrado, zona), el
   *   `tono` de su línea, el `icono` de su servicio, los `colores` de lo que hoy le toca y el
   *   `id` que se dice al pulsarlo
   */
  function crea({ nombre, servicio, clase, tono, icono, colores, id }) {
    const e = document.createElement('span')
    const texto = document.createElement('b')
    texto.textContent = nombre
    if (servicio) e.dataset.encendido = ''
    if (clase) e.dataset.clase = clase
    if (tono) e.style.setProperty('--tono', tono)
    if (icono) {
      const { trazo, tono: suyo } = SERVICIO[icono]
      e.style.setProperty('--tono', suyo)
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      const p = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'))
      p.setAttribute('d', trazo)
      e.append(svg)
    }
    for (const c of colores ?? []) {
      const i = e.appendChild(document.createElement('i'))
      i.style.background = c
    }
    e.append(texto)
    if (id) {
      e.dataset.sitio = id
      e.addEventListener('click', () => m.alRotulo(id))
    }
    return e
  }
  function pon(lista) {
    const habia = new Map(marcas.map((q) => [q.k, q]))
    marcas = lista.map((l) => {
      // El que ya estaba se queda: con el reloj en marcha, la lista cambia a cada rato.
      const suyo = l.clave ?? [l.x, l.z]
      const k = [l.clase, l.id, l.nombre, suyo, l.servicio, l.colores].join()
      const antes = habia.get(k)
      habia.delete(k)
      const e = antes?.e ?? crea(l)
      if (!antes) capa.append(e)
      const y = l.y ?? alt(l.x, l.z) + 26
      return { k, e, donde: l.sigue ?? { x: l.x, z: l.z, y }, ancho: antes?.ancho ?? e.offsetWidth }
    })
    for (const { e } of habia.values()) e.remove()
    medidas = -Infinity
    m.pinta()
  }

  /** De cerca, un rótulo no se pinta si hay una casa por medio. */
  function tapado(x, y, z) {
    if (m.camara.dist() > 420) return false
    const c = cam.position
    const n = Math.min(400, (Math.hypot(x - c.x, y - c.y, z - c.z) / 2.5) | 0)
    for (let i = 1; i < n - 8; i++) {
      const t = i / n
      const X = c.x + (x - c.x) * t
      const Y = c.y + (y - c.y) * t
      const Z = c.z + (z - c.z) * t
      for (const e of celda.en(X, Z))
        if (Y < e.top && e.y <= est.y && dentro(X, Z, e.p)) return true
    }
    return false
  }

  function paso() {
    if (!marcas.length) return
    const w = caja.clientWidth
    const h = caja.clientHeight
    if (performance.now() - medidas > 300) {
      medidas = performance.now()
      tapas = tapasDe(marco, caja)
    }
    const usados = []
    for (const { e, donde, ancho } of marcas) {
      const { x, y, z } = donde
      v.set(x, y, z).project(cam)
      const a = ((v.x + 1) / 2) * w
      const b = ((1 - v.y) / 2) * h
      const media = ancho / 2
      const cabe =
        v.z < 1 &&
        a > media + 4 &&
        a < w - 4 - media &&
        b > 36 &&
        b < h &&
        !tapas.some(
          ([i, d, s, f]) => a + media > i - 6 && a - media < d + 6 && b > s - 4 && b - 34 < f + 8,
        ) &&
        !usados.some(
          ([p, q, r]) => Math.abs(p - a) < (r + ancho) / 2 + 6 && Math.abs(q - b) < 34,
        ) &&
        !tapado(x, y, z)
      e.style.visibility = cabe ? 'visible' : 'hidden'
      if (!cabe) continue
      usados.push([a, b, ancho])
      e.style.transform = `translate(${a}px,${b}px) translate(-50%,-100%)`
    }
  }
  return { pon, paso, destruye: () => capa.remove() }
}

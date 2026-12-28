import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/* Cuerpos sencillos de un solo color, para juntarlos en una malla. */

export const caj = (x, y, z, w, h, d, c, r = 0) => {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(0, h / 2, 0)
  if (r) g.rotateY(r)
  g.translate(x, y, z)
  return tinta(g, c)
}
export function tinta(g, c) {
  g = g.index ? g.toNonIndexed() : g
  g.deleteAttribute('uv')
  const k = new THREE.Color(c),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
export const gable = (x, y, z, w, h, d, c) => {
  const s = new THREE.Shape([
      new THREE.Vector2(-d / 2, 0),
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(0, h),
    ]),
    g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(Math.PI / 2)
  g.translate(x, y, z)
  return tinta(g, c)
}
export const cono = (x, y, z, r, h, n, c, giro = 0) => {
  const g = new THREE.ConeGeometry(r, h, n)
  g.rotateY(giro)
  g.translate(x, y + h / 2, z)
  return tinta(g, c)
}
export const cil = (x, y, z, r, h, n, c, r2 = r) => {
  const g = new THREE.CylinderGeometry(r2, r, h, n)
  g.translate(x, y + h / 2, z)
  return tinta(g, c)
}
export function arcos(L, H, n, esp, c, grueso) {
  const s = new THREE.Shape([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(L, 0),
      new THREE.Vector2(L, H),
      new THREE.Vector2(0, H),
    ]),
    p = L / n
  for (let i = 0; i < n; i++) {
    const a = i * p + grueso / 2,
      b = (i + 1) * p - grueso / 2,
      r = (b - a) / 2,
      y = Math.max(0.2, H - 1.3 - r),
      h = new THREE.Path()
    h.moveTo(a, -0.01)
    h.lineTo(a, y)
    h.absarc((a + b) / 2, y, r, Math.PI, 0, true)
    h.lineTo(b, -0.01)
    h.lineTo(a, -0.01)
    s.holes.push(h)
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: esp, bevelEnabled: false, curveSegments: 10 })
  g.translate(-L / 2, 0, -esp / 2)
  return tinta(g, c)
}

/** La copa de un árbol: una bola con bultos, más clara por arriba. */
export const bola = (x, y, z, r, ry, det, c1, c2) => {
  const g = new THREE.IcosahedronGeometry(1, det),
    p = g.attributes.position,
    n = p.count,
    col = new Float32Array(n * 3),
    a = new THREE.Color(c1),
    b = new THREE.Color(c2),
    q = new THREE.Color()
  for (let i = 0; i < n; i++) {
    let u = p.getX(i),
      v = p.getY(i),
      w = p.getZ(i)
    const k = 1 + 0.17 * Math.sin(u * 9.1 + v * 4.7 + x) * Math.sin(w * 8.3 + v * 6.1 + z)
    q.copy(a).lerp(b, Math.max(0, Math.min(1, v * 0.5 + 0.5)))
    col.set([q.r, q.g, q.b], i * 3)
    p.setXYZ(i, x + u * k * r, y + v * k * ry, z + w * k * r)
  }
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  const N = g.attributes.normal
  for (let i = 0; i < n; i++) {
    const u = p.getX(i) - x,
      v = ((p.getY(i) - y) * r) / ry,
      w = p.getZ(i) - z,
      l = Math.hypot(u, v, w) || 1
    N.setXYZ(
      i,
      N.getX(i) * 0.45 + (u / l) * 0.55,
      N.getY(i) * 0.45 + (v / l) * 0.55,
      N.getZ(i) * 0.45 + (w / l) * 0.55,
    )
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** Las hojas de una palmera. */
export const hoja = (n, r, y, c1, c2) => {
  const G = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283,
      g = new THREE.PlaneGeometry(r, 0.62, 4, 1).toNonIndexed()
    g.translate(r / 2, 0, 0)
    const p = g.attributes.position
    for (let k = 0; k < p.count; k++) {
      const u = p.getX(k) / r
      p.setY(k, 0.9 * Math.sin(u * 2.6) - u * u * 1.9)
      p.setZ(k, (g.attributes.uv.getY(k) - 0.5) * (1.15 - u * 0.8))
    }
    g.rotateY(a)
    g.translate(0, y, 0)
    g.computeVertexNormals()
    G.push(tinta(g, i % 2 ? c1 : c2))
  }
  return G
}

export const junta = mergeGeometries

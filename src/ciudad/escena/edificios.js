import * as THREE from 'three'
import { dentro } from './trazado'

const HITOS_P = [
  [
    [-598.8, -3667],
    [-587.7, -3662.1],
    [-556.7, -3648.5],
    [-565.3, -3626.5],
    [-597.6, -3637.6],
    [-608.6, -3643],
  ],
  [
    [-374.7, -3739.9],
    [-392.3, -3731.8],
    [-404.5, -3727.3],
    [-398.1, -3707.6],
    [-389.5, -3701.2],
    [-354.5, -3709],
  ],
  [
    [-777, -3313.6],
    [-765.2, -3313.7],
    [-765.1, -3305.1],
    [-776.9, -3305.1],
  ],
]
const HF = HITOS_P.map((p) => p.flat())
const azar = (id, k) =>
  (((Math.imul(id + 1, 2654435761) ^ Math.imul(k + 7, 1597334677)) >>> 8) % 1000) / 1000
const lin = (h) => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}
const COL = {
  casas: [
    '#efe3cc',
    '#e8d2a8',
    '#dcb67c',
    '#cd9660',
    '#f1ece0',
    '#dcc0a4',
    '#c08a5c',
    '#d6a48c',
    '#ead9ba',
    '#cfa888',
    '#b97f58',
    '#cb9080',
    '#c9a765',
    '#e3dccb',
    '#d9c39c',
  ],
  tejas: ['#a5603f', '#96543a', '#b3724e', '#874a36', '#a46a4a', '#b8825c', '#8f5c44', '#9c6446'],
  azotea: ['#b39a80', '#a06b53', '#b5a994', '#c8bda8', '#a39a8c'],
  bloque: ['#d9bb8a', '#bb8258', '#e2d3b8', '#a56a54', '#cbb996', '#ab7d64', '#d3b27e', '#c2beb2'],
  techo: ['#a5603f', '#8f7650', '#94a3aa', '#b9b2a4', '#c4bcaa', '#a39a8c'],
  pared: ['#e2d5c0', '#bfae88', '#c5cccd', '#d9bd80', '#ddd6c6', '#cbc3b4'],
}
for (const k in COL) COL[k] = COL[k].map(lin)
/** Los que no tienen año en el Catastro. */
const SIN_ANIO = lin('#a99bc4')

/**
 * Los edificios: la planta, la altura y el uso salen del Catastro; el tejado, las
 * ventanas y la azotea son ilustración. Van todos en una malla, por orden de año.
 */
export function creaEdificios(m) {
  const { edif, alt, CENTRO, movil, esc, U } = m
  const fin = new Array(21).fill(0)
  let cap = 2600000,
    P = new Float32Array(cap * 3),
    N = new Int8Array(cap * 3),
    W = new Float32Array(cap * 3),
    k = 0,
    ex
  const vtx = (p, n, u, v, t) => {
    const j = k * 3
    P[j] = p[0]
    P[j + 1] = p[1]
    P[j + 2] = p[2]
    N[j] = n[0] * 127
    N[j + 1] = n[1] * 127
    N[j + 2] = n[2] * 127
    W[j] = u
    W[j + 1] = v
    W[j + 2] = t
    k++
  }
  const norm = ([p, q, r]) => {
    const a = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      b = [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
      n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      l = Math.hypot(...n) || 1
    return n.map((x) => x / l)
  }
  const cara = (V, h, t) => {
    let n = norm(V.map((x) => x[0]))
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) {
      V = [V[0], V[2], V[1]]
      n = n.map((x) => -x)
    }
    for (const [p, u, v] of V) vtx(p, n, u, v, t)
  }
  const quad = (a, b, c, d, h, t) => {
    cara([a, b, c], h, t)
    cara([a, c, d], h, t)
  }
  const UP = [0, 1, 0]
  /* caja orientada: centro x,z; ejes u (dir) */
  const caja = (x, y, z, sx, sy, sz, r, col, tapa) => {
    const a = k,
      C = Math.cos(r),
      S = Math.sin(r),
      e = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => [x + (a * sx * C - b * sz * S) / 2, z + (a * sx * S + b * sz * C) / 2])
    e.forEach((p, i) => {
      const q = e[(i + 1) % 4],
        h = [(p[0] + q[0]) / 2 - x, 0, (p[1] + q[1]) / 2 - z]
      quad(
        [[p[0], y, p[1]], 0, 0],
        [[q[0], y, q[1]], 0, 0],
        [[q[0], y + sy, q[1]], 0, 0],
        [[p[0], y + sy, p[1]], 0, 0],
        h,
        10,
      )
    })
    if (tapa) ex.push([a, k, lin(col)])
    const b = k
    if (col === '#1d3b63')
      quad(...e.map((p, i) => [[p[0], y + sy, p[1]], i % 3 ? sx : 0, i > 1 ? sz : 0]), UP, 8)
    else quad(...e.map((p) => [[p[0], y + sy, p[1]], 0, 0]), UP, 10)
    ex.push(tapa ? [b, k, lin(tapa)] : [a, k, lin(col)])
  }
  const A = (p, y) => [p[0], y, p[1]]
  for (const e of edif) {
    let c = []
    let cx = 0,
      cz = 0
    for (let i = 0; i < e.p.length; i += 2) {
      c.push([e.p[i], e.p[i + 1]])
      cx += e.p[i]
      cz += e.p[i + 1]
    }
    cx /= c.length
    cz /= c.length
    e.a = k
    e.cx = cx
    e.cz = cz
    e.x = ex = []
    e.m = k
    if (HF.some((h) => dentro(cx, cz, h))) {
      e.b = k
    } else {
      let ar = 0,
        lo = 1e9,
        md = 0
      c.forEach((p, i) => {
        const q = c[(i + 1) % c.length],
          h = alt(...p)
        ar += p[0] * q[1] - q[0] * p[1]
        lo = Math.min(lo, h)
        md += h / c.length
      })
      const s = ar > 0 ? 1 : -1
      ar = Math.abs(ar) / 2
      const R = (i) => azar(e.id, i),
        L = c.map((p, i) => {
          const q = c[(i + 1) % c.length]
          return Math.hypot(q[0] - p[0], q[1] - p[1])
        }),
        cuad = c.length === 4,
        cerca = Math.hypot(cx - CENTRO.x, cz - CENTRO.z) < (movil ? 700 : 1900)
      const casa = e.u === 0 || e.u === 1 || e.u === 5 || (e.u === 2 && ar < 380),
        nave = e.u === 2 && !casa,
        bloque = casa && (e.f > 3 || ar > 380),
        tw = nave ? 2 : e.u === 3 ? 3 : e.u === 4 ? 4 : bloque ? 0 : 1
      e.casa = casa && e.u !== 1
      const teja = casa && !bloque && cuad && (e.det ? R(1) < 0.92 : R(1) < 0.8),
        HP = nave ? Math.max(2, e.f) * 3.4 : e.f * 3.05 + 0.5,
        y1 = md + HP + 1,
        y0 = lo - 2,
        pre = teja || (nave && cuad) ? 0 : 0.95,
        yt = y1 + pre
      const pared = (p, q, yb, ya, n, l, o, front) => {
        const nu = Math.max(1, Math.round(l / (nave ? 7 : bloque ? 3 : 3.5))) * (l < 1.8 ? 0 : 1),
          v = (y) => (y - md - 1) / (nave ? 3.4 : 3.05)
        quad(
          [A(p, yb), o, v(yb)],
          [A(q, yb), o + nu, v(yb)],
          [A(q, ya), o + nu, v(ya)],
          [A(p, ya), o, v(ya)],
          n,
          nu ? tw + (front ? 0.25 : 0) : 10,
        )
      }
      const nor = c.map((p, i) => {
        const q = c[(i + 1) % c.length],
          l = L[i] || 1
        return [((q[1] - p[1]) / l) * s, 0, (-(q[0] - p[0]) / l) * s]
      })
      c.forEach((p, i) => {
        const q = c[(i + 1) % c.length],
          l = L[i]
        if (l < 0.05) return
        pared(p, q, y0, yt, nor[i], l, Math.floor(R(i + 20) * 50), !cuad || i === 0 || e.u > 1)
        if (pre) {
          const n = nor[i],
            a = [p[0] - n[0] * 0.35, p[1] - n[2] * 0.35],
            b = [q[0] - n[0] * 0.35, q[1] - n[2] * 0.35]
          quad(
            [A(a, y1), 0, 0],
            [A(b, y1), 0, 0],
            [A(b, yt), 0, 0],
            [A(a, yt), 0, 0],
            [-n[0], 0, -n[2]],
            10,
          )
          const m0 = k
          quad([A(p, yt), 0, 0], [A(q, yt), 0, 0], [A(b, yt), 0, 0], [A(a, yt), 0, 0], UP, 10)
          ex.push([m0, k, lin(e.u === 4 ? '#ded6c4' : '#cfc4b0')])
          if (cerca && l > 1.5) {
            const m1 = k,
              o = 0.32,
              h0 = yt - 0.42,
              A2 = [p[0] + n[0] * o, p[1] + n[2] * o],
              B2 = [q[0] + n[0] * o, q[1] + n[2] * o]
            quad(
              [A(A2, h0), 0, 0],
              [A(B2, h0), 0, 0],
              [A(B2, h0 + 0.22), 0, 0],
              [A(A2, h0 + 0.22), 0, 0],
              n,
              10,
            )
            quad(
              [A(p, h0 + 0.22), 0, 0],
              [A(q, h0 + 0.22), 0, 0],
              [A(B2, h0 + 0.22), 0, 0],
              [A(A2, h0 + 0.22), 0, 0],
              UP,
              10,
            )
            ex.push([m1, k, lin('#d6cab4')])
          }
        }
      })
      e.m = k
      const ang = cuad ? Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]) : 0,
        d0 = cuad ? [(c[1][0] - c[0][0]) / L[0], (c[1][1] - c[0][1]) / L[0]] : [1, 0],
        e0 = cuad ? [(c[2][0] - c[1][0]) / L[1], (c[2][1] - c[1][1]) / L[1]] : [0, 1]
      const P2 = (u, v) => [c[0][0] + d0[0] * u + e0[0] * v, c[0][1] + d0[1] * u + e0[1] * v]
      if (teja) {
        const la = L[0],
          an = L[1],
          v = 0.55,
          hip = e.det && Math.min(la, an) > 5,
          gira = hip && an > la * 1.15
        const Q = gira ? (u, w) => P2(w, u) : P2,
          LA = gira ? an : la,
          AN = gira ? la : an,
          h = Math.min(3.4, AN * 0.27),
          ye = y1 - (v * h) / (AN / 2),
          r = hip ? Math.min(LA / 2 - 0.3, AN / 2) : 0
        const a = Q(-v, -v),
          b = Q(LA + v, -v),
          d = Q(LA + v, AN + v),
          f = Q(-v, AN + v),
          m1 = Q(LA + (hip ? -r : v), AN / 2),
          m2 = Q(hip ? r : -v, AN / 2),
          yr = y1 + h
        quad(
          [A(a, ye), 0, 0],
          [A(b, ye), LA, 0],
          [A(m1, yr), LA - r, AN / 2],
          [A(m2, yr), r, AN / 2],
          UP,
          5,
        )
        quad(
          [A(d, ye), 0, 0],
          [A(f, ye), LA, 0],
          [A(m2, yr), LA - r, AN / 2],
          [A(m1, yr), r, AN / 2],
          UP,
          5,
        )
        if (hip) {
          cara(
            [
              [A(b, ye), 0, 0],
              [A(d, ye), AN, 0],
              [A(m1, yr), AN / 2, AN / 2],
            ],
            UP,
            5,
          )
          cara(
            [
              [A(f, ye), 0, 0],
              [A(a, ye), AN, 0],
              [A(m2, yr), AN / 2, AN / 2],
            ],
            UP,
            5,
          )
        } else {
          const g = k
          cara(
            [
              [A(Q(LA, 0), y1), 0, 0],
              [A(Q(LA, AN), y1), 0, 0],
              [A(Q(LA, AN / 2), yr), 0, 0],
            ],
            [d0[0], 0, d0[1]],
            10,
          )
          cara(
            [
              [A(Q(0, AN), y1), 0, 0],
              [A(Q(0, 0), y1), 0, 0],
              [A(Q(0, AN / 2), yr), 0, 0],
            ],
            [-d0[0], 0, -d0[1]],
            10,
          )
          e.g = [g, k]
        }
        /* canto del alero */ const al = k
        for (const [p, q] of [
          [a, b],
          [d, f],
          ...(hip
            ? [
                [b, d],
                [f, a],
              ]
            : []),
        ])
          quad(
            [A(p, ye - 0.28), 0, 0],
            [A(q, ye - 0.28), 0, 0],
            [A(q, ye), 0, 0],
            [A(p, ye), 0, 0],
            [(p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - cz],
            10,
          )
        ex.push([al, k, lin('#8d4a2f')])
        if (cerca && R(9) < 0.55) {
          const p = Q(LA * (0.25 + R(10) * 0.5), AN * 0.3)
          caja(p[0], y1, p[1], 0.9, h * 0.62 + 1.1, 0.8, ang, '#e4d8c4', '#8b4a33')
        }
        if (cerca && R(12) < 0.22) {
          const w = Math.min(4, LA * 0.5),
            sl = h / (AN / 2),
            z0 = AN * 0.12,
            z1 = AN * 0.36,
            m0 = k
          quad(
            ...[
              [LA / 2 - w / 2, z0],
              [LA / 2 + w / 2, z0],
              [LA / 2 + w / 2, z1],
              [LA / 2 - w / 2, z1],
            ].map(([u, q]) => [A(Q(u, q), y1 + q * sl + 0.14), u, q]),
            UP,
            8,
          )
          ex.push([m0, k, lin('#1d3b63')])
        }
      } else if (nave && cuad) {
        let Q = P2,
          LA = L[0],
          AN = L[1]
        if (AN > LA) {
          Q = (u, w) => P2(w, u)
          ;[LA, AN] = [AN, LA]
        }
        const n = Math.max(1, Math.round(AN / 24)),
          w = AN / n,
          h = Math.min(3.6, w * 0.15)
        for (let i = 0; i < n; i++) {
          const u0 = i * w,
            um = u0 + w / 2,
            u1 = u0 + w
          quad(
            [A(Q(0, u0), y1), 0, 0],
            [A(Q(LA, u0), y1), LA, 0],
            [A(Q(LA, um), y1 + h), LA, w / 2],
            [A(Q(0, um), y1 + h), 0, w / 2],
            UP,
            7,
          )
          quad(
            [A(Q(0, u1), y1), 0, 0],
            [A(Q(LA, u1), y1), LA, 0],
            [A(Q(LA, um), y1 + h), LA, w / 2],
            [A(Q(0, um), y1 + h), 0, w / 2],
            UP,
            7,
          )
          const g = k
          for (const [q] of [[LA], [0]]) {
            const a = A(Q(q, u0), y1),
              b = A(Q(q, u1), y1)
            cara(
              [
                [a, 0, 0],
                [b, 0, 0],
                [A(Q(q, um), y1 + h), 0, 0],
              ],
              [(a[0] + b[0]) / 2 - cx, 0, (a[2] + b[2]) / 2 - cz],
              10,
            )
          }
          ex.push([g, k, lin('#c9d0d3')])
        }
      } else {
        const t = THREE.ShapeUtils.triangulateShape(
          c.map((p) => new THREE.Vector2(...p)),
          [],
        )
        for (const f of t)
          cara(
            f.map((i) => [A(c[i], y1), c[i][0], c[i][1]]),
            UP,
            nave || (!casa && ar > 1500) ? 7 : 6,
          )
        e.plano = true
        if (!cerca && ar > 900) {
          let i0 = 1e9,
            i1 = -1e9,
            j0 = 1e9,
            j1 = -1e9
          for (const p of c) {
            i0 = Math.min(i0, p[0])
            i1 = Math.max(i1, p[0])
            j0 = Math.min(j0, p[1])
            j1 = Math.max(j1, p[1])
          }
          for (let q = 0; q < Math.min(24, ar / 260); q++) {
            const x = i0 + (i1 - i0) * R(60 + q),
              z = j0 + (j1 - j0) * R(90 + q)
            if (dentro(x, z, e.p))
              caja(x, y1, z, 3 + R(120 + q) * 3, 1.3, 2.4, ang, '#c3c9cc', '#7f878c')
          }
        }
        if (cerca && ar > 45) {
          const pon = (i, sx, sy, sz, co, ta) => {
            for (let q = 0; q < 6; q++) {
              const p = cuad
                ? P2(
                    L[0] * (0.18 + R(30 + i * 7 + q) * 0.64),
                    L[1] * (0.18 + R(31 + i * 9 + q) * 0.64),
                  )
                : [
                    cx + (R(30 + i * 7 + q) - 0.5) * Math.sqrt(ar) * 0.7,
                    cz + (R(31 + i * 9 + q) - 0.5) * Math.sqrt(ar) * 0.7,
                  ]
              if (dentro(p[0], p[1], e.p)) return caja(p[0], y1, p[1], sx, sy, sz, ang, co, ta)
            }
          }
          pon(0, 3.2, 2.5, 2.8, '#efe6d4', '#a5684e')
          if (R(15) < 0.5)
            for (let q = 0; q < 3; q++)
              pon(9 + q, 0.7 + R(16 + q) * 0.9, 0.42, 0.55, '#a4603e', '#6c7f45')
          if (R(18) < 0.35) {
            pon(13, 3.2, 0.06, 0.06, '#d8d8d8', '#d8d8d8')
            pon(14, 2.2, 1.1, 0.05, ['#e9e4d8', '#7fa6c4', '#c9685a'][(R(19) * 3) | 0], '#e9e4d8')
          }
          if (R(21) < 0.4) pon(15, 0.07, 2.8, 0.07, '#7d8286', '#7d8286')
          if (R(22) < 0.22) pon(16, 3.4, 2.2, 3, '#8b6a48', '#a07a52')
          if (R(13) < 0.6) pon(1, 1.7, 1, 1.2, '#c9ced0', '#8f9699')
          if (R(14) < 0.5) pon(2, 1.5, 1.7, 1.5, '#dfe6e8', '#6f93a8')
          if (ar > 150) {
            pon(3, 2.2, 1.1, 1.5, '#b9bfc2', '#868d91')
            pon(4, 5.4, 0.55, 3, '#1d3b63', '#24508a')
          }
          if (ar > 500) {
            pon(5, 4, 1.6, 2.6, '#c7ccce', '#8f9699')
            pon(6, 7, 0.55, 3.2, '#1d3b63', '#24508a')
            pon(7, 3, 1.2, 2, '#b9bfc2', '#868d91')
          }
        }
      }
      /* balcones y toldos, sólo en fachada a la calle */
      if (cerca && cuad && casa && e.f >= 2 && L[0] > 4.5 && !e.det)
        for (let f = 1; f < e.f; f++)
          if (bloque ? R(38) < 0.8 : R(40 + f) < 0.62) {
            const w = bloque ? L[0] * 0.8 : Math.min(3.4, L[0] * 0.55),
              p = P2(L[0] / 2, -0.5)
            caja(p[0], md + 1 + f * 3.05, p[1], w, 0.16, 1, ang, '#cfc5b2')
            const y = md + 1.16 + f * 3.05,
              b1 = P2(L[0] / 2 - w / 2, -1),
              b2 = P2(L[0] / 2 + w / 2, -1),
              b0 = P2(L[0] / 2 - w / 2, 0),
              b3 = P2(L[0] / 2 + w / 2, 0),
              m0 = k,
              n = [-e0[0], 0, -e0[1]],
              T = 11
            quad(
              [A(b1, y), 0, 0],
              [A(b2, y), w, 0],
              [A(b2, y + 0.95), w, 1],
              [A(b1, y + 0.95), 0, 1],
              n,
              T,
            )
            quad(
              [A(b0, y), 0, 0],
              [A(b1, y), 1, 0],
              [A(b1, y + 0.95), 1, 1],
              [A(b0, y + 0.95), 0, 1],
              [-d0[0], 0, -d0[1]],
              T,
            )
            quad(
              [A(b2, y), 0, 0],
              [A(b3, y), 1, 0],
              [A(b3, y + 0.95), 1, 1],
              [A(b2, y + 0.95), 0, 1],
              [d0[0], 0, d0[1]],
              T,
            )
            ex.push([m0, k, lin(bloque ? '#6b6258' : '#2c2d30')])
            if (R(60 + f) < 0.4) {
              const g = P2(L[0] / 2 + (R(70 + f) - 0.5) * w * 0.7, -0.72)
              caja(g[0], y, g[1], 0.9, 0.55, 0.35, ang, '#56743a', '#7a9a48')
            }
          }
      if (cerca && cuad && (e.u === 3 || (casa && !e.det && R(50) < 0.1)) && L[0] > 4) {
        const w = L[0] * 0.8,
          y = md + 3.9,
          a = P2(L[0] / 2 - w / 2, 0),
          b = P2(L[0] / 2 + w / 2, 0),
          a2 = P2(L[0] / 2 - w / 2, -1.7),
          b2 = P2(L[0] / 2 + w / 2, -1.7),
          m0 = k
        quad(
          [A(a, y), 0, 0],
          [A(b, y), w, 0],
          [A(b2, y - 0.9), w, 1],
          [A(a2, y - 0.9), 0, 1],
          UP,
          9,
        )
        ex.push([m0, k, lin(['#c8372d', '#1f7a5a', '#2a5fa8', '#d98a1c'][(R(51) * 4) | 0])])
      }
      e.top = y1
      e.b = k
    }
    for (let y = e.y; y < 21; y++) fin[y] = k
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P.slice(0, k * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N.slice(0, k * 3), 3, true))
  g.setAttribute('w', new THREE.BufferAttribute(W.slice(0, k * 3), 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(k * 3), 3, true))
  P = N = W = null
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.noche = U.noche
    s.uniforms.tn = U.tn
    s.vertexShader = s.vertexShader
      .replace('#include <common>', 'varying vec3 vQ;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position;')
    s.uniforms.nue = U.nue
    s.uniforms.cieloC = U.cieloC
    s.uniforms.solDir = U.solDir
    s.uniforms.alza = U.alza
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 w; varying vec3 vW; varying float vN; uniform float nue, alza;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvW = w; vN = step(nue, float(gl_VertexID)) * (1. - alza); transformed.y -= 34. * vN * vN;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vW; varying vec3 vQ; varying float vN; uniform float noche; uniform vec3 cieloC, solDir; float gV=0.;
float hz(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
uniform sampler2D tn; float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(tn,(i+f+.5)/256.).r;}
float caj(vec2 c,vec2 a,vec2 b,vec2 f){vec2 l=smoothstep(a-f,a+f,c)*(1.-smoothstep(b-f,b+f,c));return l.x*l.y;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.62,.08),min(1.,vN*1.4)); totalEmissiveRadiance+=vec3(.5,.26,.02)*vN;
{ float t=floor(vW.z+.1), fr=step(.2,vW.z-t); vec2 f=max(fwidth(vW.xy),vec2(1e-4)); vec2 c=fract(vW.xy), id=floor(vW.xy); float mf=max(f.x,f.y), lej=1.-smoothstep(.3,.9,mf), cer=1.-smoothstep(.02,.1,mf); f*=.7;
 if(t<4.5){ float h=hz(id+t*7.), v=0., p=0., m=0., pv=0.; bool bajo=id.y<.5&&id.y>-.5, alto=id.y>.5, win=false; vec2 cc=floor(vColor.rg*255.+.5); float e1=hz(cc), e2=hz(cc+17.), e3=hz(cc+41.), an=mix(-.05,.07,e1), bajoV=e2<.4?.04:.24; vec2 A=vec2(0.),B=vec2(0.); vec3 per=e1<.25?vec3(.05,.13,.1):e1<.5?vec3(.17,.08,.04):e1<.72?vec3(.07,.11,.19):vec3(.42,.39,.34);
  if(t<.5){ if(bajo) p=fr*caj(c,vec2(.1,.0),vec2(.9,.78),f); else if(alto){ win=true; A=vec2(.24-an,bajoV); B=vec2(.76+an,.8); if(h>.7) pv=1.; } }
  else if(t<1.5){ if(bajo&&fr>.5) p=h<.4?caj(c,vec2(.16,.0),vec2(.84,.76),f):caj(c,vec2(.34,.0),vec2(.64,.74),f); else if(id.y>=0.){ win=true; A=vec2(.34-an,bajoV); B=vec2(.66+an,.78); if(e2>.35) pv=2.; } }
  else if(t<2.5){ if(!bajo){ win=true; A=vec2(.06,.5); B=vec2(.94,.8); } if(bajo&&h>.6)p=caj(c,vec2(.18,.0),vec2(.82,.95),f); diffuseColor.rgb*=1.-.12*lej*smoothstep(.35,.5,abs(fract(vW.x*9.)-.5)); }
  else if(t<3.5){ if(id.y>=0.){ win=true; A=bajo?vec2(.05,.08):vec2(.08,.22); B=bajo?vec2(.95,.82):vec2(.92,.84); } }
  else if(id.y>=0.){ win=true; A=vec2(.16,.22); B=vec2(.84,.82); }
  if(t<1.5&&h>.88&&!bajo) win=false;
  vec3 base=diffuseColor.rgb; base*=.9+.2*nz(vW.xy*vec2(1.1,.7)+e1*40.)*lej; { float gr=nz(vW.xy*vec2(5.,4.)+e1*9.)*.5+nz(vW.xy*17.)*.5, hu=smoothstep(.5,.85,nz(vW.xy*vec2(.35,.5)+e3*70.)); base*=1.+cer*(gr-.5)*.22; base=mix(base,base*vec3(.74,.70,.64),hu*.55*lej); base*=1.-.3*cer*smoothstep(.55,.0,vW.y); } base*=1.-.24*cer*smoothstep(.45,.9,nz(vec2(vW.x*7.,vW.y*.35)+e2*30.)); if(t<1.5&&bajo) base*=e2<.5?vec3(.7,.63,.56):vec3(.88,.84,.8); if(t<1.5&&alto) base=mix(base,vec3(.74,.68,.58),lej*.65*smoothstep(.93,.95,c.y)*step(.4,e1)); if(t<1.5&&e3>.6&&c.x<.09&&fract(vW.x/7.)<.14) base*=.93;
  if(win){ v=caj(c,A,B,f); m=caj(c,A-vec2(.055,.05),B+vec2(.055,.06),f)-v; float al=caj(c,vec2(A.x-.09,A.y-.075),vec2(B.x+.09,A.y-.01),f), so=caj(c,vec2(A.x-.05,A.y-.17),vec2(B.x+.11,A.y-.075),f*2.5); base*=1.-.32*so*lej; base=mix(base,vec3(.76,.71,.63),max(m,al)*lej*.8);
   if(pv>1.5){ float hh=max(caj(c,vec2(A.x-.17,A.y),vec2(A.x-.02,B.y),f),caj(c,vec2(B.x+.02,A.y),vec2(B.x+.17,B.y),f)); base=mix(base,per*(.8+.35*cer*step(.45,fract(c.y*22.))),hh*lej*.92); }
   vec2 q=(c-A)/(B-A); vec3 cr=mix(vec3(.018,.026,.032),vec3(.10,.13,.14),q.y*q.y)*(.6+.8*h); float cor=step(.45,hz(id+31.))*(1.-smoothstep(.16,.3,min(q.x,1.-q.x))); cr=mix(cr,vec3(.42,.38,.32),cor*.6*(1.-noche*.6)); float marco=max(step(abs(q.x-.5),.028),step(abs(q.y-.62),.02))*cer; cr=mix(cr,vec3(.6,.57,.52),marco); cr*=1.-.62*(1.-smoothstep(0.,.2,1.-q.y))*(.3+.7*cer); cr*=1.-.45*cer*(1.-smoothstep(0.,.13,1.-q.x)); if(pv==1.) cr=mix(cr,per*(.75+.4*step(.5,fract(q.y*13.))),step(.5,q.y)); base=mix(base,cr*(1.-.7*noche),v*lej); gV=v*lej*(1.-cor*.6)*(1.-marco); }
  base=mix(base,(h<.45?vec3(.085,.045,.025):vec3(.11,.105,.1))*(.8+.4*step(.12,fract(c.x*6.))*cer)*(1.-.5*smoothstep(.55,.78,c.y)),p*lej*.94); base*=mix(.8,1.,lej);
  float luz=step(t>2.5&&t<3.5?.55:.5,hz(id*1.7+3.)); vec3 cl=mix(vec3(1.,.36,.06),vec3(1.,.55,.18),hz(id+9.)); totalEmissiveRadiance+=noche*(v*lej*luz*cl*1.05+(1.-lej)*vec3(.11,.055,.018));
  diffuseColor.rgb=base*mix(.62,1.,smoothstep(-.3,.9,vW.y)); }
 else if(t<5.5){ float a=1.-smoothstep(.3,.9,f.x/.7), b2=1.-smoothstep(.25,.8,f.y/.7*2.2), ta=nz(vW.xy*.6+vColor.r*50.); diffuseColor.rgb*=.8+.34*ta; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.27,.19),smoothstep(.62,.9,nz(vW.xy*vec2(.9,.35)+7.))*.35); diffuseColor.rgb*=1.-.42*a*pow(.5+.5*cos(vW.x*20.9),2.); diffuseColor.rgb*=1.-.34*b2*(1.-smoothstep(0.,.35,fract(vW.y*2.2))); diffuseColor.rgb*=.86+.28*hz(floor(vW.xy*vec2(3.33,2.2)))*b2*a+.14*(1.-a*b2); }
 else if(t<6.5){ diffuseColor.rgb*=.78+.4*nz(vW.xy*.35)*.6+.4*nz(vW.xy*1.7)*.4; vec2 q=fract(vW.xy*2.); diffuseColor.rgb*=1.-.14*cer*(1.-step(.06,q.x)*step(.06,q.y)); }
 else if(t<7.5){ float a=1.-smoothstep(.4,1.2,f.x/.7); diffuseColor.rgb*=.84+.28*nz(vW.xy*vec2(.12,.05)); diffuseColor.rgb*=1.-.24*a*step(.5,fract(vW.x*.8)); float k=step(.84,fract(vW.x/10.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.62,.64),k*.55); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.19,.11),smoothstep(.7,.95,nz(vW.xy*vec2(.5,.09)))*.3); }
 else if(t<8.5){ vec2 q=fract(vW.xy*vec2(1.,1.)); diffuseColor.rgb+=vec3(.2)*(1.-step(.05,q.x)*step(.05,q.y)); gV=.7; }
 else if(t<9.5){ diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.83,.76),step(.5,fract(vW.x*1.1))); }
 else if(t<10.5){ vec2 q=vec2(vQ.x+vQ.z*.8,vQ.y); float d=1.-smoothstep(.02,.12,mf+fwidth(q.x)); diffuseColor.rgb*=.86+.24*nz(q*.8)+.10*d*(nz(q*6.)-.5); diffuseColor.rgb*=1.-.22*smoothstep(.55,.9,nz(q*vec2(2.6,.3)+5.)); }
 else if(t>10.5&&t<11.5){ if(mf<.06&&vW.y>.1&&vW.y<.9&&fract(vW.x*6.)>.24) discard; diffuseColor.rgb*=.8; }
 else if(t>11.5){ diffuseColor.rgb*=.6+.8*nz(vW.xy*3.); } }`,
      )
  }
  {
    const antes = mat.onBeforeCompile
    mat.onBeforeCompile = (s) => {
      antes(s)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{ vec3 V=normalize(vViewPosition); float fr=.1+.75*pow(1.-abs(dot(normal,V)),3.); totalEmissiveRadiance+=gV*(cieloC*fr*mix(.33,.05,noche)); }`,
      )
    }
  }
  const malla = new THREE.Mesh(g, mat)
  malla.castShadow = malla.receiveShadow = true
  esc.add(malla)

  function pinta({ servicio, elegido }) {
    const lu = lin('#e87a08'),
      lu2 = lin('#f2a040'),
      // El tocado, de otro color: en naranja parecería un sitio del servicio elegido.
      tocado = lin('#2f8fb5'),
      tocado2 = lin('#6cc3e0'),
      C = malla.geometry.attributes.color.array,
      gr = servicio !== null
    const g3 = (c) => {
      const q = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * 0.55 + 0.12
      return [q * 0.95, q, q * 1.05]
    }
    const pon = (a, b, c, f) => {
      const r = Math.min(255, c[0] * f * 255),
        g = Math.min(255, c[1] * f * 255),
        z = Math.min(255, c[2] * f * 255)
      for (let i = a * 3; i < b * 3; i += 3) {
        C[i] = r
        C[i + 1] = g
        C[i + 2] = z
      }
    }
    for (const e of edif) {
      if (e.a === e.b) continue
      const R = (i) => azar(e.id, i),
        v = 0.84 + R(3) * 0.3,
        on = (gr && e.s === servicio) || e.id === elegido,
        de = (a, i) => a[(R(i) * a.length) | 0]
      let te =
          e.u === 2 && !e.casa
            ? lin(
                ['#8f9ea5', '#a8aeae', '#83948b', '#9c7b69', '#76869a', '#b4ae9f'][(R(77) * 6) | 0],
              )
            : null,
        w = e.casa ? (e.f > 3 ? de(COL.bloque, 5) : de(COL.casas, 5)) : COL.pared[e.u],
        t =
          e.casa || e.u === 1
            ? e.plano
              ? de(COL.azotea, 6)
              : de(COL.tejas, 6)
            : te || COL.techo[e.u]
      if (e.sf) w = t = SIN_ANIO
      if (on) {
        const suyo = e.id === elegido
        pon(e.a, e.m, suyo ? tocado2 : lu2, 1)
        pon(e.m, e.b, suyo ? tocado : lu, 1)
      } else {
        if (gr) {
          w = g3(w)
          t = g3(t)
        }
        pon(e.a, e.m, w, 0.94 + R(4) * 0.08)
        pon(e.m, e.b, t, v)
        if (e.g) pon(e.g[0], e.g[1], w, 1)
      }
      for (const [a, b, c] of e.x) pon(a, b, on ? lu2 : gr ? g3(c) : c, 1)
    }
    malla.geometry.attributes.color.needsUpdate = true
  }

  return { malla, fin, pinta }
}

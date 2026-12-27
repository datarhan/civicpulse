import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { arcos, caj, cil, cono, gable, tinta } from './piezas'
import { dentro } from './trazado'

/**
 * Los lugares que se reconocen de lejos. El sitio y la planta salen de OpenStreetMap;
 * el detalle es una versión artística.
 */
export function creaHitos(m) {
  const { alt, TAB, vias, edif, esc, conGris } = m
  const HL = []
  function piedra(mat) {
    const antes = mat.onBeforeCompile
    mat.onBeforeCompile = (s) => {
      antes(s)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vH; float hp(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float np(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hp(i),hp(i+vec2(1,0)),f.x),mix(hp(i+vec2(0,1)),hp(i+vec2(1,1)),f.x),f.y);}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{ vec2 u=vec2(vH.x+vH.z,vH.y); float fila=floor(u.y*1.5); vec2 b=vec2(u.x*.75+mod(fila,2.)*.5,u.y*1.5), q=fract(b); float d=1.-smoothstep(.1,.5,max(fwidth(b.x),fwidth(b.y))); diffuseColor.rgb*=.82+.3*np(u*.45)+d*.16*(hp(floor(b))-.5); diffuseColor.rgb*=1.-.22*d*(1.-step(.05,q.x)*step(.08,q.y)); }`,
        )
    }
    return mat
  }
  function hito(n, x, z, ang, y, G, o = {}) {
    const h = new THREE.Mesh(
      mergeGeometries(G),
      piedra(
        conGris(
          new THREE.MeshLambertMaterial({
            vertexColors: true,
            side: THREE.DoubleSide,
            transparent: !!o.t,
            opacity: o.t ? 0.28 : 1,
          }),
        ),
      ),
    )
    h.position.set(x, y, z)
    h.rotation.y = ang
    h.castShadow = !o.t
    h.receiveShadow = true
    h.userData = { n, alto: o.alto || 14, ...o }
    esc.add(h)
    HL.push(h)
  }
  {
    /* iglesia: neoclásica, dos torres */
    const x = -582,
      z = -3646.5,
      a = -Math.atan2(17, 41),
      y = alt(x, z) - 0.5,
      P = '#efe0c2',
      Q = '#d8c096',
      T = '#9a5a3e',
      G = [
        caj(3, 0, 0, 40, 12.5, 15, P),
        gable(3, 12.5, 0, 40.6, 4.4, 16, T),
        caj(5, 0, 0, 34, 7, 22, P),
        caj(5, 7, 0, 34.4, 0.5, 22.4, Q),
        caj(-17.5, 0, 0, 2.4, 17, 13, P),
        gable(-17.5, 17, 0, 2.4, 3.2, 13, Q),
        caj(-18.9, 0, 0, 0.5, 5.4, 3, '#5a3a24'),
        caj(-18.85, 8.5, 0, 0.4, 3.2, 2.2, '#4d6674'),
        caj(-18.9, 0, -4.8, 0.7, 13, 1, Q),
        caj(-18.9, 0, 4.8, 0.7, 13, 1, Q),
        caj(-17.6, 13, 0, 3, 0.7, 14, Q),
      ]
    for (const [s, h] of [
      [-1, 24],
      [1, 21],
    ]) {
      const w = s * 9.4
      G.push(
        caj(-16.5, 0, w, 6, h, 6, P),
        caj(-16.5, h - 7.4, w, 6.7, 0.6, 6.7, Q),
        caj(-16.5, h, w, 6.8, 0.7, 6.8, Q),
        cil(-16.5, h + 0.7, w, 2.5, 2.4, 8, P),
        cono(-16.5, h + 3.1, w, 2.9, 2.6, 8, s < 0 ? '#3f7fa6' : T),
        cil(-16.5, h + 5.5, w, 0.12, 2, 5, '#444'),
      )
      for (const [p, q, d, e] of [
        [-3.05, 0, 0.2, 2.1],
        [3.05, 0, 0.2, 2.1],
        [0, -3.05, 2.1, 0.2],
        [0, 3.05, 2.1, 0.2],
      ])
        G.push(caj(-16.5 + p, h - 6, w + q, d, 4.2, e, '#3a3330'))
    }
    hito("Església de l'Assumpció", x, z, a, y, G, { alto: 29 })
  }
  {
    /* castillo: planta de OSM con patio */
    const p = [
        [-374.7, -3739.9],
        [-386.9, -3731.2],
        [-392.3, -3731.8],
        [-404.5, -3727.3],
        [-403.6, -3720],
        [-399.9, -3710.9],
        [-389.5, -3701.2],
        [-381.2, -3705.9],
        [-354.5, -3709],
      ],
      cx = -383,
      cz = -3717,
      y = alt(cx, cz) - 1,
      S = '#cfae7c',
      D2 = '#b8945f'
    const s = new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a - cx, b - cz)))
    s.holes.push(
      new THREE.Path(p.map(([a, b]) => new THREE.Vector2((a - cx) * 0.42 + 1, (b - cz) * 0.42))),
    )
    const g = new THREE.ExtrudeGeometry(s, { depth: 10, bevelEnabled: false })
    g.rotateX(Math.PI / 2)
    g.translate(0, 10, 0)
    const G = [tinta(g, S)]
    p.forEach(([a, b], i) => {
      const [c, d] = p[(i + 1) % p.length],
        l = Math.hypot(c - a, d - b),
        n = Math.floor(l / 2.3),
        r = -Math.atan2(d - b, c - a)
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n
        G.push(
          caj(
            (a + (c - a) * t - cx) * 0.975,
            10,
            (b + (d - b) * t - cz) * 0.975,
            1.25,
            1.3,
            0.7,
            S,
            r,
          ),
        )
        if (k % 2 && l > 9)
          G.push(
            caj(
              (a + (c - a) * t - cx) * 1.002,
              5.6,
              (b + (d - b) * t - cz) * 1.002,
              0.8,
              1.6,
              0.5,
              '#4a3a2a',
              r,
            ),
          )
      }
    })
    const torre = (u, v, w, h) => {
      G.push(caj(u, 0, v, w, h, w, D2), caj(u, h, v, w + 0.8, 0.5, w + 0.8, S))
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1])
          if (i || j) G.push(caj(u + i * w * 0.42, h + 0.5, v + j * w * 0.42, 1.3, 1.4, 1.3, S))
    }
    torre(-14.5, -5.5, 8.5, 18)
    G.push(caj(1.2, 0, 14.2, 3.4, 5, 1.2, '#5a3d25', 0.1))
    hito('Castell de Riba-roja', cx, cz, 0, y, G, { alto: 21, patio: true })
  }
  /* puentes */
  const PV = [-25.4, -3876.9, 50.3, Math.atan2(-42, 30)],
    yPV = Math.max(alt(-38.5, -3898), alt(-11.5, -3856)) - 5.2
  const gPV = () => {
    const G = [arcos(50, 7.6, 6, 5, '#c7ab7c', 2)]
    for (const s of [-1, 1]) G.push(caj(0, 7.6, s * 2.3, 50, 0.9, 0.4, '#b7975f'))
    return G
  }
  hito('Pont Vell', PV[0], PV[1], -Math.atan2(41.5, 27), yPV, gPV(), { hasta: 10, alto: 11 })
  hito('Pont Vell', PV[0], PV[1], -Math.atan2(41.5, 27), yPV, gPV(), { desde: 11, t: 1, alto: 11 })
  {
    const [a, b] = [TAB.a, TAB.b],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      G = [caj(0, -1.5, 0, l, 1.4, 12.6, '#c9c4b8')]
    for (const s of [-1, 1]) G.push(caj(0, 0, s * 6, l, 1.1, 0.3, '#8f9aa0'))
    for (let i = -2; i <= 2; i++) G.push(caj((i * l) / 5.2, -13, 0, 2, 12, 8.5, '#b7b1a3'))
    hito(
      'Pont Nou',
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      -Math.atan2(b[1] - a[1], b[0] - a[0]),
      TAB.y,
      G,
      { mudo: 1, alto: 6 },
    )
  }
  hito(
    'Antiga Estació',
    -771,
    -3309.4,
    0,
    alt(-771, -3309.4) - 0.3,
    [
      caj(0, 0, 0, 12, 7, 8.6, '#f0dfb4'),
      gable(0, 7, 0, 12.8, 2.6, 9.6, '#9a5a3e'),
      caj(0, 3.3, 5.4, 14, 0.25, 2.4, '#7a4a30'),
      caj(-3, 0, 4.35, 1.6, 2.8, 0.2, '#5a3a24'),
      caj(3, 0, 4.35, 1.6, 2.8, 0.2, '#5a3a24'),
      caj(0, 4.6, 4.35, 1.4, 1.4, 0.2, '#fff'),
    ],
    { mudo: 1, alto: 11 },
  )
  hito(
    'Aqüeducte de Porxinos',
    -2526.4,
    -3511,
    Math.atan2(33, 4.5),
    alt(-2526, -3511) - 1,
    [arcos(33, 8, 5, 2.8, '#c4a878', 1.6)],
    { alto: 10 },
  )
  /* metro: la línea 9 llega en 2015 */
  const via9 = (() => {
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
  })()
  const en9 = (s) => {
    const n = via9.length
    s = Math.max(0, Math.min(via9[n - 1][2] - 0.01, s))
    let i = 1
    while (via9[i][2] < s) i++
    const a = via9[i - 1],
      b = via9[i],
      t = (s - a[2]) / (b[2] - a[2] || 1)
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
    ]
  }
  const s9 = (x, z) =>
    via9.reduce(
      (m, p) => {
        const k = Math.hypot(p[0] - x, p[1] - z)
        return k < m[0] ? [k, p[2]] : m
      },
      [1e9, 0],
    )[1]
  for (const [n, x, z] of [
    ['Metro Riba-roja de Túria', 119.9, -3215.4],
    ['Metro Masia de Traver', 1234.7, -2685.7],
  ]) {
    const [, , r] = en9(s9(x, z)),
      G = []
    for (const s of [-1, 1]) {
      G.push(
        caj(0, 0, s * 6.4, 62, 1.6, 5, '#d5d3cc'),
        caj(0, 5.4, s * 6.4, 46, 0.45, 5.4, '#c8323c'),
      )
      for (let i = -2; i <= 2; i++) G.push(caj(i * 10, 1.6, s * 7.6, 0.4, 3.8, 0.4, '#6d757b'))
    }
    hito(n, x, z, r, alt(x, z) + 0.3, G, { desde: 1, alto: 9, metro: true })
  }
  const casa = m.lugares.find((l) => l.nombre === 'Ayuntamiento')
  if (casa) {
    const [x, z] = casa.punto,
      e = edif.filter((q) => dentro(x, z, q.p)).sort((a, b) => b.top - a.top)[0],
      y = e ? e.top + 0.7 : alt(x, z) + 9,
      G = [
        cil(0, 0, 0, 0.16, 8, 6, '#e8e8e8'),
        cil(2.4, 0, 0, 0.14, 7, 6, '#e8e8e8'),
        cil(-2.4, 0, 0, 0.14, 7, 6, '#e8e8e8'),
      ]
    const b = (u, h, K) =>
      K.forEach((c, i) => G.push(caj(u + 1.35, h - 2.1 + i * 0.62, 0, 2.5, 0.62, 0.1, c)))
    b(0, 8, ['#c8202c', '#f3c21b', '#c8202c'])
    b(2.4, 6.8, ['#f3c21b', '#c8202c', '#f3c21b'])
    b(-2.4, 6.8, ['#1d4fa3', '#1d4fa3', '#1d4fa3'])
    hito('Ayuntamiento', x, z, 0.5, y, G, {
      alto: 9,
    })
  }

  return { HL, via9, en9 }
}

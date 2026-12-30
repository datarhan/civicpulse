import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ANCHO } from './calles'
import { dado } from './azar'
import { esParque } from './mundo'
import { llegada } from './entrada'
import { bola, caj, cil, cono, hoja, tinta } from './piezas'
import { dentro, dentroDelTermino } from './trazado'

/**
 * Árboles, farolas, coches y gente. Todo es ilustración: los árboles se plantan donde
 * el mapa dice monte, huerta o parque, y nadie cuenta coches ni personas.
 */
export function creaVida(m) {
  const {
    suelo,
    vias,
    edif,
    mob,
    alt,
    altV,
    urbano,
    enCruce,
    junto,
    CENTRO,
    ligero,
    esc,
    U,
    conGris,
    est,
    celda,
    via9,
    en9,
    muelles,
  } = m
  const rnd = dado(9)
  /* ───────── árboles por teselas, con versión lejana ───────── */
  const O = new THREE.Object3D(),
    blanco = '#ffffff'
  let tA = 0
  const enVia = new Set()
  for (let s = 0; s < via9.at(-1)[2]; s += 4) {
    const [x, z] = en9(s)
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) enVia.add(Math.floor(x / 9 + i) + ',' + Math.floor(z / 9 + j))
  }
  const libre = (x, z) =>
    !enVia.has(Math.floor(x / 9) + ',' + Math.floor(z / 9)) &&
    !(Math.abs(x) < 34 && z < -3825 && z > -3990)
  /* hojas: racimos dibujados sobre planos con transparencia; el centro de la textura es opaco y sirve de color liso */
  const hojas = (() => {
    const n = 256,
      c = document.createElement('canvas')
    c.width = c.height = n
    const g = c.getContext('2d')
    rnd.siembra(4242)
    for (let i = 0; i < 520; i++) {
      const a = rnd() * 6.283,
        r = rnd() ** 0.62 * 106,
        v = 120 + (1 - r / 130) * 40 + rnd() * 95
      g.save()
      g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r)
      g.rotate(rnd() * 6.28)
      g.fillStyle = `rgb(${v},${v},${v * 0.92})`
      g.beginPath()
      g.ellipse(0, 0, 13, 5.5, 0, 0, 7)
      g.fill()
      g.restore()
    }
    g.fillStyle = '#e4e4dc'
    g.fillRect(120, 120, 16, 16)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  })()
  const liso = (g) => {
      g = g.index ? g.toNonIndexed() : g
      const n = g.attributes.position.count
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(0.5), 2))
      return g
    },
    junta = (L) => mergeGeometries(L.map((g) => (g.hoja ? g : liso(g))))
  function copa(B, dens, c1, c2, plano = 0) {
    const P = [],
      N = [],
      T = [],
      C = [],
      a = new THREE.Color(c1),
      b = new THREE.Color(c2),
      q = new THREE.Color(),
      M4 = new THREE.Matrix4(),
      E = new THREE.Euler(),
      v = new THREE.Vector3()
    let yo = 1e9,
      yh = -1e9
    for (const [, y, , , ry] of B) {
      yo = Math.min(yo, y - ry)
      yh = Math.max(yh, y + ry)
    }
    for (const [x, y, z, r, ry] of B)
      for (let i = 0; i < dens; i++) {
        const u = 1 - (2 * (i + 0.5)) / dens,
          w = i * 2.39996,
          k = Math.sqrt(1 - u * u),
          d = [k * Math.cos(w), u, k * Math.sin(w)],
          s = r * (1.05 + rnd() * 0.35),
          o = [x + d[0] * r * 0.58, y + d[1] * ry * 0.58, z + d[2] * r * 0.58]
        E.set((plano ? 1.57 : rnd() * 3.14) + (rnd() - 0.5) * 0.7, rnd() * 6.28, rnd() * 3.14)
        M4.makeRotationFromEuler(E)
        for (const [p1, p2] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          v.set(p1 * s * 0.8, p2 * s * 0.8, 0).applyMatrix4(M4)
          const X = o[0] + v.x,
            Y = o[1] + v.y,
            Z = o[2] + v.z
          P.push(X, Y, Z)
          const nx = X - x,
            ny = (Y - y) * 1.1 + r * 0.35,
            nz = Z - z,
            l = Math.hypot(nx, ny, nz) || 1
          N.push(nx / l, ny / l, nz / l)
          T.push((p1 + 1) / 2, (p2 + 1) / 2)
          q.copy(a).lerp(b, Math.max(0, Math.min(1, (Y - yo) / (yh - yo))))
          C.push(q.r, q.g, q.b)
        }
      }
    const g = new THREE.BufferGeometry()
    for (const [n, d, k] of [
      ['position', P, 3],
      ['normal', N, 3],
      ['color', C, 3],
      ['uv', T, 2],
    ])
      g.setAttribute(n, new THREE.Float32BufferAttribute(d, k))
    g.hoja = true
    return g
  }
  const V1 = '#3c5226',
    V2 = '#9fb05a',
    ARB = [
      {
        n: () =>
          junta([
            cil(0, -0.5, 0, 0.3, 3.4, 5, '#54412f', 0.2),
            copa(
              [
                [0, 4.7, 0, 2.5, 2.3],
                [1.4, 3.9, 0.7, 1.7, 1.4],
                [-1.2, 4.1, -1, 1.8, 1.5],
              ],
              9,
              V1,
              V2,
            ),
          ]),
        l: () => junta([bola(0, 4.1, 0, 2.9, 2.6, 1, V1, '#8a9b4e')]),
      },
      {
        n: () =>
          junta([
            cil(0, -0.5, 0, 0.32, 6, 5, '#62493a', 0.2),
            copa(
              [
                [0, 6.6, 0, 3, 1.2],
                [1.6, 6, -0.9, 2, 0.9],
                [-1.7, 6.1, 0.8, 1.9, 0.9],
              ],
              8,
              '#2f4526',
              '#7a9145',
            ),
          ]),
        l: () =>
          junta([
            cil(0, -0.5, 0, 0.32, 5.6, 3, '#62493a', 0.2),
            bola(0, 6.2, 0, 3.1, 1.5, 1, '#2f4526', '#6c8240'),
          ]),
      },
      {
        n: () =>
          junta([
            cil(0, -0.5, 0, 0.3, 8.4, 6, '#7d6a54', 0.2),
            ...hoja(13, 3.7, 7.7, '#6d8a45', '#9aae5a'),
          ]),
        l: () =>
          junta([
            cil(0, -0.5, 0, 0.3, 8.4, 3, '#7d6a54', 0.2),
            ...hoja(7, 3.6, 7.7, '#4a6330', '#6a7f3c'),
          ]),
      },
      {
        n: () =>
          junta([
            cil(0, -0.3, 0, 0.16, 1.2, 4, '#5b4632'),
            copa([[0, 1.9, 0, 1.5, 1.35]], 13, '#304d22', '#7d9a48'),
            ...[
              [1.1, 2.3, 0.8],
              [-1, 2.1, 0.9],
              [0.4, 2.9, -1],
              [-0.6, 2.7, -0.7],
              [1.3, 1.7, -0.4],
            ].map(([x, y, z]) => bola(x, y, z, 0.2, 0.2, 0, '#d2740f', '#ef8f1c')),
          ]),
        l: () => junta([bola(0, 1.8, 0, 1.6, 1.45, 1, '#304d22', '#6f8a40')]),
      },
      {
        n: () =>
          junta([
            copa(
              [
                [0, 1.4, 0, 0.85, 1.5],
                [0, 2.7, 0, 0.85, 1.5],
                [0, 4, 0, 0.78, 1.5],
                [0, 5.3, 0, 0.66, 1.5],
                [0, 6.6, 0, 0.5, 1.4],
                [0, 7.8, 0, 0.32, 1.1],
              ],
              6,
              '#2b4329',
              '#5f7a45',
            ),
          ]),
        l: () => junta([cono(0, 0.3, 0, 1.15, 8.6, 6, '#2b3f25')]),
      },
      {
        n: () =>
          junta([
            copa(
              [
                [0, 0.75, 0, 1.35, 0.9],
                [0.9, 0.5, 0.5, 0.8, 0.6],
              ],
              5,
              '#3b4522',
              '#8a8a50',
            ),
          ]),
        l: () => junta([bola(0, 0.7, 0, 1.4, 1, 0, '#3b4522', '#7c7d48')]),
      },
      {
        n: () =>
          junta([
            copa(
              [
                [0, 1.5, 0, 0.8, 1.5],
                [0.7, 1.2, 0.4, 0.6, 1.2],
              ],
              6,
              '#5f6636',
              '#a6a067',
            ),
          ]),
        l: () => junta([bola(0, 1.4, 0, 0.9, 1.5, 0, '#5f6636', '#97935f')]),
      },
    ].map((a) => ({ n: a.n(), l: a.l() }))
  /* tercera versión, para cuando un árbol mide pocos píxeles: veinte triángulos en vez de ochenta */
  const MUY = [
    () => bola(0, 4.1, 0, 3, 2.7, 0, V1, '#8a9b4e'),
    () => bola(0, 6.2, 0, 3.2, 1.6, 0, '#2f4526', '#6c8240'),
    null,
    () => bola(0, 1.8, 0, 1.65, 1.5, 0, '#304d22', '#6f8a40'),
  ]
  ARB.forEach((a, k) => {
    a.m = MUY[k] ? junta([MUY[k]()]) : a.l
  })
  const matHoja = () => {
    const m = conGris(
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          map: hojas,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
        }),
      ),
      antes = m.onBeforeCompile
    m.onBeforeCompile = (s) => {
      antes(s)
      s.uniforms.tiempo = U.tiempo
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float tiempo;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n{ vec2 o=instanceMatrix[3].xz; float a=max(0.,position.y-.6), r=.55+.45*sin(tiempo*.5+o.x*.012+o.y*.009); transformed.x+=(sin(tiempo*1.7+o.x*.09+position.y*.5)*.075+sin(tiempo*4.3+position.x*2.+o.y)*.025)*a*r; transformed.z+=(cos(tiempo*1.4+o.y*.08+position.y*.4)*.055+sin(tiempo*5.1+position.z*2.3)*.02)*a*r; }',
        )
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;',
      )
    }
    return m
  }
  const ruido = (x, z) =>
    0.5 +
    0.25 * (Math.sin(x * 0.011 + z * 0.007) + Math.sin(x * 0.0053 - z * 0.013 + 2)) +
    0.2 * Math.sin(x * 0.031 + 1) * Math.sin(z * 0.027)
  const teselas = [],
    lejos = []
  let far, halo, luces
  {
    rnd.siembra(9)
    const T = new Map(),
      dC = (x, z) => Math.hypot(x - CENTRO.x, z - CENTRO.z),
      TT = 480
    const pon = (x, z, k, s) => {
      if (Math.abs(x) > 4950 || Math.abs(z) > 6250 || !libre(x, z)) return
      const c = Math.floor(x / TT) + ',' + Math.floor(z / TT) + ',' + k
      let a = T.get(c)
      if (!a) T.set(c, (a = { k, L: [] }))
      a.L.push([x, z, s * (0.78 + rnd() * 0.5), rnd() * 6.28, rnd()])
    }
    const alc = ligero ? 0.35 : 1
    for (const s of suelo) {
      const paso = { 1: 6.5, 4: 10, 7: 10, 13: 10, 5: 17, 2: 0, 6: 26 }[s.c]
      if (!paso) continue
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9
      for (let i = 0; i < s.p.length; i += 2) {
        a = Math.min(a, s.p[i])
        b = Math.max(b, s.p[i])
        c = Math.min(c, s.p[i + 1])
        d = Math.max(d, s.p[i + 1])
      }
      a = Math.max(a, -4950)
      b = Math.min(b, 4950)
      c = Math.max(c, -6250)
      d = Math.min(d, 6250)
      const r = dC((a + b) / 2, (c + d) / 2),
        f = (r < 1700 ? 1 : r < 3200 ? 1.7 : 2.6) / alc ** 0.5,
        p = paso * f,
        fila = s.c === 1 ? 0.08 : 0.85
      for (let x = a; x < b; x += p)
        for (let z = c; z < d; z += p) {
          const u = x + (rnd() - 0.5) * p * fila,
            w = z + (rnd() - 0.5) * p * fila
          if (!dentro(u, w, s.p)) continue
          const q = rnd()
          if (s.c === 1) pon(u, w, 3, f ** 0.7)
          else if (s.c === 4) pon(u, w, q < 0.62 ? 1 : 0, 1.15 * f ** 0.6)
          else if (esParque(s.c)) pon(u, w, q < 0.55 ? 0 : q < 0.75 ? 1 : q < 0.88 ? 2 : 4, 1.05)
          else pon(u, w, q < 0.75 ? 5 : 1, f ** 0.6)
        }
    }
    /* monte bajo suelto en el suelo sin clasificar, cerca del casco */
    for (let i = 0; i < (ligero ? 5000 : 46000); i++) {
      const a = rnd() * 6.283,
        r = 300 + rnd() ** 0.8 * 5600,
        x = CENTRO.x + Math.cos(a) * r,
        z = CENTRO.z + Math.sin(a) * r
      if (
        urbano(x, z) ||
        ruido(x, z) + (rnd() - 0.5) * 0.5 < 0.47 ||
        suelo.some(
          (s) =>
            s.c !== 5 && x > s.q[0] && x < s.q[1] && z > s.q[2] && z < s.q[3] && dentro(x, z, s.p),
        ) ||
        junto(x, z)
      )
        continue
      const q = rnd()
      pon(x, z, q < 0.6 ? 5 : q < 0.85 ? 1 : 0, 1)
    }
    /* orillas: cañas, matorral y chopos junto al agua */
    for (const s of suelo)
      if (s.c === 8)
        for (let i = 2; i < s.p.length; i += 2) {
          const a = s.p[i - 2],
            b = s.p[i - 1],
            dx = s.p[i] - a,
            dz = s.p[i + 1] - b,
            l = Math.hypot(dx, dz) || 1
          for (let u = 0; u < l; u += ligero ? 11 : 2.6) {
            const x = a + (dx * u) / l,
              z = b + (dz * u) / l
            if (dC(x, z) > 3400) break
            for (const m of [-1, 1]) {
              const o = m * (0.8 + rnd() ** 1.6 * 9),
                X = x - (dz / l) * o,
                Z = z + (dx / l) * o
              if (
                rnd() < 0.42 ||
                (Math.abs(X) < 60 && Z > -4000 && Z < -3790) ||
                urbano(X, Z) ||
                suelo.some(
                  (w) =>
                    w.c === 8 &&
                    X > w.q[0] &&
                    X < w.q[1] &&
                    Z > w.q[2] &&
                    Z < w.q[3] &&
                    dentro(X, Z, w.p),
                )
              )
                continue
              const q = rnd()
              pon(X, Z, q < 0.8 ? 6 : q < 0.93 ? 5 : 0, q < 0.8 ? 1.9 : q < 0.93 ? 1.7 : 1.3)
            }
          }
        }
    /* lindes de los campos */
    for (const s of suelo)
      if (s.c === 0)
        for (let i = 2; i < s.p.length; i += 2) {
          const a = s.p[i - 2],
            b = s.p[i - 1],
            dx = s.p[i] - a,
            dz = s.p[i + 1] - b,
            l = Math.hypot(dx, dz) || 1
          if (dC(a, b) > 4200) continue
          for (let u = rnd() * 9; u < l; u += 5 + rnd() * 12) {
            const q = rnd()
            if (ruido(a, b) > 0.42)
              pon(
                a + (dx * u) / l + rnd() * 2,
                b + (dz * u) / l + rnd() * 2,
                q < 0.7 ? 5 : q < 0.9 ? 0 : 4,
                q < 0.7 ? 1.4 : 0.85,
              )
          }
        }
    const F = []
    for (const [x, z, k] of mob) {
      const r = dC(x, z),
        q = rnd()
      if (k === 'farola') {
        if (r < (ligero ? 900 : 2600)) F.push([x, z])
        continue
      }
      if (k === 'arbol') {
        if (r < 3000 && q < 0.85 * alc + 0.1) pon(x, z, 0, 0.72)
      } else if (k === 'palmera') pon(x, z, q < 0.7 ? 2 : 0, 0.9)
      else if (q < (r < 1500 ? 0.75 : r < 3000 ? 0.42 : 0.2) * alc)
        pon(
          x,
          z,
          (q * 97) % 1 < 0.5
            ? 0
            : (q * 97) % 1 < 0.68
              ? 4
              : (q * 97) % 1 < 0.8
                ? 2
                : (q * 97) % 1 < 0.9
                  ? 1
                  : 3,
          0.85,
        )
    }
    const mH = matHoja()
    for (const { k, L } of T.values()) {
      const m = new THREE.InstancedMesh(ARB[k].l, mH, L.length),
        K = new THREE.Color()
      L.forEach(([x, z, s, a, t], i) => {
        O.position.set(x, altV(x, z) + 0.5, z)
        O.scale.set(s, s * (0.9 + t * 0.25), s)
        O.rotation.set(0, a, 0)
        O.updateMatrix()
        m.setMatrixAt(i, O.matrix)
        m.setColorAt(
          i,
          K.setRGB(0.82 + t * 0.4, 0.85 + ((t * 7) % 1) * 0.28, 0.75 + ((t * 13) % 1) * 0.3),
        )
      })
      m.computeBoundingSphere()
      m.castShadow = m.receiveShadow = true
      m.k = k
      esc.add(m)
      teselas.push(m)
    }
    /* de lejos, el teléfono dibuja cada especie de una vez: siete órdenes en vez de setecientas */
    if (ligero)
      for (let k = 0; k < ARB.length; k++) {
        const S = teselas.filter((t) => t.k === k),
          n = S.reduce((a, t) => a + t.count, 0)
        if (!n) continue
        const m = new THREE.InstancedMesh(ARB[k].m, mH, n),
          c = new Float32Array(n * 3)
        let i = 0
        for (const t of S) {
          m.instanceMatrix.array.set(t.instanceMatrix.array, i * 16)
          c.set(t.instanceColor.array, i * 3)
          i += t.count
        }
        m.instanceColor = new THREE.InstancedBufferAttribute(c, 3)
        m.frustumCulled = false
        m.receiveShadow = true
        m.visible = false
        m.k = k
        esc.add(m)
        lejos.push(m)
      }
    const pf = mergeGeometries([
      cil(0, 0, 0, 0.11, 6.4, 5, '#3d444b'),
      caj(0.7, 6.3, 0, 1.7, 0.13, 0.16, '#3d444b'),
      caj(1.4, 6.15, 0, 0.7, 0.18, 0.34, '#fff0c0'),
    ])
    far = new THREE.InstancedMesh(
      pf,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      F.length,
    )
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const q = cv.getContext('2d'),
      gr = q.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,205,130,.95)')
    gr.addColorStop(0.35, 'rgba(255,165,80,.38)')
    gr.addColorStop(1, 'rgba(255,140,50,0)')
    q.fillStyle = gr
    q.fillRect(0, 0, 64, 64)
    const gt = new THREE.CanvasTexture(cv)
    const ph = new THREE.PlaneGeometry(26, 26)
    ph.rotateX(-Math.PI / 2)
    halo = new THREE.InstancedMesh(
      ph,
      new THREE.MeshBasicMaterial({
        map: gt,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.6,
        fog: false,
      }),
      F.length,
    )
    luces = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.34, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.7), fog: false }),
      F.length,
    )
    F.forEach(([x, z], i) => {
      const y = altV(x, z),
        a = Math.atan2((x * 7) % 3, (z * 5) % 3)
      O.scale.set(1, 1, 1)
      O.rotation.set(0, a, 0)
      O.position.set(x, y + 0.8, z)
      O.updateMatrix()
      far.setMatrixAt(i, O.matrix)
      O.position.y = y + 1.75
      O.updateMatrix()
      halo.setMatrixAt(i, O.matrix)
      O.position.set(x + Math.cos(a) * 1.4, y + 6.95, z - Math.sin(a) * 1.4)
      O.updateMatrix()
      luces.setMatrixAt(i, O.matrix)
    })
    far.castShadow = true
    esc.add(far, halo, luces)
  }
  const pA = new THREE.Vector3()
  /* ───────── tráfico y gente: ilustración ───────── */
  const osc = (w, d) => {
    const g = new THREE.PlaneGeometry(w, d)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0.04, 0)
    return tinta(g, '#1b1c20')
  }
  const rueda = (x, z) => {
    const g = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 8)
    g.rotateX(Math.PI / 2)
    g.translate(x, 0.36, z)
    return tinta(g, '#17181b')
  }
  const coche = mergeGeometries([
    osc(4.7, 2.2),
    caj(0, 0.32, 0, 4.3, 0.62, 1.84, blanco),
    caj(-0.2, 0.94, 0, 2.5, 0.5, 1.62, '#20313d'),
    caj(-0.25, 1.42, 0, 1.9, 0.1, 1.5, blanco),
    ...[
      [1.35, 0.85],
      [1.35, -0.85],
      [-1.35, 0.85],
      [-1.35, -0.85],
    ].map((a) => rueda(...a)),
    caj(2.13, 0.55, 0.6, 0.1, 0.2, 0.4, '#fffbe6'),
    caj(2.13, 0.55, -0.6, 0.1, 0.2, 0.4, '#fffbe6'),
    caj(-2.13, 0.58, 0.62, 0.1, 0.18, 0.36, '#d21f1f'),
    caj(-2.13, 0.58, -0.62, 0.1, 0.18, 0.36, '#d21f1f'),
  ])
  const bus = mergeGeometries([
    osc(12, 3),
    caj(0, 0.4, 0, 11.6, 1.1, 2.5, blanco),
    caj(0, 1.5, 0, 11.5, 1.05, 2.42, '#1f2c36'),
    caj(0, 2.5, 0, 11.6, 0.35, 2.5, blanco),
    caj(1, 2.85, 0, 3, 0.25, 1.6, '#c9ced0'),
    ...[
      [3.7, 1.15],
      [3.7, -1.15],
      [-3.7, 1.15],
      [-3.7, -1.15],
    ].map((a) => rueda(...a)),
  ])
  const persona = mergeGeometries([
    // Pequeña: agrandada con la gente de los colegios, una mayor se funde con la del vecino.
    osc(0.55, 0.45),
    cil(-0.12, 0, 0, 0.1, 0.8, 5, '#2c3440'),
    cil(0.12, 0, 0, 0.1, 0.8, 5, '#2c3440'),
    cil(0, 0.75, 0, 0.25, 0.75, 6, blanco, 0.2),
    bola(0, 1.72, 0, 0.2, 0.22, 0, '#8a5b3c', '#e0b08a'),
  ])
  coche.scale(1.12, 1.12, 1.12)
  bus.scale(1.08, 1.08, 1.08)
  persona.scale(1.25, 1.25, 1.25)
  function flota(geo, n, cl, radio, vmin, vmax, lado, cols, luz) {
    const R = vias.filter(
        (v) =>
          cl.includes(v.c) &&
          v.p.length > 4 &&
          Math.hypot(v.p[0] - CENTRO.x, v.p[1] - CENTRO.z) < radio &&
          (geo !== persona ||
            [0, (v.p.length / 4) | 0, v.p.length / 2 - 1].every((i) =>
              urbano(v.p[i * 2], v.p[i * 2 + 1]),
            )),
      ),
      pe = []
    let tot = 0
    for (const v of R) {
      let l = 0
      for (let i = 2; i < v.p.length; i += 2)
        l += Math.hypot(v.p[i] - v.p[i - 2], v.p[i + 1] - v.p[i - 1])
      tot += l * (v.c < 3 ? 2 : 1)
      pe.push(tot)
    }
    const m = new THREE.InstancedMesh(
        geo,
        new THREE.MeshLambertMaterial({ vertexColors: true }),
        n,
      ),
      K = cols.map((c) => new THREE.Color(c)),
      A = [],
      suColor = []
    m.frustumCulled = false
    for (let i = 0; i < n; i++) {
      const r = rnd() * tot,
        v = R[pe.findIndex((x) => x >= r)]
      A.push({
        v,
        i: (rnd() * (v.p.length / 2 - 1)) | 0,
        t: rnd(),
        d: rnd() < 0.5 ? 1 : -1,
        vel: vmin + rnd() * (vmax - vmin),
        of: lado(v.c),
      })
      suColor.push(K[(rnd() * K.length) | 0])
      m.setColorAt(i, suColor[i])
    }
    esc.add(m)
    const puesto = []
    let f = null
    if (luz) {
      const cv = document.createElement('canvas')
      cv.width = 64
      cv.height = 32
      const q = cv.getContext('2d'),
        g = q.createLinearGradient(0, 0, 64, 0)
      g.addColorStop(0, 'rgba(255,240,200,.9)')
      g.addColorStop(1, 'rgba(255,230,180,0)')
      q.fillStyle = g
      q.beginPath()
      q.moveTo(0, 11)
      q.lineTo(64, 0)
      q.lineTo(64, 32)
      q.lineTo(0, 21)
      q.fill()
      const p = new THREE.PlaneGeometry(7, 3.4)
      p.rotateX(-Math.PI / 2)
      p.translate(5.6, 0.3, 0)
      f = new THREE.InstancedMesh(
        p,
        new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(cv),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
        n,
      )
      f.frustumCulled = false
      esc.add(f)
    }
    return {
      m,
      f,
      n,
      /** Los primeros van donde se les dice, en vez de por su calle. */
      puesto,
      tam: 1,
      tamPuesto: 1,
      habia: false,
      colores() {
        suColor.forEach((c, i) => m.setColorAt(i, c))
        m.instanceColor.needsUpdate = true
      },
      paso(dt, cuantos = n) {
        for (let n = 0; n < cuantos; n++) {
          const c = A[n]
          if (puesto[n]) {
            const [x, z, giro] = puesto[n]
            O.position.set(x, altV(x, z) + (geo === persona ? 1 : 1.3), z)
            O.rotation.set(0, giro, 0)
            O.scale.setScalar(this.tamPuesto)
            O.updateMatrix()
            m.setMatrixAt(n, O.matrix)
            if (f) f.setMatrixAt(n, O.matrix)
            continue
          }
          const p = c.v.p,
            M2 = p.length / 2
          let a = c.i,
            b = a + 1
          const L = Math.hypot(p[b * 2] - p[a * 2], p[b * 2 + 1] - p[a * 2 + 1]) || 1
          c.t += (c.d * c.vel * dt) / L
          if (c.t > 1) {
            if (c.i < M2 - 2) {
              c.i++
              c.t = 0
            } else {
              c.d = -1
              c.t = 1
            }
          } else if (c.t < 0) {
            if (c.i > 0) {
              c.i--
              c.t = 1
            } else {
              c.d = 1
              c.t = 0
            }
          }
          a = c.i
          b = a + 1
          const dx = p[b * 2] - p[a * 2],
            dz = p[b * 2 + 1] - p[a * 2 + 1],
            l = Math.hypot(dx, dz) || 1,
            x = p[a * 2] + dx * c.t - (dz / l) * c.of * c.d,
            z = p[a * 2 + 1] + dz * c.t + (dx / l) * c.of * c.d
          O.position.set(
            x,
            altV(x, z) + (geo === persona ? 1 + Math.abs(Math.sin(tA * 7 + n)) * 0.09 : 1.3),
            z,
          )
          let q = Math.atan2(-dz, dx) + (c.d < 0 ? Math.PI : 0)
          if (c.q === undefined) c.q = q
          const e = Math.atan2(Math.sin(q - c.q), Math.cos(q - c.q))
          c.q += e * Math.min(1, dt * 7)
          O.rotation.set(0, c.q, 0)
          O.scale.setScalar(this.tam)
          O.updateMatrix()
          m.setMatrixAt(n, O.matrix)
          if (f) f.setMatrixAt(n, O.matrix)
        }
        m.instanceMatrix.needsUpdate = true
        if (f) f.instanceMatrix.needsUpdate = true
      },
    }
  }
  const PINT = [
    '#f4f4f2',
    '#f4f4f2',
    '#c9ced2',
    '#2a2d33',
    '#c8261f',
    '#1f5fae',
    '#e8a800',
    '#7b838b',
    '#2d7d5b',
  ]
  const flotas = [
    flota(coche, ligero ? 260 : 1700, [1, 2, 3], 3000, 7, 13, (c) => ANCHO[c] * 0.24, PINT, true),
    flota(bus, ligero ? 5 : 16, [1, 2], 2400, 6, 9, (c) => ANCHO[c] * 0.24, [
      '#e23b2e',
      '#f2f2ee',
      '#1f8f6b',
    ]),
    flota(persona, ligero ? 420 : 6500, [3, 4], 1000, 0.8, 1.6, (c) => ANCHO[c] / 2 + 1.2, [
      '#d64545',
      '#2f6f9f',
      '#f0b429',
      '#f6f1e6',
      '#3f8b91',
      '#7d5ba6',
      '#444b55',
      '#e58fb0',
    ]),
  ]
  /* coches aparcados */ {
    const L = []
    for (const v of vias) {
      if (v.c !== 3 || Math.hypot(v.p[0] - CENTRO.x, v.p[1] - CENTRO.z) > 1800) continue
      for (let i = 2; i < v.p.length; i += 2) {
        const a = v.p[i - 2],
          b = v.p[i - 1],
          dx = v.p[i] - a,
          dz = v.p[i + 1] - b,
          l = Math.hypot(dx, dz)
        if (l < 14) continue
        for (let s = 6; s < l - 6; s += 5.9) {
          const x = a + (dx * s) / l,
            z = b + (dz * s) / l
          if (rnd() < 0.5 || !urbano(x, z) || enCruce(x, z)) continue
          L.push([
            x + (dz / l) * 2.75,
            z - (dx / l) * 2.75,
            Math.atan2(-dz, dx) + (rnd() < 0.5 ? Math.PI : 0),
          ])
        }
      }
    }
    L.length = Math.min(L.length, ligero ? 500 : 3500)
    const m = new THREE.InstancedMesh(
        coche,
        new THREE.MeshLambertMaterial({ vertexColors: true }),
        L.length,
      ),
      K = new THREE.Color()
    L.forEach(([x, z, r], i) => {
      O.position.set(x, altV(x, z) + 1.28, z)
      O.rotation.set(0, r, 0)
      O.scale.set(1, 1, 1)
      O.updateMatrix()
      m.setMatrixAt(i, O.matrix)
      m.setColorAt(i, K.set(PINT[(rnd() * PINT.length) | 0]))
    })
    m.receiveShadow = true
    esc.add(m)
    flotas.push({ m, paso() {} })
  }
  const tren = new THREE.InstancedMesh(
    mergeGeometries([
      caj(0, 0.5, 0, 14.6, 1.1, 2.7, '#d3222a'),
      caj(0, 1.6, 0, 14.5, 1.2, 2.64, '#1f2c36'),
      caj(0, 2.8, 0, 14.6, 0.7, 2.7, '#f4f4f4'),
      caj(0, 3.5, 0, 5, 0.3, 1.6, '#9aa3a8'),
    ]),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    4,
  )
  tren.frustumCulled = false
  esc.add(tren)
  let sT = 200,
    dT = 1,
    espera = 0
  const fT = via9.at(-1)[2]
  function pasoTren(dt) {
    if (espera > 0) espera -= dt
    else {
      sT += dT * 17 * dt
      if (sT > fT - 40 || sT < 40) {
        dT = -dT
        espera = 3
        sT = Math.max(41, Math.min(fT - 41, sT))
      }
    }
    for (let i = 0; i < 4; i++) {
      const [x, z, r] = en9(sT + (i - 1.5) * 15.2)
      O.position.set(x, alt(x, z) + 1.4, z)
      O.rotation.set(0, r, 0)
      O.scale.set(1, 1, 1)
      O.updateMatrix()
      tren.setMatrixAt(i, O.matrix)
    }
    tren.instanceMatrix.needsUpdate = true
  }
  /* pájaros y terrazas de bar: ilustración */
  const nP = ligero ? 12 : 33,
    aves = new THREE.InstancedMesh(
      (() => {
        const g = new THREE.BufferGeometry()
        g.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [0, 0, 0.5, 1.5, 0.7, -0.2, 0, 0, -0.5, 0, 0, 0.5, 0, 0, -0.5, -1.5, 0.7, -0.2],
            3,
          ),
        )
        g.computeVertexNormals()
        return g
      })(),
      new THREE.MeshBasicMaterial({ color: '#f2efe6', side: THREE.DoubleSide }),
      nP,
    )
  aves.frustumCulled = false
  esc.add(aves)
  function vuelan(dt) {
    tA += dt
    for (let i = 0; i < nP; i++) {
      const b = i % 3,
        w = tA * (0.09 + b * 0.02) + b * 2.1,
        R0 = 190 + b * 120,
        k = (i / 3) | 0,
        x =
          CENTRO.x -
          180 +
          b * 260 +
          Math.cos(w) * R0 +
          Math.sin(k * 7.3 + tA * 0.5) * 16 +
          (k % 6) * 6,
        z =
          CENTRO.z -
          60 +
          Math.sin(w) * R0 * 0.7 +
          Math.cos(k * 4.1 + tA * 0.4) * 16 +
          ((k / 6) | 0) * 6
      O.position.set(x, CENTRO.y + 62 + b * 16 + Math.sin(k * 3 + tA) * 5, z)
      O.rotation.set(0, -w, 0)
      O.scale.set(0.85, Math.sin(tA * 9 + k * 1.7), 0.85)
      O.updateMatrix()
      aves.setMatrixAt(i, O.matrix)
    }
    aves.instanceMatrix.needsUpdate = true
  }
  {
    const g = mergeGeometries([
        cil(0, 0, 0, 0.05, 2.5, 4, '#e8e4da'),
        cono(0, 2.2, 0, 1.7, 0.7, 8, blanco),
        cil(0, 0, 0, 0.5, 0.75, 8, '#c9b795'),
        ...[0, 1.57, 3.14, 4.71].map((a) =>
          caj(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05, 0.45, 0.5, 0.45, '#6f5a44'),
        ),
      ]),
      L = []
    for (const v of vias)
      if (v.c === 4 && Math.hypot(v.p[0] - CENTRO.x, v.p[1] - CENTRO.z) < 1100)
        for (let i = 2; i < v.p.length && L.length < 260; i += 2) {
          const a = v.p[i - 2],
            b = v.p[i - 1],
            dx = v.p[i] - a,
            dz = v.p[i + 1] - b,
            l = Math.hypot(dx, dz)
          if (l > 14 && urbano(a, b))
            for (let u = 5; u < l - 4; u += 4.6)
              if (rnd() < 0.35)
                L.push([a + (dx * u) / l - (dz / l) * 1.6, b + (dz * u) / l + (dx / l) * 1.6])
        }
    const m = new THREE.InstancedMesh(
        g,
        conGris(new THREE.MeshLambertMaterial({ vertexColors: true })),
        L.length,
      ),
      K = new THREE.Color()
    L.forEach(([x, z], i) => {
      O.position.set(x, altV(x, z) + 1, z)
      O.rotation.set(0, i, 0)
      O.scale.set(1, 1, 1)
      O.updateMatrix()
      m.setMatrixAt(i, O.matrix)
      m.setColorAt(
        i,
        K.set(['#f3ead6', '#c94f3d', '#f3ead6', '#2f7d78', '#e0a63a'][((i / 5) % 5) | 0]),
      )
    })
    m.castShadow = m.receiveShadow = true
    esc.add(m)
    flotas.push({ m, paso() {} })
  }
  /* hierba de cerca: matas que siguen a la cámara, siempre en los mismos sitios */
  const nH = ligero ? 700 : 5200,
    PASO = ligero ? 7 : 4.4,
    hierba = new THREE.InstancedMesh(
      copa([[0, 0.32, 0, 0.5, 0.38]], 5, '#5d6b32', '#b3b064'),
      matHoja(),
      nH,
    ),
    sabe = new Map()
  hierba.frustumCulled = false
  hierba.receiveShadow = true
  hierba.count = 0
  esc.add(hierba)
  const pH = new THREE.Vector3(1e9, 0, 0)
  function detalle(cam, mira) {
    const c = cam.position,
      lim = ligero ? 260 : 1250,
      D0 = c.distanceTo(mira),
      lejisimos = ligero && D0 > 2600
    for (const m of lejos) m.visible = lejisimos && (D0 < 4500 || (m.k !== 5 && m.k !== 3))
    for (const m of teselas) {
      if (lejisimos) {
        m.visible = false
        continue
      }
      const d = pA.copy(m.boundingSphere.center).distanceTo(c) - m.boundingSphere.radius
      m.geometry = d < lim ? ARB[m.k].n : ligero && d > 1300 ? ARB[m.k].m : ARB[m.k].l
      m.visible = d < 5200 || (m.k !== 5 && m.k !== 3)
      m.castShadow = d < 3000
    }
    far.visible = D0 < 1500
    luces.visible = est.noche && D0 < 4000
    flotas.forEach((f, i) => {
      const cerca = D0 < (i !== 2 ? 3800 : est.escolar ? 2600 : 1300)
      // En un día con horarios, el autobús de adorno sólo sale a la hora de los colegios.
      if (est.dia && i < 3)
        f.m.visible = (est.escolar || (est.vida && i !== 1)) && (cerca || i === 1)
      else f.m.visible = est.vida && cerca
    })
  }
  function pasto(d, mira) {
    hierba.visible = d < 620
    if (!hierba.visible || pH.distanceTo(mira) < 14) return
    pH.copy(mira)
    const c0 = Math.floor(pH.x / PASO),
      c1 = Math.floor(pH.z / PASO),
      R0 = (Math.floor(Math.sqrt(nH) / 2) * 1.12) | 0,
      C = new THREE.Color()
    let n = 0
    if (sabe.size > 60000) sabe.clear()
    for (let i = -R0; i <= R0; i++)
      for (let j = -R0; j <= R0 && n < nH; j++) {
        const a = c0 + i,
          b = c1 + j,
          k = a + ',' + b,
          h = (q) => {
            const s = Math.sin(a * 127.1 + b * 311.7 + q * 74.7) * 43758.5453
            return s - Math.floor(s)
          },
          x = (a + h(1) * 2.2) * PASO,
          z = (b + h(2) * 2.2) * PASO
        let ok = sabe.get(k)
        if (ok === undefined)
          sabe.set(
            k,
            (ok =
              h(3) <
                Math.max(
                  0.03,
                  1.5 *
                    (0.5 +
                      0.28 *
                        (Math.sin(x * 0.083 + z * 0.041) + Math.sin(z * 0.097 - x * 0.036 + 1.7)) +
                      0.22 * Math.sin(x * 0.21 + 2) * Math.sin(z * 0.19) -
                      0.68),
                ) &&
              libre(x, z) &&
              !urbano(x, z) &&
              !suelo.some(
                (s) =>
                  [0, 1, 3, 7, 8, 9, 11, 13].includes(s.c) &&
                  x > s.q[0] &&
                  x < s.q[1] &&
                  z > s.q[2] &&
                  z < s.q[3] &&
                  dentro(x, z, s.p),
              )),
          )
        if (!ok) continue
        const s = 0.4 + h(4) ** 2 * 1.5
        O.position.set(x, altV(x, z) + 0.35, z)
        O.rotation.set(0, h(5) * 6.28, 0)
        O.scale.set(s, s * (0.6 + h(6)), s)
        O.updateMatrix()
        hierba.setMatrixAt(n, O.matrix)
        hierba.setColorAt(n++, C.setRGB(0.8 + h(7) * 0.5, 0.85 + h(8) * 0.3, 0.7 + h(6) * 0.3))
      }
    hierba.count = n
    hierba.instanceMatrix.needsUpdate = true
    if (hierba.instanceColor) hierba.instanceColor.needsUpdate = true
  }
  /**
   * La entrada de los colegios, con los coches, los autobuses y la gente que ya hay, llevados
   * allí. Sin el tráfico puesto se dibujan sólo ellos: en un teléfono no se añade nada.
   */
  const ESCOLAR = new THREE.Color('#ffc21a')
  function escuela(dt, talla) {
    const [coches, buses, gente] = flotas
    for (const [f, cual] of [
      [coches, 'coches'],
      [gente, 'gente'],
      [buses, 'buses'],
    ]) {
      f.puesto.length = 0
      est.puertas.forEach((q, k) =>
        q[cual].forEach((s, i) => {
          const donde = llegada(s, i, q[cual].length, q.g, q.van)
          if (!donde) return
          // Con el tráfico puesto cada figura guarda su sitio; sin él no puede quedar ningún
          // hueco, que se dibujaría como uno más en su calle.
          if (est.vida || f === buses) f.puesto[k * q[cual].length + i] = donde
          else f.puesto.push(donde)
        }),
      )
    }
    const aparte = (f) => Math.min(f.n, f.puesto.length)
    // A su tamaño, desde donde se ve el colegio entero la gente no se vería.
    gente.tamPuesto = Math.min(4, Math.max(1.3, talla * 1.25))
    coches.tamPuesto = Math.min(1.6, Math.max(1, talla * 0.6))
    for (const f of [coches, gente]) {
      f.m.count = est.vida ? f.n : aparte(f)
      // También con el reloj parado, y una vez más al irse, para que cada uno vuelva a su calle.
      // Con todo en marcha lo hace `mueve` en la misma imagen.
      if ((f.puesto.length || f.habia) && !(dt && est.vida)) f.paso(0, f.m.count)
      f.habia = f.puesto.length > 0
    }
    // Los que aún no han llegado vienen por las calles.
    buses.m.count = Math.min(4, buses.n)
    buses.tam = Math.max(1, talla * 0.6)
    buses.tamPuesto = Math.min(1.6, buses.tam)
    if (!est.escolar) return
    for (let i = 0; i < buses.m.count; i++) buses.m.setColorAt(i, ESCOLAR)
    buses.m.instanceColor.needsUpdate = true
    buses.paso(dt, buses.m.count)
  }
  /** Todo como estaba: el tráfico de adorno, con sus autobuses y sus colores. */
  function sinEscuela() {
    for (const f of flotas.slice(0, 3)) {
      f.puesto.length = 0
      f.m.count = f.n
      f.tam = 1
    }
    flotas[1].colores()
  }
  function mueve(dt) {
    flotas.forEach((f, i) => {
      if (!est.dia || i !== 1) f.paso(dt)
    })
    pasoTren(dt)
    aves.visible = est.vida && !est.noche
    if (aves.visible) vuelan(dt)
  }

  /* camiones en los muelles: ilustración */
  {
    const g = mergeGeometries([
        osc(13, 3.2),
        caj(-1.2, 0.9, 0, 9.4, 2.8, 2.5, blanco),
        caj(4.9, 0.5, 0, 2.2, 2.6, 2.4, '#c9d2d8'),
        caj(5.6, 1.7, 0, 0.9, 1, 2.42, '#1f2c36'),
        ...[
          [4.6, 1.1],
          [4.6, -1.1],
          [-3.4, 1.1],
          [-3.4, -1.1],
          [-4.6, 1.1],
          [-4.6, -1.1],
        ].map((a) => rueda(...a)),
      ]),
      L = muelles.slice(0, ligero ? 150 : 900),
      m = new THREE.InstancedMesh(
        g,
        conGris(new THREE.MeshLambertMaterial({ vertexColors: true })),
        L.length,
      ),
      K = new THREE.Color(),
      C = ['#f4f4f2', '#2f6db0', '#d8432f', '#f0b429', '#3f8f6b', '#f4f4f2']
    L.forEach(([x, z, r], i) => {
      O.position.set(x, altV(x, z) + 0.6, z)
      O.rotation.set(0, r, 0)
      O.scale.set(0.82, 0.9, 0.9)
      O.updateMatrix()
      m.setMatrixAt(i, O.matrix)
      m.setColorAt(i, K.set(C[(i * 7) % 6]))
    })
    m.castShadow = m.receiveShadow = true
    esc.add(m)
    flotas.push({ m, paso() {} })
  }
  /* columnas de luz sobre lo recién construido, para verlo de lejos */
  const rayos = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(3.4, 3.4, 1, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffc22e',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    400,
  )
  rayos.frustumCulled = false
  rayos.visible = false
  esc.add(rayos)
  function nuevos(y) {
    const L = []
    for (const e of edif)
      if (e.y === y && e.a !== e.b && !L.some((q) => Math.hypot(q.cx - e.cx, q.cz - e.cz) < 45))
        L.push(e)
    rayos.count = Math.min(400, L.length)
    L.slice(0, 400).forEach((e, i) => {
      O.position.set(e.cx, alt(e.cx, e.cz) + 60, e.cz)
      O.rotation.set(0, 0, 0)
      O.scale.set(1, 120, 1)
      O.updateMatrix()
      rayos.setMatrixAt(i, O.matrix)
    })
    rayos.instanceMatrix.needsUpdate = true
    return L.length
  }
  /* patios de los polígonos: contenedores, remolques y coches aparcados (ilustración) */
  {
    rnd.siembra(77)
    const den = (x, z) =>
        celda.en(x, z).some((e) =>
          [
            [0, 0],
            [5, 0],
            [-5, 0],
            [0, 5],
            [0, -5],
          ].some(([a, b]) => dentro(x + a, z + b, e.p)),
        ),
      Q = [[], [], []]
    for (const s of suelo)
      if (s.c === 3)
        for (let x = Math.max(-4900, s.q[0]); x < s.q[1]; x += 17)
          for (let z = Math.max(-6200, s.q[2]); z < s.q[3]; z += 15) {
            const g = Math.sin(x * 0.013 + z * 0.009) + Math.sin(x * 0.021 - z * 0.017)
            if (g < 0.25 || rnd() < 0.28 || !dentro(x, z, s.p) || den(x, z) || !libre(x, z))
              continue
            const q = g > 1.25 ? 0 : g > 0.8 ? 1 : 2
            if (q === 2)
              for (let i = 0; i < 5; i++) {
                if (rnd() < 0.75) Q[2].push([x + i * 2.9, z, 0])
              }
            else {
              Q[q].push([x, z, 0])
              if (q === 0) for (let h = 1; h < 1 + rnd() * 2.6; h++) Q[0].push([x, z, h])
            }
          }
    const G = [
        caj(0, 0, 0, 2.5, 2.6, 12, blanco),
        mergeGeometries([
          caj(0, 1.1, 0, 2.6, 2.9, 11, blanco),
          caj(0, 0.3, 0, 1, 0.8, 10, '#2b2e33'),
          caj(0, 0.4, 7.4, 2.5, 2.7, 2.2, '#d9dde0'),
        ]),
        mergeGeometries([
          caj(0, 0.35, 0, 1.9, 0.75, 4.3, blanco),
          caj(0, 1.05, -0.2, 1.65, 0.6, 2.3, '#2a3239'),
        ]),
      ],
      P = [
        ['#b5533c', '#3f6f8f', '#d8d3c6', '#4f7a5c', '#c9913d', '#7f8a92'],
        ['#eeece6', '#d8dadb', '#eeece6', '#9fb4c4'],
        ['#e8e8e6', '#2f343a', '#9aa1a6', '#a8322d', '#35587d', '#d9d4c8'],
      ]
    Q.forEach((L, k) => {
      if (ligero) L = L.filter((_, i) => i % 3 === 0)
      const m = new THREE.InstancedMesh(
          G[k],
          conGris(new THREE.MeshLambertMaterial({ vertexColors: true })),
          L.length,
        ),
        K = new THREE.Color()
      L.forEach(([x, z, h], i) => {
        O.position.set(x, altV(x, z) + 1.1 + h * 2.62, z)
        O.rotation.set(0, k < 2 ? (Math.floor(x / 90) % 2) * 1.5708 : 0, 0)
        O.scale.set(1, 1, 1)
        O.updateMatrix()
        m.setMatrixAt(i, O.matrix)
        m.setColorAt(i, K.set(P[k][Math.floor(rnd() * P[k].length)]))
      })
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      esc.add(m)
    })
  }
  /* parques encendidos en la vista de datos */
  const parques = new THREE.Group()
  parques.visible = false
  esc.add(parques)
  {
    const P = []
    const limite = m.termino.flat()
    for (const s of suelo)
      if (s.c === 7 && dentroDelTermino(s.p, limite)) {
        const c = []
        for (let i = 0; i < s.p.length; i += 2) c.push(new THREE.Vector2(s.p[i], s.p[i + 1]))
        for (const f of THREE.ShapeUtils.triangulateShape(c, []))
          for (const i of f) P.push(c[i].x, alt(c[i].x, c[i].y) + 0.5, c[i].y)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    parques.add(
      new THREE.Mesh(
        g,
        new THREE.MeshBasicMaterial({
          color: '#ff8a00',
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -40,
        }),
      ),
    )
  }

  mueve(0)
  return {
    detalle,
    pasto,
    mueve,
    escuela,
    /** Cuántos autobuses hay ahora junto a los colegios. */
    escolares: () => flotas[1].puesto.filter(Boolean).length,
    sinEscuela,
    nuevos,
    rayos,
    parques,
    halo,
    luces,
    flotas,
    tren,
  }
}

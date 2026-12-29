import * as THREE from 'three'
import { caja, dentro, parteVias, rejilla } from './trazado'

/** Ancho de cada clase de vía, en metros: es del dibujo, no una medida. */
export const ANCHO = [19, 11, 9, 7, 5.5, 2.6, 5, 6],
  COLV = ['#4a4d53', '#4d5056', '#505359', '#565960', '#9b8f7c', '#8d7650', '#5b5048', '#5b5048']
const CALLE = 3,
  PEATONAL = 4
const azarM = (x, z) => {
  const s = Math.sin(x * 12.99 + z * 78.23) * 43758.5
  return s - Math.floor(s)
}

/** Las vías con su acera, bordillo, asfalto y rayas. La pintura es ilustración. */
export function creaCalles(m) {
  const { vias, edif, cebras, alt, altV, enTablero, urbano, enCruce, esc, conGris, termino } = m
  const mv = []
  /** La acera del dibujo acompaña a la calle en el casco, y se corta en el puente: no cabe. */
  function conAcera(x, z) {
    const { t, d } = enTablero(x, z)
    return urbano(x, z) && !(d < 9 && t > -0.02 && t < 1.02)
  }
  function cinta(filtro, ancho, alza, color, solo, de = vias) {
    const pos = [],
      ix = []
    for (const v of de) {
      if (!filtro(v.c)) continue
      const q = []
      for (let i = 0; i < v.p.length; i += 2) {
        const x = v.p[i],
          z = v.p[i + 1]
        if (i) {
          const a = v.p[i - 2],
            b = v.p[i - 1],
            n = Math.ceil(Math.hypot(x - a, z - b) / 16)
          for (let k = 1; k < n; k++) q.push([a + ((x - a) * k) / n, b + ((z - b) * k) / n])
        }
        q.push([x, z])
      }
      const b0 = pos.length / 3,
        w = ancho(v.c)
      q.forEach(([x, z], i) => {
        const a = q[Math.max(0, i - 1)],
          b = q[Math.min(q.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          ok = !solo || conAcera(x, z),
          nx = (-(b[1] - a[1]) / l) * w,
          nz = ((b[0] - a[0]) / l) * w,
          // Donde no la hay, va por debajo del suelo de verdad.
          y = (X, Z) => (ok ? altV(X, Z) + alza(v.c) : alt(X, Z) - 3)
        pos.push(x + nx, y(x + nx, z + nz), z + nz, x - nx, y(x - nx, z - nz), z - nz)
        if (i) {
          const k = b0 + i * 2
          ix.push(k - 2, k, k - 1, k, k + 1, k - 1)
        }
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    )
    g.setIndex(ix)
    const malla = new THREE.Mesh(
      g,
      conGris(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, color })),
    )
    malla.receiveShadow = true
    esc.add(malla)
    return malla
  }
  const calle = (c) => c >= 1 && c <= 3
  cinta(
    calle,
    (c) => ANCHO[c] / 2 + 2.5,
    () => 0.74,
    '#6d685f',
    1,
  )
  cinta(
    calle,
    (c) => ANCHO[c] / 2 + 2.25,
    () => 0.84,
    '#b8ad9b',
    1,
  )
  cinta(
    calle,
    (c) => ANCHO[c] / 2 + 0.3,
    () => 0.92,
    '#d9d2c2',
    1,
  )
  const partidas = parteVias(vias, termino.flat())
  for (let c = 0; c < 8; c++) {
    const seEnciende = c === CALLE || c === PEATONAL
    for (const suya of seEnciende ? [true, false] : [false]) {
      const malla = cinta(
        (q) => q === c,
        () => ANCHO[c] / 2,
        () => 1 + (8 - c) * 0.03,
        COLV[c],
        0,
        seEnciende ? partidas.filter((v) => v.suya === suya) : vias,
      )
      mv.push({ c, suya, material: malla.material })
    }
  }
  const muelles = []
  {
    /* pintura */ const pos = [],
      raya = (x, z, ux, uz, a, b, w, y = 1.32) => {
        for (const [m, n] of [
          [a, -w],
          [b, -w],
          [b, w],
          [a, -w],
          [b, w],
          [a, w],
        ]) {
          const X = x + ux * m - uz * n,
            Z = z + uz * m + ux * n
          pos.push(X, altV(X, Z) + y, Z)
        }
      }
    for (const v of vias) {
      if (v.c > 3) continue
      let s = 0
      for (let i = 2; i < v.p.length; i += 2) {
        const a = v.p[i - 2],
          b = v.p[i - 1],
          dx = v.p[i] - a,
          dz = v.p[i + 1] - b,
          l = Math.hypot(dx, dz)
        if (!l) continue
        const ux = dx / l,
          uz = dz / l
        for (; s < l; s += 7) {
          const x = a + ux * s,
            z = b + uz * s
          if (enCruce(x, z) || (v.c === 3 && !urbano(x, z))) continue
          raya(x, z, ux, uz, 0, Math.min(3.4, l - s), 0.24)
          if (v.c < 3)
            for (const q of [-1, 1]) {
              const o = q * (ANCHO[v.c] / 2 - 0.55)
              raya(x - uz * o, z + ux * o, ux, uz, 0, Math.min(7, l - s), 0.17)
            }
        }
        s -= l
      }
    }
    for (const { clase: c, x: X, y: Z, angulo: a } of cebras) {
      const ux = Math.cos(a),
        uz = -Math.sin(a),
        W = ANCHO[c] / 2 - 0.5
      for (let u = -W; u <= W; u += 1.15) raya(X - uz * u, Z + ux * u, ux, uz, -1.5, 1.5, 0.32)
    }
    /* patios de las naves: plazas pintadas en el lado largo, sólo si no pisan otro edificio */
    const rEdif = rejilla(40),
      rVia = rejilla(9)
    for (const e of edif) rEdif.pon(caja(e.p), e)
    for (const v of vias)
      for (let j = 0; j < v.p.length; j += 2)
        rVia.pon([v.p[j] - 9, v.p[j] + 9, v.p[j + 1] - 9, v.p[j + 1] + 9], true)
    for (const e of edif) {
      if (e.u !== 2 || e.p.length !== 8) continue
      const c = [0, 2, 4, 6].map((i) => [e.p[i], e.p[i + 1]]),
        L = c.map((p, i) => Math.hypot(c[(i + 1) % 4][0] - p[0], c[(i + 1) % 4][1] - p[1])),
        i = L[0] > L[1] ? 0 : 1
      if (L[i] < 34) continue
      for (const k of [i, i + 2]) {
        const p = c[k],
          q = c[(k + 1) % 4],
          ux = (q[0] - p[0]) / L[k],
          uz = (q[1] - p[1]) / L[k],
          mx = (e.p[0] + e.p[4]) / 2 - p[0],
          mz = (e.p[1] + e.p[5]) / 2 - p[1],
          s = ux * mz - uz * mx > 0 ? -1 : 1,
          nx = -uz * s,
          nz = ux * s
        for (let u = 5; u < L[k] - 5; u += 3.6) {
          const x = p[0] + ux * u + nx * 4,
            z = p[1] + uz * u + nz * 4,
            x2 = x + nx * 9,
            z2 = z + nz * 9
          if (
            rEdif.en(x, z).some((o) => dentro(x, z, o.p)) ||
            rEdif.en(x2, z2).some((o) => dentro(x2, z2, o.p)) ||
            rVia.en(x2, z2).length
          )
            continue
          raya(x, z, nx, nz, 0, 6, 0.16, 0.6)
          if (azarM(x, z) < 0.2)
            muelles.push([x + nx * 3.6 + ux * 1.8, z + nz * 3.6 + uz * 1.8, Math.atan2(-nz, nx)])
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    )
    const malla = new THREE.Mesh(
      g,
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, color: '#e9e6da' }),
    )
    malla.receiveShadow = true
    esc.add(malla)
  }

  /**
   * Enciende sólo calles y zonas peatonales de Riba-roja: las carreteras pueden ser de otra
   * administración, y lo que cae fuera del término, de otro municipio.
   */
  function enciende(si) {
    for (const v of mv) {
      const q = si && v.suya
      v.material.color.set(q ? '#ff8a00' : COLV[v.c])
      v.material.userData.luce.value = q ? 1 : 0
      v.material.emissive.set(q ? '#7a3a00' : '#000')
    }
  }
  return { muelles, enciende, cinta, partidas }
}

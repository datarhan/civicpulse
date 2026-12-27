import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { arcos, caj } from './piezas'
import { dentro } from './trazado'

const TEXTURAS = ['lisa', 'piedra', 'teja']

/** ¿Hay un monumento que sustituya a este edificio? `x, y`, su centro, con el norte arriba. */
export function sustituido(x, y, hitos) {
  return Boolean(hitos?.hitos.some((h) => h.oculta.some((o) => dentro(x, y, o.flat()))))
}

/**
 * La malla de un monumento, en sus ejes: x a lo largo, y hacia arriba, z al sur. Con el
 * color y la textura de cada cara, y los polígonos en triángulos.
 */
export function mallaDe({ paleta, piezas, hitos }, i) {
  const pos = []
  const col = []
  const tex = []
  const colores = paleta.map((p) => new THREE.Color(p.color))
  for (const { pieza, x, y, z, giro } of hitos[i].puestas) {
    const { vertices: v, caras } = piezas[pieza]
    const c = Math.cos((giro / 128) * Math.PI)
    const s = Math.sin((giro / 128) * Math.PI)
    for (const { color, v: cara } of caras) {
      const k = colores[color]
      const t = TEXTURAS.indexOf(paleta[color].textura)
      for (let j = 2; j < cara.length; j++)
        for (const n of [cara[0], cara[j - 1], cara[j]]) {
          const a = v[3 * n]
          const b = v[3 * n + 1]
          pos.push((a * c - b * s + x) / 100, (v[3 * n + 2] + z) / 100, -(a * s + b * c + y) / 100)
          col.push(k.r, k.g, k.b)
          tex.push(t)
        }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('textura', new THREE.Float32BufferAttribute(tex, 1))
  g.computeVertexNormals()
  return g
}

/**
 * Dónde va un monumento: x, z, altura del suelo y, si pisa tierra, cuánto tiene que bajar
 * su zócalo para que ninguna esquina quede en el aire.
 *
 * El suelo de un edificio es el medio de su planta, como el de los demás edificios: con el
 * más bajo, en una cuesta las puertas de arriba quedarían enterradas.
 */
export function asiento(h, caja3, { alt, TAB, en9, s9 }) {
  const x = h.x
  const z = -h.y
  if (h.apoyo === 'tablero') {
    const { a, b, y } = TAB
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
    return {
      x: (a[0] + b[0]) / 2,
      z: (a[1] + b[1]) / 2,
      y,
      giro: -Math.atan2(b[1] - a[1], b[0] - a[0]),
      estira: largo / (caja3.max.x - caja3.min.x),
    }
  }
  if (h.apoyo === 'via') {
    const [vx, vz, giro] = en9(s9(x, z))
    return { x: vx, z: vz, y: alt(vx, vz) + 0.3, giro }
  }
  const c = Math.cos(h.giro)
  const s = Math.sin(h.giro)
  const suelo = (u, w) => alt(x + u * c + w * s, z - u * s + w * c)
  const { min, max } = caja3
  if (h.apoyo === 'cauce')
    return { x, z, y: Math.max(suelo(min.x, 0), suelo(max.x, 0)) + 3.4, giro: h.giro }
  const esquinas = [min.x, (min.x + max.x) / 2, max.x].flatMap((u) =>
    [min.z, (min.z + max.z) / 2, max.z].map((w) => suelo(u, w)),
  )
  const y = esquinas.reduce((m, v) => m + v, 0) / esquinas.length
  return { x, z, y, giro: h.giro, zocalo: y - Math.min(...esquinas) + 2 }
}

/** A qué distancia del principio de la vía, `[x, z, distancia]`, queda su punto más cercano. */
export function masCerca(via, x, z) {
  let cerca = [Infinity, 0]
  for (let i = 1; i < via.length; i++) {
    const [ax, az, s] = via[i - 1]
    const [bx, bz, s2] = via[i]
    const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l))
    const d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))
    if (d < cerca[0]) cerca = [d, s + t * (s2 - s)]
  }
  return cerca[1]
}

/** Las paredes que tocan el suelo, alargadas hacia abajo. */
export function alarga(g, cuanto) {
  const p = g.attributes.position
  const u = g.attributes.normal
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) < 0.02 && Math.abs(u.getY(i)) < 0.5) p.setY(i, -cuanto)
  return g
}

/**
 * Los monumentos. Los ocho del fichero están hechos en Blender; el acueducto de Porxinos,
 * del que no hay fotografías libres, lo dibuja el código. Sin el fichero, se queda además
 * un tablero liso donde el puente nuevo, para que la calle no cruce el río en el aire.
 *
 * El sitio exacto de las paradas y del puente nuevo sale aquí de la vía y de la calle.
 */
export function creaHitos(m) {
  const { alt, TAB, vias, edif, esc, conGris } = m
  const HL = []
  function piedra(mat) {
    const antes = mat.onBeforeCompile
    mat.onBeforeCompile = (s) => {
      antes(s)
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float textura; varying vec3 vH, vN9; varying float vT;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vH = position; vN9 = normal; vT = textura;`,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vH, vN9; varying float vT; float hp(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float np(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hp(i),hp(i+vec2(1,0)),f.x),mix(hp(i+vec2(0,1)),hp(i+vec2(1,1)),f.x),f.y);}`,
        )
        // Las hiladas siguen a la pared, mire a donde mire, y las tejas bajan por la pendiente.
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{ vec2 lado=normalize(vec2(-vN9.z,vN9.x)+vec2(1e-5,0.)); float u=dot(vH.xz,lado);
  diffuseColor.rgb*=.93+.12*np(vec2(u*.45,vH.y*.45));
  if (vT>1.5) { float d=1.-smoothstep(.15,.6,fwidth(u*2.4)); diffuseColor.rgb*=1.-.3*d*(.5+.5*cos(u*2.4*6.2832)); }
  else if (vT>.5) { float fila=floor(vH.y*1.5); vec2 b=vec2(u*.75+mod(fila,2.)*.5,vH.y*1.5), q=fract(b); float d=1.-smoothstep(.1,.5,max(fwidth(b.x),fwidth(b.y))); diffuseColor.rgb*=1.+d*.16*(hp(floor(b))-.5); diffuseColor.rgb*=1.-.2*d*(1.-step(.05,q.x)*step(.08,q.y)); } }`,
        )
        // Encendido con su servicio, se tiñe como los edificios encendidos.
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.42,.06)*(.45+dot(diffuseColor.rgb,vec3(.3,.59,.11))),luce*.72);`,
        )
    }
    return mat
  }
  function hito(n, { x, z, y, giro }, g, o = {}) {
    const h = new THREE.Mesh(
      g,
      piedra(
        conGris(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
      ),
    )
    h.position.set(x, y, z)
    h.rotation.y = giro
    h.castShadow = true
    h.receiveShadow = true
    h.userData = { n, alto: 14, ...o }
    esc.add(h)
    HL.push(h)
    return h
  }
  /** Lo que se dibuja a mano, con la textura que le toque. */
  const aMano = (G, textura) => {
    const g = mergeGeometries(G)
    const t = new Float32Array(g.attributes.position.count).fill(TEXTURAS.indexOf(textura))
    return g.setAttribute('textura', new THREE.BufferAttribute(t, 1))
  }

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
  const s9 = (x, z) => masCerca(via9, x, z)

  const doy = { alt, TAB, en9, s9 }
  m.modelos?.hitos.forEach((h, i) => {
    const g = mallaDe(m.modelos, i)
    g.computeBoundingBox()
    const sitio = asiento(h, g.boundingBox, doy)
    if (sitio.zocalo) alarga(g, sitio.zocalo)
    if (sitio.estira) g.scale(sitio.estira, 1, 1)
    hito(h.nombre, sitio, g, {
      alto: h.alto,
      mudo: h.mudo,
      metro: h.metro,
      modelo: true,
      // El servicio del edificio al que sustituye: el fichero de los monumentos no lo dice.
      servicio: edif.find((e) => e.s && sustituido(...centroDe(e), { hitos: [h] }))?.s ?? null,
    })
  })
  if (!m.modelos) {
    const l = Math.hypot(TAB.b[0] - TAB.a[0], TAB.b[1] - TAB.a[1])
    const caja3 = new THREE.Box3(new THREE.Vector3(-l / 2, 0, 0), new THREE.Vector3(l / 2, 0, 0))
    const G = [caj(0, -0.3, 0, l, 1.4, 11.8, '#c9c4b8')]
    for (let i = -2; i <= 2; i++) G.push(caj((i * l) / 5, -14, 0, 1.2, 13.7, 8, '#b7b1a3'))
    hito('Pont Nou', asiento({ apoyo: 'tablero' }, caja3, doy), aMano(G, 'lisa'), {
      mudo: true,
      alto: 6,
    })
  }
  hito(
    'Aqüeducte de Porxinos',
    { x: -2526.4, z: -3511, y: alt(-2526, -3511) - 1, giro: Math.atan2(33, 4.5) },
    aMano([arcos(33, 8, 5, 2.8, '#c4a878', 1.6)], 'piedra'),
    { alto: 10 },
  )

  return { HL, via9, en9 }
}

/** El centro de un edificio de la escena, otra vez con el norte arriba. */
function centroDe(e) {
  let x = 0
  let z = 0
  for (let i = 0; i < e.p.length; i += 2) {
    x += e.p[i]
    z += e.p[i + 1]
  }
  return [(2 * x) / e.p.length, (-2 * z) / e.p.length]
}

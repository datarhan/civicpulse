import * as THREE from 'three'
import { DONDE } from '../donde'
import { creaCintas, JUNTAR, REPARTIR } from './cintas'

/**
 * Dos torres de bloques por servicio: a la izquierda lo que puso el Ayuntamiento, a la derecha
 * lo que puso el modelo. Lo que a una le falta para llegar a la otra se ve hueco. El marco
 * blanco de la torre del modelo dice de dónde partía ese año: más que el Ayuntamiento no quiere
 * decir que el modelo lo subiera. Ningún color dice «mejor» ni «peor».
 *
 * No sabe de dónde salen los importes ni cómo se escriben: eso llega hecho.
 */
export const AYTO = '#ff8f2b'
export const IA = '#12b4e6'
/** Lo que mide un bloque, en metros de la escena. */
export const ALTO = 6
const LADO = 42
const JUNTA = 1
/** Bloques, peanas y marcos. El año que más lleva usa poco más de la mitad. */
export const CAPACIDAD = 700
const GRIS = '#8b8f96'
/** Dejarlo igual no sale exacto: difiere en céntimos. Lo menos que lo movió mide el doble que esto. */
const NADA = 0.05

/** Junto a un edificio suyo, si lo tiene; los que no tienen un lugar, en fila junto al pueblo. */
const EN_SU_SITIO = {
  gobierno: [-509, -3603],
  seguridad: [-1376, -3466],
  cultura: [-925, -3491],
  sociales: [-340, -3800],
  educacion: [-987, -3800],
  deporte: [-1760, -3560],
  parques: [-1372, -3240],
  'calles-agua-urbanismo': [-840, -3250],
  'residuos-limpieza': [-420, -3330],
}
const EN_FILA = ['transporte', 'fiestas', 'informacion', 'comercio-turismo', 'empleo', 'salud']
/** @type {Record<string, { x: number, z: number, suelto: boolean }>} */
export const SITIOS = Object.fromEntries(
  [
    ...Object.entries(EN_SU_SITIO),
    ...EN_FILA.map((id, i) => [id, [-130 + i * 78, -4030 + i * 190]]),
  ].map(([id, [x, z]]) => [id, { x, z, suelto: DONDE[id] === null }]),
)

export function creaColumnas(m) {
  const { esc, alt, cam } = m
  const cubo = new THREE.BoxGeometry(1, 1, 1)
  cubo.translate(0, 0.5, 0)
  const haz = (n, mat) => {
    const x = new THREE.InstancedMesh(cubo, mat, n)
    x.frustumCulled = false
    x.visible = false
    x.count = 0
    esc.add(x)
    return x
  }
  // De noche cada torre sigue siendo del color de la leyenda: se alumbra con el suyo.
  const macizo = new THREE.MeshLambertMaterial({ fog: false })
  macizo.onBeforeCompile = (s) => {
    s.uniforms.noche = m.U.noche
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float noche;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (.04 + .62 * noche);',
      )
  }
  const llenos = haz(CAPACIDAD, macizo)
  llenos.castShadow = true
  const huecos = haz(
    20,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false, fog: false }),
  )
  // El borde de lo que falta, del color de la torre más alta.
  const canto = new THREE.EdgesGeometry(cubo).attributes.position
  const bordes = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, fog: false }),
  )
  for (const k of ['position', 'color'])
    bordes.geometry.setAttribute(
      k,
      new THREE.BufferAttribute(new Float32Array(canto.count * 3 * 20), 3),
    )
  bordes.frustumCulled = false
  bordes.visible = false
  esc.add(bordes)

  const TONO = { real: new THREE.Color(AYTO), central: new THREE.Color(IA) }
  const NUEVO = new THREE.Color('#8ee6ff')
  const [BLANCO, PEANA, APAGADO] = ['#ffffff', '#2a313d', GRIS].map((c) => new THREE.Color(c))
  const O = new THREE.Object3D()
  const V = new THREE.Vector3()
  const K = new THREE.Color()
  let pares = []
  let elegido = null
  let bloque = 1
  let giro = 0
  let lleva = 0
  /**
   * El par que se cuenta, solo, y por qué paso va: 1 de dónde partía el modelo, 2 lo que hizo, 3 el
   * Ayuntamiento. Al acabar se queda en el tercero hasta que se suelta.
   * Sin `id` se cuentan todos a la vez, en cuatro momentos: el segundo paso se parte en lo que
   * quitó y lo que dio.
   */
  let cuento = null
  const PASO = [0, 1, 2, 2, 3]
  const cintas = creaCintas(esc)
  /** Dónde se junta lo que el modelo quitó, y si lo que se mueve ya ha llegado. */
  let monton = null
  let posado = true
  const paso = (p) => (cuento && (!cuento.id || cuento.id === p.id) ? cuento.paso : 0)
  const todos = () => !!cuento && !cuento.id
  let veces = 0
  /** Milisegundos desde que se pusieron. */
  let desde = 0

  const haciaDondeMira = () =>
    Math.atan2(cam.position.x - m.camara.ctl.target.x, cam.position.z - m.camara.ctl.target.z)
  /** Metros de una torre de `v` céntimos. */
  const metros = (v) => (v / 100 / bloque) * ALTO
  /** Lo que el modelo lleva movido desde su punto de partida, en metros. */
  const cambio = (p) => metros(p.v.central - p.partida)
  const lado = (k) => (k === 'real' ? -1 : 1) * (LADO / 2 + 3)

  function escribe() {
    veces++
    giro = haciaDondeMira()
    O.rotation.set(0, giro, 0)
    let n = 0
    let h = 0
    const pieza = (malla, i, p, tono, { a = 0, b = 0, y, ancho, alto, fondo = ancho }) => {
      O.position.set(
        p.x + Math.cos(giro) * a + Math.sin(giro) * b,
        p.suelo + y,
        p.z - Math.sin(giro) * a + Math.cos(giro) * b,
      )
      O.scale.set(ancho, alto, fondo)
      O.updateMatrix()
      malla.setMatrixAt(i, O.matrix)
      K.copy(tono)
      if (elegido && elegido !== p.id) K.lerp(APAGADO, 0.8)
      malla.setColorAt(i, K)
    }
    for (const p of pares) {
      // Los demás se quitan mientras se cuenta: alguno queda delante.
      if (cuento?.id && cuento.id !== p.id) {
        p.ultimo = {}
        p.marco = null
        continue
      }
      pieza(llenos, n++, p, PEANA, { y: -2.4, ancho: LADO * 2.5, alto: 2.4, fondo: LADO * 1.35 })
      // Al llegar al Ayuntamiento, todas como siempre y sin el marco: ya no se mira de dónde partía.
      const ayto = todos() && cuento.paso === 3
      const va = ayto ? 0 : paso(p)
      for (const k of ['real', 'central']) {
        const alto = metros(p.v[k])
        // Al bajar hasta cero se queda sin bloques: el último de antes ya es de otra pieza.
        delete p.ultimo[k]
        // La junta va debajo de cada bloque: el último acaba justo en su importe.
        for (let b = 0; b * ALTO < alto; b++) {
          const y = Math.min(b * ALTO + (b ? JUNTA : 0), alto - 0.05)
          const hasta = Math.min((b + 1) * ALTO, alto)
          const nuevo =
            va &&
            k === 'central' &&
            p.partida !== null &&
            hasta > metros(p.partida) &&
            cambio(p) > NADA
          // El bloque por donde pasa el punto de partida se parte: lo de encima es lo que añadió.
          const corte = nuevo ? Math.max(y, metros(p.partida)) : hasta
          if (corte > y)
            pieza(llenos, n++, p, TONO[k], { a: lado(k), y, ancho: LADO, alto: corte - y })
          if (nuevo)
            pieza(llenos, n++, p, NUEVO, {
              a: lado(k),
              y: corte,
              ancho: LADO + 1,
              alto: hasta - corte,
            })
          p.ultimo[k] = n - 1
        }
      }
      p.marco = null
      if (p.partida !== null && !ayto) {
        const y = metros(p.partida)
        const r = LADO / 2 + 4
        p.marco = n
        for (const s of [-1, 1]) {
          // Fino mientras se cuenta: un cambio pequeño quedaba tapado por el propio marco.
          const barra = va ? { y: y - 0.5, alto: 1 } : { y: y - 2, alto: 4 }
          const largo = 2 * r + 5
          pieza(llenos, n++, p, BLANCO, {
            ...barra,
            a: lado('central'),
            b: s * r,
            ancho: largo,
            fondo: 5,
          })
          pieza(llenos, n++, p, BLANCO, {
            ...barra,
            a: lado('central') + s * r,
            ancho: 5,
            fondo: largo,
          })
        }
      }
      const [r, c] = [metros(p.v.real), metros(p.v.central)]
      p.cima = p.suelo + Math.max(r, c)
      // Mientras se cuenta lo que hizo, lo hueco es lo que se quitó a sí mismo, no la otra torre.
      if (va === 1 || (va === 2 && p.partida === null)) continue
      const quitado = va === 2
      const q = quitado ? metros(p.partida) : r
      if (quitado ? -cambio(p) < NADA : Math.abs(r - c) < ALTO / 4) continue
      const [baja, alta] = quitado
        ? ['central', 'central']
        : r < c
          ? ['real', 'central']
          : ['central', 'real']
      // Contándolo, blanco: el azul hueco sobre la torre azul no se veía, y bajar parecía dejar igual.
      pieza(huecos, h, p, va ? BLANCO : TONO[alta], {
        a: lado(baja),
        y: Math.min(q, c),
        ancho: LADO,
        alto: Math.abs(q - c),
      })
      const { position, color } = bordes.geometry.attributes
      for (let i = 0; i < canto.count; i++) {
        V.fromBufferAttribute(canto, i).applyMatrix4(O.matrix)
        position.setXYZ(h * canto.count + i, V.x, V.y, V.z)
        color.setXYZ(h * canto.count + i, K.r, K.g, K.b)
      }
      h++
    }
    cintas.pinta(enElAire())
    lleva = llenos.count = n
    huecos.count = h
    bordes.geometry.setDrawRange(0, h * canto.count)
    for (const k of ['position', 'color']) bordes.geometry.attributes[k].needsUpdate = true
    for (const q of [llenos, huecos]) {
      q.instanceMatrix.needsUpdate = true
      if (q.instanceColor) q.instanceColor.needsUpdate = true
    }
  }

  /** Lo que va al montón o sale de él, o `null` si no es el momento. */
  function enElAire() {
    if (!todos() || cuento.paso !== 2 || m.quieto) return null
    const junta = cuento.momento === 2
    return {
      junta,
      ms: desde,
      monton,
      tono: junta ? TONO.central : NUEVO,
      puntas: pares
        .filter((p) => p.partida !== null)
        .map((p) => ({ p, d: metros(p.central - p.partida) * (junta ? -1 : 1) }))
        .filter(({ d }) => d > NADA)
        .map(({ p, d }) => ({
          x: p.x + Math.cos(giro) * lado('central'),
          y: p.suelo + metros(Math.max(p.central, p.partida)),
          z: p.z - Math.sin(giro) * lado('central'),
          alto: d,
        })),
    }
  }

  /** Cuántas piezas harán falta cuando acaben de crecer. */
  const cuantas = (filas) =>
    filas.reduce(
      (s, p) =>
        s +
        5 +
        Math.ceil(metros(p.real) / ALTO + 0.01) +
        Math.ceil(metros(p.central) / ALTO + 0.01),
      0,
    )
  const llegada = (p) => p.v.real === p.va.real && p.v.central === p.va.central
  const quieta = () => posado && pares.every(llegada)

  return {
    /** Las esquinas de cada pareja, con lo más alta que llega a ser: para encuadrarlas. */
    esquinas: (id) => [
      ...(todos() ? [[monton.x, monton.y + 90, monton.z]] : []),
      ...pares
        .filter((p) => !id || p.id === id)
        .flatMap((p) =>
          [-1, 1].flatMap((i) =>
            [-1, 1].flatMap((j) =>
              [
                0,
                paso(p)
                  ? Math.max(
                      cuento.id ? 60 : 30,
                      metros(Math.max(p.real, p.central, p.partida)) * 1.08,
                    )
                  : Math.max(id ? 25 : 0, p.techo) * ALTO,
              ].map((y) => [p.x + i * LADO * 1.3, p.suelo + y, p.z + j * LADO * 1.3]),
            ),
          ),
        ),
    ],
    elegido: () => elegido,
    /** El que está solo porque se cuenta o se ha contado. */
    contado: () => cuento?.id ?? null,
    /** Si se cuentan todos a la vez. */
    todos,
    cintas: cintas.cuantas,
    piezas: () => lleva,
    /** Cuántas veces se han escrito: si no cambia, no hay nada nuevo que leer. */
    vez: () => veces,
    quieta,
    /**
     * @param {{ id: string, real: number, central: number, partida: number | null, techo?: number }[] | null} filas
     *   en céntimos; `null` las quita
     * @param {number} vale lo que vale un bloque, en euros
     */
    pon(filas, vale) {
      const cambia = vale / bloque
      bloque = vale
      desde = 0
      cuento = null
      posado = true
      if (filas && cuantas(filas) > CAPACIDAD)
        throw new Error(`[ciudad] las torres no caben: ${cuantas(filas)} piezas`)
      const antes = new Map(pares.map((p) => [p.id, p.v]))
      pares = (filas ?? []).map(({ id, real, central, partida, techo = 0 }) => {
        const { x, z } = SITIOS[id]
        const va = { real, central }
        const de = antes.get(id)
        // Al cambiar lo que vale un bloque, cada torre sigue desde la altura que tenía.
        const v = m.quieto
          ? { ...va }
          : { real: (de?.real ?? 0) * cambia, central: (de?.central ?? 0) * cambia }
        return {
          id,
          x,
          z,
          suelo: alt(x, z) + 3.4,
          partida,
          real,
          central,
          techo,
          v,
          va,
          ultimo: {},
          marco: null,
          cima: 0,
        }
      })
      if (!filas) elegido = null
      for (const q of [llenos, huecos, bordes]) q.visible = pares.length > 0
      escribe()
      m.renderer.shadowMap.needsUpdate = true
      m.pinta()
    },
    /**
     * Enseña un paso de los tres. Con 0 acaba, esté donde esté: las dos torres, con su importe.
     * @returns {boolean} si había algo que contar
     */
    cuenta(id, n) {
      const p = pares.find((x) => x.id === id)
      if (!p || p.partida === null || (!n && !cuento)) return false
      const empieza = n === 1
      cuento = { id, paso: n || 3 }
      posado = true
      desde = 0
      p.va = {
        real: n === 1 || n === 2 ? 0 : p.real,
        central: n === 1 ? p.partida : p.central,
      }
      if (empieza) p.v = { real: 0, central: 0 }
      if (m.quieto) p.v = { ...p.va }
      escribe()
      m.renderer.shadowMap.needsUpdate = true
      m.pinta()
      return true
    },
    /**
     * Todos a la vez, en cuatro momentos: de dónde partían, lo que quitó, lo que dio y el
     * Ayuntamiento. Con 0 acaba.
     * @param {number} momento
     * @param {number} [a] el acimut desde el que se va a mirar, y `aUnLado`, a cuántos metros del centro va el montón
     * @returns {boolean} si había algo que contar
     */
    cuentaTodas(momento, a = 0, aUnLado = 0) {
      if (!pares.length || (!momento && !todos())) return false
      desde = 0
      cuento = momento ? { id: null, paso: PASO[momento], momento } : null
      if (momento && (momento === 1 || !monton)) {
        const medio = (k) => pares.reduce((s, p) => s + p[k], 0) / pares.length
        monton = {
          x: medio('x') - Math.cos(a) * aUnLado,
          y:
            Math.max(...pares.map((p) => p.suelo + metros(Math.max(p.central, p.partida ?? 0)))) +
            150,
          z: medio('z') + Math.sin(a) * aUnLado,
        }
      }
      posado = m.quieto || PASO[momento] !== 2
      for (const p of pares) {
        const de = p.partida ?? p.central
        p.va = {
          real: momento && momento < 4 ? 0 : p.real,
          central: momento === 1 ? de : momento === 2 ? Math.min(de, p.central) : p.central,
        }
        if (momento === 1) p.v = { real: 0, central: 0 }
        // Lo que quita se va de golpe, con su cinta; lo que da no está hasta que llega la suya.
        if (momento === 2) p.v = { ...p.va }
        if (momento === 3 && !posado) p.va.central = p.v.central = Math.min(de, p.central)
        if (m.quieto) p.v = { ...p.va }
      }
      escribe()
      m.renderer.shadowMap.needsUpdate = true
      m.pinta()
      return true
    },
    elige(id) {
      if (id === elegido && !todos()) return
      // Si se deja a medias, vuelven todas las torres, con sus importes.
      if (cuento) {
        cuento = null
        posado = true
        for (const p of pares) p.va = { real: p.real, central: p.central }
      }
      elegido = id
      if (pares.length) escribe()
      m.pinta()
    },
    /** @param {number} ms desde la imagen anterior */
    paso(ms) {
      if (!pares.length) return
      // La subida dura segundo y medio aunque cada imagen tarde uno, como al dibujar por software.
      desde += ms
      const dt = desde > (cuento ? 3000 : 1500) ? 1 : Math.min(0.05, ms / 1000)
      const mueve = !quieta()
      if (!posado && desde >= (cuento.momento === 2 ? JUNTAR : REPARTIR)) {
        posado = true
        for (const p of pares) if (cuento.momento === 3) p.v.central = p.va.central = p.central
      }
      if (mueve)
        for (const p of pares)
          for (const k of ['real', 'central']) {
            const falta = p.va[k] - p.v[k]
            const cerca = Math.abs(metros(falta)) < 0.2
            p.v[k] = cerca ? p.va[k] : p.v[k] + falta * Math.min(1, dt * (cuento ? 3 : 5))
          }
      if (!mueve && Math.abs(haciaDondeMira() - giro) < 0.02) return
      escribe()
      // La sombra es lo caro: una vez, cuando ya no se mueven.
      if (mueve && quieta()) m.renderer.shadowMap.needsUpdate = true
      m.pinta()
    },
    /**
     * Lo que se ve de verdad, leído de las piezas y no de los importes: es lo que comparan las
     * pruebas con el fichero.
     */
    lee: () =>
      pares.map((p) => {
        const techo = (i, medio = 1) => {
          llenos.getMatrixAt(i, O.matrix)
          O.matrix.decompose(V, O.quaternion, O.scale)
          return Math.round((V.y - p.suelo + O.scale.y * medio) * 1000) / 1000
        }
        const de = (k) => {
          const i = p.ultimo[k]
          if (i === undefined) return { alto: 0, color: null }
          llenos.getColorAt(i, K)
          return { alto: techo(i), color: `#${K.getHexString()}` }
        }
        return {
          id: p.id,
          real: de('real'),
          central: de('central'),
          partida: p.marco === null ? null : techo(p.marco, 0.5),
        }
      }),
    /** Cada par en la pantalla: dónde acaba, y qué ocupa. `x: null` si está detrás. */
    enPantalla(w, h) {
      const tan = 2 * Math.tan((cam.fov * Math.PI) / 360)
      return pares.map((p) => {
        const media = (LADO * 1.1 * h) / (cam.position.distanceTo(V.set(p.x, p.cima, p.z)) * tan)
        const en = (y) => {
          V.set(p.x, y, p.z).project(cam)
          return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * h, V.z < 1]
        }
        const [, pie] = en(p.suelo)
        const [x, y, delante] = en(p.cima)
        return { id: p.id, x: delante ? x : null, y, i: x - media, d: x + media, s: y, f: pie }
      })
    },
    /** El montón en la pantalla mientras se cuenta lo que cambió, y si ya se ve. */
    monton(w, h) {
      if (!enElAire()) return null
      V.set(monton.x, monton.y, monton.z).project(cam)
      return {
        x: ((V.x + 1) / 2) * w,
        y: ((1 - V.y) / 2) * h,
        seVe: cuento.momento === 2 ? desde > 1300 : desde < 1900,
      }
    },
    /** El par al que apunta el rayo: el de delante, si hay varios. */
    toca(ray) {
      let mejor = null
      let cerca = Infinity
      const caja = new THREE.Box3()
      const r = LADO * 1.2
      for (const p of pares) {
        if (cuento?.id && cuento.id !== p.id) continue
        caja.min.set(p.x - r, p.suelo - 5, p.z - r)
        caja.max.set(p.x + r, p.cima, p.z + r)
        if (!ray.ray.intersectBox(caja, V)) continue
        const d = V.distanceTo(ray.ray.origin)
        if (d < cerca) [mejor, cerca] = [p.id, d]
      }
      return mejor
    },
  }
}

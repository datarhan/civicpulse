import * as THREE from 'three'

/**
 * El dinero que el modelo cambió de servicio, a la vista: lo que quitó sale de sus torres y se
 * junta en un montón; después el montón se reparte entre los que subió. Nunca las dos cosas a la
 * vez ni una cinta de un servicio a otro: los datos dicen cuánto quitó y cuánto dio, no quién
 * pagó a quién.
 *
 * El grueso de cada cinta es su importe, pero a una escala suya, mayor que la de las torres: con
 * la de las torres no se vería. La ficha lo dice.
 */
/** Lo que tardan, en milisegundos: en juntarse en el montón y en llegar a su torre. */
export const JUNTAR = 3600
export const REPARTIR = 2800
const TRAMOS = 36
const GRUESO = 4
/** Más cintas a la vez que servicios no puede haber. */
const CINTAS = 15

const suave = (t) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

export function creaCintas(esc) {
  const malla = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ fog: false }),
    TRAMOS * CINTAS + 1,
  )
  malla.frustumCulled = false
  malla.visible = false
  esc.add(malla)
  const O = new THREE.Object3D()
  const [P, Q] = [new THREE.Vector3(), new THREE.Vector3()]

  return {
    /**
     * @param {object | null} o `null` las quita
     * @param {boolean} o.junta si va al montón; si no, sale de él
     * @param {number} o.ms desde que empezó
     * @param {{ x: number, y: number, z: number, alto: number }[]} o.puntas lo alto de cada torre, y lo que cambia en metros de la escena
     * @param {{ x: number, y: number, z: number }} o.monton
     * @param {THREE.Color} o.tono
     */
    pinta(o) {
      let n = 0
      const pon = () => {
        O.updateMatrix()
        malla.setMatrixAt(n, O.matrix)
        malla.setColorAt(n++, o.tono)
      }
      if (o) {
        const { junta, ms, puntas, monton: M } = o
        // De dónde a dónde se ve la cinta: 0 en su torre, 1 en el montón.
        const [de, a] = junta
          ? [suave((ms - 1700) / (JUNTAR - 1700)), suave(ms / 2200)]
          : [1 - suave(ms / REPARTIR), 1]
        const en = (p, q, v) => {
          const s = q * q * (3 - 2 * q)
          // Sale hacia arriba y llega de lado.
          return v.set(
            p.x + (M.x - p.x) * s,
            p.y + (M.y - p.y) * Math.sin((q * Math.PI) / 2),
            p.z + (M.z - p.z) * s,
          )
        }
        if (a > de)
          for (const p of puntas) {
            const grueso = p.alto * GRUESO
            for (let i = 0; i < TRAMOS; i++) {
              en(p, de + ((a - de) * i) / TRAMOS, P)
              en(p, de + ((a - de) * (i + 1)) / TRAMOS, Q)
              O.position.copy(P).add(Q).multiplyScalar(0.5)
              O.scale.set(grueso, grueso, P.distanceTo(Q) + grueso * 0.3)
              O.lookAt(Q)
              pon()
            }
          }
        // El montón crece con lo que llega y mengua con lo que sale.
        const total = puntas.reduce((s, p) => s + p.alto, 0)
        const lleno = junta ? suave((ms - 1000) / (JUNTAR - 1000)) : 1 - suave(ms / 2500)
        const lado = Math.cbrt(total * GRUESO) * 22 * Math.cbrt(lleno)
        if (lado > 1) {
          O.position.set(M.x, M.y, M.z)
          O.rotation.set(0, 0, 0)
          O.scale.setScalar(lado)
          pon()
        }
        malla.instanceMatrix.needsUpdate = true
        if (malla.instanceColor) malla.instanceColor.needsUpdate = true
      }
      malla.count = n
      malla.visible = n > 0
    },
    /** Cuántas piezas se ven. */
    cuantas: () => malla.count,
  }
}

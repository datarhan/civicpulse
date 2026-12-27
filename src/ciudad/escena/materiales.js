import * as THREE from 'three'

/**
 * Lo que comparten todos los materiales: la noche, el tiempo y el gris que apaga la
 * ciudad cuando se enciende un servicio.
 *
 * El azar de los dibujos se lee de una textura en vez de calcularse en cada píxel:
 * pintar el suelo era lo más caro en el teléfono.
 */
export function creaMateriales() {
  const TN = (() => {
    const n = 256,
      d = new Uint8Array(n * n)
    let s = 4711
    for (let i = 0; i < d.length; i++) {
      s = (s * 16807) % 2147483647
      d[i] = (s >> 8) & 255
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RedFormat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    return t
  })()
  const U = {
    tn: { value: TN },
    tp: { value: null },
    solDir: { value: new THREE.Vector3(1, 1, 0) },
    cieloC: { value: new THREE.Color('#9fc4dc') },
    noche: { value: 0 },
    tiempo: { value: 0 },
    gris: { value: 0 },
    agua: { value: new THREE.Color('#2f7f96') },
    tl: { value: null },
    nue: { value: 1e9 },
    alza: { value: 1 },
  }
  /** `userData.luce` a 1 deja el material en su color aunque la ciudad esté apagada. */
  function conGris(m) {
    m.userData.luce = { value: 0 }
    m.onBeforeCompile = (s) => {
      s.uniforms.grisCiudad = U.gris
      s.uniforms.luce = m.userData.luce
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float grisCiudad, luce;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n{ float gris = grisCiudad * (1. - luce);' + GRIS + '}',
        )
    }
    return m
  }
  return { U, conGris }
}

export const GRIS =
  '\n{ float l=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.44,.46)*(.35+l*1.5),gris); }'

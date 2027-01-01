import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { esParque } from './mundo'
import { dentro } from './trazado'

const TECLAS = {
  arrowup: [0, -1],
  w: [0, -1],
  arrowdown: [0, 1],
  s: [0, 1],
  arrowleft: [-1, 0],
  a: [-1, 0],
  arrowright: [1, 0],
  d: [1, 0],
}

/** La cámara: arrastrar, vuelos y teclas. Cualquier gesto del lector corta el vuelo. */
export function creaCamara(m) {
  const { cam, renderer, alt, CENTRO, celda, suelo, lugares, movil, quieto, luz, est, caja } = m
  const lienzo = renderer.domElement
  const punto = (x, z) => new THREE.Vector3(x, alt(x, z), z)
  const CASCO = movil
    ? [punto(-480, -3680), 640, -1.15, 1.02]
    : [punto(-440, -3690), 520, -1.15, 1.12]
  const corta = new AbortController()
  const oye = (que, el, f, o) => el.addEventListener(que, f, { signal: corta.signal, ...o })

  /* La rueda mueve la página hasta que se hace clic en la ciudad. Va antes que
     MapControls, que se queda con todas. */
  let dentroDeLaCiudad = false
  oye('pointerdown', lienzo, () => (dentroDeLaCiudad = true), { capture: true })
  oye('pointerleave', lienzo, (e) => {
    if (e.pointerType === 'mouse') dentroDeLaCiudad = false
  })
  oye(
    'wheel',
    lienzo,
    (e) => {
      if (!dentroDeLaCiudad && !e.ctrlKey && !e.metaKey) e.stopImmediatePropagation()
    },
    { capture: true, passive: true },
  )

  const ctl = new MapControls(cam, lienzo)

  /* Con el dedo, lo mismo: pasar de largo desplaza la página hasta que se toca la ciudad, y al
     tocar fuera o perderla de vista vuelve a ser así. MapControls pone `none` al crearse. */
  let suya = false
  const ponSuya = (v) => {
    suya = v
    lienzo.style.touchAction = v ? 'none' : 'pan-y'
  }
  ponSuya(false)
  let dedo = null
  const esDedo = (e) => e.pointerType === 'touch' || e.pointerType === 'pen'
  oye('pointerdown', lienzo, (e) => {
    if (esDedo(e)) dedo = e.isPrimary === false ? null : [e.clientX, e.clientY]
  })
  oye('pointerup', lienzo, (e) => {
    if (!esDedo(e)) return
    if (dedo && Math.hypot(e.clientX - dedo[0], e.clientY - dedo[1]) <= 5) ponSuya(true)
    dedo = null
  })
  oye('pointercancel', lienzo, (e) => {
    if (esDedo(e) && dedo && !suya) m.alRozar?.()
    dedo = null
  })
  const marco = caja.closest('.cp-ciudad__marco') ?? caja
  oye('pointerdown', document, (e) => {
    if (suya && !marco.contains(e.target)) ponSuya(false)
  })
  const alSalir =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver((L) => L.at(-1).intersectionRatio < 0.4 && ponSuya(false), {
          threshold: [0, 0.4],
        })
  alSalir?.observe(lienzo)

  ctl.enableDamping = !quieto
  ctl.dampingFactor = 0.1
  ctl.minPolarAngle = 0.35
  ctl.maxPolarAngle = 1.27
  ctl.minDistance = 42
  ctl.maxDistance = 13500
  ctl.zoomToCursor = true

  const dist = () => cam.position.distanceTo(ctl.target)
  let vuelo = null
  let espera = 0
  // Un dedo que sólo pasa no corta el vuelo; si arrastra de lado, mueve la ciudad y sí.
  oye('pointerdown', lienzo, (e) => (!esDedo(e) || suya || !dedo) && (vuelo = null))
  oye('pointermove', lienzo, (e) => {
    if (esDedo(e) && dedo && Math.abs(e.clientX - dedo[0]) > 8) vuelo = null
  })
  oye('wheel', lienzo, () => (vuelo = null), { passive: true })

  function pone(t, d, a, p) {
    ctl.target.copy(t)
    cam.position.set(
      t.x + d * Math.sin(p) * Math.sin(a),
      t.y + d * Math.cos(p),
      t.z + d * Math.sin(p) * Math.cos(a),
    )
  }
  function vista(t, d, a, p) {
    vuelo = null
    pone(t, d, a, p)
    ctl.update()
    sombra()
    m.pinta()
  }
  function vuela(t, d, a, p, ms = 1100) {
    const v = cam.position.clone().sub(ctl.target)
    const d0 = v.length()
    const a0 = Math.atan2(v.x, v.z)
    const p0 = Math.acos(v.y / d0)
    if (quieto) return vista(t, d, a ?? a0, p ?? p0)
    const giro = (a ?? a0) - a0
    vuelo = {
      t0: performance.now(),
      ms,
      t: ctl.target.clone(),
      t1: t.clone(),
      d0,
      d1: d,
      a0,
      da: Math.atan2(Math.sin(giro), Math.cos(giro)),
      p0,
      p1: p ?? p0,
      s: 0,
    }
  }
  function pasoVuelo(n) {
    const f = vuelo
    const k = Math.min(1, Math.max(0, (n - f.t0) / f.ms))
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2
    pone(
      f.t.clone().lerp(f.t1, e),
      Math.exp(Math.log(f.d0) + (Math.log(f.d1) - Math.log(f.d0)) * e),
      f.a0 + f.da * e,
      f.p0 + (f.p1 - f.p0) * e,
    )
    if (n - f.s > 260 || k === 1) {
      f.s = n
      sombra()
    }
    if (k === 1) vuelo = null
    m.pinta()
  }

  /** El sol sigue a lo que se mira: la sombra tiene los mismos puntos cerca y lejos. */
  function sombra() {
    const r = Math.min(3800, dist() * 0.62 + 120)
    const { sol, dirSol } = luz
    sol.position.copy(ctl.target).add(dirSol)
    sol.target.position.copy(ctl.target)
    const c = sol.shadow.camera
    c.left = c.bottom = -r
    c.right = c.top = r
    c.near = 100
    c.far = 12000
    c.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
  }
  ctl.addEventListener('change', () => {
    m.pinta()
    clearTimeout(espera)
    espera = setTimeout(() => {
      sombra()
      m.pinta()
    }, 140)
  })

  /* Las teclas sólo mueven la ciudad cuando tiene el foco: si no, desplazan la página. */
  const pulsadas = new Set()
  oye('keydown', caja, (e) => {
    const k = e.key.toLowerCase()
    if (!TECLAS[k] || e.metaKey || e.ctrlKey || e.altKey || e.target !== caja) return
    vuelo = null
    pulsadas.add(k)
    e.preventDefault()
  })
  oye('keyup', window, (e) => pulsadas.delete(e.key.toLowerCase()))
  oye('blur', window, () => pulsadas.clear())
  oye('blur', caja, () => pulsadas.clear())
  function teclas(dt) {
    if (!pulsadas.size) return
    const v = cam.position.clone().sub(ctl.target)
    const a = Math.atan2(v.x, v.z)
    const q = dist() * 0.9 * dt
    let x = 0
    let z = 0
    for (const k of pulsadas) {
      x += TECLAS[k][0]
      z += TECLAS[k][1]
    }
    const X = (x * Math.cos(a) + z * Math.sin(a)) * q
    const Z = (-x * Math.sin(a) + z * Math.cos(a)) * q
    ctl.target.x += X
    ctl.target.z += Z
    cam.position.x += X
    cam.position.z += Z
    m.pinta()
  }

  /** La cámara no entra en una casa ni bajo el suelo. */
  function noAtraviesa() {
    let s = alt(cam.position.x, cam.position.z) + 3.2
    if (cam.position.y < s + 90)
      for (const [a, b] of [
        [0, 0],
        [4, 0],
        [-4, 0],
        [0, 4],
        [0, -4],
      ]) {
        const x = cam.position.x + a
        const z = cam.position.z + b
        for (const e of celda.en(x, z))
          if (e.top + 3 > s && e.y <= est.y && dentro(x, z, e.p)) s = e.top + 3
      }
    if (cam.position.y < s) {
      cam.position.y = s
      cam.lookAt(ctl.target)
      m.pinta()
    }
  }

  function paso(dt) {
    if (vuelo) pasoVuelo(performance.now())
    else teclas(dt)
    ctl.maxPolarAngle = 1.27 + 0.22 * Math.max(0, Math.min(1, (420 - dist()) / 340))
    ctl.update()
    noAtraviesa()
    const falta = alt(ctl.target.x, ctl.target.z) - ctl.target.y
    if (Math.abs(falta) > 0.5) {
      ctl.target.y += falta * 0.2
      cam.position.y += falta * 0.2
      m.pinta()
    }
  }

  const escala = (k) =>
    vuela(
      ctl.target.clone(),
      Math.max(ctl.minDistance, Math.min(ctl.maxDistance, dist() * k)),
      undefined,
      undefined,
      350,
    )
  const SITIOS = {
    casco: () => vuela(...CASCO),
    todo: () =>
      vuela(new THREE.Vector3(0, 120, -250), movil ? 13000 : 9000, -0.35, movil ? 1.0 : 1.2, 1600),
    acerca: () => escala(0.68),
    aleja: () => escala(1.47),
  }

  /** A los sitios encendidos más cercanos al casco. */
  function vuelaA(servicio, donde) {
    const L =
      donde === 'lugares'
        ? lugares.filter((l) => l.servicio === servicio).map((l) => l.punto)
        : donde === 'parques'
          ? suelo
              .filter((s) => esParque(s.c) && (s.q[1] - s.q[0]) * (s.q[3] - s.q[2]) > 1500)
              .map((s) => [(s.q[0] + s.q[1]) / 2, (s.q[2] + s.q[3]) / 2])
          : []
    if (!L.length) return
    const lejos = (p) => Math.hypot(p[0] - CENTRO.x, p[1] - CENTRO.z)
    L.sort((a, b) => lejos(a) - lejos(b))
    const N = L.filter((p) => Math.hypot(p[0] - L[0][0], p[1] - L[0][1]) < 420).slice(0, 3)
    const x = N.reduce((s, p) => s + p[0], 0) / N.length
    const z = N.reduce((s, p) => s + p[1], 0) / N.length
    const r = Math.max(...N.map((p) => Math.hypot(p[0] - x, p[1] - z)))
    vuela(punto(x, z), Math.max(460, Math.min(1500, r * 2.6 + 380)), undefined, 0.95)
  }

  /** @param entrada una vista guardada, o nada: la primera vez baja volando al casco */
  function empieza(entrada) {
    if (entrada) {
      ctl.target.fromArray(entrada.mira)
      cam.position.fromArray(entrada.desde)
      ctl.update()
      sombra()
    } else if (quieto) vista(...CASCO)
    else {
      vista(CASCO[0], CASCO[1] * 2.1, CASCO[2] - 0.75, 0.92)
      vuela(...CASCO, 5200)
    }
  }

  return {
    ctl,
    dist,
    sombra,
    paso,
    empieza,
    vuelaA,
    vista: (x, z, d, a, p) => vista(punto(x, z), d, a, p),
    vuela: (x, z, d, a, p) => vuela(punto(x, z), d, a, p, 1500),
    /** Vuela hasta una posición, mirando con ese acimut y esa inclinación. */
    vuelaDesde([x, y, z], a, p) {
      const [i, k] = [Math.sin(p) * Math.sin(a), Math.sin(p) * Math.cos(a)]
      // Se mira a un punto del suelo: si no, al llegar la cámara baja o sube hasta él.
      const mira = new THREE.Vector3(x, 100, z)
      let d = 0
      for (let n = 0; n < 12; n++) {
        d = (y - mira.y) / Math.cos(p)
        mira.set(x - d * i, mira.y, z - d * k)
        mira.y += (alt(mira.x, mira.z) - mira.y) / 2
      }
      d = (y - mira.y) / Math.cos(p)
      vuela(mira.set(x - d * i, mira.y, z - d * k), d, a, p, 1800)
    },
    /** Un vuelo largo, no un paso de acercar o alejar. */
    viajando: () => vuelo?.ms > 1000,
    /** Vuelve a una vista guardada, volando. */
    vuelve({ mira, desde }) {
      const t = new THREE.Vector3(...mira)
      const v = new THREE.Vector3(...desde).sub(t)
      vuela(t, v.length(), Math.atan2(v.x, v.z), Math.acos(v.y / v.length()), 1500)
    },
    enfoca: (sitio) => SITIOS[sitio]?.(),
    volando: () => !!vuelo,
    guarda: () => ({ mira: ctl.target.toArray(), desde: cam.position.toArray() }),
    destruye() {
      clearTimeout(espera)
      alSalir?.disconnect()
      corta.abort()
      ctl.dispose()
    },
  }
}

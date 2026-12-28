/**
 * Mide un teléfono de verdad durante tres minutos y manda los tiempos al servidor de
 * casa, que da el veredicto. No llega a ninguna página publicada: sólo existe si se
 * compila con VITE_CIUDAD_MEDIDOR=true, y `tests/ciudad-peso.test.ts` lo vigila.
 */

/** Nanosegundos por vuelta de una cuenta sencilla. Con http, Safari pasa de 1 a más de 10. */
const MOTOR = 12
const MARCA = 'puerta-en-marcha'
const CENTRO = [-560, -3560]
const RADIO = 240

export function mide({ m, api, anio }) {
  const { renderer, camara, est, vida } = m
  const gl = renderer.getContext()
  const SEG = Math.max(8, Number(new URLSearchParams(location.search).get('segundos')) || 180)
  const med = { marcos: [], oculta: false, perdida: false, reposo: 0, motor: motor(), dibujos: 0 }
  const info = {
    nivel: 'pagina',
    gpu: String(
      gl.getParameter(
        gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER,
      ),
    ),
    pantalla: [innerWidth, innerHeight, devicePixelRatio],
    lienzo: [renderer.domElement.width, renderer.domElement.height],
    carga: performance.now(),
    navegador: navigator.userAgent,
  }
  const { comp } = m.efectos
  const pinta = comp.render.bind(comp)
  comp.render = (...a) => {
    med.dibujos++
    pinta(...a)
  }

  const caja = document.createElement('section')
  caja.className = 'cp-medidor'
  caja.style.cssText =
    'position:fixed;z-index:9999;left:12px;right:12px;bottom:12px;padding:16px;border-radius:var(--r-card);background:#161b24;color:#fff;font-size:var(--fs-body);line-height:1.45'
  document.body.append(caja)
  const di = (...lineas) =>
    caja.replaceChildren(
      ...lineas.map((l) => Object.assign(document.createElement('p'), { textContent: l })),
    )
  const marca = (v) => {
    try {
      if (v) sessionStorage.setItem(MARCA, v)
      else sessionStorage.removeItem(MARCA)
    } catch {
      /* navegación privada */
    }
  }

  let acabado = false
  let enMarcha = false
  async function entrega() {
    if (acabado) return
    acabado = true
    marca(null)
    med.nitidez = renderer.getPixelRatio()
    di('Enviando…')
    try {
      const r = await fetch('/resultado', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...info, medida: med }),
      })
      if (!r.ok) throw new Error(String(r.status))
      di(...(await r.text()).split('\n'), 'Enviado al Mac.')
    } catch {
      const s = med.marcos.reduce((a, b) => a + b, 0) / 1000
      di(
        `Media: ${(med.marcos.length / s).toFixed(1)} imágenes por segundo.`,
        'No he podido enviarlo: haz una captura de esta pantalla.',
      )
    }
  }

  const durante = (ms, cada) =>
    new Promise((ok) => {
      let antes = 0
      let t = 0
      const f = (n) => {
        if (acabado) return
        if (antes) {
          t += n - antes
          cada?.(n - antes, t)
        }
        antes = n
        if (t >= ms) ok()
        else requestAnimationFrame(f)
      }
      requestAnimationFrame(f)
    })
  /** Imágenes por segundo sin dibujar nada: lo máximo que da el teléfono ahora mismo. */
  async function reposo() {
    const gente = est.vida
    est.vida = false
    let n = 0
    let s = 0
    await durante(600)
    await durante(2000, (dt) => {
      n++
      s += dt
    })
    est.vida = gente
    return (n / s) * 1000
  }

  let ang = 2
  const enCirculo = () => [CENTRO[0] + RADIO * Math.cos(ang), CENTRO[1] + RADIO * Math.sin(ang)]
  const alInicio = () => {
    ang = 2
    camara.vista(...enCirculo(), 640, -1.15, 1.02)
  }
  function paseo(dt) {
    ang += (40 * dt) / 1000 / RADIO
    const { target } = camara.ctl
    const [x, z] = enCirculo()
    const [dx, dz] = [x - target.x, z - target.z]
    target.x += dx
    target.z += dz
    m.cam.position.x += dx
    m.cam.position.z += dz
  }

  async function corre() {
    enMarcha = true
    marca('en marcha')
    di('Preparando…')
    caja.scrollIntoView?.()
    med.reposo = await reposo()
    // Con tráfico y gente, que es lo que más cuesta y cualquiera puede encender.
    api.ponCapas({ inundacion: false, vida: true })
    vida.mueve(0)
    alInicio()
    await durante(3000)
    med.dibujos = 0
    let hecho = 0
    let dicho = -1
    const tramo = (ms, mueve) =>
      durante(ms, (dt) => {
        med.marcos.push(Math.round(dt * 10) / 10)
        hecho += dt
        const q = Math.max(0, Math.ceil(SEG - hecho / 1000))
        if (q !== dicho) di(`Midiendo, no toques la pantalla: faltan ${(dicho = q)} s`)
        mueve?.(dt)
      })
    const T = SEG * 1000
    await tramo(T / 3, paseo)
    api.enfoca('todo')
    await tramo(T / 6)
    alInicio()
    let reloj = 0
    let a = 2014
    api.ponAnio(a)
    await tramo(T / 6, (dt) => {
      reloj += dt
      if (reloj < 1400 || a >= 2025) return
      reloj = 0
      api.ponAnio(++a)
    })
    api.ponAnio(anio)
    alInicio()
    await tramo(T / 3, paseo)
    const { dibujos } = med
    med.reposoFin = await reposo()
    med.dibujos = dibujos
  }

  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (document.hidden || !enMarcha) return
    med.perdida = true
    entrega()
  })
  document.addEventListener('visibilitychange', () => {
    if (!enMarcha || acabado) return
    med.oculta = true
    marca('oculta')
    if (!document.hidden) entrega()
  })

  let habia = null
  try {
    habia = sessionStorage.getItem(MARCA)
  } catch {
    /* navegación privada */
  }
  if (habia) {
    med[habia === 'oculta' ? 'oculta' : 'perdida'] = true
    entrega()
    return
  }
  if (med.motor > MOTOR) {
    di('El navegador no está acelerando la página: ábrela con la dirección que empieza por https.')
    return
  }
  di(
    'Prueba de velocidad. Pon el bloqueo automático en 5 minutos, quita el bajo consumo y desenchufa el cargador.',
    `Dura unos ${Math.ceil((SEG + 10) / 60)} minutos. La ciudad se mueve sola: no toques la pantalla.`,
  )
  const boton = document.createElement('button')
  boton.textContent = 'Empezar'
  boton.style.cssText =
    'width:100%;min-height:52px;border:0;border-radius:var(--r-input);background:#f0b44c;color:#221700;font-weight:600'
  boton.onclick = async () => {
    document.querySelector('.cp-ciudad__marco')?.scrollIntoView({ block: 'start' })
    await corre()
    entrega()
  }
  caja.append(boton)
}

function motor() {
  const f = (n) => {
    let x = 1
    for (let i = 0; i < n; i++) {
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
      x = (x + i) | 0
    }
    return x
  }
  let mejor = Infinity
  for (let k = 0; k < 8; k++) {
    const t = performance.now()
    f(4e6)
    mejor = Math.min(mejor, (performance.now() - t) / 4)
    if (k > 1 && mejor > 40) break
  }
  return mejor
}

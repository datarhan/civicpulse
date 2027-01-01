import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DIA, estado, hhmm, salidas, siguiente, vispera } from '../dia'
import { apagado, TONO_LINEA, TONO_TAREA } from '../tonos-dia'
import { ANCHO } from './calles'
import { gentio, puerta, seVan } from './entrada'
import { FLOTA } from './flota'
import { caj, cil } from './piezas'
import { callesDeZona, creaCamino, creaViajes, enElMapa, hayCamiones, luzDe } from './viajes'

/** Cuánto ocupa cada tarea del ancho de la calle: dos en la misma se ven a franjas, sin mezclar. */
const FRANJA = { limpieza: 1.9, poda: 1, enseres: 0.42 }
const TAREAS = Object.keys(FRANJA)
const CAMIONES = 8
/** Desde aquí las franjas se mezclan en un color que no está en la leyenda. */
const LEJOS = 2000
/** El asfalto, y cuánto de él lleva el color de una calle mirada de cerca. */
const ASFALTO = new THREE.Color('#565960')
const MEZCLA = 0.78
/** La estación del casco. */
const ESTACION = '186'

/**
 * Un día con los horarios publicados: trenes y autobuses en su parada a su hora, las calles a
 * las que hoy les toca y los sitios abiertos. Los camiones y la gente son ilustración.
 */
export function creaDia(m, alReloj) {
  const { esc, alt, altV, via9, en9, luz, est, quieto } = m
  const O = new THREE.Object3D()
  const K = new THREE.Color()
  const grupo = new THREE.Group()
  grupo.visible = false
  esc.add(grupo)

  const flota = (piezas, n) => {
    const x = new THREE.InstancedMesh(
      mergeGeometries(piezas),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        emissive: '#ffffff',
        emissiveIntensity: 0.08,
      }),
      n,
    )
    x.frustumCulled = false
    x.count = 0
    grupo.add(x)
    return x
  }
  const ruedas = (a, b) =>
    [a, b].flatMap((x) => [1.2, -1.2].map((z) => caj(x, 0, z, 1.1, 0.9, 0.4, '#17181b')))
  const bus = flota(
    [
      caj(0, 0.4, 0, 11.6, 1.2, 2.6, '#ffffff'),
      caj(0, 1.6, 0, 11.5, 1.1, 2.5, '#1f2c36'),
      caj(0, 2.7, 0, 11.6, 0.6, 2.6, '#ffffff'),
      caj(5.82, 0.7, 0, 0.1, 0.4, 2, '#fff7d0'),
      caj(-5.82, 0.7, 0, 0.1, 0.4, 2, '#d21f1f'),
      ...ruedas(-3.7, 3.7),
    ],
    FLOTA.bus,
  )
  const tren = flota(
    [
      caj(0, 0.5, 0, 14.6, 1.1, 2.7, '#d3222a'),
      caj(0, 1.6, 0, 14.5, 1.2, 2.64, '#1f2c36'),
      caj(0, 2.8, 0, 14.6, 0.7, 2.7, '#f4f4f4'),
    ],
    FLOTA.tren * 4,
  )
  const camion = flota(
    [
      caj(-1.2, 0.8, 0, 6.4, 2.7, 2.5, '#ffffff'),
      caj(3.1, 0.5, 0, 2, 2.4, 2.4, '#eef1f2'),
      caj(3.7, 1.6, 0, 0.9, 0.9, 2.42, '#1f2c36'),
      caj(3, 2.95, 0, 0.5, 0.35, 1.4, '#ffab1a'),
      ...ruedas(-3, 2.8),
    ],
    CAMIONES,
  )
  const FOCOS = 24
  const focos = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(9, 9, 1, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffcf5a',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    FOCOS,
  )
  focos.frustumCulled = false
  focos.count = 0
  grupo.add(focos)

  // ── lo que llega con los ficheros ──
  let datos = null
  let viajes = null
  let zonas = new Map()
  let centros = []
  let lineas = []
  let postes = null
  const cintas = new Map()
  const deEsteDia = [] // lo que se rehace si cambian los ficheros

  const plana = (calles, ancho, sube, color, opacidad, encima) => {
    const q = m.calles.cinta(
      () => true,
      ancho,
      () => sube,
      color,
      0,
      calles,
    )
    q.material.dispose()
    q.material = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      fog: false,
      transparent: opacidad < 1,
      opacity: opacidad,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -20 * encima,
    })
    q.castShadow = q.receiveShadow = q.visible = false
    deEsteDia.push(q)
    return q
  }
  function vacia() {
    for (const q of deEsteDia.splice(0)) {
      q.removeFromParent()
      q.geometry.dispose()
      q.material.dispose()
      q.dispose?.()
    }
    cintas.clear()
    lineas = []
    postes = null
    centros = []
    zonas = new Map()
  }
  function carga(d) {
    vacia()
    datos = d
    proxima = { k: '', a: null }
    viajes = creaViajes(d, via9)
    const { horarios, recorridos } = d
    if (!recorridos || !horarios) return
    zonas = callesDeZona(m.calles.partidas, recorridos)
    centros = horarios.centros
      .filter((c) => c.enMapa && recorridos.centros[c.id])
      .slice(0, FOCOS)
      .map((c) => {
        const [x, y] = recorridos.centros[c.id]
        const sitio = { ...c, x, z: -y, y: alt(x, -y) + 34 }
        if (c.entradas) sitio.puerta = puerta([x, -y], m.vias, m.celda.en, ANCHO)
        return sitio
      })
    const vivas = new Set(horarios.autobuses.map((b) => b.via))
    lineas = Object.entries(recorridos.vias)
      .filter(([k]) => vivas.has(k))
      .map(([k, p], i) => {
        const { linea } = horarios.autobuses.find((b) => b.via === k)
        const suyo = linea === 'CONectametro' ? 5 : 3
        const calle = [{ c: 1, p: p.flatMap(([x, y]) => [x, -y]) }]
        return plana(calle, () => suyo / 2, 2 + i * 0.1, TONO_LINEA[linea], 0.8, 3)
      })
    const P = Object.values(recorridos.paradas).filter(([x, y]) => enElMapa(x, -y))
    postes = new THREE.InstancedMesh(
      mergeGeometries([cil(0, 0, 0, 0.25, 7, 6, '#3d444b'), caj(0, 6.4, 0, 3, 3, 0.5, '#1f6fd0')]),
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      P.length,
    )
    P.forEach(([x, y], i) => {
      O.position.set(x, altV(x, -y) + 1, -y)
      O.scale.setScalar(1)
      O.rotation.set(0, -1.15, 0)
      O.updateMatrix()
      postes.setMatrixAt(i, O.matrix)
    })
    postes.frustumCulled = false
    esc.add(postes)
    deEsteDia.push(postes)
  }

  // ── el reloj ──
  let dia = 1
  let min = 560
  let porSegundo = 0
  /** A qué minuto sale y se pone el sol, si lo que se ve es hoy; null en un día cualquiera. */
  let sol = null
  let ve = { transporte: true, limpieza: true, centros: true }
  let camiones = []
  let deHoy = [] // las cintas del día, de cerca y de lejos
  let suave = -1
  let dicho = 0
  let salto = 0

  function reparte() {
    for (const q of deEsteDia) q.visible = false
    camiones = []
    deHoy = []
    suave = -1
    if (!datos) return
    for (const q of [...lineas, postes]) if (q) q.visible = ve.transporte
    if (!ve.limpieza || !datos.horarios) return
    const cinta = (k, ids, tarea, ancho) => {
      if (!cintas.has(k)) {
        const n = TAREAS.indexOf(tarea)
        const calles = ids.flatMap((id) => zonas.get(id))
        const medio = (c) => (ANCHO[c] / 2) * ancho
        cintas.set(k, plana(calles, medio, 2 + n * 0.3, TONO_TAREA[tarea], 1, n))
      }
      return cintas.get(k)
    }
    const dichas = new Set()
    for (const tarea of TAREAS) {
      const suyas = datos.horarios.zonas.filter((z) => z.tarea === tarea && z.dia === dia)
      const ids = suyas.flatMap((z) => z.areas).filter((id) => zonas.get(id)?.length)
      if (!ids.length) continue
      const cerca = cinta(`${tarea}/${dia}`, ids, tarea, FRANJA[tarea])
      // De lejos, un color por zona: el primero. Los demás los lleva su rótulo.
      const solas = ids.filter((id) => !dichas.has(id))
      const lejos = solas.length
        ? tarea === 'limpieza'
          ? cerca
          : cinta(`lejos/${tarea}/${dia}`, solas, tarea, FRANJA.limpieza)
        : null
      ids.forEach((id) => dichas.add(id))
      deHoy.push({ cerca, lejos, tono: TONO_TAREA[tarea], n: TAREAS.indexOf(tarea) })
      // Sólo para la limpieza de calles: un camión dibujado invitaría a sacar un sofá.
      if (tarea === 'limpieza')
        camiones = ids.slice(0, CAMIONES).map((id) => {
          const larga = zonas.get(id).reduce((a, b) => (b.p.length > a.p.length ? b : a))
          const p = []
          for (let i = 0; i < larga.p.length; i += 2) p.push([larga.p[i], larga.p[i + 1]])
          return { camino: creaCamino(p), d: 0, v: 7 }
        })
    }
    distancia()
  }
  function distancia() {
    const lejos = m.camara.dist() > LEJOS
    for (const q of deHoy) {
      if (q.lejos !== q.cerca) q.cerca.visible = !lejos
      if (q.lejos) q.lejos.visible = q.lejos === q.cerca || lejos
    }
    const k = apagado(m.camara.dist())
    if (k === suave) return
    suave = k
    for (const { cerca, tono, n } of deHoy) {
      cerca.material.color.set(tono).lerp(ASFALTO, MEZCLA * k)
      // Y baja hasta el asfalto: más alta taparía las ruedas y los pies.
      cerca.position.y = -k * (0.5 + n * 0.22)
    }
  }

  /** De lejos, un autobús a su tamaño no se vería: crece con la distancia, como en un juego. */
  const talla = () => Math.min(9, Math.max(1.9, m.camara.dist() / 420))
  const pon = (malla, i, x, y, z, giro, t, color) => {
    O.position.set(x, y, z)
    O.rotation.set(0, giro, 0)
    O.scale.setScalar(t)
    O.updateMatrix()
    malla.setMatrixAt(i, O.matrix)
    if (color) malla.setColorAt(i, K.set(color))
  }

  const vehiculos = new Map() // para que el giro siga de una imagen a otra
  let abiertos = []
  let enCalle = { bus: 0, tren: 0 }
  let puesta = 0
  function coloca(dt) {
    const T = (puesta = talla())
    distancia()
    const vivos = []
    const n = { bus: 0, tren: 0 }
    for (const { v, d, clave } of ve.transporte ? viajes.enMarcha(dia, min) : []) {
      if (n[v.clase] >= FLOTA[v.clase]) continue
      const [x, z, r] = v.camino.en(d)
      if (!enElMapa(x, z)) continue
      const nombre = v.clase === 'bus' ? v.linea.replace('Metrobús ', '') : `${v.linea} → ${v.a}`
      const q = vehiculos.get(clave) ?? { giro: r, nombre, clase: v.clase }
      vehiculos.set(clave, q)
      if (v.clase === 'bus') {
        const falta = Math.atan2(Math.sin(r - q.giro), Math.cos(r - q.giro))
        q.giro += falta * (dt ? Math.min(1, dt * 8) : 1)
        // Por su derecha.
        const [X, Z] = [x + Math.sin(q.giro) * 2.4, z + Math.cos(q.giro) * 2.4]
        pon(bus, n.bus, X, altV(x, z) + 1.3, Z, q.giro, T, TONO_LINEA[v.linea])
        Object.assign(q, { x: X, z: Z, y: altV(x, z) + T * 6 })
      } else {
        for (let i = 0; i < 4; i++) {
          const [a, b, g] = en9(d + (i - 1.5) * 15.2 * T * 0.7)
          pon(tren, n.tren * 4 + i, a, alt(a, b) + 1.4, b, g, T * 0.7)
        }
        Object.assign(q, { x, z, y: alt(x, z) + T * 5 })
      }
      n[v.clase]++
      Object.assign(q, { clave, tono: TONO_LINEA[v.linea] })
      vivos.push(q)
    }
    for (const k of vehiculos.keys()) if (!vivos.some((q) => q.clave === k)) vehiculos.delete(k)
    enCalle = n
    bus.count = n.bus
    tren.count = n.tren * 4

    camion.count = hayCamiones(min) ? camiones.length : 0
    camiones.forEach((c, i) => {
      c.d += c.v * dt
      if (c.d > c.camino.largo || c.d < 0) {
        c.v = -c.v
        c.d = Math.max(0, Math.min(c.camino.largo, c.d))
      }
      const [x, z, r] = c.camino.en(c.d)
      pon(
        camion,
        i,
        x,
        altV(x, z) + 1.6,
        z,
        r + (c.v < 0 ? Math.PI : 0),
        T * 0.9,
        TONO_TAREA.limpieza,
      )
    })

    // ── colegios: la misma gente en todos, a la hora que publica cada uno ──
    est.puertas = (ve.centros ? centros : [])
      .filter((c) => c.puerta)
      .map((c) => ({
        ...c.puerta,
        g: gentio(c.entradas, dia, min),
        van: seVan(c.entradas, dia, min),
      }))
    est.escolar = est.puertas.some((p) => p.g > 0)

    abiertos = centros.map((c) => estado(c.tramos, !!c.siempre, dia, Math.floor(min)).abierto)
    let f = 0
    if (ve.centros)
      centros.forEach((s, i) => {
        if (!abiertos[i]) return
        const g = gentio(s.entradas, dia, min)
        const ancho = Math.max(1, T / 3) * (1 + g * 0.8)
        O.position.set(s.x, s.y - 14, s.z)
        O.rotation.set(0, 0, 0)
        O.scale.set(ancho, 42 + T * 8, ancho)
        O.updateMatrix()
        focos.setMatrixAt(f++, O.matrix)
      })
    focos.count = f
    for (const q of [bus, tren, camion, focos]) {
      q.instanceMatrix.needsUpdate = true
      if (q.instanceColor) q.instanceColor.needsUpdate = true
    }
    m.vida.escuela(quieto ? 0 : dt, T)
    rotula(vivos)
  }

  /** La próxima salida de la línea 9 desde el casco. Se rehace al cambiar de minuto. */
  let proxima = { k: '', a: null }
  function sale() {
    const k = `${dia} ${Math.floor(min)}`
    if (proxima.k === k) return proxima.a
    const { metro } = datos
    const del = (d) =>
      (metro?.cuadros[metro.semana[d]] ?? []).filter((v) => v.linea === 'L9').map((v) => v.paradas)
    const [a] = salidas(del(dia), del(vispera(dia)), ESTACION, Math.floor(min))
    proxima = { k, a: a ?? null }
    return proxima.a
  }

  const enPuerta = (s) => gentio(s.entradas, dia, min) > 0
  let firma = ''
  function rotula(todos) {
    // Más deprisa, un nombre que se mueve no da tiempo a leerse: queda el color de su línea.
    const vivos = porSegundo < 15 ? todos : []
    const sitios = ve.centros ? centros : []
    const tren = ve.transporte ? sale() : null
    const nueva = [
      tren,
      dia,
      ve.limpieza,
      vivos.map((v) => v.clave),
      sitios.map((s, i) => (enPuerta(s) ? 2 : abiertos[i] ? 1 : 0)).join(''),
    ].join('|')
    if (nueva === firma) return
    firma = nueva
    const marcas = vivos.map((v) => ({ ...v, sigue: v }))
    const donde = viajes.estacion(ESTACION)
    if (tren !== null && donde)
      marcas.push({
        nombre: `L9 · ${hhmm(tren)}`,
        x: donde[0],
        z: donde[1],
        y: alt(...donde) + 30,
        clase: 'estacion',
        tono: TONO_LINEA.L9,
      })
    sitios.forEach((s, i) =>
      marcas.push({
        nombre: s.nombre,
        x: s.x,
        z: s.z,
        y: s.y,
        clase: enPuerta(s) ? 'entrada' : abiertos[i] ? 'abierto' : 'cerrado',
        icono: s.servicio,
        id: s.id,
      }),
    )
    if (ve.limpieza && datos.horarios) {
      const T = new Map()
      for (const { tarea, dia: d, areas } of datos.horarios.zonas)
        for (const id of d === dia ? areas : []) {
          const a = datos.recorridos?.areas[id]
          if (!a) continue
          const [x, y] = a.p[0]
          const nuevo = { nombre: a.nombre, x, z: -y, y: alt(x, -y) + 40, clase: 'zona' }
          if (!T.has(id)) T.set(id, { ...nuevo, colores: [] })
          T.get(id).colores.push(TONO_TAREA[tarea])
        }
      marcas.push(...T.values())
    }
    m.rotulos.pon(marcas)
  }

  /** La página se entera de la hora cuatro veces por segundo como mucho. */
  function cuenta(ya) {
    const t = performance.now()
    if (!ya && t - dicho < 250) return
    dicho = t
    m.caja.dataset.reloj = `${dia} ${Math.floor(min)}`
    m.caja.dataset.enmarcha = `${enCalle.bus} ${enCalle.tren}`
    m.caja.dataset.abiertos = ve.centros
      ? centros.flatMap((c, i) => (abiertos[i] ? [c.id] : [])).join(' ')
      : ''
    alReloj?.(Math.floor(min), dia)
  }
  function repinta(dt = 0) {
    luz.ponValor(luzDe(min, sol))
    coloca(dt)
    m.pinta()
  }

  return {
    puesto: () => !!datos,
    anda: () => !!datos && porSegundo > 0,
    pon(d, cual) {
      const estaba = !!datos
      if (d !== datos) {
        if (d) carga(d)
        else {
          vacia()
          datos = null
          porSegundo = 0
          est.puertas = []
          est.escolar = false
          for (const k of ['reloj', 'enmarcha', 'abiertos']) delete m.caja.dataset[k]
        }
      }
      grupo.visible = est.dia = !!d
      firma = ''
      vehiculos.clear()
      if (!d) return estaba
      dia = cual
      reparte()
      repinta()
      cuenta(true)
      return estaba
    },
    /** Con el reloj parado, al acercarse o alejarse los vehículos siguen cambiando de tamaño. */
    reajusta() {
      if (!datos) return
      const antes = suave
      distancia()
      if (Math.abs(talla() / puesta - 1) < 0.03) {
        if (suave !== antes) m.pinta()
        return
      }
      coloca(0)
      m.pinta()
    },
    ahora: () => (datos ? { dia, min } : undefined),
    /** Al poner o quitar el tráfico hay que volver a contar las figuras. */
    repasa() {
      if (!datos) return
      coloca(0)
      m.pinta()
    },
    /**
     * @param {number | null} a la hora, o null para seguir donde está
     * @param {number} v minutos por segundo @param {[number, number] | null} [s] el sol de hoy
     */
    ponReloj(a, v, s = null) {
      porSegundo = v
      sol = s
      if (a !== null) min = a
      if (!datos) return
      if (a !== null) {
        vehiculos.clear()
        // Los rótulos seguían a los vehículos de antes.
        firma = ''
      }
      repinta()
      cuenta(true)
    },
    ponCapas(x) {
      ve = x
      firma = ''
      if (!datos) return
      reparte()
      repinta()
      cuenta(true)
    },
    paso(ms) {
      const s = Math.min(0.25, ms / 1000)
      // Quien pide menos movimiento ve la ciudad cada diez minutos, sin nada en medio.
      if (quieto) {
        salto += s
        if (salto < 1) return
        salto = 0
        min = Math.floor(min / 10) * 10 + 10
      } else min += porSegundo * s
      while (min >= DIA) {
        min -= DIA
        dia = siguiente(dia)
        reparte()
      }
      repinta(s)
      cuenta()
    },
    /** Un colegio donde entran o salen a esa hora, si se ven los centros, o null. */
    colegio: (d, a) =>
      (ve.centros && centros.find((c) => c.puerta && gentio(c.entradas, d, a) > 0)?.id) || null,
    sitio(id) {
      const s = centros.find((q) => q.id === id)
      if (!s) return null
      const G = s.puerta?.gente ?? []
      if (!G.length) return { x: s.x, z: s.z }
      // Un colegio se mira desde el lado donde caen las figuras, que si no las tapa él mismo.
      const x = G.reduce((t, q) => t + q[0], 0) / G.length
      const z = G.reduce((t, q) => t + q[1], 0) / G.length
      const puntos = [[s.x, s.y, s.z]]
      for (const [a, b] of [...G, ...s.puerta.buses]) puntos.push([a, alt(a, b) + 2, b])
      return { x, z, desde: Math.atan2(x - s.x, z - s.z), puntos }
    },
  }
}

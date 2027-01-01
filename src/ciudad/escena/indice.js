import * as THREE from 'three'
import { DONDE } from '../donde'
import { creaCalles } from './calles'
import { creaCamara } from './camara'
import { creaColumnas } from './columnas'
import { creaDia } from './dia'
import { encaja } from './encaja'
import { creaEdificios } from './edificios'
import { creaEfectos } from './efectos'
import { creaHitos } from './hitos'
import { creaLuz } from './luz'
import { creaMateriales } from './materiales'
import { ANIO_0, creaMundo } from './mundo'
import { regula } from './nitidez'
import { creaRotulos } from './rotulos'
import { creaRotulosPar } from './rotulos-par'
import { creaTerreno } from './terreno'
import { caja as limites, dentro, rejilla } from './trazado'
import { hasta, parte } from './trozos'
import { creaVida } from './vida'

/** Hueco para que la página responda entre una parte y la siguiente. */

/**
 * Dibuja la ciudad dentro de `caja`. Se resuelve con la primera imagen en pantalla.
 *
 * Nada fuera de esta carpeta sabe que hay three. Sólo pinta cuando algo cambia; con
 * el tráfico puesto, siempre que se vea.
 *
 * @param {HTMLElement} caja
 * @param {object} ficheros lo que sale de `descodifica`, más `lugares`
 * @param {object} o
 * @param {WebGL2RenderingContext} o.contexto el que ya consiguió la página
 * @param {boolean} o.movil @param {boolean} [o.software] sin tarjeta gráfica @param {boolean} o.quieto @param {boolean} [o.plano] sin relieve
 * @param {object} [o.vista] lo que devolvió `guardaVista()`
 * @param {number} o.anio @param {string | null} o.servicio @param {string} o.luz
 * @param {{ inundacion: boolean, vida: boolean }} o.capas
 * @param {(que: object | null) => void} o.alTocar @param {() => void} o.alPerderse
 * @param {(min: number, dia: number) => void} [o.alReloj] la hora, cuatro veces por segundo
 */
export async function montaCiudad(caja, ficheros, o) {
  const { movil, software, quieto, contexto } = o
  const lienzo = contexto.canvas
  const esc = new THREE.Scene()
  let renderer
  let vivo = true
  let cuadro = 0
  const alFinal = []

  /** Un respiro para la página, y la ocasión de dejarlo si el lector ya se ha ido. */
  const respira = async () => {
    await new Promise((r) => setTimeout(r))
    if (!vivo) throw new Error('la gráfica se perdió al montar la ciudad')
  }
  const seFue = (e) => {
    e.preventDefault()
    vivo = false
    o.alPerderse()
  }
  lienzo.addEventListener('webglcontextlost', seFue)

  function destruye() {
    vivo = false
    cancelAnimationFrame(cuadro)
    for (const f of alFinal.splice(0).reverse()) f()
    const texturas = new Set()
    esc.traverse((x) => {
      x.geometry?.dispose()
      x.dispose?.()
      for (const mat of [x.material].flat().filter(Boolean)) {
        if (mat.map) texturas.add(mat.map)
        mat.dispose()
      }
    })
    for (const t of texturas) t.dispose()
    renderer?.dispose()
    lienzo.removeEventListener('webglcontextlost', seFue)
    contexto.getExtension('WEBGL_lose_context')?.loseContext()
    lienzo.width = lienzo.height = 0
    lienzo.remove()
  }

  try {
    return await monta()
  } catch (e) {
    destruye()
    throw e
  }

  async function monta() {
    const m = {
      ...creaMundo(ficheros, { plano: o.plano }),
      ...creaMateriales(),
      esc,
      caja,
      movil,
      // Lo que se quita en un teléfono también se quita sin tarjeta gráfica, y más.
      ligero: movil || software,
      quieto,
      alRozar: o.alRozar,
      est: {
        y: o.anio - ANIO_0,
        vida: false,
        noche: false,
        servicio: null,
        elegido: -1,
        dia: false,
        puertas: [],
      },
    }
    const { est, U, edif } = m
    let sucio = true
    m.pinta = () => {
      sucio = true
    }

    renderer = m.renderer = new THREE.WebGLRenderer({ canvas: lienzo, context: contexto })
    const tope = software ? 0.75 : movil ? 1.5 : 2
    let nitidez = Math.min(devicePixelRatio, tope)
    renderer.setPixelRatio(nitidez)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    caja.prepend(lienzo)
    const cam = (m.cam = new THREE.PerspectiveCamera(30, 1, 10, 30000))
    esc.fog = new THREE.Fog('#b9d3dc', 2000, 9000)

    m.luz = creaLuz(m)
    await respira()
    m.terreno = creaTerreno(m)
    alFinal.push(() => {
      for (const c of m.terreno.lienzos) c.width = c.height = 0
      for (const k of ['tn', 'tp', 'tl']) U[k].value?.dispose()
    })
    await respira()
    m.calles = creaCalles(m)
    m.muelles = m.calles.muelles
    await respira()
    const { malla, fin, pinta: pintaEdificios } = (m.edificios = creaEdificios(m))
    m.celda = rejilla(40)
    for (const e of edif) if (e.a !== e.b) m.celda.pon(limites(e.p), e)
    await respira()
    m.hitos = creaHitos(m)
    Object.assign(m, { via9: m.hitos.via9, en9: m.hitos.en9 })
    await respira()
    const vida = (m.vida = creaVida(m))
    await respira()
    const trozos = troceaMallas(esc, malla, [m.terreno.terr, m.luz.cielo])
    const efectos = (m.efectos = creaEfectos(m))
    alFinal.push(efectos.destruye)
    const camara = (m.camara = creaCamara(m))
    alFinal.push(camara.destruye)
    const rotulos = (m.rotulos = creaRotulos(m))
    m.alRotulo = (id) => o.alTocar({ tipo: 'sitio', id })
    alFinal.push(rotulos.destruye)
    const columnas = creaColumnas(m)
    const rotulosPar = creaRotulosPar(m, columnas, (id) => {
      if (!est.inundada) o.alTocar({ tipo: 'par', id })
    })
    alFinal.push(rotulosPar.destruye)
    alFinal.push(() => {
      for (const k of ['torres', 'rotulos', 'fuera', 'vista']) delete caja.dataset[k]
    })
    /**
     * De dónde venía la cámara cuando voló a las torres. Vacío mientras no haya volado, y se
     * guarda con la vista: al volver a montar la ciudad, la cámara se queda donde estaba.
     */
    let venia = o.vista?.venia ?? null
    /** Lo mismo, para el día con horarios. */
    let veniaDia = o.vista?.veniaDia ?? null
    /** El colegio al que se está llegando al entrar en el día: hasta que el lector mueve algo. */
    let llegaA = null
    let dejada = null
    /** Sigue donde se dejó, metro arriba o abajo: los controles redondean. */
    const quieta = () => {
      const [a, b] = [dejada, camara.guarda()]
      return ['mira', 'desde'].every((k) => a[k].every((n, i) => Math.abs(n - b[k][i]) < 1))
    }
    function llega() {
      encuadraColegio(dia.sitio(llegaA))
      dejada = camara.guarda()
    }
    let luzPedida = o.luz
    const dia = creaDia(m, o.alReloj)
    let pendiente = false
    let conPares = false

    // ── tamaño y encuadre ──
    let margen = 0 // lo que tapa el panel, para que el centro quede a la vista
    let margenAhora = 0
    let bajo = 0
    let bajoAhora = 0
    function encuadra() {
      const [w, h] = [caja.clientWidth, caja.clientHeight]
      // El reloj del día ocupa abajo más que los años: el centro sube la mitad.
      const reloj = (est.dia ? 62 : 0) + bajoAhora
      if (Math.abs(margenAhora) > 1 || reloj) cam.setViewOffset(w, h, -margenAhora, reloj, w, h)
      else cam.clearViewOffset()
      cam.updateProjectionMatrix()
      m.pinta()
    }
    function talla() {
      const [w, h] = [caja.clientWidth, caja.clientHeight]
      if (!w || !h) return
      cam.aspect = w / h
      cam.fov = w < h ? 40 : 30
      encuadra()
      renderer.setSize(w, h, false)
      efectos.comp.setPixelRatio(nitidez)
      efectos.comp.setSize(w, h)
      efectos.foco.uniforms.px.value.set(1.6 / w, 1.6 / h)
    }
    const mide = new ResizeObserver(talla)
    mide.observe(caja)
    let seVe = true
    const mira = new IntersectionObserver(([x]) => {
      seVe = x.isIntersecting
      m.pinta()
    })
    mira.observe(caja)
    alFinal.push(() => {
      mide.disconnect()
      mira.disconnect()
    })

    // ── lo que se enciende ──
    function repasaRotulos() {
      if (dia.puesto()) return
      if (conPares) return rotulos.pon([])
      const s = est.servicio
      if (s && DONDE[s] === 'lugares')
        return rotulos.pon(
          m.lugares
            .filter((l) => l.servicio === s)
            .map((l) => ({ nombre: l.nombre, x: l.punto[0], z: l.punto[1], servicio: true })),
        )
      rotulos.pon(
        s
          ? []
          : m.hitos.HL.filter((h) => h.visible && !h.userData.mudo).map((h) => ({
              nombre: h.userData.n,
              x: h.position.x,
              z: h.position.z,
              y: h.position.y + h.userData.alto,
            })),
      )
    }
    function repasaAnio() {
      malla.geometry.setDrawRange(0, fin[est.y])
      // los trozos no heredan el tope del año
      for (const t of trozos.get(malla) ?? [])
        t.geometry.setDrawRange(0, hasta(t.geometry.index.array, fin[est.y]))
      renderer.shadowMap.needsUpdate = true
      repasaRotulos()
    }

    // ── al pasar al año siguiente, lo nuevo sube del suelo en dorado ──
    let sube = 0
    function crece(antes) {
      sube = 0
      U.nue.value = 1e9
      vida.rayos.visible = false
      if (quieto || conPares || est.y !== antes + 1 || !vida.nuevos(est.y)) return
      U.nue.value = fin[antes]
      U.alza.value = 0
      vida.rayos.visible = true
      sube = performance.now()
    }
    function pasoCrece(t) {
      if (!sube) return
      const k = Math.min(1, Math.max(0, (t - sube) / 1500))
      U.alza.value = 1 - (1 - k) ** 3
      vida.rayos.material.opacity = 0.5 * (1 - k)
      m.pinta()
      if (k < 1) return
      sube = 0
      U.nue.value = 1e9
      vida.rayos.visible = false
      renderer.shadowMap.needsUpdate = true
    }

    /** Los que se pintan de verdad: se cuentan en los trozos, no en la malla entera. */
    function dibujados() {
      const vertices = trozos
        .get(malla)
        .reduce((s, t) => s + Math.min(t.geometry.drawRange.count, t.geometry.index.count), 0)
      return edif.filter((e) => e.a < e.b && e.b <= vertices).length
    }

    /** Dónde empieza o acaba, dentro de la ciudad, algo que la página pone encima. */
    function orilla(que, lado, si) {
      const o = caja.getBoundingClientRect()
      const marco = caja.closest('.cp-ciudad__marco')
      const r = marco?.querySelector(que)?.getBoundingClientRect()
      return r?.width ? r[lado] - o[lado === 'top' || lado === 'bottom' ? 'top' : 'left'] : si
    }

    /** Un colegio con su nombre, su gente y sus autobuses, en lo que la página deja libre. */
    function encuadraColegio({ puntos, desde }) {
      const [w, h] = [caja.clientWidth, caja.clientHeight]
      const ancha = w >= 820
      const izq = ancha ? Math.max(orilla('.cp-ciudad__panel', 'right', 0), 0) : 0
      const sup = orilla('.cp-ciudad__entrada', 'bottom', orilla('.cp-ciudad__arriba', 'bottom', 0))
      const inf = Math.min(
        orilla('.cp-ciudad__linea', 'top', h),
        orilla('.cp-ciudad__reloj', 'top', h),
      )
      const abajo = ancha ? inf : Math.min(inf, orilla('.cp-ciudad__panel', 'top', h))
      // Alrededor, el sitio del rótulo: se escribe por encima de su punto.
      const hueco = [izq + 24, w - (ancha ? 170 : 24), sup + 46, Math.max(abajo - 14, sup + 130)]
      // La imagen ya está corrida por el panel y por el reloj: ver `encuadra`.
      const reloj = 62 + bajo
      const corrido = [hueco[0] - margen, hueco[1] - margen, hueco[2] + reloj, hueco[3] + reloj]
      const vista = { a: desde, p: 0.62 }
      camara.vuelaDesde(
        encaja(puntos, { ...vista, fov: cam.fov, w, h, hueco: corrido }),
        vista.a,
        vista.p,
      )
    }

    const DE_LADO = 1.27
    /** Las torres, o una, enteras y en lo que la página deja libre, con sitio para el letrero. */
    function encuadraTorres(id, p = 1.1, a = 2.3) {
      const puntos = columnas.esquinas(id)
      // En un año sin torres se deja para cuando las haya.
      pendiente = !puntos.length
      if (pendiente) return
      const [w, h] = [caja.clientWidth, caja.clientHeight]
      const ancha = w >= 820
      const panel = '#ciudad-panel, .cp-ciudad__resumen'
      const hueco = [
        (ancha ? orilla(panel, 'right', 0) : 0) + 14,
        // Los mandos salen después que la ciudad: su sitio se guarda aunque aún no estén.
        w - (ancha ? 166 : 58),
        orilla('.cp-ciudad__arriba', 'bottom', 0) + (ancha ? 40 : 44),
        Math.min(orilla('.cp-ciudad__linea', 'top', h), ancha ? h : orilla(panel, 'top', h)) - 12,
      ]
      // En el móvil la lista tapa casi todo: se encuadra para cuando se cierre.
      if (hueco[3] - hueco[2] < 90) hueco[3] = orilla('.cp-ciudad__linea', 'top', h) - 135
      hueco[3] = Math.max(hueco[3], hueco[2] + 60)
      // El encuadre ya corre la imagen hacia lo que el panel deja libre.
      const corrido = [hueco[0] - margen, hueco[1] - margen, hueco[2], hueco[3]]
      const vista = { a, p }
      camara.vuelaDesde(
        encaja(puntos, { ...vista, fov: cam.fov, w, h, hueco: corrido }),
        vista.a,
        vista.p,
      )
    }

    /**
     * Todas a la vez. En un teléfono, a lo largo de la fila y no de frente: así caben en lo ancho
     * casi al doble de grandes. El montón va donde no hay torres.
     */
    const deTodas = () =>
      caja.clientWidth < 820 ? { a: 1.75, p: 1.1, aUnLado: 0 } : { a: 2.3, p: 1.16, aUnLado: 430 }
    const encuadraTodas = () => encuadraTorres(undefined, deTodas().p, deTodas().a)

    const api = {
      ponAnio(anio) {
        const antes = est.y
        est.y = anio - ANIO_0
        if (est.y === antes) return
        api.sueltaEdificio()
        repasaAnio()
        crece(antes)
        m.pinta()
      },
      ponServicio(servicio) {
        if (est.servicio === servicio) return
        est.servicio = servicio
        est.elegido = -1
        repasaServicio()
        if (servicio) camara.vuelaA(servicio, DONDE[servicio])
      },
      ponLuz(cual) {
        luzPedida = cual
        if (!dia.puesto()) m.luz.pon(cual)
      },
      /** Cuánto tapan las nubes de ahora, de 0 a 1. Sin dato, el cielo del dibujo. */
      ponNubes: (cuanto) => m.luz.ponNubes(cuanto),
      /**
       * Un día de la semana con los horarios publicados. Lo que no se haya podido leer, o haya
       * caducado, viene a `null` o sin sus filas y no se dibuja.
       * @param {{ metro: object | null, horarios: object | null, recorridos: object | null } | null} datos
       * @param {number} cual 1, lunes … 7, domingo
       * @param {number} min la hora con la que se entra: si hay un colegio entrando, se va a él
       */
      ponDia(datos, cual, min) {
        const estaba = dia.pon(datos, cual)
        // Si la ciudad se rehízo al salir, queda por devolver la vista de antes del día.
        if (estaba === !!datos && (datos || !veniaDia)) return
        vida.tren.visible = est.vida && !est.dia
        encuadra()
        if (!datos) {
          vida.sinEscuela()
          rotulos.pon([])
          m.luz.pon(luzPedida)
        }
        repasaServicio()
        if (datos && !veniaDia) {
          veniaDia = camara.volando() ? 'casco' : camara.guarda()
          llegaA = dia.colegio(cual, min)
          if (llegaA) llega()
          else api.vuelaADia()
        } else if (!datos && veniaDia) {
          llegaA = null
          if (veniaDia === 'casco') camara.enfoca('casco')
          else camara.vuelve(veniaDia)
          veniaDia = null
        }
      },
      ponReloj: dia.ponReloj,
      reloj: dia.ahora,
      ponCapasDia: dia.ponCapas,
      vuelaADia() {
        if (caja.clientWidth < caja.clientHeight) camara.vuela(-420, -3450, 2900, -1.15, 0.85)
        else camara.vuela(0, -3350, 2900, -1.15, 0.88)
      },
      /** Las urbanizaciones, que es donde hay limpieza casi todos los días. */
      vuelaAUrbanizaciones() {
        llegaA = null
        camara.vuela(1000, -4000, caja.clientWidth < caja.clientHeight ? 8500 : 6200, -0.9, 0.7)
      },
      vuelaASitio(id) {
        llegaA = null
        const p = dia.sitio(id)
        if (!p) return
        if (!p.puntos) camara.vuela(p.x, p.z, 640, undefined, 0.95)
        else encuadraColegio(p)
      },
      /**
       * Los dos repartos, como torres, con los textos ya escritos. `null` las quita y devuelve
       * el color y la cámara. Una lista vacía es un año sin torres, 2014: se quitan, pero la
       * cámara no se mueve. Tampoco al cambiar de año o de periodo.
       * @param {{ id: string, nombre: string, dif: string, real: number, central: number,
       *   partida: number | null }[] | null} filas
       * @param {number} bloque
       */
      ponPares(filas, bloque) {
        const habia = conPares
        const contado = columnas.contado()
        const habiaTodas = columnas.todos()
        conPares = !!filas?.length
        if (habia || conPares) {
          columnas.pon(conPares ? filas : null, bloque)
          rotulosPar.pon(filas ?? [])
        }
        // Se veía de cerca, a la medida de ese año: la del nuevo puede no caber.
        if (contado && conPares) encuadraTorres(contado)
        else if (habiaTodas && conPares) encuadraTorres()
        if (habia !== conPares) repasaServicio()
        if (conPares && !venia) {
          venia = camara.volando() ? 'casco' : camara.guarda()
          api.vuelaAPares()
        } else if (conPares && pendiente) {
          api.vuelaAPares()
        } else if (!filas && venia) {
          pendiente = false
          if (venia === 'casco') camara.enfoca('casco')
          else camara.vuelve(venia)
          venia = null
        }
      },
      vuelaAPares: () => encuadraTorres(),
      eligePar(id) {
        if (id !== columnas.elegido()) rotulosPar.dice(null)
        columnas.elige(id)
      },
      /** Uno de los tres pasos de un par, con lo que dice su letrero. Con 0 acaba. */
      cuentaPar(id, paso, texto) {
        if (!columnas.cuenta(id, paso)) return
        rotulosPar.dice(id, texto)
        // Más de lado que de costumbre: desde arriba un cambio pequeño no parece una altura.
        // Al acabar, sólo donde la ficha vuelve a tapar: si no, se respeta hacia dónde mira el lector.
        if (paso === 1 || (!paso && caja.clientWidth < 820)) encuadraTorres(id, DE_LADO)
      },
      /** Uno de los cuatro momentos de todas a la vez, con lo que dicen los letreros. Con 0 acaba. */
      cuentaTodas(momento, que) {
        const ancha = caja.clientWidth >= 820
        if (!columnas.cuentaTodas(momento, deTodas().a, deTodas().aUnLado)) return
        rotulosPar.diceTodas(que, ancha || momento === 4 ? 2 : 1)
        if (momento === 1) encuadraTodas()
        else if (!momento && !ancha) encuadraTorres()
      },
      vuelaAPar(id) {
        encuadraTorres(id)
      },
      ponCapas({ inundacion, vida: conVida }) {
        est.inundada = inundacion
        api.sueltaEdificio()
        est.vida = conVida && !inundacion
        m.terreno.inunda(inundacion)
        vida.tren.visible = est.vida && !est.dia
        vida.mueve(0)
        m.luz.repasa()
        dia.repasa()
        m.pinta()
      },
      /** @param {number} px lo que tapa el panel a un lado @param {number} alto y por abajo */
      ponMargen(px, alto = 0) {
        margen = px
        bajo = alto
        rotulos.mide()
        // La nota de la hora del colegio sale cuando ya se vuela hacia él, y tapaba el rótulo.
        // Sin vuelos, que el lector no la ha movido se sabe porque sigue donde se dejó.
        if (llegaA && (quieto ? quieta() : camara.volando())) llega()
        else llegaA = null
        m.pinta()
      },
      sueltaEdificio() {
        if (est.elegido < 0) return
        est.elegido = -1
        repasaServicio()
      },
      enfoca(sitio) {
        llegaA = null
        if (sitio === 'casco' && columnas.contado()) encuadraTorres(columnas.contado(), DE_LADO)
        else if (sitio === 'casco' && columnas.todos()) encuadraTodas()
        else if (sitio === 'casco' && conPares) encuadraTorres()
        else if (sitio === 'casco' && est.dia) api.vuelaADia()
        else if (sitio === 'todo' && est.dia) camara.vuela(0, -2300, 10500, -0.35, 0.72)
        else camara.enfoca(sitio)
      },
      vista: camara.vista,
      guardaVista: () => ({ ...camara.guarda(), venia, veniaDia }),
      quieta: () => columnas.quieta() && !camara.volando() && !m.luz.cambiando() && !sube,
      estado: () => ({
        edificios: edif.length,
        edificiosDibujados: dibujados(),
        lugaresEncendidos: est.servicio ? edif.filter((e) => e.s === est.servicio).length : 0,
        triangulos: ultimos,
        monumentos: m.hitos.HL.filter((h) => h.userData.modelo).length,
      }),
      destruye,
    }
    function repasaServicio() {
      const donde = est.servicio ? DONDE[est.servicio] : null
      U.gris.value = conPares ? 0.92 : est.servicio ? 0.82 : est.dia ? 0.35 : 0
      m.calles.enciende(donde === 'calles')
      vida.parques.visible = donde === 'parques'
      for (const { material, userData } of m.hitos.HL)
        material.userData.luce.value = est.servicio && userData.servicio === est.servicio ? 1 : 0
      // Con las torres en pie ningún edificio se enciende.
      pintaEdificios({ servicio: conPares ? 'ninguno' : est.servicio, elegido: est.elegido })
      repasaRotulos()
      m.pinta()
    }

    // ── tocar ──
    const borde = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: new THREE.Color(3, 2, 0.3), fog: false }),
    )
    borde.frustumCulled = false
    borde.visible = false
    esc.add(borde)
    const ray = new THREE.Raycaster()
    const apunta = (e) => {
      const r = lienzo.getBoundingClientRect()
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        cam,
      )
    }
    /** El edificio al que se apunta: sigue el rayo por las huellas, sin recorrer la malla. */
    function busca(e) {
      apunta(e)
      const { origin, direction } = ray.ray
      const p = new THREE.Vector3()
      const fondo = Math.min(5000, camara.dist() * 3)
      let s = Math.max(0, (origin.y - 330) / -Math.min(-0.01, direction.y))
      for (; s < fondo; s += 1.5) {
        p.copy(direction).multiplyScalar(s).add(origin)
        if (p.y < m.alt(p.x, p.z)) return null
        for (const x of m.celda.en(p.x, p.z))
          if (p.y < x.top + 1 && x.y <= est.y && dentro(p.x, p.z, x.p)) return { e: x, a: s }
      }
      return null
    }
    let marcado = null
    function marca(e) {
      if (marcado === e) return
      marcado = e
      borde.visible = !!e
      lienzo.style.cursor = e ? 'pointer' : ''
      m.pinta()
      if (!e) return
      const q = []
      const suelo = (x, z) => m.alt(x, z) + 1.4
      for (let i = 0; i < e.p.length; i += 2) {
        const j = (i + 2) % e.p.length
        const [ax, az, bx, bz] = [e.p[i], e.p[i + 1], e.p[j], e.p[j + 1]]
        for (const y of [e.top + 0.3, suelo(ax, az)]) q.push(ax, y, az, bx, y, bz)
        q.push(ax, suelo(ax, az), az, ax, e.top + 0.3, az)
      }
      borde.geometry.dispose()
      borde.geometry = new THREE.BufferGeometry()
      borde.geometry.setAttribute('position', new THREE.Float32BufferAttribute(q, 3))
    }
    function toca(e) {
      if (est.inundada) return
      if (conPares) {
        apunta(e)
        const id = columnas.toca(ray)
        if (id) return o.alTocar({ tipo: 'par', id })
      }
      const casa = busca(e)
      const hito = ray.intersectObjects(m.hitos.HL.filter((h) => h.visible))[0]
      if (hito && (!casa || hito.distance < casa.a + 2)) {
        est.elegido = -1
        const { n, modelo } = hito.object.userData
        o.alTocar({ tipo: 'hito', nombre: n, modelo })
      } else if (casa) {
        est.elegido = casa.e.id
        o.alTocar({ tipo: 'edificio', uso: casa.e.uso, plantas: casa.e.mf })
      } else {
        est.elegido = -1
        o.alTocar(null)
      }
      pintaEdificios({ servicio: conPares ? 'ninguno' : est.servicio, elegido: est.elegido })
      m.pinta()
    }
    const corta = new AbortController()
    alFinal.push(() => corta.abort())
    const oye = (que, f) => lienzo.addEventListener(que, f, { signal: corta.signal })
    let abajo = null
    let ultimo = 0
    oye('pointerdown', (e) => (abajo = [e.clientX, e.clientY]))
    oye('pointerup', (e) => {
      if (abajo && Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) <= 5) toca(e)
      abajo = null
    })
    if (!movil)
      oye('pointermove', (e) => {
        if (e.buttons || est.inundada || camara.volando()) return
        if (e.timeStamp - ultimo < 40) return
        ultimo = e.timeStamp
        if (conPares) {
          apunta(e)
          const torre = columnas.toca(ray)
          lienzo.style.cursor = torre ? 'pointer' : ''
          if (torre) return marca(null)
        }
        if (camara.dist() > 2200) return
        marca(busca(e)?.e ?? null)
      })
    oye('pointerleave', () => marca(null))

    // ── cada imagen ──
    let ultimos = 0
    renderer.info.autoReset = false
    function dibuja() {
      const d = camara.dist()
      const mirando = camara.ctl.target
      cam.near = Math.max(1.2, d * 0.05)
      cam.far = d * 3 + 26000
      cam.updateProjectionMatrix()
      esc.fog.near = d * 1.05 + 250
      esc.fog.far = Math.min(d * 2.4 + 6800, Math.max(19500, d * 1.9))
      efectos.foco.uniforms.f.value = quieto
        ? 0
        : Math.max(0, Math.min(1, (2600 - d) / 1600)) * Math.max(0, Math.min(1, (d - 140) / 260))
      efectos.bloom.enabled = m.luz.valor() > 0.3
      efectos.rinc.enabled = cam.position.y - mirando.y < 3300 // más arriba ya no se nota
      m.luz.cielo.position.copy(cam.position)
      vida.detalle(cam, mirando)
      vida.pasto(d, mirando)
      renderer.info.reset()
      efectos.comp.render()
      ultimos = renderer.info.render.triangles
      rotulos.paso()
      rotulosPar.paso()
      apuntaLoQueHay()
      if (!dia.anda()) dia.reajusta()
      m.luz.alcanza()
    }
    let leidas = -1
    /** Lo que hay dibujado, en el propio hueco: es lo que se compara con el fichero. */
    function apuntaLoQueHay() {
      const pon = (k, v) => {
        if (v === null) delete caja.dataset[k]
        else if (caja.dataset[k] !== v) caja.dataset[k] = v
      }
      if (!camara.volando())
        pon('vista', [...camara.ctl.target.toArray(), camara.dist()].map(Math.round).join(' '))
      pon('escolares', est.dia ? String(vida.escolares()) : null)
      if (conPares && !columnas.quieta()) return
      if (leidas !== columnas.vez()) {
        leidas = columnas.vez()
        pon('torres', conPares ? JSON.stringify(columnas.lee()) : null)
      }
      pon('rotulos', conPares ? rotulosPar.aLaVista().join(' ') : null)
      pon('fuera', conPares ? rotulosPar.fuera().join(' ') : null)
    }
    const ajusta = regula(nitidez, { minimo: 1 })
    let seguidas = false
    let antes = performance.now()
    function bucle(t) {
      if (!vivo) return
      cuadro = requestAnimationFrame(bucle)
      const ms = Math.max(0, t - antes)
      antes = t
      const dt = Math.min(0.05, ms / 1000)
      if (movil && seguidas) {
        const n = ajusta(ms)
        if (n) {
          nitidez = n
          renderer.setPixelRatio(n)
          talla()
        }
      }
      const aLaVista = seVe && !document.hidden
      // Parado el reloj del día, se para todo.
      const reloj = aLaVista && dia.anda()
      const anda = aLaVista && est.vida && (!est.dia || (reloj && !quieto))
      seguidas = seVe && (sucio || anda || reloj)
      camara.paso(dt)
      if (Math.abs(margen - margenAhora) + Math.abs(bajo - bajoAhora) > 0.5) {
        const k = quieto ? 1 : Math.min(1, dt * 9)
        margenAhora += (margen - margenAhora) * k
        bajoAhora += (bajo - bajoAhora) * k
        encuadra()
      }
      pasoCrece(performance.now())
      columnas.paso(ms)
      m.luz.paso(performance.now())
      if (reloj) dia.paso(ms)
      if (anda) {
        vida.mueve(dt)
        U.tiempo.value += dt
        sucio = true
      }
      if (sucio && seVe) {
        sucio = false
        dibuja()
      } else if (seVe && rotulosPar.haCambiado()) {
        rotulosPar.paso()
        apuntaLoQueHay()
      }
    }

    // ── la primera imagen ──
    talla()
    camara.empieza(o.vista)
    est.servicio = o.servicio
    repasaServicio()
    repasaAnio()
    m.luz.pon(o.luz, true)
    api.ponCapas(o.capas)
    await respira()
    dibuja()
    sucio = true
    antes = performance.now()
    cuadro = requestAnimationFrame(bucle)
    // Sólo en la compilación con la que se mide un teléfono, que no se publica.
    if (import.meta.env.VITE_CIUDAD_MEDIDOR === 'true')
      (await import('./medidor')).mide({ m, api, anio: o.anio })
    return api
  }
}

/**
 * Las mallas grandes, por trozos: la gráfica se salta los que la cámara no ve. Los
 * edificios por construir bajan 34 m bajo el suelo; ése es el margen.
 */
function troceaMallas(esc, malla, enteras) {
  const trozos = new Map()
  for (const m of [...esc.children]) {
    if (!m.isMesh || m.isInstancedMesh || enteras.includes(m)) continue
    const g = m.geometry
    const n = (g.index?.count ?? g.attributes.position.count) / 3
    if (n < 20000) continue
    const lista = parte(
      g.attributes.position.array,
      g.index?.array,
      m === malla ? 32 : n > 1e5 ? 16 : 8,
      40,
    ).map(({ indice, centro, radio }) => {
      const h = new THREE.BufferGeometry()
      for (const k in g.attributes) h.setAttribute(k, g.attributes[k])
      h.setIndex(new THREE.BufferAttribute(indice, 1))
      h.boundingSphere = new THREE.Sphere(new THREE.Vector3(...centro), radio)
      const q = new THREE.Mesh(h, m.material)
      q.castShadow = m.castShadow
      q.receiveShadow = m.receiveShadow
      m.add(q)
      return q
    })
    trozos.set(m, lista)
    m.layers.set(1) // la entera no se pinta: lleva los vértices y agrupa los trozos
  }
  return trozos
}

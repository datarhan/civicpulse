import { CENTRO as CASCO, CLASES_SUELO, ORIGEN, REJILLA, USOS } from '../formato'
import { asignaLugares } from './lugares'
import { mobiliario } from './mobiliario'
import {
  caja,
  crucesDe,
  distanciaACalle,
  fachadaALaCalle,
  pasosDeCebra,
  rejilla,
  tramoMasCercano,
} from './trazado'

export const ANIO_0 = 2014
/** Los grupos de uso que cambian el dibujo. El uso exacto se guarda en `uso`. */
export const CASA = 0
export const AGRARIO = 1
export const NAVE = 2
export const COMERCIO = 3
export const PUBLICO = 4
export const OTRO = 5
const GRUPO = {
  residencial: CASA,
  agrario: AGRARIO,
  industrial: NAVE,
  oficinas: COMERCIO,
  comercio: COMERCIO,
  publico: PUBLICO,
}

export const esParque = (c) => c === CLASES_SUELO.parque || c === CLASES_SUELO.jardin

/** x, y (norte) → x, z (sur), que es como mira three. */
const alSur = (p) => p.map((n, i) => (i % 2 ? -n : n))

/**
 * Los ficheros de la ciudad, en los ejes de la escena y con las preguntas que hacen
 * los demás módulos: qué altura hay, si aquí hay casas, si esto es un cruce.
 */
export function creaMundo(ficheros, { plano = false } = {}) {
  const { edificios, calles, suelo, relieve, inundacion, lugares, hitos = null } = ficheros
  const { columnas: NX, filas: NZ, lado } = REJILLA
  const X0 = REJILLA.oeste + lado / 2 - ORIGEN.x
  const Z0 = ORIGEN.y - REJILLA.norte + lado / 2

  const alturas = relieve
  const altDe = (H) => (x, z) => {
    let i = (x - X0) / lado
    let j = (z - Z0) / lado
    i = Math.min(NX - 1.001, Math.max(0, i))
    j = Math.min(NZ - 1.001, Math.max(0, j))
    const a = i | 0
    const b = j | 0
    const u = i - a
    const v = j - b
    const h = (p, q) => H[q * NX + p]
    return u + v <= 1
      ? h(a, b) * (1 - u - v) + h(a + 1, b) * u + h(a, b + 1) * v
      : h(a + 1, b + 1) * (u + v - 1) + h(a, b + 1) * (1 - u) + h(a + 1, b) * (1 - v)
  }
  const nivel = altDe(alturas)(CASCO.x, -CASCO.y)
  const H = plano ? new Float32Array(NX * NZ).fill(nivel) : alturas
  const alt = altDe(H)

  /* El tablero del puente nuevo: ahí la calle no baja al río. */
  const TAB = { a: [-11.2, -3969.9], b: [20, -3845.9] }
  TAB.y = Math.max(alt(...TAB.a), alt(...TAB.b)) + 1
  /** Cuánto del tablero se ha recorrido, de 0 a 1, y a cuántos metros de su eje. */
  function enTablero(x, z) {
    const { a, b } = TAB
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const L = dx * dx + dz * dz
    return {
      t: ((x - a[0]) * dx + (z - a[1]) * dz) / L,
      d: Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / Math.sqrt(L),
    }
  }
  function altV(x, z) {
    const { t, d } = enTablero(x, z)
    const h = alt(x, z)
    if (d > 9 || t < -0.35 || t > 1.35) return h
    const k = t < 0 ? 1 + t / 0.35 : t > 1 ? 1 - (t - 1) / 0.35 : 1
    return Math.max(h, h + (TAB.y - h) * k)
  }

  const deServicio = asignaLugares(edificios, lugares.lugares)
  const aCalle = distanciaACalle(calles)
  const edif = edificios
    .map((e) => ({
      y: e.aparece - ANIO_0,
      mf: e.plantasMax,
      u: GRUPO[e.uso] ?? OTRO,
      uso: USOS.includes(e.uso) ? e.uso : null,
      sf: e.sinAnio,
      det: e.aislado,
      f: e.plantas,
      s: deServicio.get(e.grupo) ?? null,
      id: e.grupo,
      p: alSur(fachadaALaCalle(e.contorno, aCalle)),
    }))
    .sort((a, b) => a.y - b.y)
  const vias = calles.map((c) => ({ c: c.clase, p: alSur(c.contorno) }))
  const areas = suelo.map((s) => {
    const p = alSur(s.contorno)
    return { c: s.clase, p, q: caja(p) }
  })

  const urb = new Set()
  for (const e of edif)
    if (e.u !== AGRARIO)
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1])
          urb.add(`${Math.floor(e.p[0] / 26 + i)},${Math.floor(e.p[1] / 26 + j)}`)
  const urbano = (x, z) => urb.has(`${Math.floor(x / 26)},${Math.floor(z / 26)}`)

  const cruce = new Set()
  for (const { x, y } of crucesDe(calles))
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) cruce.add(`${Math.floor(x / 7 + i)},${Math.floor(-y / 7 + j)}`)
  const enCruce = (x, z) => cruce.has(`${Math.floor(x / 7)},${Math.floor(z / 7)}`)

  const gVias = rejilla(40)
  for (const { p } of vias)
    for (let i = 2; i < p.length; i += 2) {
      const t = [p[i - 2], p[i - 1], p[i], p[i + 1]]
      gVias.pon(
        [
          Math.min(t[0], t[2]) - 9,
          Math.max(t[0], t[2]) + 9,
          Math.min(t[1], t[3]) - 9,
          Math.max(t[1], t[3]) + 9,
        ],
        t,
      )
    }

  const alto = CASCO.x + 70
  const bajo = -CASCO.y - 20
  return {
    NX,
    NZ,
    X0,
    Z0,
    H,
    plano,
    alt,
    altV,
    enTablero,
    TAB,
    edif,
    modelos: hitos,
    vias,
    suelo: areas,
    agua: inundacion.map((a) => ({ p: alSur(a.contorno) })),
    termino: lugares.termino.map(([x, y]) => [x, -y]),
    lugares: lugares.lugares.map((l) => ({
      ...l,
      punto: centro(l).map((n, i) => (i ? -n : n)),
    })),
    cebras: pasosDeCebra(calles, edificios).map((z) => ({ ...z, y: -z.y })),
    mob: mobiliario(edificios, calles, suelo, 3).map((o) => [o.x, -o.y, o.que]),
    urbano,
    enCruce,
    junto: (x, z) => gVias.en(x, z).some((t) => tramoMasCercano(x, z, ...t) < 9),
    CENTRO: { x: alto, y: alt(alto, bajo), z: bajo },
  }
}

function centro({ punto, contorno }) {
  if (punto) return punto
  const [a, b, c, d] = caja(contorno.flat())
  return [(a + b) / 2, (c + d) / 2]
}

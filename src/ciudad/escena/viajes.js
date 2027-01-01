import { posicion, vispera, DIA } from '../dia'
import { enCiudad } from '../proyeccion'

/**
 * Por dónde va cada autobús y cada tren, sin dibujar nada. En cada parada están a la hora
 * publicada; entre dos paradas la posición es una estimación por el tiempo que ha pasado.
 */

/** Las tres estaciones del término en la línea 9. La vía dibujada acaba donde acaba el mapa. */
const DE_LA_9 = ['186', '185', '188']
/** Fuera de aquí no hay suelo dibujado. */
export const enElMapa = (x, z) => Math.abs(x) < 4960 && Math.abs(z) < 6260
const alSur = ([x, y]) => [x, -y]

/** @param {[number, number][]} p */
export function creaCamino(p) {
  const s = [0]
  for (let i = 1; i < p.length; i++)
    s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  const largo = s[s.length - 1]

  /** @returns {[number, number, number]} x, z y hacia dónde mira, a tantos metros del comienzo */
  function en(d) {
    let [a, b] = [0, p.length - 1]
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (s[m] <= d) a = m
      else b = m
    }
    const k = Math.min(1, Math.max(0, (d - s[a]) / (s[b] - s[a] || 1)))
    const [dx, dz] = [p[b][0] - p[a][0], p[b][1] - p[a][1]]
    return [p[a][0] + dx * k, p[a][1] + dz * k, Math.atan2(-dz, dx)]
  }

  /**
   * A cuántos metros cae cada sitio, siempre hacia delante. Una ruta puede pasar dos veces por
   * la misma calle: de todos los repartos en orden gana el que deja cada parada más cerca.
   */
  function metros(sitios) {
    let antes = [{ d: 0, coste: 0, de: null }]
    for (const [x, z] of sitios) {
      const cerca = []
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1]
        const [dx, dz] = [p[i][0] - ax, p[i][1] - az]
        const k = Math.min(
          1,
          Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
        )
        cerca.push([s[i - 1] + (s[i] - s[i - 1]) * k, Math.hypot(ax + dx * k - x, az + dz * k - z)])
      }
      const minimo = Math.min(...cerca.map((c) => c[1]))
      antes = cerca
        .filter((c) => c[1] < minimo + 30)
        .flatMap(([d, lejos]) => {
          const mejor = antes
            .filter((q) => q.d <= d)
            .reduce((a, b) => (a && a.coste <= b.coste ? a : b), null)
          return mejor ? [{ d, coste: mejor.coste + lejos, de: mejor }] : []
        })
    }
    let q = antes.reduce((a, b) => (a && a.coste <= b.coste ? a : b), null)
    if (!q) throw new Error('las paradas no caen en orden sobre su recorrido')
    const r = []
    for (; q.de; q = q.de) r.unshift(q.d)
    return r
  }
  return { largo, en, metros }
}

/**
 * Los viajes que se dibujan de cada día de la semana, y cuáles circulan a una hora.
 *
 * @param {{ metro: object | null, horarios: object | null, recorridos: object | null }} datos
 * @param {[number, number, number][]} via9
 */
export function creaViajes({ metro, horarios, recorridos }, via9) {
  const vias = Object.fromEntries(
    Object.entries(recorridos?.vias ?? {}).map(([k, p]) => [k, creaCamino(p.map(alSur))]),
  )
  const riel = creaCamino(via9.map(([x, z]) => [x, z]))
  const estacion = Object.fromEntries(
    DE_LA_9.filter((id) => metro?.paradas[id]).map((id) => [
      id,
      riel.metros([alSur(enCiudad(metro.paradas[id]))])[0],
    ]),
  )
  const deUnDia = new Map()

  /** Los que salen ese día, pasen o no de la medianoche. */
  function del(d) {
    if (deUnDia.has(d)) return deUnDia.get(d)
    const L = []
    for (const b of recorridos && horarios ? horarios.autobuses : []) {
      if (!b.via || !b.dias.includes(d)) continue
      const camino = vias[b.via]
      const sabidos = new Map()
      for (const v of b.viajes) {
        // Una parada sin punto en el mapa se pasa de largo: está en la tabla.
        const viaje = v.filter(([id]) => recorridos.paradas[id])
        if (viaje.length < 2) continue
        const k = viaje.map(([id]) => id).join()
        if (!sabidos.has(k))
          sabidos.set(k, camino.metros(viaje.map(([id]) => alSur(recorridos.paradas[id]))))
        L.push({ clase: 'bus', linea: b.linea, a: b.a, camino, viaje, m: sabidos.get(k) })
      }
    }
    for (const { linea, destino, paradas } of metro?.cuadros[metro.semana[d]] ?? []) {
      if (linea !== 'L9') continue
      const viaje = paradas.filter(([id]) => estacion[id] !== undefined)
      if (viaje.length < 2) continue
      const m = viaje.map(([id]) => estacion[id])
      L.push({ clase: 'tren', linea, a: destino, camino: riel, viaje, m })
    }
    deUnDia.set(d, L)
    return L
  }

  /** A cuántos metros del comienzo está, o null si no circula. Frena y arranca en cada parada. */
  function metrosDe(v, min) {
    const q = posicion(v.viaje, min)
    if (!q) return null
    const k = q.avance
    const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65
    return v.m[q.parada] + (e ? (v.m[q.parada + 1] - v.m[q.parada]) * e : 0)
  }

  return {
    del,
    donde: metrosDe,
    /** @returns {[number, number] | null} x, z */
    estacion: (id) => (estacion[id] === undefined ? null : riel.en(estacion[id]).slice(0, 2)),
    /** @returns {{ v: object, d: number, clave: string }[]} también los de anoche */
    enMarcha(d, min) {
      const de = (dia, m) =>
        del(dia).flatMap((v, i) => {
          const q = metrosDe(v, m)
          return q === null ? [] : [{ v, d: q, clave: `${dia}/${i}` }]
        })
      return [...de(d, min), ...de(vispera(d), min + DIA)]
    },
  }
}

const LEJOS = 1100
/**
 * Qué calles son de cada nombre de un cartel: las residenciales y peatonales del término más
 * cercanas a su punto que al de cualquier otro barrio, lo nombre o no el cartel. Es una
 * aproximación: ningún documento dice dónde acaba cada zona.
 *
 * @returns {Map<string, object[]>}
 */
export function callesDeZona(partidas, { areas, vecinas }) {
  const puntos = [
    ...Object.entries(areas).flatMap(([id, a]) => a.p.map((q) => [id, ...alSur(q)])),
    ...vecinas.map((q) => [null, ...alSur(q)]),
  ]
  const sale = new Map(Object.keys(areas).map((id) => [id, []]))
  for (const v of partidas) {
    if (!v.suya || (v.c !== 3 && v.c !== 4)) continue
    const i = (v.p.length >> 2) * 2
    let mejor = null
    let menos = LEJOS
    for (const [id, x, z] of puntos) {
      const e = Math.hypot(x - v.p[i], z - v.p[i + 1])
      if (e < menos) [menos, mejor] = [e, id]
    }
    if (mejor) sale.get(mejor).push(v)
  }
  return sale
}

/** Un camión de limpieza se dibuja sólo de día. Nadie publica su hora: es ilustración. */
export const hayCamiones = (min) => min >= 420 && min < 1260

/**
 * 0 de día, 1 al atardecer, 2 de noche. Sin `sol` es una luz de invierno, sin fecha: es del dibujo.
 * @param {number} min @param {[number, number] | null} [sol] a qué minuto sale y se pone
 */
export function luzDe(min, sol) {
  const [sale, sePone] = (sol ?? [498, 1080]).map((m) => m / 60)
  const h = min / 60
  const entre = (a, b) => Math.min(1, Math.max(0, (h - a) / (b - a)))
  if (h < (sale + sePone) / 2)
    return h < sale ? 2 - entre(sale - 0.9, sale) : 1 - entre(sale, sale + 0.9)
  return h < sePone ? entre(sePone - 1.7, sePone) : 1 + entre(sePone, sePone + 0.9)
}

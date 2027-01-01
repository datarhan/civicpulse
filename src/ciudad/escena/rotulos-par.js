import { SERVICIO } from '../iconos'
import { tapasDe } from './rotulos'

const SUBE = [14, 32, 50, 68, 86, 104, 122]
/** Cuántas combinaciones se miran en una imagen antes de quedarse con la mejor. */
const PASOS = 400

/** Los servicios con letrero desde lejos: los que más se separan. Uno igual no se nombra. */
export const losQueSeNombran = (filas, n) =>
  filas
    .map((p) => ({ id: p.id, d: Math.abs(p.central - p.real) }))
    .filter((p) => p.d >= 50)
    .sort((a, b) => b.d - a.d)
    .slice(0, n)
    .map((p) => p.id)

/**
 * Pone cada letrero encima de su torre. Si choca, sube o se corre, y el tallo sigue bajando
 * hasta la suya. No pisa otro letrero, ni otra torre con nombre, ni un mando de la página. Los
 * que no caben salen en `fuera`: quien llama los enseña en otra parte.
 *
 * @param {object} o
 * @param {{ id: string, x: number | null, y: number, ancho: number, alto: number }[]} o.marcas por importancia
 * @param {{ id: string, i: number, d: number, s: number, f: number, nombrada?: boolean }[]} o.torres
 * @param {number[][]} o.tapas [izquierda, derecha, arriba, abajo]
 * @param {Map<string, { a: number, b: number, k: string }>} [o.antes] para que no salten
 */
export function coloca({ w, h, marcas, torres, tapas, antes }) {
  const pisa = (c, [i, d, s, f], aire) =>
    c[0] < d + aire && c[1] > i - aire && c[2] < f + aire && c[3] > s - aire
  const cruza = (p, c) => p.x > c[0] - 3 && p.x < c[1] + 3 && p.b < c[3] && p.y > c[2]
  const chocan = (p, q) => pisa(p.caja, q.caja, 4) || cruza(p, q.caja) || cruza(q, p.caja)

  /** Dónde podría ir cada uno si estuviera solo, por orden de gusto. */
  const opciones = marcas.map(({ id, x, y, ancho, alto }) => {
    if (x === null) return []
    const media = ancho / 2
    // Hacia el lado contrario de la torre con nombre que tenga más cerca.
    const vecina = torres
      .filter((q) => q.nombrada !== false && q.id !== id)
      .map((q) => (q.i + q.d) / 2 - x)
      .sort((p, q) => Math.abs(p) - Math.abs(q))[0]
    const lejos = (vecina > 0 ? -1 : 1) * (media - 8)
    const orden = Math.abs(vecina) < ancho ? [3, 2, 1, 0, -1, -2, -3] : [0, 1, -1, 2, -2, 3, -3]
    // Y pegado a lo que estorba, que a veces es el único sitio que queda.
    const pegado = tapas.flatMap(([i, d]) => [d + 4 + media - x, i - 4 - media - x])
    const lados = [
      ...orden.map((n) => (lejos * n) / 3),
      ...pegado.filter((p) => Math.abs(p) < media - 6),
    ]
    const sitios = SUBE.flatMap((q) =>
      lados.map((p) => {
        // Junto al borde se corre lo justo para no salirse.
        const [a, b] = [Math.min(w - 5 - media, Math.max(5 + media, x + p)), y - q]
        return {
          a,
          b,
          x,
          y,
          k: `${Math.round((p / media) * 3)} ${q}`,
          caja: [a - media, a + media, b - alto, b],
        }
      }),
    ).filter(
      ({ caja: c }) =>
        x > c[0] + 6 &&
        x < c[1] - 6 &&
        c[2] > 4 &&
        c[3] < h - 4 &&
        !tapas.some((q) => pisa(c, q, 4)) &&
        !torres.some(
          (q) => q.nombrada !== false && q.id !== id && pisa(c, [q.i, q.d, q.s, q.f], 0),
        ),
    )
    // Primero los que no tapan ninguna torre, tampoco las que no llevan nombre.
    const tapa = (q) => torres.some((x) => x.id !== id && pisa(q.caja, [x.i, x.d, x.s, x.f], 0))
    sitios.sort((p, q) => tapa(p) - tapa(q))
    const mismo = sitios.findIndex((q) => q.k === antes?.get(id)?.k)
    return mismo > 0 ? [sitios[mismo], ...sitios.filter((_, i) => i !== mismo)] : sitios
  })

  // Con todos a la vez: el sitio que más le gusta a uno puede dejar fuera a otro. Los que no
  // tienen ninguno no entran: con ellos dentro no se acabaría nunca de buscar.
  const caben = marcas.flatMap(({ id }, i) => (opciones[i].length ? [[id, opciones[i]]] : []))
  let pasos = 0
  let mejor = []
  const prueba = (n, hechos) => {
    if (hechos.length > mejor.length) mejor = hechos
    if (mejor.length === caben.length || pasos++ > PASOS) return true
    if (n === caben.length || hechos.length + caben.length - n <= mejor.length) return false
    const [id, suyas] = caben[n]
    for (const o of suyas)
      if (!hechos.some(([, p]) => chocan(o, p)) && prueba(n + 1, [...hechos, [id, o]])) return true
    return prueba(n + 1, hechos)
  }
  prueba(0, [])
  const puestos = new Map(mejor)
  return { puestos, fuera: marcas.map((q) => q.id).filter((id) => !puestos.has(id)) }
}

/**
 * Lo mismo, sin pisar tampoco la lista de los que se quedan fuera. Se empieza siempre sin ella:
 * si se contara la que hay puesta, echaría a los que ya caben y no se iría nunca.
 * @param {(ids: string[]) => number[]} lista lo que ocuparía con esos dentro
 * @param {string[]} suyos los que irían a la lista si no caben
 */
export function colocaConLista(pide, lista, suyos) {
  let sale = coloca(pide)
  let dentro = []
  for (;;) {
    const nuevos = sale.fuera.filter((id) => suyos.includes(id) && !dentro.includes(id))
    if (!nuevos.length) return { ...sale, fuera: [...dentro, ...sale.fuera] }
    // El que entra en la lista se queda en ella: si no, crecería hasta echarlos a todos.
    dentro = [...dentro, ...nuevos]
    sale = coloca({
      ...pide,
      marcas: pide.marcas.filter((q) => !dentro.includes(q.id)),
      tapas: [...pide.tapas, lista(dentro)],
    })
  }
}

/** De cerca caben más letreros. */
const CERCA = 1700

/**
 * Los letreros de las torres y, al borde, la lista de los que no caben. El panel dice lo mismo
 * en orden y con el teclado, así que esta capa no se lee en voz alta.
 */
export function creaRotulosPar(m, columnas, alElegir) {
  const { caja } = m
  const marco = caja.closest('.cp-ciudad__marco') ?? caja
  const capa = document.createElement('div')
  capa.className = 'cp-ciudad__rotulos cp-ciudad__pares'
  capa.setAttribute('aria-hidden', 'true')
  const lista = document.createElement('div')
  lista.className = 'cp-ciudad__fuera'
  caja.append(capa)
  let marcas = []
  let nombrados = []
  let tapas = []
  let medidas = -Infinity
  let puestos = new Map()
  let fuera = []
  // Mientras se cuentan todos: a quién se nombra, y el letrero del montón.
  let solo = null
  const delMonton = document.createElement('span')
  delMonton.append(document.createElement('b'))

  const losDeSiempre = (filas) => losQueSeNombran(filas, m.movil ? 3 : 4)

  function letrero({ id, nombre, dif }) {
    const e = document.createElement('span')
    e.dataset.par = id
    e.style.setProperty('--tono', SERVICIO[id].tono)
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.append(document.createElementNS(ns, 'path'))
    svg.firstChild.setAttribute('d', SERVICIO[id].trazo)
    const texto = document.createElement('span')
    texto.textContent = nombre
    const cifra = document.createElement('b')
    cifra.textContent = dif
    e.append(svg, texto, cifra)
    e.addEventListener('click', () => alElegir(id))
    return e
  }

  /** @param {{ id: string, nombre: string, dif: string, real: number, central: number }[]} filas */
  function pon(filas) {
    capa.replaceChildren()
    lista.replaceChildren()
    solo = null
    nombrados = losDeSiempre(filas)
    marcas = losQueSeNombran(filas, filas.length).map((id) => {
      const fila = filas.find((p) => p.id === id)
      const e = letrero(fila)
      capa.append(e)
      return { id, e, fila, ancho: e.offsetWidth, alto: e.offsetHeight }
    })
    if (filas.length) capa.append(lista, delMonton)
    fuera = []
    medidas = -Infinity
  }

  function mide() {
    medidas = performance.now()
    tapas = tapasDe(marco, caja)
    // La letra puede llegar después que la ciudad, y cambia lo que ocupa cada uno.
    for (const q of marcas) {
      q.ancho = q.e.offsetWidth
      q.alto = q.e.offsetHeight
    }
  }

  /**
   * Si la página ha cambiado lo que tapa la ciudad. Se pregunta en cada vuelta, porque abrir o
   * cerrar el panel no mueve la ciudad y no la vuelve a pintar.
   */
  function haCambiado() {
    if (!marcas.length || performance.now() - medidas < 300) return false
    const de = () => [tapas, marcas.map((q) => q.ancho)].join()
    const antes = de()
    mide()
    return de() !== antes
  }

  let viaja = false
  function paso() {
    if (!marcas.length) return
    // En un vuelo largo no se lee nada, y saltarían de sitio. Al llegar se colocan de cero.
    const antesViajaba = viaja
    viaja = m.camara.viajando()
    capa.style.opacity = viaja ? 0 : 1
    if (viaja) return
    if (antesViajaba) puestos = new Map()
    const [w, h] = [caja.clientWidth, caja.clientHeight]
    // Con el tráfico en marcha se pinta siempre, y nadie pregunta a `haCambiado`.
    if (performance.now() - medidas > 300) mide()
    const todas = columnas.enPantalla(w, h)
    const una = columnas.elegido()
    const cerca = !solo && m.camara.dist() < CERCA
    const quiere = marcas.filter(({ id }) => (una ? id === una : cerca || nombrados.includes(id)))
    const pila = solo && columnas.monton(w, h)
    delMonton.style.visibility = pila?.seVe ? 'visible' : 'hidden'
    if (pila)
      delMonton.style.transform = `translate(${pila.x}px,${pila.y - (w < 820 ? 13 : 20)}px) translate(-50%,-100%)`
    const media = delMonton.offsetWidth / 2 + 6
    // Los de `.cp-ciudad__fuera`: contándolos todos, los accesos de arriba se quitan.
    const arriba = solo ? 62 : 118
    const pide = {
      w,
      h,
      marcas: quiere.map(({ id, ancho, alto }) => {
        const { x, y } = todas.find((q) => q.id === id)
        return { id, x, y, ancho, alto }
      }),
      torres: todas
        .filter((q) => q.x !== null)
        .map((q) => ({
          ...q,
          // En un teléfono un letrero tapa media ciudad: contándolos todos, no va sobre ninguna torre.
          nombrada: !una && ((solo && w < 820) || nombrados.includes(q.id)),
        }))
        // Ningún letrero tapa el montón ni el suyo.
        .concat(
          pila
            ? [{ id: '', i: pila.x - media, d: pila.x + media, s: pila.y - 50, f: pila.y + 24 }]
            : [],
        ),
      tapas,
      antes: puestos,
    }
    const sale = colocaConLista(
      pide,
      (ids) => {
        const suyas = marcas.filter((q) => ids.includes(q.id))
        const ancha = Math.max(...suyas.map((q) => q.ancho))
        const alta = suyas.reduce((n, q) => n + q.alto + 4, 0)
        return w < 820
          ? [8, 8 + ancha, arriba, arriba + alta]
          : [w - 164 - ancha, w - 164, h - 84 - alta, h - 84]
      },
      una ? [] : nombrados,
    )
    puestos = sale.puestos
    for (const { id, e } of marcas) {
      const p = puestos.get(id)
      e.style.visibility = p ? 'visible' : 'hidden'
      if (!p) continue
      const { x, y } = todas.find((q) => q.id === id)
      e.style.setProperty('--tallo', `${y - p.b}px`)
      e.style.setProperty('--pie', `${x - p.caja[0]}px`)
      e.style.transform = `translate(${p.a}px,${p.b}px) translate(-50%,-100%)`
    }
    // Con una elegida su ficha ya está abierta: la lista sólo recuerda las mayores.
    const ahora = una ? [] : sale.fuera.filter((id) => nombrados.includes(id))
    if (ahora.join() === fuera.join()) return
    fuera = ahora
    lista.replaceChildren(
      ...marcas
        .filter((q) => fuera.includes(q.id))
        .map((q) => letrero({ ...q.fila, dif: q.e.lastChild.textContent })),
    )
    // Se vuelve a mirar, ya con la lista puesta.
    m.pinta()
  }

  return {
    pon,
    /** Lo que dice el letrero de un par mientras se cuenta. `null`: todos, lo suyo. */
    dice(id, texto) {
      if (solo) this.diceTodas(null)
      for (const q of marcas) {
        const suyo = q.id === id ? texto : null
        q.e.lastChild.textContent = suyo ?? q.fila.dif
        q.e.toggleAttribute('data-cuenta', !!suyo)
      }
      medidas = -Infinity
    },
    /**
     * Lo que dicen mientras se cuentan todos. `null`: lo suyo.
     * @param {{ textos: [string, string][], monton?: string } | null} que por importancia
     * @param {number} [n] a cuántos se nombra
     */
    diceTodas(que, n) {
      const dicen = new Map(que?.textos)
      for (const q of marcas) q.e.lastChild.textContent = que ? (dicen.get(q.id) ?? '') : q.fila.dif
      solo = que && [...dicen.keys()].slice(0, n)
      nombrados = solo ?? losDeSiempre(marcas.map((q) => q.fila))
      delMonton.lastChild.textContent = que?.monton ?? ''
      puestos = new Map()
      fuera = []
      lista.replaceChildren()
      medidas = -Infinity
      m.pinta()
    },
    paso,
    haCambiado,
    aLaVista: () => [...puestos.keys()],
    fuera: () => fuera,
    destruye: () => capa.remove(),
  }
}

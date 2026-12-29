import { SERVICIO } from '../iconos'
import { tapasDe } from './rotulos'

const ALTO = 30
const SUBE = [14, 32, 50, 68, 86, 104, 122]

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
 * @param {{ id: string, x: number | null, y: number, ancho: number }[]} o.marcas por importancia
 * @param {{ id: string, i: number, d: number, s: number, f: number }[]} o.torres
 * @param {number[][]} o.tapas [izquierda, derecha, arriba, abajo]
 * @param {Map<string, { a: number, b: number, k: number }>} [o.antes] para que no salten
 */
export function coloca({ w, h, marcas, torres, tapas, antes }) {
  const puestos = new Map()
  const fuera = []
  const pisa = (c, [i, d, s, f], aire) =>
    c[0] < d + aire && c[1] > i - aire && c[2] < f + aire && c[3] > s - aire
  for (const { id, x, y, ancho } of marcas) {
    const media = ancho / 2
    const caja = (a, b) => [a - media, a + media, b - ALTO, b]
    const cabe = ({ a, b }) => {
      const c = caja(a, b)
      return (
        c[0] > 4 &&
        c[1] < w - 4 &&
        c[2] > 4 &&
        b < h - 4 &&
        !tapas.some((q) => pisa(c, q, 4)) &&
        ![...puestos].some(([, p]) => pisa(c, p.caja, 4)) &&
        !torres.some((q) => q.id !== id && pisa(c, [q.i, q.d, q.s, q.f], 0))
      )
    }
    const sitios = SUBE.flatMap((q) =>
      [0, media - 12, 12 - media].map((p) => ({ a: x + p, b: y - q })),
    ).map((s, k) => ({ ...s, k }))
    const mismo = sitios[antes?.get(id)?.k]
    const sitio =
      x === null ? undefined : mismo && cabe(mismo) ? mismo : sitios.find((s) => cabe(s))
    if (!sitio) fuera.push(id)
    else puestos.set(id, { ...sitio, caja: caja(sitio.a, sitio.b) })
  }
  return { puestos, fuera }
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
    nombrados = losQueSeNombran(filas, m.movil ? 3 : 4)
    marcas = losQueSeNombran(filas, filas.length).map((id) => {
      const fila = filas.find((p) => p.id === id)
      const e = letrero(fila)
      capa.append(e)
      return { id, e, fila, ancho: e.offsetWidth }
    })
    if (filas.length) capa.append(lista)
    fuera = []
    medidas = -Infinity
  }

  function paso() {
    if (!marcas.length) return
    const [w, h] = [caja.clientWidth, caja.clientHeight]
    if (performance.now() - medidas > 300) {
      medidas = performance.now()
      tapas = tapasDe(marco, caja)
    }
    const todas = columnas.enPantalla(w, h)
    const una = columnas.elegido()
    const cerca = m.camara.dist() < CERCA
    const quiere = marcas.filter(({ id }) => (una ? id === una : cerca || nombrados.includes(id)))
    const sale = coloca({
      w,
      h,
      marcas: quiere.map(({ id, ancho }) => {
        const { x, y } = todas.find((q) => q.id === id)
        return { id, x, y, ancho }
      }),
      torres: todas.filter((q) => q.x !== null && nombrados.includes(q.id)),
      tapas,
      antes: puestos,
    })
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
    lista.replaceChildren(...marcas.filter((q) => fuera.includes(q.id)).map((q) => letrero(q.fila)))
  }

  return {
    pon,
    paso,
    aLaVista: () => [...puestos.keys()],
    fuera: () => fuera,
    destruye: () => capa.remove(),
  }
}

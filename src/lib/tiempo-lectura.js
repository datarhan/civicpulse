// @ts-check

/**
 * El tiempo de lectura de una pieza, contado de su texto y no escrito a mano.
 *
 * Una cifra escrita en la instantánea se quedaría atrás en cuanto la pieza
 * crece (coste efectivo ya se amplió una vez), y nada la avisaría. Así que se
 * cuenta del texto que la página pinta (`TiempoLectura`, en la cabecera) y
 * con esta cuenta, la única.
 *
 * Cuenta la pieza tal como se abre: lo plegado queda fuera (`NO_CUENTA`).
 *
 * Una palabra es una tira de letras o cifras: «55.381,40 €» cuenta una, «—» y
 * «·» ninguna. 200 palabras por minuto es la velocidad de lectura en pantalla
 * que se usa de ordinario para texto informativo en castellano; una pieza con
 * tablas y cifras se lee más despacio, así que la cifra es un mínimo
 * razonable, no una promesa.
 */

export const PALABRAS_POR_MINUTO = 200

/** @param {string} texto */
export function contarPalabras(texto) {
  let n = 0
  for (const _ of String(texto).matchAll(/[\p{L}\p{N}]+(?:[.,'’\-/][\p{L}\p{N}]+)*/gu)) n++
  return n
}

/**
 * Minutos redondeados, nunca menos de uno: «0 min de lectura» no lo es.
 *
 * @param {number} palabras
 */
export function minutosDeLectura(palabras) {
  return Math.max(1, Math.round(palabras / PALABRAS_POR_MINUTO))
}

/**
 * Lo que no se lee como texto de la pieza y no cuenta:
 * - el SVG de las figuras (sus etiquetas son de un vistazo, no de lectura);
 * - el índice de secciones, que repite los títulos;
 * - lo plegado (`<details>`, menos su rótulo): la ficha de una empresa, el
 *   método, el registro de correcciones. Se abre a voluntad, y contarlo subía
 *   «basuras» de 30 a 36 minutos para quien la lee como se abre;
 * - la propia cifra de lectura.
 */
export const NO_CUENTA = [
  'svg',
  'script',
  'style',
  'nav',
  '#correcciones',
  'details > :not(summary)',
  '[data-tiempo-lectura]',
]

/**
 * Las palabras del texto de un nodo, sin lo que `NO_CUENTA` aparta. Trabaja
 * sobre una copia: el nodo de la página no se toca.
 *
 * Los trozos de texto se unen con un espacio y no con `textContent`: React no
 * pone nada entre dos párrafos, y «…del contrato.</p><p>El pliego…» se leía
 * como una sola palabra, «contrato.El». Una negrita a media palabra contaría
 * dos; en estas piezas no la hay.
 *
 * @param {Element} raiz
 */
export function palabrasDe(raiz) {
  const copia = /** @type {Element} */ (raiz.cloneNode(true))
  for (const n of copia.querySelectorAll(NO_CUENTA.join(','))) n.remove()
  const doc = raiz.ownerDocument
  const paseo = doc.createTreeWalker(copia, 4 /* NodeFilter.SHOW_TEXT */)
  const trozos = []
  for (let n = paseo.nextNode(); n; n = paseo.nextNode()) trozos.push(/** @type {Text} */ (n).data)
  return contarPalabras(trozos.join(' '))
}

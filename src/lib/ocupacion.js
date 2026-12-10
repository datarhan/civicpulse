// @ts-check
/**
 * Las ocupaciones de la Agència de Col·locació llegan en mayúsculas
 * («OPERADORES TORNEROS-FRESADORES (FABRICACIÓN)»): es el catálogo de
 * ocupaciones del SEPE tal como lo escribe el portal. Escrito así, en la
 * tarjeta y en la ficha, se lee como un grito y cuesta más de leer que el
 * resto de la línea (auditoría de las dos lecturas, §20, problema 4).
 *
 * Sólo cambia cómo se PINTA. El dato publicado guarda el texto de la fuente,
 * letra a letra (`detail.ocupaciones[].nombre` en empleo.json): quien lo
 * descarga o lo busca en el portal lo encuentra igual.
 *
 * Mayúscula de frase: la primera letra en mayúscula y el resto en minúscula,
 * salvo lo que en mayúsculas es una sigla y en minúsculas dejaría de serlo:
 *
 *   · con puntos entre letras: «P.V.C», «S.L.»;
 *   · sin ninguna vocal: «CNC», «PVC», «TPC»;
 *   · un número romano de dos letras o más: «II», «IV», «XXI»;
 *   · letras pegadas a una cifra: «C1», «B2»; una letra junto a «+»: «C+E»,
 *     «I+D»;
 *   · una consonante sola: la clase del carné («CARNÉ C»), «H/M». No la «Y»,
 *     que es la conjunción, ni la de una elisión («L'», «D'»).
 *
 * Una abreviatura con punto («DR.», «SR.») no es sigla: se escribe en
 * minúscula. Tras un punto que cierra frase, la mayúscula vuelve.
 *
 * Una sigla con vocal y sin puntos («ESO», «ADL») no se puede distinguir de
 * una palabra («ALA», «ORO») mirando sólo las letras: se escribe en minúscula.
 * El fallo es de estilo, nunca de contenido, y se ve al leerlo.
 *
 * Un texto que ya trae minúsculas no se toca: alguien lo escribió así.
 */

const VOCALES = /[AEIOUÁÉÍÓÚÜ]/
const ROMANO = /^(?=[IVXLC]{2,}$)C{0,3}(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/
const SIGLA_CON_PUNTOS = /^(\p{Lu}\.)+\p{Lu}?\.?$/u

/**
 * @param {string} palabra  una palabra en mayúsculas, con sus puntos pegados
 * @param {string} anterior  el carácter que la precede en el texto
 * @param {string} siguiente  el carácter que la sigue en el texto
 */
function esSigla(palabra, anterior, siguiente) {
  if (SIGLA_CON_PUNTOS.test(palabra) && palabra.replace(/\./g, '').length >= 2) return true
  // Una abreviatura con punto final («DR.») no es sigla; «S.L.» ya lo era arriba.
  if (palabra.endsWith('.')) return false
  if (/\p{N}/u.test(palabra) && /\p{L}/u.test(palabra)) return true
  if (!/^\p{Lu}+$/u.test(palabra)) return false
  if (palabra.length === 1) {
    if (anterior === '+' || siguiente === '+') return true
    // La elisión valenciana («L'ELIANA», «D'ATENCIÓ») es una palabra, no una sigla.
    if (/['’]/.test(siguiente)) return false
    return !VOCALES.test(palabra) && palabra !== 'Y'
  }
  if (ROMANO.test(palabra)) return true
  return !VOCALES.test(palabra)
}

/**
 * @param {string | null | undefined} texto  el nombre de la ocupación, como lo da la fuente
 * @returns {string}
 */
export function ocupacionLegible(texto) {
  if (!texto) return ''
  const s = String(texto).trim()
  // Ya trae minúsculas: se respeta.
  if (/\p{Ll}/u.test(s)) return s
  let primera = true
  return s.replace(/[\p{L}\p{N}.]+/gu, (palabra, desde) => {
    // Los puntos sueltos delante no son de la palabra.
    const limpia = palabra.replace(/^\.+/, '')
    if (!/\p{L}/u.test(limpia)) return palabra
    const sigla = esSigla(limpia, s.charAt(desde - 1), s.charAt(desde + palabra.length))
    let out = sigla ? palabra : palabra.toLocaleLowerCase('es')
    if (primera && !sigla) {
      const i = out.search(/\p{L}/u)
      out = out.slice(0, i) + out.charAt(i).toLocaleUpperCase('es') + out.slice(i + 1)
    }
    // Un punto que cierra la palabra cierra la frase, salvo en una sigla o en
    // una abreviatura sin vocal («DR.», «SR.»), cuyo punto es suyo.
    primera = !sigla && limpia.endsWith('.') && VOCALES.test(limpia.toLocaleUpperCase('es'))
    return out
  })
}

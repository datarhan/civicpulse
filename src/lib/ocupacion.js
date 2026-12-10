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
 *   · un número romano de dos letras o más: «II», «IV», «XXI».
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

/** @param {string} palabra  una palabra en mayúsculas, sin signos alrededor */
function esSigla(palabra) {
  if (SIGLA_CON_PUNTOS.test(palabra)) return true
  if (ROMANO.test(palabra)) return true
  return palabra.length >= 2 && /^\p{Lu}+$/u.test(palabra) && !VOCALES.test(palabra)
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
  return s.replace(/[\p{L}.]+/gu, (palabra) => {
    // Los puntos de una abreviatura van pegados; los de fin de frase, no.
    const limpia = palabra.replace(/^\.+/, '')
    if (!limpia) return palabra
    const sigla = esSigla(limpia.replace(/\.$/, '')) || SIGLA_CON_PUNTOS.test(limpia)
    let out = sigla ? palabra : palabra.toLocaleLowerCase('es')
    if (primera && !sigla) {
      const i = out.search(/\p{L}/u)
      out = out.slice(0, i) + out.charAt(i).toLocaleUpperCase('es') + out.slice(i + 1)
    }
    primera = false
    return out
  })
}

// @ts-check
/**
 * Si la ciudad con IA se puede enseñar. Lo preguntan la página, la compilación y la
 * comprobación de después de desplegar, y las tres con esta función.
 *
 * `isPromiseFrozen` enseña si duda, porque /promesas sigue en pie durante la veda. Aquí es
 * al revés: sólo se enseña cuando consta que no hay veda. Una fecha que no se entiende, una
 * clave que falta o un fichero que no se pudo leer la esconden.
 */

/** Los dos ficheros, dentro de `data/`. */
export const FICHEROS_IA = Object.freeze(['ciudad-ia.json', 'ciudad-ia-pasadas.json'])

/**
 * @param {unknown} promesas  lo que trae `promises.json`
 * @returns {'no' | 'si' | 'no-se-sabe'}
 */
export function estadoDeVeda(promesas, ahora = new Date()) {
  if (!promesas || typeof promesas !== 'object' || !('frozenUntil' in promesas)) return 'no-se-sabe'
  const hasta = promesas.frozenUntil
  if (hasta === null) return 'no'
  const fin = typeof hasta === 'string' ? new Date(hasta).getTime() : NaN
  if (Number.isNaN(fin)) return 'no-se-sabe'
  return ahora.getTime() < fin ? 'si' : 'no'
}

/** @param {unknown} promesas */
export const ciudadIaVisible = (promesas, ahora = new Date()) =>
  estadoDeVeda(promesas, ahora) === 'no'

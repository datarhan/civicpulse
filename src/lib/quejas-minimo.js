// @ts-check
import { registroUtilizable } from './reloj-lpacap'
/**
 * Cuántas quejas hacen falta para que el panel de /quejas dibuje sus cuatro
 * contadores (total, resueltas, pendientes, silencios) y sus dos repartos
 * («Qué se reporta más», «Dónde pasa»). Por debajo, una frase con los totales
 * (auditoría de las dos lecturas, §18; plan, 4a.11).
 *
 * Por qué 10:
 *
 *   · Un porcentaje sobre menos de diez quejas se mueve más de diez puntos con
 *     cada una que entra. «50 % resueltas» sobre dos es una queja, y se lee
 *     como una tasa.
 *   · Un reparto de «lo que más se reporta» con menos de diez filas no ordena
 *     nada: con una queja, cada tema y cada barrio que sale es «el primero».
 *   · Con una sola queja publicada, los cuatro contadores y las dos listas
 *     eran seis veces la misma queja.
 *
 * No es un umbral estadístico, que pediría bastante más: es el punto en que un
 * caso deja de bastar para cambiar lo que la página parece decir. Lo propuso
 * la sesión que lo implementó y lo decide el operador.
 *
 * No toca lo que la página enseña queja a queja (el listado, el mapa por
 * barrio), que ya va agregado al barrio y es lo que hay.
 */
export const MINIMO_QUEJAS_PARA_CIFRAS = 10

/**
 * @param {number | null | undefined} total  `stats.total` de quejas.json
 */
export function hayQuejasParaCifras(total) {
  return Number.isInteger(total) && /** @type {number} */ (total) >= MINIMO_QUEJAS_PARA_CIFRAS
}

/** Los estados de una queja que todavía no ha entrado en el registro. */
const ANTES_DEL_REGISTRO = new Set(['capturada', 'apoyada_verificada', 'cerrada_no_registrada'])

/**
 * Cuántas quejas están registradas en el Ayuntamiento, para la frase de
 * totales, o `null` si no se puede afirmar. Cuenta como los contadores
 * (`registroUtilizable`), pero la frase dice «ninguna registrada», y eso es
 * una afirmación: no se hace si el listado no está entero, ni si alguna queja
 * tiene número de registro, o un estado posterior al registro, sin una fecha
 * que se pueda leer. Entonces la frase calla esa parte en vez de decir cero.
 *
 * @param {{ stats?: { total?: number }, items?: any[] } | null | undefined} instantanea
 * @returns {number | null}
 */
export function registradasCiertas(instantanea) {
  const total = instantanea?.stats?.total
  const items = Array.isArray(instantanea?.items) ? instantanea.items : null
  if (!items || items.length !== total) return null
  let n = 0
  for (const q of items) {
    if (registroUtilizable(q.registered_at)) n++
    else if (q.registro_entry_number || !ANTES_DEL_REGISTRO.has(q.status)) return null
  }
  return n
}

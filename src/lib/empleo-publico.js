import { PROCESO_TIPOS } from '../scraper/procesos-selectivos'

/**
 * Las palabras que /empleo-publico define antes de su lista: las de los
 * títulos de los procesos. Son entradas del glosario (`src/glosario.js`), así
 * que la definición de la página y la de Cmd+K son la misma.
 */
export const TERMINOS_DE_ACCESO = [
  'oposicion',
  'concurso',
  'bolsaDeTrabajo',
  'estabilizacion',
  // No es una vía de acceso sino de dónde salen las plazas: un título dice
  // «OEP 2020» y la página no lo explicaba.
  'oep',
]

/**
 * Los procesos agrupados por tipo, en el orden de `PROCESO_TIPOS`; dentro de
 * cada grupo, el de la página del Ayuntamiento. Un tipo que el clasificador no
 * conoce va a `otro` en vez de perderse, y un grupo vacío no sale.
 * @param {{ tipo: string }[]} procesos
 * @returns {{ tipo: string, procesos: any[] }[]}
 */
export function agruparProcesos(procesos) {
  const porTipo = new Map(PROCESO_TIPOS.map((tipo) => [tipo, []]))
  for (const p of procesos || []) {
    porTipo.get(porTipo.has(p.tipo) ? p.tipo : 'otro').push(p)
  }
  return PROCESO_TIPOS.filter((tipo) => porTipo.get(tipo).length > 0).map((tipo) => ({
    tipo,
    procesos: porTipo.get(tipo),
  }))
}

/**
 * Cómo está el plazo de solicitudes de un proceso el día de la sede `hoy`
 * (AAAA-MM-DD). El estado lo pone la fecha de lectura, no el raspado: la
 * instantánea guarda desde y hasta, y un plazo que se cerró ayer no puede
 * seguir diciendo «abierto» hasta el próximo raspado.
 *
 * - `por-abrir`: aún no ha empezado.
 * - `abierto`: entre el primer y el último día, ambos incluidos. Sin calendario
 *   del año (`hasta` null), sólo hasta la cota `hastaNoAntesDe`, que nunca
 *   adelanta el último día real.
 * - `cerrado`: pasado el último día. Es el plazo de SOLICITUDES: el proceso
 *   sigue con sus listas, sus pruebas y sus nombramientos.
 *   Sin calendario, también es `cerrado` pasada la cota alta `hastaNoDespuesDe`
 *   (un año no tiene más de catorce fiestas laborales): se sabe que cerró, no
 *   qué día.
 * - `sin-ultimo-dia`: entre las dos cotas, sin calendario para saber más.
 * - `null`: no hay plazo localizado.
 *
 * @param {{ desde: string, hasta: string | null, hastaNoAntesDe?: string, hastaNoDespuesDe?: string } | null | undefined} plazo
 * @param {string} hoy
 * @returns {'por-abrir' | 'abierto' | 'cerrado' | 'sin-ultimo-dia' | null}
 */
export function estadoDelPlazo(plazo, hoy) {
  if (!plazo || !plazo.desde) return null
  if (hoy < plazo.desde) return 'por-abrir'
  if (plazo.hasta) return hoy <= plazo.hasta ? 'abierto' : 'cerrado'
  if (plazo.hastaNoAntesDe && hoy <= plazo.hastaNoAntesDe) return 'abierto'
  if (plazo.hastaNoDespuesDe && hoy > plazo.hastaNoDespuesDe) return 'cerrado'
  return 'sin-ultimo-dia'
}

/**
 * El día de hoy en la sede (Europe/Madrid), AAAA-MM-DD: el plazo se cuenta en
 * días de la sede, y a las 23:30 en Canarias ya es mañana en Riba-roja.
 * @param {Date} [ahora]
 * @returns {string}
 */
export function hoyEnLaSede(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)
}

/**
 * El artículo ante el 1 y el 11 en valenciano se apostrofa: «del 1 de juny» →
 * «de l’1 de juny», «al 11 de» → «a l’11 de», «entre el 1» → «entre l’1». Las
 * fechas salen de `Intl` y las plantillas no saben qué día les toca.
 *
 * @param {string} texto
 */
export function apostrofa(texto) {
  return texto
    .replace(/\b(del|de|al) (1|11)(?= d)/g, (_, a, n) => `${a === 'al' ? 'a' : 'de'} l’${n}`)
    .replace(/\bel (1|11)(?= d)/g, 'l’$1')
}

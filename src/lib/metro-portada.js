// @ts-check
/**
 * Qué horario del metro publica la portada: el que está EN VIGOR, no el que
 * conteste primero.
 *
 * Hay dos fuentes y no son intercambiables: el GTFS estático de FGV
 * —`public/data/metro-schedule.json`, que `useMetroSchedule` sirve por
 * `findNext(slug, now)`— y la tabla transcrita a mano de fgv.es —`useNextMetro`—.
 * Cada una dice hasta cuándo vale. Durante 2026 el GTFS que leíamos, de una
 * dirección abandonada, declaraba `validThrough: 2025-12-31`, y la cabecera
 * hacía `gtfs ? gtfs : transcripcion`: publicaba el caducado por el mero hecho de
 * responder, con el descargo del otro debajo. Desde el 29-12-2026 se lee el de la
 * web de FGV; la regla se queda, porque el siguiente también caducará.
 *
 * De ahí las reglas, en este orden:
 *
 *   1. Si alguna está en vigor a `ahora`, manda ésa. Entre dos en vigor manda el
 *      GTFS, que es el dato de la fuente y no una transcripción nuestra.
 *   2. Si ninguna lo está, se publica la menos vieja como REFERENCIA. Un horario
 *      caducado sigue siendo útil —los trenes no cambian todos los años— pero no
 *      puede anunciarse como vigente.
 *   3. Una validez ilegible o ausente no es vigencia. `new Date('pronto')` es
 *      Invalid Date y toda comparación con NaN da false, así que un «¿caducó?»
 *      escrito al revés colaría cualquier cosa como buena.
 *   4. Sin ninguna fuente utilizable, `null`. Ausencia no es cero: la cabecera
 *      prefiere no pintar el chip a pintar una salida que no puede sostener.
 *
 * Ninguna de las dos es tiempo real, y aquí no hay campo que lo sugiera: FGV no
 * publica una API libre de llegadas. (El `isRealtime` que arrastraba la cabecera
 * ya no existía cuando se escribió esto: se fue en el PR anterior. La prueba que
 * lo vigila es una fianza de política, no la red de un defecto vivo, y conviene
 * saber cuál de las dos cosas es.)
 *
 * La aritmética de las salidas no vive aquí: la tabla transcrita la fija
 * `tests/parse-next-metro.test.ts` y la del GTFS es de `lib/horario-metro.js`, con
 * las salidas de pasada la medianoche. Esto sólo elige entre dos respuestas ya
 * hechas.
 *
 * El globo de estación del mapa pregunta lo mismo: `vigenciaDe` y `pieDelHorario`
 * viven aquí para que la portada y el mapa no puedan decir dos cosas distintas
 * del mismo horario. Hasta que se mudaron, el globo del GTFS leía «AAAA-MM-DD»
 * como la medianoche UTC y las dos tablas transcritas no miraban la fecha.
 */
import { rellena } from './formatters'

/** En vigor a la hora de mirar, o publicado como referencia declarada. */
export const VIGENCIA = /** @type {const} */ ({
  enVigor: 'enVigor',
  referencia: 'referencia',
})

/**
 * Los milisegundos en que CADUCA una validez, o null si no se puede leer.
 *
 * Una fecha sin hora —«2026-12-31»— la lee `Date` como medianoche UTC, así que en
 * Madrid ese día quedaba «no vigente» desde la 01:00: veintitrés horas de un día
 * que todavía valía. Una validez por días vale hasta el final del día, no hasta
 * su principio.
 *
 * Y hasta el final del día EN MADRID, que es donde circula el metro. La versión
 * anterior leía «23:59:59» en la zona del reloj que ejecuta el código: en un
 * navegador de Riba-roja da lo mismo, pero en la integración continua, que va en
 * UTC, el día acababa dos horas tarde, y a un lector de fuera el horario le
 * caducaba a la medianoche de su casa. Salió la primera vez que la suite corrió
 * en un PR.
 */
function finDeVigencia(valor) {
  if (typeof valor !== 'string') return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return finDelDiaEnMadrid(valor)
  const t = new Date(valor).getTime()
  return Number.isFinite(t) ? t : null
}

/** La hora civil de Madrid de un instante, por partes. */
const RELOJ_DE_MADRID = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Madrid',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/**
 * El último segundo de un día civil de Madrid, como instante; null si ese día no
 * existe («2026-02-30» no es un día que se pueda agotar).
 *
 * La diferencia con UTC se lee del calendario de zonas y no se escribe a mano: es
 * +01:00 en invierno y +02:00 en verano, y un desfase fijo correría el final del
 * día una hora durante medio año. Se mide a las 23:59:59 UTC de esa fecha, que en
 * Madrid cae entre la 00:59:59 y la 01:59:59 del día siguiente: antes de las 02:00
 * y las 03:00 a las que cambia la hora, así que es el desfase de esa misma noche.
 *
 * @param {string} fecha  «AAAA-MM-DD»
 * @returns {number | null}
 */
function finDelDiaEnMadrid(fecha) {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const comoSiFueraUTC = Date.UTC(anio, mes - 1, dia, 23, 59, 59)
  const leido = new Date(comoSiFueraUTC)
  if (
    leido.getUTCFullYear() !== anio ||
    leido.getUTCMonth() !== mes - 1 ||
    leido.getUTCDate() !== dia
  ) {
    return null
  }
  const partes = Object.fromEntries(
    RELOJ_DE_MADRID.formatToParts(leido).map((p) => [p.type, p.value]),
  )
  const relojDeMadrid = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour),
    Number(partes.minute),
    Number(partes.second),
  )
  return comoSiFueraUTC - (relojDeMadrid - comoSiFueraUTC)
}

/**
 * ¿Vale esta validez a esta hora?
 *
 * Exportada porque el globo de estación del mapa tiene que preguntar LO MISMO.
 * Mientras lo decidía por su cuenta —«si el GTFS contesta, el GTFS»— la cabecera
 * publicaba el horario en vigor y el globo al que ella misma manda al lector
 * seguía sirviendo el GTFS de 2025: a las 22:55 de un laborable, 22:51 arriba y
 * 23:02 en el mapa. Una sola regla y un solo sitio donde vive.
 */
export function estaEnVigor(validez, ahora = new Date()) {
  const hasta = finDeVigencia(validez)
  return hasta != null && hasta >= ahora.getTime()
}

/**
 * La vigencia de una validez a una hora: la pregunta de `estaEnVigor`, con nombre.
 * La usan la portada (`metroDeLaPortada`) y el globo de estación del mapa.
 *
 * @param {string | null | undefined} validez
 * @param {Date} [ahora]
 */
export function vigenciaDe(validez, ahora = new Date()) {
  return estaEnVigor(validez, ahora) ? VIGENCIA.enVigor : VIGENCIA.referencia
}

/**
 * ¿Manda el GTFS sobre la tabla transcrita? En vigor, sí. Con los dos caducados, el menos viejo,
 * y a igual fecha el GTFS, que es el dato de la fuente. Lo preguntan la portada y el globo de
 * estación: mientras el globo sólo miraba «en vigor», el día que caducasen los dos la portada
 * habría dado las horas de uno y el mapa las del otro.
 *
 * @param {string | null | undefined} gtfs  hasta cuándo vale el GTFS
 * @param {string | null | undefined} transcrita  hasta cuándo vale la tabla
 * @param {Date} [ahora]
 */
export function gtfsManda(gtfs, transcrita, ahora = new Date()) {
  if (estaEnVigor(gtfs, ahora)) return true
  if (estaEnVigor(transcrita, ahora)) return false
  return (finDeVigencia(gtfs) ?? -Infinity) >= (finDeVigencia(transcrita) ?? -Infinity)
}

/**
 * El pie de un horario, el mismo en la portada y en el globo de estación del mapa.
 *
 * `fuente` llega ya escrita en el idioma de quien lee: «FGV GTFS» no se traduce
 * (es el nombre del feed) y la tabla transcrita sí. Un horario fuera de vigencia
 * se publica diciendo que es de REFERENCIA, con su año, en vez de citar una fecha
 * ya pasada como si valiera: «válido hasta 2025-12-31» impreso en 2026 se lee
 * como la garantía de un horario que caducó hace meses.
 *
 * @param {{ fuente: string, validoHasta: string | null | undefined, vigencia: string }} horario
 * @param {(clave: string) => string} t
 * @returns {string}
 */
export function pieDelHorario({ fuente, validoHasta, vigencia }, t) {
  if (vigencia === VIGENCIA.referencia) {
    const año = validoHasta ? ` (${String(validoHasta).slice(0, 4)})` : ''
    return rellena(t('vivo.horario.referencia'), { fuente: `${fuente}${año}` })
  }
  return rellena(t('vivo.horario.valido'), { fuente, fecha: validoHasta ?? '' })
}

/**
 * El GTFS reducido a la salida que la portada publica: L9 hacia València desde
 * el término de Riba-roja. Sin esa dirección no hay fuente — está bien formado y
 * no trae el dato, que es ausencia, no un dato vacío.
 */
function candidatoGtfs(gtfs) {
  const salida = (gtfs?.departures ?? []).find((d) => d?.line === 'L9' && d?.heading === 'València')
  if (!salida) return null
  return {
    origen: 'gtfs',
    stationName: gtfs?.stop?.label ?? 'Riba-roja de Túria',
    departureLabel: salida.label,
    minutesAway: salida.minutesAway,
    afterMidnight: !!salida.afterMidnight,
    heading: salida.heading,
    validoHasta: typeof gtfs?.validThrough === 'string' ? gtfs.validThrough : null,
  }
}

/** La transcripción, tal y como la devuelve `useNextMetro()`. */
function candidatoTranscripcion(t) {
  if (!t || typeof t.departureLabel !== 'string') return null
  return {
    origen: 'transcripcion',
    stationName: t.stationName,
    departureLabel: t.departureLabel,
    minutesAway: t.minutesAway,
    afterMidnight: !!t.afterMidnight,
    heading: t.heading || 'València',
    validoHasta: typeof t.scheduleValidUntil === 'string' ? t.scheduleValidUntil : null,
  }
}

/**
 * @param {{gtfs: any, transcripcion: any, ahora?: Date}} entrada
 * @returns {null | {origen: string, vigencia: string, stationName: string,
 *   departureLabel: string, minutesAway: number, afterMidnight: boolean,
 *   heading: string, validoHasta: string|null}}
 */
export function metroDeLaPortada({ gtfs, transcripcion, ahora = new Date() }) {
  // Un horario en vigor que no trae ningún tren es un dato —un corte por obras—, no una fuente
  // que falte: la tabla transcrita anunciaría el tren de siempre.
  if (gtfs?.departures?.length === 0 && estaEnVigor(gtfs.validThrough, ahora)) return null
  const deGtfs = candidatoGtfs(gtfs)
  const deTabla = candidatoTranscripcion(transcripcion)
  // Quién manda se PREGUNTA a `gtfsManda`; no se recalcula aquí. Tenerlo dos veces es cómo la
  // portada y el globo acabaron una vez publicando dos horarios.
  const elegido =
    deGtfs && deTabla
      ? gtfsManda(deGtfs.validoHasta, deTabla.validoHasta, ahora)
        ? deGtfs
        : deTabla
      : (deGtfs ?? deTabla)
  if (!elegido) return null

  return {
    ...elegido,
    vigencia: vigenciaDe(elegido.validoHasta, ahora),
  }
}

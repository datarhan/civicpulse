// @ts-check
/**
 * El próximo tren de una estación, sobre `public/data/metro-schedule.json`.
 *
 * El fichero da minutos desde el comienzo del día de SERVICIO, que no es el día civil: el
 * tren de la 1:41 del sábado es el minuto 1541 del viernes. Por eso se miran tres días de
 * servicio: el de ayer (su cola, pasada la medianoche), el de hoy y el de mañana, para que
 * tras el último tren se diga cuál es el primero.
 *
 * Todo en hora de Madrid, que es donde circula el metro, y no en la del aparato. Y contando
 * como manda GTFS, desde doce horas antes del mediodía: las dos noches del cambio de hora la
 * medianoche no cae a doce horas del mediodía, y contar desde ella correría los trenes una hora.
 */

const RELOJ = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Madrid',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const MINUTO = 60_000

/** @param {number} t @returns {{ fecha: string, hora: string }} la fecha y la hora en Madrid */
export function enMadrid(t) {
  const p = Object.fromEntries(RELOJ.formatToParts(t).map((x) => [x.type, x.value]))
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

/** @param {string} fecha @param {number} dias */
function masDias(fecha, dias) {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 24 * 60 * MINUTO)
    .toISOString()
    .slice(0, 10)
}

/** El minuto 0 del día de servicio: el mediodía de Madrid menos doce horas. */
function comienzo(fecha) {
  // A las 11:00 UTC en Madrid son las 12:00 en invierno y las 13:00 en verano.
  const t = Date.parse(`${fecha}T11:00:00Z`)
  return t - (Number(enMadrid(t).hora.slice(0, 2)) - 12) * 60 * MINUTO - 12 * 60 * MINUTO
}

/**
 * El cuadro que rige una fecha. Que el horario esté o no en vigor lo decide
 * `lib/metro-portada.js`; aquí, fuera de su validez, rige el del día de la semana.
 *
 * @param {any} horario
 * @param {string} fecha  «AAAA-MM-DD»
 * @returns {string | undefined}
 */
export function cuadroDe(horario, fecha) {
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7
  return horario?.fechas?.[fecha] ?? horario?.semana?.[dia]
}

/**
 * @typedef {{ linea: string, sentido: string, heading: string, label: string,
 *   minutos: number, manana: boolean }} Salida
 *
 * La próxima salida por línea y destino. Un destino que hoy ya no tiene trenes sólo se
 * anuncia para mañana si su sentido entero ha terminado: si no, a mediodía saldría el tren
 * de dentro de dieciocho horas al lado del de dentro de diez minutos.
 *
 * @param {any} horario
 * @param {string} slug
 * @param {Date} ahora
 * @returns {Salida[]}
 */
export function proximas(horario, slug, ahora) {
  const lineas = horario?.stops?.[slug]?.lines
  if (!lineas || !horario.semana) return []
  // Al minuto: el tren que sale en este minuto todavía se anuncia, como «ahora».
  const t = Math.floor(ahora.getTime() / MINUTO) * MINUTO
  const hoy = enMadrid(t).fecha
  const dias = [-1, 0, 1].map((d) => {
    const fecha = masDias(hoy, d)
    return { d, cuadro: cuadroDe(horario, fecha), desde: comienzo(fecha) }
  })

  /** @type {(Salida & { dia: number })[]} */
  const halladas = []
  for (const [linea, info] of Object.entries(lineas))
    for (const dir of info.directions ?? []) {
      /** @type {{ sale: number, dia: number } | null} */
      let mejor = null
      for (const { d, cuadro, desde } of dias)
        for (const m of (cuadro && dir.departures?.[cuadro]) || []) {
          const sale = desde + m * MINUTO
          if (sale >= t && (!mejor || sale < mejor.sale)) mejor = { sale, dia: d }
        }
      if (!mejor) continue
      const reloj = enMadrid(mejor.sale)
      halladas.push({
        linea,
        sentido: dir.sentido,
        heading: dir.heading,
        label: reloj.hora,
        minutos: Math.round((mejor.sale - t) / MINUTO),
        manana: reloj.fecha !== hoy,
        dia: mejor.dia,
      })
    }

  return halladas
    .filter(
      (s) =>
        s.dia < 1 ||
        !halladas.some((o) => o.linea === s.linea && o.sentido === s.sentido && o.dia < 1),
    )
    .map(({ dia: _, ...s }) => s)
}

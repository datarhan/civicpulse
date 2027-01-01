import { DIAS, estado, hhmm } from '../../ciudad/dia'
import { rellena } from '../../lib/formatters'

/** El nombre de un día de la semana. El 1 de enero de 2024 fue lunes. */
export const nombreDia = (d, locale, forma = 'long') =>
  new Date(Date.UTC(2024, 0, d)).toLocaleDateString(locale === 'ca' ? 'ca-ES' : 'es-ES', {
    weekday: forma,
    timeZone: 'UTC',
  })

/** «de lunes a viernes», «martes y jueves», «todos los días». */
export function losDias(dias, t, locale) {
  if (dias.length === 7) return t('ciudad.dia.todos')
  const n = (d) => nombreDia(d, locale)
  const seguidos = dias.every((d, i) => !i || d === dias[i - 1] + 1)
  if (dias.length > 2 && seguidos)
    return rellena(t('ciudad.dia.deA'), { de: n(dias[0]), a: n(dias[dias.length - 1]) })
  return new Intl.ListFormat(locale === 'ca' ? 'ca' : 'es').format(dias.map(n))
}

/** Los tramos, juntando las horas de los mismos días: [días, «9:00–14:00, 17:00–20:00»]. */
export function horario(tramos, t, locale) {
  const juntos = new Map()
  for (const [dias, a, b] of tramos) {
    const k = dias.join()
    if (!juntos.has(k)) juntos.set(k, { dias, horas: [] })
    juntos.get(k).horas.push(`${hhmm(a)}–${hhmm(b)}`)
  }
  return [...juntos.values()].map(({ dias, horas }) => [
    losDias(dias, t, locale),
    horas.join(' · '),
  ])
}

/** Qué pasa ahí a esa hora. Si otra página oficial dice otra cosa a esa hora, se avisa. */
export function dice(centro, d, min, t) {
  const uno = segun(centro, d, min, t)
  if (!centro.otra) return uno
  const otro = segun({ ...centro, tramos: centro.otra.tramos }, d, min, t)
  if (otro.texto === uno.texto) return uno
  return { ...uno, texto: rellena(t('ciudad.dia.disputa'), { texto: uno.texto }) }
}
function segun(centro, d, min, t) {
  const e = estado(centro.tramos, false, d, Math.floor(min))
  const texto = e.abierto
    ? rellena(t('ciudad.dia.abiertoHasta'), { hora: hhmm(e.hasta) })
    : e.abre !== null
      ? rellena(t('ciudad.dia.abre'), { hora: hhmm(e.abre) })
      : t(
          centro.tramos.some(([dias]) => dias.includes(d))
            ? 'ciudad.dia.cerrado'
            : 'ciudad.dia.noAbre',
        )
  if (centro.siempre === 'operativa') return { abierto: true, texto: t('ciudad.dia.operativa') }
  // En festivo no se sabe si dan cita: quedan las urgencias.
  if (centro.siempre === 'urgencias' && !centro.tramos.length)
    return { abierto: true, texto: t('ciudad.ahora.urgencias') }
  if (centro.siempre === 'urgencias')
    return { abierto: true, texto: rellena(t('ciudad.dia.urgencias'), { texto }) }
  return { abierto: e.abierto, texto }
}

/** Lo que hoy le toca a cada tarea, con los nombres del cartel. */
export const queToca = (horarios, recorridos, tarea, d) => {
  const z = horarios.zonas.find((x) => x.tarea === tarea && x.dia === d)
  return {
    zona: z ?? null,
    areas: (z?.areas ?? []).map((id) => ({ id, nombre: recorridos?.areas[id]?.nombre ?? id })),
    sinPunto: z?.sinPunto ?? [],
    // También el día que no toca: es a quien hay que llamar.
    aviso: horarios.zonas.find((x) => x.tarea === tarea)?.avisoPrevio ?? null,
  }
}

/** En qué pestaña sale lo que no se ha encontrado y lo que sólo se enlaza. */
export const PESTANA_DE = {
  residuos: 'limpieza',
  jardineria: 'limpieza',
  agricultura: 'limpieza',
}
export const deLaPestana = (L, pestana) =>
  L.filter((x) => (PESTANA_DE[x.familia] ?? 'centros') === pestana)

export { DIAS }

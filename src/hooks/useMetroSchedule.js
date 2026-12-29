// @ts-check
import { useMemo } from 'react'
import { proximas } from '../lib/horario-metro'
import { useJsonFetch } from './useJsonFetch'

/**
 * El horario del metro que `scripts/scrape-fgv-gtfs.ts` saca del GTFS de FGV y deja en
 * `public/data/metro-schedule.json`: las salidas de cada estación por cuadro horario, y qué
 * cuadro rige cada fecha (el de su día de la semana, salvo las que lista `fechas`).
 *
 * `findNext(slug, now)` da las próximas salidas de una estación, una por línea y destino:
 *
 *   [{ line: 'L9', heading: 'València', label: '06:06', afterMidnight, minutesAway }]
 *
 * `afterMidnight` dice que la salida es ya de mañana en el calendario. La cuenta es de
 * `src/lib/horario-metro.js`.
 *
 * Quién manda entre este horario y la tabla transcrita de `useNextMetro.js` lo decide
 * `src/lib/metro-portada.js`, y lo decide por VIGENCIA: responder no hace válido a nadie. Si no
 * hay datos —error de red, estación no cubierta— `findNext` devuelve null y el selector se
 * queda con la otra fuente.
 */
export function useMetroSchedule() {
  const state = useJsonFetch('/data/metro-schedule.json')

  const findNext = useMemo(() => {
    const data = state.data
    return (slug, now) => {
      const stop = data?.stops?.[slug]
      if (!stop) return null
      return {
        stop,
        validThrough: data.validThrough,
        source: data.source,
        departures: proximas(data, slug, now).map((s) => ({
          line: s.linea,
          heading: s.heading,
          label: s.label,
          afterMidnight: s.manana,
          minutesAway: s.minutos,
        })),
      }
    }
  }, [state.data])

  return { ...state, findNext }
}

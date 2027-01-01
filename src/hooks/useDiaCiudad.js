// @ts-check
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ahora } from '../ciudad/ahora'
import { DIA, siguiente } from '../ciudad/dia'
import { lee } from '../ciudad/horarios'
import { vigentes } from '../ciudad/salidas-dia'
import { enMadrid } from '../lib/horario-metro'
import { useJsonFetch } from './useJsonFetch'

const AUSENTE = { htmlEsAusente: true }

/**
 * Los tres ficheros de «Un día en Riba-roja», sólo si se piden. Cada uno falla por su cuenta: sin
 * el metro quedan los autobuses, y sin los recorridos queda la tabla.
 *
 * @param {boolean} pedido
 */
export function useDiaCiudad(pedido) {
  const metro = useJsonFetch(pedido ? '/data/metro-dia.json' : null, null, AUSENTE)
  const escrito = useJsonFetch(pedido ? '/data/ciudad-dia/horarios.json' : null, null, AUSENTE)
  const osm = useJsonFetch(pedido ? '/data/ciudad-dia/recorridos.json' : null, null, AUSENTE)
  const hoy = enMadrid(Date.now()).fecha
  const cargando = metro.loading || escrito.loading || osm.loading
  return useMemo(() => {
    if (!pedido) return null
    const rige = metro.data?.cuadros && hoy >= metro.data.desde && hoy <= metro.data.hasta
    let h = null
    try {
      if (escrito.data) h = vigentes(lee(escrito.data), hoy)
    } catch (e) {
      console.warn('[ciudad]', e)
    }
    const vale = rige ? metro.data : null
    const horarios = h?.horarios ?? null
    const recorridos = osm.data?.vias ? osm.data : null
    return {
      cargando,
      metro: vale,
      metroHasta: metro.data?.hasta && !rige ? metro.data.hasta : null,
      horarios,
      recorridos,
      caducados: h?.caducados ?? [],
      // Lo que dibuja la escena. El mismo objeto mientras no cambien los ficheros.
      escena: cargando ? null : { metro: vale, horarios, recorridos },
    }
  }, [pedido, cargando, metro.data, escrito.data, osm.data, hoy])
}

/** Minutos del reloj por cada segundo. */
export const RITMOS = [1, 4, 15]
/** El del reloj de verdad. */
const REAL = 1 / 60
/** Diez minutos antes de que abran los colegios: a esa hora hay de todo. */
const NORMAL = 9 * 60 + 5

/** @param {URLSearchParams} params lo que pide la dirección, o null donde no se entiende */
export function pideDireccion(params) {
  const d = params.get('dia')
  const h = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(params.get('hora') ?? '')
  return {
    dia: d && /^[1-7]$/.test(d) ? Number(d) : null,
    min: h ? Number(h[1]) * 60 + Number(h[2]) : null,
  }
}

/**
 * El reloj del día. Se abre en `vivo`: la hora de Riba-roja, al ritmo de verdad. `hoy` es la fecha
 * cuyos horarios se enseñan: sigue puesta si se para, y se quita al mover la hora o el día, que
 * pasan a ser los de una semana normal. Lo mueve la escena, que avisa cuatro veces
 * por segundo; sin escena anda solo.
 *
 * @param {object} o
 * @param {boolean} o.puesto @param {URLSearchParams} o.params @param {boolean} o.conEscena
 * @param {boolean} o.quieto @param {(dia: number | null, min: number) => void} o.alParar sin día, es ahora
 * @param {() => { dia: number, min: number } | undefined} o.exacto la hora de la escena
 */
export function useReloj({ puesto, params, conEscena, quieto, alParar, exacto }) {
  const [r, setR] = useState(() => de(params, quieto))
  const ultimo = useRef(r)
  ultimo.current = r
  const laHora = useRef(exacto)
  laHora.current = exacto
  const avisa = useRef(alParar)
  avisa.current = alParar

  // Al entrar en el día se mira la dirección; al salir, el reloj se para.
  const estaba = useRef(puesto)
  /** El día y la hora con que se entra, si los pide la página y no la dirección. */
  const pedido = useRef(null)
  useEffect(() => {
    if (puesto === estaba.current) return
    estaba.current = puesto
    const suyo = pedido.current
    pedido.current = null
    setR((x) =>
      puesto ? { ...de(params, quieto), ...suyo, orden: x.orden + 1 } : { ...x, anda: false },
    )
  }, [puesto, params, quieto])

  // Todo lo que cambia el lector saca el reloj de la hora de verdad.
  const pon = useCallback(
    (x) =>
      setR((v) => ({
        ...v,
        vivo: false,
        hoy: null,
        ritmo: v.vivo ? RITMOS[0] : v.ritmo,
        ...x,
        orden: v.orden + 1,
      })),
    [],
  )
  const alReloj = useCallback((min, dia) => {
    // Lo que diga la escena después de parar llega tarde: manda lo que se ha pedido.
    setR((v) => (v.anda && (v.min !== min || v.dia !== dia) ? { ...v, min, dia } : v))
  }, [])

  // En vivo manda el reloj de verdad: la escena se atrasa si la pestaña estuvo en el fondo.
  useEffect(() => {
    if (!puesto || !r.vivo) return undefined
    const ajusta = () => {
      const v = ultimo.current
      const suya = (v.anda && laHora.current()) || null
      const x = suya ?? v
      const a = ahora(Date.now())
      const bien = suya ? Math.abs(x.min - a.min) < 0.5 : Math.floor(x.min) === Math.floor(a.min)
      if (v.hoy === a.fecha && x.dia === a.dia && bien) return
      setR((q) => (q.vivo ? { ...q, hoy: a.fecha, dia: a.dia, min: a.min, orden: q.orden + 1 } : q))
    }
    const id = setInterval(ajusta, 1000)
    document.addEventListener('visibilitychange', ajusta)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', ajusta)
    }
  }, [puesto, r.vivo])

  useEffect(() => {
    if (!puesto || !r.anda || r.vivo || conEscena) return undefined
    const id = setInterval(
      () =>
        setR((v) => {
          const min = quieto ? Math.floor(v.min / 10) * 10 + 10 : v.min + v.ritmo
          return min < DIA ? { ...v, min } : { ...v, min: min - DIA, dia: siguiente(v.dia) }
        }),
      1000,
    )
    return () => clearInterval(id)
  }, [puesto, r.anda, r.vivo, r.ritmo, conEscena, quieto])

  /** La hora exacta: la de React llega hasta un cuarto de segundo tarde, y se vería el salto. */
  const ya = () => {
    const x = (r.anda && exacto()) || r
    return { dia: x.dia, min: Math.floor(x.min) }
  }
  /** Volver a la hora de verdad. */
  const alVivo = () => {
    pon(enVivo(quieto))
    avisa.current(null, 0)
  }
  return {
    ...r,
    alReloj,
    /** Entrar a la hora de un colegio, en una semana normal: el de hoy, o un lunes en fin de semana. */
    alColegio() {
      const { dia } = ahora(Date.now())
      pedido.current = { ...momento(dia > 5 ? 1 : dia, NORMAL), anda: !quieto }
    },
    alVivo,
    ponAnda(anda) {
      // Parar hoy no cambia de día, y seguir es volver a la hora de verdad.
      if (r.hoy && !r.vivo) return alVivo()
      const x = ya()
      if (r.vivo && !anda) return pon({ ...x, anda, hoy: r.hoy })
      pon({ ...x, anda })
      if (!anda) avisa.current(x.dia, x.min)
    },
    ponRitmo: (ritmo) => pon({ ...ya(), ritmo, anda: r.anda || r.vivo }),
    ponDia(dia) {
      const { min } = ya()
      pon({ dia, min })
      avisa.current(dia, min)
    },
    /** Mientras se arrastra. La dirección se escribe al soltar. */
    ponMin: (min) => pon({ min, anda: false }),
    suelta() {
      const { anda, dia, min } = ultimo.current
      if (!anda) avisa.current(dia, min)
    },
  }
}

const momento = (dia, min) => ({
  dia,
  min,
  vivo: false,
  hoy: /** @type {string | null} */ (null),
  anda: false,
  ritmo: RITMOS[0],
  orden: 0,
})

/** Quien pide menos movimiento ve la hora cambiar cada minuto, sin nada en medio. */
function enVivo(quieto) {
  const { fecha, dia, min } = ahora(Date.now())
  return { dia, min, vivo: true, hoy: fecha, anda: !quieto, ritmo: REAL }
}

function de(params, quieto) {
  const { dia, min } = pideDireccion(params)
  if (dia === null && min === null) return { ...momento(1, 0), ...enVivo(quieto) }
  // Un momento compartido se abre parado en ese momento.
  return momento(dia ?? ahora(Date.now()).dia, min ?? NORMAL)
}

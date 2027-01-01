// @ts-check
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
 * El reloj del día. Lo mueve la escena, que avisa cuatro veces por segundo; sin escena anda solo.
 *
 * @param {object} o
 * @param {boolean} o.puesto @param {URLSearchParams} o.params @param {boolean} o.conEscena
 * @param {boolean} o.quieto @param {(dia: number, min: number) => void} o.alParar
 * @param {() => { dia: number, min: number } | undefined} o.exacto la hora de la escena
 */
export function useReloj({ puesto, params, conEscena, quieto, alParar, exacto }) {
  const [r, setR] = useState(() => de(params, quieto))
  const ahora = useRef(r)
  ahora.current = r
  const avisa = useRef(alParar)
  avisa.current = alParar

  // Al entrar en el día se mira la dirección; al salir, el reloj se para.
  const estaba = useRef(puesto)
  /** El día con el que se entra, si lo pide la página y no la dirección. */
  const pedido = useRef(null)
  useEffect(() => {
    if (puesto === estaba.current) return
    estaba.current = puesto
    const suyo = pedido.current
    pedido.current = null
    setR((x) =>
      puesto
        ? { ...de(params, quieto), ...suyo, ritmo: x.ritmo, orden: x.orden + 1 }
        : { ...x, anda: false },
    )
  }, [puesto, params, quieto])

  const pon = useCallback((x) => setR((v) => ({ ...v, ...x, orden: v.orden + 1 })), [])
  const alReloj = useCallback((min, dia) => {
    // Lo que diga la escena después de parar llega tarde: manda lo que se ha pedido.
    setR((v) => (v.anda && (v.min !== min || v.dia !== dia) ? { ...v, min, dia } : v))
  }, [])

  useEffect(() => {
    if (!puesto || !r.anda || conEscena) return undefined
    const id = setInterval(
      () =>
        setR((v) => {
          const min = quieto ? Math.floor(v.min / 10) * 10 + 10 : v.min + v.ritmo
          return min < DIA ? { ...v, min } : { ...v, min: min - DIA, dia: siguiente(v.dia) }
        }),
      1000,
    )
    return () => clearInterval(id)
  }, [puesto, r.anda, r.ritmo, conEscena, quieto])

  /** La hora exacta: la de React llega hasta un cuarto de segundo tarde, y se vería el salto. */
  const ya = () => {
    const x = (r.anda && exacto()) || r
    return { dia: x.dia, min: Math.floor(x.min) }
  }
  return {
    ...r,
    alReloj,
    hoy,
    /** @param {number | null} dia null, el de hoy */
    alEntrar: (dia) => (pedido.current = dia && { dia }),
    ponAnda(anda) {
      const x = ya()
      pon({ ...x, anda })
      if (!anda) avisa.current(x.dia, x.min)
    },
    ponRitmo: (ritmo) => pon({ ...ya(), ritmo }),
    ponDia(dia) {
      const { min } = ya()
      pon({ dia, min })
      avisa.current(dia, min)
    },
    /** Mientras se arrastra. La dirección se escribe al soltar. */
    ponMin: (min) => pon({ min, anda: false }),
    suelta() {
      if (!ahora.current.anda) avisa.current(ahora.current.dia, ahora.current.min)
    },
  }
}

/** El día de la semana en Madrid: 1, lunes … 7, domingo. */
const hoy = () => new Date(`${enMadrid(Date.now()).fecha}T00:00:00Z`).getUTCDay() || 7

function de(params, quieto) {
  const { dia, min } = pideDireccion(params)
  return {
    dia: dia ?? hoy(),
    min: min ?? NORMAL,
    // Un momento compartido se abre parado en ese momento.
    anda: dia === null && min === null && !quieto,
    ritmo: 1,
    orden: 0,
  }
}

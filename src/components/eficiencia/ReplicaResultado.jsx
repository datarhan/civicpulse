import { useEffect, useId, useRef, useState } from 'react'
import { ExtLink } from '../Primitives'
import { useResultadoReplicas } from '../../hooks/useResultadoReplicas'
import { fmtDateLong, rellena } from '../../lib/formatters'
import { useLocale, useT } from '../../i18n'
import { institucionDeReplica } from './institucionDeReplica'

/**
 * Lo que una institución contesta a un resultado, bajo la cifra que contesta.
 *
 * La cita va entera y en su lengua; lo que se traduce es el marco. Sin réplica
 * —o sin fichero, que es lo normal hasta la primera— no pinta nada. Una réplica
 * cuyo resultado ya no existe no tiene dónde pintarse: la caza
 * `check:resultados-replicas`.
 *
 * `plegable`, en la fila de /eficiencia: una larga se corta con «…» y un botón la
 * abre entera donde está. En la ficha del servicio va siempre entera.
 *
 * @param {{ servicioId: string, resultadoId: string, plegable?: boolean }} props
 */
export function ReplicaResultado({ servicioId, resultadoId, plegable = false }) {
  const t = useT()
  const { locale } = useLocale()
  const { data } = useResultadoReplicas()
  const r = data?.items?.find((x) => x.servicioId === servicioId && x.resultadoId === resultadoId)
  if (!r) return null
  return (
    <div
      data-replica-resultado=""
      style={{
        marginTop: 10,
        padding: '8px 10px',
        borderLeft: '2px solid var(--ok)',
        background: 'var(--soft)',
        borderRadius: '0 var(--r-input) var(--r-input) 0',
      }}
    >
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          textTransform: 'uppercase',
          color: 'var(--ink50)',
        }}
      >
        {rellena(t('eficiencia.replica.rotulo'), {
          institucion: institucionDeReplica(t, r),
        })}
      </div>
      <Cita texto={r.quote} plegable={plegable} />
      <div style={{ marginTop: 6, fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
        {rellena(t('eficiencia.replica.recibida'), { fecha: fmtDateLong(r.receivedAt, locale) })}
        {` · ${rellena(t('eficiencia.replica.periodo'), { periodo: r.periodo })}`}
        {r.sourceUrl && (
          <>
            {' · '}
            <ExtLink href={r.sourceUrl} style={{ color: 'var(--civic)' }}>
              {t('eficiencia.replica.fuente')} ↗
            </ExtLink>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * La cita, con sus párrafos. Plegada, el botón sale sólo si de verdad se corta:
 * eso depende del ancho, y se mide. El corte está en `.cp-replica-cita`.
 *
 * @param {{ texto: string, plegable: boolean }} props
 */
function Cita({ texto, plegable }) {
  const t = useT()
  const id = useId()
  const ref = useRef(/** @type {HTMLQuoteElement | null} */ (null))
  const [abierta, setAbierta] = useState(false)
  const [cortada, setCortada] = useState(false)
  const plegada = plegable && !abierta

  useEffect(() => {
    const el = ref.current
    // Abierta no hay nada que medir, y el botón tiene que seguir ahí para plegarla.
    if (!el || !plegada) return
    const mide = () => setCortada(el.scrollHeight > el.clientHeight + 1)
    mide()
    const ro = new ResizeObserver(mide)
    ro.observe(el)
    return () => ro.disconnect()
  }, [plegada, texto])

  return (
    <>
      <blockquote
        ref={ref}
        id={id}
        className="cp-replica-cita"
        data-plegada={plegada ? '' : undefined}
      >
        «{texto}»
      </blockquote>
      {plegable && cortada && (
        <button
          type="button"
          className="cp-replica-boton"
          aria-expanded={abierta}
          aria-controls={id}
          onClick={() => setAbierta(!abierta)}
        >
          {t(abierta ? 'eficiencia.replica.plegar' : 'eficiencia.replica.entera')}
        </button>
      )}
    </>
  )
}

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
 * @param {{ servicioId: string, resultadoId: string }} props
 */
export function ReplicaResultado({ servicioId, resultadoId }) {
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
      {/* `pre-wrap`: los párrafos de la respuesta son suyos y se conservan. */}
      <blockquote
        style={{
          margin: '4px 0 0',
          fontSize: 'var(--fs-aux)',
          lineHeight: 1.55,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        «{r.quote}»
      </blockquote>
      <div style={{ marginTop: 6, fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
        {rellena(t('eficiencia.replica.recibida'), { fecha: fmtDateLong(r.receivedAt, locale) })}
        {r.periodo && ` · ${rellena(t('eficiencia.replica.periodo'), { periodo: r.periodo })}`}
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

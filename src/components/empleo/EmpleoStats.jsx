import { lazy, Suspense, useState } from 'react'
import { Card } from '../Primitives'
import { Sparkline } from '../Charts'
import { offersByMunicipioGeo } from '../../lib/empleo'
import { COMARCA_COORDS } from '../../lib/comarca-coords'

// Lazy so Leaflet only loads when the reader opens the map — keeps it out of
// the base /empleo chunk.
const EmpleoMap = lazy(() => import('./EmpleoMap'))

const eyebrow = {
  fontSize: 'var(--fs-micro)',
  color: 'var(--ink50)',
  textTransform: 'uppercase',
  letterSpacing: '.06em',
}

function Kpi({ label, value, sub, tone }) {
  const color =
    tone === 'crit' ? 'var(--crit-ink)' : tone === 'civic' ? 'var(--civic)' : 'var(--ink)'
  return (
    <div
      style={{
        padding: '10px 12px',
        border: '1px solid var(--border2)',
        borderRadius: 'var(--r-card)',
      }}
    >
      <div className="mono" style={eyebrow}>
        {label}
      </div>
      <div
        className="mono"
        style={{ fontSize: 'var(--fs-card)', fontWeight: 700, color, marginTop: 3 }}
      >
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 1 }}>
          {sub}
        </div>
      )}
    </div>
  )
}

/** Horizontal bar list — one row per {label,count}, width ∝ count/max. */
function BarList({ rows, empty }) {
  if (!rows.length)
    return <div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>{empty}</div>
  const max = Math.max(...rows.map((r) => r.count)) || 1
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((r) => (
        <div
          key={r.label}
          style={{ display: 'grid', gridTemplateColumns: '1fr 22px', gap: 8, alignItems: 'center' }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 'var(--fs-micro)',
                color: 'var(--ink70)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginBottom: 2,
              }}
              title={r.label}
            >
              {r.label}
            </div>
            <div
              style={{
                height: 6,
                background: 'var(--soft)',
                borderRadius: 'var(--r-pill)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.max(4, (r.count / max) * 100)}%`,
                  background: 'var(--civic)',
                  borderRadius: 'var(--r-input)',
                }}
              />
            </div>
          </div>
          <div
            className="mono"
            style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', textAlign: 'right' }}
          >
            {r.count}
          </div>
        </div>
      ))}
    </div>
  )
}

function Panel({ title, children }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div className="mono" style={{ ...eyebrow, marginBottom: 8 }}>
        {title}
      </div>
      {children}
    </div>
  )
}

/**
 * Stats + infographics for /empleo. Reacts to the active filter set — the caller
 * passes `stats` computed from the *filtered* offers so the numbers and charts
 * track what the user is looking at. `t` is the i18n function.
 */
export default function EmpleoStats({ stats, t, abiertasSinFiltro, cierranSinFiltro, offers }) {
  const [showMap, setShowMap] = useState(false)
  if (!stats || stats.total === 0) return null
  const mapPoints = showMap ? offersByMunicipioGeo(offers || [], COMARCA_COORDS) : []

  const byContract = stats.byContract.slice(0, 5).map((c) => ({ label: c.label, count: c.count }))
  const byMunicipio = stats.byMunicipio.slice(0, 5).map((m) => ({ label: m.name, count: m.count }))
  const months = stats.byMonth
  const spark = months.map((m) => m.count)

  return (
    <Card style={{ marginBottom: 14 }}>
      {/* KPI row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))',
          gap: 10,
        }}
      >
        {/* ABIERTAS, no «filas que pasan el filtro». Contaba stats.total bajo el
          rótulo «Ofertas abiertas», así que decía 67 en una página que pintaba
          dos de ellas «Cerrada» — el portal no mantiene su campo `status` y la
          tarjeta ya anteponía la fecha. Ahora las dos cifras salen del mismo
          predicado. Cuando hay cerradas entre las mostradas, el sub lo dice en
          vez de dejar al lector restando. */}
        <Kpi
          label={t('empleo.kpi.offers')}
          value={stats.open}
          sub={
            stats.open !== stats.total
              ? t('empleo.kpi.ofShown').replace('{n}', stats.total)
              : // Abiertas contra abiertas. Decía «de 44» —las publicadas—, y
                // con «Solo Riba-roja» puesto al llegar se leía «33 de 44»
                // bajo una frase que dice «Hay 44 ofertas abiertas»: como si
                // once estuvieran cerradas.
                abiertasSinFiltro != null && abiertasSinFiltro !== stats.open
                ? t('empleo.kpi.sinFiltro').replace('{n}', abiertasSinFiltro)
                : null
          }
        />
        <Kpi label={t('empleo.kpi.positions')} value={stats.positions} tone="civic" />
        {/* Con «Solo Riba-roja» puesto —y viene puesto— dice «100 %». Se
            queda: es el «recuento de arriba» al que remite el puente del
            gráfico «Dónde», y sin ella esa frase señalaría una casilla que no
            está. */}
        <Kpi
          label={t('empleo.kpi.inRiba')}
          value={stats.inRibaRoja}
          sub={`${stats.inRibaRojaPct}%`}
        />
        {/* La frase de arriba cuenta las que cierran pronto en TODA la bolsa
            («9 cierran en los próximos 14 días»); esta casilla, las que pasan
            el filtro, que llega puesto: 4. Dos cifras ciertas sobre lo mismo,
            así que la casilla dice de dónde sale la otra. */}
        <Kpi
          label={t('empleo.kpi.closing')}
          value={stats.closingSoon}
          tone={stats.closingSoon ? 'crit' : undefined}
          sub={
            cierranSinFiltro != null && cierranSinFiltro !== stats.closingSoon
              ? t('empleo.kpi.sinFiltro').replace('{n}', cierranSinFiltro)
              : null
          }
        />
        {/* Su propia casilla, rotulada. Iba suelta debajo de la fila, y su
            porcentaje caía bajo «Cierran ≤14 días» como si fuera de ellas
            (auditoría de las dos lecturas, §20). Y en número sobre las
            mostradas, no en porcentaje: la ficha sólo dice «Sí» cuando lo
            pide, nunca «No», así que las demás no lo indican. */}
        {stats.vehicleRequired > 0 && (
          <Kpi
            label={t('empleo.kpi.vehicle')}
            value={stats.vehicleRequired}
            sub={t('empleo.kpi.ofShown').replace('{n}', stats.total)}
          />
        )}
      </div>

      {/* charts row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 20,
          marginTop: 16,
          paddingTop: 16,
          borderTop: '1px solid var(--border2)',
        }}
      >
        <Panel title={t('empleo.chart.byMonth')}>
          {spark.length >= 2 ? (
            <>
              <Sparkline data={spark} h={42} />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 4,
                  fontSize: 'var(--fs-micro)',
                  color: 'var(--ink50)',
                }}
                className="mono"
              >
                <span>{months[0].month}</span>
                <span>{months[months.length - 1].month}</span>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
              {t('empleo.stats.thin')}
            </div>
          )}
        </Panel>
        <Panel title={t('empleo.chart.byContract')}>
          <BarList rows={byContract} empty={t('empleo.stats.thin')} />
        </Panel>
        <Panel title={t('empleo.chart.byMunicipio')}>
          <BarList rows={byMunicipio} empty={t('empleo.stats.thin')} />
          {/* Este gráfico agrupa `detail.municipio`, y no todas las ofertas
            traen ficha: iba sobre 44 de 67 mientras el KPI «En Riba-roja» iba
            sobre las 67, así que arriba ponía 43 y aquí abajo 24 sin que nada
            dijera que son poblaciones distintas. Misma regla que la capa de
            gasto del mapa: una vista que enseña una fracción de su dominio
            tiene que decirlo. Derivado del dato, nunca escrito. */}
          {stats.byMunicipioCoverage < stats.total && (
            <div
              style={{
                marginTop: 8,
                fontSize: 'var(--fs-micro)',
                color: 'var(--ink50)',
                lineHeight: 1.45,
              }}
            >
              {/* Se cuenta lo EXCLUIDO, no lo incluido: «sobre 45 de 69» caía
                justo debajo de un KPI que decía 45 por casualidad —son
                conjuntos distintos— e invitaba a leerlos como el mismo. */}
              {t('empleo.chart.coverage').replace('{n}', stats.total - stats.byMunicipioCoverage)}
              {/* Y el PUENTE, que es lo que faltaba para poder cuadrar las dos
                cifras de Riba-roja que esta tarjeta publica. Decir cuántas
                quedan fuera explica el denominador del gráfico; no explica por
                qué arriba pone 38 y aquí 26. Con esta frase sí: 26 + 12 = 38.

                Condicional y derivado: el día que la ficha traiga el municipio
                de esas doce, vale cero y desaparece sola. */}
              {stats.sinMunicipioEnRiba > 0 &&
                t('empleo.chart.coverage.enRiba').replace('{enRiba}', stats.sinMunicipioEnRiba)}
            </div>
          )}
        </Panel>
      </div>

      {/* opt-in map — Leaflet lazy-loads only when opened */}
      <div style={{ marginTop: 14 }}>
        <button
          type="button"
          onClick={() => setShowMap((v) => !v)}
          style={{
            fontSize: 'var(--fs-meta)',
            color: 'var(--civic)',
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          {showMap ? t('empleo.hideMap') : t('empleo.showMap')}
        </button>
        {showMap && (
          <div style={{ marginTop: 10 }}>
            <Suspense
              fallback={<div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>…</div>}
            >
              <EmpleoMap points={mapPoints} t={t} />
            </Suspense>
          </div>
        )}
      </div>
    </Card>
  )
}

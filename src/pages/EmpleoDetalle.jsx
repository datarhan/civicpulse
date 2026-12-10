import { useMemo } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Card, Pill, SectionHead, ExtLink } from '../components/Primitives'
import DataAsOf from '../components/DataAsOf'
import { useEmpleo, deadlineInfo, effectiveStatus } from '../hooks/useEmpleo'
import { fmtDateLong } from '../lib/formatters'
import { useT } from '../i18n'
import { ocupacionLegible } from '../lib/ocupacion'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

/** At-a-glance fact tile. */
function Tile({ label, value, tone }) {
  if (!value) return null
  const color =
    tone === 'crit' ? 'var(--crit-ink)' : tone === 'warn' ? 'var(--warn-ink)' : 'var(--ink)'
  return (
    <div
      style={{
        padding: '10px 12px',
        border: '1px solid var(--border2)',
        borderRadius: 'var(--r-card)',
      }}
    >
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.06em',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 'var(--fs-body)',
          fontWeight: 600,
          color,
          marginTop: 3,
          lineHeight: 1.35,
        }}
      >
        {value}
      </div>
    </div>
  )
}

/** A label/value row from the offer "ficha". */
function FieldRow({ label, value }) {
  return (
    <div
      // La rejilla vive en `index.css` (`.cp-empleo-campo`): en el móvil la
      // etiqueta pasa encima del valor, y una @media no cabe en el prop `style`.
      className="cp-empleo-campo"
      style={{
        padding: '9px 0',
        borderBottom: '1px solid var(--border2)',
        fontSize: 'var(--fs-aux)',
      }}
    >
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.04em',
        }}
      >
        {label}
      </div>
      <div style={{ color: 'var(--ink70)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{value}</div>
    </div>
  )
}

export default function EmpleoDetalle() {
  const t = useT()
  const { id } = useParams()
  const location = useLocation()
  const { loading, error, data } = useEmpleo()
  const offer = useMemo(() => (data?.items ?? []).find((o) => o.id === id) || null, [data, id])
  useDocumentTitle(offer?.titulo)

  if (loading) {
    return (
      <div
        className="cp-page"
        style={{ padding: '24px', color: 'var(--ink50)', fontSize: 'var(--fs-aux)' }}
      >
        …
      </div>
    )
  }

  if (error || !offer) {
    return (
      <div
        className="cp-page"
        data-no-resuelta
        style={{ padding: '24px 24px 48px', maxWidth: 800, margin: '0 auto' }}
      >
        <Link
          to="/empleo"
          style={{ fontSize: 'var(--fs-aux)', color: 'var(--civic)', textDecoration: 'none' }}
        >
          ← {t('empleo.back')}
        </Link>
        <div
          style={{
            marginTop: 14,
            padding: 16,
            border: '1px solid var(--border2)',
            borderRadius: 'var(--r-card)',
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink50)',
            lineHeight: 1.6,
          }}
        >
          {t('empleoDetail.notFound')}
        </div>
      </div>
    )
  }

  const d = offer.detail
  const info = deadlineInfo(offer.deadline)
  // La lista la deja en el estado de navegación: con «Solo Riba-roja» quitado
  // es `/empleo?todas=1`, y volver a `/empleo` a secas la filtraría otra vez.
  // Sólo se acepta una ruta de /empleo.
  const desde = location.state?.volver
  const volver = typeof desde === 'string' && /^\/empleo(\?|$)/.test(desde) ? desde : '/empleo'
  const estado = effectiveStatus(offer)
  const lugar = [d?.municipio, d?.provincia].filter(Boolean).join(', ')

  return (
    <div className="cp-page" style={{ padding: '24px 24px 48px', maxWidth: 900, margin: '0 auto' }}>
      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
      >
        <Link
          to={volver}
          style={{ fontSize: 'var(--fs-aux)', color: 'var(--civic)', textDecoration: 'none' }}
        >
          ← {t('empleo.back')}
        </Link>
        {data?.generatedAt && <DataAsOf iso={data.generatedAt} label="Empleo" />}
      </div>

      <div style={{ marginTop: 14, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
            {offer.codigo}
          </span>
          {/* El mismo estado que pinta el listado: el portal sigue diciendo
              «Abierta» de ofertas cuyo plazo ya pasó, y aquí salía tal cual. */}
          <Pill tone={estado.tone} size="xs">
            {estado.label}
          </Pill>
          {offer.inRibaRoja && (
            <Pill tone="civic" size="xs">
              Riba-roja de Túria
            </Pill>
          )}
        </div>
        <h1
          style={{
            fontSize: 'var(--fs-page)',
            fontWeight: 700,
            letterSpacing: '-.02em',
            margin: '6px 0 0',
          }}
        >
          {offer.titulo}
        </h1>
      </div>

      {/* fact tiles */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 10,
          margin: '14px 0',
        }}
      >
        <Tile label={t('empleo.published')} value={fmtDateLong(offer.publishedAt)} />
        <Tile
          label={t('empleo.deadline')}
          value={offer.deadline ? fmtDateLong(offer.deadline) : '—'}
          tone={info?.closingSoon ? (info.days <= 7 ? 'crit' : 'warn') : undefined}
        />
        <Tile label={t('empleo.workplace')} value={lugar || offer.location || '—'} />
        <Tile label={t('empleo.positions')} value={d?.numPuestos} />
      </div>

      {/* apply CTA */}
      <ExtLink
        href={offer.url}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '9px 14px',
          borderRadius: 'var(--r-input)',
          background: 'var(--ink)',
          color: 'var(--paper)',
          fontSize: 'var(--fs-aux)',
          fontWeight: 600,
          textDecoration: 'none',
          marginBottom: 18,
        }}
      >
        {t('empleo.applyCta')} ↗
      </ExtLink>

      {/* Datos generales */}
      {d && d.fields?.length > 0 && (
        <Card style={{ marginBottom: 14 }}>
          <SectionHead eyebrow={t('empleoDetail.section')} title={t('empleoDetail.generalData')} />
          <div>
            {d.fields.map((f, i) => (
              <FieldRow key={`${f.label}-${i}`} label={f.label} value={f.value} />
            ))}
          </div>
        </Card>
      )}

      {/* Ocupaciones solicitadas */}
      {d?.ocupaciones?.length > 0 && (
        <Card>
          <SectionHead
            eyebrow={t('empleoDetail.requested')}
            title={t('empleoDetail.occupations')}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {d.ocupaciones.map((oc, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 8,
                  flexWrap: 'wrap',
                  fontSize: 'var(--fs-aux)',
                }}
              >
                <span style={{ fontWeight: 600, color: 'var(--ink70)' }}>
                  {ocupacionLegible(oc.nombre)}
                </span>
                {oc.experiencia && (
                  <Pill tone="neutral" size="xs">
                    {t('empleoDetail.experience')}: {oc.experiencia}
                  </Pill>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {!d && (
        <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', lineHeight: 1.5 }}>
          {t('empleoDetail.noDetail')}
        </div>
      )}

      <div
        style={{
          marginTop: 16,
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          lineHeight: 1.5,
        }}
      >
        {t('empleo.sourceNote')}
      </div>
    </div>
  )
}

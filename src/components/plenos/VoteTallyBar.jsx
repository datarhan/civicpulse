import { Fragment } from 'react'

import { blocLabel } from '../../lib/party-label'
import { rotuloDe, useT } from '../../i18n'

// Current corporación seat counts — fallback when a tally row omits `seats`.
const SEATS = { PSOE: 11, PP: 7, VOX: 1, Compromís: 1, 'EU-Podem': 1 }
const DIR_COLOR = {
  a_favor: 'var(--ok)',
  en_contra: 'var(--crit)',
  abstencion: 'var(--warn)',
  ausente: 'var(--ink50)',
}
const DIR_ORDER = { a_favor: 0, abstencion: 1, ausente: 2, en_contra: 3 }

/** Seats only when the source gives them: the fallback sizes the bar, it is never printed. */
const seatsText = (v) => (v.seats ? String(v.seats) : '')

/**
 * A pleno vote's per-bloc tally: one bar, each bloc a segment sized by its seats
 * and coloured by its vote direction, and under it the blocs by name, grouped by
 * direction. Shared across the pleno detail (/plenos/:id) and the department
 * detail (/departamentos/:slug) so the vote visualisation stays consistent.
 *
 * The bar carries no text. It used to print each name inside its segment, and a
 * one-seat bloc gets 1/21 of the width (14 px on a phone): the names landed on top
 * of each other, and the seats and direction were only in a tooltip.
 */
export function VoteTallyBar({ tally }) {
  const t = useT()
  if (!tally || tally.length === 0) return null
  const sorted = [...tally].sort(
    (a, b) => (DIR_ORDER[a.direction] ?? 9) - (DIR_ORDER[b.direction] ?? 9),
  )
  const name = (v) => blocLabel(v.bloc, t('pleno.grupoNoIdentificado'))
  const sense = (direction) => rotuloDe(t, `pleno.sentido.${direction}`, direction)
  const directions = [...new Set(sorted.map((v) => v.direction))]
  return (
    <div>
      <div
        data-barra-votos
        style={{
          display: 'flex',
          height: 12,
          borderRadius: 'var(--r-pill)',
          overflow: 'hidden',
          gap: 1,
        }}
      >
        {sorted.map((v, i) => (
          <div
            key={i}
            title={[name(v), sense(v.direction), seatsText(v)].filter(Boolean).join(' · ')}
            style={{
              flex: v.seats || SEATS[v.bloc] || 1,
              background: DIR_COLOR[v.direction] || 'var(--ink50)',
            }}
          />
        ))}
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 16px',
          marginTop: 6,
          fontSize: 'var(--fs-aux)',
          lineHeight: 1.45,
          color: 'var(--ink70)',
        }}
      >
        {directions.map((direction) => (
          <div key={direction} data-sentido={direction}>
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 9,
                height: 9,
                marginRight: 5,
                borderRadius: 'var(--r-input)',
                background: DIR_COLOR[direction] || 'var(--ink50)',
              }}
            />
            <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{sense(direction)}</span>{' '}
            {sorted
              .filter((v) => v.direction === direction)
              .map((v, i) => (
                <Fragment key={i}>
                  {i > 0 && ' · '}
                  <span style={{ whiteSpace: 'nowrap' }}>
                    <span>{name(v)}</span>
                    {seatsText(v) && (
                      <>
                        {' '}
                        <span className="mono">{seatsText(v)}</span>
                      </>
                    )}
                  </span>
                </Fragment>
              ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Colour key for the four vote directions. Render once above a list of bars. */
export function DirectionLegend() {
  const t = useT()
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginBottom: 12 }}>
      {Object.entries(DIR_COLOR).map(([k, c]) => (
        <span
          key={k}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 'var(--fs-micro)',
          }}
        >
          <span style={{ width: 9, height: 9, borderRadius: 'var(--r-input)', background: c }} />
          <span style={{ color: 'var(--ink70)' }}>{rotuloDe(t, `pleno.sentido.${k}`, k)}</span>
        </span>
      ))}
    </div>
  )
}

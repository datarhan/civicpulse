import { Link } from 'react-router-dom'
import { useTenders, formatDate as formatTenderDate } from '../../../hooks/useTenders'

import { agrupaPorExpediente } from '../../../lib/tender-lotes'
import NotaDeLote from '../../../components/tenders/NotaDeLote'
import {
  isCommittedContract,
  comprometidosSinImporte,
  isConcession,
  contractTermYears,
  importeAdjudicado,
} from '../../../lib/contract-status'
import { yearSpan } from '../../../lib/year-span'
import { useParticipa, KIND_ICON } from '../../../hooks/useParticipa'
import { usePress, timeAgo as pressTimeAgo } from '../../../hooks/usePress'
import { useEvents, upcomingEvents, formatEventWhen } from '../../../hooks/useEvents'
import { useEmpleo } from '../../../hooks/useEmpleo'
import { ofertasDePortada, fechaDeCierre } from '../../../lib/empleo'
import { PALETTE } from '../tokens'
import { SectionHeader } from '../SectionHeader'
import { ExtLink } from '../../../components/Primitives'
import { RetiredSourceNote } from '../../../components/RetiredSourceNote'
import { eurosBreves, rellena } from '../../../lib/formatters'
import { rotuloDe, useLocale } from '../../../i18n'
import { etiquetaDeContrato } from '../../../scraper/etiqueta-de-contrato'

/** Día y mes corto, en el idioma de la interfaz: «15 sept» salía igual en valencià. */
const diaYMes = (iso, locale) =>
  new Date(iso).toLocaleDateString(locale === 'ca' ? 'ca-ES' : 'es-ES', {
    day: 'numeric',
    month: 'short',
  })

export function EmpleoBlockD() {
  const { t, locale } = useLocale()
  const { loading, error, data } = useEmpleo()
  if (loading || error || !data) return null
  // Abiertas, la que cierra antes primero; una vencida nunca (src/lib/empleo.js).
  const picks = ofertasDePortada(data.items || [], 3)
  if (picks.length === 0) return null
  return (
    <div>
      <SectionHeader
        tone="empleo"
        title={t('landing.section.empleo')}
        meta={`${data.stats.openTotal} ${t('landing.ofertas')}`}
      />
      {picks.map((o, i) => {
        const muni = (o.detail && o.detail.municipio) || o.location || ''
        return (
          <div
            key={o.id}
            style={{ padding: '10px 0', borderTop: i === 0 ? 'none' : '1px solid ' + PALETTE.hair }}
          >
            <div
              style={{
                fontSize: 'var(--fs-aux)',
                fontWeight: 600,
                lineHeight: 1.35,
                marginBottom: 2,
              }}
            >
              <Link to={`/empleo/${o.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                {o.titulo}
              </Link>
            </div>
            <div className="mono" style={{ fontSize: 'var(--fs-micro)', color: PALETTE.ink60 }}>
              {muni.length > 30 ? muni.slice(0, 30) + '…' : muni}
              {o.deadline
                ? ` · ${rellena(t('landing.empleo.cierra'), { fecha: fechaDeCierre(o.deadline, locale) })}`
                : ''}
            </div>
          </div>
        )
      })}
      {/* «Todas»: el avance de arriba no filtra por municipio, y /empleo llega
          con «Solo Riba-roja» puesto. Sin `?todas=1` el enlace prometía todas
          y abría 33 de 44, quizá sin la oferta de Paterna de arriba. */}
      <Link
        to="/empleo?todas=1"
        style={{
          display: 'inline-block',
          marginTop: 6,
          fontSize: 'var(--fs-micro)',
          color: PALETTE.civic,
          textDecoration: 'none',
          fontWeight: 600,
        }}
      >
        {t('landing.empleo.all')}
      </Link>
    </div>
  )
}

export function LiveContracts() {
  const { t, locale } = useLocale()
  const { loading, error, data } = useTenders()
  if (loading || error || !data) return null
  const recent = (data.top?.recentAwarded || []).slice(0, 4)
  if (recent.length === 0) return null

  // Filas que comparten la ficha de PLACSP a la que enlazan: Gobierto sirve
  // `contratos` con UNA FILA POR LOTE y todas llevan el deeplink del
  // expediente entero. Ver `src/lib/tender-lotes.js`.
  const grupos = agrupaPorExpediente(data.contracts ?? [])

  // The period, derived from the same rows the counter counts. The four
  // contracts listed below are the MOST RECENT awards — all of them July 2026 —
  // so an undated «698 · 68 M€» beside them reads as this summer's spending
  // rather than as nine exercises of accumulation. This block is the third
  // place on the landing to publish that pair, after AlcaldeBox and KpiStrip;
  // fixing the other two twice is how the defect survived two review rounds.
  const awardedYears = yearSpan(
    (data.contracts ?? []).filter(isCommittedContract).map((c) => c.awardDate),
  )
  // El mismo cuidado que el periodo, en el otro eje. `awardedContracts` cuenta
  // los firmados y `awardedTotalEuros` suma los que publican importe: el par
  // describe dos conjuntos que se diferencian en cinco filas, y la diferencia no
  // es cero euros sino un importe que la fuente no da. Condicional y derivado:
  // el día que las publique todas, la salvedad desaparece sola.
  const sinImporte = comprometidosSinImporte(data.contracts)

  return (
    <div>
      <SectionHeader
        tone="contratos"
        title={t('landing.section.contratos')}
        // awardedContracts, not totalContracts. Under a heading that says
        // ADJUDICADOS this paired the count of ALL 804 contracts — void,
        // abandoned and revoked included — with the money of only the 698
        // committed ones, while the same screen showed 698 elsewhere. Found by
        // the reader-review agent, on a page a human had already audited.
        //
        // The span rides in this VISIBLE string, never in a `title` tooltip: a
        // hover carries nothing to a phone, to a scanning reader, or to the
        // surface reviewer's `innerText`, so a period hidden there is a fix
        // that cannot be observed — the front-end twin of a green test that
        // measured nothing.
        meta={`${data.stats.awardedContracts} · ${eurosBreves(data.stats.awardedTotalEuros)}`}
      />
      {awardedYears && (
        <div
          className="mono"
          style={{
            fontSize: 'var(--fs-aux)',
            color: PALETTE.ink60,
            marginTop: -6,
            marginBottom: 8,
            lineHeight: 1.35,
          }}
        >
          {t('landing.contratos.acumulado')} {awardedYears} · {t('landing.contratos.recientes')} ·{' '}
          {t('landing.contratos.importes')}
          {sinImporte > 0
            ? ` · ${rellena(t('landing.contratos.sinImporte'), { n: sinImporte })}`
            : ''}
        </div>
      )}
      {recent.map((c, i) => {
        const importe = importeAdjudicado(c)
        const { etiqueta, recortada } = etiquetaDeContrato(c.title)
        return (
          <div
            key={c.id}
            style={{
              padding: '10px 0',
              borderTop: i === 0 ? 'none' : '1px solid ' + PALETTE.hair,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 3 }}>
              <span
                className="mono"
                style={{
                  fontSize: 'var(--fs-micro)',
                  color: PALETTE.accent,
                  letterSpacing: '.1em',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                {/* La categoría de Gobierto es un token en inglés («architecture»): se
                  rotula por catálogo, y sin ella, el tipo de contrato. */}
                {(c.categoryTitle &&
                  rotuloDe(t, `contrato.categoria.${c.categoryTitle}`, c.categoryTitle)) ||
                  (c.contractType &&
                    rotuloDe(t, `contrato.tipo.${c.contractType}`, c.contractType)) ||
                  t('landing.contratos.sinCategoria')}
              </span>
              <span className="mono" style={{ fontSize: 'var(--fs-micro)', color: PALETTE.ink50 }}>
                {formatTenderDate(c.awardDate, locale)}
              </span>
            </div>
            <div
              style={{
                fontSize: 'var(--fs-aux)',
                fontWeight: 600,
                lineHeight: 1.35,
                marginBottom: 2,
              }}
            >
              <ExtLink href={c.permalink} style={{ color: 'inherit', textDecoration: 'none' }}>
                {/* La etiqueta llana (`etiquetaDeContrato`): un trozo seguido del
                    título, sin la fórmula ni el procedimiento, y nunca cortado
                    a mitad de palabra como el `slice(0, 100)` de antes. */}
                {etiqueta || c.title}
              </ExtLink>
            </div>
            {/* Si la etiqueta dice menos, el título oficial va debajo, entero,
                como en /cambios y /quejas/:id. La etiqueta puede cortar dentro
                del objeto («Suministro mediante compra | por procedimiento de
                emergencia de una retroexcavadora…»): lo que se quita se ve. */}
            {recortada && (
              <div
                data-titulo-oficial=""
                style={{
                  fontSize: 'var(--fs-micro)',
                  color: PALETTE.ink60,
                  lineHeight: 1.45,
                  marginBottom: 4,
                }}
              >
                {rellena(t('cambios.contrato.tituloOficial'), { titulo: c.title })}
              </div>
            )}
            <div
              style={{
                display: 'flex',
                gap: 10,
                fontSize: 'var(--fs-micro)',
                color: PALETTE.ink60,
              }}
            >
              {/* `assignee`, no `contractor`. `contractor` es el ÓRGANO DE
                CONTRATACIÓN y vale «Ayuntamiento de Riba-roja de Túria» en las
                812 filas, así que este hueco —cuyo respaldo dice «Sin
                adjudicatario»— publicaba al comprador en el sitio del
                adjudicatario, y su respaldo no podía saltar nunca. PLACSP dice
                «Adjudicatario: CONSULTORA VALENCIANA D´ENGINYERIA, S.L.» donde
                la portada decía el Ayuntamiento. El explorador de /presupuesto
                y las fichas de contrato ya leían `assignee`; esta fila era la
                única del repo que no. */}
              <span>{c.assignee || t('landing.contratos.sinAdjudicatario')}</span>
              <span
                style={{ marginLeft: 'auto', fontWeight: 700, color: PALETTE.ink }}
                className="mono"
              >
                {/* Un guión, nunca «0 €»: la columna se rotula «importe
                  adjudicado, sin IVA» y hay filas firmadas cuya adjudicación no
                  publica importe. Aquí no cabe explicarlo —la portada da una
                  línea por contrato— y de las dos formas de callarlo, el guión
                  es la que no afirma nada. */}
                {importe === null ? '—' : eurosBreves(importe)}
              </span>
            </div>
            {/* El enlace de esta fila NO lleva a esta fila: ver `NotaDeLote`. */}
            <NotaDeLote
              contract={c}
              grupos={grupos}
              tenders={data.tenders}
              color={PALETTE.ink60}
              style={{ marginTop: 4 }}
            />
            {/* Una concesión se adjudica por TODO su plazo de una vez, así que su
              importe no es comparable con el de las filas que tiene al lado ni
              con el presupuesto anual impreso en esta misma pantalla. Sin esta
              línea, la del agua —55,7 M€ entre una de 7.500 € y otra de 418 k€,
              todas del mismo mes— se lee como un compromiso puntual reciente
              1,34 veces mayor que el presupuesto del año.

              Los años se calculan de `duration`, nunca se escriben: es
              exactamente el número que alguien teclea una vez y se queda viejo
              cuando el registro cambia una fecha. Mismo convenio que
              `committedAwardYearSpan` y que la ficha de /eficiencia. */}
            {isConcession(c) && (
              <div
                className="cp-concesion-nota"
                style={{
                  marginTop: 4,
                  fontSize: 'var(--fs-micro)',
                  color: PALETTE.ink60,
                  lineHeight: 1.35,
                }}
              >
                {contractTermYears(c)
                  ? rellena(t('landing.contratos.concesionAnios'), { anios: contractTermYears(c) })
                  : t('landing.contratos.concesion')}
              </div>
            )}
          </div>
        )
      })}
      <Link
        to="/contratos"
        style={{
          display: 'inline-block',
          marginTop: 6,
          fontSize: 'var(--fs-micro)',
          color: PALETTE.civic,
          textDecoration: 'none',
          fontWeight: 600,
        }}
      >
        {t('landing.contratos.todos')}
      </Link>
    </div>
  )
}

export function ParticipaBlockD() {
  const { t, locale } = useLocale()
  const { loading, error, data } = useParticipa()
  if (loading || error || !data) return null
  const items = (data.items || []).slice(0, 3)
  if (items.length === 0) return null
  return (
    <div>
      <SectionHeader
        tone="participa"
        title={t('landing.section.participa')}
        meta={data.stats.total}
      />
      <RetiredSourceNote upstream={data.upstream} />
      {items.map((it, i) => (
        <div
          key={it.id}
          style={{
            display: 'flex',
            gap: 10,
            padding: '10px 0',
            borderTop: i === 0 ? 'none' : '1px solid ' + PALETTE.hair,
            alignItems: 'flex-start',
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 'var(--r-input)',
              background: it.kind === 'survey' ? 'rgba(14,91,98,.12)' : 'rgba(22,163,74,.12)',
              display: 'grid',
              placeItems: 'center',
              fontSize: 'var(--fs-body)',
              flexShrink: 0,
            }}
          >
            {KIND_ICON[it.kind] || '📢'}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 'var(--fs-aux)',
                fontWeight: 600,
                lineHeight: 1.3,
                marginBottom: 2,
              }}
            >
              <ExtLink href={it.link} style={{ color: 'inherit', textDecoration: 'none' }}>
                {it.title.length > 80 ? it.title.slice(0, 80) + '…' : it.title}
              </ExtLink>
            </div>
            <div className="mono" style={{ fontSize: 'var(--fs-micro)', color: PALETTE.ink60 }}>
              {diaYMes(it.date, locale)} · {it.categories[0] || t('landing.participa.aviso')}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function PressBlockD() {
  const { t, locale } = useLocale()
  const { loading, error, data } = usePress()
  if (loading || error || !data) return null
  const items = (data.items || []).slice(0, 5)
  if (items.length === 0) return null
  return (
    <div>
      <SectionHeader
        tone="prensa"
        title={`${t('landing.section.prensa')} · ${data.stats.total} ${t('landing.titulares')}`}
        meta={`${data.stats.sources} ${t('landing.medios')}`}
      />
      {items.map((p, i) => (
        <div
          key={p.id}
          style={{
            padding: '10px 0',
            borderTop: i === 0 ? 'none' : '1px solid ' + PALETTE.hair,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}>
            <span
              className="mono"
              style={{
                fontSize: 'var(--fs-micro)',
                color: p.official ? PALETTE.civic : PALETTE.accent,
                letterSpacing: '.08em',
                textTransform: 'uppercase',
                fontWeight: 700,
              }}
            >
              {p.source}
            </span>
            {p.official && (
              <span
                className="mono"
                title={t('landing.prensa.oficial.title')}
                style={{
                  fontSize: 'var(--fs-micro)',
                  fontWeight: 700,
                  letterSpacing: '.08em',
                  textTransform: 'uppercase',
                  color: 'white',
                  background: PALETTE.civic,
                  padding: '1px 5px',
                  borderRadius: 'var(--r-input)',
                }}
              >
                {t('landing.prensa.oficial')}
              </span>
            )}
            <span className="mono" style={{ fontSize: 'var(--fs-micro)', color: PALETTE.ink50 }}>
              {pressTimeAgo(p.date, { t, locale })}
            </span>
          </div>
          <div style={{ fontSize: 'var(--fs-aux)', fontWeight: 600, lineHeight: 1.35 }}>
            <ExtLink href={p.link} style={{ color: 'inherit', textDecoration: 'none' }}>
              {p.title.length > 110 ? p.title.slice(0, 110) + '…' : p.title}
            </ExtLink>
          </div>
        </div>
      ))}
    </div>
  )
}

export function EventsBlockD() {
  const { t, locale } = useLocale()
  const { loading, error, data } = useEvents()
  if (loading || error || !data) return null
  const items = upcomingEvents(data).slice(0, 4)
  if (items.length === 0) return null
  return (
    <div>
      <SectionHeader
        tone="eventos"
        title={t('landing.section.eventos')}
        meta={data.stats?.upcoming ?? items.length}
      />
      {items.map((e, i) => (
        <div
          key={e.id}
          style={{
            display: 'flex',
            gap: 10,
            padding: '10px 0',
            borderTop: i === 0 ? 'none' : '1px solid ' + PALETTE.hair,
            alignItems: 'flex-start',
          }}
        >
          <div
            className="mono"
            style={{
              flexShrink: 0,
              width: 46,
              fontSize: 'var(--fs-micro)',
              fontWeight: 700,
              color: PALETTE.civic,
              lineHeight: 1.2,
              textTransform: 'uppercase',
            }}
          >
            {formatEventWhen(e.eventDate, e.eventDateText, locale)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 'var(--fs-aux)',
                fontWeight: 600,
                lineHeight: 1.3,
                marginBottom: 2,
              }}
            >
              <ExtLink href={e.link} style={{ color: 'inherit', textDecoration: 'none' }}>
                {e.title.length > 80 ? e.title.slice(0, 80) + '…' : e.title}
              </ExtLink>
            </div>
            {e.eventDateText && (
              <div className="mono" style={{ fontSize: 'var(--fs-micro)', color: PALETTE.ink60 }}>
                {e.eventDateText}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

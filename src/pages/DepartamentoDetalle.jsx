import { Link, useParams } from 'react-router-dom'
import { Card, Pill, SectionHead, PartyTag } from '../components/Primitives'
import { PlazoVencidoBadge } from '../components/PlazoVencidoBadge'
import { celdaPlazosVencidos } from '../lib/plazos-vencidos'
import { useDepartmentStats } from '../hooks/useDepartmentStats'
import { usePromises, isPromiseFrozen, PARTY_TONE, STATUS_TONE } from '../hooks/usePromises'
import { estadoLlano } from '../lib/estado-llano'
import { usePlenoAgendas } from '../hooks/usePlenoAgendas'
import { usePlenoVotes, OUTCOME_TONE } from '../hooks/usePlenoVotes'
import { useQuejas, STATE_TONE } from '../hooks/useQuejas'
import { canonicalizeDepartment } from '../scraper/departments'
import { latestCorrection } from '../scraper/pleno-votes'
import { diaDeLaSede } from '../scraper/queja-router'
import { ESTADOS_CERRADOS, departamentoDeQueja } from '../lib/department-stats'
import { porcentajeLegible, rellena } from '../lib/formatters'
import { ClaimLedger } from '../components/ClaimLedger'
import { VoteTallyBar, DirectionLegend } from '../components/plenos/VoteTallyBar'
import { VoteBreakdownRetracted } from '../components/plenos/VoteBreakdownRetracted'
import { VoteBreakdownCorrected } from '../components/plenos/VoteBreakdownCorrected'
import { VoteOutcomeCorrected } from '../components/plenos/VoteOutcomeCorrected'
import { VoteProvenance } from '../components/plenos/VoteProvenance'
import { deptSlugToClaimTopics, promiseDeptSlug } from '../lib/department-claim-topics.js'
import { useT, useLocale } from '../i18n'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

function flattenAgendas(snap) {
  if (!snap?.plenos) return []
  const out = []
  for (const p of snap.plenos) {
    for (const it of p.agenda || []) {
      out.push({ plenoId: p.id, plenoDate: p.date, plenoTitle: p.title, ...it })
    }
  }
  return out
}

function VotesSection({ slug, frozen }) {
  const t = useT()
  const votesSnap = usePlenoVotes()
  if (votesSnap.loading) return null
  // Una carga fallida no es «ninguna votación transcrita»: sin el fichero no se
  // sabe, y la frase de vacío lo afirmaría.
  const fallo = votesSnap.error || !Array.isArray(votesSnap.data?.items)
  const votes = fallo
    ? []
    : votesSnap.data.items.filter((v) => canonicalizeDepartment(v.department) === slug)
  if (votes.length === 0) {
    return (
      <p
        style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', lineHeight: 1.5, marginTop: 8 }}
      >
        {fallo ? t('departamentos.detalle.error.votes') : t('departamentos.detalle.empty.votes')}
      </p>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
      <DirectionLegend />
      {votes.map((v) => (
        <Card key={v.id}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 'var(--fs-aux)', fontWeight: 600, lineHeight: 1.4 }}>
                {v.title}
              </div>
              <div
                className="mono"
                style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 4 }}
              >
                {v.plenoDate} · punto {v.itemNumber}
                {v.expediente ? ` · exp. ${v.expediente}` : ''}
              </div>
            </div>
            {estadoLlano(t, 'desenlace', v.outcome) && (
              <Pill tone={OUTCOME_TONE[v.outcome] || 'neutral'} size="xs">
                {estadoLlano(t, 'desenlace', v.outcome)}
              </Pill>
            )}
          </div>
          <VoteOutcomeCorrected votos={votesSnap.data} voteId={v.id} />
          {v.votesRetracted ? (
            <VoteBreakdownRetracted retraction={v.votesRetracted} />
          ) : (
            v.votes?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <VoteTallyBar tally={v.votes} />
                <VoteBreakdownCorrected
                  correction={votesSnap.data ? latestCorrection(votesSnap.data, v.id) : null}
                />
              </div>
            )
          )}
          {v.dueBy && (
            <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              {v.outcome === 'aprobado' ? (
                <PlazoVencidoBadge dueBy={v.dueBy} frozen={frozen} note={v.dueBySource} />
              ) : (
                <span
                  className="mono"
                  style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}
                >
                  plazo: {v.dueBy}
                </span>
              )}
              {v.dueBySource && (
                <span
                  style={{
                    fontSize: 'var(--fs-micro)',
                    fontWeight: 500,
                    color: 'var(--ink70)',
                    paddingLeft: 8,
                    borderLeft: '2px solid var(--civic)',
                  }}
                >
                  «{v.dueBySource}»
                </span>
              )}
            </div>
          )}
          {/* Was a single «Acta oficial →» pointing at regmeet — a label that
              named a document the link does not lead to, over a row whose
              per-bloc tally came from somewhere else again. */}
          <VoteProvenance provenance={v.provenance} />
        </Card>
      ))}
    </div>
  )
}

function PromisesSection({ slug, frozen }) {
  const t = useT()
  const snap = usePromises()
  if (snap.loading) return null
  const items = (snap.data?.items ?? []).filter((p) => promiseDeptSlug(p) === slug)
  if (items.length === 0) {
    return (
      <p
        style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', lineHeight: 1.5, marginTop: 8 }}
      >
        {t('departamentos.detalle.empty.promesas')}
      </p>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
      {items.map((p) => {
        const partyColor = PARTY_TONE[p.party] || 'var(--ink50)'
        return (
          <Card key={p.id}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <PartyTag
                  tone={partyColor}
                  style={{
                    fontSize: 'var(--fs-micro)',
                    marginBottom: 3,
                    display: 'inline-block',
                  }}
                >
                  {p.party}
                </PartyTag>
                <div style={{ fontSize: 'var(--fs-aux)', fontWeight: 600, lineHeight: 1.4 }}>
                  {p.title}
                </div>
                <blockquote
                  style={{
                    margin: '6px 0 0',
                    padding: '6px 10px',
                    borderLeft: '3px solid var(--civic)',
                    fontSize: 'var(--fs-body)',
                    fontWeight: 500,
                    color: 'var(--ink)',
                    lineHeight: 1.5,
                    maxWidth: '68ch',
                  }}
                >
                  «{p.quote}»
                </blockquote>
              </div>
              <Pill tone={STATUS_TONE[p.status]} size="xs">
                {estadoLlano(t, 'promesa', p.status)}
              </Pill>
            </div>
            {p.dueBy && (
              <div style={{ marginTop: 8 }}>
                <PlazoVencidoBadge dueBy={p.dueBy} frozen={frozen} note={p.dueBySource} />
              </div>
            )}
            <div
              className="mono"
              style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 8 }}
            >
              {p.madeAt} · {p.source.publisher}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

function UnvotedAgendasSection({ slug, votesSnap }) {
  const agendas = usePlenoAgendas()
  if (agendas.loading || votesSnap.loading) return null
  const voteIndex = new Set(
    (votesSnap.data?.items ?? []).map((v) => `${v.plenoId}|${v.itemNumber}`),
  )
  const items = flattenAgendas(agendas.data)
    .filter((it) => (it.departmentSlug || canonicalizeDepartment(it.department)) === slug)
    .filter((it) => !voteIndex.has(`${it.plenoId}|${it.number}`))
    .sort((a, b) => b.plenoDate.localeCompare(a.plenoDate))
  if (items.length === 0) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
      {items.slice(0, 12).map((it) => (
        <div
          key={`${it.plenoId}-${it.number}`}
          style={{
            padding: '8px 12px',
            border: '1px solid var(--border2)',
            borderRadius: 'var(--r-input)',
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.45,
          }}
        >
          <div
            className="mono"
            style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginBottom: 2 }}
          >
            {it.plenoDate} · punto {it.number}
            {it.expediente ? ` · exp. ${it.expediente}` : ''} · debatido, sin voto transcrito
          </div>
          <div style={{ color: 'var(--ink70)' }}>{it.title}</div>
        </div>
      ))}
    </div>
  )
}

function QuejasSection({ slug, motivo }) {
  const t = useT()
  const snap = useQuejas()
  if (snap.loading) return null
  // Open311, como lo publica el bot, y con la regla del agregador. Esto filtraba
  // por `category` y `state`, enlazaba por `id` y titulaba con `title`: nombres
  // que ninguna instantánea publicada ha traído, así que la lista salía vacía
  // con el contador de encima diciendo que había quejas.
  const items = (snap.data?.items ?? [])
    .filter((q) => departamentoDeQueja(q) === slug)
    .filter((q) => !ESTADOS_CERRADOS.has(q.status ?? q.state))
  const nota = { fontSize: 'var(--fs-aux)', color: 'var(--ink50)', lineHeight: 1.5, marginTop: 8 }
  // Por qué no hay cifras, dicho donde se lee la lista. Que una queja exista es
  // un hecho del canal y se enseña; que el ayuntamiento la deba, todavía no.
  const porQue = motivo ? <p style={nota}>{t(`quejas.reloj.${motivo}`)}</p> : null
  if (items.length === 0) {
    return (
      <>
        {porQue}
        {/* Sin instantánea legible no se sabe si hay quejas, y «sin quejas
            activas» sería afirmarlo. */}
        {motivo === 'sinDatos' ? null : (
          <p style={nota}>{t('departamentos.detalle.empty.quejas')}</p>
        )}
      </>
    )
  }
  return (
    <>
      {porQue}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
        {items.slice(0, 10).map((q) => (
          <Link
            key={q.service_request_id}
            to={`/quejas/${String(q.service_request_id).toLowerCase()}`}
            style={{
              textDecoration: 'none',
              padding: '8px 12px',
              border: '1px solid var(--border2)',
              borderRadius: 'var(--r-input)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              color: 'inherit',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 'var(--fs-aux)',
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {q.description || q.service_request_id}
              </div>
              <div className="mono" style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
                {/* El día de la sede: `slice(0, 10)` daba el de UTC, un día antes
                    para lo enviado entre la medianoche y las 02:00 de Riba-roja. */}
                {diaDeLaSede(q.requested_datetime)}
              </div>
            </div>
            {estadoLlano(t, 'queja', q.status ?? q.state) && (
              <Pill tone={STATE_TONE[q.status ?? q.state] || 'neutral'} size="xs">
                {estadoLlano(t, 'queja', q.status ?? q.state)}
              </Pill>
            )}
          </Link>
        ))}
      </div>
    </>
  )
}

/**
 * La mezcla de veredictos de las declaraciones en pleno sobre los temas de esta
 * área, las dijera quien las dijera: una barra de proporciones y su leyenda, para
 * ver de un vistazo cuántas se pudieron contrastar con los datos. No son las
 * declaraciones de quien dirige el área —la atribución es de bloque—, y por eso la
 * barra vive en la sección que lo dice, no debajo de su nombre.
 */
function VerdictMixBar({ d }) {
  const t = useT()
  const segs = [
    {
      clave: 'verificado',
      n: d.verificado || 0,
      color: 'var(--ok)',
      label: t('declaraciones.veredicto.verificado'),
    },
    {
      clave: 'parcial',
      n: d.parcial || 0,
      color: 'var(--warn)',
      label: t('declaraciones.veredicto.parcial'),
    },
    {
      clave: 'contradicho',
      n: d.contradicho || 0,
      color: 'var(--crit)',
      label: t('declaraciones.veredicto.contradicho'),
    },
    {
      clave: 'sin-datos',
      n: d.sinDatos || 0,
      color: 'var(--ink50)',
      label: t('departamentos.detalle.barra.sinContraste'),
    },
  ]
  const total = segs.reduce((a, s) => a + s.n, 0)
  if (total === 0) return null
  // Una proporción que no es cero no se publica como «0 %», ni una que no es el
  // total como «100 %»: con 2 declaraciones contrastadas de 1.005 esta barra
  // decía «0%», debajo del nombre de quien dirige el área. «<1» y «>99» los decide
  // `porcentajeLegible`, el mismo criterio que el panel de /quejas.
  const pct = porcentajeLegible(d.conEvidencia || 0, total)
  const visible = segs.filter((s) => s.n > 0)
  return (
    <div
      style={{
        marginTop: 16,
        padding: '14px 16px',
        border: '1px solid var(--border2)',
        borderRadius: 'var(--r-card)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: 10,
          marginBottom: 10,
        }}
      >
        <span
          className="mono"
          style={{
            fontSize: 'var(--fs-micro)',
            textTransform: 'uppercase',
            letterSpacing: '.06em',
            color: 'var(--ink50)',
          }}
        >
          {t('departamentos.detalle.barra.titulo')}
        </span>
        <span style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
          <strong className="mono" style={{ fontSize: 'var(--fs-head)', color: 'var(--ink)' }}>
            {pct}%
          </strong>{' '}
          {rellena(t('departamentos.detalle.barra.resto'), { total })}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          height: 12,
          borderRadius: 'var(--r-pill)',
          overflow: 'hidden',
          background: 'var(--soft)',
        }}
      >
        {visible.map((s) => (
          <div
            key={s.clave}
            title={`${s.label}: ${s.n}`}
            style={{ width: `${(s.n / total) * 100}%`, background: s.color }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10 }}>
        {visible.map((s) => (
          <span
            key={s.clave}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 'var(--fs-micro)',
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 'var(--r-input)',
                background: s.color,
                flexShrink: 0,
              }}
            />
            <span style={{ color: 'var(--ink70)' }}>{s.label}</span>
            <strong className="mono" style={{ color: 'var(--ink)' }}>
              {s.n}
            </strong>
          </span>
        ))}
      </div>
    </div>
  )
}

export default function DepartamentoDetalle() {
  const { slug } = useParams()
  const t = useT()
  const { locale } = useLocale()
  const stats = useDepartmentStats()
  const votesSnap = usePlenoVotes()
  const promisesSnap = usePromises()
  const frozen = isPromiseFrozen(promisesSnap.data)
  const deTitulo = stats.data?.bySlug?.[slug]
  useDocumentTitle(deTitulo ? (locale === 'ca' ? deTitulo.labelCa : deTitulo.labelEs) : null)

  if (stats.loading) {
    return (
      <div style={{ padding: 32, color: 'var(--ink50)', fontSize: 'var(--fs-aux)' }}>
        {t('common.loading')}
      </div>
    )
  }

  const bucket = stats.data?.bySlug?.[slug]
  if (!bucket) {
    return (
      <div data-no-resuelta style={{ padding: '28px 28px 48px', maxWidth: 1180, margin: '0 auto' }}>
        <Link
          to="/departamentos"
          style={{
            fontSize: 'var(--fs-meta)',
            color: 'var(--civic)',
            textDecoration: 'none',
            marginBottom: 18,
            display: 'inline-block',
          }}
        >
          {t('departamentos.detalle.back')}
        </Link>
        <p style={{ color: 'var(--crit-ink)' }}>Departamento no encontrado.</p>
      </div>
    )
  }

  const label = locale === 'ca' ? bucket.labelCa : bucket.labelEs
  const official = bucket.responsableOfficial
  const partyColor = official?.party ? PARTY_TONE[official.party] || 'var(--ink50)' : null

  return (
    <div style={{ padding: '28px 28px 48px', maxWidth: 920, margin: '0 auto' }}>
      <Link
        to="/departamentos"
        style={{
          fontSize: 'var(--fs-meta)',
          color: 'var(--civic)',
          textDecoration: 'none',
          marginBottom: 18,
          display: 'inline-block',
        }}
      >
        {t('departamentos.detalle.back')}
      </Link>

      <SectionHead eyebrow={t('departamentos.eyebrow')} title={label} as="h1" />

      {official ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginTop: 8,
            padding: '12px 14px',
            background: 'var(--soft)',
            borderRadius: 'var(--r-input)',
          }}
        >
          {official.photoUrl && (
            <img
              src={official.photoUrl}
              alt=""
              style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
            />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mono" style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
              {t('departamentos.card.responsable')}
            </div>
            <div style={{ fontSize: 'var(--fs-body)', fontWeight: 600 }}>{official.name}</div>
          </div>
          <PartyTag tone={partyColor} style={{ fontSize: 'var(--fs-micro)' }}>
            {official.party}
          </PartyTag>
        </div>
      ) : (
        <div
          style={{
            padding: '12px 14px',
            background: 'var(--soft)',
            borderRadius: 'var(--r-input)',
            marginTop: 8,
            color: 'var(--ink50)',
            fontSize: 'var(--fs-meta)',
          }}
        >
          {t('departamentos.card.sinResponsable')}
        </div>
      )}

      {/* Summary strip. A 375 px, cuatro columnas dejaban 48 px de contenido por
          celda: «APROBADOS» y el motivo de debajo pasaban el borde. `.cp-kpi-grid`
          la baja a dos columnas en un teléfono, como las cifras de /presupuesto;
          va en la hoja porque el estilo inline no admite una media query. */}
      <div
        className="cp-kpi-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 10,
          marginTop: 16,
        }}
      >
        {/* Como en la tarjeta del índice: «—» y el motivo mientras el área no
            tenga ninguna votación transcrita, porque un 0 diría que no se le
            aprobó nada. */}
        <MiniStat
          label={t('departamentos.card.aprobados')}
          value={bucket.plenoVotes.total === 0 ? '—' : bucket.plenoVotes.aprobado}
          sub={
            bucket.plenoVotes.total === 0 ? t('departamentos.card.sinVotoTranscrito') : undefined
          }
        />
        <MiniStat label={t('departamentos.card.promesas')} value={bucket.promesas.total} />
        {/* Sólo cuenta lo que lleva un `dueBy` curado. Sin ningún compromiso
            fechado en el área, «—» y el motivo: un 0 diría que no ha vencido
            nada, y lo único sabido es que nada tiene fecha. */}
        <MiniStat
          label={t('departamentos.card.vencidos')}
          {...celdaPlazosVencidos(bucket, t, { frozen })}
        />
        {/* Las abiertas, con la regla del registro: «—» hasta que alguna queja
            del área haya entrado en el del ayuntamiento. El motivo va en la
            sección de quejas, donde se lee la lista. */}
        <MiniStat
          label={t('departamentos.card.quejas')}
          value={bucket.quejas.medible ? bucket.quejas.abiertas : '—'}
          tone={bucket.quejas.medible && bucket.quejas.silencios > 0 ? 'crit' : undefined}
        />
      </div>

      <section style={{ marginTop: 28 }}>
        <SectionHead title={t('departamentos.detalle.compromisos')} />
        <VotesSection slug={slug} frozen={frozen} />
      </section>

      <section style={{ marginTop: 28 }}>
        <SectionHead title={t('departamentos.detalle.promesas')} />
        <PromisesSection slug={slug} frozen={frozen} />
      </section>

      <section style={{ marginTop: 28 }}>
        <SectionHead title={t('departamentos.detalle.agendas')} />
        <UnvotedAgendasSection slug={slug} votesSnap={votesSnap} />
      </section>

      <section style={{ marginTop: 28 }}>
        <SectionHead title={t('departamentos.detalle.quejas')} />
        <QuejasSection slug={slug} motivo={bucket.quejas.medible ? null : bucket.quejas.motivo} />
      </section>

      <section style={{ marginTop: 28 }}>
        <SectionHead
          eyebrow={t('departamentos.detalle.declaraciones.eyebrow')}
          title={t('departamentos.detalle.declaraciones.title')}
        />
        {/* Se agrupan por TEMA (deptSlugToClaimTopics), las dijera quien las dijera:
            la atribución es de bloque, nunca de una persona. La barra vivía justo
            debajo del nombre de quien dirige el área y el título decía «de esta
            concejalía», así que se leían como suyas. */}
        <p
          style={{
            margin: '6px 0 0',
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink70)',
            lineHeight: 1.55,
          }}
        >
          {t('departamentos.detalle.declaraciones.aviso')}
        </p>
        <VerdictMixBar d={bucket.declaraciones} />
        <ClaimLedger
          filter={(it) => deptSlugToClaimTopics(slug).has(it.claim.topic)}
          limit={10}
          showSummary
          emptyHint={t('departamentos.detalle.declaraciones.vacio')}
        />
      </section>

      <details
        style={{
          marginTop: 40,
          padding: '10px 14px',
          background: 'var(--soft)',
          borderRadius: 'var(--r-input)',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          lineHeight: 1.55,
        }}
      >
        <summary
          className="mono"
          style={{
            cursor: 'pointer',
            fontSize: 'var(--fs-micro)',
            textTransform: 'uppercase',
            letterSpacing: '.06em',
            color: 'var(--ink50)',
          }}
        >
          Metodología
        </summary>
        <p style={{ margin: '8px 0 0' }}>
          Los votos transcritos provienen de actas oficiales del pleno y son el hecho primario. Las
          promesas electorales son secundarias y nunca cambian de estado de forma automática. Un
          plazo vencido sin evidencia de ejecución se marca como aviso editorial, no como juicio.{' '}
          <a
            href="/metodologia#plazos-vencidos"
            style={{ color: 'var(--civic)', textDecoration: 'underline' }}
          >
            Leer metodología →
          </a>
        </p>
      </details>
    </div>
  )
}

function MiniStat({ label, value, tone, sub }) {
  const color =
    tone === 'warn' ? 'var(--warn-ink)' : tone === 'crit' ? 'var(--crit-ink)' : 'var(--ink)'
  return (
    <div
      style={{
        padding: '10px 12px',
        border: '1px solid var(--border2)',
        borderRadius: 'var(--r-input)',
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
        className="mono"
        style={{ fontSize: 'var(--fs-head)', fontWeight: 600, color, marginTop: 2 }}
      >
        {value}
      </div>
      {sub && (
        <div
          className="mono"
          style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 1 }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

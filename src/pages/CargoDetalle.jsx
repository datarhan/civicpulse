import { Link, useParams } from 'react-router-dom'
import { Card, CorreoPartible, Pill, SectionHead, ExtLink } from '../components/Primitives'
import Compartir from '../components/Compartir'
import { useOfficials, partyColor, findOfficial } from '../hooks/useOfficials'
import { eurosBreves, eurosExactos, fmtDateLong, rellena } from '../lib/formatters'
import { usePromises, STATUS_TONE } from '../hooks/usePromises'
import { estadoLlano } from '../lib/estado-llano'
import { usePlenoAgendas } from '../hooks/usePlenoAgendas'
import { useQuejas } from '../hooks/useQuejas'
import { useBioReportRoutes } from '../hooks/useBioReportRoutes'
import { useDedicaciones, estadoRetribucion, desgloseAntiguedad } from '../hooks/useDedicaciones'
import { conteoFicha } from '../lib/conteo-ficha'
import { MANDATO_DESDE, puntosDeCargo } from '../lib/puntos-de-cargo'
import { useDepartmentStats } from '../hooks/useDepartmentStats'
import { useElections } from '../hooks/useElections'
import { useTransparencyDocs } from '../hooks/useTransparencyDocs'
import { cvDocForOfficial } from '../lib/official-cv'
import { INDICE_CV_RETIRADO, enIndiceRetirado } from '../lib/indice-cv-retirado'
import { latestVoteShare } from '../lib/party-alias'
import { canonicalizeDepartments, DEPARTMENT_LABEL } from '../scraper/departments'
import { EncajeMatrix, QueExigeLaLey } from '../components/EncajeDeclarado'
import { useT, useLocale } from '../i18n'
import { contadoresDeCargo } from '../lib/reloj-lpacap'
import { entreParentesis } from '../lib/cotejo'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

// El correo se parte antes que ensanchar la ficha. Un correo no tiene por dónde
// cortarse, y «popularesribarroja@gmail.com» —el de los siete concejales del PP
// y el de quien dejó el cargo— mide 201 px: a 320 px de pantalla, junto al
// retrato, su columna tiene 158, y la página entera se desplazaba de lado.
// `anywhere` y no `break-word`, que parte igual pero no rebaja el mínimo del
// elemento, y es ese mínimo el que no deja encoger a un hijo de flex. Es la
// regla que ya llevaba la tarjeta del índice de /cargos, con el mismo correo.
// Por DÓNDE se parte lo decide `CorreoPartible`: por la arroba.
const CORREO_ESTILO = {
  color: 'var(--ink70)',
  textDecoration: 'underline',
  overflowWrap: 'anywhere',
  minWidth: 0,
}

function portfolioSlugs(official) {
  const out = []
  const seen = new Set()
  for (const p of official?.portfolios ?? []) {
    for (const s of canonicalizeDepartments(p)) {
      if (!seen.has(s)) {
        out.push(s)
        seen.add(s)
      }
    }
  }
  return out
}

/**
 * Money the ÁREA awarded — never framed as the person's own spending.
 *
 * A concejal does not personally award a contract; the department they head
 * does, under a mesa de contratación. The same distinction the project keeps
 * between `speakerGroup` (bloc) and an individual applies to euros, so this
 * block names the concejalía in its own heading and its own sub-labels.
 *
 * The figure UNDER-states: a contract is attributed from the CPV code its own
 * contracting authority filed (see departmentForTender), and only when that code
 * names an área — so a zero means "nothing attributable", never "spent nothing".
 * Gobierto's coarse category is the fallback for the rows that filed no code at
 * all; attributing on it put €355k of Christmas lighting and English classes
 * under Salud.
 */
function AreaSpend({ slugs }) {
  const t = useT()
  const { locale } = useLocale()
  const { data } = useDepartmentStats()
  if (!data || slugs.length === 0) return null
  const rows = slugs
    .map((sl) => data.bySlug?.[sl])
    .filter((b) => b && b.contratacion.contratos > 0)
    .sort((a, b) => b.contratacion.importeEur - a.contratacion.importeEur)
  if (rows.length === 0) return null
  // Un área con contratos y 0 € es un área cuyos contratos no publican importe
  // (`importeAdjudicado` da null y no suma): se pinta «—», no «0 €».
  const totalEur = rows.reduce((n, b) => n + b.contratacion.importeEur, 0)
  const totalN = rows.reduce((n, b) => n + b.contratacion.contratos, 0)
  // El periodo de EXACTAMENTE las filas que se suman: el de cada área, unido. Sin
  // él, «Dinero adjudicado en las concejalías que dirige» sumaba contratos desde
  // 2017 junto al nombre de quien las dirige hoy, y se leía como la contratación
  // de su mandato. Sin ningún contrato con fecha no hay periodo que inventar.
  const conFecha = rows.map((b) => b.contratacion.anios).filter(Boolean)
  const desde = conFecha.length ? Math.min(...conFecha.map((a) => a.desde)) : null
  const hasta = conFecha.length ? Math.max(...conFecha.map((a) => a.hasta)) : null
  // Un solo año dice «todos los contratos son de …» sólo si todos traen fecha: uno
  // sin ella suma euros y no tiene año, y entonces el título dice de cuáles habla.
  const todosConFecha = rows.reduce((n, b) => n + b.contratacion.conFecha, 0) === totalN
  const titulo =
    desde === null
      ? t('cargos.detalle.area.title')
      : desde === hasta
        ? rellena(
            t(
              todosConFecha
                ? 'cargos.detalle.area.titleAnio'
                : 'cargos.detalle.area.titleAnioConFecha',
            ),
            { anio: desde },
          )
        : rellena(t('cargos.detalle.area.titleRango'), { desde, hasta })
  return (
    <section style={{ marginBottom: 28 }}>
      <SectionHead eyebrow={t('cargos.detalle.area.eyebrow')} title={titulo} />
      <Card>
        <div
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink70)',
            marginBottom: 12,
            lineHeight: 1.5,
          }}
        >
          {t('cargos.detalle.area.intro')}
        </div>
        {rows.map((b) => (
          <div
            key={b.slug}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              padding: '7px 0',
              borderTop: '1px solid var(--border2)',
              fontSize: 'var(--fs-aux)',
            }}
          >
            <Link
              to={`/departamentos/${b.slug}`}
              style={{ color: 'var(--civic)', textDecoration: 'none' }}
            >
              {locale === 'ca' ? b.labelCa : b.labelEs}
            </Link>
            <span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {eurosBreves(b.contratacion.importeEur || null) || '—'}
              </span>
              <span style={{ color: 'var(--ink50)', fontSize: 'var(--fs-micro)', marginLeft: 8 }}>
                {b.contratacion.contratos} {t('departamentos.card.contratos')}
              </span>
            </span>
          </div>
        ))}
        <div
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink50)',
            marginTop: 10,
            lineHeight: 1.5,
          }}
          className="mono"
        >
          {t('cargos.detalle.area.note')} · {totalN} · {eurosBreves(totalEur || null) || '—'}
        </div>
      </Card>
    </section>
  )
}

/**
 * What this person is paid, from the curated pleno acuerdo. A DIRECT
 * slug-keyed fact about the individual — unlike the área blocks — so it
 * belongs on their own page. It was previously visible only on the /cargos
 * index card, which meant the detail page held strictly less than the summary.
 *
 * 14 of 21 councillors hold no paid dedication; that renders as an explicit
 * "sin dedicación" rather than a blank, because a missing salary row and a
 * salary of zero are different claims.
 *
 * And «sin dedicación» needs a snapshot that was READ: on the 404 fallback the
 * hook hands back an empty object, which used to reach the «sin dedicación»
 * branch for every councillor, salaried or not. Unknown says unknown.
 */
function Retribucion({ slug }) {
  const t = useT()
  const res = useDedicaciones()
  const estado = estadoRetribucion(res, slug)
  if (estado.estado === 'cargando') return null
  const { data } = res
  const head = (
    <SectionHead
      eyebrow={t('cargos.detalle.pago.eyebrow')}
      title={t('cargos.detalle.pago.title')}
    />
  )
  if (estado.estado === 'no-disponible') {
    return (
      <section style={{ marginBottom: 28 }} data-retribucion="no-disponible">
        {head}
        <Card>
          <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink70)' }}>
            {t('cargos.detalle.pago.noDisponible')}
          </div>
        </Card>
      </section>
    )
  }
  const d = estado.estado === 'fijada' ? estado.d : null
  // La antigüedad es de quien ocupa el cargo, no del cargo: se dice junto a la
  // cifra que la incluye, y sale del fichero, nunca de un texto escrito aquí.
  const desglose = desgloseAntiguedad(d)
  return (
    <section style={{ marginBottom: 28 }} data-retribucion={estado.estado}>
      {head}
      <Card>
        {d ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
              {/* Con céntimos y millares, como en /cargos: «59195,48 €» aquí y
                  «59.195,48 €» allí eran la misma cifra escrita de dos maneras. */}
              <span className="mono" style={{ fontSize: 'var(--fs-card)', fontWeight: 700 }}>
                {eurosExactos(d.amountEuros)}
              </span>
              <Pill tone="neutral" size="xs">
                {d.dedicacion}
              </Pill>
              <span style={{ fontSize: 'var(--fs-meta)', color: 'var(--ink50)' }}>{d.role}</span>
            </div>
            {desglose && (
              <p
                data-antiguedad
                style={{
                  margin: '8px 0 0',
                  fontSize: 'var(--fs-meta)',
                  color: 'var(--ink70)',
                  lineHeight: 1.5,
                }}
              >
                {rellena(t('cargos.detalle.pago.antiguedad'), {
                  antiguedad: eurosExactos(desglose.antiguedad),
                  base: eurosExactos(desglose.base),
                })}
              </p>
            )}
          </>
        ) : (
          <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
            {t('cargos.detalle.pago.sinDedicacion')}
          </div>
        )}
        <div
          className="mono"
          style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 10 }}
        >
          {data.source?.note || data.note || t('cargos.detalle.pago.fuente')}
        </div>
      </Card>
    </section>
  )
}

/**
 * Doorway to the group-level record, deliberately NOT a display of it.
 *
 * Votes, declarations and findings are bloc-level in the source data:
 * `pleno-votes` records per-party tallies rather than individual ballots, and
 * `speakerGroup` is a political group by explicit design. Rendering any of
 * their CONTENT under a person's photograph would manufacture individual
 * attribution the data cannot support. Counts of the área's activity, labelled
 * as the área's and linking to pages whose framing is already correct, carry
 * the reader across without making the claim here.
 */
function AreaActivity({ slugs }) {
  const t = useT()
  const { locale } = useLocale()
  const { data } = useDepartmentStats()
  if (!data || slugs.length === 0) return null
  const rows = slugs.map((sl) => data.bySlug?.[sl]).filter(Boolean)
  if (rows.length === 0) return null
  return (
    <section style={{ marginBottom: 28 }}>
      <SectionHead
        eyebrow={t('cargos.detalle.actividad.eyebrow')}
        title={t('cargos.detalle.actividad.title')}
      />
      <Card>
        <div
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink70)',
            marginBottom: 12,
            lineHeight: 1.5,
          }}
        >
          {t('cargos.detalle.actividad.intro')}
        </div>
        {rows.map((b) => (
          <div
            key={b.slug}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: 10,
              flexWrap: 'wrap',
              padding: '8px 0',
              borderTop: '1px solid var(--border2)',
              fontSize: 'var(--fs-aux)',
            }}
          >
            <Link
              to={`/departamentos/${b.slug}`}
              style={{ color: 'var(--civic)', textDecoration: 'none', fontWeight: 500 }}
            >
              {locale === 'ca' ? b.labelCa : b.labelEs} →
            </Link>
            <span style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
              {/* Sin ninguna votación transcrita del área no hay cifra que dar:
                  «0 votaciones» diría que en sus concejalías no se votó nada, y lo
                  único que se sabe es que nadie ha transcrito esas votaciones. */}
              {b.plenoVotes.total === 0 ? (
                t('departamentos.card.sinVotoTranscrito')
              ) : (
                <>
                  <span className="mono">{b.plenoVotes.total}</span>{' '}
                  {t(
                    b.plenoVotes.total === 1
                      ? 'cargos.detalle.actividad.votos.uno'
                      : 'cargos.detalle.actividad.votos.varios',
                  )}
                </>
              )}
              {' · '}
              {/* «5 declaraciones contrastadas», debajo del nombre de quien dirige el
                  área, se leía como cinco comprobadas: eran una verificada y cuatro
                  parciales. Cotejadas, y cuántas de cada veredicto (src/lib/cotejo.js). */}
              <span className="mono">{b.declaraciones.conEvidencia}</span>{' '}
              {t(
                b.declaraciones.conEvidencia === 1
                  ? 'cargos.detalle.actividad.declaraciones.uno'
                  : 'cargos.detalle.actividad.declaraciones.varios',
              )}
              {entreParentesis(t, b.declaraciones)}
              {' · '}
              {/* Underlined, not just recoloured: this link sits mid-sentence
                  after the declaraciones count, and colour alone fails
                  WCAG 1.4.1 (axe: link-in-text-block). */}
              <Link
                to={`/hallazgos?area=${b.slug}`}
                style={{ color: 'var(--civic)', textDecoration: 'underline' }}
              >
                {t('cargos.detalle.actividad.hallazgos')}
              </Link>
            </span>
          </div>
        ))}
      </Card>
    </section>
  )
}

/**
 * The mandate this councillor's list actually won.
 *
 * A party-level fact, labelled as such: it is the group's vote share, not a
 * personal score. Shown because "who put them there" is the first thing a
 * citizen checking a councillor wants, and because elections.json was scraped
 * nightly for months while reaching no page at all.
 */
function Mandato({ party }) {
  const t = useT()
  const { data } = useElections()
  const share = latestVoteShare(data, party)
  if (!share) return null
  return (
    <section style={{ marginBottom: 28 }}>
      <SectionHead
        eyebrow={t('cargos.detalle.mandato.eyebrow')}
        title={t('cargos.detalle.mandato.title')}
      />
      <Card>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: 'var(--fs-card)', fontWeight: 700 }}>
            {String(share.pct).replace('.', ',')} %
          </span>
          <span style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink70)' }}>
            {share.ballotLabel} · {t('cargos.detalle.mandato.municipales')} {share.year}
          </span>
        </div>
        <div
          className="mono"
          style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 8 }}
        >
          {t('cargos.detalle.mandato.note')}
          {share.abstencionPct
            ? ` · ${t('cargos.detalle.mandato.abstencion')} ${String(share.abstencionPct).replace('.', ',')} %`
            : ''}
        </div>
      </Card>
    </section>
  )
}

/**
 * La ficha biográfica del concejal, y su ausencia cuando la hay.
 *
 * Hasta la mudanza del portal (~2-09-2026) `officials[].cvUrl` era idéntico
 * para los 21 —una única página agregada— y el documento de cada persona sólo
 * se podía alcanzar cruzando el índice de `transparency-docs.json`. Eso es lo
 * que hace `cvDocForOfficial`, y por eso existe.
 *
 * La página nueva cuelga el PDF de cada concejal de su propia ficha, así que
 * `cvUrl` YA es el documento de esa persona: se prefiere, y el cruce queda de
 * respaldo. Sin esto la página no enseñaba ficha de NADIE — la mudanza dejó el
 * índice de transparencia sin un solo documento de la categoría `cv`, y el
 * cruce devolvía null para los 21 sin que nada se pusiera rojo.
 *
 * Y la ausencia se dibuja, en vez de no dibujar nada. Que el Ayuntamiento no
 * publique el CV de un escaño es un hecho sobre lo que publica el Ayuntamiento,
 * y callarlo lo esconde: quien mira esa ficha no distingue «no lo hemos
 * encontrado» de «no existe». Lo que NO se dice es por qué falta.
 *
 * Lo que sí se dice es lo que el registro propio sabe de la página anterior,
 * escaño a escaño (`indice-cv-retirado.js`). Decía de todos «no se puede decir
 * si se retiró o nunca estuvo», y de los tres escaños sin currículo el registro
 * lo dice: 67 lecturas de la página vieja y en ninguna estaban (verificación
 * del barrido lector del 28-09-2026; /metodologia ya lo decía). A quien sí
 * figuraba no se le puede decir lo mismo si pierde el suyo, y a quien el
 * registro no alcanza no se le dice nada de antes.
 */
function FichaOficial({ official, roster }) {
  const { locale, t } = useLocale()
  const enIndice = enIndiceRetirado(official?.slug)
  const lecturas = INDICE_CV_RETIRADO.lecturas
  const primera = fmtDateLong(INDICE_CV_RETIRADO.primera, locale)
  const ultima = fmtDateLong(INDICE_CV_RETIRADO.ultima, locale)
  const { data } = useTransparencyDocs()
  const doc = cvDocForOfficial(data, official, roster)
  const url = official?.cvUrl || doc?.url || null
  // El rótulo del enlace no repite el del apartado: cuando el PDF viene de la
  // propia ficha no tiene título propio que mostrar, así que se nombra por lo
  // que es. Del cruce sí llega un título, y ése se respeta.
  const titulo = official?.cvUrl ? t('cargos.detalle.ficha.enlace') : doc?.title

  // La cobertura se DERIVA del padrón. Escrita a mano decía «cinco concejales»
  // y ya eran otros tantos: una frase que envejece sola sobre personas con
  // nombre.
  const conFicha = (roster ?? []).filter((o) => o.cvUrl).length
  const total = (roster ?? []).length

  return (
    <section style={{ marginBottom: 28 }}>
      <SectionHead
        eyebrow={t('cargos.detalle.ficha.eyebrow')}
        title={t('cargos.detalle.ficha.title')}
      />
      <Card>
        {url ? (
          <ExtLink
            href={url}
            style={{ color: 'var(--civic)', fontWeight: 500, fontSize: 'var(--fs-aux)' }}
          >
            {titulo} ↗
          </ExtLink>
        ) : (
          <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink70)' }}>
            <strong style={{ color: 'var(--ink)' }}>{t('cargos.detalle.ficha.sin.title')}</strong>{' '}
            {t('cargos.detalle.ficha.sin.body')}
            {enIndice === 'ausente' &&
              ` ${rellena(t('cargos.detalle.ficha.sin.ausente'), { lecturas, primera, ultima })}`}
            {enIndice === 'presente' &&
              ` ${rellena(t('cargos.detalle.ficha.sin.presente'), { lecturas, primera, ultima })}`}
          </div>
        )}
        <div
          className="mono"
          style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 8 }}
        >
          {t('cargos.detalle.ficha.note')}
          {total > 0 ? ` · ${t('cargos.detalle.ficha.cobertura')} ${conFicha}/${total}` : ''}
        </div>
      </Card>
    </section>
  )
}

function MiniStat({ label, value, tone, estado, title }) {
  const color =
    tone === 'warn' ? 'var(--warn-ink)' : tone === 'crit' ? 'var(--crit-ink)' : 'var(--ink)'
  return (
    <div
      data-estado={estado}
      aria-busy={estado === 'cargando' ? 'true' : undefined}
      title={title}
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
    </div>
  )
}

/**
 * The record of someone who left the corporación during the mandate.
 *
 * Not the sitting layout with blocks hidden: every present-tense section of
 * that page — salary, áreas, agenda, quejas, the «0 concejalías» tile — would
 * either assert a fact about a seat this person no longer holds or print a
 * zero as if it were one. What remains is history: the departure, in the
 * acta's own words; the person's identity and biography; the electoral
 * backing of the list they came in on; and the attribution note.
 */
function FormerDetalle({ official, color, bioRoute, t }) {
  const motivo = t(`cargos.baja.${official.reason}`)
  return (
    <div style={{ padding: '28px 28px 48px', maxWidth: 920, margin: '0 auto' }}>
      <Link
        to="/cargos"
        style={{
          fontSize: 'var(--fs-meta)',
          color: 'var(--civic)',
          textDecoration: 'none',
          marginBottom: 18,
          display: 'inline-block',
        }}
      >
        ← {t('cargos.title')}
      </Link>

      <div
        style={{
          padding: '12px 14px',
          borderLeft: '3px solid var(--warn)',
          background: 'var(--soft)',
          borderRadius: 'var(--r-input)',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink)',
          lineHeight: 1.55,
          marginBottom: 18,
        }}
      >
        <div style={{ fontWeight: 600 }}>
          {t('cargos.detalle.baja.banner')
            .replace('{motivo}', motivo)
            .replace('{fecha}', fmtDateLong(official.until))}
        </div>
        <blockquote
          style={{
            margin: '8px 0 0',
            padding: '6px 10px',
            borderLeft: '3px solid var(--civic)',
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink70)',
            lineHeight: 1.5,
            maxWidth: '68ch',
          }}
        >
          «{official.source.quote}»
        </blockquote>
        <div className="mono" style={{ fontSize: 'var(--fs-micro)', marginTop: 6 }}>
          {t('cargos.detalle.baja.fuente')}:{' '}
          <ExtLink
            href={official.source.url}
            style={{ color: 'var(--civic)', textDecoration: 'underline' }}
          >
            {official.source.title} ↗
          </ExtLink>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          padding: '18px 0',
          borderBottom: '1px solid var(--border2)',
          marginBottom: 20,
        }}
      >
        {official.photoUrl && (
          <img
            src={official.photoUrl}
            alt={official.name}
            width={88}
            height={88}
            style={{
              width: 88,
              height: 88,
              borderRadius: 'var(--r-card)',
              objectFit: 'cover',
              border: `2px solid ${color}33`,
              flexShrink: 0,
            }}
          />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <span
              className="mono"
              style={{
                fontSize: 'var(--fs-micro)',
                fontWeight: 700,
                letterSpacing: '.12em',
                textTransform: 'uppercase',
                background: color,
                color: 'white',
                padding: '2px 7px',
                borderRadius: 'var(--r-pill)',
              }}
            >
              {official.party}
            </span>
            <span
              className="mono"
              style={{ fontSize: 'var(--fs-micro)', color: 'var(--warn-ink)', fontWeight: 700 }}
            >
              {t(
                official.honorific === 'Sra.' ? 'cargos.card.hastaF' : 'cargos.card.hastaM',
              ).replace('{fecha}', fmtDateLong(official.until))}
            </span>
          </div>
          <h1
            style={{
              fontSize: 'var(--fs-card)',
              fontWeight: 700,
              letterSpacing: '-.01em',
              margin: 0,
            }}
          >
            {official.name}
          </h1>
          <div
            style={{
              display: 'flex',
              gap: 14,
              marginTop: 8,
              fontSize: 'var(--fs-meta)',
              flexWrap: 'wrap',
            }}
          >
            {official.email ? (
              <a href={`mailto:${official.email}`} className="mono" style={CORREO_ESTILO}>
                <CorreoPartible email={official.email} />
              </a>
            ) : (
              <span className="mono" style={{ color: 'var(--ink50)' }}>
                {t('cargos.card.sinCorreo')}
              </span>
            )}
            {bioRoute && (
              <Link
                to={bioRoute}
                title={t('cargos.detalle.biografia.title')}
                style={{ color: 'var(--civic)', textDecoration: 'underline', fontWeight: 500 }}
              >
                {t('cargos.detalle.biografia')}
              </Link>
            )}
          </div>
        </div>
      </div>

      <Mandato party={official.party} />

      <div
        style={{
          marginTop: 20,
          padding: 14,
          background: 'var(--soft)',
          borderRadius: 'var(--r-input)',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          lineHeight: 1.55,
        }}
      >
        <strong style={{ color: 'var(--ink)' }}>{t('cargos.detalle.atribucion')}</strong>{' '}
        {t('cargos.detalle.methodology')}{' '}
        <a
          href="/metodologia#grupo-cargos"
          style={{ color: 'var(--civic)', textDecoration: 'underline' }}
        >
          {t('cargos.detalle.methodology.link')}
        </a>
      </div>
    </div>
  )
}

export default function CargoDetalle() {
  const { slug } = useParams()
  const t = useT()
  const { locale } = useLocale()
  const officialsSnap = useOfficials()
  const promisesSnap = usePromises()
  const agendasSnap = usePlenoAgendas()
  const quejasSnap = useQuejas()
  const bioRoutes = useBioReportRoutes()
  // La pestaña lleva el nombre: es lo que distingue esta ficha de las otras 20.
  useDocumentTitle(findOfficial(officialsSnap.data, slug).official?.name)

  if (officialsSnap.loading) {
    return (
      <div style={{ padding: 32, color: 'var(--ink50)', fontSize: 'var(--fs-aux)' }}>
        {t('common.loading')}
      </div>
    )
  }

  const officialsList = officialsSnap.data?.officials ?? []
  // One lookup across sitting and former members: a person who left is still
  // a record the site renders — as history, with the departure up front.
  const { official, former } = findOfficial(officialsSnap.data, slug)
  if (!official) {
    return (
      <div data-no-resuelta style={{ padding: '28px 28px 48px', maxWidth: 920, margin: '0 auto' }}>
        <Link
          to="/cargos"
          style={{
            fontSize: 'var(--fs-meta)',
            color: 'var(--civic)',
            textDecoration: 'none',
            marginBottom: 18,
            display: 'inline-block',
          }}
        >
          ← {t('cargos.title')}
        </Link>
        <p style={{ color: 'var(--crit-ink)' }}>{t('cargos.detalle.notFound')}</p>
      </div>
    )
  }

  const color = partyColor(official.party)
  if (former) {
    return (
      <FormerDetalle official={former} color={color} bioRoute={bioRoutes.get(former.slug)} t={t} />
    )
  }
  const slugs = portfolioSlugs(official)
  // Las áreas delegadas cuyo nombre no llega a ninguna ficha de /departamentos.
  const sinFicha = (official.portfolios ?? []).filter(
    (p) => canonicalizeDepartments(p).length === 0,
  )

  // Party-level promises. We never misattribute individual promises to one
  // councillor — even the mayor. The card shows N promesas del grupo X.
  const partyPromises = (promisesSnap.data?.items ?? []).filter((p) => p.party === official.party)

  // Los puntos del pleno que se relacionan con sus áreas; qué entra y qué no, en
  // la cabecera de lib/puntos-de-cargo.js.
  const agendaItems = puntosDeCargo(agendasSnap.data, official.portfolios)

  // Las dos cuentas de arriba salían de `data ?? []`: mientras los ficheros
  // cargaban, o si fallaban, la ficha decía «Puntos en pleno 0» y «Sin promesas
  // documentadas» junto al nombre de una persona. Cargando y roto no son cero.
  // Sí lo es, de antemano, el de quien no tiene áreas delegadas: no hay puntos
  // en unas áreas que no dirige, y ese cero no espera a ningún fichero.
  const promesasConteo = conteoFicha(promisesSnap, (d) => {
    if (!Array.isArray(d.items)) throw new TypeError('promises.json sin items')
    return partyPromises.length
  })
  const agendaConteo = conteoFicha(
    agendasSnap,
    (d) => {
      if (!Array.isArray(d.plenos)) throw new TypeError('plenos-agendas.json sin plenos')
      return agendaItems.length
    },
    { ceroCierto: slugs.length === 0 },
  )
  const cifraDe = (c) => (c.estado === 'listo' ? c.n : c.estado === 'cargando' ? '…' : '—')
  const notaDe = (c) =>
    c.estado === 'no-disponible'
      ? t('cargos.detalle.stat.noDisponible')
      : c.estado === 'cargando'
        ? t('common.loading')
        : undefined

  // Quejas assigned to this official (via the pre-aggregated byConcejal stats
  // from quejas.json). Never fabricate: `contadoresDeCargo` da el total —un hecho
  // del canal— y deja resueltas, pendientes y silencios en null mientras esas
  // tres no puedan leerse como respuestas del ayuntamiento. El plazo de la
  // LPACAP corre desde el REGISTRO, así que sin ninguna queja registrada «0
  // silencios» junto a un nombre era un aprobado que nadie se había ganado.
  const quejaStats = contadoresDeCargo(quejasSnap.data, slug)

  return (
    <div style={{ padding: '28px 28px 48px', maxWidth: 920, margin: '0 auto' }}>
      <Link
        to="/cargos"
        style={{
          fontSize: 'var(--fs-meta)',
          color: 'var(--civic)',
          textDecoration: 'none',
          marginBottom: 18,
          display: 'inline-block',
        }}
      >
        ← {t('cargos.title')}
      </Link>

      <div
        style={{
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          padding: '18px 0',
          borderBottom: '1px solid var(--border2)',
          marginBottom: 20,
        }}
      >
        {official.photoUrl && (
          <img
            src={official.photoUrl}
            alt={official.name}
            width={88}
            height={88}
            style={{
              width: 88,
              height: 88,
              borderRadius: 'var(--r-card)',
              objectFit: 'cover',
              border: `2px solid ${color}33`,
              flexShrink: 0,
            }}
          />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <span
              className="mono"
              style={{
                fontSize: 'var(--fs-micro)',
                fontWeight: 700,
                letterSpacing: '.12em',
                textTransform: 'uppercase',
                background: color,
                color: 'white',
                padding: '2px 7px',
                borderRadius: 'var(--r-pill)',
              }}
            >
              {official.party}
            </span>
            {official.role === 'alcalde' && (
              <span
                className="mono"
                style={{
                  fontSize: 'var(--fs-micro)',
                  fontWeight: 700,
                  letterSpacing: '.1em',
                  textTransform: 'uppercase',
                  color: 'var(--civic)',
                }}
              >
                {t(official.honorific === 'Sra.' ? 'cargos.card.alcaldesa' : 'cargos.card.alcalde')}
              </span>
            )}
          </div>
          <h1
            style={{
              fontSize: 'var(--fs-card)',
              fontWeight: 700,
              letterSpacing: '-.01em',
              margin: 0,
            }}
          >
            {official.name}
          </h1>
          {official.portfolios?.length > 0 && (
            <div
              style={{
                fontSize: 'var(--fs-aux)',
                color: 'var(--ink50)',
                marginTop: 4,
                lineHeight: 1.4,
              }}
            >
              {official.portfolios.join(' · ')}
            </div>
          )}
          {official.correccion?.tipo === 'alta' && (
            <div
              className="mono"
              style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 4 }}
            >
              {t('cargos.card.altaDesde').replace(
                '{fecha}',
                fmtDateLong(official.correccion.since),
              )}{' '}
              <ExtLink
                href={official.correccion.source.url}
                title={official.correccion.source.title}
                style={{ color: 'var(--civic)', textDecoration: 'underline' }}
              >
                {t('cargos.card.acta')}
              </ExtLink>
            </div>
          )}
          {/* «Sin retrato en la fuente» se DERIVA de que no haya retrato, y no
              de que exista una nota curada que lo explique.
              Lo traía sólo el alta curada, así que al absorberla la web —el
              8-09-2026— la etiqueta desapareció y la ficha del único concejal
              sin foto pasó a no mostrar nada: el hueco sin decir que el hueco
              es de la fuente. El hecho no depende de que alguien lo haya
              anotado a mano. */}
          {(official.photoNote || !official.photoUrl) && (
            <div
              className="mono"
              title={official.photoNote || undefined}
              style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 2 }}
            >
              {t('cargos.card.sinRetrato')}
            </div>
          )}
          {/* Both links sit inside a run of text, so colour alone cannot
              distinguish them (axe: link-in-text-block, WCAG 1.4.1). The email
              is rendered in the body ink to begin with. Underline them. Never a
              substitute address: no email in the source means none is printed. */}
          <div
            style={{
              display: 'flex',
              gap: 14,
              marginTop: 8,
              fontSize: 'var(--fs-meta)',
              flexWrap: 'wrap',
            }}
          >
            {official.email ? (
              <a href={`mailto:${official.email}`} className="mono" style={CORREO_ESTILO}>
                <CorreoPartible email={official.email} />
              </a>
            ) : (
              <span className="mono" style={{ color: 'var(--ink50)' }}>
                {t('cargos.card.sinCorreo')}
              </span>
            )}
            {bioRoutes.get(official.slug) ? (
              <Link
                to={bioRoutes.get(official.slug)}
                title={t('cargos.detalle.biografia.title')}
                style={{ color: 'var(--civic)', textDecoration: 'underline', fontWeight: 500 }}
              >
                {t('cargos.detalle.biografia')}
              </Link>
            ) : (
              official.cvUrl && (
                <ExtLink
                  href={official.cvUrl}
                  style={{ color: 'var(--civic)', textDecoration: 'underline', fontWeight: 500 }}
                >
                  {t('cargos.detalle.biografia')}
                </ExtLink>
              )
            )}
          </div>
          <div style={{ marginTop: 10 }}>
            <Compartir titulo={official.name} />
          </div>
        </div>
      </div>

      {/* Stats strip. La rejilla es la de las cifras de /hallazgos, `.cp-cifras`
          (index.css): a 320 px, cuatro columnas fijas dejaban «PENDIENTES» en
          una caja de 32 px, y el rótulo se salía 40. */}
      <div className="cp-cifras-marco" style={{ marginBottom: 24 }}>
        <div className="cp-cifras">
          {/* La cifra junto a la cabecera cuenta lo que la cabecera nombra: las áreas
            delegadas. Contaba las fichas de /departamentos a las que llegan esos
            nombres, que pueden fundirse (dos nombres, una ficha) o partirse, y
            «Concejalías 3» junto a cuatro nombres no se explicaba. */}
          <MiniStat
            label={t('cargos.detalle.stat.areasDelegadas')}
            value={official.portfolios?.length ?? 0}
          />
          <MiniStat
            label={t('cargos.detalle.stat.partyPromises')}
            value={cifraDe(promesasConteo)}
            estado={promesasConteo.estado}
            title={notaDe(promesasConteo)}
          />
          <MiniStat
            label={t('cargos.detalle.stat.agendaItems')}
            value={cifraDe(agendaConteo)}
            estado={agendaConteo.estado}
            title={notaDe(agendaConteo)}
          />
          <MiniStat
            label={t('cargos.detalle.stat.quejas')}
            value={quejaStats.medible ? quejaStats.pendientes : '—'}
            tone={quejaStats.medible && quejaStats.silencios > 0 ? 'crit' : undefined}
          />
        </div>
      </div>

      <FichaOficial official={official} roster={officialsList} />
      <Mandato party={official.party} />
      {/* The matrix states what someone declares; QueExigeLaLey states what the
          law asks for, which is nothing for an elected post. The second is what
          keeps the first from reading as a disqualification, so they ship
          together and in this order. */}
      <EncajeMatrix official={official} bioRoute={bioRoutes.get(official.slug)} />
      <QueExigeLaLey />
      <Retribucion slug={official.slug} />
      <AreaSpend slugs={slugs} />
      <AreaActivity slugs={slugs} />

      {/* Portfolio department chips */}
      {(slugs.length > 0 || sinFicha.length > 0) && (
        <section style={{ marginBottom: 28 }}>
          <SectionHead
            eyebrow={t('cargos.detalle.portfolios.eyebrow')}
            title={t('cargos.detalle.portfolios.title')}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {slugs.map((s) => (
              <Link
                key={s}
                to={`/departamentos/${s}`}
                className="mono"
                style={{
                  fontSize: 'var(--fs-micro)',
                  padding: '5px 10px',
                  background: 'var(--civic-soft)',
                  color: 'var(--civic)',
                  borderRadius: 'var(--r-input)',
                  textDecoration: 'none',
                  fontWeight: 600,
                  letterSpacing: '.02em',
                }}
              >
                {locale === 'ca' ? DEPARTMENT_LABEL[s].ca : DEPARTMENT_LABEL[s].es} →
              </Link>
            ))}
          </div>
          {/* Un área delegada que no llega a ninguna ficha se nombra en vez de
              desaparecer: la cabecera la lista, y sin esta línea la cifra y los
              botones no casaban con ella sin explicación. */}
          {sinFicha.length > 0 && (
            <p
              style={{
                margin: '10px 0 0',
                fontSize: 'var(--fs-aux)',
                color: 'var(--ink70)',
                lineHeight: 1.5,
              }}
            >
              {rellena(t('cargos.detalle.portfolios.sinFicha'), { lista: sinFicha.join(' · ') })}
            </p>
          )}
        </section>
      )}

      {/* Party promises (party-level attribution) */}
      <section style={{ marginBottom: 28 }}>
        <SectionHead
          eyebrow={t('cargos.detalle.promesas.eyebrow')}
          title={`${t('cargos.detalle.promesas.title')} · ${official.party}`}
          right={
            <Link
              to="/promesas"
              style={{ fontSize: 'var(--fs-meta)', color: 'var(--civic)', textDecoration: 'none' }}
            >
              {t('cargos.detalle.promesas.viewAll')}
            </Link>
          }
        />
        {promesasConteo.estado !== 'listo' ? (
          <p
            data-estado={promesasConteo.estado}
            style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}
          >
            {promesasConteo.estado === 'cargando'
              ? t('common.loading')
              : t('cargos.detalle.promesas.noDisponible')}
          </p>
        ) : partyPromises.length === 0 ? (
          <p style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}>
            {t('cargos.detalle.promesas.empty')}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            {partyPromises.slice(0, 6).map((p) => (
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
                    <div style={{ fontSize: 'var(--fs-aux)', fontWeight: 600 }}>{p.title}</div>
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
                    <div
                      className="mono"
                      style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 6 }}
                    >
                      {p.madeAt} · {p.source.publisher}
                    </div>
                  </div>
                  <Pill tone={STATUS_TONE[p.status]} size="xs">
                    {estadoLlano(t, 'promesa', p.status)}
                  </Pill>
                </div>
              </Card>
            ))}
            {partyPromises.length > 6 && (
              <Link
                to="/promesas"
                style={{
                  fontSize: 'var(--fs-meta)',
                  color: 'var(--civic)',
                  textDecoration: 'none',
                }}
              >
                {t('cargos.detalle.promesas.more').replace('{n}', partyPromises.length - 6)}
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Agenda items in their portfolio depts */}
      <section style={{ marginBottom: 28 }}>
        <SectionHead
          eyebrow={t('cargos.detalle.agenda.eyebrow')}
          title={t('cargos.detalle.agenda.title')}
        />
        {/* Junto a la lista, y no al pie: es lo que dice cómo se ha elegido. */}
        {slugs.length > 0 && (
          <p
            style={{
              fontSize: 'var(--fs-aux)',
              color: 'var(--ink50)',
              lineHeight: 1.55,
              maxWidth: '65ch',
              margin: '8px 0 0',
            }}
          >
            {rellena(t('cargos.detalle.agenda.nota'), {
              fecha: fmtDateLong(MANDATO_DESDE, locale),
            })}
            {slugs.includes('medio-ambiente') && ` ${t('cargos.detalle.agenda.nota.residuos')}`}
          </p>
        )}
        {agendaConteo.estado !== 'listo' ? (
          <p
            data-estado={agendaConteo.estado}
            style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}
          >
            {agendaConteo.estado === 'cargando'
              ? t('common.loading')
              : t('cargos.detalle.agenda.noDisponible')}
          </p>
        ) : agendaItems.length === 0 ? (
          <p style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}>
            {t('cargos.detalle.agenda.empty')}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            {agendaItems.slice(0, 12).map((it) => (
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
                  {it.department ? ` · ${it.department}` : ''}
                  {it.expediente ? ` · exp. ${it.expediente}` : ''}
                </div>
                <div style={{ color: 'var(--ink70)' }}>{it.title}</div>
              </div>
            ))}
            {agendaItems.length > 12 && (
              <div
                className="mono"
                style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', paddingTop: 4 }}
              >
                {agendaItems.length === 13
                  ? t('cargos.detalle.agenda.more.uno')
                  : t('cargos.detalle.agenda.more').replace('{n}', agendaItems.length - 12)}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Quejas assigned. Con nombre accesible: es la sección que publica cifras
          al lado de una persona, y la prueba de extremo a extremo tiene que poder
          apuntar a ella sin agarrarse a un `div` cualquiera. */}
      <section aria-label={t('cargos.detalle.quejas.title')} style={{ marginBottom: 28 }}>
        <SectionHead
          eyebrow={t('cargos.detalle.quejas.eyebrow')}
          title={t('cargos.detalle.quejas.title')}
          right={
            quejaStats.total > 0 ? (
              <Link
                to="/quejas"
                style={{
                  fontSize: 'var(--fs-meta)',
                  color: 'var(--civic)',
                  textDecoration: 'none',
                }}
              >
                {t('cargos.detalle.quejas.viewAll')}
              </Link>
            ) : null
          }
        />
        {quejaStats.total == null ? (
          // Una instantánea que no se ha podido leer NO es «no hay quejas»: eso
          // convertiría una ausencia en un dato sobre el buzón del ayuntamiento.
          <p style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}>
            {t(`quejas.reloj.${quejaStats.motivo}`)}
          </p>
        ) : quejaStats.total === 0 ? (
          <p style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}>
            {t('cargos.detalle.quejas.empty')}
          </p>
        ) : (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: 10,
                marginTop: 10,
              }}
            >
              {/* El total es un hecho del canal —cuántas quejas se asignaron a
                  esta área— y se da siempre. Las otras tres cuentan respuestas
                  del ayuntamiento, así que sólo salen cuando el reloj legal ha
                  podido empezar a correr. */}
              <MiniStat label="Total" value={quejaStats.total} />
              <MiniStat label="Resueltas" value={quejaStats.medible ? quejaStats.resueltas : '—'} />
              <MiniStat
                label="Pendientes"
                value={quejaStats.medible ? quejaStats.pendientes : '—'}
              />
              <MiniStat
                label="Silencios"
                value={quejaStats.medible ? quejaStats.silencios : '—'}
                tone={quejaStats.medible && quejaStats.silencios > 0 ? 'crit' : undefined}
              />
            </div>
            {!quejaStats.medible && (
              <p
                style={{
                  fontSize: 'var(--fs-aux)',
                  color: 'var(--ink50)',
                  marginTop: 8,
                  lineHeight: 1.5,
                }}
              >
                {t(`quejas.reloj.${quejaStats.motivo}`)}
              </p>
            )}
          </>
        )}
      </section>

      <div
        style={{
          marginTop: 20,
          padding: 14,
          background: 'var(--soft)',
          borderRadius: 'var(--r-input)',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          lineHeight: 1.55,
        }}
      >
        <strong style={{ color: 'var(--ink)' }}>{t('cargos.detalle.atribucion')}</strong>{' '}
        {t('cargos.detalle.methodology')}{' '}
        <a
          href="/metodologia#grupo-cargos"
          style={{ color: 'var(--civic)', textDecoration: 'underline' }}
        >
          {t('cargos.detalle.methodology.link')}
        </a>
      </div>
    </div>
  )
}

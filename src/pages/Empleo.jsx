import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Card, Pill } from '../components/Primitives'
import DataAsOf from '../components/DataAsOf'
import EmpleoStats from '../components/empleo/EmpleoStats'
import EmpleoFilters from '../components/empleo/EmpleoFilters'
import DivisorLecturas from '../components/DivisorLecturas'
import { SeccionExperta } from '../components/Lecturas'
import { useEmpleo, deadlineInfo, effectiveStatus } from '../hooks/useEmpleo'
import {
  filtrosDeLlegada,
  cambiarFiltros,
  PER_PAGE,
  matchesFilters,
  computeEmpleoStats,
  distinctMunicipios,
  distinctContracts,
  paginate,
  shortContract,
  normalizeJornada,
  enBreveEmpleo,
  DIAS_CIERRE_PRONTO,
  ordenarOfertas,
} from '../lib/empleo'
import { fmtDateShort, rellena } from '../lib/formatters'
import { useT } from '../i18n'
import { ocupacionLegible } from '../lib/ocupacion'

/** Deadline chip: "cierra en N días" / "cerrada" / the date, tone by urgency. */
function DeadlinePill({ deadline, t }) {
  const info = deadlineInfo(deadline)
  if (!info) return null
  const label = info.closed
    ? t('empleo.closed')
    : info.days === 0
      ? t('empleo.closesToday')
      : `${t('empleo.closesIn')} ${info.days} ${t('empleo.days')}`
  return (
    <Pill tone={info.tone} size="xs">
      {label}
    </Pill>
  )
}

function OfferRow({ o, t, volver }) {
  const [expanded, setExpanded] = useState(false)
  const d = o.detail
  const contrato = d && d.tipoContrato ? shortContract(d.tipoContrato) : null
  const jornada = d ? normalizeJornada(d.jornada) : null
  const showJornada = jornada === 'Completa' || jornada === 'Parcial'
  const puestos = d ? parseInt(d.numPuestos, 10) : NaN
  const salario =
    d && d.salario && !/seg[uú]n convenio|a convenir|no especificad/i.test(d.salario)
      ? d.salario
      : null
  const occ = d && Array.isArray(d.ocupaciones) && d.ocupaciones.length ? d.ocupaciones[0] : null
  const extraOcc = occ ? d.ocupaciones.length - 1 : 0
  const funciones = d && d.funciones ? d.funciones : null
  const funcLong = !!funciones && funciones.length > 110
  // La ficha sólo dice «Sí» cuando el puesto pide vehículo propio; sin el
  // campo no se afirma nada.
  const vehiculo = d && d.vehiculo === 'Sí'
  const hasChips = o.inRibaRoja || contrato || showJornada || puestos > 1 || salario || vehiculo

  // The card body is one big Link; the "ver más" toggle is a SIBLING (not
  // nested inside the <a>, which would be a nested-interactive a11y violation).
  return (
    <div style={{ padding: '13px 6px', borderBottom: '1px solid var(--border2)' }}>
      <Link
        to={`/empleo/${o.id}`}
        // «Volver a ofertas» de la ficha vuelve a ESTA lista, con su `?todas=1`.
        state={{ volver }}
        style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 'var(--fs-body)', fontWeight: 600, letterSpacing: '-.01em' }}>
            {o.titulo}
          </span>
          {(() => {
            // Never show the portal's "Abierta" on an offer whose closing date
            // has passed — it rendered right beside a "cerrada" chip.
            //
            // Y ese arreglo creó el defecto contrario: con la etiqueta ya
            // sustituida, la píldora de plazo decía OTRA VEZ «Cerrada», y la
            // oferta salía «Cerrada Cerrada». Cuando el plazo es lo que la
            // cierra —`overridden`, que existe justo para esto— la píldora de
            // plazo no añade nada y sobra.
            const st = effectiveStatus(o)
            return (
              <>
                <Pill tone={st.tone} size="xs">
                  {st.label}
                </Pill>
                {!st.overridden && <DeadlinePill deadline={o.deadline} t={t} />}
              </>
            )
          })()}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginTop: 4,
            fontSize: 'var(--fs-meta)',
            color: 'var(--ink50)',
          }}
        >
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            {o.codigo}
          </span>
          {o.location && (
            <>
              <span aria-hidden="true" style={{ color: 'var(--ink20)' }}>
                ·
              </span>
              <span>{o.location}</span>
            </>
          )}
          <span aria-hidden="true" style={{ color: 'var(--ink20)' }}>
            ·
          </span>
          {/* ROTULADA. Esta fecha es la de PUBLICACIÓN y vivía aquí desnuda, en
              la misma tarjeta que lleva arriba una píldora «Cierra en N días»:
              una fecha suelta al lado de una cuenta atrás se lee como la fecha
              a la que apunta la cuenta atrás.

              No se veía porque en 47 de las 63 ofertas la publicación y el
              plazo caen casi juntos. Se veía en `ING climatización y frio
              industrial`: publicada el 2026-05-24, cierra el 2026-09-24, y la
              tarjeta decía «Cierra en 3 días» sobre «24 may 2026».

              Se rotula en vez de cambiarla: el plazo ya está en la píldora y
              esta fecha dice otra cosa que sirve — cuánto lleva colgada. */}
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            {rellena(t('empleo.card.publicada'), { fecha: fmtDateShort(o.publishedAt) })}
          </span>
        </div>

        {hasChips && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
            {o.inRibaRoja && (
              <Pill tone="civic" size="xs">
                Riba-roja
              </Pill>
            )}
            {contrato && (
              <Pill tone="neutral" size="xs">
                {contrato}
              </Pill>
            )}
            {showJornada && (
              <Pill tone="ghost" size="xs">
                {jornada}
              </Pill>
            )}
            {puestos > 1 && (
              <Pill tone="neutral" size="xs">
                {puestos} {t('empleo.card.positions')}
              </Pill>
            )}
            {salario && (
              <Pill tone="ok" size="xs">
                {salario}
              </Pill>
            )}
            {vehiculo && (
              <Pill tone="neutral" size="xs">
                {t('empleo.card.vehiculo')}
              </Pill>
            )}
          </div>
        )}

        {occ && (
          <div
            style={{
              marginTop: 6,
              fontSize: 'var(--fs-micro)',
              color: 'var(--ink50)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            <span style={{ color: 'var(--ink50)' }}>{t('empleo.card.occ')}</span>{' '}
            {ocupacionLegible(occ.nombre)}
            {occ.experiencia ? ` · ${t('empleo.card.exp')} ${occ.experiencia}` : ''}
            {extraOcc > 0 ? ` · +${extraOcc}` : ''}
          </div>
        )}

        {funciones && (
          <div
            style={{
              marginTop: 7,
              fontSize: 'var(--fs-meta)',
              color: 'var(--ink70)',
              lineHeight: 1.45,
              ...(expanded
                ? {}
                : {
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }),
            }}
          >
            {funciones}
          </div>
        )}
      </Link>

      {funcLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          style={{
            marginTop: 4,
            fontSize: 'var(--fs-micro)',
            color: 'var(--civic)',
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          {expanded ? t('empleo.card.less') : t('empleo.card.more')}
        </button>
      )}
    </div>
  )
}

/**
 * La lectura vecinal de /empleo (auditoría de las dos lecturas, §20): una frase
 * y, debajo, la lista. Las cifras salen de `enBreveEmpleo`, de todas las
 * ofertas y no de las filtradas, y la de «cierran pronto» con la misma ventana
 * que el contador de abajo.
 */
function FraseEmpleo({ items, t }) {
  const f = enBreveEmpleo(items)
  const frases = []
  if (f.abiertas === 0) frases.push(t('empleo.frase.ninguna'))
  else {
    // La agencia sigue listando ofertas con el plazo vencido y el contador de
    // la lista las cuenta: si hay alguna, la frase da las dos cifras.
    const conCerradas = f.publicadas > f.abiertas
    if (f.abiertas === 1)
      frases.push(
        conCerradas
          ? rellena(t('empleo.frase.abiertasDe.una'), { total: f.publicadas })
          : t('empleo.frase.abiertas.una'),
      )
    else
      frases.push(
        conCerradas
          ? rellena(t('empleo.frase.abiertasDe'), { n: f.abiertas, total: f.publicadas })
          : rellena(t('empleo.frase.abiertas'), { n: f.abiertas }),
      )
    frases.push(
      f.enRiba === 0
        ? t('empleo.frase.enRiba.ninguna')
        : f.enRiba === 1
          ? t('empleo.frase.enRiba.una')
          : rellena(t('empleo.frase.enRiba'), { n: f.enRiba }),
    )
    if (f.cierranPronto === 1)
      frases.push(rellena(t('empleo.frase.cierran.una'), { dias: DIAS_CIERRE_PRONTO }))
    else if (f.cierranPronto > 1)
      frases.push(
        rellena(t('empleo.frase.cierran'), { n: f.cierranPronto, dias: DIAS_CIERRE_PRONTO }),
      )
  }
  return (
    <section
      aria-labelledby="empleo-frase"
      data-empleo-frase=""
      data-lectura-vecinal=""
      style={{ margin: '4px 0 14px' }}
    >
      <h2
        id="empleo-frase"
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.08em',
          fontWeight: 700,
          margin: 0,
        }}
      >
        {t('empleo.frase.titulo')}
      </h2>
      <p
        style={{
          fontSize: 'var(--fs-body)',
          lineHeight: 1.6,
          color: 'var(--ink)',
          margin: '6px 0 0',
          maxWidth: '70ch',
        }}
      >
        {frases.join(' ')}
      </p>
    </section>
  )
}

function Pager({ page, totalPages, onPage, t }) {
  if (totalPages <= 1) return null
  const btn = (enabled) => ({
    fontSize: 'var(--fs-meta)',
    padding: '6px 12px',
    borderRadius: 'var(--r-input)',
    border: '1px solid var(--border)',
    background: 'var(--paper)',
    color: enabled ? 'var(--ink)' : 'var(--ink50)',
    cursor: enabled ? 'pointer' : 'default',
  })
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        marginTop: 14,
      }}
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        style={btn(page > 1)}
      >
        ← {t('empleo.prev')}
      </button>
      <span className="mono" style={{ fontSize: 'var(--fs-meta)', color: 'var(--ink50)' }}>
        {t('empleo.page')} {page} / {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        style={btn(page < totalPages)}
      >
        {t('empleo.next')} →
      </button>
    </div>
  )
}

export default function Empleo() {
  const t = useT()
  const { loading, error, data } = useEmpleo()
  const [params, setParams] = useSearchParams()
  const todas = params.get('todas') === '1'
  // `null` mientras el lector no toca nada: el estado es el de llegada, que
  // depende del dato y de la URL (`filtrosDeLlegada`) y por eso no se puede
  // fijar antes de que llegue el fichero.
  const [tocados, setTocados] = useState(/** @type {any} */ (null))
  const [sortBy, setSortBy] = useState('deadline')
  const [page, setPage] = useState(1)

  const items = useMemo(() => data?.items ?? [], [data])
  // Lo que restaura «Limpiar filtros», y contra lo que se mide si hay algo que
  // limpiar: el estado por defecto, venga de donde venga el lector.
  const base = useMemo(() => filtrosDeLlegada(items, false), [items])
  const llegada = useMemo(() => filtrosDeLlegada(items, todas), [items, todas])
  const filters = tocados ?? llegada
  const municipios = useMemo(() => distinctMunicipios(items), [items])
  const contracts = useMemo(() => distinctContracts(items), [items])

  const filtered = useMemo(
    () =>
      ordenarOfertas(
        items.filter((o) => matchesFilters(o, filters)),
        sortBy,
      ),
    [items, filters, sortBy],
  )

  const stats = useMemo(() => computeEmpleoStats(filtered), [filtered])
  // Las cifras de la frase «En breve», de toda la bolsa: las casillas de abajo
  // las citan cuando el filtro las aparta de ellas.
  const bolsa = useMemo(() => enBreveEmpleo(items), [items])
  const pageData = paginate(filtered, page, PER_PAGE)

  // El interruptor viaja en la URL (`?todas=1`), y sólo él: quien lo quita,
  // abre una oferta de Paterna y vuelve con «Volver a ofertas» encuentra la
  // lista como la dejó, no otra vez filtrada.
  const recordarTodas = (next) => {
    const p = new URLSearchParams(params)
    if (next.ribaOnly || !base.ribaOnly) p.delete('todas')
    else p.set('todas', '1')
    if (p.toString() !== params.toString()) setParams(p, { replace: true })
  }
  const patch = (p) => {
    const next = cambiarFiltros(filters, p)
    setTocados(next)
    recordarTodas(next)
    setPage(1)
  }
  const changeSort = (v) => {
    setSortBy(v)
    setPage(1)
  }
  const clear = () => {
    setTocados(base)
    recordarTodas(base)
    setSortBy('deadline')
    setPage(1)
  }

  const hasData = !loading && !error && items.length > 0

  return (
    <div
      className="cp-page"
      style={{ padding: '24px 24px 48px', maxWidth: 1100, margin: '0 auto' }}
    >
      <div style={{ marginBottom: 12 }}>
        <div
          className="mono"
          style={{
            fontSize: 'var(--fs-micro)',
            color: 'var(--ink50)',
            textTransform: 'uppercase',
            letterSpacing: '.08em',
          }}
        >
          {t('empleo.eyebrow')}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <h1
            style={{
              fontSize: 'var(--fs-page)',
              fontWeight: 700,
              letterSpacing: '-.015em',
              margin: '2px 0 0',
            }}
          >
            {t('empleo.title')}
          </h1>
          {data?.generatedAt && <DataAsOf iso={data.generatedAt} label="Empleo" />}
          <a
            href="/data/empleo-rss.xml"
            target="_blank"
            rel="noreferrer"
            title={t('empleo.rss')}
            className="mono"
            style={{
              fontSize: 'var(--fs-micro)',
              fontWeight: 700,
              color: 'var(--civic)',
              textDecoration: 'none',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-pill)',
              padding: '2px 8px',
              letterSpacing: '.06em',
            }}
          >
            RSS
          </a>
        </div>
        <div
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink50)',
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {t('empleo.intro')}
        </div>
      </div>

      {hasData && <FraseEmpleo items={items} t={t} />}

      {hasData && (
        <EmpleoFilters
          filters={filters}
          base={base}
          onPatch={patch}
          sortBy={sortBy}
          onSort={changeSort}
          municipios={municipios}
          contracts={contracts}
          resultCount={filtered.length}
          onClear={clear}
          t={t}
        />
      )}

      <Card pad={false} style={{ padding: '4px 14px' }}>
        {loading && (
          <div style={{ padding: 12, fontSize: 'var(--fs-meta)', color: 'var(--ink50)' }}>…</div>
        )}
        {error && (
          <div style={{ padding: 12, fontSize: 'var(--fs-aux)', color: 'var(--warn-ink)' }}>
            {t('empleo.error')}
          </div>
        )}
        {!loading && !error && pageData.items.length === 0 && (
          <div style={{ padding: 14, fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
            {t('empleo.empty')}
          </div>
        )}
        {pageData.items.map((o) => (
          <OfferRow key={o.id} o={o} t={t} volver={todas ? '/empleo?todas=1' : '/empleo'} />
        ))}
      </Card>

      <Pager page={pageData.page} totalPages={pageData.totalPages} onPage={setPage} t={t} />

      {/* Las dos lecturas: arriba la frase y la lista, que es lo que viene a
          buscar quien busca trabajo; debajo del divisor, las cifras de las
          ofertas, que siguen al filtro. Iban antes que la lista y la empujaban
          una pantalla abajo (auditoría de las dos lecturas, §20). */}
      {hasData && (
        <>
          <DivisorLecturas />
          <SeccionExperta id="empleo-cifras" titulo={t('empleo.seccion.cifras')}>
            <EmpleoStats
              stats={stats}
              abiertasSinFiltro={bolsa.abiertas}
              cierranSinFiltro={bolsa.cierranPronto}
              offers={filtered}
              t={t}
            />
          </SeccionExperta>
        </>
      )}

      <div
        style={{
          marginTop: 12,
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

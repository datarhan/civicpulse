import { useLocale } from '../../i18n'
import { fmtDateHuman, rellena, safeHref } from '../../lib/formatters'
import { estadoDelPlazo } from '../../lib/empleo-publico'

/**
 * El plazo de solicitudes de un proceso, debajo de su título.
 *
 * Tres casos, y ninguno inventa una fecha: con plazo, «del X al Y» y el boletín
 * del que sale; sin calendario del año, sólo el primer día y por qué no damos el
 * último; sin plazo localizado, que no lo hemos localizado, que no es lo mismo
 * que no publicado. El estado (abierto, cerrado…) lo pone `hoy`, el día de la
 * lectura, y nombra el plazo de SOLICITUDES: un plazo cerrado no es un proceso
 * terminado, y la sección lo dice antes de la lista.
 *
 * @param {{ plazo: any, hoy: string, de: string }} props  `de`: la URL del proceso
 */
export default function PlazoSolicitudes({ plazo, hoy, de }) {
  const { locale, t } = useLocale()
  const fecha = (iso) => fmtDateHuman(iso, locale)
  const pie = { margin: '6px 0 0', fontSize: 'var(--fs-meta)', color: 'var(--ink70)' }

  if (!plazo) {
    return (
      <p data-plazo="no-localizado" data-plazo-de={de} style={pie}>
        {t('empleoPublico.plazo.noLocalizado')}
      </p>
    )
  }

  const estado = estadoDelPlazo(plazo, hoy)
  const fuente =
    plazo.fuente.boletin === 'boe'
      ? rellena(t('empleoPublico.plazo.fuenteBoe'), { fecha: fecha(plazo.fuente.fecha) })
      : rellena(t('empleoPublico.plazo.fuenteBop'), {
          numero: plazo.fuente.numero,
          fecha: fecha(plazo.fuente.fecha),
        })
  const url = safeHref(plazo.fuente.url)
  const rotulo =
    estado === 'abierto'
      ? t('empleoPublico.plazo.abierto')
      : estado === 'cerrado'
        ? t('empleoPublico.plazo.cerrado')
        : estado === 'por-abrir'
          ? t('empleoPublico.plazo.porAbrir')
          : null
  const tono =
    estado === 'abierto' ? 'var(--civic)' : estado === 'por-abrir' ? 'var(--ink)' : 'var(--ink50)'

  return (
    <div data-plazo={estado ?? 'sin-estado'} data-plazo-de={de} style={{ marginTop: 6 }}>
      <p style={{ ...pie, margin: 0 }}>
        {rotulo && (
          <span className="cp-plazo-estado" style={{ color: tono, fontWeight: 600 }}>
            {rotulo}
            {' · '}
          </span>
        )}
        {plazo.hasta
          ? rellena(t('empleoPublico.plazo.rango'), {
              desde: fecha(plazo.desde),
              hasta: fecha(plazo.hasta),
            })
          : rellena(t('empleoPublico.plazo.desde'), { desde: fecha(plazo.desde) })}{' '}
        (
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--civic)' }}>
            {fuente}
          </a>
        ) : (
          fuente
        )}
        ).
        {!plazo.hasta && plazo.sinCalendario && (
          <> {rellena(t('empleoPublico.plazo.sinCalendario'), { anio: plazo.sinCalendario })}</>
        )}
      </p>
      <details style={{ marginTop: 4, fontSize: 'var(--fs-meta)', color: 'var(--ink70)' }}>
        <summary style={{ cursor: 'pointer' }}>{t('empleoPublico.plazo.regla')}</summary>
        <blockquote
          lang={/\b(termini|dies|sol·licituds|instàncies)\b/i.test(plazo.regla) ? 'ca' : 'es'}
          style={{
            margin: '6px 0 0',
            paddingLeft: 10,
            borderLeft: '2px solid var(--border)',
            lineHeight: 1.5,
          }}
        >
          {/* Un trozo de frase (empieza en minúscula) lleva sus puntos suspensivos:
              es literal, pero no es la frase entera. */}
          «{/^\p{Ll}/u.test(plazo.regla) ? '…' : ''}
          {plazo.regla}»
        </blockquote>
      </details>
    </div>
  )
}

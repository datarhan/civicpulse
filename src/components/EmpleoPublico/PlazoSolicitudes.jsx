import { useLocale } from '../../i18n'
import { fmtDateHuman, rellena, safeHref } from '../../lib/formatters'
import { apostrofa, estadoDelPlazo } from '../../lib/empleo-publico'

/**
 * El plazo de solicitudes de un proceso, debajo de su título.
 *
 * Tres casos, y ninguno inventa una fecha: con plazo, «del X al Y» y el boletín
 * del que sale; sin calendario del año, el primer día y las dos cotas entre las
 * que cae el último, sin elegir uno; sin plazo, por qué (`motivo`): no
 * localizado no es lo mismo que no publicado, y un plazo que no damos porque
 * dos procesos comparten boletín no es uno que no encontramos. Si el plazo se
 * reabrió, se enlaza el documento que lo hizo. El estado
 * (abierto, cerrado…) lo pone `hoy`, el día de la lectura, y nombra el plazo de
 * SOLICITUDES: un plazo cerrado no es un proceso terminado, y la sección lo dice
 * antes de la lista.
 *
 * @param {{ plazo: any, motivo?: string | null, reapertura?: { url: string } | null, hoy: string, de: string }} props
 *   `de`: la URL del proceso; `motivo`: el de la instantánea cuando no hay plazo.
 */
export default function PlazoSolicitudes({ plazo, motivo = null, reapertura = null, hoy, de }) {
  const { locale, t } = useLocale()
  const fecha = (iso) => fmtDateHuman(iso, locale)
  // En valenciano, «del 1 de juny» es «de l’1 de juny» (y el 11, igual).
  const art = (texto) => (locale === 'ca' ? apostrofa(texto) : texto)
  const pie = { margin: '6px 0 0', fontSize: 'var(--fs-meta)', color: 'var(--ink70)' }

  if (!plazo) {
    const documento = motivo === 'reabierto' ? safeHref(reapertura?.url) : null
    return (
      <p
        data-plazo="no-localizado"
        data-motivo={motivo ?? 'sin-anuncio'}
        data-plazo-de={de}
        style={pie}
      >
        {motivo === 'ambiguo'
          ? t('empleoPublico.plazo.ambiguo')
          : motivo === 'varios-plazos'
            ? t('empleoPublico.plazo.variosPlazos')
            : motivo === 'sin-regla'
              ? t('empleoPublico.plazo.sinRegla')
              : motivo === 'sin-leer'
                ? t('empleoPublico.plazo.sinLeer')
                : motivo === 'reabierto'
                  ? t('empleoPublico.plazo.reabierto')
                  : t('empleoPublico.plazo.noLocalizado')}
        {documento && (
          <>
            {' '}
            <a
              href={documento}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--civic)' }}
            >
              {t('empleoPublico.plazo.reabiertoDocumento')}
            </a>
            .
          </>
        )}
      </p>
    )
  }

  const estado = estadoDelPlazo(plazo, hoy)
  const fuente = art(
    plazo.fuente.boletin === 'boe'
      ? rellena(t('empleoPublico.plazo.fuenteBoe'), { fecha: fecha(plazo.fuente.fecha) })
      : rellena(t('empleoPublico.plazo.fuenteBop'), {
          numero: plazo.fuente.numero,
          fecha: fecha(plazo.fuente.fecha),
        }),
  )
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
        {art(
          plazo.hasta
            ? rellena(t('empleoPublico.plazo.rango'), {
                desde: fecha(plazo.desde),
                hasta: fecha(plazo.hasta),
              })
            : rellena(t('empleoPublico.plazo.desde'), { desde: fecha(plazo.desde) }),
        )}{' '}
        (
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--civic)' }}>
            {fuente}
          </a>
        ) : (
          fuente
        )}
        ).
        {!plazo.hasta && plazo.sinCalendario && plazo.hastaNoAntesDe && plazo.hastaNoDespuesDe && (
          <>
            {' '}
            {art(
              estado === 'cerrado'
                ? rellena(t('empleoPublico.plazo.sinCalendarioCerrado'), {
                    noAntes: fecha(plazo.hastaNoAntesDe),
                    noDespues: fecha(plazo.hastaNoDespuesDe),
                    anio: plazo.sinCalendario,
                  })
                : rellena(t('empleoPublico.plazo.sinCalendario'), {
                    noAntes: fecha(plazo.hastaNoAntesDe),
                    noDespues: fecha(plazo.hastaNoDespuesDe),
                    anio: plazo.sinCalendario,
                  }),
            )}
          </>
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

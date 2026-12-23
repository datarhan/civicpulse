import { useLocale, rotuloDe } from '../../i18n'
import { fmtDateShort, rellena } from '../../lib/formatters'
import { correccionesDeResultado, VOTE_SOURCE_KINDS } from '../../scraper/pleno-votes'
import { ExtLink } from '../Primitives'

/**
 * Se pinta junto al resultado y el título de una votación que un curador
 * corrigió, una nota por corrección.
 *
 * Al revés que `VoteBreakdownCorrected`, sí dice lo que ponía antes: es una
 * palabra o un título, no un segundo recuento de los mismos grupos que se
 * pueda tomar por otro dato. No depende del desglose, que puede estar
 * retirado. Quién firmó queda en `corrections[]` de /data/pleno-votes.json.
 *
 * El resultado anterior va en el idioma de la interfaz, como la píldora de al
 * lado; el título anterior, literal.
 *
 * @param {{
 *   votos: import('../../scraper/pleno-votes').PlenoVotesSnapshot | null | undefined,
 *   voteId: string,
 * }} props
 */
export function VoteOutcomeCorrected({ votos, voteId }) {
  const { t, locale } = useLocale()
  if (!votos) return null
  return correccionesDeResultado(votos, voteId).map((c, i) => {
    const fecha = fmtDateShort(c.correctedAt, locale)
    const { kind, url } = c.source
    return (
      <div
        // Dos correcciones pueden llevar la misma marca de tiempo.
        key={`${i}-${c.correctedAt}`}
        data-resultado-corregido
        style={{
          margin: '8px 0',
          padding: '8px 10px',
          borderRadius: 'var(--r-input)',
          border: '1px solid var(--border2)',
          background: 'var(--soft)',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink70)',
          lineHeight: 1.45,
          overflowWrap: 'anywhere',
        }}
      >
        {c.originalOutcome && (
          <div style={{ fontWeight: 600 }}>
            {rellena(t('plenoDetail.voto.resultadoCorregido'), {
              fecha,
              anterior: rotuloDe(t, `pleno.desenlace.${c.originalOutcome}`, c.originalOutcome),
            })}
          </div>
        )}
        {c.originalTitle && (
          <div style={{ fontWeight: 600 }} data-literal="">
            {rellena(t('plenoDetail.voto.tituloCorregido'), { fecha, anterior: c.originalTitle })}
          </div>
        )}
        <div style={{ marginTop: 3 }}>{c.reason}</div>
        <ExtLink href={url} style={{ color: 'var(--civic)', textDecoration: 'none' }}>
          {rotuloDe(t, `pleno.fuenteVoto.${kind}`, VOTE_SOURCE_KINDS[kind].label)} →
        </ExtLink>
      </div>
    )
  })
}

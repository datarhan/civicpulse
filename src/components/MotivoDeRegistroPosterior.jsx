import { useT } from '../i18n'
import { motivoDeRegistroPosterior } from '../lib/claim-provenance.js'

/**
 * Por qué una subida firmada cita un registro posterior a lo dicho.
 *
 * `/metodologia` promete que ese motivo «se publica con la subida», y hasta el
 * 27-12-2026 sólo estaba en el JSON del overlay. Va junto a las filas del
 * registro, en las dos páginas que las pintan (`ClaimLedger`, `/declaraciones`),
 * porque es de ellas de quien habla. El texto es de quien firma: se imprime tal
 * cual, sin traducir.
 */
export function MotivoDeRegistroPosterior({ verification, style }) {
  const t = useT()
  const motivo = motivoDeRegistroPosterior(verification)
  if (motivo === null) return null
  return (
    <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', lineHeight: 1.5, ...style }}>
      {t('ledger.registroPosterior')} <span data-literal="">{motivo}</span>
    </div>
  )
}

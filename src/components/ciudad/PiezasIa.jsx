import { enEuros } from '../../ciudad/diferencia'
import { useT } from '../../i18n'
import { euros } from '../../lib/formatters'

/** Los años en que el Ayuntamiento respondía a algo, o en que al modelo se le cuenta. */
const HECHOS = [2014, 2020, 2021, 2024, 2025]
export function Hecho({ anio }) {
  const t = useT()
  return HECHOS.includes(anio) ? <p data-hecho="">{t(`ciudad.ia.hecho.${anio}`)}</p> : null
}

/**
 * Con su signo y sin color: más dinero no es una nota. Se restan los importes como se escriben,
 * para que cuadre con los dos que van al lado.
 */
export function Diferencia({ celda }) {
  const t = useT()
  const d = enEuros(celda.central) - enEuros(celda.real)
  const texto = celda.entra
    ? t('ciudad.ia.entra')
    : d === 0
      ? t('ciudad.ia.igual')
      : `${d > 0 ? '+' : '−'}${euros(Math.abs(d))}`
  return <span data-dif="">{texto}</span>
}

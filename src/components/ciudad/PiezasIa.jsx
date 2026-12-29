import { useT } from '../../i18n'
import { euros } from '../../lib/formatters'

/** Los años en que el Ayuntamiento respondía a algo, o en que al modelo se le cuenta. */
const HECHOS = [2014, 2020, 2021, 2024, 2025]
export function Hecho({ anio }) {
  const t = useT()
  return HECHOS.includes(anio) ? <p data-hecho="">{t(`ciudad.ia.hecho.${anio}`)}</p> : null
}

/** Con su signo y sin color: más dinero no es una nota. */
export function Diferencia({ celda }) {
  const t = useT()
  const d = celda.central - celda.real
  const texto = celda.entra
    ? t('ciudad.ia.entra')
    : Math.abs(d) < 50
      ? t('ciudad.ia.igual')
      : `${d > 0 ? '+' : '−'}${euros(Math.abs(d) / 100)}`
  return <span data-dif="">{texto}</span>
}

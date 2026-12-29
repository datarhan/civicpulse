import { useLocale, useT } from '../../i18n'
import { fmtDateLong, rellena } from '../../lib/formatters'
import { LICENCIAS } from '../../lib/licencias'

const Osm = () => (
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
    OpenStreetMap
  </a>
)

/** El renglón que está siempre bajo la escena. */
export function Creditos({ ciudad, dia: deUnDia }) {
  const t = useT()
  const { locale } = useLocale()
  const dia = fmtDateLong(ciudad?.ficheros?.edificios?.consultado, locale)
  return (
    <p className="cp-ciudad__creditos" data-creditos="">
      <span>
        {t('ciudad.creditos.mapa')} <Osm />
      </span>
      <span>
        {t('ciudad.creditos.edificios')}
        {dia && `, ${dia}`}
      </span>
      <span>{t('ciudad.creditos.relieve')}</span>
      <span>{t('ciudad.creditos.inundacion')}</span>
      {deUnDia && <span>{t('ciudad.dia.creditos')}</span>}
      <span>{t('ciudad.ilustracion.corta')}</span>
    </p>
  )
}

/** Cada fuente con su licencia y el día en que se consultó. */
export function Fuentes({ ciudad, cuentas }) {
  const t = useT()
  const { locale } = useLocale()
  const ORDEN = ['edificios', 'calles', 'suelo', 'lugares', 'relieve', 'inundacion', 'hitos']
  return (
    <ul className="cp-ciudad-fuentes">
      {cuentas?.fuente && (
        <li>
          <strong>{t('ciudad.fuentes.cuentas')}</strong>{' '}
          <a href={cuentas.fuente.url} target="_blank" rel="noreferrer">
            {cuentas.fuente.nombre}
          </a>
          . {cuentas.fuente.atribucion}.
        </li>
      )}
      {ORDEN.filter((f) => ciudad?.ficheros?.[f]).map((f) => {
        const x = ciudad.ficheros[f]
        const l = LICENCIAS[x.licencia]
        return (
          <li key={f}>
            <strong>{t(`ciudad.fuentes.${f}`)}</strong>{' '}
            <a href={x.url} target="_blank" rel="noreferrer">
              {x.fuente}
            </a>
            . {x.atribucion}.{' '}
            <a href={l.url} target="_blank" rel="noreferrer">
              {l.clave ? t(l.clave) : l.nombre}
            </a>
            . {rellena(t('ciudad.fuentes.consultado'), { dia: fmtDateLong(x.consultado, locale) })}
            {f === 'lugares' && ciudad.lugares?.length > 0 && (
              <details>
                <summary>{t('ciudad.fuentes.lugares.donde')}</summary>
                <ul>
                  {ciudad.lugares.map((l) => (
                    <li key={l.nombre}>
                      <a href={l.url} target="_blank" rel="noreferrer">
                        {l.nombre}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {x.fotografias?.length > 0 && (
              <details>
                <summary>{t('ciudad.fuentes.hitos.fotos')}</summary>
                <ul>
                  {x.fotografias.map(({ autor, licencia, desde, hasta }) => (
                    <li key={autor}>
                      {autor}, {licencia}, {desde === hasta ? desde : `${desde}–${hasta}`}
                    </li>
                  ))}
                  <li>
                    <a
                      href="https://commons.wikimedia.org/wiki/Category:Riba-roja_de_Túria"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Wikimedia Commons
                    </a>
                  </li>
                </ul>
              </details>
            )}
          </li>
        )
      })}
    </ul>
  )
}

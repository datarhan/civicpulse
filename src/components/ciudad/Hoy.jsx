import { hhmm } from '../../ciudad/dia'
import { describeWmo } from '../../hooks/useLiveWeather'
import { useLocale, useT } from '../../i18n'
import { rellena } from '../../lib/formatters'
import { nombreDia } from './textos-dia'

const mayuscula = (s) => s[0].toUpperCase() + s.slice(1)

/** Sobre el dibujo, en las tres ciudades: qué día y qué hora es, y qué tiempo hace. */
export function AhoraMismo({ ahora, jornada, tiempo }) {
  const t = useT()
  const { locale } = useLocale()
  const partes = [`${mayuscula(nombreDia(ahora.dia, locale))}, ${hhmm(ahora.min)}`]
  if (jornada.festivo)
    partes.push(
      rellena(t('ciudad.ahora.festivo'), {
        nombre: t(`ciudad.ahora.festivo.${jornada.festivo}`),
      }),
    )
  const hayTiempo = Number.isFinite(tiempo?.tempC)
  if (hayTiempo) {
    const cielo = tiempo.weatherCode === null ? '' : t(describeWmo(tiempo.weatherCode)[1])
    partes.push([`${tiempo.tempC} °C`, cielo.toLowerCase()].filter(Boolean).join(', '))
  }
  return (
    <p className="cp-ciudad-ahora" data-ahora="">
      <strong>{t('ciudad.ahora.titulo')}</strong> {partes.join(' · ')}
      {hayTiempo && (
        <>
          {' '}
          (<a href="https://open-meteo.com/">{t('ciudad.ahora.tiempo')}</a>)
        </>
      )}
    </p>
  )
}

/** Lo que el horario de hoy tiene y lo que le falta. En lugar de «semana normal», con el reloj de hoy. */
export function AvisoHoy({ hoy, dia }) {
  const t = useT()
  const { locale } = useLocale()
  const { festivo, avisos } = hoy
  const lista = [...avisos, 'limite'].map((k) => <p key={k}>{t(`ciudad.ahora.${k}`)}</p>)
  const nombre = nombreDia(dia, locale)
  return (
    <div data-hoy={festivo ? 'festivo' : avisos.join(' ') || 'corriente'}>
      <p>
        {festivo
          ? rellena(t('ciudad.ahora.esFestivo'), { nombre: t(`ciudad.ahora.festivo.${festivo}`) })
          : avisos.length > 1
            ? rellena(t('ciudad.ahora.conCambios'), { dia: nombre })
            : rellena(t('ciudad.ahora.corriente'), { dia: nombre })}
      </p>
      {/* Con varios avisos, las salidas quedarían fuera del panel. */}
      {avisos.length > 1 ? (
        <details>
          <summary>{t('ciudad.ahora.detalle')}</summary>
          {lista}
        </details>
      ) : (
        lista
      )}
    </div>
  )
}

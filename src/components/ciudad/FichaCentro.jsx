import { useEffect, useRef } from 'react'
import { TRAZO } from '../../ciudad/iconos'
import { useLocale, useT } from '../../i18n'
import { fmtDateLong, rellena } from '../../lib/formatters'
import Icono from './Icono'
import { dice, horario } from './textos-dia'

/** Un sitio: qué pasa ahora, su horario entero y de dónde sale. */
export default function FichaCentro({ centro, fuentes, dia, min, alVolver, alCerrar }) {
  const t = useT()
  const { locale } = useLocale()
  const titulo = useRef(null)
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [centro.id])
  const { abierto, texto } = dice(centro, dia, min, t)
  return (
    <aside
      id="ciudad-panel"
      data-centro={centro.id}
      aria-labelledby="ciudad-centro-titulo"
      className="cp-ciudad__panel cp-ciudad__panel--par cp-ciudad__cristal"
    >
      <div className="cp-ciudad__panel-cabeza">
        <button type="button" className="cp-ciudad__volver" onClick={alVolver}>
          <Icono trazo={TRAZO.volver} />
          <span>{t('ciudad.dia.volver')}</span>
        </button>
        <button type="button" onClick={alCerrar} aria-label={t('ciudad.ficha.cerrar')}>
          <Icono trazo={TRAZO.cerrar} />
        </button>
      </div>
      <div className="cp-ciudad__panel-cuerpo">
        <h2 id="ciudad-centro-titulo" ref={titulo} tabIndex={-1}>
          {centro.nombre}
        </h2>
        <p className="cp-ciudad__fija" data-abierto={abierto}>
          {texto}
        </p>
        <Horario tramos={centro.normal ?? centro.tramos} />
        {centro.nota && <p>{t(`ciudad.dia.nota.${centro.nota}`)}</p>}
        {centro.fuera && <p>{rellena(t('ciudad.dia.fuera'), { municipio: centro.fuera })}</p>}
        {!centro.enMapa && !centro.fuera && <p>{t('ciudad.dia.sinSitio')}</p>}
        {centro.entradas && <p>{t('ciudad.dia.escuela')}</p>}
        {centro.hasta && (
          <p>{rellena(t('ciudad.dia.rige'), { dia: fmtDateLong(centro.hasta, locale) })}</p>
        )}
        <Fuente f={fuentes[centro.fuente]} />
        {centro.otra && (
          <>
            <p className="cp-ciudad__fija">{t('ciudad.dia.otra')}</p>
            <Horario tramos={centro.otra.tramos} />
            <Fuente f={fuentes[centro.otra.fuente]} />
          </>
        )}
      </div>
    </aside>
  )
}

export function Horario({ tramos }) {
  const t = useT()
  const { locale } = useLocale()
  if (!tramos.length) return null
  return (
    <dl className="cp-ciudad__horario">
      {horario(tramos, t, locale).map(([dias, horas]) => (
        <div key={dias + horas}>
          <dt>{dias}</dt>
          <dd className="mono">{horas}</dd>
        </div>
      ))}
    </dl>
  )
}

function Fuente({ f }) {
  const t = useT()
  const { locale } = useLocale()
  return (
    <p>
      <a href={f.url} target="_blank" rel="noreferrer">
        {f.nombre}
      </a>
      .{' '}
      {rellena(t(f.sinFecha ? 'ciudad.dia.comprobado.sinFecha' : 'ciudad.dia.comprobado'), {
        dia: fmtDateLong(f.comprobado, locale),
      })}
    </p>
  )
}

import { DONDE } from '../../ciudad/donde'
import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import { euros, rellena } from '../../lib/formatters'
import Icono from './Icono'

/** Por dónde empezar: cada botón abre una vista que ya existe. Se van en cuanto se hace algo. */
export function Arranque({ ideas, alCerrar }) {
  const t = useT()
  return (
    <div
      data-arranque=""
      role="group"
      aria-label={t('ciudad.arranque')}
      className="cp-ciudad__arranque"
    >
      {ideas.map(([clave, alPulsar]) => (
        <button key={clave} type="button" onClick={alPulsar}>
          {t(`ciudad.arranque.${clave}`)}
        </button>
      ))}
      <button
        type="button"
        className="cp-ciudad__arranque-cerrar"
        aria-label={t('ciudad.arranque.cerrar')}
        title={t('ciudad.arranque.cerrar')}
        onClick={alCerrar}
      >
        <Icono trazo={TRAZO.cerrar} />
      </button>
    </div>
  )
}

/** El servicio encendido, con el panel cerrado: qué es, cuánto fue y qué dice el mapa. */
export function ResumenServicio({ servicio, vista, enMapa, alDetalle, alCerrar }) {
  const t = useT()
  return (
    <div
      data-servicio-resumen={servicio.id}
      className="cp-ciudad__resumen cp-ciudad__resumen--servicio cp-ciudad__cristal"
    >
      <p id="ciudad-resumen-importe">
        <strong>{servicio.nombre}</strong>
        {' · '}
        {servicio.importe === null ? (
          `${vista.anio}, ${t('ciudad.sinImporte')}`
        ) : (
          <>
            <span className="mono">{euros(servicio.importe)}</span>{' '}
            {rellena(t('ciudad.resumen.anio'), { anio: vista.anio })}
          </>
        )}
        {vista.provisional && ` (${t('ciudad.provisional.corto')})`}
      </p>
      {enMapa && (
        <p>
          {t(DONDE[servicio.id] ? 'ciudad.resumen.donde' : 'ciudad.donde.ninguno')}
          {servicio.id === 'educacion' && ` ${t('ciudad.resumen.colegios')}`}
        </p>
      )}
      <button type="button" aria-describedby="ciudad-resumen-importe" onClick={alDetalle}>
        {t('ciudad.resumen.detalle')}
      </button>
      <button type="button" onClick={alCerrar}>
        {t('ciudad.resumen.quitar')}
      </button>
    </div>
  )
}

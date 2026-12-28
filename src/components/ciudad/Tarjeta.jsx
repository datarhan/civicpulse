import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import Icono from './Icono'

/** Lo que se ha tocado en el mapa. De un edificio, sólo su uso y sus plantas. */
export default function Tarjeta({ que, alCerrar }) {
  const t = useT()
  return (
    <div data-tarjeta="" className="cp-ciudad__tarjeta cp-ciudad__cristal">
      <button type="button" onClick={alCerrar} aria-label={t('ciudad.ficha.cerrar')}>
        <Icono trazo={TRAZO.cerrar} />
      </button>
      <div role="status">
        {que.tipo === 'hito' ? (
          <>
            <p className="cp-ciudad__tarjeta-nombre">{que.nombre}</p>
            <p>{t(que.modelo ? 'ciudad.ficha.modelo' : 'ciudad.ficha.artistica')}</p>
          </>
        ) : (
          <dl>
            <div>
              <dt>{t('ciudad.ficha.uso')}</dt>
              <dd>{t(que.uso ? `ciudad.uso.${que.uso}` : 'ciudad.uso.noConsta')}</dd>
            </div>
            <div>
              <dt>{t('ciudad.ficha.plantas')}</dt>
              <dd className="mono">{que.plantas}</dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  )
}

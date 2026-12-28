import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import Icono from './Icono'

/** El panel de la escena: su título, su botón de cerrar y lo que lleve dentro. */
export default function MarcoPanel({ titulo, alCerrar, children }) {
  const t = useT()
  return (
    <aside id="ciudad-panel" className="cp-ciudad__panel cp-ciudad__cristal">
      <div className="cp-ciudad__panel-cabeza">
        <h2>{titulo}</h2>
        <button type="button" onClick={alCerrar} aria-label={t('ciudad.panel.cerrar')}>
          <Icono trazo={TRAZO.cerrar} />
        </button>
      </div>
      <div className="cp-ciudad__panel-cuerpo">{children}</div>
    </aside>
  )
}

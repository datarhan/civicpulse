import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import Icono from './Icono'

/**
 * El panel de la escena: su título, su botón de cerrar y lo que lleve dentro. Mientras cuenta
 * unos pasos en las torres (`paso`) se encoge, y `dicho` se lee en voz alta.
 */
export default function MarcoPanel({ titulo, alCerrar, children, paso, dicho }) {
  const t = useT()
  return (
    <aside
      id="ciudad-panel"
      data-cuenta={paso || undefined}
      data-todas={paso ? '' : undefined}
      className={`cp-ciudad__panel${paso ? ' cp-ciudad__panel--par' : ''} cp-ciudad__cristal`}
    >
      {dicho !== undefined && (
        <p role="status" className="cp-ciudad__oculto">
          {dicho}
        </p>
      )}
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

import { useEffect } from 'react'
import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import Icono from './Icono'

const PASO_MS = 1400

/** Los años: el deslizador y el botón que los recorre. Nunca empieza solo. */
export default function Linea({ anios, anio, provisional, tramos, anda, alAndar, alCambiar }) {
  const t = useT()
  const ultimo = anios[anios.length - 1]

  useEffect(() => {
    if (!anda) return
    if (anio >= ultimo) {
      alAndar(false)
      return
    }
    const id = setTimeout(() => alCambiar(anio + 1), PASO_MS)
    return () => clearTimeout(id)
  }, [anda, anio, ultimo, alAndar, alCambiar])

  const pulsa = () => {
    if (!anda && anio >= ultimo) alCambiar(anios[0])
    alAndar(!anda)
  }
  const sitio = (a) => `${((a - anios[0]) / (ultimo - anios[0])) * 100}%`

  return (
    <div className="cp-ciudad__linea cp-ciudad__cristal">
      <button
        type="button"
        className="cp-ciudad__andar"
        onClick={pulsa}
        aria-label={t(anda ? 'ciudad.pausar' : 'ciudad.reproducir')}
      >
        <Icono trazo={anda ? TRAZO.pausa : TRAZO.reproducir} lleno={!anda} />
      </button>
      <div className="cp-ciudad__regla">
        <input
          type="range"
          min={anios[0]}
          max={ultimo}
          step={1}
          value={anio}
          aria-label={t('ciudad.anio')}
          aria-valuetext={provisional ? `${anio}, ${t('ciudad.provisional.corto')}` : `${anio}`}
          style={{ '--hecho': sitio(anio) }}
          onChange={(e) => {
            alAndar(false)
            alCambiar(Number(e.target.value))
          }}
        />
        <div className="cp-ciudad__marcas" aria-hidden="true">
          {tramos.slice(1).map((x) => (
            <b key={x.desde} style={{ left: sitio(x.desde - 0.5) }} />
          ))}
          {anios.map((a) => (
            <span key={a} data-actual={a === anio} style={{ left: sitio(a) }}>
              <i>{a}</i>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

import { DIAS, hhmm } from '../../ciudad/dia'
import { TRAZO } from '../../ciudad/iconos'
import { TONO_LINEA, TONO_TAREA } from '../../ciudad/tonos-dia'
import { RITMOS } from '../../hooks/useDiaCiudad'
import { useLocale, useT } from '../../i18n'
import Icono from './Icono'
import { nombreDia } from './textos-dia'

const TONOS = {
  transporte: [TONO_LINEA.CONectametro, TONO_LINEA['Metrobús 134A'], TONO_LINEA.L9],
  limpieza: Object.values(TONO_TAREA),
  centros: ['#fff6dd'],
}

/** El día, la hora y lo que se ve, donde la otra vista tiene los años. */
export default function Reloj({ reloj, capas, entradas, alVer }) {
  const t = useT()
  const { locale } = useLocale()
  const { dia, min, anda, ritmo, vivo } = reloj
  const hora = hhmm(min)
  const iniciales = t('ciudad.dia.iniciales').split(' ')
  return (
    <div
      className="cp-ciudad__linea cp-ciudad__reloj cp-ciudad__cristal"
      role="group"
      aria-label={t('ciudad.dia.reloj')}
    >
      <div className="cp-ciudad__pulsar">
        <button
          type="button"
          className="cp-ciudad__andar"
          onClick={() => reloj.ponAnda(!anda)}
          aria-label={t(anda ? 'ciudad.dia.parar' : 'ciudad.dia.andar')}
        >
          <Icono trazo={anda ? TRAZO.pausa : TRAZO.reproducir} lleno={!anda} />
        </button>
        <button
          type="button"
          className="cp-ciudad__ritmo"
          onClick={() => reloj.ponRitmo(RITMOS[(RITMOS.indexOf(ritmo) + 1) % RITMOS.length])}
        >
          <span className="cp-ciudad__oculto">{t('ciudad.dia.ritmo')}: </span>
          {t(`ciudad.dia.ritmo.${vivo ? 'real' : ritmo}`)}
        </button>
      </div>
      <div className="cp-ciudad__regla">
        <div className="cp-ciudad__capas" role="group" aria-label={t('ciudad.dia.capas')}>
          {Object.entries(TONOS).map(([k, tonos]) => (
            <button
              key={k}
              type="button"
              data-capa={k}
              aria-pressed={capas[k]}
              onClick={() => alVer({ ...capas, [k]: !capas[k] })}
            >
              {tonos.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
              {t(`ciudad.dia.capa.${k}`)}
            </button>
          ))}
        </div>
        <div className="cp-ciudad__hora">
          {/* No es un `output`: un lector de pantalla lo leería cuatro veces por segundo. */}
          <span className="mono" data-hora="">
            {hora}
          </span>
          <button
            type="button"
            className="cp-ciudad__vivo"
            aria-pressed={vivo}
            onClick={() => !vivo && reloj.alVivo()}
          >
            {t('ciudad.ahora.boton')}
          </button>
          <div role="group" aria-label={t('ciudad.dia.semana')} className="cp-ciudad__dias">
            {DIAS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === dia}
                aria-label={nombreDia(d, locale)}
                onClick={() => reloj.ponDia(d)}
              >
                {iniciales[d - 1]}
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={1439}
          step={1}
          value={Math.floor(min)}
          aria-label={t('ciudad.dia.hora')}
          aria-valuetext={`${nombreDia(dia, locale)}, ${hora}`}
          style={{ '--hecho': `${(min / 1439) * 100}%` }}
          onChange={(e) => reloj.ponMin(Number(e.target.value))}
          onPointerUp={reloj.suelta}
          onKeyUp={(e) => e.key !== 'Tab' && reloj.suelta()}
        />
        <div className="cp-ciudad__marcas" aria-hidden="true">
          {[0, 6, 12, 18, 24].map((h) => (
            <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
              <i>{h}:00</i>
            </span>
          ))}
          {entradas.map((m) => (
            <b key={m} data-entrada-a={m} style={{ left: `${(m / 1440) * 100}%` }} />
          ))}
        </div>
      </div>
    </div>
  )
}

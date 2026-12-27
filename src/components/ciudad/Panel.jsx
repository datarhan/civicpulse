import { SERVICIO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import { euros, porcentajeLegible, rellena } from '../../lib/formatters'
import Icono from './Icono'
import MarcoPanel from './MarcoPanel'

/** En qué se gastó un año. Al abrir un servicio, sus grupos de programas. */
export default function Panel({ vista, tope, servicio, alElegir, alCerrar, nota }) {
  const t = useT()
  return (
    <MarcoPanel
      titulo={rellena(t('ciudad.panel.titulo'), { anio: vista.anio })}
      alCerrar={alCerrar}
    >
      <p data-tramo="">{textoDelTramo(t, vista.tramo)}</p>
      {vista.provisional && <p data-provisional="">{t('ciudad.provisional')}</p>}
      <ul>
        {vista.servicios.map((s) => {
          const abierto = servicio === s.id
          const idDetalle = `ciudad-detalle-${s.id}`
          return (
            <li key={s.id}>
              <button
                type="button"
                className="cp-ciudad__servicio"
                data-servicio={s.id}
                aria-expanded={abierto}
                aria-controls={abierto ? idDetalle : undefined}
                onClick={() => alElegir(abierto ? null : s.id)}
                style={{ '--tono': SERVICIO[s.id]?.tono }}
              >
                <span className="cp-ciudad__ficha">
                  <Icono trazo={SERVICIO[s.id]?.trazo} />
                </span>
                <span className="cp-ciudad__nombre">{s.nombre}</span>
                {s.importe === null ? (
                  <span className="cp-ciudad__falta">{t('ciudad.sinImporte')}</span>
                ) : (
                  <>
                    <span className="cp-ciudad__cifras mono">
                      <span>{euros(s.importe)}</span>
                      <span>{porcentajeLegible(s.parte, 1)} %</span>
                    </span>
                    <span className="cp-ciudad__pista">
                      <span style={{ width: `${(s.parte / tope) * 100}%` }} />
                    </span>
                  </>
                )}
              </button>
              {abierto && (
                <div id={idDetalle} data-detalle={s.id} className="cp-ciudad__detalle">
                  {nota}
                  {s.avisos.map((a) => (
                    <p key={a}>{a}</p>
                  ))}
                  <Partidas lista={s.grupos} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <h3>{t('ciudad.fuera')}</h3>
      <Partidas lista={vista.fuera} />
      <p>{t('ciudad.panel.parte')}</p>
      <p>{t('ciudad.dinero')}</p>
    </MarcoPanel>
  )
}

function Partidas({ lista }) {
  if (!lista.length) return null
  return (
    <dl className="cp-ciudad__partidas">
      {lista.map((p) => (
        <div key={p.codigo}>
          <dt>
            <span className="mono">{p.codigo}</span> {p.nombre}
          </dt>
          <dd className="mono">{euros(p.importe)}</dd>
        </div>
      ))}
    </dl>
  )
}

export function textoDelTramo(t, { desde, hasta }) {
  return desde === hasta
    ? rellena(t('ciudad.tramo.unAnio'), { anio: desde })
    : rellena(t('ciudad.tramo.varios'), { desde, hasta })
}

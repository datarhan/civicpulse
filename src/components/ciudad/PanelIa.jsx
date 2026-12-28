import { SERVICIO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import { euros, porcentajeLegible, rellena } from '../../lib/formatters'
import Icono from './Icono'
import MarcoPanel from './MarcoPanel'

/** Los años en que el Ayuntamiento respondía a algo, o en que al modelo se le cuenta. */
const HECHOS = [2014, 2020, 2021, 2024, 2025]
export function Hecho({ anio }) {
  const t = useT()
  return HECHOS.includes(anio) ? <p data-hecho="">{t(`ciudad.ia.hecho.${anio}`)}</p> : null
}

/** Con su signo y sin color: más dinero no es una nota. */
export function Diferencia({ celda }) {
  const t = useT()
  const d = celda.central - celda.real
  const texto = celda.entra
    ? t('ciudad.ia.entra')
    : Math.abs(d) < 50
      ? t('ciudad.ia.igual')
      : `${d > 0 ? '+' : '−'}${euros(Math.abs(d) / 100)}`
  return <span data-dif="">{texto}</span>
}

/**
 * Los dos repartos de un año, servicio a servicio. La barra es lo del modelo y la marca, lo
 * del Ayuntamiento. En 2014 no decide nadie más que el Ayuntamiento.
 */
export default function PanelIa({
  anio,
  parte,
  servicios,
  ejercicio,
  partida,
  partidas,
  servicio,
  alElegir,
  alCerrar,
  nota,
  provisional,
}) {
  const t = useT()
  const celdas = ejercicio?.servicios ?? {}
  const tope = Math.max(
    ...Object.values(celdas).flatMap((c) => [c.real, c.central]),
    ...Object.values(partida ?? {}),
  )
  const ancho = (c) => `${(c / tope) * 100}%`
  return (
    <MarcoPanel titulo={rellena(t('ciudad.ia.panel.titulo'), { anio })} alCerrar={alCerrar}>
      <p>{rellena(t('ciudad.ia.panel.que'), { parte: porcentajeLegible(parte, 1), anio })}</p>
      <p className="cp-ciudad__fija">{t('ciudad.ia.fija')}</p>
      <Hecho anio={anio} />
      {provisional && <p data-provisional="">{t('ciudad.provisional')}</p>}
      {ejercicio && !ejercicio.valida && <p>{rellena(t('ciudad.ia.sinValida'), { anio })}</p>}
      <p>{t(ejercicio ? 'ciudad.ia.panel.barra' : 'ciudad.ia.panel.barra2014')}</p>
      <ul>
        {servicios.map(({ id, nombre }) => {
          const c = celdas[id]
          const comun = partida?.[id]
          const abierto = servicio === id
          const idDetalle = `ciudad-detalle-${id}`
          return (
            <li key={id}>
              <button
                type="button"
                className="cp-ciudad__servicio"
                data-servicio={id}
                aria-expanded={abierto}
                aria-controls={abierto ? idDetalle : undefined}
                onClick={() => alElegir(abierto ? null : id)}
                style={{ '--tono': SERVICIO[id]?.tono }}
              >
                <span className="cp-ciudad__ficha">
                  <Icono trazo={SERVICIO[id]?.trazo} />
                </span>
                <span className="cp-ciudad__nombre">{nombre}</span>
                {c || comun !== undefined ? (
                  <>
                    <span className="cp-ciudad__cifras mono">
                      <span>{euros((c ? c.central : comun) / 100)}</span>
                      {c && <Diferencia celda={c} />}
                    </span>
                    <span className="cp-ciudad__pista">
                      <span style={{ width: ancho(c ? c.central : comun) }} />
                      {c && <i style={{ left: ancho(c.real) }} />}
                    </span>
                  </>
                ) : (
                  <span className="cp-ciudad__falta">{t('ciudad.sinImporte')}</span>
                )}
              </button>
              {abierto && (
                <div id={idDetalle} data-detalle={id} className="cp-ciudad__detalle">
                  {c && <Detalle celda={c} anio={anio} partida={partidas?.[id]} />}
                  {nota}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </MarcoPanel>
  )
}

function Detalle({ celda: c, anio, partida }) {
  const t = useT()
  const filas = [
    ['ayuntamiento', c.real],
    ['modelo', c.central],
    ...(partida === undefined ? [] : [['partida', partida]]),
    ['bajo', c.bajo],
    ['alto', c.alto],
    ['inercia', c.inercia],
  ]
  return (
    <>
      <dl className="cp-ciudad__partidas">
        {filas.map(([k, v]) => (
          <div key={k}>
            <dt>{t(`ciudad.ia.col.${k}`)}</dt>
            <dd className="mono">{euros(v / 100)}</dd>
          </div>
        ))}
      </dl>
      {partida !== undefined && (
        <p>
          {rellena(t(anio === 2015 ? 'ciudad.ia.partida2015' : 'ciudad.ia.partida'), {
            anio,
            antes: anio - 1,
          })}
        </p>
      )}
      {c.motivo && (
        <p>{rellena(t('ciudad.ia.motivo'), { motivo: t(`ciudad.ia.motivo.${c.motivo}`) })}</p>
      )}
      {c.tope && <p>{t(`ciudad.ia.tope.${c.tope}`)}</p>}
      {c.frase && (
        <p>
          {t('ciudad.ia.frase')} «{c.frase}»
        </p>
      )}
    </>
  )
}

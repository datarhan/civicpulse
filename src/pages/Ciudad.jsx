import { useCallback, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import '../ciudad/ciudad.css'
import { tramos as tramosDe, vistaDelAnio } from '../ciudad/cuentas'
import { DONDE } from '../ciudad/donde'
import { decidiblesDe, puntoDePartida } from '../ciudad/ia'
import { TRAZO } from '../ciudad/iconos'
import Escena from '../components/ciudad/Escena'
import { Creditos, Fuentes } from '../components/ciudad/Fuentes'
import Icono from '../components/ciudad/Icono'
import Linea from '../components/ciudad/Linea'
import Panel from '../components/ciudad/Panel'
import PanelIa from '../components/ciudad/PanelIa'
import RepartoIa from '../components/ciudad/RepartoIa'
import Tabla from '../components/ciudad/Tabla'
import Tarjeta from '../components/ciudad/Tarjeta'
import { CIUDAD_IA_ENABLED } from '../flags'
import { useCiudad } from '../hooks/useCiudad'
import { useCiudadIa } from '../hooks/useCiudadIa'
import { useEjecucionProgramas } from '../hooks/useEjecucionProgramas'
import { useT } from '../i18n'
import { entero, euros, eurosBreves, rellena } from '../lib/formatters'

/**
 * /laboratorio/ciudad — Riba-roja dibujada con datos públicos y, para cada año, lo
 * que entró y lo que salió del Ayuntamiento.
 *
 * La página está completa sin la escena: el panel, los años y la tabla no
 * dependen de ella. No calcula ninguna diferencia entre dos años, porque la forma
 * de anotar el gasto cambió dos veces; sólo dice qué años forman un tramo.
 *
 * Con `?ciudad=ia` el panel y una sección aparte enseñan cómo repartió un modelo una parte
 * de ese dinero. La escena, los totales y la tabla siguen siendo los reales.
 *
 * No nombra a nadie ni enlaza a quién llevaba cada servicio.
 */

const LUCES = ['dia', 'tarde', 'noche']
/** La inundación del 29 de octubre: la capa sólo existe en ese año. */
const RIADA = 2024
const casa = (consulta) => typeof window !== 'undefined' && !!window.matchMedia?.(consulta).matches

export default function Ciudad() {
  const t = useT()
  const { loading, data: cuentas } = useEjecucionProgramas()
  const ciudad = useCiudad().data
  const hay = cuentas?.ejercicios?.length > 0

  return (
    <div className="cp-page cp-ciudad-pagina">
      <p className="mono cp-ciudad-antetitulo">{t('ciudad.antetitulo')}</p>
      <h1>{t('ciudad.titulo')}</h1>
      <p className="cp-ciudad-entrada">{t('ciudad.entrada')}</p>

      {!hay && loading && <p role="status">{t('common.loading')}</p>}
      {!hay && !loading && <p role="alert">{t('ciudad.sinCuentas')}</p>}
      {hay && <Cuentas cuentas={cuentas} ciudad={ciudad} />}

      <section aria-labelledby="ciudad-limites">
        <h2 id="ciudad-limites">{t('ciudad.limites.titulo')}</h2>
        <ul>
          {['gasto', 'edificios', 'propiedad', 'ilustracion', 'monumentos'].map((k) => (
            <li key={k}>{t(`ciudad.limites.${k}`)}</li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ciudad-fuentes">
        <h2 id="ciudad-fuentes">{t('ciudad.fuentes.titulo')}</h2>
        <Fuentes ciudad={ciudad} cuentas={hay ? cuentas : null} />
      </section>
    </div>
  )
}

function Cuentas({ cuentas, ciudad }) {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const vistas = useMemo(
    () => cuentas.ejercicios.map((e) => vistaDelAnio(cuentas, e.anio)),
    [cuentas],
  )
  const tramos = useMemo(() => tramosDe(cuentas), [cuentas])
  const anios = useMemo(() => vistas.map((v) => v.anio), [vistas])
  // La misma escala para todos los años: una barra más larga es una parte mayor.
  const tope = useMemo(
    () => Math.max(...vistas.flatMap((v) => v.servicios.map((s) => s.parte ?? 0))),
    [vistas],
  )

  const pedido = Number(params.get('anio'))
  const anio = anios.includes(pedido) ? pedido : anios[anios.length - 1]
  const vista = vistas.find((v) => v.anio === anio)
  const pideIa = CIUDAD_IA_ENABLED && params.get('ciudad') === 'ia'
  const { estado, ia } = useCiudadIa(pideIa)
  const m = ia?.modelos[0] // sólo se ha lanzado uno
  const hoy = useMemo(() => (m ? decidiblesDe(cuentas) : null), [m, cuentas])
  const ponCiudad = (cual) =>
    setParams(
      (p) => {
        if (cual === 'ia') p.set('ciudad', 'ia')
        else p.delete('ciudad')
        return p
      },
      { replace: true, preventScrollReset: true },
    )
  const [tocado, setTocado] = useState(null)
  const ponAnio = useCallback(
    (a) => {
      setTocado(null)
      if (a !== RIADA) setCapas((c) => (c.inundacion ? { ...c, inundacion: false } : c))
      setParams(
        (p) => {
          p.set('anio', String(a))
          return p
        },
        { replace: true, preventScrollReset: true },
      )
    },
    [setParams],
  )

  const [anda, setAnda] = useState(false)
  const [servicio, setServicio] = useState(null)
  const [abierto, setAbierto] = useState(() => !casa('(max-width: 900px)'))
  const [fase, setFase] = useState('espera')
  // Quitar el relieve vuelve a montar la ciudad: los mandos siguen, y el foco con ellos.
  const [montadaYa, setMontadaYa] = useState(false)
  const cambiaFase = useCallback((f) => {
    setFase(f)
    if (f !== 'cargando') setMontadaYa(f === 'lista')
  }, [])
  const [mandos, setMandos] = useState(false) // sólo cuenta donde no caben a la vista
  const [luz, setLuz] = useState(() =>
    document.documentElement.classList.contains('dark') ? 'noche' : 'dia',
  )
  const [capas, setCapas] = useState(() => ({
    relieve: true,
    inundacion: false,
    vida: !casa('(max-width: 900px), (pointer: coarse), (prefers-reduced-motion: reduce)'),
  }))
  const escena = useRef(null)
  const montada = useCallback((x) => {
    escena.current = x
  }, [])
  const inundada = capas.inundacion && anio === RIADA
  // Con el agua puesta no se dibujan coches ni gente, y no se abre ninguna ficha.
  const enEscena = useMemo(
    () => ({ relieve: capas.relieve, inundacion: inundada, vida: capas.vida && !inundada }),
    [capas, inundada],
  )
  const pulsaCapa = (c) => {
    setTocado(null)
    if (c !== 'inundacion') return setCapas({ ...capas, [c]: !capas[c] })
    if (!inundada) ponAnio(RIADA)
    setCapas({ ...capas, inundacion: !inundada })
  }

  return (
    <>
      {CIUDAD_IA_ENABLED && (
        <div className="cp-ciudad-modos" role="group" aria-label={t('ciudad.ia.modos')}>
          {['real', 'ia'].map((k) => (
            <button
              key={k}
              type="button"
              data-ciudad={k}
              aria-pressed={pideIa === (k === 'ia')}
              onClick={() => ponCiudad(k)}
            >
              {t(`ciudad.ia.modo.${k}`)}
            </button>
          ))}
        </div>
      )}
      {pideIa && (
        <p role="status" className="cp-ciudad-entrada" data-ciudad-ia={estado}>
          {t(`ciudad.ia.${estado === 'lista' ? 'entrada' : estado}`)}
        </p>
      )}
      <section className="cp-ciudad" aria-label={t('ciudad.escena')} data-luz={luz}>
        <div className="cp-ciudad__marco">
          <Escena
            anio={anio}
            servicio={servicio}
            luz={luz}
            capas={enEscena}
            tapada={abierto}
            alTocar={(que) => setTocado(inundada ? null : que)}
            alCambiarFase={cambiaFase}
            alMontar={montada}
          />

          <div className="cp-ciudad__arriba">
            <dl className="cp-ciudad__totales cp-ciudad__cristal">
              <div>
                <dt>
                  {t('ciudad.anio')}
                  {vista.provisional && ` · ${t('ciudad.provisional.corto')}`}
                </dt>
                <dd className="mono">{anio}</dd>
              </div>
              <div>
                <dt>{t('ciudad.habitantes')}</dt>
                <dd className="mono">{entero(vista.poblacion)}</dd>
              </div>
              <div>
                <dt>{t('ciudad.entro')}</dt>
                <dd className="mono">{eurosBreves(vista.entro)}</dd>
              </div>
              <div>
                <dt>{t('ciudad.salio')}</dt>
                <dd className="mono">{eurosBreves(vista.salio)}</dd>
              </div>
            </dl>
            <div className="cp-ciudad__accesos">
              <button
                type="button"
                className="cp-ciudad__boton cp-ciudad__cristal"
                aria-expanded={abierto}
                aria-controls="ciudad-panel"
                onClick={() => setAbierto(!abierto)}
              >
                <Icono trazo={TRAZO.presupuesto} />
                <span>{t(m ? 'ciudad.ia.panel.boton' : 'ciudad.panel.boton')}</span>
              </button>
              <a
                className="cp-ciudad__boton cp-ciudad__cristal"
                href={m ? '#reparto-ia' : '#cuentas'}
              >
                <Icono trazo={TRAZO.tabla} />
                <span>{t(m ? 'ciudad.ia.verTabla' : 'ciudad.verTabla')}</span>
              </a>
            </div>
          </div>

          {abierto && m && (
            <PanelIa
              anio={anio}
              parte={ia.parte[anio]}
              provisional={vista.provisional}
              servicios={vista.servicios}
              ejercicio={m.ejercicios.find((e) => e.anio === anio)}
              partida={anio === 2014 ? ia.partida : null}
              partidas={puntoDePartida(ia, m, anio)}
              servicio={servicio}
              alElegir={(s) => {
                setServicio(s)
                setTocado(null)
              }}
              nota={fase === 'lista' && <EnElMapa servicio={servicio} />}
              alCerrar={() => setAbierto(false)}
            />
          )}
          {abierto && !m && (
            <Panel
              vista={vista}
              tope={tope}
              servicio={servicio}
              alElegir={(s) => {
                setServicio(s)
                setTocado(null)
              }}
              nota={fase === 'lista' && <EnElMapa servicio={servicio} />}
              alCerrar={() => setAbierto(false)}
            />
          )}

          {montadaYa && (
            <div className="cp-ciudad__mandos" data-abiertos={mandos}>
              <button
                type="button"
                className="cp-ciudad__mando cp-ciudad__mando--mas"
                aria-label={t('ciudad.mandos')}
                title={t('ciudad.mandos')}
                aria-expanded={mandos}
                onClick={() => setMandos(!mandos)}
              >
                <Icono trazo={mandos ? TRAZO.cerrar : TRAZO.mandos} />
              </button>
              <div role="group" aria-label={t('ciudad.luz')}>
                {LUCES.map((l) => (
                  <Mando
                    key={l}
                    trazo={TRAZO[l]}
                    nombre={t(`ciudad.luz.${l}`)}
                    puesto={luz === l}
                    alPulsar={() => setLuz(l)}
                  />
                ))}
              </div>
              <div role="group" aria-label={t('ciudad.capas')}>
                {Object.keys(capas).map((c) => (
                  <Mando
                    key={c}
                    trazo={TRAZO[c]}
                    nombre={t(`ciudad.capas.${c}`)}
                    puesto={enEscena[c]}
                    alPulsar={() => pulsaCapa(c)}
                  />
                ))}
              </div>
              <div role="group" aria-label={t('ciudad.vista')}>
                {['acerca', 'aleja'].map((v) => (
                  <Mando
                    key={v}
                    trazo={TRAZO[v]}
                    nombre={t(`ciudad.vista.${v}`)}
                    alPulsar={() => escena.current?.enfoca(v)}
                  />
                ))}
                {['casco', 'todo'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="cp-ciudad__mando cp-ciudad__mando--texto"
                    onClick={() => escena.current?.enfoca(v)}
                  >
                    {t(`ciudad.vista.${v}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {inundada && fase === 'lista' && (
            <p data-inundacion="" role="status" className="cp-ciudad__leyenda cp-ciudad__cristal">
              {t('ciudad.inundacion.nota')}
            </p>
          )}
          {tocado && !inundada && (
            <Tarjeta
              que={tocado}
              alCerrar={() => {
                setTocado(null)
                escena.current?.sueltaEdificio()
              }}
            />
          )}

          <Linea
            anios={anios}
            anio={anio}
            provisional={vista.provisional}
            tramos={tramos}
            anda={anda}
            alAndar={setAnda}
            alCambiar={ponAnio}
          />
        </div>
        <Creditos ciudad={ciudad} />
      </section>

      {m && (
        <RepartoIa
          ia={ia}
          m={m}
          anio={anio}
          servicios={vista.servicios}
          hoy={hoy}
          avances={vistas.filter((v) => v.provisional).map((v) => v.anio)}
        />
      )}

      {vista.prestamos > 0 && (
        <p data-prestamos="" className="cp-ciudad-nota">
          {rellena(t('ciudad.prestamos'), { anio, importe: euros(vista.prestamos) })}
        </p>
      )}

      <section id="cuentas" aria-labelledby="ciudad-cuentas" tabIndex={-1}>
        <h2 id="ciudad-cuentas">{t('ciudad.tabla.titulo')}</h2>
        <p>{t('ciudad.tabla.magnitudes')}</p>
        <p>{t('ciudad.dinero')}</p>
        <p>{t('ciudad.tabla.remanente.nota')}</p>
        {tramos.slice(1).map((x) => (
          <p key={x.desde}>{vistas.find((v) => v.anio === x.desde).avisoTramo}</p>
        ))}
        <Tabla vistas={vistas} tramos={tramos} />
        <p className="cp-ciudad-nota">{t('ciudad.tabla.agrupacion')}</p>
      </section>
    </>
  )
}

/** Qué se ha encendido en el mapa al elegir un servicio. */
function EnElMapa({ servicio }) {
  const t = useT()
  const donde = DONDE[servicio]
  if (!donde) return <p>{t('ciudad.donde.ninguno')}</p>
  return (
    <>
      <p>{t(`ciudad.donde.${donde}`)}</p>
      {servicio === 'educacion' && <p>{t('ciudad.donde.colegios')}</p>}
    </>
  )
}

function Mando({ trazo, nombre, puesto, alPulsar }) {
  return (
    <button
      type="button"
      className="cp-ciudad__mando"
      aria-label={nombre}
      title={nombre}
      aria-pressed={puesto}
      onClick={alPulsar}
    >
      <Icono trazo={trazo} />
    </button>
  )
}

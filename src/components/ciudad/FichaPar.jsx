import { useEffect, useRef } from 'react'
import { anterior, depende, enEuros } from '../../ciudad/diferencia'
import { DONDE } from '../../ciudad/donde'
import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import { euros, rellena } from '../../lib/formatters'
import Icono from './Icono'
import { Paso, Provisional } from './PanelDiferencia'
import { Hecho } from './PiezasIa'

/**
 * La ficha de un par de torres, en el sitio del panel: de dónde partía el modelo, qué hizo y qué
 * gastó el Ayuntamiento, en ese orden, porque son dos comparaciones y juntas se confunden. Lo que
 * hace falta para no leerla mal va a la vista; la inercia y los límites, plegados.
 */
export default function FichaPar({
  par: p,
  ia,
  m,
  nombre,
  anio,
  todos,
  enMapa,
  provisional,
  avances,
  alElegirAnio,
  alVolver,
  alCerrar,
}) {
  const t = useT()
  const titulo = useRef(null)
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [p.id])
  // El botón de un año desaparece al pulsarlo: el foco pasa al título, y sólo entonces.
  const alTitulo = useRef(false)
  useEffect(() => {
    if (alTitulo.current) titulo.current?.focus({ preventScroll: true })
    alTitulo.current = false
  }, [todos])
  const c = todos ? null : m.ejercicios.find((e) => e.anio === anio).servicios[p.id]
  // El año en que un servicio entra, el modelo no decide: copia el importe del Ayuntamiento.
  const decide = todos || p.partida !== null
  const primero = m.ejercicios[0].anio
  const ultimo = m.ejercicios[m.ejercicios.length - 1].anio
  return (
    <aside
      id="ciudad-panel"
      data-detalle={p.id}
      aria-labelledby="ciudad-par-titulo"
      className="cp-ciudad__panel cp-ciudad__panel--par cp-ciudad__cristal"
    >
      <div className="cp-ciudad__panel-cabeza">
        <button type="button" className="cp-ciudad__volver" onClick={alVolver}>
          <Icono trazo={TRAZO.volver} />
          <span>{t('ciudad.ia.dif.volver')}</span>
        </button>
        <button type="button" onClick={alCerrar} aria-label={t('ciudad.ficha.cerrar')}>
          <Icono trazo={TRAZO.cerrar} />
        </button>
      </div>
      <div className="cp-ciudad__panel-cuerpo">
        <h2 id="ciudad-par-titulo" ref={titulo} tabIndex={-1}>
          {nombre}&nbsp;· <span className="mono">{todos ? `${primero}–${ultimo}` : anio}</span>
        </h2>
        <p>{t('ciudad.ia.dif.soloEsto')}</p>
        {decide ? (
          <ol role="list" className="cp-ciudad__pasos">
            {todos ? (
              <PasosTodos {...{ p, m, primero, ultimo }}>
                <p>{t('ciudad.ia.dif.motivos')}</p>
                <div className="cp-ciudad__periodo" role="group" aria-label={t('ciudad.anio')}>
                  {m.ejercicios
                    .filter((e) => e.servicios[p.id] && !e.servicios[p.id].entra)
                    .map((e) => (
                      <button
                        key={e.anio}
                        type="button"
                        onClick={() => {
                          alTitulo.current = true
                          alElegirAnio(e.anio)
                        }}
                      >
                        {e.anio}
                      </button>
                    ))}
                </div>
              </PasosTodos>
            ) : (
              <PasosAnio {...{ p, c, ia, m, anio }} />
            )}
          </ol>
        ) : (
          <>
            <dl className="cp-ciudad__partidas">
              <div>
                <dt>
                  <i data-de="ayto" /> {t('ciudad.ia.dif.ayto')}
                </dt>
                <dd className="mono">{euros(p.real / 100)}</dd>
              </div>
              <div>
                <dt>
                  <i data-de="modelo" /> {t('ciudad.ia.col.modelo')}
                </dt>
                <dd className="mono">{euros(p.central / 100)}</dd>
              </div>
            </dl>
            <p className="cp-ciudad__fija">
              <Paso par={p} todos={false} />
            </p>
          </>
        )}
        <Provisional {...{ provisional, avances, todos }} />
        {decide && (
          <p>
            {rellena(t('ciudad.ia.dif.horquilla'), {
              pasadas: m.pasadas,
              bajo: euros(p.bajo / 100),
              alto: euros(p.alto / 100),
            })}{' '}
            {depende(p) && t('ciudad.ia.dif.depende')}
          </p>
        )}
        {decide && <p>{t('ciudad.ia.dif.anotado')}</p>}
        <p className="cp-ciudad__fija">{t('ciudad.ia.fija')}</p>
        {enMapa && !DONDE[p.id] && <p>{t('ciudad.ia.dif.suelta')}</p>}
        {c && decide && (
          <details>
            <summary>{t('ciudad.ia.dif.detalle')}</summary>
            <dl className="cp-ciudad__partidas">
              <div>
                <dt>{t('ciudad.ia.col.inercia')}</dt>
                <dd className="mono">{euros(c.inercia / 100)}</dd>
              </div>
            </dl>
            <p>{t(c.tope ? `ciudad.ia.tope.${c.tope}` : 'ciudad.ia.dif.sinTope')}</p>
          </details>
        )}
      </div>
    </aside>
  )
}

/** Un paso: su número y su importe en el título, con el color de su torre. */
function Titulo({ n, color, children }) {
  return (
    <h3>
      {color && <i data-de={color} />} {n}. {children}
    </h3>
  )
}

function PasosAnio({ p, c, ia, m, anio }) {
  const t = useT()
  const antes = anterior(ia, m, p.id, anio)
  const paso = enEuros(p.central) - enEuros(p.partida)
  // Subir, bajar o dejar igual es frente al punto de partida. Los euros pueden ir de otra manera
  // porque cambió el total, y hay que decirlo: si no, «lo dejó igual» parece un error.
  const d = enEuros(p.central) - enEuros(antes.centimos)
  const aun =
    p.baja && d > 0
      ? 'aun.mas'
      : p.sube && d < 0
        ? 'aun.menos'
        : !p.sube && !p.baja && d
          ? `igual.${d > 0 ? 'mas' : 'menos'}`
          : null
  const cifras = { anio, antes: anio - 1, previo: euros(antes.centimos / 100) }
  return (
    <>
      <li>
        <Titulo n={1} color="partida">
          {rellena(t('ciudad.ia.paso.partida'), { importe: euros(p.partida / 100) })}
        </Titulo>
        <p>{rellena(t(`ciudad.ia.paso.antes.${antes.de}`), cifras)}</p>
      </li>
      <li>
        <Titulo n={2} color="modelo">
          {rellena(t(`ciudad.ia.paso.${p.sube ? 'subio' : p.baja ? 'bajo' : 'quedo'}`), {
            paso: euros(Math.abs(paso)),
            importe: euros(p.central / 100),
          })}
        </Titulo>
        {aun && <p>{rellena(t(`ciudad.ia.paso.${aun}`), cifras)}</p>}
        {c.frase ? (
          <p>
            {t('ciudad.ia.frase')} «{c.frase}» {t('ciudad.ia.paso.frente')}
          </p>
        ) : (
          c.motivo &&
          c.motivo !== 'sin-cambios' && (
            <p>{rellena(t('ciudad.ia.motivo'), { motivo: t(`ciudad.ia.motivo.${c.motivo}`) })}</p>
          )
        )}
        {c.motivo === 'hecho-del-ejercicio' && <p>{t(`ciudad.ia.paso.hecho.${anio}`)}</p>}
      </li>
      <li>
        <Titulo n={3} color="ayto">
          {rellena(t('ciudad.ia.paso.ayto'), { importe: euros(p.real / 100) })}
        </Titulo>
        <p>
          <Resta p={p} clave="ciudad.ia.paso.da" /> {t('ciudad.ia.paso.noDicho')}
        </p>
        {/* Esos dos años su gasto ya incluye la respuesta, y al modelo no se le había contado. */}
        {(anio === 2020 || anio === 2024) && <Hecho anio={anio} />}
      </li>
    </>
  )
}

/** Sumando los años no hay un punto de partida ni un motivo: hay uno por año. */
function PasosTodos({ p, m, primero, ultimo, children }) {
  const t = useT()
  const entra = m.ejercicios.find((e) => e.servicios[p.id]?.entra)
  return (
    <>
      <li>
        <Titulo n={1}>{t('ciudad.ia.paso.partida.todos')}</Titulo>
        <p>
          {entra
            ? rellena(t('ciudad.ia.paso.entro'), { anio: entra.anio })
            : t('ciudad.ia.dif.partida.todos')}
        </p>
      </li>
      <li>
        <Titulo n={2}>{t('ciudad.ia.paso.hizo.todos')}</Titulo>
        <p>
          <Paso par={p} todos />
        </p>
        {children}
      </li>
      <li>
        <Titulo n={3} color="ayto">
          {rellena(t('ciudad.ia.paso.ayto.todos'), {
            desde: primero,
            hasta: ultimo,
            importe: euros(p.real / 100),
          })}
        </Titulo>
        <p>
          <i data-de="modelo" /> <Resta p={p} clave="ciudad.ia.paso.suma" />
        </p>
      </li>
    </>
  )
}

/** La diferencia con el Ayuntamiento, en euros y con palabras: sin color y sin nota. */
function Resta({ p, clave }) {
  const t = useT()
  const d = enEuros(p.central) - enEuros(p.real)
  return (
    <b>
      {rellena(t(`${clave}.${d > 0 ? 'mas' : d < 0 ? 'menos' : 'igual'}`), {
        dif: euros(Math.abs(d)),
        central: euros(p.central / 100),
      })}
    </b>
  )
}

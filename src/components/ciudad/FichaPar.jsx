import { useEffect, useRef } from 'react'
import { depende } from '../../ciudad/diferencia'
import { DONDE } from '../../ciudad/donde'
import { TRAZO } from '../../ciudad/iconos'
import { useT } from '../../i18n'
import { euros, rellena } from '../../lib/formatters'
import Icono from './Icono'
import { Paso, Provisional } from './PanelDiferencia'
import { Diferencia, Hecho } from './PiezasIa'

/**
 * La ficha de un par de torres, en el sitio del panel. A la vista va lo que hace falta para no
 * leer mal la diferencia: los dos importes, entre qué dos cifras caen las pasadas, de dónde
 * partía el modelo y con qué compara su frase. La inercia y los límites, plegados.
 */
export default function FichaPar({
  par: p,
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
          <div>
            <dt>{t('ciudad.ia.col.diferencia')}</dt>
            <dd className="mono">
              <Diferencia celda={p} />
            </dd>
          </div>
        </dl>
        <p>{t('ciudad.ia.dif.soloEsto')}</p>
        {(todos || c.frase || c.motivo) && <h3>{t('ciudad.ia.dif.porque')}</h3>}
        {todos && (
          <>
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
          </>
        )}
        {c?.frase ? (
          <p>
            {t('ciudad.ia.frase')} «{c.frase}»
          </p>
        ) : (
          c?.motivo && (
            <p>{rellena(t('ciudad.ia.motivo'), { motivo: t(`ciudad.ia.motivo.${c.motivo}`) })}</p>
          )
        )}
        {c?.motivo === 'hecho-del-ejercicio' && <Hecho anio={anio} />}
        <p className="cp-ciudad__fija">
          <Paso par={p} todos={todos} />.
        </p>
        {p.partida !== null && (
          <p>
            {rellena(t(anio === 2015 ? 'ciudad.ia.partida2015' : 'ciudad.ia.partida'), {
              anio,
              antes: anio - 1,
            })}
          </p>
        )}
        {todos && <p>{t('ciudad.ia.dif.partida.todos')}</p>}
        {decide && (
          <p>
            {rellena(t('ciudad.ia.dif.horquilla'), {
              pasadas: m.pasadas,
              bajo: euros(p.bajo / 100),
              alto: euros(p.alto / 100),
            })}{' '}
            {depende(p) && `${t('ciudad.ia.dif.depende')}.`}
          </p>
        )}
        <Provisional {...{ provisional, avances, todos }} />
        <p>{t('ciudad.ia.fija')}</p>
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

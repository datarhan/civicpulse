import { BLOQUE, contraste, movido, repartido, sentido } from '../../ciudad/diferencia'
import { SERVICIO } from '../../ciudad/iconos'
import { useLocale, useT } from '../../i18n'
import { euros, eurosBreves, porcentajeLegible, rellena } from '../../lib/formatters'
import Icono from './Icono'
import MarcoPanel from './MarcoPanel'
import { Diferencia, Hecho } from './PiezasIa'
import { Titular } from './RepartoIa'

/**
 * Qué hizo distinto el modelo. Primero cuánto difieren los dos repartos; debajo, dónde pone más
 * y dónde menos que el Ayuntamiento, con lo que el modelo hizo de verdad en cada fila: subirlo o
 * bajarlo desde su punto de partida, que es otra comparación.
 */
export default function PanelDiferencia({
  ia,
  m,
  anio,
  alcance,
  alCambiarPeriodo,
  pares,
  servicios,
  provisional,
  alElegir,
  alCerrar,
}) {
  const t = useT()
  const { locale } = useLocale()
  const todos = alcance === 'todos'
  const nombre = Object.fromEntries(servicios.map((s) => [s.id, s.nombre]))
  const primero = m.ejercicios[0].anio
  const ultimo = m.ejercicios[m.ejercicios.length - 1].anio
  const ejercicio = m.ejercicios.find((e) => e.anio === anio)
  const tope = Math.max(...pares.flatMap((p) => [p.real, p.central]))
  const faltan = todos ? [] : servicios.filter((s) => !pares.some((p) => p.id === s.id))
  const de = (k) =>
    pares
      .filter((p) => sentido(p) === k)
      .sort((a, b) => Math.abs(b.central - b.real) - Math.abs(a.central - a.real))
  const cifras = {
    anio,
    desde: primero,
    hasta: ultimo,
    movido: eurosBreves(movido(m, alcance) / 100),
    repartido: eurosBreves(repartido(m, alcance) / 100),
  }

  return (
    <MarcoPanel titulo={t('ciudad.ia.panel.titulo')} alCerrar={alCerrar}>
      <div className="cp-ciudad__periodo" role="group" aria-label={t('ciudad.ia.dif.periodo')}>
        {[
          ['anio', anio],
          ['todos', `${primero}–${ultimo}`],
        ].map(([k, n]) => (
          <button
            key={k}
            type="button"
            aria-pressed={todos === (k === 'todos')}
            onClick={() => alCambiarPeriodo(k === 'todos')}
          >
            {n}
          </button>
        ))}
      </div>
      {!pares.length ? (
        <>
          <Hecho anio={anio} />
          <p>{t('ciudad.ia.dif.otroAnio')}</p>
        </>
      ) : (
        <>
          <p data-frase="" className="cp-ciudad__lema">
            {rellena(t(todos ? 'ciudad.ia.dif.frase.todos' : 'ciudad.ia.dif.frase'), cifras)}
          </p>
          <Leyenda bloque={BLOQUE[todos ? 'todos' : 'anio']} marco={!todos} />
          <p data-ojo="">
            {t('ciudad.ia.dif.ojo')} <Caso par={contraste(pares)} {...{ m, nombre, todos }} />
          </p>
          <p className="cp-ciudad__fija">{t('ciudad.ia.fija')}</p>
          {!todos && !ejercicio.valida && <p>{rellena(t('ciudad.ia.sinValida'), { anio })}</p>}
          {['mas', 'menos', 'igual'].map((k) => (
            <Lista key={k} cual={k} filas={de(k)} {...{ m, nombre, tope, todos, alElegir }} />
          ))}
          {faltan.length > 0 && (
            <p>
              {rellena(t('ciudad.ia.dif.falta'), {
                anio,
                lista: new Intl.ListFormat(locale === 'ca' ? 'ca' : 'es').format(
                  faltan.map((s) => s.nombre),
                ),
              })}
            </p>
          )}
          {todos && <p>{t('ciudad.ia.dif.resta')}</p>}
          <h3>{t('ciudad.ia.dif.leer')}</h3>
          {!todos && <Hecho anio={anio} />}
          {provisional && !todos && <p data-provisional="">{t('ciudad.provisional')}</p>}
          <p>
            {rellena(t(todos ? 'ciudad.ia.dif.que.todos' : 'ciudad.ia.dif.que'), {
              ...cifras,
              parte: porcentajeLegible(ia.parte[anio], 1),
            })}
          </p>
          <p>{t('ciudad.ia.dif.dinero')}</p>
          <p>{rellena(t('ciudad.ia.dif.una'), { pasadas: m.pasadas })}</p>
          <p>{rellena(t('ciudad.ia.dif.prueba'), { pasadas: m.pasadas })}</p>
          <Titular m={m} nombre={nombre} locale={locale} />
        </>
      )}
    </MarcoPanel>
  )
}

/** De quién es cada color, y cuánto vale un bloque. */
export function Leyenda({ bloque, marco }) {
  const t = useT()
  return (
    <p className="cp-ciudad__clave">
      <span>
        <i data-de="ayto" /> {t('ciudad.ia.dif.ayto')}
      </span>{' '}
      <span>
        <i data-de="modelo" /> {t('ciudad.ia.col.modelo')}
      </span>{' '}
      <span>{rellena(t('ciudad.ia.dif.bloque'), { importe: euros(bloque) })}</span>{' '}
      {marco && (
        <span>
          <i data-de="partida" /> {t('ciudad.ia.dif.marco')}
        </span>
      )}
    </p>
  )
}

/** El ejemplo más claro del periodo, si lo hay. Sale de los datos. */
function Caso({ par: p, m, nombre, todos }) {
  const t = useT()
  if (!p) return null
  return rellena(t(`ciudad.ia.dif.ojo.${sentido(p)}${todos ? '.todos' : ''}`), {
    servicio: nombre[p.id],
    dif: eurosBreves(Math.abs(p.central - p.real) / 100),
    partida: euros((p.partida ?? 0) / 100),
    sube: p.sube,
    baja: p.baja,
    n: aniosDe(m, p.id),
  })
}

const aniosDe = (m, id) => m.ejercicios.filter((e) => e.servicios[id]).length

/** Qué hizo el modelo con ese servicio, frente a su propio punto de partida. */
export function Paso({ par: p, m, todos }) {
  const t = useT()
  if (todos)
    return rellena(t('ciudad.ia.dif.anios'), { sube: p.sube, baja: p.baja, n: aniosDe(m, p.id) })
  if (p.partida === null) return t('ciudad.ia.dif.entra')
  const cual = p.sube ? 'subio' : p.baja ? 'bajo' : 'quedo'
  return rellena(t(`ciudad.ia.dif.${cual}`), { partida: euros(p.partida / 100) })
}

function Lista({ cual, filas, m, nombre, tope, todos, alElegir }) {
  const t = useT()
  if (!filas.length) return null
  const ancho = (v) => ({ width: `${(v / tope) * 100}%` })
  return (
    <>
      <h3>{t(`ciudad.ia.dif.${cual}`)}</h3>
      <ul data-lista={cual}>
        {filas.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              id={`ciudad-par-${p.id}`}
              className="cp-ciudad__servicio cp-ciudad__fila"
              data-servicio={p.id}
              onClick={() => alElegir(p.id)}
              style={{ '--tono': SERVICIO[p.id].tono }}
            >
              <span className="cp-ciudad__ficha">
                <Icono trazo={SERVICIO[p.id].trazo} />
              </span>
              <span className="cp-ciudad__cabeza">
                <span>{nombre[p.id]}</span>{' '}
                {cual !== 'igual' && (
                  <b className="mono">
                    <Diferencia celda={p} />
                  </b>
                )}
              </span>
              <span className="cp-ciudad__dos">
                <i data-de="ayto" style={ancho(p.real)} />
                <i data-de="modelo" style={ancho(p.central)} />
              </span>
              <span className="cp-ciudad__paso">
                <Paso par={p} m={m} todos={todos} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

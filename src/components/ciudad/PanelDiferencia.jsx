import {
  BLOQUE,
  contraste,
  depende,
  enEuros,
  movido,
  movioElModelo,
  repartido,
  sentido,
  siRepitiera,
} from '../../ciudad/diferencia'
import { SERVICIO } from '../../ciudad/iconos'
import { useLocale, useT } from '../../i18n'
import { euros, eurosBreves, porcentajeLegible, rellena } from '../../lib/formatters'
import Icono from './Icono'
import MarcoPanel from './MarcoPanel'
import { Diferencia, Hecho } from './PiezasIa'
import { Titular } from './RepartoIa'
import { useTodasALaVez } from './TodasALaVez'

/**
 * Qué hizo distinto el modelo. Primero cuánto difieren los dos repartos; debajo, dónde pone más
 * y dónde menos que el Ayuntamiento, con lo que el modelo hizo de verdad en cada fila: subirlo o
 * bajarlo desde su punto de partida, que es otra comparación. «Si hubiera repetido su reparto»
 * se mide contra lo que el Ayuntamiento gastó ESE año: no es lo que diferían al empezarlo.
 */
export default function PanelDiferencia({
  ia,
  m,
  anio,
  alcance,
  alCambiarPeriodo,
  pares,
  servicios,
  enMapa,
  provisional,
  avances,
  alElegir,
  alCerrar,
  alContar,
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
  const repetido = eurosBreves(siRepitiera(pares) / 100)
  const sePuede = enMapa && !todos && pares.length > 0
  const cuento = useTodasALaVez({
    m,
    anio,
    pares,
    nombre,
    clave: `${anio} ${sePuede}`,
    alContar,
  })

  return (
    <MarcoPanel
      titulo={t('ciudad.ia.panel.titulo')}
      alCerrar={alCerrar}
      paso={cuento.paso}
      dicho={cuento.dicho}
    >
      {cuento.paso ? (
        <h2>
          {t('ciudad.ia.todas.titulo')}&nbsp;· <span className="mono">{anio}</span>
        </h2>
      ) : (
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
      )}
      {/* Siempre en el mismo sitio: al pulsarlo no se pierde el foco. */}
      {sePuede && cuento.boton}
      {cuento.paso ? (
        cuento.cuerpo
      ) : !pares.length ? (
        <>
          <Hecho anio={anio} />
          <p>{t('ciudad.ia.dif.otroAnio')}</p>
        </>
      ) : (
        <>
          <p data-frase="" className="cp-ciudad__lema">
            {rellena(t(todos ? 'ciudad.ia.dif.frase.todos' : 'ciudad.ia.dif.frase'), cifras)}
          </p>
          {!todos && (
            <p data-movio="">
              {rellena(t('ciudad.ia.dif.movio'), {
                importe: eurosBreves(movioElModelo(pares) / 100),
              })}{' '}
              {rellena(
                t(
                  repetido === cifras.movido
                    ? 'ciudad.ia.dif.repite.tambien'
                    : 'ciudad.ia.dif.repite',
                ),
                {
                  reparto: rellena(
                    t(anio === 2015 ? 'ciudad.ia.dif.reparto2014' : 'ciudad.ia.dif.repartoSuyo'),
                    { antes: anio - 1 },
                  ),
                  importe: repetido,
                },
              )}
            </p>
          )}
          <Leyenda bloque={BLOQUE[todos ? 'todos' : 'anio']} marco={!todos} torres={enMapa} />
          <p className="cp-ciudad__fija">{t('ciudad.ia.fija')}</p>
          {!todos && !ejercicio.valida && <p>{rellena(t('ciudad.ia.sinValida'), { anio })}</p>}
          {['mas', 'menos', 'igual'].map((k) => (
            <Lista key={k} cual={k} filas={de(k)} {...{ nombre, tope, todos, alElegir }} />
          ))}
          <p>{t('ciudad.ia.dif.propio')}</p>
          <p data-ojo="">
            {t('ciudad.ia.dif.ojo')} <Caso par={contraste(pares)} {...{ nombre, todos }} />
          </p>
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
          <Provisional {...{ provisional, avances, todos }} />
          {todos && <p>{t('ciudad.ia.dif.partida.todos')}</p>}
          <p>
            {rellena(t(todos ? 'ciudad.ia.dif.que.todos' : 'ciudad.ia.dif.que'), {
              anio,
              repartido: cifras.repartido,
              parte: porcentajeLegible(ia.parte[anio], 1),
            })}
          </p>
          {enMapa && <p>{t('ciudad.ia.dif.dinero')}</p>}
          <p>{rellena(t('ciudad.ia.dif.una'), { pasadas: m.pasadas })}</p>
          <p>{rellena(t('ciudad.ia.dif.prueba'), { pasadas: m.pasadas })}</p>
          <Titular m={m} nombre={nombre} locale={locale} />
        </>
      )}
    </MarcoPanel>
  )
}

/** De un año, su aviso. Sumando, qué años de la suma son un avance. */
export function Provisional({ provisional, avances, todos }) {
  const t = useT()
  if (!(todos ? avances.length : provisional)) return null
  return (
    <p data-provisional="">
      {todos
        ? rellena(t('ciudad.ia.limites.avance'), { anios: avances.join(', ') })
        : t('ciudad.provisional')}
    </p>
  )
}

/** De quién es cada color y, con la ciudad dibujada, cuánto vale un bloque. */
export function Leyenda({ bloque, marco, torres }) {
  const t = useT()
  return (
    <p className="cp-ciudad__clave">
      <span>
        <i data-de="ayto" /> {t('ciudad.ia.dif.ayto')}
      </span>{' '}
      <span>
        <i data-de="modelo" /> {t('ciudad.ia.col.modelo')}
      </span>{' '}
      {torres && <span>{rellena(t('ciudad.ia.dif.bloque'), { importe: euros(bloque) })}</span>}{' '}
      {torres && marco && (
        <span>
          <i data-de="partida" /> {t('ciudad.ia.dif.marco')}
        </span>
      )}
    </p>
  )
}

/** El ejemplo más claro del periodo, si lo hay. Sale de los datos. */
function Caso({ par: p, nombre, todos }) {
  const t = useT()
  if (!p) return null
  const mas = sentido(p) === 'mas'
  const servicio = nombre[p.id]
  const dif = eurosBreves(Math.abs(enEuros(p.central) - enEuros(p.real)))
  if (todos)
    return rellena(t(mas ? 'ciudad.ia.dif.ojo.mas.todos' : 'ciudad.ia.dif.ojo.menos.todos'), {
      servicio,
      dif,
      sube: p.sube,
      baja: p.baja,
      n: p.anios,
    })
  return rellena(t(mas ? 'ciudad.ia.dif.ojo.mas' : 'ciudad.ia.dif.ojo.menos'), {
    servicio,
    dif,
    partida: euros((p.partida ?? 0) / 100),
  })
}

/** Qué hizo el modelo con ese servicio, frente a su propio punto de partida. */
export function Paso({ par: p, todos }) {
  const t = useT()
  if (todos) return rellena(t('ciudad.ia.dif.anios'), { sube: p.sube, baja: p.baja, n: p.anios })
  if (p.partida === null) return t('ciudad.ia.dif.entra')
  return rellena(
    t(p.sube ? 'ciudad.ia.dif.subio' : p.baja ? 'ciudad.ia.dif.bajo' : 'ciudad.ia.dif.quedo'),
    {
      partida: euros(p.partida / 100),
      central: euros(p.central / 100),
      real: euros(p.real / 100),
    },
  )
}

function Lista({ cual, filas, nombre, tope, todos, alElegir }) {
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
                <Paso par={p} todos={todos} />
                {depende(p) && ` ${t('ciudad.ia.dif.depende')}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

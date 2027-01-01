import { useMemo, useRef } from 'react'
import { hhmm } from '../../ciudad/dia'
import { TAREAS } from '../../ciudad/horarios'
import { SERVICIO } from '../../ciudad/iconos'
import { quedan, serviciosDe } from '../../ciudad/salidas-dia'
import { TONO_LINEA, TONO_TAREA } from '../../ciudad/tonos-dia'
import { useLocale, useT } from '../../i18n'
import { fmtDateLong, rellena } from '../../lib/formatters'
import { AvisoHoy } from './Hoy'
import Icono from './Icono'
import MarcoPanel from './MarcoPanel'
import { deLaPestana, dice, nombreDia, queToca } from './textos-dia'

const PESTANAS = ['transporte', 'limpieza', 'centros']

/** Lo que pasa a la hora del reloj, en tres pestañas. Cada una acaba con lo que no se ha encontrado. */
export default function PanelDia({
  datos,
  hoy = null,
  dia,
  min,
  pestana,
  entrando,
  alCambiar,
  alElegir,
  alCerrar,
}) {
  const t = useT()
  const { locale } = useLocale()
  const lengua = useRef({})
  const { horarios } = datos

  const flecha = (e) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!paso) return
    e.preventDefault()
    const p = PESTANAS[(PESTANAS.indexOf(pestana) + paso + 3) % 3]
    alCambiar(p)
    lengua.current[p].focus()
  }
  const nombre = nombreDia(dia, locale)
  return (
    <MarcoPanel
      titulo={`${nombre[0].toUpperCase()}${nombre.slice(1)}, ${hhmm(min)}`}
      alCerrar={alCerrar}
    >
      {hoy ? <AvisoHoy hoy={hoy} dia={dia} /> : <p>{t('ciudad.dia.normal')}</p>}
      <div
        role="tablist"
        aria-label={t('ciudad.dia.panel')}
        className="cp-ciudad__periodo"
        onKeyDown={flecha}
      >
        {PESTANAS.map((p) => (
          <button
            key={p}
            ref={(e) => {
              lengua.current[p] = e
            }}
            type="button"
            role="tab"
            id={`ciudad-pestana-${p}`}
            aria-selected={p === pestana}
            aria-controls="ciudad-pestana"
            tabIndex={p === pestana ? 0 : -1}
            onClick={() => alCambiar(p)}
          >
            {t(`ciudad.dia.capa.${p}`)}
          </button>
        ))}
      </div>
      {entrando.length > 0 && (
        <p className="cp-ciudad__fija" data-entrada="">
          {rellena(t('ciudad.dia.entrada'), {
            colegios: new Intl.ListFormat(locale === 'ca' ? 'ca' : 'es').format(
              entrando.map((c) => c.nombre),
            ),
          })}
        </p>
      )}
      <div role="tabpanel" id="ciudad-pestana" aria-labelledby={`ciudad-pestana-${pestana}`}>
        {pestana === 'transporte' && <Transporte datos={datos} dia={dia} min={min} />}
        {!horarios && pestana !== 'transporte' && <p>{t('ciudad.dia.falta.horarios')}</p>}
        {horarios &&
          pestana === 'limpieza' &&
          (hoy?.festivo ? (
            <p>{t('ciudad.ahora.sinLimpieza')}</p>
          ) : (
            <Limpieza datos={datos} dia={dia} />
          ))}
        {horarios && pestana === 'centros' && (
          <Centros centros={horarios.centros} dia={dia} min={min} alElegir={alElegir} />
        )}
        {horarios && <Resto datos={datos} pestana={pestana} />}
      </div>
      {horarios && (
        <p>{rellena(t('ciudad.dia.copiado'), { dia: fmtDateLong(horarios.comprobado, locale) })}</p>
      )}
    </MarcoPanel>
  )
}

function Transporte({ datos, dia, min }) {
  const t = useT()
  const { locale } = useLocale()
  const { metro, metroHasta, horarios, recorridos } = datos
  const lista = useMemo(() => serviciosDe(metro, horarios), [metro, horarios])
  const filas = lista
    .map((s) => ({ s, horas: quedan(s, dia, min).slice(0, 3) }))
    .sort((a, b) => (a.horas[0] ?? Infinity) - (b.horas[0] ?? Infinity) || 0)
  return (
    <>
      <h3>{t('ciudad.dia.salidas')}</h3>
      {metroHasta && (
        <p data-metro-caducado="">
          {rellena(t('ciudad.dia.metroCaducado'), { dia: fmtDateLong(metroHasta, locale) })}
        </p>
      )}
      {!metro && !metroHasta && <p>{t('ciudad.dia.falta.metro')}</p>}
      {!horarios && <p>{t('ciudad.dia.falta.horarios')}</p>}
      {!recorridos && <p>{t('ciudad.dia.falta.recorridos')}</p>}
      <Salidas filas={filas.filter(({ s }) => s.dibujada)} dia={dia} />
      <h3>{t('ciudad.dia.sinDibujo')}</h3>
      <Salidas filas={filas.filter(({ s }) => !s.dibujada)} dia={dia} />
      <p>{t('ciudad.dia.estimada')}</p>
      <h3>{t('ciudad.dia.raro')}</h3>
      <Notas lista={lista} />
    </>
  )
}

function Salidas({ filas, dia }) {
  const t = useT()
  return (
    <ul>
      {filas.map(({ s, horas }) => (
        <li key={s.clave} className="cp-ciudad__salida" data-salida={s.clave}>
          <i style={{ background: TONO_LINEA[s.linea] ?? '#8b95a5' }} />
          <span>
            {s.linea} → {s.a}
            <small>{rellena(t('ciudad.dia.desde'), { parada: s.desde })}</small>
          </span>
          <b className="mono">
            {horas.length
              ? horas.map((h) => <span key={h}>{hhmm(h)} </span>)
              : t(s.viajes(dia).length ? 'ciudad.dia.noHayMas' : 'ciudad.dia.noCircula')}
          </b>
        </li>
      ))}
    </ul>
  )
}

export function Notas({ lista }) {
  const t = useT()
  return (
    <ul className="cp-ciudad__sin">
      {[...new Set(lista.flatMap((s) => s.notas))].map((k) => (
        <li key={k}>{t(`ciudad.dia.nota.${k}`)}</li>
      ))}
    </ul>
  )
}

function Limpieza({ datos, dia }) {
  const t = useT()
  return (
    <>
      <h3>{t('ciudad.dia.toca')}</h3>
      {TAREAS.map((k) => {
        const { zona, areas, sinPunto, aviso } = queToca(datos.horarios, datos.recorridos, k, dia)
        return (
          <div key={k} className="cp-ciudad__tarea" data-tarea={k}>
            <p>
              <i style={{ background: TONO_TAREA[k] }} />
              {t(`ciudad.dia.tarea.${k}`)}
            </p>
            {zona ? (
              <p>{[...areas.map((a) => a.nombre), ...sinPunto].join(', ')}.</p>
            ) : (
              <p>{t('ciudad.dia.noToca')}</p>
            )}
            {sinPunto.length > 0 && (
              <p>{rellena(t('ciudad.dia.sinPunto'), { nombres: sinPunto.join(', ') })}</p>
            )}
            {aviso && (
              <p className="cp-ciudad__fija">
                {rellena(t('ciudad.dia.aviso'), { telefono: aviso })}
              </p>
            )}
          </div>
        )
      })}
      <p className="cp-ciudad__fija">{t('ciudad.dia.vispera')}</p>
      <p>{t('ciudad.dia.limpieza.nota')}</p>
    </>
  )
}

function Centros({ centros, dia, min, alElegir }) {
  const t = useT()
  return (
    <>
      <h3>{t('ciudad.dia.centros')}</h3>
      <ul>
        {centros.map((c) => {
          const { abierto, texto } = dice(c, dia, min, t)
          return (
            <li key={c.id}>
              <button
                type="button"
                id={`ciudad-centro-${c.id}`}
                className="cp-ciudad__servicio cp-ciudad__sitio"
                data-abierto={abierto}
                onClick={() => alElegir(c.id)}
                style={{ '--tono': SERVICIO[c.servicio].tono }}
              >
                <span className="cp-ciudad__ficha">
                  <Icono trazo={SERVICIO[c.servicio].trazo} />
                </span>
                <span className="cp-ciudad__nombre">{c.nombre}</span>
                <span className="cp-ciudad__falta">{texto}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Lo caducado, lo que sólo se enlaza y lo que no se ha encontrado. */
function Resto({ datos, pestana }) {
  const t = useT()
  const { locale } = useLocale()
  const { horarios, caducados } = datos
  const lineas = Object.keys(TONO_LINEA)
  const suyos = caducados.filter(
    (c) =>
      pestana !== 'limpieza' &&
      (pestana === 'transporte') === (lineas.includes(c.nombre) || /bús|metro/i.test(c.nombre)),
  )
  const enlaces = pestana === 'transporte' ? [] : deLaPestana(horarios.enlaces, pestana)
  const nada = pestana === 'transporte' ? [] : deLaPestana(horarios.noEncontrado, pestana)
  return (
    <>
      {suyos.length > 0 && (
        <>
          <h3>{t('ciudad.dia.caducados')}</h3>
          <ul className="cp-ciudad__sin" data-caducados="">
            {suyos.map((c) => (
              <li key={c.nombre}>
                {rellena(t('ciudad.dia.caducado'), {
                  nombre: c.nombre,
                  dia: fmtDateLong(c.hasta, locale),
                })}
              </li>
            ))}
          </ul>
        </>
      )}
      {enlaces.map((e) => (
        <p key={e.clave}>
          <a href={horarios.fuentes[e.fuente].url} target="_blank" rel="noreferrer">
            {t(`ciudad.dia.enlace.${e.clave}`)}
          </a>
        </p>
      ))}
      <h3>{t('ciudad.dia.sin')}</h3>
      <ul className="cp-ciudad__sin" data-sin="">
        {pestana === 'transporte' && <li>{t('ciudad.dia.sin.retrasos')}</li>}
        {nada.map((x) => (
          <li key={x.clave}>{t(`ciudad.dia.sin.${x.clave}`)}</li>
        ))}
      </ul>
    </>
  )
}

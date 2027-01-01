import { memo, useMemo, useState } from 'react'
import { hhmm } from '../../ciudad/dia'
import { TAREAS } from '../../ciudad/horarios'
import { autobusesDe, metroDesde } from '../../ciudad/salidas-dia'
import { useLocale, useT } from '../../i18n'
import { fmtDateLong, rellena } from '../../lib/formatters'
import { Notas } from './PanelDia'
import { deLaPestana, horario, nombreDia, queToca } from './textos-dia'

/**
 * Todos los horarios de un día en tabla. Es la versión para lectores de pantalla y para un
 * navegador sin 3D: lleva todo lo que dibuja la escena y lo que la escena no puede dibujar.
 */
export default memo(function TablaDia({ datos, dia, noEsHoy = false }) {
  const t = useT()
  const { locale } = useLocale()
  const { metro, metroHasta, horarios, recorridos, caducados } = datos
  const buses = useMemo(() => (horarios ? autobusesDe(horarios) : []), [horarios])
  const trenes = useMemo(
    () => (metro ? Object.keys(metro.paradas).flatMap((e) => metroDesde(metro, e)) : []),
    [metro],
  )
  const nombre = nombreDia(dia, locale)
  return (
    <section id="horarios" aria-labelledby="ciudad-horarios" tabIndex={-1}>
      <h2 id="ciudad-horarios">{rellena(t('ciudad.dia.tabla.titulo'), { dia: nombre })}</h2>
      <p>{t('ciudad.dia.tabla.intro')}</p>
      {noEsHoy && <p data-no-es-hoy="">{rellena(t('ciudad.ahora.tabla'), { dia: nombre })}</p>}
      {metroHasta && (
        <p>{rellena(t('ciudad.dia.metroCaducado'), { dia: fmtDateLong(metroHasta, locale) })}</p>
      )}
      {!metro && !metroHasta && <p>{t('ciudad.dia.falta.metro')}</p>}
      {!horarios && <p>{t('ciudad.dia.falta.horarios')}</p>}

      <h3>{t('ciudad.dia.capa.transporte')}</h3>
      {buses.map((s) => (
        <Cuadro key={s.clave} s={s} dia={dia} nombres={horarios.paradas} />
      ))}
      {horarios && <Notas lista={buses} />}
      {metro && (
        <div className="cp-ciudad-tabla" data-tabla="metro">
          <table>
            <caption>{t('ciudad.dia.tabla.metro')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('ciudad.dia.tabla.estacion')}</th>
                <th scope="col">{t('ciudad.dia.tabla.linea')}</th>
                <th scope="col">{t('ciudad.dia.tabla.horas')}</th>
              </tr>
            </thead>
            <tbody>
              {trenes.map((s) => {
                const horas = s
                  .viajes(dia)
                  .flatMap((v) => v.slice(0, -1).filter(([id]) => id === s.parada))
                  .map(([, , sale]) => sale)
                  .sort((a, b) => a - b)
                return (
                  <tr key={s.clave} data-fila={s.clave}>
                    <th scope="row">{s.desde}</th>
                    <td>
                      {s.linea} → {s.a}
                    </td>
                    <td data-texto="" className="mono">
                      {horas.length ? horas.map(hhmm).join(' ') : t('ciudad.dia.noCircula')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {horarios && (
        <>
          <h3>{t('ciudad.dia.capa.limpieza')}</h3>
          <div className="cp-ciudad-tabla" data-tabla="limpieza">
            <table>
              <caption>{t('ciudad.dia.toca')}</caption>
              <tbody>
                {TAREAS.map((k) => {
                  const { zona, areas, sinPunto, aviso } = queToca(horarios, recorridos, k, dia)
                  return (
                    <tr key={k} data-fila={k}>
                      <th scope="row">{t(`ciudad.dia.tarea.${k}`)}</th>
                      <td data-texto="">
                        {zona
                          ? `${[...areas.map((a) => a.nombre), ...sinPunto].join(', ')}.`
                          : t('ciudad.dia.noToca')}
                        {aviso && ` ${rellena(t('ciudad.dia.aviso'), { telefono: aviso })}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p>{t('ciudad.dia.vispera')}</p>
          <p>{t('ciudad.dia.limpieza.nota')}</p>

          <h3>{t('ciudad.dia.capa.centros')}</h3>
          <div className="cp-ciudad-tabla" data-tabla="centros">
            <table>
              <caption>{t('ciudad.dia.tabla.centros')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('ciudad.dia.tabla.sitio')}</th>
                  <th scope="col">{rellena(t('ciudad.dia.tabla.hoy'), { dia: nombre })}</th>
                  <th scope="col">{t('ciudad.dia.tabla.semana')}</th>
                  <th scope="col">{t('ciudad.dia.tabla.fuente')}</th>
                </tr>
              </thead>
              <tbody>
                {horarios.centros.map((c) => (
                  <FilaCentro key={c.id} c={c} dia={dia} fuentes={horarios.fuentes} />
                ))}
              </tbody>
            </table>
          </div>
          {caducados.map((c) => (
            <p key={c.nombre}>
              {rellena(t('ciudad.dia.caducado'), {
                nombre: c.nombre,
                dia: fmtDateLong(c.hasta, locale),
              })}
            </p>
          ))}

          <h3>{t('ciudad.dia.sin')}</h3>
          <ul>
            {[
              ...deLaPestana(horarios.noEncontrado, 'limpieza'),
              ...deLaPestana(horarios.noEncontrado, 'centros'),
            ].map((x) => (
              <li key={x.clave}>{t(`ciudad.dia.sin.${x.clave}`)}</li>
            ))}
          </ul>
        </>
      )}

      <h3>{t('ciudad.dia.fuentes')}</h3>
      <p>
        {t('ciudad.dia.fuentes.metro')}{' '}
        <a href="https://www.metrovalencia.es" target="_blank" rel="noreferrer">
          Metrovalencia (FGV)
        </a>
        . {t('ciudad.dia.fuentes.osm')}{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
        , ODbL.
        {recorridos &&
          ` ${rellena(t('ciudad.dia.fuentes.osm.fecha'), {
            dia: fmtDateLong(recorridos.fecha, locale),
          })}`}
      </p>
      {horarios && (
        <ul data-fuentes="">
          {horarios.fuentes.map((f) => (
            <li key={f.url}>
              <a href={f.url} target="_blank" rel="noreferrer">
                {f.nombre}
              </a>
              .{' '}
              {rellena(t(f.sinFecha ? 'ciudad.dia.comprobado.sinFecha' : 'ciudad.dia.comprobado'), {
                dia: fmtDateLong(f.comprobado, locale),
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
})

/** Una línea en un sentido: sus salidas y, si se abre, la hora en cada parada. */
function Cuadro({ s, dia, nombres }) {
  const t = useT()
  const [abierto, setAbierto] = useState(false)
  const viajes = [...s.viajes(dia)].sort((a, b) => a[0][1] - b[0][1])
  const paradas = useMemo(() => ordenDe(viajes), [viajes])
  // El que no sale de donde los demás, lo dice.
  const cabecera = laMasRepetida(viajes.map((v) => v[0][0]))
  const sale = ([[id, , a]]) =>
    id === cabecera
      ? hhmm(a)
      : rellena(t('ciudad.dia.desdeOtra'), { hora: hhmm(a), parada: nombres[id] })
  return (
    <details
      data-fila={s.clave}
      className="cp-ciudad-linea"
      onToggle={(e) => setAbierto(e.currentTarget.open)}
    >
      <summary>
        <strong>
          {s.linea} → {s.a}
        </strong>{' '}
        {viajes.length ? (
          <span className="mono">{viajes.map(sale).join(' ')}</span>
        ) : (
          t('ciudad.dia.noCircula')
        )}
      </summary>
      {abierto && viajes.length > 0 && (
        <div className="cp-ciudad-tabla">
          <table>
            <caption>{t('ciudad.dia.tabla.paradas')}</caption>
            <tbody>
              {paradas.map(([id, vez]) => (
                <tr key={`${id}${vez}`}>
                  <th scope="row">{nombres[id]}</th>
                  {viajes.map((v, i) => {
                    const p = v.filter(([q]) => q === id)
                    // Un viaje que sólo pasa una vez lo hace en la última, como en el cartel.
                    const paso = p.length > vez ? p[p.length - 1 - vez] : null
                    return (
                      <td key={i} className="mono">
                        {paso ? hhmm(paso[1]) : '—'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

const laMasRepetida = (L) => {
  const n = (x) => L.filter((y) => y === x).length
  return L.reduce((a, b) => (n(b) > n(a) ? b : a), L[0])
}

/** Las paradas en su orden, contando dos veces la que un viaje pisa dos veces: [parada, vez]. */
function ordenDe(viajes) {
  const sale = []
  for (const v of viajes) {
    let sitio = 0
    v.forEach(([id], i) => {
      const vez = v.slice(i + 1).filter(([q]) => q === id).length
      const ya = sale.findIndex(([q, n]) => q === id && n === vez)
      if (ya >= 0) sitio = ya + 1
      else sale.splice(sitio++, 0, [id, vez])
    })
  }
  return sale
}

function FilaCentro({ c, dia, fuentes }) {
  const t = useT()
  const { locale } = useLocale()
  const hoy = horario(
    c.tramos.filter(([d]) => d.includes(dia)).map(([, a, b]) => [[dia], a, b]),
    t,
    locale,
  )[0]?.[1]
  const semana = (tramos) =>
    horario(tramos, t, locale)
      .map(([d, h]) => `${d}: ${h}`)
      .join('; ')
  const f = fuentes[c.fuente]
  const conSiempre = (texto) =>
    c.siempre === 'operativa'
      ? t('ciudad.dia.operativa')
      : c.siempre
        ? rellena(t('ciudad.dia.urgencias'), { texto })
        : texto
  return (
    <tr data-fila={c.id}>
      <th scope="row">
        {c.nombre}
        {c.fuera && ` (${c.fuera})`}
      </th>
      <td data-texto="">{conSiempre(hoy ?? (c.tramos.length ? t('ciudad.dia.noAbre') : ''))}</td>
      <td data-texto="">
        {conSiempre(semana(c.tramos))}.{c.nota && ` ${t(`ciudad.dia.nota.${c.nota}`)}`}
        {c.otra && ` ${t('ciudad.dia.otra')} ${semana(c.otra.tramos)}.`}
      </td>
      <td data-texto="">
        <a href={f.url} target="_blank" rel="noreferrer">
          {f.nombre}
        </a>
      </td>
    </tr>
  )
}

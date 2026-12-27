import { Link } from 'react-router-dom'
import { movidas, puntos, titular } from '../../ciudad/ia'
import { useLocale, useT } from '../../i18n'
import { entero, euros, fmtDateLong, porcentajeLegible, rellena } from '../../lib/formatters'
import { LICENCIAS } from '../../lib/licencias'
import { Diferencia, Hecho } from './PanelIa'

const LIMITES = [
  'tercio',
  'atado',
  'reglas',
  'modelo',
  'sabe',
  'memoria',
  'programa',
  'reaccion',
  'peticion',
  'colegios',
  'anotacion',
  'gobierno',
]

/** Debajo de la escena: qué sale de las 24 pasadas, el año elegido y cómo se hizo. */
export default function RepartoIa({ ia, m, anio, servicios, hoy }) {
  const t = useT()
  const { locale } = useLocale()
  const nombre = Object.fromEntries(servicios.map((s) => [s.id, s.nombre]))
  const e = m.ejercicios.find((x) => x.anio === anio)
  const cambiadas = movidas(m, hoy)
  const x = (clave, vars) => rellena(t(`ciudad.ia.${clave}`), vars)
  const algunoFallo = m.ejercicios.some((y) => !y.valida)

  return (
    <section id="reparto-ia" aria-labelledby="ciudad-ia-titulo" tabIndex={-1}>
      <h2 id="ciudad-ia-titulo">{t('ciudad.ia.titulo')}</h2>
      <Titular m={m} nombre={nombre} locale={locale} />
      <p>
        <strong>{t('ciudad.ia.fija')}</strong>
      </p>
      {cambiadas.length > 0 && (
        <p data-movidas="">{x('movidas', { anios: cambiadas.join(', ') })}</p>
      )}

      <h3>{x('anio.titulo', { anio })}</h3>
      <Hecho anio={anio} />
      {e && (
        <>
          {!e.valida && <p>{x('sinValida', { anio })}</p>}
          <p>{x('anio.nota', { parte: porcentajeLegible(ia.parte[anio], 1), anio })}</p>
          <TablaAnio e={e} pares={ia.pares.find((p) => p.anio === anio)} servicios={servicios} />
        </>
      )}

      <h3>{t('ciudad.ia.direcciones.titulo')}</h3>
      <p>{x('direcciones.nota', { pasadas: m.pasadas, azar: entero(ia.azar.trayectorias) })}</p>
      <TablaDirecciones m={m} servicios={servicios} />

      <h3>{t('ciudad.ia.pruebas.titulo')}</h3>
      <p>{t('ciudad.ia.pruebas.nota')}</p>
      <TablaPruebas m={m} servicios={servicios} />

      <h3>{t('ciudad.ia.como.titulo')}</h3>
      <p>
        {x('como.pasadas', {
          pasadas: m.pasadas,
          decisiones: entero(m.decisiones),
          primera: entero(m.aLaPrimera),
        })}{' '}
        {m.sinPropuesta ? x('como.fallos', { n: m.sinPropuesta }) : t('ciudad.ia.como.sinFallos')}
      </p>
      <p>
        {x('como.central', { pasadas: m.pasadas })}{' '}
        {t(algunoFallo ? 'ciudad.ia.como.centralFallo' : 'ciudad.ia.como.centralLimpia')}
      </p>
      <p>
        {x('como.distancia', {
          pasadas: puntos(m.dispersion.pasadas).slice(1),
          azar: puntos(m.dispersion.azar).slice(1),
        })}
      </p>
      <p>
        {m.frases
          ? x('como.frases', {
              firma: m.frases.firma,
              dia: fmtDateLong(m.frases.firmadoEl),
              publicadas: m.frases.publicadas,
              retenidas: m.frases.retenidas,
            })
          : t('ciudad.ia.como.sinFrases')}
      </p>
      <p>
        {x('como.ficha', {
          modelo: m.modelo,
          programa: m.programa,
          desde: fmtDateLong(m.desde),
          hasta: fmtDateLong(m.hasta),
        })}{' '}
        <Link to="/metodologia#ciudad-ia">{t('ciudad.ia.como.metodo')}</Link>
      </p>

      <h3>{t('ciudad.ia.limites.titulo')}</h3>
      <ul>
        {LIMITES.map((k) => (
          <li key={k}>{t(`ciudad.ia.limites.${k}`)}</li>
        ))}
      </ul>
      <p>
        {t('ciudad.ia.descarga')}{' '}
        <a href="/data/ciudad-ia-pasadas.json" download>
          {t('ciudad.ia.descarga.pasadas')}
        </a>
        {', '}
        <a href="/data/ciudad-ia.json" download>
          {t('ciudad.ia.descarga.resumen')}
        </a>
        {'. '}
        <a href={LICENCIAS['cc-by-4.0'].url}>{LICENCIAS['cc-by-4.0'].nombre}</a>
      </p>
    </section>
  )
}

function Titular({ m, nombre, locale }) {
  const t = useT()
  const s = titular(m)
  if (s.iguales) return <p data-titular="">{t('ciudad.ia.titular.iguales')}</p>
  const y = new Intl.ListFormat(locale === 'ca' ? 'ca' : 'es', { type: 'conjunction' })
  const lista = (l) =>
    y.format(
      l.map(({ id, reservas }) =>
        reservas.length
          ? `${nombre[id]} (${reservas.map((r) => t(`ciudad.ia.reserva.${r}`)).join('; ')})`
          : nombre[id],
      ),
    )
  const frases = ['mas', 'menos']
    .filter((k) => s[k].length)
    .map((k) => rellena(t(`ciudad.ia.titular.${k}`), { lista: lista(s[k]) }))
  const probados = s.mas.length + s.menos.length + s.sinDireccion
  frases.push(
    rellena(t(`ciudad.ia.titular.${frases.length ? 'resto' : 'ninguna'}`), {
      n: frases.length ? s.sinDireccion : probados,
    }),
  )
  if (s.sinProbar) frases.push(rellena(t('ciudad.ia.titular.sinProbar'), { n: s.sinProbar }))
  return <p data-titular="">{frases.join(' ')}</p>
}

/** Una tabla ancha: la primera columna se queda y el resto se desplaza. */
function Tabla({ clave, columnas, servicios, celdas }) {
  const t = useT()
  return (
    <div
      className="cp-ciudad-tabla cp-ciudad-tabla--ia"
      role="region"
      aria-label={t(`ciudad.ia.${clave}.region`)}
      tabIndex={0}
      data-tabla={clave}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">{t('ciudad.ia.col.servicio')}</th>
            {columnas.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {servicios.map((s) => (
            <tr key={s.id} data-fila={s.id}>
              <th scope="row">{s.nombre}</th>
              {celdas(s.id).map((c, i) => (
                <td key={columnas[i]} className="mono">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TablaAnio({ e, pares, servicios }) {
  const t = useT()
  const total = Object.values(e.servicios).reduce((s, c) => s + c.real, 0)
  const parte = (v) => `${porcentajeLegible(v, total)} %`
  const cols = ['ayuntamiento', 'modelo', 'diferencia', 'inercia', 'bajo', 'alto']
  return (
    <Tabla
      clave="anio"
      servicios={servicios}
      columnas={[...cols, 'parteReal', 'parteModelo', 'pares'].map((k) => t(`ciudad.ia.col.${k}`))}
      celdas={(id) => {
        const c = e.servicios[id]
        const otros = pares
          ? `${porcentajeLegible(pares.mediana[id], 1)} %`
          : t('ciudad.ia.noConsta')
        if (!c) return [t('ciudad.sinImporte'), '—', '—', '—', '—', '—', '—', '—', otros]
        return [
          euros(c.real / 100),
          euros(c.central / 100),
          <Diferencia key="d" celda={c} />,
          euros(c.inercia / 100),
          euros(c.bajo / 100),
          euros(c.alto / 100),
          parte(c.real),
          parte(c.central),
          otros,
        ]
      }}
    />
  )
}

const banda = (b) => `${puntos(b.bajo)} / ${puntos(b.alto)}`

function TablaDirecciones({ m, servicios }) {
  const t = useT()
  const que = (v) => (
    <span data-texto="">
      {t(`ciudad.ia.causa.${v.causa === 'cumple' ? v.direccion : v.causa}`)}
    </span>
  )
  const cols = ['sale', 'mediana', 'extremos', 'signo', 'azar', 'alcance', 'topes', 'limpias']
  return (
    <Tabla
      clave="direcciones"
      servicios={servicios}
      columnas={[...cols, 'sale2020', 'mediana2020', 'azar2020', 'alcance2020'].map((k) =>
        t(`ciudad.ia.col.${k}`),
      )}
      celdas={(id) => {
        const v = m.veredictos[id]
        const h = v.hasta2020
        return [
          que(v),
          puntos(v.mediana),
          banda(v),
          `${v.mismoSigno} / ${m.pasadas}`,
          banda(v.azar),
          banda(v.alcance),
          `${m.topes[id] ?? 0} / ${m.decisiones}`,
          v.limpias.mediana === null ? '—' : `${puntos(v.limpias.mediana)} (${v.limpias.pasadas})`,
          que(h),
          puntos(h.mediana),
          banda(h.azar),
          banda(h.alcance),
        ]
      }}
    />
  )
}

function TablaPruebas({ m, servicios }) {
  const t = useT()
  const celda = (d) => `${puntos(d.mediana)} (${banda(d)})`
  return (
    <Tabla
      clave="pruebas"
      servicios={servicios}
      columnas={[
        rellena(t('ciudad.ia.pruebas.principal'), { n: m.pasadas }),
        ...m.pruebas.map((p) => rellena(t(`ciudad.ia.pruebas.${p.tanda}`), { n: p.pasadas })),
      ]}
      celdas={(id) => [celda(m.veredictos[id]), ...m.pruebas.map((p) => celda(p.desvios[id]))]}
    />
  )
}

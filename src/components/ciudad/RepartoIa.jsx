import { Link } from 'react-router-dom'
import { deCada100, movidas, puntos, titular } from '../../ciudad/ia'
import { useLocale, useT } from '../../i18n'
import { entero, euros, fmtDateLong, porcentajeLegible, rellena } from '../../lib/formatters'
import { LICENCIAS } from '../../lib/licencias'
import { Diferencia, Hecho } from './PiezasIa'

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
  'arrastre',
  'gobierno',
]

/** Debajo de la escena: qué sale de las 24 pasadas, el año elegido y cómo se hizo. */
export default function RepartoIa({ ia, m, anio, servicios, hoy, avances }) {
  const t = useT()
  const { locale } = useLocale()
  const nombre = Object.fromEntries(servicios.map((s) => [s.id, s.nombre]))
  const e = m.ejercicios.find((x) => x.anio === anio)
  const cambiadas = movidas(ia, m, hoy)
  const pares = ia.pares.find((p) => p.anio === anio)
  const algunoFallo = m.ejercicios.some((y) => !y.valida)

  return (
    <section id="reparto-ia" aria-labelledby="ciudad-ia-titulo" tabIndex={-1}>
      <h2 id="ciudad-ia-titulo">{t('ciudad.ia.titulo')}</h2>
      <Titular m={m} nombre={nombre} locale={locale} />
      <p>
        <strong>{t('ciudad.ia.fija')}</strong>
      </p>
      {cambiadas.length > 0 && (
        <p data-movidas="">{rellena(t('ciudad.ia.movidas'), { anios: cambiadas.join(', ') })}</p>
      )}

      <h3>{rellena(t('ciudad.ia.anio.titulo'), { anio })}</h3>
      <Hecho anio={anio} />
      {e && (
        <>
          {!e.valida && <p>{rellena(t('ciudad.ia.sinValida'), { anio })}</p>}
          <p>
            {rellena(t('ciudad.ia.anio.nota'), {
              parte: porcentajeLegible(ia.parte[anio], 1),
              anio,
            })}
          </p>
          {pares && <p>{rellena(t('ciudad.ia.anio.pares'), { anio, n: pares.pares })}</p>}
          <TablaAnio e={e} pares={pares} servicios={servicios} />
        </>
      )}

      <h3>{t('ciudad.ia.direcciones.titulo')}</h3>
      <p>
        {rellena(t('ciudad.ia.direcciones.nota'), {
          pasadas: m.pasadas,
          azar: entero(ia.azar.trayectorias),
        })}
      </p>
      <TablaDirecciones m={m} servicios={servicios} />

      <h3>{t('ciudad.ia.pruebas.titulo')}</h3>
      <p>{t('ciudad.ia.pruebas.nota')}</p>
      <TablaPruebas m={m} servicios={servicios} />

      <h3>{t('ciudad.ia.como.titulo')}</h3>
      <p>
        {rellena(t('ciudad.ia.como.pasadas'), {
          pasadas: m.pasadas,
          decisiones: entero(m.decisiones),
          primera: entero(m.aLaPrimera),
        })}{' '}
        {m.sinPropuesta
          ? rellena(t('ciudad.ia.como.fallos'), { n: m.sinPropuesta })
          : t('ciudad.ia.como.sinFallos')}
      </p>
      <p>
        {rellena(t('ciudad.ia.como.central'), { pasadas: m.pasadas })}{' '}
        {rellena(t(algunoFallo ? 'ciudad.ia.como.centralFallo' : 'ciudad.ia.como.centralLimpia'), {
          n: m.elegibles,
        })}
      </p>
      <p>
        {rellena(t('ciudad.ia.como.distancia'), {
          pasadas: deCada100(m.dispersion.pasadas),
          azar: deCada100(m.dispersion.azar),
        })}
      </p>
      <p>
        {m.frases
          ? rellena(t('ciudad.ia.como.frases'), {
              firma: m.frases.firma,
              dia: fmtDateLong(m.frases.firmadoEl, locale),
              publicadas: m.frases.publicadas,
              retenidas: m.frases.retenidas,
            })
          : t('ciudad.ia.como.sinFrases')}
      </p>
      <p>
        {rellena(t(m.desde === m.hasta ? 'ciudad.ia.como.fichaUnDia' : 'ciudad.ia.como.ficha'), {
          modelo: m.modelo,
          programa: m.programa,
          desde: fmtDateLong(m.desde, locale),
          hasta: fmtDateLong(m.hasta, locale),
        })}{' '}
        <Link to="/metodologia#ciudad-ia">{t('ciudad.ia.como.metodo')}</Link>
      </p>

      <h3>{t('ciudad.ia.limites.titulo')}</h3>
      <ul>
        {LIMITES.map((k) => (
          <li key={k}>{t(`ciudad.ia.limites.${k}`)}</li>
        ))}
        {avances.length > 0 && (
          <li>{rellena(t('ciudad.ia.limites.avance'), { anios: avances.join(', ') })}</li>
        )}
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

/** Qué se puede decir de las direcciones, en una frase. También lo dice el panel. */
export function Titular({ m, nombre, locale }) {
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
  const frases = []
  if (s.mas.length) frases.push(rellena(t('ciudad.ia.titular.mas'), { lista: lista(s.mas) }))
  if (s.menos.length) frases.push(rellena(t('ciudad.ia.titular.menos'), { lista: lista(s.menos) }))
  const conDireccion = s.mas.length + s.menos.length > 0
  frases.push(
    rellena(t(conDireccion ? 'ciudad.ia.titular.resto' : 'ciudad.ia.titular.ninguna'), {
      n: s.sinDireccion,
    }),
  )
  if (s.unanimes)
    frases.push(rellena(t('ciudad.ia.titular.unanimes'), { n: s.unanimes, pasadas: m.pasadas }))
  if (s.alBorde.length)
    frases.push(
      rellena(t('ciudad.ia.titular.alBorde'), {
        lista: y.format(s.alBorde.map((id) => nombre[id])),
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
          `${v.mismoSigno} / ${m.pasadas}${v.mediana ? ` ${t(`ciudad.ia.lado.${v.mediana > 0 ? 'mas' : 'menos'}`)}` : ''}`,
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
  const rotulo = {
    'con-nombre': (n) => rellena(t('ciudad.ia.pruebas.con-nombre'), { n }),
    'medio-paso': (n) => rellena(t('ciudad.ia.pruebas.medio-paso'), { n }),
    'doble-paso': (n) => rellena(t('ciudad.ia.pruebas.doble-paso'), { n }),
  }
  const celda = (d) => `${puntos(d.mediana)} (${banda(d)})`
  return (
    <Tabla
      clave="pruebas"
      servicios={servicios}
      columnas={[
        rellena(t('ciudad.ia.pruebas.principal'), { n: m.pasadas }),
        ...m.pruebas.map((p) => rotulo[p.tanda](p.pasadas)),
      ]}
      celdas={(id) => [celda(m.veredictos[id]), ...m.pruebas.map((p) => celda(p.desvios[id]))]}
    />
  )
}

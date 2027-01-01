import { useEffect, useRef, useState } from 'react'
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
  alContar,
}) {
  const t = useT()
  const { paso, cuenta, estrecho, dicho } = useCuento({ p, anio, todos, enMapa, alContar })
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
      data-cuenta={paso || undefined}
      aria-labelledby="ciudad-par-titulo"
      className="cp-ciudad__panel cp-ciudad__panel--par cp-ciudad__cristal"
    >
      {/* El letrero de la torre no se lee en voz alta: lo que dice, aquí. */}
      <p role="status" className="cp-ciudad__oculto">
        {dicho}
      </p>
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
        {enMapa && !todos && decide && (
          <button type="button" className="cp-ciudad__contar" onClick={cuenta}>
            {(!paso || paso < 3 || !estrecho) && (
              <Icono trazo={paso ? TRAZO.parar : TRAZO.reproducir} lleno />
            )}
            {t(
              !paso
                ? 'ciudad.ia.cuenta.ver'
                : paso === 3 && estrecho
                  ? 'ciudad.ia.cuenta.entera'
                  : 'ciudad.ia.cuenta.parar',
            )}
          </button>
        )}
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

/** Lo que dura cada paso: el segundo es el que más texto lleva. */
const DURA = [0, 4500, 6500, 6500]

/**
 * Los tres pasos, uno detrás de otro, en las torres y en la ficha a la vez. Devuelve por cuál va
 * (0 si no se cuenta), lo que hace el botón y si la ficha está sobre la ciudad.
 */
function useCuento({ p, anio, todos, enMapa, alContar }) {
  const t = useT()
  const [paso, setPaso] = useState(0)
  const [estrecho, setEstrecho] = useState(false)
  // Lo que se dice en la torre. Con sujeto: «bajó 220.000 €» a secas parecería del Ayuntamiento.
  const d = enEuros(p.central) - enEuros(p.partida ?? p.central)
  const letrero = [
    null,
    rellena(t('ciudad.ia.cuenta.partida'), { importe: euros((p.partida ?? 0) / 100) }),
    rellena(
      t(
        elige(
          p.sube - p.baja,
          'ciudad.ia.cuenta.subio',
          'ciudad.ia.cuenta.bajo',
          'ciudad.ia.cuenta.quedo',
        ),
      ),
      { importe: euros(Math.abs(d)) },
    ),
    rellena(t('ciudad.ia.cuenta.ayto'), { importe: euros(p.real / 100) }),
  ]
  const pide = useRef(null)
  pide.current = () => alContar(p.id, paso, letrero[paso])
  // Otra torre, otro año, otro idioma u otra escena: se deja, y la escena ya ha vuelto a poner las suyas.
  const clave = `${p.id} ${anio} ${todos} ${enMapa} ${letrero[1]}`
  const de = useRef(clave)
  useEffect(() => {
    if (de.current !== clave) setPaso(0)
    de.current = clave
  }, [clave])
  const contaba = useRef(false)
  useEffect(() => {
    if (!paso && !contaba.current) return undefined
    contaba.current = paso > 0
    pide.current()
    // Donde la ficha tapa las torres, entera la abre quien lee.
    if (!paso || (paso === 3 && estrecho)) return undefined
    const id = setTimeout(() => setPaso((paso + 1) % 4), DURA[paso])
    return () => clearTimeout(id)
  }, [paso, estrecho])
  const cuenta = (e) => {
    const ancho = e.currentTarget.closest('.cp-ciudad__marco')?.clientWidth
    setEstrecho(ancho > 0 && ancho < 820)
    setPaso(paso ? 0 : 1)
  }
  return { paso, cuenta, estrecho, dicho: letrero[paso] }
}

/** La clave según el signo. Enteras: una prueba mira que cada una se rellene donde se nombra. */
const elige = (d, mas, menos, igual) => (d > 0 ? mas : d < 0 ? menos : igual)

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
  const resta = enEuros(p.central) - enEuros(p.real)
  // Subir, bajar o dejar igual es frente al punto de partida. Los euros pueden ir de otra manera
  // porque cambió el total, y hay que decirlo: si no, «lo dejó igual» parece un error.
  const d = enEuros(p.central) - enEuros(antes.centimos)
  const igual = !p.sube && !p.baja
  const aun =
    (p.baja && d > 0) || (p.sube && d < 0) || (igual && d !== 0)
      ? rellena(
          t(
            igual
              ? elige(d, 'ciudad.ia.paso.igual.mas', 'ciudad.ia.paso.igual.menos')
              : elige(d, 'ciudad.ia.paso.aun.mas', 'ciudad.ia.paso.aun.menos'),
          ),
          { anio, antes: anio - 1, previo: euros(antes.centimos / 100) },
        )
      : null
  return (
    <>
      <li>
        <Titulo n={1} color="partida">
          {rellena(t('ciudad.ia.paso.partida'), { importe: euros(p.partida / 100) })}
        </Titulo>
        <p>
          {rellena(
            t(
              antes.de === 'modelo'
                ? 'ciudad.ia.paso.antes.modelo'
                : antes.de === '2014'
                  ? 'ciudad.ia.paso.antes.2014'
                  : 'ciudad.ia.paso.antes.entra',
            ),
            { anio, antes: anio - 1, previo: euros(antes.centimos / 100) },
          )}
        </p>
      </li>
      <li>
        <Titulo n={2} color="modelo">
          {rellena(
            t(
              elige(
                p.sube - p.baja,
                'ciudad.ia.paso.subio',
                'ciudad.ia.paso.bajo',
                'ciudad.ia.paso.quedo',
              ),
            ),
            {
              paso: euros(Math.abs(paso)),
              importe: euros(p.central / 100),
            },
          )}
        </Titulo>
        {aun && <p>{aun}</p>}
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
          <b>
            {rellena(
              t(
                elige(
                  resta,
                  'ciudad.ia.paso.da.mas',
                  'ciudad.ia.paso.da.menos',
                  'ciudad.ia.paso.da.igual',
                ),
              ),
              { dif: euros(Math.abs(resta)) },
            )}
          </b>{' '}
          <span>{t('ciudad.ia.paso.noDicho')}</span>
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
  const resta = enEuros(p.central) - enEuros(p.real)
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
          <i data-de="modelo" />{' '}
          <b>
            {rellena(
              t(
                elige(
                  resta,
                  'ciudad.ia.paso.suma.mas',
                  'ciudad.ia.paso.suma.menos',
                  'ciudad.ia.paso.suma.igual',
                ),
              ),
              { central: euros(p.central / 100), dif: euros(Math.abs(resta)) },
            )}
          </b>
        </p>
      </li>
    </>
  )
}

import { useCallback, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { avisosDe, deHoy, jornadaDe, nubesDe, solDe } from '../ciudad/ahora'
import '../ciudad/ciudad.css'
import { tramos as tramosDe, vistaDelAnio } from '../ciudad/cuentas'
import { DONDE } from '../ciudad/donde'
import { BLOQUE, enEuros, movido, pares, repartido, sentido, techos } from '../ciudad/diferencia'
import { decidiblesDe } from '../ciudad/ia'
import { TRAZO } from '../ciudad/iconos'
import { Arranque, ResumenServicio } from '../components/ciudad/Arranque'
import Escena from '../components/ciudad/Escena'
import FichaCentro from '../components/ciudad/FichaCentro'
import FichaPar from '../components/ciudad/FichaPar'
import { Creditos, Fuentes } from '../components/ciudad/Fuentes'
import { AhoraMismo } from '../components/ciudad/Hoy'
import Icono from '../components/ciudad/Icono'
import Linea from '../components/ciudad/Linea'
import Panel from '../components/ciudad/Panel'
import PanelDiferencia, { Leyenda } from '../components/ciudad/PanelDiferencia'
import PanelDia from '../components/ciudad/PanelDia'
import Reloj from '../components/ciudad/Reloj'
import RepartoIa from '../components/ciudad/RepartoIa'
import Tabla from '../components/ciudad/Tabla'
import TablaDia from '../components/ciudad/TablaDia'
import Tarjeta from '../components/ciudad/Tarjeta'
import { CIUDAD_IA_ENABLED } from '../flags'
import { useAhora } from '../hooks/useAhora'
import { useCiudad } from '../hooks/useCiudad'
import { useCiudadIa } from '../hooks/useCiudadIa'
import { useDiaCiudad, useReloj } from '../hooks/useDiaCiudad'
import { useEjecucionProgramas } from '../hooks/useEjecucionProgramas'
import { useLiveWeather } from '../hooks/useLiveWeather'
import { useT } from '../i18n'
import { hhmm } from '../ciudad/dia'
import { gentio } from '../ciudad/escena/entrada'
import { luzDe } from '../ciudad/escena/viajes'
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
 * de ese dinero, y sobre el plano se levantan dos torres por servicio: la del Ayuntamiento y
 * la del modelo. El plano, los totales y la tabla siguen siendo los reales.
 *
 * Con `?ciudad=dia` la escena va por horas, con los horarios publicados: sin dinero, sin años y
 * sin modelo. Es el mismo día en las dos ciudades y no se retira con `frozenUntil`, que hoy no se usa.
 *
 * No nombra a nadie ni enlaza a quién llevaba cada servicio.
 */

const LUCES = ['ahora', 'dia', 'tarde', 'noche']
/** La inundación del 29 de octubre: la capa sólo existe en ese año. */
const RIADA = 2024
/** El nombre que cabe en un letrero: hasta la primera coma o la primera «y». */
const corto = (nombre) =>
  nombre
    .split(/,| y /)[0]
    .replace(/^Servicios (.)/, (_, c) => c.toUpperCase())
    .replace(/^Sociedad de la /, '')
    .replace(/^./, (c) => c.toUpperCase())
const casa = (consulta) => typeof window !== 'undefined' && !!window.matchMedia?.(consulta).matches

/** A qué horas entran o salen los colegios ese día, para señalarlas en el reloj. */
function horasDeEntrada(horarios, dia) {
  const de = (c) => (c.entradas ?? []).filter(([dias]) => dias.includes(dia))
  return [...new Set((horarios?.centros ?? []).flatMap(de).flatMap(([, a, b]) => [a, b]))]
}

export default function Ciudad() {
  const t = useT()
  const { loading, data: cuentas } = useEjecucionProgramas()
  const ciudad = useCiudad().data
  const hay = cuentas?.ejercicios?.length > 0
  const enDia = useSearchParams()[0].get('ciudad') === 'dia'

  return (
    <div className="cp-page cp-ciudad-pagina">
      <p className="mono cp-ciudad-antetitulo">{t('ciudad.antetitulo')}</p>
      <h1>{t('ciudad.titulo')}</h1>
      <p className="cp-ciudad-entrada">{t('ciudad.entrada')}</p>
      <details className="cp-ciudad-detalle">
        <summary>{t('ciudad.entrada.que')}</summary>
        <p>{t('ciudad.entrada.detalle')}</p>
      </details>

      {!hay && loading && <p role="status">{t('common.loading')}</p>}
      {!hay && !loading && <p role="alert">{t('ciudad.sinCuentas')}</p>}
      {hay && <Cuentas cuentas={cuentas} ciudad={ciudad} />}

      <section aria-labelledby="ciudad-limites">
        <h2 id="ciudad-limites">{t('ciudad.limites.titulo')}</h2>
        <ul>
          {['gasto', 'edificios', 'propiedad', 'ilustracion', 'monumentos'].map((k) => (
            <li key={k}>{t(`ciudad.limites.${k}`)}</li>
          ))}
          {enDia &&
            ['normal', 'estimado', 'zonas', 'copiado', 'escuela'].map((k) => (
              <li key={k}>{t(`ciudad.dia.limites.${k}`)}</li>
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
  const avances = vistas.filter((v) => v.provisional).map((v) => v.anio)
  // La misma escala para todos los años: una barra más larga es una parte mayor.
  const tope = useMemo(
    () => Math.max(...vistas.flatMap((v) => v.servicios.map((s) => s.parte ?? 0))),
    [vistas],
  )

  const pedido = Number(params.get('anio'))
  const anio = anios.includes(pedido) ? pedido : anios[anios.length - 1]
  const vista = vistas.find((v) => v.anio === anio)
  const pideIa = CIUDAD_IA_ENABLED && params.get('ciudad') === 'ia'
  const pideDia = params.get('ciudad') === 'dia'
  const { estado, ia } = useCiudadIa(pideIa)
  const m = ia?.modelos[0] // sólo se ha lanzado uno
  const hoy = useMemo(() => (m ? decidiblesDe(cuentas) : null), [m, cuentas])
  const [todos, setTodos] = useState(false)
  const alcance = useMemo(() => (todos ? 'todos' : { anio }), [anio, todos])
  const comparados = useMemo(() => (m ? pares(ia, m, alcance) : []), [ia, m, alcance])
  const altas = useMemo(() => (m ? techos(m) : null), [m])
  const torres = useMemo(() => {
    if (!m) return null
    const nombre = Object.fromEntries(vista.servicios.map((s) => [s.id, corto(s.nombre)]))
    return comparados.map((p) => {
      // La resta de los importes como se escriben: si no, el letrero y la ficha difieren en un euro.
      const d = enEuros(p.central) - enEuros(p.real)
      const dif = `${d > 0 ? '+' : '−'}${eurosBreves(Math.abs(d))}`
      return {
        ...p,
        techo: altas[p.id],
        nombre: nombre[p.id],
        dif: sentido(p) === 'igual' ? '=' : dif,
      }
    })
  }, [m, altas, comparados, vista])
  const ponCiudad = (cual) => {
    setEmpezado(true)
    setServicio(null)
    setTocado(null)
    setCentro(null)
    setAnda(false)
    setParams(
      (p) => {
        if (cual === 'real') p.delete('ciudad')
        else p.set('ciudad', cual)
        if (cual !== 'dia') for (const k of ['dia', 'hora']) p.delete(k)
        return p
      },
      { replace: true, preventScrollReset: true },
    )
  }
  const [tocado, setTocado] = useState(null)
  const ponAnio = useCallback(
    (a) => {
      setEmpezado(true)
      setTocado(null)
      setTodos(false)
      // La ficha se cierra donde no hay torre: si volviera sola, le quitaría el foco al año.
      setServicio((s) => (m && !m.ejercicios.find((e) => e.anio === a)?.servicios[s] ? null : s))
      if (a !== RIADA) setCapas((c) => (c.inundacion ? { ...c, inundacion: false } : c))
      setParams(
        (p) => {
          p.set('anio', String(a))
          return p
        },
        { replace: true, preventScrollReset: true },
      )
    },
    [m, setParams],
  )

  const [anda, setAnda] = useState(false)
  const [empezado, setEmpezado] = useState(false)
  const [servicio, setServicio] = useState(null)
  const [abierto, setAbierto] = useState(() => !casa('(max-width: 1080px)'))
  const [fase, setFase] = useState('espera')
  // Quitar el relieve vuelve a montar la ciudad: los mandos siguen, y el foco con ellos.
  const [montadaYa, setMontadaYa] = useState(false)
  const cambiaFase = useCallback((f) => {
    setFase(f)
    if (f !== 'cargando') setMontadaYa(f === 'lista')
  }, [])
  const [mandos, setMandos] = useState(false) // sólo cuenta donde no caben a la vista
  const ya = useAhora()
  const jornada = useMemo(() => jornadaDe(ya.fecha), [ya.fecha])
  const sol = useMemo(() => solDe(ya.fecha), [ya.fecha])
  const { data: tiempo } = useLiveWeather()
  const [luz, setLuz] = useState('ahora')
  const luzYa = Math.round(luzDe(ya.min, sol) * 50) / 50
  const [capas, setCapas] = useState(() => ({
    relieve: true,
    inundacion: false,
    vida: !casa('(max-width: 900px), (pointer: coarse), (prefers-reduced-motion: reduce)'),
  }))
  const par = m && servicio ? comparados.find((p) => p.id === servicio) : null
  const eligePar = (id) => {
    setTocado(null)
    escena.current?.sueltaEdificio()
    setServicio(id)
  }
  /** Lo que pulsó el lector desaparece: el foco pasa a lo que se ha abierto. */
  const yEnfoca = (hace, donde) => {
    flushSync(hace)
    document.querySelector(donde)?.focus({ preventScroll: true })
  }
  const ideas = [
    [
      'cole',
      () =>
        yEnfoca(() => {
          reloj.alColegio()
          ponCiudad('dia')
        }, '[data-ciudad="dia"]'),
    ],
    [
      'educacion',
      () => {
        yEnfoca(
          () => eligeServicio('educacion'),
          abierto ? '[data-servicio="educacion"]' : '[data-servicio-resumen] button',
        )
        if (abierto)
          document
            .querySelector('[data-servicio="educacion"]')
            ?.scrollIntoView?.({ block: 'nearest' })
      },
    ],
    ...(CIUDAD_IA_ENABLED
      ? [['ia', () => yEnfoca(() => ponCiudad('ia'), '[data-ciudad="ia"]')]]
      : []),
  ]
  const eligeServicio = (s) => {
    setEmpezado(true)
    setServicio(s)
    setTocado(null)
  }
  /** De la ficha a la lista, con el foco en la fila de la que venía. */
  const vuelve = () => {
    const id = servicio
    flushSync(() => {
      setServicio(null)
      setAbierto(true)
    })
    document.getElementById(`ciudad-par-${id}`)?.focus()
  }
  const escena = useRef(null)
  const montada = useCallback((x) => {
    escena.current = x
  }, [])
  const inundada = capas.inundacion && anio === RIADA && !pideDia

  // ── un día con los horarios ──
  const normal = useDiaCiudad(pideDia)
  const [centro, setCentro] = useState(null)
  const [pestana, setPestana] = useState('transporte')
  const [verDia, setVerDia] = useState({ transporte: true, limpieza: true, centros: true })
  const alParar = useCallback(
    (dia, min) =>
      setParams(
        (p) => {
          if (dia === null) {
            p.delete('dia')
            p.delete('hora')
          } else {
            p.set('dia', String(dia))
            p.set('hora', hhmm(min))
          }
          return p
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  )
  const reloj = useReloj({
    puesto: pideDia,
    params,
    conEscena: fase === 'lista',
    quieto: useMemo(() => casa('(prefers-reduced-motion: reduce)'), []),
    alParar,
    exacto: () => escena.current?.reloj(),
  })
  // Con el reloj en hora, los horarios de hoy; si no, los de una semana normal.
  const deUnDia = useMemo(() => {
    if (!normal?.escena || !reloj.hoy) return normal
    const hoy = deHoy(normal.metro, normal.horarios, reloj.hoy)
    if (hoy.metro === normal.metro && hoy.horarios === normal.horarios) return normal
    return { ...normal, ...hoy, escena: { ...normal.escena, ...hoy } }
  }, [normal, reloj.hoy])
  const avisoDeHoy = useMemo(
    () =>
      reloj.hoy && normal
        ? {
            festivo: jornadaDe(reloj.hoy).festivo,
            avisos: avisosDe(normal.metro, normal.horarios, reloj.hoy),
          }
        : null,
    [normal, reloj.hoy],
  )
  const elCentro = (centro && deUnDia?.horarios?.centros.find((c) => c.id === centro)) || null
  const entrando = pideDia
    ? (deUnDia.horarios?.centros ?? []).filter((c) => gentio(c.entradas, reloj.dia, reloj.min) > 0)
    : []
  const avisa =
    entrando.length > 0 && verDia.centros && fase === 'lista' && (!abierto || !!elCentro)
  const entradas = useMemo(() => horasDeEntrada(deUnDia?.horarios, reloj.dia), [deUnDia, reloj.dia])
  const diaEnEscena = pideDia
    ? {
        ...reloj,
        datos: deUnDia.escena,
        capas: verDia,
        centro: elCentro?.id,
        sol: reloj.hoy ? sol : null,
      }
    : null
  const alPanelDelDia = () => {
    flushSync(() => {
      setPestana('centros')
      setCentro(null)
      setAbierto(true)
    })
    document.getElementById(`ciudad-centro-${centro}`)?.focus()
  }
  // Con el agua puesta no se dibujan coches ni gente, y no se abre ninguna ficha.
  const modo = m ? 'ia' : pideDia ? 'dia' : 'real'
  const enEscena = useMemo(
    () => ({ relieve: capas.relieve, inundacion: inundada, vida: capas.vida && !inundada }),
    [capas, inundada],
  )
  const resumido = modo === 'real' && !!servicio && !abierto && !tocado && !inundada && !mandos
  const sueltaTarjeta = () => {
    setTocado(null)
    escena.current?.sueltaEdificio()
  }
  const pulsaCapa = (c) => {
    setEmpezado(true)
    setTocado(null)
    if (c !== 'inundacion') return setCapas({ ...capas, [c]: !capas[c] })
    if (!inundada) ponAnio(RIADA)
    setCapas({ ...capas, inundacion: !inundada })
  }

  return (
    <>
      <div className="cp-ciudad-modos" role="group" aria-label={t('ciudad.ia.modos')}>
        {['real', 'dia', ...(CIUDAD_IA_ENABLED ? ['ia'] : [])].map((k) => (
          <button
            key={k}
            type="button"
            data-ciudad={k}
            aria-pressed={k === (pideIa ? 'ia' : pideDia ? 'dia' : 'real')}
            onClick={() => ponCiudad(k)}
          >
            {t(`ciudad.ia.modo.${k}`)}
          </button>
        ))}
        <AhoraMismo ahora={ya} jornada={jornada} tiempo={tiempo} />
      </div>
      {pideDia && <p className="cp-ciudad-entrada">{t('ciudad.dia.intro')}</p>}
      {pideIa && (
        <p role="status" className="cp-ciudad-entrada" data-ciudad-ia={estado}>
          {t(`ciudad.ia.${estado === 'lista' ? 'entrada' : estado}`)}
        </p>
      )}
      <section
        className="cp-ciudad"
        aria-label={t(pideDia ? 'ciudad.dia.escena' : 'ciudad.escena')}
        data-luz={luz === 'ahora' ? ['dia', 'tarde', 'noche'][Math.round(luzYa)] : luz}
      >
        <div className="cp-ciudad__marco" data-modo={pideDia ? 'dia' : undefined}>
          <Escena
            anio={anio}
            servicio={m || pideDia ? null : servicio}
            pares={torres}
            bloque={BLOQUE[todos ? 'todos' : 'anio']}
            par={par?.id ?? null}
            luz={luz === 'ahora' ? luzYa : luz}
            nubes={(pideDia ? reloj.hoy : luz === 'ahora') ? nubesDe(tiempo?.weatherCode) : 0}
            capas={enEscena}
            tapada={abierto || !!par || !!elCentro}
            aviso={avisa}
            resumen={resumido}
            dia={diaEnEscena}
            alTocar={(que) => {
              // En un teléfono la tarjeta y los mandos ocupan el mismo sitio.
              setMandos(false)
              setEmpezado(true)
              if (que?.tipo === 'par') eligePar(que.id)
              else if (que?.tipo === 'sitio') setCentro(que.id)
              else setTocado(inundada ? null : que)
            }}
            alCambiarFase={cambiaFase}
            alMontar={montada}
          />

          <div className="cp-ciudad__arriba">
            {!pideDia && (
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
            )}
            <div className="cp-ciudad__accesos">
              <button
                type="button"
                className="cp-ciudad__boton cp-ciudad__cristal"
                aria-expanded={abierto || !!par || !!elCentro}
                aria-controls="ciudad-panel"
                onClick={() => {
                  setAbierto(!(abierto || par || elCentro))
                  setCentro(null)
                  if (m) setServicio(null)
                }}
              >
                <Icono trazo={pideDia ? TRAZO.dia : TRAZO.presupuesto} />
                <span>{t(BOTON[modo].panel)}</span>
              </button>
              <a className="cp-ciudad__boton cp-ciudad__cristal" href={BOTON[modo].ancla}>
                <Icono trazo={TRAZO.tabla} />
                <span>{t(BOTON[modo].tabla)}</span>
              </a>
            </div>
          </div>

          {par && (
            <FichaPar
              par={par}
              ia={ia}
              m={m}
              nombre={vista.servicios.find((s) => s.id === par.id).nombre}
              anio={anio}
              todos={todos}
              enMapa={fase === 'lista'}
              provisional={vista.provisional}
              avances={avances}
              alElegirAnio={ponAnio}
              alContar={(id, paso, dicho) => {
                // Los años en marcha lo cortarían al cambiar.
                if (paso === 1) setAnda(false)
                escena.current?.cuentaPar(id, paso, dicho)
              }}
              alVolver={vuelve}
              alCerrar={() => {
                setServicio(null)
                setAbierto(false)
              }}
            />
          )}
          {abierto && m && !par && (
            <PanelDiferencia
              ia={ia}
              m={m}
              anio={anio}
              alcance={alcance}
              alCambiarPeriodo={setTodos}
              pares={comparados}
              enMapa={fase === 'lista'}
              provisional={vista.provisional}
              avances={avances}
              servicios={vista.servicios}
              alElegir={eligePar}
              alCerrar={() => setAbierto(false)}
              alContar={(momento, que) => {
                // Los años en marcha lo cortarían al cambiar.
                if (momento === 1) setAnda(false)
                escena.current?.cuentaTodas(momento, que)
              }}
            />
          )}
          {comparados.length > 0 && !abierto && !par && !inundada && !tocado && (
            <div data-resumen="" className="cp-ciudad__resumen cp-ciudad__cristal">
              <p>
                {rellena(t(todos ? 'ciudad.ia.dif.frase.todos' : 'ciudad.ia.dif.frase'), {
                  anio,
                  desde: m.ejercicios[0].anio,
                  hasta: m.ejercicios[m.ejercicios.length - 1].anio,
                  movido: eurosBreves(movido(m, alcance) / 100),
                  repartido: eurosBreves(repartido(m, alcance) / 100),
                })}
              </p>
              <p>{t('ciudad.ia.fija')}</p>
              <Leyenda
                bloque={BLOQUE[todos ? 'todos' : 'anio']}
                marco={!todos}
                torres={fase === 'lista'}
              />
            </div>
          )}
          {pideDia && elCentro && (
            <FichaCentro
              centro={elCentro}
              fuentes={deUnDia.horarios.fuentes}
              dia={reloj.dia}
              min={reloj.min}
              alVolver={alPanelDelDia}
              alCerrar={() => {
                setCentro(null)
                setAbierto(false)
              }}
            />
          )}
          {pideDia && abierto && !elCentro && (
            <PanelDia
              datos={deUnDia}
              hoy={avisoDeHoy}
              dia={reloj.dia}
              min={reloj.min}
              pestana={pestana}
              entrando={entrando}
              alCambiar={setPestana}
              alElegir={setCentro}
              alCerrar={() => setAbierto(false)}
            />
          )}
          {/* Sobre el dibujo no puede faltar: con el panel cerrado también hay figuras. */}
          {avisa && (
            <div className="cp-ciudad__cristal cp-ciudad__entrada" data-ilustracion="">
              <p>{t('ciudad.dia.entrada.corta')}</p>
              {entrando.map((c) => (
                <button key={c.id} type="button" onClick={() => escena.current?.vuelaASitio(c.id)}>
                  {rellena(t('ciudad.dia.entrada.ver'), { colegio: c.nombre })}
                </button>
              ))}
            </div>
          )}
          {abierto && !m && !pideDia && (
            <Panel
              vista={vista}
              tope={tope}
              servicio={servicio}
              alElegir={eligeServicio}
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
                onClick={() => {
                  sueltaTarjeta()
                  setMandos(!mandos)
                }}
              >
                <Icono trazo={mandos ? TRAZO.cerrar : TRAZO.mandos} />
              </button>
              {/* En un día, la luz es la de la hora. */}
              {!pideDia && (
                <div role="group" data-grupo="luz" aria-label={t('ciudad.luz')}>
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
              )}
              <div role="group" aria-label={t('ciudad.capas')}>
                {Object.keys(capas)
                  .filter((c) => !pideDia || c !== 'inundacion')
                  .map((c) => (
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
                {pideDia && (
                  <button
                    type="button"
                    className="cp-ciudad__mando cp-ciudad__mando--texto"
                    onClick={() => escena.current?.vuelaAUrbanizaciones()}
                  >
                    {t('ciudad.vista.urbanizaciones')}
                  </button>
                )}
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
          {tocado && !inundada && <Tarjeta que={tocado} alCerrar={sueltaTarjeta} />}
          {!pideIa && !pideDia && montadaYa && !empezado && !inundada && !mandos && !anda && (
            <Arranque
              ideas={ideas}
              alCerrar={() => yEnfoca(() => setEmpezado(true), '[data-escena]')}
            />
          )}
          {resumido && (
            <ResumenServicio
              servicio={vista.servicios.find((s) => s.id === servicio)}
              vista={vista}
              enMapa={fase === 'lista'}
              alDetalle={() => yEnfoca(() => setAbierto(true), `[data-servicio="${servicio}"]`)}
              alCerrar={() =>
                yEnfoca(
                  () => setServicio(null),
                  fase === 'lista' ? '[data-escena]' : '[aria-controls="ciudad-panel"]',
                )
              }
            />
          )}

          {pideDia ? (
            <Reloj reloj={reloj} capas={verDia} entradas={entradas} alVer={setVerDia} />
          ) : (
            <Linea
              anios={anios}
              anio={anio}
              provisional={vista.provisional}
              desde={m ? m.ejercicios[0].anio : anios[0]}
              tramos={tramos}
              anda={anda}
              alAndar={setAnda}
              alCambiar={ponAnio}
            />
          )}
        </div>
        <Creditos ciudad={ciudad} dia={pideDia} />
      </section>

      {m && (
        <RepartoIa
          ia={ia}
          m={m}
          anio={anio}
          servicios={vista.servicios}
          hoy={hoy}
          avances={avances}
        />
      )}

      {pideDia &&
        (deUnDia.cargando ? (
          <p role="status">{t('common.loading')}</p>
        ) : (
          <TablaDia datos={normal} dia={reloj.dia} noEsHoy={!!avisoDeHoy?.avisos.length} />
        ))}

      {!pideDia && vista.prestamos > 0 && (
        <p data-prestamos="" className="cp-ciudad-nota">
          {rellena(t('ciudad.prestamos'), { anio, importe: euros(vista.prestamos) })}
        </p>
      )}

      {!pideDia && (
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
      )}
    </>
  )
}

/** Los dos botones de arriba, en cada ciudad. */
const BOTON = {
  real: { panel: 'ciudad.panel.boton', tabla: 'ciudad.verTabla', ancla: '#cuentas' },
  dia: { panel: 'ciudad.dia.panel', tabla: 'ciudad.dia.verTabla', ancla: '#horarios' },
  ia: { panel: 'ciudad.ia.panel.boton', tabla: 'ciudad.ia.verTabla', ancla: '#reparto-ia' },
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

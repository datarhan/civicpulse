import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { rellena } from '../../lib/formatters'

// Con la ruta entera: así un cambio en uno de ellos lleva a esta página.
const FICHEROS = {
  edificios: '/data/ciudad/edificios.bin',
  calles: '/data/ciudad/calles.bin',
  suelo: '/data/ciudad/suelo.bin',
  relieve: '/data/ciudad/relieve.bin',
  inundacion: '/data/ciudad/inundacion.bin',
}
const HITOS = '/data/ciudad/hitos.bin'
/** Lo que ocupa el panel, a medias: la ciudad se centra en lo que queda libre. */
const MARGEN = 176
/** En un teléfono el panel del día está abajo, encima del reloj. */
const BAJO = 100
/** Y el resumen del servicio encendido, encima de los años. */
const RESUMEN = 70

/**
 * El hueco de la ciudad en 3D: pide la gráfica, baja la escena y le pasa el año, el
 * servicio o las torres de los dos repartos, la luz y las capas. Si algo falla lo dice, y el resto de la página sigue.
 *
 * Primero se pide la gráfica sin bajar nada. Dibujar la ciudad por software bloquea
 * la página varios segundos, así que entonces sólo se dibuja si el lector lo pide.
 */
export default function Escena({
  anio,
  servicio,
  pares,
  bloque,
  par,
  luz,
  nubes = 0,
  capas,
  tapada,
  aviso = false,
  resumen = false,
  dia = null,
  alCambiarFase,
  alMontar,
  alTocar,
}) {
  const t = useT()
  const hueco = useRef(null)
  const [fase, setFase] = useState('espera')
  const [intento, setIntento] = useState({ n: 0, forzado: false })
  const [ciudad, setCiudad] = useState(null)
  const [dibujados, setDibujados] = useState(null)
  const vista = useRef(null)
  // Lo último pedido, para una ciudad que tarda segundos en montarse.
  const pedido = useRef(null)
  pedido.current = { anio, servicio, luz, capas, alTocar, dia }
  const plano = !capas.relieve
  const [roce, setRoce] = useState(0)
  useEffect(() => {
    if (!roce) return undefined
    const id = setTimeout(() => setRoce(0), 2600)
    return () => clearTimeout(id)
  }, [roce])

  useEffect(() => alCambiarFase(fase), [alCambiarFase, fase])

  useEffect(() => {
    const caja = hueco.current
    let fuera = false
    let api = null
    const contexto = pideGrafica(intento.forzado)
    if (!contexto) {
      setFase(intento.forzado ? 'fallo' : 'sinTarjeta')
      return undefined
    }
    setFase('cargando')
    const suelta = () => contexto.getExtension('WEBGL_lose_context')?.loseContext()

    // Un respiro: el texto se pinta antes de empezar a bajar y a calcular.
    const espera = setTimeout(async () => {
      try {
        const [{ montaCiudad }, ficheros] = await Promise.all([
          import('../../ciudad/escena/indice'),
          baja(),
        ])
        if (fuera) return
        const { alTocar: _, dia: __, ...p } = pedido.current
        api = await montaCiudad(caja, ficheros, {
          ...p,
          contexto,
          plano,
          movil: esMovil(contexto, caja),
          software: intento.forzado,
          quieto: matchMedia('(prefers-reduced-motion: reduce)').matches,
          vista: vista.current,
          alTocar: (que) => pedido.current.alTocar(que),
          alReloj: (min, d) => pedido.current.dia?.alReloj(min, d),
          alRozar: () => setRoce((n) => n + 1),
          alPerderse: () => {
            if (fuera) return
            setCiudad(null)
            setFase('perdida')
          },
        })
        if (fuera) return api.destruye()
        setCiudad(api)
        setFase('lista')
      } catch (e) {
        if (fuera) return
        console.warn('[ciudad] no se pudo dibujar:', e)
        suelta()
        setFase((f) => (f === 'perdida' ? f : 'fallo'))
      }
    }, 60)

    return () => {
      fuera = true
      clearTimeout(espera)
      setCiudad(null)
      // Aún se está montando: sin gráfica, el montaje se deja en el siguiente respiro.
      if (!api) return suelta()
      vista.current = api.guardaVista()
      api.destruye()
    }
  }, [intento, plano])

  useEffect(() => alMontar(ciudad), [alMontar, ciudad])
  useEffect(() => {
    if (!ciudad) return
    ciudad.ponAnio(anio)
    setDibujados(ciudad.estado().edificiosDibujados)
  }, [ciudad, anio])
  useEffect(() => ciudad?.ponServicio(servicio), [ciudad, servicio])
  // Antes que las torres: se encuadran en lo que queda libre.
  const enDia = !!dia
  useEffect(() => {
    if (!ciudad) return
    const ancha = hueco.current.clientWidth >= 820
    const abajo = tapada && enDia ? BAJO : resumen ? RESUMEN : 0
    ciudad.ponMargen(tapada && ancha ? MARGEN : 0, ancha ? 0 : abajo)
  }, [ciudad, tapada, enDia, aviso, resumen])
  // Un modo se deja antes de entrar en el otro: cada uno guarda la vista de la que venía.
  const [ficheros, orden, verDia, centro] = [dia?.datos, dia?.orden, dia?.capas, dia?.centro]
  useEffect(() => {
    if (ciudad && !ficheros) ciudad.ponDia(null)
  }, [ciudad, ficheros])
  useEffect(() => {
    ciudad?.ponPares(pares, bloque)
  }, [ciudad, pares, bloque])
  // El reloj lo lleva la escena: sólo se le dice la hora cuando la cambia el lector.
  useEffect(() => {
    const x = pedido.current.dia
    if (!ciudad || !x?.datos) return
    ciudad.ponDia(x.datos, x.dia, x.min)
    ciudad.ponReloj(x.min, x.anda ? x.ritmo : 0, x.sol)
  }, [ciudad, ficheros, orden])
  // `pares` vacío es un año sin torres. Al soltar una torre se vuelve a ver el conjunto; al quitarlas todas, ya vuelve la escena.
  const antes = useRef(null)
  const conPares = !!pares
  useEffect(() => {
    if (!ciudad) return
    ciudad.eligePar(par)
    if (par) ciudad.vuelaAPar(par)
    else if (antes.current && conPares) ciudad.vuelaAPares()
    antes.current = par
  }, [ciudad, par, conPares])
  useEffect(() => ciudad?.ponLuz(luz), [ciudad, luz])
  useEffect(() => ciudad?.ponNubes(nubes), [ciudad, nubes])
  useEffect(() => ciudad?.ponCapas(capas), [ciudad, capas])

  useEffect(() => {
    if (ciudad && verDia) ciudad.ponCapasDia(verDia)
  }, [ciudad, verDia])
  useEffect(() => {
    if (ciudad && centro) ciudad.vuelaASitio(centro)
  }, [ciudad, centro])

  const otraVez = (forzado) => setIntento((i) => ({ n: i.n + 1, forzado }))
  return (
    <>
      <div
        ref={hueco}
        data-escena=""
        data-fase={fase}
        data-edificios-dibujados={fase === 'lista' ? dibujados : undefined}
        data-monumentos={fase === 'lista' ? ciudad?.estado().monumentos : undefined}
        className="cp-ciudad__escena"
        {...(fase === 'lista' && {
          role: 'application',
          tabIndex: 0,
          'aria-label': t('ciudad.escena.teclas'),
        })}
      />
      {roce > 0 && (
        <p aria-hidden="true" data-roce="" className="cp-ciudad__roce cp-ciudad__cristal">
          {t('ciudad.escena.dedo')}
        </p>
      )}
      <div role="status" className="cp-ciudad__aviso" data-aviso={fase}>
        {fase === 'cargando' && <p>{t('ciudad.escena.cargando')}</p>}
        {fase === 'lista' && (
          <p className="cp-ciudad__oculto">{rellena(t('ciudad.escena.lista'), { anio })}</p>
        )}
        {fase === 'sinTarjeta' && (
          <>
            <p>{t(dia ? 'ciudad.escena.sinTarjeta.dia' : 'ciudad.escena.sinTarjeta')}</p>
            <button type="button" onClick={() => otraVez(true)}>
              {t('ciudad.escena.forzar')}
            </button>
          </>
        )}
        {(fase === 'perdida' || fase === 'fallo') && (
          <>
            <p>{t(`ciudad.escena.${fase}${dia && fase === 'fallo' ? '.dia' : ''}`)}</p>
            <button type="button" onClick={() => otraVez(intento.forzado)}>
              {t('ciudad.escena.repetir')}
            </button>
          </>
        )}
      </div>
    </>
  )
}

/** Sin `forzado`, el navegador dice que no si tendría que dibujar por software. */
function pideGrafica(forzado) {
  const lienzo = document.createElement('canvas')
  lienzo.setAttribute('aria-hidden', 'true')
  return lienzo.getContext('webgl2', {
    alpha: true,
    depth: true,
    stencil: false,
    antialias: pantallaChica(),
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !forzado,
  })
}

const pantallaChica = () => matchMedia('(max-width: 820px), (pointer: coarse)').matches
/** Una tableta no aguanta los lienzos grandes, por ancha que sea. */
const esMovil = (gl, caja) =>
  pantallaChica() || caja.clientWidth < 820 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192

async function baja() {
  const [{ descodifica }, { descodificaHitos }] = await Promise.all([
    import('../../ciudad/formato'),
    import('../../ciudad/hitos'),
  ])
  const pide = async (ruta) => {
    const r = await fetch(ruta)
    if (!r.ok) throw new Error(`${ruta}: ${r.status}`)
    return r
  }
  const [lugares, hitos, ...datos] = await Promise.all([
    pide('/data/ciudad/lugares.json').then((r) => r.json()),
    // Sin los monumentos hay ciudad: quedan los edificios del Catastro que sustituyen.
    pide(HITOS)
      .then((r) => r.arrayBuffer())
      .then(descodificaHitos)
      .catch((e) => {
        console.warn('[ciudad] sin monumentos:', e)
        return null
      }),
    // Si falta uno, el servidor contesta 200 con la página: `descodifica` lo rechaza.
    ...Object.entries(FICHEROS).map(async ([tipo, ruta]) => [
      tipo,
      descodifica(tipo, await (await pide(ruta)).arrayBuffer()),
    ]),
  ])
  return { lugares, hitos, ...Object.fromEntries(datos) }
}

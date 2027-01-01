import { enEuros, movido, movioElModelo, repartido, sentido } from '../../ciudad/diferencia'
import { TRAZO } from '../../ciudad/iconos'
import { useLocale, useT } from '../../i18n'
import { euros, eurosBreves, porcentajeLegible, rellena } from '../../lib/formatters'
import Icono from './Icono'
import { useCuento } from './useCuento'

/** Lo que dura cada momento. El dinero tarda 3,6 s en juntarse y 2,8 en repartirse: `cintas.js`. */
const DURA = [0, 5000, 7500, 7500, 0]
/** Lo que quitó y lo que dio son el mismo paso: qué hizo ese año. */
const PASO = [0, 1, 2, 2, 3]

const porImporte = (de) => (a, b) => Math.abs(de(b)) - Math.abs(de(a))
const frenteAPartida = (p) => enEuros(p.central) - enEuros(p.partida ?? p.central)
const frenteAlAyto = (p) => enEuros(p.central) - enEuros(p.real)

/**
 * Los tres pasos de un año, con todos los servicios a la vez: de dónde partía el modelo, qué
 * quitó y qué dio, y qué gastó el Ayuntamiento. Lo que quitó en total es lo que dio en total; a
 * quién fue lo de cada uno no lo dicen los datos, y aquí tampoco se dice.
 *
 * @returns {{ paso: number, dicho: string, boton: object, cuerpo: object }}
 */
export function useTodasALaVez({ m, anio, pares, nombre, clave, alContar }) {
  const t = useT()
  const { locale } = useLocale()
  const quito = pares.filter((p) => p.baja).sort(porImporte(frenteAPartida))
  const dio = pares.filter((p) => p.sube).sort(porImporte(frenteAPartida))
  const entran = pares.filter((p) => p.partida === null)
  const cambio = movioElModelo(pares)
  const importe = eurosBreves(cambio / 100)
  const parte = porcentajeLegible(cambio, repartido(m, { anio }))

  // Lo que dicen los letreros. Con sujeto: «bajó 220.000 €» a secas parecería del Ayuntamiento.
  const monton = rellena(t('ciudad.ia.todas.monton'), { importe })
  const letreros = [
    null,
    { textos: [] },
    {
      monton,
      textos: quito.map((p) => [
        p.id,
        rellena(t('ciudad.ia.todas.quito'), { importe: euros(Math.abs(frenteAPartida(p))) }),
      ]),
    },
    {
      monton,
      textos: dio.map((p) => [
        p.id,
        rellena(t('ciudad.ia.todas.dio'), { importe: euros(Math.abs(frenteAPartida(p))) }),
      ]),
    },
    {
      textos: pares
        .filter((p) => sentido(p) !== 'igual')
        .sort(porImporte(frenteAlAyto))
        .map((p) => [
          p.id,
          rellena(t(frenteAlAyto(p) > 0 ? 'ciudad.ia.todas.masQue' : 'ciudad.ia.todas.menosQue'), {
            importe: eurosBreves(Math.abs(frenteAlAyto(p))),
          }),
        ]),
    },
  ]
  const { paso: momento, cuenta } = useCuento({
    clave: `${clave} ${locale}`,
    dura: DURA,
    alContar: (k) => alContar(k, letreros[k]),
    sueltaAlIrse: true,
    seQueda: true,
  })

  const titulos = [
    t('ciudad.ia.todas.partida'),
    rellena(t('ciudad.ia.todas.hizo'), { importe }),
    t('ciudad.ia.todas.ayto'),
  ]
  const de =
    anio === 2015
      ? t('ciudad.ia.todas.de2014')
      : rellena(t('ciudad.ia.todas.deAntes'), { anio, antes: anio - 1 })
  const entra =
    entran.length > 0 &&
    rellena(t('ciudad.ia.todas.entra'), { lista: entran.map((p) => nombre[p.id]).join(', ') })
  const da = momento === 3
  const suyos = da ? dio : quito
  const cuantos = rellena(t(da ? 'ciudad.ia.todas.dioA' : 'ciudad.ia.todas.quitoA'), {
    n: suyos.length,
  })
  // Todos no dan tiempo a leerse: el mayor y el resto, que se resta para que sume lo del título.
  const resto = suyos.length - 1
  const mayor = suyos.length
    ? `${nombre[suyos[0].id]} (${euros(Math.abs(frenteAPartida(suyos[0])))})`
    : ''
  const quienes =
    resto > 0
      ? rellena(t('ciudad.ia.todas.yMas'), {
          mayor,
          n: resto,
          importe: euros(enEuros(cambio) - Math.abs(frenteAPartida(suyos[0]))),
        })
      : mayor
  const escala = (
    <>
      {parte === '<1'
        ? t('ciudad.ia.todas.parte.menos')
        : rellena(t('ciudad.ia.todas.parte'), { parte })}{' '}
      <span data-cintas="">{t('ciudad.ia.todas.cintas')}</span>
    </>
  )
  const difieren = rellena(t('ciudad.ia.todas.difieren'), {
    importe: eurosBreves(movido(m, { anio }) / 100),
  })
  // El letrero de la torre no se lee en voz alta: lo que dice, aquí.
  const dicho = [
    '',
    [titulos[0], de, entra].filter(Boolean).join('. '),
    `${titulos[1]}. ${cuantos}: ${quienes}.`,
    `${cuantos}: ${quienes}.`,
    `${titulos[2]}. ${difieren} ${t('ciudad.ia.fija')}`,
  ][momento]

  return {
    paso: PASO[momento],
    dicho,
    boton: (
      <button type="button" className="cp-ciudad__contar" onClick={cuenta}>
        {momento < 4 && <Icono trazo={momento ? TRAZO.parar : TRAZO.reproducir} lleno />}
        {!momento
          ? rellena(t('ciudad.ia.todas.ver'), { anio })
          : t(momento === 4 ? 'ciudad.ia.todas.lista' : 'ciudad.ia.cuenta.parar')}
      </button>
    ),
    cuerpo: (
      <>
        <ol role="list" className="cp-ciudad__pasos">
          <li>
            <h3>
              <i data-de="partida" /> 1. {titulos[0]}
            </h3>
            <p>
              {de}. {entra && `${entra}.`}
            </p>
          </li>
          <li>
            <h3>
              <i data-de="modelo" /> 2. {titulos[1]}
            </h3>
            <p>
              <b>{cuantos}</b>: {quienes}.
            </p>
            <p>{escala}</p>
          </li>
          <li>
            <h3>
              <i data-de="ayto" /> 3. {titulos[2]}
            </h3>
            <p>
              <b>{difieren}</b> {t('ciudad.ia.todas.ahora')}
            </p>
          </li>
        </ol>
        <p className="cp-ciudad__fija">{t('ciudad.ia.fija')}</p>
      </>
    ),
  }
}

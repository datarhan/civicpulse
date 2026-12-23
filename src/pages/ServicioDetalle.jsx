import { Link, useParams } from 'react-router-dom'
import { Card } from '../components/Primitives'
import { FichaTecnica } from '../components/FichaTecnica'
import { EcuacionCoste } from '../components/eficiencia/EcuacionCoste'
import { estiloFicha } from '../components/eficiencia/ficha.css.js'
import { TicksPares } from '../components/eficiencia/TicksPares'
import { TablaPares } from '../components/eficiencia/TablaPares'
import { DeclaracionEntregas } from '../components/eficiencia/DeclaracionEntregas'
import { SerieServicio, enTerminosReales } from '../components/eficiencia/SerieServicio'
import { Lectura } from '../components/eficiencia/Lectura'
import { Resultado } from '../components/eficiencia/Resultado'
import { DeclaradosMal } from '../components/eficiencia/DeclaradosMal'
import { Concesion } from '../components/eficiencia/Concesion'
import {
  CompetenciaDelegada,
  fotoDeCompetencia,
} from '../components/eficiencia/CompetenciaDelegada'
import { GESTION, MOTIVO } from '../components/eficiencia/vocabulario'
import { leerIndicador, lecturaVisible, chipDeclaracion } from '../scraper/indicador-lectura'
import {
  SALVEDAD_DENOMINADOR_CONGELADO,
  paresDeclaracionCongelada,
} from '../scraper/indicador-lectura'
import { queDeclaran } from '../scraper/resultados'
import { idDeParametro } from '../scraper/ruta-de-servicio'
import { useIndicadores } from '../hooks/useIndicadores'
import { useCompetencias, indexarCompetencias, useNombresVisibles } from '../hooks/useCompetencias'
import { useOfficials } from '../hooks/useOfficials'
import { useT } from '../i18n'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { euros } from '../lib/formatters'

/**
 * /eficiencia/:id — la ficha de un servicio.
 *
 * El libro contesta «¿cómo van los quince?»; esto contesta «¿y éste?». Antes
 * eran la misma pantalla y por eso ninguna de las dos preguntas se contestaba
 * bien: quince andamios de nueve partes en columna no dejan comparar, y una
 * tarjeta dentro de esa columna no tiene sitio para enseñar la división.
 *
 * DOS COLUMNAS, no nueve bloques en una de 820px. La ficha eran unos 2.500 px
 * de scroll —ecuación, lectura, ticks, cuantiles, década, rejilla de entregas,
 * congelados, resultado, tabla de pares, salvedades y fuente— en los que la
 * comparación y la declaración no compartían pantalla nunca, aunque el
 * argumento necesite las dos a la vez. Ahora la columna ancha lleva la CIFRA y
 * lo que la sitúa; la estrecha, lo que la CALIFICA: qué se declaró, de dónde
 * sale, qué salvedades arrastra y quién responde del área.
 *
 * TRES PASTILLAS ERAN TRES CLASES DE HECHO. La cabecera ponía en la misma fila
 * un aviso sobre la declaración, un dato de gobernanza (gestión directa) y una
 * etiqueta de taxonomía (el escalón), dibujados idénticos: es el defecto de la
 * rejilla de cuatro unidades del libro a escala de ficha. Ahora el aviso es una
 * tarjeta ámbar en la columna de al lado —porque es un aviso—, y la gobernanza
 * y el escalón bajan a una línea de meta bajo el título, que es lo que son.
 *
 * El nombre del titular de la competencia va al FINAL de la columna estrecha,
 * después de la frase que dice qué mide y qué no. El docblock de
 * `CompetenciaDelegada` lleva desde agosto explicando por qué: un nombre propio
 * pegado a «81.964,66 €/efectivo» construye «mira lo que cuesta lo suyo» antes
 * de que el lector llegue a la frase que lo desarma. Desde que el libro dejó de
 * tener columna de nombres, ESTA es la única superficie donde los quince
 * servicios los publican — y es la buena, porque aquí la salvedad del escalón
 * cabe en la misma tarjeta.
 */

const estiloCita = {
  margin: '9px 0 0',
  fontSize: 'var(--fs-micro)',
  color: 'var(--ink50)',
  lineHeight: 1.6,
  overflowWrap: 'anywhere',
}

/** «2014–2019, 2022 y 2023»: los años seguidos, como tramo. */
function aniosEnTexto(anios) {
  const orden = [...anios].sort((a, b) => a - b)
  const tramos = []
  for (const a of orden) {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && a === ultimo[1] + 1) ultimo[1] = a
    else tramos.push([a, a])
  }
  const partes = tramos.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`))
  return partes.length <= 1
    ? partes.join('')
    : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/**
 * Un documento del ministerio y dónde están en él las dos mitades del cociente.
 *
 * `celdas={false}` pinta sólo el documento y su enlace: es lo que queda a la
 * vista en «Fuente y réplica», uno por documento distinto. La hoja, la fila y
 * la columna van plegadas en la `FichaTecnica` de la misma tarjeta, con
 * `documento={false}`: el documento y su enlace ya están a la vista encima.
 */
function CitaCelda({ cita, titulo, celdas = true, documento = true }) {
  return (
    <p style={estiloCita}>
      <span style={{ color: 'var(--ink70)' }}>{titulo}</span>
      {documento && cita.documento ? ` · ${cita.documento}` : ''}
      {celdas && cita.coste && (
        <>
          <br />
          Coste: <span className="mono">{cita.coste}</span>
        </>
      )}
      {celdas && cita.unidad && (
        <>
          <br />
          Unidad: <span className="mono">{cita.unidad}</span>
        </>
      )}
      {documento && (
        <>
          <br />
          <a
            href={cita.url}
            target="_blank"
            rel="noreferrer noopener"
            style={{ color: 'var(--civic)' }}
          >
            Ministerio de Hacienda ↗
          </a>
        </>
      )}
    </p>
  )
}

// Los rótulos de sección son <h2>: la ficha no tenía ninguno, y ni un lector
// de pantalla ni quien hojea podía saltar a «Fuente y réplica» (auditoría de
// las dos lecturas, §7). Se ven igual que antes: el `margin: 0` quita el del
// navegador.
const rotulo = {
  margin: 0,
  fontSize: 'var(--fs-micro)',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '.07em',
  color: 'var(--ink50)',
}

/**
 * De dónde sale lo que la ficha publica y por dónde se contesta.
 *
 * `resultados` sólo se pasa cuando no hay coste unitario: con él, la tarjeta es la
 * de la cifra que titula, y cada resultado dice su fuente en su propio bloque. Sin
 * él tampoco se dibuja «La década», y el rótulo de las celdas no habla de su serie.
 */
function FuenteYReplica({ cita, otrasProcedencias = [], resultados = [] }) {
  return (
    <div className="cp-card" data-tarjeta="">
      <h2 className="mono" style={rotulo}>
        Fuente y réplica
      </h2>
      {/* Imprimía «celda CE2:a1621:Econ14» —la dirección interna de la
          cifra, con la forma del volcado de 2021— y enlazaba ese
          volcado bajo una cifra de 2024 que sale del informe por
          comunidad: quien seguía el enlace encontraba otra cifra. Ahora
          dice el documento y la hoja, fila y columna de cada mitad. */}
      {/* A la vista, cada documento distinto y su enlace: el de la
          cifra que titula y los de los demás años de la serie (el
          volcado nacional de 2021 es otro fichero, y «La década»
          dibuja ese año). Una cita no se pliega. Plegadas, la hoja,
          la fila y la columna: sirven para volver a comprobar la
          cifra, no para leerla. */}
      {cita && <CitaCelda cita={cita} titulo={`Coste efectivo ${cita.entrega}`} celdas={false} />}
      {otrasProcedencias
        .filter((g) => g.url !== cita?.url)
        .map((g) => (
          <CitaCelda
            key={g.entregas.join('-')}
            cita={g}
            titulo={aniosEnTexto(g.entregas.filter((a) => a !== cita?.entrega))}
            celdas={false}
          />
        ))}
      {(cita?.coste || cita?.unidad || otrasProcedencias.length > 0) && (
        <FichaTecnica
          rotulo={
            resultados.length
              ? 'Hoja, fila y columna'
              : 'Hoja, fila y columna de la cifra y de su serie'
          }
          style={{ marginTop: 9, fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}
        >
          {cita && (cita.coste || cita.unidad) && (
            <CitaCelda cita={cita} titulo={`Coste efectivo ${cita.entrega}`} documento={false} />
          )}
          {otrasProcedencias.map((g) => {
            const otras = g.entregas.filter((a) => a !== cita?.entrega)
            const mismaQueLaCita =
              cita && g.url === cita.url && g.coste === cita.coste && g.unidad === cita.unidad
            return mismaQueLaCita ? (
              <p key={g.entregas.join('-')} style={estiloCita}>
                {aniosEnTexto(otras)}: el mismo documento y las mismas celdas, en la entrega de cada
                año.
              </p>
            ) : (
              <CitaCelda
                key={g.entregas.join('-')}
                cita={g}
                titulo={aniosEnTexto(otras)}
                documento={false}
              />
            )
          })}
        </FichaTecnica>
      )}
      {resultados.map((r) => (
        <p key={r.id} style={estiloCita}>
          <span style={{ color: 'var(--ink70)' }}>{r.etiqueta}</span> · {r.fuente.atribucion}
          <br />
          <a
            href={r.fuente.url}
            target="_blank"
            rel="noreferrer noopener"
            style={{ color: 'var(--civic)' }}
          >
            {r.fuente.nombre} ↗
          </a>
        </p>
      ))}
      <p
        style={{
          margin: '10px 0 0',
          paddingTop: 10,
          borderTop: '1px solid var(--border2)',
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          lineHeight: 1.6,
        }}
      >
        Derecho de réplica abierto para el ayuntamiento:{' '}
        <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
          cómo responder
        </a>
        .
      </p>
    </div>
  )
}

export default function ServicioDetalle() {
  // El parámetro es el id o el alias legible («policia-local»); de aquí abajo
  // todo se cruza por id (`scraper/ruta-de-servicio`).
  const { id: parametro = '' } = useParams()
  const id = idDeParametro(parametro)
  const t = useT()
  const { loading, error, data } = useIndicadores()
  const { data: competencias } = useCompetencias()
  const { data: padron } = useOfficials()
  const nombresOn = useNombresVisibles()

  const i = (data?.indicadores ?? []).find((x) => x.id === id)
  useDocumentTitle(i?.etiqueta)

  const formatea = (v) => {
    if (typeof v !== 'number') return '—'
    const dec = v >= 1000 ? 0 : 2
    return `${v.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${i.unidad}`
  }

  if (loading) {
    return (
      <div className="cp-page" style={{ padding: 24, maxWidth: 820, margin: '0 auto' }}>
        <p style={{ color: 'var(--ink70)' }}>Cargando…</p>
      </div>
    )
  }

  if (error || !i) {
    return (
      <div
        className="cp-page"
        data-no-resuelta
        style={{ padding: 24, maxWidth: 820, margin: '0 auto' }}
      >
        <Link
          to="/eficiencia"
          className="mono"
          style={{ fontSize: 'var(--fs-micro)', color: 'var(--civic)' }}
        >
          ← El libro de servicios
        </Link>
        <Card style={{ marginTop: 16 }}>
          <p style={{ margin: 0, color: 'var(--ink70)' }}>
            No hay ninguna ficha con ese identificador en la entrega publicada.
          </p>
        </Card>
      </div>
    )
  }

  const cita = i.citas?.[0]
  const entrega = cita?.entrega ?? data?.anioBase
  const gestion = GESTION[i.modoGestion] ?? GESTION['sin-clasificar']
  const chip = chipDeclaracion(i)
  const lecturaEntera = leerIndicador(i)
  const lectura = lecturaVisible(lecturaEntera, { banda: Boolean(i.pares), cifra: true })
  const salvedades = [...(lecturaEntera.avisos ?? []), ...(i.caveats ?? [])]
  const motivo = i.numerador.motivo ?? i.denominador.motivo
  const otrasProcedencias = (i.procedencia ?? []).filter(
    (g) => !(g.entregas.length === 1 && g.entregas[0] === cita?.entrega),
  )
  const competencia = nombresOn ? indexarCompetencias(competencias).get(i.id) : null
  /**
   * El retrato del titular, resuelto aquí y no dentro de la tarjeta.
   *
   * La ruta sale de `officials.json` por el slug `oficial` que la asignación YA
   * trae firmado. Esa es la diferencia que hace que el cruce sea seguro: lo
   * congelado es la clave, así que un raspado nocturno puede cambiar los bytes
   * del retrato pero no a QUIÉN se retrata junto a una cifra publicada. Deducir
   * el nombre de ese fichero sí sería el defecto que `competencias.json` existe
   * para evitar; deducir la imagen de una persona ya nombrada, no.
   *
   * `fotoRetirada` manda sobre todo lo demás. Es la promesa de /aviso-legal —se
   * va la foto, se queda el registro— y vive en el fichero curado porque
   * `scrape:officials` corre cada noche: borrar el JPG lo restauraría de
   * madrugada.
   *
   * `?? null` y no `?? ''`: sin entrada en el padrón la tarjeta pinta
   * iniciales, que es lo mismo que hace ante una retirada. `check:competencias`
   * es quien distingue esos dos casos y avisa, porque un hueco silencioso en la
   * página no puede.
   */
  const foto = fotoDeCompetencia(competencia, padron?.officials)
  // TODOS los resultados de la tarjeta, no el primero: la biblioteca tiene dos
  // (prestatarios y visitas) y el segundo no se veía en ninguna parte.
  const resultados = (data?.resultados?.items ?? []).filter((r) => r.servicioRelacionado === i.id)
  // Todo o nada: si a una entrega declarada le falta su índice, la serie
  // entera vuelve a euros corrientes y el rótulo lo dice. Mezclar las dos
  // haría que la distancia entre la línea y la mediana dejara de significar.
  const serie = enTerminosReales((i.serie ?? []).filter((p) => p.estado === 'declarado'))

  /* Sin coste unitario no hay columna de al lado. Pero si el servicio trae un
     resultado, la página publica una cifra —y quizá una lista de sitios por su
     nombre—, y eso lleva su fuente y por dónde contestar.

     Quién responde del área NO se pinta aquí. Su nombre va siempre con la salvedad
     del escalón, «es un precio y no un rendimiento», y sin precio no la hay: el
     nombre quedaría solo junto a lo declarado en mal estado. */
  const sinCocienteTexto = (
    <>
      <p
        style={{
          margin: '16px 0 0',
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink70)',
          lineHeight: 1.6,
        }}
      >
        <strong>Sin cociente posible.</strong> {MOTIVO[motivo] ?? MOTIVO.ausente}
      </p>
      <p
        className="mono"
        style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink50)', marginTop: 8 }}
      >
        {/* Esta frase afirmaba «la casilla viene vacía» en una ficha cuya
                cabecera dice ENTREGA 2024, y en 2024 el ministerio declara
                1.898.034,08 € para el agua: `valor === null` no significaba que
                la fuente callara. Desde el 2026-09-02 sí lo significa, porque
                un coste declarado bajo concesión ya se divide y esta rama no lo
                alcanza — pero sólo mientras el motor no vuelva a inventarse un
                cuarto motivo para no dividir. */}
        {i.numerador.valor !== null
          ? `Coste declarado: ${euros(i.numerador.valor)}`
          : 'El ayuntamiento no declara coste para este servicio: la casilla viene vacía o a cero.'}
      </p>
      {/* Sin el `que`: para una ficha bloqueada, `MOTIVO` dice lo mismo y
              más —incluye por qué compararla diría que aquí es gratis—, así que
              dejar las dos frases era decirlo dos veces. Lo que se queda es el
              `como`, que es la parte que MOTIVO no cubre: esto es un hecho
              sobre la declaración, no un hueco de esta página. */}
      <Lectura lectura={{ ...lectura, que: null }} />
      <Concesion concesion={i.concesion} />
    </>
  )
  const sinCociente = resultados.length ? (
    <div className="cp-ficha-cols">
      <div>{sinCocienteTexto}</div>
      <div className="cp-ficha-rail">
        <FuenteYReplica cita={cita} resultados={resultados} />
      </div>
    </div>
  ) : (
    sinCocienteTexto
  )

  return (
    <div className="cp-page" style={{ padding: 24, maxWidth: 1180, margin: '0 auto' }}>
      <style>{estiloFicha}</style>
      <Link
        to="/eficiencia"
        className="mono"
        style={{ fontSize: 'var(--fs-micro)', color: 'var(--civic)' }}
      >
        ← El libro de servicios
      </Link>

      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          textTransform: 'uppercase',
          letterSpacing: '.08em',
          color: 'var(--ink50)',
          marginTop: 12,
        }}
      >
        Coste efectivo · entrega {entrega} · programa {i.servicio}
      </div>
      <h1
        style={{
          fontSize: 'var(--fs-page)',
          fontWeight: 700,
          letterSpacing: '-.02em',
          margin: '2px 0 0',
          lineHeight: 1.15,
        }}
      >
        {i.etiqueta}
      </h1>
      {/* Gobernanza y taxonomía, en una línea de meta. NO son pastillas: una
          pastilla dice «esto es un estado», y ni el modo de gestión ni el
          escalón lo son. El aviso sobre la declaración —que sí lo es— vive en
          su tarjeta ámbar, en la columna de al lado. */}
      <div
        className="mono"
        style={{ fontSize: 'var(--fs-meta)', color: 'var(--ink50)', marginTop: 8 }}
      >
        {gestion.label} · escalón: {t(`eficiencia.tier.${i.tier}`)}
        {i.pares ? ` · comparable (n=${i.pares.n})` : ' · sin grupo comparable'}
      </div>

      {i.valor === null ? (
        sinCociente
      ) : (
        <div className="cp-ficha-cols">
          <div>
            <EcuacionCoste indicador={i} formatea={formatea} entrega={entrega} />
            <Lectura lectura={lectura} comoPrimero />
            <TicksPares indicador={i} formatea={formatea} />
            <TablaPares pares={i.pares} formatea={formatea} />

            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border2)' }}>
              <h2 className="mono" style={rotulo}>
                La década ·{' '}
                {serie.reales
                  ? `euros constantes de ${entrega}`
                  : 'euros corrientes: falta el índice de algún año'}
              </h2>
              <SerieServicio puntos={serie.puntos} formatea={formatea} unidad={i.unidad} />
            </div>
          </div>

          <div className="cp-ficha-rail">
            {/* El aviso sobre la declaración, que era una pastilla más en una
                fila de tres. Aquí es lo que es: una advertencia, con su motivo
                y con el contexto de cuántos comparables hacen lo mismo. */}
            {/* UN SOLO HUECO para los avisos sobre la declaración, y siempre el
                mismo. La revisión anotó que la silueta de la ficha cambiaba de
                servicio a servicio sin que nada lo anunciara: `avisoDeclaracion`
                y el chip del divisor congelado aparecían y desaparecían en
                sitios distintos. Son la misma clase de hecho —algo que la
                DECLARACIÓN tiene de raro— así que comparten tarjeta, rótulo y
                ámbar, y lo que varía es cuántos párrafos trae dentro.

                `avisoDeclaracion` además se había perdido entero al reescribir
                esta página: lo trae el transporte urbano y es la frase que
                explica su casilla de viajeros a cero. Una ficha menos hablada
                sin que nadie lo pidiera. */}
            {(chip || i.avisoDeclaracion) && (
              <div
                className="cp-card"
                data-tarjeta=""
                style={{ borderLeft: '3px solid var(--warn)' }}
              >
                <h2 className="mono" style={{ ...rotulo, color: 'var(--warn-ink)' }}>
                  Sobre la declaración
                </h2>
                {i.avisoDeclaracion && (
                  <p
                    style={{
                      margin: '9px 0 0',
                      fontSize: 'var(--fs-aux)',
                      color: 'var(--ink70)',
                      lineHeight: 1.6,
                    }}
                  >
                    {i.avisoDeclaracion}
                  </p>
                )}
                {chip && (
                  <p
                    style={{
                      margin: '9px 0 0',
                      fontSize: 'var(--fs-aux)',
                      color: 'var(--ink70)',
                      lineHeight: 1.6,
                    }}
                  >
                    {/* La frase del denominador, sólo cuando lo parado es el
                        denominador. Decía «El cociente puede subir…» tras
                        cualquier marca: sin dirección que el dato no tiene
                        (la basura baja de 78,22 a 66,94 €/t con las mismas
                        toneladas), y falsa con el coste parado, donde sí se
                        remide la cantidad. Verificación del 28-09-2026. */}
                    {chip.texto}.
                    {chip.mitad === 'denominador' && ` ${SALVEDAD_DENOMINADOR_CONGELADO}`}
                  </p>
                )}
                {i.declaracion?.paresMedibles > 0 && (
                  <p
                    style={{
                      margin: '10px 0 0',
                      paddingTop: 10,
                      borderTop: '1px solid var(--border2)',
                      fontSize: 'var(--fs-micro)',
                      color: 'var(--ink50)',
                      lineHeight: 1.55,
                    }}
                  >
                    {/* El grupo lo nombra la misma frase que la salvedad:
                        «38 de 57 comparables» junto a un «n=43» eran dos
                        universos con un nombre (revisión del 05-10-2026). */}
                    No es una rareza local:{' '}
                    {paresDeclaracionCongelada(i.declaracion, i.pares?.n ?? null)}.
                  </p>
                )}
              </div>
            )}

            <FuenteYReplica cita={cita} otrasProcedencias={otrasProcedencias} />

            <div className="cp-card" data-tarjeta="">
              <h2 className="mono" style={rotulo}>
                Salvedades · {salvedades.length}
              </h2>
              {salvedades.length > 0 ? (
                <>
                  {/* El recuento sigue completo, y la lista también: una
                      salvedad que desaparece de la ficha es una salvedad que
                      deja de constar. Por eso esta lista NO se pliega.

                      Decía «Cada una está dicha arriba, junto a la cifra que
                      corrige. Aquí quedan recogidas juntas.» Lo están los
                      avisos de la lectura (`Lectura` los pinta bajo la
                      cifra); las salvedades propias del servicio
                      (`i.caveats`) sólo se dicen aquí. Medido el 23-11-2026
                      sobre el build: 42 de las 67 de las quince fichas. La
                      frase de cómo se lee —«es un precio y no un
                      rendimiento»— sí va arriba, junto al número. */}
                  <ul
                    style={{
                      margin: '9px 0 0',
                      paddingLeft: 16,
                      fontSize: 'var(--fs-micro)',
                      color: 'var(--ink50)',
                      lineHeight: 1.55,
                    }}
                  >
                    {salvedades.map((c) => (
                      <li key={c} style={{ marginBottom: 6 }}>
                        {c}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p
                  style={{ margin: '9px 0 0', fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}
                >
                  Esta ficha no arrastra ninguna.
                </p>
              )}
              <p
                style={{
                  margin: '10px 0 0',
                  fontSize: 'var(--fs-micro)',
                  color: 'var(--ink50)',
                  lineHeight: 1.55,
                }}
              >
                Las reglas numeradas que citan estas salvedades:{' '}
                <a href="/metodologia#reglas-eficiencia" style={{ color: 'var(--civic)' }}>
                  reglas de filtrado y comparabilidad
                </a>
                .
              </p>
            </div>

            {/* Quién responde del área. Va el ÚLTIMO de la columna, y la
                columna empieza más abajo que la cifra: el orden que el docblock
                de CompetenciaDelegada defiende sigue siendo el orden en que se
                lee, también en dos columnas. */}
            {competencia && (
              <div className="cp-card" data-tarjeta="">
                <h2 className="mono" style={rotulo}>
                  {t('eficiencia.competencia.quien')}
                </h2>
                <CompetenciaDelegada
                  asignacion={competencia}
                  conFoto
                  foto={foto}
                  fuente={competencias?.fuente}
                  declara={queDeclaran(resultados)}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {i.valor !== null && (
        <DeclaracionEntregas
          indicador={i}
          entregasPublicadas={data?.cobertura?.entregasPublicadas}
          noPresentadas={data?.cobertura?.entregasNoPresentadas ?? []}
        />
      )}

      {/* El resultado sale de la columna del coste y se va a su propia
          superficie ancha. Su `comoSeLee` ya dice que no se puede leer contra
          la tarjeta de al lado y que nunca se divide por ella; apilarlo dentro
          de la misma columna, justo detrás de la serie de coste, invitaba
          exactamente a esa lectura. Necesitaba otra superficie, no otro
          titular. */}
      {resultados.map((r, k) => (
        <Resultado key={r.id} resultado={r} id={k === 0 ? `r-${i.id}` : `r-${r.id}`} />
      ))}
      <DeclaradosMal servicioId={i.id} resultados={resultados} />
    </div>
  )
}

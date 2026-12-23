import { Fragment } from 'react'
import { Card, ExtLink, Pill, SectionHead } from '../Primitives'
import { MARGEN_ANCLA } from './anclas'
import { institucionDeReplica } from './institucionDeReplica'
import { rellena } from '../../lib/formatters'
import { useT } from '../../i18n'
import { ROTULO_TEXTO_RETIRADO, rotuloTextoPuesto, sustitutas } from '../BitacoraCorrecciones'
import { trozos } from '../../lib/texto-negrita.js'

/**
 * Las fichas firmadas sobre desviaciones del panel.
 *
 * Tres cosas que esta sección hace distinto a /hallazgos, y las tres a
 * propósito:
 *
 *  · **No nombra a nadie.** El esquema no tiene dónde: habla de un servicio
 *    municipal, no de quién lo decidió. Ver src/scraper/eficiencia-finding.ts.
 *  · **Publica la medición congelada**, con su periodo, al lado del texto. Una
 *    cita de pleno se queda quieta; una cifra no, y el lector tiene que poder
 *    ver de qué entrega habla la ficha sin fiarse de la prosa.
 *  · **Marca la fiabilidad de la comparación.** Un plazo que la ley fija en 30
 *    días y una posición entre municipios que declaran la magnitud cada uno a
 *    su manera no valen lo mismo, y enterrar la diferencia sería la mentira por
 *    vecindad que el resto de la página existe para impedir.
 *
 * El estado vacío no es un hueco: dice que no hay ninguna ficha firmada
 * todavía y por qué eso no significa que no haya nada que mirar.
 */

const MOTIVO_ETIQUETA = {
  'umbral-legal': 'supera un límite legal',
  'posicion-alta': 'por encima de casi todos sus pares',
  'posicion-baja': 'por debajo de casi todos sus pares',
  movimiento: 'se aleja de sus pares con los años',
}

/**
 * La posición entre los pares es de UNA entrega, y la etiqueta la nombra: el
 * panel de la misma página sigue adelante y puede decir otra cosa del periodo
 * siguiente. Las demás etiquetas no comparan con una foto.
 */
const etiquetaDeMotivo = (m, periodo) => {
  const texto = MOTIVO_ETIQUETA[m] ?? m
  return m.startsWith('posicion-') ? `${texto} en ${periodo}` : texto
}

const num = (v, max = 2) => v.toLocaleString('es-ES', { maximumFractionDigits: max })

/**
 * Un párrafo de `trozos`: la negrita en <strong>, el resto como texto.
 *
 * El cuerpo de una ficha se escribe en un .md (`promote-indicador
 * --cuerpo-file`) y trae `**negrita**` y párrafos. Pintado crudo, la ficha de
 * los denominadores enseñó sus asteriscos —en el cuerpo y en las cuatro filas
 * de la bitácora que lo corrigieron— y sus seis párrafos pegados en uno, hasta
 * el 04-10-2026. El trozeador es el de los relatos del agente.
 */
function ConNegrita({ parrafo }) {
  return parrafo.map((t, j) =>
    t.negrita !== undefined ? <strong key={j}>{t.negrita}</strong> : <span key={j}>{t.texto}</span>,
  )
}

/**
 * Una versión de la bitácora va dentro de una frase —«Texto retirado: … ·
 * Texto vigente: …»—, así que sus párrafos se leen seguidos, con un espacio
 * entre uno y otro, como los dejaba el navegador cuando el texto iba crudo.
 */
function EnLinea({ texto }) {
  return trozos(texto).map((parrafo, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <ConNegrita parrafo={parrafo} />
    </Fragment>
  ))
}

function Medicion({ medicion }) {
  return (
    <div
      style={{
        marginTop: 10,
        padding: '8px 10px',
        background: 'var(--soft)',
        borderRadius: 'var(--r-input)',
        fontSize: 'var(--fs-meta)',
        color: 'var(--ink70, var(--ink50))',
      }}
    >
      <span
        className="mono"
        style={{ fontSize: 'var(--fs-body)', color: 'var(--ink)', fontWeight: 600 }}
      >
        {num(medicion.valor)} {medicion.unidad}
      </span>{' '}
      en <strong>{medicion.periodo}</strong>
      {medicion.referencia && (
        <>
          {' · límite '}
          <span className="mono">{num(medicion.referencia.valor)}</span> (
          {medicion.referencia.etiqueta})
        </>
      )}
      {medicion.pares && (
        <>
          {' · mediana de '}
          <span className="mono">{num(medicion.pares.n, 0)}</span> comparables:{' '}
          <span className="mono">{num(medicion.pares.mediana)}</span>
        </>
      )}
    </div>
  )
}

/** «caveat.1» es la segunda salvedad: se lee así, no con la clave del fichero. */
function rotuloCampo(field) {
  const m = /^(caveat|cita)\.(\d+)$/.exec(field)
  if (!m) return field
  return `${m[1] === 'cita' ? 'enlace' : 'salvedad'} ${Number(m[2]) + 1}`
}

function FichaEficiencia({ ficha }) {
  const t = useT()
  // Qué fila volvió a cambiar el campo de cada corrección: la regla de la
  // bitácora de /hallazgos, la misma pieza y no una copia.
  const despues = sustitutas(ficha.corrections ?? [])
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {ficha.motivos.map((m) => (
          <Pill key={m} tone={m === 'umbral-legal' ? 'warn' : 'civic'}>
            {etiquetaDeMotivo(m, ficha.medicion.periodo)}
          </Pill>
        ))}
        {/* Una comparación floja se dice en la ficha, no en otra página. */}
        {ficha.fiabilidad === 'debil' && <Pill tone="neutral">comparación con reservas</Pill>}
      </div>
      <h3
        style={{
          fontSize: 'var(--fs-head)',
          fontWeight: 650,
          margin: '8px 0 0',
          letterSpacing: '-.01em',
        }}
      >
        {ficha.titulo}
      </h3>
      <Medicion medicion={ficha.medicion} />
      {/* El cuerpo a un lado y el aparato al otro.
      
          La ficha era una columna sola dentro de una tarjeta de 1.160 px: con la
          medida de línea limitada —que hace falta, un párrafo de argumentación a
          1.120 px no se lee— quedaban seiscientos píxeles muertos a la derecha
          de un bloque muy alto. Lo que va al carril es APARATO: las salvedades,
          la réplica, el historial de correcciones y la procedencia. Lo que se
          queda es la afirmación.
      
          Es la misma anatomía que la ficha de un servicio, y por el mismo
          motivo: lo que califica una cifra se lee al lado de ella, no debajo de
          dos pantallas de argumento. */}
      <div className="cp-firmada-cols">
        <div
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink)',
            margin: '10px 0 0',
            lineHeight: 1.55,
          }}
        >
          {trozos(ficha.cuerpo).map((parrafo, i) => (
            <p key={i} style={{ margin: i === 0 ? 0 : '10px 0 0' }}>
              <ConNegrita parrafo={parrafo} />
            </p>
          ))}
        </div>
        <aside style={{ marginTop: 10 }}>
          {ficha.caveats?.length > 0 && (
            <ul
              style={{
                margin: '8px 0 0',
                paddingLeft: 18,
                fontSize: 'var(--fs-meta)',
                color: 'var(--ink50)',
              }}
            >
              {ficha.caveats.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {ficha.response && (
            <div
              style={{
                marginTop: 10,
                padding: '8px 10px',
                borderLeft: '2px solid var(--ok)',
                background: 'var(--soft)',
                borderRadius: '0 var(--r-input) var(--r-input) 0',
              }}
            >
              <div
                className="mono"
                style={{
                  fontSize: 'var(--fs-micro)',
                  textTransform: 'uppercase',
                  color: 'var(--ink50)',
                }}
              >
                {rellena(t('eficiencia.replica.rotulo'), {
                  institucion: institucionDeReplica(t, ficha.response),
                })}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 'var(--fs-aux)' }}>
                «{ficha.response.quote}»
              </p>
            </div>
          )}
          {ficha.corrections?.length > 0 && (
            /* Plegado desde el 17-08-2026: el HECHO (cuántas correcciones y de
           cuándo) queda a la vista en el summary; el antes/después y el motivo
           se abren. Mismo criterio que CorrectionNote en los reportajes. */
            <details style={{ marginTop: 10, fontSize: 'var(--fs-meta)', color: 'var(--ink50)' }}>
              <summary style={{ cursor: 'pointer' }}>
                <strong>
                  {ficha.corrections.length === 1
                    ? `Corregido el ${ficha.corrections[0].correctedAt}`
                    : `${ficha.corrections.length} correcciones, la última el ${ficha.corrections[ficha.corrections.length - 1].correctedAt}`}
                </strong>{' '}
                · ver qué cambió
              </summary>
              {/* La clave lleva la posición: tres filas del mismo campo el mismo
                  día compartían `campo-fecha`, y React avisa de que con claves
                  repetidas puede duplicar u omitir filas. La bitácora sólo
                  crece por el final, así que la posición no cambia. */}
              {ficha.corrections.map((c, i) => (
                <p
                  key={`${c.field}-${i}`}
                  // Una dirección de enlace no tiene dónde partirse a 375 px.
                  style={{ margin: '4px 0 0', overflowWrap: 'anywhere' }}
                >
                  <strong>Corregido el {c.correctedAt}</strong> ({rotuloCampo(c.field)}):{' '}
                  {ROTULO_TEXTO_RETIRADO}:{' '}
                  <del>
                    <EnLinea texto={c.original} />
                  </del>{' '}
                  · {rotuloTextoPuesto(despues[i])}: <EnLinea texto={c.corrected} />. Motivo:{' '}
                  {c.reason}
                </p>
              ))}
            </details>
          )}
          <div style={{ marginTop: 10, fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
            {ficha.citas.map((c, i) => (
              <span key={c.url}>
                {i > 0 && ' · '}
                <ExtLink href={c.url}>{c.etiqueta}</ExtLink>
              </span>
            ))}
            {' · '}Publicado el {ficha.publishedAt} por {ficha.curatorName}
          </div>
        </aside>
      </div>
    </Card>
  )
}

/**
 * @param data      el snapshot entero de fichas firmadas
 * @param indicadorIds ids de los indicadores que vive esta página. Cada ficha
 *   se enseña junto a la cifra que congela, no en un cajón común: la ficha del
 *   plazo de pago sin el panel del plazo de pago delante es una afirmación sin
 *   su comprobación al lado.
 * @param otroPanel  a dónde van las fichas que no son de aquí. Es lo que
 *   convierte «no hay ninguna» en algo cierto: sin ese enlace, una página
 *   diciendo «todavía no hay ninguna ficha firmada» mientras la de al lado tiene
 *   dos es exactamente la mentira por omisión que esta sección existe para
 *   evitar.
 */
export function HallazgosEficiencia({
  data,
  indicadorIds,
  otroPanel,
  sinAncla = false,
  nivel = 'h2',
}) {
  const todas = data?.items ?? []
  const items = indicadorIds ? todas.filter((f) => indicadorIds.includes(f.indicadorId)) : todas
  const enOtroSitio = todas.length - items.length
  const retiradas = data?.retractions ?? []

  return (
    // El margen de ancla lo declara `eficiencia/anclas.js`. Descontaba DOS
    // barras pegajosas mientras /eficiencia tuvo submenú; hoy sólo queda la
    // topbar y el número bajó con ella. Donde sobra aire —/gestion, que nunca
    // tuvo submenú— el fallo es el barato de los dos.
    <section
      id={sinAncla ? undefined : 'hallazgos'}
      style={{ marginTop: sinAncla ? 0 : 32, scrollMarginTop: MARGEN_ANCLA }}
    >
      <SectionHead
        as={nivel}
        size={nivel === 'h2' ? 'card' : 'head'}
        eyebrow="Lo firmado"
        title="Hallazgos firmados"
      />
      <p
        style={{
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          margin: '0 0 10px',
        }}
      >
        Una ficha por cifra, sobre un servicio y nunca sobre una persona. Cada una congela la
        medición de la que habla —valor, periodo y celda de origen— para que se pueda volver a
        comprobar contra la fuente cuando ésta se mueva.
      </p>

      {items.length === 0 ? (
        <Card>
          {/* Un hueco se lee como «no hay nada que contar». Esto dice qué
              significa el vacío, que es que nadie ha firmado todavía. */}
          <p style={{ margin: 0, fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
            Todavía no hay ninguna ficha firmada sobre estas cifras. El panel de arriba señala por
            sí solo dónde se sale cada una; un hallazgo exige además que alguien haya comprobado el
            expediente y puesto su nombre, y eso no ha ocurrido aún.
            {enOtroSitio > 0 && otroPanel && (
              <>
                {' '}
                Sí hay{' '}
                <a href={otroPanel.to} style={{ color: 'var(--civic)' }}>
                  {enOtroSitio === 1 ? 'una firmada' : `${enOtroSitio} firmadas`} en{' '}
                  {otroPanel.nombre}
                </a>
                .
              </>
            )}
          </p>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {items.map((f) => (
            <FichaEficiencia key={f.id} ficha={f} />
          ))}
        </div>
      )}

      {items.length > 0 && enOtroSitio > 0 && otroPanel && (
        <p style={{ margin: '10px 0 0', fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
          Hay{' '}
          <a href={otroPanel.to} style={{ color: 'var(--civic)' }}>
            {enOtroSitio === 1 ? 'otra ficha firmada' : `otras ${enOtroSitio} fichas firmadas`} en{' '}
            {otroPanel.nombre}
          </a>
          .
        </p>
      )}

      {retiradas.length > 0 && (
        <div style={{ marginTop: 12, fontSize: 'var(--fs-meta)', color: 'var(--ink50)' }}>
          <strong>
            {retiradas.length} ficha{retiradas.length === 1 ? '' : 's'} retirada
            {retiradas.length === 1 ? '' : 's'}.
          </strong>{' '}
          El registro guarda el digesto de cada una, no su texto: quien tenga una versión anterior
          del repositorio —que es público— puede comprobar exactamente cuál se fue.
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {retiradas.map((r) => (
              <li key={r.findingId}>
                <span className="mono" style={{ fontSize: 'var(--fs-micro)' }}>
                  {r.findingId}
                </span>{' '}
                — {r.reason} ({r.retractedAt})
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

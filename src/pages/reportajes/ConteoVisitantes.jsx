import { Link } from 'react-router-dom'
import { useReportaje } from '../../hooks/useReportaje'
import { trozosEnlazados } from '../../lib/resaltar'
import CabeceraPieza from '../../components/reportajes/CabeceraPieza'
import { Card, Pill } from '../../components/Primitives'
import { CorrectionNote } from '../../components/reportajes/CorrectionNote'
import { SecHead } from '../../components/reportajes/Pieza'
import {
  estadoDeEnvio,
  etiquetaDeEnvio,
  fraseDeCalendarios,
  fraseDeEnvio,
  resumirEnvios,
  rotuloDelDetalle,
  ESTADO_ENVIO_TONO,
} from '../../scraper/solicitud-enviada'
import { hoyEnRibarroja } from '../../scraper/en-breve-portada'

const SERIF = "'Fraunces', Georgia, serif"

/**
 * La voz de cada cita: QUÉ documento habla. La pieza tiene tres voces y cada una
 * su letra —el documento en Fraunces, la redacción en Outfit, el registro en DM
 * Mono—, y la etiqueta, en mono encima de la cita, dice cuál de los documentos
 * es antes de leerla. Un `tipo` que no está aquí no se pinta: lanza.
 */
export const TIPOS_CITA = {
  pliego: 'Pliego técnico',
  memoria: 'Memoria justificativa',
  'nota-municipal': 'Nota municipal',
  respuesta: 'Respuesta',
  // Los dos de «basuras», que hasta el 19-10-2026 tenía una cita propia sin
  // etiqueta: la autorización de la CNMC y el acuerdo del pleno.
  resolucion: 'Resolución',
  'orden-del-dia': 'Orden del día',
  // «inteligencia turística»: lo dicho en un pleno, de una transcripción
  // propia del audio; la atribución, a nivel de grupo, va en el pie.
  pleno: 'Intervención en el pleno',
}

/** @param {string} tipo @param {string} [de] */
export function etiquetaDeCita(tipo, de) {
  const nombre = TIPOS_CITA[/** @type {keyof typeof TIPOS_CITA} */ (tipo)]
  if (!nombre) throw new Error(`Cita: tipo desconocido «${tipo}»`)
  return de ? `${nombre} · ${de}` : nombre
}

const ETIQUETA = {
  display: 'block',
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--fs-micro)',
  letterSpacing: '.06em',
  textTransform: 'uppercase',
  color: 'var(--ink50)',
}

/**
 * Cita literal de un documento. Lleva SIEMPRE su procedencia: la etiqueta de
 * arriba (`tipo` y `de`, obligatoria) y, si hace falta más, el pie (`fuente`).
 * Una cita sin fuente en una superficie legalmente material es exactamente lo
 * que este sitio no publica.
 *
 * @param {{ children: import('react').ReactNode, tipo: string, de?: string, fuente?: string }} props
 */
export function Cita({ children, tipo, de, fuente }) {
  return (
    <figure style={{ margin: '18px 0' }}>
      <div style={{ ...ETIQUETA, marginBottom: 5 }}>{etiquetaDeCita(tipo, de)}</div>
      <blockquote
        style={{
          margin: 0,
          padding: '12px 16px',
          borderLeft: '3px solid var(--civic)',
          background: 'var(--soft)',
          fontFamily: SERIF,
          fontSize: 'var(--fs-head)',
          lineHeight: 1.5,
          color: 'var(--ink)',
        }}
      >
        «{children}»
      </blockquote>
      {fuente && (
        <figcaption
          style={{
            fontSize: 'var(--fs-meta)',
            color: 'var(--ink50)',
            marginTop: 6,
            lineHeight: 1.4,
          }}
        >
          {fuente}
        </figcaption>
      )}
    </figure>
  )
}

/**
 * Varios fragmentos sueltos de UN documento, bajo una sola etiqueta. Es lo
 * que «inteligencia turística» hacía con seis cajas de cita seguidas, cada una
 * con su filete y ninguna con su procedencia. Los fragmentos no se unen con
 * «[…]»: eso afirmaría que van en ese orden y con sólo eso entre medias, y la
 * pieza no lo dice. Cada uno llega con sus comillas, como lo cita la
 * instantánea.
 *
 * @param {{ fragmentos: string[], tipo: string, de?: string, fuente?: string }} props
 */
export function CitaFragmentos({ fragmentos, tipo, de, fuente }) {
  return (
    <figure style={{ margin: '18px 0' }}>
      <div style={{ ...ETIQUETA, marginBottom: 5 }}>{etiquetaDeCita(tipo, de)}</div>
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: '4px 16px',
          borderLeft: '3px solid var(--civic)',
          background: 'var(--soft)',
        }}
      >
        {fragmentos.map((f, i) => (
          <li
            key={i}
            style={{
              fontFamily: SERIF,
              fontSize: 'var(--fs-body)',
              lineHeight: 1.5,
              color: 'var(--ink)',
              padding: '8px 0',
              borderTop: i ? '1px solid var(--border)' : 'none',
            }}
          >
            {f}
          </li>
        ))}
      </ul>
      {fuente && (
        <figcaption
          style={{
            fontSize: 'var(--fs-meta)',
            color: 'var(--ink50)',
            marginTop: 6,
            lineHeight: 1.4,
          }}
        >
          {fuente}
        </figcaption>
      )}
    </figure>
  )
}

/**
 * Una cita de una línea, dentro de la frase que la presenta. En caja, un
 * fragmento de cinco palabras pesaba lo mismo que dos párrafos del pliego, y la
 * página iba caja, texto, caja. Sigue en la letra del documento, y su
 * procedencia va detrás, en la del registro: dentro de la frase tampoco se cita
 * sin fuente.
 *
 * @param {{ children: import('react').ReactNode, tipo: string, de?: string }} props
 */
export function CitaEnLinea({ children, tipo, de }) {
  return (
    <>
      <span style={{ fontFamily: SERIF, color: 'var(--ink)' }}>«{children}»</span>{' '}
      <span style={{ ...ETIQUETA, display: 'inline', whiteSpace: 'nowrap' }}>
        ({etiquetaDeCita(tipo, de)})
      </span>
    </>
  )
}

/* Un texto de la instantánea con cada mención de otra pieza enlazada a ella.
   Las menciones se declaran en `enlaces` de la instantánea, por título;
   `tests/resaltar.test.js` comprueba que el título sigue siendo el de la otra
   pieza. Antes, la pieza nombraba dos veces a «matrículas y móviles» en texto
   plano y el lector tenía que buscarla. */
export function enlazar(texto, enlaces) {
  return trozosEnlazados(texto, enlaces).map(({ t, a }, i) =>
    a ? (
      <Link key={i} to={a}>
        {t}
      </Link>
    ) : (
      t
    ),
  )
}

/* Los demás atributos pasan al <p> (un `data-*` que la spec busca): envolverlo
   en un <div> para marcarlo lo sacaba de la medida de lectura, que sólo coge
   los hijos directos de `.cp-pieza`. */
export const P = ({ children, ...rest }) => (
  <p {...rest} style={{ color: 'var(--ink70)', margin: '0 0 14px' }}>
    {children}
  </p>
)

/* Las viñetas van al cuerpo del párrafo, no a --fs-aux: en estas piezas una
   lista no es un aparte, es el argumento —las garantías que el pliego no
   exige, lo que la pieza no afirma, el método—, y a 13px lo más serio de la
   pieza era lo que menos se leía. */
export function Lista({ items }) {
  return (
    <ul style={{ margin: '0 0 14px', paddingLeft: 18 }}>
      {items.map((t, i) => (
        <li
          key={i}
          style={{
            color: 'var(--ink70)',
            marginBottom: 10,
          }}
        >
          {t}
        </li>
      ))}
    </ul>
  )
}

const eur = (n) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

/* ---- Tabla con scroll propio: nunca desborda la página ----
   Por debajo de 600px no se desplaza: cada fila se apila en pares etiqueta ·
   valor (`.cp-tabla` en index.css). Con scroll, a 375px la segunda columna —en
   «lo que exige / lo observado», la que trae el hallazgo— quedaba fuera de la
   pantalla, y el pie, dentro del mismo scroll, cortado a media frase. La
   etiqueta sale de `data-label`, el mismo texto que la cabecera de la columna.

   `foco`: los índices de las filas de las que trata el texto —en el baremo del
   conteo, los 16 puntos por dispositivos adicionales—. Se marcan con la tinta y
   el peso, no con un fondo: un fondo empezaría en el mismo píxel que el texto
   de la primera columna, que va a ras, y el filete de la fila quedaría cortado.
   Petróleo, porque es lo que la pieza mira, no un fallo. */
export function Tabla({ cols, rows, caption, foco = [], compacta = false }) {
  const th = {
    textAlign: 'left',
    fontSize: 'var(--fs-micro)',
    textTransform: 'uppercase',
    letterSpacing: '.06em',
    color: 'var(--ink50)',
    fontWeight: 600,
    padding: '8px 10px',
    borderBottom: '1px solid var(--border)',
    whiteSpace: 'nowrap',
  }
  const td = {
    fontSize: 'var(--fs-aux)',
    color: 'var(--ink70)',
    padding: '8px 10px',
    borderBottom: '1px solid var(--border)',
    verticalAlign: 'top',
  }
  // La primera y la última columna van a ras: la tabla arranca en el mismo borde
  // izquierdo que el texto que la presenta, y acaba en el de su filete.
  const aRas = (i) => ({
    ...(i === 0 && { paddingLeft: 0 }),
    ...(i === cols.length - 1 && { paddingRight: 0 }),
  })
  return (
    // El margen de abajo es el de un párrafo: sin él, el texto que sigue a la
    // tabla se pegaba a su último filete.
    <div
      className={compacta ? 'cp-tabla cp-tabla-compacta' : 'cp-tabla'}
      style={{ overflowX: 'auto', marginBottom: 14 }}
    >
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        {caption && (
          <caption
            style={{
              captionSide: 'top',
              textAlign: 'left',
              fontSize: 'var(--fs-meta)',
              color: 'var(--ink50)',
              paddingBottom: 8,
            }}
          >
            {caption}
          </caption>
        )}
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th
                key={i}
                scope="col"
                style={{ ...th, ...aRas(i), ...(c.right && { textAlign: 'right' }) }}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} data-foco={foco.includes(i) || undefined}>
              {r.map((cell, j) => (
                <td
                  key={j}
                  data-label={cols[j].label}
                  className={cols[j].mono ? 'mono' : undefined}
                  style={{
                    ...td,
                    ...aRas(j),
                    ...(cols[j].right && { textAlign: 'right', whiteSpace: 'nowrap' }),
                    ...(cols[j].nowrap && { whiteSpace: 'nowrap' }),
                    ...(cols[j].strong && { color: 'var(--ink)', fontWeight: 500 }),
                    ...(foco.includes(i) && { color: 'var(--civic-ink)', fontWeight: 600 }),
                  }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * El estado de cada solicitud de acceso, CALCULADO el día que se lee.
 *
 * La fecha de envío está congelada en la instantánea, como cualquier otra cifra
 * del reportaje; el vencimiento y el estado NO se escriben ahí. Una frase como
 * «el plazo vence el 9 de octubre» redactada a mano sigue diciendo lo mismo el
 * 10 de noviembre, y esa es la prosa rancia que este repositorio ya ha pagado
 * tres veces. Aquí la calcula `solicitud-enviada.ts` con la fecha de hoy.
 *
 * Y una cosa que NO hace: dar el vencimiento como acreditado. Salieron por
 * correo, así que consta el envío y no la recepción por el órgano competente,
 * que es donde el art. 20.1 arranca el mes. Eso lo dice la nota, y la dice
 * siempre.
 */
export function SolicitudesEnviadas({ bloque }) {
  // El día de Riba-roja, no el de UTC: con `toISOString()`, entre la medianoche
  // y la una (las dos en verano) un plazo que venció ayer seguía diciendo «vence».
  const hoy = hoyEnRibarroja()
  const items = bloque?.items ?? []
  const resumen = resumirEnvios(items, hoy)
  // Sin solicitudes no se pinta una tarjeta vacía: un hueco se lee como limpio.
  // El reportaje ya dice arriba que las preguntas se remitieron, así que no
  // queda un silencio, queda una frase menos.
  if (!resumen.concluyente) return null

  // Cuerpos: la frase de cada solicitud a --fs-body y en tinta plena, lo pedido
  // a --fs-aux bajo su propia etiqueta, la nota a --fs-aux. Iba todo a 13px y la
  // nota a 11 —el suelo de las etiquetas, no de un párrafo—: el registro de lo
  // que se ha pedido y de cuándo vence se leía como letra pequeña. Cada texto va
  // a la medida de lectura; la tarjeta ocupa la columna. Las frases no se
  // parten en columnas: las escribe `fraseDeEnvio` con cada salvedad del plazo
  // en su sitio, y una tabla de fechas las perdería.
  // `overflowWrap`: estas frases citan números de registro y de expediente
  // enteros, sin espacios. El de la Secretaría de Estado
  // (ES_E04996103_2026_EXP_AC2000001165404) se salía 15 px de la tarjeta a
  // 375 px; partirlo sólo cuando no cabe no toca el resto del texto.
  const frase = {
    fontSize: 'var(--fs-body)',
    color: 'var(--ink)',
    lineHeight: 1.55,
    maxWidth: 'var(--medida)',
    overflowWrap: 'anywhere',
  }
  const aparte = {
    fontSize: 'var(--fs-aux)',
    color: 'var(--ink70)',
    lineHeight: 1.5,
    maxWidth: 'var(--medida)',
  }
  const etiqueta = {
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--fs-micro)',
    letterSpacing: '.06em',
    textTransform: 'uppercase',
    color: 'var(--ink50)',
    marginTop: 8,
    marginBottom: 2,
  }
  return (
    <Card data-solicitudes style={{ padding: '14px 16px', marginBottom: 14 }}>
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          letterSpacing: '.04em',
          marginBottom: 12,
        }}
      >
        {bloque.titulo}
      </div>

      {items.map((e, i) => {
        const estado = estadoDeEnvio(e, hoy)
        const ultima = i === items.length - 1
        return (
          <div
            key={`${e.organismo}-${e.enviadaEl}`}
            style={{
              marginBottom: ultima ? 0 : 14,
              paddingBottom: ultima ? 0 : 14,
              borderBottom: ultima ? 'none' : '1px solid var(--border)',
            }}
          >
            <div style={{ marginBottom: 6 }}>
              <Pill tone={ESTADO_ENVIO_TONO[estado]} size="xs">
                {etiquetaDeEnvio(e, hoy)}
              </Pill>
            </div>
            <div style={frase}>{fraseDeEnvio(e, hoy)}</div>
            {/* Lo que dijeron, atribuido. Va con la tinta de la frase y no con la
                de lo pedido: es la respuesta, no el contexto. Y va a la vista:
                es lo que resolvieron. */}
            {e.respuesta?.resumen && (
              <div style={{ ...frase, marginTop: 4 }}>{e.respuesta.resumen}</div>
            )}
            {/* La respuesta entera, que es lo que promete la nota del pie. El
                rótulo dice que la copia lleva datos tapados: sin él, lo negro
                parecería cosa de quien la firmó. */}
            {e.respuesta?.url && (
              <div style={{ ...frase, marginTop: 4 }}>
                <a
                  href={e.respuesta.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--civic)' }}
                >
                  La respuesta íntegra (PDF)
                </a>
                , con los datos personales de quien la pidió y los códigos de verificación tapados
                por este medio.
              </div>
            )}
            {/* Plegado: lo que se pidió y lo que comunicaron sin resolver. El
                apartado medía 3.470 px en escritorio y 5.750 a 375, casi un
                tercio de la pieza. El rótulo (`rotuloDelDetalle`) nombra la
                fecha de cada comunicación: plegada, la fila no puede leerse
                como si nadie hubiera contestado. `review:surfaces` abre los
                `<details>` antes de leer. */}
            <details style={{ marginTop: 6 }}>
              <summary
                style={{
                  cursor: 'pointer',
                  fontSize: 'var(--fs-meta)',
                  color: 'var(--civic)',
                  padding: '4px 0',
                  maxWidth: 'var(--medida)',
                }}
              >
                {rotuloDelDetalle(e)}
              </summary>
              {/* Lo que contestaron sin resolver. Va con la tinta de la frase, no
                  con la de lo pedido: es algo que dijeron. Y va SIN pastilla de
                  estado propia, porque el estado no ha cambiado — que es
                  justamente lo que hay que enseñar. */}
              {(e.incidencias ?? []).map((inc) => (
                <div key={inc.fecha} style={{ ...frase, marginTop: 4 }}>
                  {inc.texto}
                </div>
              ))}
              <div style={etiqueta}>Lo que se pidió</div>
              <div style={aparte}>{e.pide}</div>
            </details>
          </div>
        )
      })}

      <div
        style={{
          ...aparte,
          color: 'var(--ink50)',
          marginTop: 14,
          paddingTop: 12,
          borderTop: '1px solid var(--border)',
        }}
      >
        {bloque.nota}
        {/* Con qué calendario se contó el último día de cada fila (art. 30.5
            LPACAP): sale de las filas, así que no puede nombrar a quien no
            aparece en ellas. */}
        {` ${fraseDeCalendarios(items)}`}
      </div>
    </Card>
  )
}

export default function ConteoVisitantes() {
  const { loading, error, data } = useReportaje('conteo-visitantes')

  if (loading)
    return (
      <div className="cp-page" style={{ padding: 24, maxWidth: 760, margin: '0 auto' }}>
        <p style={{ color: 'var(--ink70)' }}>Cargando reportaje…</p>
      </div>
    )
  if (error || !data)
    return (
      <div className="cp-page" style={{ padding: 24, maxWidth: 760, margin: '0 auto' }}>
        <p style={{ color: 'var(--ink70)' }}>No se pudo cargar el reportaje.</p>
      </div>
    )

  const m = data.meta

  return (
    <div
      className="cp-page cp-pieza"
      style={{
        padding: '24px',
        maxWidth: 760,
        margin: '0 auto',
        fontSize: 'var(--fs-head)',
        lineHeight: 1.62,
      }}
    >
      <CabeceraPieza slug="conteo-visitantes" data={data} />

      {/* 1 · los dos contratos */}
      <SecHead num="01" kicker="El expediente" title="Los dos contratos" />
      <Tabla
        compacta
        cols={[
          { label: 'Expediente' },
          { label: 'Adjudicataria' },
          { label: 'Importe', right: true, mono: true },
          { label: 'Ofertas', right: true, mono: true },
        ]}
        rows={data.contratos.map((c) => [
          <a key={c.exp} href={c.url} target="_blank" rel="noopener noreferrer">
            {c.exp}
          </a>,
          `${c.empresa} — ${c.objeto}`,
          eur(c.importe),
          String(c.licitadores),
        ])}
        caption="Importes sin impuestos. Fuente: Plataforma de Contratación del Sector Público."
      />

      {/* 2 · baseline */}
      <SecHead num="02" kicker="El punto de partida" title={data.baseline.titulo} />
      <Lista items={data.baseline.bullets} />

      {/* 3 · el hallazgo */}
      <SecHead num="03" kicker="Las memorias" title={data.hallazgo.titulo} />
      <P>{data.hallazgo.texto}</P>
      <Cita tipo="memoria" de="exps. 98/2025 y 100/2025" fuente={data.hallazgo.citaFuente}>
        {data.hallazgo.cita}
      </Cita>
      {data.hallazgo.remate.map((t, i) => (
        <P key={i}>{t}</P>
      ))}

      {/* 4 · qué se compró */}
      <SecHead num="04" kicker="El objeto" title={data.compra.titulo} />
      <P>El objeto declarado del contrato de sensores es</P>
      <Cita tipo="memoria" de="exp. 98/2025">
        {data.compra.objeto}
      </Cita>
      <P>{data.compra.matiz}</P>
      <Lista items={data.compra.objetivos} />

      {/* 5 · el baremo */}
      <SecHead num="05" kicker="El concurso" title={data.baremo.titulo} />
      <Tabla
        compacta
        cols={[
          { label: 'Criterio' },
          { label: 'Puntos', right: true, mono: true },
          { label: 'Tipo' },
        ]}
        rows={data.baremo.filas.map((f) => [f.criterio, String(f.puntos), f.tipo])}
        foco={data.baremo.filas.flatMap((f, i) => (f.foco ? [i] : []))}
        caption="Criterios de adjudicación del expediente 98/2025, sobre 100 puntos."
      />
      <P>{data.baremo.texto}</P>
      <P>{data.baremo.contrapunto}</P>

      {/* 6 · protección de datos */}
      <SecHead num="06" kicker="Los datos" title={data.datos.titulo} />
      <P>{data.datos.texto}</P>
      <Cita tipo="memoria" de="exps. 98/2025 y 100/2025" fuente={data.datos.citaFuente}>
        {data.datos.cita}
      </Cita>
      <P>{enlazar(data.datos.remate, data.enlaces)}</P>

      {/* 7 · la DANA */}
      <SecHead num="07" kicker="El contexto" title={data.dana.titulo} />
      <Lista items={data.dana.bullets} />

      {/* 8 · el plazo */}
      <SecHead num="08" kicker="El hito europeo" title={data.plazo.titulo} />
      <P>{data.plazo.texto}</P>

      {/* Lo que cierra la pieza no es más reportaje: es el registro —lo que no
          se afirma, lo preguntado y a quién, la réplica, el método, las fuentes y
          las correcciones—. La misma banda que «matrículas y móviles», su pieza
          hermana: las dos acababan distinto. Las correcciones siguen siendo lo
          último. */}
      <section className="cp-registro" aria-labelledby="cp-registro-titulo">
        <div id="cp-registro-titulo" className="cp-registro-titulo">
          Rendición de cuentas
        </div>

        {/* 9 · límites */}
        <SecHead num="09" kicker="Honestidad" title={data.limites.titulo} />
        <Lista items={data.limites.bullets.map((t) => enlazar(t, data.enlaces))} />

        {/* 10 · preguntas */}
        <SecHead num="10" kicker="Sin responder" title="Las preguntas registradas" />
        <ol style={{ margin: '0 0 14px', paddingLeft: 20 }}>
          {data.preguntas.map((q, i) => (
            <li key={i} style={{ color: 'var(--ink70)', marginBottom: 10 }}>
              {q}
            </li>
          ))}
        </ol>
        <Card style={{ padding: '12px 14px', marginBottom: 14 }}>
          <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink70)', lineHeight: 1.5 }}>
            {data.preguntasNota}
          </div>
        </Card>

        {/* 10 bis · el reloj de cada solicitud, calculado, no escrito a mano */}
        <SolicitudesEnviadas bloque={data.solicitudes} />

        <Card style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 'var(--fs-aux)', color: 'var(--ink70)', lineHeight: 1.5 }}>
            {data.replica}
          </div>
        </Card>

        {/* método y fuentes */}
        <SecHead num="11" kicker="Cómo se ha hecho" title="Método" />
        <Lista items={data.metodo} />

        <SecHead num="12" kicker="Comprobable" title="Fuentes" />
        <ul style={{ margin: '0 0 14px', paddingLeft: 18 }}>
          {data.fuentes.map((f, i) => (
            <li
              key={i}
              style={{
                fontSize: 'var(--fs-aux)',
                color: 'var(--ink70)',
                marginBottom: 8,
                lineHeight: 1.45,
              }}
            >
              <a href={f.url} target="_blank" rel="noopener noreferrer">
                {f.label}
              </a>
            </li>
          ))}
        </ul>

        <CorrectionNote correcciones={m.correcciones} />
      </section>
    </div>
  )
}

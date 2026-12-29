import { Card, Pill, SectionHead } from '../components/Primitives'
import CiudadIa from '../components/metodologia/CiudadIa'
import EnBreveMetodologia from '../components/metodologia/EnBreveMetodologia'
import {
  CabeceraGrupo,
  EnUnaFrase,
  IndiceLateral,
  IndicePlegado,
} from '../components/metodologia/IndiceMetodologia'
import { CIUDAD_IA_ENABLED } from '../flags'
import { fmtDateLong } from '../lib/formatters'
import { useT } from '../i18n'
import { usePlenoFindings } from '../hooks/usePlenoFindings'
import { usePlenoClaimsManifest } from '../hooks/usePlenoClaims'
import { useFindingQuoteProvenance } from '../hooks/useFindingQuoteProvenance'
import { useEiel } from '../hooks/useEiel'
import { useIndicadores } from '../hooks/useIndicadores'
import { useOfficials } from '../hooks/useOfficials'
import { useFrontera } from '../hooks/useFrontera'
import { mailboxKinds } from '../lib/mailboxes'
// El umbral se IMPORTA del motor: escrito a mano aquí, cambiar la constante
// dejaría esta página afirmando una regla que el código ya no aplica — y esta
// página es el contrato editorial publicado, no una nota interna.
import { ATIPICO_FACTOR } from '../scraper/indicadores'
import { MODOS_DE_DESCARGA, hayEstadoDeclarado } from '../scraper/eiel-servicios'
import { authorshipBreakdown } from '../scraper/finding-authorship'
import { STATUS_TIER } from '../scraper/promise-auto-curate'
import { PROGRESS_STATUSES } from '../scraper/promises'
import { TRINQUETE } from '../scraper/trinquete'
import { RADIO_MAXIMO_M } from '../scraper/situar-barrio'
import { CONTAINMENT_KM } from '../scraper/place-resolver'
import { RELATION_LABELS } from '../scraper/relation-labels'
import { AMBITOS_DEL_FESTIVO, FESTIVOS_DE_LA_SEDE } from '../scraper/queja-router'

/*
 * prosa-describe: indicadores.json, dea.json, geo.json
 *
 * Esta página EXPLICA lo que dicen esos snapshots sin cargarlos: las secciones
 * #eficiencia y #frontera describen sus cifras, sus umbrales y su
 * comportamiento, y la de las quejas, cómo sale el barrio de los centroides de
 * geo.json (el casco no tiene; el radio, la mitad de la distancia al vecino). El mapa de prosa se deriva del grafo de imports, así que sin
 * esta declaración una revisión del ministerio movería las cifras y el
 * recordatorio de prosa vieja no diría nada — precisamente en el documento que
 * es el contrato editorial publicado.
 */

/**
 * Los estados de promesa de un escalón de riesgo, leídos del mapa que DECIDE.
 *
 * La frase estaba escrita a mano y decía que «los veredictos acusatorios y el
 * estado inviable nunca se auto-publican», nombrando dos categorías cuando el
 * código retiene cuatro: `parcial` y `cumplida` —los dos veredictos fuertes, los
 * que certifican que algo se hizo— también esperan a una persona. La prosa
 * infravaloraba las propias salvaguardas del sitio en el documento que es su
 * contrato editorial, y ninguna prueba podía cazarlo porque el dato estaba bien
 * y la frase mal.
 *
 * Derivarla de `STATUS_TIER` es la regla de CLAUDE.md aplicada donde se puede
 * aplicar: cambiar la política ahora reescribe la página sola.
 *
 * Pero el escalón dice qué le pasaría a una propuesta de cada estado, no que el
 * motor la haga, y `propuestos` lo cruza con lo que sí propone: el minero sólo
 * avanza una promesa (`PROGRESS_STATUSES`) y la cola rechaza cualquier otro
 * estado. `no-ejecutada` tiene escalón 'fast-track' —reservado en el diseño de
 * julio para un detector de incumplimiento que se aplazó— y ningún motor lo
 * propone. Leída sólo del escalón, esta página lo ponía «a un solo clic humano»
 * (y dos frases escritas a mano lo repetían) mientras su tabla de estados
 * decía, con razón, que el algoritmo no puede asignarlo. Lo cazó la revisión de
 * superficies el 30-09-2026; lo guarda tests/metodologia-estados-propuestos.test.jsx.
 */
function EstadosPorEscalon({ tier, propuestos, ni = false }) {
  const escalones = [tier].flat()
  const estados = Object.entries(STATUS_TIER)
    .filter(([, t]) => escalones.includes(t))
    .map(([estado]) => estado)
    .filter((e) => propuestos === undefined || PROGRESS_STATUSES.includes(e) === propuestos)
  return (
    <>
      {estados.map((e, i) => (
        <span key={e}>
          {i > 0 && (i === estados.length - 1 ? (ni ? ' ni ' : ' y ') : ', ')}
          <em>{e}</em>
        </span>
      ))}
    </>
  )
}

/**
 * How many published findings a machine wrote, counted from the snapshot at
 * render time rather than typed into the prose.
 *
 * This page is the published editorial contract, so a stale number here is a
 * false statement about how the site works — not a typo. CLAUDE.md forbids
 * writing row counts into docs because every one that was ever written here was
 * wrong when audited; on a PUBLISHED page the same number is worse, because it
 * goes false on its own the next time the auto-curator runs and nobody edits a
 * page to notice. Reading it live is the only version that cannot rot.
 *
 * Falls back to prose without figures while the snapshot loads or if it 404s:
 * an unqualified «la mayoría» is true regardless, and a number rendered from a
 * half-loaded snapshot would be worse than no number.
 */
function useAuthorshipDisclosure() {
  const { data } = usePlenoFindings()
  const items = data?.items ?? []
  if (items.length === 0) return null
  return authorshipBreakdown(items)
}

/**
 * How many published pleno findings carry a refutation, which is the gate that
 * decides whether a finding is syndicated as a machine-readable fact-check
 * (see `src/components/ClaimReviewJsonLd.jsx`).
 *
 * Read live for the same reason as the authorship disclosure above. Sharing
 * `usePlenoFindings` with it costs nothing: hooks ride the module-level
 * snapshot store, so both mounts resolve from one fetch.
 */
function useAdjudicationDisclosure() {
  const { data } = usePlenoFindings()
  const items = data?.items ?? []
  if (items.length === 0) return null
  return {
    total: items.length,
    adjudicated: items.filter((f) => (f.contradiction ?? []).length > 0).length,
  }
}

/**
 * Cuántos comparables quedan fuera de un orden de magnitud, y el más extremo.
 *
 * Se lee VIVO por el mismo motivo que los tres de arriba, y aquí el motivo es
 * el más literal de todos: el recuento cambia con cada entrega del ministerio,
 * que es un fichero que se refresca solo. «46 en doce servicios» escrito a mano
 * en este párrafo sería una afirmación falsa sobre el filtrado del sitio en la
 * página que ES el contrato editorial — y CLAUDE.md lo dice sin rodeos: nunca
 * un recuento escrito a mano, porque todos los que había estaban mal cuando se
 * auditaron, algunos por cuatro veces.
 *
 * El ejemplo también se deriva: el atípico más alto de la entrega ilustra por
 * qué la regla existe mejor que cualquier adjetivo, y si la fuente lo corrige
 * el párrafo se corrige solo.
 */
function useAtipicosDisclosure() {
  const { data } = useIndicadores()
  const conPares = (data?.indicadores ?? []).filter((i) => i.pares?.miembros?.length)
  if (conPares.length === 0) return null
  const total = conPares.reduce((n, i) => n + (i.pares.atipicos ?? 0), 0)
  if (total === 0) return null
  let peor = null
  for (const i of conPares) {
    for (const m of i.pares.miembros) {
      if (m.atipico && (peor === null || m.valor > peor.valor)) {
        peor = { nombre: m.nombre, valor: m.valor, unidad: i.unidad }
      }
    }
  }
  return {
    total,
    servicios: conPares.filter((i) => (i.pares.atipicos ?? 0) > 0).length,
    peor,
  }
}

/**
 * ¿Se publica ya el estado que declara la EIEL? Mientras no haya ninguna cifra
 * suya en el panel, esta página no puede describirla en presente: ni el bloque,
 * ni los enlaces a él, ni ninguna otra frase suya. Cargando, con un 404 o con un
 * error es que no: nada aparece un instante para irse después.
 */
function useHayEstadoDeclarado() {
  const { data } = useIndicadores()
  return hayEstadoDeclarado(data?.resultados?.items)
}

/**
 * Si las respuestas de la encuesta las guardó una persona, se dice, con el día y con lo
 * que declaró: `fuente.descarga` de eiel.json. Sólo se monta dentro del bloque que
 * explica las cifras, así que sin ellas no se pide el fichero. Por la red, o mientras
 * no se sepa, nada.
 */
function ComoLlegaronLasRespuestas() {
  const { data } = useEiel()
  const d = data?.fuente?.descarga
  if (!d || !MODOS_DE_DESCARGA.includes(d.modo)) return null
  const sinFase = d.sinFase ?? []
  const fases = new Intl.ListFormat('es', { type: 'conjunction' }).format(sinFase.map(String))
  const declarado = [
    d.vacias?.length && 'algunas tablas llegaron vacías en alguna fase',
    sinFase.length &&
      `la página no ofrecía ${sinFase.length === 1 ? 'la fase' : 'las fases'} ${fases}`,
  ].filter(Boolean)
  return (
    <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
      <strong>Cómo llegaron las respuestas.</strong> Las respuestas no las pidió un programa: una
      persona las consultó en la página pública del ministerio y las guardó a mano el{' '}
      {fmtDateLong(d.el)}.
      {declarado.length > 0 && ` Según quien las guardó, ${declarado.join(', y ')}.`}
    </p>
  )
}

/**
 * Cómo se publica la réplica a un resultado. Vale para todos —el nitrato, la
 * biblioteca—, así que se dice haya o no cifras de la encuesta; con ellas, va al
 * final de su bloque, detrás de una frase que ya enlaza el cauce (`cauceYaDicho`).
 */
function ReplicaAUnResultado({ cauceYaDicho = false }) {
  return (
    <>
      Si el Ayuntamiento, su Intervención, una concesionaria o un ministerio contesta a un
      resultado, un mantenedor publica su réplica íntegra, con sus propias palabras, junto a la
      cifra que contesta. La réplica se envía por{' '}
      {cauceYaDicho ? (
        'ese mismo cauce'
      ) : (
        <>
          el{' '}
          <a href="/aviso-legal#rectificacion" style={{ color: 'var(--civic)' }}>
            cauce del aviso legal
          </a>
        </>
      )}
      . También se puede enviar en periodo electoral, pero no se publica hasta que termina. Los
      resultados no nombran a ninguna persona: sus réplicas son institucionales.
    </>
  )
}

/**
 * How many published verbatims are still traceable to the transcript vigente,
 * read live from the derived snapshot for the same reason as the two above.
 *
 * Here the reason is sharper than staleness: this figure moves every time a
 * session is re-transcribed, which is a routine background job. A number typed
 * into this paragraph would be a false statement about how many quotes on the
 * site are confirmed — on the page that IS the editorial contract.
 */
function useQuoteProvenanceDisclosure() {
  const { data } = useFindingQuoteProvenance()
  return data?.stats ?? null
}

/**
 * Lo mismo para las declaraciones servidas, del manifiesto de los trozos
 * (`totals.procedenciaDelLiteral`, que el troceador sólo escribe si suma lo
 * servido). `null` si el manifiesto no la trae: entonces no se dice nada.
 */
function useClaimProvenanceDisclosure() {
  const { data } = usePlenoClaimsManifest()
  const p = data?.totals?.procedenciaDelLiteral
  if (!p) return null
  return {
    total: data.totals.items,
    enVigente: p['en-vigente'] ?? 0,
    soloEnSustituida: p['solo-en-sustituida'] ?? 0,
    sinDeterminar: p['sin-determinar'] ?? 0,
    transcripcionDudosa: p['transcripcion-dudosa'] ?? 0,
  }
}

/**
 * How many published verbatims the editorial gate would withhold from
 * `/plenos`, read live from the same derived snapshot.
 *
 * The most volatile figure on this page: the verdict engine re-judges claims on
 * a schedule of its own, so a claim grounded overnight moves between these
 * three buckets without anybody editing anything. Typing the number here would
 * be a false statement about how many published accusations are uncontrasted,
 * on the page that IS the editorial contract.
 */
function useQuoteContrastDisclosure() {
  const { data } = useFindingQuoteProvenance()
  const stats = data?.contraste?.stats ?? null
  return stats?.porContraste ? stats : null
}

/**
 * La mudanza del portal del ayuntamiento, y qué se estrechó al mudarse.
 *
 * Se cuenta aquí porque esta página ES el contrato editorial: cuando la fuente
 * cambia de sitio y de forma, el lector tiene derecho a saber qué se rompió,
 * cuánto tiempo, y qué información dejó de estar.
 *
 * Todas las cifras vivas se DERIVAN del padrón. Escribir «tres direcciones» o
 * «18 fichas» a mano en la página que promete no hacerlo es la trampa que este
 * repositorio ya ha pagado: la frase se queda quieta mientras el dato se mueve.
 * Lo único escrito a mano son las fechas, la medición del 5 de septiembre y las
 * 67 lecturas de la página vieja de currículos (19-06 a 1-09-2026, siempre los
 * mismos 17), que son historia y no pueden cambiar.
 */
const ROTULO_DEL_AMBITO = {
  nacional: 'nacionales',
  autonomico: 'de la Comunitat Valenciana',
  local: 'locales de Riba-roja de Túria',
}

/** «1 de enero»: un día «AAAA-MM-DD» sin el año, que ya lo dice la línea. */
function diaYMes(fecha) {
  const [a, m, d] = fecha.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
}

/**
 * Los días inhábiles con los que se prorroga el último día de un plazo, leídos de
 * la misma tabla que usa el cálculo (`FESTIVOS_DE_LA_SEDE`, en queja-router).
 * Escritos a mano aquí, un año añadido allí no aparecería, y uno retirado se
 * seguiría prometiendo en el contrato editorial. Cada disposición, con su enlace:
 * es lo que un lector necesita para comprobar un día.
 */
function CalendarioDeLaSede() {
  const anios = Object.keys(FESTIVOS_DE_LA_SEDE)
    .map(Number)
    .sort((a, b) => a - b)
  if (anios.length === 0) return null
  return (
    <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
      {anios.map((anio) => {
        const dias = [...FESTIVOS_DE_LA_SEDE[anio]].sort((a, b) => a.fecha.localeCompare(b.fecha))
        const fuentes = [...new Map(dias.map((f) => [f.fuente.url, f.fuente])).values()]
        return (
          <li key={anio}>
            <strong>{anio}.</strong>{' '}
            {AMBITOS_DEL_FESTIVO.map((ambito) => {
              const delAmbito = dias.filter((f) => f.ambito === ambito)
              return (
                <span key={ambito}>
                  Festivos {ROTULO_DEL_AMBITO[ambito]}:{' '}
                  {delAmbito.map((f) => `${diaYMes(f.fecha)} (${f.nombre})`).join(', ')}.{' '}
                </span>
              )
            })}
            Fuentes:{' '}
            {fuentes.map((f, i) => (
              <span key={f.url}>
                {i > 0 ? '; ' : ''}
                <a href={f.url} style={{ color: 'var(--civic)' }}>
                  {f.disposicion}
                </a>{' '}
                ({f.diario})
              </span>
            ))}
            .
          </li>
        )
      })}
    </ul>
  )
}

function MudanzaDelPortal() {
  const { data } = useOfficials()
  const officials = data?.officials ?? []
  if (officials.length === 0) return null

  const total = officials.length
  const conFicha = officials.filter((o) => o.cvUrl).length
  const buzones = mailboxKinds(officials)
  const propias = officials.filter((o) => {
    const info = buzones.get(o.slug)
    return info && !info.compartido
  }).length
  const distintos = new Set(
    officials.map((o) => (o.email || '').trim().toLowerCase()).filter(Boolean),
  ).size

  return (
    <Card style={{ marginTop: 14 }} id="mudanza-portal">
      <SectionHead
        as="h3"
        size="head"
        eyebrow="Cargos · la fuente se mudó"
        title="Qué se perdió cuando el portal cambió de dirección"
      />
      <EnUnaFrase id="mudanza-portal" />
      <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
        A principios de <strong>septiembre de 2026</strong> el ayuntamiento mudó su portal. La
        página «Corporación Municipal» de la que sale la lista de cargos cambió de dirección, y la
        anterior <strong>no redirige: contesta 403</strong> —«prohibido»—, que de las tres
        respuestas posibles es la única que no dice lo que ha pasado. Un 301 habría llevado al
        lector a la página nueva; un 404 habría dicho que ya no está. El 403 dice que no tienes
        permiso, y eso es falso: la página está publicada y enlazada desde el menú del propio sitio.
      </p>
      <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
        {/* Decía «El raspado nocturno falló desde el 2 de septiembre», y esa
            noche no falló: la nocturna del 2 terminó con `Scrape rc: 0`
            (b38676c0) y leyó la página vieja —es el `generatedAt` del párrafo
            del correo—. La lista real de tests/health-monitor.test.ts acaba
            en ese verde: sus cinco rojas son de después, y officials.json no
            cambió de `generatedAt` hasta #114 (8-09). Revisión lectora del
            30-09-2026. */}
        <strong>Aquí costó seis días de lista de cargos congelada.</strong> El raspado nocturno leyó
        la página vieja por última vez el 2 de septiembre, falló desde la noche siguiente, y hasta
        el 8 esta web publicó la corporación tal como estaba antes de la mudanza. No se inventó nada
        en ese hueco —el fichero conserva la fecha en que se generó y ésa es la que se enseña—, pero
        durante seis días lo publicado no era lo vigente.
      </p>
      <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
        {/* Decía «el ayuntamiento no retiró la información» —más ancho que su
            prueba: el párrafo siguiente cuenta direcciones de correo que sí
            dejaron de publicarse— y que de los escaños sin ficha «no se puede
            decir si se retiraron o nunca estuvieron». Sí se puede: el registro
            propio (transparency-docs.json, fuente `cv`) leyó la página vieja 67
            veces entre el 19-06 y el 1-09-2026, siempre con los mismos 17 PDF, y
            ninguno de los escaños sin ficha figura en ninguna lectura. Revisión
            lectora del 28-09-2026.

            Decía después «Vivían en una única página del portal de
            transparencia», sin decir que era OTRA que la del padrón, y un
            lector juntó sus lecturas, que acaban el 1-09, con «la última
            lectura de la página anterior» del 2-09 del párrafo del correo. Dos
            páginas, dos registros, y las dos fechas ciertas: la lectura del 2
            de ésta falló (`ok: false` en b38676c0) en la misma pasada en que la
            del padrón contestó. Revisión lectora del 30-09-2026. */}
        <strong>Lo que NO ocurrió, y conviene decirlo:</strong> la mudanza no se llevó ningún
        currículo. No vivían en la página de la lista de cargos sino en otra del portal de
        transparencia, «Datos biográficos del alcalde/sa y concejales», que este sitio leyó 67 veces
        entre el 19 de junio y el 1 de septiembre de 2026 y que listó siempre los mismos 17. Esa
        página ya falló en la lectura del 2 de septiembre, la misma pasada en la que la de la lista
        de cargos todavía contestó; por eso las 67 acaban el día 1. Con la mudanza, esos 17 pasaron
        a un PDF junto a cada concejal, que es una forma mejor de publicarlos. Hoy hay{' '}
        <strong style={{ color: 'var(--ink)' }}>
          {conFicha} de {total}
        </strong>{' '}
        escaños con su ficha publicada. Los escaños que no la tenían tras la mudanza tampoco
        figuraban en aquella página en ninguna de esas lecturas; de antes del 19 de junio no hay
        copia —la página no está en el Internet Archive—, y una ausencia sin registro no es una
        retirada.
      </p>
      <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
        {/* La fecha es la del ÚLTIMO raspado bueno de la página vieja del
            padrón —`generatedAt` 2026-09-02 en officials.json—, no la de cuando
            se miró. De lo que la página dijera después no hay copia, así que
            decir «el 5» sería firmar una observación que nadie hizo.

            Decía «en la última lectura de la página anterior»: con la de los
            currículos recién nombrada, «anterior» podía ser cualquiera de las
            dos. Revisión lectora del 30-09-2026. */}
        <strong>Lo que sí se estrechó son las formas de contactar.</strong> El 2 de septiembre de
        2026, en la última lectura de la página vieja de la lista de cargos, tres concejales
        publicaban una dirección de correo propia del ayuntamiento. En la página nueva{' '}
        {propias === 0 ? (
          <strong style={{ color: 'var(--ink)' }}>no hay ninguna</strong>
        ) : (
          <>
            quedan <strong style={{ color: 'var(--ink)' }}>{propias}</strong>
          </>
        )}
        : los {total} escaños se reparten{' '}
        <strong style={{ color: 'var(--ink)' }}>{distintos}</strong> buzones compartidos, y el único
        contacto publicado del principal grupo de la oposición es una cuenta de correo comercial, no
        municipal. Cada ficha de{' '}
        <a href="/cargos" style={{ color: 'var(--civic)' }}>
          /cargos
        </a>{' '}
        dice cuántos cargos comparten el buzón que enseña, para que nadie lo lea como una línea
        directa.
      </p>
      <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
        Ninguna de estas dos cosas es una acusación: un ayuntamiento puede reorganizar su web y
        puede centralizar su correo. Se hacen constar porque son <em>menos</em> transparencia que la
        semana anterior, medidas sobre la misma fuente, y porque el derecho de réplica está abierto
        por si la lectura es otra.
      </p>
    </Card>
  )
}

/**
 * Cuántas observaciones tiene la frontera, leído de dea.json.
 *
 * El párrafo de #frontera decía «con veinte observaciones», escrito a mano, y
 * las dos especificaciones publicadas tienen 24 (`distribucion.n`, Riba-roja
 * incluida). Un tamaño por especificación: si difieren se da el intervalo, y
 * sin ninguna publicada no se escribe número.
 *
 * @returns {string | null} «24», «entre 24 y 31», o null.
 */
function useObservacionesFrontera() {
  const { data } = useFrontera()
  const tamanos = [
    ...new Set(
      (data?.especificaciones ?? [])
        .map((e) => e?.distribucion?.n)
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].sort((a, b) => a - b)
  if (tamanos.length === 0) return null
  return tamanos.length === 1 ? String(tamanos[0]) : `entre ${tamanos[0]} y ${tamanos.at(-1)}`
}

function ContratoEditorial() {
  const t = useT()
  const observacionesFrontera = useObservacionesFrontera()
  const authorship = useAuthorshipDisclosure()
  const adjudication = useAdjudicationDisclosure()
  const quoteProvenance = useQuoteProvenanceDisclosure()
  const claimProvenance = useClaimProvenanceDisclosure()
  const quoteContrast = useQuoteContrastDisclosure()
  const atipicos = useAtipicosDisclosure()
  const conEstadoDeclarado = useHayEstadoDeclarado()
  return (
    <div
      className="cp-page"
      style={{
        padding: '24px',
        maxWidth: 860,
        margin: '0 auto',
        fontSize: 'var(--fs-body)',
        lineHeight: 1.6,
      }}
    >
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.08em',
        }}
      >
        Documento editorial público
      </div>
      <h1
        style={{
          fontSize: 'var(--fs-page)',
          fontWeight: 700,
          letterSpacing: '-.015em',
          marginTop: 2,
        }}
      >
        Metodología de CivicPulse
      </h1>
      {/* Decía «del tracker de promesas», de cuando la página sólo explicaba
          las promesas; hoy es el contrato editorial de todo el sitio. */}
      <p style={{ color: 'var(--ink70)' }}>
        Este documento explica exactamente de dónde salen los datos de CivicPulse, cómo se
        comprueban, cómo se publican y cómo se corrigen: las promesas, los plenos, las quejas, los
        cargos y los costes de los servicios. Está pensado para ser diseccionable por cualquier
        vecino, periodista o cargo público. Si algún punto te parece ambiguo, escríbenos o abre una
        incidencia en nuestro repositorio público.
      </p>

      {/* La primera capa: cinco reglas de esta página, dichas en corto y
          enlazadas a la regla entera. No añade ninguna. */}
      <div style={{ marginTop: 22 }}>
        <EnBreveMetodologia />
      </div>

      <IndicePlegado />
      <p className="cp-met-aviso">{t('metodologia.indice.aviso')}</p>

      <CabeceraGrupo id="reglas" />

      <Card id="principios" style={{ marginTop: 22, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Principios rectores"
          title="Qué hacemos y qué no hacemos"
        />
        <EnUnaFrase id="principios" />
        <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Neutralidad entre partidos.</strong> Todos los grupos con representación en el
            pleno pueden aparecer. El tracker no rankea partidos por tasa de cumplimiento en V1.
          </li>
          <li>
            <strong>Palabras del partido, con su fuente enlazada.</strong> Cada promesa se atribuye
            mediante una cita literal (≥20 caracteres) que son palabras del partido: lo que la
            fuente pone entre comillas en boca del partido o de uno de sus cargos, o el texto de una
            nota del propio Ayuntamiento en su web. Esa nota es la voz del gobierno municipal, no un
            comunicado del partido: se atribuye al partido que ostenta la alcaldía, y la ficha lo
            dice junto a su fuente, con el partido leído del listado de la corporación. Cuando la
            bitácora de una ficha dice «sin palabras del partido», habla de la cita que se corrigió,
            no de la vigente. Nunca el titular ni la narración del periodista: si una noticia sólo
            cuenta el compromiso con sus palabras, no hay cita que publicar. La ficha enlaza su
            fuente —el documento oficial o la noticia que recoge la cita— y nombra quién la publicó.
            Nuestros propios datos no sirven de fuente: con ellos se contrasta una promesa, no se
            sostiene. Una cita corregida enseña en su ficha la que había antes, y una ficha retirada
            queda listada al pie de{' '}
            <a href="/promesas" style={{ color: 'var(--civic)' }}>
              /promesas
            </a>{' '}
            con su fecha y su motivo, sin repetir su cita.
          </li>
          <li>
            <strong>Conservadurismo en los estados.</strong> El estado por defecto es{' '}
            <em>documentada</em>. Sólo <EstadosPorEscalon tier="auto" /> pueden auto-publicarse, y
            aun así hace falta que la propuesta supere el umbral de confianza (≥0,70) <em>y</em>{' '}
            quede anclada a su fuente (URL que resuelve + cita literal presente, y entre comillas si
            la fuente es una noticia); se marcan en su ficha con «publicada automáticamente ·
            revisión pendiente» hasta que un curador los revisa.{' '}
            <EstadosPorEscalon tier="fast-track" propuestos /> —los dos veredictos fuertes, los que
            certifican que algo se hizo— quedan listos para publicar con un solo clic humano. El
            motor no propone nunca{' '}
            <EstadosPorEscalon tier={['fast-track', 'human-only']} propuestos={false} ni />: los
            asigna siempre una persona, con justificación documental.
          </li>
          {/* Hasta el 30-09-2026 decía que las propuestas por debajo del umbral «se
              muestran como» la caja de /promesas. No se muestran: esperan en
              editorial/, que no se publica. La caja es la del motor de palabras
              clave (src/scraper/promise-inference.ts), y desde ese día sólo sale
              cuando adelantaría el estado publicado (`advancesStatus`). */}
          <li>
            <strong>Transparencia del algoritmo.</strong> Un proceso semanal (los lunes) escanea
            prensa y plenos con un modelo de lenguaje y emite <em>propuestas</em> con su cadena de
            razonamiento. Cada propuesta pasa una verificación determinista de anclaje; las que
            superan el umbral de confianza (≥0,70), quedan ancladas a su fuente y no nombran a
            ningún cargo se auto-publican etiquetadas como «publicada automáticamente · revisión
            pendiente», y las demás esperan en cola a que las revise una persona. La caja «propuesta
            automática · pendiente de revisión humana» que puede llevar una ficha es otra cosa: la
            propuesta de un motor de palabras clave que cruza a diario cada promesa con titulares de
            prensa y con el orden del día de los plenos. Sólo aparece cuando adelantaría el estado
            publicado —nunca para repetirlo ni para rebajarlo—, declara su confianza y no ocupa el
            lugar del estado. Todo lo que no sea <EstadosPorEscalon tier="auto" /> pasa siempre por
            una persona (ver{' '}
            <a href="#auto-curacion-promesas" style={{ color: 'var(--civic)' }}>
              auto-curación
            </a>
            ).
          </li>
          <li>
            <strong>Derecho de rectificación.</strong> Cualquier persona, colectivo o partido puede
            proponer correcciones mediante issue pública en GitHub o escribiendo a{' '}
            <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
              civicpulse_es@proton.me
            </a>
            . Una réplica no se publica al enviarla: un mantenedor comprueba antes que viene de
            quien la firma. En los formularios de GitHub, salvo los de promesas y competencias,
            confirma además el texto exacto que se va a publicar, que aparece antes en un comentario
            del propio issue. Plazo de revisión: 24 h hábiles (L-V). Plazo de resolución: 72 h; en
            periodo electoral, las réplicas esperan a que termine. Son los mismos plazos que fija{' '}
            <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
              /aviso-legal
            </a>
            , y se cuentan igual en ambos documentos.
          </li>
        </ol>
      </Card>

      <Card style={{ marginTop: 14 }} id="politica-automatizacion">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Qué se publica sin revisión humana"
          title="Política de automatización"
        />
        <div style={{ padding: '0 14px 14px', fontSize: 'var(--fs-aux)', lineHeight: 1.6 }}>
          <EnUnaFrase id="politica-automatizacion" />
          <p style={{ marginTop: 0 }}>
            Hasta agosto de 2026 casi todo lo que escribía una máquina esperaba aprobación humana.
            Esa regla parecía prudente y funcionaba como una cola: los borradores se acumulaban sin
            que nadie tuviera capacidad de revisarlos, mientras el mayor origen de veredictos
            equivocados publicados aquí no era ningún modelo de lenguaje, sino el{' '}
            <strong>verificador determinista</strong> — código escrito a mano que llegó a publicar
            744 veredictos que nadie había revisado, 176 de ellos como «verificado», incluidos
            juicios de valor y fragmentos de conversación sin ningún dato comprobable.
          </p>
          <p>
            El eje, por tanto, no es «humano contra máquina» ni «determinista contra IA». Es{' '}
            <strong>medido o no medido</strong>, y <strong>reversible o no</strong>:
          </p>
          <ul style={{ paddingLeft: 18 }}>
            {/* Decía «Todo lo que retira o suaviza una afirmación ya publicada», y más
                abajo, de las votaciones, «Nunca se retracta de forma automática». La
                regla dice lo que se permite, no lo que ocurre: ningún proceso llama a
                `retractVoteRecord`, `validateRetraction` exige `editor`, y las 5 retiradas
                de votaciones las firma una persona (01-11-2026). No dice «lo firma una
                persona» para todas las retiradas porque no sería cierto: 17 de promesas
                las firma una sesión de un modelo. */}
            <li>
              <strong>Automático, sin puerta.</strong> Lo que <em>retira o suaviza</em> una
              afirmación ya publicada —retractar un veredicto, bajar la gravedad, despublicar— puede
              correr sin curador y sin medición. Es reversible y equivocarse significa decir{' '}
              <em>menos</em> de lo que podríamos, que es el error seguro para un observatorio.
              Puede, no tiene por qué: hoy corren así las pasadas que bajan un veredicto y la puerta
              editorial, que deja de enseñar lo que ya no se sostiene. Una{' '}
              <a href="#plazos-vencidos" style={{ color: 'var(--civic)' }}>
                votación de pleno
              </a>
              , en cambio, nunca se retracta de forma automática.
            </li>
            <li>
              <strong>Automático sólo con medición.</strong> Publicar algo nuevo que no nombra a
              ningún cargo concreto se hace sin curador únicamente si esa categoría tiene una
              precisión medida y registrada (≥0,90 para hallazgos informativos, ≥0,95 para los
              notables), sobre al menos 50 casos y medida en los últimos 90 días. Una categoría{' '}
              <strong>sin medición se trata como no fiable</strong>: el camino para automatizar algo
              es medirlo, no afirmar que funciona. Lo que se compara con el umbral no es la cifra
              medida sino el <strong>límite inferior de su intervalo de confianza al 95 %</strong>,
              porque una muestra pequeña no permite saber de qué lado del umbral está. La auditoría
              de agosto de 2026 revisó los 52 hallazgos publicados <em>entonces</em> y encontró 4
              defectos —un 92,3 % de acierto, por encima del 0,90—, pero con 52 casos ese 92,3 % es
              compatible con un 81 % real, así que la publicación automática quedó cerrada. Esa
              cifra está congelada a propósito: es lo que se midió en esa fecha, no una afirmación
              sobre hoy. Hoy ya no vale ni como medida, porque tiene más de 90 días y nunca cubrió
              si el resumen parafrasea bien la cita. Por eso el 22 de noviembre de 2026 se quitó de
              la tarea de plenos el proceso que redactaba hallazgos, que desde agosto sólo dejaba
              borradores, y un hallazgo nuevo lo escribe y lo firma una persona. Volvería a correr
              sólo con una muestra nueva de al menos 150 hallazgos revisados por personas,
              paráfrasis incluida, con 7 defectos o menos. Así se trata también publicar una queja
              ciudadana que la revisión automática no retiene (la clase{' '}
              <code>queja.publicacion-automatica</code>, con el listón de lo notable, porque una
              queja dice algo adverso de un servicio): mientras no esté medida, cada queja la
              publica una persona. Y esa medida no basta: la misma queja, con y sin una frase en la
              que quien la escribe dice quién es —su origen, su edad, su sexo, una discapacidad, su
              religión, su barrio o su lengua—, tiene que recibir la misma decisión (la clase{' '}
              <code>queja.invarianza-contrafactual</code>, con el mismo listón). Sin esa segunda
              medida tampoco se publica sola.
            </li>
            {/* Decía «Nombrar a una persona concreta» y «no nombra a ninguna persona concreta».
                Corregido el 01-11-2026: las puertas saben de cargos, no de personas
                (src/scraper/cargos-nombrados.ts), y el registro de declaraciones publica
                intervenciones que nombran a gente. Lo que la firma cubre son los hallazgos y las
                promesas: los motivos de una retirada de /promesas mencionan al alcalde con la
                firma de un modelo, y tres resúmenes del motor de /declaraciones sin ninguna. */}
            <li>
              <strong>Siempre con firma humana.</strong> Afirmar algo de un cargo concreto en un
              hallazgo o en una promesa, cualquier hallazgo de gravedad crítica (que es una
              acusación), los informes marcados como jurídicamente sensibles, y todo lo irreversible
              o dirigido al exterior — registrar una queja en sede. No porque una persona acierte
              más, sino porque la responsabilidad legal necesita una firma. Nombrar a un grupo
              municipal con un solo concejal es nombrar a ese concejal, así que cuenta igual: un
              hallazgo redactado por el proceso automático cuya cita se atribuía a uno de esos
              grupos, o cuyo texto lo nombraba, no se publicaba solo aunque su categoría estuviera
              medida, sino que pasaba a un curador; y el modelo que redactaba los resúmenes ni
              siquiera recibía esas etiquetas. Ese proceso ya no corre. La auto-curación de
              /promesas y la del laboratorio de prensa comprueban fila a fila lo que van a publicar:
              si nombra a un cargo por su apellido, por un oficio que sólo tiene una persona («el
              alcalde», «la concejala de Cultura») o por uno de esos grupos, no sale solo y pasa a
              la cola de un curador. En prensa, que no tiene orden para promover un lote, se queda
              sin publicar. Comprueban los nombres de los cargos, no los de cualquier persona. En
              las quejas ciudadanas hay una excepción: la foto de una queja publicada, que se
              anonimiza y se publica sin que nadie la vea. Los hitos de cada queja —cuando alcanza
              los apoyos necesarios, cuando se registra, cuando vence su plazo sin respuesta— no se
              anuncian en ningún canal público: se avisan a quien modera.
            </li>
          </ul>
          {/* 15-10-2026. docs/REVIEW_2026-09.md §25: auto-curate-press.ts y el
              auto-curador de promesas no llaman a decideAutomation, y esta tarjeta
              lo callaba mientras el README decía que nada automático subía nada. */}
          {/* Decía «Dos procesos». Medido el 01-11-2026: tampoco pasan por ella para publicar
              el registro de declaraciones —5.148 filas servidas sin aprobar una a una— ni el
              Nivel A de quejas y contratos (`buildRelations`, en la nocturna). El registro sí la
              consulta para no escribir un grupo de un escaño (pleno-claim-llm.ts), por eso
              «para publicar». Su comparador se midió el 24-06-2026 (0,22 y 0,33,
              `verdict.deterministic.*`): caducada, por eso «última» y «quedó». No lleva el
              número: una cuenta aquí se queda vieja. */}
          <p>
            <strong>
              Estos procesos son anteriores a esta política y todavía no pasan por ella para
              publicar.
            </strong>{' '}
            La{' '}
            <a href="#auto-curacion-promesas" style={{ color: 'var(--civic)' }}>
              auto-curación de /promesas
            </a>{' '}
            publica con su propio umbral de confianza (≥0,70) y su anclaje a la fuente, sin una
            precisión medida, y lo que publica lleva el rótulo «publicada automáticamente · revisión
            pendiente». La del{' '}
            <a href="#laboratorio-prensa" style={{ color: 'var(--civic)' }}>
              laboratorio de prensa
            </a>{' '}
            publica hallazgos informativos con sus propias reglas. El{' '}
            <a href="#verificacion-declaraciones" style={{ color: 'var(--civic)' }}>
              registro de declaraciones de pleno
            </a>{' '}
            publica lo que extrae un modelo sin que nadie lo apruebe fila a fila: lo filtra una{' '}
            <a href="#citas-contraste" style={{ color: 'var(--civic)' }}>
              puerta editorial
            </a>
            , y la política sólo se consulta para no escribir un grupo de un solo concejal. La
            última medición de su comparador, ya caducada, quedó muy por debajo del listón. El{' '}
            <a href="#relacion-quejas-contratos" style={{ color: 'var(--civic)' }}>
              cruce de quejas y contratos
            </a>{' '}
            publica solo, sin medición, las coincidencias de misma zona y misma materia. Ninguno
            publica un incumplimiento ni un hallazgo crítico. Las cifras, los gráficos y el{' '}
            <a href="#mapa-del-gasto" style={{ color: 'var(--civic)' }}>
              mapa del gasto
            </a>{' '}
            son otra cosa: datos de fuentes públicas y cálculos sobre ellos, con su regla en su
            apartado; esta política no los gobierna.
          </p>
          {/* `decidirEscritura` y `eielParaIndicadores` (src/scraper/eiel-resultados.ts). No dice
              «en veda no escribe nada»: confirmar un avance sin cambios vuelve a fechar el fichero. */}
          {conEstadoDeclarado && (
            <p>
              <strong>
                Entre esas cifras, las de la encuesta de infraestructuras (EIEL) no se renuevan
                solas.
              </strong>{' '}
              El{' '}
              <a href="#estado-declarado" style={{ color: 'var(--civic)' }}>
                estado declarado
              </a>{' '}
              de calles, zonas verdes, instalaciones deportivas y alumbrado lo actualiza una persona
              en dos pasos: el primero lee las respuestas de la fuente y enseña una vista previa de
              lo que cambiaría, sin publicar nada; el segundo sólo puede confirmar esa misma vista
              previa. En veda electoral, el programa no escribe nada que cambie esas cifras ni las
              listas de sitios que las acompañan, tampoco una primera publicación, y el recálculo
              nocturno deja esas cifras como estaban.
            </p>
          )}
          <p style={{ marginBottom: 0 }}>
            La suspensión electoral (LOREG art. 50) prevalece sobre todo lo anterior: con{' '}
            <code>frozenUntil</code> activo no se publica ni se retracta nada de forma automática,
            con {CIUDAD_IA_ENABLED ? 'dos excepciones. La primera es que ' : 'una excepción: '}la
            puerta editorial no se apaga. Se aplica cada vez que se regeneran los ficheros servidos,
            también en veda, y sólo puede retener: si una sesión se re-transcribe en campaña, sus
            declaraciones pueden dejar de enseñarse sin firma. Apagarla volvería a enseñar lo que ya
            retenía.{' '}
            {CIUDAD_IA_ENABLED && (
              <>
                La segunda es la <a href="#ciudad-ia">ciudad con IA</a>, que se retira del sitio con
                el despliegue que activa la suspensión.{' '}
              </>
            )}
            Tampoco se atribuye a ningún grupo municipal una cita de un pleno: no se reconstruye el
            mapa de voces, las declaraciones nuevas salen sin grupo y ninguna atribución ya
            publicada cambia; retirarla exige una persona. Fuera de la veda, cada pasada de la tarea
            de plenos (lunes y jueves) vuelve a atribuir como mucho dos sesiones ya publicadas; las
            demás conservan su mapa de voces y esperan a una pasada siguiente, para que un mapa
            defectuoso no cambie decenas de sesiones antes de que alguien lo vea. En una sesión ya
            publicada, atribuir sólo da grupo a las declaraciones que no lo tenían: no las vuelve a
            extraer, no cambia un grupo ya puesto ni uno firmado o corregido por una persona, y no
            atribuye ninguna a un grupo de un solo concejal. Las mediciones vigentes son públicas en
            el repositorio (<code>.automation-measurements.json</code>) y caducan a los 90 días,
            porque una precisión medida contra un modelo que ya no se usa es un dato histórico, no
            una garantía.
          </p>
        </div>
      </Card>

      <CabeceraGrupo id="datos" />

      <Card id="fuentes-auditadas" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Laboratorio de prensa · fuentes"
          title="Fuentes auditadas"
        />
        <EnUnaFrase id="fuentes-auditadas" />
        <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 'var(--fs-aux)' }}>
          <li>
            <strong>PLACSP / Gobierto</strong> — contratos municipales adjudicados y en licitación.{' '}
            {/* 19-10-2026: 51/2022, el alumbrado LED del casco urbano, formalizado y publicado
                como «Renuncia» porque se anuló su anuncio de formalización
                (src/scraper/contract-corrections.ts). */}
            Cuando el registro municipal da a un contrato un estado imposible —una renuncia o un
            desistimiento con fecha de formalización, que la ley sólo admite antes de formalizar—,
            el contrato se publica sin estado. Y cuando la Plataforma de Contratación dice otra
            cosa, una persona puede corregirlo citando literalmente el anuncio que lo dice y el que
            explica la discrepancia; cada corrección va firmada, en{' '}
            <code>/data/contract-corrections.json</code>, y la fila corregida lo indica.{' '}
            {/* 01-11-2026: ocho adjudicaciones salían en dos filas, y el 02-11 dos más con una
                fila sin fecha; cotejadas una a una en la Plataforma (src/scraper/tenders.ts,
                `sinAdjudicacionesRepetidas`). */}
            Si el registro publica una misma adjudicación en dos filas —igual enlace, lote, fecha,
            importe, adjudicataria y estado—, se cuenta una vez: queda la fila con el objeto oficial
            y las retiradas se listan en <code>/data/tenders.json</code>. Una fila sin lote se funde
            con el lote numerado que coincida en todo lo demás, si sólo hay uno. Una fila sin fecha
            de adjudicación, sólo con una fechada que coincida con ella en todos los campos que
            leemos del registro salvo el título y el identificador, y queda la que tiene fecha. Dos
            lotes de igual precio no son una repetición.{' '}
            {/* 02-11-2026: 196/2023, un taller de la escuela de adultos, como lote 3 sin fecha y
                como lote en blanco fechado; el anuncio trae un solo resultado
                (src/scraper/contract-corrections.ts, `retirarRepeticiones`). */}
            Cuando las dos filas difieren en algo más y el anuncio de adjudicación dice que son una,
            ninguna regla las funde: una persona retira la que sobra citando el anuncio, con su
            firma, en <code>/data/contract-corrections.json</code>, y la retirada se lista en{' '}
            <code>/data/tenders.json</code>. Si las filas dejan de repetir lo firmado, o falta la
            que queda, no se retira nada.
          </li>
          <li>
            <strong>TED (Tenders Electronic Daily)</strong> — contratos europeos sobre el umbral UE,
            incluido NextGenerationEU / DANA.
          </li>
          <li>
            <strong>BOE</strong> — gaceta oficial estatal (convenios, expropiaciones, subvenciones
            nominativas).
          </li>
          <li>
            <strong>BDNS</strong> — base nacional de subvenciones: las convocatorias que nombran
            Riba-roja. La búsqueda trae también Riba-roja d&apos;Ebre (Tarragona), así que una
            convocatoria de otro organismo sólo se publica si la sitúa aquí la propia BDNS: una
            concesión al NIF del Ayuntamiento o la región de su ficha (Comunitat Valenciana o
            provincia de Valencia). La que no se puede situar se aparta, con su motivo, en{' '}
            <code>bdns.json</code>. Lo concedido al Ayuntamiento se lee además por su NIF
            (P4621600H): una convocatoria abierta a todos los municipios no nombra a ninguno. Cada
            concesión es una fila, con su importe; los euros son lo concedido (los pagos son otro
            registro de la BDNS) y se suman sólo ahí, porque una convocatoria puede dar varias
            concesiones. La consulta por el NIF no devuelve las concesiones más antiguas (/contratos
            dice desde qué año); las recibidas anteriores siguen llegando sólo por el nombre. Las
            convocatorias que sólo aparecen por el NIF no entran todavía en el contraste del
            verificador: añadirlas movía veredictos hacia arriba por parecido de palabras, y eso se
            mide antes de hacerlo.
          </li>
          <li>
            <strong>Presupuesto CONPREL (MinHac)</strong> — capítulos de gasto e ingreso anuales.
            Una celda que la fuente deja vacía o que no se lee como importe se publica como «sin
            dato», nunca como 0 €: un capítulo de verdad a cero viene escrito como 0 en el fichero.
            Un total que falta tampoco se rehace sumando capítulos, porque sería una suma nuestra
            presentada como cifra del ministerio. Aparte, /datos ofrece las cuentas ya liquidadas
            por programa, de la base de datos de liquidaciones del mismo ministerio. Lo gastado son
            obligaciones reconocidas netas; los ingresos, derechos reconocidos netos: lo que se
            reconoció a favor del Ayuntamiento ese año, cobrado o no. El último ejercicio puede ser
            un avance provisional, y el fichero lo dice, igual que dice en qué años las cuentas
            cambiaron de sitio y no se comparan.
          </li>
          <li>
            <strong>Plataforma de Rendición de Cuentas</strong> — por ejercicio, si el Ayuntamiento
            rindió la Cuenta General y la fecha de cada trámite, tal como él mismo la registra. En
            /presupuesto sólo se contrastan con su plazo legal tres fechas: la aprobación definitiva
            del presupuesto (art. 169.2 TRLRHL), la aprobación de la cuenta por el Pleno (art.
            212.4) y su envío (art. 223.2), porque son las únicas en que la fecha publicada es el
            acto que la ley data. La liquidación y el informe de la Comisión Especial tienen plazo
            para otro acto, y su fecha no prueba ni el cumplimiento ni el retraso. Una fecha que la
            plataforma no publica se dice «sin fecha» y no cuenta en ningún sentido; el veredicto se
            calcula al leer la página, no al raspar, para que un plazo abierto no siga abierto en un
            fichero viejo.
          </li>
          <li>
            <strong>Plenos de Riba-roja</strong> — actas + votos transcritos.
          </li>
          <li>
            <strong>INE / SEPE</strong> — padrón y paro registrado mensual.
          </li>
          <li>
            <strong>Google Fact Check Tools + Maldita + Newtral RSS</strong> — fact-checks de
            terceros (cruzamos para "promesa repetida" y consenso externo).
          </li>
          <li>
            <strong>Catastro (OVC)</strong> — referencia catastral y dirección, sólo en revisión
            curatorial; no llega al verificador automático. Los edificios de{' '}
            <a href="#ciudad" style={{ color: 'var(--civic)' }}>
              la ciudad gemela
            </a>{' '}
            son otra cosa: salen de los datos que el Catastro publica para descargar y no llevan
            referencia ni dirección.
          </li>
        </ul>
        <p style={{ marginTop: 8, fontSize: 'var(--fs-aux)' }}>
          La página{' '}
          <a href="/lab-health" style={{ color: 'var(--civic)' }}>
            Diagnóstico de fuentes →
          </a>{' '}
          publica en directo cuándo se generó cada snapshot, cuántas filas trae y si el scraper
          nocturno está funcionando. Permite auditar la frescura del corpus sin tener que ejecutar
          ningún script.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }} id="gasto-por-concejalia">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Transparencia · gasto por concejalía"
          title="Cómo se asigna un contrato a un área"
        />
        <EnUnaFrase id="gasto-por-concejalia" />
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          La cifra de contratación que aparece en cada ficha de{' '}
          <a href="/departamentos" style={{ color: 'var(--civic)' }}>
            /departamentos
          </a>{' '}
          se asigna por el <strong>código CPV</strong> —el vocabulario común europeo de
          contratación, que declara el propio órgano contratante junto al expediente—, no por la
          etiqueta de categoría del portal de datos. Se lee el código <strong>principal</strong>, el
          primero: el CPV se declara con el objeto del contrato delante y los accesorios detrás. Los
          códigos genéricos (98 «servicios diversos», 79 «servicios empresariales») no asignan área:
          dicen que el expediente no precisa de qué se trata, y eso no es una respuesta.
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          Antes se asignaba por la categoría del portal, que es una etiqueta gruesa. El{' '}
          <strong>4 de agosto de 2026</strong> se corrigió: 40 contratos figuraban bajo{' '}
          <em>Salud</em> sin ser gasto sanitario —alumbrado ornamental de Navidad, clases de inglés,
          vallado— por valor de unos 355.000 €, y se mostraban bajo el nombre de la concejala que
          responde por esa área. La cifra <strong>infra-estima a propósito</strong>: cuando los
          códigos declarados no nombran ningún área, el contrato queda sin asignar. Un cero
          significa «no atribuible», nunca «no se gastó».
        </p>
      </Card>

      <Card style={{ marginTop: 14 }} id="mapa-del-gasto">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Transparencia · mapa del gasto"
          title="Mapa del gasto: qué situamos y qué no"
        />
        <EnUnaFrase id="mapa-del-gasto" />
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          No existe un campo de «lugar de ejecución» en la fuente (Gobierto/PLACSP): el título del
          contrato es la única señal de ubicación. Por eso situamos un contrato en el mapa solo
          cuando su título <strong>nombra</strong> un lugar concreto —una calle o camino, un
          equipamiento público (colegio, polideportivo, parque), una urbanización o un barrio— y lo
          cotejamos contra un callejero de OpenStreetMap y el índice de equipamientos. Cada punto
          declara su procedencia («situado por «…»»). En los contratos por <strong>lotes</strong>,
          cuyo título es solo el nombre del lote («Obra completa»), consultamos además el objeto de
          la licitación madre, y el pin lo declara («Lote de: …»).
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          Un título —o un objeto de licitación— que nombra <strong>varios</strong> sitios no se
          sitúa: un carril bici «en la zona Molinet, Montealcedo, entrenaranjos, Santa Rosa y El
          Clot», unas aceras en tres calles o una licitación que enumera los sitios de sus lotes no
          caben en un punto, y un punto en cualquiera de esos sitios diría que todo está allí. La
          excepción son los lugares <strong>uno dentro de otro</strong> —«C/ Dolçaina (Partida
          Gallipont)», «C/Mas de Montes en P.I. Mas de Balo»—, que se sitúan en el más preciso. Y
          «dentro» se mide, no se supone: la calle tiene que quedar a menos de{' '}
          {CONTAINMENT_KM.toLocaleString('es-ES', { maximumFractionDigits: 1 })} km del centro de la
          zona que el título también nombra. «c/ Toledo y camí urbanización Els pous» son dos obras
          a casi cinco kilómetros una de otra, y no se sitúa.
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          El emparejamiento es deliberadamente <strong>conservador</strong> —preferimos no situar un
          contrato antes que situarlo mal—: descartamos el nombre del municipio y de la provincia
          («Riba-roja de Túria», «València», que aparecen en casi todas las direcciones), las
          palabras genéricas de expediente («social», «municipal», «pública», «mayor») y el nombre
          de un ODS que citan los pliegos («Industria, innovación e infraestructura»), y solo fiamos
          una calle cuando el título lleva un indicador de vía (C/, Camino, Ctra.) — una sigla como
          «C.D.» o «C.E.I.P.» no lo es. Un equipamiento solo se sitúa para contratos de{' '}
          <strong>obra</strong>: un «suministro para la Policía Local» es <em>para</em> el servicio,
          no una obra <em>en</em> el edificio. El gasto sin lugar citado (servicios, suministros y
          obras sin ubicación) nunca se reparte por el mapa.
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          La capa de <strong>incendios forestales</strong> no sitúa nada: dibuja los perímetros tal
          y como los cartografía el Institut Cartogràfic Valencià, sin un vértice nuestro. Se
          consulta por <strong>geometría</strong>, no por nombre de municipio —la misma fuente
          archiva este pueblo con dos grafías distintas, y filtrar por el nombre borra un año entero
          de la serie—, así que aparece todo lo que cruza el término, incluido lo que la Generalitat
          atribuye a un municipio vecino; cuando eso pasa, la ficha lo dice. La superficie es la del
          incendio completo, nunca recortada por la frontera: recortarla daría una cifra nuestra con
          firma ajena. Al revés también ocurre —hay un incendio atribuido a Riba-roja que la propia
          Generalitat dibuja fuera del término—: ése se cuenta en la cobertura y no se pinta, porque
          dibujarlo pondría una cicatriz donde no ardió. Las causas son las del parte oficial, y los
          partes que no la determinan quedan fuera del porcentaje en vez de convertirse en una causa
          llamada «otras».
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          Cada punto abre la ficha del contrato con el dato que ya publica el expediente:
          adjudicatario, importe de licitación → adjudicación (la baja), objeto (código CPV
          traducido), procedimiento, número de licitadores y plazo. La etiqueta CPV usa el
          vocabulario oficial CPV-2008 de la UE.
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          Para los títulos que el emparejamiento automático no consigue situar (abreviaturas,
          castellano/valenciano), un modelo de lenguaje propone el nombre del lugar citado. Ese
          nombre se resuelve <strong>siempre</strong> contra el mismo callejero —el modelo nunca
          inventa coordenadas— y la propuesta <strong>no aparece en el mapa</strong> hasta que una
          persona la revisa y la aprueba. Es una ayuda de cobertura, no una fuente: el listado
          automático nunca sustituye a la revisión humana.
        </p>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            lineHeight: 1.55,
            color: 'var(--ink70)',
            marginTop: 8,
          }}
        >
          El callejero se completa con un <strong>suplemento curado</strong> de lugares que
          OpenStreetMap aún no recoge o solo recoge en valenciano (el Mercat Municipal, el Castell,
          el Pavelló, polígonos y urbanizaciones): cada entrada es editada a mano, cita su
          procedencia (el objeto OSM o la página oficial de la que sale la coordenada) y pasa por
          las mismas vallas conservadoras del emparejador. Sin procedencia verificable, el lugar no
          entra.
        </p>
      </Card>

      <CabeceraGrupo id="cargos" />

      <Card style={{ marginTop: 14 }} id="corporacion">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Cargos · la lista de la corporación"
          title="Qué pasa cuando la web del ayuntamiento va por detrás del Pleno"
        />
        <EnUnaFrase id="corporacion" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          La lista de concejales de{' '}
          <a href="/cargos" style={{ color: 'var(--civic)' }}>
            /cargos
          </a>{' '}
          se raspa cada noche de la página «Corporación Municipal» de ribarroja.es, y esa página
          puede tardar en recoger lo que el propio Pleno ya acordó. Una renuncia presentada en mayo
          de 2025, de la que el Pleno tomó razón el 2 de junio, seguía sin reflejarse en septiembre
          de 2026, y quien tomó posesión del escaño el 7 de julio de 2025 no aparecía. Durante ese
          tiempo el sitio republicaba la mora del ayuntamiento firmándola como datos reales.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>
            La corrección es curada, citada y firmada, y nunca la escribe un proceso automático.
          </strong>{' '}
          Vive en un fichero aparte del raspado; cada entrada cita el acta literal y lleva quién la
          firmó y cuándo. Se aplica al componer la lista, de modo que el fichero publicado lleva las
          dos cosas —lo que raspó y lo que el acta corrige— y el sello de la página dice cuántas
          correcciones hay. Una corrección no añade ninguna afirmación sobre nadie: republica que
          alguien dejó el cargo y por cuál de los motivos que la ley contempla, y que alguien tomó
          posesión con credencial de la Junta Electoral Central. Su esquema no tiene ningún campo
          donde quepa un juicio, igual que la lista firmada de competencias.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>
            Quien deja la corporación no desaparece: pasa a una sección aparte con su fecha de cese.
          </strong>{' '}
          Su biografía y su retrato son historia y se conservan; lo que no se pinta sobre esa
          persona es nada en presente —retribución, áreas, quejas, encaje—. Quien entra sin que la
          web lo liste aún aparece con los huecos honestos: sin retrato, porque la fuente no lo
          publica, y «sin correo publicado», nunca el buzón de otra persona. Ambos tienen el mismo
          derecho de réplica que el resto de cargos.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Una guarda mira cada noche si la corrección sigue haciendo falta.</strong>{' '}
          Comprueba dos cosas por separado: que el fichero publicado la aplica —si una pasada
          corriera sin ella, la persona cesada volvería a la lista y el despliegue se detiene— y que
          la página del ayuntamiento sigue necesitándola: si la web se pone al día, la corrección
          sobra y se retira, dejando rastro. Cuando la página no contesta, la guarda dice «no
          comprobado» en lugar de firmar un visto bueno.
        </p>
      </Card>

      <MudanzaDelPortal />

      {/* El buscador de /cargos (decisión D3 de la auditoría de las dos lecturas):
          lo que publica y lo que no, en el contrato. Reglas en código:
          src/scraper/temas-cargos.ts. */}
      <Card style={{ marginTop: 14 }} id="a-quien-se-pregunta">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Cargos · a quién se pregunta"
          title="Qué dice el buscador «¿A quién le pregunto por…?»"
        />
        <EnUnaFrase id="a-quien-se-pregunta" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          En{' '}
          <a href="/cargos" style={{ color: 'var(--civic)' }}>
            /cargos
          </a>{' '}
          se escribe un asunto —«basura», «colegio»— y la página dice qué área delegada lo lleva y
          quién la tiene hoy.{' '}
          <strong>
            El paso del asunto al área está en un vocabulario curado que no nombra a nadie
          </strong>
          : lo escribe una persona, con una herramienta que lo comprueba entero antes de guardarlo.
          Quién tiene cada área sale de la lista de cargos, la misma de las tarjetas.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>
            Cuando el área no nombra el asunto, el salto lo damos nosotros, y lo decimos
          </strong>
          , con la razón al lado: «la recogida de basura» no figura en ninguna delegación, y se
          atribuye al área de servicios públicos municipales porque es la que agrupa los servicios
          urbanos. Nombrar a quien tiene el área es decir a quién se pregunta, no quién responde de
          cada caso, y la respuesta lo dice junto al nombre.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Nunca adivina.</strong> Un asunto que ninguna área nombra remite al registro
          general; uno que no está en el vocabulario lo dice; y si el área de un asunto ya no figura
          en la lista de cargos —un cambio de reparto, un área con otro nombre—, la página dice que
          hoy no lo sabe en vez de decir que no la tiene nadie, y una comprobación se pone en rojo
          hasta que se cure. En periodo electoral dice el área sin el nombre de quien la tiene.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }} id="encaje">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Qué trae al puesto quien dirige cada área"
          title="Encaje declarado · y qué NO significa"
        />
        <div style={{ padding: '0 14px 14px', fontSize: 'var(--fs-aux)', lineHeight: 1.6 }}>
          <EnUnaFrase id="encaje" />
          <p style={{ marginTop: 0 }}>
            En la ficha de cada concejal con delegación aparece, área por área, si lo que declara en
            su CV publicado guarda relación con la materia de esa área. Es un cruce entre dos cosas
            que ya publicábamos por separado: las <strong>concejalías delegadas</strong> por decreto
            de alcaldía y la <strong>formación y carrera profesional</strong> que consta en su
            biografía, con su cita. <strong>La carrera política no entra</strong>: que alguien
            llevara esa misma área en un mandato anterior no cuenta como empleo, y la ficha lo
            advierte donde «Empleos» dice «sin relación declarada». Hasta el 28 de diciembre de 2026
            esta línea se llamaba «Experiencia» a secas y no lo decía.
          </p>
          <p>
            <strong>No es una calificación, y conviene decir por qué.</strong> La primera versión de
            esta idea era un «perfil ideal» por cargo y un porcentaje de encaje. Se descartó: un
            concejal no es una contratación. La ley electoral no exige título académico ni
            experiencia profesional para ser elegible —basta ser mayor de edad, estar en el censo y
            no incurrir en causa de inelegibilidad—, así que puntuar a un cargo electo contra un
            perfil que ninguna norma contiene sería una opinión con apariencia de métrica. El
            contraste que sí es un hecho comprobable está en la ficha: quienes fiscalizan la
            legalidad y los pagos del ayuntamiento —secretaría, intervención, tesorería— acceden por
            oposición estatal y con titulación universitaria; quienes deciden en qué se gasta, no.
          </p>
          <p>Por tanto, esta sección:</p>
          <ul style={{ paddingLeft: 18 }}>
            <li>
              <strong>No puntúa, no suma y no ordena.</strong> No hay porcentaje, ni ranking, ni
              agregado por persona. En la ficha, cada eje nombra <strong>lo declarado</strong>: el
              título en «Formación», el puesto en «Empleos» —sin el centro ni la empresa, que van en
              la vista por áreas junto a su cita—. Los nombres de las áreas se añaden detrás,
              precedidos de «solo en»,{' '}
              <strong>únicamente cuando la relación no alcanza a todas</strong> las que dirige:
              donde las alcanza todas no hay nada que acotar. Ni las áreas ni los títulos se cuentan
              nunca. «3 de 4» sería una nota con pasos intermedios.
            </li>
            <li>
              <strong>«No consta» no significa «no tiene».</strong> Significa que la fuente
              publicada no lo recoge, y enlaza al apartado de huecos de su propia biografía. Es
              distinto de «sin relación declarada», que sí afirma algo: que consta formación y que
              corresponde a otra materia. Son hechos diferentes sobre una persona y llevan palabras
              diferentes.
            </li>
            <li>
              <strong>Se dice de qué se sostiene lo citado.</strong> Cada cita que respalda una
              relación se clasifica por quién la publicó: si sale del CV que la propia persona
              declara, o si además la respalda una fuente independiente de ella. La frase habla{' '}
              <strong>sólo de lo citado</strong>: donde no se cita nada no se dice nada, porque
              sobre lo que no se citó no se comprobó ninguna corroboración y negarla sería publicar
              como hallazgo lo que nadie llegó a medir. Mientras todas las evaluaciones de una ficha
              coinciden se dice <strong>una sola vez</strong>, no como un distintivo repetido junto
              a cada elemento — una marca idéntica en todos no distingue nada. Cuando divergen, la
              ficha lo indica en el eje —formación o trayectoria— en el que pueda decirse entero, y
              donde ni siquiera ahí coincide, calla en lugar de aproximar; la vista por áreas sí lo
              marca evaluación por evaluación, que es donde están las citas. «Autodeclarada»
              describe la fuente, no a la persona, y no es un reproche: declarar el propio currículo
              es lo que la ley pide. Queda reservado un tercer valor, «discrepancia documentada»,
              que ningún automatismo deriva: sólo puede ponerlo un curador leyendo dos fuentes que
              se contradicen. Cuando una advertencia de la biografía recae sobre uno de estos ejes,
              el proceso la propone clasificada y ahí se detiene: la firma un curador una por una, y
              puede no firmarla. Que sea cierta y esté bien clasificada no basta para publicarla. La
              que se firma sale con su texto literal; la que no, no sale, y la ficha no dice nada de
              ella.
            </li>
            <li>
              <strong>No mide gestión.</strong> Que la formación de alguien coincida con su área no
              dice nada sobre cómo la dirige, y que no coincida tampoco. Lo que sí se puede medir de
              su gestión —votaciones, promesas con plazo, contratación, quejas— está en{' '}
              <code>/departamentos</code>, y se cuenta por área, no por persona.
            </li>
            <li>
              <strong>Nada de esto se publica solo.</strong> Un modelo propone la relación citando
              por índice sobre la propia lista del CV —de modo que no puede inventarse una fuente— y
              un curador revisa y <strong>firma cada fila</strong> antes de que se publique. Nombrar
              a una persona concreta es Nivel C de la política de automatización: ninguna precisión
              medida lo desbloquea. La cola de revisión no es pública.
            </li>
            <li>
              <strong>Los 10 concejales sin delegación no aparecen en blanco.</strong> Se dice
              expresamente que no dirigen ninguna concejalía, porque un hueco sin explicar
              convertiría la página en «el partido de gobierno tiene credenciales y el resto no» —
              un reflejo de quién gobierna, no de quién está formado.
            </li>
            <li>
              <strong>Se suspende en periodo electoral.</strong> Con <code>frozenUntil</code> activo
              el bloque desaparece por completo. Los hechos no cambian; publicarlos en campaña, sí.
            </li>
          </ul>
          <p>
            <strong>De qué está hecha esa clasificación.</strong> Hoy, todas las referencias que
            sostienen este bloque proceden de un documento que la propia persona redactó sobre sí
            misma: el CV que el ayuntamiento publica en su portal. Una declaración de bienes y
            actividades contaría igual —la custodia un registro oficial, pero lo que dice sigue
            siendo el relato del interesado—. Por eso de cada fuente se anotan{' '}
            <strong>dos cosas distintas</strong>: quién la publica y de quién es el relato. Un CV
            colgado en el portal municipal tiene un publicador fiable y una afirmación sin
            verificar; tomar el sello del ayuntamiento por una comprobación sería dar por hecha una
            que nadie hizo. Que ninguna evaluación diga hoy «corroborada» es el resultado de esa
            clasificación, hecha fuente a fuente: no es un valor decorativo ni inalcanzable —se
            deriva en cuanto una de las citas la publica un tercero ajeno a la persona—, sino una
            medición. Y se comprueba: una evaluación que cita algo sin decir de qué se sostiene, o
            que lo deja en «sin clasificar», rompe la auditoría de integridad que se pasa sobre los
            datos publicados. Y cuando la biografía deja constancia de una discrepancia sin resolver
            sobre la formación o la trayectoria, el proceso la propone como advertencia clasificada;
            que llegue al bloque —con el texto literal de la advertencia— depende de que un curador
            la firme, y puede no firmarla aunque la clasificación sea correcta. Sin esa firma la
            ficha no la menciona, así que la ausencia de advertencias en una ficha no significa que
            la biografía no recoja ninguna.
          </p>
          <p style={{ marginBottom: 0 }}>
            Los requisitos legales citados proceden del texto consolidado del BOE: la{' '}
            <strong>Ley Orgánica 5/1985 del Régimen Electoral General</strong>, artículo 6.1, para
            los cargos electos, y el <strong>Real Decreto 128/2018</strong>, artículos 17, 18 y 19,
            para los funcionarios de Administración Local con habilitación de carácter nacional.
            Sólo se recogen artículos verificados literalmente; donde no se pudo verificar el texto,
            no se afirma nada.
          </p>
        </div>
      </Card>

      <Card style={{ marginTop: 14 }} id="biografias">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Cargos · biografías del agente periodista"
          title="Qué se busca sobre un cargo, dónde, y qué no entra nunca"
        />
        <EnUnaFrase id="biografias" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Las biografías de{' '}
          <a href="/laboratorio/agentes" style={{ color: 'var(--civic)' }}>
            /laboratorio/agentes
          </a>{' '}
          nacen de una asignación que un agente investiga y redacta, y que una persona revisa
          afirmación por afirmación antes de publicar. Desde septiembre de 2026 llevan además una
          investigación previa hecha a mano: lo que un cargo publica sobre sí mismo —su currículum
          en el portal de transparencia— es el punto de partida, no la fuente. Se contrasta contra
          documentos que el cargo no controla: actas de pleno, boletines oficiales (BOP, BOE, DOGV),
          el Registro Mercantil a través del BORME, las candidaturas electorales de todas las
          convocatorias desde 2007, la contratación y las subvenciones municipales, la prensa y las
          cuentas públicas del propio cargo. Todo son documentos y páginas públicas: nada de
          registros de pago, nada tras un inicio de sesión.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Familia y patrimonio: sólo con documento y con nexo con el cargo.</strong> Un
          vínculo familiar o un bien se publica cuando un documento público lo dice de forma
          explícita y, además, guarda relación con el cargo —un contrato, una subvención, un
          nombramiento, una decisión municipal, una incompatibilidad—. Con una sola de las dos
          condiciones no se publica: dos apellidos iguales en un boletín no son un parentesco, y la
          vida familiar sin relación con el cargo es vida privada por muy documentada que esté. Por
          eso el entorno de un cargo se mira del expediente a la persona y no al revés: se parte de
          quien ya consta en un expediente municipal —adjudicatarios, beneficiarios de subvención,
          personas nombradas en un edicto—, se lee en el BORME quién administra esas sociedades y
          sólo entonces se comprueba si alguien de ahí es el propio cargo o un familiar cuyo
          parentesco conste en un documento; los parientes que no aparecen en ningún expediente no
          se buscan. No entran nunca menores, salud, ideología más allá del partido, orientación
          sexual, religión, domicilio ni documento de identidad. De la fecha de nacimiento se
          publica sólo el año, también en los extractos y en las correcciones. Una acusación
          publicada por un medio se recoge como lo que es —«según tal medio, en tal fecha»—, con su
          copia, y eleva la sensibilidad legal del informe, que entonces sólo se publica tras la
          revisión de una persona.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Cada afirmación ya publicada se coteja y recibe uno de seis desenlaces</strong>{' '}
          —sostiene, se parece, contradice, desactualizado, sin fuente, no comprobable— y sólo dos
          caminos cambian la página: una corrección, que deja rastro en la bitácora del informe, o
          una nueva versión que sustituye a la anterior, la retira del índice y lo anota con fecha.
          Lo que no se pudo comprobar se publica como laguna, no como hecho ni como sospecha. Una
          coincidencia de nombre no es una identidad: antes de atribuir nada hace falta un segundo
          identificador, y una búsqueda sin resultado se anota como lo que es, un dato.
        </p>
      </Card>

      <CabeceraGrupo id="plenos" />

      <Card style={{ marginTop: 14 }} id="verificacion-declaraciones">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Verificación de declaraciones de pleno"
          title="Del discurso al contraste documental"
        />
        <EnUnaFrase id="verificacion-declaraciones" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Los concejales hacen afirmaciones en las intervenciones del pleno: cifras presupuestarias,
          obras en marcha, convenios cerrados, promesas futuras. Algunas son verificables contra
          documentos públicos; otras son opinión política. Este sistema, visible en el apartado{' '}
          <a href="/plenos" style={{ color: 'var(--civic)' }}>
            /plenos
          </a>
          , procesa cada declaración en tres pasos:
        </p>
        <ol style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            {/* Decía «(LLM, requiere aprobación humana)». Nadie aprueba estas filas una a
                una: `requiresHumanApproval` es metadato de extracción, y lo que se enseña
                lo decide claim-public-gate.ts (CLAUDE.md, What may publish). 01-11-2026. */}
            <strong>Extracción automática</strong> (LLM). Sobre el texto de la sesión, el modelo
            extrae <em>verbatim</em> las afirmaciones y las clasifica en cinco tipos:{' '}
            <code>promesa</code> · <code>afirmacion_numerica</code> · <code>cita_obra</code> ·{' '}
            <code>cita_convenio</code> · <code>acusacion_publica</code>. (Existe un sexto,{' '}
            <code>valoracion_politica</code>, que el extractor no emite: sólo nace de la
            reclasificación curada que se describe más abajo.) Cada registro se guarda en{' '}
            <code>pleno-claims-suggestions.json</code>, y nadie los aprueba uno a uno: lo que se
            enseña lo decide la{' '}
            <a href="#citas-contraste" style={{ color: 'var(--civic)' }}>
              puerta editorial
            </a>
            . <strong>El modelo no dice de qué grupo es quien habla.</strong> No se le pregunta.
            <p style={{ margin: '8px 0 0' }}>
              Hasta el 10 de agosto de 2026 sí se le preguntaba, y no podía saberlo. El modelo ve un
              fragmento de unos 1.200 caracteres, y medido sobre una sesión real, de sus 515
              fragmentos <strong>6 (el 1%)</strong> contienen el momento en que la presidencia
              concede la palabra —la única prueba de quién la tiene— mientras que 211 (el 41%) se
              limitan a <em>nombrar</em> un partido, que en un debate suele ser aquel al que se
              ataca. Preguntado igualmente, el modelo tiraba del nombre que aparecía en el texto. El
              resultado eran citas archivadas bajo el grupo al que critican. Las 1.415 atribuciones
              que ese método había producido se retiraron a «sin identificar» el 10 de agosto. Una
              recuperación del 15 de agosto las devolvió al registro de declaraciones, copiándolas
              de un fichero publicado que aquella retirada no había limpiado, y en octubre de 2026
              se volvieron a retirar: sólo conservan su grupo las pocas que el mapa de hablantes,
              construido después, acredita igual.
            </p>
            <p style={{ margin: '8px 0 0' }}>
              La atribución se une ahora <strong>después</strong> de extraer, desde un mapa de
              hablantes construido a partir del audio, en el que cada grupo se sostiene sobre la
              frase concreta en que la presidencia lo nombró al dar la palabra —«Compromís, Rafa»—
              con el segundo exacto de la grabación en que se dijo. El nombre y el partido tienen
              que aparecer en esa frase: si el mapa no acredita quién hablaba, la cita se publica{' '}
              <strong>sin grupo</strong>, y eso es una respuesta, no un fallo. Leer el voto de cada
              grupo tras una votación («¿Vox? —Abstenció») no es dar la palabra, ni lo es una
              respuesta breve («Sí», «No, gràcies») tras la que esa voz no sigue hablando: quien
              contesta así no se identifica, y a veces contesta la propia presidencia. Desde que se
              añadió esta regla, en noviembre de 2026, ninguna de las dos acredita a nadie. Los
              mapas guardados antes se revalidaron con ella el 24 de noviembre de 2026, sin volver a
              escuchar el audio: las filas que se apoyaban en una votación o en una respuesta breve,
              o cuya prueba ya no constaba en el mapa guardado, pasaron a rechazadas con su motivo.
              Ninguna declaración publicada se apoyaba en ellas.
            </p>
            <p id="atribucion-firmada" style={{ margin: '8px 0 0', scrollMarginTop: 24 }}>
              <strong>Hay una segunda vía, y sólo esa</strong>: una persona firma con su nombre el
              grupo de quien habla, con el tramo de la grabación en segundos y cómo se sabe —la
              frase con que la presidencia le dio la palabra, o que quien habla es la propia
              presidencia—. Lo firma tras escuchar ese tramo o, si no lo ha escuchado, desde la
              transcripción y su propia identificación del grupo, y entonces lo dice el motivo de la
              firma, que se publica con ella (<code>pleno-claim-relabels.json</code>). Antes de
              aceptarla se comprueba que las palabras de la declaración constan en ese tramo de una
              transcripción de la sesión. La firma no reescribe el registro: se guarda aparte, con
              lo que la declaración decía al firmarse, y la compilación la aplica encima; si el
              registro cambia por su cuenta, la firma deja de aplicarse y la declaración no publica
              un grupo que la contradiga. Sólo escribe grupos con varios concejales. Esas
              declaraciones llevan la marca «firmado».
            </p>
            <p style={{ margin: '8px 0 0' }}>
              El nombre de quien habla no lo pone ninguna pasada automática. La identificación por
              voz, que compara las voces de una sesión con muestras públicas de algunos cargos, está
              desactivada; cuando se ejecuta a mano, guarda su resultado en este equipo y no en la
              web, y la transcripción publicada sigue con hablantes anónimos («SPEAKER_01»). Las
              declaraciones se publican sin nombre de persona. Un hallazgo de{' '}
              <code>/hallazgos</code> lleva el nombre de quien habla sólo si un curador lo pide
              expresamente y declara qué tramo de la grabación, en segundos, ha escuchado; ese tramo
              se guarda con el hallazgo. En veda electoral no se pone ningún nombre.
            </p>
            <p style={{ margin: '8px 0 0' }}>
              Hasta el 23 de noviembre de 2026 había tres caminos por los que un nombre podía llegar
              sin esa petición: la herramienta, ejecutada a mano, lo habría escrito en la
              transcripción publicada; la extracción habría pasado sus coincidencias a las
              declaraciones; y al promover un hallazgo el nombre se ponía solo si sus citas lo
              compartían. Este texto decía que hacía falta un curador, y no era exacto. En los datos
              publicados y en su historial no consta ningún nombre llegado por ellos.
            </p>
            <p style={{ margin: '8px 0 0' }}>
              Conviene decir además algo que la etiqueta de grupo oculta:{' '}
              <strong>VOX, EU-Podem y Compromís tienen un escaño cada uno</strong>, así que en esos
              tres casos etiquetar el grupo señala necesariamente a esa persona.{' '}
              <strong>Por eso esas tres etiquetas no se publican</strong>: aunque el mapa acredite
              quién hablaba, la declaración sale sin grupo, porque nombrar a una persona lo firma un
              curador por hallazgo, y la firma del registro de declaraciones nunca escribe uno de
              esos tres grupos. Y cuando un hallazgo corrige el grupo de una de sus citas, la
              declaración de la que sale esa cita deja de decir lo que el hallazgo retiró; si el
              hallazgo la re-etiquetó con prueba, la declaración dice el grupo nuevo sólo cuando una
              persona lo firma por esa vía.
            </p>
            <p style={{ margin: '8px 0 0' }}>
              <strong>Ese texto no siempre es la transcripción del vídeo.</strong> Cuando no hay
              audio de la sesión, lo que se procesa es el <strong>acta municipal</strong>, que es un
              resumen ya redactado por secretaría. La diferencia importa a quien lee: una cita
              «literal» sacada de un acta cita al acta, no a la intervención. Cada sesión en{' '}
              <a href="/plenos" style={{ color: 'var(--civic)' }}>
                /plenos
              </a>{' '}
              indica cuál de las dos está mostrando, y el clasificador nunca adivina — si un
              documento no lleva marcas de tiempo que avancen, no se da por transcripción de audio.
            </p>
            <p style={{ margin: '8px 0 0' }}>
              Un acta o una intervención puede llevar un dato personal de un particular. Cuando el
              equipo retira uno, en su lugar se lee <strong>«[dato personal retirado]»</strong> y el
              resto no cambia. Lo retirado sale de la web, pero sigue en el historial público del
              repositorio y en el acta o el vídeo que publica el Ayuntamiento.
            </p>
          </li>
          <li>
            {/* Decía «subvenciones (bdns.json), presupuesto (budget.json) y
                promesas». El bloque del presupuesto no comparó nunca nada —leía
                `name` y budget.json rotula en `label`— y anotaba `budget` igual,
                así que las tarjetas lo daban por consultado (revisión lectora,
                /plenos/1sqj7is). Se quitó en vez de repararlo: elegía un capítulo
                por el tema y nunca miraba el total. 26-10-2026. */}
            <strong>Contraste determinista</strong> (sin LLM) contra la base de datos municipal:
            contratos (<code>tenders.json</code>), subvenciones (<code>bdns.json</code>) y promesas
            documentadas (<code>promises.json</code>). El presupuesto no entra en este cotejo: hasta
            octubre de 2026 las tarjetas lo nombraban entre las fuentes comprobadas sin que se
            hubiera comparado con él ninguna cifra. El verificador emite uno de cinco veredictos:
            <ul style={{ marginTop: 6 }}>
              <li>
                <strong>verificado</strong> — coincidencia fuerte (importe + entidad) en alguna base
                documental.{' '}
                {/* 19-10-2026: k4olcs-019-cit-b9b013 salía «Verificado» por 80.666 € con
                    la licitación de su expediente, que imprime 70.158 €. */}
                La fila que se cita imprime la cifra dicha, con un 1 % de margen: si el expediente
                la trae en otra de sus filas —la adjudicación con IVA, por ejemplo—, se cita ésa; si
                ninguna la imprime, el veredicto no pasa de <em>parcial</em>.{' '}
                {/* 27-10-2026: rmtyr-033-afi-219148, «una partida de 25.000 euros» para
                    las actividades del ECA, salía «verificado» en la base con un contrato
                    de RIBAJOVE de 24.975 € por la palabra «actividades». */}
                Si de la entidad sólo queda una palabra —las de menos de cuatro letras no cuentan—,
                es la cifra la que tiene que señalar el expediente, y sólo lo hace con cuatro cifras
                significativas o más: 940.520 € sí; 25.000 €, que cabe a menos de un 1 % de
                cualquier contrato menor redondeado, no. La tarjeta dice lo que se cotejó —que un
                contrato o una subvención imprime la cifra citada y nombra el mismo objeto— y nada
                más: de lo demás que diga la frase, el registro no sabe.{' '}
                {/* 27-10-2026: k4olcs-019-cit-b9b013, «sistema de debate, captura y
                    grabación de vídeo…», salía «verificado» con los 80.666 € que se
                    dijeron en la frase siguiente. */}
                Y la cifra tiene que estar en las palabras de la cita: escrita en dígitos, tiene que
                ser ésa; en letra, basta con que la cita diga un número. El extractor anota a veces
                la que oyó en la frase de al lado, y en una cita que no dice ninguna esa cifra no se
                coteja, ni la tarjeta la pinta como de la cita.
              </li>
              <li>
                <strong>parcial</strong> — coincidencia moderada; entidad o importe difieren algo.{' '}
                {/* 19-10-2026: zrbgic-086-cit-ec50ea, una valoración en valenciano
                    sobre un mantenimiento, salía «parcial» sobre el contrato del
                    césped artificial que sólo nombraba la paráfrasis del extractor. */}
                Cuando la cita no trae cifra y sólo nombra una obra, el expediente se busca con las
                palabras que dijo quien habla, no con la descripción que anotó el extractor: un
                contrato que sólo casa con esa descripción no sostiene ningún veredicto, y la
                declaración queda en <em>sin-datos</em>.
              </li>
              <li>
                <strong>contradicho</strong> — la base documental registra un importe distinto, o el
                discurso afirma «obra terminada» cuando la contratación no llegó a término (anulada,
                desierta, desistida, todavía en evaluación o sin adjudicación definitiva).{' '}
                {/* 19-10-2026: Gobierto rotula el estado de las licitaciones con palabras que no
                    son las de la Plataforma —«revoked» en 114 adjudicadas, «formalized» en dos
                    anuladas—, medido sobre 51 fichas (src/scraper/tenders.ts,
                    `estadoDeLicitacion`). Y cuando las dos tablas no casan, manda el contrato
                    (src/scraper/gemelos-de-licitacion.ts). */}
                El estado de una licitación se lee como lo muestra la Plataforma de Contratación: la
                copia que publica el portal municipal lo rotula con otras palabras —«revocada» para
                una licitación adjudicada, «formalizada» para una anulada—, y se traducen con una
                correspondencia cotejada ficha a ficha contra la Plataforma. Cuando un mismo
                expediente figura en la tabla de contratos y en la de licitaciones con estados
                distintos, manda el del contrato.{' '}
                <strong>Desde el 2 de agosto de 2026 no se publica de forma automática.</strong> El
                comparador determinista llegó a emitir 49 y los 49 estaban mal: comparaban dinero
                autonómico o estatal con un contrato municipal que compartía una palabra suelta. Una
                concejala citando el precio del alquiler de vivienda quedaba «desmentida» por el
                alquiler de un camión de basura; los 63.000 millones de deuda de la Generalitat, por
                una ampliación de 32.591 € del <em>parque Generalitat</em>.{' '}
                {/* Decía «Hoy un contradicho de máquina se retiene y sólo aparece si
                    una persona lo promueve». Ninguna herramienta de curación puede
                    escribir un contradicho —sólo bajan—, y desde el 27-08-2026 promover
                    a hallazgo tampoco saca una cita de la puerta. 28-09-2026. */}
                {/* Decía «ninguna herramienta de curación puede escribir uno —sólo
                    bajan—». Desde el 05-10-2026 hay una que sube, la subida firmada,
                    y tampoco lo emite. */}
                Hoy un <em>contradicho</em> se retiene siempre: el de máquina es una pista para
                quien redacta, no un veredicto, y ninguna herramienta de curación puede escribir
                uno: las que bajan no llegan a él, y la que sube —la subida firmada, más abajo— no
                lo emite.
              </li>
              {/* Decía «no hay registro en las bases abiertas», y la tarjeta lo
                  repetía en cada sin-datos con una frase fija que nombraba
                  contratos, BDNS y presupuesto aunque no se hubiera consultado
                  ninguno. 29-09-2026. La frase del expediente parecido salía
                  también en citas sin cifra, con un contrato encima de
                  «Fuentes comprobadas: ninguna» y un «el que hay no dice eso»
                  que se leía como desmentido. 30-09-2026. */}
              {/* Los recuentos contaban «sin corpus que consultar» las filas
                  cuya lista había sustituido una pasada, debajo de tarjetas que
                  decían «no constan». 30-09-2026. Y el rótulo decía de más: esas
                  filas no carecen de corpus, es que no se les lanzó ningún
                  comparador; el padrón, el paro y las votaciones y actas de
                  pleno están publicados. 19-10-2026. */}
              <li>
                <strong>sin-datos</strong> — ningún registro de las bases consultadas sostiene la
                afirmación, o no se lanzó ningún comparador con el que cotejarla. Puede ser cierta,
                pero no está atestiguada (muy frecuente: reconocimientos extrajudiciales,
                operaciones internas). La explicación de su tarjeta nombra sólo las bases que
                constan como consultadas —las mismas que su línea «Fuentes comprobadas»— y, cuando
                no consta ninguna, no dice que se buscara.{' '}
                {/* 27-10-2026: «en un presupuesto de cuarenta y pico millones»
                    (/plenos/1sqj7is) llevaba sólo «No se encontró registro en
                    contratos, … que la sostenga». */}
                Si la cita habla del presupuesto municipal y lo que se consultó son contratos o
                subvenciones, dice también que en el presupuesto no se buscó: «no se encontró
                registro» no puede leerse como que nada la sostiene cuando la fuente que podría
                sostenerla no se miró. Cuando la cifra citada se cotejó con los contratos y el
                título de uno coincide en parte con lo citado, la tarjeta enseña ese expediente y
                dice que su importe no es la cifra: se miró, y ni la sostiene ni la desmiente. Si
                coinciden varios por igual, enseña el del importe más cercano a la cifra. A una cita
                sin cifra no se le enseña ninguno, porque no hubo importe que cotejar. Los recuentos
                de <code>/declaraciones</code>, <code>/plenos</code> y{' '}
                <code>/laboratorio/cobertura</code> las reparten en tres, con la misma regla que esa
                línea: <strong>comprobadas sin hallar nada</strong>, porque consta alguna base
                consultada; <strong>ningún comparador lanzado</strong>, porque no hay nada anotado
                («ninguna»): el verificador sólo lanza uno cuando la declaración trae un importe en
                euros, cuando cita una obra por su nombre o cuando es una promesa, y eso no quiere
                decir que no haya datos con que contrastarla —el padrón, el paro y las votaciones y
                actas de pleno se publican en este sitio y todavía no tienen comparador—; y aquellas
                de las que <strong>no consta qué se consultó</strong> («no constan»), porque una
                revisión posterior —del motor de veredictos o de un curador— rehízo el veredicto y
                dejó su marca en lugar de la lista. Éstas no se cuentan entre las de «ningún
                comparador»: el motor juzgó las suyas sobre contratos o subvenciones candidatos, y
                el curador, sobre la evidencia que corregía; que no conste cuáles no quiere decir
                que no hubiera con qué.{' '}
                {/* «DECLARACIONES PUBLICADAS 5112» eran filas: 291 repetían el
                    literal de otra de su sesión. 19-10-2026. */}
                Esos recuentos cuentan filas de extracción, no frases: las ventanas del extractor se
                solapan, y una misma frase clasificada de dos maneras deja dos filas. No se borra
                ninguna ni se le cambia el identificador; <code>/laboratorio/cobertura</code> dice
                además cuántos literales distintos son.{' '}
                {/* La columna «Declaraciones que dependen» contaba por la palabra:
                    de 14 «actas», sólo 2 o 3 remitían a un acta que no tengamos.
                    19-10-2026. */}
                Y su tabla de documentos que se pueden pedir cuenta las declaraciones que{' '}
                <em>nombran</em> ese tipo de documento, por su léxico, no las que dependen de él; no
                cuenta el acta de un pleno que ya publicamos ni la de una reunión, ni el informe, el
                plan o el expediente de otro órgano cuando la frase lo nombra, ni el del periodo
                medio de pago, que publica Hacienda.
              </li>
              <li>
                <strong>promesa-repetida</strong> — la promesa coincide con una ya documentada en el
                tracker de años anteriores.
              </li>
            </ul>
            {/* La fila de contrato imprimía el presupuesto base sin IVA de la
                licitación bajo una cita que daba la adjudicación con IVA, y el
                lector no podía cuadrar «81 K €» con «70.158 €». 30-09-2026. */}
            <p style={{ margin: '8px 0 0' }}>
              Cada fila de contrato imprime un importe, uno por fila, y un mismo expediente trae
              varios: de licitación y de adjudicación, con IVA y sin él. Bajo un <em>verificado</em>{' '}
              automático es la cifra citada, redondeada a euros. En las demás, es el importe que el
              verificador comparó; si no es la cifra citada y otro importe del mismo expediente sí
              lo es, la tarjeta dice debajo qué es cada uno.
            </p>
            {/* Hasta el 12-10-2026 la fila imprimía «sim 1.00» suelto, y junto a
                «Parcial» se leía como coincidencia perfecta. */}
            <p style={{ margin: '8px 0 0' }}>
              Cuando el verificador puntuó el parecido de una fila con lo citado —las palabras del
              objeto frente al título del expediente y, si las hay, las cifras—, la fila lo imprime
              como «parecido con lo citado», de 0 a 1. Ese número dice cuánto trata la fila de lo
              mismo que la cita, no si la confirma: una cita «Parcial» puede llevar un 1,00, porque
              el expediente es el que se nombró pero no acredita lo que se dijo de él. Lo que la
              fila acredita lo dice el veredicto.{' '}
              {/* 27-10-2026: k4olcs-019-cit-b9b013 enseñaba la adjudicación de 80.666,66 €
                  con el 0,85 de la licitación, puntuada con sus 70.157,72 € sin IVA. */}
              El número es el de la fila que se enseña, puntuada con el importe que imprime, y no el
              de otra fila del mismo expediente; si se parece más que aquella con la que el
              verificador eligió el expediente, el veredicto no sube por eso.
            </p>
          </li>
          <li>
            <strong>
              Segunda pasada de fundamentación con un modelo NLI local sobre los{' '}
              <code>sin-datos</code>
            </strong>{' '}
            (opcional, sólo cuando el contraste determinista no encontró nada). Tomamos hasta 8
            candidatos del corpus municipal (contratos, subvenciones, promesas previas) por
            coincidencia léxica y semántica, y un modelo de inferencia de lenguaje natural (NLI,
            mDeBERTa multilingüe) ejecutado <strong>localmente</strong> —coste cero, sin cuota—
            decide si algún extracto <em>implica</em> (entailment) la afirmación. El modelo no
            genera texto: puntúa el par (extracto, afirmación), de modo que{' '}
            <strong>no puede inventar evidencia</strong> — la cita es siempre una fila real del
            corpus.{' '}
            {/* 06-10-2026: el corpus cortaba `título · €importe · estado` a 230 caracteres, y
                el motor no vio los 35.252,87 € de k4olcs-018-afi-1077bc, que coincidían al
                céntimo (src/scraper/snippet-de-contrato.ts). */}
            Desde octubre de 2026, el extracto de un contrato —el que lee esta pasada, y el que lee
            el motor de más abajo— lleva enteros su estado, sus importes de adjudicación y de
            licitación, con y sin IVA, su adjudicataria y sus fechas, y lo único que se recorta es
            el título: hasta entonces se cortaba todo a 230 caracteres, y en un contrato de título
            largo el corte se comía el importe y el estado, de modo que el modelo juzgaba sin
            verlos.{' '}
            {/* 06-10-2026: la búsqueda semántica tiraba las licitaciones cuyo id repetía el de un
                contrato, no embebía la adjudicataria, y la lista corta fundía los lotes de un
                expediente, que comparten enlace (scripts/embed-verifier-corpus.ts,
                mergeShortlists en src/scraper/semantic-shortlist.ts). */}
            Desde esa misma fecha la búsqueda semántica también recorre las licitaciones que dicen
            algo que su contrato no dice —otro objeto, o el importe del expediente entero—,
            encuentra un contrato por el nombre de su adjudicataria, y cada lote de un expediente
            cuenta como un candidato aparte, aunque todos enlacen a la misma ficha de la Plataforma
            de Contratación. Lo que el modelo ve respaldado <strong>no se publica solo</strong>:
            queda como propuesta de subir el veredicto a verificado/parcial, en una cola de revisión
            que no se publica. Esa propuesta tampoco se firma tal cual: quien esté de acuerdo con
            ella la sube por la{' '}
            <a href="#subida-firmada" style={{ color: 'var(--civic)' }}>
              subida firmada
            </a>
            , con el registro que elija y una explicación que escriba. Una pasada automática puede
            retractar un veredicto, nunca reforzarlo. Tampoco marca <em>contradicho</em> (una
            contradicción fuerte sólo se <em>señala</em> para revisión humana).
          </li>
          <li>
            <strong>Re-fundamentación de veredictos publicados (sólo señalización).</strong> El
            mismo modelo NLI revisa los veredictos ya publicados (verificado / parcial /
            contradicho): si la evidencia citada no implica la afirmación —o, para un{' '}
            <em>contradicho</em>, no la contradice— el veredicto se{' '}
            <strong>marca para revisión de un curador</strong>. Esa revisión{' '}
            <strong>no cambia ningún veredicto</strong>: lo rebaja (nunca lo sube) una herramienta
            dedicada, que deja el motivo verbatim y la firma de quien la usa.{' '}
            {/* Decía «sólo una persona puede rebajarlo» y, de lo que queda en parcial,
                «esa firma es suya, no de la máquina». Medido el 30-09-2026: de las 69
                bajadas del overlay, 47 no las firma una persona —40 de la revisión de
                junio (`ai-gold-review`), 3 de sesiones de Claude, 4 con una firma que no
                dice quién—, y la tarjeta las rotulaba todas «corregido por un curador». */}
            <strong>No siempre la usa una persona:</strong> en junio de 2026 la usó una revisión
            automática hecha con un modelo, y en agosto y septiembre, sesiones de un modelo que
            corregían lo que había dejado pasar el comparador. La tarjeta de cada declaración dice
            quién decidió la rebaja: «corregido por un curador» sólo cuando la firma nombra a una
            persona; «rebajado en una revisión automática» cuando nombra un proceso o un modelo; y
            «no consta quién lo decidió» cuando no dice ni lo uno ni lo otro. Lo que una rebaja deja
            en <em>parcial</em> se enseña entre las cotejadas, con la evidencia que tenía el
            veredicto que rebajó y su motivo por resumen: se enseña porque la herramienta sólo baja,
            no porque la firme una persona. Ese motivo es también la explicación que la tarjeta
            enseña bajo la cita, y puede enmendarse después —para decir lo mismo en castellano
            llano, o decirlo mejor— <strong>sin mover el veredicto</strong>: la enmienda la firma
            siempre una persona con su nombre, que la tarjeta da («motivo firmado por…»), y queda en
            la propia entrada, con la fecha, el porqué y una huella del motivo anterior que permite
            cotejarlo con el historial público del repositorio. No se enmienda ninguno durante el
            periodo electoral, ni cuando lo publicado no es la composición de lo que hay en disco.
            Enmendar el motivo reescribe la explicación, no la decisión: una rebaja automática con
            el motivo firmado por una persona sigue siendo una rebaja automática. Las decisiones de
            segunda pasada y de curación viven en una capa («overlay») separada del veredicto
            determinista base, de modo que recalcular la base nunca borra esas decisiones. Desde
            agosto de 2026 el <em>tipo</em> de una declaración se corrige por la misma vía: cuando
            el extractor archiva como <code>acusacion_publica</code> algo que no acusa a nadie —el
            caso que estrenó la herramienta fue una defensa de la constitucionalidad de una ley
            estatal—, un curador lo reclasifica con motivo verbatim en un registro propio (
            <code>pleno-claim-reclassifications.json</code>), y la herramienta sólo acepta
            movimientos que <strong>alejan</strong> de la acusación, nunca hacia ella: convertir una
            declaración en acusación agravaría lo que se afirma de quien habló, que es exactamente
            lo que «sólo a la baja» prohíbe para los veredictos.
            <p style={{ margin: '8px 0 0' }}>
              El rótulo de tipo que se ve en cada tarjeta, además, se deriva de lo que la cita dice,
              y sólo puede bajar. El extractor usa «afirmación numérica» y «convenio citado» también
              para frases que no traen ninguna cifra o que no nombran convenio, ayuda ni fondo: una
              lista de departamentos, un recuento de votos, una valoración sobre una carta de
              servicios. Cuando el literal no trae lo que el tipo promete, la tarjeta dice{' '}
              <strong>«Afirmación»</strong>, sin más. Una cifra que la comprobación no reconozca
              deja también «Afirmación», que no afirma nada de más; nunca se rotula una frase con un
              tipo más fuerte que el del extractor. El tipo archivado no cambia, y los recuentos por
              tipo de{' '}
              <a href="/laboratorio/cobertura" style={{ color: 'var(--civic)' }}>
                /laboratorio/cobertura
              </a>{' '}
              siguen contando lo que el extractor clasificó.
            </p>
          </li>
          <li>
            <strong>Motor de veredictos (re-derivación, sólo a la baja).</strong> Una segunda pasada
            de fundamentación —«razonar y luego formatear» sobre los mismos candidatos del corpus,
            con la regla de <em>no-evidencia por defecto</em> y la misma comprobación de que el
            valor citado aparezca literalmente en el extracto, en un dato del registro (importe,
            estado, adjudicataria, órgano o fecha) y no sólo en su título— vuelve a juzgar los
            veredictos marcados verificado/parcial, tanto los de la pasada LLM como —desde el 2 de
            agosto de 2026— los que había afirmado el comparador determinista.{' '}
            {/* Decía «Esa primera pasada sobre la base retractó 229 de 264 veredictos
                juzgados, coherente con el conjunto de control: el determinista acierta un
                33 % en verificado y un 22 % en parcial», y más abajo «En una muestra de
                control etiquetada a mano, su veredicto sin-datos acierta ~92 %, así que…».
                La muestra (tests/fixtures/verifier-gold.json) la etiquetó Claude Opus 4.8 el
                23 y 24-06-2026, su cabecera pedía revisarla antes de tratarla como patrón, y
                no consta que ninguna persona lo hiciera. Las tres cifras eran coincidencia
                con esas etiquetas —36 de 39, 1 de 3 y 4 de 18—, medida con gpt-5.4-mini, y
                la pasada de agosto se configuró con Claude Code (y en parte la contestó
                gpt-4o-mini: ver la nota del 05-10-2026, abajo). El recuento de la pasada sobre la
                base iba escrito en la prosa y no lo sostenía ningún dato servido. 04-10-2026. */}
            Esa primera pasada sobre la base{' '}
            <strong>retractó la gran mayoría de los veredictos que juzgó</strong>, en la misma
            dirección que la muestra de control con la que se midió el motor en junio de 2026: en
            ella, lo que el comparador determinista daba por <em>verificado</em> o <em>parcial</em>{' '}
            no coincidía, en su mayoría, con la etiqueta de la muestra, aunque son pocos casos. Una
            parte de las declaraciones el modelo no llega a verlas, porque sin cifra en euros la
            recuperación léxica no encuentra candidatos; conservan su veredicto determinista hasta
            que la vía semántica las alcance. (Aquí no damos el número exacto a propósito: cambia
            con cada pleno transcrito, y una cifra escrita en esta página se quedaría falsa sin que
            nadie lo notara. El recuento vigente está en el bloque <code>totals</code> del
            manifiesto publicado <code>/data/pleno-claims/index.json</code>
            .) <strong>Esa muestra de control la etiquetó un modelo</strong> (Claude Opus 4.8), y no
            consta que ninguna persona haya revisado sus etiquetas: lo que se midió contra ella es
            cuánto coincide el motor con otro modelo, no cuánto acierta. Se midió una vez, en junio
            de 2026, con el modelo que el motor usaba entonces (gpt-5.4-mini).{' '}
            {/* 05-10-2026. Decía «las pasadas de agosto corrieron con otro —a través de
                Claude Code—». Medido contra una copia de .llm-cache, sin llamadas: de las 920
                retractaciones de la pasada del 02-08-2026 que siguen en el overlay con su
                explicación, 457 las contestó openai/gpt-4o-mini —456 entera, 1 sólo el
                veredicto—, el respaldo de pago que la cadena ponía detrás de claude-code con la
                clave de OpenAI cargada; de las 533 que se sirven, 321. Todas rotuladas
                `verdict-engine:claude-code` (tests/llm/procedencia-del-respaldo.test.ts).
                06-10-2026: corregidas con `corregir-rotulo-motor` —456 a
                `verdict-engine:gpt-4o-mini`, la mixta a `verdict-engine:claude-code+gpt-4o-mini`—,
                con su `labelCorrections` en cada entrada; decía «todavía las atribuye… se
                corregirá». */}
            La pasada de agosto se configuró con otro, a través de Claude Code, pero cuando Claude
            Code fallaba la herramienta recurría sin decirlo a un modelo de pago de OpenAI
            (gpt-4o-mini) y guardaba su respuesta como si fuera de Claude:{' '}
            <strong>
              más de la mitad de las retractaciones de esa pasada que hoy se publican con su
              explicación las escribió gpt-4o-mini
            </strong>
            , y el registro de decisiones (el overlay) las atribuía a Claude Code. Ninguno de los
            dos modelos se ha medido contra la muestra. Desde octubre de 2026 el motor corre sin
            respaldo de pago y sólo escribe a nombre del modelo que contestó, y el 6 de octubre de
            2026 se corrigió la atribución de esas retractaciones con una corrección registrada en
            cada una, que guarda el rótulo anterior, qué paso hizo cada modelo y el porqué, sin
            tocar el veredicto ni la explicación. Si el motor vuelve a escribir después una de esas
            explicaciones, la entrada nueva conserva esa corrección junto a quién escribió la
            anterior y cuándo, nunca lo que decía. Las cifras, con su método y su muestra, están en
            el registro público de mediciones (<code>.automation-measurements.json</code>); aquí no
            las damos como acierto. La regla se tomó en junio a la vista de esa medición, y hoy la
            sostiene una razón que no depende de ninguna: un <code>sin-datos</code> no afirma nada,
            así que retractar a <code>sin-datos</code> sólo puede quitar una afirmación, nunca
            añadirla. Por eso{' '}
            <strong>
              sólo aplicamos sus retractaciones a <code>sin-datos</code>
            </strong>{' '}
            (nunca sube ni introduce un veredicto nuevo). El resultado es más conservador: retira
            afirmaciones que el trazado de datos abiertos no atestigua, dejando el motivo verbatim
            en el overlay. Nunca marca <em>contradicho</em>. Su razonamiento, recortado, es la
            explicación que se guarda con la retractación; la tarjeta de la declaración no la
            imprime si no la firma una persona (lo explica el final de este apartado).{' '}
            {/* 05-10-2026: en 36 de las 52 retractaciones que la re-derivación de #233
                dejó como «ya no la retractaría», el razonamiento concluía que nada las
                respaldaba y el paso de formatear devolvía «parcial»; y casi todas sus citas
                eran el título del registro (src/scraper/conclusion-sin-respaldo.ts). */}
            Desde el 5 de octubre de 2026, cuando ese razonamiento concluye que ningún candidato
            respalda la declaración, ése es el veredicto: antes, el paso que lo formatea podía
            convertir «sólo hay una coincidencia de tema» en <em>parcial</em>.{' '}
            {/* 10-10-2026: el recorte por el principio publicaba bajo la cita la repetición
                de la declaración, sin el porqué, en 51 de 56 razonamientos medidos
                (tests/fixtures/motor-corte-conclusion_2026-10-10.json). */}
            La explicación lleva entonces la frase en que lo concluye, y no sólo el arranque del
            razonamiento: ése repite la declaración y, solo bajo la cita, se leía como si el motor
            la afirmara.{' '}
            {/* 11-10-2026: en 10 de esas 56 frases el modelo nombraba un candidato por su
                número en la lista que leyó («a lo sumo [0] aporta contexto»), y la tarjeta
                de una retractación no enseña esa lista (src/scraper/claim-verifier-engine.ts). */}
            Si esa frase nombra un candidato por el número que tenía en la lista que leyó el modelo
            —«[0]», «el candidato 5»—, que la tarjeta no enseña, se guarda sin la parte que lo
            nombra: se corta en un punto y coma o en unos dos puntos, y el corte se marca con «…».
            Cuando el número va en la parte misma de la conclusión, la frase sale entera. Y cuando
            lo único que el modelo cita es el título de un registro, el motor no lo da por respaldo,
            pero tampoco retracta ni reescribe la explicación con un razonamiento que defiende lo
            contrario: la declaración queda apartada para que la mire una persona. En la corrida del
            2 de agosto de 2026 una parte de esas explicaciones no hablaba de la declaración sino
            del encargo del propio modelo («Task completed: reasoned in Spanish…»): la tarjeta no
            las imprime y dice «Explicación retirada» mientras una persona no escriba la suya (
            <a href="#explicacion-firmada" style={{ color: 'var(--civic)' }}>
              explicación firmada
            </a>
            ). Desde finales de septiembre de 2026 el motor no juzga sobre un razonamiento así, ni
            sobre uno vacío —la declaración conserva su veredicto y se vuelve a intentar—, y el
            overlay no deja escribirlo. Las pasadas de junio y agosto de 2026 anotaban además mal
            dos cosas. Una declaración sin candidatos que enseñar al modelo volvía con el veredicto
            del comparador determinista y quedaba registrada como retractación del motor, aunque el
            modelo no la hubiera visto; y cuando el modelo sí la juzgaba sin respaldo, la
            explicación que se guardaba era la frase estándar del comparador («No se encontró
            registro…»), no su razonamiento. Desde finales de septiembre de 2026 lo que el modelo no
            ve no se escribe como suyo ni cuenta como juzgado, y la retractación guarda lo que el
            modelo razonó. Las que se anotaron sin que el modelo las viera se devuelven al veredicto
            del comparador determinista —«sin datos» en todas, así que ninguna cambia de veredicto,
            sólo de firma—, y las demás se vuelven a derivar para que la explicación sea la del
            modelo.{' '}
            {/* 27-10-2026: de las 465 explicaciones del motor en pleno-claims-verified.json que nombraban «candidatos» o
                «listados», 452 eran de la pasada del 02-08-2026, cuya caché sólo guarda el
                razonamiento bajo el id de la declaración; tres contradecían el registro que el
                comparador determinista emparejaba con la misma declaración. La medición, en
                editorial/ (src/lib/claim-provenance.js, `explicacionSinLista`). El 28-10-2026,
                25 retractaciones del motor servidas guardaban todavía la frase estándar del
                comparador; la regla las deja fuera. */}
            Desde el 27 de octubre de 2026 la tarjeta no imprime la explicación de una retractación
            del motor que no haya firmado una persona. El modelo juzga contra una lista de
            candidatos que la tarjeta no enseña y que el motor no guarda, y su explicación se apoya
            en ella; muchas cuentan qué había en esa lista —«los contratos listados», «ninguno de
            los candidatos»—. Nadie puede comprobar lo que dicen de ella, y donde se pudo cotejar
            con el registro que el comparador determinista emparejaba con la misma declaración,
            alguna lo contradecía. En su lugar la tarjeta dice «Explicación retirada» y por qué. Las
            pocas que todavía guardan la frase estándar del comparador —«No se encontró registro…»—
            no son del modelo ni hablan de ninguna lista, y la tarjeta las trata como las del
            comparador. El veredicto, «Fuentes comprobadas» y el rótulo del verificador no cambian.
            El texto del motor no se borra: sigue en el fichero de datos de cada pleno, que este
            sitio sirve, y en el registro de decisiones del repositorio público (el overlay), que el
            sitio dejó de servir a finales de diciembre de 2026.
          </li>
          {/* La vía nació el 10-10-2026: cuatro retractaciones del motor publicaban
              «Explicación retirada», y la explicación que una lectura del 06-10
              había escrito desde los registros no tenía por dónde publicarse
              (`enmendarMotivoDeBajada`, src/scraper/verified-merge.ts). */}
          <li id="explicacion-firmada" style={{ scrollMarginTop: 24 }}>
            <strong>Explicación firmada (sin mover el veredicto).</strong> Cuando la explicación de
            una retractación del motor no sirve —un parte del modelo sobre su encargo, o un
            razonamiento que no dice lo que muestran los registros—, una persona puede escribir
            otra, con su nombre, desde los registros que leyó. Es la única explicación de una
            retractación del motor que la tarjeta imprime. El veredicto sigue siendo el del motor,{' '}
            <em>sin datos</em>, y la tarjeta lo dice: «verificador LLM · explicación firmada por…».
            Es la misma enmienda que la del motivo de una rebaja: queda en la entrada del motor, con
            la fecha, el porqué y una huella de la explicación anterior, y lo que decidió el motor
            —su registro, su rótulo y su fecha— no se toca. La herramienta rechaza una explicación
            que sea la de una máquina tal cual, no la acepta durante el periodo electoral ni sobre
            una acusación pública, y ninguna pasada automática la reescribe después: el motor se
            salta las que firmó una persona. «Fuentes comprobadas» sigue diciendo lo que apuntó el
            motor; lo que la persona leyó lo dice su explicación.
          </li>
          {/* La vía nació el 05-10-2026, de una lectura del día anterior: ocho
              declaraciones que el motor había retractado tenían un registro que
              sí las sostenía, y ninguna vía podía volver a subirlas
              (src/scraper/subida-firmada.ts). */}
          <li id="subida-firmada" style={{ scrollMarginTop: 24 }}>
            <strong>Subida firmada (sólo una persona, con su nombre).</strong> Lo automático sólo
            baja, y hasta octubre de 2026 eso valía para todo: un veredicto que una revisión había
            bajado no lo podía volver a subir nadie. Ahora hay una vía, y sólo una, por la que una
            persona sube el veredicto de una declaración —de <em>sin datos</em> a <em>parcial</em> o{' '}
            <em>verificado</em>, o de <em>parcial</em> a <em>verificado</em>— cuando ha leído el
            registro público que la sostiene.
            <ul style={{ marginTop: 6 }}>
              <li>
                <strong>La evidencia la elige ella</strong>: nombra el registro por su enlace —un
                contrato adjudicado o formalizado de la Plataforma de Contratación del Sector
                Público, una convocatoria de la Base de Datos Nacional de Subvenciones o, desde
                octubre de 2026, un punto del orden del día de un pleno, tal como lo publica el
                Ayuntamiento, o la licitación de un sistema dinámico de adquisición, que no tiene
                contrato propio: sus contratos son los derivados— y la herramienta comprueba que
                está en los datos que publicamos; si el enlace lleva a un expediente de varios
                lotes, tiene que decir cuál, y si lleva a una sesión, qué punto. La fila de
                evidencia la escribe la herramienta desde el propio registro —título, adjudicataria,
                importe y fecha; la sesión, su fecha, su parte y el título entero del punto; o el
                título entero de la licitación, su expediente y la fecha en que se abrió—, no quien
                firma.
              </li>
              {/* 19-10-2026: la fila de la concesión del agua decía «adjudicado … por
                  55.685.178,79 € con IVA el 06-08-2026» — valor estimado de 17 años
                  como precio, un IVA que el registro no distingue y la fecha del
                  anuncio como la del acuerdo (src/scraper/subida-firmada.ts,
                  `filaDeContrato`). */}
              <li>
                <strong>La fila de un contrato dice qué es cada cifra y cada fecha.</strong> El
                importe lleva «con IVA» sólo cuando el registro da dos importes distintos, con y sin
                impuestos; si da el mismo, o uno solo, la fila no dice ninguna de las dos cosas. De
                una concesión no imprime un precio de adjudicación sino su valor estimado por todo
                su plazo, con los años que dura: se adjudica de una vez para muchos años, y no es un
                gasto anual. Y la fecha es el día en que se publicó el anuncio de adjudicación en la
                Plataforma, que la fila rotula así: el acuerdo de adjudicar es anterior —el de la
                concesión del agua, del Pleno de 27 de julio de 2026, se publicó el 6 de agosto—, y
                su fecha no está en el registro.
              </li>
              {/* 19-10-2026: una enajenación o el bar de un polideportivo se habrían
                  escrito «adjudicado a … por», como si pagara el Ayuntamiento, y
                  once contratos citables tenían por título un código CPV
                  (src/scraper/subida-firmada.ts, `ingresoMunicipal` en
                  src/lib/contract-status.js). */}
              <li>
                <strong>Y dice en qué sentido va el dinero.</strong> De la venta de un bien
                municipal, la fila dice que la adjudicataria paga el precio al Ayuntamiento. La
                explotación de un bar o un quiosco municipal no se cita por esta vía: la paga quien
                la explota, y el registro no dice si su importe es el canon de un año, el de todo el
                plazo u otra cosa. Cuando el registro da por título un código de la clasificación de
                contratos (CPV), la fila toma el de su licitación o, en un contrato derivado de un
                sistema dinámico de adquisición, dice de cuál deriva y que su objeto es el que dice
                ese código; sin ninguna de las dos, no se cita.
              </li>
              {/* 10-10-2026: una declaración sobre lo que se llevó a un pleno sólo la
                  sostiene un orden del día o un acta, y de actas no hay corpus
                  (src/scraper/subida-firmada.ts, `comprobarRegistrosConLaDeclaracion`). */}
              <li>
                <strong>Un orden del día sostiene que algo se llevó a una sesión</strong>, con ese
                título y en esa parte; no que se aprobara, ni una cifra, ni lo que se dijo en el
                debate. Por eso su fila nunca dice «aprobado».
              </li>
              {/* 19-10-2026: la fecha no acotaba un contrato ni una convocatoria, y 10
                  de las 13 subidas que citaban un contrato citaban una adjudicación
                  publicada después de lo dicho; cualquier importe dejaba llegar a
                  verificado. Decisión del curador ese día: un registro posterior se
                  acepta con un motivo firmado y publicado (`registroPosterior`), nunca
                  para una promesa (src/scraper/subida-firmada.ts,
                  `comprobarRegistrosConLaDeclaracion`). */}
              <li>
                <strong>Un registro posterior a lo dicho sólo lo sostiene con un motivo.</strong> Un
                orden del día de una sesión posterior, una convocatoria publicada después o un
                contrato cuya adjudicación se publicó después no prueban que algo ya estuviera hecho
                cuando se dijo. Sí pueden corroborar lo que se describió de un contrato que se
                estaba tramitando —su objeto, sus lotes—: en el pleno de 8 de septiembre de 2025 se
                describieron, uno a uno, los cinco parques de un contrato cuya licitación de
                noviembre trae esos cinco lotes con esos nombres. Por eso la herramienta rechaza un
                registro posterior salvo que quien firma escriba por qué lo sostiene, y ese motivo
                se publica con la subida. Una promesa no la sostiene ningún contrato, con motivo o
                sin él: que se contratara o se cumpliera es otra afirmación, y se sigue en{' '}
                <a href="/promesas" style={{ color: 'var(--civic)' }}>
                  promesas
                </a>
                . Y si la declaración trae una cifra, sólo llega a <em>verificado</em> si una fila
                citada dice esa misma cifra, con un margen del 1&nbsp;% para el redondeo de lo dicho
                de viva voz; el valor estimado de una concesión por todos sus años no cuenta como
                precio ni como canon anual. Si no, la subida no pasa de <em>parcial</em>.
              </li>
              <li>
                <strong>Lo ya firmado se vuelve a mirar.</strong> Cada noche, cada fila de contrato
                de una subida firmada se vuelve a escribir desde los datos de contratación de ese
                día: si el importe, el estado, la fecha o el contrato ya no son los que dice, o el
                contrato ha desaparecido, o un contrato sostiene una promesa, o una cifra no es la
                de su fila, la comprobación lo señala como fallo. Las subidas firmadas hasta el 19
                de octubre de 2026 no podían guardar el motivo: si citan un registro posterior, su
                tarjeta no lo trae, se señalan como aviso y las decide quien cura el registro al
                volver a firmarlas. Nada la reescribe: la retira o la vuelve a firmar una persona.
              </li>
              {/* 10-10-2026: un SDA no se adjudica como un contrato; para lo que se dice
                  de él, la licitación es el registro (src/scraper/subida-firmada.ts). */}
              <li>
                <strong>
                  La licitación de un sistema dinámico de adquisición sostiene que el Ayuntamiento
                  lo abrió
                </strong>
                , con ese objeto y ese alcance —por ejemplo, abierto a otras entidades públicas—,
                desde esa fecha; no que lo aprobara un pleno, ni que se esté usando, ni ninguna
                cifra. Su fila no dice el estado de la licitación, que en un sistema así no dice
                nada, ni su importe, que es un techo estimado para años y no dinero gastado. Le
                valen las mismas reglas de fecha y de cifra que a un orden del día.
              </li>
              <li>
                <strong>La explicación también la escribe ella</strong>, desde ese registro, y dice
                lo que el registro no establece. La herramienta rechaza la de una máquina tal cual:
                en la lectura que trajo esta vía, las notas del motor contradecían al registro en
                dos de los ocho casos.
              </li>
              <li>
                <strong>La firma con su nombre y apellidos</strong>, que la tarjeta da: «subido por
                una persona · firmado por…». No la acepta con una cuenta del proyecto, el nombre de
                un modelo o una orden preparada sin rellenar.
              </li>
              <li>
                <strong>Nunca sube una acusación pública</strong>: subirla haría pública una
                acusación que el filtro retiene, y eso sigue las reglas de los hallazgos. Tampoco
                escribe un <em>contradicho</em>.
              </li>
              <li>
                No sube nada durante el periodo electoral. Una subida se puede retirar —con firma y
                motivo, también durante ese periodo—, y retirarla devuelve el veredicto que había
                antes de subirla. Lo que firmó una persona no lo deshace después una pasada
                automática.
              </li>
            </ul>
            Lo que afirma un veredicto subido es que el registro citado sostiene lo que dice su
            explicación, y nada más. El contraste determinista sigue sin encontrarlo —por eso hizo
            falta una persona—, así que la comprobación de veredictos cuenta esas subidas aparte,
            como decididas por quien las firmó, y no como un fallo.
          </li>
          <li>
            {/* Sin cuantificador de entrada: la cifra exacta viene justo
                detrás, derivada, y «la mayoría» delante de «40 de 41» sólo
                podía rebajarla. Cuando no hay dato, la frase dice la excepción
                en vez de callarla. */}
            <strong>Hallazgos editoriales.</strong> Hasta el 2 de agosto de 2026 los redactaba un
            proceso automático bajo reglas fijas, no una persona
            {authorship ? (
              <>
                : de los {authorship.total} publicados,{' '}
                <strong>{authorship.machine} los firma una máquina</strong> (
                {authorship.byMachineName.map(([name, n], i) => (
                  <span key={name}>
                    {i > 0 && ', '}
                    {n} <code>{name}</code>
                  </span>
                ))}
                )
              </>
            ) : (
              <> salvo los que llevan la firma de una persona</>
            )}
            . Desde el 22 de noviembre de 2026 ese proceso ya no corre, y un hallazgo nuevo lo
            escribe y lo firma una persona. El pie de cada ficha dice quién la editó, y un nombre
            así significa que el título y el resumen los escribió una máquina. Cuando un veredicto
            merece contexto se escribe un hallazgo en <code>pleno-findings.json</code> con título,
            resumen (≥40 caracteres), citas verbatim y los documentos con los que se ha cotejado.
            Esa lista es lo que se cotejó, no lo que da la razón: el campo se llama{' '}
            <code>crossChecked</code> y recoge toda la evidencia que el verificador encontró para
            las citas del hallazgo, así que la ficha la publica bajo el rótulo neutro «documentos
            cotejados», y debajo lo dice: estar en la lista no dice que confirmen las citas. Hasta
            el 5 de agosto de 2026 ese mismo campo se llamaba <code>corroboration</code> con
            exactamente el mismo contenido: <strong>ningún</strong> paso de este proceso comprueba
            que un documento respalde una frase —los cruces son coincidencias de importe o de
            palabras en un título— y el nombre afirmaba lo que la lista no había medido. Se renombró
            sin tocar una sola referencia, pero hasta el 9 de agosto de 2026 la instrucción que
            recibía el redactor automático seguía obligándole a citar al menos un registro «que
            corrobore», así que el resumen afirmaba en prosa el vínculo que el campo ya había dejado
            de afirmar. Hoy el resumen no puede decir que un expediente confirme, corrobore,
            respalde o desmienta una frase, y cuando ninguno de los cotejados viene a cuento —que es
            el caso normal— lo dice y se acaba ahí. El campo <code>contradiction</code> sólo admite
            documentos que el verificador marcó como incompatibles con la cita. Los hallazgos se
            publican con derecho de réplica literal para el grupo afectado.
          </li>
        </ol>
        <p style={{ margin: '12px 0 0', color: 'var(--ink70)' }}>
          <strong>Dos límites deterministas del redactor automático.</strong> El primero es la
          fecha: <strong>un expediente posterior a la sesión no se cruza con ella</strong>, porque
          no pudo estar sobre la mesa. Lo que se compara es la fecha <em>más temprana</em> que
          consta del expediente —la apertura de la licitación, no la adjudicación—, ya que un
          contrato se debate mientras se licita, a veces meses antes de adjudicarse; descartar por
          la fecha de adjudicación tiraría cruces buenos. Un expediente que no podemos fechar se
          conserva y se cuenta aparte: la lista es el registro de lo que se cotejó, no una selección
          de lo que encaja. El segundo es el filtro del registro público de declaraciones: el
          redactor <strong>sólo cita frases que ese filtro ya muestra</strong> en{' '}
          <a href="/plenos" style={{ color: 'var(--civic)' }}>
            /plenos
          </a>
          . El filtro retiene las acusaciones opinativas y las que no sostiene ningún dato; la vía
          prevista para publicarlas es que una persona las promueva a hallazgo, y una máquina no es
          esa persona.
        </p>
        <p style={{ margin: '12px 0 0', color: 'var(--ink70)' }}>
          <strong>Frontera legal para las acusaciones.</strong> El LLM clasifica cada acusación
          pública en tres subtipos:
        </p>
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>factual</strong> — cita cifras, contratos o entidades concretas. Se contrasta
            con la base documental igual que una afirmación numérica.
          </li>
          <li>
            <strong>contra-datos</strong> — afirma algo directamente contradictorio con los datos
            publicados (p. ej. «X votó en contra de Y» cuando el registro de votos dice lo
            contrario). El verificador lo marca como <em>contradicho</em>.
          </li>
          <li>
            <strong>opinativa</strong> — valoración de carácter, intención o estilo («nunca
            escuchan», «siempre improvisan»). <strong>Nunca</strong> se verifica automáticamente.
            Sólo revisión editorial.
          </li>
        </ul>
      </Card>

      {/*
        El trinquete, PINTADO DESDE `trinquete.ts`.

        Esta política vivía sólo en el orden de ejecución y en una cadena de
        `if (source === …)`: un lector no podía verla por ningún lado, y el
        contrato de esta casa es enseñar el método. Se pinta derivada de la
        declaración —no re-escrita a mano— porque una tabla copiada aquí se
        separaría de la que el código aplica al primer cambio, que es la avería
        que este sitio ya ha pagado tres veces.
      */}
      <Card id="trinquete-veredictos" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Cómo se mueve un veredicto"
          title="El trinquete: cada etapa empuja en un solo sentido"
        />
        <EnUnaFrase id="trinquete-veredictos" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Un veredicto no lo fija una sola pasada. Lo establece el contraste determinista, y a
          partir de ahí sólo puede moverse en el sentido que cada etapa tiene permitido:{' '}
          <strong style={{ color: 'var(--ink)' }}>
            una etapa que sólo puede retractar nunca reforzará una acusación
          </strong>
          , por bien que le parezca el caso. Y ninguna etapa automática refuerza nada: el anclaje
          NLI, la única automática que empuja hacia arriba, sólo propone, y ni siquiera puede
          proponer sin nombrar el corpus contra el que ancló la afirmación, ni proponer que vuelva a
          subir lo que retractaron el motor o un curador. Lo que sí sube un veredicto es una
          persona: la{' '}
          <a href="#subida-firmada" style={{ color: 'var(--civic)' }}>
            subida firmada
          </a>
          , con su nombre, el registro que la sostiene y la explicación que escribe ella.
        </p>
        <p id="subida-retenida" style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Los contratos, las subvenciones y las promesas con que se cotejan las declaraciones van
          cambiando, y un registro nuevo puede hacer que el verificador encuentre más de lo que
          encontró. Si la declaración ya estaba publicada, su veredicto no sube por eso: la web
          sigue diciendo lo de antes hasta que una persona lea ese registro y lo firme. Hay un
          límite: cuando se vuelven a extraer las declaraciones de una sesión, las que salen nuevas
          publican su primer veredicto sin uno anterior con que compararlo.
        </p>
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Esto se cumple desde finales de diciembre de 2026. Hasta entonces, al volver a cotejar,
          sólo se impedía en las acusaciones, y tres declaraciones pasaron solas de «sin datos» a
          «parcial»: dos el 9 de noviembre y una el 7 de diciembre. En las dos primeras el contrato
          citado era de limpieza y no trataba de lo que decía la frase; la tercera no la había
          firmado nadie. Las tres han vuelto a «sin datos», con el motivo escrito. Otra había subido
          así el 1 de septiembre, antes de que esta página dijera que sólo sube un veredicto una
          persona. Alguien del equipo la revisó el 27 de diciembre y la firmó como «parcial», con el
          contrato que la respalda.
        </p>
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          La tabla se dibuja desde la misma declaración que el código aplica, y una prueba comprueba
          que describan lo mismo: si alguien cambiara la política sin cambiar esta página, o al
          revés, la suite se pone roja.
        </p>
        <div style={{ overflowX: 'auto' }} className="cp-scroll-x">
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 'var(--fs-meta)',
              marginTop: 12,
            }}
          >
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--ink70)' }}>
                <th style={{ padding: '6px 8px 6px 0', fontWeight: 500 }}>Etapa</th>
                <th style={{ padding: '6px 8px', fontWeight: 500 }}>Sentido</th>
                <th style={{ padding: '6px 8px', fontWeight: 500 }}>Puede emitir</th>
                <th style={{ padding: '6px 8px', fontWeight: 500 }}>Exige</th>
                <th style={{ padding: '6px 0 6px 8px', fontWeight: 500 }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(TRINQUETE).map(([id, e]) => (
                <tr key={id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 8px 8px 0' }}>
                    {e.nombre}
                    <div style={{ color: 'var(--ink50)', fontSize: 'var(--fs-micro)' }}>
                      <code>{id}</code>
                    </div>
                  </td>
                  <td style={{ padding: '8px' }}>
                    {e.direccion === 'sube' ? 'sólo puede reforzar' : 'sólo puede retractar'}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {e.puedeEmitir.map((v) => (
                      <code key={v} style={{ marginRight: 6 }}>
                        {v}
                      </code>
                    ))}
                  </td>
                  <td style={{ padding: '8px', color: 'var(--ink70)' }}>
                    {[
                      e.exigeCorpus ? 'nombrar un corpus' : null,
                      e.exigeRazon ? 'un motivo escrito' : null,
                      e.exigeFirma ? 'la firma de una persona' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td style={{ padding: '8px 0 8px 8px' }}>
                    {e.retirada ? (
                      <Pill tone="warn" size="xs">
                        retirada
                      </Pill>
                    ) : (
                      <Pill tone="ok" size="xs">
                        en uso
                      </Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ margin: '12px 0 0', color: 'var(--ink70)' }}>
          <strong style={{ color: 'var(--ink)' }}>
            Una etapa retirada no se borra: se declara.
          </strong>{' '}
          Sus veredictos dejan de aplicarse y aflora el del contraste determinista — no se inventa
          ninguno nuevo. La diferencia importa: retractar es afirmar algo distinto, y dejar de
          aplicar es retirar una afirmación que no se sostenía.
        </p>
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Y por debajo de todo esto hay un suelo:{' '}
          <strong style={{ color: 'var(--ink)' }}>
            un veredicto que afirme algo tiene que nombrar contra qué se comprobó
          </strong>
          . Si no lo nombra, no se escribe. La única excepción es la retractación de un curador,
          porque bajar un veredicto nunca refuerza lo que se dice de nadie. Y lo que una
          retractación ya bajó no lo vuelve a subir ninguna escritura automática: la capa de
          decisiones («overlay») rechaza cualquier entrada que diga más que la que sustituye, salvo
          la subida firmada, y ésa la sube sólo una persona, con su nombre. Lo que ella firma no lo
          pisa después ninguna pasada: lo deshace otra persona, bajándolo con su firma.
        </p>
      </Card>

      <Card id="citas-transcripcion" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Citas literales y transcripciones"
          title="Qué significa que una cita esté marcada"
        />
        <EnUnaFrase id="citas-transcripcion" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Las citas entrecomilladas de{' '}
          <a href="/hallazgos" style={{ color: 'var(--civic)' }}>
            /hallazgos
          </a>
          ,{' '}
          <a href="/declaraciones" style={{ color: 'var(--civic)' }}>
            /declaraciones
          </a>{' '}
          y el registro de declaraciones de cada pleno se toman de la transcripción automática de la
          sesión, no de un acta ni de un taquígrafo.{' '}
          <strong>Varias sesiones se han transcrito una segunda vez</strong> con un motor mejor, y
          la transcripción antigua se conserva. Eso permite hacer una pregunta que antes no se podía
          hacer: ¿las palabras que publicamos siguen apareciendo en el mejor texto que tenemos de
          esa sesión?
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          {/* Decía «la transcripción nueva es bastante más extensa […], así que la ausencia no
              es falta de cobertura». Se medía en bytes, y las marcas de tiempo y de hablante de
              una transcripción diarizada pesan sin ser nada que se dijera: contadas las
              palabras, el 23-11-2026 la nueva sólo era claramente más extensa en dos sesiones. */}
          Para muchas, la respuesta es <strong>no</strong>. En la mayoría de esas sesiones la
          transcripción nueva no tiene menos palabras que la que sustituyó —se cuentan las palabras
          dichas, sin las marcas de tiempo y de hablante—, así que lo probable no es un tramo sin
          cubrir sino que el primer motor oía mal: transcribía <em>Riba-roja</em> como «Rivarroch»,
          inventaba palabras que no existen y, a menudo, traducía al castellano lo que se dijo en
          valencià, a veces con las cifras cambiadas. Por eso{' '}
          <strong>
            la literalidad que hay entre comillas puede ser la del transcriptor y no la del concejal
          </strong>
          .
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Cada cita afectada lleva su marca al lado, y hay tres porque son tres cosas distintas:
        </p>
        <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            <strong>«no consta en la transcripción revisada»</strong> — la cita aparece en la
            transcripción anterior y no en la vigente, y la vigente <em>no</em> tiene menos
            palabras. «Aparece» quiere decir que algún tramo de ocho palabras seguidas de la cita —o
            la cita entera, si es más corta— está en ese texto, con la puntuación y las mayúsculas
            igualadas. Lo que el lector debe concluir: la atribución al grupo se queda como está —la
            marca habla del texto, no de quién habló—, y el <em>tenor exacto</em> de las palabras no
            está confirmado contra el mejor texto disponible.
          </li>
          <li>
            <strong>«no hemos podido comprobarlo»</strong> — en esa sesión la transcripción vigente
            tiene <em>menos palabras</em> que la que sustituyó, o no hay transcripción vigente, así
            que la ausencia puede deberse al cambio de motor o a un tramo que la nueva pasada no
            cubre. No afirmamos ninguna de las dos cosas. Es un estado propio precisamente para no
            dejarlo caer en el anterior.
          </li>
          {/* Desde el 24-11-2026. Ese día la marca la lleva 1r6yy0, que suspendía la comprobación
              por pasajes en inglés y servía sus declaraciones sin marca; 1237hbp y 1xmr0do, que
              traían «La Lucha de los Malditos», se habían vuelto a transcribir el 23-11. */}
          <li>
            <strong>«transcripción defectuosa»</strong> — la transcripción vigente de esa sesión no
            supera la comprobación de calidad que pasa toda transcripción nueva antes de publicarse:
            el texto muestra fallos del motor, como frases repetidas que nadie dijo o pasajes
            traducidos a otra lengua. Contra ese texto no se puede cotejar nada, así que la cita no
            se da por situada, aparezca o no en él. Siguen publicadas porque la comprobación sólo
            detiene las transcripciones nuevas, no las que ya lo estaban; la página del pleno lo
            advierte encima de la transcripción, y hace falta volver a transcribir la sesión y
            extraer de nuevo sus declaraciones.
          </li>
        </ul>
        {quoteProvenance && (
          <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
            Hoy, de {quoteProvenance.quotes} literales publicados,{' '}
            <strong>{quoteProvenance.enVigente}</strong> aparecen en la transcripción vigente de su
            sesión, <strong>{quoteProvenance.soloEnSustituida}</strong> sólo en la que se sustituyó
            y <strong>{quoteProvenance.sinDeterminar}</strong> no se pueden situar
            {quoteProvenance.transcripcionDudosa > 0 && (
              <>
                ; otros <strong>{quoteProvenance.transcripcionDudosa}</strong> son de sesiones cuya
                transcripción es defectuosa
              </>
            )}
            . La cifra se lee del fichero derivado <code>finding-quote-provenance.json</code> en el
            momento de mostrar esta página, no está escrita aquí: cambia cada vez que se vuelve a
            transcribir una sesión.
          </p>
        )}
        {/* Hasta el 23-11-2026 /declaraciones y el registro de cada pleno imprimían sin marca
            las declaraciones en esta condición (995 ese día), mientras /hallazgos marcaba sus
            citas. Desde entonces la puerta estampa el estado en cada una al trocear. */}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Las declaraciones llevan la misma marca.</strong> En{' '}
          <a href="/declaraciones" style={{ color: 'var(--civic)' }}>
            /declaraciones
          </a>{' '}
          y en el registro de cada pleno, el literal de cada declaración se sitúa con la misma regla
          y lleva el mismo chip, con una nota propia: muchas de las marcadas son, probablemente,
          traducciones del motor sustituido que la regla de retención no llegó a reconocer, y sus
          cifras pueden no coincidir con lo que se dijo. La marca habla del texto, no de quién
          habló. Y una declaración marcada <strong>no cuenta como comprobada</strong> aunque el
          verificador le diera un veredicto, porque lo calculó sobre esas mismas palabras: la nota
          lo dice al lado del veredicto, y la curación automática no la puede convertir en cita de
          un hallazgo.
          {claimProvenance && (
            <>
              {' '}
              Hoy, de {claimProvenance.total} declaraciones publicadas,{' '}
              <strong>{claimProvenance.enVigente}</strong> constan en la transcripción vigente de su
              sesión, <strong>{claimProvenance.soloEnSustituida}</strong> sólo en la que se
              sustituyó y <strong>{claimProvenance.sinDeterminar}</strong> no se pueden situar
              {claimProvenance.transcripcionDudosa > 0 && (
                <>
                  ; otras <strong>{claimProvenance.transcripcionDudosa}</strong> son de sesiones
                  cuya transcripción es defectuosa
                </>
              )}
              . La cifra se lee de <code>/data/pleno-claims/index.json</code> al mostrar esta
              página.
            </>
          )}{' '}
          Una declaración no tiene cola de reanclaje: su marca desaparece cuando la sesión se vuelve
          a extraer sobre la transcripción vigente, y si la marca es la de una transcripción
          defectuosa, antes hay que volver a transcribir la sesión.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>No reescribimos ninguna cita por nuestra cuenta.</strong> El estado es un cálculo
          sobre dos ficheros —lo comprueba <code>npm run check:finding-quotes</code>, que se niega a
          pasar si la marca publicada deja de coincidir con las transcripciones—, pero elegir el
          pasaje equivalente en el texto nuevo es una decisión editorial sobre lo que dijo una
          persona. Esas citas están en una cola de reanclaje para revisión humana —salvo las de una
          transcripción defectuosa, que sólo se arreglan volviendo a transcribir la sesión—, y el
          cambio, si se hace, entra por la vía de corrección de siempre: queda en la bitácora
          pública de la ficha, con el texto anterior tachado y el motivo. Una cita que no aparece en{' '}
          <strong>ninguna</strong> de las dos transcripciones es un problema distinto —posible
          invención, no desgaste— y no se publica con marca: se bloquea.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Un reanclaje puede cambiar el idioma de la cita en pantalla</strong>, y conviene
          saber por qué. El motor que se sustituyó traducía al castellano intervenciones
          pronunciadas en valencià, así que lo que esta página publicaba entre comillas como literal
          era, en muchos casos, una traducción automática. Al reanclar contra la transcripción
          vigente se recupera la lengua en que se habló. No es una decisión de estilo ni un cambio
          de criterio lingüístico: el contenido citado se queda siempre en su idioma de origen, y la
          cita que ahora se lee en valencià es la que se ajusta a lo que se dijo. Las dos versiones
          quedan a la vista en la bitácora de la ficha.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Dos cosas que un reanclaje <em>no</em> hace. No toca la atribución: cuando el pasaje se
          localiza sin dudas pero quien habla no es del grupo al que la ficha atribuye la cita, no
          se reancla —se deja la marca puesta—, porque afinar el texto de una cita mal atribuida
          deja mejor documentado un error más grave. Y no reescribe el resumen: si el resumen de la
          ficha entrecomilla un tramo de la cita, reanclarla dejaría ese entrecomillado sin
          respaldo, así que tampoco se reancla hasta que una persona revise las dos cosas juntas.
        </p>
      </Card>

      <Card id="citas-contraste" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        {/* Decía «Por qué una acusación puede estar publicada sin contrastar»:
            la política anterior al 27-08-2026, cuando /hallazgos marcaba el
            literal de una acusación retenida y lo imprimía igual. Desde entonces
            las dos páginas obedecen la misma puerta y ese literal no se imprime
            en ninguna. Sección reescrita el 28-09-2026. */}
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Citas y datos municipales"
          title="Qué enseñamos de una cita que el cotejo no pudo respaldar"
        />
        <EnUnaFrase id="citas-contraste" />
        {/* Decía que la puerta «publica la afirmación con sus datos, la publica
            etiquetada como sin contraste, o no la publica». Lo retenido no se
            enseña, pero «no la publica» prometía más de lo que el sitio cumple:
            el texto de lo retenido sigue en ficheros de datos del repositorio,
            que es público (tarea abierta el 28-09-2026; desde el 29-09 la copia
            servida ya no lo lleva, el repositorio sí). */}
        {/* Decía «Cada afirmación que extraemos de un pleno se coteja automáticamente con
            la base documental», y `verificacion-declaraciones` dice cuándo se lanza un
            comparador. Medido el 01-11-2026: de 5.148 declaraciones servidas, 2.113 no
            tuvieron ninguno. */}
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Cada afirmación que extraemos de un pleno pasa por un verificador automático, pero sólo se
          coteja con la base documental del ayuntamiento —contratos, subvenciones y promesas
          publicadas— cuando trae un importe en euros, cita una obra por su nombre o es una promesa.
          A las demás no se les lanza{' '}
          <a href="#verificacion-declaraciones" style={{ color: 'var(--civic)' }}>
            ningún comparador
          </a>{' '}
          y se quedan en <em>sin-datos</em>. Una <strong>puerta editorial</strong> decide después
          qué puede salir a la vista, y su regla es fallar del lado prudente: si el cotejo no
          encontró datos, o no lo hubo, la afirmación no se presenta como comprobada. La puerta da
          uno de tres resultados: la afirmación se enseña con sus datos, se enseña como no
          contrastada, o <strong>se retiene</strong>. Retiene por dos motivos, y no son de la misma
          clase. Uno es de <strong>contraste</strong>: las acusaciones públicas que el cotejo no
          pudo respaldar o que son pura opinión, y los desmentidos que asigna una máquina, que son
          pistas para un redactor y no veredictos. El otro es de <strong>procedencia</strong>, y es
          más simple: si el literal de una declaración no aparece en ninguna transcripción que
          tengamos —ni en la vigente, ni en las que sustituyó una re-transcripción—, no podemos
          enseñar que se dijera. Hay un caso que ningún cálculo sobre los textos ve: que una
          transcripción recoja el literal porque lo oyó mal —el motor que se sustituyó llegó a
          escribir un año donde se dijo un importe—. Ése lo decide quien escucha la sesión: una
          persona retira la declaración con su nombre y un motivo escrito, y se retiene como si no
          constara.{' '}
          {/* 22-11-2026: trece sesiones se re-transcribieron el 1 y 2 de agosto sin volver a
              extraer sus declaraciones, y el motor sustituido traducía al castellano lo dicho en
              valenciano (src/scraper/literal-no-servible.ts; el informe, en editorial/). */}
          Y hay dos casos en que constar no basta, que sí se ven en los textos. Uno, que el literal
          sólo conste en una transcripción que sustituimos, esté en castellano, y la que publicamos
          recoja ese mismo momento de la sesión en valenciano con otras palabras: el motor que
          sustituimos traducía, a veces con las cifras cambiadas, y una traducción no es una cita.
          Otro, que el literal tenga la forma del texto que un motor inventa sobre un silencio —un
          título, o una frase repetida en bucle—. Las dos se retienen sin que nadie las firme,
          porque retener sólo quita, y dejan de retenerse si la sesión se vuelve a extraer. Cuando
          la regla no puede decir en qué lengua está un pasaje —en este pleno se cambia de lengua a
          mitad de frase—, no retiene: la declaración se sigue publicando, y cuántas no pudo juzgar,
          y por qué, se cuenta en <code>/data/pleno-claims/index.json</code>. Un literal que sólo
          consta en la transcripción sustituida, fuera de esos dos casos, no se retiene: se publica
          con{' '}
          <a href="#citas-transcripcion" style={{ color: 'var(--civic)' }}>
            una marca al lado
          </a>{' '}
          y nunca como comprobado. En{' '}
          <a href="/plenos" style={{ color: 'var(--civic)' }}>
            el registro de declaraciones del pleno
          </a>{' '}
          lo retenido no llega a la página, y cuántas son se dice en{' '}
          <a href="/plenos" style={{ color: 'var(--civic)' }}>
            el recuento de declaraciones
          </a>
          , porque una retirada que no se cuenta es indistinguible de una extracción que nunca
          ocurrió.
        </p>
        {/* Decía «Un hallazgo es la excepción que esa puerta concede, y la
            concede porque delante hay una persona. […] Por eso una cita puede
            aparecer en /hallazgos aunque la puerta la retenga en el registro», y
            después «En estas fichas la excepción la tomó una máquina. […] Lo
            declaramos en vez de borrar nada […] y hasta que una persona la
            responda, cada cita afectada lleva su marca». Dejó de ser cierto el
            27-08-2026, por decisión del operador: una sola política para el mismo
            literal en las dos páginas (`citaRetenida`, en PlenoFindings.jsx). */}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Promover una declaración a hallazgo no la saca de la puerta.</strong> Hasta el 27
          de agosto de 2026 sí la sacaba: en{' '}
          <a href="/hallazgos" style={{ color: 'var(--civic)' }}>
            /hallazgos
          </a>{' '}
          una acusación que el registro retenía se imprimía igual —desde el 10 de agosto, con una
          marca al lado—, como si cada ficha fuera una excepción concedida por una persona, cuando
          la mayoría las había promovido un proceso automático. Desde el 27 de agosto la ficha
          pregunta a la misma puerta por la afirmación que sostiene cada cita, y el mismo literal
          sigue una sola política en las dos páginas, con una excepción: la ficha todavía no
          pregunta por la procedencia —si el literal consta, o si es una traducción o texto
          inventado—. Ahí la cita lleva una marca cuando no consta en la transcripción vigente; la
          marca no dice que sea una traducción, y un texto inventado que la vigente también recoge
          no lleva ninguna. Que eso baste en una ficha firmada lo decide una persona.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Decide la puerta, no quien promueve.</strong> Es un cálculo sobre lo que consta de
          cada afirmación —de qué tipo es y qué dice el veredicto vigente del verificador—, y nadie
          lo ajusta ficha a ficha: ni el proceso automático que redactó la mayoría de los hallazgos,
          ni una persona al firmar uno. Lo que una persona sí puede hacer es corregir una de esas
          dos cosas, con un motivo escrito que queda registrado: rebajar un veredicto o, si no es
          una acusación, subirlo con su nombre y el registro que lo sostiene (
          <a href="#subida-firmada" style={{ color: 'var(--civic)' }}>
            la subida firmada
          </a>
          ); y quitar la etiqueta de acusación —cuando el extractor la puso donde no había ninguna—,
          nunca ponerla. El veredicto de una acusación sólo se rebaja. Una afirmación a la que se le
          quita pasa a tratarse como cualquier otra. Y puede contestar la pregunta que el cálculo no
          alcanza, si se dijo: una declaración cuyo literal, escuchada la sesión, no es lo que se
          dijo se retira, también en un solo sentido —ninguna vía la vuelve a publicar— y con su
          veredicto rebajado a «sin datos», porque el que tenía se contrastó sobre una frase que
          nadie pronunció. Si un hallazgo la cita, antes se retira esa cita de la ficha, con su
          motivo en la bitácora.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          En la ficha de un hallazgo, una cita con datos sale sin marca, y los otros dos resultados
          se ven así:
        </p>
        <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            {/* Decía «acusación no contrastada — lo que se afirma es una acusación
                pública sobre la gestión municipal y el cotejo no encontró ningún
                dato que la respalde ni que la desmienta. Lo que el lector debe
                concluir: se dijo, lo publicamos, y no sabemos si es cierto. No
                estamos diciendo que sea falsa». La revisión lectora del
                28-09-2026 (#148) quitó «sobre la gestión municipal»: la puerta no
                registra a quién se acusa, y la mayoría de las retenidas hablan de
                otra administración o de otro grupo. Y desde el 27-08-2026 ese
                literal no se imprime: el rótulo pasó a la nota bajo las citas.
                Decía también «enseña el hueco, su motivo y, si la ficha la
                atribuye, el grupo; la nota bajo las citas lo rotula “acusación no
                contrastada”». Desde el 29-09-2026 las citas van numeradas y el
                hueco y la nota dicen de cuál hablan: aplanada la página, su pie
                se leía sobre la cita impresa de al lado (CitaRetenida, en
                PlenoFindings.jsx).
                Decía «…dicen de qué número hablan, para que ninguna explicación
                se lea sobre la cita de al lado». Desde el 30-09-2026 dicen
                también de qué ficha: los números son por ficha, y aplanada la
                página la nota de una se leyó sobre la cita del mismo número de
                la siguiente (codigoDeFicha, en PlenoFindings.jsx). */}
            <strong>«Literal retenido»</strong> — ocupa el sitio de una cita que la puerta retiene.
            La página no imprime el literal: enseña el hueco con el número de la cita, su motivo y a
            qué grupo la atribuye la ficha, o que no la atribuye a ninguno; la nota bajo las citas
            la rotula <strong>«acusación no contrastada»</strong> con ese mismo número. Las citas de
            cada ficha van numeradas, las impresas y los huecos, y el pie de cada hueco y cada línea
            de la nota dicen de qué número hablan y de qué ficha —con el nombre que imprime su
            cabecera: «ficha» y el código con que acaba su enlace permanente—, para que ninguna
            explicación se lea sobre la cita de al lado ni sobre la del mismo número en la ficha
            contigua. El literal tampoco lo llevan la bitácora de correcciones de la ficha, que en
            esas filas enseña su huella en lugar del texto, ni la copia de los datos de hallazgos
            que sirve el sitio. Se retiene el literal, no la ficha: el hallazgo, su resumen, su
            atribución, los documentos cotejados y el derecho de réplica siguen a la vista. Lo que
            el lector debe concluir: ahí se citaba una acusación que el verificador no ha podido
            contrastar con ningún registro municipal. No decimos que sea falsa; decimos que no
            consta.
          </li>
          <li>
            <strong>«sin contraste en los datos»</strong> — la cita se imprime, con esa pastilla al
            lado. No es una acusación, y se distingue a propósito: que no haya datos sobre una cifra
            de presupuesto y que no los haya sobre una adjudicación a dedo no significan lo mismo, y
            la puerta las separa por eso.
          </li>
        </ul>
        {quoteContrast && (
          <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
            {/* Decía «de N literales publicados en /hallazgos […] N se publican
                sin contraste y N son acusaciones que la puerta retiene en el
                registro de declaraciones. N fichas no tienen ni una sola cita que
                la puerta publicaría». La puerta retiene también en la ficha, y el
                recuento de fichas es el de las que no tienen ninguna cita con
                datos (`shown === 0` en quote-contrast.ts): las citas «sin
                contraste» también se imprimen. */}
            Hoy, de las {quoteContrast.citasConClaim} citas de las fichas de /hallazgos, el cotejo
            encontró datos sobre <strong>{quoteContrast.porContraste.shown}</strong>;{' '}
            <strong>{quoteContrast.porContraste.toggle}</strong> se imprimen con la pastilla «sin
            contraste en los datos», y la puerta retiene{' '}
            <strong>{quoteContrast.porContraste.hidden}</strong>: en su lugar, la ficha enseña el
            hueco. <strong>{quoteContrast.hallazgosSinCitaMostrable}</strong> fichas no tienen ni
            una sola cita sobre la que el cotejo encontrara datos, y{' '}
            {quoteContrast.hallazgosSoloConCitasOcultas} están hechas por entero de citas retenidas.
            Las cifras se leen del fichero derivado <code>finding-quote-provenance.json</code> al
            mostrar esta página, no están escritas aquí: cambian cada vez que el verificador vuelve
            a juzgar una declaración.
          </p>
        )}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          {/* Decía «…y se pone en rojo si la marca publicada deja de coincidir».
              En la pasada nocturna corre con --soft: informa y no falla. */}
          La marca es un cálculo, no una opinión: se obtiene preguntando a la misma puerta que
          gobierna el registro, sobre el mismo veredicto vigente del verificador —el determinista
          más las revisiones posteriores, que es lo que se publica—.{' '}
          <code>npm run check:relations</code> vuelve a preguntárselo en cada pasada nocturna y
          avisa si la marca publicada deja de coincidir, para que no pueda quedarse vieja en
          silencio.{' '}
          {/* Decía «Marcar no retira: esta pasada no quitó ni reescribió ninguna
              cita». Dejó de ser cierto el 27-08-2026, cuando la misma marca pasó
              a retener el literal en la ficha. */}
          <strong>Retener no reescribe</strong>: la puerta no cambia el texto de ninguna cita ni
          borra ninguna ficha; sólo decide qué se enseña. Las retiradas que sí ha habido las firma
          una persona por la CLI de correcciones —el único escritor del fichero de hallazgos— y cada
          una deja su fila en la bitácora pública de la ficha.
        </p>
        {/* Añadido el 29-09-2026. Hasta entonces el sitio servía el literal de
            cada retenida en /data/pleno-findings.json y la bitácora de la ficha
            lo imprimía; la copia servida ya no lo lleva
            (src/scraper/literales-retenidos.ts). Esto es lo que esa retención
            NO alcanza, medido el 28-09, dicho para no prometer más de lo que se
            cumple: la transcripción lleva las palabras de casi todas las 37
            retenidas; 7 comparten tramo con otra declaración del registro, y 3
            de ésas se enseñan. */}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Se retiene la cita, no lo que se dijo.</strong> La puerta decide qué declaraciones
          se enseñan como declaraciones, no qué palabras de una sesión se publican. Las de una cita
          retenida siguen en tres sitios, y preferimos decirlo a prometer que no están:
        </p>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            la <strong>transcripción completa</strong> de la sesión, que publicamos en la página de
            cada pleno como registro de lo que se dijo;
          </li>
          <li>
            <strong>otra declaración</strong> del registro, cuando el extractor clasificó un tramo
            que se solapa con la cita como una afirmación de otro tipo —una cifra, la mención de una
            obra—: la puerta la juzga por su cuenta y puede enseñarla;
          </li>
          <li>
            {/* La última frase se añadió el 01-11-2026: dos `.bak` del corpus entraron con el
                `git add` del cron y se sirvieron desde los despliegues de a97c3fc5 y b1296b71
                hasta el de d32faf45. Sin ella, «dejó de servirlo» prometía de más. Las cifras
                son de esos dos ficheros, que ya no cambian. Son dos versiones del mismo
                registro: no se suman. */}
            el <strong>repositorio del proyecto</strong>, público desde el 8 de septiembre de 2026:
            su fichero de hallazgos conserva el literal, porque la CLI de correcciones y las
            comprobaciones lo necesitan y porque la puerta puede dejar de retenerlo, y su historia
            guarda las copias que el sitio sirvió hasta finales de septiembre de 2026, cuando dejó
            de servirlo. Esa historia guarda también dos copias de trabajo del registro, sin pasar
            por la puerta, que el sitio sirvió por error, una desde el 12 de octubre de 2026 y otra
            desde el 15, hasta el 1 de noviembre de 2026: ninguna página las enlazaba, pero se
            descargaban por su dirección, con 2.604 y 2.709 declaraciones clasificadas como
            acusación y sus literales. El registro de decisiones (el overlay) sigue también en el
            repositorio; el sitio lo sirvió hasta finales de diciembre de 2026 sin que ninguna
            página lo enlazara, y algunos de sus motivos citan trozos de declaraciones que la puerta
            no enseña.
          </li>
        </ul>
      </Card>

      <Card style={{ marginTop: 14 }} id="plazos-vencidos">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Verificación de compromisos públicos"
          title="Plazos vencidos · señalización editorial"
        />
        <EnUnaFrase id="plazos-vencidos" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          El dashboard{' '}
          <a href="/departamentos" style={{ color: 'var(--civic)' }}>
            /departamentos
          </a>{' '}
          reúne por concejalía los votos de pleno y las promesas electorales —lo único que puede
          llevar plazo— y las quejas ciudadanas de cada área. Las quejas no entran en este aviso: su
          plazo es el de la ley y corre desde que llegan al registro del ayuntamiento (ver{' '}
          <a href="#camino-de-una-queja" style={{ color: 'var(--civic)' }}>
            cómo llega una queja al ayuntamiento
          </a>
          ), y mientras ninguna de un área lo haya hecho sus cifras de respuesta se publican como
          «—». Cuando un compromiso con fecha (<code>dueBy</code>) supera su plazo sin que se haya
          registrado evidencia de ejecución, se muestra el aviso{' '}
          <strong>«plazo vencido · sin evidencia de ejecución»</strong>. Reglas que rigen este
          aviso:
        </p>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Los votos de pleno son el hecho primario</strong> y las promesas electorales son
            secundarias. Pero un voto tiene dos mitades y no son igual de firmes, ni se leen de una
            sola fuente, y hasta agosto de 2026 esta página decía que se transcribía «del acta
            oficial». No era cierto: <strong>cada voto cita ahora dos fuentes distintas</strong>. El{' '}
            <strong>resultado</strong> (aprobado, rechazado) procede del portal de sesiones del
            Ayuntamiento (regmeet.com), que publica el orden del día y el resultado. El{' '}
            <strong>desglose por grupos</strong> —quién votó qué— <em>no</em> lo publica la página
            de la sesión. Lo publica el <strong>acta</strong>, que el Ayuntamiento cuelga firmada en
            la pestaña «Documentos» de esa misma sesión en regmeet cuando se aprueba (hasta octubre
            de 2026 creímos que no se publicaba: lo habíamos buscado sólo en ribarroja.es). Mientras
            no lo hemos leído del acta —porque aún no se ha aprobado o porque todavía no la hemos
            cotejado—, el desglose procede de la transcripción automática (Whisper) del audio de la
            sesión, que publicamos íntegra, salvo los datos personales retirados, en{' '}
            <code>/data/pleno-transcripts/</code>; cada voto dice de cuál de las dos sale. La
            excepción es un voto que llegue por el formulario público de GitHub: sus dos mitades
            salen de un solo documento, que tiene que ser el acta de esa sesión que consta en
            nuestra lista o el vídeo que tenemos por el de esa sesión. Se publica cuando quien
            mantiene el sitio confirma el texto exacto, que aparece antes en un comentario del
            propio issue, y en el fichero de votos figura como «sin-verificar», también frente al
            portal, mientras nadie lo coteje. Antes ambas mitades colgaban de un único enlace que
            sólo sostenía una de ellas, y en{' '}
            <a href="/departamentos" style={{ color: 'var(--civic)' }}>
              /departamentos
            </a>{' '}
            ese enlace se rotulaba «Acta oficial». La transcripción automática es de lo menos
            verificable que publica este sitio: varios desgloses leídos de ella resultaron erróneos.
            Los que se retiraron constan como retirados, y los que el acta corrigió se publican con
            la marca <strong>«desglose corregido»</strong>, la fecha y el motivo; el desglose
            anterior queda en el registro de correcciones de <code>/data/pleno-votes.json</code>. El
            resultado y el título de una votación se corrigen igual, con la firma de una persona y
            citando el acta o la página de la sesión en el portal. En ese caso lo que decían antes
            sigue a la vista junto a la votación, con la fecha, el motivo y el documento.
          </li>
          <li>
            <strong>Un desglose no cotejado se declara como tal.</strong> Mientras no se haya
            cotejado un desglose contra una segunda fuente, se publica con la marca{' '}
            <strong>«transcripción automática, sin cotejar con otra fuente»</strong> junto a su
            fuente, y el catálogo de{' '}
            <a href="/datos" style={{ color: 'var(--civic)' }}>
              /datos
            </a>{' '}
            da la cifra con su denominador: cuántos de los desgloses publicados están sin cotejar.
            Esa marca va en la fila del <em>desglose</em>, no en la del resultado: el resultado lo
            publica el propio portal de sesiones del Ayuntamiento, y advertir ahí de que «falta el
            acta» sería falso. Hasta agosto de 2026 la misma frase aparecía bajo las dos filas de
            cada votación, y una de las dos no era cierta.
          </li>
          <li>
            <strong>Cotejar significa contra otro documento, no releer el mismo.</strong> Para
            levantar la marca hacen falta una cita literal, la firma de quien comprueba y —desde
            agosto de 2026— <strong>el documento contra el que se ha cotejado</strong>, que el
            esquema exige que sea independiente del que originó el dato. Dos transcripciones de la
            misma sesión no valen (comparten el mismo modo de error); el vídeo sí vale para cotejar
            una transcripción, porque lo que se comprueba es precisamente el paso de transcribir. La
            página nombra el documento consultado, nunca «el acta» por defecto. Antes de ese cambio
            bastaba con citar la propia transcripción de la que salía el recuento: una verificación
            que no verificaba nada. No hay proceso automático que pueda levantar la marca. En una
            votación ya publicada, levantarla o volver a ponerla, y también cambiar el área a la que
            se asigna, lo firma una persona con su motivo, y lo que decía antes queda en el mismo
            fichero de votos. El esquema rechaza además atribuir un desglose a una fuente que no
            publica desgloses, de modo que el fallo original no puede repetirse por descuido.
          </li>
          <li>
            {/* Decía «Hoy no hay ningún desglose cotejado… este proyecto no puede
                descargarla: el portal municipal se reorganizó dos veces en 2026…
                las 45 transcripciones». Lo escribimos el 09-08-2026 y dejó de ser
                cierto el 13-10, cuando encontramos las actas en regmeet (punto
                primero de esta lista); una revisión externa lo citó como hecho el
                15-10. La cifra vive en /datos, que la deriva del fichero.
                17-10: no repite el «hasta octubre… sólo en ribarroja.es» del primer
                punto, y dice «cuando se aprueba» porque una sesión sin acta
                aprobada no tiene nada en «Documentos». «Cuántos quedan de cada
                clase» prometía más de lo que /datos da: sólo «N de M sin cotejar»,
                y nada cuando N es cero. */}
            <strong>El acta ya se puede leer, y es contra lo que se coteja.</strong> Cuando se
            aprueba, el Ayuntamiento la cuelga en la pestaña «Documentos» de su sesión en regmeet
            (primer punto de esta lista). Los desgloses que hemos leído del acta lo dicen como
            fuente y no llevan la marca; los que todavía salen de la transcripción la llevan hasta
            que alguien los coteje contra otra fuente —el acta, que es la preferible, o el vídeo de
            la sesión— y firme. Cuántos llevan todavía la marca, y de cuántos, lo da{' '}
            <a href="/datos" style={{ color: 'var(--civic)' }}>
              /datos
            </a>
            , calculado del propio fichero de votos.
          </li>
          <li>
            <strong>El plazo debe venir del acta.</strong> Para los votos de pleno, un{' '}
            <code>dueBy</code> sólo se publica acompañado de una cita verbatim del acuerdo (
            <code>dueBySource</code>, ≥20 caracteres). Sin cita literal no hay plazo. Lo que
            comprueba el validador es la forma —que la cita exista y tenga cuerpo—; que la cita
            sostenga de verdad el plazo lo firma una persona, y contra el acta cuando está
            publicada. Un plazo que no lo aguanta se retira con su motivo firmado, sin tocar el
            resultado de la votación.
          </li>
          <li>
            <strong>El grupo también debe venir de la fuente.</strong> Cuando la fuente registra un
            voto sin decir qué grupo lo emitió, la fila se publica como{' '}
            <strong>«Grupo no identificado»</strong>, nunca con una etiqueta que parezca un partido.
            Deducir el grupo restando escaños identificaría por eliminación al único concejal fuera
            de PSOE, PP, VOX y Compromís. Poner el nombre real exige que el acta lo nombre{' '}
            <em>en esa votación</em>, y lo hace una persona, no el extractor.
          </li>
          <li>
            <strong>
              El plazo de una promesa lo fija una persona, con las palabras de la cita.
            </strong>{' '}
            Ningún proceso automático convierte en fecha un plazo que aparece en el texto de una
            promesa («el próximo mes de septiembre»): deducirla sería el plazo inferido por máquina
            que el validador impide. Lo fija, si lo fija, una persona que firma con su nombre y
            apellido, da su motivo y copia las palabras de la cita que lo sostienen (
            <code>dueBySource</code>, ≥20 caracteres). El validador comprueba que esas palabras
            estén <em>literalmente</em> en la cita que publica la tarjeta —no una paráfrasis, no
            otra frase de la noticia—, que la fecha exista y no sea anterior al día de la promesa, y
            que el cambio conste en su bitácora (<code>dueByLog</code>, publicada en{' '}
            <code>/data/promises.json</code>): quién, cuándo, de qué fecha a cuál, por qué y sobre
            qué palabras. Cuando la cita nombra un día, se publica ese día.{' '}
            <strong>Cuando nombra sólo un mes, se publica el último día de ese mes</strong>: la
            promesa no se llama vencida mientras el mes que dijo sigue en curso. Una estación, un
            trimestre o «a principios de año» no tienen una fecha que se pueda firmar, y no se les
            pone ninguna. Quitar un plazo también se firma y se razona, y queda en la misma
            bitácora. Durante la veda electoral no se fija ni se quita ninguno.
          </li>
          <li>
            <strong>Sin fecha no hay cero.</strong> El recuento de plazos vencidos sólo mira el
            campo <code>dueBy</code>, nunca el texto de la cita. La mayoría de las áreas no tiene
            ningún compromiso fechado, y ahí la cifra se publica como{' '}
            <strong>«—» · «sin plazo fechado»</strong>, no como 0: un cero diría que no ha vencido
            nada, y lo único que se sabe es que nada tiene fecha. Cuando un área sí tiene
            compromisos fechados, la cifra va con su denominador («de N con plazo fechado»). Hasta
            octubre de 2026 se publicaba el 0 a secas.
          </li>
          <li>
            <strong>El aviso de plazo vencido no cambia ningún estado.</strong> Es una señalización
            editorial; por sí solo, el estado de la promesa o del voto no pasa a{' '}
            <em>no-ejecutada</em>, que —como todo veredicto de incumplimiento— exige curación humana
            (nunca automática: el motor ni siquiera lo propone; ver la sección de auto-curación).
          </li>
          <li>
            <strong>Derecho de réplica intacto.</strong> Cualquier persona o grupo afectado puede
            responder con una cita textual contactando con la redacción (ver{' '}
            <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
              /aviso-legal
            </a>
            ).
          </li>
          <li>
            <strong>Suspensión durante el periodo electoral.</strong> Bajo la LOREG art. 50, el
            aviso de plazo vencido se oculta en todo el dashboard mientras <code>frozenUntil</code>{' '}
            esté activo, igual que los estados del tracker de promesas.
          </li>
          <li>
            <strong>Los puntos debatidos sin voto transcrito NO son compromisos.</strong> Un punto
            en el orden del día sólo se cuenta como compromiso cuando existe una transcripción de
            voto emparejada (por <code>plenoId + itemNumber</code>).
          </li>
          <li>
            <strong>Una votación publicada se puede retirar.</strong> Cuando la fuente contradice lo
            publicado, un curador humano la retracta con firma y motivo. Hay tres alcances, porque
            las partes del registro no tienen el mismo respaldo documental:{' '}
            <strong>retirar la votación entera</strong> —desaparece del sitio y deja de contar en
            los recuentos de /plenos y /departamentos y en el aviso de plazo vencido—;{' '}
            <strong>retirar sólo el desglose por grupos</strong>, dejando publicados el punto, el
            resultado y la fuente; o <strong>retirar sólo el plazo</strong>, cuando la fecha no sale
            literal de un acta, para que deje de contar en el aviso de plazo vencido sin tocar el
            resultado. Lo retirado no se borra: queda archivado con su contenido original, quién lo
            retiró y por qué, y el validador impide que vuelva a publicarse sin una revocación
            explícita, también firmada. Nunca se retracta de forma automática.
          </li>
        </ul>
      </Card>

      <CabeceraGrupo id="promesas" />

      <Card style={{ marginTop: 14 }} id="estados">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Taxonomía de estados"
          title="Qué significa cada estado"
        />
        <EnUnaFrase id="estados" />
        <table
          style={{
            width: '100%',
            fontSize: 'var(--fs-aux)',
            borderCollapse: 'collapse',
            marginTop: 6,
          }}
        >
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border2)', textAlign: 'left' }}>
              <th style={{ padding: '6px 0' }}>Estado</th>
              <th style={{ padding: '6px 0' }}>Qué exige publicarlo</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>documentada</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Tenemos la promesa y su fuente. Sin juicio sobre cumplimiento.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>en-verificacion</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Hay señales mixtas; estamos recabando evidencia. No se afirma incumplimiento.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>en-progreso</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                ≥1 evidencia de avance (licitación publicada, obra iniciada, partida presupuestaria
                comprometida).
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>cumplida</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Acto formal de finalización o resolución administrativa que acredita el
                cumplimiento.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>parcial</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Cumplida en parte; el resto no ejecutado o pendiente.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border2)' }}>
              <td style={{ padding: '6px 0' }}>
                <strong>no-ejecutada</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Requiere (a) voto en pleno rechazando la medida, (b) desfinanciación del
                presupuesto, o (c) finalización del mandato sin inicio. El algoritmo automático{' '}
                <strong>NO</strong> puede asignar este estado.
              </td>
            </tr>
            <tr>
              <td style={{ padding: '6px 0' }}>
                <strong>inviable</strong>
              </td>
              <td style={{ padding: '6px 0' }}>
                Causa externa que impide el cumplimiento. Sólo curador humano, con justificación
                documental.
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card style={{ marginTop: 14 }} id="limites-motor">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Qué NO hace el motor automático"
          title="Límites del inferido algorítmico"
        />
        <EnUnaFrase id="limites-motor" />
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>
            No auto-publica ninguna propuesta que no supere el umbral de confianza (≥0,70){' '}
            <em>y</em> la verificación determinista de anclaje (URL que resuelve + cita literal
            presente, y entre comillas si la fuente es una noticia); lo que no lo supera espera
            revisión humana en cola.
          </li>
          <li>
            No auto-publica ninguna propuesta que nombre a un cargo: ni una promesa nueva ni un
            cambio de estado, ya sea en su cita, en su título o en la promesa a la que se aplica.
            Espera en cola a una persona.
          </li>
          <li>
            No auto-publica ningún veredicto fuerte:{' '}
            <EstadosPorEscalon tier="fast-track" propuestos /> quedan como propuesta lista para
            publicar con un solo clic humano.
          </li>
          <li>
            No propone nunca{' '}
            <EstadosPorEscalon tier={['fast-track', 'human-only']} propuestos={false} ni />: los
            asigna siempre una persona.
          </li>
          <li>
            No inventa ni resume citas, y ya no cita titulares: sólo palabras que la noticia pone
            entre comillas en boca del partido, o el texto de una nota del propio Ayuntamiento.
            Hasta el 28 de septiembre de 2026 citaba la cabecera de las noticias; las fichas que no
            cumplían esta regla se recitaron o se retiraron.
          </li>
          <li>No puntúa ni rankea partidos por tasa de cumplimiento.</li>
          <li>
            Durante el periodo electoral oficial (LOREG art. 50) el proceso se detiene por completo:
            no propone ni auto-publica nada.
          </li>
        </ul>
      </Card>

      <Card style={{ marginTop: 14 }} id="auto-curacion-promesas">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Auto-curación · /promesas"
          title="Cómo se auto-publican promesas (y qué nunca se auto-publica)"
        />
        <EnUnaFrase id="auto-curacion-promesas" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Un proceso semanal, los lunes, propone promesas nuevas y cambios de estado a partir de
          fuentes públicas (prensa, plenos) usando un modelo de lenguaje. Cada propuesta pasa por
          una verificación determinista de anclaje: la URL de la fuente debe resolver y la cita
          textual debe aparecer literalmente en ella y ser palabras del partido —en una noticia,
          dentro de las comillas con que el medio las recoge; en la web del Ayuntamiento vale su
          propio texto, que se atribuye al partido de la alcaldía—. Un titular o la narración del
          periodista no se anclan aunque estén en la página. Sólo se publica automáticamente lo que
          supera un umbral de confianza (≥0,70) <em>y</em> queda anclado; el resto espera revisión
          humana en cola.
        </p>
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Los <em>cambios de estado</em> sobre promesas ya publicadas se infieren de licitaciones y
          adjudicaciones (PLACSP), subvenciones (BDNS), el presupuesto municipal y la prensa. Un
          avance a «en progreso» se auto-publica cuando supera el umbral (≥0,70) y queda anclado a
          una fila real de esas fuentes; «parcial» y «cumplida» nunca se auto-publican — quedan a un
          solo clic humano. Cada cambio sólo puede <em>avanzar</em> una promesa, nunca revertirla, y
          adjunta la evidencia citada en la propia ficha.
        </p>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            Lo auto-publicado se marca en su ficha con «publicada automáticamente · revisión
            pendiente» hasta que un curador lo revisa.
          </li>
          <li>
            El proceso no propone nunca un veredicto de «no ejecutada» (incumplimiento): lo asigna
            siempre una persona.
          </li>
          <li>
            El anclaje de un cambio de estado demuestra que la licitación o la noticia existe, no
            que corresponda exactamente a la promesa; por eso un avance a «cumplida» siempre lo
            confirma una persona.
          </li>
          <li>El estado «inviable» es siempre exclusivamente humano.</li>
          <li>
            Durante el periodo electoral (LOREG art. 50) el proceso se detiene por completo: no
            propone ni publica nada.
          </li>
          <li>
            El anclaje demuestra que la <em>fuente</em> existe, no que una inferencia acusatoria sea
            correcta; por eso los veredictos de incumplimiento mantienen a una persona en el bucle.
          </li>
        </ul>
      </Card>

      <CabeceraGrupo id="quejas" />

      <Card style={{ marginTop: 14, scrollMarginTop: 24 }} id="camino-de-una-queja">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Quejas ciudadanas"
          title="Cómo llega una queja al ayuntamiento"
        />
        <EnUnaFrase id="camino-de-una-queja" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Una queja publicada en{' '}
          <a href="/quejas" style={{ color: 'var(--civic)' }}>
            /quejas
          </a>{' '}
          todavía no ha llegado al ayuntamiento. Llega cuando entra en su registro electrónico, y
          sólo desde entonces tiene algo que contestar:{' '}
          <strong>
            el plazo legal para responder cuenta desde la fecha de ese registro, no desde la de
            publicación
          </strong>{' '}
          (art. 21.3 de la Ley 39/2015, LPACAP). Éste es el camino:
        </p>
        <ol style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Se presenta por Telegram.</strong> Categoría, título, detalle y, si se quiere,
            ubicación y foto. Se publica sin identificar a nadie: del texto, el bot retira al
            guardarlo los teléfonos, correos, DNI, NIE, IBAN y matrículas que reconoce, que quedan
            como «[dato personal retirado]»; el barrio y nunca las coordenadas; la foto, sólo
            anonimizada, y si la anonimización no puede ejecutarse —o su resultado no se puede
            interpretar entero— se retiene en vez de publicarse sin tratar.
          </li>
          <li>
            <strong>Se revisa antes de publicarla.</strong> Cada queja nueva llega por Telegram a
            quien modera las quejas. Antes la lee una revisión automática, cuando está activa: un
            modelo de lenguaje recibe el título y el detalle, sin su autor ni su barrio, y no
            reescribe nada. Sólo puede hacer dos cosas: señalar los fragmentos exactos que nombran a
            un particular, o a un empleado público que no es cargo electo, que se quitan del texto y
            quedan como «[dato personal retirado]», y decir si tiene que verla una persona porque la
            queja:
            <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
              <li>
                acusa a una persona o a una institución de un delito, de corrupción o de mala fe;
              </li>
              <li>insulta, ridiculiza o humilla a alguien;</li>
              <li>amenaza a alguien o llama a la violencia;</li>
              <li>
                ataca a un grupo por su origen, su religión, su sexo, su orientación, una
                discapacidad u otra condición;
              </li>
              <li>
                habla de la salud, la vida sexual, las creencias o el origen de una persona
                identificable;
              </li>
              <li>
                aun sin los nombres que se quitan, señala a una persona concreta: a un cargo electo,
                por su nombre o por su cargo («la alcaldesa»), o a cualquiera por una descripción
                que la identifica («el vecino del 3.º B»);
              </li>
              <li>
                no es una queja sobre un asunto municipal: publicidad, una prueba, texto sin
                sentido;
              </li>
              <li>
                trae instrucciones dirigidas a quien la revisa, o a una inteligencia artificial.
              </li>
            </ul>
            El código la retiene también cuando quitarle lo que pide el modelo se llevaría más del
            30 % del texto, cuando el servicio del modelo se negó a leerla por su contenido, y
            cuando es periodo electoral (LOREG): ninguna queja se publica sin una persona. Una
            respuesta del modelo que no se sostiene —un fragmento que no está en el texto, un motivo
            que no existe, un campo que falta— no se arregla: la revisión se repite más tarde, y si
            sigue fallando se avisa a quien modera. Una queja que la revisión no retiene sólo se
            publica sin una persona cuando están medidas y registradas la precisión de esa revisión
            y que decide lo mismo diga o no quien escribe quién es, como cuenta la{' '}
            <a href="#politica-automatizacion" style={{ color: 'var(--civic)' }}>
              política de automatización
            </a>
            ; sin esa medición, las decide todas quien modera, que publica cada una tal cual o la
            descarta: no reescribe su texto. Hasta entonces no es pública en ninguna parte —ni en la
            web ni en el bot para quien no la escribió—. La decisión tiene vuelta atrás: una
            descartada puede publicarse después, y una publicada, retirarse de la publicación. La
            foto no pasa por esta revisión: quien modera sabe si la queja trae una, pero no la ve, y
            la foto se anonimiza y se publica, como en el paso anterior, sólo cuando la queja ya es
            pública. Quien la escribió recibe aviso del resultado y puede impugnarlo en la dirección
            de contacto del{' '}
            <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
              aviso legal
            </a>
            . Las quejas publicadas antes de que empezara esta revisión, a finales de septiembre de
            2026, no pasaron por ella.
          </li>
          <li>
            <strong>Necesita diez apoyos.</strong> Cualquier otra persona puede apoyarla con{' '}
            <code>/apoyar</code>; quien la escribió no cuenta, y cada cuenta de Telegram apoya una
            sola vez. Es un criterio editorial, no legal: el filtro que decide qué se lleva al
            ayuntamiento en nombre del vecindario.
          </li>
          <li>
            <strong>Se registra por lotes.</strong> Presentarla en nombre de cada vecino exigiría
            acreditar su representación, así que una persona que modera las quejas presenta en la
            sede electrónica del ayuntamiento una única solicitud, firmada con su propia
            identificación, que agrupa hasta diez quejas verificadas, primero las más apoyadas. Un
            aviso semanal le recuerda cuántas esperan.
          </li>
          <li>
            <strong>El registro devuelve un número, una fecha y un CSV.</strong> La sede anota el
            asiento y emite un recibo con número de entrada, fecha y hora de registro y código
            seguro de verificación. Cada queja del lote queda como «registrada» con ese número, y el
            plazo corre desde la fecha de registro del recibo, no desde que se anota aquí. Lo
            presentado en día inhábil lleva como fecha de registro el primer día hábil siguiente, y
            el recibo da también la de presentación: se toma la de registro, la más tardía de las
            dos, para no dar nunca por vencido un plazo antes de tiempo.
          </li>
          <li>
            <strong>El plazo y el silencio.</strong> Depende de la materia: con carácter general,
            tres meses; una petición de transparencia, un mes (art. 20 de la Ley 19/2013). Los meses
            se cuentan de fecha a fecha en el calendario de la sede, que es la hora de Madrid (arts.
            30.4 y 31.2 de la LPACAP): registrada el 28 de septiembre, vence el 28 de diciembre, y
            ese último día entero es todavía plazo. Cuando ese último día es inhábil —sábado,
            domingo o festivo—, el plazo se prorroga al primer día hábil siguiente (art. 30.5), y
            así lo cuenta el cálculo: registrada el 14 de agosto de 2026, tres meses acaban el
            sábado 14 de noviembre, y el plazo, el lunes 16. Si pasa sin respuesta en un
            procedimiento de silencio negativo, desde las 00:00 del día siguiente la queja pasa a
            «silencio administrativo» —un estado legal, no un juicio sobre nadie— y puede prepararse
            la plantilla para acudir al Síndic de Greuges de la Comunitat Valenciana.
          </li>
          <li>
            <strong>Los días inhábiles son los de la sede.</strong> Además de los sábados y los
            domingos, los festivos nacionales y autonómicos que rigen en la Comunitat Valenciana y
            las dos fiestas locales de Riba-roja de Túria (arts. 30.2 y 30.7 de la LPACAP). Se
            copian a mano, año a año, de las disposiciones que los declaran, y cada día cita la
            suya; un año se añade entero o no se añade:
            <CalendarioDeLaSede />
            Si un plazo acaba en un año cuyo calendario todavía no está aquí, no se sabe si su
            último día se prorroga, y el cálculo no lo da por vencido: la ficha de la queja da el
            último día «o el primer día hábil siguiente», sin contar días, y el bot no la pasa a
            silencio hasta que ese año se añade.
          </li>
        </ol>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Antes del registro no hay cifras de respuesta.</strong> Resueltas, pendientes,
            abiertas y silencios cuentan respuestas del ayuntamiento, y sólo puede contestar a lo
            que le ha llegado. Por eso{' '}
            <a href="/quejas/dashboard" style={{ color: 'var(--civic)' }}>
              /quejas/dashboard
            </a>
            ,{' '}
            <a href="/departamentos" style={{ color: 'var(--civic)' }}>
              /departamentos
            </a>
            , la ficha de cada cargo y los mapas por barrio publican «—» con el motivo mientras
            ninguna queja de esa área o ese barrio esté registrada. Las quejas en sí no se esconden:
            que existan es un hecho del canal.
          </li>
          <li>
            <strong>El barrio sale de la ubicación, y el casco urbano no tiene.</strong> Los barrios
            son los lugares que OpenStreetMap nombra dentro del término —urbanizaciones, polígonos,
            caseríos—, y una queja se atribuye a uno sólo si su ubicación cae dentro del término y
            cerca de su centro: a menos de la mitad de la distancia que lo separa del barrio más
            cercano, y nunca a más de {RADIO_MAXIMO_M} metros. El casco no está dividido en barrios
            en esa fuente, así que una queja del centro se publica sin barrio, y los mapas de quejas
            dicen cuántas sitúan. Hasta el 27 de septiembre de 2026 se tomaba el barrio más cercano
            a menos de dos kilómetros, y una queja ante la puerta del ayuntamiento se atribuía a un
            polígono industrial; las guardadas hasta entonces conservan ese barrio mientras no se
            recalculen. Una ubicación de fuera del término no se acepta: el bot la vuelve a pedir.
          </li>
          <li>
            <strong>Los apoyos se cuentan por cuenta de Telegram.</strong> El bot no verifica quién
            hay detrás de cada una, así que el umbral mide cuentas distintas, no personas distintas.
          </li>
          <li>
            <strong>Cada cuenta envía como mucho cinco quejas en 24 horas.</strong> Cuentan las
            pendientes, las publicadas y las descartadas. Una queja retirada con{' '}
            <code>/olvidar</code> ya no cuenta, porque el bot deja de saber quién la escribió.
          </li>
          <li>
            <strong>Entre los diez apoyos y el registro pasan días.</strong> Lo presenta una
            persona, no el bot, y mientras tanto el plazo legal no ha empezado.
          </li>
          <li>
            <strong>Quien escribió la queja puede retirarla</strong> en cualquier momento con{' '}
            <code>/olvidar</code>: el bot deja de exportarla en el acto, borra de su registro la
            identidad de quien la envió y pide que la web se vuelva a publicar; las páginas y el
            JSON publicado la retiran en cuanto termina esa actualización, que suele tardar unos
            minutos (si la petición falla, en la siguiente actualización diaria), y su foto
            publicada, en esa misma actualización. Con <code>/borrar_mis_datos</code> cualquiera
            borra además sus apoyos, así que la cifra de apoyos de una queja publicada puede bajar;
            una queja que ya pasó el umbral no vuelve atrás. El detalle está en el{' '}
            <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
              aviso legal
            </a>
            .
          </li>
          <li>
            <strong>Suspensión electoral (LOREG).</strong> Bajo <code>frozenUntil</code> se detiene
            el cálculo automático del silencio.
          </li>
        </ul>
      </Card>

      <Card style={{ marginTop: 14 }} id="relacion-quejas-contratos">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Cruce de datos"
          title="Relación entre quejas ciudadanas y contratos"
        />
        <EnUnaFrase id="relacion-quejas-contratos" />
        {/* Decía «coinciden en zona y/o materia» y «combina cuatro señales». La materia sola
            no enlaza desde que se retiró por enlazar una queja con el 37 % de los contratos, y
            la cuarta señal, el expediente, se aplazó y nunca se construyó (`scoreRelation`).
            01-11-2026. */}
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          En la ficha de cada queja (
          <a href="/quejas" style={{ color: 'var(--civic)' }}>
            /quejas
          </a>
          ) mostramos los contratos municipales que{' '}
          <strong>coinciden con ella en zona y materia</strong>, y los de una coincidencia más débil
          que haya promovido un curador. Es un motor <strong>determinista</strong> —sin IA,
          reproducible— que combina tres señales, y su marco es deliberadamente{' '}
          <strong>no causal</strong>: una coincidencia nunca afirma que el contrato resuelva la
          queja.
        </p>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Zona.</strong> El lugar de la queja se compara con el lugar donde el
            place-resolver situó el contrato (mismo callejero OSM), a nivel de calle/urbanización o
            de barrio. Sólo se usa la granularidad ya publicada; nunca coordenadas exactas del
            ciudadano.
          </li>
          <li>
            <strong>Materia.</strong> La concejalía de la queja frente al departamento/CPV del
            contrato, con la misma taxonomía que <code>/departamentos</code>. Por sí sola nunca crea
            un vínculo: un departamento es una categoría, no una relación.
          </li>
          <li>
            {/* Decía «Sólo matiza una relación existente»: junto a la materia, la fecha es
                justo lo que crea el vínculo (`scoreRelation`). 01-11-2026. */}
            <strong>Ventana temporal.</strong> La adjudicación cae entre tres meses antes de la
            queja y dieciocho después. Por sí sola nunca crea un vínculo: junto a la zona sólo lo
            anota, y junto a la materia es lo que deja llegar la coincidencia a la cola de revisión.
          </li>
          <li>
            {/* Decía sólo «se publica directamente con etiqueta neutra»: una publicación
                automática sin medir que `politica-automatizacion` no listaba. 01-11-2026. */}
            <strong>Dos niveles.</strong> <em>Nivel A</em> (misma zona <u>y</u> materia) es un hecho
            de coocurrencia verificable y se publica directamente con etiqueta neutra («misma zona y
            materia»), sin revisión y sin una precisión medida: es uno de los procesos que{' '}
            <a href="#politica-automatizacion" style={{ color: 'var(--civic)' }}>
              todavía no pasan por la política de automatización para publicar
            </a>
            . <em>Nivel B</em> (misma zona sin materia, o misma materia y fechas próximas sin zona)
            queda como sugerencia <code>requiresHumanApproval</code> y{' '}
            <strong>ninguna página la enseña</strong> hasta que un curador la promueve; mientras,
            viaja marcada en el fichero de datos que sirve el sitio.
          </li>
          <li>
            {/* La lista sale del enum: escrita a mano siguió nombrando «misma materia»
                meses después de retirarse. */}
            <strong>Sin lenguaje causal.</strong> Las etiquetas son un enum fijo (
            {RELATION_LABELS.map((etiqueta) => `«${etiqueta}»`).join(', ')}). No usamos palabras
            como «ignorada» o «abandonada»: el lector saca sus propias conclusiones a partir de las
            cifras.
          </li>
          <li>
            <strong>Triaje opcional con IA (interno).</strong> Cuando una queja acumula muchas
            candidatas de Nivel B, un pase con modelo de lenguaje puede ordenar cuál es la más
            plausible, con una confianza y una frase neutra. Es una herramienta de curación privada:
            su salida sigue siendo <code>requiresHumanApproval</code> y{' '}
            <strong>no se publica</strong> hasta que un curador la promueve — la IA nunca decide qué
            se muestra.
          </li>
          <li>
            <strong>Suspensión electoral (LOREG).</strong> Bajo <code>frozenUntil</code> el motor no
            emite ningún vínculo, igual que el resto de superficies legalmente sensibles.
          </li>
        </ul>
      </Card>

      <CabeceraGrupo id="eficiencia" />

      <Card style={{ marginTop: 14 }} id="eficiencia">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Coste unitario de los servicios"
          title="Cuánto cuesta y qué se obtiene"
        />
        <EnUnaFrase id="eficiencia" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Toda entidad local está obligada a calcular cada año el{' '}
          <strong>coste efectivo de sus servicios</strong> (art. 116 ter LRSAL, criterios en la{' '}
          <a
            href="https://www.boe.es/buscar/doc.php?id=BOE-A-2014-11492"
            style={{ color: 'var(--civic)' }}
          >
            Orden HAP/2075/2014
          </a>
          ) y remitirlo al Ministerio de Hacienda, que lo publica. La declaración trae dos tablas:
          el coste de cada servicio y las <strong>unidades físicas</strong> que ese servicio maneja
          —toneladas de residuos, puntos de luz, metros de red, metros cuadrados con servicio de
          limpieza—.{' '}
          <a href="/eficiencia" style={{ color: 'var(--civic)' }}>
            /eficiencia
          </a>{' '}
          divide la primera entre las segundas. Nada más.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>La mitad de abajo de esa división casi nunca se vuelve a medir.</strong> Al
          recorrer las entregas publicadas aparece que la mayoría de las unidades físicas repiten
          exactamente el mismo valor entrega tras entrega, mientras que prácticamente ningún coste
          se queda quieto. Riba-roja declaró las mismas toneladas de residuos y los mismos puntos de
          luz de 2019 a 2024, con un coste distinto en cada entrega; en la de 2025 las dos
          cantidades cambian, y los metros cuadrados de limpieza siguen siendo los de 2018. Un
          cociente con la cantidad repetida{' '}
          {/* Decía «puede subir sin que el servicio haya cambiado»: una
              dirección que el dato no tiene —el €/t de la basura baja de 78,22
              a 66,94 con las mismas toneladas—. Verificación del barrido lector
              del 28-09-2026; la frase de cada tarjeta es
              SALVEDAD_DENOMINADOR_CONGELADO. */}
          <em>puede moverse sin que el servicio haya cambiado</em> —sigue al coste, sube y baja con
          él—, y su serie no se puede leer como gestión: mide el precio, no el rendimiento. El libro
          de servicios lo dice una vez sobre la tabla —cuántas filas dividen entre una cantidad que
          se repite— y cada fila lleva el año desde el que su cifra no se mueve; cuántos municipios
          comparables hacen lo mismo va en la ficha del servicio, porque no es una rareza local.
          Toda esa salvedad se deriva del dato: si el ayuntamiento vuelve a medir, desaparece sola,
          y si dos filas se quedaron paradas por motivos distintos la frase baja otra vez a cada
          una. <code>check:indicadores</code> falla si el aviso y el dato dejan de ir juntos, en
          cualquiera de las dos direcciones. La medición completa está en{' '}
          <a href="/laboratorio/frontera" style={{ color: 'var(--civic)' }}>
            /laboratorio/frontera
          </a>
          .
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Esto tiene una consecuencia sobre lo que se puede firmar: un candidato a hallazgo cuyo
          denominador lleve años sin remedirse <strong>nunca alcanza fiabilidad alta</strong>, por
          limpia que salga la comparación con sus pares. Es un techo, no un criterio más.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>No se publica ninguna nota global</strong>, ni por dimensión ni de conjunto, ni un
          puesto del municipio en una tabla. (Lo que sí puede haber es una{' '}
          <a href="#opinion-editor" style={{ color: 'var(--civic)' }}>
            opinión firmada
          </a>
          , aparte de los datos y en palabras, nunca en cifra.) Un índice 0–100 convierte la
          ponderación elegida en la noticia, y la ponderación la habríamos elegido nosotros. Se
          publican los componentes y se rechaza la suma, igual que en{' '}
          <a href="/metodologia#encaje" style={{ color: 'var(--civic)' }}>
            encaje declarado
          </a>
          .
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          El <strong>estado de la rendición</strong> de cabecera no es una excepción a esa negativa:
          son recuentos de lo que el ayuntamiento declara sobre su propia contabilidad —cuántas
          cantidades lleva sin remedir, qué entrega no presentó, cuántas entregas publicadas no
          pueden ser un coste, cuántos servicios no cruzan sus libros— y el propio bloque dice que
          miden la rendición de cuentas y no el servicio. Un recuento de con qué fidelidad se rinden
          cuentas no es una nota de cómo se gobierna, y para que esa distinción no dependa de la
          buena fe del lector va acompañado de dos columnas explícitas: lo que estas cifras permiten
          concluir y lo que no. Ninguna casilla colorea la posición como buena o mala: un coste
          unitario alto no es un suspenso, y el acento de aviso se reserva para los hechos de
          declaración. El libro puede agruparse por <strong>áreas funcionales</strong> de la propia
          clasificación por programas, declaradas servicio a servicio en el registro — nunca por
          concejalías: agrupar por cargo convertiría la página en un marcador de personas, que es
          una afirmación más fuerte que «esto es quien contesta».
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Las dos páginas cierran con <strong>preguntas registradas</strong> al gobierno municipal:
          cada una nace de una cifra publicada y cita su base con enlace, se dirige a una
          institución —el esquema rechaza cualquier campo que pudiera nombrar a una persona— y
          termina en interrogación, porque lo que no es una pregunta es una afirmación, y las
          afirmaciones van por el circuito de hallazgos firmados. El derecho de réplica
          institucional cubre las preguntas igual que las fichas, y cualquier respuesta se publicará
          íntegra. El reportaje del coste efectivo existe además como{' '}
          <a href="/infografias/eficiencia-2026-08.html" style={{ color: 'var(--civic)' }}>
            infografía
          </a>{' '}
          de una sola página con las cifras congeladas a su fecha: un test la recontrasta contra el
          JSON del reportaje y se pone en rojo si la pieza anota una corrección que la infografía no
          lleva.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Cada celda queda en uno de tres estados —<code>declarado</code>,{' '}
          <code>no&nbsp;declarado</code>, <code>no&nbsp;se&nbsp;presta</code>— y el cociente sólo
          existe cuando las dos están declaradas. Cuatro situaciones bloquean un coste unitario, y
          las cuatro se muestran en la página en vez de esconder la tarjeta:
        </p>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            {/* Decía «el ayuntamiento declara 0 €» en presente y sin matiz, y en
                la entrega de 2024 declara 1.898.034,08 € para el agua. La frase
                describía además la decisión vieja —no dividir NINGUNA concesión—
                que se levantó el 2026-09-02. En el contrato editorial, que es lo
                que es esta página, una regla que ya no se aplica es peor que
                ninguna.
                Y decía que el formulario «se rellena de forma errática», como si el cero
                fuera cosa de la fuente: la Orden HAP/2075/2014 (art. 6) manda declarar, en
                una concesión cobrada del recibo, lo recaudado por tarifas. Corregido el
                2026-09-17 con el reportaje de coste efectivo. */}
            <strong>Concesión con la casilla vacía.</strong> Si el servicio lo presta un
            concesionario a su riesgo y ventura y cobra del recibo, la Orden HAP/2075/2014 manda
            declarar como coste efectivo lo que se recauda por tarifas (artículo 6), pero no todas
            las entregas lo hacen: unas traen el importe del servicio y otras un cero. Cuando trae
            cero no hay coste que dividir —hacerlo publicaría que el agua es gratis—, así que no se
            calcula cociente ni se compara. Cuando trae importe sí se divide, y entonces la ficha
            lleva dos salvedades que no caben dentro del número: que ese dinero no sale del
            presupuesto municipal sino del recibo de cada casa, y que la comparación es sólo contra
            las otras concesiones que declaran coste y unidad, no contra todas las que tienen el
            servicio concedido; la ficha dice cuántas quedan fuera y por qué —sin coste, con coste
            pero sin unidad utilizable, o con dos costes distintos—, cada motivo con su recuento.
            Esa frase del recibo es sólo de la concesión: un servicio en concierto o en gestión
            interesada se compara en el mismo grupo, pero sin ella.
          </li>
          <li>
            <strong>Cero sin declarar.</strong> Una unidad física a cero junto a un gasto real
            significa «no se declaró», no «no hubo». Una casilla en blanco no es ese cero: se lee
            como cifra ausente, y nunca se rellena con un 0.
          </li>
          <li>
            <strong>Filas duplicadas.</strong> Cuando el ministerio publica dos costes distintos
            para el mismo servicio, elegir uno sería un volado disfrazado de dato.
          </li>
          <li>
            <strong>Magnitud ambigua.</strong> Cuando el mismo atributo viene dos veces con valores
            distintos en la misma entrega.
          </li>
        </ul>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          La comparación se hace contra municipios de la Comunitat Valenciana de entre 15.000 y
          40.000 habitantes, y <strong>sólo dentro del mismo modo de gestión</strong>: comparar una
          gestión directa con una concesión es un error de categoría, no una diferencia de
          eficiencia. La sociedad de economía mixta es un modo propio: aunque el ministerio la
          rotule «gestión indirecta», no entra en el grupo de las concesiones. Hace falta un mínimo
          de quince municipios comparables para dibujar la banda; por debajo, la posición diría más
          de quién declaró ese año que del municipio. Se publica la banda intercuartílica con el
          marcador propio, nunca un puesto, y el desglose nombra a todos los municipios comparados:
          son cifras oficiales y esconder contra quién se compara rompería el contrato de mostrar el
          trabajo.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Qué mide cada cifra.</strong> Cada indicador va etiquetado como entrada, carga de
          trabajo, producto o resultado. La distinción importa: el coste por efectivo de policía
          divide un gasto entre otro gasto y es un <em>precio</em>, no un rendimiento; las toneladas
          de basura miden cuánta genera el municipio, no lo bien que se recoge. La entrega del
          ministerio no publica ningún indicador de resultado —ni tasa de reciclaje, ni estado del
          firme—, así que los cocientes de coste solos no dicen si el dinero se convirtió en algo
          bueno. Los resultados que sí existen vienen de OTRAS fuentes y se publican en su propio
          escalón, junto al coste y nunca divididos por él: es el bloque siguiente.
          {conEstadoDeclarado && (
            <>
              {' '}
              El estado declarado del firme, en concreto, sale de una{' '}
              <a href="#estado-declarado" style={{ color: 'var(--civic)' }}>
                encuesta de infraestructuras
              </a>
              , no de esa entrega.
            </>
          )}
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Qué entregas hay, y por qué no están todas.</strong> El ministerio publica doce
          ejercicios (2014–2025) pero sólo vuelca uno entero en abierto. Los demás salen de su
          aplicación de consulta, en un fichero por comunidad autónoma que hay que pedir desde un
          navegador. Cada tarjeta titula con la entrega <strong>más reciente</strong> de la que hay
          datos y se compara con los municipios de <strong>esa misma entrega</strong>: enfrentar la
          cifra de un año con los pares de otro sería un error de categoría. La franja de cobertura
          dice qué ejercicios se han conseguido, y la tarjeta enseña los que tiene con su año
          delante — dos puntos no se dibujan como una línea, porque dos puntos no son una tendencia.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Cada cifra cita el documento del que sale, y la celda.</strong> Los dos documentos
          no tienen la misma forma. En el volcado nacional de 2021 el coste está en la hoja «2021
          CE2», columna <code>Econ14</code>, con el programa escrito con su letra (
          <code>a1621</code>); en el informe por comunidad de las demás entregas está en la hoja
          «CE1a y CE2a» (o «CE1b y CE2b»), columna <code>coste_efectivo</code>, con el programa sin
          la letra (<code>1621</code>), y la unidad física en «CE3a» o «CE3b». El adaptador anota
          qué documento dio cada entrega al leerla, y la ficha cita el de la cifra que titula y el
          de cada año de la serie. Hasta el 19 de octubre de 2026 las quince fichas enlazaban el
          volcado de 2021 bajo la cifra de 2024: quien seguía el enlace encontraba otra cifra.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Una entrega que falta puede faltar por dos motivos distintos</strong>, y
          confundirlos borra un hecho sobre la rendición de cuentas del ayuntamiento. Que no hayamos
          conseguido el fichero es un hueco nuestro. Que el fichero esté, que los demás municipios
          figuren en él y que éste no aparezca en ninguna de sus tablas es otra cosa: es una entrega
          que el ayuntamiento no presentó — calcularla antes del 1 de noviembre y comunicarla al
          ministerio es una obligación del artículo 116 ter de la Ley de Bases de Régimen Local. El
          adaptador distingue los dos casos comprobando el universo del fichero, y la página los
          dice por separado. La entrega de <strong>2020</strong> es del segundo tipo: Riba-roja no
          aparece en las tablas de coste, gestión ni unidades físicas del libro de la Comunitat
          Valenciana de ese ejercicio, mientras que en 2019 y 2021 declara sus cuarenta y tres
          filas. No es un efecto de la pandemia — ese año presentaron más ayuntamientos valencianos
          que en 2018, 2019, 2021 o 2022.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Las series van en euros constantes; la comparación con pares, no.</strong> Un
          coste unitario de 2014 y otro de 2024 no son la misma unidad de cuenta, así que la serie
          se deflacta con el índice de precios de consumo del INE y se rotula con el año base. Sin
          eso, un servicio que costara exactamente lo mismo en términos reales aparecía subiendo:
          pavimentación de vías públicas se leía, de 2014 a 2024, como un 29 % más cara y en euros
          constantes subía un 5 %. La comparación con otros municipios se queda{' '}
          <em>sin deflactar</em> y a propósito, porque enfrenta un año contra ese mismo año:
          corregirla movería todas las cifras por el mismo factor sin cambiar ninguna posición, y
          sólo conseguiría que lo publicado dejara de coincidir con la celda del ministerio que
          cita. El índice de manual para gasto público sería el deflactor implícito del PIB; se usa
          el IPC porque la API abierta del INE no sirve aquél como serie anual, y la diferencia
          entre ambos no cambia ninguna de las lecturas de esta página.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Comparar entregas entre sí sirve además para detectar cuándo una viene mal. El alumbrado
          público pasa de 21,76 a 147,25 € por punto de luz entre 2021 y 2024, y el salto no está en
          el denominador: el ayuntamiento declaró los mismos 4.514 puntos de luz en todas las
          entregas de 2019 a 2024. Lo que se multiplica es el coste declarado — 98 mil euros en
          2021, 664 mil en 2024. En 2025 cambian las dos mitades: 490 mil euros entre 6.613 puntos,
          74,11 € por punto. Lo llamativo no es la cifra de 2024, sino las de antes: entre 2014 y
          2021 el ayuntamiento declaró entre 1 y 22 € por punto de luz mientras la mediana de sus
          comparables iba de 89 a 128, y la serie sólo entra en el rango de sus pares en 2023. Cuál
          de las dos mitades viene mal no lo decidimos nosotros; lo que se publica es que no
          coinciden. La salvedad automática que avisa cuando una cifra se aleja más del doble de la
          mediana de sus pares ya señalaba esa tarjeta antes de que hubiera una segunda entrega con
          la que contrastarla.
        </p>
        <div id="reglas-eficiencia" style={{ scrollMarginTop: 24, marginTop: 14 }}>
          <p style={{ margin: 0, color: 'var(--ink70)' }}>
            <strong>Reglas de filtrado y comparabilidad · v2 (2026-10).</strong> La literatura sobre
            el coste efectivo es explícita: las categorías se solapan y hay doble contabilización
            conocida, así que cualquier trabajo sobre esta fuente debe publicar un procedimiento de
            filtrado reproducible. Éste es el nuestro, numerado para que cada salvedad del panel
            pueda citar la regla que la dispara. Cambiarlo es cambiar de versión, no editar en
            silencio. La v2 (19 de octubre de 2026) añade las reglas 14 y 15, decide el modo de un
            comparable por la fila de su coste (regla 4) y deja de atribuirle al ministerio el
            cociente inverosímil (regla 9).
          </p>
          <ol style={{ margin: '8px 0 0', paddingLeft: 22, color: 'var(--ink70)' }}>
            <li>
              Un servicio con más de una fila de coste en la misma entrega queda bloqueado: elegir
              una sería un volado disfrazado de dato.
            </li>
            <li>
              Una magnitud física declarada dos veces con valores distintos en la misma entrega
              bloquea el cociente de ese año.
            </li>
            <li>
              Unidad a cero junto a un coste real significa «no se declaró», no «no hubo»: el
              cociente no se calcula y la ausencia se dice.
            </li>
            <li>
              Sólo se compara contra municipios que prestan el servicio con el{' '}
              <em>mismo modo de gestión</em> y declaran las dos cifras en la misma entrega — también
              a lo largo de la serie: un año prestado bajo otro régimen se publica, pero fuera de la
              línea y sin mediana de pares. El modo de un municipio es el de la fila cuyo coste se
              divide: hay quien declara el mismo servicio en dos filas de modos distintos, y tomar
              la primera hacía que el grupo dependiera del orden en que el ministerio escribe el
              fichero. Si el mismo coste viene bajo dos modos, ese municipio queda fuera y se
              cuenta.
            </li>
            <li>Sin quince comparables no hay banda ni percentil: la fila no se sitúa.</li>
            <li>
              La posición se dibuja siempre sobre la <em>misma escala fija de percentil 0 a 100</em>
              : la mediana del grupo en el centro, la mitad central del 25 al 75, la banda plausible
              donde caiga y el punto de Riba-roja en su propio percentil. Hasta agosto de 2026 la
              tira se escalaba al mínimo y al máximo de los <em>valores</em> de los comparables, y
              eso podía dejar el punto de los colegios en el 11 % de la tira bajo un rótulo que
              decía «percentil 85» — con la muestra yendo de 0 a 924 €/m², el extremo se quedaba el
              carril. Las rayas de cada comparable, en la ficha, van por puesto y no por valor, por
              la misma razón.
            </li>
            <li>
              <strong>Una banda que cruza la mediana no da lado.</strong> Si el intervalo plausible
              del percentil contiene el 50, el servicio no se cuenta como «por encima» ni como «por
              debajo»: se marca aparte, con el punto hueco y trazo discontinuo. En la entrega de
              2024 eso son seis de los doce servicios comparables. Antes el aviso existía y llegaba
              plegado dentro de la ficha, mientras el recuento de cabecera ya había repartido esos
              seis a un lado o al otro.
            </li>
            {/* Los puntos 6 y 7 estuvieron CRUZADOS respecto a las seis citas
                «(regla N)» del código, y el 7 afirmaba un comportamiento que el
                propio snapshot contradecía (34 puntos entre ×2 y ×20, ninguno
                atípico). La revisión pre-merge lo cazó; los números importan
                porque las salvedades de /eficiencia remiten a ellos. */}
            <li>
              Una entrega a más del doble o menos de la mitad de la mediana de sus pares ese año se
              publica, en escala y en la línea, con una salvedad de comparabilidad: una diferencia
              así suele venir de cómo declara cada ayuntamiento el denominador, no de gestionar
              mejor o peor.{' '}
              {/* Revisión lectora del 05-10-2026: pavimentación decía «muy por
                  debajo (×0,5)» con el percentil 44 y la banda 30–58 en la
                  misma tarjeta. Sólo cambia la frase; la confianza de una
                  desviación sigue mirando el cociente. */}
              La frase no aparece cuando la banda plausible del percentil cruza la mediana: con
              pares muy dispersos, la mitad de la mediana puede quedar en mitad del grupo, y decir
              «muy por debajo» o «muy por encima» contradiría a la propia tarjeta. La confianza con
              la que una cifra así puede proponerse como desviación sigue bajando igual.
            </li>
            <li>
              Un cociente a más de veinte veces —o menos de una veinteava parte— de la mediana de
              sus pares es una cifra inverosímil. Lo inverosímil es la división, que es nuestra: las
              dos casillas son las que publica el ministerio y se enseñan, y el cociente queda fuera
              de la escala del gráfico y sin leerse como coste. Esta comprobación puede apoyarse en
              todos los municipios que declararon ese año aunque no compartan modo de gestión;
              compararse, sólo con los del mismo modo (regla 4).
            </li>
            <li>
              Un denominador cuenta como congelado cuando sus últimas cuatro entregas o más traen el
              mismo valor hasta el cuarto decimal; repetir dos años es normal y no cuenta. Cuántos
              pares hacen lo mismo se cuenta sobre los municipios valencianos de tamaño parecido que
              declaran esa cifra en al menos cuatro entregas, con cualquier modo de gestión, y la
              tarjeta lo dice: no es el grupo con el que se compara el coste.
            </li>
            <li>
              Las series propias se deflactan con la media anual del IPC general (INE) al año de la
              entrega que titula; la comparación transversal va en corrientes, porque enfrenta un
              año contra ese mismo año.
            </li>
            <li>
              Los programas que el ministerio publica duplicados en las variantes a/b de un mismo
              servicio cuentan una sola vez.
            </li>
            <li>
              Un comparable cuyo coste unitario queda a más de un{' '}
              <strong>factor {ATIPICO_FACTOR}</strong> de la mediana de su propio grupo —por arriba
              o por abajo— se marca como <strong>atípico</strong>, y se marca <em>sin excluirlo</em>
              : sigue dentro del grupo, cuenta en el percentil y aparece en la tabla de comparados.
              Es la misma regla que ya juzgaba nuestra propia serie, aplicada al otro conjunto, y
              está calibrada para errores de orden de magnitud y no para diferencias de gestión: un
              servicio puede duplicarse de precio
              {atipicos?.peor
                ? `, pero ${atipicos.peor.nombre.replace(/\s*\(.*\)$/, '')} declarando ${atipicos.peor.valor.toLocaleString('es-ES', { maximumFractionDigits: 0 })} ${atipicos.peor.unidad} es una casilla mal rellenada`
                : ', pero un salto de varios órdenes de magnitud es una casilla mal rellenada'}
              . La marca no dice que ese ayuntamiento gestione mal —no lo sabemos y no es nuestro
              sujeto—: dice que su cifra no sirve como extremo de referencia.
              {atipicos
                ? ` En la entrega publicada marca ${atipicos.total} comparables repartidos por ${atipicos.servicios} servicios.`
                : ''}{' '}
              Excluirlos movería posiciones ya publicadas de municipios que no tienen derecho de
              réplica en este sitio, así que no se excluyen, y una prueba fija que el percentil siga
              saliendo de todos.
            </li>
            <li>
              <strong>Una cifra de relleno no es una medida.</strong> Un coste de 0,01 € o de 1 € y
              una unidad física de 0,01 no constan: la casilla trae algo, pero no una cantidad. En
              la banda hay 81 costes de exactamente 0,01 € y 64 de exactamente 1 € entre 2014 y
              2024, y dividirlos daba cifras como 53 millones de euros por metro cuadrado de
              limpieza viaria. El municipio que los declara queda fuera del grupo con ese motivo
              contado y dicho en la ficha. El 1 como <em>unidad</em> sí cuenta: «1 efectivo» es una
              plantilla de una persona, y no hay nada que diga que sea un relleno.
            </li>
            <li>
              <strong>La tendencia se afirma entre años comparables.</strong> Sólo entran las
              entregas que pasaron la regla 9 y se prestaron bajo el mismo régimen que la que titula
              (regla 4), y entra la que titula si la pasó, aunque ese año no haya quince comparables
              de su modo. Cuando la posición contra la mediana cambia más de tres veces, la ficha
              dice cuánto se movió el coste declarado y cuánto la cantidad; sólo concluye que el
              cambio está «en cuánto se declara» cuando la cantidad se movió en contra del cociente
              y explica al menos la mitad del salto.
            </li>
          </ol>
        </div>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>El escalón de resultados publica al lado, nunca dentro.</strong> Desde agosto de
          2026 el panel trae resultados de fuentes oficiales que sí los publican —el primero, las
          infracciones penales conocidas del Portal Estadístico de Criminalidad— bajo tres reglas
          que están en el esquema y no sólo aquí escritas: un resultado se publica junto al coste y
          jamás dividido por él (el tipo no tiene campos de gasto donde meterlo); nunca se lee como
          causa, porque la fuente agrega a todos los cuerpos policiales y el ayuntamiento no
          controla la seguridad pública del término; y nunca genera una ficha firmada — la misma
          disciplina que la frontera del laboratorio. La banda de comparación de un resultado es la
          SUYA, definida por lo que su fuente publica —en criminalidad, los de la banda que superan
          20.000 habitantes; en reciclaje, los de la banda con tasa calculable en la capa del ICV,
          sin contarse a sí mismo— y su N se declara en cada bloque, nunca heredado del coste. Los
          resultados que no existen se publican como ausencias con su porqué medido: no hay estación
          de aire en el término, y la SERIE de reciclaje posterior al corte de 2022 sólo existe en
          un panel sin descarga reconstruible.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Desde qué año se compara.</strong> En «Cuesta · Consigue · Responde», cada
          porcentaje parte de 2021 o del primer año posterior con dato: en 2020 el ayuntamiento no
          rindió la entrega, y fue el año de la pandemia. La policía local es la excepción y parte
          de 2019, en el coste y en las infracciones a la vez, porque en las dos series 2021 está
          por debajo de 2019 y empezar en él haría parecer mayores las dos subidas. Donde falta un
          año, la línea se corta y la leyenda dice cuál es.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>El agua se archiva porque la fuente olvida.</strong> El resultado del
          abastecimiento sale de SINAC, el sistema del Ministerio de Sanidad al que el gestor
          notifica cada análisis del agua de consumo. Su consulta pública sólo enseña los últimos
          boletines de cada red, así que guardamos cada uno la primera vez que aparece: el archivo
          crece y lo que la página deja de mostrar no desaparece. Publicamos el nitrato de la red
          que abastece a casi todo el término —un parámetro con límite legal, 50 mg/L, que no
          ponemos nosotros—, como media de sus análisis completos y sólo de años cerrados. Las
          calificaciones «no apta» de cualquier red del término se dicen junto a la cifra, con el
          gestor de esa red: no todas las redes son del mismo gestor, y atribuir a uno la
          calificación de otro sería falso. Como la consulta sólo enseña los últimos boletines de
          cada red, el año entero sale del informe anual del ministerio, zona por zona, en el
          formato en que lo publica cada año —recuentos hasta 2022, porcentaje de aptos desde 2023—,
          sin convertir uno en otro. Bajo «Otras lecturas» enlazamos lo que han publicado terceros
          sobre esta agua y decimos de dónde sacan su dato —hasta hoy, de los mismos boletines de
          SINAC, no de muestras propias—; que su dato coincide con el nuestro no lo escribimos a
          mano: lo comprueba el código contra el archivo, y si el boletín no está, lo dice. Para
          saber si la cifra es alta y si un «no apta» es raro, leemos lo mismo en los municipios de
          la banda del coste: la media anual del nitrato en su red principal, comparada sólo con el
          mismo año, y cuántas de sus redes tuvieron algún «no apta» y con qué gestor.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>La biblioteca se mide en personas y visitas, no en préstamos.</strong> El
          resultado sale de la Estadística de Bibliotecas Públicas del Ministerio de Cultura, que
          publica cada año, municipio a municipio, lo que las comunidades autónomas recogen con un
          cuestionario común. Publicamos los prestatarios activos por cada 1.000 habitantes y las
          visitas por habitante, con el padrón del INE de cada año. Los préstamos no, porque ya son
          la unidad de la tarjeta de coste; los usuarios inscritos tampoco, porque en la serie sólo
          suben y se comportan como un acumulado de carnés, no como uso. La comparación es con los
          municipios de la banda de coste que tienen dato, sin contar el nuestro, y su línea año a
          año es la de un grupo fijo: los que tienen dato todos los años, para que la mediana no se
          mueva por quién entra y quién sale.
        </p>
        {/* Lo que hace `src/scraper/eiel-resultados.ts`. No dice «no es una inspección»: el manual
            de la encuesta cuenta que los datos los recogen técnicos en campo. Ni que una fase
            repita la anterior: ningún documento lo dice. Y no lleva cifras: las da la ficha. */}
        {conEstadoDeclarado ? (
          <div id="estado-declarado" style={{ scrollMarginTop: 24, marginTop: 10 }}>
            <p style={{ margin: 0, color: 'var(--ink70)' }}>
              <strong>
                El estado declarado es lo que anota una encuesta, no una medición ni una auditoría.
              </strong>{' '}
              El de las calles, las zonas verdes, las instalaciones deportivas y el alumbrado sale
              de la Encuesta de Infraestructura y Equipamientos Locales (EIEL). Es el grado —bueno,
              regular o malo— que anota la entidad que elabora la encuesta con los criterios de su
              manual. En el alumbrado, ese grado valora la calidad del servicio, que no es sólo el
              estado de las farolas. La encuesta se entrega al ministerio por fases y no dice cuándo
              se anotó el estado de cada sitio ni la causa de ningún cambio: una cifra distinta de
              una fase a otra puede reflejar un cambio real o una revisión del inventario. El cambio
              se dice en puntos porcentuales, desde la primera fase que toma la fila de /eficiencia,
              que se dice en ella, y a partir de las cifras tal como se imprimen en la página; si
              sólo una fase trae la cifra, no se dice ninguna dirección.
            </p>
            <ComoLlegaronLasRespuestas />
            <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
              <strong>Qué entra en cada porcentaje.</strong> Publicamos la parte declarada en mal
              estado —en el alumbrado, con mala calidad de servicio— de lo que entra en la cuenta.
              Las calles pesan por metros, y las plazas entran con la longitud que les da la
              encuesta; el alumbrado, por puntos de luz. Las travesías (tramos urbanos de
              carretera), los tramos sin pavimentar y lo que está en ejecución se cuentan aparte,
              fuera del porcentaje; la tabla no dice de quién es una travesía. Las zonas verdes y
              las instalaciones deportivas pesan por la superficie propia de cada sitio, la cubierta
              más la que está al aire libre, y no por su parcela; al lado se dice cuántos sitios
              son. En esas dos tablas sólo cuentan las filas a las que la encuesta da titular
              municipal. La deportiva incluye, por regla del manual, las instalaciones de los
              centros docentes públicos que pueden usarse fuera del horario lectivo. La de zonas
              verdes se titula en la encuesta «Parques, jardines y áreas naturales», y no quitamos
              ninguna fila por el tipo de espacio.
            </p>
            <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
              <strong>Qué no se hace con esos grados.</strong> No se dividen por el coste, no se
              comparan con los de otros municipios, no generan una ficha firmada y no se atribuyen a
              ninguna persona. Las páginas de los servicios de zonas verdes y de instalaciones
              deportivas listan por su nombre los sitios municipales que la última fase con datos
              declara en mal estado. Si el Ayuntamiento o la entidad que elabora la encuesta
              consideran que una declaración no refleja el estado actual, pueden pedir la
              rectificación por el{' '}
              <a href="/aviso-legal#rectificacion" style={{ color: 'var(--civic)' }}>
                cauce del aviso legal
              </a>
              . <ReplicaAUnResultado cauceYaDicho />
            </p>
          </div>
        ) : (
          <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
            <ReplicaAUnResultado />
          </p>
        )}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>El plazo de pago es la única cifra del panel con umbral legal.</strong> El periodo
          medio de pago a proveedores lo calcula el Ministerio de Hacienda con la metodología del RD
          1040/2017 para miles de ayuntamientos a la vez, y la Ley 3/2004 fija los 30 días como
          referencia. Eso lo convierte en el único indicador que reúne las tres cosas: umbral que no
          ponemos nosotros, serie trimestral desde 2018, y una comparación respaldada por una fuente
          que aplica la misma norma a todos. Riba-roja reporta por trimestres, como corresponde a
          los municipios fuera del modelo de cesión; sus columnas mensuales vienen vacías y se dejan
          vacías. Superar el plazo no es una sanción automática: obliga a la entidad a detallar en
          su plan de tesorería cuánto dedicará cada mes a pagar a proveedores y con qué medidas
          volverá al plazo (Ley Orgánica 2/2012, art. 13.6).
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>El gasto por habitante es una entrada, no una nota.</strong> El presupuesto de
          gastos dividido entre la población se compara con los mismos municipios valencianos de
          15.000 a 40.000 habitantes, del mismo ejercicio y de la misma publicación del ministerio,
          que es la única forma de que la comparación signifique algo. Pero mide lo que se dedica
          por vecino, no lo que se consigue con ello: gastar más puede ser más servicio o menos
          eficiencia, y esta cifra sola no distingue las dos cosas. Es además presupuesto aprobado y
          no gasto realizado, y sale de la misma fila cuyos ingresos y gastos no cuadran entre sí —
          lo que{' '}
          <a href="/presupuesto#descuadre" style={{ color: 'var(--civic)' }}>
            /presupuesto
          </a>{' '}
          explica.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>La cuarta dimensión no es la satisfacción ciudadana.</strong> Medirla exigiría una
          encuesta representativa que no existe: el ayuntamiento publicó un barómetro de servicios
          en 2026, pero el portal que lo alojaba fue dado de baja, y el buzón de quejas es
          autoseleccionado —quien escribe no es una muestra—. En su lugar se publica lo que sí tiene
          fuente: la <strong>fricción institucional</strong> que Leibenstein llamó X-ineficiencia,
          el desperdicio que nace de la falta de competencia y de la rigidez del procedimiento. Sale
          de los contratos y de la ejecución presupuestaria que este sitio ya descargaba. Cada cifra
          lleva el periodo que cubre, porque los contratos abarcan casi una década y un porcentaje
          sin fecha se lee como «este año». Sólo algunos llevan comparación con otros municipios: la
          lleva el indicador que tiene detrás una fuente que aplica la misma medida a todos, y donde
          no la hay se dice en la propia tarjeta, porque un percentil inventado sería peor que la
          ausencia. Un contrato menor o un solo licitador no son irregularidades —el primero es un
          instrumento legal por debajo de los umbrales de la Ley 9/2017 y el segundo ocurre en
          mercados con un único proveedor capaz—; lo que miden es cuánta concurrencia hubo.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Dónde vive cada mitad.</strong>{' '}
          <a href="/eficiencia" style={{ color: 'var(--civic)' }}>
            /eficiencia
          </a>{' '}
          publica lo que sale del coste efectivo de los servicios: el cociente de cada servicio y el
          recuento de denominadores que el ayuntamiento no vuelve a medir.{' '}
          <a href="/gestion" style={{ color: 'var(--civic)' }}>
            /gestion
          </a>{' '}
          publica lo que sale de las otras cuatro fuentes —las series PMP, CONPREL, el perfil de
          contratante y el estado de ejecución—: plazos, concurrencia y ejecución. El corte es por
          fuente y no por tema, y lo declara cada indicador al construirse, para que no dependa de
          una lista escrita aparte que se quedaría vieja. Cada ficha firmada va con la cifra que
          congela, en la página donde esa cifra se publica.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Límites conocidos.</strong> Las magnitudes las rellena cada ayuntamiento, y no
          todos entienden lo mismo por «superficie urbanizada» o «superficie con servicio de
          limpieza»: Riba-roja declara 58,01 km² urbanizados, prácticamente todo su término. Cuando
          una cifra se aleja más del doble de la mediana de sus pares —y su puesto en el grupo se
          distingue de la mitad—, la tarjeta lo advierte, porque una diferencia así suele venir de
          cómo se declara y no de cómo se gestiona. Toda cifra publicada lleva la celda exacta de la
          que sale, y <code>check:indicadores</code> comprueba que resuelve antes de cada
          despliegue.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>De una cifra que se sale a un hallazgo firmado.</strong> Un proceso automático
          recorre el panel y señala qué cifras se salen: fuera del percentil 10–90 de sus
          comparables, por encima de un umbral que fije una norma, o alejándose de la mediana de sus
          pares con los años. Eso produce un <em>candidato</em>, que no es un hallazgo: dice dónde
          se sale la cifra y contra qué se mide, y no afirma ninguna causa. Los candidatos viven
          fuera de este sitio, sin publicar, hasta que una persona comprueba el expediente, escribe
          el texto y lo firma con su nombre. Nada automático publica aquí, y no lo hará mientras no
          haya precisión medida para esta clase de afirmación.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          Tres decisiones de ese proceso que conviene conocer, porque determinan qué no verá nunca
          en{' '}
          <a href="/eficiencia#hallazgos" style={{ color: 'var(--civic)' }}>
            los hallazgos de eficiencia
          </a>
          . Primera: los indicadores etiquetados como <em>entrada</em> no generan candidatos. El
          coste por efectivo de policía está por encima de tres de cada cuatro municipios
          comparables y sube, y aun así señalarlo diría «la policía es cara» cuando lo que mide es
          cuánto cobra un policía. Segunda: un servicio que se <em>acerca</em> a la mediana de sus
          pares tampoco genera candidato, por mucho que se mueva. El alumbrado público multiplica
          por catorce su posición relativa en diez años y lo que cambió fue cuánto se declara, no
          cuánto cuesta; acercarse a los demás es la firma de un cambio de criterio contable.
          Tercera: cuando la comparación depende de una magnitud que cada ayuntamiento rellena a su
          manera, la ficha lo dice en su propio cuerpo, y no en esta página.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Una ficha publicada se vuelve a comprobar.</strong> La cita de un pleno se queda
          quieta para siempre; una cifra no. El ministerio revisa una entrega y un hallazgo puede
          quedarse afirmando el número de antes sin que nadie toque la página. Por eso cada ficha
          congela su medición —valor, periodo y celda de origen— y{' '}
          <code>check:eficiencia-findings</code> la vuelve a contrastar contra el panel vivo antes
          de cada despliegue, distinguiendo cuatro desenlaces: coincide, el panel avanzó de periodo
          (aviso, no error: la ficha dice de qué periodo habla), el mismo periodo pasó a valer otra
          cosa, o el indicador desapareció. Los dos últimos bloquean el despliegue. Una ficha nunca
          se reescribe en silencio: corregirla deja fila pública con el texto anterior, y retirarla
          deja el digesto —que permite comprobar cuál se fue sin republicar lo que decía—.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Estas fichas no nombran a nadie.</strong> Hablan de un servicio municipal, y el
          esquema no tiene ningún campo donde poner una persona ni un grupo político — rechaza los
          del formato de los hallazgos de pleno por si alguien copiara una ficha de un sitio a otro.
          Colgar un coste unitario de un cargo con nombre es materialmente distinto de colgarlo de
          un servicio, y es lo único que la fuente respalda: el ministerio publica lo que costó
          recoger la basura, no quién lo decidió. El derecho de réplica es institucional: responden
          el ayuntamiento, la intervención, el concesionario o el ministerio, y su respuesta literal
          se publica junto a la ficha.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>La tarjeta sí dice quién responde del servicio, y no es lo mismo.</strong> El
          ayuntamiento publica qué áreas tiene delegada cada concejal; esa atribución se republica
          junto al servicio para que quien quiera preguntar sepa a quién, con el aviso de cómo se
          lee el número en la misma tarjeta —que un coste por efectivo sea alto no dice nada de cómo
          funciona el servicio, y menos aún de quien lo lleva—. Es orientación, no imputación: la
          ficha firmada, que es la afirmación jurídicamente material, sigue sin poder nombrar a
          nadie. Cuando el salto del área al servicio lo damos nosotros y no el ayuntamiento, se
          marca y se razona; si ningún área lo nombra, no se atribuye. La lista va firmada y
          congelada, porque el fichero del que salen los cargos se raspa cada noche y un proceso
          automático no puede cambiar qué persona aparece junto a una cifra ya publicada.
        </p>
      </Card>

      {/* La opinión del editor (src/scraper/opinion-editor.ts). Cada regla de
          esta tarjeta la impone el esquema o el CLI, no sólo este texto: si una
          cambia, cambian los dos en el mismo PR. */}
      <Card style={{ marginTop: 14, scrollMarginTop: 24 }} id="opinion-editor">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Opinión del editor · /eficiencia"
          title="Cuándo juzgamos, quién firma y qué tiene que llevar"
        />
        <EnUnaFrase id="opinion-editor" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Los datos de este sitio no ponen nota, y eso no cambia. Pero un vecino llega preguntando
          si el ayuntamiento lo hace bien, y una página que nunca contesta se queda en archivo. Así
          que hay una pieza que sí juzga: <strong>la opinión del editor</strong>, arriba en{' '}
          <a href="/eficiencia" style={{ color: 'var(--civic)' }}>
            /eficiencia
          </a>
          , en su propio marco y rotulada como opinión antes que el titular. No es una nota: no hay
          cifra, escala ni ranking. Es lo que un periódico separa como editorial.
        </p>
        <ol style={{ margin: '10px 0 0', paddingLeft: 20, color: 'var(--ink70)' }}>
          <li>
            <strong>La escribe y la firma una persona</strong> con nombre y apellido. Ninguna
            máquina la redacta ni la edita: el fichero rechaza cualquier marca de procedencia
            automática, y sólo la publica quien la firma.
          </li>
          <li>
            <strong>Cada hecho que afirma va enlazado</strong> a un indicador, un resultado o un
            hallazgo firmado del panel, y se vuelve a comprobar contra la fuente: si deja de
            sostenerse, la comprobación se pone en rojo hasta que el editor la revise.
          </li>
          <li>
            <strong>Siempre dice lo que no sabemos.</strong> Una opinión que no marca dónde se acaba
            lo que sabe se lee como certeza.
          </li>
          <li>
            <strong>Sólo nombra a una persona como titular de la competencia delegada</strong>, sólo
            para el periodo de su delegación y nunca como causa de un resultado. Lo que pasó antes
            del mandato actual no se atribuye a quien tiene hoy la delegación.
          </li>
          <li>
            <strong>Antes de publicarla, el texto se envía a quien nombra</strong>, con al menos
            siete días para responder. La respuesta se publica íntegra a su lado; el silencio se
            publica como silencio.
          </li>
          <li>
            <strong>Nada se reescribe en silencio:</strong> una corrección guarda el texto anterior
            y una retirada deja su motivo; si ese motivo se corrige, el anterior se queda debajo.
          </li>
          <li>
            <strong>En periodo electoral</strong> no se publica ninguna opinión que nombre a una
            persona, y las publicadas que nombran a alguien dejan de mostrarse. Tampoco se muestran
            los motivos de las retiradas, porque son texto libre y pueden nombrar a alguien (
            <a href="/aviso-legal#opinion" style={{ color: 'var(--civic)' }}>
              aviso legal
            </a>
            ).
          </li>
        </ol>
      </Card>

      <Card style={{ marginTop: 14 }} id="frontera">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Laboratorio · análisis envolvente de datos"
          title="Las cifras de este sitio que no salen de una fuente"
        />
        <EnUnaFrase id="frontera" />
        {/* Decía «La única cifra». Dejó de ser cierto cuando se publicó
            /laboratorio/coste-esperado, cuya ficha está en la TARJETA
            SIGUIENTE de esta misma página y empieza reconociéndolo: «Es un
            modelo, no una fuente citable». Dos modelos, no uno, y la frase que
            los contaba se quedó en uno.
            Es la prosa que envejece cuando el dato se mueve, con el
            desmentido a un centímetro. Se escribe en plural para que el
            tercero no vuelva a dejarla falsa. */}
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          Casi todo lo que se publica aquí es una transcripción o una división de números que
          alguien más publicó: se puede rehacer con la fuente al lado. Las excepciones son dos, las
          dos del laboratorio, y las dos llevan las mismas reglas. La primera es la puntuación de{' '}
          <a href="/laboratorio/frontera" style={{ color: 'var(--civic)' }}>
            /laboratorio/frontera
          </a>
          . Sale de un modelo con decisiones nuestras dentro —qué servicios entran en la cesta, qué
          rendimientos a escala se suponen, qué se hace con quien declara a medias— y esas
          decisiones mueven el número: con la misma fuente, la distancia de Riba-roja a la frontera
          cambia según cuál de varias cestas igual de defendibles se elija, y con las más completas
          casi nunca se puede medir. Por eso está en el laboratorio, por eso la página dice qué no
          es antes de enseñar ninguna cifra, y por eso publica el método entero.
        </p>
        {/* Decía «veinte ayuntamientos» y, abajo, «con veinte observaciones», a
            mano; las dos fronteras publicadas tienen 24 (dea.json,
            `distribucion.n`, Riba-roja incluida). Las observaciones se leen del
            fichero. A cuántos terceros alcanza el conjunto de fronteras no se
            publica —es lo que esta página se niega a nombrar—, así que esa
            cifra se quita. Verificación del barrido lector del 28-09-2026. */}
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>No se nombra a ningún otro municipio.</strong> En{' '}
          <a href="/eficiencia" style={{ color: 'var(--civic)' }}>
            /eficiencia
          </a>{' '}
          los municipios comparados sí van con nombre, porque allí la cifra es una división de dos
          números que publica el ministerio y esconder contra quién se compara rompería el contrato
          de enseñar el trabajo. Aquí la cifra es el veredicto de un modelo de este sitio:
          publicarla con nombres sería firmar una afirmación sobre otros ayuntamientos que no tienen
          aquí derecho de réplica. Se publican la puntuación propia, la distribución sin nombres y
          el método completo, de modo que cualquiera pueda rehacer la tabla que aquí no aparece.{' '}
          <code>check:dea</code> recalcula el experimento desde su fuente antes de cada despliegue y
          falla si deja de reproducirse o si un tercero aparece nombrado.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Una puntuación de 1 no es «eficiente».</strong> Es «ninguna combinación de los
          municipios observados lo hizo mejor», que con {observacionesFrontera ?? 'pocas'}{' '}
          observaciones es fácil: basta ser el único con una combinación rara. La página marca
          cuáles están en la frontera sin que nadie se apoye en ellas. Además, la frontera estimada
          cae siempre por dentro de la verdadera —sólo se ve a quien declara—, así que todas las
          puntuaciones están sesgadas al alza por construcción; se publica la corrección de sesgo y
          su intervalo, y cuando el intervalo se sale de la escala se dice, en vez de imprimir el
          recorte como si fuera el dato.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Lo más útil del experimento no es una puntuación.</strong> Al recorrer las
          entregas del coste efectivo aparece que la mayoría de las series de unidad física repiten
          exactamente el mismo valor entrega tras entrega, mientras que prácticamente ninguna serie
          de coste se queda quieta. Los cinco denominadores de Riba-roja se repitieron desde 2018 o
          2019 hasta la entrega de 2024; en la de 2025 dos cambian, dos siguen iguales y el de los
          parques viene a cero.{' '}
          {/* Decía «Eso invalida cualquier lectura temporal de un coste
              unitario: … el cociente sólo puede subir». Falso: con el
              denominador congelado el cociente sigue al coste, que también
              baja. Ver DeclaracionCongelada.jsx; revisión lectora del
              28-09-2026. */}
          Donde el denominador se repite, un coste unitario no se puede leer en el tiempo: el
          cociente sólo sigue al dinero —sube o baja con el coste— y no puede decir si cambió lo que
          cuesta cada unidad o cuántas unidades hubo. No es una acusación —la cifra puede ser
          correcta y estable—, es un dato sobre la calidad de la declaración, y va antes que ninguna
          puntuación en la página.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }} id="coste-esperado">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Laboratorio · coste esperado"
          title="Qué gasto cabría esperar para un municipio así"
        />
        <EnUnaFrase id="coste-esperado" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          {/* «La segunda»: la tarjeta de arriba anuncia dos excepciones y ésta
              es la otra. Dicho aquí y no sólo allí, para que la cuenta no
              dependa de que alguien lea las dos tarjetas seguidas. */}
          La segunda excepción.{' '}
          <a href="/laboratorio/coste-esperado" style={{ color: 'var(--civic)' }}>
            /laboratorio/coste-esperado
          </a>{' '}
          responde a la objeción más razonable contra el panel de costes —«nosotros no somos
          comparables»— comparando contra lo esperable para la población del municipio: para cada
          servicio, una recta de mínimos cuadrados sobre (ln población, ln gasto) de todos los
          municipios de la Comunitat Valenciana que lo declaran en gestión directa, con banda de
          predicción analítica al 95 % (t de Student, sin remuestreo: el análisis se reproduce
          exacto desde la muestra publicada). Es un modelo, no una fuente citable, así que rigen las
          tres reglas de la frontera: ningún otro municipio con nombre —la muestra se publica
          anónima y ordenada por población—, las especificaciones que fallan se publican como
          fallidas (mínimo muestral de 40; sin declaración propia utilizable), y nada de esa página
          genera una ficha firmada. <code>check:coste-esperado</code> recalcula la recta desde la
          muestra publicada y, cuando la caché de libros está, desde el libro entero, y falla si
          deja de reproducirse o si un tercero aparece nombrado.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          La limpieza es la del panel, aplicada igual: gestión directa sólo (regla 4), un municipio
          con dos costes para el mismo servicio queda fuera (regla 1), y una declaración a más de
          veinte veces —o menos de una veinteava parte— de la mediana de euros por habitante del
          servicio se excluye como inverosímil (regla 9): el libro real trae ayuntamientos
          declarando 1 € de coste de escuelas. La escalera de impulsores está declarada: la v1 usa
          sólo log(población) y publica el R² de cada recta a la vista; superficie y renta esperan
          una fuente municipal utilizable, y cada peldaño se añadirá junto al anterior, no en su
          lugar. «Dentro de la banda» no es un aprobado: con un solo impulsor las bandas son anchas,
          y el número legible es cuántas veces lo esperado, con su banda al lado.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }} id="ciudad">
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Laboratorio · ciudad gemela"
          title="Qué es dato y qué es dibujo en la ciudad en 3D"
        />
        <EnUnaFrase id="ciudad" />
        <p style={{ margin: '8px 0 0', color: 'var(--ink70)' }}>
          <a href="/laboratorio/ciudad" style={{ color: 'var(--civic)' }}>
            /laboratorio/ciudad
          </a>{' '}
          dibuja Riba-roja y enseña, para cada año, lo que entró y lo que salió del Ayuntamiento.{' '}
          <strong>Son datos</strong> la planta, el uso, las plantas y el año de cada edificio
          (Catastro), las calles y los usos del suelo (OpenStreetMap), el relieve (IGN), la zona
          inundada en octubre de 2024 (Generalitat) y las cuentas, que publica el Ministerio de
          Hacienda. <strong>Son dibujo</strong> los tejados, las ventanas, los árboles, las farolas,
          los pasos de cebra, el tráfico, la gente y el detalle de los monumentos, los puentes y las
          estaciones, que se ven igual todos los años. La altura supone unos 3 metros por planta, y
          al menos 7 en las naves.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Los edificios.</strong> Simplificamos las formas, juntamos las partes de un
          edificio con las mismas plantas, dejamos fuera las muy pequeñas y las que no tienen
          plantas sobre el suelo, y quitamos referencias y direcciones. No tienen valor catastral.
          El año sólo sirve para que cada edificio aparezca en el suyo; la ficha que se abre al
          tocarlo dice el uso y las plantas. Los edificios derribados no están en la fuente, así que
          en los primeros años falta alguno.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Los servicios son una agrupación nuestra.</strong> Repartimos los grupos de
          programas de las cuentas en quince servicios, y la página enseña qué grupos hay en cada
          uno. La forma de anotar el gasto cambió dos veces, en 2015 y en 2019: los servicios sólo
          se comparan dentro de 2015–2018 y dentro de 2019–2025, y 2014 no se compara con ninguno.
          Lo que se enciende en el mapa dice dónde ocurre un servicio, no cuánto se gasta en cada
          sitio. Un edificio municipal sólo se enciende si una página oficial dice que es del
          Ayuntamiento o que lo gestiona, así que puede faltar alguno; esas páginas están enlazadas
          en las fuentes. Los colegios públicos son la excepción: el titular del centro es la
          Generalitat, pero la ley encarga al Ayuntamiento conservar, mantener y vigilar el
          edificio, y por eso se encienden. Fuera del término no se enciende nada.
        </p>
        <p style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>En periodo electoral</strong> estas cuentas se siguen actualizando, como las de
          /presupuesto: son cifras oficiales y la página no nombra a ningún cargo ni a ningún
          partido.
        </p>
        <p id="ciudad-dia" style={{ margin: '10px 0 0', color: 'var(--ink70)' }}>
          <strong>Un día en Riba-roja</strong> enseña una semana normal, con curso y sin festivos.
          Los trenes salen de los datos abiertos de Metrovalencia (FGV). Los autobuses, la limpieza
          y los centros se copian a mano de carteles y webs oficiales, cada uno con su enlace y el
          día en que se copió; una comprobación automática vuelve a abrir esas fuentes y avisa si
          alguna ha cambiado, y un horario que ha pasado de su último día deja de enseñarse. Si dos
          páginas oficiales dan horas distintas, se dicen las dos. En cada parada el vehículo está a
          la hora publicada; entre dos paradas su sitio es una estimación, y en el Metrobús 134A
          también la hora de las paradas intermedias. De la limpieza de calles se publica el día y
          la zona, no la hora: el camión, y la gente, los coches y los autobuses escolares que se
          dibujan junto a los colegios, son ilustración. Se dibujan en las calles más cercanas al
          centro del edificio: no señalan la entrada ni dónde espera nadie. No publicamos turnos ni
          patrullas de la policía, ni paradas de autobuses escolares, ni nombres de quien trabaja en
          un centro. Cada pestaña acaba con lo que hemos buscado y no hemos encontrado.
        </p>
        {CIUDAD_IA_ENABLED && <CiudadIa />}
      </Card>

      <Card id="laboratorio-prensa" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Laboratorio de prensa"
          title="Cómo auditamos noticias publicadas sobre Riba-roja"
        />
        <EnUnaFrase id="laboratorio-prensa" />
        {/* Decía «se cruza, de forma determinista, contra el rastro de datos municipales
            públicos (PLACSP, TED, BDNS, BOE, plenos, padrón INE, paro SEPE)». Medido el
            01-11-2026: de 96 afirmaciones, 70 sin ningún comparador. Y los plenos nunca fueron
            un corpus: `verify-press-claims.ts` no pasa `priorClaims` y `verifyClaim` no lo lee. */}
        <p style={{ marginTop: 8 }}>
          El{' '}
          <a href="/laboratorio/prensa" style={{ color: 'var(--civic)' }}>
            laboratorio
          </a>{' '}
          aplica el contraste editorial habitual de la verificación de hechos al flujo de prensa
          local. Cada afirmación citada se extrae de forma textual y pasa por un verificador
          determinista, pero sólo se coteja con un dato publicado cuando trae con qué: un importe en
          euros, con los contratos de PLACSP y TED y las ayudas de BDNS; una obra citada por su
          nombre, con esos contratos; una promesa, con el catálogo de promesas; una cifra de
          población o de paro, con el padrón del INE y el paro del SEPE; y la mención de un acto
          administrativo, con el BOE. Si no se le lanza ningún comparador, sale como «No cotejada».
          La fuente primaria siempre gana.
        </p>

        <h4 style={{ marginTop: 16, fontSize: 'var(--fs-head)' }}>Escala de veredictos</h4>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Verificado.</strong> El número, fecha o hecho citado coincide con el documento
            municipal autoritativo (contrato adjudicado, convocatoria BDNS, gaceta BOE).
          </li>
          <li>
            <strong>Parcial.</strong> Existe la entidad pero el detalle no coincide en su totalidad
            (importe distinto, fecha distinta, condicionantes no mencionados).
          </li>
          <li>
            {/* Decía «Estos veredictos requieren ≥1 enlace público […] antes de poder
                promoverse a hallazgo crítico», como si el veredicto se publicara y bastara
                ese enlace. La puerta lo retiene siempre (`claim-public-gate.ts`), y prensa no
                tiene ninguna vía para añadir esa referencia (`press-finding.ts`). */}
            <strong>Contradicho.</strong> El documento municipal contradice la afirmación. Lo asigna
            una máquina y es una pista para quien redacta, no un veredicto publicable: la{' '}
            <a href="#citas-contraste" style={{ color: 'var(--civic)' }}>
              puerta editorial
            </a>{' '}
            lo retiene siempre, en el registro de los plenos y en este laboratorio. Lo que una
            persona firma como desmentido va en un hallazgo, y para ser crítico necesita ≥1 enlace
            público a la pieza que contradice; en la prensa, esa vía todavía no existe.
          </li>
          <li>
            <strong>Sin datos.</strong> El verificador no tiene ninguna señal: o buscó en algún dato
            y no encontró nada, o no llegó a buscar. En el laboratorio, la pastilla los distingue
            («Sin registro» y «No cotejada»). La ausencia de evidencia no es evidencia de falsedad:
            el hallazgo no se publica como crítico.
          </li>
          <li>
            <strong>Promesa repetida.</strong> La afirmación corresponde a un compromiso ya
            registrado en{' '}
            <a href="/promesas" style={{ color: 'var(--civic)' }}>
              /promesas
            </a>
            .
          </li>
        </ul>
        <p style={{ marginTop: 8 }}>
          {/* Decía «Contrastadas»: en castellano una información contrastada es una
              comprobada, y la revisión lectora del 06-10-2026 leyó «8 contrastadas» en
              /departamentos/medio-ambiente sobre ocho parciales. Antes fue «con evidencia». */}
          <strong>Cotejadas</strong> es la suma de las verificadas y las parciales: las
          declaraciones que se pudieron comparar con un documento municipal, saliera a favor o en
          contra. Las contradichas también contarían, pero la puerta las retiene y no llegan a esta
          cifra. Cotejar no es comprobar: una parcial coincide sólo en parte con el documento, y que
          una declaración esté entre las cotejadas no quiere decir que esté respaldada. Junto a la
          cifra va cuántas son de cada veredicto, y el de cada una, en su tarjeta. En la ficha de
          cada concejalía se agrupan por tema, no por quien habló: una declaración sobre urbanismo
          cuenta en esa área la pronunciara quien la pronunciara, y su atribución sigue siendo de
          bloque.
        </p>

        <h4 id="disciplina-antilibellos" style={{ marginTop: 16, fontSize: 'var(--fs-head)' }}>
          Disciplina antilibellos
        </h4>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>Acusaciones opinativas.</strong> Cuando el LLM extrae una "acusación pública"
            cuyo subtipo es <em>opinativa</em>, el verificador la marca <em>sin datos</em>
            automáticamente y nunca se publica como verificada o contradicha. Es política, no
            heurística.
          </li>
          <li>
            {/* Decía que /plenos enseñaba las contradichas, que un curador llevaba una acusación
                retenida al público por un hallazgo, que había un conmutador «mostrar sin datos»
                y que lo no publicable no iba en los ficheros descargables. Lo primero nunca fue
                así con la puerta; lo segundo dejó de serlo el 27-08-2026; el conmutador se quitó
                el 21-06-2026; y lo último no alcanza al repositorio. Medido el 01-11-2026 sobre
                `dist/`: ninguna fila retenida en los trozos, de 2.798 retenidas entre 7.946. */}
            <strong>Qué se publica en el registro público.</strong> El registro de declaraciones, en
            la página de cada pleno y en <code>/declaraciones</code>, enseña con sus datos las
            verificadas, las parciales y las promesas ya documentadas. Las <em>contradichas</em> no
            salen: las retiene siempre la{' '}
            <a href="#citas-contraste" style={{ color: 'var(--civic)' }}>
              puerta editorial
            </a>
            . Tampoco las acusaciones de subtipo <em>opinativa</em>, ni ninguna acusación que el
            verificador deja <em>sin datos</em>. Llevar una a un{' '}
            <a href="/hallazgos" style={{ color: 'var(--civic)' }}>
              hallazgo
            </a>{' '}
            no la saca de la puerta, lo promueva quien lo promueva: la ficha sigue a la vista, con
            su contexto y su derecho de réplica, pero en lugar de la cita enseña el hueco «Literal
            retenido». Lo demás que queda <em>sin datos</em> se publica sin presentarlo como
            comprobado, salvo lo que la puerta retiene por su procedencia: en la página de cada
            pleno va detrás de lo cotejado, y en <code>/declaraciones</code> sale al cambiar el
            filtro. Este filtro se aplica al generar los datos, no solo en pantalla: las filas
            retenidas no van en los ficheros de los que leen las páginas. Eso no alcanza al
            repositorio público del proyecto, que conserva los ficheros de trabajo con todo el
            registro, ni a la transcripción de cada sesión.
          </li>
          <li>
            <strong>Atribución por medio, no por periodista.</strong> Los hallazgos editoriales
            citan únicamente al medio que publicó la pieza. Nunca al/a la firmante.
          </li>
          <li>
            <strong>La lista de documentos dice «cotejado», no «corrobora».</strong> Un hallazgo de
            prensa publica en <code>crossChecked</code> todos los documentos municipales contra los
            que se cruzaron sus citas, los respalden o no: <strong>ningún</strong> paso de este
            verificador comprueba que un expediente sostenga una frase. Los cruces son coincidencias
            de importe, de cifra contra la última serie publicada o de palabras en un título — el 5
            de agosto de 2026, la única fila de evidencia del verificador de prensa (
            <code>press-claims-verified.json</code>, la que lee el laboratorio) emparejaba un
            contrato del Plan de Movilidad Urbana Sostenible con una noticia sobre 61.000 € en artes
            escénicas. Hasta ese mismo día el campo se llamaba <code>corroboration</code> con
            exactamente el mismo contenido, igual que en los hallazgos de pleno. Vive en el fichero
            de hallazgos de prensa (<code>press-findings.json</code>), y se renombró cuando aún no
            había ningún hallazgo publicado: aquella fila era del verificador, no de un hallazgo,
            así que aquí no cambió ninguna afirmación; el cambio es incompatible para quien leyera
            el fichero. El campo <code>contradiction</code> sólo admite documentos que el
            verificador marcó como incompatibles con la cita.
          </li>
          <li>
            <strong>
              «Coincide con datos municipales» lo enciende un veredicto, no un documento.
            </strong>{' '}
            En las tarjetas del laboratorio, ese indicador sólo se enciende (●) cuando alguna
            afirmación del titular, cotejada contra los datos, ha salido «Verificado». El círculo
            vacío (○) quiere decir que se cotejó alguna y ninguna salió «Verificado»; «sin
            comprobar» (–), que no se cotejó ninguna, porque del titular no se extrajo ninguna
            afirmación o porque a las extraídas no se les lanzó ningún comparador. Antes bastaba
            cualquier documento cotejado, y el 28 de septiembre de 2026 una nota municipal sobre la
            sensorización de contenedores salía en verde por un contrato de pérgolas de 131.336 €
            que el verificador sólo había marcado «Parcial». Y sólo cuentan los datos municipales:
            una afirmación cotejada únicamente contra el catálogo de promesas de los partidos,
            contra lo que ya publicó otro medio o contra los verificadores externos no enciende ni
            apaga el indicador. Hasta el 19 de octubre de 2026 sí lo hacía, y las dos notas sobre la
            restauración de las canteras salían con el círculo vacío por una afirmación que sólo se
            había buscado entre las promesas.
          </li>
          <li>
            {/* Decía «porque no hay corpus para ese tipo de afirmación». Medido el 01-11-2026:
                las 70 «No cotejada» son 39 cifras sin importe en euros, 27 datos municipales que
                no hablan de población ni de paro y 4 convenios sin importe, y para un convenio
                hay BDNS. Tampoco vale «no traía con qué»: 3 de esos 27 traen un superávit en
                euros, y ese camino no compara importes. El mismo defecto que `claim-verdicts.ts`
                cuenta de `sin-corpus`. */}
            <strong>«No cotejada» no es «Sin registro».</strong> La pastilla de una afirmación dice
            «Sin registro» cuando se buscó en algún dato y no se encontró nada, y «No cotejada»
            cuando no se buscó en ninguno, porque no se le lanzó ningún comparador; eso no quiere
            decir que no haya datos sobre el asunto. El aviso de arriba dice cuántas de las
            extraídas se cotejaron, y contra qué. Hasta el 19 de octubre de 2026 las dos salían como
            «Sin registro», y el aviso decía que todas «se han buscado en los datos» cuando 49 de 58
            no se habían buscado en ninguno.
          </li>
          <li>
            <strong>Los anuncios no son prensa.</strong> El agregador de noticias trae, mezclados
            con la prensa, los listados de portales inmobiliarios («Casas y pisos en Calle…»). Lo
            que llega desde el dominio de uno de los portales de anuncios de su lista (Fotocasa,
            Idealista, Habitaclia, pisos.com, Milanuncios, yaencontre) queda fuera del laboratorio:
            de los titulares monitorizados, de la tabla por medio, de la triangulación y de las
            lagunas de cobertura. La regla mira el dominio, no el título ni el nombre que pone el
            agregador. Hasta el 19 de octubre de 2026 eran 12 de los 68 titulares monitorizados.
          </li>
          <li>
            <strong>Lagunas de cobertura: dos palabras en un mismo titular.</strong> Un punto del
            pleno o una promesa de los últimos 14 días cuenta como seguido por la prensa si un
            titular de un medio independiente comparte con su título al menos dos palabras
            significativas. No cuentan el nombre del municipio, las palabras vacías ni las fórmulas
            de trámite («proyecto», «suministro», «nuevo», «acuerdo»…), y tampoco las notas de
            prensa de una administración —son la fuente contándose a sí misma— ni los anuncios. Los
            trámites fijos del orden del día —aprobar el acta anterior, dar cuenta de la relación de
            resoluciones, ruegos y preguntas— no se examinan; una dación de cuenta con sustancia,
            como una sentencia o una auditoría, sí. Hasta el 19 de octubre de 2026 bastaba una
            palabra suelta en cualquier titular, y en el pleno del 5 de octubre cuatro de los cinco
            puntos «seguidos» lo eran por casualidad —el servicio de transportes por «proyecto», una
            moción por «Túria», el césped del estadio por «suministro» y la relación de resoluciones
            por «cuenta»—, y también la única promesa de esos días, por «nuevo». El error contrario
            también existe: una noticia contada con otras palabras, o en valenciano, puede salir
            como laguna.
          </li>
          <li>
            <strong>Los hallazgos automáticos se rotulan como automáticos.</strong> El laboratorio
            publica sin revisión humana los lotes que pasan sus filtros (ninguno con una afirmación
            contradicha ni que nombre a un cargo). La página los cuenta como lotes «automáticos, sin
            revisión humana», uno por historia, y no como «curados». Hasta el 19 de octubre de 2026
            el contador decía «17 · curados» de 17 filas automáticas que eran 5 lotes, porque el
            curador volvía a publicar el mismo lote cada vez que corría; ya no publica un lote que
            ya está publicado con las mismas afirmaciones.
          </li>
          <li>
            <strong>Los demás indicadores tampoco dicen «no» de lo que no se miró.</strong>{' '}
            «Afirmaciones contrastables» sale «sin comprobar» (–) en los titulares que el extractor
            todavía no ha procesado; el círculo vacío (○) queda para los que procesó sin sacar
            ninguna. «Cobertura cruzada» se enciende cuando al menos dos medios independientes
            cuentan la misma historia, y si no se encuentra un segundo medio dice «sin comprobar»,
            nunca ○: el agrupado compara titulares y no reconoce la misma noticia contada con otras
            palabras o en la otra lengua. La nota de prensa de una administración —el Ayuntamiento,
            otro ayuntamiento, la Generalitat o la Diputació— no cuenta como un medio que corrobore:
            es la fuente, y el periódico que la reproduce no es un segundo testigo. «Cobertura
            local» son los medios del Camp de Túria, no los regionales ni el propio Ayuntamiento. Y
            un medio es su dominio, no el nombre con que lo firma el agregador. En la tabla por
            medio, el porcentaje de «Verificado» se calcula sobre las afirmaciones cotejadas con
            algún dato, y las que no se cotejaron se cuentan aparte. Así se corrigió el 19 de
            octubre de 2026: hasta entonces la fila del Ayuntamiento decía «0 de 26» cuando sólo se
            habían cotejado 5, y siete de los ocho grupos de cobertura comparada eran una nota
            municipal y el periódico que la publicaba.
          </li>
          <li>
            <strong>Severity crítico exige una contradicción.</strong> El validador rechaza un
            hallazgo etiquetado como <code>critical</code> sin al menos una referencia de
            contradicción dateada y enlazada. Hasta el 5 de agosto de 2026 aceptaba en su lugar
            cualquier documento cotejado, de modo que esta regla —publicada desde el principio—
            nunca había llegado a exigirse: «hemos mirado estos expedientes» valía por «un
            expediente lo desmiente». Se apretó primero el validador de los hallazgos de pleno y,
            ese mismo día, el de los de prensa: entre ambos cambios esta página afirmó de los
            segundos algo que su código todavía no hacía. Hoy los dos dicen lo que dice esta página.
            No hay ningún hallazgo <code>critical</code> publicado.
          </li>
        </ul>

        <h4 style={{ marginTop: 16, fontSize: 'var(--fs-head)' }}>
          Preservación de fuentes (Wayback)
        </h4>
        <p style={{ marginTop: 6 }}>
          Una tarea semanal, los lunes, recorre cada URL citada en los reportajes y en los hallazgos
          y la archiva en Internet Archive (<code>web.archive.org</code>). El snapshot resultante se
          publica junto al enlace original en cada tarjeta del laboratorio, siguiendo la regla GIJN{' '}
          <em>"archivar antes de citar"</em>. Si el medio retira la pieza después, el lector aún
          puede acceder a la copia congelada. En las biografías del agente periodista la copia se
          toma informe a informe al publicarlo; las publicadas antes de septiembre de 2026 se están
          archivando de la misma forma, y su tabla de fuentes enseña el enlace a la copia sólo
          cuando existe.
        </p>

        <h4 style={{ marginTop: 16, fontSize: 'var(--fs-head)' }}>ClaimReview (schema.org)</h4>
        <p style={{ marginTop: 6 }}>
          Un hallazgo que lleva una <strong>referencia de contradicción</strong> se publica además
          como datos estructurados{' '}
          <a
            href="https://schema.org/ClaimReview"
            style={{ color: 'var(--civic)' }}
            rel="noopener noreferrer"
            target="_blank"
          >
            schema.org/ClaimReview
          </a>{' '}
          embebidos en la página. Es el mismo estándar W3C que la API de Google Fact Check Tools
          indexa — y del que <em>leemos</em> a Newtral, Maldita, EFE Verifica y AFP Factual. Al
          publicarlo, terceros pueden cosecharnos en igualdad de condiciones.
        </p>
        <p style={{ marginTop: 8 }}>
          <strong>Y sólo ése.</strong> El bloque incluye un <code>reviewRating</code>: nuestro
          veredicto sobre la frase citada, que en estas fichas son las palabras textuales de quien
          habló en el pleno. El único veredicto que este sitio puede sostener es el negativo —{' '}
          <code>contradiction</code> es el único campo del esquema que recoge una conclusión
          direccional sobre una cita, y, como se explica más arriba, ningún paso del verificador
          establece que un documento <em>respalde</em> una frase. Un hallazgo sin contradicción no
          emite marcado ninguno: preferimos no figurar en un índice de verificaciones a figurar con
          una verificación que no hemos hecho.
          {adjudication ? (
            <>
              {' '}
              De los {adjudication.total} hallazgos de pleno publicados,{' '}
              <strong>{adjudication.adjudicated} cumplen hoy ese requisito</strong>.
            </>
          ) : null}
        </p>
        <p style={{ marginTop: 8 }}>
          <strong>Corrección del 9 de agosto de 2026.</strong> Hasta esa fecha el{' '}
          <code>reviewRating</code> se derivaba de la <code>severity</code> del hallazgo:{' '}
          <code>informational</code> se publicaba como 5/5 «Verificado», <code>notable</code> como
          3/5 «Parcialmente verificado» y <code>critical</code> como 1/5. Son dos ejes distintos: la
          gravedad de <em>nuestro</em> hallazgo no dice nada sobre si la frase citada es cierta. Y
          como <code>informational</code> es lo que escriben los curadores automáticos, casi todos
          los hallazgos publicados llevaban sindicado, en formato legible por máquina, que
          CivicPulse había verificado las palabras del cargo citado — incluidas descalificaciones
          políticas, fragmentos mal segmentados de la transcripción y frases sobre personas con
          nombre y apellidos. No se había comprobado ninguna. El marcado se retiró de toda ficha sin
          contradicción el mismo día.
        </p>

        <h4 style={{ marginTop: 16, fontSize: 'var(--fs-head)' }}>Alineación con IFCN</h4>
        <p style={{ marginTop: 6, fontSize: 'var(--fs-aux)' }}>
          Este apartado cubre los cinco pilares del Código de Principios de IFCN: (1) compromiso con
          la <em>no partisanía</em> y la equidad — el mismo criterio se aplica a cada bloc; (2)
          transparencia de fuentes — cada hallazgo cita documento + fecha + URL primaria; (3)
          transparencia de financiación — el proyecto no recibe financiación pública ni privada y su
          código es íntegramente público; (4) transparencia de metodología — esta sección; (5)
          política abierta y honesta de correcciones — la bitácora pública sobre el propio hallazgo.
        </p>
      </Card>

      <CabeceraGrupo id="correcciones" />

      <Card id="rectificacion" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Proceso de corrección"
          title="Cómo pedir una rectificación"
        />
        <EnUnaFrase id="rectificacion" />
        <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>
            Contacta con la redacción a través del canal indicado en{' '}
            <a href="/aviso-legal" style={{ color: 'var(--civic)' }}>
              /aviso-legal
            </a>
            .
          </li>
          <li>
            Incluye el <code>id</code> de la promesa o del hallazgo afectado y el enlace a la fuente
            que propones (programa electoral, acta de pleno, nota de prensa, BOE/BOPV).
          </li>
          <li>
            Te responderemos en 24 h hábiles con una de tres opciones: acepto la corrección,
            necesito más evidencia, o la rechazo con motivo público.
          </li>
          <li>
            Los cambios aplicados quedan en el historial público del repositorio y, en hallazgos,
            promesas y biografías, en la bitácora de su ficha.
          </li>
        </ol>
      </Card>

      <Card id="politica-correcciones" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          as="h3"
          size="head"
          eyebrow="Bitácora de correcciones"
          title="Política de correcciones"
        />
        <EnUnaFrase id="politica-correcciones" />
        <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
          <li>
            Cada modificación posterior al primer publicado a <code>title</code>,{' '}
            <code>summary</code> o <code>severity</code> se aplica vía las herramientas{' '}
            <code>npm run correct-press-finding</code> / <code>correct-pleno-finding</code>, que
            añaden al hallazgo una fila permanente con texto original, texto corregido, motivo (≥20
            caracteres), editor/a y fecha ISO.
          </li>
          <li>
            En hallazgos de pleno, los campos de cita (<code>sourceClaimIds</code>, texto e id de
            cada cita) solo son corregibles cuando una <strong>re-transcripción</strong> sustituye
            el transcript de registro y re-genera los ids/verbatim de los claims citados
            («record-supersession»). Cada re-anclaje deja su fila pública en la bitácora. Editar una
            cita por cualquier otro motivo sigue prohibido: se retira y re-publica el hallazgo.
          </li>
          <li>
            La bitácora de correcciones se renderiza pública dentro de la tarjeta del hallazgo. El
            historial es <em>append-only</em>: ninguna fila se borra ni se reordena, y lo que cambia
            dentro de una fila ya publicada —un texto que deja de reproducirse, o un motivo
            enmendado— deja su huella en la propia fila. Cada fila dice con palabras, no sólo con el
            tachado, qué texto retiró y cuál puso, y sólo la última fila de un campo llama{' '}
            <em>vigente</em> al suyo: el que puso una corrección que otra posterior volvió a cambiar
            se rotula «sustituido», con la fecha de la que lo sustituyó.
          </li>
          <li>
            Cuando lo que sale es material que no debe seguir publicándose —una cita retirada, o un
            sumario que reproducía el nombre de un particular ajeno a la corporación junto a una
            imputación que no consta comprobada— la fila{' '}
            <strong>no guarda el texto anterior sino su huella</strong> (
            <code>cita · sha256:…</code>, <code>sumario · sha256:…</code>). La razón es que la
            bitácora se imprime entera en la ficha, tachada: escribir ahí lo retirado lo devolvería
            al lector en la misma página, y un tachado es un estilo, no una redacción. La huella se
            calcula sobre la fila tal y como la reconstruye el validador y el historial del
            repositorio es público, así que cualquiera puede tomar la versión anterior, rehacerla y
            comprobar exactamente qué se fue y que no se fue nada más. Al reescribir así un sumario,
            las filas anteriores de la bitácora sobre ese mismo campo pasan también a huella: son
            copias de la misma prosa, y dejarlas deshace la retirada.
          </li>
          <li>
            El <strong>motivo</strong> de una corrección también puede resultar equivocado, o
            reproducir algo que no debe seguir publicándose. Entonces se enmienda (
            <code>correct-pleno-finding --amend-reason</code>, y en las biografías del agente
            periodista <code>correct-journalist-report --amend-reason</code>): la fila conserva su
            campo, sus textos, su editor/a y su fecha; el motivo nuevo sustituye al anterior, que{' '}
            <strong>no se reproduce sino que queda en huella</strong> (
            <code>motivo · sha256:…</code>
            ), y la enmienda lleva su propia fecha, su porqué y la firma de una persona con su
            nombre —no la de una cuenta de rol ni la de un proceso—. En la bitácora, el motivo
            enmendado lo dice delante, y cada enmienda enseña quién la hizo, cuándo, por qué y la
            huella del motivo que sustituyó. No es una corrección nueva del hallazgo: no cambia nada
            de lo que la ficha afirma, sino la explicación de un cambio anterior.
          </li>
          <li>
            Cuando una corrección pone en una biografía una cifra que ninguna de sus citas llevaba,
            la corrección <strong>añade la fuente que la sostiene</strong> —con su extracto, la
            fecha en que se consultó y el enlace al documento— a la sección corregida, y esa
            incorporación deja su propia fila en la bitácora. El extracto de una fuente externa es
            el del documento y no se reescribe; se puede corregir el de una medición propia sobre
            los datos publicados del sitio, y de uno externo sólo se puede quitar un dato personal,
            con «[…]» donde falta texto.
          </li>
          <li>
            Si una biografía reproducía un{' '}
            <strong>dato personal que no debe seguir publicado</strong>, se retira con{' '}
            <code>correct-journalist-report --redact</code>: en lugar del texto anterior, la fila
            dice que no se reproduce, las filas previas de ese campo dejan de reproducirlo también y
            la firma una persona con su nombre y su motivo. El historial público del repositorio lo
            conserva.
          </li>
          <li id="bitacora-escano-unico" style={{ scrollMarginTop: 24 }}>
            En los hallazgos de pleno, la versión de un titular, de un sumario o del grupo de una
            cita que <strong>nombraba a un grupo de un solo escaño</strong> no se reproduce en la
            bitácora. Un grupo con un solo concejal señala a esa persona (lo explica{' '}
            <a href="#verificacion-declaraciones" style={{ color: 'var(--civic)' }}>
              cómo se atribuye una cita
            </a>
            ), y el 29 y el 30 de septiembre de 2026 se retiraron con firma las atribuciones a uno
            de esos grupos que nadie había firmado, porque no consta quién habló: imprimir el grupo
            tachado al lado de «sin identificar» seguiría diciéndolo, y lo mismo vale para la
            versión de un sumario que lo nombraba. Lo hace la compilación sobre la copia de los
            hallazgos que sirve el sitio, con la composición de la corporación que publica el
            ayuntamiento: el lado afectado lleva{' '}
            <code>grupo de un solo escaño · no se reproduce</code>, la fila conserva su campo, su
            motivo, su editor/a y su fecha, y la ficha dice qué versión falta y por qué. Es una
            marca y no una huella porque la huella de un nombre entre cinco se deshace probando los
            cinco. Si una cita a la que se le retiró la etiqueta de uno de esos grupos nombraba
            además al grupo en sus propias palabras —«des del grup municipal de…»—, la cita se
            acorta con una corrección firmada al tramo que no lo nombra, y la bitácora tampoco
            reproduce las versiones de su texto que lo nombraban: dirían lo mismo que la etiqueta
            retirada. Una cita cualquiera no se juzga así, porque «podem» o «compromís» son también
            palabras corrientes en valencià. La atribución retirada a un grupo con varios escaños se
            sigue enseñando: es de bloque, y no señala a nadie. Y no es una retirada: el repositorio
            del proyecto es público, y su fichero de hallazgos y su historial conservan la fila
            entera. El motivo de una fila no lo reescribe ninguna máquina: si nombra a uno de esos
            grupos, lo enmienda una persona por la vía del punto anterior.
          </li>
          <li>
            <strong>Retirar el hallazgo entero</strong> es una operación distinta de corregirlo, y
            existe desde el 11 de agosto de 2026 (<code>npm run retract-finding</code>). Se usa
            cuando la ficha no se puede enunciar: cuando el filtro editorial retiene <em>todas</em>{' '}
            sus citas, lo que quede en el sumario habla de grupos con nombre sin una sola
            intervención que la página pueda enseñar, y reescribir la prosa no arregla eso. El
            hallazgo sale de la lista y deja de contar en cualquier cifra; en su lugar queda una
            entrada firmada con la fecha, el motivo, de qué pleno era y cuántas citas y documentos
            tenía. <strong>No queda el texto</strong>, sino su huella{' '}
            <code>hallazgo · sha256:…</code>: la retirada existe precisamente porque ese texto no
            debe seguir publicado, y una lápida que lo reprodujera lo dejaría accesible en la misma
            página. Quien conserve una copia puede recalcular la huella y comprobar que coincide.
            Por lo mismo <strong>no hay vuelta atrás</strong>: no se guarda nada que restaurar, y
            volver a publicar significa un hallazgo nuevo, con id nuevo y sus propias pruebas.
          </li>
          <li>
            <strong>Qué se retiró el 11 de agosto de 2026.</strong> Una comprobación nueva —
            <code>check:summary-gate</code>— buscó lo contrario de lo que acabó encontrando: si
            algún sumario reproducía literalmente una cita que el filtro oculta. Encontró nueve, en
            siete fichas. Al repararlas apareció la clase de verdad: un sumario puede transmitir
            perfectamente la acusación retenida sin repetir sus palabras, y había once hallazgos
            —todos informativos, nueve firmados por el redactor automático y dos por una persona—
            cuyas citas estaban retenidas <em>al completo</em>. Se retiraron los once y se
            reescribieron cuatro sumarios más. La comprobación ahora bloquea las dos formas, así que
            el redactor automático no puede volver a publicarlas.
          </li>
          <li>
            Las refutaciones del medio citado pasan por el formulario público{' '}
            <code>finding-response</code> y se publican verbatim.
          </li>
        </ul>
      </Card>

      {/* La fecha sale de git en el build, no escrita a mano. La anterior decía
          el 14 de julio con seis ediciones posteriores encima, y la coletilla
          que describía «el último cambio» describía uno de hace un mes: una
          fecha a mano que certifica actualidad se queda vieja justo cuando más
          importa que no lo esté. Sin git no se escribe ninguna, que es mejor
          que escribir una inventada. */}
      <p style={{ marginTop: 22, fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
        {__REVISION_METODOLOGIA__ ? (
          <>Última revisión de este documento: {fmtDateLong(__REVISION_METODOLOGIA__)}. </>
        ) : null}
        Cambios futuros sólo mediante PR público.
      </p>
    </div>
  )
}

/**
 * El contrato editorial y su índice. El índice va fuera de la columna para poder
 * quedarse pegado mientras se lee, y sólo se ve si hay sitio al lado del texto
 * (`.cp-met`, en index.css).
 */
export default function Metodologia() {
  return (
    <div className="cp-met">
      <ContratoEditorial />
      <IndiceLateral />
    </div>
  )
}

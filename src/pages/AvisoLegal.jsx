import { Card, SectionHead } from '../components/Primitives'
import { CIUDAD_IA_ENABLED } from '../flags'
import { fmtDateLong } from '../lib/formatters'
import { CONSERVACION_COPIAS_DIAS, CONSERVACION_QUEJAS_ANIOS } from '../scraper/plazos-retencion'
import { useT } from '../i18n'

const enlace = { color: 'var(--civic)' }

/*
 * El recuadro de arriba (plan de las dos lecturas, 4a.9): las tres preguntas
 * con las que llega casi todo el que abre esta página, cada una con su
 * respuesta corta y el enlace a la sección que la explica entera. No dice nada
 * que el cuerpo no diga ya, y no sustituye a nada: el cuerpo es el contrato.
 * La línea de los datos no dice «borrar todo»: el registro interno guarda el
 * texto de la queja, sin identidad, durante el plazo legal (#olvido). Y no
 * dice «cualquier otro dato»: el cuerpo sólo ofrece retirar la foto o la
 * huella de voz de un cargo y un dato tuyo en una queja ajena o en su foto.
 *
 * Es la capa vecinal de la página (`data-lectura-vecinal`, que mide
 * `tests/e2e/medida-lecturas.spec.ts`), y `data-en-breve-bloque` hace que
 * `tests/e2e/en-breve-anclas.spec.ts` compruebe que sus tres anclas existen.
 * Las anclas de abajo las enlazan otras páginas y el bot: se añaden, nunca se
 * renombran (`tests/e2e/aviso-legal.spec.ts`).
 */
function EnBreveAviso() {
  const t = useT()
  const linea = { margin: 0 }
  return (
    <section
      data-lectura-vecinal=""
      data-en-breve-bloque=""
      data-aviso-en-breve=""
      aria-labelledby="aviso-en-breve"
      style={{
        marginTop: 18,
        padding: '14px 18px',
        border: '1px solid var(--border)',
        borderLeft: '3px solid var(--civic)',
        borderRadius: 'var(--r-card)',
        background: 'var(--civic-soft)',
        display: 'grid',
        gap: 8,
      }}
    >
      <div
        id="aviso-en-breve"
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.08em',
        }}
      >
        {t('avisoLegal.enBreve.titulo')}
      </div>
      <p style={linea}>
        <strong>{t('avisoLegal.enBreve.corregir.pregunta')}</strong>{' '}
        {t('avisoLegal.enBreve.corregir.antes')}{' '}
        <a href="mailto:civicpulse_es@proton.me" style={enlace}>
          civicpulse_es@proton.me
        </a>
        {t('avisoLegal.enBreve.corregir.despues')}{' '}
        <a href="#rectificacion" style={enlace}>
          {t('avisoLegal.enBreve.corregir.enlace')}
        </a>
      </p>
      <p style={linea}>
        <strong>{t('avisoLegal.enBreve.datos.pregunta')}</strong>{' '}
        {t('avisoLegal.enBreve.datos.olvidar')} <code>/olvidar</code>{' '}
        {t('avisoLegal.enBreve.datos.codigo')} <code>/borrar_mis_datos</code>{' '}
        {t('avisoLegal.enBreve.datos.borrar')} {t('avisoLegal.enBreve.datos.otros')}{' '}
        <a href="mailto:civicpulse_es@proton.me" style={enlace}>
          civicpulse_es@proton.me
        </a>
        .{' '}
        <a href="#olvido" style={enlace}>
          {t('avisoLegal.enBreve.datos.enlace')}
        </a>
      </p>
      <p style={linea}>
        <strong>{t('avisoLegal.enBreve.quien.pregunta')}</strong>{' '}
        {t('avisoLegal.enBreve.quien.antes')}{' '}
        <a href="/nosotros" style={enlace}>
          /nosotros
        </a>{' '}
        {t('avisoLegal.enBreve.quien.despues')}{' '}
        <a href="#identidad" style={enlace}>
          {t('avisoLegal.enBreve.quien.enlace')}
        </a>
      </p>
    </section>
  )
}

export default function AvisoLegal() {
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
        Transparencia editorial
      </div>
      <h1
        style={{
          fontSize: 'var(--fs-page)',
          fontWeight: 700,
          letterSpacing: '-.015em',
          marginTop: 2,
        }}
      >
        Aviso legal y política editorial
      </h1>

      <EnBreveAviso />

      <Card id="identidad" style={{ marginTop: 22, scrollMarginTop: 24 }}>
        <SectionHead eyebrow="Quién es CivicPulse" title="Identidad y responsabilidad" />
        <p>
          CivicPulse es un proyecto independiente de civic-tech. No es un medio de comunicación al
          amparo de la LO 2/1997, ni un partido político, ni está vinculado al Ayuntamiento de
          Riba-roja de Túria ni a ninguna administración. Se aloja en Vercel bajo el dominio
          civicpulse.es.
        </p>
        <p>
          El mantenedor del proyecto, que lo firma con su nombre en{' '}
          <a href="/nosotros" style={{ color: 'var(--civic)' }}>
            /nosotros
          </a>
          , asume responsabilidad editorial individual por el contenido publicado. Para
          correcciones, derecho de réplica o consultas legales, contacte con la redacción en{' '}
          <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
            civicpulse_es@proton.me
          </a>{' '}
          o por las vías descritas en{' '}
          <a href="#rectificacion" style={{ color: 'var(--civic)' }}>
            «Cómo pedir una corrección»
          </a>
          .
        </p>
      </Card>

      {/* Las licencias que nombra esta tarjeta son las que usa el catálogo de
          /datos (src/lib/catalogo-datos.js), y tests/catalogo-datos.test.js
          comprueba que estén todas. Hasta el 22-11-2026 empezaba por «Todos los
          datos… de fuentes públicas o de datos abiertos», y citaba una
          «CC-BY 4.0 datos.gob.es» de la que no sale ningún fichero. */}
      <Card id="fuentes" style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Fuentes" title="De dónde salen los datos" />
        <p>
          Los datos de este sitio salen de lo que publican el Ayuntamiento y otras administraciones,
          de proyectos de datos abiertos, de la prensa y de las quejas que envían los vecinos. Cada
          dato que viene de fuera enlaza a su fuente: un registro o documento oficial o, cuando sale
          de la prensa —en la página de promesas y en el laboratorio de prensa—, la noticia que lo
          recoge. Las quejas son de quien las envía. El catálogo de los ficheros, con la fuente y la
          licencia de cada uno, está en{' '}
          <a href="/datos" style={{ color: 'var(--civic)' }}>
            /datos
          </a>
          .
        </p>
        <p>
          Lo que publican las administraciones se reutiliza al amparo de la Ley 37/2007, sobre
          reutilización de la información del sector público, en las condiciones que fija cada
          fuente. La web del Ayuntamiento, por ejemplo, sólo permite descargar sus contenidos para
          uso privado y sin fin comercial, salvo autorización expresa. Algunas fuentes piden una
          atribución concreta, y se cita como la piden: el Portal Estadístico de Criminalidad del
          Ministerio del Interior («Origen de los datos: Portal Estadístico de Criminalidad»); el
          Sistema de Información Nacional de Aguas de Consumo (SINAC) del Ministerio de Sanidad, con
          la fecha de cada boletín, y su informe anual de calidad del agua de consumo («puede
          reproducirse… siempre que se mencione la fuente»); y la Estadística de Bibliotecas
          Públicas del Ministerio de Cultura (condiciones generales del RD 1495/2011; «Origen de los
          datos: Ministerio de Cultura»). Los anuncios de licitación del Diario Oficial de la Unión
          Europea (TED) se reutilizan según la Decisión 2011/833/UE.
        </p>
        <p>
          Entre las de licencia abierta, que se citan con la atribución que exige cada una: el INE
          (CC BY 4.0), del que salen el padrón municipal y el índice de precios con el que se
          deflactan las series de coste; las capas del Institut Cartogràfic Valencià / Generalitat
          Valenciana de residuos, de incendios forestales y de resultados electorales (CC BY 4.0);
          OpenStreetMap (ODbL) y Wikidata (CC0).
        </p>
        <p>
          La{' '}
          <a href="/laboratorio/ciudad" style={{ color: 'var(--civic)' }}>
            ciudad gemela
          </a>{' '}
          guarda cada fuente en su fichero, con su licencia, y dice al pie qué día se consultó. Los
          edificios son una elaboración propia a partir de datos de la D.G. del Catastro, sin
          referencias ni direcciones y sin valor catastral. Las calles, los usos del suelo y la
          posición de los lugares municipales son de los colaboradores de OpenStreetMap (ODbL). El
          relieve es una obra derivada del modelo digital del terreno MDT05 del Instituto Geográfico
          Nacional (CC BY 4.0 scne.es). La zona inundada en octubre de 2024 es de la Generalitat,
          publicada por el Institut Cartogràfic Valencià (CC BY 4.0). Los monumentos son modelos
          propios: su planta sale del Catastro y es obra derivada de PNOA 2024 CC-BY 4.0 scne.es, y
          sus alturas se estimaron mirando fotografías de Wikimedia Commons, que no se reproducen.
        </p>
        <p>
          Los horarios de su vista «Un día en Riba-roja» son datos copiados de las publicaciones del
          Ayuntamiento, la Generalitat, la Autoridad de Transporte Metropolitano de Valencia y el
          Consorcio Valencia Interior, enlazadas una a una; los de metro son de FGV y los
          recorridos, de OpenStreetMap (ODbL). Son informativos: antes de salir, comprueba el
          horario con quien presta el servicio.
        </p>
        {CIUDAD_IA_ENABLED && (
          <p>
            Esa página enseña también, fuera del periodo electoral, cómo reparte un modelo de
            lenguaje una parte del dinero del Ayuntamiento. Ese reparto y las frases que lo
            acompañan son del modelo, y las frases sólo se publican con la firma de una persona. No
            es una valoración del Ayuntamiento. El método está en{' '}
            <a href="/metodologia#ciudad-ia" style={{ color: 'var(--civic)' }}>
              la metodología
            </a>
            , y para pedir una corrección o responder vale el apartado siguiente.
          </p>
        )}
      </Card>

      <Card id="rectificacion" style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Derecho de rectificación" title="Cómo pedir una corrección" />
        <p>
          Si apareces nombrado en la página de promesas, en la ficha de Cargos o en cualquier otra
          sección con información incorrecta, tienes derecho a solicitar rectificación. Si eres un
          grupo, un cargo o una institución aludidos, tienes derecho también a publicar tu réplica.
          Para abrir el procedimiento:
        </p>
        <ul>
          <li>
            Escribe a{' '}
            <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
              civicpulse_es@proton.me
            </a>{' '}
            indicando qué página o ficha, qué dice y qué debería decir. No hace falta ninguna
            cuenta.
          </li>
          <li>
            O, si tienes cuenta de GitHub, usa los{' '}
            <a
              href="https://github.com/datarhan/civicpulse/issues/new/choose"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--civic)' }}
            >
              formularios de derecho de réplica
            </a>
            . Lo que envíes ahí es público desde el primer momento.
          </li>
        </ul>
        <p>
          Una réplica no se publica al enviarla: antes comprobamos que viene de quien la firma,
          escribiendo, si hace falta, al correo institucional del grupo, del cargo o de la
          institución. Si llega por un formulario de GitHub, salvo los de promesas y competencias,
          el texto exacto que se publicaría aparece antes en un comentario del propio issue, y no se
          publica hasta que quien mantiene el sitio confirma ese texto. La publicamos íntegra y
          literal, en texto corriente, junto a lo que responde. La réplica a un resultado de{' '}
          <code>/eficiencia</code> tiene su propio formulario y aparece bajo esa cifra, en la ficha
          del servicio y en la fila de la página que la muestre.
        </p>
        <ul>
          <li>Revisión en 24 h hábiles (L-V).</li>
          <li>
            Resolución en 72 h: aceptamos la corrección, la rechazamos con motivo público, o pedimos
            más evidencia.
          </li>
          <li>
            Las ediciones del contenido publicado quedan en el historial público del repositorio y,
            en hallazgos, promesas y biografías, en la bitácora de su ficha. Nada se borra en
            silencio.
          </li>
          <li>
            En la bitácora pública de cada hallazgo de pleno no se reproduce la versión que nombraba
            a un grupo de un solo escaño, porque un grupo con un solo concejal señala a esa persona.
            La fila dice qué falta y por qué, y el repositorio público del proyecto la conserva
            entera.{' '}
            <a href="/metodologia#bitacora-escano-unico" style={{ color: 'var(--civic)' }}>
              Cómo y por qué
            </a>
            .
          </li>
        </ul>
        <p id="opinion" style={{ scrollMarginTop: 24 }}>
          <strong>Opinión e información.</strong> Los datos de este sitio no llevan juicio. La única
          pieza que juzga es la opinión del editor en <code>/eficiencia</code>: va firmada por una
          persona, rotulada como opinión y separada de los datos. Quien aparezca nombrado en una
          opinión recibe el texto antes de que se publique, con al menos siete días para responder.
          Su respuesta se publica íntegra a su lado; si no responde, se dice. Cualquier réplica
          posterior se tramita por esta misma vía y se añade, también íntegra.
        </p>
      </Card>

      {/* Decidido por el operador el 22-11-2026, con la tabla de /datos: hasta
          entonces el código tenía licencia (AGPL-3.0) y los datos propios no.
          La licencia de cada fichero vive en src/lib/catalogo-datos.js. Va
          después de «Cómo pedir una corrección», que es a la que llevan los
          enlaces de réplica de todo el sitio. */}
      <Card style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Reutilización" title="Licencia de los datos" />
        <p>
          Lo que produce CivicPulse —los hallazgos sobre lo dicho en los plenos, los veredictos de
          las declaraciones, los estados de las promesas, las votaciones curadas, las correcciones y
          decisiones curadas y los resultados de sus modelos— se publica con la licencia{' '}
          <a
            href="https://creativecommons.org/licenses/by/4.0/deed.es"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--civic)' }}
          >
            Creative Commons Atribución 4.0 (CC BY 4.0)
          </a>
          : se puede reutilizar para cualquier fin, también comercial, citando a CivicPulse como
          fuente. Los datos que vienen de otras fuentes conservan sus condiciones de reutilización,
          las que dice{' '}
          <a href="#fuentes" style={{ color: 'var(--civic)' }}>
            «De dónde salen los datos»
          </a>
          , y la columna «Licencia» de{' '}
          <a href="/datos" style={{ color: 'var(--civic)' }}>
            /datos
          </a>{' '}
          la dice para cada fichero de su catálogo. Los titulares de medios y de webs
          institucionales que recoge el laboratorio de prensa no son datos abiertos, y la cita de
          cada promesa es de su fuente. El texto y la foto de cada queja son de quien la envía:
          CivicPulse los publica, pero no los licencia.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead
          eyebrow="Coste de los servicios"
          title="Qué afirmamos, y qué no, cuando una cifra se sale de su banda"
        />
        <p>
          En <code>/eficiencia</code> y <code>/gestion</code> publicamos fichas sobre cifras que se
          separan de lo que declaran municipios comparables, o que superan un umbral que fija una
          norma.{' '}
          <strong>
            Una ficha describe un servicio municipal y nunca a una persona ni a un grupo político
          </strong>
          : el formato en que se guardan no tiene ningún campo donde poner un nombre, y rechaza los
          del formato de los hallazgos de pleno. La fuente respalda lo que costó recoger la basura,
          no quién lo decidió.
        </p>
        <p>
          <strong>Junto a cada cifra sí decimos quién responde de ese servicio</strong>, y eso es
          una cosa distinta de lo anterior. El Ayuntamiento publica en su portal de transparencia
          qué áreas tiene delegada cada concejal; nosotros republicamos esa atribución al lado del
          servicio que le corresponde, para que quien quiera preguntar sepa a quién dirigirse. No
          afirma que la cifra sea responsabilidad personal de nadie: un coste por efectivo de
          policía es un precio, no un rendimiento. La advertencia sobre cómo se lee cada número va
          siempre con el nombre, en la misma tarjeta. Por eso el nombre vive en la ficha de cada
          servicio y no en la tabla que los compara: en una fila de tabla esa advertencia no cabe, y
          un nombre pegado a una cifra sin la frase que la matiza afirma más de lo que la fuente
          sostiene. Cuando el enlace entre el área delegada y el servicio lo hacemos nosotros, y no
          el Ayuntamiento con sus propias palabras, se marca donde aparece el nombre y la marca
          lleva a la explicación. Si ningún área delegada nombra un servicio, no se atribuye a
          nadie: se dice que no consta. La lista está firmada y congelada: no la reescribe ningún
          proceso automático. Una comprobación avisa antes de cada despliegue si el reparto de áreas
          ha cambiado.
        </p>
        <p>
          <strong>Cuando un servicio está concedido, la ficha nombra a la empresa</strong> que lo
          presta, con el importe y las fechas de la adjudicación y un enlace al expediente público.
          Sin eso, una casilla vacía se lee como un dato que falta, cuando lo que dice es otra cosa:
          que ese gasto no aparece en las cuentas del ayuntamiento porque lo cobra la concesionaria
          directamente del recibo. Son datos de la adjudicación —hechos fechados— contrastados uno a
          uno contra la ficha del expediente en la Plataforma de Contratación del Estado, no contra
          un volcado intermedio. No se publica el estado en curso de ningún contrato.
        </p>
        <p>
          Ninguna ficha afirma una causa, y en particular ninguna afirma mala gestión, despilfarro
          ni irregularidad. Que una cifra se salga de su banda es una pregunta con los números
          puestos: puede responder a una diferencia real de coste, a una decisión legítima, o a que
          cada ayuntamiento rellena esa casilla a su manera —lo que ocurre a menudo, y la ficha lo
          advierte cuando es el caso—.
        </p>
        <p>
          <strong>Ninguna se publica de forma automática.</strong> Un proceso señala candidatos y
          los deja sin publicar; el texto lo escribe y lo firma una persona con su nombre visible,
          tras comprobar el expediente. Cada ficha congela la cifra y el periodo de los que habla.
          Una comprobación automática la contrasta contra la fuente antes de cada despliegue: si el
          ministerio revisa esa entrega y el número deja de coincidir, el despliegue se detiene.
          Corregir una ficha deja fila pública con el texto anterior. Retirarla la quita de la
          página y deja constancia comprobable de cuál se fue.
        </p>
        <p>
          El derecho de réplica es <strong>institucional</strong>: el ayuntamiento, la intervención,
          la empresa concesionaria del servicio o el ministerio pueden remitir una respuesta
          literal, que se publica íntegra junto a la ficha. Lo mismo vale para las{' '}
          <strong>preguntas registradas</strong> al pie de los dos paneles: cada una se dirige a una
          institución, y su respuesta se publica íntegra junto a la pregunta que contesta. Quien
          aparezca nombrado como titular de una competencia delegada tiene además{' '}
          <strong>su propia vía de réplica, a título personal</strong>, por si la atribución es
          incorrecta, el reparto de áreas ha cambiado o quiere explicar la cifra. Su respuesta se
          publica íntegra igual. Las vías y los plazos son los mismos descritos más arriba. Todo el
          proceso se detiene durante el periodo electoral (LOREG art. 50). Durante esa ventana, los
          nombres desaparecen de todas las superficies que los publican: las fichas de servicio y el
          panel de gestión.
        </p>
      </Card>

      {/* La subida firmada (src/scraper/subida-firmada.ts), desde el 05-10-2026:
          la única vía que refuerza un veredicto publicado. La describe también
          /metodologia#subida-firmada. */}
      <Card id="subida-firmada" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          eyebrow="Declaraciones de pleno"
          title="Qué afirmamos cuando una persona sube un veredicto"
        />
        {/* Decía «cada declaración lleva el veredicto que resulta de cotejarla con datos
            públicos». Medido el 01-11-2026: 2.113 de 5.148 no se cotejaron con nada
            (/metodologia#citas-contraste dice lo mismo, en el mismo cambio). */}
        <p>
          En <code>/plenos</code> y <code>/declaraciones</code> cada declaración lleva un veredicto.
          Lo pone un verificador automático, que sólo la coteja con datos públicos cuando trae un
          importe en euros, cita una obra por su nombre o es una promesa; si no, se queda en «sin
          datos», que no afirma nada. Las revisiones automáticas posteriores sólo pueden bajar un
          veredicto —retirar lo que no se sostiene—, nunca subirlo.{' '}
          <strong>Subir un veredicto lo hace sólo una persona</strong>, con su nombre y apellidos,
          que la tarjeta de la declaración da («subido por una persona · firmado por…»). Esa persona
          responde de ello.
        </p>
        <p>
          <strong>Con qué evidencia.</strong> Quien sube cita el registro público que lo sostiene
          —un contrato adjudicado de la Plataforma de Contratación del Sector Público, una
          convocatoria de la Base de Datos Nacional de Subvenciones, un punto del orden del día de
          un pleno, tal como lo publica el Ayuntamiento, o la licitación de un sistema dinámico de
          adquisición—, enlazado en la tarjeta. La descripción de ese registro la escribe la
          herramienta desde el propio registro, no la persona. La explicación bajo la cita la
          escribe la persona, y nunca se publica tal cual la de una máquina.
        </p>
        <p>
          <strong>Qué afirma, y qué no.</strong> Un veredicto subido afirma que el registro citado
          sostiene lo que dice su explicación; en un «parcial», la explicación dice también lo que
          el registro no establece. Un punto del orden del día afirma que el asunto se llevó a esa
          sesión, no que se aprobara ni que una cifra sea cierta; la licitación de un sistema
          dinámico de adquisición, que el Ayuntamiento lo abrió con ese alcance, no que lo aprobara
          un pleno ni que se use. No afirma que todo lo dicho en la intervención sea cierto, ni
          califica a quien lo dijo.{' '}
          <strong>Nunca se sube por esta vía una acusación pública</strong>: lo que se afirma de
          alguien con datos va en un hallazgo, con sus documentos y el derecho de réplica de quien
          aparece aludido.
        </p>
        <p>
          <strong>Una explicación firmada no sube nada.</strong> Una persona también puede
          reescribir, con su nombre, la explicación de un veredicto que la revisión automática dejó
          en «sin datos», desde los registros que leyó. El veredicto sigue siendo el de la revisión;
          la tarjeta dice quién firmó la explicación («explicación firmada por…»), y quien la firma
          responde de ella.
        </p>
        <p>
          Durante el periodo electoral (LOREG art. 50) no se sube ningún veredicto ni se reescribe
          ninguna explicación. Una subida se puede retirar en cualquier momento, también con firma y
          motivo, y retirarla devuelve el veredicto que había antes. Cualquier grupo o cargo aludido
          puede pedir la rectificación por las vías descritas más arriba, con los mismos plazos.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Periodo electoral" title="Modo congelado LOREG" />
        <p>
          Durante el periodo electoral oficial convocado mediante real decreto y hasta la
          proclamación definitiva de la Junta Electoral de Zona (Ley Orgánica del Régimen Electoral
          General 5/1985, art. 50), la página de promesas queda congelada:
        </p>
        <ul>
          <li>
            El proceso semanal de auto-curación se detiene por completo: no propone ni auto-publica
            ninguna promesa. El publicador automático con umbral de confianza queda igualmente
            suspendido.
          </li>
          <li>Los estados publicados quedan congelados a la fecha de inicio del periodo.</li>
          <li>
            No se fija ni se quita el plazo de ninguna promesa, y el aviso de plazo vencido deja de
            mostrarse.
          </li>
          <li>
            No se sube ningún veredicto de una declaración de pleno ni se reescribe su explicación;
            retirar una subida ya firmada sigue siendo posible.
          </li>
          <li>
            No se atribuye a ningún grupo municipal una declaración de pleno: las nuevas se publican
            sin grupo y las ya atribuidas no cambian. Retirar una atribución sigue siendo posible,
            siempre por una persona.
          </li>
          <li>
            El pleno principal del sitio, incluidas las páginas <code>/presupuesto</code>,{' '}
            <code>/contratos</code>, <code>/cargos</code> y <code>/datos</code>, sigue operativo con
            datos objetivos de fuente pública.
          </li>
          <li>
            No se publica ninguna opinión del editor que nombre a una persona. Las ya publicadas que
            nombran a alguien, y los motivos de las retiradas, dejan de mostrarse hasta que termina
            el periodo.
          </li>
          <li>
            Las solicitudes de rectificación siguen atendiéndose en el mismo plazo de 24/72 h.
          </li>
          <li>
            Ninguna réplica se publica hasta que termina el periodo. Se puede enviar igual, por las
            mismas vías, y queda guardada hasta entonces.
          </li>
        </ul>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Auto-curación" title="Publicación automática con revisión" />
        <p>
          Un proceso semanal (los lunes) puede publicar automáticamente promesas no acusatorias
          extraídas de fuentes públicas cuando superan un umbral de confianza y su cita queda
          anclada a la fuente como palabras del partido: entre las comillas con que la noticia las
          recoge, o en el texto de una nota del propio Ayuntamiento, nunca un titular ni la
          narración del periodista. Cada registro auto-publicado se marca como «publicada
          automáticamente · revisión pendiente» y es retractable. De los cambios de estado de una
          promesa ya publicada, sólo uno se publica solo: el avance a «en progreso», con el mismo
          umbral y anclado a una fila real de contratos, subvenciones o presupuesto. «Parcial» y
          «cumplida» los confirma siempre una persona. Los veredictos de incumplimiento y el estado
          «inviable» siguen requiriendo intervención humana. Todo el proceso se detiene durante el
          periodo electoral (LOREG art. 50). Una cita corregida conserva en su ficha la versión
          anterior. Una promesa retirada queda listada en /promesas con su fecha y su motivo, sin su
          cita. Ningún proceso automático pone fecha límite a una promesa: el plazo lo fija una
          persona que firma con su nombre, da su motivo y copia las palabras literales de la cita
          que lo sostienen. El cambio queda registrado con su firma en el fichero publicado de
          promesas, <code>/data/promises.json</code> (ver{' '}
          <a href="/metodologia" style={{ color: 'var(--civic)' }}>
            /metodologia
          </a>
          ).
        </p>
        {/* En pasado desde el 22-11-2026: scripts/hallazgos-pipeline.sh dejó de correr el
            auto-curador (decisión 4.1 del plan de plenos), que no publicaba nada desde el
            02-08-2026 porque su medida no llegaba al listón.
            Desde el 15-10-2026. El README y la entrada del blog decían que nada
            automático llegaba al público; scripts/auto-curate-findings.ts publica
            hallazgos con título y resumen de un modelo (`auto-curation-v1`), y esta
            página, que es el contrato, no lo decía.
            Decía también «sobre citas que el registro público de declaraciones ya muestra», en
            presente: medido el 01-11-2026, la puerta retiene 27 de las 115 citas de las fichas,
            en 16 fichas de esta vía. */}
        <p>
          <strong>Hallazgos de pleno redactados por una máquina.</strong> Hasta el 2 de agosto de
          2026, un proceso automático publicó hallazgos de gravedad informativa cuyo título y
          resumen escribía un modelo de lenguaje, sobre citas que el registro público de
          declaraciones muestra al seleccionarlas. Desde el 22 de noviembre de 2026 ese proceso ya
          no corre. Un hallazgo nuevo lo escribe y lo firma una persona. Lo que sigue vale para las
          fichas que publicó. Una ficha no saca ninguna cita de la puerta editorial: si la puerta la
          retiene, aunque sea después de publicarla o la ficha sea anterior a esta regla, la ficha
          enseña en su lugar el hueco «Literal retenido». Estos hallazgos se publican rotulados como
          «Redacción automática». El pie de la ficha dice qué proceso la firmó. Desde el 2 de
          agosto, esa vía sólo se abría si la precisión medida de esa clase de hallazgo superaba el
          listón publicado en{' '}
          <a href="/metodologia#politica-automatizacion" style={{ color: 'var(--civic)' }}>
            /metodologia
          </a>
          , y no lo superaba. El proceso no redactaba hallazgos notables ni críticos, y no atribuía
          nada a una persona con nombre. Tampoco publicaba solo uno cuya cita se atribuyera a un
          grupo municipal de un solo concejal —que es nombrar a ese concejal—, ni uno cuyo texto o
          cuyas citas lo nombraran o nombraran a otro cargo. El proceso se detenía durante el
          periodo electoral.
        </p>
        {/* /metodologia#politica-automatizacion lista estos procesos; hasta el 01-11-2026
            decía «Dos» y este documento no decía ninguno. Las dos últimas frases son de ese
            mismo día: las dos curadoras publicaban sin comprobar a quién nombraban
            (src/scraper/cargos-nombrados.ts). */}
        <p>
          <strong>Lo que todavía publica sin esa medición.</strong> La auto-curación de promesas no
          es el único proceso anterior a la política de automatización que publica sin pasar por
          ella: también lo hacen el laboratorio de prensa, el registro de declaraciones de pleno —lo
          que extrae un modelo, sin aprobarlo fila a fila, filtrado por una puerta editorial— y las
          coincidencias de misma zona y misma materia entre quejas y contratos. Ninguno publica un
          incumplimiento ni un hallazgo crítico (ver{' '}
          <a href="/metodologia#politica-automatizacion" style={{ color: 'var(--civic)' }}>
            /metodologia
          </a>
          ). La auto-curación de promesas y el laboratorio de prensa sí comprueban, antes de
          publicar, que lo que sale solo no nombre a un cargo por su apellido, por un oficio que
          sólo tiene una persona o por un grupo de un solo concejal. No comprueban los nombres de
          otras personas.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead
          eyebrow="Formación y trayectoria de cargos electos"
          title="Qué afirmamos, y qué no, sobre la cualificación de un concejal"
        />
        <p>
          En la ficha de cada concejal con delegación publicamos, área por área, si la formación y
          la trayectoria que constan en su CV público guardan relación con la materia de esa área.{' '}
          <strong>No es una evaluación de su competencia ni de su idoneidad para el cargo</strong>,
          y no se expresa como nota, porcentaje ni clasificación. La ley electoral no exige
          titulación alguna para ser concejal: la comparación no mide un incumplimiento, porque no
          hay requisito que incumplir.
        </p>
        <p>
          «No consta» significa que la fuente publicada no lo recoge —no que la persona carezca de
          ello—, y enlaza al apartado de huecos de su propia biografía. Cada fila la propone una
          máquina citando exclusivamente elementos de esa misma lista, y{' '}
          <strong>la revisa y la firma una persona</strong> antes de publicarse, con su nombre
          visible junto a la fecha. Ninguna fila se publica de forma automática. El bloque
          desaparece por completo durante el periodo electoral (LOREG art. 50).
        </p>
        <p>
          Las referencias que sostienen cada fila proceden hoy, todas, del CV que la propia persona
          declara y el ayuntamiento publica:{' '}
          <strong>
            no afirmamos que lo declarado sea cierto, sino que consta declarado y dónde consta
          </strong>
          . La ficha lo dice donde hay algo citado. Cualquier cargo puede ejercer su derecho de
          rectificación por las vías descritas más arriba, con los mismos plazos.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Privacidad · visitas" title="Qué pasa cuando visitas esta web" />
        <p>
          No instalamos cookies ni te identificamos. Contamos las visitas de forma agregada con
          Vercel Web Analytics, el servicio de estadísticas del alojamiento que se nombra arriba:
          funciona sin cookies y sin guardar nada en tu dispositivo, y sirve para saber qué páginas
          se leen, no quién las lee.
        </p>
        <p>
          Al cargar la página, tu navegador pide además recursos a otros servicios, que reciben tu
          dirección IP como en cualquier petición web: las tipografías (Google Fonts), la hoja de
          estilo del mapa (unpkg), las teselas del mapa (CARTO) y el tiempo en Riba-roja
          (Open-Meteo). Tus preferencias de idioma y de apariencia se guardan sólo en tu navegador,
          y puedes borrarlas desde él.
        </p>
        <p>
          Algunos reportajes ofrecen el texto de una solicitud de acceso a la información para que
          la presentes tú. El botón lo copia a tu portapapeles y no envía nada a ninguna parte: no
          hay formulario ni se guarda lo que escribas. La solicitud la presentas tú, con tu
          identificación, ante el Ayuntamiento. Si nos envías por correo la resolución que recibas
          —mejor con tus datos de identificación tachados—, usamos ese correo sólo para revisar la
          resolución. La resolución puede publicarse después de que la revise quien mantiene el
          proyecto, nunca con tus datos personales. El correo se borra cuando lo pidas por la vía de
          rectificación de esta página.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead
          eyebrow="Privacidad / protección de datos"
          title="Datos personales de cargos electos"
        />
        <p>
          Los datos personales tratados sobre cargos electos provienen de publicaciones del
          Ayuntamiento de Riba-roja de Túria, de boletines y registros oficiales (BOP, BOE, DOGV,
          BORME, candidaturas electorales, contratación y subvenciones públicas), de menciones en
          prensa pública y de las cuentas públicas que el propio cargo usa para comunicar en su
          papel institucional. Comprenden el nombre, la fotografía pública, el correo institucional,
          la concejalía asignada, la trayectoria política y profesional que consta en esos
          documentos, los cargos societarios inscritos en el Registro Mercantil, el patrimonio y las
          actividades que el cargo declara por ley, las retribuciones publicadas y, de su
          nacimiento, el lugar y el año: el día y el mes no se publican.
        </p>
        <p>
          <strong>Qué no se trata nunca:</strong> datos de menores, de salud, de orientación sexual
          o de religión, ideología más allá del partido por el que el cargo concurre, domicilio,
          documento de identidad ni teléfono. Un vínculo familiar o un bien sólo se publica cuando
          un documento público lo recoge de forma explícita y guarda relación con el ejercicio del
          cargo (un contrato, una subvención, un nombramiento, una decisión municipal, una
          incompatibilidad); sin una de las dos condiciones no se publica. Base jurídica: interés
          público y libertad de información (art. 6.1.e y f del RGPD, art. 20 de la Constitución y
          art. 8.2 de la LO 1/1982). Todo cargo aludido dispone de derecho de réplica y de
          rectificación por los canales descritos en esta página.
        </p>
        <p>
          Los titulares de cargo pueden solicitar la eliminación de su fotografía concreta
          manteniendo el resto del registro (nombre, concejalía). Canal: el mismo de rectificación.
          La retirada se anota en la lista firmada de competencias, que se edita a mano y no la toca
          ningún proceso automático: borrar el fichero de imagen no bastaría, porque el raspado
          nocturno del padrón municipal lo volvería a descargar. Retirada la fotografía, la ficha
          sigue diciendo el nombre y el área — es lo que esta promesa protege.
        </p>
        <p>
          Quien deja la corporación durante el mandato no desaparece del sitio: su registro se
          conserva en una sección aparte, con la fecha de cese y el acta que la recoge, y sin ningún
          dato en presente —retribución, áreas delegadas, quejas asignadas— sobre un escaño que ya
          no ocupa. Conserva los mismos derechos que el resto de cargos: rectificación por el canal
          descrito más arriba, réplica publicada junto a su registro y retirada de la fotografía
          manteniendo el nombre. Quien toma posesión antes de que el padrón municipal lo recoja
          aparece con lo que el acta dice y nada más: sin retrato ni correo mientras el ayuntamiento
          no los publique.
        </p>
        <p>
          <strong>Huellas de voz.</strong> Para saber qué concejal interviene en cada punto de un
          pleno, el proyecto puede registrar una <em>huella vocal</em> de un cargo electo y
          compararla con las voces de la sesión. Una huella vocal es un{' '}
          <strong>dato biométrico</strong>, así que las condiciones se declaran aquí y no en un
          manual técnico:
        </p>
        <ul>
          <li>
            <strong>El audio de origen es siempre público y del propio cargo</strong>: grabaciones
            de plenos o vídeos que el cargo ha publicado en sus cuentas institucionales o públicas.
            Nunca audio privado, ni grabaciones hechas por nosotros.
          </li>
          <li>
            <strong>La huella no sale de este equipo</strong>, pero un fragmento del audio de origen
            sí. La huella —el vector numérico— no se publica ni se sube a ningún servicio. La
            transcripción de un pleno se envía <em>sin ninguna voz de referencia</em>. En cambio, la
            herramienta que busca a quién pertenece cada voz de la sala sube a la API de diarización
            un recorte de hasta 8 segundos del audio público de cada cargo ya registrado, porque es
            la única forma de que el servicio distinga esas voces del resto. Ese recorte viaja{' '}
            <strong>sin nombre</strong>: se etiqueta con una referencia opaca (<code>ref1</code>,{' '}
            <code>ref2</code>…) y la correspondencia con la persona se resuelve en este equipo.
          </li>
          <li>
            <strong>Es una herramienta de curación, desactivada por defecto</strong>, que se ejecuta
            a mano. La transcripción publica hablantes anónimos («SPEAKER_01»), y ninguna superficie
            pública atribuye una intervención a una persona concreta hasta que un curador lo
            promueve — la atribución automática es de grupo municipal, nunca individual.
          </li>
          <li>
            <strong>Se borra a petición</strong>, por el mismo canal de rectificación, sin que ello
            afecte al resto del registro. Con la huella se borran las asignaciones y la copia con
            nombres que la herramienta guarda en este equipo. No hay plazo de conservación pactado:
            si el cargo lo pide, se elimina.
          </li>
        </ul>
        <p>
          Esta declaración faltaba: hasta el 3 de agosto de 2026 esta página enumeraba los datos
          tratados sobre cargos electos sin mencionar ni las huellas de voz ni las cuentas públicas,
          y describía un origen —publicaciones municipales y prensa— que se había quedado corto. Lo
          detectó una comprobación automática que compara esta página con lo que ha cambiado en el
          código. No se había publicado nunca ninguna atribución derivada de una huella vocal.
        </p>
        <p>
          Y la primera versión de esa declaración, publicada ese mismo día, era inexacta: afirmaba
          que la huella no se subía «a ningún servicio», cuando la herramienta de búsqueda de voces
          llevaba desde el 1 de agosto enviando recortes de audio —entonces todavía etiquetados con
          el nombre del cargo— a la API de diarización. Lo detectó la misma comprobación, en su
          segunda pasada, el 3 de agosto de 2026. El texto de arriba describe lo que ocurre de
          verdad, y desde esa fecha los recortes viajan con una etiqueta opaca en lugar del nombre.
        </p>
        <p>
          Y la tercera condición tampoco era exacta: decía que la transcripción publica hablantes
          anónimos, pero hasta el 23 de noviembre de 2026 la herramienta, ejecutada a mano, habría
          escrito en ella los nombres que reconociera. Desde esa fecha los guarda en este equipo. En
          las transcripciones publicadas y en su historial no consta ninguno.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead
          eyebrow="Quejas ciudadanas · RGPD"
          title="Qué hacemos con las quejas que envías"
        />
        <p>Cuando presentas una queja a través del bot de Telegram, los datos recogidos son:</p>
        <ul>
          <li>
            <strong>Texto de la queja</strong>, categoría y barrio aproximado — se publican en esta
            web si, tras revisarlos, quien modera las quejas decide publicarlos
          </li>
          <li>
            <strong>Coordenadas exactas</strong> (si las envías) — <strong>nunca</strong> se
            publican; de ellas sólo sale el barrio aproximado, y una queja del casco urbano, que no
            tiene barrio, se publica sin ninguno
          </li>
          <li>
            <strong>Tu identidad de Telegram</strong> (el ID numérico; el nombre de usuario ya no se
            guarda) — <strong>nunca</strong> se publica; sólo sirve para que puedas consultar,
            apoyar o eliminar tus propias quejas y para avisarte del resultado de su revisión, y
            sólo se guarda si escribes o apoyas una, o te suscribes a los resúmenes semanales del
            bot
          </li>
          <li>
            <strong>Fotografía adjunta</strong> (si la envías) — el bot no guarda la imagen
            original: queda en los servidores de Telegram, en tu conversación con el bot, y el bot
            conserva sólo la referencia que le permite descargarla para anonimizarla. Lo que se
            publica es una copia anonimizada, como se explica más abajo
          </li>
        </ul>
        <p>
          <strong>Datos personales en el texto</strong>: antes de guardar una queja, el bot retira
          del título y del detalle los teléfonos, correos, DNI, NIE, IBAN y matrículas que reconoce,
          y en su lugar deja «[dato personal retirado]». Lo retirado no se guarda en el bot —ni en
          su registro, ni en los mensajes a quien modera las quejas, ni en lo que se publica—: sólo
          cuántos de cada tipo. El bot te dice qué te ha quitado. Lo retirado sigue, como todo lo
          que le escribes, en tu conversación de Telegram. La detección es automática y sólo
          reconoce lo que tiene una forma fija: un nombre, una dirección o un dato de salud no los
          reconoce, y por eso cada queja pasa además la revisión que se explica a continuación. Si
          aun así ves un dato tuyo publicado, pide su retirada por la vía de rectificación de esta
          página.
        </p>
        <p>
          <strong>Revisión antes de publicar</strong>: el texto de cada queja nueva, su categoría y
          su barrio llegan por Telegram a quien modera las quejas —sin tu identidad y sin la foto,
          que no ve—, que decide si se publica tal cual o se descarta. Antes, cuando la revisión
          automática está activa, el texto lo lee también un modelo de lenguaje, la API Gemini de
          Google, con sus condiciones de pago —que no usan lo enviado para mejorar sus productos—:
          recibe sólo el título y el detalle, ya sin los datos que el bot retira al guardarlos, y ni
          tu identidad ni tu barrio. Lo único que puede hacer es señalar los nombres de otras
          personas, que se quitan del texto de la queja y quedan como «[dato personal retirado]» —el
          bot te dice cuántos quitó—, y decir si la queja tiene que verla una persona. Una queja que
          no retiene sólo se publica sin una persona cuando la precisión de esa revisión está
          medida, como explica la metodología, y nunca en periodo electoral. Sin esa medición, las
          decide todas quien modera. La decisión tiene vuelta atrás: una descartada puede publicarse
          después, y una publicada, retirarse de la publicación. Hasta que se publica no es pública
          en ninguna parte. Su foto sólo se anonimiza y se publica cuando la queja ya lo es. El bot
          te avisa del resultado de la revisión. Puedes impugnarlo escribiendo a{' '}
          <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
            civicpulse_es@proton.me
          </a>
          .
        </p>
        <p>
          <strong>Base jurídica</strong>: Art. 6.1.e del Reglamento (UE) 2016/679 (RGPD) —
          tratamiento necesario para el cumplimiento de una misión realizada en interés público
          (fiscalización ciudadana del servicio municipal).{' '}
          <strong>Responsable del tratamiento</strong>: el mantenedor de CivicPulse, que firma el
          proyecto en{' '}
          <a href="/nosotros" style={{ color: 'var(--civic)' }}>
            /nosotros
          </a>
          , sin fines comerciales. Contacto:{' '}
          <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
            civicpulse_es@proton.me
          </a>
          .
        </p>
        <p>
          <strong>Plazo de conservación</strong>: {CONSERVACION_QUEJAS_ANIOS} años desde la
          resolución de la queja o su última actualización (Art. 55 de la Ley Orgánica 3/2018,
          LOPD-GDD, para fines de interés público + garantía del derecho a la tutela judicial
          efectiva). Al cumplirse el plazo, el registro interno se destruye: el bot lo comprueba
          cada día y borra la queja con sus apoyos, su historial y su foto anonimizada. Las copias
          de seguridad de la base que el bot saca antes de cambiar su estructura llevan los datos
          personales de ese momento, y se borran a los {CONSERVACION_COPIAS_DIAS} días. Las
          estadísticas agregadas anonimizadas pueden conservarse indefinidamente.
        </p>
        <p>
          <strong>Fotografías adjuntas</strong>: antes de publicar una foto se procesa
          automáticamente para difuminar caras y matrículas y se le eliminan todos los metadatos
          (incluida la geolocalización EXIF). El análisis que localiza caras y matrículas lo hace un
          servicio externo, la API Gemini de Google, con sus condiciones de pago —que no usan lo
          enviado para mejorar sus productos—, que recibe la imagen sólo para eso. Sólo la versión
          anonimizada llega al repositorio público. La original nunca se publica ni se sube a git.
          El proceso es automático y nadie revisa la imagen antes de publicarla: si el análisis no
          puede ejecutarse, o si una sola de las regiones que devuelve no se puede interpretar, la
          foto se retiene y no se publica. Lo que no es una imagen legible se rechaza sin enviarse
          al servicio de análisis. La pasada se ejecuta cada hora en el servidor del bot, que guarda
          allí la copia anonimizada; esta web la publica en su siguiente actualización. La detección
          automática puede fallar; por eso se aplica además un difuminado global. Si la enviaste tú,
          puedes retirarla con el derecho al olvido. Si apareces en ella sin haberla enviado, pide
          su retirada por la vía de rectificación de esta página.
        </p>
        <p id="olvido" style={{ scrollMarginTop: 24 }}>
          <strong>Derecho al olvido (RGPD art. 17)</strong>: en cualquier momento puedes enviar{' '}
          <code>/olvidar Q-XXXXXXXX</code> al bot para retirar tu queja. El bot deja de incluirla en
          el acto en el listado que exporta, y borra de su registro interno tu identidad de
          Telegram, la ubicación y la referencia a la foto. También borra la copia anonimizada de la
          foto que guarda su servidor y quita su texto de las tarjetas de revisión que recibió quien
          modera las quejas (de todas las que Telegram le deja editar). Y pide a GitHub que esta web
          se vuelva a publicar. Esta web la retira de las páginas de quejas, de su mapa, del listado
          público y del fichero de datos abiertos en cuanto termina esa actualización, que suele
          tardar unos minutos; si la petición falla, en la siguiente actualización diaria. En esa
          misma actualización borra el fichero de la foto anonimizada si se había publicado. En el
          registro interno quedan el texto, las fechas y los estados de la queja, sin tu identidad
          de Telegram, durante el plazo legal de conservación; después se destruyen. Sólo el autor
          puede ejercer este derecho sobre su propia queja. Una vez ejercido, el bot ya no puede
          saber quién la escribió.
        </p>
        <p>
          <strong>Borrar todos tus datos</strong>: <code>/borrar_mis_datos</code> hace de una vez lo
          que <code>/olvidar</code> hace queja a queja, y algo más. Retira todas tus quejas igual
          que <code>/olvidar</code>, borra tus apoyos —las quejas que apoyaste dejan de contar el
          tuyo— y tus suscripciones a los resúmenes semanales, y al final borra tu identidad de
          Telegram del registro del bot. Antes pregunta, con un botón, porque no se puede deshacer.
          Al terminar, dice cuánto ha borrado de cada cosa.
        </p>
        <p>
          <strong>Historial git e inmutabilidad de la cadena de custodia</strong>: el snapshot
          público (<code>quejas.json</code>) vive en un repositorio git como garantía editorial:
          cada cambio queda firmado y fechado en el commit log, lo que permite auditar
          retroactivamente qué se publicó y cuándo. Esa misma propiedad implica que un commit
          anterior puede contener una versión obsoleta de tu queja después de que ejerzas el derecho
          al olvido. Compatibilizamos ambas obligaciones así:
        </p>
        <ul>
          <li>
            <strong>Retirada del snapshot vigente</strong>: tras enviar{' '}
            <code>/olvidar Q-XXXXXXXX</code>, tu queja deja de aparecer en las páginas públicas y en
            el JSON que se sirve a los visitantes en cuanto termina la actualización que el bot pide
            al confirmar la retirada, que suele tardar unos minutos, o en la siguiente actualización
            diaria si esa petición falla.
          </li>
          <li>
            <strong>Reescritura del historial bajo solicitud formal</strong>: si requieres además
            que se borren las versiones presentes en el historial git (commits anteriores), usa la
            misma vía de rectificación contactando al responsable del tratamiento. Procederemos a
            reescribir el historial (<code>git filter-repo</code> o equivalente), a forzar la
            actualización del repositorio público y a borrar los despliegues antiguos de Vercel que
            la contengan. Reescribir no alcanza las copias que no controlamos: las referencias que
            GitHub guarda de cada solicitud de cambio y sus vistas en caché sólo las purga GitHub,
            así que en la misma gestión le pedimos esa purga. Tampoco alcanza a quien ya hubiera
            clonado o bifurcado el repositorio. Dejamos traza interna de la solicitud y de la fecha
            de ejecución (sin republicar el contenido eliminado).
          </li>
          <li>
            <strong>Base jurídica de la retención por defecto</strong>: la conservación del
            historial git como bitácora de cambios responde al interés público de transparencia
            documentado en el Art. 6.1.e RGPD y al deber de archivo (Art. 55 LOPD-GDD) durante el
            plazo legal de conservación. La reescritura se reserva como excepción a petición
            individual del titular del dato, no como práctica habitual.
          </li>
          <li>
            <strong>Plazo</strong>: la retirada del snapshot vigente llega con la actualización que
            el bot pide al confirmar <code>/olvidar</code>, que suele tardar unos minutos, y como
            tarde con la siguiente actualización diaria. La reescritura del historial git se ejecuta
            en un plazo máximo de 30 días desde la recepción de la solicitud. La purga de las copias
            de GitHub sigue los plazos de GitHub.
          </li>
        </ul>
        <p>
          <strong>Derechos adicionales</strong> (acceso, rectificación, oposición, portabilidad):
          contacto igual que la{' '}
          <a href="#rectificacion" style={{ color: 'var(--civic)' }}>
            vía de rectificación
          </a>{' '}
          de esta página. Reclamación ante la autoridad de control:{' '}
          <a href="https://www.aepd.es" target="_blank" rel="noreferrer">
            Agencia Española de Protección de Datos
          </a>{' '}
          (AEPD).
        </p>
      </Card>

      {/* Política de contenidos, acoso y menores del canal de quejas. El límite
          diario está escrito en la prosa porque el sitio no puede importar el
          código del bot; `tests/contrato-quejas.test.js` lo coteja con
          `LIMITE_QUEJAS_DIA` en `bot/src`, como hace con los diez apoyos. */}
      <Card id="politica-quejas" style={{ marginTop: 14, scrollMarginTop: 24 }}>
        <SectionHead
          eyebrow="Quejas ciudadanas · normas"
          title="Qué se publica, cómo se avisa de un abuso y qué pasa con los menores"
        />
        <p>
          Una queja es lo que cuenta un vecino.{' '}
          <strong>No comprobamos los hechos que relata</strong>: se publica como queja, no como
          hecho comprobado. Criticar cómo funciona un servicio municipal, aunque sea con dureza, se
          publica mientras no señale a una persona.
        </p>
        <p>
          <strong>No se admite</strong>, y se denuncia cuando la ley lo pide o la gravedad lo
          aconseja: material de abuso sexual infantil o cualquier contenido sexual que afecte a
          menores; amenazas o llamadas a la violencia; incitación al odio o a la discriminación por
          origen, religión, sexo, orientación, discapacidad u otra condición; datos personales de
          terceros, y la imputación de un delito a una persona concreta. En el texto de una queja
          esta regla se aplica antes de publicarla. Una foto, en cambio, no la ve nadie antes de
          publicarse, así que en una foto la regla se aplica cuando alguien avisa: se retira en el
          plazo de abajo.
        </p>
        <p>
          <strong>Tampoco se publica</strong>, aunque no sea ilegal: insultos, burlas o
          humillaciones; acusar a una persona o a una institución de corrupción o de mala fe;
          señalar a un particular o a un empleado público que no es cargo electo; hablar de la
          salud, la vida sexual, las creencias o el origen de una persona identificable; lo que no
          es una queja sobre un asunto municipal, y el texto que intenta dar órdenes a quien lo
          revisa o a un sistema automático. Una queja que nombra a un cargo electo, o lo señala por
          su cargo, no se publica sin que la vea una persona. El apartado anterior explica cómo se
          revisa cada queja y cómo se anonimizan las fotos, que nadie ve antes de publicarse.
        </p>
        <p>
          <strong>Cómo avisar de un contenido publicado</strong>: escribe a{' '}
          <a href="mailto:civicpulse_es@proton.me" style={{ color: 'var(--civic)' }}>
            civicpulse_es@proton.me
          </a>{' '}
          con el identificador de la queja (<code>Q-…</code>) o su dirección en la web; no hace
          falta ninguna cuenta. Si eres la persona aludida, puedes además responder por el
          formulario público de GitHub. Lo que se envía ahí es público desde el primer momento: no
          lo uses para denunciar contenido ilegal ni para enviar datos personales.{' '}
          <strong>
            Si ves material de abuso sexual infantil, no lo reenvíes, no lo descargues y no hagas
            capturas
          </strong>
          , tampoco para denunciarlo: manda sólo el identificador o la dirección.
        </p>
        <p>
          <strong>Plazos</strong>: el contenido ilegal se retira en 24 horas desde que nos llega el
          aviso, cualquier día de la semana. El resto se revisa en 24 horas hábiles y se decide en
          72 horas, los mismos plazos que rigen las rectificaciones. Una queja retirada desaparece
          de la web en cuanto termina la actualización que pide el bot, y como tarde en la
          actualización diaria, que borra también su foto.
        </p>
        <p>
          <strong>Denuncia a las autoridades</strong>: el material de abuso sexual infantil se
          retira de inmediato. Se denuncia a la Policía Nacional, en{' '}
          <a
            href="mailto:denuncias.pornografia.infantil@policia.es"
            style={{ color: 'var(--civic)' }}
          >
            denuncias.pornografia.infantil@policia.es
          </a>
          , indicando dónde estaba y sin reenviar el material, y a Telegram por su vía de denuncia.
          Una amenaza contra la vida o la integridad de alguien se comunica al 112. Lo demás se
          retira y sólo se denuncia si lo pide la persona afectada o una autoridad.
        </p>
        <p>
          <strong>Acoso</strong>: en el bot nadie puede escribir a otro usuario. Lo único que se
          hace sobre la queja de otra persona es apoyarla, y el apoyo no revela quién lo da. Cada
          cuenta puede enviar como mucho cinco quejas en 24 horas. Quien denuncia un acoso no queda
          expuesto: su aviso no se publica. En el repositorio rige su{' '}
          <a
            href="https://github.com/datarhan/civicpulse/blob/main/CODE_OF_CONDUCT.md"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--civic)' }}
          >
            código de conducta
          </a>
          , con el mismo correo de contacto.
        </p>
        <p style={{ marginBottom: 0 }}>
          <strong>Menores</strong>: el bot funciona dentro de Telegram, cuyas condiciones exigen 18
          años para registrarse en la Unión Europea. El bot no pide la edad y no puede comprobarla.
          No nos dirigimos a menores ni les pedimos datos. Si sabemos que una queja la envió un
          menor, la borramos junto con los datos de su cuenta, igual que{' '}
          <code>/borrar_mis_datos</code>. Un padre, una madre o un tutor puede pedirlo por correo.
          En el texto de una queja no se publica nada que identifique a un menor. En las fotos, el
          mosaico automático tapa las caras que detecta, también las de menores. Ninguna persona ve
          la foto antes de publicarse.
        </p>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionHead eyebrow="Licencia del código" title="Open source y reutilización" />
        <p>
          El código fuente del proyecto es abierto y reutilizable, bajo la licencia AGPL-3.0, y está
          en{' '}
          <a
            href="https://github.com/datarhan/civicpulse"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--civic)' }}
          >
            github.com/datarhan/civicpulse
          </a>
          . © 2026 Sergei Lutchenko. Las licencias de las fuentes externas (CC-BY, ODbL, CC0,
          Transparencia 19/2013) se respetan en cada vista. Donde procede, la cita a la fuente
          aparece al lado del dato.
        </p>
      </Card>

      {/* La fecha sale de git en el build, no escrita a mano — igual que en
          /metodologia y por una razón más fuerte: esto es un aviso legal, y
          decía «2 de julio» mientras el fichero incorporaba compromisos
          nuevos. Una fecha de vigencia que va por detrás de lo vigente es
          justo lo contrario de lo que una fecha de vigencia sirve. */}
      <p style={{ marginTop: 22, fontSize: 'var(--fs-aux)', color: 'var(--ink50)' }}>
        {__REVISION_AVISO_LEGAL__ ? (
          <>Versión vigente: {fmtDateLong(__REVISION_AVISO_LEGAL__)}. </>
        ) : null}
        Las modificaciones a este aviso legal quedan trazadas en el historial git del repositorio.
      </p>
    </div>
  )
}

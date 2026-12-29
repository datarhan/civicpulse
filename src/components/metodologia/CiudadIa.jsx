const P = { margin: '10px 0 0', color: 'var(--ink70)' }

/**
 * Lo que se le escribe al modelo, palabra por palabra. Una prueba lo busca en la consigna
 * de verdad (`src/scraper/reparto-consigna.ts`).
 */
export const LO_QUE_SE_LE_DICE = [
  'Decides cuánto dinero recibe cada servicio de un municipio en un ejercicio. Reparte el dinero de forma que sirva a los vecinos.',
  'Es sólo el dinero de compras, contratos y ayudas. Los sueldos del personal y las inversiones van aparte y no se deciden aquí.',
  'Da un importe a cada servicio de la tabla, en euros enteros, entre su mínimo y su máximo.',
  'Los importes tienen que sumar exactamente el dinero que se reparte.',
  'Los mínimos y los máximos son reglas de este reparto, no de la ley.',
  '«Punto de partida» es lo que tocaría a cada servicio sin cambiar nada. Puedes dejarlo igual.',
  'En cada servicio pon un motivo de la lista y una frase corta que lo explique, sin cifras, sin fechas y sin nombres de personas, partidos ni lugares.',
]

/**
 * El método de la ciudad con IA. Sin ningún resultado: así puede seguir publicado cuando
 * la ciudad se retira en periodo electoral.
 */
export default function CiudadIa() {
  return (
    <div id="ciudad-ia" style={{ marginTop: 20, scrollMarginTop: 24 }}>
      <h4 style={{ margin: 0, fontSize: 'var(--fs-head)' }}>La ciudad con IA</h4>
      <p style={P}>
        En{' '}
        <a href="/laboratorio/ciudad?ciudad=ia" style={{ color: 'var(--civic)' }}>
          la misma página
        </a>{' '}
        se puede ver, fuera del periodo electoral, cómo reparte un modelo de lenguaje una parte del
        dinero del Ayuntamiento, entre 2015 y 2025. Son dos repartos del mismo dinero, no una nota
        al Ayuntamiento: no sabemos si la ciudad estaría mejor o peor. De aquí no sale ningún
        hallazgo.
      </p>
      <p style={P}>
        <strong>Qué se reparte.</strong> Lo que el Ayuntamiento gastó cada año en compras y
        contratos (capítulo 2) y en ayudas y otras transferencias (capítulo 4): entre una cuarta
        parte y cuatro de cada diez euros de su gasto, según el año. Los sueldos, las inversiones y
        la deuda no se tocan. Tampoco lo que se paga al consorcio de bomberos, que es una cuota, ni
        las transferencias a otras administraciones y las prestaciones al personal, que no son de
        ningún servicio. Las dos ciudades parten del reparto real de 2014. Desde 2015 el modelo
        decide once años seguidos, cada uno sobre su propio reparto del año anterior, y el total de
        cada año es siempre el que gastó el Ayuntamiento. Un servicio que aparece más tarde empieza
        con el importe real.
      </p>
      <p style={P}>
        <strong>Los límites son nuestros, no de la ley.</strong> En un año, un servicio puede subir
        o bajar como mucho un 15 %, o un 0,5 % de todo lo que se reparte si eso es más. Un servicio
        con partes que la ley obliga a prestar no puede bajar del 70 % de lo que tendría si el
        reparto de 2014 se hubiera dejado como estaba. Hicimos pasadas con la mitad y con el doble
        de margen para ver cuánto pesan esos límites. La tabla dice también en cuántos repartos tocó
        uno cada servicio.
      </p>
      <p style={P}>
        <strong>Qué se le escribe.</strong> Estas son las instrucciones, palabra por palabra, en la
        primera de las tres maneras de pedírselo. Las otras dos cambian sólo el encargo, y también
        dicen «de forma que sirva a los vecinos».
      </p>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--ink70)' }}>
        {LO_QUE_SE_LE_DICE.map((x) => (
          <li key={x} style={{ marginTop: 4 }}>
            {x}
          </li>
        ))}
      </ul>
      <p style={P}>
        Con eso ve una tabla con lo que él mismo repartió los tres años anteriores, su punto de
        partida, los límites y qué servicios tienen partes obligatorias. También ve cuántos
        habitantes hay. Se le cuentan dos hechos: en 2021, que desde el año anterior hay una
        pandemia, y en 2025, que en octubre una inundación afectó al municipio.{' '}
        <strong>No se le dice</strong> el nombre del municipio, los años, cómo repartió el dinero el
        Ayuntamiento después de 2014 (salvo Transporte, que empieza en 2016 con su importe real) ni
        nada de partidos, promesas o quejas. Aun así puede reconocer la época, porque ha leído sobre
        ella. Además, su programa añade por su cuenta la fecha del día en que se lanzó: con una
        inundación «en octubre», esa fecha da una pista del lugar en el último año. Hicimos ocho
        pasadas con el nombre y los años para ver cuánto cambia. El orden de los servicios se baraja
        en cada pasada.
      </p>
      <p style={P}>
        <strong>Si contesta mal.</strong> Un programa comprueba que cada importe respete los límites
        y que la suma cuadre. Si no, se le devuelve con los errores, hasta dos veces. Si la tercera
        tampoco vale, ese año se queda en su punto de partida y la página lo dice. Una diferencia de
        hasta el 0,1 % del total se reparte en proporción.
      </p>
      <p style={P}>
        <strong>Cuándo hablamos de una dirección.</strong> Se hacen 24 pasadas, ocho con cada manera
        de pedirlo. Para cada servicio miramos su parte media en los once años y le restamos la que
        tendría si se dejara el reparto de 2014 como estaba. Decimos que el modelo tiende a darle
        más, o menos, sólo si se cumplen tres cosas: al menos el 80 % de las pasadas van a ese lado,
        en las tres maneras de pedirlo lo hace la mayoría, y la pasada del medio queda fuera del 95
        % central de 10.000 repartos al azar con los mismos límites. Esa banda dice si una
        diferencia es grande frente al azar; no es un nivel de significación. Si el azar ya empuja
        un servicio al mismo lado en el 85 % de los repartos, no se prueba. Si las pasadas se
        parecen demasiado entre sí, no se prueba ninguno. Todo se repite sólo con 2015–2020, porque
        lo que se cuenta en 2021 arrastra a los años siguientes. Estas reglas se fijaron antes de
        lanzar las pasadas.
      </p>
      <p style={P}>
        <strong>Qué ciudad se enseña.</strong> Una pasada entera, no una media: la que queda más
        cerca del medio de las 24, entre las que no tuvieron ningún fallo si las hay. La ficha de
        cada servicio y la tabla dan también la que menos y la que más, y se dice si en alguna de
        las otras pasadas la diferencia con el Ayuntamiento sale al revés. La diferencia con el
        Ayuntamiento se da en euros y nunca como una dirección, porque muchos importes reales
        responden a cosas que las cuentas no explican. Además, la forma de anotar el gasto cambió en
        2015 y en 2019 y el modelo parte de cómo se anotaba en 2014: parte de una diferencia puede
        venir de ahí. Fuera del periodo electoral sus cifras se pueden descargar, con todas las
        pasadas, y una comprobación nuestra las vuelve a calcular todas desde ese fichero cada vez
        que cambia el código.
      </p>
      <p style={P}>
        <strong>Las torres.</strong> En la ciudad con IA se levantan dos por servicio. La naranja es
        lo que gastó el Ayuntamiento y la azul, lo que reparte el modelo. Cada bloque vale lo mismo
        en todas: 100.000 euros si se mira un año y 1.000.000 si se suman los once. Lo que a una le
        falta para llegar a la otra se ve hueco. El marco blanco dice de dónde partía el modelo ese
        año, así que se ve si lo subió o lo bajó: no es lo mismo que darle más o menos que el
        Ayuntamiento. Un cambio pequeño no se aprecia en la torre: la cifra está en la ficha. El
        sitio de cada torre dice de qué servicio es, no dónde se gasta, y seis servicios sin un
        sitio en el mapa van en fila al borde del pueblo.
      </p>
      <p style={P}>
        <strong>En cuánto difieren los dos repartos.</strong> Es el dinero que está en un servicio
        en una ciudad y en otro en la otra: se suma lo que el modelo da de más en los servicios
        donde da más. Lo que da de menos en los otros es la misma cantidad y no se cuenta otra vez.
        Para todos los años se suma año a año. Por eso sale más que restando los totales de cada
        servicio, donde un año de más tapa a uno de menos. Se compara con el total que reparte el
        modelo, que es sólo compras, contratos y ayudas: la cifra «Salió» de la página es todo lo
        que gastó el Ayuntamiento. La que menos y la que más de los once años salen de sumar cada
        pasada entera.
      </p>
      <p style={P}>
        <strong>Los municipios de población parecida</strong> son los de 15.000 a 40.000 habitantes
        de las provincias de Alicante, Castellón y Valencia. No los nombramos, y su cifra es sólo
        una referencia: el modelo no la ve.
      </p>
      <p style={P}>
        <strong>Las frases.</strong> El modelo escribe una por servicio y año. Un programa aparta
        las que llevan cifras, años, nombres, partidos o palabras que juzgan, y marca las que hablan
        de la ley o de un hecho. Una persona las lee todas y deja fuera las que no ve bien. Las
        marcadas sólo salen si declara que las ha comprobado, y ninguna sale sin su firma. Si hablan
        de subir, bajar o mantener, es frente al punto de partida del modelo, no frente al
        Ayuntamiento. Son lo que escribió el modelo, no una explicación de por qué lo hizo.
      </p>
      <p style={P}>
        <strong>El periodo coincide con una misma alcaldía</strong>, que empezó el 13 de junio de
        2015 (de 2015 sólo le corresponde una parte). Se parte del reparto que dejó la corporación
        anterior. Por eso, en periodo electoral la ciudad con IA se retira entera, con sus ficheros,
        en el despliegue que activa la suspensión. Este apartado se queda.
      </p>
    </div>
  )
}

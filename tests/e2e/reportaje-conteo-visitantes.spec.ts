import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'

const snap = JSON.parse(readFileSync('public/data/reportajes/conteo-visitantes.json', 'utf8'))

test.describe('Reportaje · conteo de visitantes (/reportajes/conteo-visitantes)', () => {
  test('renders the article, the frozen figures and the load-bearing finding', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/reportajes/conteo-visitantes', { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { name: /Contar visitantes en un pueblo/ })).toBeVisible(
      { timeout: 8000 },
    )

    // estado === 'publicado' → el aviso de borrador NO puede estar.
    expect(await page.getByText(/Borrador · no publicado/).count()).toBe(0)

    // EL HALLAZGO. Si esta cita desaparece del texto, el reportaje se ha quedado
    // sin lo único que lo sostiene: que el apartado de necesidad de los dos
    // expedientes remite a una actuación que no es ninguno de los dos.
    await expect(page.getByText(/Realidad aumentada destinada a la puesta en valor/)).toBeVisible()
    await expect(page.getByText(/actuación nº 9/).first()).toBeVisible()
    await expect(page.getByText(/actuación nº 8/).first()).toBeVisible()

    // Las dos cifras que el titular promete, congeladas en el snapshot.
    await expect(page.getByText('87.050 €').first()).toBeVisible()
    await expect(page.getByText('16/100').first()).toBeVisible()

    // Las tablas tienen filas de verdad, no un tbody vacío.
    expect(await page.locator('table tbody tr').count()).toBeGreaterThan(4)

    // Y las dos concesiones que hacen defendible la pieza: si alguien las quita
    // para que suene más fuerte, esto se pone rojo. La calidad del aire es un
    // fin legítimo, y los criterios subjetivos NO rebasaron el umbral.
    await expect(page.getByText(/calidad del aire/).first()).toBeVisible()
    await expect(page.getByText(/comité de expertos/).first()).toBeVisible()

    // El derecho de réplica tiene que estar en la página, no sólo en el aviso
    // legal: la pieza nombra a dos empresas y a un ayuntamiento.
    await expect(page.getByText(/derecho de réplica/).first()).toBeVisible()

    // PLEGADAS desde el 19-10-2026: de cada fila quedan a la vista la pastilla,
    // la frase calculada y la respuesta; lo que se pidió y lo que comunicaron sin
    // resolver se abren con un clic. Plegar no puede callar: una fila con
    // comunicaciones dice en su rótulo, con fecha, que las hubo, aunque nadie la
    // abra. Se comprueba plegado, se comprueba el rótulo, y luego se abren todas
    // para que lo de abajo mire el texto entero, como antes.
    const pliegues = page.locator('[data-solicitudes] details')
    const nPliegues = await pliegues.count()
    expect(nPliegues).toBe(snap.solicitudes.items.length)
    for (const d of await pliegues.all()) expect(await d.getAttribute('open')).toBeNull()
    const conComunicaciones = snap.solicitudes.items.filter(
      (e: { incidencias?: unknown[] }) => e.incidencias?.length,
    ).length
    expect(conComunicaciones).toBeGreaterThan(0)
    expect(
      await page
        .locator('[data-solicitudes] summary')
        .filter({ hasText: /^Lo que comunicaron el \d+ de \w+ de \d{4}.*, sin resolverla/ })
        .count(),
    ).toBe(conComunicaciones)
    for (const s of await page.locator('[data-solicitudes] summary').all()) await s.click()
    for (const d of await pliegues.all()) expect(await d.getAttribute('open')).not.toBeNull()

    // Las solicitudes, con su reloj CALCULADO el día que se lee.
    //
    // A la Secretaría de Estado se le escribió DOS veces: la solicitud del 9-sep
    // (contestada el 16) y el seguimiento del 17-sep, que pide la resolución de
    // ampliación que obra en su poder. Cada una tiene su reloj, así que son dos
    // filas. Se ancla en la cabeza «enviada el <fecha>» porque es lo único de la
    // fila que no cambia cuando el estado pasa de «en plazo» a «sin respuesta» o
    // «respondida»: una prueba atada a la frase del estado caduca sola.
    // Y una TERCERA desde el 15-10-2026: la solicitud formal del 30-09, que se
    // presentó en el Registro del Ayuntamiento y éste remitió por ORVE. Su reloj
    // corre desde la comunicación de la remisión, no desde el registro, y la
    // fila tiene que decir quién la remitió.
    expect(await page.getByText(/Secretaría de Estado de Turismo · enviada el/).count()).toBe(3)
    await expect(
      page.getByText(/Secretaría de Estado de Turismo · enviada el 17 de septiembre de 2026/),
    ).toBeVisible()
    await expect(page.getByText(/REGAGE26s00087758205/)).toBeVisible()
    // Lo que contestó al seguimiento (24-09-2026): el hito 221 «recogido» en
    // CoFFEE y la ampliación, por el Portal de la Transparencia. No entrega nada,
    // así que la fila sigue en plazo y lo que dijeron tiene que verse debajo.
    await expect(page.getByText(/plataforma CoFFEE/)).toBeVisible()
    // A Turisme CV se le escribió TRES veces: el 9 de septiembre por correo, el
    // 21 por la sede, después de que contestara que por correo no lo atendía, y
    // el 7 de diciembre por registro, a raíz de su resolución. Tres filas, tres
    // relojes — y un `getByText` suelto resolvería a todas y rompería por modo
    // estricto, que es como se vio esto la primera vez.
    expect(await page.getByText(/Turisme Comunitat Valenciana · enviada el/).count()).toBe(3)
    await expect(
      page.getByText(/Turisme Comunitat Valenciana · enviada el 21 de septiembre de 2026/),
    ).toBeVisible()
    await expect(
      page.getByText(/Turisme Comunitat Valenciana · enviada el 7 de diciembre de 2026/),
    ).toBeVisible()

    // El asiento se sigue publicando: es cierto. El número sale DOS veces en la
    // página —también en la contestación del 21, que dice que se volvió a
    // presentar—, así que se ancla en la fila entera.
    await expect(
      page.getByText(
        /enviada el 21 de septiembre de 2026 por el registro electrónico de la Generalitat, con registro GVRTE\/2026\/4309357/,
      ),
    ).toBeVisible()

    // LA REMISIÓN (23-09-2026). La Generalitat la remitió a Turisme CV por
    // considerarlo el órgano competente, y el asiento dejó de acreditar el
    // vencimiento: el mes corre desde que la recibe ese órgano, y esa fecha no
    // consta. Así que el «21 de octubre» que se deducía del asiento no puede
    // quedar en ninguna parte —ni «vence» ni «terminó»—, y la fila dice a quién
    // se remitió, que no consta cuándo la recibió y lo que lo dijo. Todo anclado
    // en frases que no cambian cuando el estado pase a «sin respuesta»: la
    // aserción anterior, «vence el 21 de octubre», caducaba sola el día 22.
    expect(await page.getByText(/21 de octubre de 2026/).count()).toBe(0)
    // La remisión se ancla en su incidencia, que no cambia: la frase de estado
    // («se había remitido a…») la sustituyó la resolución del 25-11 (#602), y
    // esta aserción, anclada en ella, dejó la e2e de main en rojo desde el 3-12.
    await expect(
      page.getByText(/había remitido la solicitud a Turisme Comunitat Valenciana/),
    ).toBeVisible()
    await expect(
      page.getByText(
        /con registro GVRTE\/2026\/4309357\. El 25 de noviembre de 2026 estimaron la solicitud\./,
      ),
    ).toBeVisible()
    // Hubo DOS filas remitidas —ésta y la de la Secretaría de Estado que remitió
    // el Ayuntamiento—. El 6-11 la Secretaría de Estado aceptó la suya y el
    // 25-11 Turisme resolvió ésta, así que ya ninguna dice que no consta cuándo
    // la recibió, y la otra afirma su recepción y su último día. Se cuentan las
    // dos cosas: contar sólo la cautela dejaría pasar una fila que la calla.
    expect(await page.getByText(/no consta todavía cuándo la recibió/).count()).toBe(0)
    expect(
      await page
        .getByText(
          // «vence» hasta el 9-12 y «terminó» después: la aserción no caduca sola.
          /y consta que la recibió el 6 de noviembre de 2026\. .*(vence|terminó) el 9 de diciembre de 2026/,
        )
        .count(),
    ).toBe(1)
    // Desde la resolución del 25-11 el expediente sale tres veces (incidencia, resumen, nota).
    await expect(page.getByText(/GVAGIP\/2026\/774/).first()).toBeVisible()

    // LA CONTESTACIÓN QUE NO RESUELVE (21-09-2026). Turisme CV dijo que por
    // correo no la atiende y que hay que usar su trámite electrónico. Tiene que
    // VERSE —si no, la página calla que contestaron— y la fila NO puede pasar a
    // «respondida»: no concedieron, no denegaron y no dijeron que no les
    // correspondiera, así que esa contestación no detiene el mes del artículo 20.
    //
    // Hasta el 18-10-2026 esta prueba exigía ver «el mes del artículo 20 sigue
    // corriendo»: fijaba la prosa rancia que tenía que caer. El mes terminó el
    // 13-10 y la fila lo decía una línea encima. Dónde está el reloj lo dice sólo
    // la frase calculada; la incidencia dice lo que no caduca. La frase vieja
    // sólo puede seguir en el registro de correcciones, que la cita.
    await expect(page.getByText(/por su trámite electrónico/)).toBeVisible()
    await expect(
      page.getByText(/esa contestación no detiene el mes del artículo 20/).first(),
    ).toBeVisible()
    const vieja = /el mes del artículo 20 sigue corriendo/
    expect(await page.getByText(vieja).count()).toBe(
      await page.locator('#correcciones').getByText(vieja).count(),
    )

    // Y LA DEL AYUNTAMIENTO (23-09-2026): pide que se presente por su Registro de
    // Entrada, y lo dice de las DOS solicitudes que recibió por correo —ésta y la
    // del coste efectivo—. Tampoco resuelve. Se ancla en su propia frase, citada
    // literal, que es única en la página.
    await expect(
      page.getByText(
        /es necesario que ambas solicitudes sean presentadas a través del Registro de Entrada del Ayuntamiento/,
      ),
    ).toBeVisible()
    // Y SE PRESENTÓ (27-09-2026, domingo): fila propia con asiento. El recibo da
    // como fecha de registro el lunes 28 y el mes corre desde ahí, no desde el
    // envío. Fila entera, porque el número sale también en la incidencia.
    await expect(
      page.getByText(
        /enviada el 27 de septiembre de 2026 por la sede electrónica del Ayuntamiento, con registro 2026014913, que da como fecha de registro el 28 de septiembre de 2026/,
      ),
    ).toBeVisible()
    // Y SE AMPLIÓ (27-10-2026, víspera del último día): otro mes, art. 34.2 de la
    // Ley 1/2022. La fila da el último día del segundo mes —el oficio dice el
    // sábado 28 de noviembre; con el art. 30.5, el lunes 30— y el 28 de octubre
    // no puede quedar en ninguna parte. Anclado en lo que la frase dice igual en
    // plazo que vencida: «un mes más» y el día con su prórroga.
    await expect(
      page.getByText(
        /con registro 2026014913, que da como fecha de registro el 28 de septiembre de 2026\..*un mes más.*30 de noviembre de 2026 \(prorrogado: el 28 de noviembre, sábado, es inhábil/,
      ),
    ).toBeVisible()
    await expect(page.getByText(/expediente 4847\/2026\/GEN/)).toBeVisible()
    expect(await page.getByText(/28 de octubre de 2026/).count()).toBe(0)

    // LA SALVEDAD JURÍDICA, y es la que no puede caerse. Salieron por correo:
    // consta el envío, no la recepción por el órgano competente, que es donde
    // el art. 20.1 arranca el mes. Sin esta frase la página estaría afirmando
    // un vencimiento que no puede acreditar, que es exactamente la clase de
    // afirmación que este sitio no publica.
    await expect(page.getByText(/órgano competente para resolver/).first()).toBeVisible()
    await expect(page.getByText(/no se presentan como vencimientos acreditados/)).toBeVisible()

    // EL ÚLTIMO DÍA INHÁBIL (art. 30.5 LPACAP). Las filas del 9 de septiembre
    // que siguen sin resolver —las del Ayuntamiento y Turisme CV, que resuelven
    // con el calendario de la Comunitat— cumplen el mes el 9 de octubre, Día de
    // la Comunitat Valenciana, y el 12 es la Fiesta Nacional: su último día es el
    // 13. La frase lo dice igual en plazo que vencida, así que esto no caduca, y
    // el recuento sale del snapshot: una fila que se resuelva deja de contar.
    const delNueve = snap.solicitudes.items.filter(
      (e: { enviadaEl: string; respuesta: unknown; calendario: string }) =>
        e.enviadaEl === '2026-09-09' && !e.respuesta && e.calendario !== 'estado-en-madrid',
    ).length
    expect(
      await page
        .getByText(
          /13 de octubre de 2026 \(prorrogado: el 9 de octubre, Día de la Comunitat Valenciana, y el 12, Fiesta Nacional de España, son inhábiles; art\. 30\.5 de la Ley 39\/2015\)/,
        )
        .count(),
    ).toBe(delNueve)
    // Y debajo de la nota, con qué calendario se contó: sale de las filas.
    await expect(
      page.getByText(
        /el calendario de días inhábiles es el de quien resuelve: el del Ayuntamiento/,
      ),
    ).toBeVisible()

    // Y la fecha se lee en castellano, no en ISO: es prosa, no un volcado.
    expect(await page.getByText(/enviada el \d{4}-\d{2}-\d{2}/).count()).toBe(0)

    // LA PRIMERA RESPUESTA (16-09-2026). La Secretaría de Estado no concedió ni
    // denegó: dijo que no le corresponde. La fila no puede seguir «en plazo», y
    // tiene que constar que no entregaron documentos — si esa frase cae, la
    // página parece haber recibido algo que no recibió.
    await expect(
      page.getByText(/El 16 de septiembre de 2026 contestaron que no les corresponde/),
    ).toBeVisible()
    await expect(page.getByText(/No acompañan ninguno de los documentos pedidos/)).toBeVisible()

    // Y el plazo europeo, completado: sin la ampliación, el apartado enfrenta el
    // hito del 2T-2026 con un contrato que vencía en julio y el lector saca una
    // conclusión que el Ministerio desmiente.
    await expect(
      page.getByText(/El plazo del contrato, que vencía el 20 de julio, queda dentro/),
    ).toBeVisible()

    // «Remitieron» sería falso: en la Ley 19/2013 remitir es REENVIAR la
    // solicitud al competente (art. 19.1), justo lo que no hicieron. Se prohíbe
    // en la prosa escrita a mano, que no pasa por la prueba unitaria de la frase.
    expect(await page.getByText(/\bremitieron\b/).count()).toBe(0)

    // El baremo marca la fila de la que habla el texto —y sólo ésa—, y lo que
    // la marca es el dato (`foco`), no una posición escrita aquí.
    const enFoco = snap.baremo.filas.filter((f: { foco?: boolean }) => f.foco)
    expect(enFoco.length).toBe(1)
    await expect(page.locator('tr[data-foco]')).toHaveCount(1)
    await expect(page.locator('tr[data-foco]')).toContainText(enFoco[0].criterio)

    // La pieza hermana se nombra con enlace, en el cuerpo y en la banda, no en
    // texto plano.
    const hermana = page.locator('.cp-pieza a[href="/reportajes/matriculas-y-moviles"]')
    expect(await hermana.count()).toBeGreaterThanOrEqual(2)

    // Y el registro va en su banda, como en «matrículas y móviles».
    await expect(page.locator('.cp-registro')).toContainText('Rendición de cuentas')
    await expect(page.locator('.cp-registro #correcciones')).toHaveCount(1)

    expect(appErrors(errors)).toEqual([])
  })
})

import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'
import { isoDeFecha, msDeIso, silencioDeLaFicha } from '../../src/lib/cronologia'

// La pieza se ejercita en los DOS estados y el esperado se lee del snapshot
// congelado: una spec que asumiera «publicado» se saltaría el borrador entero,
// y una que asumiera «borrador» caducaría el día de la publicación.
const snap = JSON.parse(readFileSync('public/data/reportajes/coste-efectivo.json', 'utf8'))

test.describe('Reportaje · coste efectivo (/reportajes/coste-efectivo)', () => {
  test('renders the three findings with their frozen figures', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/reportajes/coste-efectivo', { waitUntil: 'domcontentloaded' })

    await expect(
      page.getByRole('heading', {
        name: 'El panel se enciende y se apaga justo donde está el dinero',
      }),
    ).toBeVisible({ timeout: 8000 })

    // El aviso de borrador sigue al estado del snapshot, no a una suposición.
    if (snap.meta.estado === 'publicado') {
      expect(await page.getByText(/Borrador editorial/).count()).toBe(0)
    } else {
      await expect(page.getByText(/Borrador editorial/).first()).toBeVisible()
    }
    await expect(page.getByText(/derecho de réplica/i).first()).toBeVisible()

    // Hallazgo 1 · la entrega sin rendir, con su control anti-pandemia.
    //
    // Se afirma sobre el PÁRRAFO del cuerpo, no con un getByText suelto. Desde
    // la corrección del 26-08 la pieza CITA su propia frase vieja —«503; sólo
    // 2017, con 513, rindió más»— dentro de un <details> plegado, así que
    // `getByText(/503/).first()` resolvía a texto OCULTO: la spec habría pasado
    // midiendo la cita de lo que se retiró en vez de lo que la página afirma.
    //
    // Y el esperado se deriva del snapshot en vez de recitarse, que es el
    // defecto que obligó a esta corrección: la frase publicada llevaba dos
    // cifras a mano sobre un gráfico recortado, y era falsa.
    // Dentro de la figura de las casillas: desde el 17-09 la nota de corrección
    // plegada dice «sigue sin rendir», y un `getByText('sin rendir').first()`
    // suelto resolvía a ese texto OCULTO — la misma trampa del 26-08.
    await expect(
      page
        .locator('figure', { hasText: 'Entregas rendidas por el ayuntamiento' })
        .getByText('sin rendir'),
    ).toBeVisible()

    const porAnio = snap.rendicionCV.porAnio
    const ausente = snap.entregas.noPresentadas[0]
    const nAusente = porAnio.find((f) => f.anio === ausente).n
    const superaron = porAnio.filter((f) => f.n > nAusente).sort((a, b) => a.anio - b.anio)

    const control = page.getByText(/La explicación cómoda sería la pandemia/).first()
    await expect(control).toBeVisible()
    await expect(control).toContainText(`en ${ausente} rindieron ${nAusente}`)
    await expect(control).toContainText(
      `sólo ${superaron.length} de las ${porAnio.length} entregas publicadas`,
    )
    for (const f of superaron) {
      await expect(control).toContainText(`${f.anio} con ${f.n}`)
    }

    // Hallazgo 2 · los denominadores congelados y la franja de comparables.
    await expect(page.getByText(/11\.059,41/).first()).toBeVisible()
    await expect(
      page.getByText(`mediana · ${snap.congelados.banda.mediana.toLocaleString('es-ES')} %`),
    ).toBeVisible()
    // En es-ES, como sus tres vecinas. Esta línea fijaba `${propio} %` en crudo
    // y así fijaba el defecto: «86.7 %» con punto inglés junto a «41,3 %».
    await expect(
      page.getByText(`Riba-roja · ${snap.congelados.banda.propio.toLocaleString('es-ES')} %`),
    ).toBeVisible()

    // Hallazgo 3 · nominal contra constante, con las cifras congeladas.
    await expect(page.getByText(/22,8\s?%/).first()).toBeVisible()
    for (const s of snap.inflacion.servicios) {
      await expect(page.getByText(s.nombre).first()).toBeVisible()
    }

    // LA VERIFICACIÓN DEL 17-09-2026. Cuatro frases eran falsas con la cifra
    // bien; `tests/coste-efectivo-afirmaciones.test.js` vigila que no vuelvan
    // al JSON y esto comprueba que lo que las sustituye se VE. Cada esperado se
    // ancla en texto del CUERPO leído del snapshot: la nota de corrección, que
    // va plegada ARRIBA, cita varias de estas frases, y un `.first()` sobre
    // ellas resolvería al texto oculto (la trampa de la corrección del 26-08).
    //
    // 1. El cero no se explica por la concesión: la Orden manda declarar tarifas.
    await expect(page.getByText(snap.panelCiego.porQue.slice(0, 80))).toBeVisible()
    // 2. La tarifa está publicada, y se enlaza. Plegada desde el 19-10-2026
    // con la ficha de la empresa: amplían §01 y no son su hilo. La afirmación
    // —que está publicada, y dónde— es el rótulo del pliegue, así que se ve sin
    // abrirlo; el enlace, al abrirlo.
    const tarifa = page.locator('.cp-pliegue').filter({ hasText: snap.laTarifa.titulo })
    await expect(tarifa.locator('summary')).toContainText(snap.laTarifa.titulo)
    await expect(tarifa.locator('summary')).toBeVisible()
    expect(await tarifa.getAttribute('open')).toBeNull()
    await tarifa.locator('summary').click()
    // Desde el 20-10-2026 son tres anuncios del DOGV (2025, 2022 y 2013): la
    // vigente se ancla por su fecha, y los tres tienen que estar.
    // Los dos informes de la Comisión de Precios se sirven como PDF, no como la SPA.
    for (const nombre of [/El informe de la Comisión de Precios/, /La diligencia de la Comisión/]) {
      const enlace = tarifa.getByRole('link', { name: nombre })
      await expect(enlace).toBeVisible()
      const copia = await page.request.get((await enlace.getAttribute('href'))!)
      expect((await copia.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    }
    const dogv = tarifa.getByRole('link', { name: /Diari Oficial de la Generalitat Valenciana/ })
    await expect(dogv).toHaveCount(3)
    await expect(dogv.first()).toHaveAttribute('href', /2025_48443/)
    await expect(dogv.first()).toBeVisible()
    // 3. Quién remite, según la norma — y ningún nombre donde la norma pone un órgano.
    await expect(page.getByText(snap.quienRemite.cuerpo.slice(0, 80))).toBeVisible()
    expect(await page.getByText(/Carrizosa/).count()).toBe(0)
    // 4. La suspensión la ordenó un juzgado, y la cronología lo dice.
    await expect(page.getByText(/Juzgado de lo Contencioso-Administrativo nº 3/)).toBeVisible()

    // La tarjeta es la compartida con el conteo (era una copia hasta el
    // 19-10-2026), así que pliega igual: lo pedido y lo comunicado sin resolver
    // se abren con un clic, y el rótulo de cada fila con comunicaciones lo dice
    // con fecha. Se comprueba plegado y luego se abre todo, para que lo de
    // abajo mire el texto entero, como antes.
    const pliegues = page.locator('[data-solicitudes] details')
    expect(await pliegues.count()).toBe(snap.solicitudes.items.length)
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

    // 5. Los tres escritos que salieron el 18-09, con el reloj calculado el día
    // que se lee. Se ancla en la cabeza «enviada el <fecha>», lo único de la
    // fila que no cambia cuando el estado pase de «en plazo» a «sin respuesta»,
    // y el recuento se deriva del snapshot: si mañana entra un cuarto escrito y
    // la página no lo pinta, esto se pone rojo.
    // Cuenta las del 18-09, no todas: desde el 27-09 hay además la del
    // Ayuntamiento presentada por su Registro de Entrada.
    expect(await page.getByText(/enviada el 18 de septiembre de 2026/).count()).toBe(
      snap.solicitudes.items.filter((e: { enviadaEl: string }) => e.enviadaEl === '2026-09-18')
        .length,
    )
    // LA REPRESENTADA POR REGISTRO (27-09-2026, domingo). El recibo da como fecha
    // de registro el lunes 28, y de ahí sale el mes: la cabeza lo dice. Se ancla
    // la fila entera —el número sale también en la incidencia del correo—.
    await expect(
      page.getByText(
        /enviada el 27 de septiembre de 2026 por la sede electrónica del Ayuntamiento, con registro 2026014914, que da como fecha de registro el 28 de septiembre de 2026/,
      ),
    ).toBeVisible()
    // SE AMPLIÓ (27-10-2026, víspera del último día): otro mes, art. 34.2 de la
    // Ley 1/2022. El oficio dice el sábado 28 de noviembre; con el art. 30.5 el
    // último día es el lunes 30, y la fila lo dice con su porqué. Anclado en lo
    // que no cambia cuando el estado pase a «sin respuesta».
    await expect(
      page.getByText(
        /con registro 2026014914, que da como fecha de registro el 28 de septiembre de 2026\..*un mes más.*30 de noviembre de 2026 \(prorrogado: el 28 de noviembre, sábado, es inhábil/,
      ),
    ).toBeVisible()
    await expect(page.getByText(/expediente 4870\/2026\/GEN/)).toBeVisible()
    // SE RECLAMÓ por silencio ante el Consell (12-12-2026).
    await expect(
      page.getByText(
        /con registro 2026014914,.*El 12 de diciembre de 2026 se presentó una reclamación ante el .*, con registro GVRTE\/2026\/5723795, limitada a los documentos y las fechas/,
      ),
    ).toBeVisible()
    // Y HACIENDA RESOLVIÓ la 2026015108 (10-12-2026), dentro de plazo.
    await expect(
      page.getByText(/con registro 2026015108\. El 10 de diciembre de 2026 lo concedieron\./),
    ).toBeVisible()
    // La resolución íntegra se enlaza y se sirve como PDF, no como la SPA reescrita.
    const integra = page.getByRole('link', { name: 'La respuesta íntegra (PDF)' })
    await expect(integra).toBeVisible()
    const pdf = await page.request.get((await integra.getAttribute('href'))!)
    expect((await pdf.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(await page.getByText(/28 de octubre de 2026/).count()).toBe(0)
    await expect(page.getByText(/Comisión de Precios de la Generalitat · enviada el/)).toBeVisible()
    // La salvedad del art. 20.1, que es la que no puede caerse: de un correo
    // consta el envío, no la recepción por el órgano competente.
    await expect(page.getByText(/no como vencimiento acreditado/)).toBeVisible()

    // Y LA TERCERA YA NO SE CUENTA DESDE EL ENVÍO. El 22-09-2026 la Generalitat
    // comunicó el asiento —entrada el 18 de septiembre, expediente
    // GVAGIP/2026/757— así que de ésa el vencimiento se AFIRMA. Se ancla la fila
    // entera y no el número suelto: es la tercera vez que un `getByText` de un
    // número de registro resuelve a dos elementos y rompe por modo estricto.
    await expect(
      page.getByText(
        /enviada el 18 de septiembre de 2026 por el registro electrónico de la Generalitat, con registro GVRTE\/2026\/4267645/,
      ),
    ).toBeVisible()
    // SE SUSPENDIÓ (29-09-2026) Y SE RESOLVIÓ (19-10-2026). La Generalitat dio
    // traslado a terceros afectados (art. 33.6 de la Ley 1/2022), Hidraqua se
    // opuso y la Dirección General estimó la solicitud; con oposición de un
    // tercero el art. 22.2 de la Ley 19/2013 aplaza la entrega hasta la firmeza.
    // Los documentos se pusieron a disposición el 23-12-2026: la fila dice «lo
    // concedieron», su resumen cuándo llegaron, y ya no la da por aplazada.
    const filaComision = page.getByText(
      /con registro GVRTE\/2026\/4267645\. El 19 de octubre de 2026 lo concedieron\./,
    )
    await expect(filaComision).toBeVisible()
    await expect(
      page.getByText(/el artículo 22\.2 de la Ley 19\/2013 sólo permite el acceso/),
    ).toBeVisible()
    await expect(
      page.getByText(/El 23 de diciembre de 2026 la Generalitat puso a disposición/),
    ).toBeVisible()
    await expect(page.getByText(/a los posibles terceros afectados/)).toBeVisible()
    // Fuera del registro de correcciones, que fecha cada una con su día: hay una
    // del 18-10-2026, y desde que el registro escribe la fecha entera se lee así.
    // Sobre el texto entero, plegado o no, como el `getByText` de antes.
    const sinElRegistro = await page.evaluate(() => {
      const copia = document.body.cloneNode(true) as HTMLElement
      copia.querySelector('#correcciones')?.remove()
      return copia.textContent ?? ''
    })
    expect(sinElRegistro).not.toContain('18 de octubre de 2026')
    expect(await filaComision.textContent()).not.toMatch(/vence el|terminó|se reanuda/)
    // Con qué calendario se cuenta cada una lo dice una frase bajo la nota,
    // sacada de las filas: aquí escriben al Ayuntamiento, a la Generalitat y a un
    // ministerio, y los tres calendarios tienen que estar nombrados.
    await expect(
      page.getByText(
        /el calendario de días inhábiles es el de quien resuelve: el del Ayuntamiento.*el de la Generalitat.* y el de la Administración General del Estado en Madrid/,
      ),
    ).toBeVisible()
    // Quién acusó y qué dijo: el acuse no resuelve nada de lo pedido, así que la
    // fila sigue «en plazo» y lo que hace es CONFIRMAR el reloj, no agotarlo.
    // Anclado en la fecha: desde el 20-10-2026 el anuncio de 2022 de la sección
    // de la tarifa nombra también a esa Dirección General.
    await expect(
      page.getByText(/El 21 de septiembre la Dirección General de Comercio, Artesanía y Consumo/),
    ).toBeVisible()
    // Y la cautela que sobraba desde ese momento no puede seguir en la página:
    // decir que no consta algo que ya consta miente igual que afirmar de más.
    expect(await page.getByText(/no consta todavía aquí/).count()).toBe(0)

    // HACIENDA: la unidad con su nombre de hoy y lo que contestó. El nombre es el
    // del Real Decreto 206/2024 —«Estudios Financieros», no «Estudios y
    // Financiación»— y es con el que ella firma. La contestación no resuelve: dice
    // que ese buzón sólo atiende a entidades locales. Tiene que VERSE, porque una
    // fila sin ella callaría que contestaron.
    await expect(
      page.getByText(
        /Ministerio de Hacienda · Subdirección General de Estudios Financieros de Entidades Locales · enviada el 18 de septiembre de 2026/,
      ),
    ).toBeVisible()
    await expect(page.getByText(/sólo atiende consultas de las entidades locales/)).toBeVisible()
    // Y la segunda contestación (30-09-2026), de la Secretaría General: que se
    // presente formalmente por el Portal de Transparencia o por un registro. Tampoco
    // resuelve; la fila sigue con su reloj contado desde el envío.
    await expect(page.getByText(/«debe presentarse formalmente»/)).toBeVisible()

    // EL AYUNTAMIENTO (23-09-2026): pide que se presente por su Registro de
    // Entrada, y lo dice de las DOS solicitudes que recibió por correo —ésta y la
    // del conteo de visitantes—. No resuelve: la fila sigue en plazo y lo que
    // contestaron tiene que verse debajo. Anclada en su frase, citada literal.
    await expect(
      page.getByText(
        /es necesario que ambas solicitudes sean presentadas a través del Registro de Entrada del Ayuntamiento/,
      ),
    ).toBeVisible()

    // Qué está congelado y qué no. Sin esto la pieza se contradice a sí misma:
    // declara su fecha de cifras el 17 de septiembre y debajo cuenta un escrito
    // del 18 y una comunicación del 21. Lo congelado son las CIFRAS; el registro
    // de escritos se mueve, y su estado se calcula con el «hoy» de quien lee. Se
    // dice dentro del propio apartado, que es donde el lector ve esas fechas.
    await expect(
      page.getByText(/Este apartado se actualiza cuando hay movimiento, aunque las cifras/),
    ).toBeVisible()
    // Y el pie usa la palabra estrecha: «datos» abarcaría las solicitudes.
    await expect(page.getByText(/Cifras a 2026-09-17/)).toBeVisible()

    // El límite de la pieza, dicho en la pieza.
    await expect(page.getByText(/Lo que esta pieza no dice/i).first()).toBeVisible()
    await expect(page.getByText(/la declaración no es el servicio/).first()).toBeVisible()

    // Fuentes primarias con enlaces reales.
    await expect(page.getByRole('link', { name: /Orden HAP\/2075\/2014/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /panel completo/ })).toBeVisible()

    expect(appErrors(errors)).toEqual([])
  })

  test('la infografía se sirve como página estática, no como la SPA reescrita', async ({
    page,
  }) => {
    await page.goto('/reportajes/coste-efectivo', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: /infografía en una sola página/ })).toBeVisible({
      timeout: 8000,
    })

    // El fichero vivía en docs/, que Vercel no sirve, y «no enlazada» se leyó
    // como «no publicada» durante un mes. Ahora se pide por URL y se comprueba
    // que lo servido es la infografía de verdad: la reescritura de la SPA
    // también devolvería 200, pero con la app dentro.
    const res = await page.request.get('/infografias/eficiencia-2026-08.html')
    expect(res.status()).toBe(200)
    const html = await res.text()
    // Su PROPIO título, no el del reportaje. Desde que la pieza se re-ejeó
    // sobre la concesión (23-08-2026), la infografía resume un capítulo —el de
    // la declaración— y conserva el título con el que la pieza se publicó el 16
    // de agosto. El snapshot lo declara, así que el contrato sigue siendo
    // comprobable en vez de quedarse sin comprobar.
    expect(snap.infografia?.titulo, 'el reportaje ya no declara su infografía').toBeTruthy()
    expect(html).toContain(snap.infografia.titulo)
    expect(html).not.toContain('id="root"')
  })

  test('ninguna cifra del cuerpo contradice al snapshot congelado', async ({ page }) => {
    // La regla de la casa para reportajes: las cifras están CONGELADAS y la
    // página las lee del fichero, así que basta comprobar que las que más
    // riesgo tienen de reescribirse a mano siguen saliendo de ahí.
    await page.goto('/reportajes/coste-efectivo', { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', {
        name: 'El panel se enciende y se apaga justo donde está el dinero',
      }),
    ).toBeVisible({ timeout: 8000 })

    const cuerpo = await page.locator('.cp-page').innerText()
    // «los 13 a la vez» decía que eran TODOS. Desde el 2026-09-02 son 13 de 15
    // —el agua y el alcantarillado entran con su denominador sí remedido—, y la
    // pieza lo dice como proporción. Se fija la proporción, que es la forma que
    // sigue siendo cierta cuando la siguiente entrega mueva cualquiera de las
    // dos cifras.
    expect(cuerpo).toContain(`${snap.congelados.propios} de sus ${snap.congelados.medibles}`)
    for (const f of snap.rendicionCV.porAnio) {
      expect(cuerpo).toContain(String(f.n))
    }
  })

  test('la banda de la tira cae donde caen sus dos entradas de la ficha', async ({ page }) => {
    // La lección de la banda de 2020 en /eficiencia: se mide la POSICIÓN contra lo
    // que tiene que coincidir, porque una banda que cubre la mitad del hueco pasa
    // cualquier prueba de datos. Aquí el borde derecho es una entrada que es a la
    // vez acto y publicación (el mismo punto), y el izquierdo cae tres días
    // después del acto que la ficha publicó: menos de un píxel a este ancho.
    const hitos = snap.cronologia.hitos
    const silencio = silencioDeLaFicha(hitos)
    expect(silencio, 'la cronología ya no tiene dos entradas de la ficha').not.toBeNull()
    await page.goto('/reportajes/coste-efectivo', { waitUntil: 'domcontentloaded' })
    const tira = page.locator('.cp-tira')
    await tira.scrollIntoViewIfNeeded({ timeout: 8000 })
    // La figura sólo está en reposo cuando el IntersectionObserver de `Revela`
    // la marca vista. Hasta entonces el CSS sostiene la banda en `scaleX(0)`
    // —un estilo, no una animación, así que apagar las animaciones no la
    // suelta— y su borde derecho cae sobre el izquierdo: fallaba una vez de cada
    // veinte, con el borde a 437,7 px de su punto, que es el ancho entero de la
    // banda (medido el 27-09-2026). Se espera la señal, no un tiempo. Con
    // movimiento reducido el bloque nunca se arma y esto pasa en el acto.
    await expect(tira).not.toHaveAttribute('data-armado')
    // Sin animaciones: se mide la figura en reposo, no un fotograma.
    await page.addStyleTag({ content: '*{animation:none !important;transition:none !important}' })

    const medidas = await tira.evaluate((el) => {
      const r = (n) => n.getBoundingClientRect()
      const puntos = [...el.querySelectorAll('.cp-tira-punto')].map((p) => {
        const b = r(p)
        return { titulo: p.getAttribute('title') ?? '', centro: b.left + b.width / 2 }
      })
      const b = r(el.querySelector('.cp-tira-hueco'))
      return { puntos, izq: b.left, der: b.right }
    })
    expect(medidas.puntos).toHaveLength(hitos.length)

    const centroDe = (h) => medidas.puntos.find((p) => p.titulo.startsWith(`${h.f}:`))?.centro
    const cierre = hitos.find((h) => isoDeFecha(h.f) === silencio.hasta)
    const apertura = hitos.find((h) => h.ficha === silencio.desde)
    expect(cierre, 'la entrada que cierra el hueco no es un hito de la lista').toBeDefined()
    expect(Math.abs(medidas.der - centroDe(cierre))).toBeLessThan(1.5)
    expect(Math.abs(medidas.izq - centroDe(apertura))).toBeLessThan(2)

    // Y dentro de la banda están exactamente los hitos cuyo acto cae dentro.
    const dentro = hitos.filter((h) => {
      const t = msDeIso(isoDeFecha(h.f))
      return t > msDeIso(silencio.desde) && t < msDeIso(silencio.hasta)
    })
    expect(dentro.length, 'nada pasó durante el hueco: la prueba no mediría nada').toBeGreaterThan(
      0,
    )
    // Con holgura de píxel y medio: el punto que cierra el hueco cae JUSTO en
    // el borde, y el redondeo subpíxel no puede decidir si está dentro.
    const pintadosDentro = medidas.puntos.filter(
      (p) => p.centro > medidas.izq + 1.5 && p.centro < medidas.der - 1.5,
    )
    expect(pintadosDentro).toHaveLength(dentro.length)
  })
})

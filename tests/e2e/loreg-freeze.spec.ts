import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'

/**
 * La ventana LOREG, comprobada donde importa: en la página.
 *
 * Desde el 29-12-2026 el interruptor no se usa y `/aviso-legal` ya no promete esto;
 * la prueba guarda el código por si vuelve. Hasta entonces prometía que quien aparece nombrado como titular de una
 * competencia delegada desaparece «de las dos páginas» durante el periodo
 * electoral (LOREG art. 50). Eso es una promesa del contrato editorial
 * publicado, y hasta el 24-08-2026 **era falsa en `/gestion`**: allí no había
 * nombres que congelar porque `PanelMunicipal` nunca los recibió. Nadie se
 * enteró porque el único test de la congelación
 * (`tests/competencias-freeze-agreement.test.ts`) comprueba la función pura
 * `nombresVisibles` — que las tres lecturas de la fecha coincidan— y no que una
 * página deje de pintar a una persona.
 *
 * LAS DOS MITADES SON OBLIGATORIAS, y esa es toda la gracia. «Congelada: cero
 * nombres» pasa igual de verde con la capa entera desconectada, con la página
 * en blanco o con un selector mal escrito — es el «verde por no ejecutarse» que
 * este repositorio ya ha pagado dos veces (la spec móvil cuyo pase lo daba el
 * propio bug de recorte, y la puerta de contraste que no evaluaba nada). Así
 * que primero se exige que SIN congelar haya nombres, y sólo entonces significa
 * algo que con congelación no haya ninguno.
 *
 * La fecha se inyecta interceptando `promises.json` — el mismo interruptor que
 * `npm run freeze:set` — en vez de tocar el fichero curado, que está bajo la
 * guarda de escrituras y no debe moverse para un test.
 */

const COMPETENCIAS = JSON.parse(readFileSync('public/data/competencias.json', 'utf8'))
const PROMESAS = JSON.parse(readFileSync('public/data/promises.json', 'utf8'))
const PANEL = JSON.parse(readFileSync('public/data/indicadores.json', 'utf8'))

/** Los nombres que el mapa firmado puede llegar a pintar. Del fichero, no a mano. */
const NOMBRES: string[] = [
  ...new Set((COMPETENCIAS.asignaciones ?? []).map((a: { nombre: string }) => a.nombre)),
] as string[]

type Etiquetado = { id: string; etiqueta: string; panel?: string; valor: number | null }

/**
 * Un SERVICIO del coste efectivo que tenga competencia firmada, del cruce de
 * los dos ficheros y nunca escrito a mano: si el mapa curado cambia de
 * servicios, la prueba le sigue.
 */
const SERVICIO_CON_CARGO = (() => {
  const conCargo = new Set((COMPETENCIAS.asignaciones ?? []).map((a: { clave: string }) => a.clave))
  const s = (PANEL.indicadores as Etiquetado[]).find((i) => i.valor !== null && conCargo.has(i.id))
  if (!s) throw new Error('ningún servicio del panel tiene competencia firmada')
  return s
})()

/**
 * Un ANCLA por página: una tarjeta que sólo existe DESPUÉS de que el snapshot
 * cargue. Sin esto la mitad congelada era vacua — «cero nombres» también es
 * verdad en una página en blanco que aún no ha pedido su JSON, y la primera
 * pasada de esta spec salió «2 flaky» justamente por ahí. Se espera al ancla y
 * sólo entonces se cuenta; así el cero significa «la capa decidió no pintar» y
 * no «todavía no había nada».
 *
 * La etiqueta sale del propio snapshot, no escrita a mano: si el panel cambia
 * de indicadores, el ancla le sigue.
 */
const PAGINAS = [
  {
    // La ficha de un servicio, no el libro.
    //
    // La capa de nombres del coste efectivo vivió primero en tarjetas, luego en
    // la columna «Quién responde» del libro, y desde el rediseño de agosto de
    // 2026 vive en `/eficiencia/:id`: el libro pasó de ocho columnas a cinco y
    // esa columna se fue a la ficha, que es el único sitio donde el nombre cabe
    // en la misma tarjeta que la salvedad que lo desarma.
    //
    // Seguir apuntando a `/eficiencia#sec-servicios` habría dado CERO nombres
    // en las dos direcciones, y la mitad congelada habría pasado en verde sin
    // haber congelado nada — la puerta hueca que este fichero vigila. La ruta
    // se DERIVA del servicio que de verdad tiene competencia firmada.
    ruta: `/eficiencia/${SERVICIO_CON_CARGO.id}`,
    h1: new RegExp(SERVICIO_CON_CARGO.etiqueta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
    ancla: SERVICIO_CON_CARGO.etiqueta,
  },
  {
    ruta: '/gestion',
    h1: /Cómo funciona la casa por dentro/i,
    ancla: (PANEL.municipales as Etiquetado[]).find(
      (m) => m.panel === 'gestion' && m.valor !== null,
    )!.etiqueta,
  },
]

/** Muy por delante de cualquier `frozenUntil` real: la ventana está abierta. */
const DENTRO_DE_LA_VENTANA = '2099-01-01'

async function congelar(page: Page) {
  await page.route('**/data/promises.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...PROMESAS, frozenUntil: DENTRO_DE_LA_VENTANA }),
    })
  })
}

/** Monta la ruta, salta si falta la bandera, y espera a que el panel CARGUE. */
async function montar(page: Page, ruta: string, h1: RegExp, ancla: string): Promise<void> {
  const errores = collectErrors(page)
  await page.goto(ruta, { waitUntil: 'domcontentloaded' })
  const montada = await page
    .getByRole('heading', { name: h1 })
    .waitFor({ state: 'visible', timeout: 8000 })
    .then(() => true)
    .catch(() => false)
  if (!montada && appErrors(errores).length > 0) {
    throw new Error(
      `${ruta} no montó Y la consola trae errores — está rota, no apagada:\n` +
        appErrors(errores).join('\n'),
    )
  }
  test.skip(!montada, `${ruta} no está montada — reconstruye con VITE_ENABLE_EFICIENCIA=true`)

  // El h1 es estático; el ancla no. Esperar sólo al h1 dejaba contar el texto
  // antes de que llegara el snapshot, y entonces «cero nombres» no significaba
  // nada. `.first()` porque la etiqueta se repite (tarjeta + mini-serie).
  await expect(page.getByText(ancla, { exact: false }).first()).toBeVisible({ timeout: 15000 })
}

/**
 * Cuántas veces aparece cada cosa en lo que un navegador pintó.
 *
 * `etiquetas` cuenta ENLACES de atribución —uno por cargo nombrado, apuntando a
 * su ficha en /cargos— y no el rótulo «Competencia delegada». El rótulo era el
 * proxy mientras la capa vivía sólo en tarjetas; el libro de servicios la pinta
 * como una columna con otra cabecera, y contar el rótulo daba cero con
 * veintidós nombres a la vista. El enlace es la afirmación de verdad: es lo que
 * lleva de una cifra a una persona, y es lo que la ventana LOREG apaga.
 */
async function cuenta(page: Page): Promise<{ etiquetas: number; nombres: number }> {
  const texto = await page.locator('body').innerText()
  const slugs = new Set((COMPETENCIAS.asignaciones as { oficial: string }[]).map((a) => a.oficial))
  const enlaces = await page
    .locator('a[href^="/cargos/"]')
    .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute('href') ?? ''))
  return {
    etiquetas: enlaces.filter((h) => slugs.has(h.replace('/cargos/', ''))).length,
    nombres: NOMBRES.filter((n) => texto.includes(n)).length,
  }
}

test.describe('Ventana LOREG · la capa de nombres', () => {
  test('el mapa firmado tiene nombres que congelar (si no, esto no mide nada)', () => {
    expect(NOMBRES.length).toBeGreaterThan(0)
    expect(COMPETENCIAS.asignaciones.length).toBeGreaterThan(0)
  })

  for (const { ruta, h1, ancla } of PAGINAS) {
    test(`${ruta} · SIN congelar pinta nombres`, async ({ page }) => {
      await montar(page, ruta, h1, ancla)
      const { etiquetas, nombres } = await cuenta(page)
      expect(etiquetas, `${ruta} no pinta ninguna «Competencia delegada»`).toBeGreaterThan(0)
      expect(nombres, `${ruta} no nombra a nadie de competencias.json`).toBeGreaterThan(0)
    })

    test(`${ruta} · congelada no pinta ninguno`, async ({ page }) => {
      await congelar(page)
      await montar(page, ruta, h1, ancla)
      const { etiquetas, nombres } = await cuenta(page)
      expect(etiquetas, `${ruta} sigue rotulando competencias dentro de la ventana`).toBe(0)
      expect(nombres, `${ruta} sigue nombrando a alguien dentro de la ventana`).toBe(0)
    })
  }

  /**
   * En /eficiencia, un nombre sólo puede ir en la columna «Responde» de
   * «Cuesta · Consigue · Responde», y nunca en el libro.
   *
   * Hasta octubre de 2026 esta prueba exigía que la página no nombrara a nadie
   * en absoluto. El mantenedor pidió nombres junto a los datos, y el diseño
   * (docs/superpowers/specs/2026-10-22-lectura-vecinal-eficiencia-design.md §3)
   * los admite en un único sitio: la columna «Responde», al final de cada fila
   * y con la salvedad que los desarma en la misma tarjeta (`CompetenciaDelegada`).
   * El libro sigue siendo una tabla de comparación, y un nombre en una fila
   * construye «mira lo que cuesta lo suyo» sin sitio para corregirlo: ahí sigue
   * prohibido. Si alguien devuelve una columna de titulares al libro, o saca un
   * nombre fuera de «Responde», esto se pone rojo antes de que se publique.
   */
  test('/eficiencia sólo nombra en «Responde», nunca en el libro', async ({ page }) => {
    await montar(
      page,
      '/eficiencia',
      /¿Cuánto cuesta y qué se obtiene\?/i,
      (PANEL.indicadores as Etiquetado[]).find((i) => i.valor !== null)!.etiqueta,
    )
    const fueraDeResponde = await page.evaluate((nombres) => {
      // El texto de la página SIN las columnas «Responde», ni las opiniones
      // firmadas, que son el otro sitio donde un nombre puede ir (y van con su
      // propio contacto previo y réplica).
      const copia = document.body.cloneNode(true) as HTMLElement
      for (const fila of copia.querySelectorAll('[data-ccr-servicio]')) {
        const cols = fila.querySelectorAll('.cp-ccr-columnas > section')
        cols[2]?.remove()
      }
      for (const o of copia.querySelectorAll('[data-opinion]')) o.remove()
      const texto = copia.textContent ?? ''
      return nombres.filter((n) => texto.includes(n))
    }, NOMBRES)
    expect(fueraDeResponde, 'un nombre de competencias.json fuera de «Responde»').toEqual([])
    const enLibro = await page.locator('#sec-servicios a[href^="/cargos/"]').count()
    expect(enLibro, 'el libro volvió a enlazar a fichas de cargo').toBe(0)
    // Mide algo: fuera de la ventana, «Responde» sí nombra.
    const enResponde = await page
      .locator('[data-ccr-servicio] .cp-ccr-columnas > section:nth-child(3)')
      .allInnerTexts()
    expect(NOMBRES.some((n) => enResponde.join(' ').includes(n))).toBe(true)
  })

  test('/eficiencia · congelada no nombra a nadie, tampoco en «Responde»', async ({ page }) => {
    await congelar(page)
    await montar(
      page,
      '/eficiencia',
      /¿Cuánto cuesta y qué se obtiene\?/i,
      (PANEL.indicadores as Etiquetado[]).find((i) => i.valor !== null)!.etiqueta,
    )
    const { etiquetas, nombres } = await cuenta(page)
    expect(etiquetas, '/eficiencia rotula competencias dentro de la ventana').toBe(0)
    expect(nombres, '/eficiencia nombra a alguien dentro de la ventana').toBe(0)
  })
})

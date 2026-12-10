import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'
import { fraseVeredictos, pressLabSummary } from '../../src/lib/press-lab'

test.describe('Laboratorio de prensa (/laboratorio/prensa)', () => {
  // La entradilla dice cuántas afirmaciones llegan a un veredicto con la frase que
  // sale del mismo recuento que las tasas, no con una cuantía escrita a mano: decía
  // «La mayoría vuelve sin nada…» encima de «0 de 64» (revisión lectora, 15-09-2026).
  test('la entradilla dice cuántas llegan a un veredicto con el recuento publicado', async ({
    page,
  }) => {
    const press = JSON.parse(readFileSync('public/data/press.json', 'utf8'))
    const verificadas = JSON.parse(readFileSync('public/data/press-claims-verified.json', 'utf8'))
    const filas = verificadas.items ?? verificadas.claims ?? verificadas
    // El reloj, fijado al corpus. Desde que los KPI cuentan sólo las afirmaciones de
    // la ventana de 30 días (src/lib/press-lab.js), con el reloj de la pared esta
    // prueba se pondría roja sola cuando las afirmaciones publicadas envejecieran,
    // sin que nada hubiera cambiado. La fecha del artículo más nuevo deja al menos
    // una dentro, y la página y el recuento leen la misma hora.
    const ahora = Math.max(
      ...filas.map((r) => Date.parse(r?.claim?.articleDate)).filter(Number.isFinite),
    )
    expect(Number.isFinite(ahora), 'alguna afirmación trae fecha').toBe(true)
    const resumen = pressLabSummary({ press: press.items ?? press, verified: filas }, ahora)
    // Mide algo: hay afirmaciones publicadas que contar.
    expect(resumen.totalClaims).toBeGreaterThan(0)
    await page.clock.setFixedTime(ahora)
    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText(fraseVeredictos(resumen))).toBeVisible({ timeout: 8000 })
  })

  test('renders header, KPI strip, and dashboard rail', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })

    await expect(
      page.getByText(/Observatorio de medios · Riba-roja de Túria/i).first(),
    ).toBeVisible({ timeout: 8000 })
    await expect(
      page.getByRole('heading', { name: 'Laboratorio de verificación de prensa' }),
    ).toBeVisible()

    await expect(page.getByText('Titulares monitorizados').first()).toBeVisible()
    await expect(page.getByText('Artículos auditados').first()).toBeVisible()
    await expect(page.getByText('Tasa de verificación').first()).toBeVisible()
    await expect(page.getByText('Tasa de discrepancia').first()).toBeVisible()
    await expect(page.getByText('Triangulación').first()).toBeVisible()
    // «editoriales» si alguno lo firmó una persona; «automáticos» si todos son del
    // curador automático (resumenHallazgos, src/lib/press-lab.js).
    await expect(page.getByText(/^Hallazgos (editoriales|automáticos)$/).first()).toBeVisible()

    await expect(page.getByLabel('Filtrar por medio')).toBeVisible()
    await expect(page.getByLabel('Filtrar por veredicto')).toBeVisible()

    await expect(page.getByText(/Medios monitorizados/i).first()).toBeVisible()
    await expect(page.getByText(/Lo que la prensa local no está siguiendo/i).first()).toBeVisible()

    expect(appErrors(errors)).toEqual([])
  })

  // Honesty invariant (data-independent), reanclado el 2026-08-29 de la tasa de
  // VERIFICACIÓN a la de DISCREPANCIA.
  //
  // Las dos no son simétricas, y colgar el aviso de la primera dejaba pasar
  // justo el estado que había: 63 claims, las 63 `sin-datos`. La verificación
  // valía «0 %» —cierto: 0 de 63 comprobadas, que es una cobertura— así que la
  // rama del else exigía que el aviso NO saliera, y la página publicaba «TASA
  // DE DISCREPANCIA 0 %» sin advertencia ninguna. Un 0 % de discrepancia sobre
  // un corpus que nadie ha examinado se lee «hemos mirado y no hay
  // discrepancias».
  //
  // El aviso cuelga ahora de lo que de verdad significa: si ni una sola
  // afirmación ha llegado a un veredicto, la discrepancia no vale 0, no existe,
  // y el aviso lo dice. Sigue sin depender del dato cargado.
  //
  // Desde el 10-12-2026 una tasa que no existe no pinta casilla: ni «—» ni 0
  // (tests/laboratorio-casillas-vacias.test.jsx). «No disponible» es ahora «la
  // casilla no está».
  test('shows the extraction-pending banner iff the discrepancy rate is unavailable', async ({
    page,
  }) => {
    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', { name: 'Laboratorio de verificación de prensa' }),
    ).toBeVisible({ timeout: 8000 })

    // La primera casilla siempre tiene cifra: cuando está, la fila ya pintó y la
    // ausencia de la de discrepancia es un dato, no un render a medias.
    await expect(page.getByText('Titulares monitorizados', { exact: true })).toBeVisible()
    const casilla = (etiqueta: string) => page.getByText(etiqueta, { exact: true })

    const discrepanciaPintada = (await casilla('Tasa de discrepancia').count()) > 0
    // Tres títulos para tres estados: sin afirmaciones, «Extracción pendiente»;
    // con afirmaciones contrastadas y ninguna resuelta, «Sin veredictos
    // todavía»; y si alguna volvió `parcial`, «Nada resuelto todavía», porque la
    // tarjeta pinta esa pastilla. Ver `avisoSinVeredicto` en src/lib/press-lab.js.
    const bannerVisible = await page
      .getByText(/Extracción pendiente|Sin veredictos todavía|Nada resuelto todavía/i)
      .first()
      .isVisible()

    if (!discrepanciaPintada) {
      expect(bannerVisible, 'sin veredictos resueltos el aviso tiene que salir').toBe(true)
    } else {
      expect(bannerVisible, 'con la discrepancia medida el aviso sobra').toBe(false)
    }

    // Y la asimetría, afirmada: la cobertura no se apaga con el hallazgo. Si
    // alguien vuelve a quitar las dos tasas a la vez, esto lo dice.
    if (bannerVisible) {
      // Sin afirmaciones no hay nada que verificar y tampoco esa casilla sale.
      const sinAfirmaciones = await page
        .getByText(/Extracción pendiente/i)
        .first()
        .isVisible()
      if (!sinAfirmaciones) {
        await expect(
          casilla('Tasa de verificación'),
          '«0 de 63 verificadas» es un hecho y se publica; sólo la discrepancia se calla',
        ).toBeVisible()
      }
    }
  })

  test('sidebar has a Laboratorio link that lands on /laboratorio', async ({ page }) => {
    await page.goto('/cargos', { waitUntil: 'domcontentloaded' })
    const link = page
      .locator('.cp-shell-sidebar')
      .getByRole('link', { name: /Laboratorio/i })
      .first()
    await expect(link).toBeVisible({ timeout: 8000 })
    await link.click()
    await expect(page).toHaveURL(/\/laboratorio$/)
  })

  test('methodology footer + right-of-reply CTA render', async ({ page }) => {
    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText(/Política editorial/i).first()).toBeVisible({ timeout: 8000 })
    await expect(page.getByRole('link', { name: /Leer metodología/i }).first()).toBeVisible()
  })

  test('publishes ClaimReview JSON-LD only for press findings that carry a refutation', async ({
    page,
    request,
  }) => {
    // Derived from the snapshot, not hard-coded: press-findings.json is empty
    // today, so a bare `length === 0` would be green whatever the component
    // did. `contradiction[]` is the gate on this surface too — a press
    // `verificado` verdict comes from the same deterministic matcher and is
    // not an adjudication (see ClaimReviewJsonLd.jsx).
    const snapshot = await request.get('/data/press-findings.json')
    expect(snapshot.ok(), 'press-findings.json must be served').toBeTruthy()
    const items: { contradiction?: unknown[] }[] = (await snapshot.json()).items
    const expected = items.filter((f) => (f.contradiction ?? []).length > 0).length

    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', { name: 'Laboratorio de verificación de prensa' }),
    ).toBeVisible({ timeout: 8000 })

    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents()
    expect(ldScripts.length).toBe(expected)
    for (const raw of ldScripts) {
      const payload = JSON.parse(raw)
      expect(payload['@context']).toBe('https://schema.org')
      expect(payload['@type']).toBe('ClaimReview')
      expect(payload.author?.name).toBe('CivicPulse')
      expect(payload.reviewRating?.ratingValue).toBe(1)
      expect(typeof payload.claimReviewed).toBe('string')
    }
  })
})

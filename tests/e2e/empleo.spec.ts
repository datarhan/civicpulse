import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'
import { CATALOGUE } from '../../src/i18n'
import { enBreveEmpleo, computeEmpleoStats } from '../../src/lib/empleo'
import { ocupacionLegible } from '../../src/lib/ocupacion'

// Lo que el snapshot permite comprobar: con ninguna oferta de Riba-roja se
// llega sin filtro, y con todas de Riba-roja quitar el filtro no cambia nada.
const OFERTAS = JSON.parse(readFileSync('public/data/empleo.json', 'utf8')).items as any[]
const LOCALES = OFERTAS.filter((o) => o.inRibaRoja).length
const MEZCLA = LOCALES > 0 && LOCALES < OFERTAS.length

// Una oferta real con ocupaciones, del snapshot servido.
const CON_OCUPACION = (
  JSON.parse(readFileSync('public/data/empleo.json', 'utf8')).items as {
    id: string
    detail?: { ocupaciones?: { nombre: string }[] }
  }[]
).find((o) => o.detail?.ocupaciones?.length)

test.describe('Empleo (/empleo)', () => {
  test('renders stats + charts and paginates the list', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/empleo', { waitUntil: 'domcontentloaded' })

    // i18n page title (empleo.title).
    await expect(page.getByText('Ofertas de empleo').first()).toBeVisible({ timeout: 8000 })

    // Stats block: KPI + a chart panel title.
    await expect(page.getByText('Puestos ofertados').first()).toBeVisible()
    await expect(page.getByText('Tipo de contrato').first()).toBeVisible()

    // Paginated list: at most a page of offers, and a working pager. Over the
    // whole bag, not just Riba-roja's, so the pager does not hang on how many
    // local offers the snapshot happens to hold.
    const offerRows = page.locator('a[href^="/empleo/"]')
    await expect(offerRows.first()).toBeVisible()
    await page.getByRole('checkbox', { name: 'Solo Riba-roja' }).uncheck()
    expect(await offerRows.count()).toBeLessThanOrEqual(12)
    await expect(page.getByText(/Página 1 \/ \d+/)).toBeVisible()
    await page.getByRole('button', { name: /Siguiente/ }).click()
    await expect(page.getByText(/Página 2 \/ \d+/)).toBeVisible()

    expect(appErrors(errors)).toEqual([])
  })

  test('opens the lazy municipality map on demand', async ({ page }) => {
    await page.goto('/empleo', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Ofertas de empleo').first()).toBeVisible({ timeout: 8000 })
    // The map (and Leaflet) is not mounted until the reader opts in.
    await expect(page.locator('.leaflet-container')).toHaveCount(0)
    await page.getByRole('button', { name: /Ver mapa de ofertas/ }).click()
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 8000 })
    // Each located municipality renders as a CircleMarker (an SVG path).
    await expect(page.locator('.leaflet-container path').first()).toBeVisible()
  })

  test('filters narrow the list and drill into a detail ficha', async ({ page }) => {
    test.skip(!MEZCLA, 'el snapshot no mezcla ofertas de Riba-roja y de fuera')
    await page.goto('/empleo', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Ofertas de empleo').first()).toBeVisible({ timeout: 8000 })

    const offerRows = page.locator('a[href^="/empleo/"]')
    await expect(offerRows.first()).toBeVisible()
    const recuento = page.getByText(/^\d+ ofertas?$/).first()

    // "Solo Riba-roja" arrives on, and arriving is not "a filter applied".
    const soloRiba = page.getByRole('checkbox', { name: 'Solo Riba-roja' })
    await expect(soloRiba).toBeChecked()
    await expect(page.getByRole('button', { name: /Limpiar filtros/ })).toHaveCount(0)
    await expect(recuento).toHaveText(new RegExp(`^${LOCALES} ofertas?$`))

    // Turning it off widens the list, lands in the URL, and offers to restore
    // the default.
    await soloRiba.uncheck()
    await expect(recuento).toHaveText(new RegExp(`^${OFERTAS.length} ofertas?$`))
    await expect(page).toHaveURL(/\/empleo\?todas=1$/)
    await expect(page.getByRole('button', { name: /Limpiar filtros/ })).toBeVisible()

    // Picking a municipio switches the toggle off rather than emptying the
    // list; clearing restores the arrival state, toggle on.
    await page.getByRole('button', { name: /Limpiar filtros/ }).click()
    await expect(soloRiba).toBeChecked()
    await expect(page).toHaveURL(/\/empleo$/)
    await page.getByLabel('Municipio').selectOption({ index: 1 })
    await expect(soloRiba).not.toBeChecked()
    await expect(offerRows.first()).toBeVisible()
    await page.getByRole('button', { name: /Limpiar filtros/ }).click()
    await expect(page.getByRole('button', { name: /Limpiar filtros/ })).toHaveCount(0)
    await expect(soloRiba).toBeChecked()

    // Text search shows the honest empty state, then is cleared.
    await page.getByRole('searchbox').fill('zzz-no-match-xyz')
    await expect(page.getByText(/No hay ofertas que coincidan/i)).toBeVisible()
    await page.getByRole('searchbox').fill('')

    // With the toggle off, a ficha and «Volver a ofertas» come back to the
    // whole list, not to a re-filtered one.
    await soloRiba.uncheck()
    await offerRows.first().click()
    await expect(page).toHaveURL(/\/empleo\/[^/?]+$/)
    await expect(page.getByText('Datos generales').first()).toBeVisible({ timeout: 8000 })
    await expect(page.getByRole('link', { name: /Inscribirse en el portal/i })).toBeVisible()
    await page.getByRole('link', { name: /Volver a ofertas/i }).click()
    await expect(page).toHaveURL(/\/empleo\?todas=1$/)
    await expect(soloRiba).not.toBeChecked()
    await expect(recuento).toHaveText(new RegExp(`^${OFERTAS.length} ofertas?$`))
  })

  test('?todas=1 arrives unfiltered, and «Limpiar filtros» goes back to Riba-roja', async ({
    page,
  }) => {
    test.skip(!MEZCLA, 'el snapshot no mezcla ofertas de Riba-roja y de fuera')
    await page.goto('/empleo?todas=1', { waitUntil: 'domcontentloaded' })
    const soloRiba = page.getByRole('checkbox', { name: 'Solo Riba-roja' })
    await expect(soloRiba).not.toBeChecked({ timeout: 8000 })
    await page.getByRole('button', { name: /Limpiar filtros/ }).click()
    await expect(soloRiba).toBeChecked()
    await expect(page).toHaveURL(/\/empleo$/)
  })

  test('the counter under the divider compares open with open', async ({ page }) => {
    test.skip(!MEZCLA, 'el snapshot no mezcla ofertas de Riba-roja y de fuera')
    await page.goto('/empleo', { waitUntil: 'domcontentloaded' })
    // Never «de N», the published total, under a sentence that counts open ones.
    await expect(page.getByText(/^(\d+ sin filtro|de \d+ mostradas)$/).first()).toBeVisible({
      timeout: 8000,
    })
    await expect(page.getByText(/^de \d+$/)).toHaveCount(0)
    // Y las que cierran pronto: la frase cuenta toda la bolsa, la casilla las
    // filtradas. Cuando difieren, la casilla cita la de la frase.
    const bolsa = enBreveEmpleo(OFERTAS)
    const locales = computeEmpleoStats(OFERTAS.filter((o) => o.inRibaRoja))
    test.skip(bolsa.cierranPronto === locales.closingSoon, 'hoy coinciden: no hay puente que ver')
    const casilla = page
      .locator('div')
      .filter({ hasText: /^Cierran ≤14 días/i })
      .first()
    await expect(casilla).toContainText(`${bolsa.cierranPronto} sin filtro`)
  })
  test("the landing's «all offers» link opens all of them", async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const enlace = page.getByRole('link', { name: CATALOGUE.es['landing.empleo.all'] })
    await expect(enlace).toHaveAttribute('href', '/empleo?todas=1', { timeout: 10_000 })
  })

  test("occupations read in sentence case, not in the source's capitals", async ({ page }) => {
    test.skip(!CON_OCUPACION, 'ninguna oferta del snapshot trae ocupaciones')
    const nombre = CON_OCUPACION!.detail!.ocupaciones![0].nombre
    await page.goto(`/empleo/${CON_OCUPACION!.id}`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Ocupaciones solicitadas').first()).toBeVisible({ timeout: 8000 })
    await expect(page.getByText(ocupacionLegible(nombre), { exact: true }).first()).toBeVisible()
    await expect(page.getByText(nombre, { exact: true })).toHaveCount(0)
  })
})

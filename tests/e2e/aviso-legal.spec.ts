import { test, expect } from '@playwright/test'

/**
 * /aviso-legal: el recuadro de arriba y las anclas de las que dependen otras
 * páginas y los enlaces compartidos (plan de las dos lecturas, 4a.9).
 *
 * Un ancla rota no da error: quien pulsa «réplica» en una ficha, o un enlace
 * compartido con ancla, aterriza en lo alto de un aviso de veinte pantallas sin
 * saber dónde mirar. Por eso la lista de anclas está escrita aquí y no sale de
 * la página: si alguien renombra una, la prueba tiene que fallar, no adaptarse.
 */
const ANCLAS_ENLAZADAS = [
  'rectificacion', // Hallazgos, Promesas, el laboratorio de prensa
  'opinion', // OpinionEditor y /metodologia
  'politica-quejas', // README y CODE_OF_CONDUCT
  // Las dos siguientes no las enlaza hoy nadie de fuera; se guardan por si un
  // enlace compartido las lleva (las URL con ancla circulan fuera del sitio).
  'fuentes',
  'subida-firmada',
  'identidad', // las dos últimas, del recuadro de arriba
  'olvido',
]

test.describe('/aviso-legal', () => {
  test('el recuadro va arriba, con sus tres líneas, y sus anclas existen', async ({ page }) => {
    await page.goto('/aviso-legal', { waitUntil: 'domcontentloaded' })
    const caja = page.locator('[data-aviso-en-breve]')
    await expect(caja).toBeVisible({ timeout: 8000 })

    // Va antes de la primera tarjeta del contrato.
    const antes = await page.evaluate(() => {
      const c = document.querySelector('[data-aviso-en-breve]')
      const id = document.getElementById('identidad')
      return Boolean(c && id && c.compareDocumentPosition(id) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(antes, 'el recuadro no va antes de «Identidad y responsabilidad»').toBe(true)

    await expect(caja.locator('p')).toHaveCount(3)
    await expect(caja).toContainText('¿Quieres corregir algo o responder?')
    await expect(caja).toContainText('¿Quieres que retiremos tus datos?')
    await expect(caja).toContainText('¿Quién responde de esta web?')

    const hrefs = await caja
      .locator('a[href^="#"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    expect(hrefs).toEqual(['#rectificacion', '#olvido', '#identidad'])

    // Mide algo: cada enlace del recuadro lleva a una sección visible.
    for (const href of hrefs) {
      await expect(page.locator(href!), `${href} no existe`).toBeVisible()
    }
  })

  test('las anclas que enlazan otras páginas y el bot siguen existiendo', async ({ page }) => {
    await page.goto('/aviso-legal', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-aviso-en-breve]')).toBeVisible({ timeout: 8000 })
    for (const id of ANCLAS_ENLAZADAS) {
      await expect(page.locator(`[id="${id}"]`), `#${id} desapareció`).toHaveCount(1)
    }
  })

  test('el enlace a #rectificacion aterriza en su sección', async ({ page }) => {
    await page.goto('/aviso-legal', { waitUntil: 'domcontentloaded' })
    await page.locator('[data-aviso-en-breve] a[href="#rectificacion"]').click()
    await expect(page).toHaveURL(/#rectificacion$/)
    await expect(page.locator('#rectificacion')).toBeInViewport()
  })

  test('en valencià, el recuadro cambia de idioma y el contrato no', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cp:lang', 'ca'))
    await page.goto('/aviso-legal', { waitUntil: 'domcontentloaded' })
    const caja = page.locator('[data-aviso-en-breve]')
    await expect(caja).toContainText('Vols corregir alguna cosa o respondre?', { timeout: 8000 })
    await expect(caja).toContainText('Vols que retirem les teues dades?')
    await expect(caja).toContainText("Qui respon d'aquest web?")
    // El cuerpo es el contrato y va en castellano: las citas no se traducen.
    await expect(page.getByText('Cómo pedir una corrección').first()).toBeVisible()
  })
})

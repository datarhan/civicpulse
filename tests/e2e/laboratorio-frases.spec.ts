import { test, expect, type Page } from '@playwright/test'
import { frases, palabras } from './_frases'

/**
 * Las frases del laboratorio caben en una lectura: ninguna pasa de 35 palabras.
 *
 * Es el mismo objetivo que `en-breve-frases.spec.ts`, aplicado a dos páginas
 * del laboratorio (plan de las dos lecturas, 4a.10):
 *
 * - `/laboratorio/coste-esperado`, la página entera. La auditoría del 25-10-2026
 *   contó 14 frases de más de 35 palabras; el 10-12-2026 quedaban dos, en el
 *   método, y se partieron sin cortarlas. El método es largo a propósito —sus
 *   reglas dependen de que se lea—, así que se parte, no se resume.
 * - `/laboratorio/prensa`, la entradilla de debajo del título, en los dos
 *   idiomas: es la que explica el Trust Project y Bellingcat. El resto de la
 *   página arrastra títulos literales de la sede y prosa que no entró en ese
 *   paso; medirla entera aquí pondría la prueba roja por lo que no tocó.
 *
 * Mide lo que se ve con la lectura «todo», la que trae la página por defecto.
 */
const MAXIMO = 35

async function largas(page: Page, selector: string) {
  const bloque = page.locator(selector).first()
  await expect(bloque).toBeVisible({ timeout: 10_000 })
  const todas = frases(await bloque.innerText())
  expect(todas.length, `${selector}: sin ninguna frase que medir`).toBeGreaterThan(0)
  return {
    todas,
    largas: todas.filter((f) => palabras(f) > MAXIMO).map((f) => `${palabras(f)}: ${f}`),
  }
}

test('/laboratorio/coste-esperado: ninguna frase pasa de 35 palabras', async ({ page }) => {
  await page.goto('/laboratorio/coste-esperado', { waitUntil: 'domcontentloaded' })
  // Las tarjetas y el método llegan con el snapshot: sin ellos se mediría la cabecera sola.
  await expect(page.getByRole('heading', { name: 'El método entero' })).toBeVisible({
    timeout: 10_000,
  })
  const r = await largas(page, 'main')
  // Mide algo: la página entera tiene decenas de frases, no la cabecera sola.
  expect(r.todas.length).toBeGreaterThan(30)
  expect(r.largas).toEqual([])
})

for (const idioma of ['es', 'ca'] as const) {
  test(`/laboratorio/prensa (${idioma}): la entradilla no tiene frases de más de 35 palabras`, async ({
    page,
  }) => {
    await page.addInitScript((l) => localStorage.setItem('cp:lang', l), idioma)
    await page.goto('/laboratorio/prensa', { waitUntil: 'domcontentloaded' })
    // Sin esto, una clave de idioma cambiada mediría el castellano dos veces y en verde.
    await expect(page.locator('html')).toHaveAttribute('lang', idioma)
    const r = await largas(page, 'main h1 + p')
    // La entradilla es la que nombra las dos fuentes del método.
    expect(r.todas.join(' ')).toContain('Trust Project')
    expect(r.todas.join(' ')).toContain('Bellingcat')
    expect(r.largas).toEqual([])
  })
}

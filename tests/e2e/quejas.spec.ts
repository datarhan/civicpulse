import { test, expect } from '@playwright/test'
import { quejasIsEmpty } from './_quejas'
import { readFileSync } from 'node:fs'
import { CATALOGUE } from '../../src/i18n'
import { MINIMO_QUEJAS_PARA_CIFRAS } from '../../src/lib/quejas-minimo'

const TOTAL_QUEJAS: number =
  JSON.parse(readFileSync('public/data/quejas.json', 'utf8'))?.stats?.total ?? 0

test.describe('Quejas feed + dashboard', () => {
  test('shows empty-state copy when no quejas have been captured', async ({ page }) => {
    await page.goto('/quejas', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Quejas ciudadanas').first()).toBeVisible()

    // The empty-state only renders when stats.total === 0. Once the bot captures
    // a real queja the committed snapshot is non-empty and this copy is
    // (correctly) gone — gate on the snapshot so coverage restores automatically
    // when it is empty again.
    test.skip(!quejasIsEmpty(), 'quejas.json snapshot is non-empty; empty-state cannot render')

    // With stats.total === 0 the EmptyState renders. Wait for it explicitly so
    // we don't race the fetch — body.innerText() snapshots were flaky here.
    await expect(
      page.getByText(/canal de quejas|aún no hay quejas|está abierto/i).first(),
    ).toBeVisible({ timeout: 8000 })
  })

  test('/quejas ↔ /quejas/dashboard are linked and navigate', async ({ page }) => {
    await page.goto('/quejas')
    // El enlace lleva el nombre de la página a la que va (decía «Dashboard analítico →»).
    await page.getByRole('link', { name: CATALOGUE.es['quejas.intro.panel'] }).click()
    await expect(page).toHaveURL(/\/quejas\/dashboard$/)
    await expect(page.getByText('Salud del canal de quejas').first()).toBeVisible()

    // La vuelta a la lectura llana (`dashboard.volver`).
    await page.getByRole('link', { name: /Cómo quejarse y qué plazos/i }).click()
    await expect(page).toHaveURL(/\/quejas$/)
  })

  test('the counters and rankings show only from the minimum; below it, one sentence', async ({
    page,
  }) => {
    test.skip(TOTAL_QUEJAS === 0, 'sin quejas la página pinta el estado vacío')
    await page.goto('/quejas', { waitUntil: 'domcontentloaded' })
    const es = CATALOGUE.es as Record<string, string>
    const frase = page.locator('[data-quejas-pocas]')
    if (TOTAL_QUEJAS < MINIMO_QUEJAS_PARA_CIFRAS) {
      await expect(frase).toBeVisible({ timeout: 8000 })
      await expect(frase).toHaveAttribute('data-quejas-pocas', String(TOTAL_QUEJAS))
      await expect(frase).toContainText(`a partir de ${MINIMO_QUEJAS_PARA_CIFRAS} quejas`)
      for (const clave of [
        'quejas.cifras.total',
        'quejas.categorias.titulo',
        'quejas.barrios.titulo',
      ])
        await expect(page.getByText(es[clave], { exact: true }), clave).toHaveCount(0)
    } else {
      await expect(page.getByText(es['quejas.cifras.total'], { exact: true }).first()).toBeVisible({
        timeout: 8000,
      })
      await expect(frase).toHaveCount(0)
    }
  })
})

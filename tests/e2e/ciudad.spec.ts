/**
 * /laboratorio/ciudad en un navegador de verdad. Las cifras se leen del fichero
 * publicado y se comparan con cada celda.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { euros } from '../../src/lib/formatters'
import { appErrors, collectErrors } from './_console'

const D = JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8'))
const RUTA = '/laboratorio/ciudad'
type Programa = { codigo: string; porCapitulo: Record<string, number | null> }

/** Lo gastado en un servicio, sumado aquí por otro camino que el de la página. */
function gastado(anio: number, grupos: string[]) {
  const e = D.ejercicios.find((x: { anio: number }) => x.anio === anio)
  const suyos = e.gastos.programas.filter((p: Programa) => grupos.includes(p.codigo))
  if (!suyos.length) return 'sin importe en ese ejercicio'
  const importes = suyos.flatMap((p: Programa) => Object.values(p.porCapitulo))
  return euros(importes.reduce((s: number, v: number | null) => s + (v ?? 0), 0))
}

test.describe('la página, sin 3D', () => {
  test('la tabla lleva cada servicio de cada año, igual que el fichero', async ({ page }) => {
    const errores = collectErrors(page)
    await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-fila="gobierno"]')).toBeAttached()
    const celdas = await page
      .locator('#cuentas td[data-anio]')
      .evaluateAll((tds) =>
        tds.map((td) => [
          (td.parentElement as HTMLElement).dataset.fila,
          (td as HTMLElement).dataset.anio,
          td.textContent,
        ]),
      )
    let comparadas = 0
    for (const s of D.servicios.lista)
      for (const e of D.ejercicios) {
        const c = celdas.find(([f, a]) => f === s.id && a === String(e.anio))
        expect(c?.[2], `${s.id} ${e.anio}`).toBe(gastado(e.anio, s.grupos))
        comparadas++
      }
    expect(comparadas).toBeGreaterThan(150)
    expect(appErrors(errores)).toEqual([])
  })

  for (const tema of ['claro', 'oscuro'])
    test(`axe no encuentra nada, en ${tema}`, async ({ page }) => {
      if (tema === 'oscuro')
        await page.addInitScript(() =>
          localStorage.setItem('cp:tweaks', JSON.stringify({ dark: true })),
        )
      await page.goto(`${RUTA}?anio=2018`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-servicio="cultura"]').click()
      await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' })
      const r = await new AxeBuilder({ page }).include('.cp-ciudad-pagina').analyze()
      expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([])
      const contraste = r.passes.find((p) => p.id === 'color-contrast')
      expect(contraste?.nodes.length ?? 0).toBeGreaterThan(100)
    })

  test('se maneja sólo con el teclado', async ({ page }) => {
    await page.goto(`${RUTA}?anio=2016`, { waitUntil: 'domcontentloaded' })
    const regla = page.getByRole('slider', { name: 'Año' })
    await expect(regla).toHaveAttribute('aria-valuetext', '2016')
    await regla.focus()
    await page.keyboard.press('ArrowRight')
    await expect(regla).toHaveAttribute('aria-valuetext', '2017')
    await expect(page).toHaveURL(/anio=2017/)

    const servicio = page.locator('[data-servicio="deporte"]')
    await servicio.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-detalle="deporte"]')).toContainText('342')

    const panel = page.getByRole('button', { name: 'Gasto por servicios' })
    await panel.focus()
    await page.keyboard.press('Space')
    await expect(page.locator('#ciudad-panel')).toHaveCount(0)

    await page.getByRole('button', { name: 'Reproducir los años' }).focus()
    await page.keyboard.press('Enter')
    await expect(regla).toHaveAttribute('aria-valuetext', '2018')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Reproducir los años' })).toBeVisible()
  })

  test('en el móvil el panel nace cerrado y el enlace lleva a la tabla', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('slider')).toBeVisible()
    await expect(page.locator('#ciudad-panel')).toHaveCount(0)
    await page.getByRole('link', { name: 'Ver las cuentas en tabla' }).click()
    await expect(page.getByRole('heading', { name: 'Las cuentas, año a año' })).toBeInViewport()
  })

  test('con la escena arriba del todo se ve que la página sigue', async ({ page }) => {
    for (const [width, height] of [
      [1280, 800],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height })
      await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('#cuentas')).toBeAttached()
      const asoma = await page.evaluate(() => {
        const escena = document.querySelector('.cp-ciudad')!.getBoundingClientRect()
        const barra = document.querySelector('.cp-shell-topbar')!.getBoundingClientRect()
        return innerHeight - barra.height - escena.height
      })
      expect(asoma, `${width} px`).toBeGreaterThanOrEqual(56)
    }
  })
})

/**
 * La ciudad en 3D. La CI no tiene tarjeta gráfica: por eso la página no la dibuja
 * sola, y aquí se pide con el botón. En serie, porque dibujar por software ocupa
 * el procesador entero.
 */
test.describe('la ciudad en 3D', () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ viewport: { width: 375, height: 812 } })
  const hueco = '[data-escena]'
  const lienzos = `${hueco} canvas`
  const dibujar = 'Dibujar la ciudad de todos modos'

  test('este navegador da un contexto por software', async ({ page }) => {
    await page.goto('/robots.txt')
    const hay = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
    expect(hay, 'sin WebGL2 estas pruebas no miran nada: avisa a quien mantiene el sitio').toBe(
      true,
    )
  })

  test('sin tarjeta gráfica no baja ni dibuja nada hasta que se lo piden', async ({ page }) => {
    const bajado: string[] = []
    page.on('request', (r) => bajado.push(r.url()))
    await page.goto(RUTA, { waitUntil: 'networkidle' })
    await expect(page.getByRole('button', { name: dibujar })).toBeVisible()
    await expect(page.locator(lienzos)).toHaveCount(0)
    expect(bajado.length).toBeGreaterThan(5)
    expect(bajado.filter((u) => /\.bin|\/indice-/.test(u))).toEqual([])
  })

  test('al pedirla se dibuja, con menos edificios en 2014, y al volver hay una sola', async ({
    page,
  }) => {
    test.slow()
    const errores = collectErrors(page)
    await page.goto(`${RUTA}?anio=2025`, { waitUntil: 'domcontentloaded' })
    const pide = async () => {
      await page.getByRole('button', { name: dibujar }).click()
      await expect(page.locator(hueco)).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
    }
    await pide()
    const cuantos = async () =>
      Number(await page.locator(hueco).getAttribute('data-edificios-dibujados'))
    const en2025 = await cuantos()
    expect(en2025).toBeGreaterThan(5000)

    // Sin el foco en la ciudad, las flechas mueven la página.
    await page.locator('h1').click()
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)

    await page.getByRole('slider').fill('2014')
    await expect.poll(cuantos).toBeLessThan(en2025)
    expect(await cuantos()).toBeGreaterThan(5000)

    // Quitar el relieve vuelve a montarla, y sigue habiendo un lienzo.
    await page.getByRole('button', { name: 'Luz, capas y vista' }).click()
    const relieve = page.getByRole('button', { name: 'Relieve' })
    await relieve.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator(hueco)).toHaveAttribute('data-fase', 'cargando')
    await expect(page.locator(hueco)).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
    await expect(page.locator(lienzos)).toHaveCount(1)
    // Los mandos no se desmontan: quien va con el teclado sigue donde estaba.
    await expect(relieve).toBeFocused()

    await page.evaluate(() => {
      history.pushState({}, '', '/laboratorio')
      dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page.locator(hueco)).toHaveCount(0)
    await page.goBack()
    await pide()
    await expect(page.locator(lienzos)).toHaveCount(1)
    expect(appErrors(errores)).toEqual([])
  })

  test('si un fichero falta, se dice y las cuentas siguen', async ({ page }) => {
    test.slow()
    await page.route('**/edificios.bin', (r) =>
      r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }),
    )
    await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: dibujar }).click()
    await expect(page.getByText('No se pudo dibujar la ciudad.')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator(lienzos)).toHaveCount(0)
    await expect(page.locator('[data-fila="gobierno"]')).toBeAttached()

    // Y si vuelve, se dibuja sin recargar la página.
    await page.unroute('**/edificios.bin')
    await page.getByRole('button', { name: 'Volver a dibujarla' }).click()
    await expect(page.locator(hueco)).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
  })
})

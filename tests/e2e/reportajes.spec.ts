import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'
import { REPORTAJE_SLUGS } from '../../src/reportajes'
import { NO_CUENTA, PALABRAS_POR_MINUTO } from '../../src/lib/tiempo-lectura'

// Las piezas publicadas, leídas de sus snapshots: una en borrador no pinta su
// columna, y saltársela sin decirlo sería medir menos de lo que dice el título.
const publicadas = REPORTAJE_SLUGS.filter(
  (slug) =>
    JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')).meta.estado ===
    'publicado',
)

test.describe('Reportajes index (/reportajes)', () => {
  test('lists both published reportajes and navigates to the newest', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/reportajes', { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { level: 1, name: /Reportajes/ })).toBeVisible({
      timeout: 8000,
    })
    // Both published piezas list, newest first (shared registry order).
    await expect(page.getByRole('heading', { name: /panel se enciende y se apaga/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /destino inteligente/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /calle a calle/ })).toBeVisible()

    // Card title links straight into the pieza.
    await page
      .getByRole('link', { name: /destino inteligente/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/reportajes\/inteligencia-turistica$/)
    await expect(page.getByRole('heading', { name: /destino inteligente/ })).toBeVisible({
      timeout: 8000,
    })

    expect(appErrors(errors)).toEqual([])
  })

  // La ficha entera es un enlace (un `::after` del titular la cubre). El término
  // del glosario en «Con N correcciones publicadas» tiene que quedar ENCIMA de
  // esa capa: si no, el clic abre la pieza en vez de la definición. Playwright
  // falla el clic si otro elemento recibe el puntero, así que esto lo mide.
  for (const ancho of [1280, 375]) {
    test(`«correcciones publicadas» abre su definición sin salir del índice (${ancho} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: 900 })
      await page.goto('/reportajes', { waitUntil: 'domcontentloaded' })
      const termino = page
        .getByRole('button', { name: /^correcci(ón publicada|ones publicadas)$/ })
        .first()
      await expect(termino).toBeVisible({ timeout: 8000 })
      await termino.click()
      await expect(termino).toHaveAttribute('aria-expanded', 'true')
      const panel = page.locator(`[id="${await termino.getAttribute('aria-controls')}"]`)
      await expect(panel).toContainText(
        'Una nota fechada que añadimos al final de una pieza ya publicada',
      )
      await expect(page).toHaveURL(/\/reportajes$/)
    })
  }
})

test.describe('Landing editorial feed', () => {
  test('teases every published reportaje, not just the first', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: /destino inteligente/ }).first()).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.getByRole('link', { name: /calle a calle/ }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: /Quince años/ }).first()).toBeVisible()
  })

  test('las correcciones se dicen en una frase neutra que abre el glosario', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const chip = page.locator('[data-correcciones]').first()
    await expect(chip).toBeVisible({ timeout: 10_000 })
    await expect(chip).toHaveText(/^Con \d+ correcci(ón publicada|ones publicadas)$/)
    await expect(chip).toHaveCSS('text-transform', 'none')
    const termino = chip.getByRole('button')
    await termino.click()
    await expect(termino).toHaveAttribute('aria-expanded', 'true')
    await expect(
      page.locator(`[id="${await termino.getAttribute('aria-controls')}"]`),
    ).toContainText('Una nota fechada que añadimos al final de una pieza ya publicada')
  })
})

// La columna de lectura: el texto de cuerpo va a la medida y las cajas a todo el
// ancho, pero TODO arranca en el mismo borde izquierdo. Con la medida centrada,
// el texto empezaba 90px a la derecha de tablas y tarjetas, y ninguna spec lo
// veía: todas afirman sobre texto y datos, no sobre dónde cae un borde.
test.describe('La columna de las piezas', () => {
  test('mira algo: hay piezas publicadas que medir', () => {
    expect(publicadas.length).toBeGreaterThan(0)
  })

  for (const slug of publicadas) {
    test(`${slug}: texto y cajas comparten el borde izquierdo`, async ({ page }) => {
      await page.goto(`/reportajes/${slug}`, { waitUntil: 'domcontentloaded' })
      await page.locator('.cp-pieza [data-seccion]').first().waitFor({ timeout: 8000 })
      const r = await page.evaluate(() => {
        const pieza = document.querySelector('.cp-pieza') as HTMLElement
        const cs = getComputedStyle(pieza)
        const caja = pieza.getBoundingClientRect()
        const L = caja.left + parseFloat(cs.paddingLeft)
        const columna = caja.right - parseFloat(cs.paddingRight) - L
        const medida = parseFloat(getComputedStyle(document.documentElement).fontSize) * 38
        const bloques = Array.from(pieza.children)
          // La banda de cierre (`.cp-registro`) se mide por dentro, como un
          // <article>: el borde que importa es el de su texto, no sólo el suyo.
          .flatMap((c) =>
            c.tagName === 'ARTICLE'
              ? Array.from(c.children)
              : c.classList.contains('cp-registro')
                ? [c, ...Array.from(c.children)]
                : [c],
          )
          .map((el) => el.getBoundingClientRect())
          .filter((b) => b.width > 0)
        const parrafos = Array.from(
          pieza.querySelectorAll(
            ':scope > p:not(.cp-ancho), :scope > article > p:not(.cp-ancho), :scope > .cp-registro > p:not(.cp-ancho)',
          ),
        ).map((p) => p.getBoundingClientRect().width)
        return {
          columna,
          medida,
          desvios: bloques.map((b) => Math.round(b.left - L)).filter((d) => Math.abs(d) > 1),
          estrechos: bloques.filter((b) => b.width <= medida + 1 && b.width < columna - 1).length,
          anchos: bloques.filter((b) => b.width >= columna - 1).length,
          parrafos: parrafos.length,
          parrafoMasAncho: Math.max(...parrafos),
        }
      })
      // Mira algo: la medida está activa —hay texto más estrecho que la columna—
      // y hay cajas a todo el ancho; sin las dos, «mismo borde» no distingue nada.
      expect(r.medida).toBeLessThan(r.columna)
      expect(r.estrechos).toBeGreaterThanOrEqual(5)
      expect(r.anchos).toBeGreaterThanOrEqual(1)
      expect(r.parrafos).toBeGreaterThan(0)
      expect(r.desvios, 'bloques que no arrancan en el borde de la columna').toEqual([])
      expect(r.parrafoMasAncho).toBeLessThanOrEqual(r.medida + 1)
    })
  }
})

// «Lo que hemos encontrado»: cada clave lleva a la sección que la prueba. Un
// número de sección que la pieza no pinta sería un enlace a ninguna parte, y
// eso sólo se ve con la pieza pintada: la numeración vive en su JSX.
test.describe('Las claves de las piezas', () => {
  for (const slug of publicadas) {
    test(`${slug}: cada clave enlaza a una sección que existe, y el salto llega`, async ({
      page,
    }) => {
      const { claves } = JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8'))
      await page.goto(`/reportajes/${slug}`, { waitUntil: 'domcontentloaded' })
      const caja = page.locator('[data-claves]')
      await expect(caja.getByRole('heading', { name: 'Lo que hemos encontrado' })).toBeVisible({
        timeout: 8000,
      })
      await expect(caja.locator('li')).toHaveCount(claves.length)
      for (const c of claves) {
        await expect(
          page.locator(`[data-seccion="${c.seccion}"]#seccion-${c.seccion}`),
        ).toHaveCount(1)
      }
      // El salto, con la última: la más lejos de la caja.
      const ultima = claves[claves.length - 1]
      await caja.locator(`a[href="#seccion-${ultima.seccion}"]`).first().click()
      await expect(page.locator(`#seccion-${ultima.seccion}`)).toBeInViewport()
    })
  }
})

// 4a.8 de las dos lecturas: el tiempo de lectura, contado del texto pintado; el
// aviso de correcciones fuera del rojo de los fallos; la primera clave en la
// ficha del índice, y los términos del glosario en el cuerpo de las piezas.
test.describe('Lectura de las piezas', () => {
  test('cada ficha del índice dice la primera clave de su pieza', async ({ page }) => {
    const conClaves = publicadas
      .map((slug) => JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')))
      .filter((p) => p.claves?.length)
    expect(conClaves.length).toBeGreaterThan(0)
    await page.goto('/reportajes', { waitUntil: 'domcontentloaded' })
    const fichas = page.locator('[data-clave-ficha]')
    await expect(fichas).toHaveCount(conClaves.length, { timeout: 8000 })
    for (const p of conClaves) {
      await expect(fichas.filter({ hasText: p.claves[0].texto })).toHaveCount(1)
    }
    await expect(fichas.first()).toContainText('Entre lo que hemos encontrado')
  })

  for (const slug of publicadas) {
    test(`${slug}: el tiempo de lectura sale de las palabras de la pieza`, async ({ page }) => {
      await page.goto(`/reportajes/${slug}`, { waitUntil: 'domcontentloaded' })
      const lectura = page.locator('[data-tiempo-lectura]')
      await expect(lectura).toHaveText(/\d+ min de lectura$/, { timeout: 8000 })
      const r = await page.evaluate((noCuenta) => {
        const el = document.querySelector('[data-tiempo-lectura]') as HTMLElement
        // Una cuenta hecha aquí por otro camino: espacios, no la expresión de
        // `contarPalabras`. Lo que se aparta es la lista exportada, no una copia.
        const copia = document.querySelector('.cp-pieza')!.cloneNode(true) as HTMLElement
        copia.querySelectorAll(noCuenta.join(',')).forEach((n) => n.remove())
        const textos: string[] = []
        const paseo = document.createTreeWalker(copia, NodeFilter.SHOW_TEXT)
        for (let n = paseo.nextNode(); n; n = paseo.nextNode()) textos.push(n.nodeValue ?? '')
        const aqui = textos
          .join(' ')
          .split(/\s+/)
          .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
        return {
          palabras: Number(el.dataset.palabras),
          minutos: Number(el.textContent!.match(/(\d+) min/)![1]),
          aqui,
        }
      }, NO_CUENTA)
      expect(r.palabras).toBeGreaterThan(1000)
      expect(r.minutos).toBe(Math.max(1, Math.round(r.palabras / PALABRAS_POR_MINUTO)))
      expect(Math.abs(r.palabras - r.aqui) / r.aqui).toBeLessThan(0.1)
    })
  }

  test('el aviso de correcciones de arriba no lleva el rojo de los fallos', async ({ page }) => {
    const slug = publicadas.find(
      (s) =>
        JSON.parse(readFileSync(`public/data/reportajes/${s}.json`, 'utf8')).meta.correcciones
          ?.length,
    )
    expect(slug, 'ninguna pieza publicada tiene correcciones que mirar').toBeTruthy()
    await page.goto(`/reportajes/${slug}`, { waitUntil: 'domcontentloaded' })
    const aviso = page.locator('p:has(> a[href="#correcciones"])').first()
    await expect(aviso).toBeVisible({ timeout: 8000 })
    const c = await aviso.evaluate((el) => {
      const prueba = document.createElement('span')
      document.body.appendChild(prueba)
      const color = (v: string, prop: 'color' | 'backgroundColor') => {
        prueba.style[prop] = v
        return getComputedStyle(prueba)[prop]
      }
      const cs = getComputedStyle(el)
      const r = {
        fondo: cs.backgroundColor,
        filete: cs.borderLeftColor,
        rojoFondo: color('var(--crit-soft)', 'backgroundColor'),
        rojo: color('var(--crit)', 'color'),
        neutro: color('var(--soft)', 'backgroundColor'),
      }
      prueba.remove()
      return r
    })
    expect(c.fondo).toBe(c.neutro)
    expect(c.fondo).not.toBe(c.rojoFondo)
    expect(c.filete).not.toBe(c.rojo)
  })

  for (const ancho of [1280, 375]) {
    test(`un término del cuerpo abre su definición dentro de la columna (${ancho} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: 900 })
      await page.goto('/reportajes/basuras', { waitUntil: 'domcontentloaded' })
      const termino = page.locator('.cp-pieza article [data-termino="lote"]')
      await expect(termino).toHaveText('lote', { timeout: 8000 })
      await termino.click()
      await expect(termino).toHaveAttribute('aria-expanded', 'true')
      const panel = page.locator(`[id="${await termino.getAttribute('aria-controls')}"]`)
      await expect(panel).toContainText('Cada parte de un contrato que se adjudica por separado')
      const r = await panel.evaluate((el) => {
        const p = el.closest('p')!.getBoundingClientRect()
        const d = el.getBoundingClientRect()
        return { pIzq: p.left, pDer: p.right, dIzq: d.left, dDer: d.right, ancho: d.width }
      })
      // Mira algo: el panel tiene ancho, y cae dentro de su párrafo.
      expect(r.ancho).toBeGreaterThan(100)
      expect(Math.abs(r.dIzq - r.pIzq)).toBeLessThanOrEqual(1)
      expect(r.dDer).toBeLessThanOrEqual(r.pDer + 1)
      await panel.getByRole('button').click()
      await expect(termino).toHaveAttribute('aria-expanded', 'false')
    })
  }
})

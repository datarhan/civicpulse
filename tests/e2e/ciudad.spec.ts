/**
 * /laboratorio/ciudad en un navegador de verdad. Las cifras se leen del fichero
 * publicado y se comparan con cada celda.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { estado, hhmm, type DiaSemana } from '../../src/ciudad/dia'
import { estadoDeVeda } from '../../src/lib/ciudad-ia-visible'
import { euros, eurosBreves } from '../../src/lib/formatters'
import { resume } from '../../src/scraper/reparto-publica'
import { extra, publicas } from '../fixtures/ciudad-ia-falsa'
import { appErrors, collectErrors } from './_console'

const ENCENDIDA = process.env.VITE_ENABLE_CIUDAD_IA === 'true'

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
    await expect(page.locator(hueco)).toHaveCount(0, { timeout: 30_000 })
    await page.goBack()
    await pide()
    await expect(page.locator(lienzos)).toHaveCount(1)
    expect(appErrors(errores)).toEqual([])
  })

  test('en el teléfono se puede pulsar cada mando, y cada sugerencia', async ({ page }) => {
    // En un runner lento de la CI se acababa el tiempo ya en los últimos mandos.
    test.setTimeout(240_000)
    await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Dibujar la ciudad de todos modos' }).click()
    const caja = page.locator('[data-escena]')
    await expect(caja).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
    /** Los botones cuyo centro queda debajo de otra cosa, y cuántos se han mirado. */
    const tapados = (donde: string) =>
      page.locator(`${donde} button`).evaluateAll((L) => {
        L[0]?.closest('.cp-ciudad__marco')!.scrollIntoView({ block: 'end' })
        const vistos = L.filter((b) => b.getClientRects().length)
        return {
          mirados: vistos.length,
          tapados: vistos
            .filter((b) => {
              const r = b.getBoundingClientRect()
              const x = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
              return !b.contains(x)
            })
            .map((b) => b.getAttribute('aria-label') ?? b.textContent),
        }
      })
    const sugiere = await tapados('[data-arranque]')
    expect(sugiere.mirados).toBeGreaterThanOrEqual(3)
    expect(sugiere.tapados).toEqual([])
    // Un dedo que pasa de largo desplaza la página y dice cómo mover la ciudad; un toque la toma.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const lienzo = caja.locator('canvas')
    const pasa = async (sube: number) => {
      const r = (await caja.boundingBox())!
      const [x, y] = [r.x + r.width * 0.8, r.y + r.height * 0.6]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let i = 1; sube && i <= 8; i++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: y - (sube * i) / 8 }],
        })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const baja = () => page.evaluate(() => window.scrollY)
    await page.evaluate(() => window.scrollTo(0, 0))
    // El aviso dura menos de tres segundos y por software todo va lento: se espera desde antes.
    const aviso = page.locator('[data-roce]').waitFor({ timeout: 20_000 })
    await pasa(120)
    await aviso
    await expect.poll(baja).toBeGreaterThan(40)
    await expect(lienzo).toHaveCSS('touch-action', 'pan-y')
    await pasa(0)
    await expect(lienzo).toHaveCSS('touch-action', 'none')
    const antes = await baja()
    await pasa(80)
    expect(await baja()).toBe(antes)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false })
    if (await page.locator('[data-tarjeta]').count())
      await page.locator('[data-tarjeta] button').first().click()
    const mandos = page.getByRole('button', { name: 'Luz, capas y vista' })
    await mandos.click()
    // Con el agua puesta sale su leyenda, que estaba en el mismo sitio.
    await page.getByRole('button', { name: 'Zona inundada en octubre de 2024' }).click()
    await expect(page.locator('[data-inundacion]')).toBeVisible()
    const abiertos = await tapados('.cp-ciudad__mandos')
    expect(abiertos.mirados).toBeGreaterThanOrEqual(10)
    expect(abiertos.tapados).toEqual([])
    await page.getByRole('button', { name: 'Zona inundada en octubre de 2024' }).click()
    await mandos.click()
    // Con una tarjeta abierta, abrir los mandos la cierra.
    for (const y of [0.45, 0.5, 0.55, 0.6]) {
      if (await page.locator('[data-tarjeta]').count()) break
      const r = (await caja.boundingBox())!
      await page.mouse.click(r.x + r.width * 0.5, r.y + r.height * y)
      await page.waitForTimeout(400)
    }
    await expect(page.locator('[data-tarjeta]')).toBeVisible()
    await mandos.click()
    await expect(page.locator('[data-tarjeta]')).toHaveCount(0)
    expect((await tapados('.cp-ciudad__mandos')).tapados).toEqual([])
  })

  test('sin los monumentos hay ciudad, con los edificios del Catastro en su sitio', async ({
    page,
  }) => {
    test.slow()
    const dibujada = async () => {
      await page.goto(`${RUTA}?anio=2025`, { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: dibujar }).click()
      const caja = page.locator(hueco)
      await expect(caja).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
      return {
        monumentos: await caja.getAttribute('data-monumentos'),
        edificios: Number(await caja.getAttribute('data-edificios-dibujados')),
      }
    }
    const con = await dibujada()
    expect(con.monumentos).toBe('8')
    // En producción, un fichero que falta responde 200 con la página.
    await page.route('**/hitos.bin', (r) =>
      r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }),
    )
    const sin = await dibujada()
    expect(sin.monumentos).toBe('0')
    expect(sin.edificios).toBeGreaterThan(con.edificios)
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

/**
 * La ciudad con IA. El reparto es el inventado de las pruebas: aquí se mira que la página
 * escriba lo que trae el fichero. Con el interruptor quitado se mira que no haya nada.
 */
test.describe('la ciudad con IA', () => {
  const IA = JSON.parse(JSON.stringify(resume(publicas, extra)))
  const pon = async (page: Page, { cuerpo = JSON.stringify(IA), veda = null as string | null }) => {
    await page.route('**/data/ciudad-ia.json', (r) =>
      r.fulfill({
        contentType: cuerpo.startsWith('<') ? 'text/html' : 'application/json',
        body: cuerpo,
      }),
    )
    if (veda)
      await page.route('**/data/promises.json', (r) =>
        r.fulfill({ json: { frozenUntil: veda, promises: [] } }),
      )
  }
  const URL_IA = `${RUTA}?anio=2019&ciudad=ia`
  type Celda = { real: number; central: number }

  test('sin el interruptor no hay botón ni rastro', async ({ page }) => {
    test.skip(ENCENDIDA, 'el interruptor está puesto')
    await pon(page, {})
    await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-fila="gobierno"]')).toBeAttached()
    await expect(page.getByRole('button', { name: 'Ciudad con IA' })).toHaveCount(0)
    await expect(page.locator('#reparto-ia')).toHaveCount(0)
  })

  test.describe('encendida', () => {
    test.skip(!ENCENDIDA, 'VITE_ENABLE_CIUDAD_IA no está puesto')

    // Las demás ponen un fichero de prueba. Si la bandera no llegara a la build, el sitio
    // saldría sin los de verdad y sólo lo vería ésta.
    test('con lo que sirve la build se ve entera, o dice que hay veda', async ({ page }) => {
      const veda = estadoDeVeda(JSON.parse(readFileSync('public/data/promises.json', 'utf8')))
      await page.goto(RUTA, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-ciudad="ia"]').click()
      const dicho = page.locator('[data-ciudad-ia]')
      await expect(dicho).toHaveAttribute('data-ciudad-ia', veda === 'no' ? 'lista' : 'veda')
      await expect(page.locator('#reparto-ia')).toHaveCount(veda === 'no' ? 1 : 0)
      const pasadas = await page.request.get('/data/ciudad-ia-pasadas.json')
      expect((await pasadas.text()).startsWith('{')).toBe(veda === 'no')
    })

    test('cada celda del año es la del fichero', async ({ page }) => {
      const errores = collectErrors(page)
      await pon(page, {})
      await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
      const filas = page.locator('[data-tabla="anio"] tbody tr')
      await expect(filas).toHaveCount(15)
      const hay = await filas.evaluateAll((trs) =>
        trs.map((tr) => [
          (tr as HTMLElement).dataset.fila,
          ...[...tr.querySelectorAll('td')].map((td) => td.textContent),
        ]),
      )
      const { servicios } = IA.modelos[0].ejercicios.find((e: { anio: number }) => e.anio === 2019)
      let comparadas = 0
      for (const [id, real, central, , inercia, bajo, alto] of hay) {
        const c = servicios[id!]
        expect([real, central, inercia, bajo, alto], id).toEqual(
          [c.real, c.central, c.inercia, c.bajo, c.alto].map((v) => euros(v / 100)),
        )
        comparadas++
      }
      expect(comparadas).toBe(15)
      expect(appErrors(errores)).toEqual([])
    })

    for (const [que, o, dice] of [
      ['en veda', { veda: '2999-01-01' }, /se retira durante el periodo electoral/],
      ['si el sitio contesta su HTML', { cuerpo: '<!doctype html>' }, /No se ha podido cargar/],
    ] as const)
      test(`${que} no enseña ninguna cifra`, async ({ page }) => {
        await pon(page, o)
        await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
        await expect(page.getByText(dice)).toBeVisible()
        await expect(page.locator('#reparto-ia')).toHaveCount(0)
        await expect(page.getByRole('heading', { name: 'En qué se gastó en 2019' })).toBeVisible()
      })

    for (const tema of ['claro', 'oscuro'])
      test(`axe no encuentra nada, en ${tema}`, async ({ page }) => {
        if (tema === 'oscuro')
          await page.addInitScript(() =>
            localStorage.setItem('cp:tweaks', JSON.stringify({ dark: true })),
          )
        await pon(page, {})
        await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
        await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' })
        await expect(page.locator('#ciudad-panel [data-lista]').first()).toBeVisible()
        // Primero la lista y luego la ficha, que ocupa su sitio.
        for (const abre of [null, '[data-servicio="cultura"]']) {
          if (abre) await page.locator(abre).click()
          await expect(page.locator('[data-detalle]')).toHaveCount(abre ? 1 : 0)
          const r = await new AxeBuilder({ page }).include('.cp-ciudad-pagina').analyze()
          expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([])
          const contraste = r.passes.find((p) => p.id === 'color-contrast')
          expect(contraste?.nodes.length ?? 0).toBeGreaterThan(200)
        }
      })

    test('con el teclado: de la lista a la ficha y otra vez a la fila; y el periodo', async ({
      page,
    }) => {
      await pon(page, {})
      await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
      const fila = page.locator('[data-lista] [data-servicio="gobierno"]')
      await fila.focus()
      await page.keyboard.press('Enter')
      const ficha = page.locator('[data-detalle="gobierno"]')
      await expect(ficha.getByRole('heading', { level: 2 })).toBeFocused()
      const c = IA.modelos[0].ejercicios.find((e: { anio: number }) => e.anio === 2019).servicios
        .gobierno
      await expect(ficha).toContainText(euros(c.real / 100))
      await expect(ficha).toContainText(euros(c.central / 100))
      await page.getByRole('button', { name: 'Todos los servicios' }).focus()
      await page.keyboard.press('Enter')
      await expect(fila).toBeFocused()

      const frase = page.locator('#ciudad-panel [data-frase]')
      await expect(frase).toContainText('En 2019')
      await page.getByRole('button', { name: '2015–2025' }).focus()
      await page.keyboard.press('Enter')
      const difieren = IA.modelos[0].ejercicios
        .flatMap((e: { servicios: object }) => Object.values(e.servicios))
        .reduce((n: number, x: Celda) => n + Math.max(0, x.central - x.real), 0)
      await expect(frase).toContainText('de 2015 a 2025')
      await expect(frase).toContainText(eurosBreves(difieren / 100))
    })

    for (const ancho of [320, 375])
      test(`a ${ancho} px nada tapa el botón de dibujarla`, async ({ page }) => {
        await pon(page, {})
        await page.setViewportSize({ width: ancho, height: 700 })
        await page.goto(URL_IA, { waitUntil: 'domcontentloaded' })
        await expect(page.locator('[data-ciudad-ia="lista"]')).toBeVisible()
        const boton = page.getByRole('button', { name: 'Dibujar la ciudad de todos modos' })
        await expect(boton).toBeVisible()
        // La letra de cada sistema ocupa lo suyo: se mira el botón entero, no sólo su centro.
        const tapado = await boton.evaluate((b) => {
          b.scrollIntoView({ block: 'center' })
          const { left, top, width, height } = b.getBoundingClientRect()
          return [0.05, 0.5, 0.95]
            .map((k) => document.elementFromPoint(left + width / 2, top + height * k))
            .filter((x) => !b.contains(x))
            .map((x) => x?.className)
        })
        expect(tapado).toEqual([])
      })

    test('a 375 px no se sale nada, y con el teclado se cambia de ciudad', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await pon(page, {})
      await page.goto(`${RUTA}?anio=2019`, { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Ciudad con IA' }).focus()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/anio=2019&ciudad=ia/)
      await expect(page.locator('[data-tabla="pruebas"]')).toBeAttached()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
      await page.getByRole('link', { name: 'Ver los dos repartos en tabla' }).click()
      await expect(
        page.getByRole('heading', { name: 'Qué hizo el modelo con el mismo dinero' }),
      ).toBeInViewport()
    })

    for (const [cual, url, primero] of [
      ['real', RUTA, '2014'],
      ['con IA', `${RUTA}?ciudad=ia`, '2015'],
    ])
      test(`ciudad ${cual}: dar a andar en el último año vuelve al ${primero} y sigue`, async ({
        page,
      }) => {
        await pon(page, {})
        await page.goto(url, { waitUntil: 'domcontentloaded' })
        if (cual !== 'real')
          await expect(page.locator('#ciudad-panel [data-lista]').first()).toBeVisible()
        const anio = page.getByRole('slider')
        const ultimo = await anio.inputValue()
        await page.getByRole('button', { name: /Reproducir|Recorrer/ }).click()
        await expect(anio).toHaveValue(primero)
        await expect(anio).toHaveValue(String(Number(primero) + 1))
        expect(Number(ultimo)).toBeGreaterThan(Number(primero) + 1)
      })

    /**
     * Las torres, leídas de lo que se ha mandado dibujar y no de los importes. Dibujar por
     * software ocupa el procesador entero: en serie.
     */
    test.describe('las torres', () => {
      test.describe.configure({ mode: 'serial' })
      test.use({ contextOptions: { reducedMotion: 'reduce' } })
      const lento = { timeout: 45_000 } // por software, en la CI, cada imagen puede tardar un segundo largo
      const hueco = '[data-escena]'
      const [AYTO, MODELO] = ['#ff8f2b', '#12b4e6']
      type Torre = { id: string; real: Lado; central: Lado }
      type Lado = { alto: number; color: string | null }
      /**
       * Pide la ciudad sin el tráfico, que aquí no se comprueba: con él se dibuja sin parar, y por
       * software, en la CI un clic no llegaba en quince segundos. La página
       * empieza sin tráfico para quien pide menos movimiento; se le devuelve antes de dibujar,
       * para que la cámara vuele.
       */
      const pideDibujo = async (page: Page, url: string) => {
        test.setTimeout(240_000) // sólo levantar la ciudad son veinte segundos, y hay quien lo hace tres veces
        page.setDefaultTimeout(lento.timeout)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(url, { waitUntil: 'domcontentloaded' })
        const boton = page.getByRole('button', {
          name: /^(Dibujar la ciudad de todos modos|Dibuixar la ciutat de tota manera)$/,
        })
        await expect(boton).toBeVisible()
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await boton.click()
        await expect(page.locator(hueco)).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
        await expect(
          page.getByRole('button', {
            name: /^(Tráfico y gente|Trànsit i gent)/,
            includeHidden: true,
          }),
        ).toHaveAttribute('aria-pressed', 'false')
      }
      const dibuja = async (page: Page, anio: number) => {
        await pideDibujo(page, `${RUTA}?anio=${anio}&ciudad=ia`)
      }
      const torres = async (page: Page): Promise<Torre[]> =>
        JSON.parse((await page.locator(hueco).getAttribute('data-torres')) ?? '[]')
      /** Un bloque son 100.000 € y mide seis metros. */
      const metros = (centimos: number) => (centimos / 100 / 100_000) * 6
      /** Los servicios cuya pareja no mide lo que dice el fichero, a un centímetro. */
      const mal = (v: Torre[], ia: typeof IA, anio: number) => {
        const { servicios } = ia.modelos[0].ejercicios.find(
          (e: { anio: number }) => e.anio === anio,
        ) as { servicios: Record<string, Celda> }
        return Object.entries(servicios)
          .filter(([id, c]) => {
            const x = v.find((q) => q.id === id)
            return !(
              x &&
              Math.abs(x.real.alto - metros(c.real)) < 0.01 &&
              Math.abs(x.central.alto - metros(c.central)) < 0.01
            )
          })
          .map(([id]) => id)
          .concat(v.filter((x) => !servicios[x.id]).map((x) => x.id))
      }

      test('miden lo que dice el fichero, en cada año y con su color; en 2014 no hay', async ({
        page,
      }) => {
        const errores = collectErrors(page)
        await pon(page, {})
        await dibuja(page, 2015)
        for (const anio of [2015, 2019, 2025]) {
          await page.getByRole('slider').fill(String(anio))
          await expect.poll(async () => mal(await torres(page), IA, anio), lento).toEqual([])
          for (const x of await torres(page))
            // Un importe de cero no tiene bloques, y sin bloques no hay color.
            expect([x.real.color, x.central.color], x.id).toEqual([
              x.real.alto ? AYTO : null,
              x.central.alto ? MODELO : null,
            ])
        }
        await page.getByRole('slider').fill('2014')
        await expect(page.locator(hueco)).not.toHaveAttribute('data-torres', /./, lento)
        await page.getByRole('slider').fill('2025')
        await expect(page.locator(hueco)).toHaveAttribute('data-torres', /./, lento)
        await page.getByRole('button', { name: 'Ciudad real' }).click()
        await expect(page.locator(hueco)).not.toHaveAttribute('data-torres', /./, lento)
        expect(appErrors(errores)).toEqual([])
      })

      test('la cámara vuela a las torres una vez, no la mueve el año y al salir vuelve', async ({
        page,
      }) => {
        await pon(page, {})
        await pideDibujo(page, `${RUTA}?anio=2025`)
        const e = page.locator(hueco)
        await expect(e).toHaveAttribute('data-vista', /\d/, { timeout: 60_000 })
        const vista = async () =>
          ((await e.getAttribute('data-vista')) ?? '').split(' ').map(Number)
        /** A cuántos metros queda de otra, en el eje que más se aparta. */
        const aparta = async (de: number[]) =>
          Math.max(...(await vista()).map((v, k) => Math.abs(v - de[k])))
        const relieve = async () => {
          await page.getByRole('button', { name: 'Relieve' }).click()
          await expect(e).not.toHaveAttribute('data-vista', /./, lento)
          await expect(e).toHaveAttribute('data-vista', /\d/, { timeout: 60_000 })
        }
        // Volver a montar la ciudad antes de entrar no quita el vuelo…
        await relieve()
        const mia = await vista()
        await page.getByRole('button', { name: 'Ciudad con IA' }).click()
        await expect(e).toHaveAttribute('data-torres', /./, lento)
        await expect.poll(() => aparta(mia), lento).toBeGreaterThan(500)
        let lejos = await vista()
        // …ni pasar por 2014, que no tiene torres…
        for (const anio of ['2014', '2015']) {
          await page.getByRole('slider').fill(anio)
          if (anio === '2014') await expect(e).not.toHaveAttribute('data-torres', /./, lento)
          else await expect(e).toHaveAttribute('data-torres', /./, lento)
          expect(await aparta(lejos), anio).toBeLessThan(5)
        }
        // …ni siquiera con una torre elegida, que en 2014 se suelta.
        await page.locator('#ciudad-panel [data-lista] button').first().click()
        await expect.poll(() => aparta(lejos), lento).toBeGreaterThan(500)
        await page.getByRole('slider').fill('2014')
        await expect(e).not.toHaveAttribute('data-torres', /./, lento)
        await page.getByRole('slider').fill('2015')
        // Se vuelve a encuadrar, con la página ya asentada: unos metros, no la torre de antes.
        await expect.poll(() => aparta(lejos), lento).toBeLessThan(100)
        lejos = await vista()
        // …y volver a montarla dentro no hace olvidar de dónde se venía.
        await relieve()
        await expect(e).toHaveAttribute('data-torres', /./, lento)
        expect(await aparta(lejos)).toBeLessThan(5)
        await page.getByRole('button', { name: 'Ciudad real' }).click()
        await expect.poll(() => aparta(mia), lento).toBeLessThan(5)
      })

      test('con otro fichero miden otra cosa', async ({ page }) => {
        const otro = structuredClone(IA)
        const { servicios } = otro.modelos[0].ejercicios.find(
          (e: { anio: number }) => e.anio === 2019,
        )
        ;[servicios.gobierno, servicios.salud] = [servicios.salud, servicios.gobierno]
        await pon(page, { cuerpo: JSON.stringify(otro) })
        await dibuja(page, 2019)
        await expect.poll(async () => mal(await torres(page), otro, 2019), lento).toEqual([])
        expect(mal(await torres(page), IA, 2019).sort()).toEqual(['gobierno', 'salud'])
      })

      for (const [width, height, n] of [
        [1440, 900, 4],
        [375, 812, 3],
      ])
        test(`a ${width} px se nombran las ${n} mayores, sobre su torre o en la lista`, async ({
          page,
        }) => {
          await page.setViewportSize({ width, height })
          await pon(page, {})
          await dibuja(page, 2025)
          const mayores = Object.entries(
            IA.modelos[0].ejercicios.find((e: { anio: number }) => e.anio === 2025)
              .servicios as Record<string, Celda>,
          )
            .sort(([, a], [, b]) => Math.abs(b.central - b.real) - Math.abs(a.central - a.real))
            .slice(0, n)
            .map(([id]) => id)
          // Los dos de una vez: leídos por separado, uno puede ser de antes de colocarlos.
          const dichos = () =>
            page
              .locator(hueco)
              .evaluate((e: HTMLElement) =>
                `${e.dataset.rotulos ?? ''} ${e.dataset.fuera ?? ''}`.trim().split(/ +/).sort(),
              )
          await expect.poll(dichos, lento).toEqual([...mayores].sort())
          // Alguno va sobre su torre; y lo que dice que se ve, se ve.
          await expect(page.locator(hueco)).toHaveAttribute('data-rotulos', /\w/, lento)
          for (const id of (await page.locator(hueco).getAttribute('data-fuera'))!.split(' '))
            if (id) await expect(page.locator(`.cp-ciudad__fuera [data-par="${id}"]`)).toBeVisible()
          for (const id of (await page.locator(hueco).getAttribute('data-rotulos'))!.split(' '))
            if (id)
              await expect(page.locator(`.cp-ciudad__pares > [data-par="${id}"]`)).toBeVisible()
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        })

      test('los tres pasos dejan sola la torre, y al volver están todas', async ({ page }) => {
        const errores = collectErrors(page)
        await pon(page, {})
        await page.setViewportSize({ width: 375, height: 812 })
        await dibuja(page, 2025)
        await page.getByRole('button', { name: 'Qué hizo distinto' }).click()
        const fila = page.locator('#ciudad-panel [data-lista] [data-servicio="gobierno"]')
        await fila.click()
        await page.getByRole('button', { name: 'Ver los tres pasos en las torres' }).click()
        // En un teléfono se queda en el tercero, con la salvedad a la vista.
        const ficha = page.locator('#ciudad-panel')
        await expect(ficha).toHaveAttribute('data-cuenta', '3', lento)
        await expect(ficha.getByText('No sabemos si la ciudad estaría mejor o peor')).toBeVisible()
        const c = IA.modelos[0].ejercicios.find((e: { anio: number }) => e.anio === 2025).servicios
          .gobierno as Celda
        const enPie = async () =>
          (await torres(page))
            .filter((x) => x.real.alto + x.central.alto > 0)
            .map((x) => [x.id, x.real.alto.toFixed(1), x.central.alto.toFixed(1)])
        await expect
          .poll(enPie, lento)
          .toEqual([['gobierno', metros(c.real).toFixed(1), metros(c.central).toFixed(1)]])
        await expect(page.locator('.cp-ciudad__pares > [data-par="gobierno"]')).toContainText(
          'El Ayuntamiento gastó 1.899.230 €',
        )
        await page.getByRole('button', { name: 'Ver la ficha entera' }).click()
        await page.getByRole('button', { name: 'Todos los servicios' }).click()
        await expect.poll(async () => mal(await torres(page), IA, 2025), lento).toEqual([])
        expect(appErrors(errores)).toEqual([])
      })

      for (const [donde, ancho, l, abre, ver, nota, fin] of [
        [
          'un teléfono',
          375,
          'es',
          'Qué hizo distinto',
          'Ver 2025 en las torres',
          'No sabemos si la ciudad estaría mejor o peor',
          'Ver la lista entera',
        ],
        [
          'un teléfono, en valencià',
          375,
          'ca',
          'Què va fer distint',
          'Veure 2021 en les torres',
          'No sabem si la ciutat estaria millor o pitjor',
          'Veure la llista sencera',
        ],
        [
          'un escritorio',
          1280,
          'es',
          '',
          'Ver 2016 en las torres',
          'No sabemos si la ciudad estaría mejor o peor',
          'Ver la lista entera',
        ],
      ] as const)
        test(`todas a la vez en ${donde}: acaban en el Ayuntamiento, y al volver están igual`, async ({
          page,
        }) => {
          const errores = collectErrors(page)
          const anio = Number(ver.match(/\d+/)![0])
          await page.addInitScript((x) => localStorage.setItem('cp:lang', x), l)
          await pon(page, {})
          await page.setViewportSize({ width: ancho, height: 812 })
          await dibuja(page, anio)
          if (abre) await page.getByRole('button', { name: abre }).click()
          const letreros = page.locator('.cp-ciudad__pares [data-par] b')
          const dicen = async () => (await letreros.allTextContents()).sort()
          const antes = await dicen()
          await page.getByRole('button', { name: ver }).click()
          const panel = page.locator('#ciudad-panel')
          /** Lo que se corta de la ficha y lo que mide la página. */
          const cabe = () =>
            page.evaluate(() => {
              const c = document.querySelector('.cp-ciudad__panel-cuerpo')!
              return [c.scrollHeight - c.clientHeight, document.documentElement.scrollWidth]
            })
          for (const paso of ['1', '2', '3']) {
            await expect(panel).toHaveAttribute('data-cuenta', paso, lento)
            expect(await cabe(), paso).toEqual([0, ancho])
            // Ni un letrero cortado por el borde.
            const cortados = await page
              .locator('.cp-ciudad__pares [data-par]:visible')
              .evaluateAll((v) => {
                const m = document.querySelector('.cp-ciudad__marco')!.getBoundingClientRect()
                return v
                  .map((e) => e.getBoundingClientRect())
                  .filter((r) => r.left < m.left || r.right > m.right).length
              })
            expect(cortados, paso).toBe(0)
          }
          const marco = await page.locator('.cp-ciudad__marco').boundingBox()
          const caja = await panel.boundingBox()
          if (ancho < 820) expect(caja!.height).toBeLessThan(marco!.height * 0.47)
          // La que se ve: la otra es la que se lee en voz alta.
          await expect(panel.locator('.cp-ciudad__fija')).toContainText(nota)
          await expect(panel.locator('.cp-ciudad__fija')).toBeVisible()
          await expect.poll(async () => mal(await torres(page), IA, anio), lento).toEqual([])
          await page.getByRole('button', { name: fin }).click()
          await expect(panel).not.toHaveAttribute('data-cuenta')
          await expect.poll(async () => mal(await torres(page), IA, anio), lento).toEqual([])
          // Cada letrero vuelve a decir lo suyo, y el del montón no se queda.
          const suyos = new Set(antes)
          await expect.poll(async () => (await dicen()).filter((x) => !suyos.has(x))).toEqual([])
          await expect(page.getByText(/para repartir|per a repartir/)).toBeHidden()
          expect(appErrors(errores)).toEqual([])
        })

      for (const [que, o] of [
        ['en veda', { veda: '2999-01-01' }],
        ['si el sitio contesta su HTML', { cuerpo: '<!doctype html>' }],
      ] as const)
        test(`${que} no se levanta ninguna`, async ({ page }) => {
          await pon(page, o)
          await dibuja(page, 2025)
          await expect(page.locator(hueco)).not.toHaveAttribute('data-torres')
          await expect(page.locator('.cp-ciudad__pares > [data-par]')).toHaveCount(0)
          await expect(page.locator('#ciudad-panel [data-lista]')).toHaveCount(0)
        })
    })
  })
})

/**
 * Un día en Riba-roja. La tabla es la versión para quien no ve el dibujo, así que se compara
 * entera con los ficheros, los siete días.
 */
test.describe('un día en Riba-roja', () => {
  const lee = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
  const H = lee('ciudad-dia/horarios')
  const M = lee('metro-dia')
  const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
  const SUYOS = /metro-dia\.json|ciudad-dia\/(horarios|recorridos)\.json/
  const abre = async (page: Page, mas = '') => {
    await page.goto(`${RUTA}?ciudad=dia${mas}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#horarios')).toBeAttached()
  }
  const horas = (s: string | null) => (s ?? '').match(/\b\d\d:\d\d\b/g) ?? []

  test('la tabla dice lo que dicen los ficheros, los siete días', async ({ page }) => {
    const errores = collectErrors(page)
    await page.clock.setFixedTime(new Date('2026-12-29T10:00:00Z'))
    await abre(page, '&dia=1&hora=10:00')
    let comparadas = 0
    for (const [i, nombre] of DIAS.entries()) {
      const d = i + 1
      await page.getByRole('button', { name: nombre, exact: true }).click()
      await expect(page.locator('#ciudad-horarios')).toHaveText(`Los horarios de un ${nombre}`)
      const filas: Record<string, string> = Object.fromEntries(
        await page.locator('#horarios [data-fila]').evaluateAll((L) =>
          L.map((x) => {
            // De un centro, la columna del día; de una línea, el renglón de sus salidas.
            const q = x.querySelector('summary') ?? x.querySelector('td[data-texto]')
            return [(x as HTMLElement).dataset.fila, q?.textContent ?? '']
          }),
        ),
      )
      // Autobuses: cada salida de cabecera, en su línea y sentido.
      const lineas = new Map<string, number[]>()
      for (const b of H.autobuses) {
        const k = `${b.linea}|${b.a}`
        const suyas = b.dias.includes(d) ? b.viajes.map((v: number[][]) => v[0][2]) : []
        lineas.set(k, [...(lineas.get(k) ?? []), ...suyas])
      }
      for (const [k, L] of lineas) {
        expect(horas(filas[k]), `${k}, ${nombre}`).toEqual(L.sort((a, b) => a - b).map(hhmm))
        comparadas += L.length
      }
      // Metro: cada tren en cada estación, menos en la última.
      const trenes = new Map<string, number[]>()
      for (const v of M.cuadros[M.semana[d]])
        for (const [id, , sale] of v.paradas.slice(0, -1)) {
          const k = `${v.linea}|${v.destino}|${id}`
          trenes.set(k, [...(trenes.get(k) ?? []), sale])
        }
      for (const [k, L] of trenes) {
        expect(horas(filas[k]), `${k}, ${nombre}`).toEqual(L.sort((a, b) => a - b).map(hhmm))
        comparadas += L.length
      }
      for (const c of H.centros) {
        const hoy = c.tramos.filter((x: [number[]]) => x[0].includes(d))
        const suyas = hoy.flatMap(([, a, b]: [number[], number, number]) => [hhmm(a), hhmm(b)])
        expect(horas(filas[c.id]), `${c.id}, ${nombre}`).toEqual(suyas)
        comparadas++
      }
      for (const tarea of ['limpieza', 'poda', 'enseres']) {
        const z = H.zonas.find((x: any) => x.tarea === tarea && x.dia === d)
        for (const n of z?.sinPunto ?? []) expect(filas[tarea]).toContain(n)
        expect(/no hay ninguna zona/.test(filas[tarea])).toBe(!z)
        comparadas++
      }
    }
    expect(comparadas).toBeGreaterThan(1500)
    expect(appErrors(errores)).toEqual([])
  })

  test('sus ficheros sólo se piden aquí', async ({ page }) => {
    const pedidos: string[] = []
    page.on('request', (r) => SUYOS.test(r.url()) && pedidos.push(r.url()))
    for (const q of ['', ...(ENCENDIDA ? ['?ciudad=ia'] : [])]) {
      await page.goto(RUTA + q, { waitUntil: 'networkidle' })
      await expect(page.locator('#cuentas')).toBeAttached()
    }
    expect(pedidos).toEqual([])
    await page.getByRole('button', { name: 'Un día en Riba-roja' }).click()
    await expect(page.locator('#horarios')).toBeAttached()
    expect(new Set(pedidos).size).toBe(3)
  })

  test('en periodo electoral sigue', async ({ page }) => {
    await page.route('**/data/promises.json*', (r) =>
      r.fulfill({ json: { frozenUntil: '2999-01-01', promises: [] } }),
    )
    await abre(page, '&dia=1&hora=10:00')
    await expect(page.locator('#horarios [data-fila="salud"]')).toBeAttached()
    await expect(page.locator('[data-salida]').first()).toBeAttached()
  })

  for (const tema of ['claro', 'oscuro'])
    test(`axe no encuentra nada en ninguna pestaña, en ${tema}`, async ({ page }) => {
      if (tema === 'oscuro')
        await page.addInitScript(() =>
          localStorage.setItem('cp:tweaks', JSON.stringify({ dark: true })),
        )
      await page.setViewportSize({ width: 1280, height: 900 })
      await abre(page, '&dia=1&hora=09:15')
      await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' })
      for (const p of ['Transporte', 'Limpieza', 'Centros', 'ficha']) {
        if (p === 'ficha') await page.locator('#ciudad-centro-ecoparque').click()
        else await page.getByRole('tab', { name: p }).click()
        const r = await new AxeBuilder({ page }).include('.cp-ciudad-pagina').analyze()
        expect(
          r.violations.map((v) => `${p}: ${v.id}: ${v.nodes[0].html}`),
          p,
        ).toEqual([])
        const contraste = r.passes.find((x) => x.id === 'color-contrast')
        expect(contraste?.nodes.length ?? 0).toBeGreaterThan(80)
      }
    })

  test('se maneja sólo con el teclado', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await abre(page, '&dia=5&hora=14:00')
    const regla = page.getByRole('slider', { name: 'Hora' })
    await regla.focus()
    await page.keyboard.press('ArrowRight')
    await expect(regla).toHaveAttribute('aria-valuetext', 'viernes, 14:01')
    await expect(page).toHaveURL(/hora=14%3A01/)
    await page.getByRole('button', { name: 'domingo' }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/dia=7/)
    await page.getByRole('tab', { name: 'Transporte' }).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByRole('tab', { name: 'Centros' })).toBeFocused()
    await page.locator('#ciudad-centro-museos').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Museos del castillo' })).toBeFocused()
    await page.getByRole('button', { name: 'Volver a los centros' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#ciudad-centro-museos')).toBeFocused()
    // Sin escena, el reloj anda igual.
    await page.getByRole('button', { name: 'Poner el reloj en marcha' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-hora]')).not.toHaveText('14:01')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Poner el reloj en marcha' })).toBeVisible()
  })

  test('a 375 px el reloj cabe, y el panel acaba encima de él', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await abre(page, '&dia=3&hora=18:00')
    await page.getByRole('button', { name: 'Qué pasa a esta hora' }).click()
    const m = await page.evaluate(() => {
      const caja = (q: string) => document.querySelector(q)!.getBoundingClientRect()
      const reloj = caja('.cp-ciudad__reloj')
      return {
        hueco: reloj.top - caja('#ciudad-panel').bottom,
        fuera: [...document.querySelectorAll('.cp-ciudad__reloj button')].filter(
          (b) => b.getBoundingClientRect().right > reloj.right,
        ).length,
        botones: document.querySelectorAll('.cp-ciudad__reloj button').length,
        ancho: document.documentElement.scrollWidth,
      }
    })
    expect(m.botones).toBe(13)
    expect(m.fuera).toBe(0)
    expect(m.hueco).toBeGreaterThanOrEqual(0)
    expect(m.ancho).toBeLessThanOrEqual(375)
  })

  test('dibujada, tiene encendido lo que está abierto a esa hora', async ({ page }) => {
    test.setTimeout(180_000)
    const lento = { timeout: 15_000 }
    const errores = collectErrors(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await page.clock.setFixedTime(new Date('2026-12-29T10:00:00Z'))
    await abre(page, '&dia=5&hora=23:59')
    await page.getByRole('button', { name: 'Dibujar la ciudad de todos modos' }).click()
    const caja = page.locator('[data-escena]')
    await expect(caja).toHaveAttribute('data-fase', 'lista', { timeout: 60_000 })
    const abiertos = (d: DiaSemana, min: number) =>
      H.centros
        .filter((c: any) => c.enMapa && estado(c.tramos, !!c.siempre, d, min).abierto)
        .map((c: any) => c.id)
        .join(' ')
    await expect(caja).toHaveAttribute('data-reloj', '5 1439', lento)
    await expect(caja).toHaveAttribute('data-abiertos', abiertos(5, 1439), lento)
    // El sábado a mediodía hay otros, y circula algún autobús.
    await page.getByRole('button', { name: 'sábado' }).click()
    await page.getByRole('slider', { name: 'Hora' }).fill('735')
    await expect(caja).toHaveAttribute('data-reloj', '6 735', lento)
    await expect(caja).toHaveAttribute('data-abiertos', abiertos(6, 735), lento)
    expect(abiertos(6, 735)).not.toBe(abiertos(5, 1439))
    expect(Number((await caja.getAttribute('data-enmarcha'))!.split(' ')[0])).toBeGreaterThan(0)
    // A la hora de entrar, el botón lleva al colegio y su nombre queda a la vista, sin nada encima.
    await page.getByRole('button', { name: 'miércoles' }).click()
    await page.getByRole('slider', { name: 'Hora' }).fill('550')
    // Dos autobuses por colegio, y los dos entran a la vez.
    await expect(caja).toHaveAttribute('data-escolares', '4', lento)
    await page.getByRole('button', { name: 'Ver CEIP Eres Altes' }).click()
    const rotulo = page.locator('.cp-ciudad__rotulos [data-sitio="eres-altes"]')
    const libre = () =>
      rotulo.evaluate((e) => {
        const r = e.getBoundingClientRect()
        return [r.left + 2, (r.left + r.right) / 2, r.right - 2].every((x) =>
          e.contains(document.elementFromPoint(x, (r.top + r.bottom) / 2)),
        )
      })
    await expect(caja).toHaveAttribute('data-vista', / [23456]\d\d$/, { timeout: 30_000 })
    await expect(rotulo).toBeVisible(lento)
    await rotulo.scrollIntoViewIfNeeded()
    await expect.poll(libre, lento).toBe(true)
    // De vuelta a la ciudad real no queda nada del día.
    await page.getByRole('button', { name: 'Ciudad real' }).click()
    await expect(caja).not.toHaveAttribute('data-reloj', /./, lento)
    await expect(page.locator('#cuentas')).toBeAttached()
    // Al entrar de nuevo es ahora: el martes 29 de diciembre a las 11:00, en vacaciones. La escena
    // enciende lo de hoy, sin colegios, y se ve el pueblo entero.
    await page.getByRole('button', { name: 'Un día en Riba-roja' }).click()
    await expect(caja).toHaveAttribute('data-reloj', '2 660', lento)
    const deClase = H.centros.filter((c: any) => c.servicio === 'educacion').map((c: any) => c.id)
    const sinClase = abiertos(2, 660)
      .split(' ')
      .filter((id: string) => !deClase.includes(id))
      .join(' ')
    expect(sinClase).not.toBe(abiertos(2, 660))
    await expect(caja).toHaveAttribute('data-abiertos', sinClase, lento)
    await page.getByRole('button', { name: 'Luz, capas y vista' }).click()
    await page.getByRole('button', { name: 'Casco urbano' }).click()
    await expect(caja).toHaveAttribute('data-vista', / \d{4}$/, { timeout: 30_000 })
    expect(appErrors(errores)).toEqual([])
  })
})

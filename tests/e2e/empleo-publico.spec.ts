import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { collectErrors, appErrors } from './_console'

test.describe('Empleo público (/empleo-publico)', () => {
  test('renders the municipal hiring processes', async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Empleo público' })).toBeVisible({
      timeout: 8000,
    })
    // distinct from the ADL feed
    await expect(
      page.getByText(/procesos selectivos del propio Ayuntamiento/i).first(),
    ).toBeVisible()
    expect(appErrors(errors)).toEqual([])
  })

  // La lectura vecinal: cómo se entra, con las palabras de los títulos
  // definidas, y los procesos bajo un título por tipo.
  test('«¿Cómo se entra…?» define las cinco palabras, y la lista va por tipos', async ({
    page,
  }) => {
    const { procesos } = JSON.parse(readFileSync('public/data/procesos-selectivos.json', 'utf8'))
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    const como = page.locator('#como-se-entra')
    await expect(como.getByRole('heading', { level: 2 })).toHaveText(
      '¿Cómo se entra a trabajar en el Ayuntamiento?',
      { timeout: 8000 },
    )
    await expect(como.locator('dt')).toHaveText([
      'Oposición',
      'Concurso',
      'Bolsa de trabajo',
      'Estabilización',
      'Oferta de empleo público (OEP)',
    ])
    for (const dd of await como.locator('dd').all()) {
      expect((await dd.innerText()).length).toBeGreaterThan(40)
    }
    // Ningún proceso se pierde al agruparlos: tantos enlaces como procesos, y
    // un título por cada tipo que trae la instantánea.
    const lista = page.locator('#procesos')
    await expect(lista.locator('a[data-titulo-proceso]')).toHaveCount(procesos.length)
    const tipos = new Set(procesos.map((p: { tipo: string }) => p.tipo))
    await expect(lista.getByRole('heading', { level: 3 })).toHaveCount(tipos.size)
  })

  // La lista del Ayuntamiento corta los títulos con «…»; el raspador los
  // completa desde la página de cada proceso. Los que se ven cortados son
  // exactamente los que el raspado no pudo completar, ni uno más.
  test('los títulos se ven enteros, salvo los que el raspado dejó cortados', async ({ page }) => {
    const { procesos, titulos } = JSON.parse(
      readFileSync('public/data/procesos-selectivos.json', 'utf8'),
    )
    expect(titulos.cortados).toBe(
      titulos.completados + titulos.reutilizados + titulos.sinCompletar.length,
    )
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    const enlaces = page.locator('#procesos a[data-titulo-proceso]')
    await expect(enlaces).toHaveCount(procesos.length, { timeout: 8000 })
    const textos = await enlaces.allInnerTexts()
    expect(textos.filter((t) => /…\s*$/.test(t))).toHaveLength(titulos.sinCompletar.length)
  })

  // 4a.6: debajo de cada título, su plazo de solicitudes — calculado de la
  // regla del BOE o del BOP — o que no lo hemos localizado. Nunca un último día
  // sin calendario, y el estado lo pone el día de la lectura.
  test('cada proceso dice su plazo de solicitudes, o que no lo hemos localizado', async ({
    page,
  }) => {
    const { procesos } = JSON.parse(readFileSync('public/data/procesos-selectivos.json', 'utf8'))
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    const lista = page.locator('#procesos')
    await expect(lista.locator('a[data-titulo-proceso]')).toHaveCount(procesos.length, {
      timeout: 8000,
    })
    await expect(lista).toContainText(
      'Un plazo de solicitudes cerrado no quiere decir que el proceso haya terminado',
    )
    const conPlazo = procesos.filter((p: { plazoSolicitudes: unknown }) => p.plazoSolicitudes)
    expect(conPlazo.length).toBeGreaterThan(0)
    await expect(lista.locator('[data-plazo="no-localizado"]')).toHaveCount(
      procesos.length - conPlazo.length,
    )
    await expect(lista.locator('[data-plazo]:not([data-plazo="no-localizado"])')).toHaveCount(
      conPlazo.length,
    )
    // La entradilla cuenta de los datos, no de una cifra escrita a mano.
    await expect(lista).toContainText(
      `lo hemos calculado en ${conPlazo.length} de los ${procesos.length} procesos`,
    )
    // Sin plazo, cada ficha dice el motivo que trae la instantánea.
    for (const p of procesos.filter((x: { plazoSolicitudes: unknown }) => !x.plazoSolicitudes) as {
      url: string
      motivoSinPlazo?: string
    }[])
      await expect(lista.locator(`[data-plazo-de="${p.url}"]`)).toHaveAttribute(
        'data-motivo',
        p.motivoSinPlazo ?? 'sin-anuncio',
      )
    // Sin calendario del año: las dos cotas del último día, nunca uno solo.
    const sinCal = conPlazo.find(
      (p: { plazoSolicitudes: { hasta: string | null } }) => p.plazoSolicitudes.hasta === null,
    )
    if (sinCal)
      await expect(lista.locator(`[data-plazo-de="${sinCal.url}"]`)).toContainText(
        /entre el \d+ de \w+ de \d{4} y el \d+ de \w+ de \d{4}/,
      )
    // Un plazo con último día: «del X al Y», y la fuente enlazada al boletín.
    const conHasta = conPlazo.find(
      (p: { plazoSolicitudes: { hasta: string | null } }) => p.plazoSolicitudes.hasta,
    )
    if (conHasta) {
      const plazo = lista.locator(`[data-plazo-de="${conHasta.url}"]`)
      await expect(plazo).toContainText(/Solicitudes del \d+ de \w+/)
      await expect(plazo.locator('a[href^="https://"]').first()).toHaveAttribute(
        'href',
        conHasta.plazoSolicitudes.fuente.url,
      )
    }
  })

  // Las bolsas ya formadas, enlazadas y no raspadas: vigente no es abierta. Y un
  // plazo reabierto enlaza el documento que lo reabre, sin fechas.
  test('enlaza las bolsas vigentes, y un plazo reabierto enlaza su documento', async ({ page }) => {
    const { procesos } = JSON.parse(readFileSync('public/data/procesos-selectivos.json', 'utf8'))
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    const linea = page.locator('[data-tipo-proceso="bolsa"] [data-bolsas-vigentes]')
    await expect(linea).toContainText('no quiere decir que admita solicitudes', { timeout: 8000 })
    await expect(linea.locator('a')).toHaveAttribute('href', /bolsas_de_trabajo_vigentes$/)
    const reabiertos = procesos.filter(
      (p: { motivoSinPlazo?: string }) => p.motivoSinPlazo === 'reabierto',
    )
    await expect(page.locator('[data-motivo="reabierto"]')).toHaveCount(reabiertos.length)
    for (const p of reabiertos) {
      const ficha = page.locator(`[data-plazo-de="${p.url}"]`)
      await expect(ficha.locator('a')).toHaveAttribute('href', p.reapertura.url)
      await expect(ficha).not.toContainText(/\d{4}/)
    }
  })

  test('el destino del glosario existe y aterriza en la sección', async ({ page }) => {
    await page.goto('/empleo-publico#como-se-entra', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#como-se-entra')).toBeInViewport({ timeout: 8000 })
  })

  // La plantilla municipal, traída de /cargos: la pregunta, la frase que dice
  // por qué sus dos cifras no se restan, y las cifras con sus fuentes.
  test('la plantilla municipal, con la frase que cuadra sus dos cifras', async ({ page }) => {
    const plantilla = JSON.parse(readFileSync('public/data/plantilla.json', 'utf8'))
    await page.goto('/empleo-publico', { waitUntil: 'domcontentloaded' })
    const seccion = page.locator('#plantilla')
    await expect(seccion.getByRole('heading', { level: 2 })).toHaveText(
      '¿Cuánta gente trabaja en el Ayuntamiento?',
      { timeout: 8000 },
    )
    const puente = seccion.locator('[data-puente-plantilla]')
    await expect(puente).toContainText(`trabajaban ${plantilla.total} personas`)
    await expect(puente).toContainText(`${plantilla.authorized.plazas} plazas`)
    await expect(puente).toContainText('No se pueden restar')
  })

  test('/cargos enlaza a ella y el enlace aterriza en la sección', async ({ page }) => {
    await page.goto('/cargos', { waitUntil: 'domcontentloaded' })
    const enlace = page.locator('[data-puntero-plantilla] a')
    await expect(enlace).toHaveAttribute('href', '/empleo-publico#plantilla', { timeout: 8000 })
    await enlace.click()
    await expect(page).toHaveURL(/\/empleo-publico#plantilla$/)
    await expect(page.locator('#plantilla')).toBeInViewport({ timeout: 8000 })
  })
})

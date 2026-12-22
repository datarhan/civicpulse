import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'

import { CATALOGUE, LOCALES, LocaleProvider } from '../src/i18n'
import { HallazgosEficiencia } from '../src/components/eficiencia/HallazgosEficiencia'
import { CLAVES_MINISTERIO, MINISTERIOS, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { TSX_DIRECTO } from './setup/tsx-directo'

/**
 * Qué ministerio replica: la lista cerrada, y las fichas firmadas. La réplica a
 * un resultado se prueba en `resultado-replica*.test`.
 */
const leer = (f) => readFileSync(resolve('public/data', f), 'utf8')
const PANEL = leer('indicadores.json')
const FICHAS = JSON.parse(leer('eficiencia-findings.json'))
const CITA = 'La cifra de este periodo no recoge todavía la última actuación.'

describe('la lista de ministerios', () => {
  it('es la de los que citan las cifras publicadas, ni uno más ni uno menos', () => {
    // Un nombre propio va en mayúscula; «el ministerio» a secas no dice cuál.
    const citados = new Set(PANEL.match(/Ministerio del? [A-ZÁÉÍÓÚ]\p{L}+/gu))
    expect(citados.size).toBeGreaterThan(1)
    expect([...citados].sort()).toEqual(Object.values(MINISTERIOS).sort())
  })
})

describe('el rótulo de la réplica en una ficha firmada', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })
  const rotulo = (locale, response) => {
    localStorage.setItem('cp:lang', locale)
    const items = [{ ...FICHAS.items[0], response: { quote: CITA, ...response } }]
    const { container, unmount } = render(
      <LocaleProvider>
        <HallazgosEficiencia data={{ ...FICHAS, items }} />
      </LocaleProvider>,
    )
    const cita = [...container.querySelectorAll('p')].find((p) => p.textContent === `«${CITA}»`)
    const texto = cita.previousElementSibling.textContent
    unmount()
    return texto
  }
  const PALABRA = { es: 'Réplica', ca: 'Rèplica' }

  it.each(LOCALES)('un ministerio, por su nombre oficial (%s)', (l) => {
    for (const ministerio of CLAVES_MINISTERIO)
      expect(rotulo(l, { from: 'ministerio', ministerio })).toBe(
        `${PALABRA[l]} · ${MINISTERIOS[ministerio]}`,
      )
  })

  it.each(LOCALES)('las demás, con su nombre y no con el código (%s)', (l) => {
    for (const from of RESPONDENTES.filter((r) => r !== 'ministerio')) {
      const nombre = CATALOGUE[l][`eficiencia.replica.de.${from}`]
      expect(nombre).not.toBe(from)
      expect(rotulo(l, { from })).toBe(`${PALABRA[l]} · ${nombre}`)
    }
  })
})

describe('indicador-reply --ministerio', () => {
  const ID = FICHAS.items[0].id
  const temporales = []
  afterEach(() => {
    for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  function lanza(argv, fichas = FICHAS) {
    const d = mkdtempSync(join(tmpdir(), 'ministerio-'))
    temporales.push(d)
    mkdirSync(join(d, 'public/data'), { recursive: true })
    const ruta = join(d, 'public/data/eficiencia-findings.json')
    const antes = JSON.stringify(fichas)
    writeFileSync(ruta, antes)
    writeFileSync(join(d, 'public/data/promises.json'), '{ "frozenUntil": null }')
    const r = spawnSync(
      process.execPath,
      [...TSX_DIRECTO, resolve('scripts/reply-indicador.ts'), ...argv],
      { cwd: d, encoding: 'utf8' },
    )
    const despues = readFileSync(ruta, 'utf8')
    return {
      codigo: r.status,
      salida: `${r.stdout}${r.stderr}`,
      escrito: despues !== antes,
      respuesta: JSON.parse(despues).items[0].response,
    }
  }
  const T = 60_000

  it(
    'se publica con cuál, aunque sustituya a una que no lo decía',
    () => {
      const [clave] = CLAVES_MINISTERIO
      const coja = {
        ...FICHAS,
        items: FICHAS.items.map((f) =>
          f.id === ID
            ? { ...f, response: { from: 'ministerio', quote: CITA, respondedAt: '2026-12-01' } }
            : f,
        ),
      }
      for (const fichas of [FICHAS, coja]) {
        const r = lanza([ID, 'ministerio', CITA, '--ministerio', clave], fichas)
        expect(r.codigo, r.salida).toBe(0)
        expect(r.salida).toContain(MINISTERIOS[clave])
        expect(r.respuesta).toMatchObject({ from: 'ministerio', ministerio: clave, quote: CITA })
      }
    },
    T,
  )

  it.each([
    ['sin él', ['ministerio', CITA], /--ministerio: .*dice cuál/],
    ['fuera de la lista', ['ministerio', CITA, '--ministerio', 'x'], /«x» no está/],
    [
      'con otro respondente',
      [RESPONDENTES[0], CITA, '--ministerio', CLAVES_MINISTERIO[0]],
      /sólo la réplica de un ministerio/,
    ],
    ['sin argumentos, el uso los lista', [], new RegExp(CLAVES_MINISTERIO.join('\\|'))],
  ])(
    '%s no escribe nada',
    (_que, argv, motivo) => {
      const r = lanza(argv.length ? [ID, ...argv] : [])
      expect(r.salida).toMatch(motivo)
      expect(r.codigo).toBe(2)
      expect(r.escrito).toBe(false)
    },
    T,
  )
})

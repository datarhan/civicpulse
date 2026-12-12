/**
 * /empleo-publico · el plazo de solicitudes, de la página del proceso a la
 * tarjeta (4a.6).
 *
 * Lo que se prueba aquí y no en el parser: que el raspador lee los PDF y las
 * filas del BOE que debe; que la instantánea publicada cumple el contrato (un
 * plazo con fuente y regla literal, o `null`, nunca una fecha sin calendario);
 * y que el estado abierto/cerrado lo pone el día de la lectura.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  enlacesPdf,
  textoDePagina,
  esConvocatoriaEnElSumario,
  citasDelBop,
  UNIDADES_PLAZO,
  BOLETINES,
  TECHO_SIN_REGLA,
  MOTIVOS_SIN_PLAZO,
} from '../src/scraper/plazo-solicitudes'
import { apostrofa, estadoDelPlazo, hoyEnLaSede } from '../src/lib/empleo-publico'

// Un trozo literal de la página del proceso «1 plaza de administrativo»
// (ribarroja.es, 10-12-2026).
const PAGINA = `<header><a href="/sites/www.ribarroja.es/files/cabecera.pdf">Portal</a></header><main><div class="field__item"><span class="file file--mime-application-pdf file--application-pdf"> <a href="/sites/www.ribarroja.es/files/Anuncio%20aprob%20bases%20Proc%20select%20promo%20interna%20restring%201%20plaza%20administrativ.pdf" type="application/pdf" title="Anuncio aprob bases Proc select promo interna restring 1 plaza administrativ.pdf">[08-07-2026] Anuncio aprobación bases provisión en propiedad plaza administrativo C1 mediante promoción interna restringida</a></span>
</div><div class="field__item"><span class="file file--mime-application-pdf file--application-pdf"> <a href="/sites/www.ribarroja.es/files/Instancia%20Procesos%20Selectivos.pdf" type="application/pdf" title="Instancia Procesos Selectivos.pdf">[08-07-2026] Instancia Procesos Selectivos</a></span></div>
<a href="/sites/www.ribarroja.es/files/Instancia%20Procesos%20Selectivos.pdf">otra vez</a>
<p>Bases publicadas en el BOP de Valencia, nº 36, de fecha 23 de febrero de 2026&nbsp;.</p></main><footer><a href="/aviso.pdf">Aviso</a></footer>`

describe('lo que el raspador lee de la página de un proceso', () => {
  it('los PDF del contenido, en URL absoluta y sin repetir; ni cabecera ni pie', () => {
    expect(enlacesPdf(PAGINA)).toEqual([
      'https://www.ribarroja.es/sites/www.ribarroja.es/files/Anuncio%20aprob%20bases%20Proc%20select%20promo%20interna%20restring%201%20plaza%20administrativ.pdf',
      'https://www.ribarroja.es/sites/www.ribarroja.es/files/Instancia%20Procesos%20Selectivos.pdf',
    ])
  })

  it('las citas del BOP en el texto de la página', () => {
    expect(citasDelBop(textoDePagina(PAGINA))).toEqual([{ numero: 36, fecha: '2026-02-23' }])
  })
})

describe('qué filas del sumario del BOE se piden', () => {
  const II_B = 'II. Autoridades y personal. - B. Oposiciones y concursos'
  it('una convocatoria del Ayuntamiento en II.B, sí', () => {
    expect(
      esConvocatoriaEnElSumario({
        seccion: II_B,
        titulo:
          'Resolución de 17 de julio de 2026, del Ayuntamiento de Riba-roja de Túria (Valencia/València), referente a la convocatoria para proveer una plaza.',
      }),
    ).toBe(true)
  })
  it('otra sección, u otro asunto, no', () => {
    expect(
      esConvocatoriaEnElSumario({
        seccion: 'III. Otras disposiciones',
        titulo: 'Resolución del Ayuntamiento de Riba-roja de Túria, referente a la convocatoria',
      }),
    ).toBe(false)
    expect(
      esConvocatoriaEnElSumario({
        seccion: II_B,
        titulo:
          'Resolución del Ayuntamiento de Riba-roja de Túria, por la que se nombra funcionario',
      }),
    ).toBe(false)
  })
})

describe('el estado lo pone el día de la lectura', () => {
  const plazo = { desde: '2026-07-24', hasta: '2026-08-12' }
  it('antes, durante (ambos extremos incluidos) y después', () => {
    expect(estadoDelPlazo(plazo, '2026-07-23')).toBe('por-abrir')
    expect(estadoDelPlazo(plazo, '2026-07-24')).toBe('abierto')
    expect(estadoDelPlazo(plazo, '2026-08-12')).toBe('abierto')
    expect(estadoDelPlazo(plazo, '2026-08-13')).toBe('cerrado')
  })
  it('sin calendario: abierto hasta la cota baja, cerrado pasada la alta, y entre las dos no se sabe', () => {
    const sin = {
      desde: '2026-12-21',
      hasta: null,
      hastaNoAntesDe: '2027-01-04',
      hastaNoDespuesDe: '2027-01-22',
      sinCalendario: 2027,
    }
    expect(estadoDelPlazo(sin, '2027-01-04')).toBe('abierto')
    expect(estadoDelPlazo(sin, '2027-01-05')).toBe('sin-ultimo-dia')
    expect(estadoDelPlazo(sin, '2027-01-22')).toBe('sin-ultimo-dia')
    expect(estadoDelPlazo(sin, '2027-01-23')).toBe('cerrado')
  })
  it('sin plazo, sin estado', () => {
    expect(estadoDelPlazo(null, '2026-12-10')).toBeNull()
  })
  it('el día es el de Riba-roja, no el del lector', () => {
    // 23:30 UTC del 31-12 ya es 1-01 en Madrid.
    expect(hoyEnLaSede(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })
})

describe('la instantánea publicada cumple el contrato', () => {
  const snap = JSON.parse(readFileSync('public/data/procesos-selectivos.json', 'utf8'))

  it('cada proceso dice su plazo o `null`, nunca le falta el campo', () => {
    for (const p of snap.procesos) expect(p).toHaveProperty('plazoSolicitudes')
  })

  it('un plazo publicado trae desde, regla literal y fuente; el último día, sólo con calendario', () => {
    for (const { plazoSolicitudes: z } of snap.procesos) {
      if (!z) continue
      expect(z.desde).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(z.regla.length).toBeGreaterThan(40)
      expect(BOLETINES).toContain(z.fuente.boletin)
      expect(z.fuente.url).toMatch(/^https:\/\/(www\.boe\.es|bop\.dival\.es)\//)
      if (z.hasta === null) {
        expect(Number.isInteger(z.sinCalendario)).toBe(true)
        expect(z.hastaNoAntesDe >= z.desde).toBe(true)
        expect(z.hastaNoDespuesDe >= z.hastaNoAntesDe).toBe(true)
      } else {
        expect(z.hasta >= z.desde).toBe(true)
        expect(z.sinCalendario).toBeUndefined()
      }
    }
  })

  it('la cuenta de plazos cuadra con los procesos', () => {
    const { plazos } = snap
    const sin = Object.values(plazos.sinPlazo).reduce((a, b) => a + b, 0)
    const conPlazo = snap.procesos.filter((p) => p.plazoSolicitudes).length
    expect(plazos.conPlazo + plazos.reutilizados).toBeGreaterThanOrEqual(conPlazo)
    // Cada proceso cae en uno de tres montones: con plazo, sin plazo (por un
    // motivo leído) o sin leer (su página o un PDF fallaron).
    expect(plazos.conPlazo + sin + plazos.sinLeer).toBe(snap.procesos.length)
    expect(plazos.sinLeer).toBeGreaterThanOrEqual(plazos.paginasFallidas.length)
  })

  it('los motivos de «sin plazo» son los del enum exportado, todos y sólo ésos', () => {
    expect(Object.keys(snap.plazos.sinPlazo).sort()).toEqual([...MOTIVOS_SIN_PLAZO].sort())
  })

  it('el registro del BOE: anuncios de II.B, con sus reglas bajo el techo', () => {
    const { anuncios } = snap.boe
    expect(anuncios.length).toBeGreaterThan(0)
    for (const a of anuncios) {
      expect(a.seccion).toBe('II.B')
      if (a.regla) expect(UNIDADES_PLAZO).toContain(a.regla.unidad)
    }
    const sinRegla = anuncios.filter((a) => !a.regla).length
    expect(sinRegla / anuncios.length).toBeLessThanOrEqual(TECHO_SIN_REGLA)
  })

  it('premisa: algún proceso tiene plazo (si no, el casamiento no casa nada)', () => {
    expect(snap.procesos.some((p) => p.plazoSolicitudes)).toBe(true)
  })
})

describe('esConvocatoriaEnElSumario: sólo Riba-roja de Túria', () => {
  const seccion = 'II. Autoridades y personal. - B. Oposiciones y concursos'
  it("Ribarroja del Turia sí; Riba-roja d'Ebre no", () => {
    expect(
      esConvocatoriaEnElSumario({
        seccion,
        titulo:
          'Resolución del Ayuntamiento de Ribarroja del Turia (Valencia), referente a la convocatoria para proveer una plaza.',
      }),
    ).toBe(true)
    expect(
      esConvocatoriaEnElSumario({
        seccion,
        titulo:
          "Resolución del Ayuntamiento de Riba-roja d'Ebre (Tarragona), referente a la convocatoria para proveer una plaza.",
      }),
    ).toBe(false)
  })
})

describe('apostrofa: el artículo valenciano ante el 1 y el 11', () => {
  it('apostrofa el 1 y el 11, y deja los demás días', () => {
    expect(apostrofa('BOE de 1 de juny del 2023')).toBe('BOE de l’1 de juny del 2023')
    expect(apostrofa('Sol·licituds del 11 de juliol al 1 d’agost')).toBe(
      'Sol·licituds de l’11 de juliol a l’1 d’agost',
    )
    expect(apostrofa('des del 1 de març')).toBe('des de l’1 de març')
    expect(apostrofa('entre el 1 de juny i el 11 de juny')).toBe('entre l’1 de juny i l’11 de juny')
    expect(apostrofa('del 12 de juny al 21 de juny')).toBe('del 12 de juny al 21 de juny')
    expect(apostrofa('núm. 141, de 25 de juliol')).toBe('núm. 141, de 25 de juliol')
  })
})

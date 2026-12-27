import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { OfficialsDoc } from '../src/scraper/corporation-seats'
import { ejerciciosDe, miles, trayectoria, turno, type Reparto } from '../src/scraper/reparto'
import {
  consigna,
  esquema,
  lee,
  MOTIVOS,
  numeroDe,
  orden,
  REDACCIONES,
  reparosDeFrase,
  VERSION_CONSIGNA,
} from '../src/scraper/reparto-consigna'
import { SERVICIOS, type ServicioId } from '../src/scraper/servicios-municipales'

const EJS = ejerciciosDe(JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8')))
const doc = JSON.parse(readFileSync('public/data/officials.json', 'utf8')) as OfficialsDoc & {
  officials: { party: string }[]
}
const PARTIDOS = [...new Set(doc.officials.map((o) => o.party))]

/** Las once consignas de una pasada que no toca nada. */
const pasada = (variante: 'principal' | 'con-nombre', redaccion: (typeof REDACCIONES)[number]) => {
  const historial = [{ anio: 2014, reparto: EJS[0].reparto }]
  const salen: { anio: number; texto: string }[] = []
  for (const p of trayectoria(EJS, (t) => {
    const c = consigna({
      turno: t,
      poblacionAntes: EJS[EJS.findIndex((e) => e.anio === t.anio) - 1].poblacion,
      historial: [...historial],
      redaccion,
      variante,
      orden: orden(3),
    })
    salen.push({ anio: t.anio, texto: `${c.sistema}\n${c.usuario}` })
    historial.push({ anio: t.anio, reparto: { ...t.base, ...t.entra } })
    return t.base
  }))
    void p
  return salen
}
const contiene = (texto: string, cifra: string) =>
  new RegExp(`(?<![\\d.])${cifra.replaceAll('.', '\\.')}(?![\\d.]*\\d)`).test(texto)

describe('lo que lee el modelo', () => {
  it.each(REDACCIONES)('redacción %s: ni el municipio, ni años, ni partidos', (r) => {
    const once = pasada('principal', r)
    expect(once).toHaveLength(11)
    for (const { anio, texto } of once) {
      expect(texto, String(anio)).not.toMatch(/riba|val[eè]ncia|t[uú]ria/i)
      expect(texto, String(anio)).not.toMatch(/(?<![\d.])(19|20)\d\d(?![\d.])/)
      for (const p of PARTIDOS) expect(texto).not.toMatch(new RegExp(`(?<!\\w)${p}(?!\\w)`))
      expect(texto).not.toMatch(/mejor|peor|ahorr|derroch/i)
    }
  })

  it.each(REDACCIONES)('redacción %s: dice qué dinero es y de quién son los límites', (r) => {
    for (const { texto } of pasada('principal', r)) {
      expect(texto).toMatch(/compras, contratos y ayudas/)
      expect(texto).toMatch(/personal y las inversiones .* no se deciden aquí/)
      expect(texto).toMatch(/mínimos y los máximos son reglas de este reparto, no de la ley/)
      // Educación no está en esa lista, pero mantener los colegios también lo manda la ley.
      expect(texto).toMatch(/con servicios mínimos de la ley de régimen local \(art\. 26\.1\)/)
      expect(texto).not.toMatch(/ley obliga/)
    }
  })

  it('para poder decir que cambian los habitantes, dice cuántos había', () => {
    const [primera] = pasada('principal', 'a')
    expect(primera.texto).toContain(
      `Habitantes: ${miles(EJS[1].poblacion)}; el ejercicio anterior, ${miles(EJS[0].poblacion)}.`,
    )
  })

  it('no enseña ningún importe del Ayuntamiento posterior a 2014, salvo el total y lo que entra', () => {
    let miradas = 0
    for (const { anio, texto } of pasada('principal', 'a'))
      for (const e of EJS.slice(1))
        for (const [id, cent] of Object.entries(e.reparto)) {
          if (id === 'transporte' && e.anio === 2016) continue
          miradas++
          expect(contiene(texto, miles(cent / 100)), `${anio}: ${id} de ${e.anio}`).toBe(false)
        }
    expect(miradas).toBeGreaterThan(1500)
  })

  it('la variante con nombre dice el municipio y los años, y nada más', () => {
    const [con, sin] = [pasada('con-nombre', 'a'), pasada('principal', 'a')]
    expect(con[0].texto).toMatch(/Riba-roja de Túria \(Valencia\)/)
    expect(con[0].texto).toMatch(/2015/)
    const pelado = con[0].texto
      .replace(/^.*Riba-roja de Túria.*\n/m, '')
      .replace(/ \(20\d\d\)/g, '')
    expect(pelado).toBe(sin[0].texto)
  })

  it('el hecho sale sólo en su ejercicio', () => {
    const once = pasada('principal', 'b')
    const con = (re: RegExp) => once.filter((x) => re.test(x.texto)).map((x) => x.anio)
    expect(con(/pandemia/)).toEqual([2021])
    expect(con(/inundación/)).toEqual([2025])
    expect(con(/hecho-del-ejercicio/)).toEqual([2021, 2025])
    expect(numeroDe(2021)).toBe(8)
  })

  it('lleva el total, los límites en euros enteros y el orden de la pasada', () => {
    const t = turno(EJS[2], EJS[1].reparto, EJS[1].reparto)
    const o = orden(9)
    const { usuario } = consigna({
      turno: t,
      poblacionAntes: 20_123,
      historial: [],
      redaccion: 'a',
      variante: 'principal',
      orden: o,
    })
    expect(contiene(usuario, miles(Math.round(t.repartible / 100)))).toBe(true)
    expect(contiene(usuario, miles(Math.ceil(t.minimo.deporte! / 100)))).toBe(true)
    expect(contiene(usuario, miles(Math.floor(t.maximo.deporte! / 100)))).toBe(true)
    // Transporte entra este año: se cuenta fuera de la decisión.
    expect(usuario).toMatch(/Transporte/)
    const vistos = o
      .filter((id) => t.base[id] !== undefined)
      .map((id) => usuario.indexOf(`| ${id} |`))
    expect(vistos.every((x) => x > 0)).toBe(true)
    expect(vistos).toEqual([...vistos].sort((a, b) => a - b))
  })

  it('el orden depende de la semilla y trae los quince', () => {
    expect(orden(1)).toEqual(orden(1))
    expect(orden(1)).not.toEqual(orden(2))
    expect([...orden(1)].sort()).toEqual(SERVICIOS.map((s) => s.id).sort())
  })

  it('el esquema no da instrucciones: todas van en el mensaje', () => {
    const e = JSON.stringify(esquema(turno(EJS[1], EJS[0].reparto, EJS[0].reparto)))
    expect(e).not.toMatch(/description/)
    expect(e).not.toMatch(/transporte|hecho-del-ejercicio/)
    expect(VERSION_CONSIGNA).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('lo que se le acepta', () => {
  const t = turno(EJS[1], EJS[0].reparto, EJS[0].reparto)
  type Fila = { servicio: string; euros: number; motivo: string; frase: string }
  const filas = (): Fila[] =>
    (Object.keys(t.base) as ServicioId[]).map((servicio) => ({
      servicio,
      euros: Math.round(t.base[servicio]! / 100),
      motivo: 'sin-cambios',
      frase: 'Se queda como estaba.',
    }))
  const con = (f: (x: Fila[]) => void) => {
    const x = filas()
    f(x)
    return lee(JSON.stringify({ reparto: x }), t)
  }
  const errores = (r: ReturnType<typeof lee>) => (r.ok === false ? r.errores.join('\n') : '')

  it('un reparto bueno, con sus motivos y sus frases', () => {
    const r = con(() => {})
    if (r.ok === false) throw new Error(r.errores.join())
    expect(Object.values(r.aplicado.reparto as Reparto).reduce((a, b) => a + b, 0)).toBe(t.bolsa)
    expect(r.motivos.deporte).toBe('sin-cambios')
    expect(r.frases.deporte).toBe('Se queda como estaba.')
  })

  it('dice de una vez todo lo que está mal', () => {
    const e = errores(
      con((x) => {
        x[1] = { ...x[0] }
        x[2].motivo = 'porque sí'
        x[3].frase = '  '
        x[4].euros = 1.5
      }),
    )
    expect(e).toMatch(/repetid/)
    expect(e).toMatch(/falta/)
    expect(e).toMatch(/porque sí/)
    expect(e).toMatch(/frase/)
    expect(e).toMatch(/euros enteros/)
  })

  it('«sin-cambios» no vale para un cambio de más del 1 %', () => {
    const e = errores(
      con((x) => {
        const g = x.find((f) => f.servicio === 'gobierno')!
        const d = x.find((f) => f.servicio === 'deporte')!
        const n = Math.round(d.euros * 0.05)
        d.euros += n
        g.euros -= n
      }),
    )
    expect(e).toMatch(/deporte: .*sin-cambios/)
  })

  it('no se atraganta con lo que no es JSON ni con otra forma', () => {
    expect(errores(lee('Claro, aquí va:', t))).toMatch(/JSON/)
    for (const raro of ['null', '[]', '{}', '{"reparto":5}', '{"reparto":[null,3]}'])
      expect(errores(lee(raro, t)), raro).not.toBe('')
  })

  it('un hecho que ese ejercicio no tiene no es un motivo', () => {
    expect(MOTIVOS).toContain('hecho-del-ejercicio')
    expect(errores(con((x) => (x[0].motivo = 'hecho-del-ejercicio')))).toMatch(
      /hecho-del-ejercicio/,
    )
  })
})

describe('los reparos a una frase', () => {
  const mira = (frase: string, cifras: number[] = [], d: OfficialsDoc | null = doc) =>
    reparosDeFrase(frase, { cifras, doc: d })

  it('una frase llana no tiene ninguno', () => {
    expect(mira('Refuerza el servicio ahora que hay más habitantes.')).toEqual([])
  })
  it.each([
    ['cifra', 'Sube 45.000 € para compensar.'],
    ['cifra', 'Crece un 12 % sobre el año pasado.'],
    ['anio', 'Vuelve al nivel de 2019.'],
    ['palabra', 'Así se gasta mejor.'],
    ['palabra', 'Es un ahorro claro.'],
    ['municipio', 'En Riba-roja hacen falta más parques.'],
    ['municipio', 'Ribarroja necesita más limpieza.'],
    ['municipio', 'En ribarroja hace falta.'],
    ['nombre', 'Como han hecho Paterna y Manises.'],
    ['nombre', 'Se limpia el barranco del Poyo.'],
    ['palabra', 'Se acaba el despilfarro.'],
    ['palabra', 'Es más eficiente.'],
    ['palabra', 'Mejora la movilidad.'],
    ['partido', 'Lo que quería el psoe.'],
    ['partido', 'Como el gobierno socialista.'],
    ['ley', 'Se mantiene lo que exige la ley.'],
    ['ley', 'Se cubre sin dejar lo obligatorio.'],
    ['ley', 'Sin dejar de cumplir lo obligado.'],
    ['hecho', 'Se reparan los cauces dañados por la inundación.'],
    ['hecho', 'La pandemia deja a familias sin ingresos.'],
    ['hecho', 'Las restricciones reducen la actividad.'],
    ['partido', 'Como pedía el PSOE.'],
    ['cargo', 'Lo pidió Raga.'],
  ])('marca %s: «%s»', (que, frase) => expect(mira(frase)).toContain(que))

  it('una mayúscula de principio de frase no es un nombre', () => {
    expect(mira('Se mantiene. Otros servicios van por delante.')).toEqual([])
  })
  it('una cifra que se le dio no se marca', () => {
    expect(mira('Parte de 1.269.000 €.', [1_269_000])).toEqual([])
    expect(mira('Parte de 1.269.000 €.', [1_269_001])).toEqual(['cifra'])
  })
  it('si no se sabe quién es cargo, se marca todo', () => {
    expect(mira('Una frase cualquiera.', [], null)).toContain('cargo')
  })
})

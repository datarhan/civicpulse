import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { construirIndicadoresMunicipales } from '../src/scraper/indicadores-friccion'
import { leerIndicadorMunicipal } from '../src/scraper/indicador-lectura'

const publicado = JSON.parse(
  readFileSync(join(__dirname, '..', 'public/data/cuenta-413.json'), 'utf8'),
)
type Fichero = typeof publicado
const con = (cuenta413: Fichero | undefined) =>
  construirIndicadoresMunicipales({ tenders: {}, budgetExecution: {}, cuenta413 }).find(
    (i) => i.id === 'pendiente-de-aplicar',
  )
const variante = (cambia: (f: Fichero) => void): Fichero => {
  const f = structuredClone(publicado)
  cambia(f)
  return f
}

describe('indicador «pendiente-de-aplicar»', () => {
  it('es el último cierre, por habitante, con sus dos magnitudes', () => {
    const i = con(publicado)!
    const c = publicado.cierres.at(-1)
    expect(i).toMatchObject({ panel: 'gestion', periodo: String(c.anio), formato: 'euros' })
    expect(i.numerador).toMatchObject({ valor: c.euros, estado: 'declarado' })
    expect(i.denominador.valor).toBe(publicado.municipio.poblacion)
    expect(i.valor).toBeCloseTo(c.euros / publicado.municipio.poblacion, 9)
    expect(i.pares).toMatchObject({ n: c.reparto.n, percentil: c.percentil })
  })

  it('la serie sólo lleva cierres: un trimestre no entra', () => {
    expect(con(publicado)!.serie!.map((p) => p.periodo)).toEqual(
      publicado.cierres.map((c: { anio: number }) => String(c.anio)),
    )
  })

  it('dice lo que la cifra no prueba, y nunca la llama gasto ni impago', () => {
    const i = con(publicado)!
    const lectura = leerIndicadorMunicipal(i)
    const prosa = [i.etiqueta, i.descripcion, lectura.como, ...i.caveats].join(' ')
    expect(prosa).toMatch(/no prueba/)
    expect(prosa).toMatch(/no se comparan/)
    expect(prosa).not.toMatch(
      /\b(gastad[oa]s?|impagad[oa]s?|facturas? en el caj[oó]n|deuda oculta)\b/i,
    )
    expect(lectura.como).not.toBe('Es una medida de proceso, no de coste ni de resultado.')
  })

  it('con el último cierre en «saldo negativo» no publica el del año anterior como si fuera éste', () => {
    const f = variante((x) => {
      Object.assign(x.cierres.at(-1), {
        estado: 'saldo-negativo',
        euros: null,
        porHabitante: null,
        percentil: null,
      })
    })
    const i = con(f)!
    expect(i.valor).toBeNull()
    expect(i.numerador.valor).toBeNull()
    expect(i.pares).toBeUndefined()
    expect(i.serie!.map((p) => p.periodo)).not.toContain(i.periodo)
    expect(i.caveats.join(' ')).toMatch(/saldo negativo/)
  })

  it('un cero declarado es un cero, no una ausencia', () => {
    const i = con(variante((x) => Object.assign(x.cierres.at(-1), { euros: 0, porHabitante: 0 })))!
    expect(i.valor).toBe(0)
    expect(i.numerador.estado).toBe('declarado')
  })

  it('un trimestre sin importe se cuenta con palabras', () => {
    const i = con(
      variante((x) =>
        Object.assign(x.trimestres.at(-1), { estado: 'saldo-negativo', euros: null }),
      ),
    )!
    expect(i.caveats.join(' ')).toMatch(/2026[^.]*saldo negativo/)
    expect(i.caveats.join(' ')).not.toMatch(/null|undefined|NaN/)
  })

  it('si el cuarto trimestre coincide con el cierre, no dice que sean dos cifras', () => {
    const i = con(
      variante((x) => {
        const euros = x.cierres.at(-1).euros
        const t4 = `${x.cierres.at(-1).anio}-T4`
        Object.assign(
          x.trimestres.find((t: { periodo: string }) => t.periodo === t4),
          { euros },
        )
      }),
    )!
    expect(i.caveats.join(' ')).not.toMatch(/dos cifras|diferencia/)
  })

  it('no resume como bajada seguida una serie que se dobló por el camino', () => {
    expect(leerIndicadorMunicipal(con(publicado)!).avisos).toContain(
      'El máximo de la serie es 2023: 2025 queda un 72 % por debajo de ese año y un 44 % por debajo de 2022.',
    )
  })

  it('las dos cifras del 31 de diciembre van juntas y dicen cuál se usa', () => {
    const c = con(publicado)!.caveats.join(' ')
    expect(c).toMatch(/dos cifras: 209\.743\s€ .* y 607\.769\s€ en la liquidación/)
    expect(c).toMatch(/no explica la diferencia/)
  })

  it('sin el fichero no se emite: un hueco no es un cero', () => {
    expect(con(undefined)).toBeUndefined()
  })
})

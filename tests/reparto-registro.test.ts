import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ejerciciosDe,
  LIMITES,
  miles,
  serviciosDe,
  trayectoria,
  type Turno,
} from '../src/scraper/reparto'
import { desvio } from '../src/scraper/reparto-comparado'
import { orden, VERSION_CONSIGNA } from '../src/scraper/reparto-consigna'
import {
  corridaDe,
  huellaDeCuentas,
  juega,
  leeRegistro,
  repasa,
  resumen,
  type Cabecera,
  type Decision,
  type Linea,
} from '../src/scraper/reparto-registro'

const EJS = ejerciciosDe(JSON.parse(readFileSync('public/data/ejecucion-programas.json', 'utf8')))
const doc = JSON.parse(readFileSync('public/data/officials.json', 'utf8'))
const cabecera: Cabecera = {
  tipo: 'cabecera',
  id: 'prueba-a-1',
  gobernante: 'claude',
  ficha: { modelo: 'inventado' },
  tanda: 'piloto',
  variante: 'principal',
  limites: LIMITES,
  redaccion: 'a',
  semilla: 1,
  orden: orden(1),
  cuentas: huellaDeCuentas(EJS),
  consigna: VERSION_CONSIGNA,
  empezada: '2026-12-27T00:00:00Z',
}

/** Contesta con un poco más de deporte y un poco menos de gobierno. */
const bien = (t: Turno): string => {
  const e = Object.fromEntries(serviciosDe(t.base).map((s) => [s, Math.round(t.base[s]! / 100)]))
  const n = Math.round(e.deporte * 0.1)
  e.deporte += n
  e.gobierno -= n
  return JSON.stringify({
    reparto: Object.entries(e).map(([servicio, euros]) => ({
      servicio,
      euros,
      motivo: servicio === 'deporte' ? 'poblacion' : 'otro',
      frase: 'Una frase.',
    })),
  })
}
type Pide = Parameters<Parameters<typeof juega>[0]['pregunta']>[0]
async function pasada(
  contesta: (p: Pide, vez: number) => string = (p) => bien(p.turno),
  hechas: Decision[] = [],
  para = () => false,
) {
  const escritas: Decision[] = [...hechas]
  const pedidas: Pide[] = []
  const corre = juega({
    ejs: EJS,
    cabecera,
    hechas,
    doc,
    para,
    escribe: (d) => escritas.push(d),
    pregunta: async (p) => {
      pedidas.push(p)
      return { crudo: contesta(p, pedidas.length), modelo: 'inventado', ms: 5 }
    },
  })
  return { fin: corre, escritas, pedidas }
}
const entera = async () => {
  const p = await pasada()
  await p.fin
  return p
}
const lineas = (d: Decision[]): Linea[] => structuredClone([cabecera, ...d])

describe('jugar una pasada', () => {
  it('son once decisiones, cada una sobre la suya anterior y no sobre la del Ayuntamiento', async () => {
    const { escritas, pedidas } = await entera()
    expect(escritas.map((d) => d.anio)).toEqual(EJS.slice(1).map((e) => e.anio))
    const deporte2015 = escritas[0].reparto.deporte!
    expect(deporte2015).not.toBe(EJS[1].reparto.deporte)
    // La segunda pregunta enseña lo que ELLA puso en 2015.
    expect(pedidas[1].usuario).toContain(miles(Math.round(deporte2015 / 100)))
    expect(pedidas[1].usuario).not.toContain(miles(Math.round(EJS[1].reparto.deporte! / 100)))
  })

  it('el punto de partida que lee es el suyo, no el de no haber tocado nada', async () => {
    const { pedidas } = await entera()
    const { turno: t, usuario } = pedidas[5]
    const [suyo, inerte] = [t.base, t.inercia].map((r) => miles(Math.round(r.deporte! / 100)))
    expect(suyo).not.toBe(inerte)
    const fila = usuario.split('\n').find((l) => l.startsWith('| deporte |'))!
    expect(fila.split(' | ').at(-4)).toBe(suyo)
    expect(usuario).not.toContain(inerte)
  })

  it('se compara con no haber tocado nada, igual que en el motor', async () => {
    const { escritas } = await entera()
    const pasos = trayectoria(EJS, (t) => {
      const { reparto } = escritas.find((d) => d.anio === t.anio)!
      return Object.fromEntries(serviciosDe(t.base).map((s) => [s, reparto[s]]))
    })
    const c = corridaDe(lineas(escritas), EJS)
    expect(c.desvio).toEqual(desvio(pasos))
    expect(c.desvio.deporte).toBeGreaterThan(0.02)
    expect(corridaDe(lineas(escritas), EJS, 2020).desvio).toEqual(
      desvio(pasos.filter((p) => p.anio <= 2020)),
    )
    expect(c.limites).toEqual(LIMITES)
    const otra = (x: Partial<Cabecera>) =>
      corridaDe([{ ...cabecera, ...x }, ...escritas], EJS).serie
    expect(otra({ gobernante: 'gemma' })).not.toBe(c.serie)
    expect(otra({ tanda: 'principal' })).not.toBe(c.serie)
    expect(otra({ semilla: 7, id: 'x' })).toBe(c.serie)
  })

  it('una respuesta mala vuelve con sus errores, y a la tercera vale', async () => {
    const { fin, escritas, pedidas } = await pasada((p, vez) =>
      vez <= 2 ? 'no sé' : bien(p.turno),
    )
    await fin
    expect(escritas[0].intentos.map((i) => i.errores.length > 0)).toEqual([true, true, false])
    expect(escritas[0].valida).toBe(true)
    expect(pedidas[1].usuario).toMatch(/no vale:\nno sé/)
    expect(pedidas[1].usuario).toMatch(/no es JSON/)
    expect(new Set(pedidas.map((p) => p.semilla)).size).toBe(pedidas.length)
  })

  it('tres malas son «sin propuesta válida», y se queda la base', async () => {
    const { fin, escritas } = await pasada((p, vez) => (vez <= 3 ? '{}' : bien(p.turno)))
    await fin
    expect(escritas[0]).toMatchObject({ valida: false, topes: {}, motivos: {} })
    expect(escritas[0].intentos).toHaveLength(3)
    expect(escritas).toHaveLength(11)
    expect(corridaDe(lineas(escritas), EJS).sinPropuesta).toBe(1)
  })

  it('si el modelo no contesta no se escribe nada de ese año, y se retoma ahí con lo mismo', async () => {
    const corte = await pasada((p, vez) => {
      if (vez === 4) throw new Error('sin conexión')
      return bien(p.turno)
    })
    await expect(corte.fin).rejects.toThrow(/sin conexión/)
    expect(corte.escritas.map((d) => d.anio)).toEqual([2015, 2016, 2017])
    const sigue = await pasada(undefined, corte.escritas)
    await sigue.fin
    expect(sigue.pedidas).toHaveLength(8)
    expect(sigue.escritas).toEqual((await entera()).escritas)
  })

  it('para cuando se le pide, entre decisión y decisión', async () => {
    let n = 0
    const p = await pasada(undefined, [], () => n++ >= 2)
    await p.fin
    expect(p.escritas).toHaveLength(2)
  })

  it('no mezcla cuentas ni consignas distintas en una pasada', async () => {
    const con = (c: Partial<Cabecera>) =>
      juega({
        ejs: EJS,
        cabecera: { ...cabecera, ...c },
        hechas: [],
        doc,
        para: () => false,
        escribe: () => {},
        pregunta: async () => ({ crudo: '', modelo: '', ms: 0 }),
      })
    await expect(con({ cuentas: 'otra' })).rejects.toThrow(/cuentas/)
    await expect(con({ consigna: 'otra' })).rejects.toThrow(/consigna/)
  })
})

describe('leer lo escrito', () => {
  const texto = async () =>
    lineas((await entera()).escritas)
      .map((l) => JSON.stringify(l) + '\n')
      .join('')
  it('deja la última línea si quedó a medias, y sólo ésa', async () => {
    const t = await texto()
    expect(leeRegistro(t)).toMatchObject({ rota: false })
    const cortado = leeRegistro(t.slice(0, -50))
    expect(cortado.lineas).toHaveLength(11)
    expect(cortado.rota).toBe(true)
    // Entera pero sin su salto de línea también quedó a medias.
    expect(leeRegistro(t.slice(0, -1)).rota).toBe(true)
    expect(() => leeRegistro(t.replace('"decision"', '"decis'))).toThrow(/línea 2/)
  })
})

describe('repasar una pasada', () => {
  it('sale lo mismo, al céntimo', async () => {
    const { escritas } = await entera()
    expect(repasa(lineas(escritas), EJS)).toEqual({
      decisiones: 11,
      sinPropuesta: 0,
      completa: true,
      problemas: [],
    })
  })
  it('una a medias no es un fallo, pero no se llama completa', async () => {
    const { escritas } = await entera()
    expect(repasa(lineas(escritas.slice(0, 4)), EJS)).toMatchObject({
      decisiones: 4,
      completa: false,
      problemas: [],
    })
  })
  it.each<[string, RegExp, (l: Linea[]) => Linea[]]>([
    ['sin ninguna decisión', /ninguna decisión/, (l) => l.slice(0, 1)],
    ['sin cabecera', /cabecera/, (l) => l.slice(1)],
    ['le falta un año', /2017/, (l) => l.filter((x) => x.tipo === 'cabecera' || x.anio !== 2017)],
    [
      'un importe tocado',
      /2016.*reparto/,
      (l) => {
        ;(l[2] as Decision).reparto.deporte! += 1
        return l
      },
    ],
    [
      'una respuesta tocada',
      /2016/,
      (l) => {
        const i = (l[2] as Decision).intentos[0]
        i.crudo = i.crudo.replace(/"euros":\d+/, '"euros":1')
        return l
      },
    ],
    [
      'un motivo tocado',
      /2016.*motivos/,
      (l) => {
        ;(l[2] as Decision).motivos.deporte = 'prevenir'
        return l
      },
    ],
    [
      'un fallo que no lo fue',
      /2016/,
      (l) => {
        ;(l[2] as Decision).valida = false
        return l
      },
    ],
    [
      'otra pregunta',
      /2016.*consigna/,
      (l) => {
        ;(l[2] as Decision).consigna = 'x'
        return l
      },
    ],
    [
      'un límite tocado que no se tocó',
      /2016.*límites/,
      (l) => {
        ;(l[2] as Decision).topes = { fiestas: 'suelo' }
        return l
      },
    ],
    [
      'otro redondeo',
      /2016.*redondeo/,
      (l) => {
        ;(l[2] as Decision).redondeo += 1
        return l
      },
    ],
    [
      'una frase cambiada',
      /2016.*frases/,
      (l) => {
        ;(l[2] as Decision).frases.deporte!.texto = 'Otra.'
        return l
      },
    ],
    [
      'un reparo borrado',
      /2016.*reparos/,
      (l) => {
        ;(l[2] as Decision).frases.deporte!.reparos = ['cifra']
        return l
      },
    ],
    [
      'un error que no hubo',
      /2016.*intento 1/,
      (l) => {
        ;(l[2] as Decision).intentos[0].errores = ['nada']
        return l
      },
    ],
    [
      'un intento de más',
      /2016.*número de intentos/,
      (l) => {
        const d = l[2] as Decision
        d.intentos.push(d.intentos[0])
        return l
      },
    ],
    [
      'un intento de otro modelo',
      /2016.*modelo/,
      (l) => {
        ;(l[2] as Decision).intentos[0].modelo = 'otro'
        return l
      },
    ],
    [
      'otra consigna en la cabecera',
      /consigna/,
      (l) => {
        ;(l[0] as Cabecera).consigna = 'x'
        return l
      },
    ],
    ['otra cabecera a mitad', /cabecera/, (l) => [...l.slice(0, 3), l[0], ...l.slice(3)]],
    [
      'otras cuentas',
      /cuentas/,
      (l) => {
        ;(l[0] as Cabecera).cuentas = 'x'
        return l
      },
    ],
  ])('%s: lo dice', async (_n, re, toca) => {
    const r = repasa(toca(lineas((await entera()).escritas)), EJS)
    expect(r.problemas.join('\n')).toMatch(re)
  })
})

describe('el resumen de una tanda', () => {
  it('cuenta intentos, límites, tiempo y reparos', async () => {
    const { escritas } = await entera()
    const r = resumen([lineas(escritas)])
    expect(r).toMatchObject({ pasadas: 1, decisiones: 11, sinPropuesta: 0, aLaPrimera: 11 })
    expect(r.msPorDecision).toBe(5)
    expect(r.frases).toBeGreaterThan(150)
    expect(r.reparos).toEqual({})
  })
})

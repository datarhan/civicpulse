import { describe, expect, it } from 'vitest'

import {
  CAMPOS_PROHIBIDOS as PROHIBIDOS_FICHA,
  CLAVES_MINISTERIO,
  RESPONDENTES,
} from '../src/scraper/eficiencia-finding'
import { CAMPOS_PROHIBIDOS as PROHIBIDOS_RESULTADO } from '../src/scraper/resultados'
import {
  MINIMO_CITA,
  ReplicaRechazada,
  cotejarReplicas,
  incorporarReplica,
  validarReplicas,
  type PeticionReplica,
} from '../src/scraper/resultado-replica'

/**
 * La réplica a un resultado de /eficiencia: el esquema, lo que la orden acepta y
 * lo que la comprobación distingue. Sin ficheros: la orden y la guarda, lanzadas
 * de verdad, están en resultado-replica-cli.test.ts.
 */
const CITA = 'El dato de este año incluye dos obras que ya están terminadas.'
const PANEL = {
  indicadores: [{ id: 'svc-agua' }, { id: 'svc-biblio' }, { id: 'svc-calles' }],
  resultados: {
    items: [
      {
        id: 'nitrato',
        servicioRelacionado: 'svc-agua',
        periodo: '2025',
        serie: [{ anio: 2023 }, { anio: 2025 }],
      },
      { id: 'prestatarios', servicioRelacionado: 'svc-biblio', periodo: '2024', serie: [] },
      { id: 'visitas', servicioRelacionado: 'svc-biblio', periodo: '2024', serie: [] },
    ],
  },
}
/** Un respondente con lo que su clase exige: el ministerio, cuál. */
const quien = (from: string) => ({
  from,
  ...(from === 'ministerio' ? { ministerio: CLAVES_MINISTERIO[0] } : {}),
})
const item = (extra: Record<string, unknown> = {}) => ({
  servicioId: 'svc-agua',
  resultadoId: 'nitrato',
  from: RESPONDENTES[0],
  quote: CITA,
  receivedAt: '2027-01-10',
  periodo: '2025',
  ...extra,
})
const snap = (items: unknown[] = [item()], extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  updatedAt: '2027-01-11T09:00:00.000Z',
  items,
  ...extra,
})
const sin = (o: Record<string, unknown>, clave: string) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== clave))

describe('validarReplicas', () => {
  it('acepta cada respondente del enum y devuelve la cita entera, con sus saltos', () => {
    const quote = `${CITA}\n\n${'Segundo párrafo de la respuesta. '.repeat(100)}fin`
    for (const from of RESPONDENTES) {
      const v = validarReplicas(
        snap([
          item({ ...quien(from), quote, sourceUrl: 'https://ejemplo.test/nota', periodo: '2025' }),
        ]),
      )
      expect(v.items).toEqual([
        item({ ...quien(from), quote, sourceUrl: 'https://ejemplo.test/nota', periodo: '2025' }),
      ])
    }
  })

  it('sin réplicas también es un fichero válido', () => {
    expect(validarReplicas(snap([])).items).toEqual([])
  })

  it('los campos opcionales, si faltan, no aparecen', () => {
    expect(Object.keys(validarReplicas(snap()).items[0]).sort()).toEqual(
      ['from', 'periodo', 'quote', 'receivedAt', 'resultadoId', 'servicioId'].sort(),
    )
  })

  it('rechaza cada campo prohibido de las dos familias', () => {
    const todos = [...new Set([...PROHIBIDOS_FICHA, ...PROHIBIDOS_RESULTADO])]
    expect(todos.length).toBeGreaterThan(PROHIBIDOS_FICHA.length)
    for (const campo of todos) {
      expect(() => validarReplicas(snap([item({ [campo]: null })])), campo).toThrow(
        new RegExp(`${campo}.*personas`),
      )
      expect(() => validarReplicas(snap([item()], { [campo]: 'x' })), campo).toThrow(campo)
    }
  })

  it('rechaza cualquier clave que no sea del esquema, en la fila y arriba', () => {
    for (const campo of ['valoracion', 'nombre', 'requiresHumanApproval', 'nota']) {
      expect(() => validarReplicas(snap([item({ [campo]: 'x' })])), campo).toThrow(campo)
      expect(() => validarReplicas(snap([item()], { [campo]: 'x' })), campo).toThrow(campo)
    }
  })

  it.each([
    ['un fichero que no es objeto', null, /objeto/],
    ['una lista suelta', [], /objeto/],
    ['otra versión', snap([], { schemaVersion: 2 }), /schemaVersion/],
    ['sin updatedAt', sin(snap(), 'updatedAt'), /updatedAt/],
    ['updatedAt ilegible', snap([], { updatedAt: 'ayer' }), /updatedAt/],
    ['sin items', sin(snap(), 'items'), /items/],
    ['una fila que no es objeto', snap(['x']), /items\[0\]/],
    ['sin servicio', snap([sin(item(), 'servicioId')]), /servicioId/],
    ['servicio en blanco', snap([item({ servicioId: ' ' })]), /servicioId/],
    ['sin resultado', snap([sin(item(), 'resultadoId')]), /resultadoId/],
    ['un respondente de fuera', snap([item({ from: 'alcaldia' })]), /from.*instituciones/],
    ['sin cita', snap([sin(item(), 'quote')]), /quote/],
    ['cita corta', snap([item({ quote: 'x'.repeat(MINIMO_CITA - 1) })]), /quote/],
    ['cita de espacios', snap([item({ quote: ' '.repeat(80) })]), /quote/],
    ['un enlace que no es http', snap([item({ sourceUrl: 'javascript:alert(1)' })]), /sourceUrl/],
    ['un enlace vacío', snap([item({ sourceUrl: '' })]), /sourceUrl/],
    ['un enlace nulo', snap([item({ sourceUrl: null })]), /sourceUrl/],
    ['sin fecha', snap([sin(item(), 'receivedAt')]), /receivedAt/],
    ['fecha con hora', snap([item({ receivedAt: '2027-01-10T10:00:00Z' })]), /receivedAt/],
    ['un día que no existe', snap([item({ receivedAt: '2027-02-30' })]), /receivedAt/],
    ['sin periodo', snap([sin(item(), 'periodo')]), /periodo.*obligatorio/],
    ['periodo vacío', snap([item({ periodo: '' })]), /periodo/],
    ['dos réplicas al mismo resultado', snap([item(), item({ from: RESPONDENTES[1] })]), /repetid/],
  ])('rechaza %s', (_que, raw, motivo) => {
    expect(() => validarReplicas(raw)).toThrow(motivo)
  })

  it('la de un ministerio dice cuál, de la lista cerrada, y ninguna otra lo lleva', () => {
    for (const ministerio of CLAVES_MINISTERIO)
      expect(
        validarReplicas(snap([item({ from: 'ministerio', ministerio })])).items[0].ministerio,
      ).toBe(ministerio)
    // «toString» lo tiene cualquier objeto; el nombre oficial es texto libre.
    for (const malo of [undefined, null, '', 'Ministerio de Hacienda', 'toString', 'defensa'])
      expect(
        () => validarReplicas(snap([item({ from: 'ministerio', ministerio: malo })])),
        String(malo),
      ).toThrow(/ministerio.*dice cuál.*npm run resultado-reply -- svc-agua nitrato/)
    for (const from of RESPONDENTES.filter((r) => r !== 'ministerio'))
      for (const ministerio of [CLAVES_MINISTERIO[0], null])
        expect(() => validarReplicas(snap([item({ from, ministerio })])), from).toThrow(
          /sólo la réplica de un ministerio/,
        )
  })

  it('dos resultados del mismo servicio no son un duplicado', () => {
    const dos = ['prestatarios', 'visitas'].map((resultadoId) =>
      item({ servicioId: 'svc-biblio', resultadoId }),
    )
    expect(validarReplicas(snap(dos)).items).toHaveLength(2)
  })
})

describe('incorporarReplica', () => {
  const AHORA = new Date('2027-01-11T09:00:00.000Z')
  const peticion = (extra: Partial<PeticionReplica> = {}): PeticionReplica => ({
    servicioId: 'svc-agua',
    resultadoId: 'nitrato',
    from: RESPONDENTES[0],
    quote: CITA,
    receivedAt: '2027-01-10',
    periodo: '2025',
    ...extra,
  })
  const codigoDe = (f: () => unknown) => {
    try {
      f()
    } catch (e) {
      if (e instanceof ReplicaRechazada) return { codigo: e.codigo, mensaje: e.message }
      throw e
    }
    return null
  }

  it('sin fichero previo crea el snapshot, con el periodo que contesta', () => {
    const { snapshot, sustituida } = incorporarReplica(null, PANEL, peticion(), AHORA)
    expect(sustituida).toBeNull()
    expect(snapshot).toEqual(snap([item({ periodo: '2025' })]))
  })

  it('el periodo es el que contestó la institución, no el de hoy en el panel', () => {
    const { replica } = incorporarReplica(null, PANEL, peticion({ periodo: '2023' }), AHORA)
    expect(replica.periodo).toBe('2023')
  })

  it('sin periodo, o con uno que el resultado no tiene, se niega y dice los que hay', () => {
    for (const periodo of [undefined, '', '2024']) {
      const r = codigoDe(() => incorporarReplica(null, PANEL, peticion({ periodo }), AHORA))
      expect(r?.codigo).toBe(2)
      expect(r?.mensaje).toContain('--periodo')
      expect(r?.mensaje).toContain('2023, 2025')
    }
  })

  it('«hoy» es el día de aquí, no el de UTC', () => {
    // Las 23:30 UTC del 10 de enero ya son el 11 en Madrid.
    const noche = new Date('2027-01-10T23:30:00.000Z')
    const recibida = (receivedAt: string) => () =>
      incorporarReplica(null, PANEL, peticion({ receivedAt }), noche)
    expect(recibida('2027-01-11')).not.toThrow()
    expect(codigoDe(recibida('2027-01-12'))?.mensaje).toMatch(/futur/)
  })

  it('una nueva sustituye a la del mismo resultado y deja las demás', () => {
    const otra = item({ servicioId: 'svc-biblio', resultadoId: 'visitas' })
    const previo = validarReplicas(snap([item(), otra]))
    const quote = 'Una segunda respuesta, distinta de la primera.'
    const { snapshot, sustituida } = incorporarReplica(previo, PANEL, peticion({ quote }), AHORA)
    expect(sustituida?.quote).toBe(CITA)
    expect(snapshot.items).toHaveLength(2)
    expect(snapshot.items).toContainEqual(otra)
    expect(snapshot.items.find((r) => r.resultadoId === 'nitrato')?.quote).toBe(quote)
    // No toca el que recibió.
    expect(previo.items[0].quote).toBe(CITA)
  })

  it('sólo quita los espacios de los extremos de la cita', () => {
    const { snapshot } = incorporarReplica(
      null,
      PANEL,
      peticion({ quote: `\n  Primera línea.\n\n  Segunda línea, sangrada.  \n` }),
      AHORA,
    )
    expect(snapshot.items[0].quote).toBe('Primera línea.\n\n  Segunda línea, sangrada.')
  })

  it.each([
    ['un respondente de fuera', { from: 'alcaldia' }, 2, /instituciones/],
    ['un ministerio sin decir cuál', { from: 'ministerio' }, 2, /dice cuál.*hacienda/],
    ['un ministerio de fuera', { from: 'ministerio', ministerio: 'x' }, 2, /«x» no está/],
    ['un ayuntamiento con ministerio', { ministerio: 'sanidad' }, 2, /sólo la réplica/],
    ['una cita corta', { quote: `  ${'x'.repeat(MINIMO_CITA - 1)}  ` }, 2, /20 caracteres/],
    ['un enlace que no lo es', { sourceUrl: 'nota.pdf' }, 2, /http/],
    ['una fecha imposible', { receivedAt: '2027-02-30' }, 2, /fecha/],
    ['una fecha futura', { receivedAt: '2027-01-12' }, 2, /futur/],
    ['un servicio que no existe', { servicioId: 'svc-otro' }, 1, /svc-otro.*svc-agua/s],
    ['un resultado que no existe', { resultadoId: 'ph' }, 1, /ph.*nitrato/s],
    ['un resultado de otro servicio', { resultadoId: 'visitas' }, 1, /visitas/],
    ['un servicio sin resultados', { servicioId: 'svc-calles' }, 1, /ningún resultado/],
  ])('se niega ante %s', (_que, extra, codigo, motivo) => {
    const r = codigoDe(() => incorporarReplica(null, PANEL, peticion(extra), AHORA))
    expect(r?.codigo).toBe(codigo)
    expect(r?.mensaje).toMatch(motivo)
  })

  it('un panel que no se deja leer no es «ese servicio no existe»', () => {
    for (const panel of [null, {}, { indicadores: [], resultados: { items: [] } }])
      expect(() => incorporarReplica(null, panel, peticion(), AHORA)).toThrow(/no pude leer/)
  })
})

describe('cotejarReplicas', () => {
  it('separa la que casa, la que casa con otro periodo y la que ya no tiene resultado', () => {
    const { vivas, huerfanas } = cotejarReplicas(
      validarReplicas(
        snap([
          item({ periodo: '2025' }),
          item({ servicioId: 'svc-biblio', resultadoId: 'visitas', periodo: '2023' }),
          item({ servicioId: 'svc-biblio', resultadoId: 'retirado' }),
          // El resultado existe, pero ya no cuelga de ese servicio.
          item({ servicioId: 'svc-calles', resultadoId: 'prestatarios' }),
        ]),
      ),
      PANEL,
    )
    expect(vivas.map((v) => [v.replica.resultadoId, v.periodoActual, v.otroPeriodo])).toEqual([
      ['nitrato', '2025', false],
      ['visitas', '2024', true],
    ])
    expect(huerfanas.map((h) => h.resultadoId)).toEqual(['retirado', 'prestatarios'])
  })

  it('un resultado cuyo servicio ya no está en el panel tampoco se pinta: es huérfana', () => {
    const panel = { ...PANEL, indicadores: PANEL.indicadores.filter((i) => i.id !== 'svc-agua') }
    const { vivas, huerfanas } = cotejarReplicas(validarReplicas(snap()), panel)
    expect(vivas).toEqual([])
    expect(huerfanas).toHaveLength(1)
  })

  it('sin panel legible no hay cotejo: lanza', () => {
    expect(() => cotejarReplicas(validarReplicas(snap()), {})).toThrow(/no pude leer/)
  })
})

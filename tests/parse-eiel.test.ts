import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ESTADOS_POR_TABLA,
  GRADOS_VALORADOS,
  ROTULO_ESTADO,
  TABLAS_EIEL,
  TIPOS_VIARIO,
  TITULARES,
  TITULAR_MUNICIPAL,
  agregarAlumbrado,
  agregarEquipamiento,
  agregarViario,
  huellaDeFase,
  parsePaginaEiel,
  type FilaAlumbrado,
  type FilaEquipamiento,
  type FilaViario,
  type PaginaEiel,
  type TablaEiel,
} from '../src/scraper/eiel'
import {
  CLAVE_DE_TABLA,
  HORAS_DE_AVANCE,
  IDS_EIEL,
  TABLAS_CON_RESULTADO,
  confirmarAvance,
  construirEiel,
  decidirEscritura,
  eielParaIndicadores,
  exigirAlgunDato,
  faltaLaLicencia,
  huellaDeSnapshot,
  licenciaComprobada,
  listaDeMalos,
  resultadosEiel,
  resultadosPublicables,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import { ANIO_BASE_MINIMO, cuestaConsigue, impreso } from '../src/scraper/cuesta-consigue'
import { conCausas, pedirEiel } from '../scripts/lib/eiel-fetch'
import { TABLA_EIEL_DE_SERVICIO } from '../src/scraper/eiel-servicios'
import {
  CAUSAL,
  DECLARADOS,
  validarResultados,
  type IndicadorResultado,
} from '../src/scraper/resultados'

/**
 * Doce páginas REALES de la Encuesta de Infraestructura y Equipamientos Locales
 * (EIEL) de Riba-roja (46/214), descargadas el 22-12-2026 y copiadas byte a
 * byte: una por tabla y fase.
 *
 * Los rótulos y dominios son los del manual (V.3, 28-03-2025) y del diccionario
 * de términos (31-03-2011) del ministerio. Trampas que este contrato fija:
 *
 *   · una fase vacía responde 200 con `content: []`: es «sin datos», nunca 0;
 *   · las travesías (`TR`) son tramos urbanos de carretera y van aparte;
 *   · `s_sola` es la PARCELA catastral, no lo valorado: se llevan las dos;
 *   · `calidad`, en alumbrado, es la calidad del servicio;
 *   · un nombre roto se retiene, y su fila sigue contando.
 */
type Fila = Record<string, unknown>
interface Crudo {
  last: boolean
  totalElements: number
  content: Fila[]
  [clave: string]: unknown
}

/** Cada llamada relee el fichero: alterar un crudo no toca el de otra prueba. */
const crudo = (tabla: TablaEiel, fase: number): Crudo =>
  JSON.parse(
    readFileSync(join(__dirname, 'fixtures', `eiel_${tabla}-${fase}_2026-12-22.json`), 'utf8'),
  )
const pagina = (tabla: TablaEiel, fase: number) => parsePaginaEiel(crudo(tabla, fase), tabla, fase)

/** El mismo crudo con unos campos cambiados en las filas que cumplen la condición. */
const conFilas = (j: Crudo, cumple: (f: Fila, i: number) => boolean, cambio: Fila): Crudo => ({
  ...j,
  content: j.content.map((f, i) => (cumple(f, i) ? { ...f, ...cambio } : f)),
})
const primera = (_f: Fila, i: number) => i === 0

const viario = (j: Crudo, fase = 2025) =>
  parsePaginaEiel(j, 'INFRAESTR_VIARIA', fase).filas as FilaViario[]
const parques = (j: Crudo, fase = 2025) =>
  parsePaginaEiel(j, 'PARQUE', fase).filas as FilaEquipamiento[]
const deportivas = (j: Crudo, fase = 2025) =>
  parsePaginaEiel(j, 'INSTAL_DEPORTIVA', fase).filas as FilaEquipamiento[]
const alumbrado = (j: Crudo, fase = 2025) =>
  parsePaginaEiel(j, 'ALUMBRADO', fase).filas as FilaAlumbrado[]

const suma = (r: Record<'B' | 'R' | 'M', number>) => r.B + r.R + r.M

describe('parsePaginaEiel', () => {
  it('mide algo: las cuatro tablas de 2025 traen filas', () => {
    expect(pagina('INFRAESTR_VIARIA', 2025).filas).toHaveLength(50)
    expect(pagina('PARQUE', 2025).filas).toHaveLength(129)
    expect(pagina('INSTAL_DEPORTIVA', 2025).filas).toHaveLength(21)
    expect(pagina('ALUMBRADO', 2025).filas).toHaveLength(28)
    for (const tabla of TABLAS_EIEL) {
      expect(pagina(tabla, 2025)).toMatchObject({ tabla, fase: 2025, estado: 'con-datos' })
    }
  })

  it('una fase vacía es sin-datos, nunca cero', () => {
    expect(pagina('PARQUE', 2026)).toEqual({
      tabla: 'PARQUE',
      fase: 2026,
      estado: 'sin-datos',
      filas: [],
    })
  })

  it('cada fila lleva lo que se mide y nada más de la fuente', () => {
    expect(viario(crudo('INFRAESTR_VIARIA', 2025))[0]).toEqual({
      ent: '0001',
      nucleo: '01',
      tipo: 'CA',
      estado: 'B',
      metros: 8476,
      viviendas: 0,
    })
    // `orden_parq` llega como número y `orden_instal` como texto con ceros.
    expect(parques(crudo('PARQUE', 2025))[0]).toEqual({
      ent: '0001',
      poblamiento: '01',
      orden: '1',
      nombre: 'ALCEDO',
      titular: 'MU',
      estado: 'B',
      m2Propia: 29300,
      m2Parcela: 29300,
    })
    expect(deportivas(crudo('INSTAL_DEPORTIVA', 2025))[0]).toEqual({
      ent: '0001',
      poblamiento: '04',
      orden: '001',
      nombre: 'CAMPO DE FUTBOL MOLINET',
      titular: 'MU',
      estado: 'B',
      m2Propia: 2554,
      m2Parcela: 4582,
    })
    expect(alumbrado(crudo('ALUMBRADO', 2025))[0]).toEqual({
      ent: '0001',
      nucleo: '01',
      calidad: 'B',
      puntos: 365,
    })
  })

  it('un nombre roto no se publica, y la fila cuenta', () => {
    const filas = parques(crudo('PARQUE', 2023), 2023)
    const rota = filas.find((f) => f.ent === '0002' && f.poblamiento === '01' && f.orden === '28')
    expect(rota).toBeDefined()
    expect(rota?.nombre).toBeNull()
    expect(filas).toHaveLength(129)
    expect(filas.filter((f) => f.nombre === null)).toHaveLength(1)
    expect(agregarEquipamiento(filas).nombresRetenidos).toBe(1)
    // En 2024 la fuente lo escribe bien: se publica tal cual.
    expect(
      parques(crudo('PARQUE', 2024), 2024).find(
        (f) => f.ent === '0002' && f.poblamiento === '01' && f.orden === '28',
      )?.nombre,
    ).toBe('PARQUE ESPARCIMIENTO CANINO LA MALLA')
  })

  it.each([
    ['sólo cifras', '7500'],
    ['vacío', ''],
    ['con el carácter de reemplazo', 'JARD\uFFFDN DE LA PE\uFFFDA'],
  ])('un nombre que no nombra (%s) es null, y la fila cuenta', (_n, nombre) => {
    const filas = parques(conFilas(crudo('PARQUE', 2025), primera, { nombre }))
    expect(filas[0].nombre).toBeNull()
    expect(filas).toHaveLength(129)
    expect(agregarEquipamiento(filas).nombresRetenidos).toBe(1)
  })

  it('un nombre legítimo con eñe y acentos sale intacto', () => {
    const nombre = 'JARDÍN DE LA PEÑA'
    const filas = parques(conFilas(crudo('PARQUE', 2025), primera, { nombre }))
    expect(filas[0].nombre).toBe(nombre)
    expect(agregarEquipamiento(filas).nombresRetenidos).toBe(0)
  })

  const roturas: [string, TablaEiel, (j: Crudo) => Crudo][] = [
    ['last: false', 'PARQUE', (j) => ({ ...j, last: false })],
    [
      'totalElements mayor que las filas',
      'PARQUE',
      (j) => ({ ...j, totalElements: j.content.length + 1 }),
    ],
    ['una página sin filas que dice tenerlas', 'PARQUE', (j) => ({ ...j, content: [] })],
    ['una fila truncada', 'PARQUE', (j) => conFilas(j, primera, { truncado: true })],
    ['una fila con mensajeError', 'PARQUE', (j) => conFilas(j, primera, { mensajeError: 'x' })],
    ['una fila con errorRegistroId', 'PARQUE', (j) => conFilas(j, primera, { errorRegistroId: 7 })],
    [
      'un estado que el diccionario no admite',
      'PARQUE',
      (j) => conFilas(j, primera, { estado: 'Z' }),
    ],
    [
      'un estado que sólo admite otra tabla',
      'PARQUE',
      (j) => conFilas(j, primera, { estado: 'NP' }),
    ],
    [
      'una calidad que el diccionario no admite',
      'ALUMBRADO',
      (j) => conFilas(j, primera, { calidad: 'Z' }),
    ],
    ['un titular que no se conoce', 'PARQUE', (j) => conFilas(j, primera, { titular: 'ZZ' })],
    [
      'un tipo de viario que no se conoce',
      'INFRAESTR_VIARIA',
      (j) => conFilas(j, primera, { tipo_infr: 'ZZ' }),
    ],
    ['una fila de otra fase', 'PARQUE', (j) => conFilas(j, primera, { fase: '2024' })],
    ['otro municipio', 'PARQUE', (j) => conFilas(j, primera, { mun: '215' })],
    ['el 214 de otra provincia', 'PARQUE', (j) => conFilas(j, primera, { prov: '03' })],
    [
      'una longitud que no es número',
      'INFRAESTR_VIARIA',
      (j) => conFilas(j, primera, { longitud: null }),
    ],
    [
      'unas viviendas que no son número',
      'INFRAESTR_VIARIA',
      (j) => conFilas(j, primera, { viv_afecta: null }),
    ],
    [
      'una superficie cubierta que no es número',
      'PARQUE',
      (j) => conFilas(j, primera, { s_cubi: null }),
    ],
    ['una parcela que no es número', 'PARQUE', (j) => conFilas(j, primera, { s_sola: null })],
    [
      'una superficie al aire que no es número',
      'INSTAL_DEPORTIVA',
      (j) => conFilas(j, primera, { s_aire: null }),
    ],
    [
      'unos puntos de luz que no son número',
      'ALUMBRADO',
      (j) => conFilas(j, primera, { puntos_luz: null }),
    ],
  ]
  it.each(roturas)('rompe la lectura: %s', (_n, tabla, romper) => {
    expect(() => parsePaginaEiel(romper(crudo(tabla, 2025)), tabla, 2025)).toThrow(/^\[eiel\]/)
  })

  it.each([['2025'], [2025]])('la fase de la fila puede ser texto o entero: %j', (fase) => {
    const j = conFilas(crudo('PARQUE', 2025), () => true, { fase })
    expect(parques(j)).toHaveLength(129)
  })

  it.each([[' 2025 '], ['2025.0'], ['2.025e3'], ['0x7e9'], [2025.5], [[2025]], [null], [true]])(
    'una fase que no es un año de cuatro cifras rompe: %j',
    (fase) => {
      expect(() => parques(conFilas(crudo('PARQUE', 2025), primera, { fase }))).toThrow(
        /^\[eiel\] PARQUE fase 2025, fila 1: fase «.*» no es un año de cuatro cifras$/,
      )
    },
  )

  it('la fase de otro año y la que falta no se dicen igual', () => {
    const j = crudo('PARQUE', 2025)
    expect(() => parques(conFilas(j, primera, { fase: '2024' }))).toThrow(
      /fila 1: fase «"2024"»: es de otra fase$/,
    )
    const { fase: _f, ...sinFase } = j.content[0]
    expect(() => parques({ ...j, content: [sinFase, ...j.content.slice(1)] })).toThrow(
      /^\[eiel\] PARQUE fase 2025, fila 1: falta el campo fase$/,
    )
  })

  it.each(['last', 'totalElements'])('una página con filas y sin %s rompe, y lo dice', (campo) => {
    const j = crudo('PARQUE', 2025)
    expect(j.content.length).toBeGreaterThan(0)
    const { [campo]: _x, ...sin } = j
    expect(() => parsePaginaEiel(sin, 'PARQUE', 2025)).toThrow(
      new RegExp(`^\\[eiel\\] PARQUE fase 2025: falta el campo ${campo}$`),
    )
  })

  it('con last a false sí se dice que no es la última página', () => {
    expect(() => parques({ ...crudo('PARQUE', 2025), last: false })).toThrow(
      /last «false»: no es la última página/,
    )
  })

  it.each(['mensajeError', 'errorRegistroId'])(
    'una fila sin la clave %s rompe: no se sabe si la fuente avisaba de un error',
    (clave) => {
      const j = crudo('PARQUE', 2025)
      expect(j.content[0]).toHaveProperty(clave, null)
      const content = j.content.map((f, i) =>
        i === 0 ? Object.fromEntries(Object.entries(f).filter(([k]) => k !== clave)) : f,
      )
      expect(() => parsePaginaEiel({ ...j, content }, 'PARQUE', 2025)).toThrow(
        new RegExp(`^\\[eiel\\] PARQUE fase 2025, fila 1: .*${clave}`),
      )
    },
  )

  it.each([
    ['PARQUE', 'orden_parq'],
    ['INSTAL_DEPORTIVA', 'orden_instal'],
  ] as const)('%s: dos filas con la misma clave rompen, no se suman las dos', (tabla, campo) => {
    const j = crudo(tabla, 2025)
    const { ent, poblamiento, [campo]: orden } = j.content[0]
    const repetida = conFilas(j, (_f, i) => i === 1, { ent, poblamiento, [campo]: orden })
    expect(() => parsePaginaEiel(repetida, tabla, 2025)).toThrow(/^\[eiel\].*fila 2.*repetida/)
  })

  it('el mismo orden en otra entidad o en otro poblamiento es otra instalación', () => {
    const j = crudo('PARQUE', 2025)
    const filas = parques(j)
    expect(new Set(filas.map((f) => f.orden)).size).toBeLessThan(filas.length)
  })

  it.each(ESTADOS_POR_TABLA.INFRAESTR_VIARIA.filter((e) => e !== 'NP'))(
    'viviendas sin acceso pavimentado en un tramo %s rompen: sólo caben en NP',
    (estado) => {
      const j = conFilas(crudo('INFRAESTR_VIARIA', 2025), primera, { estado, viv_afecta: 3 })
      expect(() => viario(j)).toThrow(/^\[eiel\].*viv_afecta/)
      expect(() => viario(conFilas(j, primera, { viv_afecta: 0 }))).not.toThrow()
      expect(() => viario(conFilas(j, primera, { estado: 'NP' }))).not.toThrow()
    },
  )

  // Una página vacía DE VERDAD tiene su sobre entero (la de 2026). Lo que no lo
  // tiene es una lectura fallida, y no puede salir como «sin datos».
  const vacia = crudo('PARQUE', 2026)
  const { content: _c, ...sinContent } = vacia
  const { totalElements: _t, ...sinTotal } = vacia
  const { last: _l, ...sinLast } = vacia
  const malformadas: [string, unknown][] = [
    ['null', null],
    ['un objeto vacío', {}],
    ['un cuerpo de error', { status: 500, error: 'Internal Server Error', path: '/eiel' }],
    ['una lista suelta', []],
    ['un texto', '<html>Mantenimiento</html>'],
    ['un sobre vacío sin content', sinContent],
    ['content null', { ...vacia, content: null }],
    ['content que es un objeto', { ...vacia, content: {} }],
    ['content que es un texto', { ...vacia, content: '' }],
    ['una página vacía sin totalElements', sinTotal],
    ['una página vacía con totalElements null', { ...vacia, totalElements: null }],
    ['una página vacía con totalElements de texto', { ...vacia, totalElements: '0' }],
    ['una página vacía sin last', sinLast],
    ['una página vacía con last: false', { ...vacia, last: false }],
    ['una fila que no es un objeto', { ...vacia, totalElements: 1, content: [null] }],
  ]
  it.each(malformadas)('una página malformada no es una fase vacía: %s', (_n, json) => {
    expect(() => parsePaginaEiel(json, 'PARQUE', 2026)).toThrow(/^\[eiel\]/)
  })
})

describe('los códigos del diccionario', () => {
  it('todo código que trae la fuente está en el dominio exportado', () => {
    for (const tabla of TABLAS_EIEL) {
      const campo = tabla === 'ALUMBRADO' ? 'calidad' : 'estado'
      const vistos = new Set(crudo(tabla, 2025).content.map((f) => String(f[campo])))
      expect(vistos.size).toBeGreaterThan(1)
      for (const c of vistos) expect(ESTADOS_POR_TABLA[tabla]).toContain(c)
    }
    const tipos = new Set(crudo('INFRAESTR_VIARIA', 2025).content.map((f) => String(f.tipo_infr)))
    expect(tipos.size).toBe(2)
    for (const t of tipos) expect(TIPOS_VIARIO).toContain(t)
    const titulares = new Set(crudo('INSTAL_DEPORTIVA', 2025).content.map((f) => String(f.titular)))
    expect(titulares.size).toBe(2)
    for (const t of titulares) expect(TITULARES).toContain(t)
    expect(titulares).toContain(TITULAR_MUNICIPAL)
  })

  it('el dominio de titulares está entero: los diez códigos se leen', () => {
    expect(TITULARES).toHaveLength(10)
    expect(new Set(TITULARES).size).toBe(10)
    for (const titular of TITULARES) {
      const filas = parques(conFilas(crudo('PARQUE', 2025), primera, { titular }))
      expect(filas[0].titular).toBe(titular)
    }
  })

  it('las cuatro tablas admiten los tres grados y «en ejecución»; sólo el viario, NP', () => {
    for (const tabla of TABLAS_EIEL) {
      for (const g of GRADOS_VALORADOS) expect(ESTADOS_POR_TABLA[tabla]).toContain(g)
      expect(ESTADOS_POR_TABLA[tabla]).toContain('E')
    }
    expect(TABLAS_EIEL.filter((t) => ESTADOS_POR_TABLA[t].includes('NP'))).toEqual([
      'INFRAESTR_VIARIA',
    ])
  })

  it('cada estado admitido tiene su rótulo, con las palabras del ministerio', () => {
    for (const tabla of TABLAS_EIEL) {
      for (const c of ESTADOS_POR_TABLA[tabla]) expect(ROTULO_ESTADO[c]).toBeTruthy()
    }
    expect(ROTULO_ESTADO.B).toBe('Bueno')
    expect(ROTULO_ESTADO.R).toBe('Regular')
    expect(ROTULO_ESTADO.M).toBe('Malo')
    expect(ROTULO_ESTADO.E).toBe('En ejecución')
    expect(ROTULO_ESTADO.NP).toBe('No pavimentado')
  })
})

describe('agregarViario', () => {
  it('2025: B 97.722 · R 14.452 · M 3.110 m; sin pavimentar y travesías, aparte', () => {
    const a = agregarViario(viario(crudo('INFRAESTR_VIARIA', 2025)))
    expect(a.metros).toEqual({ B: 97722, R: 14452, M: 3110 })
    expect(suma(a.metros)).toBe(115284)
    expect(a.aparte).toEqual({
      sinPavimentar: { metros: 7753, viviendas: 291 },
      enEjecucion: { metros: 0 },
      travesias: { metros: 1177 },
    })
  })

  it('no se pierde un metro: valorado y aparte suman lo que trae la fuente', () => {
    const j = crudo('INFRAESTR_VIARIA', 2025)
    const a = agregarViario(viario(j))
    const { sinPavimentar, enEjecucion, travesias } = a.aparte
    expect(suma(a.metros) + sinPavimentar.metros + enEjecucion.metros + travesias.metros).toBe(
      j.content.reduce((s, f) => s + Number(f.longitud), 0),
    )
  })

  it('2021 y 2024: 380 m declarados M', () => {
    for (const fase of [2021, 2024]) {
      expect(agregarViario(viario(crudo('INFRAESTR_VIARIA', fase), fase)).metros.M).toBe(380)
    }
  })

  it.each(['M', 'NP', 'E'])('una travesía va aparte también si su estado es %s', (estado) => {
    const j = conFilas(crudo('INFRAESTR_VIARIA', 2025), (f) => f.tipo_infr === 'TR', { estado })
    const a = agregarViario(viario(j))
    expect(a.metros).toEqual({ B: 97722, R: 14452, M: 3110 })
    expect(a.aparte).toEqual({
      sinPavimentar: { metros: 7753, viviendas: 291 },
      enEjecucion: { metros: 0 },
      travesias: { metros: 1177 },
    })
  })

  it('un tramo en ejecución sale de lo valorado y se cuenta aparte', () => {
    const a = agregarViario(
      viario(conFilas(crudo('INFRAESTR_VIARIA', 2025), primera, { estado: 'E' })),
    )
    expect(a.aparte.enEjecucion).toEqual({ metros: 8476 })
    expect(a.metros).toEqual({ B: 97722 - 8476, R: 14452, M: 3110 })
  })

  it('«otros viarios» (OT) se lee, pero no se agrega: lo decide una persona', () => {
    const filas = viario(conFilas(crudo('INFRAESTR_VIARIA', 2025), primera, { tipo_infr: 'OT' }))
    expect(filas).toHaveLength(50)
    expect(() => agregarViario(filas)).toThrow(/^\[eiel\].*tipo OT/)
  })
})

describe('agregarEquipamiento', () => {
  it('zonas verdes 2025: 16 de 129 en M, con las dos superficies', () => {
    const a = agregarEquipamiento(parques(crudo('PARQUE', 2025)))
    expect(a.n).toEqual({ B: 113, R: 0, M: 16 })
    expect(a.m2Parcela.M).toBe(165411)
    expect(suma(a.m2Parcela)).toBe(753308)
    expect(a.m2Propia.M).toBe(165411)
    expect(suma(a.m2Propia)).toBe(742169)
    expect(a.enEjecucion).toBe(0)
    expect(a.otrosTitulares).toBe(0)
    expect(a.nombresRetenidos).toBe(0)
  })

  it('zonas verdes 2025: los 16 en M, con su nombre, de mayor a menor superficie propia', () => {
    const { malos } = agregarEquipamiento(parques(crudo('PARQUE', 2025)))
    expect(malos).toHaveLength(16)
    expect(malos[0]).toEqual({
      nombre: 'MAS DE BALO 1',
      entidad: '0005',
      m2Propia: 60305,
      m2Parcela: 60305,
      nombreUnico: true,
    })
    expect(malos.at(-1)).toEqual({
      nombre: 'ROTONDA LOS NARANJOS 2',
      entidad: '0003',
      m2Propia: 657,
      m2Parcela: 657,
      nombreUnico: true,
    })
    // Hay otra «PARC VENTAS DEL POYO 4» en la 0003, declarada en B: no está en la
    // lista, y el nombre deja de bastar para saber cuál es cuál.
    expect(malos.filter((m) => !m.nombreUnico).map((m) => [m.nombre, m.entidad])).toEqual([
      ['PARC VENTAS DEL POYO 4', '0003'],
    ])
    const areas = malos.map((m) => m.m2Propia)
    expect(areas).toEqual([...areas].sort((x, y) => y - x))
  })

  it('zonas verdes 2024: ninguna en M', () => {
    const a = agregarEquipamiento(parques(crudo('PARQUE', 2024), 2024))
    expect(a.n).toEqual({ B: 129, R: 0, M: 0 })
    expect(a.malos).toEqual([])
  })

  it('deportivas 2025: sólo titular municipal, 2 de 16; las 5 de otro titular se cuentan y no se valoran', () => {
    const a = agregarEquipamiento(deportivas(crudo('INSTAL_DEPORTIVA', 2025)))
    expect(a.n).toEqual({ B: 14, R: 0, M: 2 })
    expect(a.otrosTitulares).toBe(5)
    expect(a.m2Parcela.M).toBe(25297)
    expect(suma(a.m2Parcela)).toBe(140440)
    expect(a.m2Propia.M).toBe(20877)
    expect(suma(a.m2Propia)).toBe(124902)
    // 827 cubiertos + 15.250 al aire: la superficie propia suma las dos.
    expect(a.malos).toEqual([
      {
        nombre: 'POLIDEPORTIVO MUNICIPAL',
        entidad: '0002',
        m2Propia: 16077,
        m2Parcela: 20441,
        nombreUnico: true,
      },
      {
        nombre: 'PABELLON CUBIERTO MUNICIPAL',
        entidad: '0002',
        m2Propia: 4800,
        m2Parcela: 4856,
        nombreUnico: true,
      },
    ])
  })

  it('deportivas 2024: ninguna en M', () => {
    const a = agregarEquipamiento(deportivas(crudo('INSTAL_DEPORTIVA', 2024), 2024))
    expect(a.n).toEqual({ B: 16, R: 0, M: 0 })
    expect(a.malos).toEqual([])
  })

  it('una instalación de otro titular en M no entra en la lista de malos', () => {
    const j = conFilas(crudo('INSTAL_DEPORTIVA', 2025), (f) => f.titular !== TITULAR_MUNICIPAL, {
      estado: 'M',
    })
    const a = agregarEquipamiento(deportivas(j))
    expect(a.n).toEqual({ B: 14, R: 0, M: 2 })
    expect(a.malos).toHaveLength(2)
    expect(a.otrosTitulares).toBe(5)
  })

  it('lo de otro titular se aparta primero: ni «en ejecución» ni nombre retenido', () => {
    const ajena = (f: Fila) => f.titular !== TITULAR_MUNICIPAL
    const base = agregarEquipamiento(deportivas(crudo('INSTAL_DEPORTIVA', 2025)))
    const a = agregarEquipamiento(
      deportivas(conFilas(crudo('INSTAL_DEPORTIVA', 2025), ajena, { estado: 'E', nombre: '' })),
    )
    expect(a.otrosTitulares).toBe(5)
    expect(a.enEjecucion).toBe(0)
    expect(a.nombresRetenidos).toBe(0)
    expect(a).toEqual(base)
  })

  it('una zona en ejecución sale de lo valorado y se cuenta aparte', () => {
    const a = agregarEquipamiento(
      parques(conFilas(crudo('PARQUE', 2025), primera, { estado: 'E' })),
    )
    expect(a.enEjecucion).toBe(1)
    expect(a.n).toEqual({ B: 112, R: 0, M: 16 })
    expect(suma(a.m2Parcela)).toBe(753308 - 29300)
    expect(suma(a.m2Propia)).toBe(742169 - 29300)
  })
})

describe('agregarAlumbrado', () => {
  it('2025: 4.154 · 100 · 220 puntos de luz', () => {
    expect(agregarAlumbrado(alumbrado(crudo('ALUMBRADO', 2025)))).toEqual({
      puntos: { B: 4154, R: 100, M: 220 },
      tramosConGrado: 28,
      enEjecucion: 0,
    })
  })

  it('los puntos en ejecución se cuentan aparte', () => {
    const j = conFilas(crudo('ALUMBRADO', 2025), primera, { calidad: 'E' })
    expect(agregarAlumbrado(alumbrado(j))).toEqual({
      puntos: { B: 4154 - 365, R: 100, M: 220 },
      tramosConGrado: 27,
      enEjecucion: 365,
    })
  })
})

describe('huellaDeFase', () => {
  const huella = (tabla: TablaEiel, fase: number) => huellaDeFase(pagina(tabla, fase).filas)

  it('alumbrado 2019 y 2021 miden lo mismo; 2025, no', () => {
    expect(huella('ALUMBRADO', 2019)).toBe(huella('ALUMBRADO', 2021))
    expect(huella('ALUMBRADO', 2025)).not.toBe(huella('ALUMBRADO', 2021))
  })

  it('no mira el nombre ni los campos que no se miden', () => {
    // De 2023 a 2024 la fuente cambia dos nombres, y en una de esas filas
    // también `juegos_inf` y `otras`. Lo medido es idéntico.
    const [a, b] = [crudo('PARQUE', 2023).content, crudo('PARQUE', 2024).content]
    expect(a.filter((f, i) => f.nombre !== b[i].nombre)).toHaveLength(2)
    expect(a.filter((f, i) => f.juegos_inf !== b[i].juegos_inf)).toHaveLength(1)
    expect(huella('PARQUE', 2023)).toBe(huella('PARQUE', 2024))
  })

  it('cambiar sólo un nombre no la mueve', () => {
    const j = conFilas(crudo('PARQUE', 2025), primera, { nombre: 'OTRO NOMBRE' })
    expect(huellaDeFase(parques(j))).toBe(huella('PARQUE', 2025))
  })

  it('no depende del orden de las filas', () => {
    for (const tabla of TABLAS_EIEL) {
      const { filas } = pagina(tabla, 2025)
      const alReves = [...filas].reverse()
      expect(alReves).not.toEqual(filas)
      expect(huellaDeFase(alReves)).toBe(huellaDeFase(filas))
    }
  })

  // `viv_afecta` sólo vale en un tramo NP: por eso se cambia el primero de ellos.
  const medidos: [TablaEiel, string, Fila, Fila?][] = [
    ['INFRAESTR_VIARIA', 'tipo', { tipo_infr: 'TR' }],
    ['INFRAESTR_VIARIA', 'estado', { estado: 'M' }],
    ['INFRAESTR_VIARIA', 'metros', { longitud: 8477 }],
    ['INFRAESTR_VIARIA', 'viviendas', { viv_afecta: 9999 }, { estado: 'NP' }],
    ['PARQUE', 'titular', { titular: 'PV' }],
    ['PARQUE', 'estado', { estado: 'M' }],
    ['PARQUE', 'm2Propia, por lo cubierto', { s_cubi: 1 }],
    ['PARQUE', 'm2Propia, por lo que está al aire', { s_aire: 29301 }],
    ['PARQUE', 'm2Parcela', { s_sola: 29301 }],
    ['INSTAL_DEPORTIVA', 'titular', { titular: 'PV' }],
    ['INSTAL_DEPORTIVA', 'estado', { estado: 'M' }],
    ['INSTAL_DEPORTIVA', 'm2Propia', { s_aire: 2555 }],
    ['INSTAL_DEPORTIVA', 'm2Parcela', { s_sola: 4583 }],
    ['ALUMBRADO', 'calidad', { calidad: 'M' }],
    ['ALUMBRADO', 'puntos', { puntos_luz: 366 }],
  ]
  it.each(medidos)('cambia si cambia lo medido: %s, %s', (tabla, _campo, cambio, donde = {}) => {
    const j = crudo(tabla, 2025)
    const cual = j.content.findIndex((f) => Object.entries(donde).every(([k, v]) => f[k] === v))
    expect(cual).toBeGreaterThanOrEqual(0)
    const { filas } = parsePaginaEiel(
      conFilas(j, (_f, i) => i === cual, cambio),
      tabla,
      2025,
    )
    expect(huellaDeFase(filas)).not.toBe(huella(tabla, 2025))
  })
})

// ── Del snapshot a los resultados ────────────────────────────────────────────

const FUENTE_DE_PRUEBA: EielSnapshot['fuente'] = {
  nombre: 'EIEL (prueba)',
  url: 'https://ejemplo.test/eiel',
  atribucion: 'Ministerio de prueba',
  licencia: 'licencia de prueba',
  licenciaComprobada: { donde: 'prueba', texto: 'texto de prueba', fecha: '2026-12-22' },
}
const FASES_DE_PRUEBA: Record<TablaEiel, number[]> = {
  INFRAESTR_VIARIA: [2021, 2024, 2025],
  PARQUE: [2023, 2024, 2025, 2026],
  INSTAL_DEPORTIVA: [2024, 2025],
  ALUMBRADO: [2019, 2021, 2025],
}
const PAGINAS = TABLAS_EIEL.flatMap((t) => FASES_DE_PRUEBA[t].map((f) => pagina(t, f)))

const construir = (paginas: PaginaEiel[]) =>
  construirEiel(paginas, FUENTE_DE_PRUEBA, '2026-12-22T00:00:00Z')
const resultados = (paginas: PaginaEiel[]) => resultadosEiel(construir(paginas))
/** El único resultado de unas páginas de una sola tabla. */
const unico = (paginas: PaginaEiel[]): IndicadorResultado => {
  const { items } = resultados(paginas)
  expect(items).toHaveLength(1)
  return items[0]
}
/** Una página de 2025 con unos campos cambiados, leída como otra fase si se pide. */
const alterada = (
  tabla: TablaEiel,
  cumple: (f: Fila, i: number) => boolean,
  cambio: Fila,
  fase = 2025,
): PaginaEiel => ({
  ...parsePaginaEiel(conFilas(crudo(tabla, 2025), cumple, cambio), tabla, 2025),
  fase,
})
const comoFase = (p: PaginaEiel, fase: number): PaginaEiel => ({ ...p, fase })
const con = (r: IndicadorResultado, trozo: string | RegExp) =>
  r.caveats.filter((c) => (typeof trozo === 'string' ? c.includes(trozo) : trozo.test(c)))

const SNAP = construir(PAGINAS)
const R = resultadosEiel(SNAP)
const v = (prefijo: string): IndicadorResultado => {
  const hallados = R.items.filter((r) => r.id.startsWith(prefijo))
  expect(hallados).toHaveLength(1)
  return hallados[0]
}

describe('construirEiel', () => {
  it('porFase sólo trae fases con datos, en orden, y la vacía consta como sin datos', () => {
    expect(PAGINAS).toHaveLength(12)
    for (const t of TABLAS_EIEL) {
      expect(SNAP.tablas[CLAVE_DE_TABLA[t]].porFase.map((p) => p.fase)).toEqual(
        FASES_DE_PRUEBA[t].filter((f) => f !== 2026),
      )
    }
    expect(SNAP.fases).toEqual([
      { fase: 2019, estado: 'con-datos' },
      { fase: 2021, estado: 'con-datos' },
      { fase: 2023, estado: 'con-datos' },
      { fase: 2024, estado: 'con-datos' },
      { fase: 2025, estado: 'con-datos' },
      { fase: 2026, estado: 'sin-datos' },
    ])
    expect(SNAP.stats).toEqual({
      fasesConDatos: [2019, 2021, 2023, 2024, 2025],
      fasesSinDatos: [2026],
      fasesParciales: [],
      paginas: 12,
      filas: { INFRAESTR_VIARIA: 144, PARQUE: 387, INSTAL_DEPORTIVA: 42, ALUMBRADO: 78 },
    })
  })

  it('el orden en que llegan las páginas no cambia nada', () => {
    expect(construir([...PAGINAS].reverse())).toEqual(SNAP)
  })

  it('cada fase lleva su agregado y su huella, y la lista de malos va una sola vez', () => {
    const filas = parques(crudo('PARQUE', 2025))
    const { malos, ...agregado } = agregarEquipamiento(filas)
    expect(SNAP.tablas.zonasVerdes.porFase.at(-1)).toEqual({
      fase: 2025,
      huella: huellaDeFase(filas),
      ...agregado,
    })
    expect(malos).toHaveLength(16)
    expect(SNAP.tablas.zonasVerdes.ultimo).toEqual({ fase: 2025, filas: malos })
    expect(SNAP.tablas.deportivas.ultimo?.filas).toHaveLength(2)
  })

  it('una tabla sin ninguna fase con datos no tiene última: null, no una lista vacía', () => {
    const s = construir([pagina('PARQUE', 2026)])
    expect(s.tablas.zonasVerdes).toEqual({ porFase: [], ultimo: null })
    expect(construir([pagina('INSTAL_DEPORTIVA', 2024)]).tablas.deportivas.ultimo).toEqual({
      fase: 2024,
      filas: [],
    })
  })

  it('una fase con una tabla llena y otra vacía es parcial, y no rompe', () => {
    const s = construir([
      comoFase(pagina('ALUMBRADO', 2025), 2026),
      pagina('PARQUE', 2026),
      pagina('PARQUE', 2025),
    ])
    expect(s.stats.fasesParciales).toEqual([2026])
    expect(s.fases).toEqual([
      { fase: 2025, estado: 'con-datos' },
      { fase: 2026, estado: 'con-datos' },
    ])
    expect(s.stats.fasesSinDatos).toEqual([])
  })

  it('la misma tabla y fase dos veces rompe: no se elige una', () => {
    expect(() => construir([pagina('PARQUE', 2025), pagina('PARQUE', 2025)])).toThrow(
      /^\[eiel\].*PARQUE.*2025/,
    )
  })

  it('un viario de tipo OT rompe, y el mensaje dice la fase', () => {
    expect(() =>
      construir([alterada('INFRAESTR_VIARIA', primera, { tipo_infr: 'OT' }, 2026)]),
    ).toThrow(/^\[eiel\] fase 2026.*tipo OT/)
  })
})

describe('resultadosEiel', () => {
  it('un resultado por tabla leída, junto a su tarjeta, y pasan el validador', () => {
    expect(IDS_EIEL).toHaveLength(TABLAS_EIEL.length)
    expect(R.items.map((r) => r.id)).toEqual(
      IDS_EIEL.filter((_id, i) => TABLAS_CON_RESULTADO.includes(TABLAS_EIEL[i])),
    )
    expect(R.items.length).toBeGreaterThan(0)
    expect(R.omitidas).toEqual([])
    expect(() => validarResultados({ items: R.items, ausencias: [] })).not.toThrow()
    for (const r of R.items) {
      expect(r.escala).toBe('porcentaje')
      expect(r.unidad).toBe('%')
      expect(r.pares).toBeNull()
      expect(r.periodo).toBe('fase 2025')
      expect(r.valor).toBe(r.serie.at(-1)?.valor)
      expect(r.fuente).toEqual({
        nombre: 'EIEL (prueba)',
        url: 'https://ejemplo.test/eiel',
        atribucion: 'Ministerio de prueba · licencia de prueba',
      })
    }
  })

  it('cada uno dice qué declara: el alumbrado, la calidad; los demás, el estado', () => {
    expect(R.items.map((r) => [r.servicioRelacionado, r.declara])).toEqual([
      ['a1532-150p-coste-unitario', 'estado'],
      ['a171-170p-coste-unitario', 'estado'],
      ['a342-340p-coste-unitario', 'estado'],
      ['a165-coste-unitario', 'calidad'],
    ])
    expect([...new Set(R.items.map((r) => r.declara))].sort()).toEqual([...DECLARADOS].sort())
    const con = (cambio: object) => () =>
      validarResultados({ items: [{ ...R.items[0], ...cambio }], ausencias: [] })
    expect(con({ declara: 'limpieza' })).toThrow(/declara.*limpieza/)
    expect(con({ escala: undefined, contexto: undefined })).toThrow(/declara.*sin escala/)
  })

  it.each([
    ['viario', { tramosConGrado: undefined }],
    ['alumbrado', { tramosConGrado: undefined }],
  ] as const)('un eiel.json de antes de tramosConGrado se rechaza: %s', (clave, cambio) => {
    const viejo = JSON.parse(JSON.stringify(SNAP)) as EielSnapshot
    Object.assign(viejo.tablas[clave].porFase[0], cambio)
    expect(() => resultadosEiel(viejo)).toThrow(new RegExp(`${clave}.*esquema anterior`))
  })

  it('y uno cuya lista no dice si cada nombre es único, también', () => {
    const viejo = JSON.parse(JSON.stringify(SNAP)) as EielSnapshot
    delete (viejo.tablas.zonasVerdes.ultimo.filas[0] as { nombreUnico?: boolean }).nombreUnico
    expect(() => resultadosEiel(viejo)).toThrow(/zonasVerdes.*esquema anterior/)
    // El avance y su confirmación lo reescriben: nadie tiene que borrarlo a mano.
    expect(() => resultadosEiel(viejo)).toThrow(/scrape:eiel -- --confirmar.*No hay que borrarlo/)
  })

  it('sin atribución ni licencia, el validador no deja publicar', () => {
    const fuente = { ...FUENTE_DE_PRUEBA, atribucion: null, licencia: null }
    const { items } = resultadosEiel({ ...SNAP, fuente })
    expect(items).toHaveLength(R.items.length)
    expect(() => validarResultados({ items, ausencias: [] })).toThrow(/atribución/)
  })

  it('los valores de 2025', () => {
    expect(v('viario').valor).toBeCloseTo(2.6977, 3)
    expect(v('zonas-verdes').valor).toBeCloseTo(22.2875, 2)
    expect(v('deportivas').valor).toBeCloseTo(16.7147, 2)
    expect(v('alumbrado').valor).toBeCloseTo(4.917, 2)
    expect(R.items.map((r) => r.decimales)).toEqual([2, 1, 1, 1])
  })

  it('las etiquetas; la del alumbrado es de calidad del servicio', () => {
    expect(R.items.map((r) => r.etiqueta)).toEqual([
      'Longitud de calles y plazas declarada en mal estado',
      'Superficie de zonas verdes municipales declarada en mal estado',
      'Superficie de instalaciones deportivas de titular municipal declarada en mal estado',
      'Puntos de luz con calidad de servicio declarada mala',
    ])
  })

  it('la cuenta va al lado del porcentaje, y lo sin pavimentar con ella', () => {
    expect(R.items.map((r) => r.absoluto)).toEqual([
      '3.110 m de 115.284 m valorados · aparte, 7.753 m sin pavimentar y 1.177 m de travesías',
      '165.411 m² de 742.169 m² valorados · 16 de 129 zonas verdes',
      '20.877 m² de 124.902 m² valorados · 2 de 16 instalaciones de titular municipal, ' +
        'incluidas las de centros docentes',
      '220 de 4.474 puntos de luz',
    ])
  })

  it('cada parte de «aparte» aparece sólo si tiene metros', () => {
    const calles = (p: PaginaEiel) => unico([p]).absoluto
    const np = (f: Fila) => f.estado === 'NP'
    const tr = (f: Fila) => f.tipo_infr === 'TR'
    const sin = (cumple: (f: Fila) => boolean) =>
      conFilas(crudo('INFRAESTR_VIARIA', 2025), cumple, { longitud: 0 })
    const leida = (j: Crudo) => parsePaginaEiel(j, 'INFRAESTR_VIARIA', 2025)
    expect(calles(leida(sin(np)))).toBe(
      '3.110 m de 115.284 m valorados · aparte, 1.177 m de travesías',
    )
    expect(calles(leida(sin(tr)))).toBe(
      '3.110 m de 115.284 m valorados · aparte, 7.753 m sin pavimentar',
    )
    expect(calles(leida(sin((f) => np(f) || tr(f))))).toBe('3.110 m de 115.284 m valorados')
    // La primera fila son 8.476 m en B.
    expect(calles(alterada('INFRAESTR_VIARIA', primera, { estado: 'E' }))).toBe(
      '3.110 m de 106.808 m valorados · aparte, 7.753 m sin pavimentar, ' +
        '1.177 m de travesías y 8.476 m en ejecución',
    )
  })

  it('una fase sin datos no es un punto de la serie', () => {
    expect(v('zonas-verdes').serie).toEqual([
      { anio: 2023, valor: 0 },
      { anio: 2024, valor: 0 },
      { anio: 2025, valor: v('zonas-verdes').valor },
    ])
  })

  it('«declarad», siempre, y la frase dice quién anota sin llamarlo inspección', () => {
    for (const r of R.items) {
      expect(r.etiqueta).toMatch(/declarad[oa]s?/)
      expect(r.comoSeLee).toMatch(
        /^(Es el estado|Es la calidad del servicio) que anota la entidad que elabora la Encuesta de /,
      )
      expect(r.comoSeLee).toContain('no es una medición ni una auditoría')
      expect(r.comoSeLee).not.toMatch(/inspecci[oó]n/i)
    }
    expect(v('alumbrado').comoSeLee).toMatch(/^Es la calidad del servicio/)
    expect(v('viario').comoSeLee).toMatch(/^Es el estado/)
  })

  it('comoSeLee entero: la escala y las fases', () => {
    expect(v('viario').comoSeLee).toBe(
      'Es el estado que anota la entidad que elabora la Encuesta de Infraestructura y Equipamientos ' +
        'Locales (bueno, regular y malo), con los criterios de su manual: no es una medición ni ' +
        'una auditoría, y el dato no trae la fecha en que se anotó. La encuesta se entrega al ' +
        'ministerio por fases; aquí se leen las fases 2021, 2024 y 2025. El estado no depende ' +
        'sólo de lo que gasta el ayuntamiento: se publica junto al coste, nunca dividido por él.',
    )
    expect(unico([pagina('PARQUE', 2024)]).comoSeLee).toContain('aquí se lee la fase 2024.')
  })

  it('la escala sale entera, aunque la tabla no traiga todos los grados', () => {
    // Las zonas verdes de 2024 están todas en B, y ninguna fase trae una R.
    expect(SNAP.tablas.zonasVerdes.porFase.map((f) => f.n.R)).toEqual([0, 0, 0])
    const luz = v('alumbrado')
    for (const r of [...R.items, unico([pagina('PARQUE', 2024)])]) {
      // «La calidad» es femenina; los rótulos de la encuesta no cambian.
      expect(r.comoSeLee).toContain(
        r === luz ? '(buena, regular y mala)' : '(bueno, regular y malo)',
      )
    }
  })

  it('ninguna frase da por hecha una visita ni una fecha de revisión', () => {
    for (const r of R.items) {
      const prosa = [r.etiqueta, r.absoluto, r.comoSeLee, r.contexto, ...r.caveats].join(' ')
      expect(prosa).not.toMatch(/visita|se revisó/i)
      expect(r.comoSeLee).toContain('el dato no trae la fecha en que se anotó.')
      expect(r.contexto).toContain('ni cuándo se anotó')
    }
  })

  it('ninguna frase trae la corporación ni su fecha de constitución', () => {
    expect(R.items).toHaveLength(4)
    for (const r of R.items) {
      const prosa = [r.etiqueta, r.absoluto, r.comoSeLee, r.contexto, ...r.caveats].join(' ')
      expect(prosa).not.toMatch(/corporaci[oó]n|se constituy[oó]|mandato|legislatura/i)
    }
  })

  it('el contexto dice la fase del último cambio y ninguna causa', () => {
    expect(v('zonas-verdes').contexto).toBe(
      'El último cambio de esta cifra aparece en la fase 2025. La encuesta no dice la causa de ' +
        'ningún cambio de estado ni cuándo se anotó el estado de cada sitio: puede reflejar un ' +
        'cambio real o una revisión del inventario.',
    )
    for (const r of R.items) {
      expect(r.contexto).toMatch(/fase 2025/)
      expect(r.contexto).not.toMatch(CAUSAL)
      expect(r.comoSeLee).not.toMatch(CAUSAL)
    }
  })

  it('el contexto no depende de que la fase del cambio sea la última', () => {
    const r = unico([
      pagina('PARQUE', 2024),
      pagina('PARQUE', 2025),
      comoFase(pagina('PARQUE', 2025), 2026),
    ])
    expect(r.periodo).toBe('fase 2026')
    expect(r.contexto).toMatch(/aparece en la fase 2025\./)
  })

  it('sin cambio no hay contexto', () => {
    const plana = [pagina('PARQUE', 2025), comoFase(pagina('PARQUE', 2025), 2026)]
    expect(unico(plana).contexto).toBeUndefined()
    expect(unico([pagina('PARQUE', 2025)]).contexto).toBeUndefined()
    // De 0,329 a 0,332: con dos decimales, los dos se imprimen «0,33».
    const calles = [pagina('INFRAESTR_VIARIA', 2021), pagina('INFRAESTR_VIARIA', 2024)]
    expect(unico(calles).contexto).toBeUndefined()
  })

  /** Una fase de alumbrado de 10.000 puntos: `malos` = 494 es un 4,94 %. */
  const luces = (fase: number, malos: number): PaginaEiel => ({
    tabla: 'ALUMBRADO',
    fase,
    estado: 'con-datos',
    filas: [
      { ent: '0001', nucleo: '01', calidad: 'B', puntos: 10000 - malos },
      { ent: '0001', nucleo: '02', calidad: 'M', puntos: malos },
    ],
  })

  it('un cambio pequeño después de uno grande es el último, si se imprime', () => {
    const base = pagina('INFRAESTR_VIARIA', 2025)
    const filas = base.filas as FilaViario[]
    const cual = filas.findIndex((f) => f.estado === 'M')
    expect(cual).toBeGreaterThanOrEqual(0)
    const r = unico([
      pagina('INFRAESTR_VIARIA', 2024),
      base,
      {
        ...base,
        fase: 2026,
        filas: filas.map((f, i) => (i === cual ? { ...f, metros: f.metros + 40 } : f)),
      },
    ])
    expect(r.serie.map((p) => p.valor.toFixed(2))).toEqual(['0.33', '2.70', '2.73'])
    expect(r.contexto).toMatch(/aparece en la fase 2026\./)
  })

  /** Una fase de viario de 100 km valorados: `malos` = 330 es un 0,33 %. */
  const calles = (fase: number, malos: number): PaginaEiel => {
    const comun = { ent: '0001', nucleo: '01', tipo: 'CA', viviendas: 0 } as const
    return {
      tabla: 'INFRAESTR_VIARIA',
      fase,
      estado: 'con-datos',
      filas: [
        { ...comun, estado: 'B', metros: 100000 - malos },
        { ...comun, estado: 'M', metros: malos },
      ],
    }
  }

  it('la fila y el contexto no se contradicen en ninguna secuencia de fases', () => {
    const fases = [2019, 2021, 2024, 2025]
    // En tanto por cien mil. 332 y 334 se imprimen igual con dos decimales; 334 y
    // 336, y 336 y 360 con uno, distintos por menos de lo que se imprime.
    const valores = [0, 332, 334, 336, 360]
    const vistas: Record<string, number> = {}
    const comprueba = (partes: (number | null)[]) => {
      const leidas = fases.flatMap((f, i) => (partes[i] === null ? [] : [{ f, n: partes[i] }]))
      if (leidas.length === 0) return
      for (const r of [
        unico(leidas.map(({ f, n }) => calles(f, n))),
        unico(leidas.map(({ f, n }) => luces(f, n / 10))),
      ]) {
        const d = r.decimales
        const cifras = r.serie
          .filter((p) => p.anio >= ANIO_BASE_MINIMO)
          .map((p) => ({ fase: p.anio, texto: impreso(p.valor, d) }))
        const cambios = cifras.filter((c, i) => i > 0 && c.texto !== cifras[i - 1].texto)
        const { puntos } = cuestaConsigue({ id: 'x' }, r).resultado
        const caso = `${d} dec · ${r.serie.map((p) => `${p.anio}: ${p.valor}`).join(' · ')}`

        // El contexto nombra una fase si y sólo si en la ventana se imprime un cambio.
        const nombrada = r.contexto?.match(/aparece en la fase (\d+)\./)?.[1]
        expect(nombrada, caso).toBe(cambios.length ? String(cambios.at(-1).fase) : undefined)

        if (cifras.length < 2) {
          expect(puntos, caso).toBeNull()
          vistas.unaFase = (vistas.unaFase ?? 0) + 1
          continue
        }
        const extremosIguales = cifras[0].texto === cifras.at(-1).texto
        expect(puntos.lectura === 'igual', caso).toBe(cambios.length === 0)
        expect(puntos.lectura === 'vuelve', caso).toBe(extremosIguales && cambios.length > 0)
        const seMueve = puntos.lectura === 'sube' || puntos.lectura === 'baja'
        expect(seMueve, caso).toBe(!extremosIguales)
        // Nunca «sube 0,0 puntos»: lo que se mueve, se imprime.
        expect(impreso(Math.abs(puntos.cambio), d) !== impreso(0, d), caso).toBe(seMueve)
        if (seMueve) expect(puntos.lectura, caso).toBe(puntos.cambio > 0 ? 'sube' : 'baja')
        vistas[puntos.lectura] = (vistas[puntos.lectura] ?? 0) + 1
        if (cambios.length === 0 && new Set(r.serie.map((p) => impreso(p.valor, d))).size > 1)
          vistas.soloAntesDeLaBase = (vistas.soloAntesDeLaBase ?? 0) + 1
      }
    }
    const recorre = (partes: (number | null)[]) => {
      if (partes.length === fases.length) comprueba(partes)
      else for (const n of [null, ...valores]) recorre([...partes, n])
    }
    recorre([])
    // Mide algo: cada clase de secuencia ha pasado por aquí.
    expect(Object.keys(vistas).sort()).toEqual(
      ['baja', 'igual', 'soloAntesDeLaBase', 'sube', 'unaFase', 'vuelve'].sort(),
    )
  })

  it('un cambio anterior a la base de la fila no se nombra', () => {
    const r = unico([luces(2019, 100), luces(2021, 500), luces(2025, 500)])
    expect(r.serie).toHaveLength(3)
    expect(r.contexto).toBeUndefined()
  })

  it('el cambio es el que se imprime con los decimales del resultado', () => {
    // 4,94 → 4,98 se lee 4,9 → 5,0; de 4,86 a 4,94 se lee 4,9 las dos veces.
    expect(unico([luces(2024, 494), luces(2025, 498)]).contexto).toMatch(/fase 2025\./)
    expect(unico([luces(2024, 486), luces(2025, 494)]).contexto).toBeUndefined()
  })

  it('el alumbrado habla de calidad de principio a fin, y las otras tres de estado', () => {
    const luz = v('alumbrado')
    expect(luz.comoSeLee).toContain(
      'Esa calidad no depende sólo de lo que gasta el ayuntamiento: se publica junto al coste, ' +
        'nunca dividida por él.',
    )
    expect(luz.contexto).toBe(
      'El último cambio de esta cifra aparece en la fase 2025. La encuesta no dice la causa de ' +
        'ningún cambio de calidad ni cuándo se anotó la de cada tramo: puede reflejar un cambio ' +
        'real o una revisión del inventario.',
    )
    expect([luz.etiqueta, luz.comoSeLee, luz.contexto, ...luz.caveats].join(' ')).not.toMatch(
      /estado/i,
    )
    const otras = R.items.filter((r) => r !== luz)
    expect(otras).toHaveLength(3)
    for (const r of otras) {
      expect(r.comoSeLee).toContain('El estado no depende sólo de lo que gasta el ayuntamiento')
      expect(r.contexto).toContain(
        'ningún cambio de estado ni cuándo se anotó el estado de cada sitio',
      )
    }
  })

  it('con una sola, la cuenta va en singular', () => {
    const sola = (tabla: TablaEiel) => {
      const p = pagina(tabla, 2025)
      const mala = (p.filas as FilaEquipamiento[]).filter((f) => f.estado === 'M').slice(0, 1)
      expect(mala).toHaveLength(1)
      return unico([{ ...p, filas: mala }]).absoluto
    }
    expect(sola('PARQUE')).toMatch(/ · 1 de 1 zona verde$/)
    expect(sola('INSTAL_DEPORTIVA')).toMatch(
      / · 1 de 1 instalación de titular municipal, incluidas las de centros docentes$/,
    )
  })

  it('la cuenta más larga cabe en el límite del validador', () => {
    // Con los tres «aparte» y con superficies cien veces mayores.
    const items = [
      unico([alterada('INFRAESTR_VIARIA', primera, { estado: 'E' })]),
      ...(['PARQUE', 'INSTAL_DEPORTIVA'] as const).map((t) => {
        const p = pagina(t, 2025)
        const filas = (p.filas as FilaEquipamiento[]).map((f) => ({
          ...f,
          m2Propia: f.m2Propia * 100,
        }))
        return unico([{ ...p, filas }])
      }),
    ]
    expect(items[0].absoluto).toContain('en ejecución')
    expect(items[1].absoluto).toContain('74.216.900 m²')
    expect(() => validarResultados({ items, ausencias: [] })).not.toThrow()
    const pasada = { ...items[0], absoluto: 'x'.repeat(121) }
    expect(() => validarResultados({ items: [pasada], ausencias: [] })).toThrow(/absoluto/)
  })

  const PLAZAS =
    'Las plazas entran con la longitud que les da la encuesta, no con la de un eje de calle.'
  const TABLA_DE_PARQUES =
    'La tabla de la encuesta se titula «Parques, jardines y áreas naturales»; aquí no se quita ' +
    'ninguna fila por el tipo de espacio.'

  it('las notas de cada resultado, enteras y en orden', () => {
    expect(v('viario').caveats).toEqual([
      PLAZAS,
      'No pavimentado: 7.753 m, con 291 viviendas sin acceso pavimentado. No entran en el porcentaje.',
      'Travesías (tramos urbanos de carretera): 1.177 m, contadas aparte.',
      'Declarados en estado regular: 14.452 m.',
    ])
    expect(v('zonas-verdes').caveats).toEqual([
      'El porcentaje pesa por la superficie propia de cada sitio (cubierta más al aire libre), ' +
        'no por su parcela.',
      TABLA_DE_PARQUES,
      'La fase 2024 trae, en lo que aquí se mide, los mismos datos que la fase leída anterior.',
    ])
    expect(v('deportivas').caveats).toEqual([
      '5 instalaciones figuran con otro titular en la encuesta y no se cuentan.',
      'El porcentaje pesa por la superficie propia de cada sitio (cubierta más al aire libre), ' +
        'no por su parcela.',
      'La encuesta incluye entre las instalaciones deportivas las de los centros docentes ' +
        'públicos que pueden usarse fuera del horario lectivo.',
    ])
    expect(v('alumbrado').caveats).toEqual([
      'Declarados con calidad de servicio regular: 100 puntos de luz.',
      'La fase 2021 trae, en lo que aquí se mide, los mismos datos que la fase leída anterior.',
    ])
  })

  it('qué tabla se lee se dice siempre, sin ninguna cuenta y sólo donde toca', () => {
    for (const [prefijo, nota, tabla] of [
      ['viario', PLAZAS, 'INFRAESTR_VIARIA'],
      ['zonas-verdes', TABLA_DE_PARQUES, 'PARQUE'],
    ] as const) {
      expect(nota).not.toMatch(/\d/)
      expect(R.items.filter((r) => r.caveats.includes(nota))).toEqual([v(prefijo)])
      expect(unico([pagina(tabla, 2024)]).caveats).toContain(nota)
    }
  })

  it('con filas apartadas, las notas de las zonas verdes no se contradicen', () => {
    const p = pagina('PARQUE', 2025)
    const filas = (p.filas as FilaEquipamiento[]).map((f, i): FilaEquipamiento => {
      if (i === 0) return { ...f, titular: 'PV' }
      return i === 1 ? { ...f, estado: 'E' } : f
    })
    const r = unico([{ ...p, filas }])
    expect(r.caveats).toEqual([
      'En ejecución: 1 zona verde, contada aparte.',
      '1 zona verde figura con otro titular en la encuesta y no se cuenta.',
      'El porcentaje pesa por la superficie propia de cada sitio (cubierta más al aire libre), ' +
        'no por su parcela.',
      TABLA_DE_PARQUES,
    ])
    // Dos filas apartadas: ninguna frase puede prometer que se cuentan todas.
    expect(r.absoluto).toMatch(/ de 127 zonas verdes$/)
    expect([r.comoSeLee, ...r.caveats].join(' ')).not.toMatch(/todas sus filas|sin quitar/)
  })

  it('las demás notas del viario desaparecen con su condición', () => {
    const j = conFilas(
      crudo('INFRAESTR_VIARIA', 2025),
      (f) => f.estado === 'NP' || f.estado === 'R' || f.tipo_infr === 'TR',
      { longitud: 0 },
    )
    expect(unico([parsePaginaEiel(j, 'INFRAESTR_VIARIA', 2025)]).caveats).toEqual([PLAZAS])
    const obra = unico([alterada('INFRAESTR_VIARIA', primera, { estado: 'E' })])
    expect(con(obra, 'En ejecución')).toEqual(['En ejecución: 8.476 m, contados aparte.'])
    expect(con(v('viario'), 'En ejecución')).toEqual([])
  })

  it('en ejecución, con su unidad, en las otras tres tablas y sólo si hay', () => {
    const nota = (t: TablaEiel, campo: string, cumple: (f: Fila, i: number) => boolean = primera) =>
      con(unico([alterada(t, cumple, { [campo]: 'E' })]), 'En ejecución')
    expect(nota('PARQUE', 'estado')).toEqual(['En ejecución: 1 zona verde, contada aparte.'])
    expect(nota('PARQUE', 'estado', (_f, i) => i < 2)).toEqual([
      'En ejecución: 2 zonas verdes, contadas aparte.',
    ])
    expect(nota('INSTAL_DEPORTIVA', 'estado')).toEqual([
      'En ejecución: 1 instalación, contada aparte.',
    ])
    expect(nota('ALUMBRADO', 'calidad')).toEqual([
      'En ejecución: 365 puntos de luz, contados aparte.',
    ])
    for (const r of R.items) expect(con(r, 'En ejecución')).toEqual([])
  })

  it('el estado regular se dice en las zonas verdes cuando lo hay', () => {
    const r = unico([alterada('PARQUE', (_f, i) => i < 2, { estado: 'R' })])
    expect(con(r, 'regular')).toEqual(['Declaradas en estado regular: 2 zonas verdes.'])
    expect(con(v('zonas-verdes'), 'regular')).toEqual([])
    const regulares = (t: TablaEiel, cumple: (f: Fila, i: number) => boolean, cambio: Fila) =>
      con(unico([alterada(t, cumple, cambio)]), 'regular')
    // Con una sola, la nota va en singular.
    expect(regulares('PARQUE', primera, { estado: 'R' })).toEqual([
      'Declarada en estado regular: 1 zona verde.',
    ])
    const j = conFilas(crudo('INFRAESTR_VIARIA', 2025), (f) => f.estado === 'R', { longitud: 0 })
    const unMetro = conFilas(j, primera, { estado: 'R', longitud: 1 })
    expect(con(unico([parsePaginaEiel(unMetro, 'INFRAESTR_VIARIA', 2025)]), 'regular')).toEqual([
      'Declarado en estado regular: 1 m.',
    ])
    const unaLuz = unico([
      {
        ...luces(2025, 10),
        filas: [
          { ent: '0001', nucleo: '01', calidad: 'B', puntos: 9 },
          { ent: '0001', nucleo: '02', calidad: 'R', puntos: 1 },
        ],
      },
    ])
    expect(con(unaLuz, 'regular')).toEqual([
      'Declarado con calidad de servicio regular: 1 punto de luz.',
    ])
    const sinR = unico([alterada('ALUMBRADO', (f) => f.calidad === 'R', { calidad: 'B' })])
    expect(con(sinR, 'regular')).toEqual([])
  })

  it('los de otro titular se dicen sólo si los hay', () => {
    const una = unico([alterada('PARQUE', primera, { titular: 'PV' })])
    expect(con(una, 'otro titular')).toEqual([
      '1 zona verde figura con otro titular en la encuesta y no se cuenta.',
    ])
    const todas = unico([alterada('INSTAL_DEPORTIVA', () => true, { titular: 'MU' })])
    expect(con(todas, 'otro titular')).toEqual([])
    expect(con(v('zonas-verdes'), 'otro titular')).toEqual([])
  })

  it('la nota de los centros docentes es sólo de las deportivas', () => {
    expect(R.items.filter((r) => con(r, 'centros docentes').length).map((r) => r.id)).toEqual([
      v('deportivas').id,
    ])
  })

  it('fases que miden lo mismo se dicen, y sólo contra la anterior leída', () => {
    const iguales = /mismos datos que la fase leída anterior/
    expect(con(v('viario'), iguales)).toEqual([])
    expect(con(v('deportivas'), iguales)).toEqual([])
    const dos = unico([
      ...PAGINAS.filter((p) => p.tabla === 'PARQUE' && p.fase < 2026),
      comoFase(pagina('PARQUE', 2025), 2026),
    ])
    expect(con(dos, iguales)).toEqual([
      'Las fases 2024 y 2026 traen, en lo que aquí se mide, los mismos datos que la fase leída ' +
        'anterior.',
    ])
    // Vuelve a lo de 2024, pero la anterior leída es 2025: no se dice.
    const vuelve = unico([
      pagina('PARQUE', 2024),
      pagina('PARQUE', 2025),
      comoFase(pagina('PARQUE', 2024), 2026),
    ])
    expect(con(vuelve, iguales)).toEqual([])
  })

  it('los nombres retenidos se dicen sólo si son de la última fase', () => {
    // 2023 trae uno roto y 2025 ninguno.
    expect(con(v('zonas-verdes'), 'ilegible')).toEqual([])
    expect(con(unico([pagina('PARQUE', 2023)]), 'ilegible')).toEqual([
      '1 nombre no se publica porque llega ilegible; su fila se cuenta igual.',
    ])
    const dos = unico([alterada('PARQUE', (_f, i) => i < 2, { nombre: '' })])
    expect(con(dos, 'ilegibles')).toEqual([
      '2 nombres no se publican porque llegan ilegibles; sus filas se cuentan igual.',
    ])
  })

  it('sin peso valorado no hay resultado, y se dice cuál falta y por qué', () => {
    const ajenas = alterada('INSTAL_DEPORTIVA', () => true, { titular: 'PV' })
    const r = resultados([...PAGINAS.filter((p) => p.tabla !== 'INSTAL_DEPORTIVA'), ajenas])
    expect(r.items.map((i) => i.id)).toEqual(IDS_EIEL.filter((id) => !id.startsWith('deportivas')))
    expect(r.omitidas).toEqual([
      {
        tabla: 'INSTAL_DEPORTIVA',
        motivo: 'la fase 2025 no trae superficie propia de titular municipal con grado',
      },
    ])
  })

  it('una tabla sin ninguna fase con datos se omite, y se dice', () => {
    const r = resultados([pagina('ALUMBRADO', 2025), pagina('PARQUE', 2026)])
    expect(r.items.map((i) => i.servicioRelacionado)).toEqual(['a165-coste-unitario'])
    expect(r.omitidas.map((o) => o.tabla)).toEqual([
      'INFRAESTR_VIARIA',
      'PARQUE',
      'INSTAL_DEPORTIVA',
    ])
    for (const o of r.omitidas) expect(o.motivo).toBe('ninguna fase leída trae datos')
  })

  it('una fase antigua sin nada valorado no es un 0 en la serie', () => {
    const r = unico([alterada('PARQUE', () => true, { estado: 'E' }, 2024), pagina('PARQUE', 2025)])
    expect(r.serie.map((p) => p.anio)).toEqual([2025])
    expect(r.contexto).toBeUndefined()
  })

  it('las fases que se dicen leídas son las que traen la cifra; las otras, en una nota', () => {
    const sinGrado = (fase: number) => alterada('PARQUE', () => true, { estado: 'E' }, fase)
    const una = unico([sinGrado(2024), pagina('PARQUE', 2025)])
    expect(una.comoSeLee).toContain('aquí se lee la fase 2025.')
    expect(con(una, 'ninguno con grado')).toEqual([
      'La fase 2024 tiene datos, pero ninguno con grado en lo que aquí se mide.',
    ])
    // Las dos sin grado son iguales entre sí: no se cuenta otra vez de una fase que no se lee.
    const dos = unico([
      sinGrado(2021),
      sinGrado(2022),
      pagina('PARQUE', 2024),
      pagina('PARQUE', 2025),
    ])
    expect(dos.comoSeLee).toContain('aquí se leen las fases 2024 y 2025.')
    expect(con(dos, 'ninguno con grado')).toEqual([
      'Las fases 2021 y 2022 tienen datos, pero ninguno con grado en lo que aquí se mide.',
    ])
    expect(con(dos, 'mismos datos')).toEqual([])
    expect(con(dos, /\b202[12]\b/)).toHaveLength(1)
    for (const r of R.items) expect(con(r, 'ninguno con grado')).toEqual([])
  })

  it.each([
    ['PARQUE', { s_cubi: 0, s_aire: 0 }, 'sitios con grado, pero sin superficie propia anotada'],
    [
      'INSTAL_DEPORTIVA',
      { s_cubi: 0, s_aire: 0 },
      'sitios con grado, pero sin superficie propia anotada',
    ],
    ['INFRAESTR_VIARIA', { longitud: 0 }, 'calles o plazas con grado, pero sin metros anotados'],
    [
      'ALUMBRADO',
      { puntos_luz: 0 },
      'tramos de alumbrado con grado, pero sin puntos de luz anotados',
    ],
  ] as const)('%s: con grado y sin peso no se dice que falte el grado', (tabla, aCero, que) => {
    const sinPeso = (fase: number) => alterada(tabla, () => true, aCero, fase)
    const una = unico([sinPeso(2024), pagina(tabla, 2025)])
    expect(una.serie.map((p) => p.anio)).toEqual([2025])
    expect(con(una, 'ninguno con grado')).toEqual([])
    expect(con(una, 'no da un porcentaje')).toEqual([
      `La fase 2024 tiene ${que}, y no da un porcentaje.`,
    ])
    const dos = unico([sinPeso(2023), sinPeso(2024), pagina(tabla, 2025)])
    expect(con(dos, 'no dan un porcentaje')).toEqual([
      `Las fases 2023 y 2024 tienen ${que}, y no dan un porcentaje.`,
    ])
    for (const r of R.items) expect(con(r, /no dan? un porcentaje/)).toEqual([])
  })

  it('una fase sin grado y otra con grado y sin peso: cada una, su frase', () => {
    const r = unico([
      alterada('PARQUE', () => true, { estado: 'E' }, 2023),
      alterada('PARQUE', () => true, { s_cubi: 0, s_aire: 0 }, 2024),
      pagina('PARQUE', 2025),
    ])
    expect(con(r, /\b202[34]\b/)).toEqual([
      'La fase 2023 tiene datos, pero ninguno con grado en lo que aquí se mide.',
      'La fase 2024 tiene sitios con grado, pero sin superficie propia anotada, y no da un porcentaje.',
    ])
  })

  it('una fase con filas de las dos clases: hay grado, y sin peso no da porcentaje', () => {
    // La primera, con grado y sin superficie; las demás, en ejecución, sin grado.
    const j = conFilas(crudo('PARQUE', 2025), (_f, i) => i > 0, { estado: 'E' })
    const mezcla = {
      ...parsePaginaEiel(conFilas(j, primera, { s_cubi: 0, s_aire: 0 }), 'PARQUE', 2025),
      fase: 2024,
    }
    const r = unico([mezcla, pagina('PARQUE', 2025)])
    expect(r.serie.map((p) => p.anio)).toEqual([2025])
    expect(con(r, /\b2024\b/)).toEqual([
      'La fase 2024 tiene sitios con grado, pero sin superficie propia anotada, y no da un porcentaje.',
    ])
  })

  it('el grado de otro titular o de una travesía no es de lo que aquí se mide', () => {
    const ajenas = unico([
      alterada('PARQUE', () => true, { titular: 'PV' }, 2024),
      pagina('PARQUE', 2025),
    ])
    const travesias = unico([
      alterada('INFRAESTR_VIARIA', () => true, { tipo_infr: 'TR' }, 2024),
      pagina('INFRAESTR_VIARIA', 2025),
    ])
    for (const r of [ajenas, travesias]) {
      expect(con(r, 'ninguno con grado')).toHaveLength(1)
      expect(con(r, 'no da un porcentaje')).toEqual([])
    }
  })

  it('en cada resultado, comoSeLee nombra justo las fases de su serie', () => {
    for (const r of R.items) {
      const dichas = r.comoSeLee.match(/\b20\d\d\b/g)?.map(Number)
      expect(dichas).toEqual(r.serie.map((p) => p.anio))
    }
  })

  it('ningún campo de persona ni mitad de cociente', () => {
    const claves = new Set<string>()
    const recorrer = (x: unknown): void => {
      if (typeof x !== 'object' || x === null) return
      if (!Array.isArray(x)) Object.keys(x).forEach((k) => claves.add(k))
      Object.values(x).forEach(recorrer)
    }
    recorrer(SNAP)
    recorrer(R)
    expect(claves).toContain('m2Propia')
    expect(claves).toContain('comoSeLee')
    const vetada =
      /persona|concejal|alcald|cargo|speaker|curator|quote|pleno|severity|numerador|denominador/i
    expect([...claves].filter((k) => vetada.test(k))).toEqual([])
  })

  it('ninguna frase valora ni atribuye las travesías a nadie', () => {
    for (const r of R.items) {
      const prosa = [r.etiqueta, r.absoluto, r.comoSeLee, r.contexto, ...r.caveats].join(' ')
      expect(prosa).not.toMatch(/mejor|peor|empeora|abandon|deterior|descuid/i)
    }
    const travesias = v('viario').caveats.filter((c) => /traves/i.test(c))
    expect(travesias).toHaveLength(1)
    expect(travesias[0]).not.toMatch(/municipal|titular|propiedad|ayuntamiento|Generalitat|Estado/)
  })

  it('TABLA_EIEL_DE_SERVICIO apunta a tablas del snapshot y a tarjetas que existen', () => {
    const { indicadores } = JSON.parse(
      readFileSync(join(__dirname, '..', 'public', 'data', 'indicadores.json'), 'utf8'),
    ) as { indicadores: { id: string }[] }
    const tarjetas = indicadores.map((i) => i.id)
    expect(tarjetas.length).toBeGreaterThan(0)
    for (const r of R.items) expect(tarjetas).toContain(r.servicioRelacionado)

    const clavePorServicio = Object.fromEntries(
      R.items.map((r) => [
        r.servicioRelacionado,
        CLAVE_DE_TABLA[TABLAS_EIEL[IDS_EIEL.indexOf(r.id)]],
      ]),
    )
    const pares = Object.entries(TABLA_EIEL_DE_SERVICIO)
    expect(pares.length).toBeGreaterThan(0)
    for (const [servicio, clave] of pares) {
      expect(SNAP.tablas[clave]).toHaveProperty('ultimo')
      expect(clavePorServicio[servicio]).toBe(clave)
    }
  })
})

// ── La orden en dos pasos ────────────────────────────────────────────────────

/** El mismo snapshot después de pasar por el disco, con otra fecha si se pide. */
const deDisco = (s: EielSnapshot, generatedAt = s.generatedAt): EielSnapshot =>
  JSON.parse(JSON.stringify({ ...s, generatedAt }))
/** Las mismas páginas con una sustituida: la fase vuelve a entregarse. */
const conPagina = (nueva: PaginaEiel) =>
  construir(PAGINAS.map((p) => (p.tabla === nueva.tabla && p.fase === nueva.fase ? nueva : p)))
const LICENCIA = FUENTE_DE_PRUEBA.licenciaComprobada

describe('huellaDeSnapshot', () => {
  it('no mira la fecha ni el paso por el disco, y sí todo lo demás', () => {
    const base = huellaDeSnapshot(SNAP)
    expect(huellaDeSnapshot(deDisco(SNAP, '2027-06-01T00:00:00Z'))).toBe(base)
    // El orden de las claves no es contenido.
    const alReves = Object.fromEntries(Object.entries(SNAP).reverse()) as unknown as EielSnapshot
    expect(Object.keys(alReves)).not.toEqual(Object.keys(SNAP))
    expect(huellaDeSnapshot(alReves)).toBe(base)
    expect(huellaDeSnapshot({ ...SNAP, fuente: { ...SNAP.fuente, licencia: 'otra' } })).not.toBe(
      base,
    )
  })

  it('un nombre cambiado también cuenta: se publica', () => {
    const otro = conPagina(alterada('PARQUE', (f) => f.nombre === 'MAS DE BALO 1', { nombre: 'X' }))
    expect(otro.tablas.zonasVerdes.porFase).toEqual(SNAP.tablas.zonasVerdes.porFase)
    expect(huellaDeSnapshot(otro)).not.toBe(huellaDeSnapshot(SNAP))
  })
})

/** Lo que sigue al nombre de «MAS DE BALO 1» en cada línea. */
const BALO = '(0005) · 60.305 m², parcela de 60.305 m²'
const NO_APARECE = 'en esa fase ya no aparece ningún sitio con ese nombre en esa entidad'
const NO_SE_SABE =
  'esa fila ya no está en la lista; con lo leído no se sabe si cambió de grado o de medidas, ' +
  'o si ya no aparece'
const NO_ES_UNICO = 'no se puede saber qué fue de él: su nombre no es único'

describe('decidirEscritura', () => {
  const decidir = (a: Partial<Parameters<typeof decidirEscritura>[0]>) =>
    decidirEscritura({
      previo: deDisco(SNAP),
      nuevo: SNAP,
      licencia: LICENCIA,
      veda: false,
      confirmar: true,
      ...a,
    })
  /** 2025 es la última fase; 2024, una cerrada. */
  const ULTIMA = conPagina(alterada('PARQUE', primera, { estado: 'M' }))
  const CERRADA = conPagina(comoFase(pagina('PARQUE', 2025), 2024))

  it('la licencia aún no se ha comprobado: la rellena la respuesta del ministerio', () => {
    expect(licenciaComprobada).toBeNull()
  })

  it('sin licencia no se escribe nunca, y es lo primero que se mira', () => {
    for (const previo of [null, deDisco(SNAP), deDisco(CERRADA)]) {
      for (const veda of [true, false]) {
        for (const confirmar of [true, false]) {
          expect(decidir({ previo, veda, confirmar, licencia: null })).toMatchObject({
            escribir: false,
            motivo: 'sin-licencia',
          })
        }
      }
    }
    // Los cambios se dicen igual: el avance sirve para leerlos.
    expect(decidir({ licencia: null, nuevo: ULTIMA }).cambios).not.toEqual([])
  })

  it.each(['atribucion', 'licencia'] as const)(
    'con la licencia comprobada pero sin el texto de «%s», tampoco',
    (campo) => {
      const nuevo = { ...SNAP, fuente: { ...SNAP.fuente, [campo]: null } }
      expect(decidir({ previo: null, nuevo })).toMatchObject({
        escribir: false,
        motivo: 'sin-licencia',
      })
    },
  )

  it('la misma regla para la orden entera, antes de preguntar a nadie', () => {
    const { fuente } = SNAP
    expect(faltaLaLicencia(fuente)).toBe(false)
    expect(faltaLaLicencia({ ...fuente, licenciaComprobada: null })).toBe(true)
    expect(faltaLaLicencia({ ...fuente, atribucion: null })).toBe(true)
    expect(faltaLaLicencia({ ...fuente, licencia: null })).toBe(true)
  })

  it('lo mismo con otra fecha es sin-cambios: sólo se vuelve a fechar si se confirma', () => {
    const previo = deDisco(SNAP, '2026-01-01T00:00:00Z')
    const sinCambios = { motivo: 'sin-cambios', cambios: [] }
    expect(decidir({ previo })).toEqual({ escribir: true, ...sinCambios })
    expect(decidir({ previo, confirmar: false })).toEqual({ escribir: false, ...sinCambios })
    // En veda también: las cifras son las mismas.
    expect(decidir({ previo, veda: true })).toEqual({ escribir: true, ...sinCambios })
  })

  it.each([
    ['una fase cerrada que vuelve a entregarse', deDisco(SNAP), CERRADA],
    ['la última fase, que vuelve a entregarse', deDisco(SNAP), ULTIMA],
    ['una fase nueva', deDisco(construir(PAGINAS.filter((p) => p.fase < 2025))), SNAP],
    ['la primera escritura', null, SNAP],
  ])('en veda no se escribe: %s', (_n, previo, nuevo) => {
    const d = decidir({ previo, nuevo, veda: true })
    expect(d).toMatchObject({ escribir: false, motivo: 'veda' })
    expect(d.cambios).not.toEqual([])
  })

  it('con cambios y sin confirmar, no se escribe; confirmado, sí', () => {
    expect(decidir({ nuevo: ULTIMA, confirmar: false })).toMatchObject({
      escribir: false,
      motivo: 'sin-confirmar',
    })
    expect(decidir({ nuevo: ULTIMA })).toMatchObject({ escribir: true, motivo: 'confirmado' })
    expect(decidir({ previo: null })).toMatchObject({ escribir: true, motivo: 'confirmado' })
  })

  it('una fase que vuelve a entregarse sale con su tabla y su fase, y sólo ella', () => {
    const { cambios } = decidir({ nuevo: CERRADA })
    expect(cambios.filter((c) => c.includes('fase'))).toEqual([
      'PARQUE · fase 2024: vuelve a entregarse con otras medidas',
    ])
  })

  it('una fase nueva y una que se queda sin datos se dicen, cada una como lo que es', () => {
    const sin2025 = construir(PAGINAS.filter((p) => !(p.tabla === 'ALUMBRADO' && p.fase === 2025)))
    expect(decidir({ previo: deDisco(sin2025) }).cambios).toContain('ALUMBRADO · fase 2025: nueva')
    expect(decidir({ nuevo: sin2025 }).cambios).toContain(
      'ALUMBRADO · fase 2025: tenía datos y ahora no',
    )
  })

  it('un valor que cambia sale con las dos cifras; los demás no salen', () => {
    const antes = construir(
      PAGINAS.filter((p) => !(p.tabla === 'INFRAESTR_VIARIA' && p.fase > 2024)),
    )
    const { cambios } = decidir({ previo: deDisco(antes) })
    const valores = cambios.filter((c) => IDS_EIEL.some((id) => c.startsWith(id)))
    expect(valores).toEqual([`${v('viario').id}: 0,3319 % → 2,6977 %`])
  })

  it('un resultado que aparece o desaparece no se lee como un cero', () => {
    const sinLuz = construir(PAGINAS.filter((p) => p.tabla !== 'ALUMBRADO'))
    const { id } = v('alumbrado')
    expect(decidir({ previo: deDisco(sinLuz) }).cambios).toContain(
      `${id}: sin resultado → 4,9173 %`,
    )
    expect(decidir({ nuevo: sinLuz }).cambios).toContain(`${id}: 4,9173 % → sin resultado`)
  })

  it('lo que cambia sin mover una medida también se dice: ningún cambio sale mudo', () => {
    const otra = alterada('PARQUE', (f) => f.nombre === 'MAS DE BALO 1', { nombre: 'X' })
    const nuevo = conPagina(otra)
    expect(decidir({ nuevo, paginas: [otra] }).cambios).toEqual([
      `PARQUE · fase 2025, declarados en mal estado: sale «MAS DE BALO 1» ${BALO}: ${NO_APARECE}`,
      `PARQUE · fase 2025, declarados en mal estado: entra «X» ${BALO}`,
    ])
    // Sin las páginas no se adivina por qué falta.
    expect(decidir({ nuevo }).cambios[0]).toMatch(new RegExp(`: ${NO_SE_SABE}$`))
    const fuente = { ...SNAP, fuente: { ...SNAP.fuente, licencia: 'otra licencia' } }
    expect(decidir({ nuevo: fuente }).cambios).toEqual(['también cambia: fuente'])
  })
})

describe('un cambio no tapa otro de la misma tabla', () => {
  const cambios = (previo: EielSnapshot, nuevo: EielSnapshot, paginas: PaginaEiel[] = []) =>
    decidirEscritura({
      previo: deDisco(previo),
      nuevo,
      paginas,
      licencia: LICENCIA,
      veda: false,
      confirmar: false,
    }).cambios

  it('una fase que vuelve a entregarse y, en ella, un nombre cambiado: salen los dos', () => {
    const j = conFilas(crudo('PARQUE', 2025), primera, { s_sola: 29301 })
    const otra = parsePaginaEiel(
      conFilas(j, (f) => f.nombre === 'MAS DE BALO 1', { nombre: 'X' }),
      'PARQUE',
      2025,
    )
    expect(cambios(SNAP, conPagina(otra), [otra])).toEqual([
      'PARQUE · fase 2025: vuelve a entregarse con otras medidas',
      `PARQUE · fase 2025, declarados en mal estado: sale «MAS DE BALO 1» ${BALO}: ${NO_APARECE}`,
      `PARQUE · fase 2025, declarados en mal estado: entra «X» ${BALO}`,
    ])
  })

  /** Dos de la MISMA entidad y distinta superficie: con el nombre y la entidad no se nota. */
  const pareja = () => {
    const { filas } = SNAP.tablas.zonasVerdes.ultimo
    const a = filas[0]
    const b = filas.find((m) => m.entidad === a.entidad && m.m2Propia !== a.m2Propia)
    expect(b).toBeDefined()
    return [a, b]
  }
  /** La página con esos dos nombres cruzados y nada más. */
  const cruzados = (j: Crudo) => {
    const [a, b] = pareja().map((m) => m.nombre)
    const fila = (n: string) => j.content.findIndex((f) => f.nombre === n)
    const [ia, ib] = [fila(a), fila(b)]
    expect(Math.min(ia, ib)).toBeGreaterThanOrEqual(0)
    const conA = conFilas(j, (_f, i) => i === ia, { nombre: b })
    return conPagina(
      parsePaginaEiel(
        conFilas(conA, (_f, i) => i === ib, { nombre: a }),
        'PARQUE',
        2025,
      ),
    )
  }

  it('dos nombres que se cruzan salen, con el sitio que deja y toma cada uno', () => {
    const [a, b] = pareja()
    const c = cambios(SNAP, cruzados(crudo('PARQUE', 2025)))
    expect(c).toHaveLength(4)
    for (const m of [a, b]) {
      expect(c.filter((l) => l.includes(` sale «${m.nombre}» `))).toHaveLength(1)
      expect(c.filter((l) => l.includes(` entra «${m.nombre}» `))).toHaveLength(1)
    }
  })

  it('y salen también si la fase vuelve a entregarse', () => {
    const j = conFilas(crudo('PARQUE', 2025), primera, { s_sola: 29301 })
    const c = cambios(SNAP, cruzados(j))
    expect(c[0]).toBe('PARQUE · fase 2025: vuelve a entregarse con otras medidas')
    expect(c.filter((l) => / (sale|entra) «/.test(l))).toHaveLength(4)
  })

  describe('un sitio que sale de la lista: lo que dicen los datos, y nada más', () => {
    const esBalo = (f: Fila) => f.nombre === 'MAS DE BALO 1'
    const sale = (previo: EielSnapshot, paginas: PaginaEiel[]) =>
      cambios(previo, construir(paginas), paginas).filter((c) => /^PARQUE .* sale /.test(c))
    const linea = (que: string, fase = 2025) =>
      `PARQUE · fase ${fase}, declarados en mal estado: sale «MAS DE BALO 1» ${BALO}${que}`

    it.each([
      [{ estado: 'B' }, 'ya no se declara en mal estado en esa fase: consta como «Bueno»'],
      [{ estado: 'E' }, 'ya no se declara en mal estado en esa fase: consta como «En ejecución»'],
      [{ titular: 'PV' }, 'en esa fase figura con otro titular y no se cuenta'],
      [
        { s_aire: 1 },
        'sigue declarado en mal estado en esa fase, con otra superficie u otra parcela',
      ],
    ])('con %j', (cambio, que) => {
      expect(sale(SNAP, [alterada('PARQUE', esBalo, cambio)])).toEqual([linea(`: ${que}`)])
    })

    it('si la última fase es otra, se dice de cuál venía', () => {
      const nueva = alterada('PARQUE', esBalo, { estado: 'R' }, 2026)
      expect(sale(SNAP, [pagina('PARQUE', 2025), nueva])).toEqual([
        linea(
          ' (estaba en la de la fase 2025): ' +
            'ya no se declara en mal estado en esa fase: consta como «Regular»',
          2026,
        ),
      ])
    })

    it('sin un nombre legible y único no se dice cuál de las cosas pasó', () => {
      const { nombre: otro } = SNAP.tablas.zonasVerdes.ultimo.filas.find(
        (m) => m.entidad === '0005' && m.nombre !== 'MAS DE BALO 1',
      )
      // Dos sitios con el mismo nombre en la misma entidad: cualquiera podría ser el que sale.
      const dos = parsePaginaEiel(
        conFilas(
          conFilas(crudo('PARQUE', 2025), esBalo, { estado: 'B' }),
          (f) => f.nombre === otro,
          { nombre: 'MAS DE BALO 1' },
        ),
        'PARQUE',
        2025,
      )
      expect(sale(SNAP, [dos])).toContain(linea(`: ${NO_ES_UNICO}`))
      const sinNombre = construir([alterada('PARQUE', esBalo, { nombre: '' })])
      expect(sale(sinNombre, [alterada('PARQUE', esBalo, { estado: 'B' })])).toEqual([
        `PARQUE · fase 2025, declarados en mal estado: sale [nombre ilegible] ${BALO}: ${NO_SE_SABE}`,
      ])
    })

    describe('un tocayo que no estaba en la lista', () => {
      // «PARC VENTAS DEL POYO 4» son dos sitios de la 0003 en la página real: uno en M
      // (8.961 m²) y otro en B (3.352 m²).
      const POYO = 'PARC VENTAS DEL POYO 4'
      const enM = (f: Fila) => f.nombre === POYO && f.estado === 'M'
      const sinLaM = (fase = 2025): PaginaEiel => {
        const j = crudo('PARQUE', 2025)
        const content = j.content.filter((f) => !enM(f))
        expect(content).toHaveLength(j.content.length - 1)
        return {
          ...parsePaginaEiel({ ...j, content, totalElements: content.length }, 'PARQUE', 2025),
          fase,
        }
      }
      const delPoyo = (previo: EielSnapshot, paginas: PaginaEiel[]) => {
        const lineas = sale(previo, paginas).filter((l) => l.includes(POYO))
        expect(lineas).toHaveLength(1)
        return lineas[0]
      }

      it.each([
        ['la misma fase, vuelta a entregar', [sinLaM()]],
        ['una fase nueva', [pagina('PARQUE', 2025), sinLaM(2026)]],
      ])('si el que estaba en M desaparece, no se le da el grado del otro: %s', (_q, paginas) => {
        const l = delPoyo(SNAP, paginas)
        expect(l.endsWith(`: ${NO_ES_UNICO}`)).toBe(true)
        expect(l).not.toContain('Bueno')
      })

      it('ni se dice que siga con otra superficie si el que queda en M es el otro', () => {
        const otro = parsePaginaEiel(
          conFilas(crudo('PARQUE', 2025), enM, { nombre: 'OTRO NOMBRE' }),
          'PARQUE',
          2025,
        )
        const pag = {
          ...otro,
          filas: (otro.filas as FilaEquipamiento[]).map((f) =>
            f.nombre === POYO ? { ...f, estado: 'M' as const } : f,
          ),
        } as PaginaEiel
        expect(delPoyo(SNAP, [pag]).endsWith(`: ${NO_ES_UNICO}`)).toBe(true)
      })
    })

    it('si ninguna fase trae ya datos de la tabla, no se inventa una fase', () => {
      const c = sale(SNAP, [pagina('PARQUE', 2026), pagina('ALUMBRADO', 2025)])
      expect(c).toContain(
        `PARQUE · declarados en mal estado: sale «MAS DE BALO 1» ${BALO} ` +
          '(estaba en la de la fase 2025): ninguna fase leída trae ya datos de esta tabla',
      )
    })
  })

  it('cualquier hoja o lista del snapshot que cambie da al menos un cambio, y con nombre', () => {
    type Ruta = (string | number)[]
    const hojas: Ruta[] = []
    const listas: Ruta[] = []
    const recorrer = (x: unknown, ruta: Ruta): void => {
      if (typeof x !== 'object' || x === null) return void hojas.push(ruta)
      if (Array.isArray(x)) {
        if (x.length > 1) listas.push(ruta)
        x.forEach((v, i) => recorrer(v, [...ruta, i]))
      } else Object.entries(x).forEach(([k, v]) => recorrer(v, [...ruta, k]))
    }
    const { generatedAt: _g, ...escrito } = SNAP
    recorrer(escrito, [])
    expect(hojas.length).toBeGreaterThan(200)
    expect(listas.length).toBeGreaterThan(5)

    const con = (ruta: Ruta, cambiar: (v: any) => unknown) => {
      const s = deDisco(SNAP)
      const padre = ruta.slice(0, -1).reduce<any>((o, k) => o[k], s)
      padre[ruta.at(-1)] = cambiar(padre[ruta.at(-1)])
      return s
    }
    const mudas: string[] = []
    const probar = (ruta: Ruta, s: EielSnapshot) => {
      const c = cambios(SNAP, s)
      if (!c.length || c.some((l) => l.includes('no sabe nombrar'))) mudas.push(ruta.join('.'))
    }
    for (const r of hojas) {
      probar(
        r,
        con(r, (v) => (typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : `${v}x`)),
      )
    }
    for (const r of listas) {
      probar(
        r,
        con(r, (v) => [...v].reverse()),
      )
      probar(
        r,
        con(r, (v) => v.slice(1)),
      )
    }
    expect(mudas).toEqual([])
  })

  it('algo que esta versión no conoce tampoco sale mudo', () => {
    const previo = { ...SNAP, otraClave: 1 } as EielSnapshot
    expect(cambios(previo, SNAP)).toEqual(['cambia algo que este avance no sabe nombrar'])
  })

  it('una fase nueva y un nombre que se arregla en otra ya leída: salen los dos', () => {
    // 2023 trae un nombre roto; que la fuente lo corrija no mueve ninguna medida.
    const sin2025 = construir(PAGINAS.filter((p) => !(p.tabla === 'PARQUE' && p.fase === 2025)))
    const nuevo = conPagina(comoFase(pagina('PARQUE', 2024), 2023))
    const c = cambios(sin2025, nuevo)
    expect(c).toContain('PARQUE · fase 2025: nueva')
    expect(c.at(-1)).toMatch(/^también cambia: .*tablas\.zonasVerdes/)
  })

  it('una fase que vuelve a entregarse con un nombre ilegible lo dice', () => {
    const nuevo = conPagina(alterada('PARQUE', primera, { nombre: '', s_sola: 29301 }))
    expect(cambios(SNAP, nuevo)).toEqual([
      'PARQUE · fase 2025: vuelve a entregarse con otras medidas',
      'PARQUE · fase 2025: nombres ilegibles, 0 → 1',
    ])
  })
})

describe('listaDeMalos', () => {
  it('los nombres de la última fase, como los escribe la fuente', () => {
    const lista = listaDeMalos(SNAP)
    const { zonasVerdes, deportivas } = SNAP.tablas
    expect(lista).toHaveLength(zonasVerdes.ultimo.filas.length + deportivas.ultimo.filas.length)
    expect(lista[0]).toBe(`PARQUE · fase 2025: «MAS DE BALO 1» ${BALO}`)
    expect(lista).toContain(
      'INSTAL_DEPORTIVA · fase 2025: «POLIDEPORTIVO MUNICIPAL» (0002) · 16.077 m², parcela de 20.441 m²',
    )
  })

  it('un nombre retenido no se inventa', () => {
    const s = construir([alterada('PARQUE', primera, { nombre: '', estado: 'M' })])
    expect(listaDeMalos(s)).toContain(
      'PARQUE · fase 2025: [nombre ilegible] (0001) · 29.300 m², parcela de 29.300 m²',
    )
  })
})

describe('resultadosPublicables', () => {
  it('con la licencia puesta, lo mismo que resultadosEiel', () => {
    expect(resultadosPublicables(SNAP)).toEqual(R)
  })

  it('lo que el validador rechaza no pasa del avance', () => {
    const fuente = { ...SNAP.fuente, url: '' }
    expect(() => resultadosPublicables({ ...SNAP, fuente })).toThrow(/^\[resultados\]/)
  })
})

describe('pedirEiel', () => {
  /** Nunca sale a la red: `pedirEiel` exige que le den con qué pedir. */
  const con200 = (cuerpo: string, status = 200) =>
    (async () => new Response(cuerpo, { status })) as typeof fetch

  it('devuelve el cuerpo tal cual y pide la tabla y la fase que se le dicen', async () => {
    const vistas: [string, RequestInit][] = []
    const espia = (async (url: string, init: RequestInit) => {
      vistas.push([url, init])
      return new Response('{"a":1}')
    }) as unknown as typeof fetch
    expect(await pedirEiel('PARQUE', 2025, espia)).toBe('{"a":1}')
    expect(vistas).toHaveLength(1)
    expect(vistas[0][0]).toMatch(/\/PARQUE\?operacion=I$/)
    expect(vistas[0][1].headers).toMatchObject({ ineCode: '46', municipio: '214', fase: '2025' })
  })

  it('un fallo de red o un plazo agotado dice qué se pedía, y conserva la causa', async () => {
    const causa = new TypeError('fetch failed')
    const cae = (async () => {
      throw causa
    }) as typeof fetch
    await expect(pedirEiel('PARQUE', 2024, cae)).rejects.toMatchObject({
      message: '[eiel] PARQUE fase 2024: no se pudo leer la fuente (fetch failed)',
      cause: causa,
    })
    // El plazo también puede agotarse a mitad del cuerpo.
    const aMedias = (async () => ({
      status: 200,
      text: async () => {
        throw new DOMException('timeout', 'TimeoutError')
      },
    })) as unknown as typeof fetch
    await expect(pedirEiel('ALUMBRADO', 2021, aMedias)).rejects.toThrow(
      /^\[eiel\] ALUMBRADO fase 2021: .*timeout/,
    )
  })

  it.each([404, 429, 500, 204])('un %i no es una página', async (status) => {
    const res = (async () => ({ status, text: async () => '{}' })) as unknown as typeof fetch
    await expect(pedirEiel('PARQUE', 2025, res)).rejects.toThrow(
      `[eiel] PARQUE fase 2025: HTTP ${status}`,
    )
    await expect(pedirEiel('PARQUE', 2025, con200('{}'))).resolves.toBe('{}')
  })
})

describe('pedirEiel: el estado y la causa', () => {
  it('un estado que no es 200 se dice aunque el cuerpo no se pueda leer', async () => {
    const text = vi.fn(async () => {
      throw new Error('cuerpo roto')
    })
    const res = (async () => ({ status: 503, text })) as unknown as typeof fetch
    await expect(pedirEiel('PARQUE', 2025, res)).rejects.toThrow(
      '[eiel] PARQUE fase 2025: HTTP 503',
    )
    expect(text).not.toHaveBeenCalled()
  })

  it('conCausas baja hasta el motivo de la red, sin repetir lo ya dicho', async () => {
    const dns = Object.assign(new Error('getaddrinfo ENOTFOUND ejemplo.test'), {
      code: 'ENOTFOUND',
    })
    const cae = (async () => {
      throw new TypeError('fetch failed', { cause: dns })
    }) as typeof fetch
    const err = await pedirEiel('PARQUE', 2024, cae).catch((e: unknown) => e)
    expect(conCausas(err)).toBe(
      '[eiel] PARQUE fase 2024: no se pudo leer la fuente (fetch failed) · ' +
        'causa: getaddrinfo ENOTFOUND ejemplo.test',
    )
    // Node deja vacío el mensaje de un AggregateError: queda el código.
    const varios = Object.assign(new AggregateError([]), { code: 'ECONNREFUSED' })
    expect(conCausas(new Error('no hay red', { cause: varios }))).toBe(
      'no hay red · causa: ECONNREFUSED',
    )
    expect(conCausas(new Error('a secas'))).toBe('a secas')
    expect(conCausas('un texto')).toBe('un texto')
  })
})

describe('confirmarAvance', () => {
  const EL = '2026-12-22T10:00:00.000Z'
  const alCabo = (horas: number) => new Date(Date.parse(EL) + horas * 3_600_000)
  const avance = { huella: huellaDeSnapshot(SNAP), consultadoEl: EL }
  const confirmar = (a: unknown, ahora = alCabo(1), s = SNAP) =>
    confirmarAvance({ avance: a, ahora, reconstruir: (generatedAt) => ({ ...s, generatedAt }) })

  it('el mismo avance se confirma, con la fecha en que se consultó', async () => {
    const s = await confirmar(avance)
    expect(s.generatedAt).toBe(EL)
    expect(huellaDeSnapshot(s)).toBe(avance.huella)
  })

  it.each([
    ['no hay avance', null],
    ['no es un avance', 'hola'],
    ['le falta la huella', { consultadoEl: EL }],
    ['le falta la fecha', { huella: avance.huella }],
    ['la fecha no es una fecha', { ...avance, consultadoEl: 'ayer' }],
  ])('se niega sin reconstruir nada: %s', async (_n, a) => {
    await expect(
      confirmarAvance({
        avance: a,
        ahora: alCabo(1),
        reconstruir: () => {
          throw new Error('no debía leer la caché')
        },
      }),
    ).rejects.toThrow(/^\[eiel\] no se confirma: .*avance/)
  })

  it('caduca a las 24 horas, y uno del futuro tampoco vale', async () => {
    expect(HORAS_DE_AVANCE).toBe(24)
    await expect(confirmar(avance, alCabo(23.9))).resolves.toBeDefined()
    await expect(confirmar(avance, alCabo(24))).rejects.toThrow(/^\[eiel\].*avance/)
    await expect(confirmar(avance, alCabo(-1))).rejects.toThrow(/^\[eiel\].*avance/)
  })

  it('si lo guardado ya no es lo que se leyó, se niega', async () => {
    const otro = conPagina(alterada('PARQUE', primera, { estado: 'M' }))
    await expect(confirmar(avance, alCabo(1), otro)).rejects.toThrow(/^\[eiel\].*avance/)
  })
})

describe('exigirAlgunDato', () => {
  it('todo vacío es una lectura rota, no una encuesta sin nada', () => {
    expect(() => exigirAlgunDato(construir([pagina('PARQUE', 2026)]))).toThrow(/^\[eiel\]/)
    expect(() => exigirAlgunDato(construir([]))).toThrow(/^\[eiel\]/)
    expect(() => exigirAlgunDato(SNAP)).not.toThrow()
  })
})

describe('eielParaIndicadores', () => {
  const nunca = (que: string) => () => {
    throw new Error(`no debía leer ${que}`)
  }
  const ajeno = { id: 'otro-resultado', valor: 1 }
  const viejos = R.items.map((r) => ({ ...r, valor: 1.5, comoSeLee: 'la prosa de antes' }))
  const bloque = (items: unknown) => ({ resultados: { items, ausencias: [] } })
  const enDisco = bloque([ajeno, ...viejos])
  const VEDA = '2027-05-24'
  const SIN_FICHERO = 'sin resultado de EIEL — no hay eiel.json'

  const resolver = (a: Partial<Parameters<typeof eielParaIndicadores>[0]>) =>
    eielParaIndicadores({
      hayFichero: true,
      snapshot: nunca('eiel.json'),
      indicadores: nunca('indicadores.json'),
      veda: () => null,
      ...a,
    })

  it.each([
    ['indicadores.json no trae ninguno', bloque([ajeno])],
    ['no hay indicadores.json', null],
  ])('sin eiel.json ni nada publicado, no se pregunta por la veda: %s', (_n, j) => {
    expect(
      resolver({ hayFichero: false, indicadores: () => j, veda: nunca('promises.json') }),
    ).toEqual({ items: [], avisos: [SIN_FICHERO] })
  })

  it('sin eiel.json pero con resultados publicados, sí: en veda se conservan', () => {
    const a = { hayFichero: false, indicadores: () => enDisco }
    expect(resolver({ ...a, veda: () => VEDA }).items).toEqual(viejos)
    expect(resolver(a)).toEqual({ items: [], avisos: [SIN_FICHERO] })
    expect(() => resolver({ ...a, veda: nunca('promises.json') })).toThrow(/promises\.json/)
  })

  it('sin eiel.json, un indicadores.json ilegible sólo rompe si hay veda', () => {
    const a = { hayFichero: false, indicadores: () => JSON.parse('{') }
    expect(resolver(a)).toEqual({ items: [], avisos: [SIN_FICHERO] })
    expect(() => resolver({ ...a, veda: () => VEDA })).toThrow()
  })

  it('con fichero, los resultados del snapshot y el aviso de cada tabla omitida', () => {
    expect(resolver({ snapshot: () => SNAP })).toEqual({ items: R.items, avisos: [] })
    const sinLuz = construir(PAGINAS.filter((p) => p.tabla !== 'ALUMBRADO'))
    const { avisos } = resolver({ snapshot: () => sinLuz })
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatch(/ALUMBRADO.*ninguna fase leída trae datos/)
  })

  it('con fichero, si no se sabe si hay veda, rompe', () => {
    expect(() => resolver({ snapshot: () => SNAP, veda: nunca('promises.json') })).toThrow(
      /promises\.json/,
    )
  })

  it('un fichero que está y no se puede leer no es «sin resultado»: rompe', () => {
    expect(() => resolver({ snapshot: () => JSON.parse('{') })).toThrow()
    expect(() => resolver({ snapshot: () => ({}) as EielSnapshot })).toThrow()
  })

  it('en veda se conserva lo publicado, letra por letra, sin mirar eiel.json', () => {
    const e = resolver({ veda: () => VEDA, indicadores: () => enDisco })
    expect(e.items).toEqual(viejos)
    expect(JSON.stringify(e.items)).toBe(JSON.stringify(viejos))
    expect(e.avisos).toHaveLength(1)
    expect(e.avisos[0]).toMatch(/veda.*2027-05-24/)
  })

  it('en veda, lo que no estaba publicado no aparece', () => {
    const e = resolver({ veda: () => VEDA, indicadores: () => bloque([ajeno]) })
    expect(e.items).toEqual([])
    expect(e.avisos).toHaveLength(1)
  })

  it.each([
    ['null', null],
    ['sin resultados', {}],
    ['items que no es una lista', bloque({})],
  ])('en veda, un indicadores.json que no se entiende rompe: %s', (_n, j) => {
    expect(() => resolver({ veda: () => VEDA, indicadores: () => j })).toThrow(
      /^\[eiel\].*indicadores\.json/,
    )
  })
})

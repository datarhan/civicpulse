import { describe, it, expect } from 'vitest'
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
  type TablaEiel,
} from '../src/scraper/eiel'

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
    })
    expect(malos.at(-1)).toEqual({
      nombre: 'ROTONDA LOS NARANJOS 2',
      entidad: '0003',
      m2Propia: 657,
      m2Parcela: 657,
    })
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
      { nombre: 'POLIDEPORTIVO MUNICIPAL', entidad: '0002', m2Propia: 16077, m2Parcela: 20441 },
      { nombre: 'PABELLON CUBIERTO MUNICIPAL', entidad: '0002', m2Propia: 4800, m2Parcela: 4856 },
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
      enEjecucion: 0,
    })
  })

  it('los puntos en ejecución se cuentan aparte', () => {
    const j = conFilas(crudo('ALUMBRADO', 2025), primera, { calidad: 'E' })
    expect(agregarAlumbrado(alumbrado(j))).toEqual({
      puntos: { B: 4154 - 365, R: 100, M: 220 },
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

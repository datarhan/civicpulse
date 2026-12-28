/**
 * Cuentas liquidadas por programa: ingresos y gastos del Ayuntamiento de cada
 * año, según la liquidación que remite al Ministerio de Hacienda (CONPREL).
 *
 * Aquí sólo hay dos magnitudes: **obligaciones reconocidas netas**, que son
 * gasto, y **derechos reconocidos netos**, que son ingreso, cobrado o no. Los créditos del
 * presupuesto no pasan por este fichero.
 *
 * Tres trampas de la fuente:
 *
 * - `tb_funcional` guarda el mismo dinero a varios niveles: `15`, `153` y
 *   `1531` conviven. Se leen sólo los grupos de TRES cifras; sumar todas las
 *   filas cuenta el gasto tres veces o más.
 * - En `tb_economica` el orden de las columnas cambia de un año a otro: el
 *   importe se lee por su nombre, `importer`.
 * - Una fila ausente no es un cero. Aquí queda ausente; el `0.00` que la
 *   fuente sí escribe se conserva.
 */

export const ESTADOS = ['definitiva', 'avance'] as const
export type Estado = (typeof ESTADOS)[number]

/** Código del Ayuntamiento en la base de datos del Ministerio. */
export const CODBDGEL = '46214AA000'

/** Filas tal como las da mdb-reader, sin espacios; los importes, texto con punto. */
export interface FilasConprel {
  inventario: {
    id: string
    codbdgel: string
    codente: string
    nombreente: string
    poblacion: string
    estado: string
  }[]
  funcional: { id: string; idente: string; cdcta: string; cdfgr: string; importe: string }[]
  economica: {
    id: string
    idente: string
    tipreig: 'I' | 'G'
    cdcta: string
    importer: string
  }[]
  remanente: { id: string; idente: string; cdrmte: string; importe: string }[]
  nombresPrograma: Record<string, string>
  /** Clave: tipo y código, «I72», «G2». */
  nombresEconomica: Record<string, string>
}

export interface Remanente {
  total: number
  fondosLiquidos: number
  pendienteCobro: number
  pendientePago: number
  /** `null` en 2014: la fuente las trae ya descontadas en lo pendiente. */
  partidasPendientes: number | null
  dudosoCobro: number
  financiacionAfectada: number
  gastosGenerales: number
  obligacionesSinAplicar: number
  devolucionesSinAplicar: number
  gastosGeneralesAjustado: number
}

const CODIGOS_REMANENTE: Record<keyof Remanente, string> = {
  total: '01',
  fondosLiquidos: '011',
  pendienteCobro: '012',
  pendientePago: '013',
  partidasPendientes: '2',
  dudosoCobro: '02',
  financiacionAfectada: '03',
  gastosGenerales: '0',
  obligacionesSinAplicar: '04',
  devolucionesSinAplicar: '05',
  gastosGeneralesAjustado: '1',
}

/** Los nombres de `tb_cuentasRemanente`, sin retocar. */
export const NOMBRES_REMANENTE: Record<keyof Remanente, string> = {
  total: 'Remanente de Tesorería',
  fondosLiquidos: 'Fondos líquidos',
  pendienteCobro: 'Derechos pendientes del cobro',
  pendientePago: 'Obligaciones pendientes de pago',
  partidasPendientes: 'Partidas pendientes de aplicación',
  dudosoCobro: 'Saldos de dudoso cobro',
  financiacionAfectada: 'Exceso de financiación afectada',
  gastosGenerales: 'Remanente de Tesorería para gastos generales',
  obligacionesSinAplicar:
    'Saldo de obligaciones pendientes de aplicar al presupuesto a 31 de diciembre',
  devolucionesSinAplicar:
    'Saldo de obligaciones por devolución de ingresos pendientes de aplicar al presupuesto a 31 de diciembre',
  gastosGeneralesAjustado: 'Remanente de Tesorería para gastos generales ajustado',
}

/** Va en el fichero publicado: sin ella, el salto de 2014 a 2015 se lee como real. */
export const NOTA_REMANENTE =
  'En 2014 no hay «Partidas pendientes de aplicación»: la fuente las descuenta ese año dentro de los derechos pendientes de cobro y de las obligaciones pendientes de pago, que por eso no se comparan con los de 2015 en adelante.'

export interface Partida {
  codigo: string
  nombre: string
  importe: number
}

export interface Programa {
  codigo: string
  nombre: string
  porCapitulo: Record<string, number>
}

export interface EjercicioProgramas {
  anio: number
  estado: Estado
  poblacion: number
  /** `articulos`: los códigos de dos cifras. */
  ingresos: { total: number; capitulos: Partida[]; articulos: Partida[] }
  gastos: { total: number; capitulos: Partida[]; programas: Programa[] }
  remanente: Remanente
}

/** «844837.00» → 84483700. Lanza si el texto no es un importe con dos decimales. */
export function centimos(texto: string): number {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(texto)
  if (!m) throw new Error(`importe ilegible: «${texto}»`)
  const n = Number(m[2]) * 100 + Number(m[3])
  return m[1] && n !== 0 ? -n : n
}

/** Un importe ya en euros, en céntimos enteros. */
export const enCentimos = (euros: number): number => Math.round(euros * 100)

const suma = (partidas: readonly { importe: number }[]): number =>
  partidas.reduce((s, p) => s + enCentimos(p.importe), 0)

const porCodigo = (a: { codigo: string }, b: { codigo: string }) =>
  a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0

export function leerEjercicio(anio: number, estado: Estado, f: FilasConprel): EjercicioProgramas {
  const falla = (que: string): never => {
    throw new Error(`${anio}: ${que}`)
  }

  const fichas = f.inventario.filter((r) => r.codbdgel === CODBDGEL)
  if (fichas.length !== 1)
    falla(`${fichas.length} fichas de ${CODBDGEL} en el inventario; tiene que haber una`)
  const ficha = fichas[0]
  if (ficha.estado !== 'C') falla(`la ficha tiene estado «${ficha.estado}», no «C»`)
  if (!/^[1-9]\d*$/.test(ficha.poblacion)) falla(`población ilegible: «${ficha.poblacion}»`)

  // El `idente` distinto del `id` es un organismo dependiente: sumarlo sería
  // publicar un consolidado sin decirlo.
  const propias = <T extends { id: string; idente: string }>(tabla: string, filas: T[]): T[] => {
    const suyas = filas.filter((r) => r.id === ficha.id)
    if (!suyas.length) falla(`${tabla} no trae ninguna fila del municipio`)
    const ajena = suyas.find((r) => r.idente !== ficha.id)
    if (ajena) falla(`${tabla} trae filas de otro ente (${ajena.idente})`)
    return suyas
  }

  const nombre = (tabla: Record<string, string>, clave: string): string =>
    tabla[clave] || falla(`el código ${clave} no tiene nombre en la fuente`)

  const programas = new Map<string, Programa>()
  for (const r of propias('tb_funcional', f.funcional)) {
    // Todos los importes se leen, también los de los niveles que no se usan:
    // uno ilegible dice que la fuente ha cambiado de formato.
    const c = centimos(r.importe)
    if (!/^\d{3}$/.test(r.cdfgr) || !/^\d$/.test(r.cdcta)) continue
    let p = programas.get(r.cdfgr)
    if (!p) {
      p = { codigo: r.cdfgr, nombre: nombre(f.nombresPrograma, r.cdfgr), porCapitulo: {} }
      programas.set(r.cdfgr, p)
    }
    if (r.cdcta in p.porCapitulo) falla(`partida repetida: ${r.cdfgr}, capítulo ${r.cdcta}`)
    p.porCapitulo[r.cdcta] = c / 100
  }

  const filasEconomicas = propias('tb_economica', f.economica)
  const partidas = (tipo: 'I' | 'G', cifras: 1 | 2): Partida[] => {
    const vistas = new Map<string, Partida>()
    for (const r of filasEconomicas) {
      if (r.tipreig !== tipo || !/^\d+$/.test(r.cdcta) || r.cdcta.length !== cifras) continue
      if (vistas.has(r.cdcta)) falla(`partida económica repetida: ${tipo}${r.cdcta}`)
      vistas.set(r.cdcta, {
        codigo: r.cdcta,
        nombre: nombre(f.nombresEconomica, tipo + r.cdcta),
        importe: centimos(r.importer) / 100,
      })
    }
    return [...vistas.values()].sort(porCodigo)
  }

  const saldos = new Map<string, number>()
  for (const r of propias('tb_remanente', f.remanente)) {
    if (saldos.has(r.cdrmte)) falla(`remanente repetido: ${r.cdrmte}`)
    saldos.set(r.cdrmte, centimos(r.importe) / 100)
  }
  const saldo = (clave: Exclude<keyof Remanente, 'partidasPendientes'>): number =>
    saldos.get(CODIGOS_REMANENTE[clave]) ??
    falla(`falta «${NOMBRES_REMANENTE[clave]}» en el remanente`)

  const ingresos = partidas('I', 1)
  const gastos = partidas('G', 1)
  return {
    anio,
    estado,
    poblacion: Number(ficha.poblacion),
    ingresos: {
      total: suma(ingresos) / 100,
      capitulos: ingresos,
      articulos: partidas('I', 2),
    },
    gastos: {
      total: suma(gastos) / 100,
      capitulos: gastos,
      programas: [...programas.values()].sort(porCodigo),
    },
    remanente: {
      total: saldo('total'),
      fondosLiquidos: saldo('fondosLiquidos'),
      pendienteCobro: saldo('pendienteCobro'),
      pendientePago: saldo('pendientePago'),
      partidasPendientes: saldos.get(CODIGOS_REMANENTE.partidasPendientes) ?? null,
      dudosoCobro: saldo('dudosoCobro'),
      financiacionAfectada: saldo('financiacionAfectada'),
      gastosGenerales: saldo('gastosGenerales'),
      obligacionesSinAplicar: saldo('obligacionesSinAplicar'),
      devolucionesSinAplicar: saldo('devolucionesSinAplicar'),
      gastosGeneralesAjustado: saldo('gastosGeneralesAjustado'),
    },
  }
}

const texto = (c: number): string => (c / 100).toFixed(2)

/**
 * Las sumas que tienen que salir antes de publicar un ejercicio, al céntimo.
 * `resumen` es el total que da el Ministerio en OTRO fichero, su hoja resumen.
 * Devuelve un mensaje por cada suma que no sale; vacío, cuadra.
 */
export function comprobarEjercicio(
  e: EjercicioProgramas,
  resumen: { gastos: number; ingresos: number },
): string[] {
  const avisos: string[] = []
  const iguales = (que: string, a: number, b: number) => {
    if (a !== b) avisos.push(`${e.anio}: ${que}: ${texto(a)} ≠ ${texto(b)}`)
  }

  const programasPorCapitulo = new Map<string, number>()
  for (const p of e.gastos.programas)
    for (const [cap, v] of Object.entries(p.porCapitulo))
      programasPorCapitulo.set(cap, (programasPorCapitulo.get(cap) ?? 0) + enCentimos(v))
  const capitulos = new Map(e.gastos.capitulos.map((c) => [c.codigo, enCentimos(c.importe)]))
  // Un capítulo presente en un lado y ausente en el otro vale 0 AQUÍ, y sólo
  // aquí: el 7 de 2015 y 2017 está en una tabla con 0.00 y falta en la otra.
  for (const cap of [...new Set([...programasPorCapitulo.keys(), ...capitulos.keys()])].sort())
    iguales(
      `los programas no suman el capítulo ${cap} de gastos`,
      programasPorCapitulo.get(cap) ?? 0,
      capitulos.get(cap) ?? 0,
    )

  iguales(
    'los programas no suman el gasto del resumen del Ministerio',
    [...programasPorCapitulo.values()].reduce((s, c) => s + c, 0),
    enCentimos(resumen.gastos),
  )
  iguales(
    'los capítulos de ingresos no suman el resumen del Ministerio',
    suma(e.ingresos.capitulos),
    enCentimos(resumen.ingresos),
  )
  for (const cap of new Set([
    ...e.ingresos.capitulos.map((c) => c.codigo),
    ...e.ingresos.articulos.map((c) => c.codigo[0]),
  ]))
    iguales(
      `los artículos no suman el capítulo ${cap} de ingresos`,
      suma(e.ingresos.articulos.filter((c) => c.codigo[0] === cap)),
      suma(e.ingresos.capitulos.filter((c) => c.codigo === cap)),
    )

  const r = e.remanente
  const c = enCentimos
  iguales(
    'el remanente no es la suma de sus partes',
    c(r.fondosLiquidos) +
      c(r.pendienteCobro) -
      c(r.pendientePago) +
      (r.partidasPendientes === null ? 0 : c(r.partidasPendientes)),
    c(r.total),
  )
  iguales(
    'el remanente para gastos generales no sale de restar dudoso cobro y financiación afectada',
    c(r.total) - c(r.dudosoCobro) - c(r.financiacionAfectada),
    c(r.gastosGenerales),
  )
  iguales(
    'el remanente ajustado no sale de restar los saldos sin aplicar',
    c(r.gastosGenerales) - c(r.obligacionesSinAplicar) - c(r.devolucionesSinAplicar),
    c(r.gastosGeneralesAjustado),
  )
  return avisos
}

/** Los ejercicios que se publican. Añadir uno es esta línea, a propósito. */
export const EJERCICIOS = [
  2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
] as const

/** Lo que cada columna del fichero publicado es, con su nombre entero. */
export const MAGNITUDES = {
  gastos: 'obligaciones reconocidas netas',
  ingresos: 'derechos reconocidos netos',
} as const

/** Un ejercicio publicado: con la huella de su base de datos y el día en que se bajó. */
export type EjercicioPublicado = EjercicioProgramas & { huella: string; descargado: string }

export interface EjecucionProgramasPublicada {
  generatedAt: string
  fuente: { nombre: string; url: string; atribucion: string }
  ineCode: string
  magnitudes: typeof MAGNITUDES
  nombresRemanente: typeof NOMBRES_REMANENTE
  notaRemanente: string
  ejercicios: EjercicioPublicado[]
  servicios: {
    nota: string
    lista: readonly {
      id: string
      nombre: string
      grupos: readonly string[]
      obligatorio: boolean
    }[]
    fuera: Readonly<Record<string, string>>
  }
  costuras: readonly { servicio: string; anio: number; nota: string }[]
  stats: { ejercicios: number; enAvance: number }
}

export type Cotejo =
  | { anio: number; resultado: 'coincide' | 'sin-cierre' }
  | { anio: number; resultado: 'difiere'; gastos: number; ingresos: number }

/**
 * Los totales de cada ejercicio contra el cierre que publica el Ayuntamiento
 * (`budget-execution.json`, cuarto trimestre). Que no haya cierre no es que
 * coincida, y que difieran no invalida ninguna de las dos fuentes: se dice.
 */
export function cotejarConAyuntamiento(
  ejercicios: readonly EjercicioProgramas[],
  periodos: readonly {
    year: number
    trimestre: number | null
    gastos: { total: { ejecutado: number } }
    ingresos: { total: { ejecutado: number } }
  }[],
): Cotejo[] {
  return ejercicios.map((e) => {
    const cierre = periodos.find((p) => p.year === e.anio && p.trimestre === 4)
    if (!cierre) return { anio: e.anio, resultado: 'sin-cierre' }
    const gastos = cierre.gastos.total.ejecutado
    const ingresos = cierre.ingresos.total.ejecutado
    return enCentimos(gastos) === enCentimos(e.gastos.total) &&
      enCentimos(ingresos) === enCentimos(e.ingresos.total)
      ? { anio: e.anio, resultado: 'coincide' }
      : { anio: e.anio, resultado: 'difiere', gastos, ingresos }
  })
}

/** Cada cifra de un ejercicio con su ruta, para comparar dos ediciones. */
function cifras(e: EjercicioProgramas): Map<string, string> {
  const m = new Map<string, string>([
    ['estado', e.estado],
    ['población', String(e.poblacion)],
    ['gastos, total', e.gastos.total.toFixed(2)],
    ['ingresos, total', e.ingresos.total.toFixed(2)],
  ])
  const pon = (que: string, lista: Partida[]) => {
    for (const p of lista) m.set(`${que} ${p.codigo}`, p.importe.toFixed(2))
  }
  pon('gastos, capítulo', e.gastos.capitulos)
  pon('ingresos, capítulo', e.ingresos.capitulos)
  pon('ingresos, artículo', e.ingresos.articulos)
  for (const p of e.gastos.programas)
    for (const [cap, v] of Object.entries(p.porCapitulo))
      m.set(`programa ${p.codigo}, capítulo ${cap}`, v.toFixed(2))
  for (const [k, v] of Object.entries(e.remanente))
    if (v !== null) m.set(`remanente, ${k}`, v.toFixed(2))
  return m
}

/** Qué cifras publicadas se mueven entre dos ediciones, un mensaje por cifra. No mira nombres ni el mapa de servicios. */
export function cambios(
  antes: Pick<EjecucionProgramasPublicada, 'ejercicios'>,
  ahora: Pick<EjecucionProgramasPublicada, 'ejercicios'>,
): string[] {
  const deAntes = new Map(antes.ejercicios.map((e) => [e.anio, e]))
  const deAhora = new Map(ahora.ejercicios.map((e) => [e.anio, e]))
  const dichos: string[] = []
  for (const anio of [...new Set([...deAntes.keys(), ...deAhora.keys()])].sort((a, b) => a - b)) {
    const a = deAntes.get(anio)
    const b = deAhora.get(anio)
    if (!a || !b) {
      dichos.push(`${anio} · ${a ? 'el ejercicio desaparece' : 'ejercicio nuevo'}`)
      continue
    }
    const [ca, cb] = [cifras(a), cifras(b)]
    for (const clave of new Set([...ca.keys(), ...cb.keys()])) {
      const [va, vb] = [ca.get(clave) ?? 'no consta', cb.get(clave) ?? 'no consta']
      if (va !== vb) dichos.push(`${anio} · ${clave}: ${va} → ${vb}`)
    }
  }
  return dichos
}

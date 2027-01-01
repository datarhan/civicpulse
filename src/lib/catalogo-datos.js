// @ts-check
import { LICENCIAS } from './licencias'

/**
 * Lo que el catálogo de /datos dice de cada fichero además de su recuento: qué
 * es una fila, con qué licencia o en qué condiciones se reutiliza, y qué código
 * lo escribe (auditoría de las dos lecturas, §22).
 *
 * La licencia, fichero a fichero:
 *
 *   · `propia` — lo que produce CivicPulse (curación, modelos, derivados, el
 *     canal de quejas) se publica con CC BY 4.0. Lo decidió el operador el
 *     22-11-2026, y lo dice /aviso-legal («Licencia de los datos»).
 *   · lo que viene de fuera conserva las condiciones de su fuente, las que ya
 *     enumera /aviso-legal: CC BY 4.0 (ICV/GVA, el INE y lo que el propio
 *     fichero declare así), ODbL (OpenStreetMap), CC0 (Wikidata) y, para el
 *     sector público español sin licencia propia declarada, la reutilización de
 *     la Ley 37/2007. No se le pone a una fuente una licencia Creative Commons
 *     que no ha publicado, ni se le quita la que sí publica: la prueba lee la
 *     licencia que declara cada fichero.
 *   · `prensa` — titulares y enlaces de cada medio: no son datos abiertos, y la
 *     fila no los ofrece como tales.
 *   · El texto y la foto de cada queja son de quien la envía: el canal nunca
 *     pidió licenciarlos, y la fila de las quejas lo dice (`nota`). La cita de
 *     cada promesa es de su fuente, y su fila también lo dice.
 *
 * Que la licencia no contradiga a la fuente que pinta la misma fila lo comprueba
 * tests/catalogo-datos.test.js, leyendo la fuente del propio catálogo.
 *
 * `tabla` es la lista que exporta el CSV del fichero («items», «series.total»):
 * la de su «fila», sin las que van aparte. Un fichero sin una lista así (el
 * presupuesto, Wikidata, el IPC, las geometrías…) no tiene CSV. Lo escribe el
 * build, de lo servido (`escribirCsvEnDist`, publication-denylist.js).
 *
 * `fila` y las etiquetas de licencia son claves del catálogo de textos (i18n):
 * son de la interfaz y se traducen. `codigo` es una ruta del repositorio; la
 * página la enlaza en GitHub.
 *
 * `esquema` es el módulo que define la forma de una fila: el parser puro, o el
 * validador de un fichero curado. El repositorio no tiene JSON Schema, y la
 * forma vive en los tipos de ese módulo; enlazarlo es decir dónde mirar, no
 * prometer un esquema formal. `codigo` es lo que escribe el fichero; a veces
 * es el mismo módulo. Que cada `esquema` exista y lo importe su `codigo` lo
 * comprueba tests/catalogo-datos.test.js.
 *
 * `periodo` dice de dónde sale el periodo que cubren los datos: una lista del
 * fichero (`lista`, ruta con puntos) y, si es de filas, el campo de cada
 * fila con su fecha o su año (`campo`); o, si el fichero sólo declara su
 * tramo, las rutas del primer y el último año (`extremos`), que no dicen
 * nada de huecos. La página enseña el año
 * menor y el mayor (`periodoDe`), calculados del fichero servido, nunca
 * escritos, y los años que faltan dentro del tramo (`faltan`): «2014–2024»
 * a secas diría que hay 2020, y el coste efectivo no lo tiene. Sin `periodo`
 * la celda dice «—»: un fichero que es el estado de hoy (la corporación, los
 * barrios, las asociaciones), uno cuyas filas no llevan fecha, uno que la
 * página no carga, o uno que junta dos poblaciones con periodos distintos
 * —los indicadores: los de servicio llegan a 2024 y los municipales a
 * 2026; un solo tramo describiría a una de las dos—. Lo que la fila cuenta
 * lo dice `fila`; el periodo es de cuándo, no de qué.
 */

/**
 * @typedef {{ lista: string, campo?: string } | { extremos: [string, string] }} FuentePeriodo
 * @typedef {{ desde: number, hasta: number, faltan: number[] }} Periodo
 * @typedef {{ fila: string, licencia: keyof typeof LICENCIAS, codigo: string, esquema: string, nota?: string, tabla?: string, periodo?: FuentePeriodo }} Ficha
 */

export const REPOSITORIO = 'https://github.com/datarhan/civicpulse/blob/main/'

export { LICENCIAS }

/** @type {Record<string, Ficha>} */
export const FICHAS = {
  '/data/officials.json': {
    fila: 'datos.fila.officials',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-officials.ts',
    esquema: 'src/scraper/corporacion.ts',
    tabla: 'officials',
  },
  '/data/budget.json': {
    fila: 'datos.fila.budget',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-budget.ts',
    esquema: 'src/scraper/budget.ts',
    periodo: { lista: 'snapshot.year' },
  },
  '/data/tenders.json': {
    fila: 'datos.fila.tenders',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-tenders.ts',
    esquema: 'src/scraper/tenders.ts',
    tabla: 'contracts',
  },
  '/data/bdns.json': {
    fila: 'datos.fila.bdns',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-bdns.ts',
    esquema: 'src/scraper/bdns.ts',
    periodo: { lista: 'items', campo: 'date' },
    tabla: 'items',
  },
  '/data/plenos.json': {
    fila: 'datos.fila.plenos',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-plenos.ts',
    esquema: 'src/scraper/plenos.ts',
    periodo: { lista: 'items', campo: 'date' },
    tabla: 'items',
  },
  '/data/plenos-agendas.json': {
    fila: 'datos.fila.plenos-agendas',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-pleno-agendas.ts',
    esquema: 'src/scraper/pleno-agenda.ts',
    periodo: { lista: 'plenos', campo: 'date' },
    tabla: 'plenos',
  },
  '/data/empleo.json': {
    fila: 'datos.fila.empleo',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-empleo.ts',
    esquema: 'src/scraper/empleo.ts',
    periodo: { lista: 'items', campo: 'publishedAt' },
    tabla: 'items',
  },
  '/data/press.json': {
    fila: 'datos.fila.press',
    licencia: 'prensa',
    codigo: 'scripts/scrape-press.ts',
    esquema: 'src/scraper/press.ts',
    periodo: { lista: 'items', campo: 'date' },
    tabla: 'items',
  },
  '/data/participa.json': {
    fila: 'datos.fila.participa',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-participa.ts',
    esquema: 'src/scraper/participa.ts',
    periodo: { lista: 'items', campo: 'date' },
    tabla: 'items',
  },
  '/data/padron.json': {
    fila: 'datos.fila.padron',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-padron.ts',
    esquema: 'src/scraper/padron.ts',
    periodo: { lista: 'series.total', campo: 'year' },
    tabla: 'series.total',
  },
  '/data/paro.json': {
    fila: 'datos.fila.paro',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-paro.ts',
    esquema: 'src/scraper/paro.ts',
    periodo: { lista: 'series', campo: 'period' },
    tabla: 'series',
  },
  '/data/geo.json': {
    fila: 'datos.fila.geo',
    licencia: 'odbl',
    codigo: 'scripts/scrape-geo.ts',
    esquema: 'src/scraper/geo.ts',
    tabla: 'neighborhoods',
  },
  '/data/wikidata.json': {
    fila: 'datos.fila.wikidata',
    licencia: 'cc0',
    codigo: 'scripts/scrape-wikidata.ts',
    esquema: 'src/scraper/wikidata.ts',
  },
  '/data/promises.json': {
    fila: 'datos.fila.promises',
    licencia: 'propia',
    codigo: 'src/scraper/promises.ts',
    esquema: 'src/scraper/promises.ts',
    periodo: { lista: 'items', campo: 'madeAt' },
    nota: 'datos.licencia.nota.promesas',
    tabla: 'items',
  },
  '/data/pleno-findings.json': {
    fila: 'datos.fila.pleno-findings',
    licencia: 'propia',
    codigo: 'src/scraper/pleno-finding.ts',
    esquema: 'src/scraper/pleno-finding.ts',
    periodo: { lista: 'items', campo: 'plenoDate' },
    tabla: 'items',
  },
  '/data/pleno-votes.json': {
    fila: 'datos.fila.pleno-votes',
    licencia: 'propia',
    codigo: 'src/scraper/pleno-votes.ts',
    esquema: 'src/scraper/pleno-votes.ts',
    periodo: { lista: 'items', campo: 'plenoDate' },
    tabla: 'items',
  },
  '/data/quejas.json': {
    fila: 'datos.fila.quejas',
    licencia: 'propia',
    codigo: 'bot/src/services/snapshot.ts',
    esquema: 'bot/src/services/snapshot.ts',
    periodo: { lista: 'items', campo: 'requested_datetime' },
    nota: 'datos.licencia.nota.quejas',
    tabla: 'items',
  },
  '/data/indicadores.json': {
    fila: 'datos.fila.indicadores',
    licencia: 'propia',
    codigo: 'scripts/compute-indicadores.ts',
    esquema: 'src/scraper/indicadores.ts',
    tabla: 'indicadores',
  },
  '/data/coste-efectivo.json': {
    fila: 'datos.fila.coste-efectivo',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-coste-efectivo.ts',
    esquema: 'src/scraper/coste-efectivo.ts',
    periodo: { lista: 'stats.anios' },
  },
  '/data/pmp.json': {
    fila: 'datos.fila.pmp',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-pmp.ts',
    esquema: 'src/scraper/pmp.ts',
    periodo: { lista: 'serie', campo: 'periodo' },
    tabla: 'serie',
  },
  '/data/cuenta-413.json': {
    fila: 'datos.fila.cuenta-413',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-cuenta-413.ts',
    esquema: 'src/scraper/cuenta-413.ts',
    periodo: { lista: 'cierres', campo: 'anio' },
    tabla: 'cierres',
  },
  '/data/ejecucion-programas.json': {
    fila: 'datos.fila.ejecucion-programas',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-ejecucion-programas.ts',
    esquema: 'src/scraper/ejecucion-programas.ts',
    nota: 'datos.licencia.nota.ejecucion-programas',
    periodo: { lista: 'ejercicios', campo: 'anio' },
  },
  '/data/ciudad/edificios.bin': {
    fila: 'datos.fila.ciudad-edificios',
    licencia: 'propia',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
    nota: 'datos.licencia.nota.ciudad-edificios',
  },
  '/data/ciudad/calles.bin': {
    fila: 'datos.fila.ciudad-calles',
    licencia: 'odbl',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
  },
  '/data/ciudad/suelo.bin': {
    fila: 'datos.fila.ciudad-suelo',
    licencia: 'odbl',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
  },
  '/data/ciudad/relieve.bin': {
    fila: 'datos.fila.ciudad-relieve',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
  },
  '/data/ciudad/inundacion.bin': {
    fila: 'datos.fila.ciudad-inundacion',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
  },
  '/data/ciudad/lugares.json': {
    fila: 'datos.fila.ciudad-lugares',
    licencia: 'odbl',
    codigo: 'scripts/build-ciudad.ts',
    esquema: 'src/ciudad/formato.ts',
  },
  '/data/ciudad/hitos.bin': {
    fila: 'datos.fila.ciudad-hitos',
    licencia: 'propia',
    codigo: 'scripts/build-ciudad-hitos.ts',
    esquema: 'src/ciudad/hitos.ts',
    nota: 'datos.licencia.nota.ciudad-hitos',
  },
  '/data/ciudad-dia/horarios.json': {
    fila: 'datos.fila.ciudad-dia-horarios',
    licencia: 'propia',
    codigo: 'scripts/build-ciudad-horarios.ts',
    esquema: 'src/ciudad/horarios.ts',
    nota: 'datos.licencia.nota.ciudad-dia-horarios',
  },
  '/data/ciudad-dia/recorridos.json': {
    fila: 'datos.fila.ciudad-dia-recorridos',
    licencia: 'odbl',
    codigo: 'scripts/build-ciudad-horarios.ts',
    esquema: 'src/ciudad/horarios.ts',
  },
  '/data/deuda-viva.json': {
    fila: 'datos.fila.deuda-viva',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-deuda-viva.ts',
    esquema: 'src/scraper/deuda-viva.ts',
    periodo: { lista: 'serie', campo: 'ejercicio' },
    tabla: 'serie',
  },
  '/data/ipc.json': {
    fila: 'datos.fila.ipc',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-ipc.ts',
    esquema: 'src/scraper/ipc.ts',
    periodo: { extremos: ['stats.desde', 'stats.hasta'] },
  },
  '/data/eficiencia-findings.json': {
    fila: 'datos.fila.eficiencia-findings',
    licencia: 'propia',
    codigo: 'src/scraper/eficiencia-finding.ts',
    esquema: 'src/scraper/eficiencia-finding.ts',
    tabla: 'items',
  },
  '/data/incendios.json': {
    fila: 'datos.fila.incendios',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-incendios.ts',
    esquema: 'src/scraper/incendios.ts',
    periodo: { lista: 'incendios', campo: 'anyo' },
    tabla: 'incendios',
  },
  '/data/reciclaje.json': {
    fila: 'datos.fila.reciclaje',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-reciclaje.ts',
    esquema: 'src/scraper/reciclaje.ts',
    periodo: { lista: 'stats.edicion' },
  },
  '/data/criminalidad.json': {
    fila: 'datos.fila.criminalidad',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-criminalidad.ts',
    esquema: 'src/scraper/criminalidad.ts',
    periodo: { lista: 'serie', campo: 'anio' },
    tabla: 'serie',
  },
  '/data/agua.json': {
    fila: 'datos.fila.agua',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-agua.ts',
    esquema: 'src/scraper/sinac.ts',
    periodo: { lista: 'boletines', campo: 'fecha' },
    tabla: 'boletines',
  },
  '/data/agua-pares.json': {
    fila: 'datos.fila.agua-pares',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-agua-pares.ts',
    esquema: 'src/scraper/sinac.ts',
    tabla: 'municipios',
  },
  '/data/agua-informe-anual.json': {
    fila: 'datos.fila.agua-informe-anual',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-agua-informe.ts',
    esquema: 'src/scraper/informe-agua.ts',
    periodo: { lista: 'anios', campo: 'anio' },
    tabla: 'anios',
  },
  '/data/bibliotecas.json': {
    fila: 'datos.fila.bibliotecas',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-bibliotecas.ts',
    esquema: 'src/scraper/bibliotecas.ts',
    periodo: { lista: 'stats.anios' },
  },
  '/data/dea.json': {
    fila: 'datos.fila.dea',
    licencia: 'propia',
    codigo: 'scripts/compute-dea.ts',
    esquema: 'src/scraper/dea.ts',
    periodo: { lista: 'especificaciones', campo: 'anio' },
    tabla: 'especificaciones',
  },
  '/data/coste-esperado.json': {
    fila: 'datos.fila.coste-esperado',
    licencia: 'propia',
    codigo: 'scripts/compute-coste-esperado.ts',
    esquema: 'src/scraper/coste-esperado.ts',
    periodo: { lista: 'stats.entrega' },
    tabla: 'especificaciones',
  },
  '/data/procesos-selectivos.json': {
    fila: 'datos.fila.procesos-selectivos',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-procesos-selectivos.ts',
    esquema: 'src/scraper/procesos-selectivos.ts',
    tabla: 'procesos',
  },
  '/data/asociaciones.json': {
    fila: 'datos.fila.asociaciones',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-asociaciones.ts',
    esquema: 'src/scraper/asociaciones.ts',
    tabla: 'asociaciones',
  },
  '/data/obras.json': {
    fila: 'datos.fila.obras',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-obras.ts',
    esquema: 'src/scraper/obras.ts',
    periodo: { lista: 'obras', campo: 'fechaEjecucion' },
    tabla: 'obras',
  },
  '/data/boe.json': {
    fila: 'datos.fila.boe',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-boe.ts',
    esquema: 'src/scraper/boe.ts',
    tabla: 'items',
  },
  '/data/bop.json': {
    fila: 'datos.fila.bop',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-bop.ts',
    esquema: 'src/scraper/bop.ts',
    tabla: 'anuncios',
  },
  '/data/budget-execution.json': {
    fila: 'datos.fila.budget-execution',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-budget-execution.ts',
    esquema: 'src/scraper/budget-execution.ts',
    tabla: 'periods',
  },
  '/data/tenders-ted.json': {
    fila: 'datos.fila.tenders-ted',
    licencia: 'ue-2011-833',
    codigo: 'scripts/scrape-tenders-ted.ts',
    esquema: 'src/scraper/tenders-ted.ts',
    tabla: 'items',
  },
  '/data/elections.json': {
    fila: 'datos.fila.elections',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-elections.ts',
    esquema: 'src/scraper/elections.ts',
    tabla: 'elections',
  },
  '/data/sindicatura.json': {
    fila: 'datos.fila.sindicatura',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-sindicatura.ts',
    esquema: 'src/scraper/sindicatura.ts',
  },
  '/data/rendicion-cuentas.json': {
    fila: 'datos.fila.rendicion-cuentas',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-rendicion-cuentas.ts',
    esquema: 'src/scraper/rendicion-cuentas.ts',
    tabla: 'ejercicios',
  },
  '/data/sindic-expedientes.json': {
    fila: 'datos.fila.sindic-expedientes',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-sindic-expedientes.ts',
    esquema: 'src/scraper/sindic-expedientes.ts',
    tabla: 'contraAyuntamiento',
  },
  '/data/ctbg.json': {
    fila: 'datos.fila.ctbg',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-ctbg.ts',
    esquema: 'src/scraper/ctbg.ts',
    tabla: 'matched',
  },
  '/data/consell-cv.json': {
    fila: 'datos.fila.consell-cv',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-consell-cv.ts',
    esquema: 'src/scraper/consell-cv.ts',
    tabla: 'matched',
  },
  '/data/incendios-perimetros.json': {
    fila: 'datos.fila.incendios-perimetros',
    licencia: 'cc-by-4.0',
    codigo: 'scripts/scrape-incendios.ts',
    esquema: 'src/scraper/incendios.ts',
  },
  '/data/civic-poi.json': {
    fila: 'datos.fila.civic-poi',
    licencia: 'odbl',
    codigo: 'scripts/scrape-civic-poi.ts',
    esquema: 'src/scraper/civic-poi.ts',
    tabla: 'pois',
  },
  '/data/metro-schedule.json': {
    fila: 'datos.fila.metro-schedule',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-fgv-gtfs.ts',
    esquema: 'src/scraper/fgv-gtfs.ts',
  },
  '/data/metro-dia.json': {
    fila: 'datos.fila.metro-dia',
    licencia: 'ley-37-2007',
    codigo: 'scripts/scrape-fgv-gtfs.ts',
    esquema: 'src/scraper/fgv-gtfs.ts',
  },
  '/data/streets.json': {
    fila: 'datos.fila.streets',
    licencia: 'odbl',
    codigo: 'scripts/scrape-streets.ts',
    esquema: 'src/scraper/streets.ts',
    tabla: 'streets',
  },
}

/** @param {unknown} o @param {string} ruta */
function leer(o, ruta) {
  return ruta.split('.').reduce((/** @type {any} */ a, k) => (a == null ? a : a[k]), o)
}

/**
 * El año de un valor: un número entero plausible, o los cuatro primeros
 * dígitos de una fecha («2026-11-02», «2018-T2», «2026-12-03T00:00:00Z»).
 * Cualquier otra cosa no es un año: devuelve null, no un cero.
 * @param {unknown} v
 * @returns {number | null}
 */
export function anioDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1900 && v <= 2100 ? v : null
  if (typeof v !== 'string') return null
  const m = v.match(/^(\d{4})(?!\d)/)
  if (!m) return null
  const a = Number(m[1])
  return a >= 1900 && a <= 2100 ? a : null
}

/**
 * El periodo que cubre un fichero, en años, leído de él según su ficha.
 * Null cuando no hay ningún año que leer: la celda dice «—», no inventa.
 * @param {unknown} snapshot
 * @param {FuentePeriodo | undefined} fuente
 * @returns {Periodo | null}
 */
export function periodoDe(snapshot, fuente) {
  if (!snapshot || !fuente) return null
  if ('extremos' in fuente) {
    const [desde, hasta] = fuente.extremos.map((r) => anioDe(leer(snapshot, r)))
    return desde != null && hasta != null && desde <= hasta ? tramo(desde, hasta) : null
  }
  const v = leer(snapshot, fuente.lista)
  /** @type {unknown[]} */
  const valores = Array.isArray(v) ? v : v != null ? [v] : []
  const campo = fuente.campo
  const anios = valores.map((v) => anioDe(campo ? leer(v, campo) : v))
  // Una fila sin año deja el periodo sin decir, no lo recorta: el tramo de
  // las filas que sí lo traen sería un periodo medido sobre otra población
  // (las obras FEDER no llevan fecha de ejecución y son las de 2021).
  if (anios.length === 0 || anios.some((a) => a == null)) return null
  const conAnio = /** @type {number[]} */ (anios)
  return tramo(Math.min(...conAnio), Math.max(...conAnio), new Set(conAnio))
}

/**
 * @param {number} desde @param {number} hasta @param {Set<number>} [hay]
 * @returns {Periodo}
 */
export function tramo(desde, hasta, hay) {
  /** @type {number[]} */
  const faltan = []
  if (hay) for (let a = desde; a <= hasta; a++) if (!hay.has(a)) faltan.push(a)
  return { desde, hasta, faltan }
}

/**
 * El tramo sin los huecos: «2014–2024» o «2025». Los huecos los dice la
 * página (`CeldaPeriodo`, src/pages/Datos.jsx), que tiene el idioma.
 * @param {Periodo | null} p
 */
export function textoPeriodo(p) {
  if (!p) return '—'
  return p.desde === p.hasta ? String(p.desde) : `${p.desde}–${p.hasta}`
}

/** Hasta tres años que faltan se nombran; más, se dice que hay huecos. */
export const HUECOS_NOMBRADOS = 3

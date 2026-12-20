/**
 * El índice de plenos en valencià (#38).
 *
 * /plenos era una de las tres páginas que la incidencia encontró enteras sin
 * catálogo. Medido al empezar, era más de lo que decía: además de la tabla de
 * sesiones y de los filtros de `pleno-summary`, la página monta la escalera de
 * cobertura, las tarjetas de votaciones y de declaraciones y el reparto por área,
 * y ninguna pasaba por el catálogo. Tampoco la píldora de frescura (`DataAsOf`),
 * que es compartida.
 *
 * La guarda es la de la portada: pinta la página en castellano y en valencià con
 * las instantáneas PUBLICADAS —aquí no hay dato personal que proteger—, espera dos
 * lecturas iguales y compara pieza a pieza. Las ramas que el dato de hoy no pinta
 * se abren con una mutación pequeña y nombrada del fichero publicado, y los cinco
 * filtros se pulsan uno a uno, porque cada uno reescribe la cabecera y las notas
 * de año. La cobertura exige que cada cadena `plenos.indice.*` y `plenos.retirada.*`
 * del catálogo salga pintada en algún escenario.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { CATALOGUE } from '../../src/i18n'
import Plenos from '../../src/pages/Plenos'
import { DEPARTMENT_LABEL } from '../../src/scraper/departments'
import { RETRACTION_SCOPES } from '../../src/scraper/pleno-votes'
import { etiquetaDelPunto } from '../../src/scraper/etiqueta-llana'
import { hoyEnRibarroja } from '../../src/scraper/en-breve-portada'
import { REGIMEN_DE_SESIONES, proximoPleno } from '../../src/scraper/proximo-pleno'
import { esAprobacionDeActa, sesionesDelUltimoAnio } from '../../src/scraper/en-breve-plenos'
import {
  cadenasDe,
  datosPintados,
  detectorDeCastellano,
  lectura,
  masLargasPrimero,
} from '../setup/castellano'
import { pintaYLee } from '../setup/pinta-y-lee'

// ─── Qué no es lengua ──────────────────────────────────────────────────────────

const SIGLAS = ['regmeet.com', 'regmeet', 'Riba-roja de Túria']

/**
 * Los nombres de área que se escriben igual en los dos idiomas («Cultura»): salen
 * de la tabla que los rotula, no se apuntan aquí.
 */
const AREAS_IGUALES = Object.values(DEPARTMENT_LABEL)
  .filter((l) => l.es === l.ca)
  .map((l) => l.es)

/**
 * «39 de 62» se escribe igual en valencià. Sólo se quita para comparar piezas
 * enteras; al detector de palabras sueltas no se le pasa, que «de» no es castellano.
 */
const ENTRE_CIFRAS = [' de ']

// ─── Lo publicado ──────────────────────────────────────────────────────────────

const publicado = (ruta) => JSON.parse(readFileSync(resolve('public', `.${ruta}`), 'utf8'))

const RUTAS = {
  plenos: '/data/plenos.json',
  agendas: '/data/plenos-agendas.json',
  manifiesto: '/data/pleno-claims/index.json',
  votos: '/data/pleno-votes.json',
  hallazgos: '/data/pleno-findings.json',
  // «El último pleno» enlaza el vídeo de la sesión, como su página.
  videos: '/data/pleno-videos.json',
  videosRegmeet: '/data/pleno-videos-regmeet.json',
  videoDecisiones: '/data/pleno-video-decisiones.json',
}
const sirve = () => Object.fromEntries(Object.values(RUTAS).map((r) => [r, publicado(r)]))

/**
 * Las etiquetas llanas de los puntos: son el título del punto en la lengua en
 * que se convocó, recortado, y no se traducen. No salen tal cual en el JSON, así
 * que `datosPintados` no las reconoce: se derivan con la misma función.
 */
const etiquetasDe = (mapa) =>
  (mapa[RUTAS.agendas].plenos ?? []).flatMap((p) =>
    p.agenda.map((a) => etiquetaDelPunto(a.title).texto),
  )

/** La última sesión celebrada antes de hoy en Riba-roja: la de «El último pleno». */
const ultimaDe = (mapa) => {
  const hoy = hoyEnRibarroja()
  return mapa[RUTAS.plenos].items
    .filter((s) => s.date && s.date.slice(0, 10) < hoy)
    .reduce((a, b) => (b.date > a.date ? b : a)).id
}

/**
 * «El último pleno» con votaciones transcritas de los desenlaces dados y, si se
 * pide, más informes, puntos sin parte o un solo punto. El dato de hoy no trae
 * votaciones de esa sesión, así que cada rama de la tarjeta de votaciones nacería
 * sin leer en valencià. Cada votación es una copia de una fila publicada.
 */
function ultimoPlenoCon(
  desenlaces,
  { reparto = 0, informes = 0, otros = 0, unPunto = false } = {},
) {
  const mapa = structuredClone(sirve())
  const id = ultimaDe(mapa)
  const votos = mapa[RUTAS.votos]
  const modelo = votos.items.find((v) => v.provenance?.breakdown)
  desenlaces.forEach((outcome, i) => {
    const fila = structuredClone(modelo)
    fila.id = `${id}-9${i}`
    fila.plenoId = id
    fila.itemNumber = 90 + i
    fila.outcome = outcome
    fila.provenance.breakdown.kind = i < reparto ? 'transcripcion' : 'acta'
    votos.items.push(fila)
  })
  votos.stats.byPleno[id] = desenlaces.length
  const sesion = mapa[RUTAS.agendas].plenos.find((p) => p.id === id)
  const resolutivas = sesion.agenda.filter((a) => a.section === 'resolutiva')
  for (const a of resolutivas.slice(0, informes)) a.section = 'informativa'
  for (const a of resolutivas.slice(informes, informes + otros)) a.section = 'apertura'
  if (unPunto) {
    sesion.agenda = sesion.agenda.slice(0, 1)
    sesion.agendaCount = 1
  }
  return mapa
}

const idsCon = (mapa) => ({
  orden: new Set((mapa[RUTAS.agendas].plenos ?? []).map((p) => p.id)),
  decl: new Set((mapa[RUTAS.manifiesto].plenos ?? []).map((p) => p.plenoId)),
})

/**
 * La escalera anidada, sin retiradas ni retenidas sin procedencia, y todas las
 * sesiones ordinarias: el filtro de extraordinarias no deja ninguna.
 */
function anidadaYSinRetiradas() {
  const mapa = structuredClone(sirve())
  const { orden } = idsCon(mapa)
  const manifiesto = mapa[RUTAS.manifiesto]
  manifiesto.plenos = manifiesto.plenos.filter((p) => orden.has(p.plenoId))
  manifiesto.totals.retenidasSinProcedencia = 0
  const decl = new Set(manifiesto.plenos.map((p) => p.plenoId))
  const votos = mapa[RUTAS.votos]
  votos.stats.byPleno = Object.fromEntries(
    Object.entries(votos.stats.byPleno ?? {}).filter(([id]) => decl.has(id)),
  )
  votos.stats.retracted = {}
  mapa[RUTAS.plenos].items = mapa[RUTAS.plenos].items.map((s) => ({ ...s, kind: 'ordinario' }))
  return mapa
}

/** Sesiones de la instantánea que no tienen declaraciones: las primeras `n`. */
const sinDeclaraciones = (mapa, n) => {
  const { decl } = idsCon(mapa)
  return mapa[RUTAS.plenos].items
    .map((s) => s.id)
    .filter((id) => !decl.has(id))
    .slice(0, n)
}

/**
 * Una sesión con declaraciones sin orden del día y varias con votaciones sin
 * declaraciones; un desenlace de cada clase; y retiradas con los plurales que el
 * dato de hoy no tiene.
 *
 * La «una» se FABRICA, como las «varias» de abajo: si el dato publicado no trae
 * ninguna sesión con declaraciones y sin orden del día, se le quita el orden a
 * una que lo tenga. El 24-09 la tubería de hallazgos transcribió la última que
 * quedaba, pasó de una a CERO, y el singular del catálogo se quedó sin pintar.
 */
function unaSinOrdenVariasSinDecl() {
  const mapa = structuredClone(sirve())
  const { orden, decl } = idsCon(mapa)
  const suelta = [...decl].find((id) => !orden.has(id)) ?? [...decl].find((id) => orden.has(id))
  mapa[RUTAS.agendas].plenos = mapa[RUTAS.agendas].plenos.filter((p) => p.id !== suelta)
  const conOrden = idsCon(mapa).orden
  const manifiesto = mapa[RUTAS.manifiesto]
  manifiesto.plenos = manifiesto.plenos.filter(
    (p) => conOrden.has(p.plenoId) || p.plenoId === suelta,
  )
  const votos = mapa[RUTAS.votos]
  for (const id of sinDeclaraciones(mapa, 2)) votos.stats.byPleno[id] = 1
  votos.items[0].outcome = 'retirado'
  votos.items[1].outcome = 'aplazado'
  votos.stats.retracted = { record: 1, breakdown: 2, plazo: 2 }
  return mapa
}

/**
 * Varias con declaraciones sin orden del día, una con votaciones sin declaraciones.
 *
 * Las «varias» se FABRICAN, quitando el orden del día a dos sesiones que tienen
 * declaraciones: el dato publicado no las garantiza. Hasta el 22-09 traía cinco
 * y el escenario se las fiaba; la nocturna del 23-09 publicó 17 órdenes del día
 * más, dejó una, y el plural del catálogo se quedó sin pintar.
 */
function variasSinOrdenUnaSinDecl() {
  const mapa = structuredClone(sirve())
  const { orden, decl } = idsCon(mapa)
  const sinOrden = new Set([...decl].filter((id) => orden.has(id)).slice(0, 2))
  mapa[RUTAS.agendas].plenos = mapa[RUTAS.agendas].plenos.filter((p) => !sinOrden.has(p.id))
  const votos = mapa[RUTAS.votos]
  for (const id of sinDeclaraciones(mapa, 1)) votos.stats.byPleno[id] = 1
  votos.stats.retracted = { plazo: 1 }
  unaAreaSinBarra(mapa)
  unaDeclaracionRetiradaTrasEscuchar(mapa)
  literalesNoServibles(mapa)
  return mapa
}

/**
 * Una declaración retirada por una persona tras escuchar la sesión. El dato de
 * hoy no trae ninguna y su fila sólo se pinta cuando hay alguna, así que se
 * FABRICA: sin ella, el rótulo nacería sin leer en valencià. Entra también en
 * `retenidas` por su tipo, como la cuenta el troceador.
 */
function unaDeclaracionRetiradaTrasEscuchar(mapa) {
  const totals = mapa[RUTAS.manifiesto].totals
  totals.retenidas = { ...totals.retenidas, cita_obra: (totals.retenidas?.cita_obra ?? 0) + 1 }
  totals.retiradas = { 'literal-no-dicho': 1 }
}

/**
 * Una declaración retenida por cada motivo de literal no servible. Su fila sólo
 * se pinta cuando hay alguna, y lo que se publique ese día no lo garantiza, así
 * que se FABRICA, contada también en `retenidas` por su tipo.
 */
function literalesNoServibles(mapa) {
  const totals = mapa[RUTAS.manifiesto].totals
  totals.retenidas = { ...totals.retenidas, cita_obra: (totals.retenidas?.cita_obra ?? 0) + 2 }
  totals.literalNoServible = {
    porMotivo: { 'literal-traducido': 1, 'literal-alucinado': 1 },
    evaluadas: 10,
    sinVigente: 0,
    sinJuzgar: { 'fuente-sin-lengua': 0, 'sin-linea-sustituida': 0, 'vigente-sin-lengua': 0 },
  }
}

/**
 * Una sola área fuera de las barras del reparto. El dato publicado deja doce
 * fuera, así que el singular del puente no se pintaría nunca: se FABRICA
 * diciendo que hay un área más que barras, con un punto.
 */
function unaAreaSinBarra(mapa) {
  const agendas = mapa[RUTAS.agendas]
  const dibujado = agendas.topDepartments.reduce((s, d) => s + d.count, 0)
  agendas.stats.uniqueDepartments = agendas.topDepartments.length + 1
  agendas.stats.agendaItemsWithDepartment = dibujado + 1
}

/** Ninguna sesión con fecha: la entradilla y el pie sin ventana temporal. */
function sinFechas() {
  const mapa = structuredClone(sirve())
  mapa[RUTAS.plenos].items = mapa[RUTAS.plenos].items.map((s) => ({ ...s, date: null }))
  return mapa
}

/** Un día de calendario «AAAA-MM-DD» movido `n` días. */
const masDias = (fecha, n) => {
  const d = new Date(`${fecha.slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * El próximo pleno ya en el índice: una copia de la última sesión, una semana
 * después de hoy. El dato de hoy no trae ninguna sesión futura, así que la
 * tarjeta con fecha nacería sin leer en valencià.
 */
/**
 * El último pleno con UN solo informe y un punto de urgencia para decidir. Las
 * dos ramas («1 informe (no se vota)» y «de urgencia») las cubría el dato del
 * día: el último pleno de noviembre traía un informe y un asunto de urgencia.
 * La nocturna del 2026-12-20 trajo el del 14-12, con tres informes, y las dos
 * cadenas se quedaron sin pintar con la página intacta. Se fijan aquí para que
 * la cobertura no dependa de qué pleno fue el último.
 */
function ultimoPlenoConUnInformeYUrgencia() {
  const mapa = structuredClone(sirve())
  const id = ultimaDe(mapa)
  const sesion = mapa[RUTAS.agendas].plenos.find((p) => p.id === id)
  const informativas = sesion.agenda.filter((a) => a.section === 'informativa')
  for (const a of informativas.slice(1)) a.section = 'apertura'
  if (informativas.length === 0) {
    const otra = sesion.agenda.find((a) => a.section !== 'ruegos')
    otra.section = 'informativa'
  }
  const resolutivas = sesion.agenda.filter(
    (a) => a.section === 'resolutiva' && !esAprobacionDeActa(a.title),
  )
  resolutivas[0].title = `Asuntos de urgencia. ${resolutivas[0].title}`
  return mapa
}

function conElProximo() {
  const mapa = structuredClone(sirve())
  const items = mapa[RUTAS.plenos].items
  const ultima = items.find((s) => s.id === ultimaDe(mapa))
  items.unshift({ ...ultima, id: 'proxima-forma', date: masDias(hoyEnRibarroja(), 7) })
  return mapa
}

/**
 * Un ordinario que no fue en lunes: el más antiguo desde el acuerdo de 2023, un
 * día después. Con el dato de hoy todos fueron en lunes y sólo se pintaba esa
 * frase; uno de antes del acuerdo no cuenta.
 */
function unOrdinarioEnMartes() {
  const mapa = structuredClone(sirve())
  const viejo = mapa[RUTAS.plenos].items
    .filter((s) => s.kind === 'ordinario' && s.date >= REGIMEN_DE_SESIONES.fecha)
    .at(-1)
  viejo.date = masDias(viejo.date, 1)
  return mapa
}

/**
 * «Los plenos del último año» con cada forma que el dato de hoy no trae: una
 * sesión sin orden del día, una con sólo informes, una con sólo el acta para
 * decidir y una sin nada que decidir ni informar. Son cuatro sesiones reales de
 * la ventana, con su orden del día repartido de otra manera.
 */
function anioConCadaForma() {
  const mapa = structuredClone(sirve())
  const agendas = mapa[RUTAS.agendas]
  const filas = sesionesDelUltimoAnio({
    sesiones: mapa[RUTAS.plenos].items,
    agendas: agendas.plenos,
    hoy: hoyEnRibarroja(),
  })
  const deId = (id) => agendas.plenos.find((p) => p.id === id)
  const conActa = filas.find((f) => deId(f.id)?.agenda.some((a) => esAprobacionDeActa(a.title)))
  const otras = filas.filter((f) => f !== conActa && deId(f.id)).map((f) => f.id)
  const [sinOrden, informes, nada] = otras
  deId(conActa.id).agenda = deId(conActa.id).agenda.map((a) => ({
    ...a,
    section: esAprobacionDeActa(a.title) ? 'resolutiva' : 'informativa',
  }))
  deId(informes).agenda = deId(informes).agenda.map((a) => ({ ...a, section: 'informativa' }))
  deId(nada).agenda = deId(nada).agenda.map((a) => ({ ...a, section: 'ruegos' }))
  agendas.plenos = agendas.plenos.filter((p) => p.id !== sinOrden)
  return mapa
}

// ─── Escenarios ────────────────────────────────────────────────────────────────

const filasDe = (mapa) => mapa[RUTAS.plenos].items.length

/** La tabla, las tarjetas y el reparto ya pintados. */
/** ¿Hay un último pleno que contar? Sin ninguna sesión con fecha, no hay tarjeta. */
const hayUltimo = (mapa) => {
  const hoy = hoyEnRibarroja()
  return mapa[RUTAS.plenos].items.some((s) => s.date && s.date.slice(0, 10) < hoy)
}

const pintada = (mapa) => (c) =>
  c.querySelectorAll('.cp-plenos-fila').length === filasDe(mapa) &&
  c.querySelectorAll('[role="group"] button').length > 1 &&
  c.querySelectorAll('h2').length >= 4 &&
  c.querySelectorAll('.cp-plenos-area').length > 0 &&
  (!hayUltimo(mapa) || c.querySelector('[data-en-breve="votaciones"]') !== null)

/** Pulsa cada filtro y lee la página cada vez: la cabecera y las notas de año cambian. */
async function pulsaCadaFiltro(container) {
  const botones = () => [...container.querySelectorAll('[role="group"] button')]
  const leido = []
  for (let i = 0; i < botones().length; i += 1) {
    fireEvent.click(botones()[i])
    await waitFor(() => expect(botones()[i].getAttribute('aria-pressed')).toBe('true'))
    leido.push(...lectura(container))
  }
  return leido
}

const escenario = (nombre, mapa, extra = {}) => ({
  nombre,
  fetch: mapa,
  pinta: () => <Plenos />,
  listo: pintada(mapa),
  ...extra,
})

const ESCENARIOS = [
  escenario('el índice con lo publicado, pulsando cada filtro', sirve(), {
    interactua: pulsaCadaFiltro,
  }),
  escenario(
    'la escalera anidada, sin retiradas y un filtro que no deja ninguna',
    anidadaYSinRetiradas(),
    { interactua: pulsaCadaFiltro },
  ),
  escenario(
    'una sesión con declaraciones sin orden, varias con votos sin declaraciones y cada desenlace',
    unaSinOrdenVariasSinDecl(),
  ),
  escenario(
    'varias con declaraciones sin orden, una con votos sin declaraciones y un área sin barra',
    variasSinOrdenUnaSinDecl(),
  ),
  escenario('sin fechas: la entradilla y el pie sin ventana', sinFechas()),
  escenario(
    'el último pleno con votaciones de cada desenlace, dos informes y un punto sin parte',
    ultimoPlenoCon(['aprobado', 'aprobado', 'rechazado', 'rechazado', 'retirado'], {
      reparto: 2,
      informes: 1,
      otros: 1,
    }),
  ),
  escenario(
    'el último pleno con una de cada desenlace, todas repartidas por la transcripción',
    ultimoPlenoCon(['aprobado', 'rechazado', 'aplazado', 'retirado'], { reparto: 4 }),
  ),
  escenario(
    'el último pleno con un solo punto y una votación',
    ultimoPlenoCon(['aprobado'], { unPunto: true }),
  ),
  escenario(
    'el último pleno con un solo informe y un asunto de urgencia',
    ultimoPlenoConUnInformeYUrgencia(),
  ),
  escenario('el próximo pleno ya en el índice', conElProximo()),
  escenario('un pleno ordinario que no fue en lunes', unOrdinarioEnMartes()),
  escenario('los plenos del último año, cada uno de una forma', anioConCadaForma()),
]

afterEach(() => localStorage.clear())

// ─── Lo que se compara ─────────────────────────────────────────────────────────

describe('las mutaciones abren las ramas que dicen', () => {
  it('«Los plenos del último año» sale con cada forma en algún escenario', () => {
    const hoy = hoyEnRibarroja()
    const formas = new Set(
      ESCENARIOS.flatMap((e) =>
        sesionesDelUltimoAnio({
          sesiones: e.fetch[RUTAS.plenos].items,
          agendas: e.fetch[RUTAS.agendas].plenos ?? [],
          hoy,
        }).map((f) => {
          const o = f.ordenDelDia
          if (!o) return 'sinOrden'
          if (o.destacados.length > 0) return o.masDecidir > 0 ? 'conMas' : 'destacados'
          return o.masDecidir > 0 ? 'soloActa' : o.informes > 0 ? 'soloInformes' : 'nada'
        }),
      ),
    )
    for (const forma of ['conMas', 'sinOrden', 'soloActa', 'soloInformes', 'nada']) {
      expect(formas.has(forma), forma).toBe(true)
    }
  })

  it('el próximo pleno sale con fecha en un escenario, y en otro la cuenta sin «todos»', () => {
    const hoy = hoyEnRibarroja()
    const prox = ESCENARIOS.map((e) => proximoPleno({ sesiones: e.fetch[RUTAS.plenos].items, hoy }))
    expect(prox.some((p) => p.convocado?.id === 'proxima-forma')).toBe(true)
    expect(prox.some((p) => !p.convocado && p.enLunes < p.ordinarios)).toBe(true)
    expect(prox.some((p) => !p.convocado && p.enLunes === p.ordinarios)).toBe(true)
  })

  it('cada alcance de retirada sale en singular y en plural en algún escenario', () => {
    const vistos = new Set()
    for (const e of ESCENARIOS) {
      for (const [alcance, n] of Object.entries(e.fetch[RUTAS.votos].stats.retracted ?? {})) {
        if (n > 0) vistos.add(`${alcance}·${n === 1 ? 'uno' : 'varios'}`)
      }
    }
    const faltan = RETRACTION_SCOPES.flatMap((a) => [`${a}·uno`, `${a}·varios`]).filter(
      (x) => !vistos.has(x),
    )
    expect(faltan).toEqual([])
  })

  // «Declaraciones sin orden del día» son sesiones del manifiesto sin entrada en
  // plenos-agendas.json. El escenario de «varias» no las fabricaba: se las fiaba
  // al dato publicado, que el 22-09 traía cinco. La nocturna del 23-09 publicó 17
  // órdenes del día más y dejó UNA, así que el plural dejó de pintarse y la
  // cobertura del catálogo se puso roja con una clave suelta y sin motivo a la
  // vista. Ésta lo dice en un segundo y por su nombre.
  it('las declaraciones sin orden del día salen en singular y en plural en algún escenario', () => {
    const cuentas = ESCENARIOS.map((e) => {
      const { orden, decl } = idsCon(e.fetch)
      return [...decl].filter((id) => !orden.has(id)).length
    })
    expect(cuentas, 'ningún escenario tiene UNA').toContain(1)
    expect(
      cuentas.some((n) => n >= 2),
      `ningún escenario tiene VARIAS: ${JSON.stringify(cuentas)}`,
    ).toBe(true)
  })
})

// El puente del reparto por área tiene singular y plural, y el dato publicado
// sólo trae el plural. Sin esto, perder la mutación de arriba dejaría la clave
// del singular sin pintar y la cobertura en rojo sin decir por qué.
describe('las áreas fuera de las barras, en los escenarios', () => {
  it('salen en singular y en plural en algún escenario', () => {
    const restos = ESCENARIOS.map((e) => {
      const a = e.fetch[RUTAS.agendas]
      return (a.stats?.uniqueDepartments ?? 0) - (a.topDepartments?.length ?? 0)
    })
    expect(restos, 'ningún escenario deja UNA fuera').toContain(1)
    expect(
      restos.some((n) => n >= 2),
      `ningún escenario deja VARIAS: ${JSON.stringify(restos)}`,
    ).toBe(true)
  })
})

describe('el índice de plenos en valencià: nada se lee igual que en castellano', () => {
  it.each(ESCENARIOS)(
    '$nombre',
    async (esc) => {
      const es = await pintaYLee(esc, 'es')
      const ca = await pintaYLee(esc, 'ca')
      expect(es.piezas.length, 'el escenario no pintó nada que leer').toBeGreaterThan(0)
      expect.soft(es.pedidasSinServir, 'la página pide datos que la prueba no sirve').toEqual([])

      const datos = datosPintados(es.piezas, cadenasDe(esc.fetch))
      const noSeTraduce = masLargasPrimero([
        ...datos,
        ...etiquetasDe(esc.fetch),
        ...SIGLAS,
        ...AREAS_IGUALES,
      ])
      const { sinTraducir } = detectorDeCastellano(
        masLargasPrimero([...noSeTraduce, ...ENTRE_CIFRAS]),
      )
      const { castellanoEn } = detectorDeCastellano(noSeTraduce)

      expect
        .soft(
          ca.piezas.length,
          `no se pintan las mismas piezas\n  es ${JSON.stringify(es.piezas.slice(0, 80))}\n  ca ${JSON.stringify(ca.piezas.slice(0, 80))}`,
        )
        .toBe(es.piezas.length)
      expect
        .soft(
          [...new Set(sinTraducir(es.piezas.map((s, i) => [s, ca.piezas[i]])))],
          'se lee igual en castellano y en valencià',
        )
        .toEqual([])
      expect
        .soft(
          [...new Set(ca.piezas.flatMap((s) => castellanoEn(s)))],
          'castellano dentro del valencià',
        )
        .toEqual([])
    },
    120000,
  )
})

/**
 * Cobertura: cada cadena del índice en el catálogo se pinta en algún escenario. Un
 * rótulo nuevo sin escenario nace sin leer en valencià y nadie lo notaría.
 */
describe('cobertura de la guarda del índice de plenos', () => {
  it('toda cadena plenos.indice.*, plenos.retirada.*, plenos.enBreve.* y lecturas.* se pinta en algún escenario', async () => {
    const claves = Object.keys(CATALOGUE.es).filter(
      (k) =>
        k.startsWith('plenos.indice.') ||
        k.startsWith('plenos.retirada.') ||
        k.startsWith('plenos.enBreve.') ||
        k.startsWith('plenos.anio.') ||
        k.startsWith('lecturas.'),
    )
    // Mide algo: sin claves no hay nada que cubrir.
    expect(claves.length, 'el catálogo no tiene cadenas del índice').toBeGreaterThan(30)
    const leido = []
    for (const esc of ESCENARIOS) leido.push(...(await pintaYLee(esc, 'es')).piezas)
    const texto = leido.join('\n')
    // Un término del glosario, `[[clave|texto]]`, se pinta como un botón con su
    // «texto»: la lectura lo da como una pieza aparte de lo que lo rodea, así que
    // se corta por él igual que por un hueco.
    const sinPintar = claves.filter((clave) =>
      CATALOGUE.es[clave]
        .split(/\{\w+\}|\[\[\w+\||\]\]/)
        .map((trozo) => trozo.trim())
        .filter((trozo) => /\p{L}/u.test(trozo))
        .some((trozo) => !texto.includes(trozo)),
    )
    expect(sinPintar).toEqual([])
  }, 300000)
})

import { useMemo } from 'react'
import { Card, SectionHead, ExtLink } from '../components/Primitives'
import { BoeCard } from '../components/BoeCard'
import { usePadron } from '../hooks/usePadron'
import { useWikidata } from '../hooks/useWikidata'
import { useAsociaciones } from '../hooks/useAsociaciones'
import { useProcesosSelectivos } from '../hooks/useProcesosSelectivos'
import { useObras } from '../hooks/useObras'
import { useOfficials } from '../hooks/useOfficials'
import { useBudget } from '../hooks/useBudget'
import { useCiudad } from '../hooks/useCiudad'
import { useEjecucionProgramas } from '../hooks/useEjecucionProgramas'
import { useTenders } from '../hooks/useTenders'
import { useBdns } from '../hooks/useBdns'
import { useT } from '../i18n'
import { committedAwardYearSpan } from '../lib/contract-status'
import { usePlenos } from '../hooks/usePlenos'
import { useEmpleo } from '../hooks/useEmpleo'
import { usePlenoAgendas } from '../hooks/usePlenoAgendas'
import { usePress } from '../hooks/usePress'
import { useParticipa } from '../hooks/useParticipa'
import { useParo } from '../hooks/useParo'
import { useGeo } from '../hooks/useGeo'
import { usePromises } from '../hooks/usePromises'
import { usePlenoFindings } from '../hooks/usePlenoFindings'
import { usePlenoVotes } from '../hooks/usePlenoVotes'
import { useQuejas } from '../hooks/useQuejas'
import { useTransparencyDocs, groupTransparencyDocs } from '../hooks/useTransparencyDocs'
import { useIndicadores } from '../hooks/useIndicadores'
import { useEficienciaFindings } from '../hooks/useEficienciaFindings'
import { useFrontera } from '../hooks/useFrontera'
import { useCosteEsperado } from '../hooks/useCosteEsperado'
import { useReciclaje } from '../hooks/useReciclaje'
import { useIncendios } from '../hooks/useIncendios'
import { usePmp } from '../hooks/usePmp'
import { useCuenta413 } from '../hooks/useCuenta413'
import { useDeudaViva } from '../hooks/useDeudaViva'
import { useIpc } from '../hooks/useIpc'
import { useCriminalidad } from '../hooks/useCriminalidad'
import { useAgua, useAguaInforme, useAguaPares } from '../hooks/useAgua'
import { useBibliotecas } from '../hooks/useBibliotecas'
import { fmtDateShort, fmtDateLong, rellena } from '../lib/formatters'
import {
  FICHAS,
  HUECOS_NOMBRADOS,
  LICENCIAS,
  REPOSITORIO,
  periodoDe,
  textoPeriodo,
  tramo,
} from '../lib/catalogo-datos'
import { breakdownNeedsCaveat } from '../scraper/pleno-votes'

function formatDate(iso) {
  return fmtDateShort(iso) || '—'
}

/** «· N retiradas» for the vote catalogue row, or nothing when none are.
 *  Counts live (non-revoked) retractions only — a revoked one is back in
 *  `items[]` and would be counted twice. */
/** «1 queja», «2 quejas»: un recuento con su palabra en singular o en plural. */
function cuenta(n, una, varias) {
  return `${n.toLocaleString('es-ES')} ${n === 1 ? una : varias}`
}

function retractionNote(retracted) {
  const n = Object.values(retracted ?? {}).reduce((s, x) => s + (x ?? 0), 0)
  return n > 0 ? ` · ${n} retirada${n === 1 ? '' : 's'}` : ''
}

/**
 * How many of the published per-bloc breakdowns have not been cotejado against
 * an independent source — WITH the denominator, which is the fix.
 *
 * The catalogue is where a reader goes to judge how much to trust a dataset, so
 * the count belongs here rather than only in a CI check nobody outside the repo
 * runs. Counted from the rows themselves — a `stats` field could go stale
 * against the items it summarises.
 *
 * Until 2026-08-09 this appended a bare «· 16 desgloses sin cotejar» beside
 * «17 votaciones», so the row put two numbers over two different sets and
 * invited the reader to subtract them: one vote looked checked, when in fact it
 * is the one whose tally was withdrawn and so has no desglose to check. Every
 * number in the row now carries the set it counts — 17 votaciones (rows), and
 * «N de M desgloses» over the rows that publish a tally at all.
 *
 * `breakdownNeedsCaveat` is imported rather than re-expressed: a page that
 * decided for itself what «cotejado» means could go quiet over a self-verified
 * row while check:relations still listed it. Until 2026-10-13 this asked only
 * `isIndependentlyVerified`, so a breakdown corrected against the acta
 * (`corregir-voto`: cited to the acta, `sin-verificar`) was counted here while
 * its card, rightly, showed no caveat.
 *
 * Exported so a test can hold this number against what the vote cards actually
 * mark on /plenos/:id and /departamentos/:slug. A count on one page and a
 * marker on another are the same claim; nothing but a test keeps them one.
 */
export function unverifiedBreakdownNote(items) {
  const withBreakdown = items.filter((v) => (v?.votes?.length ?? 0) > 0)
  const unverified = withBreakdown.filter((v) =>
    breakdownNeedsCaveat(v?.provenance?.breakdown),
  ).length
  if (unverified === 0) return ''
  return ` · ${unverified} de ${withBreakdown.length} desglose${
    withBreakdown.length === 1 ? '' : 's'
  } sin cotejar`
}

/**
 * El tramo de años de un fichero y, si los hay, los años que faltan dentro:
 * «2014–2024, sin 2020». Un tramo a secas diría que están todos.
 * @param {{ periodo: import('../lib/catalogo-datos').Periodo | null }} props
 */
function CeldaPeriodo({ periodo }) {
  const t = useT()
  if (!periodo || periodo.faltan.length === 0) return textoPeriodo(periodo)
  const tramoTexto = textoPeriodo(periodo)
  if (periodo.faltan.length > HUECOS_NOMBRADOS)
    return rellena(t('datos.periodo.huecos'), { tramo: tramoTexto })
  return rellena(t('datos.periodo.sin'), { tramo: tramoTexto, anios: periodo.faltan.join(', ') })
}

function DatasetsCatalog() {
  const t = useT()
  const officials = useOfficials().data
  const budget = useBudget().data
  const programas = useEjecucionProgramas().data
  const ciudad = useCiudad().data
  const tenders = useTenders().data
  // Memoizado porque recorre las ~800 filas del snapshot y este catálogo se
  // repinta con cada hook que resuelve.
  const contratacionSpan = useMemo(
    () => committedAwardYearSpan(tenders?.contracts),
    [tenders?.contracts],
  )
  const bdns = useBdns().data
  const plenos = usePlenos().data
  const agendas = usePlenoAgendas().data
  const press = usePress().data
  const participa = useParticipa().data
  const padron = usePadron().data
  const paro = useParo().data
  const geo = useGeo().data
  const wiki = useWikidata().data
  const promises = usePromises().data
  const findings = usePlenoFindings().data
  const votes = usePlenoVotes().data
  const quejas = useQuejas().data
  const empleo = useEmpleo().data
  const procesos = useProcesosSelectivos().data
  const asociaciones = useAsociaciones().data
  const obras = useObras().data
  const indicadores = useIndicadores().data
  const fichasEficiencia = useEficienciaFindings().data
  const frontera = useFrontera().data
  const costeEsperado = useCosteEsperado().data
  const reciclaje = useReciclaje().data
  const incendios = useIncendios().data
  const pmp = usePmp().data
  const cuenta413 = useCuenta413().data
  const deudaViva = useDeudaViva().data
  const ipc = useIpc().data
  const crimen = useCriminalidad().data
  const agua = useAgua().data
  const aguaPares = useAguaPares().data
  const aguaInforme = useAguaInforme().data
  const biblio = useBibliotecas().data

  const items = [
    {
      name: 'Corporación municipal',
      rows: officials?.count != null ? cuenta(officials.count, 'cargo', 'cargos') : '—',
      updated: formatDate(officials?.generatedAt),
      source: 'ribarroja.es · scraper',
      path: '/data/officials.json',
      fmt: ['json'],
    },
    {
      name: 'Presupuesto municipal',
      rows: budget?.snapshot?.year ? `Ejercicio ${budget.snapshot.year}` : '—',
      updated: formatDate(budget?.generatedAt),
      source: 'MinHac CONPREL',
      path: '/data/budget.json',
      fmt: ['json'],
    },
    {
      name: 'Contratos públicos',
      // «806 contratos» contaba FILAS (anulados y desistidos incluidos) y se
      // leía como adjudicados — lo cazó el reader-review. Las dos cifras ya
      // vienen en el stats del scraper; aquí sólo se dice cuál es cuál.
      //
      // Y el PERIODO, que faltaba: sin él la ficha caía justo debajo de
      // «Presupuesto municipal · Ejercicio 2025» —que sí dice el suyo— y entre
      // fichas que lo llevan («1148 personas (2026-07)»), así que un lector
      // razonable la leía como una magnitud anual cuando son adjudicaciones de
      // nueve años. Lo cazó el reader-review la primera vez que pudo leer esta
      // página de verdad, el 2026-08-26.
      //
      // El tramo sale de las MISMAS filas que la cifra cuenta
      // (`isCommittedContract`), no de todas: un periodo medido sobre otra
      // población es el desajuste que ya costó «806 contratos» leídos como
      // adjudicados. Calculado, nunca escrito.
      rows:
        tenders?.stats?.awardedContracts && tenders?.stats?.totalContracts
          ? `${tenders.stats.awardedContracts.toLocaleString('es-ES')} adjudicados · ${tenders.stats.totalContracts.toLocaleString('es-ES')} expedientes${
              contratacionSpan ? ', acumulado' : ''
            }`
          : '—',
      // El tramo va en la columna «Periodo», sacado de las mismas filas.
      // Un tramo de años adjudicados, no una lista: sin huecos que decir.
      periodo: contratacionSpan ? tramo(contratacionSpan.from, contratacionSpan.to) : null,
      updated: formatDate(tenders?.generatedAt),
      source: 'Gobierto · PLACSP',
      path: '/data/tenders.json',
      fmt: ['json'],
    },
    {
      name: 'Subvenciones BDNS',
      rows: bdns?.stats?.total ? cuenta(bdns.stats.total, 'convocatoria', 'convocatorias') : '—',
      updated: formatDate(bdns?.generatedAt),
      source: 'BDNS · pap.hacienda.gob.es',
      path: '/data/bdns.json',
      fmt: ['json'],
    },
    {
      name: 'Plenos municipales',
      rows: plenos?.stats?.total ? cuenta(plenos.stats.total, 'sesión', 'sesiones') : '—',
      updated: formatDate(plenos?.generatedAt),
      source: 'ribarroja.es/plenos',
      path: '/data/plenos.json',
      fmt: ['json'],
    },
    {
      name: 'Órdenes del día de pleno',
      rows: agendas?.stats?.agendaItemsTotal
        ? cuenta(agendas.stats.agendaItemsTotal, 'punto', 'puntos')
        : '—',
      updated: formatDate(agendas?.generatedAt),
      source: 'ribarroja.es · convocatorias',
      path: '/data/plenos-agendas.json',
      fmt: ['json'],
    },
    {
      name: 'Ofertas de empleo',
      rows: empleo?.stats?.openTotal
        ? cuenta(empleo.stats.openTotal, 'oferta abierta', 'ofertas abiertas')
        : '—',
      updated: formatDate(empleo?.generatedAt),
      source: 'ribaocupacio.portalemp.com · ADL',
      path: '/data/empleo.json',
      fmt: ['json'],
    },
    {
      name: 'Prensa local',
      rows: press?.stats?.total ? cuenta(press.stats.total, 'titular', 'titulares') : '—',
      updated: formatDate(press?.generatedAt),
      source: `${press?.stats?.sources ?? '—'} medios · RSS + agregadores`,
      path: '/data/press.json',
      fmt: ['json'],
    },
    {
      name: 'Participación ciudadana',
      rows: participa?.stats?.total
        ? cuenta(participa.stats.total, 'publicación', 'publicaciones')
        : '—',
      updated: formatDate(participa?.generatedAt),
      source: 'participa.ribarroja.es',
      path: '/data/participa.json',
      fmt: ['json'],
    },
    {
      name: 'Padrón municipal',
      rows: padron?.latestTotal
        ? `${padron.latestTotal.toLocaleString('es-ES')} hab. (${padron.latestYear})`
        : '—',
      updated: formatDate(padron?.generatedAt),
      source: 'INE · Tempus3 tabla 2903',
      path: '/data/padron.json',
      fmt: ['json'],
    },
    {
      name: 'Paro registrado',
      rows: paro?.latestTotal
        ? `${paro.latestTotal.toLocaleString('es-ES')} personas (${paro.latestPeriod})`
        : '—',
      updated: formatDate(paro?.generatedAt),
      source: 'SEPE · serie municipal',
      path: '/data/paro.json',
      fmt: ['json'],
    },
    {
      name: 'Geografía del municipio',
      rows: geo?.neighborhoods
        ? cuenta(geo.neighborhoods.length, 'barrio OSM', 'barrios OSM')
        : '—',
      updated: formatDate(geo?.generatedAt),
      source: 'OpenStreetMap · relación 342356',
      path: '/data/geo.json',
      fmt: ['json'],
    },
    {
      name: 'Identidad Wikidata',
      rows: wiki?.facts?.qid || '—',
      updated: formatDate(wiki?.generatedAt),
      source: 'wikidata.org',
      path: '/data/wikidata.json',
      fmt: ['json'],
    },
    {
      name: 'Promesas políticas',
      rows: promises?.items ? cuenta(promises.items.length, 'compromiso', 'compromisos') : '—',
      updated: formatDate(promises?.generatedAt),
      source: 'curación editorial · documento oficial o noticia',
      path: '/data/promises.json',
      fmt: ['json'],
    },
    {
      name: 'Hallazgos editoriales',
      rows: findings?.items ? cuenta(findings.items.length, 'hallazgo', 'hallazgos') : '—',
      updated: formatDate(findings?.generatedAt),
      source: 'curación editorial · claim-verifier',
      path: '/data/pleno-findings.json',
      fmt: ['json'],
    },
    {
      name: 'Votaciones de pleno',
      // A retraction removes the row from items[], so the count drops on its
      // own. Naming the withdrawals keeps that drop from reading as a scrape
      // that lost data — but only once there are any: «0 retiradas» would be
      // noise on a file that has never had one.
      rows: votes?.items
        ? `${votes.items.length} votaciones` +
          unverifiedBreakdownNote(votes.items) +
          retractionNote(votes?.stats?.retracted)
        : '—',
      updated: formatDate(votes?.generatedAt),
      // Not «actas»: no row here was read off an acta. The outcome comes from
      // the session portal, the per-bloc tally from the session transcript.
      source: 'curación · resultado regmeet.com · desglose transcripción',
      path: '/data/pleno-votes.json',
      fmt: ['json'],
    },
    {
      name: 'Quejas ciudadanas',
      rows: quejas?.items ? cuenta(quejas.items.length, 'queja', 'quejas') : '—',
      updated: formatDate(quejas?.generatedAt),
      source: 'Telegram bot · Open311',
      path: '/data/quejas.json',
      fmt: ['json'],
    },
    // La familia de eficiencia se servía entera por URL y no aparecía aquí:
    // «no catalogado» no es «no publicado», que es la lección de los borradores
    // del agente periodista, en pequeño.
    {
      name: 'Indicadores de eficiencia y gestión',
      rows: indicadores?.stats
        ? `${indicadores.stats.indicadores} servicios · ${indicadores.stats.municipales} municipales`
        : '—',
      updated: formatDate(indicadores?.generatedAt),
      source: 'derivado · compute:indicadores',
      path: '/data/indicadores.json',
      fmt: ['json'],
    },
    {
      name: 'Coste efectivo de los servicios (fuente)',
      rows: indicadores?.cobertura?.entregasObtenidas
        ? `${indicadores.cobertura.entregasObtenidas.length} entregas · ~3,9 MB`
        : '—',
      // El fichero pesa ~3,9 MB y la página no lo carga: su periodo sale de las
      // mismas entregas que cuenta la celda de al lado, que el derivado copia.
      periodo: periodoDe(indicadores, { lista: 'cobertura.entregasObtenidas' }),
      updated: formatDate(indicadores?.cobertura?.fuenteGeneratedAt),
      source: 'MinHac CESEL · refresco manual',
      path: '/data/coste-efectivo.json',
      fmt: ['json'],
    },
    {
      name: 'Periodo medio de pago (serie)',
      rows: pmp?.stats?.puntos ? cuenta(pmp.stats.puntos, 'trimestre', 'trimestres') : '—',
      updated: formatDate(pmp?.generatedAt),
      source: 'MinHac · RD 1040/2017 · refresco manual',
      path: '/data/pmp.json',
      fmt: ['json'],
    },
    {
      name: 'Obligaciones pendientes de aplicar (cuenta 413)',
      rows: cuenta413?.stats?.cierres ? cuenta(cuenta413.stats.cierres, 'cierre', 'cierres') : '—',
      updated: formatDate(cuenta413?.generatedAt),
      source: 'MinHac · saldo de la cuenta 413 · refresco manual',
      path: '/data/cuenta-413.json',
      fmt: ['json'],
    },
    {
      name: 'Cuentas liquidadas por programa',
      rows: programas?.stats?.ejercicios
        ? cuenta(programas.stats.ejercicios, 'ejercicio', 'ejercicios')
        : '—',
      updated: formatDate(programas?.generatedAt),
      source: 'MinHac CONPREL · entrega anual · refresco manual',
      path: '/data/ejecucion-programas.json',
      fmt: ['json'],
    },
    {
      name: 'Deuda viva del ayuntamiento (serie)',
      rows: deudaViva?.stats?.puntos
        ? cuenta(deudaViva.stats.puntos, 'ejercicio', 'ejercicios')
        : '—',
      updated: formatDate(deudaViva?.generatedAt),
      source: 'MinHac CDI · entrega anual · refresco manual',
      path: '/data/deuda-viva.json',
      fmt: ['json'],
    },
    {
      name: 'Índice de precios (deflactor)',
      rows: ipc?.stats?.anios ? cuenta(ipc.stats.anios, 'año', 'años') : '—',
      updated: formatDate(ipc?.generatedAt),
      source: 'INE · IPC general · refresco manual',
      path: '/data/ipc.json',
      fmt: ['json'],
    },
    {
      name: 'Hallazgos de eficiencia (fichas firmadas)',
      rows: fichasEficiencia?.items
        ? cuenta(fichasEficiencia.items.length, 'ficha', 'fichas')
        : '—',
      updated: formatDate(fichasEficiencia?.generatedAt),
      source: 'curación editorial · promote-indicador',
      path: '/data/eficiencia-findings.json',
      fmt: ['json'],
    },
    {
      name: 'Incendios forestales (perímetros)',
      rows: incendios?.universe?.dibujados
        ? `${incendios.universe.dibujados} incendios · ${incendios.universe.anyoMin}–${incendios.universe.anyoMax}`
        : '—',
      updated: formatDate(incendios?.generatedAt),
      source: 'ICV/GVA · prevencion_de_incendios · CC BY 4.0',
      path: '/data/incendios.json',
      fmt: ['json'],
    },
    {
      name: 'Recogida selectiva 2022 (resultado)',
      rows: reciclaje?.stats?.municipios
        ? `${reciclaje.stats.municipios.toLocaleString('es-ES')} municipios · 1 edición`
        : '—',
      updated: formatDate(reciclaje?.generatedAt),
      source: 'ICV/GVA · capa 0503_Residuos · CC BY 4.0',
      path: '/data/reciclaje.json',
      fmt: ['json'],
    },
    {
      name: 'Criminalidad municipal (resultado)',
      rows: crimen?.stats?.anios ? cuenta(crimen.stats.anios, 'año', 'años') : '—',
      updated: formatDate(crimen?.generatedAt),
      source: 'Portal Estadístico de Criminalidad · refresco manual',
      path: '/data/criminalidad.json',
      fmt: ['json'],
    },
    {
      name: 'Calidad del agua de consumo (resultado)',
      rows: agua?.stats?.boletines
        ? `${agua.stats.redes} redes · ${agua.stats.boletines} boletines desde ${agua.stats.archivoDesde?.slice(0, 4) ?? '—'}`
        : '—',
      updated: formatDate(agua?.generatedAt),
      source: 'SINAC · Ministerio de Sanidad · archivo propio',
      path: '/data/agua.json',
      fmt: ['json'],
    },
    {
      name: 'Calidad del agua de consumo · municipios parecidos',
      rows: aguaPares?.stats?.leidos
        ? `${aguaPares.stats.leidos} municipios · ${aguaPares.stats.redes} redes`
        : '—',
      updated: formatDate(aguaPares?.generatedAt),
      source: 'SINAC · Ministerio de Sanidad · semanal',
      path: '/data/agua-pares.json',
      fmt: ['json'],
    },
    {
      name: 'Calidad del agua de consumo · informe anual por zona',
      rows: aguaInforme?.stats?.anios
        ? `${aguaInforme.stats.anios} años · ${aguaInforme.stats.filas} filas de zona`
        : '—',
      updated: formatDate(aguaInforme?.generatedAt),
      source: 'Ministerio de Sanidad · informe anual, Anexo I',
      path: '/data/agua-informe-anual.json',
      fmt: ['json'],
    },
    {
      name: 'Biblioteca: visitas y prestatarios (resultado)',
      rows: biblio?.stats?.anios?.length
        ? `${biblio.stats.anios[0]}–${biblio.stats.anios.at(-1)} · ${biblio.pares?.miembros ?? '—'} municipios de comparación`
        : '—',
      updated: formatDate(biblio?.generatedAt),
      source: 'Estadística de Bibliotecas Públicas · Ministerio de Cultura',
      path: '/data/bibliotecas.json',
      fmt: ['json'],
    },
    {
      name: 'Frontera de eficiencia (DEA)',
      rows: frontera?.stats
        ? `${frontera.stats.especificaciones} especificaciones · ${frontera.stats.publicadas} publicadas`
        : '—',
      updated: formatDate(frontera?.generatedAt),
      source: 'modelo propio · compute:dea',
      path: '/data/dea.json',
      fmt: ['json'],
    },
    {
      // El otro veredicto de modelo. Se catalogó tarde — la revisión pre-merge
      // lo cazó contra la regla escrita dos filas más arriba: «no catalogado»
      // no es «no publicado».
      name: 'Coste esperado (OLS por servicio)',
      rows: costeEsperado?.stats
        ? `${costeEsperado.stats.especificaciones} especificaciones · ${costeEsperado.stats.publicadas} publicadas`
        : '—',
      updated: formatDate(costeEsperado?.generatedAt),
      source: 'modelo propio · compute:coste-esperado',
      path: '/data/coste-esperado.json',
      fmt: ['json'],
    },
    {
      name: 'Empleo público (procesos selectivos)',
      rows: procesos?.procesos ? cuenta(procesos.procesos.length, 'proceso', 'procesos') : '—',
      updated: formatDate(procesos?.generatedAt),
      source: 'ribarroja.es · BOE · BOP València · scraper',
      path: '/data/procesos-selectivos.json',
      fmt: ['json'],
    },
    {
      name: 'Registro de asociaciones',
      rows: asociaciones?.asociaciones
        ? cuenta(asociaciones.asociaciones.length, 'entidad', 'entidades')
        : '—',
      updated: formatDate(asociaciones?.generatedAt),
      source: 'Registro Municipal · Ayto.',
      path: '/data/asociaciones.json',
      fmt: ['json'],
    },
    {
      name: 'Obras de infraestructura (2019–2024)',
      rows: obras?.obras ? cuenta(obras.obras.length, 'obra', 'obras') : '—',
      updated: formatDate(obras?.generatedAt),
      source: 'Transparencia + Plan RENOVE · Ayto.',
      path: '/data/obras.json',
      fmt: ['json'],
    },
    {
      name: 'Ciudad gemela · edificios',
      rows: ciudad?.ficheros ? cuenta(ciudad.ficheros.edificios.registros, 'pieza', 'piezas') : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'Catastro (INSPIRE) · derivado',
      path: '/data/ciudad/edificios.bin',
      fmt: ['bin'],
    },
    {
      name: 'Ciudad gemela · calles y vías',
      rows: ciudad?.ficheros ? cuenta(ciudad.ficheros.calles.registros, 'tramo', 'tramos') : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'OpenStreetMap · refresco manual',
      path: '/data/ciudad/calles.bin',
      fmt: ['bin'],
    },
    {
      name: 'Ciudad gemela · usos del suelo',
      rows: ciudad?.ficheros ? cuenta(ciudad.ficheros.suelo.registros, 'zona', 'zonas') : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'OpenStreetMap · refresco manual',
      path: '/data/ciudad/suelo.bin',
      fmt: ['bin'],
    },
    {
      name: 'Ciudad gemela · relieve',
      rows: ciudad?.ficheros ? cuenta(ciudad.ficheros.relieve.registros, 'altura', 'alturas') : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'IGN · MDT05 · CC BY 4.0 scne.es',
      path: '/data/ciudad/relieve.bin',
      fmt: ['bin'],
    },
    {
      name: 'Ciudad gemela · zona inundada en 2024',
      rows: ciudad?.ficheros
        ? cuenta(ciudad.ficheros.inundacion.registros, 'contorno', 'contornos')
        : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'Generalitat (ICV) · CC BY 4.0',
      path: '/data/ciudad/inundacion.bin',
      fmt: ['bin'],
    },
    {
      name: 'Ciudad gemela · lugares municipales',
      rows: ciudad?.ficheros ? cuenta(ciudad.ficheros.lugares.registros, 'lugar', 'lugares') : '—',
      updated: formatDate(ciudad?.generatedAt),
      source: 'OpenStreetMap · refresco manual',
      path: '/data/ciudad/lugares.json',
      fmt: ['json'],
    },
    {
      name: 'Ciudad gemela · monumentos',
      rows: ciudad?.ficheros?.hitos
        ? cuenta(ciudad.ficheros.hitos.registros, 'modelo', 'modelos')
        : '—',
      updated: formatDate(ciudad?.ficheros?.hitos?.consultado),
      source: 'Modelo propio sobre Catastro y PNOA',
      path: '/data/ciudad/hitos.bin',
      fmt: ['bin'],
    },
    // Added 2026-08-02. The catalogue described itself as "Catálogo de datasets"
    // while listing 20 of the snapshots the project publishes — omitting BOE,
    // BOP, elections, the Sindicatura audits, CTBG, budget execution, obras and
    // the EU TED notices, all of which are rendered elsewhere on the site. A
    // journalist reading this page to see what is reusable would have concluded
    // they did not exist. These are fetched lazily by the catalogue itself, so
    // the counts come from the files rather than a hand-kept number.
    ...EXTRA_DATASETS.map(([name, path, source]) => ({
      name,
      // No row count: showing one would mean fetching fourteen more snapshots
      // on page load. The gap this closes is DISCOVERABILITY — the datasets
      // were invisible, not uncounted — and each row links straight to the file.
      rows: '—',
      updated: '—',
      source,
      path,
      fmt: ['json'],
    })),
  ]

  // Un fichero, una ficha. La lista escrita a mano (`EXTRA_DATASETS`) repetía
  // cuatro que ya estaban arriba con su recuento —obras, procesos selectivos,
  // asociaciones y las ofertas de la ADL, ésta además rotulada «Empleo
  // público», que es otra cosa—. Se quitaron de la lista, y esto impide que
  // vuelva a pasar: gana la primera, la que trae su recuento.
  const vistos = new Set()
  const catalogo = items.filter((d) => !vistos.has(d.path) && vistos.add(d.path))

  // El periodo de cada fichero se lee del fichero que la página ya cargó para
  // su recuento (`periodoDe`, src/lib/catalogo-datos.js). Los de
  // EXTRA_DATASETS no se cargan, y su celda dice «—» como su recuento.
  /** @type {Record<string, unknown>} */
  const cargados = {
    '/data/budget.json': budget,
    '/data/bdns.json': bdns,
    '/data/plenos.json': plenos,
    '/data/plenos-agendas.json': agendas,
    '/data/empleo.json': empleo,
    '/data/press.json': press,
    '/data/participa.json': participa,
    '/data/padron.json': padron,
    '/data/paro.json': paro,
    '/data/promises.json': promises,
    '/data/pleno-findings.json': findings,
    '/data/pleno-votes.json': votes,
    '/data/quejas.json': quejas,
    '/data/pmp.json': pmp,
    '/data/cuenta-413.json': cuenta413,
    '/data/ejecucion-programas.json': programas,
    '/data/deuda-viva.json': deudaViva,
    '/data/ipc.json': ipc,
    '/data/incendios.json': incendios,
    '/data/reciclaje.json': reciclaje,
    '/data/criminalidad.json': crimen,
    '/data/agua.json': agua,
    '/data/agua-informe-anual.json': aguaInforme,
    '/data/bibliotecas.json': biblio,
    '/data/dea.json': frontera,
    '/data/coste-esperado.json': costeEsperado,
    '/data/obras.json': obras,
  }

  // Una tabla, no una rejilla de fichas (auditoría de las dos lecturas, §22):
  // quien viene a esta página compara ficheros, y una columna por pregunta se
  // compara de un vistazo. Lo que el catálogo dice además del recuento —qué es
  // una fila, la licencia, el código— vive en `src/lib/catalogo-datos.js`. En
  // una caja estrecha cada fila es un bloque con el rótulo delante de cada
  // celda (`.cp-catalogo`, src/index.css): diez columnas no caben en 375 px.
  const columnas = [
    'datos.tabla.conjunto',
    'datos.tabla.fila',
    'datos.tabla.contenido',
    'datos.tabla.periodo',
    'datos.tabla.fuente',
    'datos.tabla.licencia',
    'datos.tabla.actualizado',
    'datos.tabla.descarga',
    'datos.tabla.codigo',
    'datos.tabla.esquema',
  ]
  const rotulos = Object.fromEntries(columnas.map((k) => [k, t(k)]))
  return (
    <div className="cp-catalogo-caja">
      <table className="cp-catalogo" aria-labelledby="catalogo-titulo">
        <thead>
          <tr>
            {columnas.map((k) => (
              <th key={k} scope="col">
                {rotulos[k]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {catalogo.map((d) => {
            const f = FICHAS[d.path]
            const l = f ? LICENCIAS[f.licencia] : null
            const licencia = l ? (l.clave ? t(l.clave) : l.nombre) : '—'
            return (
              <tr key={d.path} data-ficha-catalogo={d.path}>
                <th scope="row" data-rotulo={rotulos['datos.tabla.conjunto']}>
                  {d.name}
                </th>
                <td data-rotulo={rotulos['datos.tabla.fila']}>{f ? t(f.fila) : '—'}</td>
                <td className="mono" data-rotulo={rotulos['datos.tabla.contenido']}>
                  {d.rows}
                </td>
                <td
                  className="mono cp-catalogo-corta"
                  data-rotulo={rotulos['datos.tabla.periodo']}
                  data-periodo=""
                >
                  <CeldaPeriodo
                    periodo={
                      d.periodo !== undefined ? d.periodo : periodoDe(cargados[d.path], f?.periodo)
                    }
                  />
                </td>
                <td className="mono" data-rotulo={rotulos['datos.tabla.fuente']}>
                  {d.source}
                </td>
                <td data-rotulo={rotulos['datos.tabla.licencia']}>
                  {l?.url ? (
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {licencia}
                    </a>
                  ) : (
                    licencia
                  )}
                  {f?.nota && <span className="cp-catalogo-nota">{t(f.nota)}</span>}
                </td>
                <td
                  className="mono cp-catalogo-corta"
                  data-rotulo={rotulos['datos.tabla.actualizado']}
                >
                  {d.updated}
                </td>
                <td
                  className="mono cp-catalogo-corta"
                  data-rotulo={rotulos['datos.tabla.descarga']}
                >
                  <a href={d.path} target="_blank" rel="noreferrer">
                    {d.fmt[0].toUpperCase()}
                  </a>
                  {f?.tabla && (
                    <>
                      {' · '}
                      <a href={d.path.replace(/\.json$/, '.csv')} download>
                        CSV
                      </a>
                    </>
                  )}
                </td>
                <td className="mono" data-rotulo={rotulos['datos.tabla.codigo']}>
                  {f ? (
                    <a href={REPOSITORIO + f.codigo} target="_blank" rel="noreferrer">
                      {f.codigo.split('/').pop()}
                    </a>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="mono" data-rotulo={rotulos['datos.tabla.esquema']} data-esquema="">
                  {f ? (
                    <a href={REPOSITORIO + f.esquema} target="_blank" rel="noreferrer">
                      {f.esquema.split('/').pop()}
                    </a>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {/* La etiqueta de cada licencia es corta para que la columna se lea; lo
          que significa cada una se dice una vez, aquí. */}
      <p className="cp-catalogo-leyenda" data-nota-csv="">
        {t('datos.csv.nota')}
      </p>
      <div className="cp-catalogo-leyenda" data-leyenda-licencias="">
        <p className="cp-catalogo-leyenda-titulo">{t('datos.leyenda.titulo')}</p>
        <ul>
          {[
            'datos.leyenda.propia',
            'datos.leyenda.ley37',
            'datos.leyenda.ue',
            'datos.leyenda.prensa',
            'datos.leyenda.abiertas',
          ].map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function WikidataCard() {
  const { loading, error, data } = useWikidata()
  // El nombre oficial es el del INE (padron.json). La etiqueta de Wikidata es
  // «Ribarroja del Turia», una forma castellana antigua que el resto del sitio
  // no usa: salía como título, como si fuera el nombre del pueblo.
  const nombreOficial = usePadron().data?.name ?? null
  if (loading || error || !data?.facts) return null
  const f = data.facts
  const generated = fmtDateLong(data.generatedAt)
  const link = (href, label) =>
    href ? (
      <ExtLink href={href} style={{ color: 'var(--civic)', textDecoration: 'none' }}>
        {label}
      </ExtLink>
    ) : (
      <span style={{ color: 'var(--ink50)' }}>—</span>
    )
  const stat = (label, value) => (
    <div>
      <div
        className="mono"
        style={{
          fontSize: 'var(--fs-micro)',
          color: 'var(--ink50)',
          textTransform: 'uppercase',
          letterSpacing: '.06em',
        }}
      >
        {label}
      </div>
      <div className="mono" style={{ fontSize: 'var(--fs-body)', fontWeight: 700, marginTop: 3 }}>
        {value}
      </div>
    </div>
  )
  return (
    <Card>
      <SectionHead
        eyebrow={`Identidad del municipio · Wikidata ${f.qid}`}
        title={nombreOficial ?? f.label}
      />
      <div
        style={{
          fontSize: 'var(--fs-meta)',
          color: 'var(--ink50)',
          marginTop: 2,
          marginBottom: 12,
        }}
      >
        {nombreOficial && nombreOficial !== f.label && (
          <>Nombre oficial, del INE. En Wikidata figura como «{f.label}»: </>
        )}
        {f.description} · actualizado {generated}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 18,
          marginBottom: 14,
        }}
      >
        {stat(
          'Población',
          f.population
            ? `${f.population.value.toLocaleString('es-ES')} (${f.population.year})`
            : '—',
        )}
        {stat('Superficie', f.areaKm2 ? `${f.areaKm2.toFixed(1)} km²` : '—')}
        {stat('Altitud', f.elevation ? `${f.elevation} m` : '—')}
        {stat(
          'Coordenadas',
          f.coordinates ? `${f.coordinates.lat.toFixed(4)}, ${f.coordinates.lng.toFixed(4)}` : '—',
        )}
        {stat(
          'Densidad',
          f.population && f.areaKm2 ? `${Math.round(f.population.value / f.areaKm2)} hab/km²` : '—',
        )}
      </div>
      <div
        style={{
          borderTop: '1px solid var(--border2)',
          paddingTop: 12,
          display: 'flex',
          gap: 14,
          flexWrap: 'wrap',
          fontSize: 'var(--fs-micro)',
        }}
      >
        <div>
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            INE:{' '}
          </span>
          <span className="mono" style={{ fontWeight: 700 }}>
            {f.identifiers.ine || '—'}
          </span>
        </div>
        <div>
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            OSM:{' '}
          </span>
          {link(
            f.identifiers.osmRelation
              ? `https://www.openstreetmap.org/relation/${f.identifiers.osmRelation}`
              : null,
            f.identifiers.osmRelation ? `rel/${f.identifiers.osmRelation}` : '—',
          )}
        </div>
        <div>
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            GeoNames:{' '}
          </span>
          {link(
            f.identifiers.geonames ? `https://www.geonames.org/${f.identifiers.geonames}` : null,
            f.identifiers.geonames || '—',
          )}
        </div>
        <div>
          <span className="mono" style={{ color: 'var(--ink50)' }}>
            Commons:{' '}
          </span>
          {link(
            f.identifiers.commonsCat
              ? `https://commons.wikimedia.org/wiki/Category:${encodeURIComponent(f.identifiers.commonsCat)}`
              : null,
            f.identifiers.commonsCat || '—',
          )}
        </div>
        <div style={{ marginLeft: 'auto' }}>
          {link(`https://www.wikidata.org/wiki/${f.qid}`, 'Wikidata ' + f.qid)}
        </div>
      </div>
    </Card>
  )
}

function PopulationChart() {
  const { loading, error, data } = usePadron()
  if (loading)
    return (
      <Card>
        <div style={{ color: 'var(--ink50)', fontSize: 'var(--fs-aux)' }}>Cargando padrón INE…</div>
      </Card>
    )
  if (error || !data) return null

  const pts = data.series.total
  const men = data.series.men
  const women = data.series.women
  const years = pts.map((p) => p.year)
  const values = pts.map((p) => p.value)
  const minV = Math.min(...values)
  const maxV = Math.max(...values)
  const W = 900
  const H = 220
  const PAD_L = 54
  const PAD_R = 16
  const PAD_T = 16
  const PAD_B = 28
  const innerW = W - PAD_L - PAD_R
  const innerH = H - PAD_T - PAD_B
  const xAt = (i) => PAD_L + (i / (pts.length - 1)) * innerW
  const yAt = (v) => PAD_T + innerH - ((v - minV) / (maxV - minV || 1)) * innerH
  const path = pts
    .map((p, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yAt(p.value).toFixed(1))
    .join(' ')
  const area =
    'M' +
    xAt(0).toFixed(1) +
    ',' +
    (PAD_T + innerH).toFixed(1) +
    ' ' +
    pts.map((p, i) => 'L' + xAt(i).toFixed(1) + ',' + yAt(p.value).toFixed(1)).join(' ') +
    ' L' +
    xAt(pts.length - 1).toFixed(1) +
    ',' +
    (PAD_T + innerH).toFixed(1) +
    ' Z'

  // Axis ticks: 5 horizontal
  const ticks = []
  for (let i = 0; i <= 4; i++) {
    const v = minV + (i / 4) * (maxV - minV)
    ticks.push({ y: yAt(v), v: Math.round(v) })
  }
  // X axis: every 4 years
  const xTicks = []
  for (let i = 0; i < pts.length; i += Math.ceil(pts.length / 7)) {
    xTicks.push({ x: xAt(i), y: pts[i].year })
  }

  const latest = pts[pts.length - 1]
  const generated = fmtDateLong(data.generatedAt)

  return (
    <Card>
      <SectionHead
        eyebrow={`Padrón oficial INE · ${years[0]}–${years[years.length - 1]}`}
        title="Población residente"
      />
      <div
        style={{ display: 'flex', gap: 20, alignItems: 'baseline', marginTop: 4, marginBottom: 4 }}
      >
        <div>
          <div
            className="mono"
            style={{ fontSize: 'var(--fs-page)', fontWeight: 800, letterSpacing: '-.01em' }}
          >
            {latest.value.toLocaleString('es-ES')}
          </div>
          <div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
            habitantes · {latest.year}
          </div>
        </div>
        <div>
          <div
            className="mono"
            style={{
              fontSize: 'var(--fs-body)',
              fontWeight: 700,
              color: data.growth.decadePct >= 0 ? 'var(--ok-ink)' : 'var(--crit-ink)',
            }}
          >
            {data.growth.decadePct >= 0 ? '+' : ''}
            {data.growth.decadePct.toFixed(1)}%
          </div>
          <div style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>10 años</div>
        </div>
        <div style={{ marginLeft: 'auto', fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
          actualizado {generated} · INE Tempus3 tabla 2903
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD_L}
              x2={W - PAD_R}
              y1={t.y}
              y2={t.y}
              stroke="var(--border2)"
              strokeWidth="0.5"
            />
            <text
              x={PAD_L - 6}
              y={t.y + 3}
              textAnchor="end"
              fontSize="11"
              fontFamily="DM Mono, monospace"
              fill="var(--ink50)"
            >
              {t.v.toLocaleString('es-ES')}
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 10}
            textAnchor="middle"
            fontSize="11"
            fontFamily="DM Mono, monospace"
            fill="var(--ink50)"
          >
            {t.y}
          </text>
        ))}
        <path d={area} fill="var(--civic)" opacity="0.08" />
        <path d={path} fill="none" stroke="var(--civic)" strokeWidth="2" />
        {pts.map((p, i) => (
          <circle key={i} cx={xAt(i)} cy={yAt(p.value)} r="2" fill="var(--civic)" />
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 20, marginTop: 14, fontSize: 'var(--fs-meta)' }}>
        <div>
          <span className="mono" style={{ fontWeight: 700 }}>
            {men[men.length - 1]?.value.toLocaleString('es-ES')}
          </span>{' '}
          <span style={{ color: 'var(--ink50)' }}>hombres</span>
        </div>
        <div>
          <span className="mono" style={{ fontWeight: 700 }}>
            {women[women.length - 1]?.value.toLocaleString('es-ES')}
          </span>{' '}
          <span style={{ color: 'var(--ink50)' }}>mujeres</span>
        </div>
        <div style={{ marginLeft: 'auto', fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
          fuente:{' '}
          <ExtLink href={data.source} style={{ color: 'var(--civic)' }}>
            ine.es
          </ExtLink>
        </div>
      </div>
    </Card>
  )
}

function TransparencyDocsCard() {
  const { data } = useTransparencyDocs()
  if (!data || (data.stats?.total ?? 0) === 0) return null
  const groups = groupTransparencyDocs(data)
  return (
    <Card>
      <SectionHead
        eyebrow="Portal de Transparencia · documentos oficiales"
        title="Documentos del Ayuntamiento (RPT, plantilla y CV de los cargos)"
      />
      <div style={{ marginTop: 12, display: 'grid', gap: 16 }}>
        {groups.map((g) => (
          <div key={g.label}>
            <div
              className="mono"
              style={{
                fontSize: 'var(--fs-micro)',
                color: 'var(--ink50)',
                textTransform: 'uppercase',
                letterSpacing: '.06em',
                marginBottom: 6,
              }}
            >
              {g.label} · {g.docs.length}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {g.docs.map((d) => (
                <ExtLink
                  key={d.id}
                  href={d.url}
                  className="mono"
                  style={{
                    fontSize: 'var(--fs-micro)',
                    color: 'var(--civic)',
                    textDecoration: 'none',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--r-input)',
                    padding: '3px 8px',
                  }}
                >
                  {d.title}
                  {d.year ? ` · ${d.year}` : ''} ↗
                </ExtLink>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div
        className="mono"
        style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)', marginTop: 10 }}
      >
        Catálogo de enlaces a los PDF oficiales · sin extracción de datos sensibles ·{' '}
        {fmtDateShort(data.generatedAt)}
      </div>
    </Card>
  )
}

function AsociacionesCard() {
  const { data } = useAsociaciones()
  const rows = data?.asociaciones ?? []
  if (rows.length === 0) return null
  const byTipo = rows.reduce((acc, a) => {
    const k = a.tipo || 'Otras'
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
  const tipos = Object.entries(byTipo).sort((a, b) => b[1] - a[1])
  return (
    <Card>
      <SectionHead
        eyebrow={`Registro municipal${data?.fechaRegistro ? ` · ${data.fechaRegistro}` : ''}`}
        title={`Entidades y asociaciones (${rows.length})`}
      />
      {/* Por tipo, de más a menos, y cada tipo plegado: abiertas, las cien
          entidades una por línea eran pantallas enteras entre el catálogo y el
          resto de la página. Cerradas, cada tipo dice cuántas tiene. */}
      <div style={{ margin: '10px 0 0' }}>
        {tipos.map(([t, n]) => (
          <details
            key={t}
            data-asociaciones-tipo={t}
            style={{ borderBottom: '1px solid var(--border2)' }}
          >
            <summary
              style={{
                cursor: 'pointer',
                padding: '8px 0',
                fontSize: 'var(--fs-meta)',
                fontWeight: 600,
                color: 'var(--ink)',
              }}
            >
              {t} · <span className="mono">{n}</span>
            </summary>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))',
                gap: '4px 16px',
                padding: '4px 0 10px',
              }}
            >
              {rows
                .filter((a) => (a.tipo || 'Otras') === t)
                .map((a, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: 'var(--fs-meta)',
                      color: 'var(--ink70)',
                      padding: '3px 0',
                      borderBottom: '1px solid var(--border2)',
                      // El nombre sale tal cual del PDF del registro, y con el de
                      // julio de 2026 alguna fila llegó con las columnas pegadas
                      // —«…TúriaG98409055asocultaurina…@gmail.com», sin un solo
                      // espacio—: a 320 px eso se salía 41 px de su columna y
                      // ensanchaba la página. Lo pegado se arregló donde nace, en
                      // el lector del PDF (la columna CIF, src/scraper/asociaciones.ts);
                      // esto se queda para la próxima palabra larga sin espacios:
                      // se parte por donde haga falta antes que empujar la página.
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {a.nombre}
                  </div>
                ))}
            </div>
          </details>
        ))}
      </div>
      <p
        style={{
          fontSize: 'var(--fs-aux)',
          color: 'var(--ink50)',
          marginTop: 10,
          marginBottom: 0,
        }}
      >
        Fuente: Registro Municipal de Asociaciones · Ayuntamiento de Riba-roja de Túria.
      </p>
    </Card>
  )
}

/**
 * Datasets that were missing from the catalogue.
 *
 * Kept as data rather than more hand-written JSX blocks: each entry is one line,
 * so adding the next dataset is a one-line change instead of a 9-line block —
 * which is a large part of why these fourteen drifted out of the catalogue in
 * the first place.
 */
const EXTRA_DATASETS = [
  ['BOE · Boletín Oficial del Estado', '/data/boe.json', 'boe.es · datos abiertos'],
  ['BOP València · edictos', '/data/bop.json', 'BOP València'],
  ['Ejecución presupuestaria', '/data/budget-execution.json', 'Ayuntamiento · SICALWIN'],
  ['Contratos EU · TED', '/data/tenders-ted.json', 'ted.europa.eu'],
  ['Resultados electorales', '/data/elections.json', 'GVA/ICV · ARGOS'],
  ['Sindicatura de Comptes CV', '/data/sindicatura.json', 'sindicom.gva.es'],
  [
    'Rendición de cuentas · Cuenta General',
    '/data/rendicion-cuentas.json',
    'rendiciondecuentas.es',
  ],
  ['Síndic de Greuges CV · expedientes', '/data/sindic-expedientes.json', 'elsindic.com'],
  ['CTBG · reclamaciones', '/data/ctbg.json', 'MinHac · CTBG'],
  ['Consell de Transparència CV', '/data/consell-cv.json', 'GVA · CTCV'],
  ['Incendios forestales · geometría', '/data/incendios-perimetros.json', 'ICV/GVA · CC BY 4.0'],
  ['Servicios civiles (POI)', '/data/civic-poi.json', 'OpenStreetMap'],
  ['Callejero', '/data/streets.json', 'OpenStreetMap'],
  ['Metro · salidas por estación', '/data/metro-schedule.json', 'FGV · GTFS'],
  ['Metro · viajes de una semana normal', '/data/metro-dia.json', 'FGV · GTFS'],
  [
    'Un día en Riba-roja · horarios',
    '/data/ciudad-dia/horarios.json',
    'Carteles y webs oficiales · curación a mano',
  ],
  [
    'Un día en Riba-roja · recorridos',
    '/data/ciudad-dia/recorridos.json',
    'OpenStreetMap · refresco manual',
  ],
]

/** Dónde se lee mejor una cifra suelta: las páginas que la explican. */
const ATAJOS = [
  ['/presupuesto', 'nav.presup'],
  ['/contratos', 'nav.contratos'],
  ['/plenos', 'nav.plenos'],
  ['/cargos', 'nav.cargos'],
  ['/quejas', 'nav.quejas'],
  ['/empleo', 'nav.empleo'],
]

export default function Datos() {
  const t = useT()
  return (
    <div
      className="cp-page"
      style={{ padding: '24px 24px 48px', maxWidth: 1400, margin: '0 auto' }}
    >
      <div style={{ marginBottom: 18 }}>
        <div
          className="mono"
          style={{
            fontSize: 'var(--fs-micro)',
            color: 'var(--ink50)',
            textTransform: 'uppercase',
            letterSpacing: '.08em',
          }}
        >
          {t('datos.eyebrow')}
        </div>
        <h1
          style={{
            fontSize: 'var(--fs-page)',
            fontWeight: 700,
            letterSpacing: '-.015em',
            margin: '2px 0 0',
          }}
        >
          {t('datos.title')}
        </h1>
        {/* La lectura vecinal de /datos (auditoría de las dos lecturas, §22):
            qué es esto y dónde se lee mejor una cifra suelta. */}
        <p
          data-datos-frase=""
          data-lectura-vecinal=""
          style={{
            fontSize: 'var(--fs-body)',
            color: 'var(--ink)',
            lineHeight: 1.6,
            margin: '8px 0 0',
            maxWidth: '70ch',
          }}
        >
          {t('datos.frase.descargar')} {t('datos.frase.atajo')}{' '}
          {ATAJOS.map(([to, clave], i) => (
            <span key={to}>
              <a
                href={to}
                style={{
                  color: 'var(--civic)',
                  textDecoration: 'underline',
                  textUnderlineOffset: 2,
                }}
              >
                {t(clave)}
              </a>
              {i < ATAJOS.length - 2
                ? ', '
                : i === ATAJOS.length - 2
                  ? ` ${t('datos.frase.o')} `
                  : '.'}
            </span>
          ))}
        </p>
        <div style={{ marginTop: 8, fontSize: 'var(--fs-meta)' }}>
          <a
            href="/lab-health"
            style={{ color: 'var(--civic)', textDecoration: 'underline', textUnderlineOffset: 2 }}
          >
            Salud del laboratorio →
          </a>{' '}
          <span style={{ color: 'var(--ink50)' }}>
            diagnóstico nocturno de cada snapshot (frescura, filas, tamaño)
          </span>
        </div>
      </div>

      {/* El catálogo primero: es para lo que se viene a esta página, y antes
          quedaba al final, detrás de las cien asociaciones. */}
      <section id="catalogo" aria-labelledby="catalogo-titulo" style={{ marginBottom: 28 }}>
        <h2
          id="catalogo-titulo"
          style={{ fontSize: 'var(--fs-head)', fontWeight: 700, margin: 0, lineHeight: 1.3 }}
        >
          {t('datos.catalogo.titulo')}
        </h2>
        <p
          style={{
            fontSize: 'var(--fs-aux)',
            color: 'var(--ink50)',
            margin: '4px 0 12px',
            maxWidth: '70ch',
          }}
        >
          {t('datos.catalogo.intro')}
        </p>
        <DatasetsCatalog />
      </section>

      <div style={{ marginBottom: 16 }}>
        <WikidataCard />
        <BoeCard />
      </div>

      <div style={{ marginBottom: 18 }}>
        <PopulationChart />
      </div>

      <div style={{ marginBottom: 18 }}>
        <TransparencyDocsCard />
      </div>

      <div style={{ marginBottom: 18 }}>
        <AsociacionesCard />
      </div>
    </div>
  )
}

#!/usr/bin/env tsx
/**
 * Construye public/data/ejecucion-programas.json: ingresos y gastos del
 * Ayuntamiento cada año, por programa y capítulo, según las liquidaciones que publica
 * el Ministerio de Hacienda (CONPREL).
 *
 *   npm run scrape:ejecucion-programas               con lo que haya en .cache/conprel/
 *   npm run scrape:ejecucion-programas -- --refetch  vuelve a bajar los ficheros
 *
 * No va en la nocturna: cada base de datos son unos 50 MB comprimidos y más de
 * 400 abiertos. Se corre a mano cuando el Ministerio publica: el avance en
 * noviembre y la definitiva después.
 *
 * Todo o nada. Cada ejercicio se coteja con la hoja resumen del Ministerio, que
 * es otro fichero, al céntimo; y cada grupo de programa tiene que estar en el
 * mapa de servicios. Si uno falla se dice y no se escribe ninguno.
 *
 * Antes de escribir imprime qué cifras ya publicadas cambian, y si los totales
 * coinciden con los cierres que publica el Ayuntamiento. Si nada cambia no toca el
 * fichero: su fecha es la del último cambio, no la de la última vez que se corrió. La veda electoral
 * no lo para, como a `scrape:budget`: son cifras oficiales que no hablan de
 * nadie, y ninguna afirmación publicada sale de ellas.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  cambios,
  comprobarEjercicio,
  cotejarConAyuntamiento,
  EJERCICIOS,
  leerEjercicio,
  MAGNITUDES,
  NOMBRES_REMANENTE,
  NOTA_REMANENTE,
  type EjecucionProgramasPublicada,
  type EjercicioPublicado,
  type Estado,
} from '../src/scraper/ejecucion-programas'
import { COSTURAS, FUERA, servicioDe, SERVICIOS } from '../src/scraper/servicios-municipales'
import { hoyEnMadrid } from '../src/scraper/rendimiento-plenos'
import { NO_LLM_STATS, startRun } from '../src/scraper/run-manifest'
import {
  CACHE,
  ejerciciosEnAvance,
  filasDelMunicipio,
  PAGINA_CONPREL,
  pedirConprel,
  resumenDelMinisterio,
  traer,
  urlConprel,
} from './lib/conprel-fetch'

const DATOS = join(dirname(fileURLToPath(import.meta.url)), '..', 'public/data')
const OUT = join(DATOS, 'ejecucion-programas.json')
const CIERRES = join(DATOS, 'budget-execution.json')

async function unEjercicio(
  anio: number,
  estado: Estado,
  refetch: boolean,
): Promise<EjercicioPublicado> {
  const zip = CACHE.access(anio, estado)
  await traer(urlConprel(anio, 'access'), zip, { firma: 'zip', fetch, refetch })
  const hoja = await traer(urlConprel(anio, estado), CACHE.hoja(anio, estado), {
    firma: 'hoja',
    fetch,
    refetch,
  })
  const { filas, huella } = await filasDelMunicipio(zip)
  const e = leerEjercicio(anio, estado, filas)
  const avisos = comprobarEjercicio(e, resumenDelMinisterio(hoja, anio, estado))
  if (avisos.length) throw new Error(avisos.join('\n  '))
  for (const p of e.gastos.programas) servicioDe(p.codigo)
  // El día en que se bajó, no el de la pasada: ése es `generatedAt`.
  return { ...e, huella, descargado: hoyEnMadrid(statSync(zip).mtime) }
}

async function main() {
  const args = process.argv.slice(2)
  const raros = args.filter((a) => a !== '--refetch')
  if (raros.length) throw new Error(`no entiendo ${raros.join(' ')}; sólo hay --refetch`)
  const refetch = args.includes('--refetch')

  const antes: EjecucionProgramasPublicada | null = existsSync(OUT)
    ? JSON.parse(readFileSync(OUT, 'utf8'))
    : null

  const rec = startRun('scrape-ejecucion-programas', {
    mode: refetch ? 'refetch' : 'cache',
    getStats: () => NO_LLM_STATS,
  })
  rec.owe(EJERCICIOS.length)
  try {
    // La página se pide siempre: es lo único que dice qué ejercicio es un avance.
    const enAvance = ejerciciosEnAvance(
      (await pedirConprel(PAGINA_CONPREL, fetch)).toString('utf8'),
    )
    for (const a of enAvance)
      if (!(EJERCICIOS as readonly number[]).includes(a))
        console.warn(`[programas] el Ministerio ya da el avance de ${a}: añádelo a EJERCICIOS`)

    const ejercicios: EjercicioPublicado[] = []
    let fallos = 0
    for (const anio of EJERCICIOS) {
      rec.attempt()
      const estado: Estado = enAvance.includes(anio) ? 'avance' : 'definitiva'
      try {
        const e = await unEjercicio(anio, estado, refetch)
        ejercicios.push(e)
        rec.judge()
        console.log(`[programas] ${anio} (${estado}): cuadra · bajado el ${e.descargado}`)
      } catch (e) {
        fallos++
        rec.skip('no-cuadra-o-no-se-lee')
        console.error(`[programas] ${anio}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    if (fallos) throw new Error(`${fallos} ejercicio(s) sin publicar: no se escribe ninguno`)

    const payload: EjecucionProgramasPublicada = {
      generatedAt: new Date().toISOString(),
      fuente: {
        nombre: 'CONPREL · Liquidaciones de los presupuestos de las entidades locales',
        url: PAGINA_CONPREL,
        atribucion: 'Ministerio de Hacienda',
      },
      ineCode: '46214',
      magnitudes: MAGNITUDES,
      nombresRemanente: NOMBRES_REMANENTE,
      notaRemanente: NOTA_REMANENTE,
      ejercicios,
      servicios: {
        nota: 'La agrupación en servicios es de CivicPulse, no del Ministerio ni del Ayuntamiento. «obligatorio» dice que el servicio incluye partes que el artículo 26.1 de la Ley de Bases del Régimen Local obliga a prestar, no que lo sea entero.',
        lista: SERVICIOS,
        fuera: FUERA,
      },
      costuras: COSTURAS,
      stats: {
        ejercicios: ejercicios.length,
        enAvance: ejercicios.filter((e) => e.estado === 'avance').length,
      },
    }

    const { periods } = JSON.parse(readFileSync(CIERRES, 'utf8'))
    for (const c of cotejarConAyuntamiento(ejercicios, periods)) {
      if (c.resultado === 'coincide')
        console.log(`[programas] ${c.anio}: coincide con el cierre del Ayuntamiento`)
      if (c.resultado === 'difiere')
        console.warn(
          `[programas] ${c.anio}: el cierre del Ayuntamiento da OTROS totales: ` +
            `gastos ${c.gastos}, ingresos ${c.ingresos}`,
        )
    }

    const sinFecha = (d: EjecucionProgramasPublicada) => JSON.stringify({ ...d, generatedAt: '' })
    if (antes && sinFecha(antes) === sinFecha(payload)) {
      console.log('[programas] nada cambia: el fichero se queda como está')
      rec.finish()
      return
    }
    if (antes) {
      const dichos = cambios(antes, payload)
      console.log(
        dichos.length
          ? `[programas] cambian ${dichos.length} cifras publicadas:\n  ${dichos.join('\n  ')}`
          : '[programas] ninguna cifra publicada cambia',
      )
    }
    writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n')
    console.log(`[programas] ${ejercicios.length} ejercicios → ${OUT}`)
    rec.finish()
  } catch (e) {
    rec.finish({ exitCode: 1 })
    throw e
  }
}

main().catch((e) => {
  console.error('[programas]', e instanceof Error ? e.message : e)
  process.exit(1)
})

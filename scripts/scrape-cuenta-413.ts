#!/usr/bin/env tsx
/**
 * Build public/data/cuenta-413.json — las obligaciones pendientes de aplicar al
 * presupuesto de Riba-roja al cierre de cada año y trimestre a trimestre, y su
 * puesto entre los municipios valencianos de 15.000 a 40.000 habitantes.
 *
 *   npm run scrape:cuenta-413               con el fichero en .cache/cuenta-413/, si es el vigente
 *   npm run scrape:cuenta-413 -- --refetch  lo vuelve a bajar
 *
 * El nombre del fichero cambia en cada publicación, así que siempre se pregunta
 * a la página cuál es el vigente. De los demás municipios sólo se publica el
 * reparto. A mano, cuando el Ministerio publica: ver docs/DATA_SOURCES.md.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  enlaceCuenta413,
  HOJA_AYUNTAMIENTOS,
  NORMA_CUENTA_413,
  PAGINA_CUENTA_413,
  parseCuenta413,
  percentilDelCierre,
  repartoDelCierre,
} from '../src/scraper/cuenta-413'
import { NO_LLM_STATS, startRun } from '../src/scraper/run-manifest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public/data/cuenta-413.json')
const CACHE = join(ROOT, '.cache/cuenta-413')
const UA = 'CivicPulse/1.0 (monitor cívico Riba-roja; +https://github.com/datarhan/civicpulse)'
const INE = '46214'

async function pedir(url: string): Promise<Buffer> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`[cuenta-413] HTTP ${res.status} en ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

async function main() {
  const rec = startRun('scrape-cuenta-413', { mode: 'serie', getStats: () => NO_LLM_STATS })
  const fichero = enlaceCuenta413((await pedir(PAGINA_CUENTA_413)).toString('utf8'))
  const guardado = join(CACHE, basename(new URL(fichero).pathname))

  let libro: Buffer
  if (existsSync(guardado) && !process.argv.includes('--refetch')) {
    console.log(`[cuenta-413] ${basename(guardado)} desde caché`)
    libro = await readFile(guardado)
  } else {
    libro = await pedir(fichero)
  }
  // Se lee antes de guardarlo: una página de error no llega a la caché.
  const { situacionA, municipios } = parseCuenta413(libro)
  await mkdir(CACHE, { recursive: true })
  await writeFile(guardado, libro)

  const mio = municipios.find((m) => m.ine === INE)
  if (!mio) throw new Error(`[cuenta-413] el fichero no trae al municipio ${INE}`)

  const saldos = mio.saldos.map((s) => {
    rec.attempt()
    if (s.estado === 'declarado') rec.judge()
    else rec.skip(s.estado)
    return s
  })
  const cierres = saldos
    .filter((s) => s.tipo === 'cierre')
    .map(({ id, estado, euros }) => {
      const porHabitante = euros === null ? null : euros / mio.poblacion
      return {
        anio: Number(id),
        estado,
        euros,
        porHabitante,
        percentil: porHabitante === null ? null : percentilDelCierre(municipios, id, porHabitante),
        reparto: repartoDelCierre(municipios, id),
      }
    })
  const trimestres = saldos
    .filter((s) => s.tipo === 'trimestre')
    .map(({ id, estado, euros }) => ({ periodo: id, estado, euros }))
  if (!cierres.length || !trimestres.length)
    throw new Error('[cuenta-413] el fichero no trae cierres o no trae trimestres')

  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: {
      pagina: PAGINA_CUENTA_413,
      fichero,
      hoja: HOJA_AYUNTAMIENTOS,
      norma: NORMA_CUENTA_413,
      situacionA,
    },
    unidad: 'euros',
    municipio: { ine: INE, nombre: mio.nombre, poblacion: mio.poblacion },
    cierres,
    trimestres,
    stats: {
      cierres: cierres.length,
      trimestres: trimestres.length,
      desde: cierres[0].anio,
      hasta: trimestres[trimestres.length - 1].periodo,
      sinImporte: saldos.filter((s) => s.euros === null).length,
    },
  }
  await writeFile(OUT, JSON.stringify(snapshot, null, 2) + '\n')
  rec.finish()
  for (const c of cierres)
    console.log(
      `[cuenta-413] cierre de ${c.anio}: ${c.euros ?? c.estado} € · percentil ${c.percentil} de ${c.reparto?.n}`,
    )
  console.log(`[cuenta-413] situación a ${situacionA} → ${OUT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

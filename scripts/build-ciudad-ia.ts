#!/usr/bin/env tsx
/**
 * Publica la ciudad con IA a partir de las pasadas guardadas.
 *
 *   npm run build:ciudad-ia
 *
 * Escribe `public/data/ciudad-ia.json` (lo que lee la página), la descarga con todas las
 * pasadas en importes y motivos, y la hoja con las frases de la pasada que se enseña. Las
 * frases sólo entran con la firma de esa misma hoja (`npm run ciudad:firma`).
 *
 * La lanza una persona. En veda electoral no escribe nada.
 */
import { existsSync, writeFileSync } from 'node:fs'
import type { OfficialsDoc } from '../src/scraper/corporation-seats'
import type { EjecucionProgramasPublicada } from '../src/scraper/ejecucion-programas'
import { ejerciciosDe } from '../src/scraper/reparto'
import { ponFrases, resume, type Firma, type PasadasPublicas } from '../src/scraper/reparto-publica'
import { join } from 'node:path'
import {
  compara,
  DESCARGA,
  FIRMA,
  guardadas,
  HOJA,
  hojaDeLaCentral,
  hojaEscrita,
  leeJson,
  paresPublicos,
  RESUMEN,
} from './lib/ciudad-ia'
import { RAIZ } from './lib/pasadas'
import { SALIDA_VEDA, vedaActiva } from './lib/veda'

const hasta = vedaActiva()
if (hasta) {
  console.error(`[build:ciudad-ia] veda electoral hasta ${hasta}: no se escribe nada`)
  process.exit(SALIDA_VEDA)
}
const cuentas = leeJson<EjecucionProgramasPublicada>(
  join(RAIZ, 'public/data/ejecucion-programas.json'),
)
const doc = leeJson<OfficialsDoc>(join(RAIZ, 'public/data/officials.json'))
const ejs = ejerciciosDe(cuentas)
// Si las cuentas de hoy no son las que se repartieron, cada pasada dice que no son las suyas.
const g = guardadas(ejs)
if (!g.pasadas.length) throw new Error('[build:ciudad-ia] no hay ninguna tanda entera')
const descarga: PasadasPublicas = {
  version: 1,
  cuentas: ejs,
  gasto: Object.fromEntries(
    cuentas.ejercicios
      .filter((e) => ejs.some((x) => x.anio === e.anio))
      .map((e) => [e.anio, Math.round(e.gastos.total * 100)]),
  ),
  pasadas: g.pasadas,
}
let c = resume(descarga, {
  pares: paresPublicos(),
  fichas: g.fichas,
  generadoEl: new Date().toISOString(),
})
const firma = existsSync(FIRMA) ? leeJson<Firma>(FIRMA) : null
const hojas = hojaDeLaCentral(c, g, doc)
for (const h of hojas) c = ponFrases(c, h, firma)
const mal = compara(JSON.parse(JSON.stringify(c)), descarga, doc)
if (mal.length)
  throw new Error(`[build:ciudad-ia] no se puede rehacer: ${mal.slice(0, 5).join('\n')}`)
writeFileSync(RESUMEN, `${JSON.stringify(c)}\n`)
writeFileSync(DESCARGA, `${JSON.stringify(descarga)}\n`)
writeFileSync(HOJA, hojas.map(hojaEscrita).join('\n'))
for (const m of c.modelos)
  console.log(
    `[build:ciudad-ia] ${m.modelo}: ${m.pasadas} pasadas, se enseña ${m.central}, ` +
      (m.frases
        ? `${m.frases.publicadas} frases firmadas y ${m.frases.retenidas} fuera`
        : `sin frases: ${firma ? 'la firma es de otra hoja' : 'nadie ha firmado la hoja'}`),
  )

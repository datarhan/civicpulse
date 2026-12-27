#!/usr/bin/env tsx
/**
 * Firma las frases de la pasada que se enseña. Lo hace una persona que las ha leído todas.
 *
 *   npm run ciudad:firma -- --firma "Tu nombre" [--fuera 2015:cultura,…] [--comprobadas 2021:salud,…]
 *
 * La firma vale para una hoja: si cambia una letra, deja de valer. No publica: después hay
 * que lanzar `npm run build:ciudad-ia`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { OfficialsDoc } from '../src/scraper/corporation-seats'
import type { Ejercicio } from '../src/scraper/reparto'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import type { CiudadIA, PasadasPublicas } from '../src/scraper/reparto-publica'
import {
  DESCARGA,
  FIRMA,
  firmaDe,
  guardadas,
  HOJA,
  hojaDeLaCentral,
  hojaEscrita,
  leeJson,
  RESUMEN,
} from './lib/ciudad-ia'
import { RAIZ } from './lib/pasadas'
import { SALIDA_VEDA, vedaActiva } from './lib/veda'

rechazarOpcionesDesconocidas('ciudad:firma', { conValor: ['--firma', '--fuera', '--comprobadas'] })
const hasta = vedaActiva()
if (hasta) {
  console.error(`[ciudad:firma] veda electoral hasta ${hasta}: no se firma nada`)
  process.exit(SALIDA_VEDA)
}
const de = (o: string) => {
  const i = process.argv.indexOf(o)
  return i < 0 ? '' : process.argv[i + 1]
}
const ejs: Ejercicio[] = leeJson<PasadasPublicas>(DESCARGA).cuentas
const doc = leeJson<OfficialsDoc>(join(RAIZ, 'public/data/officials.json'))
const hojas = hojaDeLaCentral(leeJson<CiudadIA>(RESUMEN), guardadas(ejs), doc)
if (hojas.length !== 1) throw new Error('[ciudad:firma] sólo sabe firmar la hoja de un modelo')
if (readFileSync(HOJA, 'utf8') !== hojaEscrita(hojas[0])) {
  console.error(
    '[ciudad:firma] la hoja que hay en editorial/ no es la de hoy: npm run build:ciudad-ia',
  )
  process.exit(1)
}
const firma = firmaDe(hojas[0], {
  firma: de('--firma'),
  fuera: de('--fuera'),
  comprobadas: de('--comprobadas'),
  dia: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }),
})
writeFileSync(FIRMA, `${JSON.stringify(firma, null, 2)}\n`)
console.log(`[ciudad:firma] firmada por ${firma.firma}. Falta publicarla: npm run build:ciudad-ia`)

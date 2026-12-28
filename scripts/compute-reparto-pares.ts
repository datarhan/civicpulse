#!/usr/bin/env tsx
/**
 * La mediana del reparto de los municipios parecidos, de 2014 a 2025.
 *
 *   npm run compute:reparto-pares
 *
 * Lee las bases de datos de CONPREL que ya están en .cache/conprel/ (las baja
 * `scrape:ejecucion-programas`) y no pide nada a la red. Escribe en editorial/, que no se
 * publica ni se sube: qué se enseña lo decide el paso de la ciudad con IA.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { EjecucionProgramasPublicada } from '../src/scraper/ejecucion-programas'
import { paresDelEjercicio, POBLACION } from '../src/scraper/reparto-pares'
import { CACHE, filasDeLosPares } from './lib/conprel-fetch'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const SALE = join(RAIZ, 'editorial/ciudad-gemela/reparto-pares.json')
const cuentas = JSON.parse(
  readFileSync(join(RAIZ, 'public/data/ejecucion-programas.json'), 'utf8'),
) as EjecucionProgramasPublicada

const ejercicios = cuentas.ejercicios.map(({ anio, estado, huella: deLasCuentas }) => {
  const zip = CACHE.access(anio, estado)
  if (!existsSync(zip))
    throw new Error(`[pares] falta ${zip}: corre antes npm run scrape:ejecucion-programas`)
  const { filas, huella } = filasDeLosPares(zip)
  if (huella !== deLasCuentas)
    throw new Error(`[pares] ${anio}: la base de datos no es la de las cuentas publicadas`)
  const r = paresDelEjercicio(anio, filas)
  console.log(
    `[pares] ${anio}: ${filas.length} leídos, ${r.pares} cuentan; ` +
      `${r.codigoSinServicio} con un código sin servicio, ${r.sinDatos} sin datos, ${r.repetidos} repetidos`,
  )
  return { ...r, huella }
})
mkdirSync(dirname(SALE), { recursive: true })
writeFileSync(
  SALE,
  JSON.stringify(
    {
      nota: 'Mediana de la cuota de cada servicio. Las quince no suman 100 %: cada una es de un municipio distinto.',
      poblacion: POBLACION,
      ejercicios,
    },
    null,
    2,
  ) + '\n',
)
console.log(`[pares] ${ejercicios.length} ejercicios → ${SALE}`)

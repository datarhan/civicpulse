#!/usr/bin/env tsx
/**
 * Rehace la ciudad con IA publicada y compara cada cifra.
 *
 *   npm run check:ciudad-ia
 *
 * Sólo con los dos ficheros públicos, así que cualquiera puede lanzarla. Dice también lo que
 * NO se puede comparar desde fuera. En el equipo donde corrieron las pasadas, además, exige
 * que la descarga sea exactamente lo que sale de ellas.
 */
import { join } from 'node:path'
import type { OfficialsDoc } from '../src/scraper/corporation-seats'
import type { EjecucionProgramasPublicada } from '../src/scraper/ejecucion-programas'
import { ejerciciosDe } from '../src/scraper/reparto'
import type { CiudadIA, PasadasPublicas } from '../src/scraper/reparto-publica'
import { huellaDeCuentas } from '../src/scraper/reparto-registro'
import {
  compara,
  conFrases,
  distintos,
  hojaDeLaCentral,
  leeFirma,
  DESCARGA,
  guardadas,
  hayGuardadas,
  leeJson,
  paresPublicos,
  RESUMEN,
} from './lib/ciudad-ia'
import { RAIZ } from './lib/pasadas'

const c = leeJson<CiudadIA>(RESUMEN)
const d = leeJson<PasadasPublicas>(DESCARGA)
const doc = leeJson<OfficialsDoc>(join(RAIZ, 'public/data/officials.json'))
const mal = compara(c, d, doc)
const aparte: string[] = []
if (hayGuardadas()) {
  const g = guardadas(d.cuentas)
  if (JSON.stringify(g.pasadas) !== JSON.stringify(d.pasadas))
    mal.push('la descarga no es la que sale de las pasadas guardadas')
  if (JSON.stringify(paresPublicos()) !== JSON.stringify(c.pares))
    mal.push('la cuota de los municipios parecidos no es la calculada')
  if (
    JSON.stringify(g.fichas) !==
    JSON.stringify(
      c.modelos.map(({ modelo, programa, desde, hasta }) => ({ modelo, programa, desde, hasta })),
    )
  )
    mal.push('el modelo, el programa o las fechas no son los guardados')
  // Una frase añadida a mano puede llevar bien su huella: sólo la hoja y la firma la delatan.
  const firmadas = conFrases(c, hojaDeLaCentral(c, g, doc), leeFirma())
  mal.push(...distintos(c, JSON.parse(JSON.stringify(firmadas))).map((x) => `frases: ${x}`))
} else
  aparte.push(
    'la cuota de los municipios parecidos',
    'el programa y las fechas',
    'que el modelo contestara eso',
    'las frases y su firma',
  )

mal.slice(0, 20).forEach((x) => console.error(`✗ ${x}`))
if (mal.length > 20) console.error(`✗ y ${mal.length - 20} más`)
const decisiones = d.pasadas.reduce((s, p) => s + p.ejercicios.length, 0)
console.log(
  `[check:ciudad-ia] ${mal.length ? 'contradice' : decisiones ? 'coincide' : 'no hay nada que comparar'} · ${d.pasadas.length} pasadas y ${decisiones} decisiones rehechas`,
)
if (aparte.length) console.log(`  sin comparar desde aquí: ${aparte.join('; ')}`)
const hoy = ejerciciosDe(
  leeJson<EjecucionProgramasPublicada>(join(RAIZ, 'public/data/ejecucion-programas.json')),
)
if (huellaDeCuentas(hoy) !== c.cuentas)
  console.log('  movido: las cuentas de hoy no son las que se repartieron, y la página lo dice')
process.exit(mal.length || !decisiones ? 1 : 0)

#!/usr/bin/env tsx
/**
 * Rehace las pasadas guardadas de la ciudad gemela y exige los mismos céntimos.
 *
 *   npm run check:ciudad-gemela
 *
 * Cada pasada se repasa con las cuentas que repartió. Si las de hoy son otras dice `movido`,
 * que no es un fallo: el Ministerio corrigió un ejercicio, y una persona decide si se repite.
 * Sin ninguna decisión que repasar sale en rojo: no habría comprobado nada.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ejerciciosDe, type Ejercicio } from '../src/scraper/reparto'
import {
  huellaDeCuentas,
  leeRegistro,
  repasa,
  resumen,
  type Cabecera,
  type Linea,
} from '../src/scraper/reparto-registro'
import { MODELOS } from './lib/gobernantes'
import { CARPETA, cuadraConSuPlan, pasadasDe, RAIZ, type Tanda } from './lib/pasadas'

const hoy = huellaDeCuentas(
  ejerciciosDe(
    JSON.parse(readFileSync(join(RAIZ, 'public/data/ejecucion-programas.json'), 'utf8')),
  ),
)
const ficheros = existsSync(CARPETA) ? readdirSync(CARPETA).filter((f) => f.endsWith('.jsonl')) : []
const tandas = new Map<string, Linea[][]>()
let decisiones = 0
let mal = 0
for (const f of ficheros.sort()) {
  const falla = (que: string) => {
    mal++
    console.error(`✗ ${f}: ${que}`)
  }
  try {
    const { lineas, rota } = leeRegistro(readFileSync(join(CARPETA, f), 'utf8'))
    const c = lineas[0]
    if (c?.tipo !== 'cabecera') {
      falla('no empieza por una cabecera')
      continue
    }
    const guardadas = join(CARPETA, `cuentas-${c.cuentas.slice(0, 12)}.json`)
    const ejs = JSON.parse(readFileSync(guardadas, 'utf8')) as Ejercicio[]
    const r = repasa(lineas, ejs)
    decisiones += r.decisiones
    const problemas = [...r.problemas]
    const aparte = cuadraConSuPlan(c)
    if (aparte) problemas.push(aparte)
    if (`${c.id}.jsonl` !== f) problemas.push(`el fichero no se llama como su pasada, ${c.id}`)
    if (c.ficha.modelo !== MODELOS[c.gobernante]) problemas.push(`modelo ${c.ficha.modelo}`)
    problemas.forEach(falla)
    if (!problemas.length)
      console.log(
        `✓ ${f}: ${r.decisiones} decisiones, ${r.sinPropuesta} sin propuesta válida` +
          `${r.completa ? '' : ' · A MEDIAS'}${rota ? ' · última línea cortada' : ''}` +
          `${c.cuentas === hoy ? '' : ' · movido: las cuentas de hoy son otras'}`,
      )
    const k = `${c.gobernante} · ${c.tanda}`
    tandas.set(k, [...(tandas.get(k) ?? []), lineas])
  } catch (e) {
    falla((e as Error).message)
  }
}
for (const [k, v] of tandas) {
  const r = resumen(v)
  const c = v[0][0] as Cabecera
  const plan = pasadasDe(c.gobernante, c.tanda as Tanda).length
  console.log(
    `\n${k}: ${v.length} de ${plan} pasadas${v.length < plan ? ' · FALTAN' : ''} · ${r.decisiones} decisiones · ${r.aLaPrimera} valen a la primera · ` +
      `${r.sinPropuesta} sin propuesta válida · ${(r.msPorDecision / 1000).toFixed(0)} s por decisión\n` +
      `  límites tocados ${JSON.stringify(r.topes)}\n  motivos ${JSON.stringify(r.motivos)}\n` +
      `  ${r.frases} frases, con reparos ${JSON.stringify(r.reparos)}`,
  )
}
console.log(
  `\n[check:ciudad-gemela] ${decisiones} decisiones repasadas en ${ficheros.length} pasadas`,
)
if (!decisiones) console.error('✗ no había ninguna decisión que repasar')
process.exit(mal || !decisiones ? 1 : 0)

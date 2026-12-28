#!/usr/bin/env tsx
/**
 * Levanta los monumentos en Blender y los escribe en public/data/ciudad/hitos.bin.
 *
 *   npm run build:ciudad-hitos
 *   npm run build:ciudad-hitos -- --blend editorial/ciudad-gemela/hitos/hitos.blend
 *   npm run build:ciudad-hitos -- --mira <carpeta>     una imagen de cada uno
 *
 * Hace falta Blender 5.2 (`BLENDER=/ruta/al/ejecutable` si no está en su sitio). Se abre
 * sin ventana y sin la configuración de nadie. La forma de cada monumento está en
 * `scripts/blender/hitos.py`.
 *
 * No toca `generatedAt`: es la fecha de los otros ficheros de la ciudad.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type Hitos, codificaHitos, triangulos } from '../src/ciudad/hitos'
import { fichaDeHitos } from './lib/ciudad/hitos'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = join(RAIZ, 'public/data/ciudad')
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender'
const TOPE = { bytes: 60_000, triangulos: 40_000, uno: 9_000 }

const carpeta = mkdtempSync(join(tmpdir(), 'hitos-'))
try {
  const malla = join(carpeta, 'malla.json')
  const sale = execFileSync(
    BLENDER,
    ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'scripts/blender/hitos.py'].concat(
      ['--', '--sale', malla],
      process.argv.slice(2),
    ),
    {
      cwd: RAIZ,
      encoding: 'utf8',
      timeout: 300_000,
    },
  )
  console.log(
    sale
      .split('\n')
      .filter((l) => l.startsWith('[hitos]'))
      .join('\n'),
  )

  const h = JSON.parse(readFileSync(malla, 'utf8')) as Hitos
  const b = codificaHitos(h)
  const cada = h.hitos.map((x, i) => [x.nombre, triangulos(h, i)] as const)
  for (const [n, t] of cada) console.log(`[hitos] ${n}: ${t} triángulos`)
  const total = triangulos(h)
  console.log(`[hitos] ${b.length} bytes · ${total} triángulos · ${h.piezas.length} formas`)
  if (b.length > TOPE.bytes) throw new Error(`pesa ${b.length} bytes, más de ${TOPE.bytes}`)
  if (total > TOPE.triangulos || cada.some(([, t]) => t > TOPE.uno))
    throw new Error(`demasiados triángulos: ${TOPE.triangulos} en total y ${TOPE.uno} en uno`)

  const ruta = join(SALIDA, 'ciudad.json')
  const m = JSON.parse(readFileSync(ruta, 'utf8'))
  m.ficheros.hitos = fichaDeHitos(b)
  writeFileSync(join(SALIDA, 'hitos.bin'), b)
  writeFileSync(ruta, JSON.stringify(m, null, 2) + '\n')
} finally {
  rmSync(carpeta, { recursive: true })
}

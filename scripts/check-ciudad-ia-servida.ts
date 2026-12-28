#!/usr/bin/env tsx
/**
 * En veda electoral, ¿sigue sirviendo el sitio la ciudad con IA?
 *
 *   npm run check:ciudad-ia-servida
 *
 * La compilación la deja fuera, pero eso sólo llega al público si se despliega: con
 * «[no-deploy]» en el mensaje o con una compilación en rojo, el sitio de antes seguiría
 * enseñándola. Por eso se pregunta al sitio, después de cada despliegue y en el parte
 * diario. Si no se puede preguntar sale en rojo: no se ha comprobado.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { estadoDeVeda, FICHEROS_IA } from '../src/lib/ciudad-ia-visible.js'

const SITIO = 'https://www.civicpulse.es'

export async function mira(
  pide: (url: string) => Promise<Response>,
  promesas: unknown,
  ahora = new Date(),
): Promise<{ mal: boolean; texto: string }> {
  const veda = estadoDeVeda(promesas, ahora)
  if (veda === 'no') return { mal: false, texto: '✓ no hay veda electoral: nada que comprobar' }
  const lineas = await Promise.all(
    FICHEROS_IA.map(async (f) => {
      try {
        const r = await pide(`${SITIO}/data/${f}`)
        if (r.status === 404) return { mal: false, texto: `✓ ${f} no se sirve` }
        if (!r.ok) throw new Error(`contesta ${r.status}`)
        // El sitio contesta su propio HTML a una ruta que no existe.
        const html = /^\s*</.test(await r.text())
        return { mal: !html, texto: html ? `✓ ${f} no se sirve` : `✗ ${f} SE SIGUE SIRVIENDO` }
      } catch (e) {
        return { mal: true, texto: `✗ ${f}: no se ha podido comprobar (${(e as Error).message})` }
      }
    }),
  )
  const cabeza =
    veda === 'si' ? 'veda electoral' : 'no se sabe si hay veda, y cuenta como si la hubiera'
  return {
    mal: lineas.some((l) => l.mal),
    texto: [cabeza, ...lineas.map((l) => l.texto)].join('\n'),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let promesas: unknown
  try {
    promesas = JSON.parse(readFileSync('public/data/promises.json', 'utf8'))
  } catch {
    /* `estadoDeVeda` dice que no se sabe */
  }
  const r = await mira(
    (url) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) }),
    promesas,
  )
  console.log(`[check:ciudad-ia-servida] ${r.texto}`)
  process.exit(r.mal ? 1 : 0)
}

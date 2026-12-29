#!/usr/bin/env tsx
/**
 * ¿Siguen diciendo los documentos lo que se copió de ellos?
 *
 *   npm run check:ciudad-horarios
 *
 * Abre cada fuente de `ciudad-dia/horarios.json` y busca la frase copiada, una sola vez, o
 * compara la huella del fichero. Cuatro desenlaces que no se mezclan:
 *
 *   coincide       la frase, o el fichero, están igual
 *   cambiado       ya no están, o la frase sale dos veces y no se sabe cuál es       → 1
 *   caducado       una fila ha pasado de su último día                                → 1
 *   sin comprobar  la web no contestó o no deja leer: ni bien ni mal, y se dice       → 0
 *
 * Corre en el ordenador del curador, con `monitor:health`: la web municipal rechaza a GitHub.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { caducada, lee, type Fuente } from '../src/ciudad/horarios'
import { enMadrid } from '../src/lib/horario-metro'

export type Resultado = 'coincide' | 'cambiado' | 'sin comprobar'
export type Lectura = { estado: number; cuerpo: Buffer } | null

const ENTIDADES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  lt: '<',
  gt: '>',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
}
/** Lo que se lee en la página: sin guiones, sin etiquetas y con los espacios de uno en uno. */
export const textoDe = (html: string) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&([a-z]+);/gi, (todo, n) => ENTIDADES[n.toLowerCase()] ?? todo)
    .replace(/[\s\u200b\u200e\ufeff]+/g, ' ')
    .replace(/ ([.,:;])/g, '$1')
    .trim()

export function juzga({ prueba }: Pick<Fuente, 'prueba'>, l: Lectura): Resultado {
  if (l?.estado === 404 || l?.estado === 410) return 'cambiado'
  if (!l || l.estado !== 200) return 'sin comprobar'
  if ('sha256' in prueba)
    return createHash('sha256').update(l.cuerpo).digest('hex') === prueba.sha256
      ? 'coincide'
      : 'cambiado'
  const t = textoDe(l.cuerpo.toString('utf8'))
  return prueba.literal.every((x) => t.split(x).length === 2) ? 'coincide' : 'cambiado'
}

export const desenlace = (r: readonly Resultado[], caducadas: string[]) =>
  r.includes('cambiado') || caducadas.length ? 1 : 0

export function resumen(r: readonly Resultado[], caducadas: string[]): string {
  const n = (x: Resultado) => r.filter((y) => y === x).length
  if (n('coincide') === r.length && !caducadas.length)
    return `✓ ${r.length} fuentes abiertas, todas coinciden`
  const L = [`${n('coincide')} de ${r.length} fuentes coinciden`]
  if (n('cambiado')) L.push(`${n('cambiado')} cambiadas`)
  if (caducadas.length) L.push(`caducado: ${caducadas.join(', ')}`)
  if (n('sin comprobar')) L.push(`NO COMPROBADO: ${n('sin comprobar')} no se han podido abrir`)
  return L.join(' · ')
}

async function abre(url: string): Promise<Lectura> {
  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent':
          'CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)',
      },
      signal: AbortSignal.timeout(20_000),
    })
    return { estado: r.status, cuerpo: Buffer.from(await r.arrayBuffer()) }
  } catch {
    return null
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const h = lee(
    JSON.parse(readFileSync(join(process.cwd(), 'public/data/ciudad-dia/horarios.json'), 'utf8')),
  )
  const hoy = enMadrid(Date.now()).fecha
  const caducadas = [
    ...new Set([
      ...h.autobuses.filter((b) => caducada(b, hoy)).map((b) => b.linea),
      ...h.zonas.filter((z) => caducada(z, hoy)).map((z) => z.tarea),
      ...h.centros.filter((c) => caducada(c, hoy)).map((c) => c.nombre),
    ]),
  ]
  const R: Resultado[] = []
  for (const f of h.fuentes) {
    const r = juzga(f, await abre(f.url))
    R.push(r)
    if (r !== 'coincide') console.log(`  ${r}: ${f.nombre} — ${f.url}`)
    await new Promise((ya) => setTimeout(ya, 500))
  }
  console.log(resumen(R, caducadas))
  process.exitCode = desenlace(R, caducadas)
}

// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

/**
 * Lo que pesa /laboratorio/ciudad, sobre el `dist/` recién compilado. Se lee de los
 * propios trozos y no de un manifiesto de Vite: ése se publicaría con el sitio.
 */
const A = 'dist/assets'
const TOPE = 260 * 1024
const js = existsSync(A) ? readdirSync(A).filter((f) => f.endsWith('.js')) : []
const lee = (f: string) => readFileSync(join(A, f), 'utf8')

/** Lo que carga un trozo; con `tambien`, además lo que pide más tarde con import(). */
function alcanza(desde: string[], tambien: boolean, sin = new Set<string>()) {
  const visto = new Set<string>()
  const cola = [...desde]
  const fijo = /(?:from|import)\s*["']\.\/([\w.-]+\.js)["']/g
  const luego = /import\(\s*["'`]\.\/([\w.-]+\.js)["'`]\s*\)/g
  while (cola.length) {
    const f = cola.pop()!
    if (visto.has(f) || sin.has(f)) continue
    visto.add(f)
    const s = lee(f)
    for (const r of tambien ? [fijo, luego] : [fijo]) for (const m of s.matchAll(r)) cola.push(m[1])
  }
  return visto
}

describe.skipIf(!js.length)('el peso de la ciudad, en dist/', () => {
  // `skipIf` se salta las pruebas, no este cuerpo: sin `dist/` (el trabajo de unidad de la CI)
  // nada de aquí puede leerlo.
  const html = js.length ? readFileSync('dist/index.html', 'utf8') : ''
  const entrada = [...html.matchAll(/assets\/([\w.-]+\.js)/g)]
  const deTodas = alcanza([...entrada.map((m) => m[1])], false)
  const pagina = js.filter((f) => /^Ciudad-/.test(f))
  const suyos = [...alcanza(pagina, true, deTodas)]

  it('la escena y three caben en 260 KB comprimidos', () => {
    expect(pagina).toHaveLength(1)
    expect(suyos.some((f) => lee(f).includes('WebGLRenderer'))).toBe(true)
    const bytes = suyos.reduce((s, f) => s + gzipSync(readFileSync(join(A, f))).length, 0)
    expect(bytes).toBeGreaterThan(100 * 1024)
    expect(bytes, `${Math.round(bytes / 1024)} KB: ${suyos.join(', ')}`).toBeLessThanOrEqual(TOPE)
  })

  it('three no está en ningún trozo de otra página', () => {
    const fuera = js.filter((f) => !suyos.includes(f) && lee(f).includes('WebGLRenderer'))
    expect(fuera).toEqual([])
    // Tampoco lo carga nadie más, aunque el trozo se comparta.
    const conThree = suyos.filter((f) => lee(f).includes('WebGLRenderer'))
    const otras = js.filter((f) => !suyos.includes(f) && conThree.some((c) => lee(f).includes(c)))
    expect(otras.filter((f) => ![...deTodas].includes(f))).toEqual([])
  })

  it('el medidor del teléfono no se publica', () => {
    // Las palabras que se buscan tienen que seguir en el medidor.
    const fuente = readFileSync('src/ciudad/escena/medidor.js', 'utf8')
    expect(fuente).toContain('puerta-en-marcha')
    expect(fuente).toContain('cp-medidor')
    const con = js.filter((f) => /puerta-en-marcha|cp-medidor/.test(lee(f)))
    expect(con).toEqual([])
  })
})

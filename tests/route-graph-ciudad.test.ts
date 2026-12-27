/**
 * Los ficheros de la ciudad gemela viven en una carpeta y casi todos son
 * binarios: el grafo sólo casaba `/data/<nombre>.json`, así que un cambio en
 * ellos no habría pedido leer ninguna página.
 */
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { construirGrafoRutas } from '../scripts/lib/route-graph'
import { rutasDeFichero } from '../scripts/routes-for-changes'

const grafo = construirGrafoRutas(join(__dirname, '../src'))

it.each(['edificios.bin', 'lugares.json', 'ciudad.json'])(
  'un cambio en ciudad/%s lleva a las páginas que lo usan',
  (f) => {
    const rutas = rutasDeFichero(`public/data/ciudad/${f}`, grafo)
    expect(rutas).toContain('/datos')
    expect(rutas).toContain('/laboratorio/ciudad')
    expect(rutas.length).toBeLessThan(6)
  },
)

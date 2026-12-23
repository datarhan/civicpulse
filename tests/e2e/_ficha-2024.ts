import { readFileSync } from 'node:fs'
import { construirIndicadores } from '../../src/scraper/indicadores'

/**
 * Las pruebas de una concesión CON cociente necesitan una entrega que lo traiga:
 * la de 2025 vuelve a declarar 0 € en el agua y en el alcantarillado.
 */
/** Una ficha construida con las filas del ministerio cortadas en la entrega de 2024. */
export function fichaDe2024(id: string) {
  const ce = JSON.parse(readFileSync('public/data/coste-efectivo.json', 'utf8'))
  const corta = <T extends { filas: { anio: number }[] }>(x: T): T => ({
    ...x,
    filas: x.filas.filter((f) => f.anio <= 2024),
  })
  const origenes = Object.fromEntries(
    [...new Set<number>(ce.municipio.filas.map((f: { anio: number }) => f.anio))].map((a) => [
      a,
      { documento: 'informe-ccaa' as const, url: 'https://www.hacienda.gob.es/', ccaa: 17 },
    ]),
  )
  const { indicadores } = construirIndicadores({
    municipio: corta(ce.municipio),
    pares: corta(ce.pares),
    origenes,
  })
  return indicadores.find((i) => i.id === id)!
}

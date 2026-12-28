/**
 * Lo que el manifiesto dice de los monumentos. Aparte, para que `build:ciudad` lo conserve
 * cuando rehace los demás ficheros: los monumentos sólo los rehace `build:ciudad-hitos`.
 */
import { createHash } from 'node:crypto'
import { descodificaHitos } from '../../../src/ciudad/hitos'

/**
 * Las fotografías de Wikimedia Commons que se miraron para estimar alturas y detalles.
 * Autor, licencia y año, leídos de la ficha de cada una el 27-12-2026. No se reproduce
 * ninguna. `desde` y `hasta` son los años en que se tomaron.
 */
export const FOTOGRAFIAS = [
  { autor: 'B25es', licencia: 'CC BY-SA 3.0', desde: 2013, hasta: 2013 },
  { autor: '19Tarrestnom65', licencia: 'CC BY-SA 4.0', desde: 2015, hasta: 2015 },
  { autor: 'Enrique Íñiguez Rodríguez (Qoan)', licencia: 'CC BY-SA 3.0', desde: 2009, hasta: 2017 },
  { autor: 'Coentor', licencia: 'CC BY-SA 3.0', desde: 2016, hasta: 2016 },
  { autor: 'Yaumara María', licencia: 'CC BY-SA 4.0', desde: 2024, hasta: 2024 },
  { autor: 'Andrés Ignacio Martínez Soto', licencia: 'CC BY-SA 2.5', desde: 2004, hasta: 2004 },
  { autor: 'Izan De Assís', licencia: 'CC BY-SA 4.0', desde: 2026, hasta: 2026 },
  { autor: 'Alberto Gallego', licencia: 'CC0', desde: 2016, hasta: 2016 },
]

export function fichaDeHitos(b: Uint8Array) {
  const { hitos } = descodificaHitos(new Uint8Array(b).buffer)
  return {
    bytes: b.length,
    sha256: createHash('sha256').update(b).digest('hex'),
    registros: hitos.length,
    fuente: 'Modelos hechos por CivicPulse en Blender',
    url: 'https://github.com/datarhan/civicpulse/blob/main/scripts/blender/hitos.py',
    atribucion:
      'Planta: elaboración propia a partir de datos de la D.G. del Catastro y obra derivada de PNOA 2024 CC-BY 4.0 scne.es',
    licencia: 'propia',
    consultado: '2026-12-27',
    fotografias: FOTOGRAFIAS,
  }
}

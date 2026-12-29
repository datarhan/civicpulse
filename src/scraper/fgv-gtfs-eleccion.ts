/**
 * De qué feed sale el horario del metro, y cuándo es mejor no tocar el publicado.
 *
 * Hay dos direcciones: la de FGV y la copia de MobilityDatabase. Hasta diciembre de 2026
 * leíamos sólo la copia, que llevaba un año congelada en un feed que acababa el 31-12-2025, y
 * cada noche se republicaba ese horario caducado con la fecha de hoy en `generatedAt`.
 *
 * Puro: ni red ni reloj.
 */

export interface Candidato {
  origen: 'fgv' | 'espejo'
  url: string
  feed: { desde: string; hasta: string } | null
  error?: string
}

export interface Eleccion {
  /** El índice del candidato que se publica, o `null`: se queda lo publicado. */
  usa: number | null
  motivo: string
  /** 1 sólo si no queda ningún horario en vigor en ninguna parte. */
  salida: 0 | 1
}

const esFecha = (f: string | undefined): f is string => /^\d{4}-\d{2}-\d{2}$/.test(f ?? '')

function estado(c: Candidato, hoy: string): string | null {
  if (!c.feed) return `no se pudo leer (${c.error ?? 'sin detalle'})`
  if (c.feed.desde > hoy) return `no empieza hasta el ${c.feed.desde}`
  if (c.feed.hasta < hoy) return `caducó el ${c.feed.hasta}`
  return null
}

export function elige(
  candidatos: Candidato[],
  publicado: { hasta: string } | null,
  hoy: string,
): Eleccion {
  const vigente = esFecha(publicado?.hasta) && publicado.hasta >= hoy ? publicado.hasta : null
  const pegas: string[] = []
  for (const [i, c] of candidatos.entries()) {
    const pega = estado(c, hoy)
    if (pega) pegas.push(`${c.origen}: ${pega}`)
    // El de FGV manda aunque acabe antes que lo publicado: puede ser una corrección. La copia,
    // que puede ir por detrás, sólo si alarga lo que ya hay.
    else if (c.origen === 'espejo' && vigente && c.feed!.hasta <= vigente)
      pegas.push(`${c.origen}: acaba el ${c.feed!.hasta}, no después que lo publicado`)
    else
      return {
        usa: i,
        motivo: [...pegas, `${c.origen}: en vigor hasta el ${c.feed!.hasta}`].join(' · '),
        salida: 0,
      }
  }
  return {
    usa: null,
    motivo: [
      ...pegas,
      vigente
        ? `se queda el publicado, en vigor hasta el ${vigente}`
        : 'y el publicado tampoco está en vigor',
    ].join(' · '),
    salida: vigente ? 0 : 1,
  }
}

/**
 * De qué feed sale el horario del metro, y cuándo es mejor no tocar el publicado.
 *
 * Hay dos direcciones: la de FGV y la copia de MobilityDatabase (mdb-1054). Hasta diciembre de
 * 2026 leíamos sólo una dirección antigua de esa copia, que dejó de actualizarse en noviembre
 * de 2025: cada noche se republicaba un horario que acababa el 31-12-2025, con la fecha de hoy
 * en `generatedAt`.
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
  /**
   * 0 si la pasada leyó un feed que no ha caducado y hay un horario en vigor publicado. 1 si no:
   * quedarse con lo publicado porque no se pudo leer nada no es haber hecho el trabajo.
   */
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
    salida: vigente && candidatos.some((c) => c.feed && c.feed.hasta >= hoy) ? 0 : 1,
  }
}

/**
 * Qué ministerio replica. «Réplica · Ministerio» no decía cuál, y las cifras de
 * /eficiencia y /gestion salen de cuatro.
 *
 * Lista cerrada: los ministerios cuyos datos citan los resultados y las fichas,
 * con el nombre que esas páginas ya escriben. El nombre es dato y va igual en
 * los dos idiomas. Añadir uno pide también su línea en los desplegables de
 * `.github/ISSUE_TEMPLATE/` (`tests/plantillas-replica-opciones.test.js` los
 * compara con esta lista).
 *
 * Falta a propósito el que publica la encuesta de infraestructuras (EIEL): el
 * código sólo lo llama «el ministerio», y aquí no se adivina un nombre oficial.
 *
 * Vive aparte de `eficiencia-finding.ts`, que lo reexporta junto a
 * `RESPONDENTES`, porque aquél usa node:crypto y esto lo pinta el navegador.
 */
export const MINISTERIOS = {
  /** Coste efectivo (CESEL), CONPREL y periodo medio de pago. */
  hacienda: 'Ministerio de Hacienda',
  /** Portal Estadístico de Criminalidad. */
  interior: 'Ministerio del Interior',
  /** SINAC y el informe anual del agua de consumo. */
  sanidad: 'Ministerio de Sanidad',
  /** Estadística de Bibliotecas Públicas. */
  cultura: 'Ministerio de Cultura',
} as const
export type Ministerio = keyof typeof MINISTERIOS

export const CLAVES_MINISTERIO = Object.keys(MINISTERIOS) as Ministerio[]

export const esMinisterio = (v: unknown): v is Ministerio =>
  typeof v === 'string' && Object.hasOwn(MINISTERIOS, v)

/**
 * Por qué no casan quien responde y el ministerio que se dice, o `null` si
 * casan: obligatorio en la réplica de un ministerio y rechazado en cualquier
 * otra. Una sola regla para los dos validadores y las dos órdenes.
 */
export function falloDeMinisterio(from: unknown, ministerio: unknown): string | null {
  if (from === 'ministerio') {
    return esMinisterio(ministerio)
      ? null
      : `la réplica de un ministerio dice cuál (${CLAVES_MINISTERIO.join(', ')})` +
          (ministerio === undefined ? ' y ésta no lo dice' : `, y «${ministerio}» no está`)
  }
  return ministerio === undefined
    ? null
    : `sólo la réplica de un ministerio lo lleva, y ésta es de «${from}»`
}

/** ¿Es una réplica de un ministerio que no dice cuál? La orden puede sustituirla. */
export function leFaltaElMinisterio(r: unknown): boolean {
  const o = r as { from?: unknown; ministerio?: unknown } | null | undefined
  return o?.from === 'ministerio' && !esMinisterio(o.ministerio)
}

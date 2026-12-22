/**
 * Las tarjetas de coste cuya ficha lista los sitios que la EIEL declara en mal
 * estado, y la tabla de `eiel.json` de la que sale cada lista.
 *
 * Va aparte y sin imports para que el navegador pueda leerlo: `eiel.ts` arrastra
 * `node:crypto`.
 */
export const TABLA_EIEL_DE_SERVICIO = {
  'a171-170p-coste-unitario': 'zonasVerdes',
  'a342-340p-coste-unitario': 'deportivas',
} as const

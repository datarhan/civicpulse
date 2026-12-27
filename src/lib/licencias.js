// @ts-check

/** @typedef {{ clave?: string, nombre?: string, url: string | null }} Licencia */

/**
 * Las licencias que nombra el sitio. Aparte del catálogo de /datos, que cita todos los
 * ficheros: importarlo daría a una página las rutas de todos ellos.
 * @type {Record<string, Licencia>}
 */
export const LICENCIAS = {
  propia: {
    clave: 'datos.licencia.propia',
    url: 'https://creativecommons.org/licenses/by/4.0/deed.es',
  },
  'cc-by-4.0': { nombre: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/deed.es' },
  odbl: { nombre: 'ODbL 1.0', url: 'https://opendatacommons.org/licenses/odbl/1-0/' },
  cc0: { nombre: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.es' },
  'ley-37-2007': {
    clave: 'datos.licencia.ley37',
    url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555',
  },
  'ue-2011-833': {
    clave: 'datos.licencia.ue',
    url: 'https://eur-lex.europa.eu/eli/dec/2011/833/oj',
  },
  prensa: { clave: 'datos.licencia.prensa', url: null },
}

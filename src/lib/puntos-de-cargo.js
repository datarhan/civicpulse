import { canonicalizeDepartments } from '../scraper/departments'

/**
 * Los puntos del orden del día que se enseñan junto al nombre de un cargo.
 *
 * El orden del día no dice siempre qué concejalía propone un punto: el área
 * (`departmentSlug`) sale del departamento que nombra o, si no nombra ninguno,
 * de las palabras del título. Eso vale para ordenar puntos por tema y no para
 * decir quién los llevó. Hasta diciembre de 2026 la ficha lo decía: bajo
 * «Asuntos llevados al pleno por sus concejalías», la de un concejal del PSOE
 * listaba una moción del Grupo Municipal Popular sobre la tasa de residuos.
 *
 * Fuera quedan tres cosas, y la nota de la ficha las nombra:
 *
 *  · las mociones, que las presenta un grupo y no una concejalía;
 *  · las sesiones anteriores a esta corporación: se cruzaban con las áreas de hoy;
 *  · la recogida de residuos que llega a «medio ambiente» sólo por la palabra.
 *    Ninguna delegación la nombra, y `competencias.json` la asigna, con su
 *    razón firmada, a otra concejalía que la de Emergencia climática. No se
 *    mueve a nadie: deducir aquí otro dueño sería nombrar sin firma.
 *
 * Lo que NO arregla: varias áreas caen en el mismo `departmentSlug`, y un punto
 * con la cabecera de un departamento sale también en la ficha de otro cargo que
 * comparte ese tema (FOMENTO ECONÓMICO, en la de Fondos Europeos). La nota lo dice.
 *
 * La portada cuenta los del alcalde con esta misma función, para que su cifra y
 * la de la ficha no se separen.
 */

/** Constitución de la corporación; una prueba la ata a `competencias.json`. */
export const MANDATO_DESDE = '2023-06-17'

// Sin mirar hacia atrás (`(?<!…)`): Safari anterior a 16.4 no lo admite, y ahí
// el fallo es de sintaxis y tumba la página. El borde evita «promoció»; el
// singular, la cabecera «Mocions» que a veces se cuela al final de otro punto.
const MOCION = /(?:^|[^\p{L}])moci[oóò]n?(?!\p{L})/iu
const RESIDUOS = /residu|basura|brossa|\brsu\b/i

/** ¿Es una moción de un grupo municipal? */
export function esMocion(title) {
  return MOCION.test(String(title ?? '').normalize('NFC'))
}

/**
 * @param {object|null} agendas  la instantánea de plenos-agendas.json
 * @param {string[]} portfolios  las áreas delegadas, tal como las publica la sede
 * @returns {object[]} los puntos, del más reciente al más antiguo
 */
export function puntosDeCargo(agendas, portfolios) {
  const areas = portfolios ?? []
  const slugs = new Set(areas.flatMap((a) => canonicalizeDepartments(a)))
  if (slugs.size === 0) return []
  const llevaResiduos = areas.some((a) => RESIDUOS.test(a))
  const out = []
  for (const p of agendas?.plenos ?? []) {
    if (!p.date || p.date < MANDATO_DESDE) continue
    for (const it of p.agenda ?? []) {
      if (!it.departmentSlug || !slugs.has(it.departmentSlug)) continue
      if (esMocion(it.title)) continue
      if (it.departmentSlug === 'medio-ambiente' && RESIDUOS.test(it.title) && !llevaResiduos)
        continue
      out.push({ plenoId: p.id, plenoDate: p.date, plenoTitle: p.title, ...it })
    }
  }
  return out.sort((a, b) => b.plenoDate.localeCompare(a.plenoDate))
}

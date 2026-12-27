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
 * Y un cuarto filtro. Varias áreas caen en el mismo `departmentSlug` —Fondos
 * Europeos y Fomento económico, en `empleo-economia`—, así que ocho de los trece
 * puntos de una ficha llevaban la cabecera del departamento de otro cargo. Si el
 * título nombra un departamento que este cargo no lleva, el punto no sale. Si no
 * nombra ninguno, sale en todas las que comparten el tema, y la nota lo dice.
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

/**
 * Los departamentos que encabezan los títulos, y por qué área delegada se lleva
 * cada uno. Todo en minúsculas y sin tildes. En seis filas la delegación no usa el
 * nombre del departamento y la equivalencia es una lectura nuestra: servicios
 * sociales, finanzas, contratación, policía local, medio ambiente y secretaría.
 * La tabla sólo quita puntos de una ficha; nunca lleva uno a otra.
 */
export const DEPARTAMENTOS = [
  { id: 'fomento', titulo: /foment(?:o)? economic(?:o)?/, areas: /fomento economico/ },
  {
    id: 'participacion',
    titulo: /participacio(?:n)? ciu[dt]adana|transparencia/,
    areas: /participacion|transparencia/,
  },
  { id: 'integridad', titulo: /integri[dt]a[dt]/, areas: /integridad/ },
  {
    id: 'servicios-sociales',
    titulo: /(?:servici(?:o)?s|serveis) social(?:e)?s|inclusio(?:n)? social/,
    areas: /accion social/,
  },
  {
    id: 'finanzas',
    titulo: /intervencio(?:n)?|t(?:e|re)soreria|gestio(?:n)? tributaria|hacienda|hisenda/,
    areas: /finanzas publicas/,
  },
  { id: 'contratacion', titulo: /contra(?:c)?tacio(?:n)?/, areas: /compra publica|contratacion/ },
  { id: 'recursos-humanos', titulo: /recursos human(?:o)?s|rrhh/, areas: /recursos humanos/ },
  { id: 'comercio', titulo: /comerc(?:io)?/, areas: /comercio/ },
  { id: 'igualdad', titulo: /igual[dt]a[dt]/, areas: /igualdad/ },
  { id: 'seguridad', titulo: /policia local/, areas: /seguridad/ },
  { id: 'bienestar-animal', titulo: /b(?:i)?enestar animal/, areas: /bienestar animal/ },
  { id: 'educacion', titulo: /educacio(?:n)?/, areas: /educacion/ },
  { id: 'cultura', titulo: /\bcultura/, areas: /\bcultura/ },
  { id: 'innovacion', titulo: /innovacio(?:n)?/, areas: /innovacion/ },
  { id: 'juventud', titulo: /joventut|juventud/, areas: /juventud/ },
  { id: 'urbanismo', titulo: /urbanism(?:e|o)/, areas: /urbanismo/ },
  { id: 'actividades', titulo: /activitats|actividades/, areas: /actividades/ },
  {
    id: 'medio-ambiente',
    titulo: /medi(?:o)? ambient(?:e)?/,
    areas: /emergencia climatica|medio ambiente/,
  },
  {
    id: 'secretaria',
    titulo: /secretaria/,
    areas: /administracion|secretaria/,
  },
  {
    id: 'servicios-juridicos',
    titulo: /serv(?:ei|eis|ici|icio|icis|icios) juridic(?:o)?(?:s)?/,
    areas: /servicios juridicos/,
  },
]

const llano = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/rr\.\s?hh\.?/g, 'rrhh')

// Una comisión de infancia que encabeza Servicios Sociales es también de quien
// lleva Infancia y Adolescencia: el título nombra su área entera.
const INFANCIA = /infancia [iy] adolescencia/

// «Assumptes d'urgència. 8.1.», «ASUNTO DE URGENCIA», «Urgencia 8.1.»
const PREAMBULO =
  /^\s*(?:(?:assumptes?|asuntos?|despatx|despacho)\s+)?(?:d(?:e\s+|['’]\s*))?(?:urgencia|urgentes|urgents)[\s.:\d]*/

/** Los departamentos de un trozo de cabecera, o ninguno si dice algo más. */
function soloDepartamentos(trozo) {
  let resto = trozo
  const ids = []
  for (const d of DEPARTAMENTOS) {
    const sin = resto.replace(new RegExp(d.titulo, 'g'), ' ')
    if (sin !== resto) ids.push(d.id)
    resto = sin
  }
  return /^(?:[\s()]|\b[yie]\b)*$/.test(resto) ? ids : []
}

/**
 * Los departamentos que nombra la CABECERA de un título. Sólo cuenta si la
 * cabecera es eso y nada más: «CONTRATACIÓN, …» sí, «Contratación del servicio
 * de deportes, …» no. Una lista —«Educació, Cultura i Joventut, …»— se lee
 * entera, hasta el primer trozo que ya no es un departamento.
 *
 * @returns {string[]} ids de `DEPARTAMENTOS`; vacío si no nombra ninguno
 */
export function departamentosDelTitulo(title) {
  const ids = new Set()
  for (const trozo of llano(title)
    .replace(PREAMBULO, '')
    .split(/[,.:–/\d]|\s-\s|\bexp/)) {
    const suyos = soloDepartamentos(trozo)
    if (suyos.length === 0) break
    for (const id of suyos) ids.add(id)
  }
  return [...ids]
}

/** ¿Nombra el título un departamento que estas áreas no llevan? */
function esDeOtroDepartamento(it, areas) {
  let ids = departamentosDelTitulo(it.title)
  // En «servicios generales» caben Secretaría, los servicios jurídicos y los
  // públicos, de tres cargos distintos; ahí vale también que lo nombre dentro.
  if (ids.length === 0 && it.departmentSlug === 'servicios-generales')
    ids = DEPARTAMENTOS.filter(
      (d) => /^(secretaria|servicios-juridicos)$/.test(d.id) && d.titulo.test(llano(it.title)),
    ).map((d) => d.id)
  if (ids.length === 0) return false
  if (INFANCIA.test(llano(it.title)) && areas.some((a) => INFANCIA.test(llano(a)))) return false
  return !DEPARTAMENTOS.some((d) => ids.includes(d.id) && areas.some((a) => d.areas.test(llano(a))))
}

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
      if (esDeOtroDepartamento(it, areas)) continue
      if (it.departmentSlug === 'medio-ambiente' && RESIDUOS.test(it.title) && !llevaResiduos)
        continue
      out.push({ plenoId: p.id, plenoDate: p.date, plenoTitle: p.title, ...it })
    }
  }
  return out.sort((a, b) => b.plenoDate.localeCompare(a.plenoDate))
}

/**
 * Coteja las cifras y los nombres EN DISPUTA de una transcripción doble con lo
 * que publica el Ayuntamiento: el acta de la sesión y la lista de cargos.
 *
 * Que dos modelos coincidan no prueba nada: en `1sk3q3c` dos motores escribieron
 * «1.115 €» y el acta dice 115.043,41. Esto sí es una fuente aparte, pero dice
 * poco más que «consta»: que una cifra esté en el acta no prueba que sea la que
 * se dijo en ese segundo, ni que falte prueba que no se dijera.
 *
 * Por eso el cotejo no corrige el texto, no levanta la disputa y no propone un
 * tercer nombre: lo que ninguno de los dos oyó bien se queda en `ninguno`. Lo que
 * no se pudo mirar (sin acta, un número demasiado corriente) no sale en la lista:
 * «no consta» y «no se comprobó» son cosas distintas.
 *
 * Puro — sin red ni disco.
 */
import { findPartiesInText } from '../lib/party-alias'
import { parseVotacionesActa } from './acta-votos'
import type { OfficialLike } from './corporation-seats'
import { stripDiacritics } from './normalize'
import type { VoteDirection } from './pleno-votes'
import type { LineaDoble } from './transcripcion-doble'

/** A quién da la razón la fuente: al modelo de palabras, al de tiempos, a los dos o a ninguno. */
export const DESENLACES_COTEJO = ['palabras', 'tiempos', 'los-dos', 'ninguno'] as const
export type DesenlaceCotejo = (typeof DESENLACES_COTEJO)[number]
type Lado = 'palabras' | 'tiempos'

export interface Constancia {
  lado: Lado
  /** Lo que escribió ese modelo. */
  valor: string
  fuente: 'acta' | 'cargos'
  /** Cómo figura en la fuente. */
  dato: string
}

export interface CotejoOficial {
  tipo: 'cifra' | 'votacion' | 'nombre'
  /** Lo disputado, como lo escribió cada uno. */
  palabras: string
  tiempos: string
  desenlace: DesenlaceCotejo
  consta: Constancia[]
}

export interface FuentesOficiales {
  /** Los de la fecha de la sesión; vacío si no se conocen. */
  cargos: readonly OfficialLike[]
  /** Texto del acta de ESA sesión, o `null` si no la hay. */
  acta: string | null
  /** De `palabrasCorrientes` sobre la propia transcripción. */
  corrientes?: ReadonlySet<string>
}

/** Por debajo, un número aparece en cualquier acta de cien páginas y no distingue nada. */
export const CIFRA_MINIMA = 1000
/** Un nombre más corto casa con medio mundo. */
const LETRAS_MINIMAS = 4

const plegar = (s: string) => stripDiacritics(s.toLowerCase())

function desenlace(consta: readonly Constancia[]): DesenlaceCotejo {
  const p = consta.some((c) => c.lado === 'palabras')
  const t = consta.some((c) => c.lado === 'tiempos')
  return p && t ? 'los-dos' : p ? 'palabras' : t ? 'tiempos' : 'ninguno'
}

/** Las cifras de un texto que distinguen algo: parte entera → cómo está escrita. */
function cifrasDe(texto: string): Map<string, string> {
  const out = new Map<string, string>()
  const junto = texto.replace(/(?<=(?<!\d)\d{1,3}(?: \d{3})*) (?=\d{3}(?!\d))/g, '.')
  for (const [literal] of junto.matchAll(/\d+(?:\.\d{3})*(?:,\d+)?/g)) {
    const entera = literal.split(',')[0]
    const n = Number(entera.replace(/\./g, ''))
    const pareceAnyo = !entera.includes('.') && n >= 1900 && n <= 2100
    if (n >= CIFRA_MINIMA && !pareceAnyo && !out.has(String(n))) out.set(String(n), literal)
  }
  return out
}

/** Por línea y no por pareja: el alineador empareja «46.712» con «47.000» y «euros» con «46.702». */
function cotejarCifras(l: LineaDoble, acta: string): CotejoOficial | null {
  const disputas = l.disputas.filter((d) => d.tipo === 'cifra')
  const de = (lado: Lado) => cifrasDe(disputas.map((d) => d[lado]).join(' · '))
  const lados = { palabras: de('palabras'), tiempos: de('tiempos') }
  // La que escribieron los dos no está en disputa.
  for (const n of [...lados.palabras.keys()])
    if (lados.tiempos.has(n)) {
      lados.palabras.delete(n)
      lados.tiempos.delete(n)
    }
  if (lados.palabras.size + lados.tiempos.size === 0) return null
  const enActa = cifrasDe(acta)
  const escritas = {
    palabras: [...lados.palabras.values()].join(' · '),
    tiempos: [...lados.tiempos.values()].join(' · '),
  }
  const consta = (['palabras', 'tiempos'] as const).flatMap((lado) =>
    [...lados[lado].keys()]
      .filter((n) => enActa.has(n))
      .map((n): Constancia => ({ lado, valor: n, fuente: 'acta', dato: enActa.get(n)! })),
  )
  return hazCotejo('cifra', escritas.palabras, escritas.tiempos, consta)
}

const SENTIDOS: [VoteDirection, RegExp][] = [
  ['a_favor', /(\d+)\s+(?:vots?\s+|votos?\s+)?a favor/i],
  ['en_contra', /(\d+)\s+(?:vots?\s+|votos?\s+)?en contra/i],
  ['abstencion', /(\d+)\s+(?:abstenci)/i],
]

/** Sólo la línea del modelo de palabras: del otro no se guarda más que lo disputado. */
function cotejarVotacion(l: LineaDoble, acta: string): CotejoOficial | null {
  if (!l.disputas.some((d) => d.tipo === 'cifra')) return null
  const dichos = SENTIDOS.flatMap(([sentido, re]) => {
    const m = l.texto.match(re)
    return m ? [{ sentido, votos: Number(m[1]) }] : []
  })
  if (dichos.length < 2) return null
  const casa = parseVotacionesActa(acta).find(
    (v) =>
      !v.unanimidad &&
      dichos.every(
        ({ sentido, votos }) =>
          v.blocs.filter((b) => b.direction === sentido).reduce((t, b) => t + b.seats, 0) === votos,
      ),
  )
  const consta: Constancia[] = casa
    ? [{ lado: 'palabras', valor: l.texto, fuente: 'acta', dato: casa.literal }]
    : []
  return hazCotejo('votacion', l.texto, '', consta)
}

/**
 * Trozos sueltos del nombre de Esquerra Unida-Podem, que el alineador separa. Por
 * sí solos no prueban nada («podem» es también un verbo), y «Izquierda» frente a
 * «Esquerra» es una duda de lengua, no de quién.
 */
const PIEZA_DE_EU = /^(?:unida|esquerra|izquierda|podem|podemos)$/

function gruposEn(valor: string): string[] {
  if (PIEZA_DE_EU.test(claveNombre(valor))) return ['EU-Podem']
  return findPartiesInText(valor.replace(/-/g, ' '))
}

/** «AlHaq» y «Al-Haq», una sola clave. */
const claveNombre = (s: string) => plegar(s).replace(/[^\p{L}]/gu, '')
const esSigla = (s: string) => s === s.toUpperCase()

/** Las palabras que el texto escribe en minúscula: con mayúscula tampoco son un nombre. */
export function palabrasCorrientes(textos: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const t of textos)
    for (const [w] of t.matchAll(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}'’-]*/gu)) out.add(claveNombre(w))
  return out
}

/**
 * Los nombres propios del acta. Lo que sólo sale en mayúsculas es un título
 * («SALVA…») y vale nada más que para una sigla.
 */
function propiosDelActa(acta: string) {
  const nombres = new Map<string, string>()
  const siglas = new Map<string, string>()
  for (const [w] of acta.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}'’-]*\p{L}/gu)) {
    const m = esSigla(w) ? siglas : nombres
    if (!m.has(claveNombre(w))) m.set(claveNombre(w), w)
  }
  return { nombres, siglas, corrientes: palabrasCorrientes([acta]) }
}

function cotejarNombres(
  l: LineaDoble,
  { cargos, corrientes }: FuentesOficiales,
  acta: ReturnType<typeof propiosDelActa> | null,
): CotejoOficial[] {
  /** `null`: no se puede mirar. `[]`: se miró y no consta. */
  const mira = (
    valor: string,
    lado: Lado,
    posibles: readonly OfficialLike[],
  ): Constancia[] | null => {
    const clave = claveNombre(valor)
    if (clave.length < LETRAS_MINIMAS || !/^\p{Lu}/u.test(valor)) return null
    const suyos = posibles.filter((c) =>
      c.name.split(/\s+/).some((n) => claveNombre(n).startsWith(clave)),
    )
    if (suyos.length > 1) return null
    if (suyos.length === 1) return [{ lado, valor, fuente: 'cargos', dato: suyos[0].name }]
    if (PIEZA_DE_EU.test(clave)) return null
    if (corrientes?.has(clave) || acta?.corrientes.has(clave)) return null
    const grupo = gruposEn(valor)
    if (grupo.some((g) => cargos.some((c) => c.party === g)))
      return [{ lado, valor, fuente: 'cargos', dato: grupo.join(' · ') }]
    // La lista de cargos no puede desmentir el nombre de un pueblo: sin acta, no se sabe.
    if (!acta) return null
    const dato = (esSigla(valor) ? acta.siglas : acta.nombres).get(clave)
    return dato ? [{ lado, valor, fuente: 'acta', dato }] : []
  }

  const out: CotejoOficial[] = []
  for (const d of l.disputas) {
    if (d.tipo !== 'nombre') continue
    const [gp, gt] = [gruposEn(d.palabras), gruposEn(d.tiempos)]
    // El mismo grupo escrito de dos modos («Unida-Podem», «Podemos»).
    if (gp.length === 1 && gp[0] === gt[0] && cargos.some((c) => c.party === gp[0])) {
      const de = (lado: Lado): Constancia => ({
        lado,
        valor: d[lado],
        fuente: 'cargos',
        dato: gp[0],
      })
      out.push(hazCotejo('nombre', d.palabras, d.tiempos, [de('palabras'), de('tiempos')]))
      continue
    }
    // El grupo dicho en la línea acota de quién se habla, salvo si es lo disputado.
    const grupos = findPartiesInText(d.palabras ? l.texto.replace(d.palabras, ' ') : l.texto)
    const delGrupo = cargos.filter((c) => c.party === grupos[0])
    const posibles = grupos.length === 1 ? delGrupo : cargos
    // Un nombre que llevan dos cargos no desempata, y callarlo daría la razón al otro.
    const repetido = [d.palabras, d.tiempos].some(
      (v) =>
        claveNombre(v).length >= LETRAS_MINIMAS &&
        posibles.filter((c) =>
          c.name.split(/\s+/).some((n) => claveNombre(n).startsWith(claveNombre(v))),
        ).length > 1,
    )
    if (repetido) continue
    const p = mira(d.palabras, 'palabras', posibles)
    const t = mira(d.tiempos, 'tiempos', posibles)
    // Un nombre que no se pudo mirar deja la disputa sin comprobar, diga lo que diga el otro lado.
    const sinMirar = (v: string, r: Constancia[] | null) => r === null && /^\p{Lu}/u.test(v)
    if (sinMirar(d.palabras, p) || sinMirar(d.tiempos, t)) continue
    if (p || t) out.push(hazCotejo('nombre', d.palabras, d.tiempos, [...(p ?? []), ...(t ?? [])]))
  }
  return out
}

const hazCotejo = (
  tipo: CotejoOficial['tipo'],
  palabras: string,
  tiempos: string,
  consta: Constancia[],
): CotejoOficial => ({ tipo, palabras, tiempos, desenlace: desenlace(consta), consta })

/** Se calculan una vez por acta, no una por línea. */
const vistas = new Map<string, ReturnType<typeof propiosDelActa>>()
function propiosDe(acta: string) {
  const p = vistas.get(acta) ?? propiosDelActa(acta)
  vistas.set(acta, p)
  return p
}

/** Lo que las fuentes oficiales dicen de las disputas de una línea. Vacío: nada que cotejar. */
export function cotejarLinea(l: LineaDoble, fuentes: FuentesOficiales): CotejoOficial[] {
  const { acta } = fuentes
  const out: CotejoOficial[] = []
  if (acta !== null) {
    const v = cotejarVotacion(l, acta)
    if (v) out.push(v)
    const c = cotejarCifras(l, acta)
    if (c) out.push(c)
  }
  return [...out, ...cotejarNombres(l, fuentes, acta === null ? null : propiosDe(acta))]
}

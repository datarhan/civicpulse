/**
 * Propone, junto a un nombre EN DISPUTA de una transcripción doble, el cargo o el
 * lugar que quizá se dijo, para que una persona lo compruebe escuchando.
 *
 * Existe porque la alternativa se probó y es peor: con una lista de nombres
 * delante, el modelo escribe nombres que nadie dijo, y si la ven los dos modelos
 * el nombre deja de marcarse (docs/TRANSCRIPTION.md, 27-12-2026). Aquí los modelos
 * no ven ninguna lista: se compara después lo que cada uno oyó.
 *
 * Una propuesta no corrige el texto, no levanta la disputa y no es un cotejo. Va
 * en un fichero aparte de `disputas.json`, que acompañaría a una transcripción
 * publicada, porque el cargo propuesto es un nombre que NINGUNO de los dos modelos
 * escribió.
 *
 * El nombre más cercano no sirve: «Pero» daba «Pedro» y «Rato», «Ramo». Se pide:
 *  - para un cargo, que los dos modelos escriban su nombre de pila justo delante y
 *    que el apellido en disputa se parezca al suyo y al de ningún otro;
 *  - para un lugar, que un modelo lo escriba tal como está en el mapa, el otro algo
 *    parecido, y que lo otro no sea ya el nombre de un cargo o de otro lugar.
 * En la duda calla: una propuesta falsa pone a una persona real donde no estaba.
 *
 * Puro — sin red ni disco.
 */
import { findPartiesInText } from '../lib/party-alias'
import type { OfficialLike } from './corporation-seats'
import { stripDiacritics } from './normalize'
import type { LineaDoble } from './transcripcion-doble'

export interface SugerenciaDeNombre {
  /** Lo que dice la línea, con el nombre de pila si lo hay. */
  palabras: string
  tiempos: string
  propuesta: string
  /** De qué lista sale el parecido. No es una fuente que lo confirme. */
  lista: 'cargos' | 'mapa'
}

export interface LugaresDelMapa {
  /** Clave → cómo se escribe, de los que tienen un nombre propio de una palabra. */
  sueltos: ReadonlyMap<string, string>
  /** Todas las palabras de todos los nombres: lo que ya señala un lugar. */
  palabras: ReadonlySet<string>
}

export interface FuentesDeNombres {
  /** Los de la fecha de la sesión; vacío si no se conocen. */
  cargos: readonly OfficialLike[]
  lugares: LugaresDelMapa
  /** De `palabrasCorrientes`: una palabra que la sesión escribe en minúscula no es un lugar. */
  corrientes?: ReadonlySet<string>
}

/**
 * Medido el 28-12-2026 con un centenar de apellidos corrientes contra los de la
 * corporación, sin contar que además se exige el nombre de pila: por azar pasan
 * 0,1 % de las parejas de apellidos y 1,5 % de los sueltos, y se prueba con lo que
 * escribió cada modelo. El de dos se fijó mirando el único caso real que hay
 * («Torremocha Dárraga» da 0,59 con «Tortajada Raga»).
 */
export const PARECIDO_DOS_APELLIDOS = 0.55
export const PARECIDO_UN_APELLIDO = 0.6
/** Fijado mirando un solo caso («Riba» y «Reva» dan 0,5) y sin medir el azar. */
export const PARECIDO_LUGAR = 0.5
const LETRAS_MINIMAS = 4

const clave = (s: string) =>
  stripDiacritics(s.toLowerCase())
    .replace(/^[ld]['’]/, '')
    .replace(/[^\p{L}]/gu, '')

/** 1 si son iguales, 0 si no comparten nada (distancia de edición sobre la más larga). */
function parecido(a: string, b: string): number {
  if (!a || !b) return 0
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++)
      nueva.push(
        Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)),
      )
    fila = nueva
  }
  return 1 - fila[b.length] / Math.max(a.length, b.length)
}

const GENERICO =
  /^(?:urbanitzaci[óo]n?|urbanizaci[óo]n|pol[íi]gono?|industrial|parque|parc|barri|barrio)\s+/i
const ARTICULO = /^(?:(?:el|la|els|les|los|las)\s+|l['’])/i

/**
 * Sólo se propone un lugar cuyo nombre propio es UNA palabra:
 * «Rosa» suelta no señala Santa Rosa. Si otro lugar acaba igual («Poio de Reva»),
 * se dan los dos: la palabra sola no los distingue.
 */
export function lugaresDelMapa(barrios: readonly string[]): LugaresDelMapa {
  const nombres = barrios.map((b) => {
    let nombre = b
    while (GENERICO.test(nombre)) nombre = nombre.replace(GENERICO, '')
    return nombre[0].toUpperCase() + nombre.slice(1)
  })
  const out = new Map<string, string>()
  for (const nombre of nombres) {
    const propio = nombre.replace(ARTICULO, '')
    const k = clave(propio)
    if (/\s/.test(propio) || k.length < LETRAS_MINIMAS) continue
    const iguales = nombres.filter((o) => clave(o.split(/\s+/).at(-1)!) === k)
    out.set(k, [...new Set(iguales)].join(' · '))
  }
  return { sueltos: out, palabras: new Set(barrios.flatMap((b) => b.split(/\s+/).map(clave))) }
}

/** Dos apellidos se comparan juntos; uno solo, con cualquiera de los suyos. */
function seParece(oido: string[], apellidos: string[]): boolean {
  const juntos = oido.map(clave).join('')
  return oido.length > 1
    ? parecido(juntos, apellidos.join('')) >= PARECIDO_DOS_APELLIDOS
    : apellidos.some((a) => parecido(juntos, a) >= PARECIDO_UN_APELLIDO)
}

/** «Rafa» por Rafael; con menos letras, sólo entero. */
const esPila = (dicho: string, suyo: string) =>
  dicho === suyo || (dicho.length >= LETRAS_MINIMAS && suyo.startsWith(dicho))

const TRATAMIENTO =
  /^(?:don|do[ñn]a|sra?|se[ñn]ora?|senyora?|regidora?|concejala?|alcalde(?:sa)?)$/i
/** A cuántas palabras por delante del nombre dice aún de qué grupo es. */
const CERCA = 6

interface Palabra {
  /** Sin la puntuación de los lados. */
  texto: string
  clave: string
  /** Con mayúscula: puede ser parte de un nombre. */
  propia: boolean
  /** Le sigue puntuación: el nombre acaba aquí. */
  cierra: boolean
}

const palabrasDe = (s: string): Palabra[] =>
  s.split(/\s+/).flatMap((w) => {
    const texto = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
    if (!texto) return []
    return [
      { texto, clave: clave(texto), propia: /^\p{Lu}/u.test(texto), cierra: !/\p{L}$/u.test(w) },
    ]
  })

const partes = (c: OfficialLike) => {
  const p = c.name.split(/\s+/).map(clave)
  return { pila: p.slice(0, -2), apellidos: p.slice(-2) }
}

function sugerirCargos(
  l: LineaDoble,
  { cargos, corrientes }: FuentesDeNombres,
): SugerenciaDeNombre[] {
  const texto = palabrasDe(l.texto)
  const enDisputa = new Set(l.disputas.flatMap((d) => palabrasDe(d.palabras).map((w) => w.clave)))
  /** Lo que oyó el otro en lugar de cada palabra en disputa; vacío si nada, o dos cosas. */
  const oyo = new Map<string, string>()
  for (const d of l.disputas) {
    if (d.tipo !== 'nombre' || !d.palabras) continue
    const [k, otro] = [clave(d.palabras), palabrasDe(d.tiempos)[0]?.texto ?? '']
    oyo.set(k, (oyo.get(k) ?? otro) === otro ? otro : '')
  }
  const out = new Map<string, SugerenciaDeNombre>()

  texto.forEach((primera, k) => {
    // «Juan Pedro» no es Pedro; «Gracias Pedro», «don Pedro» y «PP Pedro», sí.
    const antes = texto[k - 1]
    const otroNombre =
      antes?.propia &&
      !antes.cierra &&
      !TRATAMIENTO.test(antes.texto) &&
      !corrientes?.has(antes.clave) &&
      findPartiesInText(antes.texto).length === 0
    if (!primera.propia || otroNombre) return
    const casan = cargos.flatMap((cargo) => {
      const { pila, apellidos } = partes(cargo)
      let n = 0
      while (
        n < pila.length &&
        texto[k + n]?.propia &&
        !enDisputa.has(texto[k + n].clave) &&
        (n === 0 || !texto[k + n - 1].cierra) &&
        esPila(texto[k + n].clave, pila[n])
      )
        n++
      if (n === 0 || texto[k + n - 1].cierra) return []
      const suyos: Palabra[] = []
      for (const w of texto.slice(k + n, k + n + 2)) {
        if (!w.propia) break
        suyos.push(w)
        if (w.cierra) break
      }
      const dudosos = suyos.filter((w) => oyo.has(w.clave))
      if (!dudosos.length) return []
      const segun = [suyos.map((w) => w.texto)]
      // Del otro modelo sólo si oyó algo en cada hueco: media respuesta no es un nombre.
      if (dudosos.every((w) => oyo.get(w.clave)))
        segun.push(suyos.map((w) => oyo.get(w.clave) ?? w.texto))
      if (!segun.some((s) => seParece(s, apellidos))) return []
      return [{ cargo, apellidos, suyos, dudosos, n }]
    })
    if (casan.length !== 1) return
    const { cargo, apellidos, suyos, dudosos, n } = casan[0]
    // Lo que el texto ya dice no es una propuesta.
    if (suyos.every((w) => apellidos.includes(w.clave))) return
    // El grupo sólo puede quitar. Con mayúscula: «podem» y «bloc» son palabras corrientes.
    const cerca = texto.slice(Math.max(0, k - CERCA), k).filter((w) => w.propia)
    const grupos = findPartiesInText(cerca.map((w) => w.texto).join(' '))
    if (grupos.length && !grupos.includes(cargo.party)) return
    const palabras = [...texto.slice(k, k + n), ...suyos].map((w) => w.texto).join(' ')
    out.set(palabras, {
      palabras,
      tiempos: dudosos
        .map((w) => oyo.get(w.clave))
        .join(' ')
        .trim(),
      propuesta: cargo.name,
      lista: 'cargos',
    })
  })
  return [...out.values()]
}

function sugerirLugares(
  l: LineaDoble,
  { cargos, lugares, corrientes }: FuentesDeNombres,
): SugerenciaDeNombre[] {
  const conocidas = new Set([
    ...cargos.flatMap((c) => c.name.split(/\s+/).map(clave)),
    ...lugares.palabras,
  ])
  const texto = palabrasDe(l.texto)
  return l.disputas.flatMap((d): SugerenciaDeNombre[] => {
    const [p, t] = [clave(d.palabras), clave(d.tiempos)]
    const lugar = lugares.sueltos.get(t)
    if (d.tipo !== 'nombre' || !lugar || conocidas.has(p)) return []
    if (corrientes?.has(t) || corrientes?.has(`l${t}`)) return []
    if (parecido(p, t) < PARECIDO_LUGAR) return []
    // Detrás de un nombre de pila, de quien sea, o de un tratamiento va un apellido.
    const trasNombre = texto.some((w, i) => {
      const antes = texto[i - 1]
      return (
        w.clave === p &&
        antes &&
        (TRATAMIENTO.test(antes.texto) || (antes.propia && !corrientes?.has(antes.clave)))
      )
    })
    if (trasNombre) return []
    return [{ palabras: d.palabras, tiempos: d.tiempos, propuesta: lugar, lista: 'mapa' }]
  })
}

/** Los nombres que quizá se dijeron. Vacío: nada que proponer, que no es «está bien». */
export function sugerirNombres(l: LineaDoble, fuentes: FuentesDeNombres): SugerenciaDeNombre[] {
  return [...sugerirCargos(l, fuentes), ...sugerirLugares(l, fuentes)]
}

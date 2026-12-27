/**
 * Lo que comparten las órdenes que publican la ciudad con IA: leer las pasadas guardadas,
 * escribir la hoja que lee quien firma, y comparar lo publicado con lo que sale de ellas.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { OfficialsDoc } from '../../src/scraper/corporation-seats'
import { rechazoDeMarcador } from '../../src/scraper/firma-de-persona'
import type { Ejercicio } from '../../src/scraper/reparto'
import { reparosDeFrase } from '../../src/scraper/reparto-consigna'
import type { ParesDelEjercicio } from '../../src/scraper/reparto-pares'
import {
  claveDe,
  hojaDe,
  huellaDeDescarga,
  pasadaPublica,
  ponFrases,
  porComprobar,
  publicable,
  repasaPublica,
  resume,
  textosIntactos,
  type CiudadIA,
  type FichaPublica,
  type Firma,
  type Frase,
  type Hoja,
  type PasadaPublica,
  type PasadasPublicas,
} from '../../src/scraper/reparto-publica'
import {
  leeRegistro,
  repasa,
  type Cabecera,
  type Decision,
  type Linea,
} from '../../src/scraper/reparto-registro'
import { SERVICIOS } from '../../src/scraper/servicios-municipales'
import { MODELOS } from './gobernantes'
import { CARPETA, cuadraConSuPlan, pasadasDe, RAIZ, TANDAS, type Quien } from './pasadas'

export const RESUMEN = join(RAIZ, 'public/data/ciudad-ia.json')
export const DESCARGA = join(RAIZ, 'public/data/ciudad-ia-pasadas.json')
export const FIRMA = join(CARPETA, '../firma.json')
export const HOJA = join(CARPETA, '../hoja-frases.md')
const PARES = join(CARPETA, '../reparto-pares.json')
export const leeJson = <T>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T

/** Las del plan que se publican: el piloto se hizo para probar la consigna y se queda aquí. */
const publicadas = (quien: Quien) =>
  TANDAS.filter((t) => t !== 'piloto').flatMap((t) => pasadasDe(quien, t))

export interface Guardadas {
  pasadas: PasadaPublica[]
  fichas: FichaPublica[]
  lineas: Map<string, Linea[]>
}

/**
 * Las pasadas guardadas, repasadas una a una. De un modelo salen todas o ninguna: publicar
 * media tanda sería escoger. Un modelo sin ninguna pasada no sale.
 */
export function guardadas(ejs: Ejercicio[]): Guardadas {
  const g: Guardadas = { pasadas: [], fichas: [], lineas: new Map() }
  const hay = new Set(readdirSync(CARPETA))
  for (const quien of Object.keys(MODELOS) as Quien[]) {
    const plan = publicadas(quien)
    const faltan = plan.filter((p) => !hay.has(`${p.id}.jsonl`))
    if (faltan.length === plan.length) continue
    if (faltan.length)
      throw new Error(`faltan ${faltan.length} pasadas de ${quien}: ${faltan[0].id}…`)
    const dias: string[] = []
    const programas = new Set<string>()
    for (const { id } of plan) {
      const crudo = readFileSync(join(CARPETA, `${id}.jsonl`), 'utf8')
      const { lineas } = leeRegistro(crudo)
      const r = repasa(lineas, ejs)
      const c = lineas[0] as Cabecera
      const mal = [
        ...r.problemas,
        ...(r.completa ? [] : ['está a medias']),
        ...(cuadraConSuPlan(c) ? [cuadraConSuPlan(c)!] : []),
        ...(c.ficha.modelo === MODELOS[quien] ? [] : [`modelo ${c.ficha.modelo}`]),
      ]
      if (mal.length) throw new Error(`${id}: ${mal.join('; ')}`)
      g.pasadas.push(pasadaPublica(lineas, createHash('sha256').update(crudo).digest('hex')))
      g.lineas.set(id, lineas)
      dias.push(c.empezada.slice(0, 10))
      programas.add(c.ficha.programa)
    }
    dias.sort()
    g.fichas.push({
      modelo: MODELOS[quien],
      programa: [...programas].sort().join(', '),
      desde: dias[0],
      hasta: dias.at(-1)!,
    })
  }
  return g
}

export const paresPublicos = (): ParesDelEjercicio[] =>
  leeJson<{ ejercicios: (ParesDelEjercicio & { huella: string })[] }>(PARES).ejercicios.map(
    ({ huella: _, ...e }) => e,
  )

/** Las marcas de cargo y de partido se vuelven a poner con los cargos de hoy. */
export function frasesDe(lineas: Linea[], doc: OfficialsDoc | null): Frase[] {
  const hoy = (texto: string) =>
    reparosDeFrase(texto, { cifras: [], doc }).filter((r) => r === 'cargo' || r === 'partido')
  return lineas
    .filter((l): l is Decision => l.tipo === 'decision')
    .flatMap((d) =>
      SERVICIOS.filter((s) => d.frases[s.id]).map(({ id }) => {
        const { texto, reparos } = d.frases[id]!
        return {
          anio: d.anio,
          servicio: id,
          texto,
          reparos: [...new Set([...reparos, ...hoy(texto)])],
        }
      }),
    )
}

export const hojaDeLaCentral = (c: CiudadIA, g: Guardadas, doc: OfficialsDoc): Hoja[] =>
  c.modelos.map((m) => hojaDe(m.central, frasesDe(g.lineas.get(m.central)!, doc)))

/** El resumen con las frases que permite la firma. Sin firma, o con la de otra hoja, ninguna. */
export const conFrases = (c: CiudadIA, hojas: Hoja[], firma: Firma | null): CiudadIA =>
  hojas.reduce((x, h) => ponFrases(x, h, firma), sinFrases(c))

export const leeFirma = (): Firma | null => (existsSync(FIRMA) ? leeJson<Firma>(FIRMA) : null)

export function hojaEscrita(h: Hoja): string {
  const n = h.frases.filter(publicable).length
  const linea = (f: Frase) => {
    const que = !publicable(f)
      ? ` — **no se publica** (${f.reparos.join(', ')})`
      : porComprobar(f)
        ? ` — **hay que comprobar** (${f.reparos.join(', ')})`
        : ''
    return `- \`${claveDe(f)}\` ${f.texto}${que}`
  }
  const anios = [...new Set(h.frases.map((f) => f.anio))]
  return `# Frases de ${h.pasada}

Las escribió el modelo. Nadie las ha leído. Léelas todas antes de firmar: una frase sin marca
no quiere decir que esté bien. Fuera las que juzguen al Ayuntamiento, nombren a alguien, den
por hecho algo que no consta o digan que algo estaba mal o era insuficiente.

- Se pueden publicar ${n} de ${h.frases.length}. Las otras se quedan aquí, firmes o no.
- Las que hay que comprobar hablan de la ley o de un hecho. Sólo salen si las pones en
  \`--comprobadas\`.
- Para firmar: \`npm run ciudad:firma -- --firma "Tu nombre" --fuera 2015:cultura,2016:salud --comprobadas 2021:salud\`
  y después \`npm run build:ciudad-ia\`.
- Si las pasadas o las marcas cambian, esta hoja cambia y la firma deja de valer.

Huella: \`${h.huella}\`

${anios
  .map(
    (a) =>
      `## ${a}\n\n${h.frases
        .filter((f) => f.anio === a)
        .map(linea)
        .join('\n')}`,
  )
  .join('\n\n')}
`
}

export function firmaDe(
  h: Hoja,
  o: { firma: string; fuera: string; comprobadas: string; dia: string },
): Firma {
  const no = rechazoDeMarcador(o.firma)
  if (no) throw new Error(no)
  const de = new Map(h.frases.map((f) => [claveDe(f), f]))
  const lista = (s: string) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  const [fuera, comprobadas] = [lista(o.fuera), lista(o.comprobadas)]
  for (const x of [...fuera, ...comprobadas])
    if (!de.has(x)) throw new Error(`${x} no está en la hoja`)
  for (const x of comprobadas)
    if (!publicable(de.get(x)!)) throw new Error(`${x} no se puede publicar aunque se compruebe`)
  return { hoja: h.huella, firma: o.firma.trim(), firmadoEl: o.dia, fuera, comprobadas }
}

/** En qué se distinguen dos valores, por su camino. Sólo los primeros. */
export function distintos(a: unknown, b: unknown, camino = ''): string[] {
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const claves = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...claves].flatMap((k) =>
      distintos(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${camino}/${k}`,
      ),
    )
  }
  return Object.is(a, b) ? [] : [`${camino}: publicado ${String(a)}, sale ${String(b)}`]
}

const sinFrases = (c: CiudadIA): CiudadIA => ({
  ...c,
  modelos: c.modelos.map((m) => ({
    ...m,
    frases: null,
    ejercicios: m.ejercicios.map((e) => ({
      ...e,
      servicios: Object.fromEntries(
        Object.entries(e.servicios).map(([s, { frase: _, ...x }]) => [s, x]),
      ),
    })),
  })),
})

/** Rehace lo publicado sólo con lo publicado. `[]`: cada cifra sale igual. */
export function compara(c: CiudadIA, d: PasadasPublicas, doc: OfficialsDoc): string[] {
  const mal: string[] = []
  if (c.descarga !== huellaDeDescarga(d)) mal.push('la descarga no es la que dice el resumen')
  for (const p of d.pasadas) mal.push(...repasaPublica(p, d.cuentas).map((x) => `${p.id}: ${x}`))
  for (const m of c.modelos) {
    const quien = (Object.keys(MODELOS) as Quien[]).find((q) => MODELOS[q] === m.modelo)
    const plan = quien ? publicadas(quien) : []
    const suyas = d.pasadas.filter((p) => p.modelo === m.modelo)
    const datos = (p: {
      id: string
      tanda: string
      redaccion: string
      semilla: number
      limites: object
    }) => JSON.stringify([p.id, p.tanda, p.redaccion, p.semilla, p.limites])
    if (!plan.length || plan.map(datos).sort().join() !== suyas.map(datos).sort().join())
      mal.push(`${m.modelo}: las pasadas no son las del plan`)
    if (!textosIntactos(m)) mal.push(`${m.modelo}: las frases no son las que se firmaron`)
    for (const e of m.ejercicios)
      for (const [s, x] of Object.entries(e.servicios))
        if (
          x.frase &&
          // «cifra» la miró la hoja, con las que se le dieron al modelo ese año.
          reparosDeFrase(x.frase, { cifras: [], doc }).some(
            (r) => !['ley', 'hecho', 'cifra'].includes(r),
          )
        )
          mal.push(`${m.modelo}: la frase ${e.anio}:${s} no se puede publicar`)
  }
  if (d.pasadas.some((p) => !c.modelos.some((m) => m.modelo === p.modelo)))
    mal.push('hay pasadas de un modelo que el resumen no nombra')
  if (mal.length) return mal
  const { pares, generadoEl } = c
  const fichas = c.modelos.map(({ modelo, programa, desde, hasta }) => ({
    modelo,
    programa,
    desde,
    hasta,
  }))
  // Por JSON: lo publicado ha pasado por ahí, y una clave sin valor no llega.
  const sale = JSON.parse(JSON.stringify(resume(d, { pares, generadoEl, fichas }))) as CiudadIA
  return distintos(sinFrases(c), sale)
}

export const hayGuardadas = (): boolean =>
  existsSync(CARPETA) && readdirSync(CARPETA).some((f) => f.endsWith('.jsonl'))

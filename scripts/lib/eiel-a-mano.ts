/**
 * El avance de la EIEL sin red: lee las respuestas que una persona consultó en el
 * navegador y guardó en una carpeta. Es para cuando el ministerio no admita que un
 * programa consulte el sitio y sí que los datos se reutilicen.
 *
 * Aquí están los argumentos de la orden y la carpeta; la pasada es la de siempre
 * (`eiel-orden.ts`), que lee cada respuesta con el mismo parser y las mismas
 * comprobaciones que si viniera de la red.
 *
 * Cada fichero se llama como la caché llama a esa respuesta (`ficheroEiel`), y en
 * la carpeta no puede haber otra cosa: un nombre que no se entiende es una
 * respuesta que alguien cree haber entregado. Los ocultos (`.DS_Store`) no cuentan.
 */
import { existsSync, realpathSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { TABLAS_EIEL, type TablaEiel } from '../../src/scraper/eiel'
import { CABECERAS_DEL_MUNICIPIO, ficheroEiel, peticionEiel } from './eiel-fetch'

export interface PeticionAMano {
  carpeta: string
  /** Quién las descargó. */
  por: string
  /** El día en que las descargó, AAAA-MM-DD. */
  el: string
}

const CON_VALOR = ['--de-carpeta', '--descargado-por', '--el'] as const
type ConValor = (typeof CON_VALOR)[number]

const USO =
  'La orden es npm run scrape:eiel, sola, con --confirmar, o con ' +
  '--de-carpeta <carpeta> --descargado-por "<Nombre Apellido>" --el AAAA-MM-DD'

/** Lo que no se entiende se niega: una errata no puede acabar en el avance que pregunta fuera. */
export function leerArgumentos(argv: readonly string[]): {
  confirmar: boolean
  aMano: PeticionAMano | null
} {
  const negar = (motivo: string): never => {
    throw new Error(`[eiel] ${motivo}. ${USO}`)
  }
  let confirmar = false
  const dados = new Map<ConValor, string>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--confirmar') {
      confirmar = true
      continue
    }
    const opcion = CON_VALOR.find((o) => o === a)
    if (!opcion) return negar(`no entiendo «${a}»`)
    if (dados.has(opcion)) negar(`${opcion} está dos veces`)
    const valor = argv[++i]
    if (!valor?.trim() || valor.startsWith('--')) negar(`a ${opcion} le falta su valor`)
    dados.set(opcion, valor)
  }
  if (!dados.size) return { confirmar, aMano: null }
  if (confirmar) {
    negar(
      '--confirmar no va con --de-carpeta: son dos pasos, y el segundo sólo confirma el avance ' +
        'que alguien ha leído',
    )
  }
  const falta = CON_VALOR.find((o) => !dados.has(o))
  if (falta) negar(`falta ${falta}`)
  return {
    confirmar,
    aMano: {
      carpeta: dados.get('--de-carpeta')!,
      por: dados.get('--descargado-por')!,
      el: dados.get('--el')!,
    },
  }
}

/** Le falta alguna respuesta: ya se ha dicho cuáles. */
export class CarpetaIncompleta extends Error {}

/** Por qué ese fichero no es ninguna de las respuestas que se piden. */
function porQueSobra(nombre: string, pedidos: ReadonlySet<string>, fases: number[]): string {
  // «PARQUE-2025 (1).json», «PARQUE-2025 copia.json»: lo que añade el navegador o el Finder.
  const original = nombre.replace(/(?: \(\d+\)| (?:copia|copy)(?: \d+)?)(?=\.json$)/i, '')
  if (original !== nombre && pedidos.has(original)) {
    return `parece repetir ${original}: deja un solo fichero por tabla y fase, con ese nombre`
  }
  const [, tabla, fase] = /^(.+)-(\d{4})\.json$/.exec(nombre) ?? []
  if (!tabla) return 'no se llama como ninguna respuesta (TABLA-AAAA.json)'
  return (TABLAS_EIEL as readonly string[]).includes(tabla)
    ? `la fase ${fase} no es de las que se piden, de ${fases[0]} a ${fases.at(-1)}`
    : `${tabla} no es ninguna tabla de las que se piden (${TABLAS_EIEL.join(', ')})`
}

/**
 * Las respuestas de la carpeta, por su nombre. Si alguna sobra o falta se niega
 * antes de abrir ninguna; las que faltan las dice todas, con lo que hay que pedir.
 */
export async function leerCarpeta(a: {
  carpeta: string
  /** La caché de la orden: no vale como carpeta, ahí escribe el camino de la red. */
  cache: string
  fases: number[]
  /** La página pública desde la que una persona consulta. */
  pagina: string
}): Promise<(tabla: TablaEiel, fase: number) => string> {
  const carpeta = resolve(a.carpeta)
  if (!existsSync(carpeta)) throw new Error(`[eiel] no existe la carpeta ${carpeta}`)
  if (existsSync(a.cache) && realpathSync(a.cache) === realpathSync(carpeta)) {
    throw new Error(
      `[eiel] ${carpeta} es la caché de esta orden, no una carpeta de respuestas guardadas a mano`,
    )
  }

  const pedidas = TABLAS_EIEL.flatMap((tabla) =>
    a.fases.map((fase) => ({ tabla, fase, nombre: ficheroEiel(tabla, fase) })),
  )
  const nombres = new Set(pedidas.map((p) => p.nombre))
  const hay = (await readdir(carpeta)).filter((n) => !n.startsWith('.')).sort()
  const sobran = hay.filter((n) => !nombres.has(n))
  if (sobran.length) {
    throw new Error(
      sobran.map((n) => `[eiel] «${n}»: ${porQueSobra(n, nombres, a.fases)}`).join('\n'),
    )
  }

  const faltan = pedidas.filter((p) => !hay.includes(p.nombre))
  if (faltan.length) {
    const municipio = Object.entries(CABECERAS_DEL_MUNICIPIO).map(([k, v]) => `${k}: ${v}`)
    console.log(
      `[eiel] Una persona las consulta en el navegador, desde ${a.pagina}, y guarda cada ` +
        'respuesta entera y sin retocar (inspector de red del navegador, cuerpo de la ' +
        `respuesta) en ${carpeta}`,
    )
    console.log(
      `[eiel] El municipio y la fase van en las cabeceras de la petición (${municipio.join(' · ')} ` +
        '· fase: la de cada línea), no en la dirección: abrir la dirección sola no los dice',
    )
    console.log('[eiel] Con este nombre, cada una:')
    for (const p of faltan) {
      console.log(`  ${p.nombre} ← fase: ${p.fase} · ${peticionEiel(p.tabla, p.fase).url}`)
    }
    throw new CarpetaIncompleta(
      `[eiel] faltan ${faltan.length} de ${pedidas.length} respuestas en ${carpeta}: no se ha ` +
        'leído ninguna',
    )
  }

  const cuerpos = new Map<string, string>()
  for (const n of nombres) {
    try {
      cuerpos.set(n, await readFile(join(carpeta, n), 'utf8'))
    } catch (e) {
      throw new Error(`[eiel] ${n}: no se puede leer`, { cause: e })
    }
  }
  return (tabla, fase) => cuerpos.get(ficheroEiel(tabla, fase))!
}

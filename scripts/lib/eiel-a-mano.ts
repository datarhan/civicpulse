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
 *
 * Una respuesta vacía no trae ni municipio ni fase. Por la red se sabe qué se pidió;
 * aquí no, y una guardada mal cambiaría una cifra publicada. Por eso quien las guarda
 * declara cuáles llegaron vacías (`--vacias`) y qué fases no ofrecía la página
 * (`--sin-fase`), y `exigirVaciasDeclaradas` lo compara con lo leído.
 */
import { existsSync, realpathSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { TABLAS_EIEL, type PaginaEiel, type TablaEiel } from '../../src/scraper/eiel'
import { PRIMERA_FASE } from '../../src/scraper/eiel-resultados'
import { CABECERAS_DEL_MUNICIPIO, ficheroEiel, peticionEiel } from './eiel-fetch'

export interface PeticionAMano {
  carpeta: string
  /** Quién las descargó. */
  por: string
  /** El día en que las descargó, AAAA-MM-DD. */
  el: string
  /** `TABLA-fase` de las que llegaron vacías. */
  vacias: string[]
  /** Las fases que la página no ofrecía. */
  sinFase: number[]
}
export interface PeticionDeLista {
  carpeta: string
  sinFase: number[]
}

/** Una descarga más vieja puede no ser ya lo que la fuente enseña: se vuelve a guardar. */
export const DIAS_DE_DESCARGA = 30

const OBLIGATORIAS = ['--de-carpeta', '--descargado-por', '--el'] as const
const CON_VALOR = [...OBLIGATORIAS, '--vacias', '--sin-fase'] as const
type ConValor = (typeof CON_VALOR)[number]
const HUECO: Record<ConValor, string> = {
  '--de-carpeta': '<carpeta>',
  '--descargado-por': '"<Nombre Apellido>"',
  '--el': 'AAAA-MM-DD',
  '--vacias': 'TABLA-AAAA,TABLA-AAAA',
  '--sin-fase': 'AAAA,AAAA',
}
const conHueco = (o: ConValor) => `${o} ${HUECO[o]}`

const ORDEN = 'npm run scrape:eiel --'
const USO_A_MANO =
  `${ORDEN} ${OBLIGATORIAS.map(conHueco).join(' ')} ` +
  `[${conHueco('--vacias')}] [${conHueco('--sin-fase')}]`
const USO =
  `La orden es npm run scrape:eiel, sola; ${ORDEN} --confirmar; ${USO_A_MANO}; o ` +
  `${ORDEN} ${conHueco('--de-carpeta')} --listar`

/**
 * `npm run scrape:eiel --confirmar`, sin el «--» suelto: npm se queda las opciones como
 * configuración suya y la orden llega sin argumentos, que es el avance que pregunta
 * fuera. Las deja en el entorno, y ahí se ven.
 */
export function exigirSinBanderasDeNpm(env: NodeJS.ProcessEnv): void {
  const de = (opcion: string) => env[`npm_config_${opcion.slice(2).replaceAll('-', '_')}`]
  const comillas = (v: string) => (/^[\w./,-]+$/.test(v) ? v : `'${v.replaceAll("'", `'\\''`)}'`)
  const dadas = [
    ...CON_VALOR.flatMap((o) => {
      const v = de(o)
      if (v === undefined) return []
      // Con un espacio en vez de «=», npm suelta el valor y apunta «true».
      return [v === '' || v === 'true' ? conHueco(o) : `${o} ${comillas(v)}`]
    }),
    ...['--listar', '--confirmar'].filter((o) => de(o) !== undefined),
  ]
  if (!dadas.length) return
  throw new Error(
    '[eiel] falta el «--» suelto: sin él, npm se queda las opciones y esta orden no las recibe. ' +
      `Es: ${ORDEN} ${dadas.join(' ')}`,
  )
}

/**
 * Lo que no se entiende se niega: una errata no puede acabar en el avance que pregunta
 * fuera. Lo que npm se traga no llega aquí: eso lo mira `exigirSinBanderasDeNpm`.
 */
export function leerArgumentos(argv: readonly string[]): {
  confirmar: boolean
  aMano: PeticionAMano | null
  listar: PeticionDeLista | null
} {
  const negar = (motivo: string): never => {
    throw new Error(`[eiel] ${motivo}. ${USO}`)
  }
  let confirmar = false
  let listar = false
  const dados = new Map<ConValor, string>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--confirmar') {
      confirmar = true
      continue
    }
    if (a === '--listar') {
      if (listar) negar('--listar está dos veces')
      listar = true
      continue
    }
    const opcion = CON_VALOR.find((o) => o === a)
    if (!opcion) return negar(`no entiendo «${a}»`)
    if (dados.has(opcion)) negar(`${opcion} está dos veces`)
    const valor = argv[++i]
    if (!valor?.trim() || valor.startsWith('--')) negar(`a ${opcion} le falta su valor`)
    dados.set(opcion, valor)
  }
  if (!dados.size && !listar) return { confirmar, aMano: null, listar: null }
  if (confirmar) {
    negar(
      '--confirmar no va con --de-carpeta: son dos pasos, y el segundo sólo confirma el avance ' +
        'que alguien ha leído',
    )
  }
  /** Los trozos entre comas, cada uno con su forma y una sola vez. */
  const lista = (opcion: ConValor, vale: (v: string) => boolean): string[] => {
    const trozos = dados.has(opcion) ? dados.get(opcion)!.split(',') : []
    const vistos = new Set<string>()
    for (const v of trozos.map((t) => t.trim())) {
      if (!vale(v)) negar(`${opcion}: «${v}» no es de la forma ${HUECO[opcion]}`)
      if (vistos.has(v)) negar(`${opcion}: «${v}» está dos veces`)
      vistos.add(v)
    }
    return [...vistos]
  }
  const sinFase = lista('--sin-fase', (v) => /^\d{4}$/.test(v))
    .map(Number)
    .sort((a, b) => a - b)
  const exigir = (opciones: readonly ConValor[]) => {
    const falta = opciones.find((o) => !dados.has(o))
    if (falta) negar(`falta ${falta}`)
  }
  const carpeta = () => dados.get('--de-carpeta')!
  if (listar) {
    exigir(['--de-carpeta'])
    const sobra = (['--descargado-por', '--el', '--vacias'] as const).find((o) => dados.has(o))
    if (sobra) negar(`--listar no lee nada y no lleva ${sobra}`)
    return { confirmar, aMano: null, listar: { carpeta: carpeta(), sinFase } }
  }
  exigir(OBLIGATORIAS)
  const tablaDe = (v: string) => (TABLAS_EIEL as readonly string[]).indexOf(v.slice(0, -5))
  const vacias = lista('--vacias', (v) => /-\d{4}$/.test(v) && tablaDe(v) >= 0).sort(
    (a, b) => tablaDe(a) - tablaDe(b) || Number(a.slice(-4)) - Number(b.slice(-4)),
  )
  return {
    confirmar,
    aMano: {
      carpeta: carpeta(),
      por: dados.get('--descargado-por')!,
      el: dados.get('--el')!,
      vacias,
      sinFase,
    },
    listar: null,
  }
}

/** Le falta alguna respuesta: ya se ha dicho cuáles. */
export class CarpetaIncompleta extends Error {}

/** Por qué ese fichero no es ninguna de las respuestas que se piden. */
function porQueSobra(
  nombre: string,
  pedidos: ReadonlySet<string>,
  { hasta, sinFase }: Pick<Carpeta, 'hasta' | 'sinFase'>,
): string {
  // «PARQUE-2025 (1).json», «PARQUE-2025 copia.json»: lo que añade el navegador o el Finder.
  const original = nombre.replace(/(?: \(\d+\)| (?:copia|copy)(?: \d+)?)(?=\.json$)/i, '')
  if (original !== nombre && pedidos.has(original)) {
    return `parece repetir ${original}: deja un solo fichero por tabla y fase, con ese nombre`
  }
  const [, tabla, fase] = /^(.+)-(\d{4})\.json$/.exec(nombre) ?? []
  if (!tabla) return 'no se llama como ninguna respuesta (TABLA-AAAA.json)'
  if (!(TABLAS_EIEL as readonly string[]).includes(tabla)) {
    return `${tabla} no es ninguna tabla de las que se piden (${TABLAS_EIEL.join(', ')})`
  }
  return sinFase.includes(Number(fase))
    ? `la fase ${fase} está declarada con --sin-fase, y de ésas no se guarda nada`
    : `la fase ${fase} no es de las que se piden, de ${PRIMERA_FASE} a ${hasta}`
}

interface Carpeta {
  carpeta: string
  /** La del repositorio: dentro, una respuesta sin licencia se podría versionar o servir. */
  raiz: string
  /** La caché de la orden: no vale como carpeta, ahí escribe el camino de la red. */
  cache: string
  /** La última fase que se pide. */
  hasta: number
  sinFase: number[]
  /** La página pública desde la que una persona consulta. */
  pagina: string
}

export const fasesHasta = (hasta: number, sinFase: readonly number[] = []): number[] =>
  Array.from({ length: Math.max(0, hasta - PRIMERA_FASE + 1) }, (_, i) => PRIMERA_FASE + i).filter(
    (f) => !sinFase.includes(f),
  )

/** Qué hay en la carpeta, qué falta y qué sobra, por los nombres: no abre nada. */
async function mirarCarpeta(a: Carpeta) {
  const carpeta = resolve(a.carpeta)
  if (!existsSync(carpeta)) throw new Error(`[eiel] no existe la carpeta ${carpeta}`)
  const real = realpathSync(carpeta)
  if (existsSync(a.cache) && realpathSync(a.cache) === real) {
    throw new Error(
      `[eiel] ${carpeta} es la caché de esta orden, no una carpeta de respuestas guardadas a mano`,
    )
  }
  if (existsSync(a.raiz) && (real + sep).startsWith(realpathSync(a.raiz) + sep)) {
    throw new Error(
      `[eiel] ${carpeta} está dentro del repositorio: las respuestas en bruto no tienen licencia ` +
        'comprobada, y ahí se podrían versionar o servir por descuido. Guárdalas fuera',
    )
  }
  const pedidas = TABLAS_EIEL.flatMap((tabla) =>
    fasesHasta(a.hasta, a.sinFase).map((fase) => ({
      tabla,
      fase,
      nombre: ficheroEiel(tabla, fase),
    })),
  )
  const nombres = new Set(pedidas.map((p) => p.nombre))
  const hay = (await readdir(carpeta)).filter((n) => !n.startsWith('.')).sort()
  return {
    carpeta,
    pedidas,
    faltan: pedidas.filter((p) => !hay.includes(p.nombre)),
    sobran: hay
      .filter((n) => !nombres.has(n))
      .map((n) => `[eiel] «${n}»: ${porQueSobra(n, nombres, a)}`),
  }
}

/** Qué hay que pedir, cómo se llama cada fichero y con qué orden se leen después. */
function decirLoQueFalta(
  { carpeta, faltan }: Awaited<ReturnType<typeof mirarCarpeta>>,
  pagina: string,
): void {
  const municipio = Object.entries(CABECERAS_DEL_MUNICIPIO).map(([k, v]) => `${k}: ${v}`)
  console.log(
    `[eiel] Una persona las consulta en el navegador, desde ${pagina}, y guarda cada ` +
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
  console.log(`[eiel] Y con todas: ${USO_A_MANO}`)
  console.log(
    '[eiel] --vacias: las que la página devolvió vacías, todas y sólo ésas. --sin-fase: las ' +
      'fases que la página no ofrece, de las que no se guarda nada',
  )
}

/** `--listar`: lo que falta por guardar. No lee ninguna respuesta ni prepara nada. */
export async function listarCarpeta(a: Carpeta): Promise<void> {
  const visto = await mirarCarpeta(a)
  for (const l of visto.sobran) console.log(l)
  const { faltan, pedidas, carpeta } = visto
  if (faltan.length) decirLoQueFalta(visto, a.pagina)
  console.log(
    faltan.length
      ? `[eiel] faltan ${faltan.length} de ${pedidas.length} respuestas en ${carpeta}`
      : `[eiel] no falta ninguna de las ${pedidas.length} respuestas; ninguna se ha leído`,
  )
}

/**
 * Las respuestas de la carpeta, por su nombre. Si alguna sobra o falta se niega
 * antes de abrir ninguna; las que faltan las dice todas, con lo que hay que pedir.
 */
export async function leerCarpeta(a: Carpeta): Promise<(tabla: TablaEiel, fase: number) => string> {
  const visto = await mirarCarpeta(a)
  const { carpeta, pedidas, faltan, sobran } = visto
  if (sobran.length) throw new Error(sobran.join('\n'))
  if (faltan.length) {
    decirLoQueFalta(visto, a.pagina)
    throw new CarpetaIncompleta(
      `[eiel] faltan ${faltan.length} de ${pedidas.length} respuestas en ${carpeta}: no se ha ` +
        'leído ninguna',
    )
  }

  const cuerpos = new Map<string, string>()
  for (const { nombre } of pedidas) {
    try {
      // Sin la marca BOM que ponen algunos editores: `Response.text()` también la quita.
      const texto = await readFile(join(carpeta, nombre), 'utf8')
      cuerpos.set(nombre, texto.replace(/^\uFEFF/, ''))
    } catch (e) {
      throw new Error(`[eiel] ${nombre}: no se puede leer`, { cause: e })
    }
  }
  return (tabla, fase) => cuerpos.get(ficheroEiel(tabla, fase))!
}

/** Por qué se negó una respuesta que no está entera, y qué hacer; '' si fue por otra cosa. */
export function comoGuardarlaEntera(motivo: string, tabla: TablaEiel, fase: number): string {
  if (!/no es la última página|totalElements \S+ y \d+ filas/.test(motivo)) return ''
  const { url, cabeceras } = peticionEiel(tabla, fase)
  const cuales = Object.entries(cabeceras).map(([k, v]) => `${k}: ${v}`)
  return (
    `. Guarda la respuesta completa, en un solo fichero: la de ${url} con las cabeceras ` +
    `${cuales.join(' · ')}, sin pedir una página suelta`
  )
}

/**
 * Lo que llegó vacío es lo que se declaró, y no se lleva por delante ninguna cifra.
 *
 * Dos vacíos no valen ni declarados, porque mueven o borran una cifra sin que se vea:
 * el de una tabla en la última fase con datos (su cifra pasaría a ser la de una fase
 * anterior) y el de una tabla en todas (se quedaría sin cifra). Si alguna vez son
 * ciertos, los tiene que decir la fuente, no quien guardó el fichero.
 */
export function exigirVaciasDeclaradas(
  paginas: readonly PaginaEiel[],
  declaradas: readonly string[],
): void {
  const conDatos = (p: PaginaEiel) => p.estado === 'con-datos'
  const ultima = Math.max(...paginas.filter(conDatos).map((p) => p.fase))
  const imposibles = TABLAS_EIEL.flatMap((tabla) => {
    const fases = paginas.filter((p) => p.tabla === tabla && conDatos(p)).map((p) => p.fase)
    if (!fases.length) {
      return [`${tabla} está vacía en todas las fases: el sitio se quedaría sin ninguna cifra suya`]
    }
    if (fases.includes(ultima)) return []
    return [
      `${tabla} está vacía en la fase ${ultima}, que trae datos de otras tablas: su cifra ` +
        `pasaría a ser la de la fase ${Math.max(...fases)}`,
    ]
  })
  if (imposibles.length) {
    throw new Error(
      `[eiel] ${imposibles.join('; ')}. Vuelve a pedir y a guardar esas respuestas. Si de verdad ` +
        'llegan vacías, esta orden no lo da por bueno con ninguna opción: hace falta leerlas por ' +
        'la red o un cambio de código que alguien revise',
    )
  }

  const nombre = (p: PaginaEiel) => `${p.tabla}-${p.fase}`
  const vacias = paginas.filter((p) => !conDatos(p)).map(nombre)
  const sinDeclarar = vacias.filter((v) => !declaradas.includes(v))
  if (sinDeclarar.length) {
    throw new Error(
      `[eiel] ${sinDeclarar.map((v) => `${v}.json`).join(', ')}: respuesta vacía sin declarar. ` +
        'Una vacía no dice de qué municipio ni de qué fase es: vuelve a pedirla, y sólo si la ' +
        'página la devuelve así, decláralo con --vacias',
    )
  }
  const conFilas = declaradas.filter((v) => !vacias.includes(v))
  if (conFilas.length) {
    throw new Error(`[eiel] --vacias: ${conFilas.join(', ')} trae datos, no está vacía`)
  }
}

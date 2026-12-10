/**
 * Procesos selectivos del Ayuntamiento → public/data/procesos-selectivos.json.
 *
 * La lista corta el texto de cada enlace a 80 caracteres con «…». Para cada
 * enlace cortado se pide la página del proceso, con pausa, y se toma su título
 * entero (`completaTitulo`). Si la página falla, se reutiliza el título entero
 * de la instantánea anterior para esa misma URL; si no lo hay, se queda el
 * cortado. El recuento dice cuántos se hicieron de cada manera.
 *
 * Una lista sin procesos no se escribe (`exigeProcesos`): el raspado falla y
 * la instantánea anterior sigue publicada.
 *
 * EL PLAZO DE SOLICITUDES (`plazoSolicitudes`, src/scraper/plazo-solicitudes.ts).
 * Después de los títulos se lee la página de cada proceso y los PDF que enlaza
 * (con caché en `.cache/procesos-pdf/`), y se recorren los sumarios del BOE
 * desde el último día recorrido (caché en `.cache/boe-sumarios/`). El registro
 * de los anuncios del BOE ya leídos vive en la propia instantánea (`boe`): el
 * sumario es diario y una ventana rodante olvidaría las convocatorias viejas.
 * La primera vez, o para rellenar un hueco: `-- --boe-desde AAAA-MM-DD`.
 *
 * Usage: npm run scrape:procesos-selectivos [-- --boe-desde 2022-10-01]
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseProcesosList,
  exigeProcesos,
  estaCortado,
  tituloDePagina,
  completaTitulo,
  classify,
  type ProcesoSelectivo,
} from '../src/scraper/procesos-selectivos'
import {
  fetchProcesosHtml,
  fetchPaginaDeProceso,
  PROCESOS_URL,
} from '../src/scraper/procesos-selectivos-fetch'
import {
  casaPlazos,
  citasDelBop,
  enlacesPdf,
  esConvocatoriaEnElSumario,
  exigeTechoSinRegla,
  parseAnuncioBoe,
  parseAnuncioBop,
  textoDePagina,
  MOTIVOS_SIN_PLAZO,
  type AnuncioBoe,
  type AnuncioBop,
  type CitaBop,
  type MotivoSinPlazo,
  type PlazoSolicitudes,
  type ProcesoParaCasar,
} from '../src/scraper/plazo-solicitudes'
import { diaDelBoe, textoDePdf, xmlDelBoe } from '../src/scraper/plazo-solicitudes-fetch'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(RAIZ, 'public/data/procesos-selectivos.json')
const CACHE = join(RAIZ, '.cache')
/** Sin historial ni `--boe-desde`, cuántos días atrás se mira el BOE. */
const DIAS_BOE_POR_DEFECTO = 45
/** Tope de días por pasada: un recorrido más largo se pide a mano. */
const TOPE_DIAS_BOE = 2000
const PAUSA_MS = 1500
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type ProcesoPublicado = ProcesoSelectivo & { plazoSolicitudes: PlazoSolicitudes | null }

/** El registro de lo que ya se ha mirado en el BOE, que viaja en la instantánea. */
interface RegistroBoe {
  /** Primer y último día recorridos. Los fallidos van aparte y se reintentan. */
  recorridoDesde: string | null
  recorridoHasta: string | null
  diasFallidos: string[]
  anuncios: AnuncioBoe[]
}

interface Anterior {
  titulos: Map<string, ProcesoSelectivo>
  plazos: Map<string, PlazoSolicitudes | null>
  boe: RegistroBoe | null
}

/** Lo que la instantánea anterior puede prestar: títulos, plazos y el registro del BOE. */
async function anterior(): Promise<Anterior> {
  const out: Anterior = { titulos: new Map(), plazos: new Map(), boe: null }
  if (!existsSync(OUT)) return out
  try {
    const snap = JSON.parse(await readFile(OUT, 'utf8')) as {
      procesos?: Partial<ProcesoPublicado>[]
      boe?: RegistroBoe
    }
    for (const p of snap.procesos || []) {
      if (!p.url) continue
      if (p.tituloDe === 'pagina') out.titulos.set(p.url, p as ProcesoSelectivo)
      if ('plazoSolicitudes' in p) out.plazos.set(p.url, p.plazoSolicitudes ?? null)
    }
    if (snap.boe && Array.isArray(snap.boe.anuncios)) out.boe = snap.boe
  } catch {
    // Una instantánea ilegible no tiene nada que prestar.
  }
  return out
}

/** El día de hoy en la sede (Europe/Madrid), AAAA-MM-DD. */
function hoyEnLaSede(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
}

const sumaDias = (dia: string, n: number) =>
  new Date(Date.parse(dia) + n * 86_400_000).toISOString().slice(0, 10)

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre)
  return i >= 0 ? process.argv[i + 1] : undefined
}

/**
 * Recorre los sumarios del BOE que faltan y añade al registro los anuncios de
 * convocatoria nuevos. Devuelve el registro y la cuenta de lo hecho: días
 * pedidos, leídos, sin sumario y fallidos por separado.
 */
async function recorreBoe(previo: RegistroBoe | null, hoy: string) {
  const desdeArg = argumento('--boe-desde')
  if (desdeArg && !/^\d{4}-\d{2}-\d{2}$/.test(desdeArg))
    throw new Error(`--boe-desde: «${desdeArg}» no es AAAA-MM-DD`)
  // Se repasan los tres últimos días ya recorridos: el de hoy no se guarda en
  // caché y puede haber cambiado.
  const desde =
    desdeArg ??
    (previo?.recorridoHasta
      ? sumaDias(previo.recorridoHasta, -3)
      : sumaDias(hoy, -DIAS_BOE_POR_DEFECTO))
  const dias = new Set<string>(previo?.diasFallidos ?? [])
  for (let d = desde, i = 0; d <= hoy; d = sumaDias(d, 1), i++) {
    if (i >= TOPE_DIAS_BOE)
      throw new Error(`BOE: más de ${TOPE_DIAS_BOE} días desde ${desde}; pídelo por tramos`)
    dias.add(d)
  }
  // Los anuncios ya registrados se vuelven a leer de su XML (en caché, o pedido
  // otra vez): un arreglo del lector tiene que llegar también a los viejos. Si
  // el XML no llega, se queda la lectura anterior y se cuenta.
  const anuncios = new Map<string, AnuncioBoe>()
  let releidos = 0
  let sinReleer = 0
  for (const a of previo?.anuncios ?? []) {
    const x = await xmlDelBoe(a.id, CACHE)
    if ('error' in x) {
      sinReleer++
      anuncios.set(a.id, a)
      continue
    }
    anuncios.set(a.id, parseAnuncioBoe(x.xml))
    releidos++
  }
  const cuenta = {
    pedidos: dias.size,
    leidos: 0,
    deCache: 0,
    sinSumario: 0,
    fallidos: 0,
    nuevos: 0,
    releidos,
    sinReleer,
  }
  const fallidos: string[] = []
  for (const dia of [...dias].sort()) {
    const r = await diaDelBoe(dia, CACHE, hoy)
    if (r.estado === 'fallido') {
      cuenta.fallidos++
      fallidos.push(dia)
      console.warn(`[procesos] BOE ${dia}: ${r.error}`)
      continue
    }
    if (r.estado === 'sin-sumario') {
      cuenta.sinSumario++
      continue
    }
    cuenta.leidos++
    if (r.deCache) cuenta.deCache++
    let diaCompleto = true
    for (const fila of r.filas.filter(esConvocatoriaEnElSumario)) {
      if (anuncios.has(fila.identificador)) continue
      const x = await xmlDelBoe(fila.identificador, CACHE)
      if ('error' in x) {
        console.warn(`[procesos] BOE ${fila.identificador}: ${x.error}`)
        diaCompleto = false
        continue
      }
      const a = parseAnuncioBoe(x.xml)
      if (a.seccion !== 'II.B') continue
      anuncios.set(a.id, a)
      cuenta.nuevos++
    }
    if (!diaCompleto) {
      cuenta.fallidos++
      fallidos.push(dia)
    }
  }
  const recorridoDesde = [previo?.recorridoDesde, desde].filter(Boolean).sort()[0] ?? desde
  const registro: RegistroBoe = {
    recorridoDesde,
    recorridoHasta: hoy,
    diasFallidos: fallidos,
    anuncios: [...anuncios.values()].sort((a, b) =>
      b.fechaPublicacion.localeCompare(a.fechaPublicacion),
    ),
  }
  return { registro, cuenta }
}

async function main() {
  const html = await fetchProcesosHtml()
  if (!html) throw new Error('procesos-selectivos: list page fetch failed')
  const lista = exigeProcesos(parseProcesosList(html))
  const previa = await anterior()
  const anteriores = previa.titulos
  const hoy = hoyEnLaSede()
  /** El HTML de cada página de proceso ya pedida, por URL; o su error. */
  const paginas = new Map<string, { html: string } | { error: string }>()

  const sinCompletar: { id: string; url: string; motivo: string }[] = []
  let enteros = 0
  let completados = 0
  let reutilizados = 0
  const procesos: ProcesoSelectivo[] = []
  for (const p of lista) {
    if (!estaCortado(p.titulo)) {
      enteros++
      procesos.push(p)
      continue
    }
    await sleep(PAUSA_MS)
    const pagina = await fetchPaginaDeProceso(p.url)
    paginas.set(p.url, pagina)
    if ('error' in pagina) {
      const anterior = anteriores.get(p.url)
      if (anterior) {
        reutilizados++
        procesos.push({
          ...p,
          titulo: anterior.titulo,
          tipo: classify(anterior.titulo),
          tituloDe: 'pagina',
        })
      } else {
        sinCompletar.push({ id: p.id, url: p.url, motivo: pagina.error })
        procesos.push(p)
      }
      console.warn(
        `[procesos] página ${p.url} falló (${pagina.error}) — ${anterior ? 'título anterior' : 'se queda cortado'}`,
      )
      continue
    }
    const r = completaTitulo(p, tituloDePagina(pagina.html))
    if (r.resultado === 'completado') completados++
    else sinCompletar.push({ id: p.id, url: p.url, motivo: r.resultado })
    procesos.push(r.proceso)
  }

  const cortados = lista.length - enteros

  // ── El plazo de solicitudes ────────────────────────────────────────────────
  const paraCasar: ProcesoParaCasar[] = []
  const paginasFallidas: { url: string; motivo: string }[] = []
  const pdfs = {
    enlazados: 0,
    leidos: 0,
    deCache: 0,
    fallidos: [] as { url: string; motivo: string }[],
  }
  for (const p of procesos) {
    let pagina = paginas.get(p.url)
    if (!pagina) {
      await sleep(PAUSA_MS)
      pagina = await fetchPaginaDeProceso(p.url)
      paginas.set(p.url, pagina)
    }
    if ('error' in pagina) {
      paginasFallidas.push({ url: p.url, motivo: pagina.error })
      continue
    }
    const citas: CitaBop[] = citasDelBop(textoDePagina(pagina.html))
    const anunciosBop: AnuncioBop[] = []
    for (const url of enlacesPdf(pagina.html)) {
      pdfs.enlazados++
      const r = await textoDePdf(url, CACHE)
      if ('error' in r) {
        pdfs.fallidos.push({ url, motivo: r.error })
        continue
      }
      pdfs.leidos++
      if (r.deCache) pdfs.deCache++
      citas.push(...citasDelBop(r.texto))
      const bop = parseAnuncioBop(r.texto)
      if (bop) {
        anunciosBop.push(bop)
        // El BOP que la propia página enlaza también es una cita suya.
        citas.push({ numero: bop.numero, fecha: bop.fecha })
      }
    }
    paraCasar.push({ id: p.url, citasBop: citas, anunciosBop })
  }

  const { registro: boe, cuenta: cuentaBoe } = await recorreBoe(previa.boe, hoy)
  // Un lector que ya no ve la regla no publica «no hemos localizado su plazo»
  // en todos los procesos: falla, y queda la instantánea anterior.
  exigeTechoSinRegla(boe.anuncios)
  const casados = casaPlazos(paraCasar, boe.anuncios)

  const sinPlazo = Object.fromEntries(MOTIVOS_SIN_PLAZO.map((m) => [m, 0])) as Record<
    MotivoSinPlazo,
    number
  >
  let conPlazo = 0
  let sinCalendario = 0
  let plazosReutilizados = 0
  const publicados: ProcesoPublicado[] = procesos.map((p) => {
    const c = casados.get(p.url)
    if (!c) {
      // Su página falló: el plazo de la instantánea anterior, si lo había.
      const previo = previa.plazos.get(p.url) ?? null
      if (previo) plazosReutilizados++
      return { ...p, plazoSolicitudes: previo }
    }
    if (c.plazo) {
      conPlazo++
      if (c.plazo.hasta === null) sinCalendario++
    } else sinPlazo[c.motivo]++
    return { ...p, plazoSolicitudes: c.plazo }
  })

  await mkdir(dirname(OUT), { recursive: true })
  await writeFile(
    OUT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: PROCESOS_URL,
        // Lo que se hizo con cada título, por separado: un enlace cortado que
        // no se completó no se cuenta como hecho.
        titulos: { enteros, cortados, completados, reutilizados, sinCompletar },
        // Lo que se hizo para el plazo, por separado: una página o un PDF que
        // fallaron no son «sin plazo publicado».
        plazos: {
          conPlazo,
          sinCalendario,
          sinPlazo,
          reutilizados: plazosReutilizados,
          paginasFallidas,
          pdfs,
          boe: cuentaBoe,
        },
        procesos: publicados,
        boe,
      },
      null,
      2,
    ),
  )
  console.log(
    `wrote ${procesos.length} procesos selectivos — títulos: ${enteros} enteros en la lista, ${cortados} cortados (${completados} completados de su página, ${reutilizados} del raspado anterior, ${sinCompletar.length} siguen cortados)`,
  )
  console.log(
    `plazos: ${conPlazo} con plazo (${sinCalendario} sin calendario del año), sin plazo ${JSON.stringify(sinPlazo)}, ${plazosReutilizados} del raspado anterior; páginas fallidas ${paginasFallidas.length}; PDF ${pdfs.leidos}/${pdfs.enlazados} leídos (${pdfs.deCache} de caché, ${pdfs.fallidos.length} fallidos); BOE ${JSON.stringify(cuentaBoe)}, ${boe.anuncios.length} anuncios en el registro`,
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

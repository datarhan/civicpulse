import { retenerLiterales } from './src/scraper/literales-retenidos'
import { filasQueNombranUnEscano, retenerGruposDeUnEscano } from './src/scraper/grupos-retenidos'
import { oneSeatBlocsOf } from './src/scraper/corporation-seats'
import { citaRetenida } from './src/lib/cita-retenida.js'
import { aCsv, filasDe } from './src/lib/csv-datos.js'
import { FICHAS } from './src/lib/catalogo-datos.js'
import { ciudadIaVisible, FICHEROS_IA } from './src/lib/ciudad-ia-visible.js'

/**
 * Ficheros que viven bajo `public/` y NO deben desplegarse.
 *
 * «Todo lo que está bajo `public/` se publica» es la regla, y estos son los
 * artefactos que la incumplirían: los lee la máquina del curador —las CLIs de
 * `promote-claim`, `auto-curate-findings`, `verify:pleno-claims`— y tienen que
 * seguir donde están, pero un lector no debe poder descargarlos.
 *
 * Mover el corpus fuera de `public/` sería más limpio y toca ~20 guiones y ~12
 * pruebas; hasta que eso se haga, quien garantiza la regla es esta lista más
 * el complemento de `vite.config.js` que la aplica sobre `dist/`.
 *
 * ---
 *
 * Ya existía un control con esta intención y no funcionaba. `.vercelignore`
 * nombraba estos dos mismos ficheros, con un comentario explicando que así el
 * verbatim de acusaciones sin fundar «nunca es accesible desde el sitio vivo».
 * El 2026-09-03 los dos se descargaban de producción: 9,5 MB y 6,5 MB, con
 * 2.255 y 2.256 `acusacion_publica` dentro, de las cuales 172 atribuidas a un
 * grupo de un solo escaño —que, como dice `/metodologia`, señala a esa persona.
 *
 * El fallo es de mecanismo, no de intención: el despliegue hace
 * `vercel build` + `vercel deploy --prebuilt`, así que sube la SALIDA de la
 * compilación, y Vite copia `public/*` dentro de `dist/*`. Los patrones de
 * `.vercelignore` apuntan a `public/…`, que no es lo que se sube. Por eso
 * `pleno-claims-verified-base.json` sí estaba a salvo: lo protegía
 * `.gitignore`, que impide que llegue al checkout, no `.vercelignore`.
 *
 * La lección que fija esta lista: el único denominador honesto es el
 * artefacto construido. `tests/publication-denylist.test.ts` lo comprueba
 * sobre `dist/`.
 *
 * ---
 *
 * La lección no bastó: la prueba miraba sólo lo que la lista nombra, y la guarda
 * derivada sólo lo que acababa en `.json`. El 01-11-2026 el sitio servía
 * `pleno-claims-verified-base.json.bak-1004` y `.bak-pre315`, dos copias de ese
 * mismo corpus sin puerta (7.564 y 7.819 filas), que un `cp` de seguridad dejó en
 * `public/data/` y el `git add -- public/data` del cron de /hallazgos comiteó el
 * 12 y el 15-10. Cada fila llevaba la marca; nadie la leyó, porque un nombre que
 * no acaba en `.json` no llegaba a juzgarse. Por eso ahora se juzgan los bytes de
 * toda hoja de `dist/data`, y lo que no se puede juzgar tumba la compilación
 * (`textoDeHoja`). Salió al medir una frase de `/metodologia`, no por ninguna
 * comprobación: `SIN_DIST` saltaba estas pruebas en la CI, que no compilaba en el
 * trabajo que corre vitest.
 *
 * ---
 *
 * Y un nivel más abajo, un CAMPO: `pleno-findings.json` no se puede quitar
 * entero —las páginas de hallazgos lo necesitan—, pero hasta el 28-09-2026
 * servía el literal de cada cita que la puerta editorial retiene, mientras la
 * página pintaba en su lugar el hueco «Literal retenido». Y hasta el 30-09-2026
 * su bitácora de correcciones servía a qué grupo de un solo escaño —a qué
 * concejal— se había atribuido lo que una persona retiró después.
 * `servirHallazgosEnDist`, abajo, reescribe la copia de `dist/` sin lo uno ni lo
 * otro; la del repositorio los conserva, y el repositorio es público. Las
 * historias están en `src/scraper/literales-retenidos.ts` y
 * `src/scraper/grupos-retenidos.ts`.
 *
 * @type {readonly string[]}
 */
export const PUBLICATION_DENYLIST = Object.freeze([
  // Corpus verificado SIN la puerta editorial (`claim-public-gate.ts`). Los
  // trozos que sí se sirven, bajo `public/data/pleno-claims/`, salen de aquí
  // ya filtrados: éste es su entrada, no su salida.
  'public/data/pleno-claims-verified.json',
  // Extracción en crudo, anterior a cualquier verificación. Cada fila lleva
  // `requiresHumanApproval: true` y ninguna ha sido revisada.
  'public/data/pleno-claims-suggestions.json',
  // Registro de decisiones sobre los veredictos (`verified-merge.ts`). Sus
  // motivos citan a veces trozos de declaraciones que la puerta editorial no
  // enseña, y un trozo suelto puede decir lo contrario que la frase entera. Se
  // sirvió hasta finales de diciembre de 2026 sin que lo pidiera ninguna página.
  // No lleva la marca de borrador, así que `repartir` no lo ve: lo retira este
  // renglón.
  'public/data/pleno-claims-overlay.json',
])

/**
 * ¿Lleva este fichero filas que esperan la firma de una persona?
 *
 * `requiresHumanApproval: true` es la marca que ya escribe todo el que produce
 * una sugerencia. Se lee del texto en crudo a propósito: un fichero de 9 MB no
 * hace falta parsearlo para saber que la lleva.
 */
export function esBorrador(texto) {
  return /"requiresHumanApproval"\s*:\s*true/.test(texto)
}

/** Los binarios que se sirven a propósito. Otro formato tumba la compilación: se añade aquí. */
const FIRMAS_DE_BINARIO = [
  [0xff, 0xd8, 0xff], // JPEG
  [0x89, 0x50, 0x4e, 0x47], // PNG
  [0x43, 0x50, 0x43, 0x47], // la ciudad gemela: src/ciudad/formato.ts
]

/**
 * Lo que se puede leer de una hoja: sus bytes como texto, o `null` si no se puede
 * saber qué lleva, que es la cuarta suerte de `repartir`.
 *
 * En latin1 porque la marca es ASCII y latin1 ni falla ni sustituye nada: una
 * codificación rara se juzga igual. Un byte nulo delata lo que no es texto. Si es
 * uno de los binarios de arriba, se busca la marca en sus bytes y ya está; si no —un comprimido, un
 * UTF-16—, no encontrarla no diría nada, y darlo por limpio sería publicarlo sin
 * mirar.
 */
export function textoDeHoja(bytes) {
  const esConocido = FIRMAS_DE_BINARIO.some((firma) => firma.every((b, i) => bytes[i] === b))
  return bytes.includes(0) && !esConocido ? null : bytes.toString('latin1')
}

/**
 * Las rutas `/data/…` que pide el NAVEGADOR, leídas del código del front.
 *
 * Dos cosas que NO cuentan como pedir, y las dos han costado algo aquí:
 *
 *  · Una mención en prosa. `Metodologia.jsx` escribe
 *    `<code>pleno-claims-verified.json</code>` para explicar la tubería. Tomar
 *    eso por una petición dejaría 9 MB de acusaciones sin puerta editorial
 *    descargándose del sitio. Por eso se exige la comilla y el prefijo `/data/`.
 *  · Una línea de comentario. Es el mismo defecto que `route-graph.ts` ya pagó
 *    —leer prosa como declaración le daba a `padron.json` 34 rutas en vez de 2—
 *    y que el despiece volvió a pagar con `scrape:coste-efectivo`.
 *
 * De una plantilla —`` `/data/pleno-claims/${id}.json` ``— se queda el prefijo
 * hasta la última barra: qué hoja pide no se deriva, el directorio sí.
 */
export function referenciasDelNavegador(textos) {
  const out = new Set()
  for (const texto of textos) {
    const vivo = texto
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*)/.test(l))
      .join('\n')
    // Una plantilla corta sola en `${`, así que `/data/pleno-claims/${id}.json`
    // deja `/data/pleno-claims/` y una ruta plana se queda entera.
    for (const m of vivo.matchAll(/['"`]\/data\/([A-Za-z0-9_./-]*)/g)) {
      const resto = m[1]
      // `/data/` a secas sale de `/data/${p.chunkPath}`, con la ruta entera en
      // el dato. No dice nada de ningún fichero, y metido en el conjunto casa
      // con TODOS: medido construyendo, la guarda quitaba 2 en vez de 6 y daba
      // los otros 4 por servidos.
      if (resto === '') continue
      out.add(`/data/${resto}`)
      // Un fichero nombrado dentro de un directorio deja servido el directorio.
      // `usePlenoClaims` pide `/data/pleno-claims/index.json` y luego las hojas
      // que ese manifiesto liste: sin esto, quitar una línea del hook haría que
      // la guarda borrase los 23 trozos publicados sin que nadie lo pidiera.
      const barra = resto.lastIndexOf('/')
      if (barra > 0) out.add(`/data/${resto.slice(0, barra + 1)}`)
    }
  }
  return out
}

/**
 * Lo que el front pide de un directorio: `/data/pleno-claims/*.json`,
 * `/data/pleno-transcripts/*.txt`, `/data/souls/*.md`. Un directorio servido no
 * avala lo que caiga al lado: `1080zow.json.bak-1004` no lo pide nadie.
 */
const PEDIDO_DE_UN_DIRECTORIO = /\.(json|txt|md)$/

/**
 * El reparto en CUATRO suertes: denegadas, servidas, limpias e ilegibles.
 *
 * La cuarta es la que importa. Un fichero que no se pudo leer no lleva «nada»:
 * lleva algo que no se ha mirado, y es exactamente el que seguiría
 * publicándose. Doblarlo con «limpias» es el `r?.findings ?? []` de siempre.
 */
export function repartir({ hojas, referencias }) {
  const denegar = []
  const servidas = []
  const limpias = []
  const ilegibles = []
  const pide = (rel) => {
    const url = `/${rel}`
    for (const r of referencias) {
      if (r === url) return true
      if (r.endsWith('/') && url.startsWith(r) && PEDIDO_DE_UN_DIRECTORIO.test(url)) return true
    }
    return false
  }
  for (const { rel, texto } of hojas) {
    if (texto === null || texto === undefined) {
      ilegibles.push(rel)
      continue
    }
    if (!esBorrador(texto)) {
      limpias.push(rel)
      continue
    }
    if (pide(rel)) servidas.push(rel)
    else denegar.push(rel)
  }
  return { denegar, servidas, limpias, ilegibles }
}

/**
 * La copia servida de `pleno-findings.json`, entera: lo que no debe servirse,
 * retirado en este orden. Pura, para que la compilación y las pruebas
 * construyan exactamente la misma.
 *
 *  · El literal de cada cita que la puerta editorial retiene
 *    (`retenerLiterales`, src/scraper/literales-retenidos.ts).
 *  · La versión de cada fila de bitácora que nombraba a un grupo de un solo
 *    escaño (`retenerGruposDeUnEscano`, src/scraper/grupos-retenidos.ts), con la
 *    composición que da `officials.json`.
 *
 * Las dos fallan cerradas: sin la procedencia no se sabe qué literal retener, y
 * sin la composición no se sabe qué grupo nombra a una persona.
 */
export function copiaServidaDeHallazgos(fuente, procedencia, officials) {
  const literales = retenerLiterales(fuente, procedencia)
  const unEscano = oneSeatBlocsOf(officials)
  const grupos = retenerGruposDeUnEscano(literales.snapshot, unEscano)
  return {
    snapshot: grupos.snapshot,
    stats: { literales: literales.stats, grupos: grupos.stats },
    unEscano,
  }
}

/**
 * Quita de la salida la ciudad con IA, salvo que el interruptor esté puesto y conste que no
 * hay veda electoral. Mira el `promises.json` de la propia salida, el que leerá la página.
 */
export async function retirarCiudadIaEnDist(dirDatos, interruptor, ahora = new Date()) {
  const { readFile, rm } = await import('node:fs/promises')
  const { join } = await import('node:path')
  let promesas
  try {
    promesas = JSON.parse(await readFile(join(dirDatos, 'promises.json'), 'utf8'))
  } catch {
    // Sin poder leerlo no se sabe si hay veda, y se retira.
  }
  const visible = interruptor === 'true' && ciudadIaVisible(promesas, ahora)
  console.log(
    `[publication-guard] ciudad con IA: interruptor ${interruptor === 'true' ? 'puesto' : 'quitado'}, ` +
      `${visible ? 'se sirve' : 'no se sirve'}`,
  )
  if (visible) return []
  for (const f of FICHEROS_IA) {
    try {
      await rm(join(dirDatos, f), { force: true })
    } catch (err) {
      throw new Error(`[publication-guard] no se pudo retirar ${f}: ${err.message}`, { cause: err })
    }
  }
  return [...FICHEROS_IA]
}

/**
 * Escribe en `dist/` la copia servida de `pleno-findings.json`
 * (`copiaServidaDeHallazgos`, arriba, cuenta qué se retira).
 *
 * Cuatro suertes, y ninguna se dobla con otra:
 *
 *  · Sin `pleno-findings.json` en `dist/`, no hay nada que servir: se dice y se
 *    sigue.
 *  · Sin procedencia legible, NO se sabe qué literal retener, y la compilación
 *    se cae. Seguir sería desplegar el fichero entero, que es la avería que
 *    esto cierra.
 *  · Sin `officials.json` legible o sin composición, NO se sabe qué grupo tiene
 *    un solo escaño, y la compilación se cae por lo mismo.
 *  · Escrita la copia, se RELEE del disco y se comprueba cita por cita y fila
 *    por fila: lo que se despliega es el fichero, no el objeto en memoria.
 *
 * Lee la procedencia y la composición SERVIDAS, no las de `public/`: son las
 * que usa la página, así que retener y pintar no pueden discrepar.
 */
export async function servirHallazgosEnDist(dirDatos) {
  const { readFile, writeFile } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const rutaHallazgos = join(dirDatos, 'pleno-findings.json')
  const rutaProcedencia = join(dirDatos, 'finding-quote-provenance.json')
  const rutaOfficials = join(dirDatos, 'officials.json')

  let texto
  try {
    texto = await readFile(rutaHallazgos, 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.log('[publication-guard] pleno-findings.json no estaba: nada que retener')
      return null
    }
    throw new Error(`[publication-guard] no se pudo leer ${rutaHallazgos}: ${err.message}`)
  }
  let procedencia
  try {
    procedencia = JSON.parse(await readFile(rutaProcedencia, 'utf8'))
  } catch (err) {
    throw new Error(
      `[publication-guard] sin finding-quote-provenance.json legible no se sabe qué literal ` +
        `retener (${err.message}), y desplegar pleno-findings.json entero es publicarlos todos`,
    )
  }
  let officials
  try {
    officials = JSON.parse(await readFile(rutaOfficials, 'utf8'))
  } catch (err) {
    throw new Error(
      `[publication-guard] sin officials.json legible no se sabe qué grupo tiene un solo ` +
        `escaño (${err.message}), y desplegar la bitácora entera es volver a nombrarlos`,
    )
  }

  const { snapshot, stats, unEscano } = copiaServidaDeHallazgos(
    JSON.parse(texto),
    procedencia,
    officials,
  )
  await writeFile(rutaHallazgos, `${JSON.stringify(snapshot, null, 2)}\n`)

  const escrito = JSON.parse(await readFile(rutaHallazgos, 'utf8'))
  const conTexto = []
  for (const f of escrito.items ?? []) {
    ;(f.quotes ?? []).forEach((q, i) => {
      const retenida = citaRetenida(procedencia.quotes?.[f.id]?.[i], q)
      if (retenida && q?.text != null) conTexto.push(`${f.id}#${i}`)
    })
  }
  const conGrupo = filasQueNombranUnEscano(escrito, unEscano)
  const { literales, grupos } = stats
  console.log(
    `[publication-guard] pleno-findings.json: ${literales.citasRetenidas} cita(s) sin su literal · ` +
      `${literales.filasDeBitacora} fila(s) de bitácora en huella · ` +
      `${literales.citasSinPuerta} cita(s) sin puerta · ${literales.filasHuerfanas} fila(s) huérfana(s)`,
  )
  console.log(
    `[publication-guard] pleno-findings.json: ${grupos.versiones} versión(es) que nombraban a un ` +
      `grupo de un solo escaño (${unEscano.join(', ') || 'ninguno hoy'}) sin reproducir, en ` +
      `${grupos.filasDeBitacora} fila(s) de bitácora`,
  )
  if (conTexto.length) {
    throw new Error(
      `[publication-guard] ${rutaHallazgos} sigue sirviendo el literal de ` +
        `${conTexto.length} cita(s) retenida(s): ${conTexto.join(', ')}`,
    )
  }
  if (conGrupo.length) {
    throw new Error(
      `[publication-guard] ${rutaHallazgos} sigue nombrando a un grupo de un solo ` +
        `escaño en ${conGrupo.length} lado(s) de su bitácora: ${conGrupo.join(', ')}`,
    )
  }
  return stats
}

/**
 * Complemento de Vite que aplica la lista sobre la salida (`dist/`) al terminar
 * la compilación, que es el momento en que ya se ha copiado `public/` entero.
 *
 * Informa de las tres suertes por separado —quitado / no estaba / no se pudo—
 * en vez de callar. Un fichero que no estaba es lo normal cuando además está
 * en `.gitignore`; un borrado que falla NO puede pasar por «ya no estaba»,
 * porque es exactamente el caso en que el fichero sigue publicándose. Doblar
 * las tres en un silencio es la avería que esta lista existe para cerrar.
 *
 * La salida es la que resolvió Vite (`build.outDir` contra `root`), no `dist/`
 * escrito a mano. Hasta el 26-10-2026 lo era, y un `vite build --outDir X`
 * dejaba en X los literales retenidos y los borradores de la lista, mientras
 * la guarda volvía a retener el `dist/` ya servido (huellas de huellas).
 * `tests/publication-guard-outdir.test.ts` lo fija.
 */
/**
 * El CSV de cada fichero del catálogo de /datos que tiene una lista de filas
 * (`tabla` en src/lib/catalogo-datos.js), al lado de su JSON en `dist/data`.
 *
 * Es lo último del build: después de retirar lo que no se sirve y de reescribir
 * la copia servida de los hallazgos. Así el CSV sale de lo que de verdad se
 * sirve, no de `public/`, que todavía lleva lo que la guarda retiene.
 *
 *  · Un fichero que la guarda retiró no tiene CSV, y se dice (`sinJson`).
 *  · Un fichero con una fila sin firmar tumba la compilación: la guarda
 *    reconoce un borrador por `"requiresHumanApproval": true` en los bytes, y
 *    en el CSV esa marca quedaría como un `true` suelto que ya no ve.
 *  · Si la lista que promete la tabla ya no es una lista, también se cae: la
 *    página enlazaría un CSV que no existe.
 *
 * @param {string} dirDatos
 * @param {Record<string, { tabla?: string }>} [fichas]
 */
export async function escribirCsvEnDist(dirDatos, fichas = FICHAS) {
  const { readFile, writeFile } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const escritos = []
  const sinJson = []
  for (const [ruta, f] of Object.entries(fichas)) {
    if (!f.tabla) continue
    const nombre = ruta.replace(/^\/data\//, '')
    let texto
    try {
      texto = await readFile(join(dirDatos, nombre), 'utf8')
    } catch (err) {
      // Sólo «no está», que es lo que deja la guarda al retirarlo. Cualquier
      // otro fallo es un fichero que no se ha podido mirar, y no se calla.
      if (err && err.code === 'ENOENT') {
        sinJson.push(nombre)
        continue
      }
      throw err
    }
    if (esBorrador(texto)) {
      throw new Error(`[csv] ${nombre} lleva filas sin firmar: no se convierte a CSV`)
    }
    const filas = filasDe(JSON.parse(texto), f.tabla)
    if (!filas) throw new Error(`[csv] en ${nombre}, «${f.tabla}» no es una lista`)
    const csv = nombre.replace(/\.json$/, '.csv')
    await writeFile(join(dirDatos, csv), aCsv(filas))
    escritos.push(csv)
  }
  return { escritos, sinJson }
}

export function vitePublicationGuard() {
  /** @type {{ root: string, outDir: string, ciudadIa?: string } | null} */
  let deVite = null
  return {
    name: 'civicpulse:publication-guard',
    apply: 'build',
    configResolved(config) {
      deVite = {
        root: config.root,
        outDir: config.build.outDir,
        ciudadIa: config.env?.VITE_ENABLE_CIUDAD_IA,
      }
    },
    closeBundle: {
      // `sequential` + `order: post`: cualquier otro complemento que escriba
      // en la salida lo hace antes que esto, así que nada puede reponer un
      // fichero después de que lo hayamos quitado.
      sequential: true,
      order: 'post',
      async handler() {
        const { rm, stat } = await import('node:fs/promises')
        const { resolve, dirname } = await import('node:path')
        const { fileURLToPath } = await import('node:url')
        // `root` es el repositorio, de donde se lee el código del front;
        // `salida`, donde escribió Vite. Sin `configResolved` no se sabe dónde
        // escribió, y suponer `dist/` es la avería de antes: se cae.
        const root = dirname(fileURLToPath(import.meta.url))
        if (!deVite) {
          throw new Error('[publication-guard] Vite no dio su configuración: no se sabe qué juzgar')
        }
        const salida = resolve(deVite.root, deVite.outDir)

        const { readdir, readFile } = await import('node:fs/promises')
        const { join, relative } = await import('node:path')

        // Lo que pide el navegador, del código que corre EN el navegador.
        // `src/scraper/` queda fuera a propósito: es código de tubería, se
        // ejecuta en Node y nombrar un fichero ahí no lo hace descargable.
        const textos = []
        for (const carpeta of ['src/hooks', 'src/pages', 'src/components', 'src/lib']) {
          const base = resolve(root, carpeta)
          const anda = async (d) => {
            let entradas
            try {
              entradas = await readdir(d, { withFileTypes: true })
            } catch {
              return
            }
            for (const e of entradas) {
              const p = join(d, e.name)
              if (e.isDirectory()) await anda(p)
              else if (/\.(jsx?|tsx?)$/.test(e.name)) textos.push(await readFile(p, 'utf8'))
            }
          }
          await anda(base)
        }
        const referencias = referenciasDelNavegador(textos)

        // Las hojas del artefacto, que es el único denominador honesto: todas,
        // se llamen como se llamen. Un directorio que no abre, o un `data/` que
        // no existe, es una hoja sin juzgar: cero hojas no es «no había nada».
        const hojas = []
        const andaDatos = async (d) => {
          let entradas
          try {
            entradas = await readdir(d, { withFileTypes: true })
          } catch {
            hojas.push({ rel: relative(salida, d), texto: null })
            return
          }
          for (const e of entradas) {
            const p = join(d, e.name)
            if (e.isDirectory()) {
              await andaDatos(p)
              continue
            }
            const rel = relative(salida, p)
            try {
              hojas.push({ rel, texto: textoDeHoja(await readFile(p)) })
            } catch {
              hojas.push({ rel, texto: null })
            }
          }
        }
        await andaDatos(resolve(salida, 'data'))

        const reparto = repartir({ hojas, referencias })
        const derivadas = reparto.denegar.map((rel) => `public/${rel}`)
        const todas = [...new Set([...PUBLICATION_DENYLIST, ...derivadas])]

        const quitados = []
        const ausentes = []
        const fallidos = []
        for (const rel of todas) {
          const destino = resolve(salida, rel.replace(/^public\//, ''))
          try {
            await stat(destino)
          } catch {
            ausentes.push(rel)
            continue
          }
          try {
            await rm(destino, { force: true })
            quitados.push(rel)
          } catch (err) {
            fallidos.push(`${rel} (${err.message})`)
          }
        }

        console.log(
          `[publication-guard] ${hojas.length} hoja(s) juzgada(s) · ` +
            `${quitados.length} quitada(s) · ${ausentes.length} no estaba(n) · ` +
            `${reparto.servidas.length} con firma pendiente que una página SÍ pide · ` +
            `${fallidos.length} fallida(s) · ${reparto.ilegibles.length} ilegible(s)`,
        )
        for (const rel of quitados) console.log(`[publication-guard]   quitado ${rel}`)
        if (reparto.ilegibles.length) {
          // Un fichero que no se pudo leer es justo el que seguiría
          // publicándose. No puede pasar por «no llevaba nada».
          throw new Error(
            `[publication-guard] no se pudieron leer, o no son texto ni una imagen conocida, ` +
              `así que no se han juzgado: ${reparto.ilegibles.join(', ')}`,
          )
        }
        if (fallidos.length) {
          // Que la compilación termine bien dejando dentro un fichero que la
          // lista prohíbe es publicarlo. Se cae aquí.
          throw new Error(
            `[publication-guard] no se pudo retirar de ${salida}: ${fallidos.join(', ')}`,
          )
        }

        await retirarCiudadIaEnDist(resolve(salida, 'data'), deVite.ciudadIa)

        // Un fichero que sí se sirve, sin los campos que no deben servirse.
        await servirHallazgosEnDist(resolve(salida, 'data'))

        // Y el CSV del catálogo, de lo que queda servido: lo último.
        const csv = await escribirCsvEnDist(resolve(salida, 'data'))
        console.log(
          `[csv] ${csv.escritos.length} CSV escrito(s) junto a su JSON · ` +
            `${csv.sinJson.length} sin JSON servido, sin CSV` +
            (csv.sinJson.length ? `: ${csv.sinJson.join(', ')}` : ''),
        )
      },
    },
  }
}

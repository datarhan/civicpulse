/**
 * Would a reasonable reader conclude something from this page that the data
 * does not support?
 *
 * This is the one class of defect no deterministic check reached. The five
 * cross-checks answer "is the data right?"; none answers "does the page say
 * something true?". Those diverge constantly, and today every instance was
 * found by a person reading a rendered page rather than inspecting a snapshot:
 *
 *   · «Presup. 2025 €41,6M» beside «Contratos adj. €68,0M» — one annual, one a
 *     decade cumulative, so the pair invited the reader to conclude the town
 *     awards more than its whole budget.
 *   · «0 votaciones» on 54 sessions nobody had transcribed — asserting a pleno
 *     held no votes.
 *   · «El grupo Otro afirma…» beside a seat map showing Otro holds one seat,
 *     naming that councillor by elimination.
 *   · «hallazgos verificados manualmente» where 44 of 52 are machine-written.
 *   · «Sin lagunas detectadas» after examining zero candidates.
 *
 * Not one is a data error. Every snapshot behind them was correct. The defect
 * lives in the gap between a true number and the sentence wrapped around it,
 * and that gap is a language problem — which is the whole reason a model is the
 * right tool here, and the only place in this codebase where I would say so.
 *
 * Pure orchestration: the render and the model call are both injected.
 */

export interface SurfaceInput {
  /** Route under review, e.g. `/`. */
  route: string
  /** Visible text as a browser rendered it — NOT the JSX source. */
  renderedText: string
  /** Compact facts from the snapshots this route reads, for the model to check against. */
  facts: Record<string, unknown>
}

import { sha256Short } from './hash'

export interface ReaderFinding {
  /** Verbatim span from `renderedText`. Dropped if it is not literally present. */
  quote: string
  /** What a reader would wrongly conclude. */
  inference: string
  /** The fact that contradicts it, drawn from `facts`. */
  contradictedBy: string
  severity: 'misleading' | 'unclear'
}

export type ReaderCaller = (input: SurfaceInput) => Promise<ReaderFinding[] | null>

/**
 * Characters of rendered text handed to the model in one call.
 *
 * Not a page limit — a CALL limit. The caller splits and reviews every fragment;
 * see `chunkRenderedText`.
 *
 * El tamaño lo fija el VIGILANTE, no el modelo. `src/llm/client.ts` mata la
 * llamada a los 180 s, así que un fragmento que no quepa en ese reloj no falla
 * a veces: no puede terminar nunca. Medido el 2026-08-13 sobre las 84 llamadas
 * reales del día (la caché guarda `latencyMs`):
 *
 *     segundos ≈ 4,6 + 10,5 · miles de tokens   →   ~95 tokens/s
 *     techo de 180 s  ⇒  ~16.700 tokens por llamada
 *
 * A 12.000 caracteres un fragmento denso pasa de ese techo. Se vio en
 * `/reportajes/reconstruccion-dana`: 10.101 caracteres en UNA llamada tardan
 * 206 s medidos contra el CLI pelado —termina, y bien— pero el vigilante la
 * mata a los 180 s, así que la ruta salía «ningún backend respondió» todas las
 * veces. Cuatro de las 84 llamadas de hoy pasaron de 150 s: la herramienta
 * estaba corriendo pegada a su propio techo.
 *
 * 6.000 deja el fragmento denso peor en ~105 s, un tercio por debajo del reloj.
 * Sale más caro en llamadas y no en tokens —el texto se reparte, no se repite—
 * y el coste fijo de 4,6 s por llamada es ruido al lado de un timeout que se
 * come la cobertura entera de una ruta.
 */
export const REVIEW_CHUNK_CHARS = 6_000

/**
 * ¿Se ha caído el servidor que estamos leyendo, o ha fallado ESTA ruta?
 *
 * La diferencia decide si la pasada sigue o para. Tratar todo fallo como una
 * caída interrumpiría la lectura entera por una página lenta; tratar una caída
 * como un fallo de ruta hace lo que pasó el 2026-08-14, que fue peor: la
 * excepción escapó del bucle, se perdió el resumen y veintiséis rutas quedaron
 * sin leer y sin nombrar.
 *
 * Deliberadamente conservador. Sólo los errores que significan «no hay nadie
 * escuchando en ese puerto» cuentan como caída; cualquier otra cosa —un
 * timeout, una pestaña cerrada, un abort— es un problema de esa ruta y la
 * siguiente merece su intento.
 */
export function clasificarFalloDeNavegacion(err: unknown): 'servidor-caido' | 'ruta' {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  return /ECONNREFUSED|ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_EMPTY_RESPONSE|ERR_CONNECTION_CLOSED|socket hang up/i.test(
    msg,
  )
    ? 'servidor-caido'
    : 'ruta'
}

/**
 * Cada forma que tiene una pasada de tener algo que decir.
 *
 * Se recorre, no se repite. La decisión de salida vivía como un `if` de cinco
 * términos escritos a mano dentro del script, y el defecto que este bloque
 * arregla fue precisamente una sexta categoría —una ruta que no se pudo
 * alcanzar— que ese `if` no contemplaba: la pasada murió, salió 1, y ese 1 es
 * el mismo con el que sale una pasada sana que encontró señalamientos.
 *
 * Con la lista exportada, añadir un motivo y olvidarse de cablearlo pone
 * `tests/reader-review-resiliencia.test.ts` en rojo, porque el test recorre
 * esto en vez de copiarlo (regla nº1 de docs/DATA_INTEGRITY.md).
 */
export const MOTIVOS_PARA_HABLAR = [
  /** Señalamientos vivos para revisión humana. */
  'senalamientos',
  /** Rutas de las que no se revisó ni un fragmento. */
  'sinRevisar',
  /** Rutas de las que se revisó una parte. */
  'parciales',
  /** Rutas a las que el presupuesto de tiempo no llegó. */
  'sinTiempo',
  /** Rutas que esta build no monta (una bandera apagada, casi siempre). */
  'noMontadas',
  /** Rutas que no se pudieron cargar: el servidor no respondía. */
  'inalcanzables',
  /**
   * Plantillas con parámetro (`/quejas/:id`) sin ninguna ficha que leer: no
   * hay página que pedir, y callarlo sería volver a tirarlas.
   */
  'sinFicha',
  /**
   * Fichas que no resolvieron: la página pintó su «no encontrado» en la misma
   * URL —el control de NO MONTADA no lo ve—, o la clave pedía pestañas y la
   * página no tenía ninguna que abrir.
   */
  'noResueltas',
] as const

export type Recuento = Record<(typeof MOTIVOS_PARA_HABLAR)[number], number>

/** ¿Tiene esta pasada algo que contar? Entonces no puede salir 0. */
export const pasadaHabla = (r: Recuento): boolean =>
  MOTIVOS_PARA_HABLAR.some((m) => (r[m] ?? 0) > 0)

/**
 * Cuánto se insiste antes de dar por muerto el servidor que se está leyendo.
 *
 * Existe porque el barrido nocturno lleva desde hoy un vigilante que relanza su
 * preview a los diez segundos de verlo caer. Un lector que se rinde a la
 * primera negativa deja ese vigilante en adorno: la ruta que pilló el hueco se
 * declara inalcanzable y la pasada para, con el servidor ya de vuelta.
 *
 * Cuarenta segundos contra una pasada de veinte minutos no son nada, y son de
 * sobra para que el vigilante lo vea (≤10 s) y vite arranque (2-3 s).
 *
 * Ajustables por entorno para que la inyección de fallo pueda recorrer el
 * camino entero en milisegundos en vez de en minutos. Los valores por defecto
 * son los que rigen en producción y `tests/reader-review-resiliencia.test.ts`
 * los comprueba: un default a cero volvería a dejar el vigilante en adorno sin
 * que nadie se enterara.
 */
export const REINTENTOS_SERVIDOR = 4
export const ESPERA_SERVIDOR_MS = 10_000

/**
 * What `review-surfaces` remembers about a route between runs.
 *
 * The findings travel WITH the hash. Storing the hash alone retired a route
 * after any complete pass, including one that had just flagged two misleading
 * juxtapositions — the next run printed «sin cambios, se omite» and summarised
 * «0 señalamiento(s)» about live, unfixed flags.
 */
export interface ReviewCacheEntry {
  hash: string
  findings: ReaderFinding[]
  /**
   * Huella de las CIFRAS contra las que se juzgó la página.
   *
   * El modelo no lee sólo el texto: `factsFor(route)` le pone al lado un bloque
   * de hechos sacado de los snapshots vivos —total adjudicado, nº de contratos,
   * gasto del presupuesto…—. Con el texto igual y esas cifras movidas, la misma
   * frase pasa a juzgarse contra otro dato, y sin esta huella la caché servía
   * el veredicto de ayer sobre los números de hoy.
   *
   * Es el tercer eje de la misma familia: `hash` es «¿dice lo mismo?»,
   * `promptVersion` es «¿se le pregunta lo mismo?» y esto es «¿con qué datos
   * delante?». Los tres tienen que coincidir para reutilizar un veredicto.
   */
  factsHash?: string
  /**
   * Cuándo se COMPROBÓ por última vez que esta página está como se revisó — no
   * cuándo se llamó al modelo por última vez.
   *
   * La diferencia costó nueve avisos falsos. Un acierto de caché hacía
   * `continue` sin tocar la entrada, así que una página verificada hoy y sin
   * cambios seguía llevando la fecha de la última llamada; `check:surfaces`
   * leía eso y publicaba en el digest «9 rutas sin leer desde hace más de 3
   * días» el mismo día en que el barrido las había leído las 30 al 100 %. Es la
   * simétrica de la regla que ya rige aquí: si un señalamiento no caduca porque
   * pase el reloj, un visto bueno sobre texto idéntico tampoco.
   */
  at?: string
  /**
   * La versión de prompt con la que se emitió ese veredicto.
   *
   * La caché de LLM (`cacheKey` en src/llm/client.ts) sí la lleva; ÉSTA no la
   * llevaba, y por eso un cambio de prompt no re-revisaba nada: el texto de la
   * página seguía siendo idéntico, la entrada seguía valiendo y la pregunta
   * nueva no se hacía nunca. Sin esto, actualizar `at` en cada acierto
   * empeoraría el agujero — la entrada parecería recién comprobada con un
   * prompt que ya no existe.
   *
   * Opcional porque las entradas viejas no la tienen, y una entrada sin versión
   * cuenta como versión distinta: se vuelve a revisar. Falla hacia MÁS revisión.
   */
  promptVersion?: string
}

/**
 * Read either cache shape; callers write the new one.
 *
 * Earlier caches held a bare hash string. Returning `null` for those would be
 * safe (a missed cache means MORE review, never less) but would silently throw
 * away every remembered finding on upgrade, so they are read as an entry with
 * no findings — which is exactly what they recorded.
 */
export function readCacheEntry(v: string | ReviewCacheEntry | undefined): ReviewCacheEntry | null {
  if (typeof v === 'string') return { hash: v, findings: [] }
  if (v && typeof v.hash === 'string') {
    return {
      hash: v.hash,
      findings: v.findings ?? [],
      at: v.at,
      promptVersion: v.promptVersion,
      factsHash: v.factsHash,
    }
  }
  return null
}

/**
 * `--budget-seconds N`, `--budget-seconds=N`, or `REVIEW_BUDGET_SECONDS`.
 *
 * Written as a real parser rather than the old `filter(a => !a.startsWith('--'))`,
 * which keeps a flag's VALUE and would have sent the tool off to review a route
 * named `60`. A non-positive or unparseable budget means NO budget: this file's
 * whole subject is checks that quietly do less than they claim, and a typo that
 * silently shrinks coverage to nothing would be one more.
 */
/**
 * ¿Se puede reutilizar este veredicto sin volver a llamar al modelo?
 *
 * Dos condiciones, y las dos hacen falta: el texto renderizado tiene que ser el
 * mismo Y la pregunta tiene que ser la misma. Antes sólo se miraba la primera.
 */
export function sirveElVeredictoCacheado(
  prev: ReviewCacheEntry | null,
  hashAhora: string,
  promptVersionAhora: string,
  factsHashAhora: string,
): boolean {
  if (!prev) return false
  if (prev.hash !== hashAhora) return false
  if (prev.promptVersion !== promptVersionAhora) return false
  // Una entrada sin huella se vuelve a revisar. Falla hacia MÁS revisión, igual
  // que con `promptVersion`: el día del despliegue TODAS están así.
  return prev.factsHash === factsHashAhora
}

/**
 * Huella estable de un bloque de hechos.
 *
 * Se ordenan las claves antes de serializar para que reordenar `factsFor` no
 * invalide media caché por sí solo: lo que debe invalidar es que cambie un
 * VALOR, no el orden en que se escriben.
 */
export function huellaDeHechos(facts: Record<string, unknown>): string {
  const ordenado = Object.keys(facts)
    .sort()
    .map((k) => [k, facts[k]] as const)
  return sha256Short(JSON.stringify(ordenado))
}

/**
 * Las banderas SIN valor que esta pasada entiende. Declaradas, para que una
 * que no esté aquí se pueda nombrar en vez de descartarse.
 */
const BANDERAS_SUELTAS = ['--json', '--force', '--rotate', '--all', '--capas', '--stdin']

/** Las que llevan valor, en cualquiera de las dos formas. */
const BANDERAS_CON_VALOR = ['--budget-seconds', '--rotate-desde']

/**
 * Las rutas que llegan por stdin con `--stdin`: una por línea, enteras.
 *
 * Existe porque una ficha con estado lleva un espacio dentro —`/plenos/<id>
 * [pestanas]`— y el gancho de pre-push pasaba las rutas como palabras sueltas
 * de la shell (`… $RUTAS`): la clave llegaba partida en dos, y la segunda mitad,
 * `[pestanas]`, es además un patrón que la shell intenta expandir. Por stdin no
 * hay nada que partir.
 */
export function rutasDeEntrada(texto: string): string[] {
  return texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

export function parseReviewArgs(argv: string[], budgetEnv?: string) {
  const routes: string[] = []
  const desconocidas: string[] = []
  let budgetSeconds = Number(budgetEnv ?? 0)
  let rotateDesde = 0
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--budget-seconds') {
      budgetSeconds = Number(argv[i + 1])
      i += 1
    } else if (a.startsWith('--budget-seconds=')) {
      budgetSeconds = Number(a.slice('--budget-seconds='.length))
    } else if (a === '--rotate-desde') {
      rotateDesde = Number(argv[i + 1])
      i += 1
    } else if (a.startsWith('--rotate-desde=')) {
      rotateDesde = Number(a.slice('--rotate-desde='.length))
    } else if (!a.startsWith('--')) {
      routes.push(a)
    } else {
      // Una bandera que no reconocemos NO se descarta en silencio. `--rutas /`
      // se tiraba entera y `/` se leía como ruta posicional, así que el mando
      // parecía obedecer; un `--budget-second 60` mal tecleado corre sin techo
      // con la misma cara. Es fallar en silencio dando la impresión de haber
      // trabajado, que es justo lo que esta pasada existe para detectar.
      const nombre = a.split('=')[0]
      if (!BANDERAS_SUELTAS.includes(nombre) && !BANDERAS_CON_VALOR.includes(nombre)) {
        desconocidas.push(nombre)
      }
    }
  }
  if (!Number.isFinite(budgetSeconds) || budgetSeconds <= 0) budgetSeconds = 0
  return {
    routes,
    /** Banderas que no existen. Quien llama decide, pero no puede no saberlo. */
    desconocidas,
    budgetSeconds,
    json: argv.includes('--json'),
    force: argv.includes('--force'),
    // Ordena por «hace más que no se lee» antes de gastar el presupuesto. Sólo
    // significa algo junto a `--budget-seconds`: sin techo se leen todas.
    rotate: argv.includes('--rotate'),
    /**
     * Conserva las primeras N en el orden de quien llama y rota SÓLO la cola.
     *
     * `--rotate` a secas ordena por «hace más que no se lee», y eso está
     * anti-correlacionado con lo que un push acaba de romper: la página en la
     * que estás iterando se leyó hace poco —el barrido pasa lunes y jueves a las 07:30— así
     * que cae al final y no se lee nunca. Medido el 26-08-2026: /eficiencia y
     * /gestion, leídas a las 08:35, quedaron las últimas de diecinueve en el
     * push que las reescribía enteras.
     *
     * La rotación sigue haciendo falta para la COLA: sin ella, con un techo
     * bajo, las últimas alfabéticamente no se leerían jamás. Lo que no puede es
     * gobernar la cabeza, que es donde va lo que el push tocó de verdad.
     */
    rotateDesde: Number.isFinite(rotateDesde) && rotateDesde > 0 ? Math.floor(rotateDesde) : 0,
    // Todas las rutas públicas montadas, sacadas del grafo de rutas en vez de
    // la lista escrita a mano. `DEFAULT_ROUTES` son 6 de las 28 que existen:
    // quien creía estar haciendo «la pasada completa» leía menos de un cuarto
    // del sitio. Lo usa el barrido nocturno.
    all: argv.includes('--all'),
    /** Rutas también por stdin, una por línea. Ver `rutasDeEntrada`. */
    stdin: argv.includes('--stdin'),
  }
}

/**
 * Split a rendered page into review-sized fragments, LOSING NOTHING.
 *
 * This function exists because of a silent-truncation bug that is the exact
 * shape of every incident in docs/DATA_INTEGRITY.md. `review-surfaces` sliced
 * the rendered text to the first 12.000 characters and reviewed that, with no
 * mention anywhere that it had done so. On /metodologia — 34.909 characters, the
 * published editorial contract — that is 34% of the page, and the three edits
 * that shipped on the branch that found this all sat past the cut. Worse, the
 * change-detection hash was computed over the same truncated prefix, so an edit
 * beyond it could not even mark the route as changed: the tool reported "sin
 * cambios" about prose it had never read, then "nada que señalar" when forced.
 *
 * Two thirds of the page had never been reviewed by the check built to review it.
 *
 * So: no default truncation anywhere. A page too big for one call is reviewed in
 * several, and the caller reports how much of it was actually reviewed.
 *
 * Splits on line boundaries (`innerText` is newline-separated blocks) so a
 * fragment does not cut a sentence in half — a model cannot judge the meaning of
 * half a claim, and the grounding filter would drop any quote spanning the seam.
 * A single line longer than `size` is hard-split rather than dropped: losing
 * text is the one thing this must never do.
 *
 * Las fronteras las decide el CONTENIDO, no el reparto. Ésta es la parte que
 * hace útil a la caché por fragmento, que ya existía y no servía de nada:
 * `client.ts` teclea cada llamada con `{route, fragment: hashOf(chunk)}`, así
 * que un fragmento idéntico vuelve de `.llm-cache` al instante. Con el reparto
 * voraz eso casi nunca pasaba —insertar un párrafo arriba corría todas las
 * fronteras de abajo y ninguno era ya idéntico—, de modo que tocar dos párrafos
 * de una pieza costaba releerla entera. Medido el 13-08-2026 sobre una página
 * de 28k en cinco fragmentos: una inserción de 40 caracteres dejaba 4 de 5
 * intactos (cabía en la holgura), una de 400 dejaba CERO. Que aguante o no
 * según quepa en el hueco sobrante no es estabilidad, es suerte.
 *
 * Así que se corta después de una línea que `esFrontera` acepta —cosa que
 * depende sólo de esa línea—, con un mínimo para no fabricar migajas (cada
 * llamada cuesta ~4,6 s fijos) y el máximo de siempre, que lo manda el vigilante
 * de 180 s. Las líneas de más abajo deciden su frontera por su propio contenido,
 * no por cuánto se acumuló antes, así que una inserción perturba su fragmento y
 * el resto vuelve a cuadrar.
 *
 * Medido sobre el texto renderizado de verdad, insertando un párrafo arriba:
 *
 *     reparto voraz          0 de 5 fragmentos intactos
 *     fronteras por contenido  3 de 4     (y 4 de 6 en una página sintética de 28k)
 *
 * El mínimo es el precio: suprime la frontera que habría vuelto a cuadrar y por
 * eso no sobrevive el 100%. Con mínimo 45% sobrevivían 2 de 8; con 12%, dos
 * tercios. Bajarlo más sólo compra migajas.
 *
 * El fallo es hacia MÁS relectura, nunca hacia menos: si una frontera se mueve,
 * el fragmento se relee. Nada se deja de mirar por culpa de esto, y por eso los
 * parámetros se pueden tocar sin que nadie se quede sin revisar.
 *
 * Las marcas de tarjeta (`MARCAS_DE_TARJETA`) tienen dos reglas aquí:
 *
 *   · No deciden fronteras. No son contenido, y se repiten idénticas en cada
 *     tarjeta: si el hash de una saliera frontera, la página se cortaría tras
 *     cada tarjeta en cientos de fragmentos de una llamada cada uno.
 *   · Cuando corta el máximo, corta entre dos tarjetas: tras la última que se
 *     cerró, si lo que pasa al siguiente cabe. Las marcas alargan el texto un
 *     3 % y movían el corte; la auditoría del 27-10-2026 lo vio caer en
 *     /laboratorio dentro de la tabla de cobertura, entre «0 de 14 cotejadas» y
 *     «33 sin cotejar», la fila de un señalamiento vivo. Una frontera por
 *     contenido sí puede caer dentro de una tarjeta, como antes: moverla
 *     costaría la estabilidad que justifica todo lo de arriba.
 *   · Una marca de inicio no cierra un fragmento. Si no hay tarjeta cerrada
 *     donde cortar y el corte cae justo detrás de una, pasa al fragmento
 *     siguiente con la tarjeta que abre; y si lo que sigue es una línea
 *     demasiado larga, encabeza su primer trozo.
 *
 * Un fragmento sí puede empezar por una marca de fin: cierra una tarjeta que
 * empezó en el anterior, y eso no junta dos tarjetas. Nada de esto puede
 * coserlas, porque el reparto sólo corta —no quita ni reordena líneas—, así que
 * dentro de un fragmento entre dos tarjetas siempre queda su marca.
 */
const CORTE_MINIMO = 0.12 // del máximo: por debajo no se corta, para no hacer migajas
const OBJETIVO_FRONTERA = 3_000 // caracteres esperados entre fronteras

/**
 * ¿Termina aquí un fragmento? Lo decide ESTA línea y nada más.
 *
 * La probabilidad es proporcional a la longitud de la línea, y ese detalle es
 * el que hace que funcione en páginas reales. Una regla del tipo «una de cada N
 * líneas» parece equivalente y no lo es: la mediana de línea en la pieza DANA
 * renderizada son 10 caracteres —etiquetas de KPI, cifras sueltas— frente a los
 * ~70 de un texto corrido, así que la misma N daba fronteras cada 1.200
 * caracteres en una página y cada 4.000 en otra. Ponderando por longitud, los
 * caracteres esperados entre cortes salen ≈ OBJETIVO_FRONTERA en las dos.
 */
function esFrontera(linea: string): boolean {
  // fnv-1a sobre la línea. Barato, estable entre pasadas y entre máquinas: la
  // caché depende de que la misma página dé exactamente los mismos cortes hoy y
  // mañana, así que aquí no puede entrar nada aleatorio ni dependiente de orden.
  let h = 0x811c9dc5
  for (let i = 0; i < linea.length; i += 1) {
    h ^= linea.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h % 100_000) / 100_000 < linea.length / OBJETIVO_FRONTERA
}

export function chunkRenderedText(text: string, size = REVIEW_CHUNK_CHARS): string[] {
  if (!text.trim()) return []
  if (text.length <= size) return [text]
  const minimo = Math.floor(size * CORTE_MINIMO)
  const chunks: string[] = []
  let current: string[] = []
  let length = 0
  const flush = () => {
    if (current.length) chunks.push(current.join('\n'))
    current = []
    length = 0
  }
  for (const line of text.split('\n')) {
    // +1 for the newline this line will be rejoined with.
    if (length && length + line.length + 1 > size) {
      // Corta el máximo, así que se elige dónde: tras la última tarjeta que se
      // cerró, si lo que queda antes no es una migaja y lo que pasa —el
      // principio de la tarjeta abierta— cabe con la línea que viene.
      let corte = -1
      let pasa = 0
      for (let k = current.length; k > 0; k -= 1) {
        if (k < current.length) pasa += current[k].length + 1
        if (pasa + line.length > size || length - pasa < minimo) break
        if (current[k - 1].trim() === MARCAS_DE_TARJETA.fin) {
          corte = k
          break
        }
      }
      // Si no hay ninguna, se corta aquí, y las marcas de inicio del final no se
      // quedan: van con su tarjeta.
      if (corte === -1) {
        corte = current.length
        while (corte > 0 && current[corte - 1].trim() === MARCAS_DE_TARJETA.inicio) corte -= 1
      }
      const pasan = current.splice(corte)
      flush()
      current = pasan
      length = pasan.reduce((s, l) => s + l.length + 1, 0)
    }
    if (length + line.length > size) {
      // Ni sola cabe: se parte por tamaño, con las marcas que la abren delante.
      const entera = [...current, line].join('\n')
      current = []
      length = 0
      for (let i = 0; i < entera.length; i += size) chunks.push(entera.slice(i, i + size))
      continue
    }
    current.push(line)
    length += line.length + 1
    // Frontera por contenido, una vez pasado el mínimo. El máximo sigue siendo
    // el corte duro de arriba: esto adelanta la frontera, nunca la retrasa.
    if (length >= minimo && !esMarca(line) && esFrontera(line)) flush()
  }
  flush()
  return chunks.filter((c) => c.trim())
}

function normalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Keep only findings that quote the page literally.
 *
 * The failure mode this exists for is specific and was observed today in a
 * different check: a model restates the page in its own words and then objects
 * to its own restatement. That produces confident, unfalsifiable complaints. If
 * the sentence is not on the page, there is nothing to fix — and requiring the
 * quote makes a false positive visible in one glance instead of arguable.
 *
 * Y la cita tiene que caber en UN tramo entre marcas de tarjeta: una que cruce
 * una marca junta dos tarjetas, que es la lectura de /plenos/c8kr44 del
 * 26-10-2026 (ver `MARCAS_DE_TARJETA`). Da igual que copie las marcas o que se
 * las salte: ninguna de las dos está en la página tal como la ve el lector.
 * Sin marcas en el texto hay un solo tramo, y el filtro es el de siempre.
 */
export function partitionFindings(
  findings: ReaderFinding[],
  input: SurfaceInput,
): { kept: ReaderFinding[]; dropped: ReaderFinding[] } {
  const tramos: string[][] = [[]]
  for (const linea of input.renderedText.split('\n')) {
    if (esMarca(linea)) tramos.push([])
    else tramos[tramos.length - 1].push(linea)
  }
  const enUnTramo = tramos.map((t) => normalise(t.join('\n')))
  const kept: ReaderFinding[] = []
  const dropped: ReaderFinding[] = []
  for (const f of findings ?? []) {
    if (!f?.quote || !f?.inference || !f?.contradictedBy) {
      dropped.push(f)
      continue
    }
    const q = normalise(f.quote)
    // Long enough to identify a real claim; short enough that a model quoting a
    // whole section does not sneak past by including one true sentence.
    if (q.length < 12 || q.length > 400 || !enUnTramo.some((t) => t.includes(q))) dropped.push(f)
    else kept.push(f)
  }
  return { kept, dropped }
}

export function groundFindings(findings: ReaderFinding[], input: SurfaceInput): ReaderFinding[] {
  return partitionFindings(findings, input).kept
}

/**
 * How many findings the grounding gate discarded.
 *
 * Reported, not just counted. `review-surfaces` used to print the number of
 * SURVIVORS and, at zero, "nada que señalar" — so "the page is clean" and "the
 * model produced three findings and I threw them all away" printed the same
 * line. That is the shape of every silent-failure incident in this repo: the
 * check's silence gets read as approval.
 *
 * A high drop count is not necessarily a bug — the gate exists to discard
 * findings that do not quote the page, and a model that paraphrases SHOULD be
 * discarded. It is a signal to look, not a defect.
 */
export async function reviewSurface(
  input: SurfaceInput,
  call: ReaderCaller,
): Promise<ReaderFinding[]> {
  return (await reviewSurfaceDetailed(input, call)).findings
}

export interface SurfaceResult {
  findings: ReaderFinding[]
  dropped: ReaderFinding[]
  /**
   * Did the model actually answer?
   *
   * `false` means nobody looked — an empty render, or every backend exhausted.
   * That is NOT "the page is clean", and `review:surfaces` printed exactly that
   * for both pages the first time a sibling check hit an exhausted backend.
   * A check that reports health it never measured is the failure this repo has
   * had four recorded instances of.
   */
  consulted: boolean
  /**
   * Llamadas gastadas en este fragmento. 1 salvo que hiciera falta reintentar.
   *
   * Se devuelve para que quien llama pueda DECIRLO. Una pasada que necesitó dos
   * intentos no es lo mismo que una limpia a la primera, y callarlo escondería
   * que el backend flaquea justo cuando eso es lo que hay que saber.
   */
  attempts: number
  reason?: 'empty-page' | 'no-answer'
}

export async function reviewSurfaceDetailed(
  input: SurfaceInput,
  call: ReaderCaller,
  opts: { retries?: number } = {},
): Promise<SurfaceResult> {
  if (!input.renderedText.trim()) {
    return { findings: [], dropped: [], consulted: false, reason: 'empty-page', attempts: 0 }
  }
  // Un reintento rescata un fallo TRANSITORIO del backend: el vigilante del CLI
  // mata a los 180 s y lanza un `Error` PLANO, así que el bucle de reintentos de
  // `callLLM` —que sólo honra `RetryableError`— no lo toca. Medido: «all
  // backends exhausted (claude-code) after 1 total attempts».
  //
  // Lo que este reintento NO arregla, y creí que sí: un fragmento demasiado
  // grande para el reloj. Ese timeout es determinista —el mismo texto vuelve a
  // tardar lo mismo— así que insistir cuesta 180 s más y falla igual. De eso se
  // ocupa `REVIEW_CHUNK_CHARS`, que ahora se dimensiona contra el vigilante.
  // Diagnostiqué el caso de `/reportajes/reconstruccion-dana` al revés: bisecar
  // el texto parecía señalar una frase, pero las respuestas «rápidas» de la
  // bisección eran ACIERTOS DE CACHÉ (`.llm-cache` es content-addressed y
  // `--force` sólo salta la caché de rutas, no la de respuestas). La llamada más
  // rápida real del día tardó 5,4 s; ningún fragmento de 10.000 caracteres
  // vuelve en 4. Una comparación contra una caché que no sabes que está ahí no
  // mide el contenido, mide la caché.
  //
  // Las llamadas fallidas NO se cachean, de modo que el segundo intento es un
  // intento de verdad y no la misma respuesta servida dos veces.
  //
  // Por defecto CERO: quien llama decide, porque sólo él sabe si le queda
  // presupuesto. Insistir sin límite convertiría «reintentar» en «insistir
  // hasta que salga algo», que es otra forma de no aceptar un no por respuesta.
  const intentos = Math.max(1, 1 + (opts.retries ?? 0))
  let raw: ReaderFinding[] | null = null
  let attempts = 0
  for (let i = 0; i < intentos; i += 1) {
    attempts = i + 1
    raw = await call(input)
    if (raw) break
  }
  if (!raw) return { findings: [], dropped: [], consulted: false, reason: 'no-answer', attempts }
  const { kept, dropped } = partitionFindings(raw, input)
  // The dropped ones travel with the result, not just their count. On the first
  // run that reported them, four of six routes had printed "nada que señalar"
  // while holding five discarded findings between them; a bare number tells you
  // something is hidden without letting you judge whether it mattered.
  return { findings: kept, dropped, consulted: true, attempts }
}

/**
 * ## Rutas con ESTADO
 *
 * La lectura sólo ve lo que la página renderiza por defecto. Su única
 * interacción es des-ocultar `[role="tabpanel"][hidden]`, y eso vale porque
 * esos paneles SÍ están en el DOM. Las capas opcionales del mapa no: se montan
 * con `{layers.x && <Capa/>}`, así que sus nodos no existen y su prosa —la
 * leyenda, el reparto de causas, la cobertura— no se leía nunca.
 *
 * Y el hueco no era silencioso, era un verde FALSO: `routes-for-changes` mapea
 * `IncendiosLegend.jsx` a `/`, de modo que un push que la tocaba leía `/`,
 * sacaba «cobertura 100 % · nada que señalar» e imprimía «revisión completa de
 * las 1 ruta(s) que toca este push» sobre un fichero cuya prosa no se había
 * renderizado.
 *
 * La clave sigue siendo una CADENA, con el estado dentro: `/ [capas]`. La
 * caché, la frescura, los descartes y el orden por antigüedad van todos por
 * cadena, y convertir las rutas en objetos habría tocado las cuatro cosas para
 * no ganar nada.
 */
const SEPARADOR_ESTADO = / \[([a-z0-9-]+)\]$/

/** `/` + `capas` → `/ [capas]`. */
export function conEstado(ruta: string, estado: string): string {
  return `${ruta} [${estado}]`
}

/** La ruta que hay que navegar y con la que comparar al aterrizar. */
export function rutaBase(clave: string): string {
  return clave.replace(SEPARADOR_ESTADO, '')
}

/** El estado que hay que preparar antes de leer, o null si no hay ninguno. */
export function estadoDe(clave: string): string | null {
  return SEPARADOR_ESTADO.exec(clave)?.[1] ?? null
}

/** `/laboratorio/ciudad` con la ciudad con IA puesta: sin pulsarla, su texto no existe. */
export const ESTADO_CIUDAD_IA = 'ia'

/**
 * Las claves con estado que entran en la pasada completa y en el parte.
 *
 * Una por página, y combinada a propósito: cada estado es un render y una lectura
 * enteros de la página (~3-5 min medidos), y el barrido nocturno ya corre
 * entre 17 min y 2 h. Con las cuatro capas encendidas a la vez, las cuatro
 * leyendas están en el DOM en una sola pasada.
 *
 * Vive aquí, y no en el CLI, para que `check:surfaces` lea la MISMA lista: una
 * clave que el barrido lee pero el parte no conoce nunca se reportaría rancia.
 */
export const RUTAS_CON_ESTADO = [
  conEstado('/', 'capas'),
  conEstado('/laboratorio/ciudad', ESTADO_CIUDAD_IA),
]

/**
 * ## El estado `pestanas`: lo que la carga de la página no abre
 *
 * `/plenos/:id` reparte la sesión en pestañas que NO están en el DOM: cada una
 * se monta con `{tab === 'x' && …}` al pulsarla, así que el truco de
 * des-ocultar `[role="tabpanel"][hidden]` no llega a ninguna. Una carga lee el
 * «Resumen» y nada más; la tabla de declaraciones —lo que cambió la #175— va
 * detrás de «Declaraciones contrastadas».
 *
 * Se pulsa, como con las capas, por un atributo que no cambia con el idioma:
 * `data-pestana`. La página decide cuáles lleva; la transcripción no lo lleva
 * a propósito (ver PlenoDetalle.jsx).
 */
export const ESTADO_PESTANAS = 'pestanas'

/** Lo que el lector necesita de una página para recorrer sus pestañas. */
export interface OperacionesDePestanas {
  /** Los `data-pestana` de la barra, en su orden. */
  claves: () => Promise<string[]>
  /** Pulsa una y espera a que se pinte. */
  pulsa: (clave: string) => Promise<void>
  /** El texto que hay ahora mismo tras la barra. */
  region: () => Promise<string>
}

/**
 * Pulsa cada pestaña y se queda con el texto que enseña de NUEVO.
 *
 * Lo que ya estaba a la vista —la pestaña abierta al cargar— lo lee la lectura
 * normal de la página, así que no se repite. Y un clic que no cambia nada NO
 * es una pestaña leída: heredaría el texto de la anterior y saldría contada con
 * cobertura del 100 % sin que nadie la hubiera visto. Va a `sinCambio`, que
 * quien llama imprime.
 */
export async function leerPestanas(
  ops: OperacionesDePestanas,
): Promise<{ leidas: string[]; textos: string[]; sinCambio: string[] }> {
  const claves = await ops.claves()
  const leidas: string[] = []
  const textos: string[] = []
  const sinCambio: string[] = []
  if (claves.length === 0) return { leidas, textos, sinCambio }
  const vistos = new Set([await ops.region()])
  for (const clave of claves) {
    await ops.pulsa(clave)
    const texto = await ops.region()
    if (vistos.has(texto)) {
      sinCambio.push(clave)
      continue
    }
    vistos.add(texto)
    leidas.push(clave)
    textos.push(texto)
  }
  return { leidas, textos, sinCambio }
}

/**
 * ## Dónde acaba una tarjeta
 *
 * `innerText` aplana los recuadros de la página en una tira de líneas, y el
 * borde que separa dos tarjetas no es texto: no llega. El 26-10-2026 la revisión
 * señaló /plenos/c8kr44 con una cita que empezaba en el pie de
 * c8kr44-142-cit-b8c30e —«Fuentes comprobadas: contratos», «Veredicto: subido
 * por una persona · firmado por …»— y seguía con la cabecera de
 * c8kr44-008-afi-abc45b —«Afirmación numérica / 2025-09-08 / 92 €»—, y la leyó
 * como UNA tarjeta cuya cabecera nombraba una fuente y su resumen cuatro. Las
 * notas del curador ya lo decían de otras pasadas: cuando la cita señalada es
 * cierta, el problema suele estar en la tarjeta de al lado.
 *
 * Así que la frontera se escribe: una línea al abrir cada tarjeta y otra al
 * cerrarla. Las dos, y no sólo la de inicio, para que lo que va detrás de la
 * última tarjeta de una lista —el título del apartado siguiente— no se lea como
 * su pie. Se anidan como las tarjetas.
 *
 * No son texto de la página, y todo lo que mide la página las quita:
 * `sinMarcas` para la cobertura, para el pase de «gastado» y para el rastro de
 * los descartes. Lo que sí las ve es lo que se le da al modelo, el hash de la
 * caché —una tarjeta partida en dos es otra página para quien la lee— y el
 * filtro de literalidad, que ya no acepta una cita que cruce una.
 */
export const MARCAS_DE_TARJETA = {
  inicio: '── tarjeta ──',
  fin: '── fin de tarjeta ──',
} as const

/** ¿Es esta línea una marca de tarjeta, y no texto de la página? */
function esMarca(linea: string): boolean {
  const l = linea.trim()
  return l === MARCAS_DE_TARJETA.inicio || l === MARCAS_DE_TARJETA.fin
}

/** El texto tal como lo ve el lector: sin las líneas de marca. */
export function sinMarcas(texto: string): string {
  return texto
    .split('\n')
    .filter((l) => !esMarca(l))
    .join('\n')
}

/** Lo que `textoConTarjetas` necesita saber: qué leer y con qué marcas. */
export interface Lectura {
  /**
   * `pagina`: el `<body>` entero, como carga. `tras-la-barra`: lo que va detrás
   * de la barra de pestañas, que es el panel abierto.
   */
  ambito: 'pagina' | 'tras-la-barra'
  /** `MARCAS_DE_TARJETA`. Va por argumento porque el cuerpo no puede importarla. */
  marcas: { inicio: string; fin: string }
}

/**
 * El texto que lee la revisión, con cada tarjeta entre sus marcas.
 *
 * Una tarjeta es lo que lleva `data-tarjeta`: el `Card` de Primitives y las
 * cajas pintadas a mano con `cp-card`. Un atributo y no la clase, porque la
 * clase es de quien pinta y renombrarla no puede apagar esto en silencio
 * (tests/components/tarjetas-en-la-lectura.test.jsx cuenta las cajas a mano).
 *
 * Mete un nodo con la marca al principio y al final de cada tarjeta, lee, y los
 * quita en el `finally`: todo dentro de una evaluación, así que React no corre
 * entre medias y nunca ve nodos ajenos en su árbol —la revisión sigue pulsando
 * pestañas después de leer—. Una tarjeta oculta no se pinta, y sus marcas
 * tampoco: no se lee lo que no se ve.
 *
 * Se pasa tal cual a `page.evaluate`, así que no puede tocar nada de fuera de
 * su cuerpo —ni imports ni funciones auxiliares—: Playwright serializa el
 * texto de la función y lo ejecuta en el navegador. Por eso no hay ninguna
 * función con nombre dentro: el `keepNames` de esbuild, que usa tsx, las
 * envolvería en un `__name` que en la página no existe.
 */
export function textoConTarjetas({ ambito, marcas }: Lectura): string {
  const puestas: HTMLElement[] = []
  for (const tarjeta of Array.from(document.querySelectorAll('[data-tarjeta]'))) {
    for (const [texto, alPrincipio] of [
      [marcas.inicio, true],
      [marcas.fin, false],
    ] as const) {
      const m = document.createElement('div')
      m.textContent = texto
      // Una línea propia, y tal cual: dentro de una tarjeta en versalitas
      // saldría en mayúsculas y ya no casaría con la constante.
      m.style.display = 'block'
      m.style.textTransform = 'none'
      if (alPrincipio) tarjeta.prepend(m)
      else tarjeta.append(m)
      puestas.push(m)
    }
  }
  try {
    if (ambito === 'pagina') return document.body.innerText
    const barra = document.querySelector('[data-pestana]')?.parentElement
    let texto = ''
    for (let n = barra?.nextElementSibling ?? null; n; n = n.nextElementSibling) {
      texto += `${(n as HTMLElement).innerText ?? n.textContent ?? ''}\n`
    }
    return texto
  } finally {
    for (const m of puestas) m.remove()
  }
}

/**
 * Abre lo que la carga deja plegado, para que `innerText` lo lea: los paneles
 * de pestaña no activos y el interior de cada `<details>` cerrado.
 *
 * Publicado no es «visible ahora mismo». Los dos están en el DOM, cualquiera
 * los abre con un clic y los dos salen en papel —el bloque `@media print` de
 * index.css fuerza abiertos todos los `<details>`—. Pero `innerText` sólo ve lo
 * que se pinta: medido el 4-10-2026 en Chromium 147 sobre
 * /hallazgos/f-2026-04-20-cit-947479, con la bitácora cerrada traía la línea
 * «BITÁCORA DE CORRECCIONES · 9» y ninguna de sus nueve filas, ni rótulos ni
 * motivos. Las bitácoras de /hallazgos, /promesas y /eficiencia van plegadas,
 * y llevan justo la prosa que más importa leer: sumarios sustituidos,
 * atribuciones retiradas. La revisión lectora no había leído ninguna.
 *
 * El coste, medido el 12-10-2026 sobre una build con banderas y sin llamar al
 * modelo: /hallazgos pasa de 126.000 a 329.000 caracteres y de 41 a 102
 * fragmentos —sus 32 bitácoras son 202.000 de esos caracteres—; /eficiencia
 * suma 9 fragmentos nuevos, /quejas 10, /promesas 7, cada reportaje de 3 a 5.
 * Unos 143 en el barrido entero, que se pagan UNA vez: la caché va por el hash
 * del fragmento y `esFrontera` corta por contenido, así que una corrección
 * nueva vuelve a leer uno o dos, no la página. En el pre-push /hallazgos ya
 * sólo cabía en caché; hasta que el barrido la caliente saldrá PARCIAL, y lo
 * dirá.
 *
 * Como `textoConTarjetas`, se pasa tal cual a `page.evaluate`: nada de fuera
 * de su cuerpo.
 */
export function abrirLoPlegado(): { paneles: number; plegados: number } {
  const paneles = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"][hidden]'))
  for (const p of paneles) p.hidden = false
  // `querySelectorAll` devuelve también los anidados, que abrir sólo el de
  // fuera dejaría sin leer.
  const plegados = Array.from(document.querySelectorAll<HTMLDetailsElement>('details:not([open])'))
  for (const d of plegados) d.open = true
  return { paneles: paneles.length, plegados: plegados.length }
}

/**
 * ¿Se puede acometer este fragmento con el reloj que queda?
 *
 * La regla en una frase: **el presupuesto tasa el TRABAJO, no los fragmentos.**
 *
 * `review:surfaces` estima con la llamada más lenta que ha medido y no con la
 * media, a propósito: un presupuesto es una promesa sobre el peor caso, y
 * promediar un fragmento servido de caché con uno vivo es como una estimación
 * acaba arrancando alegremente la llamada que la revienta. Pero esa misma
 * prudencia, aplicada a un fragmento que YA está en `.llm-cache`, deja de ser
 * prudencia: le pone el precio de ochenta segundos a abrir un fichero, y la
 * página se queda sin leer teniendo el veredicto guardado en el disco.
 *
 * Lo que costaba, medido el 4-09-2026:
 *
 *   /hallazgos      32 fragmentos, TODOS en caché. Una edición normal —un
 *                   contador que sube, un hallazgo nuevo, una palabra del pie—
 *                   cambia UNO: medido sobre el texto renderizado, 68 de 69
 *                   fragmentos conservan su hash, porque `esFrontera` ya corta
 *                   por contenido. La página no era cara; se tasaba mal.
 *   /declaraciones  2 fragmentos con presupuesto de 180 s. El primero costó
 *                   138 s de verdad; en ese punto la estimación pedía otros 138
 *                   y sólo quedaban 42, así que la regla vieja se plantaba y
 *                   dejaba la ruta PARCIAL — por no leer un fragmento que ya
 *                   estaba en caché. Con ésta salió 2/2 y 100 %.
 *
 * Y lo que NO cambia: un fragmento que sí cuesta y no cabe se cuenta, deja la
 * ruta PARCIAL, no se cachea y se reintenta. Un presupuesto puede costar
 * cobertura; no puede esconder lo que cuesta —ni tirar la que no cuesta nada.
 */
export function cabeElFragmento(opts: {
  /** ¿Contesta la caché? Entonces cuesta una lectura de disco, no una llamada. */
  gratis: boolean
  ahora: number
  /** La llamada más lenta MEDIDA en esta pasada. 0 antes de medir ninguna. */
  slowestCallMs: number
  deadline: number
}): boolean {
  if (opts.gratis) return true
  return opts.ahora + opts.slowestCallMs < opts.deadline
}

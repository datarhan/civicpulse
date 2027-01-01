/**
 * Is each published snapshot as fresh as it is supposed to be?
 *
 * Born from a 2026-08-02 finding: six adapters (pleno-agendas, consell-cv,
 * procesos-selectivos, asociaciones, obras, sindicatura) cannot be reached from
 * GitHub runners — ribarroja.es and regmeet blackhole their IP ranges. They are
 * marked best-effort so the nightly stays green, and nothing anywhere noticed
 * that they therefore had NO working refresh path at all. `participa` sat 79
 * days stale for the same reason, and its source had actually been
 * decommissioned in May.
 *
 * Staleness is not the same as failure, which is why this is its own check: a
 * scraper can exit 0 every night and still be publishing months-old data, and a
 * curated file can be old for perfectly good reasons. The distinction this
 * draws is between "old because nobody has needed to change it" and "old
 * because the machinery stopped and said nothing".
 *
 * NOT to be confused with `src/lib/data-freshness.js`, which is the UI-side
 * helper mapping one `generatedAt` onto a <Pill> tone for the reader. That one
 * answers "how old is this?"; this one answers "is this dataset behind ITS OWN
 * expected cadence, and is that because it has no refresh path left?".
 *
 * Pure — no fs, no clock. The CLI supplies both.
 */

export type FreshnessClass =
  'nightly' | 'ci-blocked' | 'local-llm' | 'curated' | 'derived' | 'manual'

export interface DatasetExpectation {
  file: string
  cls: FreshnessClass
  /** Days after which this is worth a human's attention. */
  maxAgeDays: number
  /**
   * Para un fichero que dice hasta cuándo vale (un horario): con estos días o menos por delante
   * ya se avisa. La edad no lo ve: un horario caducado se puede reescribir cada noche.
   */
  minValidityDays?: number
  /** Qué correr cuando caduque — para las clases donde no basta con «espera». */
  hint?: string
}

export interface SnapshotFacts {
  file: string
  /** null when the file has no generatedAt (or is unreadable). */
  ageDays: number | null
  /** Días que le quedan a su validez declarada; negativo si ya pasó, null si no la dice. */
  validityDays?: number | null
  /** `upstream.status` when the scraper recorded one. */
  upstreamStatus?: string | null
}

export type FreshnessStatus = 'ok' | 'stale' | 'retired' | 'unknown'

export interface FreshnessRow {
  file: string
  cls: FreshnessClass
  ageDays: number | null
  status: FreshnessStatus
  note: string
}

/**
 * Cadence expectations. Anything the nightly refreshes should be a day or two
 * old at most; the CI-blocked six depend on someone running
 * `scripts/scrape-ci-blocked.sh`, so they get a longer leash but are still
 * expected to move. Curated files are human-paced and only flagged when very
 * old, because "no new pleno votes this month" is a real answer.
 */
export const DEFAULT_EXPECTATIONS: DatasetExpectation[] = [
  ...[
    'officials.json',
    'budget.json',
    // Se reescribe cada noche aunque no haya trimestre nuevo; si deja de
    // moverse, el raspador falló —el guard anti-encogimiento sale sin escribir—
    // o el índice del Ayuntamiento cambió de forma.
    'budget-execution.json',
    'tenders.json',
    'tenders-ted.json',
    'bdns.json',
    'boe.json',
    'bop.json',
    'padron.json',
    'paro.json',
    'plenos.json',
    'press.json',
    'empleo.json',
    'wikidata.json',
    'ctbg.json',
    'transparency-docs.json',
  ].map((file) => ({ file, cls: 'nightly' as const, maxAgeDays: 3 })),
  // El horario del metro. Su adaptador no escribe cuando no puede leer ningún feed, así que dos
  // semanas de edad quieren decir que ni la nocturna ni `scrape-ci-blocked.sh` llegan a FGV. Y
  // la validez se mira aparte: un horario caducado también puede ser de esta mañana.
  ...['metro-schedule.json', 'metro-dia.json'].map((file) => ({
    file,
    cls: 'nightly' as const,
    maxAgeDays: 14,
    minValidityDays: 14,
    hint: 'npm run scrape:fgv-gtfs',
  })),
  // `quejas.json` NO sale de la nocturna: lo trae `pull-quejas.yml` cada día
  // desde el bot en Fly.io. Estaba fuera del registro, así que si ese workflow
  // se rompiera nadie lo diría — la misma forma exacta que los seis
  // adaptadores CI-blocked de arriba, que es de donde nace este fichero.
  { file: 'quejas.json', cls: 'nightly' as const, maxAgeDays: 3 },
  // La banda de SINAC se lee una vez por semana a propósito (unas 400
  // peticiones por pasada); dos semanas de plazo dejan perder una pasada sin
  // aviso y no dos.
  { file: 'agua-pares.json', cls: 'ci-blocked' as const, maxAgeDays: 15 },
  // El informe anual del Ministerio de Sanidad sale una vez al año, con año y
  // pico de desfase; añadir el año nuevo es una línea en scrape-agua-informe.ts.
  {
    file: 'agua-informe-anual.json',
    cls: 'manual' as const,
    maxAgeDays: 400,
    hint: 'npm run scrape:agua-informe (añadir el año nuevo a INFORMES)',
  },
  ...[
    // Su sello es la última pasada en que el origen vivo sirvió las sesiones
    // recientes (`selloDeAgendas`): con regmeet caído, este plazo es el aviso.
    'plenos-agendas.json',
    'consell-cv.json',
    'procesos-selectivos.json',
    'asociaciones.json',
    'obras.json',
    'sindicatura.json',
    // `sindic-expedientes.json` va aquí no porque se sepa que CI no llega
    // —está sin medir— sino porque entra en blando en la nocturna y su
    // refresco garantizado es el cron local. Si algún día se comprueba que el
    // runner alcanza elsindic.com, pasa a `nightly` con su plazo de 3 días.
    'sindic-expedientes.json',
    // Las actas de la pestaña «Documentos» de regmeet: mismo bloqueo que el orden
    // del día, mismo único refresco (`scrape-ci-blocked.sh`).
    'pleno-actas.json',
    // El vídeo que incrusta cada página de sesión de regmeet: mismo bloqueo,
    // mismo refresco. Su sello es la descarga de la página más reciente que leyó
    // (no la hora de la pasada), así que si la de actas deja de bajar páginas este
    // fichero envejece con ellas; la edad de cada sesión la dice su `comprobadoEl`.
    'pleno-videos-regmeet.json',
    // SINAC: sin medir desde CI, como `sindic-expedientes`. Ocho días bastan
    // aunque el fichero sea un archivo: los diez últimos de control de la red
    // principal cubren más de un año, así que una semana perdida no pierde
    // ningún boletín — un mes sí podría.
    'agua.json',
    // La Plataforma de Rendición de Cuentas: sin medir desde CI, como
    // `sindic-expedientes`. Entra en blando en la nocturna y su refresco
    // garantizado es el cron local. El dato se mueve una vez al año, pero el
    // envío de la cuenta cae entre septiembre y octubre y es lo que la página
    // contrasta con su plazo: una semana sin pasada ya merece mirarse.
    'rendicion-cuentas.json',
  ].map((file) => ({ file, cls: 'ci-blocked' as const, maxAgeDays: 8 })),
  // Clase `local-llm`: lo que escribe `press-lab-pipeline.sh`, un agente de
  // launchd que corre los LUNES (a diario hasta el 2026-09-23; el cambio fue
  // por la cuota del plan Max). Siete días entre pasadas y dos de margen: un
  // lunes perdido pinta la píldora en `warn` a partir del noveno día y no
  // antes. Sin plazo propio, el umbral plano de /lab-health la ponía en `warn`
  // cada lunes por la mañana, antes de que la pasada llegase. Van sólo los
  // cinco que reescribe ESA pasada: `press-trust`, `press-triangulation` y
  // `press-coverage-gaps` los rehace la nocturna, y `press-findings` es curado.
  ...[
    'press-claims-suggestions.json',
    'press-claims-verified.json',
    'press-summaries.json',
    'press-link-rot.json',
    'factcheck.json',
  ].map((file) => ({ file, cls: 'local-llm' as const, maxAgeDays: 9 })),
  ...['participa.json', 'elections.json', 'geo.json', 'civic-poi.json', 'streets.json'].map(
    (file) => ({ file, cls: 'derived' as const, maxAgeDays: 45 }),
  ),
  // `indicadores.json` se recompone en la nocturna desde tenders, la ejecución
  // presupuestaria, el presupuesto y el PMP, así que envejece como ellos. Se
  // añadió el 2026-08-12 junto con el paso que lo recompone: hasta entonces
  // sólo se regeneraba cuando alguien corría el comando a mano, y /eficiencia
  // publicaba porcentajes calculados sobre contratos de semanas atrás sin que
  // nada lo dijera.
  { file: 'indicadores.json', cls: 'derived' as const, maxAgeDays: 3 },
  // `dea.json` sale del mismo `coste-efectivo.json` y lo recompone la misma
  // nocturna, así que envejece igual. Va aparte de `coste-efectivo.json`
  // —excluido más abajo— porque lo que se vigila aquí no es el ritmo del
  // ministerio sino el de NUESTRO recálculo: si el volcado se revisa y nadie
  // rehace la frontera, la página publica una puntuación que ya no se
  // reproduce, y ése es justo el fallo que `check:dea` no puede ver solo (mide
  // que reproduce, no que sea reciente).
  { file: 'dea.json', cls: 'derived' as const, maxAgeDays: 3 },
  ...[
    'promises.json',
    'pleno-votes.json',
    'sindic.json',
    'dedicaciones.json',
    'plantilla.json',
    'eficiencia-findings.json',
  ].map((file) => ({ file, cls: 'curated' as const, maxAgeDays: 120 })),
  // Las réplicas oficiales a quejas sólo cambian cuando llega una y alguien la
  // publica con `npm run queja-reply`: su edad cuenta réplicas, no una máquina
  // parada. Sin plazo propio, /lab-health la medía con los umbrales planos y
  // la pintaba «sin refresco» al lado de su vecina «fresco» (revisión lectora
  // del 05-10-2026). Un año es lo que tarda en merecer que alguien pregunte
  // si de verdad nadie ha contestado.
  { file: 'quejas-responses.json', cls: 'curated' as const, maxAgeDays: 365 },
  // Clase `manual`: fuentes cuyo ritmo lo marca el ministerio y cuyo refresco
  // no lo corre nadie más que una persona. Estuvieron DELIBERADAMENTE FUERA con
  // el argumento de que un plazo corto las dejaría rojas de forma permanente —
  // cierto, y la respuesta correcta es un presupuesto LARGO, no la ausencia:
  // fuera del check, que `scrape:pmp` dejara de correrse para siempre no lo
  // decía nada, y el PMP es trimestral y alimenta una ficha firmada.
  {
    file: 'pmp.json',
    cls: 'manual' as const,
    // Un trimestre (~91 días) + el margen con el que publica el ministerio.
    maxAgeDays: 130,
    hint: 'npm run scrape:pmp',
  },
  {
    file: 'cuenta-413.json',
    cls: 'manual' as const,
    // Trae trimestres, pero el ministerio no anuncia cada cuánto lo publica.
    // Preguntar cuesta una página, así que el mismo plazo que el PMP.
    maxAgeDays: 130,
    hint: 'npm run scrape:cuenta-413, y después npm run compute:indicadores',
  },
  {
    file: 'deuda-viva.json',
    cls: 'manual' as const,
    // Una entrega al año, y el ministerio publica el ejercicio cerrado con
    // meses de retraso: la de 2025 estaba en septiembre de 2026. Año y medio
    // largo, como coste-efectivo, para no llamar rancio a un dato que todavía
    // no existe.
    maxAgeDays: 430,
    hint: 'npm run scrape:deuda-viva',
  },
  {
    file: 'ejecucion-programas.json',
    cls: 'manual' as const,
    // Dos publicaciones al año del mismo ejercicio: el avance en noviembre y la
    // definitiva después (la de 2025 salió el 30-12-2026).
    maxAgeDays: 400,
    hint: 'npm run scrape:ejecucion-programas (tras el avance de noviembre, y otra vez tras la definitiva)',
  },
  {
    file: 'ciudad/ciudad.json',
    cls: 'manual' as const,
    // El Catastro y el mapa cambian despacio: una vez al año.
    maxAgeDays: 400,
    hint: 'npm run build:ciudad -- --refetch',
  },
  {
    file: 'coste-efectivo.json',
    cls: 'manual' as const,
    // Una entrega al año, publicada en otoño; 430 cubre el ciclo con margen.
    maxAgeDays: 430,
    hint: 'npm run fetch:cesel-ccaa && npm run scrape:coste-efectivo',
  },
  {
    file: 'coste-esperado.json',
    cls: 'manual' as const,
    // Sale de los libros CCAA-17 cacheados, que cambian con la entrega anual.
    // NO se recompone en el nocturno a propósito: recalcular sobre la misma
    // caché sólo cambiaría generatedAt y churnaría un fichero de 300 KB cada
    // noche. Si los libros se refrescan sin recomponer, check:coste-esperado
    // (crítica) lo dice esa misma noche — esto sólo vigila el olvido largo.
    maxAgeDays: 430,
    hint: 'npm run fetch:cesel-ccaa && npm run compute:coste-esperado',
  },
  {
    file: 'criminalidad.json',
    cls: 'manual' as const,
    // Balance T4 anual, publicado a comienzos del año siguiente.
    maxAgeDays: 420,
    hint: 'npm run scrape:criminalidad',
  },
  {
    file: 'incendios.json',
    cls: 'manual' as const,
    // El ICV publica una capa anual y con año y pico de desfase: en septiembre
    // de 2026 la serie termina en 2024. Un presupuesto anual holgado, porque
    // avisar antes de que exista la entrega siguiente es ruido.
    maxAgeDays: 400,
    hint: 'npm run scrape:incendios -- --refetch',
  },
  {
    file: 'incendios-perimetros.json',
    cls: 'manual' as const,
    // Sale de la MISMA pasada que el índice; si uno se mueve, el otro también.
    maxAgeDays: 400,
    hint: 'npm run scrape:incendios -- --refetch',
  },
  {
    file: 'reciclaje.json',
    cls: 'manual' as const,
    // Corte único (edición 2022; upstream congelado en un visor sin datos).
    // Presupuesto larguísimo a propósito: el aviso sólo debe llegar cuando
    // toque re-mirar si el ICV volvió a publicar descarga; si no lo hizo,
    // la respuesta de entonces será marcar upstream retired, no correr nada.
    maxAgeDays: 800,
    hint: 'npm run scrape:reciclaje -- --refetch',
  },
  {
    file: 'bibliotecas.json',
    cls: 'manual' as const,
    // La Estadística de Bibliotecas Públicas publica cada año el anterior (en
    // octubre de 2026 la serie llega a 2024). Sólo responde desde la máquina del
    // curador —a la nube, 429—, así que lo corre una persona: presupuesto
    // anual largo, como criminalidad.
    maxAgeDays: 430,
    hint: 'npm run scrape:bibliotecas -- --refetch && npm run compute:indicadores',
  },
  {
    file: 'ipc.json',
    cls: 'manual' as const,
    // La media anual sólo cambia cuando el INE cierra un año; con 400 días el
    // aviso llega cuando de verdad falta la media del año anterior.
    maxAgeDays: 400,
    hint: 'npm run scrape:ipc',
  },
]

/**
 * La expectativa registrada para un fichero, o `null` si no hay ninguna.
 *
 * Existe para que el lado UI (`src/lib/data-freshness.js`) pueda juzgar un
 * `generatedAt` contra el MISMO plazo que esta puerta, en vez de contra un
 * umbral plano. Sin esto, `promises.json` a 51 días salía verde aquí y rojo
 * «likely broken» en /departamentos: un fichero, dos veredictos, y al lector
 * se le enseñaba el que asusta.
 *
 * Acepta el nombre suelto y también la ruta con la que lo piden los hooks del
 * SPA: se queda con el último segmento antes de buscar.
 */
export function expectationFor(
  file: string | null | undefined,
  expectations: DatasetExpectation[] = DEFAULT_EXPECTATIONS,
): DatasetExpectation | null {
  if (!file) return null
  const base = file.split('/').pop()
  return expectations.find((e) => e.file === base) ?? null
}

export function classifyFreshness(
  facts: SnapshotFacts[],
  expectations: DatasetExpectation[] = DEFAULT_EXPECTATIONS,
): FreshnessRow[] {
  const byFile = new Map(expectations.map((e) => [e.file, e]))
  const out: FreshnessRow[] = []
  for (const f of facts) {
    const exp = byFile.get(f.file)
    if (!exp) continue
    // A retired upstream is a KNOWN end-of-life, not a silent stall. Reporting
    // it as "stale" every night would train everyone to ignore the check.
    if (f.upstreamStatus === 'retired') {
      out.push({
        file: f.file,
        cls: exp.cls,
        ageDays: f.ageDays,
        status: 'retired',
        note: 'upstream retired — frozen on purpose, surfaced in the UI',
      })
      continue
    }
    if (f.ageDays == null) {
      out.push({
        file: f.file,
        cls: exp.cls,
        ageDays: null,
        status: 'unknown',
        note: 'no generatedAt',
      })
      continue
    }
    if (exp.minValidityDays != null && !((f.validityDays ?? -Infinity) > exp.minValidityDays)) {
      out.push({
        file: f.file,
        cls: exp.cls,
        ageDays: f.ageDays,
        status: 'stale',
        note:
          (f.validityDays == null
            ? 'does not say until when it is valid'
            : f.validityDays < 0
              ? `expired ${-f.validityDays}d ago`
              : `valid for ${f.validityDays}d more, warns at ${exp.minValidityDays}d`) +
          (exp.hint ? ` — run ${exp.hint}` : ''),
      })
      continue
    }
    if (f.ageDays > exp.maxAgeDays) {
      out.push({
        file: f.file,
        cls: exp.cls,
        ageDays: f.ageDays,
        status: 'stale',
        note: exp.hint
          ? `>${exp.maxAgeDays}d — ${exp.cls === 'manual' ? 'refresh path is manual; ' : ''}run ${exp.hint}`
          : exp.cls === 'ci-blocked'
            ? `>${exp.maxAgeDays}d — CI cannot reach this source; run scripts/scrape-ci-blocked.sh`
            : exp.cls === 'local-llm'
              ? `>${exp.maxAgeDays}d — the Monday press-lab agent has missed twice; npm run check:cron, then bash scripts/press-lab-pipeline.sh`
              : `>${exp.maxAgeDays}d for a ${exp.cls} dataset`,
      })
      continue
    }
    out.push({ file: f.file, cls: exp.cls, ageDays: f.ageDays, status: 'ok', note: '' })
  }
  return out
}

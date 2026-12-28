// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import {
  chunkRenderedText,
  groundFindings,
  partitionFindings,
  reviewSurface,
  reviewSurfaceDetailed,
  REVIEW_CHUNK_CHARS,
  parseReviewArgs,
  conEstado,
  rutaBase,
  estadoDe,
  RUTAS_CON_ESTADO,
  readCacheEntry,
  leerPestanas,
  abrirLoPlegado,
  rutasDeEntrada,
  type SurfaceInput,
} from '../src/scraper/reader-review'
import { quoteAppearsIn } from '../src/scraper/quote-match'

const input: SurfaceInput = {
  route: '/',
  renderedText: 'Presup. 2025 €41,6M · Contratos adj. €68,0M · Gobierto/PLACSP · Población 24,6k',
  facts: { 'presupuesto anual': 41578252, 'contratos acumulado 2017-2026': 67996704 },
}

describe('reader-review — grounding', () => {
  it('keeps a finding that quotes the rendered page verbatim', () => {
    const kept = groundFindings(
      [
        {
          quote: 'Presup. 2025 €41,6M · Contratos adj. €68,0M',
          inference: 'que el pueblo adjudica más de lo que presupuesta en un año',
          contradictedBy: 'los contratos son acumulados 2017-2026, el presupuesto es anual',
          severity: 'misleading',
        },
      ],
      input,
    )
    expect(kept).toHaveLength(1)
  })

  it('drops a paraphrase — a model objecting to its own restatement', () => {
    const kept = groundFindings(
      [
        {
          quote: 'La página muestra el presupuesto junto a los contratos',
          inference: 'x'.repeat(12),
          contradictedBy: 'y'.repeat(6),
          severity: 'misleading',
        },
      ],
      input,
    )
    expect(kept).toEqual([])
  })

  it('drops a quote so long it swallows the whole page', () => {
    const kept = groundFindings(
      [
        {
          quote: 'z'.repeat(500),
          inference: 'x'.repeat(12),
          contradictedBy: 'y'.repeat(6),
          severity: 'unclear',
        },
      ],
      input,
    )
    expect(kept).toEqual([])
  })

  it('treats an empty finding list as the expected answer', async () => {
    expect(await reviewSurface(input, async () => [])).toEqual([])
  })

  it('never calls the model on an empty page', async () => {
    const call = vi.fn()
    expect(await reviewSurface({ ...input, renderedText: '  ' }, call)).toEqual([])
    expect(call).not.toHaveBeenCalled()
  })
})

describe('reader-review — the strictness is deliberate, do not loosen it', () => {
  // This block exists because the author of check:citations came within one
  // commit of "fixing" this filter by swapping the full-quote requirement for
  // quoteAppearsIn's 8-word sliding window, on the theory that layout noise was
  // dropping valid findings. It is not: normalise() already strips ALL
  // punctuation and collapses whitespace, so line wraps and orphaned list
  // bullets survive it fine (see the first test below). The 16% figure that
  // prompted the idea came from a throwaway matcher that did NOT strip
  // punctuation — a bug in the measurement, not in this code.
  //
  // The sliding window is right for check:citations, where a non-match raises a
  // false alarm a human then reads. It is wrong HERE, where the filter's whole
  // job is to make a model's false positive visible in one glance: any 8
  // consecutive shared words would let a confident paraphrase through.
  it('handles layout noise already — line wraps and orphaned bullets', () => {
    const wrapped: SurfaceInput = {
      route: '/',
      renderedText: 'Contratos adjudicados\n804\nen el periodo\n-\n  2019-2025',
      facts: {},
    }
    const kept = groundFindings(
      [
        {
          quote: 'Contratos adjudicados 804 en el periodo 2019-2025',
          inference: 'que 804 contratos se adjudicaron en ese periodo',
          contradictedBy: 'sólo 698 constan como adjudicados',
          severity: 'misleading',
        },
      ],
      wrapped,
    )
    expect(kept).toHaveLength(1)
  })

  it('requires the WHOLE quote — an 8-word overlap must not be enough', () => {
    const page: SurfaceInput = {
      route: '/',
      renderedText: 'el presupuesto municipal de 2025 asciende a 41,6 millones de euros',
      facts: {},
    }
    // Shares a long run with the page, then continues into something the page
    // never says. A sliding window would accept it; this filter must not.
    const paraphrase = 'el presupuesto municipal de 2025 asciende a 41,6 millones de euros robados'
    expect(quoteAppearsIn(paraphrase, page.renderedText)).toBe(true) // window: yes
    expect(
      groundFindings(
        [
          {
            quote: paraphrase,
            inference: 'x'.repeat(12),
            contradictedBy: 'y'.repeat(6),
            severity: 'misleading',
          },
        ],
        page,
      ),
    ).toEqual([]) // this filter: no
  })
})

describe('reader-review — a big page is split, never trimmed', () => {
  // The bug: `review-surfaces` sliced the rendered text to the first 12.000
  // characters and reviewed that, silently. /metodologia renders 34.909
  // characters, so 66% of the published editorial contract — including three
  // paragraphs added the same week, at offsets 13.819, 16.186 and 17.303 — was
  // never seen by the check that exists to read it. The change-detection hash
  // was computed over the same prefix, so those edits could not even mark the
  // route as changed. Green while measuring nothing, again.
  const strip = (s: string) => s.replace(/\s+/g, '')

  it('LOSES NOTHING — every character of the page ends up in some fragment', () => {
    const page = Array.from({ length: 900 }, (_, i) => `Línea ${i} con texto suficiente.`).join(
      '\n',
    )
    expect(page.length).toBeGreaterThan(REVIEW_CHUNK_CHARS)
    const chunks = chunkRenderedText(page)
    expect(chunks.length).toBeGreaterThan(1)
    expect(strip(chunks.join(''))).toBe(strip(page))
  })

  it('keeps every fragment inside the call budget', () => {
    const page = 'x'.repeat(50_000)
    for (const c of chunkRenderedText(page))
      expect(c.length).toBeLessThanOrEqual(REVIEW_CHUNK_CHARS)
  })

  it('reaches text that the old 12k slice cut off', () => {
    // Anchored to the real shape of the defect: a sentence past the old cut.
    const filler = 'relleno '.repeat(2_000) // ~16k characters
    const page = `${filler}\nEl bloque lo dice siempre, con el texto literal.`
    const chunks = chunkRenderedText(page)
    expect(page.slice(0, REVIEW_CHUNK_CHARS)).not.toMatch(/texto literal/)
    expect(chunks.some((c) => c.includes('El bloque lo dice siempre'))).toBe(true)
  })

  it('splits on line boundaries so a claim is not cut in half', () => {
    const line = 'a'.repeat(4_000)
    const chunks = chunkRenderedText([line, line, line, line].join('\n'), 9_000)
    // Lo que importa no es CUÁNTOS trozos salen —eso lo decide el contenido—
    // sino que ninguna línea se parta por la mitad: un modelo no puede juzgar
    // media afirmación, y el filtro de literalidad tiraría cualquier cita que
    // cruzara la costura. La versión anterior fijaba «2» porque el reparto era
    // voraz; era una aserción sobre el empaquetado, no sobre la costura.
    for (const c of chunks) expect(c.split('\n').every((l) => l.length === 4_000)).toBe(true)
    expect(chunks.join('\n').split('\n')).toHaveLength(4)
  })

  // El motivo por el que las fronteras las decide el CONTENIDO y no el reparto
  // voraz. El 13-08-2026 toqué dos párrafos de una pieza de 13.825 caracteres y
  // se releyó entera; en otra no toqué la prosa —sólo cómo se pinta una nota— y
  // se releyeron sus 28.633. La caché por fragmento YA existía (client.ts la
  // teclea con `{route, fragment: hashOf(chunk)}`), pero no servía de nada:
  // insertar una línea arriba corría todas las fronteras siguientes, así que
  // todos los fragmentos salían «nuevos» y ninguno acertaba en caché.
  it('un párrafo insertado arriba no mueve las fronteras de abajo', () => {
    const pagina = Array.from(
      { length: 400 },
      (_, i) => `Párrafo ${i} con bastante texto para que el reparto tenga donde elegir.`,
    )
    const antes = chunkRenderedText(pagina.join('\n'))
    expect(antes.length).toBeGreaterThan(4)
    // Del tamaño de un párrafo de verdad. Medido con el reparto voraz: 40
    // caracteres dejaban 4 de 5 fragmentos intactos —cabían en la holgura del
    // primero— pero a partir de ~400 se desbordaba el fragmento y quedaban CERO.
    // Que la estabilidad dependa de si la edición cabe en el hueco que quedaba
    // no es estabilidad; es suerte.
    const parrafo = 'Frase nueva de la corrección. '.repeat(14)
    const despues = chunkRenderedText([pagina[0], parrafo, ...pagina.slice(1)].join('\n'))
    const comunes = despues.filter((c) => antes.includes(c)).length
    // Medido: el reparto voraz dejaba 0; con fronteras por contenido sobreviven
    // dos tercios. No se fija el número exacto —depende del texto— sino que la
    // mayoría aguante, que es lo que convierte la caché por fragmento en algo
    // más que decoración.
    expect(comunes).toBeGreaterThanOrEqual(Math.ceil(antes.length * 0.6))
  })

  it('las fronteras no dependen del perfil de líneas de la página', () => {
    // Una regla «una de cada N líneas» daba fronteras cada ~1.200 caracteres en
    // una página de líneas cortas y cada ~4.000 en una de texto corrido; la
    // mediana de línea en un reportaje renderizado son 10 caracteres. Ponderar
    // por longitud iguala las dos.
    const cortas = Array.from({ length: 1_500 }, (_, i) => `${i}`).join('\n')
    const largas = Array.from({ length: 120 }, (_, i) => `Párrafo ${i}. ${'texto '.repeat(30)}`)
      .join('\n')
      .slice(0, cortas.length)
    const medias = (t: string) => {
      const cs = chunkRenderedText(t)
      return cs.reduce((s, c) => s + c.length, 0) / cs.length
    }
    const a = medias(cortas)
    const b = medias(largas)
    // Dentro de un factor 2 la una de la otra, sobre textos de la misma longitud.
    expect(Math.max(a, b) / Math.min(a, b)).toBeLessThan(2)
  })

  it('sigue sin perder nada cuando el texto cambia', () => {
    const pagina = Array.from({ length: 300 }, (_, i) => `Línea ${i} de la página.`).join('\n')
    expect(strip(chunkRenderedText(pagina).join(''))).toBe(strip(pagina))
  })

  it('hard-splits a single line too long to fit, rather than dropping it', () => {
    const chunks = chunkRenderedText('z'.repeat(25_000))
    // Derivado de la constante, no copiado de ella: decía 3 porque 25.000/12.000
    // daban 3, y al bajar el fragmento a 6.000 —por el vigilante de 180 s, no por
    // el modelo— el test se puso rojo sin que nada se hubiera roto. Restar una
    // forma en vez de importarla es el defecto que docs/DATA_INTEGRITY.md cuenta
    // seis veces; aquí sólo costó un rojo falso porque lo demás sí se importa.
    expect(chunks).toHaveLength(Math.ceil(25_000 / REVIEW_CHUNK_CHARS))
    // Lo que de verdad se comprueba: no se pierde un carácter.
    expect(chunks.join('').length).toBe(25_000)
  })

  it('a page that fits is one fragment, and a blank page is none', () => {
    expect(chunkRenderedText('corto')).toEqual(['corto'])
    expect(chunkRenderedText('   \n  ')).toEqual([])
  })
})

describe('reader-review — a discarded finding must not look like a clean page', () => {
  it('counts what grounding threw away', () => {
    const { kept, dropped } = partitionFindings(
      [
        {
          quote: 'Presup. 2025 €41,6M',
          inference: 'x'.repeat(12),
          contradictedBy: 'y'.repeat(6),
          severity: 'unclear',
        },
        {
          quote: 'una frase que la página nunca dice',
          inference: 'x'.repeat(12),
          contradictedBy: 'y'.repeat(6),
          severity: 'unclear',
        },
      ],
      input,
    )
    expect(kept).toHaveLength(1)
    expect(dropped).toHaveLength(1)
  })

  it('reviewSurfaceDetailed hands back the dropped findings, not just a count', async () => {
    const r = await reviewSurfaceDetailed(input, async () => [
      {
        quote: 'una frase que la página nunca dice',
        inference: 'x'.repeat(12),
        contradictedBy: 'y'.repeat(6),
        severity: 'unclear',
      },
    ])
    expect(r.findings).toEqual([])
    expect(r.dropped).toHaveLength(1) // NOT the same as "nada que señalar"
    // A bare number says something is hidden without letting anyone judge
    // whether it mattered. The first real run had five of these across four
    // routes that were all printing "nothing to flag".
    expect(r.dropped[0].quote).toBe('una frase que la página nunca dice')
  })
})

describe('reader-review — un presupuesto de tiempo compra prisa, no silencio', () => {
  // `review:surfaces` unbounded measured 568s over six routes. git kills a
  // pre-push hook at ten minutes, and husky turns a killed hook into a refused
  // push — so the hook now passes `--budget-seconds`. The risk that buys is the
  // original sin of this file wearing a clock instead of a `.slice(0, 12000)`:
  // a check that quietly covers less than it implies.
  it('no confunde el VALOR del presupuesto con una ruta llamada «60»', () => {
    // El parser viejo era `filter(a => !a.startsWith('--'))`, que se habría
    // llevado el 60 por delante y habría intentado revisar http://…/60.
    const a = parseReviewArgs(['--budget-seconds', '60'])
    expect(a.routes).toEqual([])
    expect(a.budgetSeconds).toBe(60)

    const b = parseReviewArgs(['--budget-seconds=90', '/plenos'])
    expect(b.routes).toEqual(['/plenos'])
    expect(b.budgetSeconds).toBe(90)
  })

  it('reconoce --rotate sin tragárselo como ruta', () => {
    // El gancho de pre-push le pasa las rutas que ESTE push puede haber roto y,
    // si no caben en el presupuesto, tienen que entrar por las más olvidadas —
    // si no, las últimas de la lista no se leen nunca. Una bandera que el
    // parser ignorase en silencio dejaría el orden fijo sin que nadie lo note,
    // que es la avería que la bandera viene a arreglar.
    const r = parseReviewArgs(['--budget-seconds', '300', '--rotate', '/eficiencia', '/gestion'])
    expect(r.rotate).toBe(true)
    expect(r.routes).toEqual(['/eficiencia', '/gestion'])
    expect(r.budgetSeconds).toBe(300)
    // Y por defecto NO rota: un conjunto explícito conserva el orden de quien
    // llama salvo que lo pida.
    expect(parseReviewArgs(['/eficiencia']).rotate).toBe(false)
  })

  it('--rotate-desde N: la cabeza intacta, la cola rotada', () => {
    // La otra mitad del arreglo del 26-08-2026. `--rotate` a secas manda al
    // fondo justo lo que el push acaba de reescribir, porque «lo que menos
    // tiempo lleva sin leerse» es exactamente la página en la que estás
    // iterando. `--rotate-desde` conserva las N primeras en el orden de quien
    // llama —el gancho las manda ya ordenadas por centralidad— y deja la
    // rotación para el resto, que es donde hacía falta.
    const r = parseReviewArgs([
      '--budget-seconds',
      '180',
      '--rotate-desde',
      '2',
      '/eficiencia',
      '/gestion',
      '/datos',
    ])
    expect(r.rotateDesde).toBe(2)
    expect(r.routes).toEqual(['/eficiencia', '/gestion', '/datos'])
    // No se traga el número como si fuera una ruta.
    expect(r.routes).not.toContain('2')
    // Y no enciende `--rotate`: son banderas distintas y la vieja no cambia.
    expect(r.rotate).toBe(false)
    expect(parseReviewArgs(['--rotate-desde=3', '/x']).rotateDesde).toBe(3)
  })

  it('un --rotate-desde ausente, cero o absurdo no rota nada por su cuenta', () => {
    // EL CONTROL. Un `rotateDesde` que cayera en NaN y luego se comparara con
    // `> 0` daría `false` y el orden quedaría fijo; pero uno que cayera en
    // `Infinity` congelaría la lista ENTERA y la cola volvería a no leerse
    // nunca. Los dos fallos son silenciosos, así que se fijan aquí.
    expect(parseReviewArgs(['/x']).rotateDesde).toBe(0)
    expect(parseReviewArgs(['--rotate-desde', '0', '/x']).rotateDesde).toBe(0)
    expect(parseReviewArgs(['--rotate-desde', 'dos', '/x']).rotateDesde).toBe(0)
    expect(parseReviewArgs(['--rotate-desde', '-4', '/x']).rotateDesde).toBe(0)
    expect(parseReviewArgs(['--rotate-desde', '2.7', '/x']).rotateDesde).toBe(2)
  })

  it('sin bandera y sin entorno NO hay límite — el pase completo sigue siendo el pase completo', () => {
    expect(parseReviewArgs(['/'], undefined).budgetSeconds).toBe(0)
    expect(parseReviewArgs([], '45').budgetSeconds).toBe(45)
    // La bandera manda sobre el entorno.
    expect(parseReviewArgs(['--budget-seconds', '10'], '45').budgetSeconds).toBe(10)
  })

  it('un presupuesto ilegible es NINGÚN presupuesto, nunca un presupuesto de cero', () => {
    // Un cero silencioso revisaría cero fragmentos e imprimiría un resumen. El
    // fallo por defecto de esta herramienta tiene que ser revisar de más.
    for (const bad of ['abracadabra', '0', '-30', '']) {
      expect(parseReviewArgs(['--budget-seconds', bad]).budgetSeconds).toBe(0)
    }
    expect(parseReviewArgs([], 'lo-que-sea').budgetSeconds).toBe(0)
    expect(parseReviewArgs(['--json', '--force']).json && parseReviewArgs(['--force']).force).toBe(
      true,
    )
  })
})

describe('reader-review — la caché no puede hacer desaparecer un señalamiento', () => {
  const finding = {
    quote: 'Presup. 2025 €41,6M',
    inference: 'x'.repeat(12),
    contradictedBy: 'y'.repeat(6),
    severity: 'unclear' as const,
  }

  it('recuerda QUÉ encontró, no sólo que miró', () => {
    // El fallo: la caché guardaba el hash a secas, así que una ruta se retiraba
    // tras CUALQUIER pase completo — incluido uno que acababa de señalar dos
    // yuxtaposiciones engañosas. La siguiente ejecución imprimía «sin cambios,
    // se omite» y el resumen, «0 señalamiento(s)», sobre defectos vivos.
    const e = readCacheEntry({ hash: 'abc123', findings: [finding], at: '2026-08-05T00:00:00Z' })
    expect(e?.hash).toBe('abc123')
    expect(e?.findings).toHaveLength(1)
    expect(e?.at).toBe('2026-08-05T00:00:00Z')
  })

  it('lee la caché vieja de sólo-hash sin inventarse hallazgos', () => {
    const e = readCacheEntry('deadbeefdeadbeef')
    expect(e).toEqual({ hash: 'deadbeefdeadbeef', findings: [] })
  })

  it('una entrada corrupta es un fallo de caché, y un fallo de caché revisa MÁS', () => {
    // La dirección segura: perder la caché cuesta una llamada, confiar en una
    // caché rota cuesta una página sin leer que se declara limpia.
    expect(readCacheEntry(undefined)).toBeNull()
    expect(readCacheEntry({} as never)).toBeNull()
    expect(readCacheEntry({ findings: [finding] } as never)).toBeNull()
    expect(readCacheEntry({ hash: 'ok' } as never)).toEqual({ hash: 'ok', findings: [] })
  })
})

describe('--all: la lista de rutas sale del código, no de una lista a mano', () => {
  it('reconoce la bandera sin tragársela como ruta', () => {
    const r = parseReviewArgs(['--all'])
    expect(r.all).toBe(true)
    expect(r.routes).toEqual([])
    // Control: por defecto NO. Una bandera que se colara sola convertiría cada
    // pasada rápida en una de veintisiete rutas.
    expect(parseReviewArgs(['/plenos']).all).toBe(false)
  })

  it('convive con las otras banderas', () => {
    const r = parseReviewArgs(['--all', '--budget-seconds', '600', '--rotate'])
    expect(r.all).toBe(true)
    expect(r.rotate).toBe(true)
    expect(r.budgetSeconds).toBe(600)
    expect(r.routes).toEqual([])
  })
})

describe('un fallo transitorio del backend no cuesta la ruta entera', () => {
  // El vigilante del CLI mata a los 180 s y lanza un `Error` PLANO, así que el
  // bucle de reintentos de callLLM —que sólo honra RetryableError— no lo toca:
  // «all backends exhausted (claude-code) after 1 total attempts», y
  // /reportajes/reconstruccion-dana se quedó SIN REVISAR por una llamada lenta.
  const bueno = [
    {
      quote: 'Presup. 2025 €41,6M · Contratos adj. €68,0M',
      inference: 'que el pueblo adjudica más de lo que presupuesta en un año',
      contradictedBy: 'los contratos son acumulados 2017-2026',
      severity: 'misleading' as const,
    },
  ]

  it('reintenta una vez y la ruta sale consultada', async () => {
    let n = 0
    const r = await reviewSurfaceDetailed(
      input,
      async () => {
        n += 1
        return n === 1 ? null : bueno
      },
      { retries: 1 },
    )
    expect(r.consulted).toBe(true)
    expect(r.attempts).toBe(2)
    expect(r.findings).toHaveLength(1)
  })

  it('si falla siempre, sigue siendo NO consultada', async () => {
    // El control. Sin él, «reintentar» se convertiría en «insistir hasta que
    // salga algo», y una página que nadie pudo leer volvería a pasar por limpia.
    let n = 0
    const r = await reviewSurfaceDetailed(
      input,
      async () => {
        n += 1
        return null
      },
      { retries: 1 },
    )
    expect(r.consulted).toBe(false)
    expect(r.reason).toBe('no-answer')
    expect(n).toBe(2)
    expect(r.attempts).toBe(2)
  })

  it('por defecto NO reintenta: quien llama decide, porque él sabe si le cabe', async () => {
    let n = 0
    const r = await reviewSurfaceDetailed(input, async () => {
      n += 1
      return null
    })
    expect(n).toBe(1)
    expect(r.attempts).toBe(1)
  })

  it('una página vacía no gasta ni un intento', async () => {
    const call = vi.fn()
    const r = await reviewSurfaceDetailed({ ...input, renderedText: '  ' }, call, { retries: 3 })
    expect(call).not.toHaveBeenCalled()
    expect(r.attempts).toBe(0)
    expect(r.reason).toBe('empty-page')
  })
})

describe('parseReviewArgs — una bandera que no existe no puede pasar en silencio', () => {
  /**
   * `--rutas /` NO era una bandera reconocida: se descartaba entera y `/` se
   * leía como ruta posicional. Salió bien por casualidad. Un
   * `--budget-second 60` mal tecleado corre SIN techo y parece que obedeció,
   * que es la misma familia que el resto de esta tanda: fallar en silencio
   * dando la impresión de haber trabajado.
   */
  it('acepta las banderas que conoce', () => {
    const r = parseReviewArgs(['--all', '--json', '--budget-seconds', '60', '/'])
    expect(r.all).toBe(true)
    expect(r.json).toBe(true)
    expect(r.budgetSeconds).toBe(60)
    expect(r.routes).toEqual(['/'])
    expect(r.desconocidas).toEqual([])
  })

  it('nombra la bandera que no conoce, en vez de tragársela', () => {
    const r = parseReviewArgs(['--rutas', '/'])
    expect(r.desconocidas).toEqual(['--rutas'])
  })

  it('también en la forma con igual', () => {
    expect(parseReviewArgs(['--budget-second=60']).desconocidas).toEqual(['--budget-second'])
  })

  it('las rutas posicionales siguen siendo rutas', () => {
    const r = parseReviewArgs(['/', '/quejas'])
    expect(r.routes).toEqual(['/', '/quejas'])
    expect(r.desconocidas).toEqual([])
  })
})

describe('claves de ruta con estado', () => {
  /**
   * La lectura sólo veía lo que se renderiza por defecto. Las capas opcionales
   * del mapa —incendios, servicios, quejas, inundación— se montan con
   * `{layers.x && <Capa/>}`, así que sus nodos NO EXISTEN en el DOM y su prosa
   * no se leía nunca. Peor: `routes-for-changes` mapea IncendiosLegend.jsx a
   * `/`, de modo que un push que la tocaba leía `/`, sacaba «cobertura 100 % ·
   * nada que señalar» e imprimía «revisión completa». Un verde falso.
   *
   * La clave lleva el estado dentro y sigue siendo una CADENA: la caché, la
   * frescura, los descartes y el orden por antigüedad son todos por cadena, y
   * convertir las rutas en objetos habría tocado las cuatro cosas.
   */
  it('compone y descompone una clave con estado', () => {
    const clave = conEstado('/', 'capas')
    expect(clave).toBe('/ [capas]')
    expect(rutaBase(clave)).toBe('/')
    expect(estadoDe(clave)).toBe('capas')
  })

  it('una ruta sin estado se queda como está', () => {
    expect(rutaBase('/quejas')).toBe('/quejas')
    expect(estadoDe('/quejas')).toBeNull()
  })

  it('la ruta base es lo que hay que comparar al aterrizar', () => {
    // El control de «NO MONTADA» compara `location.pathname` con la ruta. Con
    // la clave entera nunca coincidiría y toda entrada con estado saldría
    // marcada como no montada, con salida 1.
    expect(rutaBase('/ [capas]')).toBe('/')
    expect(rutaBase('/plenos [capas]')).toBe('/plenos')
  })

  it('los estados declarados apuntan a rutas que existen', () => {
    for (const clave of RUTAS_CON_ESTADO) {
      expect(estadoDe(clave)).toBeTruthy()
      expect(rutaBase(clave).startsWith('/')).toBe(true)
    }
    expect(RUTAS_CON_ESTADO.length).toBeGreaterThan(0)
    expect(RUTAS_CON_ESTADO).toContain('/laboratorio/ciudad [ia]')
  })

  it('una ficha con estado se descompone igual que una ruta', () => {
    const clave = conEstado('/plenos/1sqj7is', 'pestanas')
    expect(rutaBase(clave)).toBe('/plenos/1sqj7is')
    expect(estadoDe(clave)).toBe('pestanas')
  })
})

describe('leer las pestañas que la carga de la página no abre', () => {
  /**
   * Una página de mentira: pulsar una pestaña cambia lo que hay tras la barra,
   * salvo las que se le digan rotas, cuyo clic no hace nada.
   */
  function pagina(paneles: Record<string, string>, inicial: string, rotas: string[] = []) {
    let activa = inicial
    return {
      claves: async () => Object.keys(paneles),
      pulsa: async (k: string) => {
        if (!rotas.includes(k)) activa = k
      },
      region: async () => paneles[activa],
    }
  }

  it('lee cada pestaña menos la que ya estaba abierta, en el orden de la barra', async () => {
    const r = await leerPestanas(
      pagina({ resumen: 'R', agenda: 'A', declaraciones: 'D' }, 'resumen'),
    )
    expect(r.leidas).toEqual(['agenda', 'declaraciones'])
    expect(r.textos).toEqual(['A', 'D'])
    expect(r.sinCambio).toEqual(['resumen'])
  })

  it('un clic que no cambia nada se DICE, no se cuenta como pestaña leída', async () => {
    // Sin esto, «votos» heredaba el texto de la pestaña anterior y salía como
    // leída: cobertura del 100 % sobre una pestaña que nadie vio.
    const r = await leerPestanas(
      pagina({ resumen: 'R', agenda: 'A', votos: 'V' }, 'resumen', ['votos']),
    )
    expect(r.leidas).toEqual(['agenda'])
    expect(r.textos).toEqual(['A'])
    expect(r.sinCambio).toEqual(['resumen', 'votos'])
  })

  it('sin pestañas en la página no lee nada, y quien llama lo sabe', async () => {
    const r = await leerPestanas({
      claves: async () => [],
      pulsa: async () => undefined,
      region: async () => 'R',
    })
    expect(r).toEqual({ leidas: [], textos: [], sinCambio: [] })
  })
})

describe('abrir lo plegado antes de leer', () => {
  /**
   * `innerText` no lee lo que está oculto, y la página publica dos cosas que la
   * carga deja ocultas: los paneles de pestaña que no están activos y el
   * interior de cada `<details>` cerrado. Medido el 4-10-2026 en Chromium 147
   * sobre /hallazgos/f-2026-04-20-cit-947479: con la bitácora cerrada,
   * `innerText` traía «BITÁCORA DE CORRECCIONES · 9» y ninguna de sus filas.
   */
  function monta(html: string) {
    document.body.innerHTML = html
    return document.body
  }

  it('des-oculta los paneles de pestaña y abre los <details> cerrados, y los cuenta', () => {
    const body = monta(`
      <div role="tabpanel" hidden>panel B</div>
      <div role="tabpanel">panel A</div>
      <details><summary>Bitácora de correcciones · 2</summary><ol><li>fila</li></ol></details>
      <details><summary>Promesas retiradas · 1</summary><p>retirada</p></details>
    `)
    expect(abrirLoPlegado()).toEqual({ paneles: 1, plegados: 2 })
    expect(body.querySelectorAll('[role="tabpanel"][hidden]')).toHaveLength(0)
    expect(body.querySelectorAll('details:not([open])')).toHaveLength(0)
  })

  it('abre también un <details> dentro de otro', () => {
    // Hoy ninguna página pública anida uno, pero abrir sólo el de fuera dejaría
    // el de dentro sin leer el día que alguna lo haga.
    const body = monta(`
      <details><summary>fuera</summary>
        <details><summary>dentro</summary><p>texto</p></details>
      </details>
    `)
    expect(abrirLoPlegado()).toEqual({ paneles: 0, plegados: 2 })
    expect(body.querySelectorAll('details:not([open])')).toHaveLength(0)
  })

  it('lo ya abierto no se cuenta, y una página sin nada plegado da ceros', () => {
    monta('<details open><summary>s</summary>t</details><div role="tabpanel">p</div>')
    expect(abrirLoPlegado()).toEqual({ paneles: 0, plegados: 0 })
    monta('<p>nada</p>')
    expect(abrirLoPlegado()).toEqual({ paneles: 0, plegados: 0 })
  })
})

describe('las rutas por stdin', () => {
  // Una clave con estado lleva un espacio —`/plenos/<id> [pestanas]`—, y el
  // gancho de pre-push las pasaba como palabras sueltas de la shell.
  it('--stdin es una bandera conocida', () => {
    const a = parseReviewArgs(['--budget-seconds', '180', '--rotate-desde', '1', '--stdin'])
    expect(a.desconocidas).toEqual([])
    expect(a.stdin).toBe(true)
    expect(a.routes).toEqual([])
    expect(parseReviewArgs(['/datos']).stdin).toBe(false)
  })

  it('una ruta por línea, entera, con su estado y sin blancos', () => {
    expect(rutasDeEntrada('/plenos/x [pestanas]\n\n  /datos  \n')).toEqual([
      '/plenos/x [pestanas]',
      '/datos',
    ])
    expect(rutasDeEntrada('')).toEqual([])
  })
})

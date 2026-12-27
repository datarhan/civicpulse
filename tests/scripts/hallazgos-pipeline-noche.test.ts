/**
 * `hallazgos-pipeline.sh`, una noche entera: qué pasos corre, qué comitea, qué no
 * la puede tumbar y qué dice su parte.
 *
 * Mismo arenero que `cron-git-safety.test.ts`, cuya cabecera cuenta por qué se
 * conduce el guion de verdad; por qué son cuatro ficheros, en
 * `tests/setup/arenero-cron.ts`.
 */
import { execFileSync, spawn } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { git, makeSandbox, runScript, type RunResult } from '../setup/arenero-cron'

// ---------------------------------------------------------------------------
describe('hallazgos-pipeline.sh · the other crons’ files stay out', () => {
  it('never commits quejas.json or promises.json, even when they are dirty', () => {
    const dir = makeSandbox()
    // Simulate the per-minute quejas cron and the promises cron mid-write.
    writeFileSync(join(dir, 'public/data/quejas.json'), '{"items":[{"id":"other-cron"}]}\n')
    writeFileSync(join(dir, 'public/data/promises.json'), '{"items":[{"id":"other-cron"}]}\n')
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')

    expect(r.committed, 'the pipeline made no commit at all').not.toEqual([])
    expect(r.committed).toContain('public/data/finding-quote-provenance.json')
    expect(r.committed).not.toContain('public/data/quejas.json')
    expect(r.committed).not.toContain('public/data/promises.json')
    // Excluded from the pathspec entirely — so this cron does not even stage
    // (and then unstage) files another process is writing.
    expect(r.stagedAfter).not.toContain('public/data/quejas.json')
    expect(r.stagedAfter).not.toContain('public/data/promises.json')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * Una caída de claude-code no puede costar una noche de cuota de Gemini.
 *
 * El preflight de `hallazgos-pipeline.sh` existe por una buena razón: si el
 * backend de texto no contesta, dejar que cada llamada falle por su cuenta
 * drena la cadena hasta un fallback medido. Pero hacía `exit 0` sobre la pasada
 * ENTERA, y el paso de mapas de hablantes no usa ese backend para nada — usa
 * `GEMINI_API_KEY`, otra clave y otra cuota.
 *
 * Pasó el 2026-08-15: claude-code no contestó a las 09:30, la pasada se aplazó
 * al segundo, y los 20 trozos/día de la capa gratuita de Gemini se perdieron
 * sin haberlos pedido. Esa cuota no se acumula: una noche saltada alarga en una
 * noche un barrido de veinte, y no hay forma de recuperarla después.
 *
 * La adjudicación de back-references SÍ es texto, y degrada sola — una fila sin
 * adjudicar se queda `weak` y no produce atribución. La re-extracción posterior
 * sí necesita el backend, y ya sabe decir «mapa guardado, claims sin atribuir»
 * y volver mañana.
 */
describe('hallazgos-pipeline.sh · un backend caído no se lleva por delante los que están vivos', () => {
  /** Un `claude` en el PATH que nunca contesta: el preflight tiene que fallar. */
  function withDeadClaude(dir: string): Record<string, string> {
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    const p = join(bin, 'claude')
    writeFileSync(p, '#!/bin/sh\necho "quota" >&2\nexit 1\n')
    chmodSync(p, 0o755)
    return {
      PATH: `${bin}:${process.env.PATH}`,
      LLM_BACKEND: 'claude-code',
      GEMINI_API_KEY: 'sandbox-key',
      SPEAKER_MAP_CALL_BUDGET: '4',
    }
  }

  it('sigue construyendo mapas de hablantes cuando el backend de texto no contesta', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))

    // Prueba de que el reproductor se dio: el preflight tiene que haber fallado.
    expect(r.log, 'el preflight de claude-code no llegó a fallar').toMatch(
      /claude-code (unavailable|no responde)/i,
    )
    // Y aun así llegó al paso que no lo necesita.
    expect(r.log, 'la pasada murió antes de los mapas de hablantes').toMatch(/speaker-map/i)
  }, 120_000)

  it('NO llama a los pasos que sí necesitan el backend de texto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))

    // El stub imprime «[stub] ran <paso>» al ejecutarse, así que su ausencia es
    // comprobable en vez de suponible.
    expect(r.log, 'se extrajeron claims con el backend caído').not.toContain(
      '[stub] ran extract:pleno-claims',
    )
    // Ni deja constancia de «no había qué extraer»: no ha podido extraer.
    expect(
      existsSync(join(dir, '.stub-cola-args')),
      'se dejó constancia con el backend caído',
    ).toBe(false)
    expect(r.log, 'se auto-curaron hallazgos con el backend caído').not.toContain(
      '[stub] ran auto-curate',
    )
  }, 120_000)

  it('dice en el log qué se saltó y por qué, en vez de callárselo', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', withDeadClaude(dir))
    // Una pasada degradada que se lee como una normal es la avería que este
    // fichero entero persigue.
    expect(r.log).toMatch(/degradad|sin backend de texto|text backend/i)
  }, 120_000)

  it('dice POR QUÉ no contestó claude, con la frase del CLI y no con una conjetura', () => {
    // El 18 y el 19-sep-2026 el log decía «(quota or auth)» y el CLI había dicho
    // cuándo se reponía el límite. El sondeo iba a /dev/null. Ver
    // tests/scripts/claude-probe.test.ts.
    const dir = makeSandbox()
    const env = withDeadClaude(dir)
    const motivo = "You've hit your weekly limit · resets Sep 19 at 8pm (Europe/Madrid)"
    // Por stdout y con stderr vacío, que es como vino en producción.
    writeFileSync(join(dir, 'fakebin', 'claude'), `#!/bin/sh\necho "${motivo}"\nexit 1\n`)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r.log, 'el preflight de claude-code no llegó a fallar').toMatch(/degradad/i)
    expect(r.log).toContain(motivo)
    // Y el resumen final —el renglón que acaba en el parte— también lo lleva.
    const resumen =
      r.log
        .split('\n')
        .filter((l) => /done ·/.test(l))
        .pop() ?? ''
    expect(resumen, 'el renglón final no dice el motivo').toContain('weekly limit')
  }, 120_000)

  it('con el backend sano no se salta nada — control', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')
    expect(r.log, 'la pasada sana se declaró degradada').not.toMatch(/degradad/i)
    expect(r.log).toContain('[stub] ran compute:finding-quote-provenance')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * Un mapa de hablantes que no se comitea es trabajo que no existe.
 *
 * El commit del pipeline se engancha a `public/data` (menos los dos ficheros de
 * las otras crons). `pleno-speaker-map/` vive en la RAÍZ —nunca bajo `public/`,
 * porque Vercel sirve ese directorio entero y estas filas nombran a personas
 * vivas— y quedaba fuera del pathspec. Los cuatro commits de mapas que existen
 * los hizo una persona a mano; ninguna cron ha comiteado uno jamás.
 *
 * Con un barrido de ~24 noches por delante eso son dos averías, no una:
 *
 *   · una noche cuyo único trabajo es un mapa no ve cambios bajo `public/data`,
 *     sale por «nothing changed — done (no commit)» y deja el mapa suelto en el
 *     árbol, a merced del `pull --rebase --autostash` de la noche siguiente;
 *   · una noche sana comitea el corpus re-extraído CON la atribución que ese
 *     mapa estableció, y sin el mapa. Irreproducible por construcción.
 */
describe('hallazgos-pipeline.sh · los mapas de hablantes entran en el commit', () => {
  const MAPA = 'pleno-speaker-map/sandboxpleno.json'

  function conMapa(dir: string): Record<string, string> {
    return { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  }

  it('comitea el mapa cuando es lo ÚNICO que ha cambiado esa noche', () => {
    const dir = makeSandbox()
    // STUB_NOOP calla a todos los demás pasos: es la noche en la que el barrido
    // avanzó y nada más. Antes de esto, esa noche no comiteaba nada.
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...conMapa(dir),
      STUB_NOOP: '1',
    })
    // Prueba de que el reproductor se dio, antes de afirmar nada sobre el commit.
    expect(r.log, 'el stub del mapa no llegó a escribir').toContain(`[stub] wrote ${MAPA}`)
    expect(r.committed, 'la noche del mapa no comiteó nada').toContain(MAPA)
  }, 120_000)

  it('lo comitea también en una noche normal, junto al corpus que lo usa', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', conMapa(dir))
    expect(r.committed).toContain(MAPA)
    // La atribución del corpus sale de ese mapa; comitear uno sin el otro deja
    // el corpus apoyado en un fichero que no está en el repositorio.
    expect(r.committed).toContain('public/data/finding-quote-provenance.json')
  }, 120_000)

  it('y abrir el pathspec no ha dejado entrar a las otras crons — control', () => {
    const dir = makeSandbox()
    writeFileSync(join(dir, 'public/data/quejas.json'), '{"items":[{"id":"other-cron"}]}\n')
    writeFileSync(join(dir, 'public/data/promises.json'), '{"items":[{"id":"other-cron"}]}\n')
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', conMapa(dir))
    expect(r.committed).toContain(MAPA)
    expect(r.committed).not.toContain('public/data/quejas.json')
    expect(r.committed).not.toContain('public/data/promises.json')
    expect(r.stagedAfter).not.toContain('public/data/quejas.json')
  }, 120_000)
})

// ---------------------------------------------------------------------------
/**
 * 22-11-2026, decisión 4.1 del plan de plenos: un hallazgo nuevo lo escribe y
 * lo firma una persona. La nocturna ya no corre el auto-curador, y el
 * envoltorio semanal que lo publicaba sale a la primera línea. Si alguien lo
 * vuelve a enchufar, estas dos lo ven.
 */
describe('el auto-curador de hallazgos ya no publica solo', () => {
  it('auto-curate-weekly.sh sale con error sin correr nada ni comitear', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/auto-curate-weekly.sh')
    expect(r.log, r.log).toContain('retirado')
    expect(r.log).not.toContain('[stub] ran auto-curate')
    expect(r.committed).toEqual([])
  }, 60_000)

  it('hallazgos-pipeline.sh no llama a auto-curate en una noche sana', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh')
    // Control: la noche llegó hasta después de donde estaba el paso.
    expect(r.log).toContain('[stub] ran compute:finding-quote-provenance')
    expect(r.log).not.toContain('[stub] ran auto-curate')
    expect(r.committed).not.toContain('public/data/pleno-findings.json')
  }, 120_000)
})

/**
 * Un aviso de mantenimiento no puede costar una noche.
 *
 * `check-ytdlp-age` existe porque yt-dlp caduca en el calendario de YouTube: del
 * 19 al 23-ago-2026 el barrido de mapas gastó 0 de sus 20 peticiones diarias con
 * un binario de 46 días, y la avería se veía sólo en la descarga del medio —los
 * metadatos resolvían— así que la única pasada que aún tocaba YouTube seguía en
 * verde.
 *
 * Pero el remedio nació con el defecto que más importa aquí: bajo
 * `set -euo pipefail`, un preflight que sale !=0 aborta la pasada. Al escribirlo
 * tumbó 9 pruebas de este mismo fichero — el stub del sandbox no conocía el paso
 * y salía 99. La segunda prueba de abajo es ese fallo, inyectado a propósito.
 */
describe('hallazgos-pipeline.sh · el aviso de yt-dlp no puede tumbar la noche', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }

  // Sin esto el paso podría no ejecutarse nunca y las dos pruebas seguirían
  // verdes: comprobar que algo NO rompe es gratis si ese algo no corre.
  it('ejecuta la comprobación de edad antes de ponerse a trabajar', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    expect(r.log, 'el preflight de yt-dlp no llegó a ejecutarse').toMatch(/check-ytdlp-age/)
  }, 120_000)

  it('sigue adelante cuando esa comprobación falla', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_FAIL: 'check-ytdlp-age',
    })
    expect(r.log, 'el fallo inyectado no se dio').toMatch(/check-ytdlp-age FAILING/)
    expect(r.log, 'la pasada murió en un aviso de mantenimiento').toMatch(/speaker-map/i)
  }, 120_000)
})

/**
 * Una recomposición que aborta no puede costar la noche, y tiene que decirse.
 *
 * `verify:pleno-claims` sale con error cuando la recomposición que lanza aborta
 * (tests/verificar-recomposicion-abortada.test.ts); hasta el 04-10-2026 salía 0
 * y esta tubería lo leía como hecho. Con el código de salida diciendo la verdad,
 * `set -euo pipefail` la tumbaba en seco a mitad de pasada: las transcripciones
 * y la extracción de la noche —Whisper de pago, la cuota del mapa— se quedaban
 * sin comitear en el árbol del curador, a merced del `pull --rebase --autostash`
 * de la siguiente. Seguir no publica nada nuevo: la recomposición se niega
 * ANTES de tocar lo publicado, y la base que avanzó la señala
 * `check:verified-compose`. Lo que no puede pasar es que la última línea, la
 * que acaba en el parte, se lea como una noche limpia.
 */
describe('hallazgos-pipeline.sh · una recomposición que aborta no tumba la noche', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  it('el control: una noche con extracción llega a verificar, y no dice que fallara', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    // Sin esto, «verify falla y la pasada sigue» se cumpliría con una noche
    // que nunca llegó a verificar.
    expect(r.log, 'la noche no llegó a verificar').toContain('[stub] ran verify:pleno-claims')
    expect(ultima(r.log), r.log).not.toMatch(/verify:pleno-claims/)
  }, 120_000)

  it('sigue, comitea lo que hizo y la última línea dice que no recompuso', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_FAIL: 'verify:pleno-claims',
    })
    // La marca del stub va por stderr, y el arenero sólo conserva stderr cuando
    // la pasada sale ≠0 —y salía 1 por la avería del resumen final, no por esto—.
    // Se ancla en la línea que el guion escribe él mismo al ver el fallo.
    expect(r.log, 'el fallo inyectado no se dio').toContain('FALLO: verify:pleno-claims')
    expect(r.log, 'la pasada murió en la recomposición').toContain(
      '[stub] ran compute:finding-quote-provenance',
    )
    expect(r.committed, 'el trabajo de la noche se quedó sin comitear').toContain(
      'pleno-speaker-map/sandboxpleno.json',
    )
    expect(ultima(r.log), r.log).toMatch(/verify:pleno-claims FALLÓ/)
  }, 120_000)
})

/**
 * La última línea es un parte, no una puerta: no puede tumbar la noche.
 *
 * El resumen corre DESPUÉS del push, bajo `set -euo pipefail`, y cuando la
 * pasada no fue limpia copia debajo los hallazgos de `check:runs` con un `grep`.
 * Pero el veredicto no sale sólo del manifiesto: un mapa parcial, el backend de
 * texto caído o un `verify:pleno-claims` que falla (#227) lo ponen igual, con un
 * parte que puede no traer un solo hallazgo. Ese `grep` no encuentra nada, sale
 * 1, y la tubería entera salía 1 en su último renglón con los datos ya
 * publicados — lo que el `--soft` de ese bloque promete que no pasa. Medido el
 * 04-10-2026.
 */
describe('hallazgos-pipeline.sh · el resumen final no puede tumbar la noche', () => {
  // El stub del mapa escribe 1 de 3 trozos: un mapa PARCIAL, que pone el
  // veredicto sin que el manifiesto diga nada.
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  it('una pasada degradada cuyo parte no trae hallazgos sale 0 y dice por qué no fue limpia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)

    // El reproductor se dio: los datos llegaron a origin, el veredicto lo puso
    // el mapa y no el manifiesto, y la pasada entró en el bloque que copia el
    // parte. Sin esto, un 0 se cumpliría con una noche que nunca llegó ahí.
    expect(r.committed, 'la pasada no llegó a comitear').not.toEqual([])
    expect(r.originHead, 'la pasada no llegó a publicar').toBe(r.head)
    expect(ultima(r.log), r.log).toMatch(/mapa\(s\) parcial/)
    expect(ultima(r.log), 'el parte trajo hallazgos: el grep encuentra y no hay avería').toMatch(
      /manifiesto: 0 error\(es\), 0 aviso\(s\)$/,
    )
    expect(r.log, 'no entró en el bloque del parte').toContain('la pasada NO fue limpia')

    expect(r.status, r.log).toBe(0)
  }, 120_000)

  it('y cuando el parte sí trae hallazgos, los sigue copiando debajo', () => {
    // Que el arreglo no se lleve lo que el bloque existe para decir: callar el
    // grep también sale 0.
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_CHECK_RUNS: [
        '    WARN [low-coverage] extract-speaker-map: 1 de 3 trozo(s)',
        '',
        '[check-runs] 1 run(s) · 0 error(s) · 1 warning(s) · 5 pasada(s) programada(s), 0 vencida(s)',
      ].join('\n'),
    })

    expect(ultima(r.log), r.log).toMatch(/manifiesto: 0 error\(es\), 1 aviso\(s\)/)
    const iCabecera = r.log.indexOf('la pasada NO fue limpia')
    expect(iCabecera, 'no entró en el bloque del parte').toBeGreaterThan(-1)
    // El parte va a una variable: el hallazgo sólo llega al log si el resumen
    // lo copia.
    expect(
      r.log.indexOf('WARN [low-coverage]', iCabecera),
      'el resumen dejó de copiar los hallazgos del parte',
    ).toBeGreaterThan(iCabecera)
    expect(r.status, r.log).toBe(0)
  }, 120_000)
})

/**
 * Cada número del parte dice lo que mide.
 *
 * La pasada contaba con uno solo, `NEW`: las extracciones de claims que
 * terminaban bien, tanto la de un pleno recién transcrito como la
 * re-extracción tras un mapa de hablantes. La última línea y el asunto del
 * commit lo llamaban «transcribed». Del 28-08 al 28-09-2026, doce commits de
 * esta tubería dijeron «1 pleno(s) transcribed» o «2» sin añadir una sola
 * transcripción —eran noches de mapa y re-extracción: 39806caa, 94359907,
 * 5ee8c1c1, 851d82e6…— y 4c92cf31 dijo «2» con una. Al revés, por
 * construcción, una transcripción cuya extracción fallaba se publicaba bajo
 * «0 pleno(s) transcribed»; de ese caso no consta ninguno.
 *
 * La puerta de `verify:pleno-claims` y del sello sigue contando extracciones,
 * que es lo que necesita: una transcripción sin extraer no ha movido un solo
 * claim que verificar.
 *
 * Lo esperado va a mano en la tabla, y se coteja además con lo que trae el
 * commit, que es como se midió la avería: transcripciones añadidas bajo
 * public/data/pleno-transcripts y mapas bajo pleno-speaker-map.
 */
describe('hallazgos-pipeline.sh · cada recuento del parte dice lo que mide', () => {
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''

  /** El número que una línea pone delante de cada trabajo; null si no lo nombra. */
  const RECUENTOS = {
    transcritos: /(\d+) (?:pleno\(s\) )?transcribed\b/,
    extraidos: /(\d+) extracted\b/,
    mapas: /(\d+) speaker map\(s\)/,
    reextraidos: /(\d+) re-extracted\b/,
    reunidos: /(\d+) re-joined\b/,
  }
  type Recuentos = Record<keyof typeof RECUENTOS, number | null>
  const leer = (linea: string): Recuentos => {
    const cifra = (re: RegExp) => {
      const m = linea.match(re)
      return m ? Number(m[1]) : null
    }
    return {
      transcritos: cifra(RECUENTOS.transcritos),
      extraidos: cifra(RECUENTOS.extraidos),
      mapas: cifra(RECUENTOS.mapas),
      reextraidos: cifra(RECUENTOS.reextraidos),
      reunidos: cifra(RECUENTOS.reunidos),
    }
  }

  /** Ficheros bajo `prefijo` que trae el commit de la pasada. */
  const enCommit = (r: RunResult, prefijo: string) =>
    r.committed.filter((p) => p.startsWith(prefijo)).length

  /**
   * Da vídeo al pleno del arenero y lo publica en origin, para que el brazo de
   * la transcripción tenga trabajo: por defecto ningún pleno lo tiene.
   * Devuelve STUB_NOOP porque sin él el stub de scrape:pleno-videos reescribe
   * el índice, y el vídeo desaparece antes de la consulta del backlog.
   */
  function conVideo(dir: string): Record<string, string> {
    writeFileSync(
      join(dir, 'public/data/pleno-videos.json'),
      '{"items":[{"id":"video-p1","plenoDate":"2020-01-01"}]}\n',
    )
    git(dir, 'add', '--', 'public/data/pleno-videos.json')
    git(dir, 'commit', '-qm', 'arenero: el pleno p1 tiene vídeo')
    git(dir, 'push', '-q', 'origin', 'main')
    return { STUB_NOOP: '1' }
  }

  const casos: Array<{
    caso: string
    preparar: (dir: string) => Record<string, string>
    /** Renglones que prueban que el caso se dio de verdad. */
    pruebas: string[]
    esperado: Recuentos
    verifica: boolean
  }> = [
    {
      caso: 'una noche de mapa y re-extracción no dice que transcribió',
      // Sin nada publicado de la sesión: sólo ésas se re-extraen.
      preparar: (dir) => {
        writeFileSync(join(dir, 'public/data/pleno-claims-verified.json'), '{"items":[]}\n')
        return { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }
      },
      pruebas: [
        '[stub] wrote pleno-speaker-map/sandboxpleno.json',
        'claims re-extracted with map attribution',
      ],
      esperado: { transcritos: 0, extraidos: 0, mapas: 1, reextraidos: 1, reunidos: 0 },
      verifica: true,
    },
    {
      caso: 'una noche de mapa sobre una sesión publicada la re-une, y lo dice aparte',
      // El arenero sin pleno-claims-verified.json cuenta la sesión como
      // publicada («ante la duda, 1»).
      preparar: () => ({ GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '4' }),
      pruebas: [
        '[stub] wrote pleno-speaker-map/sandboxpleno.json',
        '✓ sandboxpleno re-unida con su mapa',
      ],
      esperado: { transcritos: 0, extraidos: 0, mapas: 1, reextraidos: 0, reunidos: 1 },
      verifica: true,
    },
    {
      caso: 'una noche de transcripción lo dice, con su extracción aparte',
      preparar: conVideo,
      pruebas: ['[stub] ran transcribe-pleno p1', '✓ p1 claims extracted'],
      esperado: { transcritos: 1, extraidos: 1, mapas: 0, reextraidos: 0, reunidos: 0 },
      verifica: true,
    },
    {
      caso: 'una transcripción cuya extracción falla cuenta como transcrita, y no se verifica',
      preparar: (dir) => ({ ...conVideo(dir), STUB_FAIL: 'extract:pleno-claims' }),
      pruebas: ['[stub] ran transcribe-pleno p1', 'warn: claim extract failed for p1'],
      esperado: { transcritos: 1, extraidos: 0, mapas: 0, reextraidos: 0, reunidos: 0 },
      verifica: false,
    },
  ]

  for (const { caso, preparar, pruebas, esperado, verifica } of casos) {
    it(`${caso}`, () => {
      const dir = makeSandbox()
      const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', preparar(dir))

      // El reproductor se dio: lo que el caso dice que pasó, pasó, y el commit
      // lo trae. Sin esto, un 0 se cumpliría con una noche que no hizo nada.
      for (const p of pruebas) expect(r.log, `no consta «${p}»`).toContain(p)
      expect(r.status, r.log).toBe(0)
      const trae = `el commit trae:\n${r.committed.join('\n')}\n`
      expect(enCommit(r, 'public/data/pleno-transcripts/'), `transcripciones · ${trae}`).toBe(
        esperado.transcritos,
      )
      expect(enCommit(r, 'pleno-speaker-map/'), `mapas · ${trae}`).toBe(esperado.mapas)

      // Lo que se afirma: cada trabajo con su número, en los dos renglones que
      // alguien lee — el asunto del commit y la última línea del log.
      expect(leer(r.subject), r.subject).toEqual(esperado)
      expect(leer(ultima(r.log)), ultima(r.log)).toEqual(esperado)
      // Y la puerta de verify sigue en las extracciones, vengan de donde vengan.
      expect(
        r.log.includes('[stub] ran verify:pleno-claims'),
        verifica ? 'hubo extracción y no se verificó' : 'se verificó sin una sola extracción',
      ).toBe(verifica)
    }, 120_000)
  }
})

/**
 * El parte de la pasada (pasos 0.3 y 0.4, 22-11-2026). «DEGRADADO» lo pone ahora
 * `rendimiento:plenos` cuando la pasada fue a peor que la anterior —no cualquier
 * aviso del manifiesto, que lo traían todas—, el renglón de rendimiento sale
 * también las noches en que nada cambió, y al salir la pasada deja la marca que
 * dispara el parte de salud.
 */
describe('hallazgos-pipeline.sh · el parte de la pasada', () => {
  const ultima = (log: string) =>
    log
      .split('\n')
      .filter((l) => /done ·/.test(l))
      .pop() ?? ''
  const args = (dir: string) => {
    try {
      return readFileSync(join(dir, '.stub-rendimiento-args'), 'utf8')
    } catch {
      return ''
    }
  }
  const marca = (dir: string) => existsSync(join(dir, '.cache/parte-tras-plenos/marca'))
  const LIMPIA = { STUB_BACKLOG: ' ' }

  it('una pasada con avisos en el manifiesto y sin ir a peor ya no dice DEGRADADO, pero los cuenta y los copia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_CHECK_RUNS: [
        '    WARN [low-coverage] extract-pleno-claims: 3 ventanas',
        '',
        '[check-runs] 1 run(s) · 0 error(s) · 1 warning(s) · 5 pasada(s) programada(s), 0 vencida(s)',
      ].join('\n'),
    })
    expect(r.status, r.log).toBe(0)
    // El reproductor: la pasada llegó al resumen y el manifiesto traía un aviso.
    expect(ultima(r.log), r.log).toMatch(/manifiesto: 0 error\(es\), 1 aviso\(s\)/)
    expect(ultima(r.log)).not.toMatch(/DEGRADAD/)
    expect(r.log).not.toContain('la pasada NO fue limpia')
    expect(r.log).toContain('lo que trae el manifiesto')
    expect(r.log).toContain('WARN [low-coverage]')
    expect(r.log).toMatch(/rendimiento · arenero/)
    expect(r.log).toMatch(/veredicto: sin comparar/)
    // Y le pasó el recuento de errores para comparar.
    expect(args(dir)).toMatch(/--comparar \.cache\/rendimiento-plenos\.json --errores-manifiesto 0/)
  }, 120_000)

  it('cuando va a peor, DEGRADADO sale en la última línea y la pasada no es limpia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_VEREDICTO: 'DEGRADADO — bajó desde la pasada anterior: extraídas con grupo 188→150',
    })
    expect(r.status, r.log).toBe(0)
    expect(ultima(r.log), r.log).toMatch(
      /· DEGRADADO — bajó desde la pasada anterior: extraídas con grupo 188→150/,
    )
    expect(r.log).toContain('la pasada NO fue limpia')
  }, 120_000)

  it('SIN AVANCE va en la línea, con su racha, pero no la ensucia', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_VEREDICTO: 'SIN AVANCE (3 pasada(s) seguidas, desde 2026-11-12) — 17 sesión(es)',
    })
    expect(ultima(r.log), r.log).toMatch(/· SIN AVANCE \(3 pasada/)
    expect(r.log).not.toContain('la pasada NO fue limpia')
  }, 120_000)

  it('un check:runs que no contesta es «sin leer» y no se compara como un cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_FAIL: 'check:runs',
    })
    expect(r.status, r.log).toBe(0)
    expect(ultima(r.log), r.log).toMatch(/manifiesto sin leer/)
    expect(args(dir)).toMatch(/--errores-manifiesto \?/)
  }, 120_000)

  it('sin manifiestos en la ventana lo dice, y tampoco es un cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_CHECK_RUNS:
        '[check-runs] no instrumented runs in the last 6h (0 manifest(s) on disk in total)',
    })
    expect(ultima(r.log), r.log).toMatch(/sin manifiestos en la ventana/)
    expect(args(dir)).toMatch(/--errores-manifiesto \?/)
  }, 120_000)

  it('si rendimiento:plenos falla, la pasada sale 0 y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_FAIL: 'rendimiento:plenos',
    })
    expect(r.status, r.log).toBe(0)
    expect(r.log).toMatch(/rendimiento · sin leer \(rendimiento:plenos no contestó\)/)
    expect(r.log).toMatch(/veredicto: sin comparar \(rendimiento:plenos no contestó\)/)
  }, 120_000)

  it('una noche en que nada cambió también lleva el renglón y el veredicto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    expect(r.status, r.log).toBe(0)
    expect(r.log).toContain('nothing changed — done (no commit)')
    expect(r.committed).toEqual([])
    expect(r.log).toMatch(/manifiesto: 0 error\(es\), 0 aviso\(s\) · veredicto: sin comparar/)
    expect(r.log).toMatch(/rendimiento · arenero/)
  }, 120_000)

  it('al salir deja la marca del parte de salud, también si nada cambió', () => {
    for (const env of [LIMPIA, { ...LIMPIA, STUB_NOOP: '1' }]) {
      const dir = makeSandbox()
      expect(marca(dir)).toBe(false)
      const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
      expect(r.status, r.log).toBe(0)
      expect(marca(dir), r.log).toBe(true)
      expect(r.log).toContain('parte de salud: marca escrita')
    }
  }, 240_000)

  it('y también cuando la pasada falla (set -e): ése es el día que más falta hace', () => {
    // Un remoto roto saca la pasada en el pull, después de tomar el cerrojo.
    const dir = makeSandbox({ brokenRemote: true })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.status, 'la pasada no falló: esto no prueba nada').not.toBe(0)
    expect(marca(dir), r.log).toBe(true)
  }, 120_000)

  it('la marca se mueve encima, así que el directorio vigilado cambia en CADA pasada', () => {
    // WatchPaths vigila el directorio: reescribir en su sitio un fichero que ya
    // existe no lo cambia, y sólo la primera pasada habría lanzado el parte.
    const dir = makeSandbox()
    const d = join(dir, '.cache/parte-tras-plenos')
    runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    const antes = statSync(d).mtimeMs
    const inodo = statSync(join(d, 'marca')).ino
    // Atrás en el tiempo, para que la segunda pasada no caiga en el mismo instante.
    const viejo = new Date(Date.now() - 3_600_000)
    utimesSync(d, viejo, viejo)
    runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...LIMPIA, STUB_NOOP: '1' })
    expect(statSync(d).mtimeMs).toBeGreaterThan(viejo.getTime())
    expect(statSync(d).mtimeMs).toBeGreaterThanOrEqual(antes - 1000)
    expect(statSync(join(d, 'marca')).ino, 'la marca se reescribió en su sitio').not.toBe(inodo)
    expect(readdirSync(d)).toEqual(['marca'])
  }, 240_000)

  it('una señal a mitad de pasada: sale 143, suelta el cerrojo y NO deja marca', async () => {
    const dir = makeSandbox()
    const hijo = spawn('/bin/bash', [join(dir, 'scripts/hallazgos-pipeline.sh')], {
      cwd: dir,
      env: {
        ...process.env,
        HOME: dir,
        LLM_BACKEND: 'stub',
        CLAUDE_CODE_BIN: '/nonexistent-disabled',
        MAX_PLENOS: '1',
        STUB_BACKLOG: ' ',
        STUB_DUERME_EN: 'scrape:pleno-videos',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let log = ''
    hijo.stdout.on('data', (b) => (log += b))
    for (let i = 0; i < 400 && !existsSync(join(dir, '.stub-durmiendo')); i++)
      await new Promise((r) => setTimeout(r, 50))
    expect(existsSync(join(dir, '.stub-durmiendo')), 'la tubería no llegó al paso').toBe(true)
    expect(existsSync(join(dir, 'scripts/.hallazgos-pipeline.lock/pid'))).toBe(true)
    hijo.kill('SIGTERM')
    const codigo = await new Promise<number | null>((r) => hijo.on('exit', (c) => r(c)))
    expect(codigo, log).toBe(143)
    expect(marca(dir), log).toBe(false)
    expect(existsSync(join(dir, 'scripts/.hallazgos-pipeline.lock')), 'el cerrojo se quedó').toBe(
      false,
    )
    expect(log).toContain('NO se lanza — la pasada murió por una señal')
  }, 120_000)

  it('un cerrojo con el pid de una pasada muerta se toma en el acto, sin esperar seis horas', () => {
    const dir = makeSandbox()
    const lk = join(dir, 'scripts/.hallazgos-pipeline.lock')
    mkdirSync(lk)
    // Un pid que no es de nadie vivo: el de un proceso que ya terminó.
    const muerto = execFileSync('/bin/bash', ['-c', 'echo $$'], { encoding: 'utf8' }).trim()
    writeFileSync(join(lk, 'pid'), `${muerto}\n`)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.log).toContain('stealing stale lock')
    expect(r.status, r.log).toBe(0)
    expect(marca(dir)).toBe(true)
  }, 120_000)

  it('una noche en que nada cambió también copia los renglones del manifiesto', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...LIMPIA,
      STUB_NOOP: '1',
      STUB_CHECK_RUNS:
        '    ERROR [no-work] extract-pleno-claims: 0 llamadas\n\n[check-runs] 1 run(s) · 1 error(s)',
      STUB_VEREDICTO: 'DEGRADADO — errores del manifiesto 0→1',
    })
    expect(r.log).toContain('nothing changed — done (no commit)')
    expect(r.log).toContain('la pasada NO fue limpia')
    expect(r.log).toMatch(/ {3}ERROR \[no-work\]/)
  }, 120_000)

  it('una pasada que no tomó el cerrojo no deja marca', () => {
    const dir = makeSandbox()
    mkdirSync(join(dir, 'scripts/.hallazgos-pipeline.lock'))
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', LIMPIA)
    expect(r.log).toContain('another run holds the lock')
    expect(marca(dir)).toBe(false)
  }, 120_000)
})

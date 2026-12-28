/**
 * `hallazgos-pipeline.sh`, las sesiones ya transcritas: la re-atribución con su
 * tope y su veda, y la recuperación de las que se quedaron sin declaraciones.
 *
 * Mismo arenero que `cron-git-safety.test.ts`, cuya cabecera cuenta por qué se
 * conduce el guion de verdad; por qué son cuatro ficheros, en
 * `tests/setup/arenero-cron.ts`.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { git, makeSandbox, runScript } from '../setup/arenero-cron'

/**
 * Decisión 4.4 del plan de plenos (22-11-2026). En veda electoral el brazo del
 * mapa de voces no corre: el mapa decide a qué grupo se atribuye cada cita de un
 * candidato. Y haya veda o no, como mucho REATRIBUCION_MAX (2) sesiones ya
 * publicadas reciben grupos por pasada, para que una versión mala del mapa no
 * vuelva a etiquetar decenas de sesiones en una noche.
 *
 * Desde el 23-11-2026 una sesión publicada no se re-extrae: se re-une con
 * `reunir:atribucion`, porque la guarda de huérfanas niega la re-extracción de
 * toda sesión citada por un hallazgo y la sesión se quedaba sin grupo para
 * siempre. La re-extracción queda para las que no tienen nada publicado.
 */
describe('hallazgos-pipeline.sh · veda electoral y tope de re-atribución', () => {
  const BASE = { GEMINI_API_KEY: 'sandbox-key', SPEAKER_MAP_CALL_BUDGET: '8' }
  const cuenta = (log: string, re: RegExp) => log.split('\n').filter((l) => re.test(l)).length
  const REEXTRAIDA = /claims re-extracted with map attribution/
  const REUNIDA = /re-unida con su mapa/
  const EN_ESPERA_POR_TOPE = /re-unión EN ESPERA \(tope/

  it('sin veda el brazo del mapa corre (control: si no, lo de abajo no prueba nada)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', BASE)
    expect(r.log).toMatch(/veda electoral: no/)
    expect(r.log).toMatch(/\[stub\] wrote pleno-speaker-map\/sandboxpleno\.json/)
  }, 120_000)

  it('en veda no se mapea ni se re-atribuye nada', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_VEDA: '2027-05-24' })
    expect(r.log).toMatch(/veda electoral: 2027-05-24/)
    expect(r.log).toMatch(/veda electoral hasta 2027-05-24/)
    expect(r.log).not.toMatch(/\[stub\] wrote pleno-speaker-map/)
  }, 120_000)

  it('si no se sabe si hay veda, se trata como veda', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_FAIL: 'veda:activa' })
    // Sólo un `veda:activa` que sale !=0 da este texto: prueba que el fallo se inyectó.
    expect(r.log, 'el fallo inyectado no se dio').toMatch(
      /veda electoral: desconocida \(veda:activa falló\)/,
    )
    expect(r.log).toMatch(/veda electoral hasta desconocida/)
    expect(r.log).not.toMatch(/\[stub\] wrote pleno-speaker-map/)
  }, 120_000)

  it('re-une como mucho 2 sesiones publicadas por pasada; las demás conservan el mapa', () => {
    const ids = ['s1', 's2', 's3', 's4']
    const dir = makeSandbox({ publicadas: ids })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: ids.join(' '),
    })
    for (const id of ids) expect(r.log).toContain(`[stub] wrote pleno-speaker-map/${id}.json`)
    expect(cuenta(r.log, REUNIDA)).toBe(2)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(2)
    // Una sesión publicada ya no se re-extrae: la guarda de huérfanas lo negaría.
    expect(cuenta(r.log, REEXTRAIDA)).toBe(0)
    expect(r.log).not.toContain('[stub] ran extract:pleno-claims')
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 2 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 0 fallida\(s\) · 2 en espera por el tope/,
    )
    // Con lo que la tubería le pasa: escribir, una sesión, tope 1 por llamada.
    expect(readFileSync(join(dir, '.stub-reunir-args'), 'utf8').trim().split('\n')).toEqual([
      '--write --max 1 --pleno s1',
      '--write --max 1 --pleno s2',
    ])
    // Y lo unido se verifica y se sella, que es lo que lo lleva a lo publicado.
    expect(r.log).toMatch(/re-verifying claims \(0 extracted · 0 re-extracted · 2 re-joined\)/)
    expect(r.log).toContain('[stub] ran verify:pleno-claims')
    expect(r.log).toMatch(/· 2 re-joined · /)
    expect(r.committed).toContain('public/data/pleno-claims-suggestions.json')

    // Su mapa ya está completo, así que no vuelven en el backlog: la pasada
    // siguiente las une desde la lista de pendientes.
    const pendientes = join(dir, '.cache/reatribucion-pendiente.txt')
    expect(readFileSync(pendientes, 'utf8').trim().split('\n')).toEqual(['s3', 's4'])
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_BACKLOG: ' ' })
    expect(r2.log).toMatch(/re-atribuciones pendientes de otras pasadas: 2/)
    expect(r2.log).toContain('✓ s3 re-unida con su mapa')
    expect(r2.log).toContain('✓ s4 re-unida con su mapa')
    expect(readFileSync(pendientes, 'utf8').trim()).toBe('')
  }, 240_000)

  it('la re-unión no necesita el backend de texto; la re-extracción sí', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    // Un `claude` que nunca contesta, como en «un backend caído…».
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho "quota" >&2\nexit 1\n')
    chmodSync(join(bin, 'claude'), 0o755)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      PATH: `${bin}:${process.env.PATH}`,
      STUB_BACKLOG: 's1 nueva1',
      LLM_BACKEND: 'claude-code',
    })
    expect(r.log, 'el backend no se dio por caído: la prueba no mide nada').toMatch(
      /DEGRADADA: sin backend de texto/,
    )
    expect(r.log).toContain('✓ s1 re-unida con su mapa')
    expect(r.log).toMatch(/nueva1 mapeado, re-extracción EN ESPERA \(sin backend de texto\)/)
  }, 120_000)

  it('cada desenlace de la re-unión se cuenta aparte y sólo «unida» y «nada» salen de la lista', () => {
    const dir = makeSandbox({ publicadas: ['a', 'b', 'c', 'd'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 'a b c',
      STUB_REUNE_NADA: 'a',
      STUB_REUNE_SIN_COTEJO: 'b',
      REATRIBUCION_MAX: '5',
    })
    expect(r.log).toMatch(/a: re-unión sin nada que unir/)
    expect(r.log).toMatch(/b: re-unión NO INTENTADA/)
    expect(r.log).toContain('✓ c re-unida con su mapa')
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 1 unida\(s\) · 1 sin nada que unir · 1 no intentada\(s\) · 0 fallida\(s\) · 0 en espera por el tope/,
    )
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('b')
  }, 120_000)

  it('una re-unión que falla no gasta tope, no tumba la noche y sigue en la lista', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1',
      STUB_FAIL: 'reunir:atribucion',
    })
    expect(r.status).toBe(0)
    expect(r.log).toMatch(/ABORTADO: stub/)
    expect(r.log).toMatch(/reunir:atribucion falló para s1/)
    expect(r.log).toMatch(
      /0 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 1 fallida\(s\)/,
    )
    expect(r.log).toMatch(/no new extractions — skipping verify/)
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('s1')
  }, 120_000)

  it('una noche sin nada que unir lo dice, a cero', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { ...BASE, STUB_BACKLOG: ' ' })
    expect(r.log).toMatch(/speaker-map backlog: none/)
    expect(r.log).toMatch(
      /re-unión de sesiones publicadas: 0 unida\(s\) · 0 sin nada que unir · 0 no intentada\(s\) · 0 fallida\(s\) · 0 en espera por el tope/,
    )
  }, 120_000)

  it('una re-extracción que una guarda deja sin efecto sigue en la lista', () => {
    // Sólo llega aquí una sesión SIN nada publicado: las publicadas se re-unen.
    const dir = makeSandbox({ publicadas: [] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 'n1 n2',
      STUB_PRESERVA: 'n1',
    })
    expect(r.log).toMatch(/n1 PRESERVED — stub/)
    expect(r.log).toMatch(/n1: re-extracción SIN EFECTO/)
    expect(r.log).toContain('✓ n2 claims re-extracted')
    expect(readFileSync(join(dir, '.cache/reatribucion-pendiente.txt'), 'utf8').trim()).toBe('n1')
  }, 120_000)

  it('un tope que no es un número se lee como 0, no como «sin tope»', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1',
      REATRIBUCION_MAX: 'dos',
    })
    expect(r.log).toMatch(/REATRIBUCION_MAX=dos no es un número/)
    expect(cuenta(r.log, REUNIDA)).toBe(0)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(1)
  }, 120_000)

  it('el tope no frena las sesiones que aún no tienen nada publicado', () => {
    const dir = makeSandbox({ publicadas: ['s1'] })
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...BASE,
      STUB_BACKLOG: 's1 nueva1 nueva2',
      REATRIBUCION_MAX: '0',
    })
    expect(cuenta(r.log, REEXTRAIDA)).toBe(2)
    expect(cuenta(r.log, EN_ESPERA_POR_TOPE)).toBe(1)
    expect(r.log).toMatch(/s1 mapeado, re-unión EN ESPERA \(tope/)
  }, 120_000)
})

/**
 * Paso 0.2 del plan de plenos (22-11-2026). El 19-11 el sondeo de las 09:30
 * pasó, la sesión OAuth de claude caducó mientras se transcribía 51k7yx y la
 * sesión más reciente se quedó sin declaraciones: nada volvía a intentarlo. Ahora
 * el sondeo se repite antes de cada extracción, y una pasada de recuperación
 * extrae las transcritas que siguen sin declaraciones, una por pasada.
 */
describe('hallazgos-pipeline.sh · recuperación de extracciones y re-sondeo', () => {
  const cuenta = (log: string, re: RegExp) => log.split('\n').filter((l) => re.test(l)).length
  /** Un `claude` que contesta las primeras `ok` veces y luego no. */
  function claudeQueCaduca(dir: string, ok: number): Record<string, string> {
    const bin = join(dir, 'fakebin')
    mkdirSync(bin, { recursive: true })
    const n = join(dir, '.claude-llamadas')
    writeFileSync(
      join(bin, 'claude'),
      `#!/bin/sh\nn=$(cat "${n}" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "${n}"\n` +
        `if [ $n -le ${ok} ]; then echo ok; exit 0; fi\n` +
        `echo "Failed to authenticate: OAuth session expired and could not be refreshed" >&2; exit 1\n`,
    )
    chmodSync(join(bin, 'claude'), 0o755)
    return { PATH: `${bin}:${process.env.PATH}`, LLM_BACKEND: 'claude-code' }
  }

  it('recupera la más reciente, una por pasada, y lo cuenta en la última línea', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva vieja',
      STUB_DECLARA: 'nueva',
    })
    expect(r.log).toMatch(/recuperación: 2 sesión\(es\) por extraer o completar/)
    expect(r.log).toContain('✓ nueva recuperada: 1 declaración(es)')
    expect(r.log).not.toMatch(/recuperando la extracción de vieja/)
    expect(r.log).toMatch(/recuperación: tope alcanzado/)
    expect(r.log).toMatch(/done · .*\(1 recuperada\(s\)\)/)
  }, 120_000)

  it('sin nada pendiente lo dice (control: la consulta corrió)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {})
    expect(r.log).toMatch(/recuperación: ninguna sesión transcrita espera extracción/)
    // Y pide la constancia: sin ella, `check:runs` lee esta pasada como perdida.
    expect(readFileSync(join(dir, '.stub-cola-args'), 'utf8')).toContain('--constancia')
  }, 120_000)

  it('una sesión que no da declaraciones con claude vivo sale de la cola a los FALLOS_MAX intentos', () => {
    const dir = makeSandbox()
    const env = { STUB_PENDIENTES: 'vacia', FALLOS_MAX: '2' }
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r1.log).toMatch(/recuperando la extracción de vacia/)
    expect(r1.log).toMatch(/la recuperación de vacia no se completó \(intento 1 de 2/)
    expect(readFileSync(join(dir, '.cache/extraccion-fallos.txt'), 'utf8').trim()).toBe('vacia 1')
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r2.log).toMatch(/⚠ vacia: 2 recuperaciones sin completarse con claude vivo/)
    expect(readFileSync(join(dir, '.cache/extraccion-sin-declaraciones.txt'), 'utf8').trim()).toBe(
      'vacia',
    )
    expect(readFileSync(join(dir, '.cache/extraccion-fallos.txt'), 'utf8').trim()).toBe('')
  }, 240_000)

  it('un fallo con claude caído después no cuenta como intento de la sesión', () => {
    const dir = makeSandbox()
    // 1: 09:30 · 2: antes de recuperar · 3: tras el fallo (ya no contesta).
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 2),
      STUB_PENDIENTES: 'nueva',
    })
    expect(r.log).toMatch(/recuperando la extracción de nueva/)
    expect(r.log).toMatch(/quedó incompleta con claude caído — no cuenta como intento/)
    expect(existsSync(join(dir, '.cache/extraccion-fallos.txt'))).toBe(false)
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBe(3)
  }, 120_000)

  it('una extracción a medias se apunta, vuelve a la cola y sale de la lista al completarse', () => {
    const dir = makeSandbox()
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
      STUB_PARCIAL: 'nueva',
    })
    expect(r1.log).toMatch(/⚠ nueva extraída a medias/)
    expect(r1.log).toContain('✓ nueva recuperada: 1 declaración(es) — aún a medias')
    const parciales = join(dir, '.cache/extraccion-parcial.txt')
    expect(readFileSync(parciales, 'utf8').trim()).toBe('nueva')
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(r2.log).toContain('✓ nueva recuperada: 1 declaración(es)')
    expect(r2.log).not.toMatch(/aún a medias/)
    expect(readFileSync(parciales, 'utf8').trim()).toBe('')
  }, 240_000)

  it('una que se queda a medias en cada pasada también sale de la cola a los FALLOS_MAX', () => {
    const dir = makeSandbox()
    const env = {
      STUB_PENDIENTES: 'terca',
      STUB_DECLARA: 'terca',
      STUB_PARCIAL: 'terca',
      FALLOS_MAX: '2',
    }
    const r1 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r1.log).toContain('✓ terca recuperada: 1 declaración(es) — aún a medias')
    expect(r1.log).toMatch(/recuperación de terca no se completó \(intento 1 de 2.*a medias/)
    const r2 = runScript(dir, 'scripts/hallazgos-pipeline.sh', env)
    expect(r2.log).toMatch(/⚠ terca: 2 recuperaciones sin completarse/)
    expect(readFileSync(join(dir, '.cache/extraccion-sin-declaraciones.txt'), 'utf8').trim()).toBe(
      'terca',
    )
    expect(readFileSync(join(dir, '.cache/extraccion-parcial.txt'), 'utf8').trim()).toBe('')
  }, 240_000)

  it('RECUPERA_MAX=0 la apaga y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_PENDIENTES: 'nueva',
      RECUPERA_MAX: '0',
    })
    expect(r.log).toMatch(/recuperación: RECUPERA_MAX=0 — apagada/)
    expect(r.log).not.toMatch(/recuperando la extracción/)
  }, 120_000)

  it('si la consulta falla, la pasada sigue y lo dice', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', { STUB_FAIL: 'extraccion:pendiente' })
    expect(r.log).toMatch(/warn: extraccion:pendiente falló/)
    expect(r.log).toMatch(/done ·/)
  }, 120_000)

  it('si claude caduca a mitad de pasada, la recuperación espera y la pasada queda DEGRADADA', () => {
    const dir = makeSandbox()
    // 1 = el sondeo de las 09:30 pasa; el de antes de extraer, no.
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 1),
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(r.log).toMatch(
      /claude-code dejó de contestar a mitad de pasada — Failed to authenticate/,
    )
    expect(r.log).toMatch(/recuperación de nueva EN ESPERA/)
    expect(r.log).not.toMatch(/recuperando la extracción de nueva/)
    expect(r.log).toMatch(/done · .*DEGRADADA/)
    // Exactamente dos sondeos: el de las 09:30 y el de antes de recuperar. Si
    // alguien añade otro antes, `ok=1` dejaría de modelar lo que dice.
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBe(2)
  }, 120_000)

  it('con claude vivo en los dos sondeos, sí recupera (control del anterior)', () => {
    const dir = makeSandbox()
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 99),
      STUB_PENDIENTES: 'nueva',
      STUB_DECLARA: 'nueva',
    })
    expect(cuenta(r.log, /dejó de contestar a mitad de pasada/)).toBe(0)
    expect(r.log).toContain('✓ nueva recuperada')
    expect(Number(readFileSync(join(dir, '.claude-llamadas'), 'utf8'))).toBeGreaterThanOrEqual(2)
  }, 120_000)

  /** El pleno p1 tiene vídeo: el bucle de transcripción lo transcribe. */
  function conVideoP1(dir: string): void {
    writeFileSync(
      join(dir, 'public/data/pleno-videos.json'),
      '{"items":[{"id":"video-p1","plenoDate":"2020-01-01"}]}\n',
    )
    git(dir, 'add', '--', 'public/data/pleno-videos.json')
    git(dir, 'commit', '-qm', 'arenero: el pleno p1 tiene vídeo')
    git(dir, 'push', '-q', 'origin', 'main')
  }

  it('el 19-11: claude caduca tras transcribir — la extracción espera y no se transcribe más', () => {
    const dir = makeSandbox()
    conVideoP1(dir)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      ...claudeQueCaduca(dir, 1),
      STUB_NOOP: '1',
    })
    expect(r.log, 'no llegó a transcribir p1').toMatch(/transcribing p1/)
    expect(r.log).toMatch(/p1 transcrito; extracción EN ESPERA \(claude no contesta\)/)
    expect(r.log).not.toMatch(/extracting claims from p1/)
    expect(r.log).not.toMatch(/extracting vote suggestions for p1/)
  }, 120_000)

  it('con claude vivo extrae lo que transcribe, y la recuperación no repite esa sesión', () => {
    const dir = makeSandbox()
    conVideoP1(dir)
    const r = runScript(dir, 'scripts/hallazgos-pipeline.sh', {
      STUB_NOOP: '1',
      STUB_PENDIENTES: 'p1 otra',
      STUB_DECLARA: 'otra',
    })
    expect(r.log).toMatch(/extracting claims from p1/)
    expect(r.log).toMatch(/recuperando la extracción de otra/)
    expect(r.log).not.toMatch(/recuperando la extracción de p1/)
    expect(r.log).toMatch(/extracting vote suggestions for otra/)
  }, 120_000)
})

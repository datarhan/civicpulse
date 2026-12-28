/**
 * Health signals worth waking a human for, and the rules that decide.
 *
 * This repo has ten checks and no delivery. They run nightly, write to logs,
 * and the logs are read when someone already suspects a problem — which is
 * exactly the moment a monitor is no longer useful. Every incident this week
 * was found by looking, not by being told: the bot had been down for hours, the
 * nightly had been red for three days, an embedding corpus had been silently
 * returning nothing, and a merge conflict sat in `main` for a day.
 *
 * So the scarce resource is not detection, it is ATTENTION. Two consequences
 * shape everything here:
 *
 *   · Only signals a person would act on TODAY get pushed. Vocabulary drift and
 *     best-effort cadence stay in the log where they belong. A monitor that
 *     reports everything gets muted, and a muted monitor is worse than none —
 *     it looks like coverage.
 *   · Every alert must name the CAUSE and the remedy. "Pipeline stalled" sends
 *     you digging; "OpenAI has no credit, add funds at <url>" is fixable from a
 *     phone. That difference is the whole product.
 *
 * Pure module: observations in, alerts out. No fs, no network, no clock — the
 * caller supplies `now`, so the rules are testable without waiting three days
 * for a real stall.
 */

import { YTDLP_STALE_DAYS, ytDlpAgeDays } from './ytdlp-age'

export type Severity = 'critical' | 'warning'

export interface Alert {
  code: string
  severity: Severity
  title: string
  /** What is wrong, in one sentence a person can act on. */
  detail: string
  /** What to do about it. Omitted when the cause is not yet known. */
  remedy?: string
}

/** Everything the rules need, gathered by the caller. */
export interface Observations {
  now: Date
  /** Long-running jobs: when each last made progress, and whether work remains. */
  pipelines: {
    name: string
    lastProgressAt: Date | null
    pending: number
    /** Stall threshold in days — differs per pipeline cadence. */
    stallDays: number
    /** Diagnosed cause, when the caller could determine one. */
    cause?: string | null
  }[]
  /** Bot /health reachability. null = not checked. */
  botHealthy: boolean | null
  /** Public site reachability. null = not checked. */
  siteHealthy: boolean | null
  /** Newest published item per feed-backed dataset. */
  sources: { name: string; newestItemAt: Date | null; expectDays: number }[]
  /** Consecutive failed nightly runs. */
  nightlyFailStreak: number
  /**
   * Lo que contesta `yt-dlp --version`; null si no contesta. Opcional porque
   * ops-alarm corre en un runner que no baja audio y no lo mira.
   */
  ytdlp?: { version: string | null }
  /** Integrity check failures, already run by the caller. */
  integrity: { check: string; message: string }[]
  /**
   * Guardas que salieron 0 diciendo, con su propia marca, que no midieron —
   * todo o una parte—, y desde cuándo lo dicen sin un día que midiera en medio.
   * Las llena quien las ejecuta, con `clasificarGuarda` y `rachasSinComprobar`.
   */
  sinComprobar: { check: string; motivo: string; desde: Date }[]
  /**
   * Guardas a las que aún no les ha llegado nada que mirar: una nota, sin racha
   * ni aviso. Opcional porque ops-alarm no corre ninguna que pueda decirlo.
   */
  nadaTodavia?: { check: string; motivo: string }[]
}

/** A nightly can fail once for a flaky upstream; three in a row is a pattern. */
export const NIGHTLY_STREAK_ALARM = 3

/** Cada cuántos días se repite un parte cuyos avisos no han cambiado. */
export const RENOTIFY_DAYS = 3

/** Días seguidos sin comprobar a partir de los cuales una guarda tiene aviso propio. */
export const RACHA_SIN_COMPROBAR_DIAS = 7

/** Cada cuántos días se repite un parte que sólo trae avisos de guardas sin comprobar. */
export const REPETIR_SIN_COMPROBAR_DIAS = 7

const PREFIJO_SIN_COMPROBAR = 'sin-comprobar:'

/**
 * Cuántas noches seguidas lleva la nocturna sin terminar en verde.
 *
 * Recibe las conclusiones de GitHub Actions de la más reciente a la más
 * antigua. Corta con el primer `success`, porque la racha es lo que va desde
 * hoy hacia atrás.
 *
 * Contaba SÓLO `failure` y cortaba con cualquier otra cosa, y ahí se perdía
 * entera: una nocturna que agota su tiempo concluye `cancelled`, de modo que un
 * `cancelled` a la cabeza devolvía 0. El 7-09-2026 el digest publicó
 * «nocturnas-en-rojo=0» sobre `['cancelled','failure','failure','failure',
 * 'cancelled','success']` —cinco noches sin verde— y la alarma, que salta a las
 * tres, llevaba tres días sin poder saltar mientras `officials.json` y
 * `transparency-docs.json` se quedaban congelados a la vista de todos.
 *
 * La regla es la 2 de DATA_INTEGRITY: una ejecución tiene que DEMOSTRAR que
 * hizo el trabajo. `cancelled`, `timed_out` y `skipped` no lo demuestran, así
 * que cuentan como noche roja igual que `failure`. Sólo el verde absuelve.
 *
 * Una ejecución todavía viva (`conclusion` nula) no ha concluido nada: ni suma
 * ni corta. Si cortara, lanzar la nocturna a mano silenciaría la racha entera
 * mientras corre, que es el mismo agujero por otra puerta.
 */
export function contarNochesEnRojo(conclusiones: readonly (string | null | undefined)[]): number {
  let n = 0
  for (const c of conclusiones ?? []) {
    if (c == null || c === '') continue // en curso: aún no ha concluido
    if (c === 'success') break
    n++
  }
  return n
}

export function evaluateHealth(o: Observations): Alert[] {
  const alerts: Alert[] = []

  // 1 · The bot. Highest stakes in the system: while it is down a citizen files
  // a queja and nothing receives it. There is no retry and no queue — the
  // message is simply lost, and the person believes they reported something.
  if (o.botHealthy === false) {
    alerts.push({
      code: 'bot-down',
      severity: 'critical',
      title: 'El bot no responde',
      detail:
        'Mientras esté caído, las quejas que envíe cualquier vecino se pierden: no hay reintento ' +
        'ni cola, y quien escribe cree que ha denunciado algo.',
      remedy: 'Revisa `fly status` y `fly logs` en munigraph-ribarroja.',
    })
  }

  if (o.siteHealthy === false) {
    alerts.push({
      code: 'site-down',
      severity: 'critical',
      title: 'La web pública no responde',
      detail: 'civicpulse.es no devuelve 200.',
      remedy: 'Comprueba el último despliegue en Vercel.',
    })
  }

  // 2 · Stalled pipelines. Silent by construction: nothing changes on the site,
  // the work simply stops happening.
  for (const p of o.pipelines) {
    if (p.pending <= 0) continue
    const days =
      p.lastProgressAt === null
        ? Infinity
        : (o.now.getTime() - p.lastProgressAt.getTime()) / 86_400_000
    if (days < p.stallDays) continue
    alerts.push({
      code: `stall:${p.name}`,
      severity: 'warning',
      title: `${p.name} sin avanzar`,
      detail: `${p.pending} pendiente(s) y ${days === Infinity ? 'ningún avance registrado' : `sin avance desde hace ${days.toFixed(1)} días`}.`,
      remedy: p.cause ?? undefined,
    })
  }

  // 3 · A source that stopped publishing. The hard part is that "the town hall
  // is quiet in August" and "our scraper broke" look identical from here — the
  // file refreshes nightly either way. This only reports the observation and
  // says so honestly rather than asserting a fault.
  for (const s of o.sources) {
    if (s.newestItemAt === null) continue
    const days = (o.now.getTime() - s.newestItemAt.getTime()) / 86_400_000
    if (days < s.expectDays) continue
    alerts.push({
      code: `silent:${s.name}`,
      severity: 'warning',
      title: `${s.name} sin contenido nuevo`,
      detail:
        `El ítem más reciente tiene ${days.toFixed(1)} días (se esperaba algo cada ${s.expectDays}). ` +
        `El fichero se regenera cada noche, así que esto NO distingue por sí solo entre ` +
        `"la fuente está callada" y "el scraper se rompió".`,
      remedy: 'Abre el feed original y compara con nuestro ítem más reciente.',
    })
  }

  if (o.nightlyFailStreak >= NIGHTLY_STREAK_ALARM) {
    alerts.push({
      code: 'nightly-red',
      severity: 'warning',
      title: `Nocturna en rojo ${o.nightlyFailStreak} noches seguidas`,
      detail:
        'Los datos que sí se refrescan se comitean igual, pero el despliegue queda bloqueado, ' +
        'así que la web se queda con lo último que subió una persona.',
      remedy: 'gh run list --workflow=nightly-scrape.yml',
    })
  }

  // 4 · El binario que baja el audio de los plenos. Caduca en el calendario de
  // YouTube, y el aviso sólo salía en el log de la tubería: en diciembre de 2026
  // llegó a 127 días con las descargas rechazadas sin que el parte lo dijera.
  if (o.ytdlp) {
    const { version } = o.ytdlp
    const dias = version === null ? null : ytDlpAgeDays(version, o.now)
    if (dias === null) {
      alerts.push({
        code: 'ytdlp-sin-medir',
        severity: 'warning',
        title: 'yt-dlp sin comprobar',
        detail:
          version === null
            ? 'No contesta a `yt-dlp --version`: sin él no se baja el audio de ningún pleno.'
            : 'Su versión no se lee como una fecha, así que no se sabe si es viejo.',
        remedy: 'yt-dlp --version; si falta, brew install yt-dlp',
      })
    } else if (dias > YTDLP_STALE_DAYS) {
      alerts.push({
        code: 'ytdlp-viejo',
        severity: 'warning',
        title: 'yt-dlp desactualizado',
        detail:
          `Su versión tiene ${dias} días. YouTube deja de atender a las viejas, y entonces ` +
          'no se baja el audio de los plenos.',
        remedy: 'brew upgrade yt-dlp',
      })
    }
  }

  for (const i of o.integrity) {
    alerts.push({
      code: `integrity:${i.check}`,
      severity: 'critical',
      title: `Integridad: ${i.check}`,
      detail: i.message,
      remedy: `npm run ${i.check}`,
    })
  }

  // 5 · Una guarda que lleva una semana sin medir. El primer día no avisa: el
  // caso crónico es una web pública que contesta 403, y un rojo diario por eso
  // enseña a silenciar el canal. Pero a los siete días seguidos ya no es una
  // red ajena que falló una noche, es una guarda que dejó de guardar —el
  // «verde por no correr» que este parte existe para cerrar—, y avisa con su
  // propio código, que es lo que la hace volver a sonar si otra se le suma.
  for (const s of o.sinComprobar) {
    const dias = diasDeCalendario(s.desde, o.now)
    if (!(dias >= RACHA_SIN_COMPROBAR_DIAS)) continue
    alerts.push({
      code: `${PREFIJO_SIN_COMPROBAR}${s.check}`,
      severity: 'warning',
      title: `${s.check} lleva ${dias} días sin comprobar`,
      detail:
        `Lo que no midió, en sus palabras: «${s.motivo}». Así desde el ` +
        `${s.desde.toISOString().slice(0, 10)}; mientras, su salida 0 no es un visto bueno.`,
      remedy:
        'Dos salidas: que vuelva a medir —lo que se lo impide lo dice su motivo—, o retira o ' +
        `redefine esa parte en la guarda. npm run ${s.check}`,
    })
  }

  return alerts
}

/**
 * Días de calendario (UTC) entre dos instantes. El parte corre una vez al día,
 * y unos minutos de más o de menos no pueden pasar un aviso al día siguiente:
 * contando múltiplos de 24 h, un séptimo día que arranca un minuto antes que el
 * primero era todavía el sexto. Una fecha inválida da NaN, que no alcanza
 * ningún umbral.
 */
function diasDeCalendario(desde: Date, hasta: Date): number {
  const dia = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  return Math.round((dia(hasta) - dia(desde)) / 86_400_000)
}

/**
 * Cuánto texto de un check cabe en su aviso.
 *
 * Eran 200 y la frase de `nothing-attempted` se cortaba a media palabra, justo
 * antes de «setup, credentials or a dependency» — que es la mitad accionable.
 */
export const CHECK_DETAIL_MAX = 320

/**
 * Un renglón que un check marca como hallazgo: `ERROR`, `FATAL` o `✗`.
 *
 * Kebab-case con al menos un guion, para que `[nothing-attempted]` cuente y
 * `[0.0` o `[12` no.
 */
const FINDING_LINE_RE = /(?:^|\s)(?:ERROR|FATAL)\b|✗/
const FINDING_CODE_RE = /\[([a-z0-9]+(?:-[a-z0-9]+)+)\]/g

/**
 * El renglón de un check que explica QUÉ falló, no cuántos fallos hubo.
 *
 * `monitor-health` se quedaba con las dos últimas líneas de un check caído. Casi
 * todos imprimen sus hallazgos primero y su resumen al final, así que lo que
 * llegaba al móvil era la aritmética: «5 run(s) · 4 error(s)», sin decir cuáles.
 * El 19-ago eso fue la diferencia entre un aviso accionable y cuatro noches de
 * barrido muerto — el motivo, una descarga rota, estaba tres líneas más arriba.
 *
 * Prefiere los renglones marcados; si no hay ninguno cae a la cola de siempre,
 * así que un check que ya se leía bien no empeora.
 */
export function pickCheckDiagnosis(output: string): string {
  const lines = output
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const flagged = lines.filter((l) => FINDING_LINE_RE.test(l))
  if (flagged.length === 0) return lines.slice(-2).join(' · ').slice(0, CHECK_DETAIL_MAX) || 'falló'

  // El recuento por TIPO, no dos renglones cualesquiera. Medido contra los
  // manifiestos reales del 19 al 22-ago-2026: una semana de `check:runs` son
  // ~14 hallazgos de tres clases repetidas y una decena de cabeceras `✗`, así
  // que quedarse con los dos primeros renglones marcados devolvía dos cabeceras
  // y se dejaba fuera el `nothing-attempted` que explicaba la avería.
  //
  // Nombrar todas las clases también es lo que hace útil la huella: los códigos
  // van entre corchetes a propósito, porque `alertFingerprint` los lee de aquí.
  // Así, una clase de fallo NUEVA vuelve a sonar aunque las otras sigan igual.
  const tally = new Map<string, number>()
  for (const l of flagged) {
    const m = /\[([a-z0-9]+(?:-[a-z0-9]+)+)\]/.exec(l)
    if (m) tally.set(m[1], (tally.get(m[1]) ?? 0) + 1)
  }
  const head = [...tally].map(([code, n]) => `[${code}]×${n}`).join(' · ')
  // `flagged[0]` y no el primero con código: en `check:runs` el primer renglón
  // marcado es la pasada MÁS vencida, que no lleva código y es justo el hecho
  // que nueve días de silencio hicieron caro en agosto de 2026.
  return (head ? `${head} — ${flagged[0]}` : flagged.slice(0, 2).join(' · ')).slice(
    0,
    CHECK_DETAIL_MAX,
  )
}

/**
 * Las dos marcas con las que una guarda dice que salió 0 sin haber medido —
 * todo, o una parte—. Son las suyas, no unas que el parte les imponga:
 * «SALTADO, jamás ok» (check:veredictos, check:verified-compose,
 * check:solicitudes) y «NO COMPROBADO, que no es un visto bueno» (check:queues,
 * check:officials-corrections, check:basemap, check:wms, check:privado,
 * check:eficiencia-findings, check:hooks, check:runs).
 *
 * En mayúsculas y como palabras enteras, a propósito: las salidas normales de
 * cada noche llevan la familia en minúscula —el recuento `no-comprobado 0` de
 * check:officials-corrections, «saltados 24 binarios» en check:privado—, y una
 * marca que casara con ellas pintaría «sin comprobar» todas las noches. Una
 * guarda que gane un camino que sale 0 sin medir tiene que imprimir una de las
 * dos: si lo dice con otras palabras, el parte la lee como limpia.
 */
export const MARCAS_SIN_COMPROBAR = ['SALTADO', 'NO COMPROBADO'] as const
const MARCA_RE = new RegExp(`\\b(?:${MARCAS_SIN_COMPROBAR.join('|')})\\b`)

/**
 * La marca de lo que todavía no existe. No es «sin comprobar»: ahí había algo
 * que medir y no se midió; aquí no hay nada, y esperar una semana no lo cambia.
 * La primera réplica a un resultado puede tardar años, y un aviso semanal hasta
 * entonces enseñaría a no leer los demás.
 *
 * Sólo puede decirla una guarda que haya descartado que lo suyo existiera y se
 * haya perdido (`check:resultados-replicas` se lo pregunta a git).
 */
export const MARCA_NADA_TODAVIA = 'SIN RÉPLICAS TODAVÍA'

/** Cómo acabó una guarda ya ejecutada, leído de su código de salida y de lo que imprimió. */
export type DesenlaceDeGuarda =
  | { desenlace: 'limpia' }
  | { desenlace: 'fallo'; mensaje: string }
  | { desenlace: 'sin-comprobar'; motivo: string }
  | { desenlace: 'nada-todavia'; motivo: string }

/**
 * El renglón con el que la guarda dice que no midió, junto con lo que sangra
 * por debajo de él —check:queues parte su aviso en tres renglones—, o null.
 * Se para en el primero que no sangra más: en check:officials-corrections los
 * dos ejes van a la misma sangría, y el de la fuente no explica el salto de la
 * vigencia.
 */
function renglonSinComprobar(salida: string): string | null {
  const renglones = salida.split('\n')
  const i = renglones.findIndex((l) => MARCA_RE.test(l))
  if (i === -1) return null
  const sangria = (l: string) => l.length - l.trimStart().length
  const tramo = [renglones[i]]
  for (const l of renglones.slice(i + 1)) {
    if (l.trim() === '' || sangria(l) <= sangria(renglones[i])) break
    tramo.push(l)
  }
  return tramo.join(' ').replace(/\s+/g, ' ').trim().slice(0, CHECK_DETAIL_MAX)
}

/**
 * Lo que una guarda ya ejecutada deja dicho: limpia, fallo, sin comprobar o que
 * aún no hay nada que mirar.
 *
 * Hasta el 06-10-2026 `monitor-health` leía cualquier salida 0 como limpia, y
 * las guardas que imprimen SALTADO o NO COMPROBADO —sin base en disco, sin
 * `editorial/`, con una web en 403— entraban en el parte como «sin fallos»,
 * que cerraba con «✓ sin avisos». Cada guarda lo decía; el parte lo doblaba.
 * Es la regla 2 de DATA_INTEGRITY: «nunca intentado» no es «sin cambios».
 *
 * El código manda sobre la marca: una guarda en rojo que además dice SALTADO
 * sigue en rojo, porque si la marca pudiera más, el SALTADO de paso de un rojo
 * lo bajaría a un aviso semanal. Sin código —la mataron, o no arrancó— es un
 * fallo: no hay nada que absolver.
 */
export function clasificarGuarda(codigo: number | null, salida: string): DesenlaceDeGuarda {
  if (codigo !== 0) return { desenlace: 'fallo', mensaje: pickCheckDiagnosis(salida) }
  const motivo = renglonSinComprobar(salida)
  if (motivo) return { desenlace: 'sin-comprobar', motivo }
  const nada = salida.split('\n').find((l) => l.includes(MARCA_NADA_TODAVIA))
  return nada
    ? { desenlace: 'nada-todavia', motivo: nada.trim().slice(0, CHECK_DETAIL_MAX) }
    : { desenlace: 'limpia' }
}

/**
 * Desde cuándo lleva cada guarda sin comprobar, de una pasada a la siguiente.
 *
 * Conserva el primer día de las que siguen sin medir, abre racha hoy para las
 * nuevas y suelta todas las demás: el primer día que una guarda mide, la racha
 * se corta. También el día que falla, porque ese día su aviso crítico ya tiene
 * a alguien mirándola. Una fecha que no se deja leer no fabrica una racha:
 * empieza hoy.
 */
export function rachasSinComprobar(
  previas: Readonly<Record<string, string>>,
  hoy: readonly string[],
  now: Date,
): Record<string, string> {
  const rachas: Record<string, string> = {}
  for (const check of hoy) {
    const antes = previas[check]
    rachas[check] =
      typeof antes === 'string' && Number.isFinite(Date.parse(antes)) ? antes : now.toISOString()
  }
  return rachas
}

/**
 * Stable key for de-duplication: same problems ⇒ same fingerprint.
 *
 * La huella era sólo `a.code`, y eso silenció el único aviso que sirvió. El
 * 19-ago `check:runs` avisó sin nombrar el fallo; el 21 avisó nombrándolo
 * —`nothing-attempted`— y se descartó por repetido, porque para la huella los
 * dos eran `integrity:check:runs`. Un fallo DISTINTO del mismo check tiene que
 * volver a sonar.
 *
 * Se añaden los códigos de hallazgo, no el texto entero: `check:cadence` y
 * `check:surfaces` llevan cifras y listas de rutas que cambian en cada pasada, y
 * meterlas aquí cambiaría un aviso perdido por un aviso cada dos días, que es la
 * fatiga que `RENOTIFY_DAYS` existe para evitar. Estrictamente más sensible que
 * antes, e inerte para los checks que no emiten códigos.
 */
export function alertFingerprint(alerts: readonly Alert[]): string {
  return alerts
    .map((a) => {
      const codes = [...new Set([...a.detail.matchAll(FINDING_CODE_RE)].map((m) => m[1]))].sort()
      return codes.length > 0 ? `${a.code}(${codes.join(',')})` : a.code
    })
    .sort()
    .join('|')
}

/**
 * ¿Sale hoy el parte? Sale si sus avisos cambiaron y, si no, cuando el último
 * envío cumple su cadencia: `RENOTIFY_DAYS`, o `REPETIR_SIN_COMPROBAR_DIAS` si
 * todo lo que trae son guardas sin comprobar. Así un 403 crónico cuesta un
 * mensaje a la semana; con cualquier otro aviso delante, el parte sale por ése
 * y el salto viaja dentro sin costar otro.
 *
 * Cuenta días de calendario: con múltiplos de 24 h, el tercer día que arranca
 * unos minutos antes que el envío esperaba al cuarto.
 */
export function tocaEnviar(
  alerts: readonly Alert[],
  previo: { fingerprint?: string | null; at?: string | null } | null,
  now: Date,
): boolean {
  if (alerts.length === 0) return false
  if (!previo || previo.fingerprint !== alertFingerprint(alerts)) return true
  const ultimo = previo.at ? new Date(previo.at) : null
  if (!ultimo || !Number.isFinite(ultimo.getTime())) return true
  const cadencia = alerts.every((a) => a.code.startsWith(PREFIJO_SIN_COMPROBAR))
    ? REPETIR_SIN_COMPROBAR_DIAS
    : RENOTIFY_DAYS
  return diasDeCalendario(ultimo, now) >= cadencia
}

/**
 * El texto del parte. Las guardas sin comprobar que aún no tienen aviso propio
 * van al final, en su bloque, para que quien lo lee sepa qué guardas «limpias»
 * no midieron. Informan, no avisan: no entran en la huella, así que un salto
 * que aparece o se cura no reenvía un parte que no ha cambiado.
 */
export function formatAlerts(
  alerts: readonly Alert[],
  sinComprobar: Observations['sinComprobar'] = [],
): string {
  if (alerts.length === 0) return ''
  const crit = alerts.filter((a) => a.severity === 'critical')
  const warn = alerts.filter((a) => a.severity === 'warning')
  const lines: string[] = []
  lines.push(`<b>CivicPulse · ${alerts.length} aviso(s)</b>`)
  for (const a of [...crit, ...warn]) {
    lines.push('')
    lines.push(`${a.severity === 'critical' ? '🔴' : '🟠'} <b>${a.title}</b>`)
    lines.push(a.detail)
    if (a.remedy) lines.push(`↳ <i>${a.remedy}</i>`)
  }
  const conAviso = new Set(alerts.map((a) => a.code))
  const pendientes = sinComprobar.filter((s) => !conAviso.has(`${PREFIJO_SIN_COMPROBAR}${s.check}`))
  if (pendientes.length > 0) {
    lines.push('')
    lines.push(
      `⚪ <b>Sin comprobar</b> — aún sin aviso propio; lo tienen a los ` +
        `${RACHA_SIN_COMPROBAR_DIAS} días seguidos`,
    )
    for (const s of pendientes) lines.push(`· ${s.check} — ${s.motivo}`)
  }
  return lines.join('\n')
}

/**
 * El renglón de integridad de `--explain`. Dice «sin fallos» sólo si todas las
 * guardas midieron: con una sin comprobar al lado, era un visto bueno que nadie
 * había dado.
 */
export function resumenIntegridad(
  o: Pick<Observations, 'integrity' | 'sinComprobar' | 'nadaTodavia'>,
): string {
  const partes: string[] = []
  if (o.integrity.length > 0) partes.push(o.integrity.map((i) => i.check).join(', '))
  if (o.sinComprobar.length > 0) {
    partes.push(`sin comprobar: ${o.sinComprobar.map((s) => s.check).join(', ')}`)
  }
  const resumen = partes.join(' · ') || 'sin fallos'
  const nada = (o.nadaTodavia ?? []).map((s) => s.check)
  return nada.length > 0 ? `${resumen} · nada que mirar todavía: ${nada.join(', ')}` : resumen
}

/** El cierre de un parte sin avisos: el ✓, sólo si todo midió. */
export function lineaSinAvisos(sinComprobar: Observations['sinComprobar']): string {
  if (sinComprobar.length === 0) return '✓ sin avisos'
  return (
    `sin avisos, pero ${sinComprobar.length} guarda(s) sin comprobar: ` +
    `${sinComprobar.map((s) => s.check).join(', ')} — eso no es un visto bueno`
  )
}

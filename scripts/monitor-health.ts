#!/usr/bin/env tsx
/**
 * monitor-health — gather the signals, decide with `health-monitor`, push a
 * single Telegram digest when something needs a person today.
 *
 * One monitor rather than one per subsystem, deliberately. Five separate
 * alerters produce five notifications for one bad night, and the second time
 * that happens they all get muted together.
 *
 *   npm run monitor:health                # alert if something is wrong
 *   npm run monitor:health -- --dry-run   # print; never send, never write state
 *   npm run monitor:health -- --force     # send even if unchanged
 *
 * Each guard ends one of four ways (`clasificarGuarda`): red, clean, «sin
 * comprobar» — exit 0 with its own SALTADO / NO COMPROBADO — or «nada todavía»,
 * when what it guards has never existed. «Sin comprobar» is never folded into
 * «sin fallos»; after seven days in a row it is its own weekly warning (see
 * `evaluateHealth` and `tocaEnviar`). «Nada todavía» is a plain note.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, renameSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  evaluateHealth,
  alertFingerprint,
  formatAlerts,
  clasificarGuarda,
  contarNochesEnRojo,
  lineaSinAvisos,
  rachasSinComprobar,
  resumenIntegridad,
  tocaEnviar,
  type DesenlaceDeGuarda,
  type Observations,
} from '../src/scraper/health-monitor'
import { transcriptionPending, TRANSCRIBE_BLOCKLIST_IDS } from '../src/scraper/transcribe-blocklist'
import { cotejarEnDisco } from './lib/cotejo-compose'
import { subidasRetenidasEnDisco } from './lib/subidas-retenidas'
import { ytDlpVersion } from './lib/ytdlp-version'
import { medirEnDisco } from './rendimiento-plenos'
import {
  avisoDePasada,
  leerPrevia,
  lineaRendimiento,
  lineaUltimaPasada,
} from '../src/scraper/rendimiento-plenos'

const STATE = resolve('.health-monitor-state.json')
const DATA = resolve('public/data')

/**
 * Lo que el parte recuerda de una pasada a la siguiente: la huella y la fecha
 * del último envío, para no repetirse, y desde cuándo lleva cada guarda sin
 * comprobar, para avisar a la semana. Sólo lo escribe una pasada de verdad:
 * `--dry-run` no toca nada, o una prueba a mano a deshoras movería las rachas.
 */
interface EstadoDelParte {
  fingerprint: string
  at: string | null
  sinComprobarDesde: Record<string, string>
}

function leerEstado(): EstadoDelParte {
  const j = readJson(STATE) ?? {}
  return {
    fingerprint: typeof j.fingerprint === 'string' ? j.fingerprint : '',
    at: typeof j.at === 'string' ? j.at : null,
    sinComprobarDesde:
      j.sinComprobarDesde && typeof j.sinComprobarDesde === 'object' ? j.sinComprobarDesde : {},
  }
}

function guardarEstado(e: EstadoDelParte): void {
  // tmp + rename: dos partes a la vez (el de las 11:00 y el de tras la tubería
  // de plenos) ya no se pisan —los pone en fila el cerrojo de
  // monitor-health-cron.sh—, pero uno que muere a media escritura dejaría un
  // estado roto que el siguiente leería como «nunca avisé».
  writeFileSync(`${STATE}.tmp`, JSON.stringify(e) + '\n')
  renameSync(`${STATE}.tmp`, STATE)
}

function readJson(p: string): any {
  try {
    return JSON.parse(readFileSync(p, 'utf8'))
  } catch {
    return null
  }
}

function botEnv(key: string): string | undefined {
  if (process.env[key]) return process.env[key]
  const p = resolve('bot/.env')
  if (!existsSync(p)) return undefined
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = new RegExp(`^${key}=(.*)$`).exec(line.trim())
    if (m) return m[1]
  }
  return undefined
}

async function reachable(url: string): Promise<boolean | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: 'follow' })
    return r.ok
  } catch {
    return false
  }
}

/** Newest mtime among files in a directory — "when did this last make progress". */
function newestMtime(dir: string, suffix = '.txt'): Date | null {
  if (!existsSync(dir)) return null
  let ms = 0
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(suffix)) continue
    try {
      ms = Math.max(ms, statSync(resolve(dir, f)).mtimeMs)
    } catch {
      /* ignore */
    }
  }
  return ms ? new Date(ms) : null
}

function newestItem(file: string, pick: (x: any) => string | undefined): Date | null {
  const j = readJson(resolve(DATA, file))
  const arr = j?.items ?? j?.rows ?? []
  if (!Array.isArray(arr) || arr.length === 0) return null
  const ts = arr
    .map(pick)
    .filter(Boolean)
    .map((d) => new Date(d as string).getTime())
    .filter(Number.isFinite)
  return ts.length ? new Date(Math.max(...ts)) : null
}

function nightlyFailStreak(): number {
  try {
    const out = execFileSync(
      'gh',
      ['run', 'list', '--workflow=nightly-scrape.yml', '--limit', '8', '--json', 'conclusion'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
    const runs = JSON.parse(out) as { conclusion: string | null }[]
    // El conteo vive en el módulo puro y está probado contra la lista real del
    // 7-09-2026, que este script leyó como una racha de 0 teniendo cinco.
    return contarNochesEnRojo(runs.map((r) => r.conclusion))
  } catch {
    return 0 // gh unavailable — do not invent a streak
  }
}

/**
 * Ejecuta una guarda y lee cómo acabó. Hasta el 06-10-2026 devolvía null con
 * cualquier salida 0 y tiraba lo que la guarda había impreso, así que un
 * SALTADO o un NO COMPROBADO llegaba al parte como «sin fallos». Ahora la
 * salida se guarda en los dos casos y la lee `clasificarGuarda`: el código
 * decide el rojo, y la marca de la propia guarda, si midió.
 */
/**
 * Lo más que puede tardar una guarda. El corte mata a `npm`, no a lo que `npm`
 * lanzó: una guarda colgada sigue viva por su cuenta, pero el parte ya no la
 * espera, que es lo que importa aquí. Hasta el 22-11-2026 no tenía tope, y desde
 * que el parte corre también tras la tubería de plenos (paso 0.4) una guarda de
 * red colgada dejaría el agente vivo para siempre. Una que lo agota es un fallo
 * con su motivo, no un verde: no terminó de mirar.
 */
const TOPE_GUARDA_MS = 10 * 60_000

function runCheck(script: string): DesenlaceDeGuarda {
  const r = spawnSync('npm', ['run', '--silent', script], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TOPE_GUARDA_MS,
    killSignal: 'SIGKILL',
  })
  if (r.error && (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT') {
    return clasificarGuarda(null, `no terminó en ${TOPE_GUARDA_MS / 60_000} min y se cortó`)
  }
  // Si ni siquiera arrancó, el porqué está en `error` y no en la salida.
  const salida = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`
  return clasificarGuarda(r.status, salida)
}

async function diagnoseOpenAI(): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY
  if (!key) return null
  try {
    const r = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: 'x' }),
      signal: AbortSignal.timeout(20_000),
    })
    if (r.ok) return null
    const b = (await r.json().catch(() => ({}))) as { error?: { code?: string; type?: string } }
    if (b.error?.code === 'credit_balance_exhausted' || b.error?.type === 'insufficient_quota') {
      return 'OpenAI sin saldo — añade fondos en https://platform.openai.com/settings/organization/billing/'
    }
    return `OpenAI responde ${r.status}`
  } catch {
    return null
  }
}

async function gather(rachasPrevias: Record<string, string>): Promise<Observations> {
  const plenos = readJson(resolve(DATA, 'plenos.json'))?.items ?? []
  const transcripts = new Set(
    existsSync(resolve(DATA, 'pleno-transcripts'))
      ? readdirSync(resolve(DATA, 'pleno-transcripts'))
          .filter((f) => f.endsWith('.txt'))
          .map((f) => f.replace(/\.txt$/, ''))
      : [],
  )
  const claims = readJson(resolve(DATA, 'pleno-claims-suggestions.json'))?.items ?? []
  const extracted = new Set(claims.map((c: { plenoId: string }) => c.plenoId))

  const videos = readJson(resolve(DATA, 'pleno-videos.json'))?.items ?? []
  const videoDates = new Set(videos.map((v: { plenoDate: string }) => v.plenoDate))
  const transcribable = plenos
    .filter((p: { id: string; date: string }) => videoDates.has(p.date) || transcripts.has(p.id))
    .map((p: { id: string }) => p.id)

  const openaiCause = await diagnoseOpenAI()

  const integrity: { check: string; message: string }[] = []
  // Las que salieron 0 diciendo con su marca que no midieron. Van aparte de
  // `integrity` a propósito: no son un rojo —el caso crónico es una web ajena
  // en 403— pero tampoco un verde, y hasta el 06-10-2026 se leían como tal.
  const sinComprobarHoy: { check: string; motivo: string }[] = []
  const nadaTodavia: { check: string; motivo: string }[] = []
  // `check:runs` is here because everything else on this screen measures how
  // FRESH the data looks, and on 2026-08-11 that was the difference between
  // «✓ sin avisos» and nine days with no LLM work at all: the deterministic
  // scrapers kept every source young while the nightly extraction had been
  // dead since 08-03. Source freshness cannot see a pass that never ran; only
  // the run manifests can.
  // `check:queues` for the sibling reason: a worklist that still names
  // withdrawn findings overstates the backlog, and a backlog nobody trusts is
  // a backlog nobody works. Reports; the fix is re-running the triage pass.
  // `check:surfaces` cierra el hueco que los otros cuatro no pueden ver: ellos
  // comprueban que el DATO cuadre, y los cuatro defectos corregidos el
  // 2026-08-12 tenían el dato bien y la frase mal. La lectura la hace el
  // barrido nocturno (scripts/review-sweep.sh); esto sólo comprueba que esté
  // ocurriendo y que lo encontrado no lleve días sin arreglar. Es barato: mira
  // la caché, no llama a ningún modelo.
  // Las tres de eficiencia entran por un motivo distinto del de las anteriores:
  // no es que nadie las ejecutara —el nocturno sí lo hacía— sino que su
  // veredicto moría en un log. Iban a `soft_failures`, que imprime una línea y
  // deja la pasada saliendo 0 bajo «all critical scrapers succeeded», y esta
  // pantalla no las miraba. El desenlace que existen para detectar es una ficha
  // FIRMADA sobre gasto municipal cuya fuente ya no la sostiene: eso no puede
  // depender de que alguien lea la salida del nocturno.
  //   · check:eficiencia-findings — la cifra congelada ya no coincide con el panel
  //   · check:indicadores          — una cifra publicada sin celda que la respalde
  //   · check:dea                  — la frontera no se reproduce, o nombra a un tercero
  //   · check:coste-esperado       — la recta no se reproduce, o nombra a un tercero
  // `check:cadence` entra por el mismo motivo que `check:runs`: la frescura de
  // un fichero no dice si su pasada corrió, y la pasada no dice si el fichero
  // envejece dentro de SU presupuesto. Existía con presupuestos por fichero y
  // no lo invocaba nadie, así que `pmp.json` —trimestral, y debajo de una ficha
  // firmada— podía quedarse quieto para siempre sin que ninguna pantalla lo
  // dijera.
  for (const c of [
    // La primera, porque es la que explica a las demás. El 2026-08-29 un rebase
    // a medias dejó HEAD desacoplado, los cuatro agentes posteriores se saltaron
    // por la guarda de rama, y este parte informó de cuatro problemas de DATOS
    // mientras la causa era que no se estaba ejecutando nada. Dieciséis guardas
    // de integridad y ninguna preguntaba si los cron habían corrido.
    //
    // No podía ser una fila de `EXPECTED_PASSES`: aquello lee manifiestos, y un
    // run que muere en la guarda no escribe ninguno — su último manifiesto sólo
    // envejece. Además `assertExpectationsAreReal` prohíbe listar un script sin
    // instrumentar, y `press-lab` y `review-sweep` no instrumentan nada.
    //
    // Y desde el 2026-10-25, la otra mitad: la flota que corre y no PUBLICA.
    // Del 22 al 25 cada pull inicial chocó con la nocturna sobre el mismo
    // commit local y nada avisó; ahora `main` por delante de origin más de un
    // día, o una racha de pulls fallidos en los logs, sale aquí en rojo.
    'check:cron',
    // La misma pregunta, para los ganchos de git: ¿corren? El 27-09-2026 nueve
    // de doce worktrees comiteaban y empujaban sin ninguno, porque husky deja
    // `core.hooksPath` relativo y `.husky/_` sólo existe donde se generó. En el
    // pre-commit la guarda repara y no bloquea —es también el de los agentes—, y
    // un worktree sin ganchos ni siquiera la ejecuta: su rojo vive aquí.
    'check:hooks',
    // El despiece es un mapa derivado del código: si el extractor deja de
    // reconocer el repositorio, devuelve un dibujo en blanco sin quejarse. Los
    // suelos por carril son lo que convierte eso en un rojo.
    'check:despiece',
    'check:json',
    'check:relations',
    // Aquí y no en `npm test`: en la nocturna los tests corren DESPUÉS de
    // scrape-all, que ya ha pasado `refresh` y ha curado el destrozo antes de
    // que nadie mire. El digest lee el árbol tal y como lo dejaron los cron.
    'check:derivados',
    'check:runs',
    'check:queues',
    'check:surfaces',
    'check:cadence',
    'check:indicadores',
    'check:eficiencia-findings',
    // Una réplica institucional que se queda sin su cifra no se pinta en ninguna
    // página. Mientras nadie haya replicado dice SIN RÉPLICAS TODAVÍA: una nota.
    'check:resultados-replicas',
    'check:dea',
    'check:coste-esperado',
    // Por el mismo motivo que las cuatro de arriba: la nocturna la ejecutaba y
    // su veredicto moría en `soft_failures`. Del 27-08 al 29-09-2026 bloqueó
    // cada noche un sumario FIRMADO que imprimía, casi entero, el literal de una
    // cita que la puerta editorial retiene (f-2026-01-19-cit-543cc1), y lo
    // encontró una lectura a mano un mes después. Imprime ids, nunca el
    // literal: este parte llega por Telegram.
    'check:summary-gate',
    // `check:stamps` mira lo único que a `check:cadence` se le escapa por
    // construcción: aquél mide la EDAD del sello, y un sello que NO SE MUEVE
    // simplemente envejece dentro de su plazo sin decir nada. `promises.json`
    // perdió una acusación el 2 de agosto y siguió firmando el 6 de julio; el
    // sello sostenía la fecha que /departamentos publicaba, y ninguna puerta
    // podía verlo porque las dos miraban el mismo número.
    'check:stamps',
    // Dos ejes sobre el padrón corregido: si una nocturna corrió sin la capa,
    // la cesada vuelve a los vigentes y el alta desaparece (`no-aplicada`,
    // sale 1); y si la web del ayuntamiento se pone al día, la corrección
    // sobra y hay que retirarla (`absorbida`, sale 0 y lo dice). Con la página
    // en 403 imprime NO COMPROBADO, que no es un visto bueno.
    'check:officials-corrections',
    // Sólo caza el `contradice`, que es el único desenlace que sale 1. El
    // caso normal —el base avanzó y falta republicar— sale 0 a propósito y
    // entra abajo como cola de trabajo, no como fallo: un aviso que se pinta
    // rojo cada noche es un aviso que alguien apaga.
    'check:verified-compose',
    'check:cobertura',
    'check:veredictos',
    'check:solicitudes',
    // Nadie comprobaba las DECLARACIONES contra su transcripción.
    // `check:citations` y `check:finding-quotes` cubren las citas de los
    // HALLAZGOS —la prosa curada, ~130— y lo hacen bien; las 4.664
    // declaraciones publicadas no las miraba nada. Cuatro sesiones se
    // re-transcribieron después de extraer sus declaraciones y no se
    // re-derivó ni una cita ni una atribución.
    //
    // Entra AQUÍ y no en el pre-commit a propósito, y no por ser lento: sale
    // 1 hoy mismo, con 24 citas sin rastro y 4 con el partido cambiado. Una
    // puerta que nace roja en el camino de comitear es una puerta que se
    // aprende a saltar con --no-verify en dos días, y entonces deja de
    // proteger de lo que venga después. En el parte se ve todas las noches y
    // no bloquea a nadie.
    'check:claim-provenance',
    // Y las citas de los HALLAZGOS, que hasta el 01-11-2026 no estaban aquí: en
    // la nocturna las mira `check:corpus`, pero su fallo es un SOFT-FAILED que
    // sólo ve quien lea el registro. Esta línea es lo que hace rojo que una cita
    // deje de salir de audio, que es lo que dice /metodologia#citas-transcripcion,
    // o que una marca publicada deje de cuadrar con las transcripciones.
    'check:finding-quotes',
    // La única de esta lista que abre el SITIO en vez del árbol, y ése es
    // justo el hueco. Todo lo demás que mide frescura aquí —`check:cadence`,
    // y el `newestItemAt` de `sources` unas líneas más abajo— lee
    // `public/data` del disco: mide lo que el repositorio TIENE, no lo que el
    // lector RECIBE. Mientras el despliegue funcione son la misma cifra, y el
    // día que no funciona es exactamente cuando dejan de serlo.
    //
    // El 8-09-2026 la portada llevaba cuatro días con la misma noticia con el
    // raspado sano y los datos frescos ya comiteados en main: la puerta de
    // salud mira `npm test`, una prueba se pasó de reloj por 463 ms, y el
    // despliegue no corrió. Las dos mitades verdes y el lector viendo
    // anteayer. Encima el umbral de prensa de `sources` es de 5 días y la
    // portada llevaba CUATRO: ni siquiera estaba cerca de saltar.
    //
    // Sale 1 sólo con el sitio por detrás del repositorio; un árbol viejo o un
    // fichero ilegible avisan sin bloquear.
    'check:publicado',
    // En veda, si el sitio sigue sirviendo la ciudad con IA porque nadie desplegó.
    'check:ciudad-ia-servida',
    // Que sus cifras se puedan volver a calcular desde la descarga.
    'check:ciudad-ia',
    // Los horarios del día en Riba-roja se copian a mano: ¿siguen diciendo eso sus carteles?
    'check:ciudad-horarios',
    // ¿Ha entrado algo NUESTRO y privado en un repositorio público?
    //
    // Aquí mira el árbol ENTERO, que es lo que el gancho de pre-commit no puede
    // permitirse: aquél sólo ve lo estampado, así que lo que ya estaba dentro
    // antes de que naciera la guarda no lo encuentra nadie. Y había: el
    // objetivo de sueldo del operador llevaba público desde el 8-09-2026 en
    // `docs/superpowers/`, en un fichero que ningún commit volvió a tocar.
    //
    // Una puerta que sólo mira lo que entra hoy da por limpio todo lo de ayer.
    'check:privado',
    // ¿Lleva algún fichero publicado el nombre de alguien en sus METADATOS?
    //
    // Aquí por la misma razón que la de arriba, y por otra: las fotos de las
    // quejas entran con `pull-quejas.yml`, en Actions, donde no corre ningún
    // gancho, y la e2e no se lanza con un empuje que sólo toca `public/data/`.
    // Si el bot publicara una foto con EXIF, sólo esta línea lo diría. Y los
    // retratos de /cargos los reescribe el cron de la nocturna.
    'check:metadatos',
    // El mapa base, y es la única de esta lista que mira PÍXELES.
    //
    // CARTO empezó a exigir clave en sus teselas ráster y lo que hace sin ella
    // no es fallar: sirve `200 image/png` con «API KEY REQUIRED» estampado en
    // diagonal. Los cuatro mapas del sitio lo llevaron puesto sin que nada lo
    // dijera, porque las diecisiete guardas de este parte miran códigos, datos
    // y texto. Ninguna podía verlo, ni podrá: medido el 3-sep-2026, una clave
    // inválida devuelve la tesela marcada BYTE A BYTE igual que no mandar
    // clave —sin 401, sin 403, sin cabecera— así que un secreto sin poner en
    // Vercel o una cuota agotada son indistinguibles de acertar por HTTP.
    //
    // Aquí y no en el pre-commit por dos motivos: pide red, y nace roja
    // mientras no haya clave puesta. Una puerta que nace roja en el camino de
    // comitear se aprende a saltar con --no-verify, igual que se dijo de
    // check:claim-provenance.
    'check:basemap',
    // Y la otra capa de trama ajena, por el mismo motivo exacto. El ICV
    // republicó su servicio y «Riesgo de Inundación» dejó de ser la capa 59
    // para ser la 60; el mapa siguió pidiendo la 59 y el WMS respondió lo de
    // siempre: 200, PNG válido, imagen en blanco. El componente YA llevaba
    // escrito el aviso de que los ids de ArcGIS se corren al republicar —fue
    // exacto y no sirvió de nada, porque un comentario no lo ejecuta nadie.
    'check:wms',
    // El vocabulario de los orígenes. Hasta el 19-10-2026 una palabra nueva
    // salía 0 y moría en el registro del nocturno, entre 35 avisos de ruido:
    // `minor_contract` llevaba semanas así. Ahora el ruido no cuenta, nuestras
    // traducciones tampoco, y lo que queda sale con 1 y llega aquí.
    'check:vocabulary',
    // Las correcciones curadas del registro de contratos: una que la nocturna
    // no aplicó, o que ya sobra porque Gobierto se puso al día, no puede
    // esperar a que alguien lea el registro de la pasada.
    'check:contract-corrections',
  ]) {
    const r = runCheck(c)
    if (r.desenlace === 'fallo') integrity.push({ check: c, message: r.mensaje })
    else if (r.desenlace === 'sin-comprobar') sinComprobarHoy.push({ check: c, motivo: r.motivo })
    else if (r.desenlace === 'nada-todavia') nadaTodavia.push({ check: c, motivo: r.motivo })
  }
  const now = new Date()
  const desde = rachasSinComprobar(
    rachasPrevias,
    sinComprobarHoy.map((s) => s.check),
    now,
  )

  // El mismo cotejo que hace `check:verified-compose`, en puro, para poder
  // pintar la cola SIN levantar un subproceso y sin depender de un código de
  // salida que a propósito es 0.
  // Con la huella del base, como el guion: sin ella, un base regenerado cada
  // noche con el mismo contenido pintaba la cola como pendiente.
  const composeCotejo = cotejarEnDisco()
  const retenidas = subidasRetenidasEnDisco() ?? []

  return {
    now,
    pipelines: [
      {
        name: 'Transcripción',
        lastProgressAt: newestMtime(resolve(DATA, 'pleno-transcripts')),
        // Sin la lista negra esto contaba `1l7hhu7` —excluida a propósito
        // por el nocturno— como pendiente para siempre, y el aviso venía con
        // «añade fondos a OpenAI» de remedio. Pagar no habría cambiado nada.
        // Ver `src/scraper/transcribe-blocklist.ts`.
        pending: transcriptionPending(transcribable, transcripts),
        // hallazgos corre lunes y jueves: una cola que deja el jueves espera al
        // lunes (cuatro días) sin estar atascada.
        stallDays: 5,
        cause: openaiCause,
      },
      {
        // Republicar un veredicto es un acto HUMANO —la nocturna corre
        // `--base-only` a propósito— así que esto no es una avería: es una cola
        // que hasta ahora no salía en ninguna pantalla. El base avanzó el 24 de
        // agosto de 2026 y lo publicado se quedó nueve días en el 18 sin que
        // nada lo dijera. `check:verified-compose` cuenta la misma historia.
        name: 'Veredictos · composición',
        lastProgressAt: composeCotejo.publicadoGeneratedAt
          ? new Date(composeCotejo.publicadoGeneratedAt)
          : null,
        pending: composeCotejo.estado === 'pendiente-de-republicar' ? 1 : 0,
        stallDays: 7,
        cause:
          composeCotejo.estado === 'pendiente-de-republicar'
            ? 'el base avanzó; corre `npm run verify:pleno-claims`, REVISA la dirección y comitea'
            : null,
      },
      {
        // Lo que el verificador subiría hoy y no se publica sin la firma de una
        // persona. Sin plazo: nadie más lo va a mirar, así que sale el primer
        // día, y `check:veredictos` sale 0 a propósito.
        name: 'Veredictos · subidas retenidas',
        lastProgressAt: null,
        pending: retenidas.length,
        stallDays: 0,
        cause:
          retenidas.length > 0
            ? `${retenidas
                .slice(0, 5)
                .map((r) => `${r.id} ${r.publica}→${r.propone}`)
                .join(', ')}${retenidas.length > 5 ? '…' : ''} · la lista entera, ` +
              '`npm run check:veredictos`; se suben con `npm run subir-veredicto`'
            : null,
      },
      {
        name: 'Extracción de claims',
        // Progress = the suggestions snapshot being rewritten.
        lastProgressAt: existsSync(resolve(DATA, 'pleno-claims-suggestions.json'))
          ? new Date(statSync(resolve(DATA, 'pleno-claims-suggestions.json')).mtimeMs)
          : null,
        pending: [...transcripts].filter((id) => !extracted.has(id)).length,
        // Misma pasada de lunes y jueves que la transcripción.
        stallDays: 5,
        cause: null,
      },
    ],
    botHealthy: await reachable(
      `${(botEnv('BOT_BASE_URL') ?? 'https://munigraph-ribarroja.fly.dev').replace(/\/$/, '')}/health`,
    ),
    siteHealthy: await reachable('https://civicpulse.es'),
    sources: [
      {
        name: 'Prensa',
        newestItemAt: newestItem('press.json', (x) => x.publishedAt ?? x.date),
        expectDays: 5,
      },
      {
        name: 'Empleo',
        newestItemAt: newestItem('empleo.json', (x) => x.publishedAt ?? x.date),
        expectDays: 10,
      },
    ],
    nightlyFailStreak: nightlyFailStreak(),
    ytdlp: { version: ytDlpVersion() },
    integrity,
    sinComprobar: sinComprobarHoy.map((s) => ({ ...s, desde: new Date(desde[s.check]) })),
    nadaTodavia,
  }
}

async function send(text: string): Promise<boolean> {
  const token = botEnv('BOT_TOKEN')
  const admins = (botEnv('ADMIN_USER_IDS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!token || admins.length === 0) return false
  let ok = false
  for (const id of admins) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML' }),
        signal: AbortSignal.timeout(20_000),
      })
      if (r.ok) ok = true
    } catch {
      /* reported by the caller */
    }
  }
  return ok
}

const escaparHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const force = process.argv.includes('--force')

  const previo = leerEstado()
  // Con el veredicto de la última pasada de plenos al lado: «DEGRADADO» salía
  // sólo en el log de la tubería, y quien lee el parte no lo veía nunca.
  let rendimiento: string
  try {
    rendimiento = lineaRendimiento(medirEnDisco())
  } catch (err) {
    rendimiento = `rendimiento · sin leer (${(err as Error).message})`
  }
  const ultimaPasada = leerPrevia(readJson(resolve('.cache/rendimiento-plenos.json')))
  rendimiento += `\n  ${lineaUltimaPasada(ultimaPasada)}`
  const observations = await gather(previo.sinComprobarDesde)
  // Las rachas de hoy: cada guarda que sigue sin comprobar con su primer día;
  // la que midió ya no está, y así se corta su racha.
  const rachas = Object.fromEntries(
    observations.sinComprobar.map((s) => [s.check, s.desde.toISOString()]),
  )
  if (process.argv.includes('--explain')) {
    // "No alerts" and "the collector silently gathered nothing" look identical
    // from the outside — the exact ambiguity this whole monitor exists to kill.
    // So the observations are always inspectable.
    const o = observations
    process.stdout.write('[monitor-health] observaciones:\n')
    for (const p of o.pipelines) {
      process.stdout.write(
        `  pipeline ${p.name.padEnd(22)} pendientes=${String(p.pending).padStart(3)} · ` +
          `último avance ${p.lastProgressAt ? p.lastProgressAt.toISOString().slice(0, 16) : 'nunca'} · ` +
          `umbral ${p.stallDays}d${p.cause ? ` · causa: ${p.cause.slice(0, 60)}` : ''}` +
          `${p.name === 'Transcripción' && TRANSCRIBE_BLOCKLIST_IDS.length > 0 ? ` · ${TRANSCRIBE_BLOCKLIST_IDS.length} en lista negra (no cuentan)` : ''}\n`,
      )
    }
    process.stdout.write(
      `  bot=${o.botHealthy} · web=${o.siteHealthy} · nocturnas-en-rojo=${o.nightlyFailStreak} · yt-dlp=${o.ytdlp?.version ?? 'no contesta'}\n`,
    )
    for (const s2 of o.sources) {
      const d = s2.newestItemAt ? (Date.now() - s2.newestItemAt.getTime()) / 86400000 : null
      process.stdout.write(
        `  fuente   ${s2.name.padEnd(22)} más reciente ${s2.newestItemAt ? s2.newestItemAt.toISOString().slice(0, 10) : '—'}` +
          `${d !== null ? ` (${d.toFixed(1)}d)` : ''} · se espera cada ${s2.expectDays}d\n`,
      )
    }
    process.stdout.write(`  integridad: ${resumenIntegridad(o)}\n`)
    process.stdout.write(`  ${rendimiento}\n`)
    // El porqué de cada una, con sus palabras: «sin comprobar» a secas no dice
    // si falta la base, la red o un directorio entero.
    for (const s of o.sinComprobar) {
      process.stdout.write(
        `    sin comprobar ${s.check} desde ${s.desde.toISOString().slice(0, 10)} — ${s.motivo}\n`,
      )
    }
    for (const s of o.nadaTodavia ?? []) {
      process.stdout.write(`    ${s.check} — ${s.motivo}\n`)
    }
    process.stdout.write('\n')
  }
  const alerts = evaluateHealth(observations)
  const aPeor = avisoDePasada(ultimaPasada, new Date())
  if (aPeor) alerts.push(aPeor)
  if (alerts.length === 0) {
    process.stdout.write(`[monitor-health] ${lineaSinAvisos(observations.sinComprobar)}\n`)
    if (!dryRun) {
      guardarEstado({ fingerprint: '', at: new Date().toISOString(), sinComprobarDesde: rachas })
    }
    return
  }

  // El renglón de rendimiento viaja al final del parte, pero fuera de la huella:
  // los días sin hallazgo cambian cada día, y meterlo reenviaría a diario un
  // parte que no ha cambiado (paso 0.3).
  const text = `${formatAlerts(alerts, observations.sinComprobar)}\n\n<i>${escaparHtml(rendimiento)}</i>`
  process.stdout.write(`\n${text.replace(/<[^>]+>/g, '')}\n\n`)

  if (dryRun) {
    process.stdout.write('[monitor-health] --dry-run: no se envía\n')
    process.exitCode = 1
    return
  }
  if (!force && !tocaEnviar(alerts, previo, new Date())) {
    guardarEstado({ ...previo, sinComprobarDesde: rachas })
    const dias = previo.at ? ((Date.now() - Date.parse(previo.at)) / 86_400_000).toFixed(1) : '?'
    process.stdout.write(`[monitor-health] mismos avisos que hace ${dias} días — no se repite\n`)
    process.exitCode = 1
    return
  }
  const sent = await send(text)
  guardarEstado({
    fingerprint: alertFingerprint(alerts),
    at: sent ? new Date().toISOString() : previo.at,
    sinComprobarDesde: rachas,
  })
  process.stdout.write(sent ? '[monitor-health] aviso enviado\n' : '[monitor-health] NO enviado\n')
  process.exitCode = 1
}

main().catch((err) => {
  process.stderr.write(`[monitor-health] FATAL: ${err instanceof Error ? err.message : err}\n`)
  process.exit(2)
})

/**
 * LLM client abstraction.
 *
 * Six backends, same call signature:
 *   - Ollama       (local, free)                 — POST /api/chat
 *   - OpenAI       (cloud, pay-per-token)        — /v1/chat/completions (json_schema)
 *   - Anthropic    (cloud, pay-per-token)        — /v1/messages (tool_use)
 *   - gemini       (Pro subscription, $0)        — spawns `gemini -p` CLI (prompt-engineered JSON)
 *   - agy          (Google subscription, $0)     — spawns `agy -p` CLI (plain-text reply, prompt-engineered JSON)
 *   - claude-code  (Max plan, rate-limited, $0)  — spawns `claude -p` CLI with --json-schema
 *
 * Default auto-select + fallback chain (when LLM_BACKEND is unset or the
 * primary exhausts retries):
 *   openai → anthropic → gemini   (auto-select also tries agy → claude-code
 *                                  before conceding to ollama)
 * Each step is skipped when its key/binary isn't available. ollama is NEVER
 * part of the runtime fallback chain (user directive 2026-07-07 — local
 * inference pins the machine); it runs only as an explicit primary
 * (LLM_BACKEND=ollama) or when no other backend is installed at all.
 * claude-code is auto-chained as the first fallback of the two capped-$0
 * backends, `agy` and `gemini`, and of no others. `LLM_ZERO_COST_ONLY=1` drops
 * the metered backends from the chain entirely. The rules and the incidents
 * behind them live on `buildBackendChain`, which is exported so they can be
 * asserted rather than trusted.
 *
 * The public entrypoint `callLLM<T>` does:
 *   1. Compute a content-addressed cache key (backend + model + promptVersion + schema + input)
 *   2. Check `.llm-cache/<hash>.json` — hit written by that same backend? return it.
 *      Miss, or an entry another backend wrote under that key? call the backend.
 *   3. Enforce per-run token budget (fails closed when breached)
 *   4. Retry up to 2× on schema-invalid output (temp=0, seed=42 on OpenAI)
 *   5. Record telemetry ({tokenCount, latencyMs, retryCount, cost}) alongside the cached output
 *   6. Store the answer under the key of the backend that ANSWERED, never the
 *      primary's when a fallback did. `callLLMConProcedencia` also says which.
 *
 * Any failure returns `null`; callers must treat that as "no suggestion for
 * this input" and continue. We never throw on LLM errors — the batch should
 * finish even if the model is briefly flaky.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import type { ZodTypeAny, z } from 'zod'
import { zodToJsonSchema } from './schemas'

// ─── Resilience primitives ─────────────────────────────────────────────────

/**
 * Network ceiling per metered-API HTTP call. Node's fetch has NO default
 * timeout, so without this a single stalled TLS connection can deadlock an
 * entire extract batch (every concurrency worker waiting forever). 120 s is
 * generous for the largest windows; override via LLM_FETCH_TIMEOUT_MS.
 * Deliberately NOT applied to Ollama — local CPU generation on big prompts
 * can legitimately exceed any sane HTTP ceiling.
 */
const FETCH_TIMEOUT_MS = Number(process.env.LLM_FETCH_TIMEOUT_MS || 120_000)

/**
 * Wall-clock ceiling for a CLI-backed call (`gemini` / `claude` / `agy`).
 *
 * HTTP backends have had `AbortSignal.timeout` since the stalled-TLS fix; the
 * spawned CLIs had NOTHING, and a hung child hangs the whole process. On
 * 2026-08-01 that cost a full overnight batch: `claude-code` returned exit 1
 * once, the chain fell back to `gemini`, the `gemini` CLI wedged, and a
 * 1,017-claim run sat at 10/1017 for six and a half hours without producing a
 * line of output or a single error. One transient failure, one silent night.
 *
 * Generous by default — a long reasoning prompt can legitimately take minutes —
 * but finite, so the fallback chain can move on instead of deadlocking.
 */
/** Read per call, not once at import — a module-level const cannot be
 * overridden by a long-running process (or a test) that sets the env later. */
const cliTimeoutMs = () => Number(process.env.LLM_CLI_TIMEOUT_MS || 180_000)

/**
 * Kill `child` if it outlives the timeout and reject with a clear reason.
 * Returns a disposer the caller MUST invoke once the child settles, so a
 * completed call doesn't leave a live timer holding the event loop open.
 */
function armCliWatchdog(
  child: { kill: (signal?: NodeJS.Signals) => boolean },
  label: string,
  reject: (err: Error) => void,
  ms = cliTimeoutMs(),
): () => void {
  const timer = setTimeout(() => {
    // SIGTERM first; a CLI stuck on a socket may ignore it, so follow with
    // SIGKILL rather than leaving an orphan behind.
    try {
      child.kill('SIGTERM')
      setTimeout(() => {
        try {
          child.kill('SIGKILL')
        } catch {
          /* already gone */
        }
      }, 5_000).unref?.()
    } catch {
      /* already gone */
    }
    reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s (no output; killed)`))
  }, ms)
  timer.unref?.()
  return () => clearTimeout(timer)
}

/**
 * Typed retryable error thrown by backend-specific callers when the server
 * is rate-limiting or overloaded. callLLM's retry loop honors `retryAfterMs`
 * by sleeping before the next attempt, and treats these as the signal to
 * fall through to the next backend in the auto-select chain once per-backend
 * retries exhaust.
 */
class RetryableError extends Error {
  retryAfterMs: number
  status: number
  constructor(message: string, opts: { retryAfterMs?: number; status?: number } = {}) {
    super(message)
    this.name = 'RetryableError'
    this.retryAfterMs = opts.retryAfterMs ?? 0
    this.status = opts.status ?? 0
  }
}

/**
 * Parse a Retry-After header. HTTP spec allows two forms:
 *   · delta seconds as an integer (e.g. "60")
 *   · HTTP-date (e.g. "Wed, 21 Oct 2015 07:28:00 GMT")
 */
function parseRetryAfter(header: string | null | undefined): number {
  if (!header) return 0
  const trimmed = header.trim()
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000
  const t = Date.parse(trimmed)
  if (Number.isFinite(t)) return Math.max(0, t - Date.now())
  return 0
}

/**
 * Circuit breaker — trips when too many calls in a row return null (all
 * retries + fallbacks exhausted). Prevents a long extract from grinding
 * through hundreds of windows against a dead backend. Reset on any success
 * or on resetBudget().
 */
interface CircuitBreakerState {
  consecutiveFailures: number
  threshold: number
  tripped: boolean
}
let currentCircuit: CircuitBreakerState | null = null
function resetCircuit(threshold = 10) {
  currentCircuit = { consecutiveFailures: 0, threshold, tripped: false }
}
function notifyResult(ok: boolean): void {
  // Self-arm rather than no-op. This used to return early when nothing had
  // called resetBudget(), which made the breaker inert for any caller that
  // forgot — and one did: the verdict engine, the heaviest LLM consumer here,
  // ground through 190 consecutive calls to a backend that had stopped
  // answering (zero tokens, zero cost, zero duration per call) with no guard
  // running at all. A safety mechanism that is off by default protects nothing;
  // opting IN to protection is the wrong direction for the default.
  if (!currentCircuit) resetCircuit(Number(process.env.LLM_CIRCUIT_THRESHOLD || 10))
  if (!currentCircuit) return
  if (ok) {
    currentCircuit.consecutiveFailures = 0
  } else {
    currentCircuit.consecutiveFailures += 1
    if (currentCircuit.consecutiveFailures >= currentCircuit.threshold) {
      currentCircuit.tripped = true
    }
  }
}
export function getCircuitState(): CircuitBreakerState | null {
  return currentCircuit
}

/**
 * Test-only hooks. They exist so a test can simulate a COLD module — no
 * resetBudget() ever called — which is the exact state the verdict engine ran
 * in while the breaker sat inert through 190 dead calls. Reproducing that
 * needs the un-armed starting point, and nothing else can produce it.
 */
export function __resetCircuitForTest(): void {
  currentCircuit = null
}
export function __notifyResultForTest(ok: boolean): void {
  notifyResult(ok)
}

// ─── Config ────────────────────────────────────────────────────────────────

export type Backend = 'ollama' | 'openai' | 'anthropic' | 'claude-code' | 'gemini' | 'agy'

export interface ClientConfig {
  backend: Backend
  ollamaUrl: string
  ollamaModel: string
  openaiModel: string
  openaiApiKey?: string
  anthropicModel: string
  anthropicApiKey?: string
  /**
   * claude-code backend: which model alias to pass via `claude --model`.
   * Accepts 'haiku' | 'sonnet' | 'opus' | full model IDs.
   * Max plan covers this at $0 billing — API-equivalent cost is reported
   * in telemetry as an informational number (envelope.total_cost_usd).
   */
  claudeCodeModel: string
  claudeCodeBin: string
  /**
   * gemini backend: which model alias to pass via `gemini -m`.
   * Requires the user to be OAuth-logged-in via `GOOGLE_GENAI_USE_GCA=1
   * gemini` (uses Google AI Pro subscription, $0 billing).
   * No `--json-schema` flag exists on gemini CLI, so we prompt-engineer
   * JSON output and parse the response text — stricter retry policy
   * than backends with schema-enforced output.
   */
  geminiModel: string
  geminiBin: string
  /**
   * agy backend: Google's agentic CLI that replaces the legacy `gemini` CLI.
   * `agyModel` is passed via `agy --model <name>` (NOT `-m`); `agyBin` is the
   * executable (default `agy` on PATH). Like gemini it has no --json-schema
   * flag so JSON output is prompt-engineered, but `agy -p` prints the reply as
   * PLAIN TEXT with no `{session_id, response, stats}` envelope, and bills $0
   * (Google subscription — no token stats reported). Opt-in only via
   * LLM_BACKEND=agy; never auto-selected, never in the fallback chain.
   */
  agyModel: string
  agyBin: string
  cacheDir: string
  maxTokensPerRun: number
  /**
   * Remove every metered backend from the fallback chain (`LLM_ZERO_COST_ONLY=1`).
   *
   * The chain silently reaches for `openai` whenever a $0 primary fails, which
   * is correct for an interactive run and wrong for an unattended one. The
   * auto-curator postmortem is the precedent: agy's daily Google quota
   * exhausted, `agy -p` exited 0 with empty stdout, and the wrapper leaked to
   * metered openai without anyone noticing until the bill.
   *
   * `unset OPENAI_API_KEY` does the same job, but only if you remember every
   * time, from every cron, in every subshell. A flag is checkable; a habit is
   * not.
   */
  zeroCostOnly: boolean
}

/**
 * Modelo por defecto de agy. **Importa esta constante; no repitas el literal.**
 *
 * agy hornea el esfuerzo de razonamiento DENTRO del id: «gemini-3.8-flash» a
 * secas se rechaza con «requires --effort (available: low, medium, high)»,
 * mientras que «gemini-3.8-flash-medium» se acepta como un único valor de
 * --model. Por eso `callAgy` no pasa ningún `--effort`.
 *
 * El catálogo de agy RUEDA, y este valor se ha quedado atrás dos veces:
 * `gemini-2.5-pro` (arreglado en d1ad9284, tras filtrar 317 ventanas a openai
 * medido) y `gemini-3.5-flash-medium` (septiembre de 2026 — la familia 3.5
 * dejó de existir entera). Las dos veces el test que lo vigilaba REPITIÓ el
 * literal y siguió en verde, que es la regla 1 de DATA_INTEGRITY en directo.
 *
 * Un test sin el binario delante no puede saber si el modelo existe. Lo que sí
 * detecta la tercera vez es `freeBackendFallbacks`: si el primario de $0 muere,
 * la cadena responde igual y ahora queda constancia.
 *
 * Verificado 2026-09-03 contra `agy models` (v1.1.25), incluido `--sandbox`.
 */
export const AGY_MODEL_DEFAULT = 'gemini-3.8-flash-medium'

/**
 * ¿Este backend es de coste cero para nosotros?
 *
 * `openai` y `anthropic` van contra tarjeta; el resto van contra cuota (Max,
 * la de agy) o contra la máquina. La distinción no es cosmética: un respaldo
 * ENTRE gratuitos es una molestia, y uno que sale de gratis hacia medido es
 * una factura. `zeroCostOnly` filtra la cadena con este mismo criterio.
 */
export function isFreeBackend(b: Backend): boolean {
  return b !== 'openai' && b !== 'anthropic'
}

export function loadConfigFromEnv(): ClientConfig {
  // Backend auto-selection hierarchy when LLM_BACKEND is unset. Matches the
  // cross-backend fallback order in callLLM.
  //   1. openai       — if OPENAI_API_KEY is set (metered, fastest)
  //   2. anthropic    — if ANTHROPIC_API_KEY is set (metered)
  //   3. agy          — if the agy CLI is installed ($0, Google subscription)
  //   4. claude-code  — if the claude CLI is installed ($0, Max plan)
  //   5. ollama       — local, last resort only (user directive 2026-07-07:
  //                     local qwen inference must never run unless nothing
  //                     else is even installed, or LLM_BACKEND=ollama is set)
  //
  // The legacy `gemini` CLI is NOT in this cascade. agy replaced it, and the
  // install that remains cannot authenticate non-interactively: it prints
  // «Opening authentication page in your browser» and waits on an OAuth
  // callback that never arrives under `stdio: ['ignore', …]`, burning the full
  // 180 s watchdog per call. Reachable only via an explicit LLM_BACKEND=gemini.
  const binOnPath = (bin: string): boolean =>
    bin.includes('/')
      ? existsSync(bin)
      : (process.env.PATH || '').split(':').some((d) => d && existsSync(`${d}/${bin}`))
  const envBackend = process.env.LLM_BACKEND as Backend | undefined
  let backend: Backend
  if (envBackend) {
    backend = envBackend
  } else if (process.env.OPENAI_API_KEY) {
    backend = 'openai'
  } else if (process.env.ANTHROPIC_API_KEY) {
    backend = 'anthropic'
  } else if (binOnPath(process.env.AGY_BIN || 'agy')) {
    backend = 'agy'
  } else if (binOnPath(process.env.CLAUDE_CODE_BIN || 'claude')) {
    backend = 'claude-code'
  } else {
    backend = 'ollama'
  }
  return {
    backend,
    ollamaUrl: process.env.OLLAMA_URL || 'http://localhost:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:14b-instruct',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    openaiApiKey: process.env.OPENAI_API_KEY,
    // Haiku 4.5 — fast, cheap, excellent for structured extraction. Upgrade
    // to claude-sonnet-4-6 if precision on noisy Whisper transcripts proves
    // inadequate; drop back to claude-haiku-4-5-20251001 once stable.
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    // Default sonnet — Haiku tends to return null on noisy Whisper transcripts
    // (WER ~5-10% on Spanish proper nouns). Sonnet reasons through the
    // garbled tokens and still extracts votes at moderate confidence.
    claudeCodeModel: process.env.CLAUDE_CODE_MODEL || 'sonnet',
    claudeCodeBin: process.env.CLAUDE_CODE_BIN || 'claude',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-pro',
    geminiBin:
      process.env.GEMINI_BIN ||
      (process.env.HOME || '') + '/.local/civicpulse-gemini/node_modules/.bin/gemini',
    // agy CLI (Google's agentic CLI · replaces the legacy gemini CLI). Binary
    // defaults to `agy` on PATH. AGY_MODEL is the only knob: GEMINI_MODEL no
    // longer feeds this. Steering two CLIs from one variable stopped being a
    // convenience the moment one of them was retired — all it could still do
    // was let a stale value for the dead backend choose the live one's model,
    // and the value in circulation (gemini-2.5-pro) is one agy rejects.
    agyBin: process.env.AGY_BIN || 'agy',
    agyModel: process.env.AGY_MODEL || AGY_MODEL_DEFAULT,
    cacheDir: resolve('.llm-cache'),
    maxTokensPerRun: Number(process.env.LLM_MAX_TOKENS_PER_RUN || 500_000),
    zeroCostOnly: process.env.LLM_ZERO_COST_ONLY === '1',
  }
}

/**
 * The ordered list of backends `callLLM` will try: the configured primary
 * first, then whichever fallbacks are actually reachable.
 *
 * Extracted and exported because this function decides whether an unattended
 * run spends money, and until now nothing asserted its behaviour. The
 * auto-curator leak — agy's Google quota exhausted, `agy -p` exiting 0 with
 * empty stdout, the chain falling through to metered openai — was invisible
 * precisely because the chain was an inline loop nobody could unit-test.
 *
 * Rules, each one paid for:
 *
 *   · **ollama is NEVER auto-chained** (user directive 2026-07-07). Local qwen
 *     inference pinned the machine for an hour when both $0 CLIs failed. It is
 *     reachable only as an explicit primary.
 *
 *   · **claude-code is chained only off the two $0 Google-quota backends**,
 *     `agy` (directive 2026-07-06) and `gemini` (directive 2026-08-10). Both
 *     fail the same way — a cap, not an outage — and both should reach for the
 *     other free quota rather than the credit card. It is deliberately NOT
 *     chained off a metered primary: an errant heavy extract must not drain
 *     the Max quota that interactive Claude sessions share.
 *
 *   · **`zeroCostOnly` removes the metered backends entirely.** Unsetting the
 *     API keys does the same thing, but only if you remember, every time, from
 *     every cron. A flag can be asserted in a test; a habit cannot.
 *
 * Note claude-code is text-only (`claude -p` takes no attachments), so nothing
 * here can rescue an audio task. Transcription and the speaker-map pass do not
 * use this client at all — a text model handed an audio job with no audio
 * would invent the answer, which is worse than failing.
 */
export function buildBackendChain(config: ClientConfig): Backend[] {
  const commandExists = (bin: string): boolean =>
    bin.includes('/')
      ? existsSync(bin)
      : (process.env.PATH || '').split(':').some((d) => d && existsSync(`${d}/${bin}`))

  const chain: Backend[] = [config.backend]
  const capped$0Primary = config.backend === 'agy' || config.backend === 'gemini'
  // No `gemini` in either order. It was gated on `existsSync(geminiBin)`, which
  // proves the file is on disk and nothing about whether it can answer — and
  // the install on this machine cannot: it blocks on an interactive OAuth
  // prompt until the 180 s watchdog kills it. In the last chain slot that is
  // three dead minutes added to every genuine failure, which is what it cost.
  const order: Backend[] = capped$0Primary
    ? ['claude-code', 'openai', 'anthropic']
    : ['openai', 'anthropic']

  for (const b of order) {
    if (b === config.backend) continue
    if (config.zeroCostOnly && (b === 'openai' || b === 'anthropic')) continue
    if (b === 'claude-code' && !commandExists(config.claudeCodeBin)) continue
    if (b === 'openai' && !config.openaiApiKey) continue
    if (b === 'anthropic' && !config.anthropicApiKey) continue
    chain.push(b)
  }
  return chain
}

/**
 * El modelo del backend de `config`, como lo nombran la clave y la entrada de
 * la caché (`claude-code:sonnet`, `gpt-4o-mini`, `agy:<modelo>`…). Exportado
 * para que quien rotule una respuesta la nombre como la caché, y no con otra
 * derivación que acabe discrepando.
 */
export function backendModel(config: ClientConfig): string {
  if (config.backend === 'ollama') return config.ollamaModel
  if (config.backend === 'openai') return config.openaiModel
  if (config.backend === 'claude-code') return `claude-code:${config.claudeCodeModel}`
  if (config.backend === 'gemini') return `gemini:${config.geminiModel}`
  if (config.backend === 'agy') return `agy:${config.agyModel}`
  return config.anthropicModel
}

// ─── Telemetry + token budget ───────────────────────────────────────────────

interface RunBudget {
  tokensUsed: number
  limit: number
}

let currentBudget: RunBudget | null = null

/** Reset the per-run budget. Called at the top of every CLI script that uses
 *  the LLM — prevents a runaway from carrying across batch boundaries.
 *
 *  Defaults:
 *    500K tokens for ollama (local, no billing; conservative loop-guard)
 *    2M tokens for metered backends (openai/anthropic) — a full pleno
 *      (~400 windows × ~4K tokens) needs ~1.5M. At gpt-5.4-mini rates
 *      this is ~$3 worst-case per run, down to ~$0.40 with prompt caching.
 *    4M tokens for claude-code (Max plan, $0 billed) — the CLI's own
 *      rate-limit is the real ceiling.
 *  Override via env LLM_MAX_TOKENS_PER_RUN or the function arg. */
export function resetBudget(limit?: number) {
  const envLimit = Number(process.env.LLM_MAX_TOKENS_PER_RUN || 0)
  const backend = process.env.LLM_BACKEND
  const defaultLimit =
    backend === 'claude-code' || backend === 'gemini' || backend === 'agy'
      ? 4_000_000
      : backend === 'openai' || backend === 'anthropic'
        ? 2_000_000
        : 500_000
  currentBudget = {
    tokensUsed: 0,
    limit: limit ?? (envLimit > 0 ? envLimit : defaultLimit),
  }
  resetRunStats()
  // Also reset the circuit breaker so a stuck state from the previous run
  // doesn't bleed into a fresh extract. Threshold tuneable via env.
  resetCircuit(Number(process.env.LLM_CIRCUIT_THRESHOLD || 10))
}

function chargeBudget(tokens: number): boolean {
  if (!currentBudget) return true // unbounded when explicitly unused
  currentBudget.tokensUsed += tokens
  return currentBudget.tokensUsed <= currentBudget.limit
}

export function getBudget(): RunBudget | null {
  return currentBudget
}

/**
 * Per-run LLM traffic counters, accumulated at the one chokepoint every call
 * passes through.
 *
 * Scripts already report their own progress, but a script can only report what
 * it believes happened. When the backend stopped answering, the heaviest
 * consumer in the repo reported `re-judged 1017 · kept 1017` having made zero
 * successful calls — its own bookkeeping was intact and completely wrong. These
 * counters are measured one layer below, so a run cannot claim work it did not
 * do.
 *
 * `zeroTokenFailures` is the specific signature worth naming: a failure that
 * consumed no tokens and cost nothing means the backend refused before reading
 * the prompt (rate limit, session lock, dead binary) — the work was never hard,
 * it was never attempted. 190 of those in a row is a broken pipe, not a
 * difficult corpus, and the two look identical in a progress log.
 */
export interface RunStats {
  /** callLLM invocations that reached at least one backend. */
  calls: number
  cacheHits: number
  /**
   * Entradas que la caché guardaba bajo la clave del primario y había escrito
   * OTRO backend: no se sirven, y la llamada se hace. Son las que dejó el
   * cliente antes del 05-10-2026, cuando guardaba la respuesta de un respaldo a
   * nombre del primario (ver `leerPropia`). Contadas para que una pasada que
   * vuelve a pagar lo que creía tener en caché diga por qué.
   */
  cacheDeOtroBackend: number
  ok: number
  failed: number
  zeroTokenFailures: number
  /** Calls skipped because the breaker was already open (it did its job). */
  shortCircuited: number
  /**
   * Veces que la cadena ABANDONÓ un backend de coste cero y siguió con otro.
   *
   * Sin esto, un primario de $0 muerto es invisible: el siguiente contesta,
   * `ok` sube, `zeroTokenFailures` no se mueve y ZERO_TOKEN_ALARM no puede
   * saltar. Así llevaba días roto `gemini-3.5-flash-medium` sin que ninguna
   * guarda lo viera — y con `openai` tercero en la cadena, un primario muerto
   * está a una caída de claude-code de una llamada medida.
   */
  freeBackendFallbacks: number
  tokens: number
  costUSD: number
}

function freshStats(): RunStats {
  return {
    calls: 0,
    cacheHits: 0,
    cacheDeOtroBackend: 0,
    ok: 0,
    failed: 0,
    zeroTokenFailures: 0,
    shortCircuited: 0,
    freeBackendFallbacks: 0,
    tokens: 0,
    costUSD: 0,
  }
}

let currentStats: RunStats = freshStats()

export function getRunStats(): RunStats {
  return { ...currentStats }
}

export function resetRunStats(): void {
  currentStats = freshStats()
}

// ─── Cache ──────────────────────────────────────────────────────────────────

export interface CacheEntry<T> {
  // Contract:
  result: T | null
  // Telemetry:
  backend: Backend
  model: string
  promptVersion: string
  tokenCount: number
  latencyMs: number
  retryCount: number
  costUSD: number
  createdAt: string
}

export interface CacheStats {
  entries: number
  totalTokens: number
  totalCostUSD: number
  totalBytes: number
}

function cacheKey(opts: {
  backend: Backend
  model: string
  promptVersion: string
  schema: ZodTypeAny
  input: unknown
}): string {
  const schemaJson = JSON.stringify(zodToJsonSchema(opts.schema))
  const payload = JSON.stringify({
    backend: opts.backend,
    model: opts.model,
    promptVersion: opts.promptVersion,
    schemaJson,
    input: opts.input,
  })
  return createHash('sha256').update(payload).digest('hex')
}

function readCache<T>(cacheDir: string, key: string): CacheEntry<T> | null {
  const path = resolve(cacheDir, `${key}.json`)
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as CacheEntry<T>
  } catch {
    return null
  }
}

function writeCache<T>(cacheDir: string, key: string, entry: CacheEntry<T>): void {
  mkdirSync(cacheDir, { recursive: true })
  writeFileSync(resolve(cacheDir, `${key}.json`), JSON.stringify(entry, null, 2))
}

/** Lo que identifica una pregunta en la caché, aparte del backend que la contesta. */
interface Pregunta {
  promptVersion: string
  schema: ZodTypeAny
  input: unknown
}

/** La clave de `pregunta` para el backend de `config`. Una sola derivación: `cacheKey`. */
function claveDe(config: ClientConfig, pregunta: Pregunta): string {
  return cacheKey({
    backend: config.backend,
    model: backendModel(config),
    promptVersion: pregunta.promptVersion,
    schema: pregunta.schema,
    input: pregunta.input,
  })
}

/**
 * Lo que la caché guarda para `pregunta` bajo la clave del backend de `config`,
 * SÓLO si lo contestó ese backend con ese modelo; `'ajena'` si lo escribió otro,
 * y `null` si no hay nada.
 *
 * Hasta el 05-10-2026 `callLLM` guardaba la respuesta de un respaldo bajo la
 * clave del primario, y sólo los campos `backend`/`model` de la entrada decían
 * quién había contestado. Leerla por la clave la servía como del primario: así
 * pasaron por respuestas de Claude 457 retractaciones del motor de veredictos
 * que había escrito gpt-4o-mini. Esas entradas siguen en `.llm-cache` —no se
 * borra nada—, pero ya no responden por nadie.
 */
function leerPropia<T>(config: ClientConfig, pregunta: Pregunta): CacheEntry<T> | 'ajena' | null {
  const e = readCache<T>(config.cacheDir, claveDe(config, pregunta))
  if (!e) return null
  return e.backend === config.backend && e.model === backendModel(config) ? e : 'ajena'
}

/**
 * Quién contestó una llamada: el backend y el modelo, como los nombra la caché,
 * y si la respuesta salió de `.llm-cache` o de una llamada en esta pasada.
 */
export interface Procedencia {
  backend: Backend
  model: string
  deCache: boolean
}

export function gatherCacheStats(cacheDir: string): CacheStats {
  if (!existsSync(cacheDir)) return { entries: 0, totalTokens: 0, totalCostUSD: 0, totalBytes: 0 }
  let entries = 0,
    totalTokens = 0,
    totalCost = 0,
    totalBytes = 0
  for (const name of readdirSync(cacheDir)) {
    if (!name.endsWith('.json')) continue
    const p = resolve(cacheDir, name)
    try {
      totalBytes += statSync(p).size
      const e = JSON.parse(readFileSync(p, 'utf8')) as CacheEntry<unknown>
      entries += 1
      totalTokens += e.tokenCount ?? 0
      totalCost += e.costUSD ?? 0
    } catch {
      /* ignore corrupt cache entry */
    }
  }
  return { entries, totalTokens, totalCostUSD: totalCost, totalBytes }
}

// ─── Backend implementations ────────────────────────────────────────────────

interface RawCall {
  systemPrompt: string
  userPrompt: string
  schema: ZodTypeAny
  config: ClientConfig
}

interface RawResult {
  raw: string
  tokenCount: number
  costUSD: number
}

async function callOllama(req: RawCall): Promise<RawResult> {
  const body = {
    model: req.config.ollamaModel,
    messages: [
      { role: 'system', content: req.systemPrompt },
      { role: 'user', content: req.userPrompt },
    ],
    // Ask Ollama for JSON output; most models (qwen2.5, llama3.*) honor this.
    format: zodToJsonSchema(req.schema),
    stream: false,
    options: { temperature: 0, seed: 42 },
  }
  const res = await fetch(`${req.config.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    // A local daemon overloaded by parallel extraction (429/5xx) deserves
    // the same backoff-and-retry treatment the metered backends get —
    // a plain Error here would burn all retries instantly with no sleep.
    if (res.status === 429 || res.status >= 500) {
      throw new RetryableError(`Ollama ${res.status}: ${text.slice(0, 200)}`, {
        retryAfterMs: parseRetryAfter(res.headers.get('retry-after')),
        status: res.status,
      })
    }
    throw new Error(`Ollama ${res.status}: ${text.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    message: { content: string }
    prompt_eval_count?: number
    eval_count?: number
  }
  const tokens = (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0)
  return { raw: data.message.content, tokenCount: tokens, costUSD: 0 }
}

// OpenAI pricing per 1M tokens. `cacheRead` applies to prompt-cache hits
// (OpenAI Prompt Caching · automatic for prompts >1024 tokens), reported in
// the response under `usage.prompt_tokens_details.cached_tokens`.
// openai.com/api/pricing blocks automated fetches (HTTP 403) so these have
// to be pasted in by hand. Unknown models fall back to zero (cost dashboard
// shows $0 for those calls).
const OPENAI_PRICING: Record<string, { in: number; out: number; cacheRead?: number }> = {
  // 4.x family (verified from pricing page snapshots · 2025-06):
  'gpt-4o-mini': { in: 0.15, out: 0.6, cacheRead: 0.075 },
  'gpt-4o': { in: 2.5, out: 10.0, cacheRead: 1.25 },
  'gpt-4.1-mini': { in: 0.4, out: 1.6, cacheRead: 0.1 },
  'gpt-4.1-nano': { in: 0.1, out: 0.4 },
  'gpt-4.1': { in: 2.0, out: 8.0 },
  // 5.x family — verified rows carry cacheRead; placeholders still bracket
  // the 4.x successor tier for unverified variants.
  'gpt-5-nano': { in: 0.05, out: 0.4 },
  'gpt-5-mini': { in: 0.25, out: 2.0 },
  'gpt-5': { in: 1.25, out: 10.0 },
  'gpt-5.1-mini': { in: 0.25, out: 2.0 },
  'gpt-5.1': { in: 1.25, out: 10.0 },
  'gpt-5.2-mini': { in: 0.25, out: 2.0 },
  'gpt-5.2': { in: 1.25, out: 10.0 },
  'gpt-5.4-nano': { in: 0.05, out: 0.4 },
  'gpt-5.4-mini': { in: 0.75, out: 4.5, cacheRead: 0.075 }, // verified 2026-04-24
  'gpt-5.4': { in: 1.25, out: 10.0 },
  'gpt-5.4-pro': { in: 5.0, out: 40.0 },
  // Audio:
  'whisper-1': { in: 0, out: 0 }, // billed per-minute, not per-token
}

// Anthropic pricing per 1M tokens (claude-haiku-4-5 launched Oct-2025).
// input_cache_read is priced at 0.10× base input, input_cache_write at 1.25×.
// Update when Anthropic publishes newer models.
const ANTHROPIC_PRICING: Record<
  string,
  { in: number; out: number; cacheRead: number; cacheWrite: number }
> = {
  'claude-haiku-4-5-20251001': { in: 1.0, out: 5.0, cacheRead: 0.1, cacheWrite: 1.25 },
  'claude-sonnet-4-6': { in: 3.0, out: 15.0, cacheRead: 0.3, cacheWrite: 3.75 },
  'claude-opus-4-7': { in: 15.0, out: 75.0, cacheRead: 1.5, cacheWrite: 18.75 },
}

/**
 * Anthropic Messages API via tool_use. The zod schema becomes the forced
 * tool's input_schema, so the model returns structured JSON exactly matching
 * the contract — same guarantee as OpenAI's json_schema mode.
 *
 * Prompt cache: the system block is marked cacheable. Vote-extraction batches
 * reuse the same system prompt for every segment of a pleno (typically 5–20
 * calls within the 5-min cache TTL), so cached reads dominate — the total
 * cost per pleno drops to roughly one full write + N× cheap reads.
 */
async function callAnthropic(req: RawCall): Promise<RawResult> {
  if (!req.config.anthropicApiKey) throw new Error('ANTHROPIC_API_KEY not set')
  const toolInputSchema = zodToJsonSchema(req.schema) as Record<string, unknown>
  const body = {
    model: req.config.anthropicModel,
    max_tokens: 1024,
    system: [
      {
        type: 'text',
        text: req.systemPrompt,
        // 5-minute ephemeral cache — the API will read it back at 10%
        // cost on every call within the TTL. No-op on the first call of
        // a batch (cache write) but dominant savings after that.
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [{ role: 'user', content: req.userPrompt }],
    tools: [
      {
        name: 'emit_structured_output',
        description:
          'Emit the structured output matching the schema. Always call this tool; never respond in prose.',
        input_schema: toolInputSchema,
      },
    ],
    tool_choice: { type: 'tool', name: 'emit_structured_output' },
    temperature: 0,
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': req.config.anthropicApiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
    // Node fetch has NO default timeout — a stalled connection would hang
    // the whole batch (all concurrency workers can deadlock on one stall).
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) {
    const body = await res.text()
    if (res.status === 429 || res.status >= 500) {
      const retryAfterMs = Math.min(parseRetryAfter(res.headers.get('retry-after')), 120_000)
      throw new RetryableError(`Anthropic ${res.status}: ${body.slice(0, 200)}`, {
        retryAfterMs,
        status: res.status,
      })
    }
    throw new Error(`Anthropic ${res.status}: ${body.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    content: Array<{ type: string; name?: string; input?: unknown; text?: string }>
    usage: {
      input_tokens: number
      output_tokens: number
      cache_creation_input_tokens?: number
      cache_read_input_tokens?: number
    }
  }
  const toolBlock = data.content.find((c) => c.type === 'tool_use')
  if (!toolBlock || !toolBlock.input) {
    throw new Error(
      `Anthropic response missing forced tool_use block (got ${data.content.map((c) => c.type).join(',')})`,
    )
  }
  const raw = JSON.stringify(toolBlock.input)
  const pricing = ANTHROPIC_PRICING[req.config.anthropicModel] ?? {
    in: 0,
    out: 0,
    cacheRead: 0,
    cacheWrite: 0,
  }
  const u = data.usage
  const costUSD =
    (u.input_tokens * pricing.in +
      u.output_tokens * pricing.out +
      (u.cache_creation_input_tokens ?? 0) * pricing.cacheWrite +
      (u.cache_read_input_tokens ?? 0) * pricing.cacheRead) /
    1_000_000
  const tokenCount =
    u.input_tokens +
    u.output_tokens +
    (u.cache_creation_input_tokens ?? 0) +
    (u.cache_read_input_tokens ?? 0)
  return { raw, tokenCount, costUSD }
}

/** Las herramientas que un `claude -p` de extracción nunca debe poder intentar. */
export const CLAUDE_CODE_DISALLOWED_TOOLS = [
  'WebFetch',
  'WebSearch',
  'Bash',
  'Read',
  'Write',
  'Edit',
  'Glob',
  'Grep',
  'Agent',
  'ToolSearch',
  'NotebookEdit',
] as const

/**
 * El entorno de `claude -p`: el del proceso sin ANTHROPIC_API_KEY. El backend
 * claude-code es la sesión de claude ($0); con la clave en el entorno (los
 * planificadores cargan el `.env` con `set -a`) claude la prefiere, y se cobra
 * por token o, si está rechazada, falla con «Invalid API key» — así cayeron dos
 * pasadas de /hallazgos el 07-12-2026. El sondeo (`scripts/lib/claude-probe.sh`)
 * hace lo mismo con `env -u`.
 */
export function claudeCodeEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const { ANTHROPIC_API_KEY: _fuera, ...resto } = env
  return resto
}

/** Los argumentos de `claude -p` para una llamada estructurada. Puro: se prueba solo. */
export function claudeCodeArgs(
  req: Pick<RawCall, 'userPrompt' | 'systemPrompt'> & {
    config: Pick<RawCall['config'], 'claudeCodeModel'>
  },
  schemaJson: string,
): string[] {
  return [
    '-p',
    req.userPrompt,
    '--system-prompt',
    req.systemPrompt,
    '--json-schema',
    schemaJson,
    '--output-format',
    'json',
    '--model',
    req.config.claudeCodeModel,
    '--disable-slash-commands',
    // Headless isolation (probed 2026-07-04). Without --strict-mcp-config,
    // each `claude -p` tries to init the user's GLOBAL MCP servers
    // (Figma/Gmail/…) and HANGS indefinitely — the root cause of the
    // "claude-code stalls headlessly" folklore. --bare fixes the hang but
    // also skips keychain reads → "Not logged in"; --strict-mcp-config drops
    // MCP while keeping Max OAuth. Structured output is delivered via the
    // internal StructuredOutput tool, so allow ONLY that: a blanket
    // --disallowedTools '*' denies it and the model loops on permission
    // denials until it gives up.
    '--strict-mcp-config',
    '--allowedTools',
    'StructuredOutput',
    // …y veta el resto por su NOMBRE. `--allowedTools` sólo pre-aprueba: las
    // demás herramientas seguían a la vista y se denegaban al usarlas. El
    // auto-curador de promesas lo pagó 17 de 17 veces: su descubrimiento pedía
    // una cita literal de artículos de los que sólo recibía el titular, el
    // modelo intentaba WebFetch, WebSearch y Bash, cada uno denegado, y el
    // vigilante lo mataba a los 45 s sin una sola respuesta. Probado el
    // 2026-09-23 con esta lista: StructuredOutput responde (6 s, 0 denegaciones)
    // ante un prompt que invita a leer una URL. `'*'` no vale: veta también
    // StructuredOutput (ver arriba).
    '--disallowedTools',
    CLAUDE_CODE_DISALLOWED_TOOLS.join(','),
    // Y sin ganchos. Lo de arriba deja fuera el MCP y las skills, pero los
    // ganchos de los plugins de ámbito usuario corrían en cada llamada: el
    // SessionStart de superpowers metía ~3,4k caracteres de «you MUST invoke a
    // skill» en un prompt que sólo puede contestar JSON, y security-guidance
    // arrancaba Python dos veces para no revisar nada (medido el 2026-09-28 en
    // 4.944 transcritos; el detalle, en tests/llm/client.test.ts).
    // `disableAllHooks` apaga los de ajustes y de plugins y conserva el login de
    // Max, que --bare pierde (ver arriba). Probado ese día con el entorno de un
    // agente de launchd: `structured_output` correcto y cero ganchos.
    '--settings',
    JSON.stringify({ disableAllHooks: true }),
  ]
}

/**
 * Claude Code CLI backend.
 *
 * Spawns `claude -p <user_prompt>` with `--json-schema`, `--output-format json`,
 * `--system-prompt`, `--strict-mcp-config` (headless MCP isolation),
 * `--settings '{"disableAllHooks":true}'` (no user or plugin hooks), and a
 * one-tool surface (`--allowedTools StructuredOutput`) so structured extraction
 * runs at the lowest cost floor without hanging.
 *
 * Works with Anthropic Max plan out of the box (uses the OAuth login from the
 * `claude` CLI session, no ANTHROPIC_API_KEY required). Each call costs $0 in
 * actual billing on Max — `total_cost_usd` in the envelope reports what an
 * API-equivalent call would have cost, purely for telemetry.
 *
 * The output envelope includes `structured_output` when `--json-schema` is
 * supplied; that field is the schema-validated JSON result. We return its
 * stringified form so the callLLM wrapper can re-validate it via zod.
 */
async function callClaudeCode(req: RawCall): Promise<RawResult> {
  const { spawn } = await import('node:child_process')
  const { mkdtempSync, rmdirSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const schemaJson = JSON.stringify(zodToJsonSchema(req.schema))

  // Spawn from a freshly-minted temp directory so the claude CLI does
  // NOT auto-discover this project's CLAUDE.md and other workspace
  // state. Without this, every invocation cache-creates ~63 KB of
  // project context — both expensive (in API-equivalent tokens) and
  // a likely cause of `api_error_status` cascades when the Max plan's
  // burst-rate limit trips. With cwd in /tmp, the CLI's per-call
  // cache write drops to ~24 KB. Probed empirically 2026-04-27.
  const cwd = mkdtempSync(join(tmpdir(), 'cp-claude-cwd-'))

  // …y se quita al acabar. No se quitaba nunca: el 2026-09-28 había 4.803 en
  // el TMPDIR, uno por llamada. En un `finally`, no en el `close` del hijo: el
  // vigilante rechaza antes de que el hijo muera, y un binario que no existe
  // emite `error` sin garantizar `close`. `rmdirSync` y no un borrado
  // recursivo: claude no deja nada en su cwd, y si algún día lo dejara, mejor
  // un directorio de sobra que un borrado a ciegas. Limpiar nunca tumba la
  // llamada.
  try {
    return await new Promise<RawResult>((resolvePromise, rejectPromise) => {
      const args = claudeCodeArgs(req, schemaJson)
      const child = spawn(req.config.claudeCodeBin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        cwd,
        env: claudeCodeEnv(process.env),
      })
      const disarm = armCliWatchdog(child, 'claude-code', rejectPromise)
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (d) => {
        stdout += d.toString()
      })
      child.stderr.on('data', (d) => {
        stderr += d.toString()
      })
      child.on('error', (err) => {
        disarm()
        rejectPromise(err)
      })
      child.on('close', (code) => {
        disarm()
        if (code !== 0) {
          return rejectPromise(new Error(describeClaudeFailure(code, stdout, stderr)))
        }
        try {
          const envelope = JSON.parse(stdout) as {
            is_error?: boolean
            result?: string
            structured_output?: unknown
            total_cost_usd?: number
            usage?: {
              input_tokens?: number
              output_tokens?: number
              cache_creation_input_tokens?: number
              cache_read_input_tokens?: number
            }
          }
          if (envelope.is_error) {
            return rejectPromise(
              new Error(`claude CLI reported error: ${envelope.result || '(no detail)'}`),
            )
          }
          const raw = claudeEnvelopeToRaw(envelope)
          if (raw === null) {
            return rejectPromise(
              new Error(
                `claude CLI returned no usable JSON (result: ${String(envelope.result).slice(0, 200)})`,
              ),
            )
          }
          const u = envelope.usage ?? {}
          // Budget-charged tokens: only count the "real work" tokens
          // (input + output). Cache reads + creation are quasi-free on the
          // Max plan — including them would blow the 500K budget after a
          // handful of calls because the Claude Code CLI's own system prompt
          // contributes ~130K cached tokens per invocation.
          const tokenCount = (u.input_tokens ?? 0) + (u.output_tokens ?? 0)
          resolvePromise({
            raw,
            tokenCount,
            // On Max plan the actual bill is $0. We keep the API-equivalent
            // number from the envelope for cost-awareness reporting.
            costUSD: envelope.total_cost_usd ?? 0,
          })
        } catch (err) {
          rejectPromise(new Error(`claude CLI output not JSON: ${String(err).slice(0, 200)}`))
        }
      })
    })
  } finally {
    try {
      rmdirSync(cwd)
    } catch {
      /* no está vacío, o ya no está */
    }
  }
}

/**
 * Rewrite a JSON schema for OpenAI's strict mode. In strict:true every key
 * listed in an object's `properties` must also be in its `required` array,
 * and `additionalProperties` must be false. Zod's `.optional()` → JSON
 * schema omits the key from required, which strict mode rejects. We fix
 * that up post-hoc so callers can keep using `.nullable().optional()` in
 * their Zod definitions without special-casing OpenAI.
 */
function toOpenAIStrictSchema(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return schema
  const obj = schema as Record<string, unknown>
  if (Array.isArray(obj)) return obj.map(toOpenAIStrictSchema)
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) out[k] = toOpenAIStrictSchema(v)
  // Object schemas: force required=all-keys and additionalProperties=false.
  if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
    out.required = Object.keys(out.properties as Record<string, unknown>)
    out.additionalProperties = false
  }
  return out
}

/**
 * Extract a JSON payload from a CLI backend's free-text reply. Both the
 * `gemini` and `agy` CLIs surface the model's prose response — optionally
 * wrapping the JSON in ```json … ``` fences, optionally after some preamble.
 * Strip the fence if present, then slice from the first `{` or `[` so any
 * leading commentary is tolerated. Deliberately lenient — the real Zod
 * validation happens in the callLLM wrapper.
 */
export function extractJsonPayload(text: string): string {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenceMatch ? fenceMatch[1].trim() : text
  const positions = [candidate.indexOf('{'), candidate.indexOf('[')].filter((i) => i >= 0)
  const firstBrace = positions.length > 0 ? Math.min(...positions) : -1
  return firstBrace >= 0 ? candidate.slice(firstBrace) : candidate
}

/**
 * Normalise a `claude -p --json-schema` envelope to a raw JSON string, or null.
 *
 * Prefers the `structured_output` field. When it's absent, the claude CLI
 * sometimes still emits schema-conforming JSON in `result` (observed with
 * nullable schemas — the model answers directly, e.g. `{"correlation": null}`,
 * instead of via the emit tool). We salvage that through the same lenient
 * extractor the gemini/agy backends use; the callLLM wrapper still validates the
 * result against the Zod schema, so this only rescues VALID answers that would
 * otherwise be hard-rejected — it never lets a non-conforming payload through.
 */
/**
 * Qué decir cuando `claude -p` sale con código distinto de cero.
 *
 * Antes era `stderr.slice(0, 400) || stdout.slice(0, 400)`, y eso convirtió diez
 * fallos reales en diez líneas idénticas e inútiles. Del 18 al 22-ago-2026 el
 * nocturno registró 10 `backend-refusing` cuyo mensaje entero era:
 *
 *     claude exit 1: {"is_error":true,"duration_api_ms":0,"num_turns":1,
 *     "stop_reason":"stop_sequence","session_id":"…","total_cost_usd":0,
 *     "usage":{…todo a cero…},"service_tier":"standard","cach
 *
 * El CLI **sí** dice por qué: lo pone en `result`. Lo que pasa es que `result`
 * va DESPUÉS del bloque `usage`, y en el envelope real capturado el 23-ago cae
 * en el índice **1007** — así que un recorte por la cabeza jamás lo alcanza. No
 * era mala suerte, era imposible.
 *
 * El camino de al lado ya lo hacía bien: cuando el CLI sale 0 con
 * `is_error: true`, unas líneas más abajo se lee `envelope.result`. Esta rama
 * tiraba el envelope sin mirarlo.
 *
 * Se conservan las dos fuentes cuando existen. El tag de `stderr`
 * (`[claude-code:unrecognized_model]`) es el código legible por máquina y a
 * veces es lo único que hay; en el fallo de producción `stderr` venía VACÍO, que
 * es justo por lo que la preferencia por stderr no salvaba nada.
 *
 * Falla abierta: si stdout no es un envelope, enseña lo que haya en crudo.
 */
export function describeClaudeFailure(code: number | null, stdout: string, stderr: string): string {
  const parts: string[] = []
  const tag = stderr.trim()
  if (tag) parts.push(tag.slice(0, 200))

  const body = stdout.trim()
  if (body) {
    let envelope: { result?: unknown } | null = null
    try {
      envelope = JSON.parse(body) as { result?: unknown }
    } catch {
      // El CLI puede anteponer líneas al JSON. `extractJsonPayload` ya sabe
      // recortarlas; si tampoco así, no se inventa nada.
      try {
        envelope = JSON.parse(extractJsonPayload(body)) as { result?: unknown }
      } catch {
        envelope = null
      }
    }
    const reason = typeof envelope?.result === 'string' ? envelope.result.trim() : ''
    if (reason && !parts.some((p) => p.includes(reason))) parts.push(reason.slice(0, 300))
  }

  if (parts.length === 0) {
    const raw = (stderr || stdout).trim().slice(0, 400)
    if (raw) parts.push(raw)
  }
  return `claude exit ${code}: ${parts.join(' · ') || '(sin detalle: el CLI no dijo nada)'}`
}

export function claudeEnvelopeToRaw(envelope: {
  structured_output?: unknown
  result?: unknown
}): string | null {
  if (envelope.structured_output !== undefined) return JSON.stringify(envelope.structured_output)
  if (typeof envelope.result === 'string' && envelope.result.trim()) {
    try {
      const slice = extractJsonPayload(envelope.result)
      JSON.parse(slice)
      return slice
    } catch {
      return null
    }
  }
  return null
}

/**
 * Gemini CLI backend.
 *
 * Spawns `gemini -p <prompt> -m <model> -o json --yolo` and parses the
 * `{session_id, response}` envelope. Uses Google AI Pro subscription (no
 * per-token billing) when the user has authenticated via
 * `GOOGLE_GENAI_USE_GCA=true gemini` (one-time OAuth flow opens browser).
 * Alternative: set GEMINI_API_KEY for pay-per-token API access.
 *
 * Unlike claude-code, gemini CLI has no --json-schema flag, so we prompt-
 * engineer the JSON output: merge system + user prompts and append a
 * strict "reply only in JSON matching this schema" instruction. Response
 * parsing is lenient — we extract the first {…} or [...] JSON block from
 * the model's text (handles optional ```json fenced blocks) and let the
 * callLLM wrapper do the real Zod validation. Schema-mismatch retries in
 * callLLM absorb the extra failure rate vs backends with enforced output.
 */
async function callGemini(req: RawCall): Promise<RawResult> {
  const { spawn } = await import('node:child_process')
  const schemaJson = JSON.stringify(zodToJsonSchema(req.schema), null, 2)
  // Merged single prompt. gemini CLI doesn't have --system-prompt; stitch
  // them together explicitly and force JSON-only output.
  const mergedPrompt =
    req.systemPrompt +
    '\n\n---\n\n' +
    req.userPrompt +
    '\n\n---\n\n' +
    'REPLY WITH A SINGLE VALID JSON OBJECT that conforms to this schema. ' +
    'No markdown fences. No commentary. No explanation. Just the JSON object.\n\n' +
    'Schema:\n' +
    schemaJson

  return await new Promise<RawResult>((resolvePromise, rejectPromise) => {
    // SECURITY: no `--yolo` (auto-approve all tool actions). The prompt carries
    // untrusted scraped content and gemini is agentic, so auto-approving tools
    // would be an injection→RCE path (same class as the agy backend). `-o json`
    // is the output-envelope format, not a permission flag — keep it. Our use is
    // pure text-gen; an unapproved tool request fails safe rather than auto-runs.
    const args = ['-p', mergedPrompt, '-m', req.config.geminiModel, '-o', 'json']
    const child = spawn(req.config.geminiBin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const disarm = armCliWatchdog(child, 'gemini', rejectPromise)
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => {
      stdout += d.toString()
    })
    child.stderr.on('data', (d) => {
      stderr += d.toString()
    })
    child.on('error', (err) => {
      disarm()
      rejectPromise(err)
    })
    child.on('close', (code) => {
      disarm()
      if (code !== 0) {
        return rejectPromise(
          new Error(`gemini exit ${code}: ${stderr.slice(0, 400) || stdout.slice(0, 400)}`),
        )
      }
      try {
        const envelope = JSON.parse(stdout) as {
          session_id?: string
          response?: string
          error?: { type?: string; message?: string; code?: number }
          stats?: {
            models?: Record<
              string,
              { tokens?: { input?: number; candidates?: number; total?: number } }
            >
          }
        }
        if (envelope.error) {
          return rejectPromise(
            new Error(`gemini CLI error: ${envelope.error.message || 'unknown'}`),
          )
        }
        const text = (envelope.response ?? '').trim()
        if (!text) {
          return rejectPromise(new Error('gemini CLI returned empty response'))
        }
        // Extract the JSON payload from the model's reply text (shared with
        // callAgy). Gemini often wraps it in ```json … ``` fences and may
        // prepend preamble; extractJsonPayload strips both.
        const jsonSlice = extractJsonPayload(text)
        // Token count: sum input + candidates (output) from the first model
        // entry. gemini CLI reports per-model; in single-shot mode there's
        // only one entry. Omit 'cached' and 'thoughts' — they duplicate
        // the input bucket.
        let tokenCount = 0
        const models = envelope.stats?.models ?? {}
        for (const m of Object.values(models)) {
          tokenCount += (m.tokens?.input ?? 0) + (m.tokens?.candidates ?? 0)
        }
        resolvePromise({
          raw: jsonSlice,
          tokenCount,
          costUSD: 0, // Google AI Pro subscription: $0 billed (quota-rated)
        })
      } catch (err) {
        rejectPromise(new Error(`gemini CLI output not JSON: ${String(err).slice(0, 200)}`))
      }
    })
  })
}

/**
 * agy CLI backend — Google's agentic CLI that replaces the legacy `gemini` CLI
 * and is the user's preferred way to reach Gemini.
 *
 * NOT flag-compatible with the old gemini CLI: spawns
 *   `agy -p <prompt> --model <model> --sandbox`
 * where `-p`/`--print` runs a single non-interactive prompt and prints the
 * model's reply as PLAIN TEXT (there is NO `{session_id, response, stats}`
 * JSON envelope — the stdout IS the response) and `--model` replaces `-m`.
 *
 * SECURITY: we deliberately do NOT pass `--dangerously-skip-permissions`.
 * The prompt embeds untrusted scraped content (press headlines/snippets), and
 * agy is an AGENTIC CLI — auto-approving tool use would turn a prompt-injection
 * in a scraped headline into arbitrary command execution with the user's shell
 * permissions. Our use is pure text generation (no tool is needed), so we run
 * with `--sandbox` (terminal restrictions) and let any tool request go
 * unapproved rather than auto-run. Verified `agy -p … --sandbox` returns the
 * reply cleanly.
 *
 * Same prompt-engineered JSON strategy as callGemini (no --json-schema flag):
 * merge system + user prompts, append the strict "reply only in JSON" block +
 * schema, then extract the JSON payload from the plain-text stdout via the
 * shared extractJsonPayload helper. `agy -p` reports no token stats and bills
 * $0 (Google subscription). Opt-in only (LLM_BACKEND=agy) — never in the
 * auto-fallback chain, so metered backends are never silently reached.
 */
async function callAgy(req: RawCall): Promise<RawResult> {
  const { spawn } = await import('node:child_process')
  const schemaJson = JSON.stringify(zodToJsonSchema(req.schema), null, 2)
  // Merged single prompt — identical to callGemini (agy has no --system-prompt
  // flag either); stitch system + user together and force JSON-only output.
  const mergedPrompt =
    req.systemPrompt +
    '\n\n---\n\n' +
    req.userPrompt +
    '\n\n---\n\n' +
    'REPLY WITH A SINGLE VALID JSON OBJECT that conforms to this schema. ' +
    'No markdown fences. No commentary. No explanation. Just the JSON object.\n\n' +
    'Schema:\n' +
    schemaJson

  return await new Promise<RawResult>((resolvePromise, rejectPromise) => {
    const args = [
      '-p',
      mergedPrompt,
      '--model',
      req.config.agyModel,
      // See the SECURITY note in the function doc: never
      // --dangerously-skip-permissions here (untrusted scraped content in the
      // prompt + agentic CLI = injection→RCE). --sandbox = terminal restrictions.
      '--sandbox',
    ]
    const child = spawn(req.config.agyBin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const disarm = armCliWatchdog(child, 'agy', rejectPromise)
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => {
      stdout += d.toString()
    })
    child.stderr.on('data', (d) => {
      stderr += d.toString()
    })
    child.on('error', (err) => {
      disarm()
      rejectPromise(err)
    })
    child.on('close', (code) => {
      disarm()
      if (code !== 0) {
        return rejectPromise(
          new Error(`agy exit ${code}: ${stderr.slice(0, 400) || stdout.slice(0, 400)}`),
        )
      }
      // agy -p prints the model's reply as plain text — there is NO JSON
      // envelope to parse. The stdout IS the response; do NOT JSON.parse it.
      const text = stdout.trim()
      if (!text) {
        return rejectPromise(new Error('agy CLI returned empty response'))
      }
      // Same fence/first-brace extraction as callGemini (shared helper).
      const jsonSlice = extractJsonPayload(text)
      resolvePromise({
        raw: jsonSlice,
        tokenCount: 0, // agy -p reports no token stats
        costUSD: 0, // Google subscription: $0 billed
      })
    })
  })
}

/**
 * gpt-5.x and o-series are reasoning models: the chat-completions API rejects
 * sampling params (temperature, seed, top_p, …) for them — only the default is
 * allowed. We drop those params for these model ids so requests don't 400.
 * (The `-chat` variants do accept them, but dropping is harmless there.)
 */
export function isReasoningModel(model: string): boolean {
  return /^(o\d|gpt-5)/i.test(model)
}

async function callOpenAI(req: RawCall): Promise<RawResult> {
  if (!req.config.openaiApiKey) throw new Error('OPENAI_API_KEY not set')
  const body = {
    model: req.config.openaiModel,
    messages: [
      { role: 'system', content: req.systemPrompt },
      { role: 'user', content: req.userPrompt },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'civicpulse_llm_response',
        strict: true,
        schema: toOpenAIStrictSchema(zodToJsonSchema(req.schema)),
      },
    },
    // Reasoning models (gpt-5.x / o-series) reject sampling params (temperature,
    // seed, …) — only the default is allowed, and sending them 400s (which then
    // burns the retry budget and falls back to a slower backend). Classic chat
    // models keep the determinism params.
    ...(isReasoningModel(req.config.openaiModel) ? {} : { temperature: 0, seed: 42 }),
  }
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${req.config.openaiApiKey}`,
    },
    body: JSON.stringify(body),
    // See FETCH_TIMEOUT_MS — a stalled connection must not hang the batch.
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) {
    const body = await res.text()
    // OpenAI uses HTTP 429 for both transient rate-limiting AND permanent
    // quota exhaustion (code "insufficient_quota"). The former clears in
    // seconds; the latter requires the user to top up their billing.
    // Don't retry or backoff on insufficient_quota — bubble up immediately
    // so the fallback chain can try anthropic/ollama without wasting 12s
    // of sleep per call against a permanently-dead backend.
    const isQuotaExhausted = res.status === 429 && body.includes('insufficient_quota')
    if ((res.status === 429 && !isQuotaExhausted) || res.status >= 500) {
      const retryAfterMs = Math.min(parseRetryAfter(res.headers.get('retry-after')), 120_000)
      throw new RetryableError(`OpenAI ${res.status}: ${body.slice(0, 200)}`, {
        retryAfterMs,
        status: res.status,
      })
    }
    // Permanent: insufficient_quota, 400 (schema), 401 (auth), 404, etc.
    // Bubble up plain Error so the per-backend retry loop gives up instantly
    // and the cross-backend fallback takes over.
    throw new Error(`OpenAI ${res.status}: ${body.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    choices: { message: { content: string } }[]
    usage: {
      prompt_tokens: number
      completion_tokens: number
      prompt_tokens_details?: { cached_tokens?: number }
    }
  }
  const pricing = OPENAI_PRICING[req.config.openaiModel] ?? { in: 0, out: 0 }
  // Split prompt_tokens into cached + fresh when the server reports cache hits.
  // Cached tokens bill at ~10× less (cacheRead rate); fresh at the full in rate.
  const cachedTokens = data.usage.prompt_tokens_details?.cached_tokens ?? 0
  const freshInputTokens = data.usage.prompt_tokens - cachedTokens
  const costUSD =
    (freshInputTokens * pricing.in +
      cachedTokens * (pricing.cacheRead ?? pricing.in) +
      data.usage.completion_tokens * pricing.out) /
    1_000_000
  return {
    raw: data.choices[0].message.content,
    tokenCount: data.usage.prompt_tokens + data.usage.completion_tokens,
    costUSD,
  }
}

// ─── Public entrypoint ──────────────────────────────────────────────────────

export interface CallLlmOptions<TSchema extends ZodTypeAny> {
  systemPrompt: string
  userPrompt: string
  promptVersion: string
  schema: TSchema
  /** Machine-readable input included in the cache key (not sent to the LLM). */
  input: unknown
  config?: ClientConfig
  maxRetries?: number
}

/**
 * ¿Contestaría la caché a esta llamada sin salir de disco?
 *
 * Existe para quien tiene un RELOJ y no sólo una factura. Una lectura servida de
 * `.llm-cache` cuesta abrir un fichero; una guarda de presupuesto que le pone el
 * precio de la llamada más lenta que ha medido acaba negándose a hacer trabajo
 * gratis, y eso no es prudencia, es dejar la página sin leer teniendo la
 * respuesta en el disco.
 *
 * Lo que costaba, medido el 4-09-2026 sobre `/hallazgos`: 69 fragmentos, y una
 * edición normal —un contador que sube, un hallazgo nuevo, el pie de página—
 * cambia UNO. Los otros 68 estaban en caché y el gancho de pre-push no leía
 * ninguno, porque `noTimeToStart()` los tasaba a 80 s cada uno y con 180 s de
 * presupuesto se plantaba en el tercero.
 *
 * La clave sale de `cacheKey`, la MISMA función que usa `callLLM`. Derivarla
 * aparte sería reescribir un enum (regla 1 de DATA_INTEGRITY aplicada a una
 * clave): dos derivaciones que acaban discrepando, y ésta fallando hacia el lado
 * malo — diría «está en caché» de algo que no está, el fragmento se saltaría el
 * presupuesto, la llamada se haría igual y el reloj se iría por donde nadie mira.
 * Por lo mismo lee con `leerPropia`: una entrada que escribió otro backend bajo
 * esta clave `callLLM` no la sirve, y aquí tampoco cuenta.
 */
export function llmCacheHas(opts: {
  promptVersion: string
  schema: ZodTypeAny
  input: unknown
  config?: ClientConfig
}): boolean {
  const config = opts.config ?? loadConfigFromEnv()
  const e = leerPropia(config, opts)
  return e !== null && e !== 'ajena'
}

/**
 * Lo que la caché contestaría a esta llamada, leído de disco — o `null`. Nunca
 * pregunta a un backend.
 *
 * `callLLM` llama sobre un fallo de caché, y está bien que lo haga. Pero quien
 * reutiliza una respuesta ya pagada con la promesa de no hacer ninguna llamada
 * —el recorte de las explicaciones del motor, `verify:pleno-claims:engine --
 * --recortar`— no puede fiarla a que el entorno frene la cadena de backends:
 * tiene que cumplirla por construcción. La clave sale de `cacheKey`, por lo
 * mismo que en `llmCacheHas`, y como allí sólo vale lo que contestó el backend
 * de esa clave (`leerPropia`): el 05-10-2026 el recorte leyó así, como de
 * Claude, el razonamiento que gpt-4o-mini había dejado bajo la clave de
 * claude-code.
 *
 * Cuenta el acierto en las estadísticas de la pasada, como `callLLM`: el parte
 * de una pasada que juzga desde la caché tiene que poder decir de dónde salió
 * lo que juzgó, y sin aciertos `judged-without-calls` la daría por inventada.
 */
export function llmCacheGet<TSchema extends ZodTypeAny>(opts: {
  promptVersion: string
  schema: TSchema
  input: unknown
  config?: ClientConfig
}): z.infer<TSchema> | null {
  const config = opts.config ?? loadConfigFromEnv()
  const cached = leerPropia<z.infer<TSchema>>(config, opts)
  if (cached === null || cached === 'ajena') return null
  currentStats.cacheHits += 1
  return cached.result
}

/**
 * Lo que hay escrito bajo la clave de esta pregunta para el backend de
 * `config`, con QUIÉN lo escribió, sea quien sea. Para AUDITAR, nunca para
 * servir una respuesta: lo que sirve es `callLLM` / `llmCacheGet`, que sólo dan
 * por buena la entrada que escribió el backend de su clave (`leerPropia`).
 *
 * La necesita `corregir-rotulo-motor`: las 457 retractaciones de agosto se
 * publicaron desde entradas que gpt-4o-mini dejó bajo la clave de claude-code,
 * y para corregir su rótulo hay que leer justo lo que ya nadie sirve. No llama,
 * no escribe y no cuenta aciertos: no es una respuesta de la pasada.
 */
export function llmCacheEntrada<TSchema extends ZodTypeAny>(opts: {
  promptVersion: string
  schema: TSchema
  input: unknown
  config?: ClientConfig
}): { backend: Backend; model: string; result: z.infer<TSchema> } | null {
  const config = opts.config ?? loadConfigFromEnv()
  const e = readCache<z.infer<TSchema>>(config.cacheDir, claveDe(config, opts))
  if (!e) return null
  return { backend: e.backend, model: e.model, result: e.result as z.infer<TSchema> }
}

export async function callLLM<TSchema extends ZodTypeAny>(
  opts: CallLlmOptions<TSchema>,
): Promise<z.infer<TSchema> | null> {
  return (await callLLMConProcedencia(opts)).result
}

/** Lo que devuelve `callLLMConProcedencia`: la respuesta y quién la dio, o dos `null`. */
export interface RespuestaConProcedencia<T> {
  result: T | null
  procedencia: Procedencia | null
}

/**
 * `callLLM`, diciendo además QUIÉN contestó: el backend y el modelo, y si salió
 * de la caché.
 *
 * Lo necesita quien firma la respuesta con un nombre. El motor de veredictos
 * rotulaba con lo configurado, y el 02-08-2026 lo configurado era claude-code
 * mientras, en cada fallo de `claude -p`, contestaba gpt-4o-mini desde la cadena
 * de respaldo: 457 retractaciones publicadas a nombre de quien no las escribió.
 *
 * Cada respuesta se guarda bajo la clave de QUIEN la dio, y sólo se sirve por la
 * clave de ese mismo backend (`leerPropia`). El primario se pregunta siempre
 * primero; si falla, cada respaldo responde con lo que ÉL ya contestó, de su
 * caché, antes de pagarse otra vez —sin eso, un agy agotado volvería a gastar la
 * cuota de Max en cada pasada por las mismas preguntas.
 */
export async function callLLMConProcedencia<TSchema extends ZodTypeAny>(
  opts: CallLlmOptions<TSchema>,
): Promise<RespuestaConProcedencia<z.infer<TSchema>>> {
  const config = opts.config ?? loadConfigFromEnv()
  const maxRetries = opts.maxRetries ?? 2
  const sinRespuesta = { result: null, procedencia: null }

  const cached = leerPropia<z.infer<TSchema>>(config, opts)
  if (cached === 'ajena') {
    currentStats.cacheDeOtroBackend += 1
  } else if (cached) {
    currentStats.cacheHits += 1
    return {
      result: cached.result,
      procedencia: { backend: config.backend, model: backendModel(config), deCache: true },
    }
  }

  // Circuit breaker short-circuit — once tripped, stop making API calls and
  // let the run finish writing its checkpoint cleanly. One log line, then
  // silent skip for the rest of the run.
  if (currentCircuit?.tripped) {
    currentStats.shortCircuited += 1
    return sinRespuesta
  }

  // Budget check before making the call — estimate by prompt length.
  const approxTokens = Math.ceil((opts.systemPrompt.length + opts.userPrompt.length) / 4)
  if (!chargeBudget(approxTokens)) {
    process.stderr.write(
      `[llm] run token budget exceeded (${currentBudget?.tokensUsed}/${currentBudget?.limit}); skipping call\n`,
    )
    return sinRespuesta
  }

  const attemptedBackends = buildBackendChain(config)

  const t0 = Date.now()
  let result: z.infer<TSchema> | null = null
  let tokenCount = 0
  let costUSD = 0
  let attempt = 0
  let lastErr = ''
  let usedBackend = config.backend
  // La respuesta salió de la caché de un respaldo, no de una llamada.
  let deCache = false

  outer: for (let bi = 0; bi < attemptedBackends.length; bi++) {
    const backend = attemptedBackends[bi]
    const backendConfig: ClientConfig = { ...config, backend }
    usedBackend = backend
    // Un respaldo, antes de pagarse otra vez: lo que ÉL ya contestó, bajo SU
    // clave. Sólo después de que el primario haya fallado en vivo: si ya
    // contesta, su respuesta manda.
    if (bi > 0) {
      const suya = leerPropia<z.infer<TSchema>>(backendConfig, opts)
      if (suya && suya !== 'ajena') {
        result = suya.result
        deCache = true
        currentStats.cacheHits += 1
        break outer
      }
    }
    let perBackendAttempt = 0
    while (perBackendAttempt <= maxRetries) {
      try {
        const call =
          backend === 'ollama'
            ? callOllama
            : backend === 'anthropic'
              ? callAnthropic
              : backend === 'claude-code'
                ? callClaudeCode
                : backend === 'gemini'
                  ? callGemini
                  : backend === 'agy'
                    ? callAgy
                    : callOpenAI
        const raw: RawResult = await call({ ...opts, config: backendConfig })
        tokenCount += raw.tokenCount
        costUSD += raw.costUSD
        chargeBudget(Math.max(0, raw.tokenCount - (attempt === 0 ? approxTokens : 0)))

        // Parse + validate. Malformed JSON or a schema miss is an OUTPUT-level
        // failure — the backend answered, the answer was just bad — so retry the
        // SAME backend (LLM nondeterminism often yields valid output next try).
        // Handle the parse error HERE so it never reaches the catch below, whose
        // fail-fast breaks to the next backend (that path is reserved for
        // backend-level hard failures: agy's quota-empty stdout, ENOENT, a 4xx).
        let parsedJson: unknown
        try {
          parsedJson = JSON.parse(raw.raw)
        } catch {
          lastErr = `invalid JSON from ${backend}`
          attempt += 1
          perBackendAttempt += 1
          continue
        }
        const parsed = opts.schema.safeParse(parsedJson)
        if (parsed.success) {
          result = parsed.data as z.infer<TSchema>
          break outer
        }
        // Schema mismatch — retry same backend (non-retryable-error path).
        lastErr = parsed.error.toString().slice(0, 200)
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err)
        if (
          err instanceof RetryableError &&
          err.retryAfterMs > 0 &&
          perBackendAttempt < maxRetries
        ) {
          // Server asked us to wait — sleep, then stay on same backend.
          process.stderr.write(
            `[llm] ${backend} ${err.status} → backoff ${err.retryAfterMs}ms (attempt ${perBackendAttempt + 1}/${maxRetries + 1})\n`,
          )
          await new Promise((r) => setTimeout(r, err.retryAfterMs))
        } else if (err instanceof RetryableError && perBackendAttempt < maxRetries) {
          // Retryable but no Retry-After — exponential backoff capped at 30s.
          const backoffMs = Math.min(1000 * 2 ** perBackendAttempt, 30_000)
          await new Promise((r) => setTimeout(r, backoffMs))
        } else {
          // Non-retryable, or retries exhausted: a deterministic backend failure
          // (agy's quota-exhausted empty stdout, ENOENT, a 4xx) won't change on a
          // repeat — don't burn the remaining same-backend attempts. Fall to the
          // next backend now. This is what keeps agy → claude-code cheap when agy
          // is fully capped: one empty agy call, then straight to the claude CLI
          // instead of 3 × (empty agy call) per LLM request across a batch.
          attempt += 1
          perBackendAttempt += 1
          break
        }
      }
      attempt += 1
      perBackendAttempt += 1
    }
    // This backend's retries exhausted. If there's another backend to try,
    // log the fallback so the user sees what happened.
    if (bi + 1 < attemptedBackends.length) {
      const siguiente = attemptedBackends[bi + 1]
      // `perBackendAttempt`, no `maxRetries + 1`: un error NO reintentable
      // —«invalid model selection», por ejemplo— rompe el bucle al primer
      // intento, y anunciar «exhausted 3 attempts» manda a buscar una caída
      // intermitente donde hay un fallo determinista. Pasó: tres líneas
      // idénticas de «3 attempts» eran tres llamadas de UN intento cada una.
      process.stderr.write(
        `[llm] ${backend} exhausted ${perBackendAttempt} attempt(s) (${lastErr.slice(0, 80)}); falling back to ${siguiente}\n`,
      )
      // Abandonar un backend de coste cero queda registrado. Sin esto el
      // respaldo tapa la avería: el siguiente contesta y la pasada sale limpia.
      if (isFreeBackend(backend)) currentStats.freeBackendFallbacks += 1
    }
  }

  // Only cache successful (non-null) results. A null means the call failed
  // — rate limit, transient network error, parse failure, CLI crash. Caching
  // those makes the failure permanent: every re-run replays null instantly,
  // defeating the whole point of re-running. Successful results are stable
  // given the content-addressed key, so caching them is always safe.
  currentStats.calls += 1
  currentStats.tokens += tokenCount
  currentStats.costUSD += costUSD
  if (result !== null) {
    currentStats.ok += 1
  } else {
    currentStats.failed += 1
    // Nothing was read and nothing was billed ⇒ no backend ever processed the
    // prompt. Distinguishes "the model found this hard" from "the pipe is shut".
    if (tokenCount === 0) currentStats.zeroTokenFailures += 1
  }

  if (result !== null) {
    const usedConfig: ClientConfig = { ...config, backend: usedBackend }
    // Bajo la clave de QUIEN contestó, nunca la del primario: la clave es lo que
    // una lectura cree, y `backend`/`model` de la entrada no los mira nadie que
    // lea por la clave (ver `leerPropia`).
    if (!deCache) {
      const entry: CacheEntry<z.infer<TSchema>> = {
        result,
        backend: usedBackend,
        model: backendModel(usedConfig),
        promptVersion: opts.promptVersion,
        tokenCount,
        latencyMs: Date.now() - t0,
        retryCount: attempt,
        costUSD,
        createdAt: new Date().toISOString(),
      }
      writeCache(config.cacheDir, claveDe(usedConfig, opts), entry)
    }
    notifyResult(true)
    return {
      result,
      procedencia: { backend: usedBackend, model: backendModel(usedConfig), deCache },
    }
  }
  notifyResult(false)
  const trippedNow = currentCircuit?.tripped === true
  process.stderr.write(
    `[llm] all backends exhausted (${attemptedBackends.join('→')}) after ${attempt} total attempts: ${lastErr}${trippedNow ? ' · CIRCUIT TRIPPED, subsequent calls will short-circuit to null' : ''}\n`,
  )
  return sinRespuesta
}

// Ensure we create the cache dir only at use-time (tests may override the path).
export function ensureCacheDir(dir: string) {
  mkdirSync(dir, { recursive: true })
}
// Suppress unused-import warning: zod types are re-exported implicitly via z.infer in public API.
export type { z }
void dirname

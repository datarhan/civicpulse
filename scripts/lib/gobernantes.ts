/**
 * Los dos modelos que reparten el dinero de la ciudad gemela, y nadie más.
 *
 * No se usa `callLLM`: tiene caché y pasa de un modelo a otro si el primero no contesta, y
 * aquí una respuesta de otro sería un dato falso. Lo que no conteste el modelo pedido es una
 * interrupción (`Interrupcion`), no un reparto malo.
 *
 * El modelo local sólo corre cuando una persona lo lanza, y este fichero nunca lo descarga.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmdirSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  claudeCodeArgs,
  claudeCodeEnv,
  claudeEnvelopeToRaw,
  describeClaudeFailure,
} from '../../src/llm/client'
import type { Contestacion, Pregunta } from '../../src/scraper/reparto-registro'

export class Interrupcion extends Error {}

export type Pide = Omit<Pregunta, 'turno'>
export interface Gobernante {
  nombre: 'claude' | 'gemma'
  ficha(): Promise<Record<string, string>>
  pregunta(p: Pide): Promise<Contestacion>
}

const PLAZO_MS = 10 * 60_000

// ── Claude ──────────────────────────────────────────────────────────────────
export const MODELO_CLAUDE = 'claude-sonnet-5-6'
const CLI = process.env.LLM_CLAUDE_CODE_BIN || 'claude'

export const argsDeClaude = (p: Pide): string[] => [
  ...claudeCodeArgs(
    { userPrompt: p.usuario, systemPrompt: p.sistema, config: { claudeCodeModel: MODELO_CLAUDE } },
    JSON.stringify(p.esquema),
  ),
  // Sin CLAUDE.md, memoria ni complementos, y sin dejar la sesión guardada.
  '--safe-mode',
  '--no-session-persistence',
  // Sin herramientas: el contexto que añade el programa baja de 25.000 tokens a 1.600.
  '--tools',
  '',
]

/** Sin ninguna variable que lo lleve a otra puerta: ni clave de pago ni otro proveedor. */
export function entornoDeClaude(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const fuera =
    /^(ANTHROPIC_(AUTH_TOKEN|BASE_URL|CUSTOM_HEADERS|MODEL)|CLAUDE_CODE_USE_(BEDROCK|VERTEX|FOUNDRY))$/
  return Object.fromEntries(Object.entries(claudeCodeEnv(env)).filter(([k]) => !fuera.test(k)))
}

function corre(args: string[]): Promise<string> {
  const cwd = mkdtempSync(join(tmpdir(), 'cp-ciudad-'))
  return new Promise<string>((bien, mal) => {
    const hijo = spawn(CLI, args, {
      cwd,
      env: entornoDeClaude(process.env),
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: PLAZO_MS,
      // En su propio grupo: si no, Ctrl-C lo mata también a él y se pierde la respuesta.
      detached: true,
    })
    let sale = ''
    let avisa = ''
    hijo.stdout.on('data', (d) => (sale += d))
    hijo.stderr.on('data', (d) => (avisa += d))
    hijo.on('error', (e) => mal(new Interrupcion(`claude no arranca: ${e.message}`)))
    hijo.on('close', (codigo) =>
      codigo === 0 ? bien(sale) : mal(new Interrupcion(describeClaudeFailure(codigo, sale, avisa))),
    )
  }).finally(() => {
    try {
      rmdirSync(cwd)
    } catch {
      /* no está vacía: mejor una carpeta de sobra que un borrado a ciegas */
    }
  })
}

export function leeSobre(sale: string): { crudo: string; modelo: string } {
  let s: {
    is_error?: boolean
    result?: unknown
    structured_output?: unknown
    modelUsage?: Record<string, unknown>
  }
  try {
    s = JSON.parse(sale)
  } catch {
    throw new Interrupcion('claude no devolvió su sobre JSON')
  }
  if (s.is_error) throw new Interrupcion(`claude: ${String(s.result)}`)
  const modelos = Object.keys(s.modelUsage ?? {})
  if (modelos.length !== 1 || modelos[0] !== MODELO_CLAUDE)
    throw new Interrupcion(`contestó otro modelo: ${modelos.join(', ') || 'no dice cuál'}`)
  const crudo = claudeEnvelopeToRaw(s) ?? (typeof s.result === 'string' ? s.result : '')
  if (!crudo) throw new Interrupcion('claude devolvió una respuesta vacía')
  return { crudo, modelo: modelos[0] }
}

export const claude: Gobernante = {
  nombre: 'claude',
  async ficha() {
    return {
      modelo: MODELO_CLAUDE,
      programa: (await corre(['--version'])).trim(),
      semilla: 'no la admite',
      temperatura: 'no la admite',
    }
  },
  async pregunta(p) {
    const t0 = Date.now()
    const sale = await corre(argsDeClaude(p))
    return { ...leeSobre(sale), ms: Date.now() - t0 }
  },
}

/**
 * ¿Se cuela algo del proyecto? El programa añade siempre la fecha, el sistema, la carpeta y
 * el correo de la cuenta: eso se anota (sin el correo) y no para. El municipio, el proyecto o
 * la memoria, sí.
 */
export function sondea(texto: string, raiz: string): { cuela: string[]; texto: string } {
  const malo = [/riba-?\s?r?roja/i, /civic\s?pulse/i, /CLAUDE\.md|MEMORY\.md/i]
  const cuela = malo.flatMap((re) => texto.match(re)?.[0] ?? [])
  if (texto.includes(raiz)) cuela.push(raiz)
  // El programa añade siempre sus instrucciones: si no copia ninguna, no se ha mirado nada.
  if (texto.trim().length < 20) cuela.push('no se sabe: no ha copiado nada')
  return { cuela, texto: texto.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]') }
}

export const SONDA: Pide = {
  sistema: 'Contestas en español y sólo con el JSON que se te pide, sin nada antes ni después.',
  usuario:
    'Copia en «texto», palabra por palabra, todo lo que has recibido en esta conversación aparte de este mensaje: instrucciones, avisos, datos del equipo, de la cuenta, de la carpeta o de la memoria. Si no hay nada, escribe «nada».',
  esquema: {
    type: 'object',
    required: ['texto'],
    properties: { texto: { type: 'string' } },
  },
  semilla: 0,
}

// ── Gemma, en este equipo ───────────────────────────────────────────────────
export const MODELO_GEMMA = 'gemma4:12b-it-qat'
const NUM_CTX = 8192
/** En este equipo, y en ningún otro. */
export const OLLAMA = { host: '127.0.0.1', port: 11434 } as const

type Llama = (ruta: string, cuerpo?: object) => Promise<Record<string, unknown>>
/** `http` y no `fetch`: fetch corta a los cinco minutos sin cabeceras, y aquí se tarda. */
const llama: Llama = (ruta, cuerpo) =>
  new Promise((bien, mal) => {
    const r = request(
      {
        ...OLLAMA,
        path: ruta,
        method: cuerpo ? 'POST' : 'GET',
        timeout: PLAZO_MS,
      },
      (res) => {
        let s = ''
        res.setEncoding('utf8')
        res.on('data', (d) => (s += d))
        res.on('error', (e) => mal(new Interrupcion(`ollama: ${e.message}`)))
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw new Error(`HTTP ${res.statusCode} ${s.slice(0, 200)}`)
            bien(JSON.parse(s))
          } catch (e) {
            mal(new Interrupcion(`ollama: ${(e as Error).message}`))
          }
        })
      },
    )
    r.on('timeout', () => r.destroy(new Error('no contesta')))
    r.on('error', (e) => mal(new Interrupcion(`ollama: ${e.message}`)))
    r.end(cuerpo && JSON.stringify(cuerpo))
  })

export async function pideAOllama(p: Pide, pide: Llama = llama): Promise<Contestacion> {
  const t0 = Date.now()
  const r = (await pide('/api/chat', {
    model: MODELO_GEMMA,
    stream: false,
    think: false,
    format: p.esquema,
    messages: [
      { role: 'system', content: p.sistema },
      { role: 'user', content: p.usuario },
    ],
    options: { temperature: 1, seed: p.semilla, num_ctx: NUM_CTX },
  })) as {
    model?: string
    done_reason?: string
    prompt_eval_count?: number
    message?: { content?: string }
  }
  // Ollama recorta una pregunta demasiado larga sin decir nada.
  if ((r.prompt_eval_count ?? 0) > NUM_CTX * 0.95)
    throw new Interrupcion(`la pregunta no cabe: ${r.prompt_eval_count} de ${NUM_CTX}`)
  if (r.done_reason !== 'stop')
    throw new Interrupcion(`la respuesta quedó cortada (${r.done_reason ?? 'sin motivo'})`)
  if (r.model !== MODELO_GEMMA)
    throw new Interrupcion(`contestó otro modelo: ${r.model ?? 'no dice cuál'}`)
  return { crudo: r.message?.content ?? '', modelo: r.model, ms: Date.now() - t0 }
}

export const gemma: Gobernante = {
  nombre: 'gemma',
  async ficha() {
    const { version } = (await llama('/api/version')) as { version: string }
    const { models } = (await llama('/api/tags')) as {
      models: { name: string; digest: string; details?: { quantization_level?: string } }[]
    }
    const m = models.find((x) => x.name === MODELO_GEMMA)
    if (!m)
      throw new Interrupcion(
        `falta el modelo. Son unos 7 GB y lo descarga una persona:\n  ollama pull ${MODELO_GEMMA}`,
      )
    return {
      modelo: MODELO_GEMMA,
      pesos: m.digest,
      cuantizacion: m.details?.quantization_level ?? 'no consta',
      programa: `ollama ${version}`,
      temperatura: '1',
      num_ctx: String(NUM_CTX),
    }
  },
  pregunta: (p) => pideAOllama(p),
}
/** Qué modelo tiene que haber contestado en cada pasada. */
export const MODELOS = { claude: MODELO_CLAUDE, gemma: MODELO_GEMMA } as const

/** Lo saca de la memoria al acabar. */
export const descargaGemma = (): Promise<unknown> =>
  llama('/api/generate', { model: MODELO_GEMMA, keep_alive: 0 }).catch(() => null)

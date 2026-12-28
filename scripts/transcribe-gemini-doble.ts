#!/usr/bin/env tsx
/**
 * Transcribe un audio con dos modelos de Gemini y une lo que da cada uno.
 *
 *   npm run transcribe:doble -- <id> --audio <fichero> [--salida <dir>]
 *                               [--modelo-palabras gemini-3.8-flash]
 *
 * EN PRUEBAS, y no publica nada: escribe en `.cache/transcripcion-doble/<id>/`
 * (gitignorado) y se niega a escribir bajo `public/`. Ni `transcribe-pleno.sh` ni
 * la tubería de /hallazgos lo llaman. Por qué dos modelos y qué es una disputa:
 * src/scraper/transcripcion-doble.ts.
 *
 * Salida: `transcripcion.txt` (formato de `pleno-transcripts/`) y
 * `disputas.json`, las líneas en que los dos modelos no coinciden o cuya hora es
 * estimada. Cada cifra y cada nombre en disputa se coteja con el acta de la sesión
 * (`.cache/pleno-actas/`, la deja `scrape:pleno-actas`) y con la lista de cargos;
 * el cotejo se apunta, no corrige nada: src/scraper/cotejo-oficial.ts.
 *
 * `sugerencias.json`, aparte, propone el cargo o el lugar que quizá se dijo donde
 * hay un nombre en disputa, para que lo escuche una persona. No va en
 * `disputas.json`, que acompañaría a una transcripción publicada, porque es un
 * nombre que ninguno de los dos modelos escribió: src/scraper/sugerencia-nombre.ts.
 *
 * Cada respuesta se guarda, así que una pasada cortada por la cuota sigue donde
 * se quedó. Si falta un trozo no se escribe la transcripción: una a medias es el
 * defecto de `rx4hb4`. Con la cuota del día agotada se para y lo dice; no cambia
 * de modelo por su cuenta, porque un resultado de un modelo de Gemini no vale
 * para otro (docs/TRANSCRIPTION.md).
 *
 * Salidas: 0 completa · 1 faltan trozos · 2 uso.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import {
  FILTRO_SILENCIOS,
  desplazamientos,
  elegirCortes,
  parseSilencios,
} from '../src/scraper/cortes-audio'
import { vigenteEn } from '../src/scraper/competencias'
import type { OfficialsDoc } from '../src/scraper/corporation-seats'
import {
  DESENLACES_COTEJO,
  cotejarLinea,
  palabrasCorrientes,
  type CotejoOficial,
  type FuentesOficiales,
} from '../src/scraper/cotejo-oficial'
import type { FichaDeDisputas } from '../src/scraper/citas-sin-disputa'
import { redactSecrets } from '../src/scraper/redact-secrets'
import { lugaresDelMapa, sugerirNombres } from '../src/scraper/sugerencia-nombre'
import {
  TIPOS_DE_DISPUTA,
  unirTrozo,
  type LineaDoble,
  type PalabraCronometrada,
} from '../src/scraper/transcripcion-doble'

const API = 'https://generativelanguage.googleapis.com/v1beta/'
const MODELO_TIEMPOS = 'gemini-transcribe-1'
/** Las voces se separan en 15 min como mucho; el trozo más largo posible es de 13. */
const TROZO = { trozo: 600, umbral: 780 }
const A_LA_VEZ = 3
const ESPERAS_S = [15, 45, 90]

const INSTRUCCION = `Transcribe este audio de un pleno municipal PALABRA POR PALABRA, desde el principio hasta el final, sin saltarte nada. Se habla valenciano y castellano, a veces en la misma frase: escribe cada frase en la lengua en que se dice y NUNCA traduzcas. No corrijas, no resumas, no completes. Escribe las cifras como cifras. Si algo no se entiende, escribe [inaudible]; no lo inventes. Cambia de párrafo cuando cambia quien habla. Devuelve sólo la transcripción, sin nombres de hablante ni marcas de tiempo.`

const args = process.argv.slice(2)
const valor = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined)
const uso = (m: string): never => {
  console.error(`[doble] ${m}`)
  console.error('[doble] uso: npm run transcribe:doble -- <id> --audio <fichero> [--salida <dir>]')
  process.exit(2)
}
const id = args[0] ?? ''
if (!/^[a-z0-9]+$/.test(id)) uso('falta el id de la sesión')
const audio = valor('--audio') ?? ''
if (!audio || !existsSync(audio)) uso(`no existe el audio «${audio}»`)
const salida = resolve(valor('--salida') ?? join('.cache/transcripcion-doble', id))
const publico = relative(resolve('public'), salida)
if (!publico.startsWith('..')) uso('no escribe bajo public/: está en pruebas y eso se publica')
const modeloPalabras = valor('--modelo-palabras') ?? 'gemini-3.8-flash'
const clave = process.env.GEMINI_API_KEY ?? ''
if (!clave) uso('falta GEMINI_API_KEY en el entorno')

// ── Trozos ──
const duracion = Number(
  execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio],
    {
      encoding: 'utf8',
    },
  ),
)
if (!(duracion > 0)) uso('el audio no dice cuánto dura')
const dirTrozos = join(salida, 'trozos')
const dirCrudo = join(salida, 'crudo')
const planPath = join(salida, 'plan.json')
interface Plan {
  audio: string
  duracion: number
  cortes: number[]
  ciegos: number
}
let plan: Plan
if (existsSync(planPath)) {
  plan = JSON.parse(readFileSync(planPath, 'utf8')) as Plan
  if (Math.abs(plan.duracion - duracion) > 1)
    uso(`${salida} es de otro audio (${plan.duracion} s, no ${duracion} s): usa otra --salida`)
} else {
  rmSync(dirTrozos, { recursive: true, force: true })
  mkdirSync(dirTrozos, { recursive: true })
  const sil = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', audio, '-af', FILTRO_SILENCIOS, '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const { cortes, ciegos } = elegirCortes(duracion, parseSilencios(sil.stderr, duracion), TROZO)
  const corta = cortes.length
    ? ['-f', 'segment', '-segment_times', cortes.join(','), '-reset_timestamps', '1']
    : []
  execFileSync('ffmpeg', [
    ...['-hide_banner', '-loglevel', 'error', '-y', '-i', audio, ...corta],
    ...['-ac', '1', '-ar', '16000', '-c:a', 'libopus', '-b:a', '32k'],
    join(dirTrozos, cortes.length ? 'trozo-%03d.ogg' : 'trozo-000.ogg'),
  ])
  plan = { audio, duracion, cortes, ciegos }
  const n = readdirSync(dirTrozos).length
  if (n !== cortes.length + 1) uso(`se pidieron ${cortes.length + 1} trozos y salieron ${n}`)
  writeFileSync(planPath, JSON.stringify(plan))
}
mkdirSync(dirCrudo, { recursive: true })
const inicios = desplazamientos(plan.cortes)
const dura = (k: number) => (inicios[k + 1] ?? plan.duracion) - inicios[k]
const fichero = (k: number) => join(dirTrozos, `trozo-${String(k).padStart(3, '0')}.ogg`)

// ── Peticiones ──
const agotados = new Set<string>()
const duerme = (s: number) => new Promise((r) => setTimeout(r, s * 1000))

/** La respuesta guardada, o la de la API. `null`: no se obtuvo, y ya se ha dicho por qué. */
async function pide(
  k: number,
  modelo: string,
  ruta: string,
  cuerpo: unknown,
  sirve: (j: unknown) => string | null,
): Promise<unknown | null> {
  const cache = join(dirCrudo, `${modelo}-${String(k).padStart(3, '0')}.json`)
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'))
  let motivo = ''
  for (let i = 0; i <= ESPERAS_S.length; i++) {
    if (agotados.has(modelo)) return null
    if (i > 0) await duerme(ESPERAS_S[i - 1])
    try {
      const r = await fetch(API + ruta, {
        method: 'POST',
        headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(280_000),
      })
      const crudo = await r.text()
      if (r.ok) {
        const j: unknown = JSON.parse(crudo)
        motivo = sirve(j) ?? ''
        if (!motivo) {
          writeFileSync(cache, crudo)
          return j
        }
      } else {
        motivo = `HTTP ${r.status}: ${redactSecrets(crudo).replace(/\s+/g, ' ').slice(0, 300)}`
        if (r.status === 429 && /PerDay/.test(crudo)) {
          agotados.add(modelo)
          console.error(
            `[doble] ${modelo}: cuota diaria agotada. Vuelve a lanzarlo mañana; sigue donde se quedó.`,
          )
          return null
        }
        if (r.status !== 429 && r.status < 500) break
      }
    } catch (e) {
      motivo = redactSecrets(e instanceof Error ? e.message : String(e))
    }
  }
  console.error(`[doble] trozo ${k} · ${modelo}: ${motivo}`)
  return null
}

interface RespuestaPalabras {
  candidates?: {
    finishReason?: string
    content?: { parts?: { text?: string; thought?: boolean }[] }
  }[]
}
interface Anotacion {
  type?: string
  text?: string
  start_offset?: string
  end_offset?: string
  speaker?: string
}
interface RespuestaTiempos {
  steps?: { content?: { annotations?: Anotacion[] }[] }[]
}
const textoDe = (j: RespuestaPalabras) =>
  (j.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
/** Un cero viene omitido («0s»); lo que no es una marca se queda en NaN y el trozo se niega. */
const segundos = (v: string | undefined) => (v === undefined ? 0 : Number(v.replace(/s$/, '')))
const palabrasDe = (j: RespuestaTiempos): PalabraCronometrada[] =>
  (j.steps ?? [])
    .flatMap((s) => s.content ?? [])
    .flatMap((c) => c.annotations ?? [])
    .filter((a) => a.type === 'word_info' && a.text)
    .map((a) => ({
      texto: a.text!,
      inicio: segundos(a.start_offset),
      fin: a.end_offset === undefined ? NaN : segundos(a.end_offset),
      voz: a.speaker ?? null,
    }))

async function transcribe(k: number) {
  const data = readFileSync(fichero(k)).toString('base64')
  const [p, t] = await Promise.all([
    pide(
      k,
      modeloPalabras,
      `models/${modeloPalabras}:generateContent`,
      {
        contents: [
          { parts: [{ inlineData: { mimeType: 'audio/ogg', data } }, { text: INSTRUCCION }] },
        ],
        generationConfig: { temperature: 0, maxOutputTokens: 60000 },
      },
      (j) => {
        const fin = (j as RespuestaPalabras).candidates?.[0]?.finishReason
        if (fin !== 'STOP') return `no terminó (${fin ?? 'sin motivo'})`
        return textoDe(j as RespuestaPalabras).trim() ? null : '200 OK sin texto'
      },
    ),
    pide(
      k,
      MODELO_TIEMPOS,
      'interactions',
      {
        model: MODELO_TIEMPOS,
        input: [{ type: 'audio', mime_type: 'audio/ogg', data }],
        // Sin pistas de nombres: un testigo al que se le dicta la lista de
        // partidos no sirve para dudar de un nombre.
        generation_config: {
          transcription_config: {
            language_codes: ['ca-ES', 'es-ES'],
            mode: {
              type: 'verbatim',
              timestamp_granularities: ['word'],
              diarization_mode: 'speaker',
            },
          },
        },
      },
      (j) => (palabrasDe(j as RespuestaTiempos).length ? null : '200 OK sin palabras'),
    ),
  ])
  if (!p || !t) return null
  const r = unirTrozo(
    {
      texto: textoDe(p as RespuestaPalabras),
      palabras: palabrasDe(t as RespuestaTiempos),
      duracion: dura(k),
    },
    { desplazamiento: inicios[k], indice: k },
  )
  if (r.ok === false) {
    console.error(`[doble] ${r.motivo}`)
    return null
  }
  return r
}

console.log(
  `[doble] ${id}: ${(plan.duracion / 60).toFixed(0)} min en ${inicios.length} trozos (${plan.ciegos} cortes sin silencio cerca) · palabras ${modeloPalabras} · tiempos ${MODELO_TIEMPOS}`,
)
const hechos: Awaited<ReturnType<typeof transcribe>>[] = new Array(inicios.length).fill(null)
let siguiente = 0
await Promise.all(
  Array.from({ length: A_LA_VEZ }, async () => {
    while (siguiente < inicios.length) {
      const k = siguiente++
      hechos[k] = await transcribe(k)
      const r = hechos[k]
      console.log(
        r
          ? `[doble] trozo ${k + 1}/${inicios.length}: ${r.lineas.length} líneas · ${(100 * r.sostenidas).toFixed(0)} % sostenidas`
          : `[doble] trozo ${k + 1}/${inicios.length}: SIN HACER`,
      )
    }
  }),
)
const faltan = hechos.flatMap((r, k) => (r ? [] : [k + 1]))
if (faltan.length) {
  console.error(
    `[doble] faltan ${faltan.length} de ${inicios.length} trozos (${faltan.join(', ')}): no se escribe la transcripción`,
  )
  process.exit(1)
}
const lineas: LineaDoble[] = hechos.flatMap((r) => r!.lineas)
const disputadas = lineas.filter((l) => l.disputas.length)
const estimadas = lineas.filter((l) => l.horaEstimada)

// ── Cotejo con lo que publica el Ayuntamiento ──
const lee = (f: string) => JSON.parse(readFileSync(resolve('public/data', f), 'utf8'))
/** Los cargos de la fecha de la sesión; fuera de este mandato la lista es otra y no está. */
function cargosDeLaSesion(): FuentesOficiales['cargos'] {
  const fecha = (lee('plenos.json').items as { id: string; date: string }[]).find(
    (p) => p.id === id,
  )?.date
  if (!fecha || !vigenteEn(lee('competencias.json').mandato, fecha)) return []
  const doc = lee('officials.json') as OfficialsDoc
  const seFueron = (doc.formerOfficials ?? []).filter((o) => !o.until || o.until >= fecha)
  return [...(doc.officials ?? []), ...seFueron]
}
const actaPath = join('.cache/pleno-actas', `${id}.txt`)
const fuentes: FuentesOficiales = {
  cargos: cargosDeLaSesion(),
  acta: existsSync(actaPath) ? readFileSync(actaPath, 'utf8') : null,
  corrientes: palabrasCorrientes(lineas.map((l) => l.texto)),
}
const items = lineas
  .filter((l) => l.disputas.length || l.horaEstimada)
  .map((l) => ({ ...l, cotejo: cotejarLinea(l, fuentes) }))
const cotejos: CotejoOficial[] = items.flatMap((l) => l.cotejo)
const conCifraONombre = items.filter((l) =>
  l.disputas.some((d) => d.tipo === 'cifra' || d.tipo === 'nombre'),
)
const cotejo = {
  acta: fuentes.acta === null ? 'sin acta en caché' : 'cotejada',
  cargos: fuentes.cargos.length,
  lineasConCifraONombre: conCifraONombre.length,
  sinComprobar: conCifraONombre.filter((l) => l.cotejo.length === 0).length,
  porDesenlace: Object.fromEntries(
    DESENLACES_COTEJO.map((d) => [d, cotejos.filter((c) => c.desenlace === d).length]),
  ),
}
const porTipo = Object.fromEntries(
  TIPOS_DE_DISPUTA.map((t) => [
    t,
    lineas.filter((l) => l.disputas.some((d) => d.tipo === t)).length,
  ]),
)
writeFileSync(join(salida, 'transcripcion.txt'), hechos.map((r) => r!.texto).join('\n') + '\n')
const ficha = {
  id,
  modeloPalabras,
  modeloTiempos: MODELO_TIEMPOS,
  lineas: lineas.length,
  disputadas: disputadas.length,
  porTipo,
  conHoraEstimada: estimadas.length,
  cotejo,
  items,
}
// Con el tipo de quien la lee: `extract-pleno-claims` se niega si no casa.
writeFileSync(
  join(salida, 'disputas.json'),
  JSON.stringify(ficha satisfies FichaDeDisputas, null, 2),
)

// ── Propuestas para quien escuche ──
const lugares = lugaresDelMapa(
  (lee('geo.json').neighborhoods as { name: string }[]).map((n) => n.name),
)
const conNombre = items.filter((l) => l.disputas.some((d) => d.tipo === 'nombre'))
const sugerencias = conNombre.flatMap((l) =>
  sugerirNombres(l, { ...fuentes, lugares }).map((s) => ({
    inicio: l.inicio,
    fin: l.fin,
    texto: l.texto,
    ...s,
    // Puede llevarle la contraria a la propuesta: quien escuche tiene que verlo.
    cotejo: l.cotejo.filter((c) => c.tipo === 'nombre'),
  })),
)
const sinCargos = fuentes.cargos.length === 0
writeFileSync(
  join(salida, 'sugerencias.json'),
  JSON.stringify(
    {
      id,
      requiresHumanApproval: true,
      aviso:
        'Escucha el audio antes de leer la propuesta. Sale de que lo oído se parece a un nombre de la lista de cargos o del mapa: no lo confirma nadie, y puede contradecirlo el cotejo que lleva al lado. Es a quién se nombra en la línea, no quién habla. Una línea sin propuesta no es una línea correcta.',
      lineasConNombreEnDisputa: conNombre.length,
      cargos: sinCargos
        ? 'sin lista para la fecha de la sesión: no se ha buscado'
        : fuentes.cargos.length,
      lugares: lugares.sueltos.size,
      items: sugerencias,
    },
    null,
    2,
  ),
)
console.log(
  `[doble] ${lineas.length} líneas · ${disputadas.length} con disputa · ${JSON.stringify(porTipo)}`,
)
console.log(`[doble] ${estimadas.length} líneas con hora estimada`)
console.log(
  `[doble] cotejo: acta ${cotejo.acta} · ${cotejo.cargos} cargos · ${JSON.stringify(cotejo.porDesenlace)} · ` +
    `${cotejo.sinComprobar} de ${cotejo.lineasConCifraONombre} líneas con cifra o nombre en disputa, sin comprobar`,
)
console.log(
  `[doble] sugerencias: ${sugerencias.length} en ${conNombre.length} líneas con nombre en disputa · ${sinCargos ? 'SIN lista de cargos para esa fecha' : `${fuentes.cargos.length} cargos`} y ${lugares.sueltos.size} lugares`,
)
console.log(`[doble] ${relative(process.cwd(), salida)}/`)

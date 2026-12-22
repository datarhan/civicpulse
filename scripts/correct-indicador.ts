#!/usr/bin/env tsx
/**
 * Corregir una ficha ya publicada de /eficiencia, dejando constancia.
 *
 *   npm run correct-indicador -- <findingId> --field titulo|cuerpo|caveat.<n>|cita.<n> \
 *     --new "<texto>" --reason "<motivo ≥20>" --editor "<nombre>"
 *   npm run correct-indicador -- <findingId> --field medicion --refrescar \
 *     --reason "…" --editor "…"
 *
 * ## Los dos casos, y por qué el segundo existe
 *
 * `titulo` y `cuerpo` son la corrección normal: el texto decía algo que no
 * tocaba y el registro publica las dos versiones, la vieja tachada y la nueva.
 *
 * `medicion` es el caso propio de esta familia. La cita de un pleno se queda
 * quieta para siempre; una cifra no. El ministerio revisa una entrega y la
 * ficha pasa a afirmar un número que su propia fuente ya no dice —eso lo caza
 * `check:eficiencia-findings` con estado `contradice`—. `--refrescar` vuelve a
 * leer el panel vivo y congela el valor de ahora, dejando en el registro cuál
 * era antes.
 *
 * `caveat.<n>` y `cita.<n>` corrigen una salvedad o un enlace por su posición,
 * contando desde 0. El enlace se escribe como `<etiqueta> · <https://…>`, y con
 * la primera posición libre se añade uno que faltaba.
 *
 * Lo que NO hace `--refrescar`: tocar el texto. Si la cifra cambió lo bastante
 * como para que el titular deje de ser cierto, eso es una corrección de
 * `titulo` —o una retirada—, y decidirlo es de quien firma.
 *
 * `--editor` acepta la cuenta de rol y rechaza, antes de leer nada, el hueco de
 * una orden copiada sin rellenar —`<nombre>` o `…`, los de arriba—
 * (`rechazoDeMarcador`, src/scraper/firma-de-persona.ts).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { rechazoDeMarcador } from '../src/scraper/firma-de-persona'
import {
  validateEficienciaFindingsSnapshot,
  cotejarMedicion,
  lineaDeMedicion,
  lineaDeCita,
  leerLineaDeCita,
  CAMPO_CORREGIBLE,
  type CampoCorregible,
} from '../src/scraper/eficiencia-finding'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'

const PUBLICADOS = resolve('public/data/eficiencia-findings.json')
const PANEL = resolve('public/data/indicadores.json')
const argv = process.argv.slice(2)
/** Lo que la bitácora dice que había donde no había enlace. */
const ENLACE_AUSENTE = '(no había enlace)'
const VALUE_FLAGS = new Set(['--field', '--new', '--reason', '--editor'])

const flag = (f: string) => {
  const i = argv.indexOf(f)
  return i >= 0 ? argv[i + 1] : undefined
}
const positionals = () => {
  const out: string[] = []
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) {
      if (VALUE_FLAGS.has(argv[i])) i += 1
      continue
    }
    out.push(argv[i])
  }
  return out
}
function fail(msg: string, code = 1): never {
  process.stderr.write(`[correct-indicador] ${msg}\n`)
  process.exit(code)
}

function main(): void {
  // Antes de leer nada: una opción que este CLI no conoce no se ignora
  // (src/scraper/opciones-cli.ts).
  rechazarOpcionesDesconocidas('correct-indicador', {
    banderas: ['--refrescar'],
    conValor: ['--field', '--new', '--reason', '--editor'],
  })
  const [findingId] = positionals()
  const field = flag('--field')
  const reason = flag('--reason')?.trim()
  const editor = flag('--editor')?.trim()
  const refrescar = argv.includes('--refrescar')
  const nuevo = flag('--new')

  if (!findingId || !field || !reason || !editor) {
    fail(
      'usage: correct-indicador <findingId> --field titulo|cuerpo|medicion|caveat.N|cita.N ' +
        '(--new "<texto>" | --refrescar) --reason "<motivo ≥20>" --editor "<nombre>"',
      2,
    )
  }
  if (!CAMPO_CORREGIBLE.test(field)) {
    fail(`--field debe ser titulo, cuerpo, medicion, caveat.N o cita.N (recibido «${field}»)`, 2)
  }
  if (reason.length < 20) fail('--reason debe explicar la corrección (≥20 caracteres)', 2)
  // Antes de leer nada: el hueco no firma una corrección publicada. Sólo el
  // hueco; la cuenta de rol, sí (`rechazoDeMarcador`).
  const hueco = rechazoDeMarcador(editor)
  if (hueco) fail(`--editor: ${hueco}`, 2)
  if (field === 'medicion' && !refrescar) {
    fail(
      '--field medicion sólo se corrige con --refrescar: la medición se copia del panel, ' +
        'no se teclea. Si lo que hay que cambiar es lo que dice la ficha, corrige titulo o cuerpo.',
      2,
    )
  }
  if (field !== 'medicion' && !nuevo) fail('--new "<texto>" es obligatorio', 2)
  if (!existsSync(PUBLICADOS)) fail(`falta ${PUBLICADOS}`)

  const snap = validateEficienciaFindingsSnapshot(readFileSync(PUBLICADOS, 'utf8'))
  const ficha = snap.items.find((f) => f.id === findingId)
  if (!ficha) {
    fail(
      `«${findingId}» no está publicada. Vivas: ${snap.items.map((f) => f.id).join(', ') || '(ninguna)'}`,
    )
  }

  let original: string
  let corregido: string
  if (field === 'medicion') {
    const panel = JSON.parse(readFileSync(PANEL, 'utf8'))
    const cotejo = cotejarMedicion(ficha!, panel)
    if (cotejo.actual === null) {
      fail(
        `el panel ya no publica ${ficha!.medicion.indicadorId} (${cotejo.detalle}). ` +
          `Una ficha sin cifra que la respalde se retira, no se refresca.`,
      )
    }
    if (cotejo.estado === 'coincide') {
      fail('la medición ya coincide con el panel — una corrección que no corrige nada es ruido')
    }
    // La comparación se refresca CON la cifra, no aparte. Se refrescaba sólo
    // `valor`, igual que el cotejo sólo lo comprobaba, así que una ficha podía
    // quedar «corregida» y seguir publicando «mediana de 51 comparables:
    // 57,14» cuando la banda ya decía otra cosa — y el propio check volvía a
    // reclamarlo justo después de haberla corregido.
    const vivo = (panel.municipales ?? []).find(
      (x: { id: string }) => x.id === ficha!.medicion.indicadorId,
    )
    const escala = vivo?.formato === 'porcentaje' ? 100 : 1
    const paresVivos =
      ficha!.medicion.pares && vivo?.pares
        ? {
            ...ficha!.medicion.pares,
            n: vivo.pares.n ?? ficha!.medicion.pares.n,
            percentil: vivo.pares.percentil ?? ficha!.medicion.pares.percentil,
            mediana:
              vivo.pares.mediana === undefined
                ? ficha!.medicion.pares.mediana
                : vivo.pares.mediana * escala,
          }
        : ficha!.medicion.pares

    const fuentesVivas = [vivo?.numerador?.fuente, vivo?.denominador?.fuente].filter(
      (x): x is string => typeof x === 'string',
    )

    // Una línea, con el percentil: ver `lineaDeMedicion`.
    original = lineaDeMedicion(ficha!.medicion)
    corregido = lineaDeMedicion({
      ...ficha!.medicion,
      valor: cotejo.actual,
      periodo: cotejo.periodoActual ?? ficha!.medicion.periodo,
      pares: paresVivos,
    })
    ficha!.medicion = {
      ...ficha!.medicion,
      valor: cotejo.actual,
      periodo: cotejo.periodoActual ?? ficha!.medicion.periodo,
      ...(paresVivos ? { pares: paresVivos } : {}),
      // Las celdas van con la cifra: la ficha del plazo de pago habría quedado
      // con el valor de 2026-T3 y las fuentes de 2026-T1, y ninguna guarda mira
      // las que no son `cesel:`.
      ...(fuentesVivas.length ? { fuentes: fuentesVivas } : {}),
    }
    process.stdout.write(
      `[correct-indicador] el texto NO se ha tocado. Si el titular deja de ser cierto con ` +
        `${corregido}, corrígelo aparte o retira la ficha.\n`,
    )
  } else if (field.startsWith('caveat.')) {
    const n = Number(field.slice('caveat.'.length))
    if (n >= ficha!.caveats.length) {
      fail(
        `la ficha tiene ${ficha!.caveats.length} salvedad(es), contando desde 0: no hay ${field}`,
      )
    }
    original = ficha!.caveats[n]
    corregido = nuevo!.trim()
    if (original === corregido) fail('el texto nuevo es idéntico al publicado — no hay corrección')
    ficha!.caveats[n] = corregido
  } else if (field.startsWith('cita.')) {
    const n = Number(field.slice('cita.'.length))
    if (n > ficha!.citas.length) {
      fail(
        `la ficha tiene ${ficha!.citas.length} enlace(s), contando desde 0: ${field} dejaría un hueco`,
      )
    }
    const cita = leerLineaDeCita(nuevo!)
    if (!cita) fail('un enlace se escribe «<etiqueta> · <https://…>»', 2)
    original = n < ficha!.citas.length ? lineaDeCita(ficha!.citas[n]) : ENLACE_AUSENTE
    corregido = lineaDeCita(cita!)
    if (original === corregido) fail('el enlace nuevo es idéntico al publicado — no hay corrección')
    ficha!.citas[n] = cita!
  } else {
    const key = field as 'titulo' | 'cuerpo'
    original = ficha![key]
    corregido = nuevo!
    if (original === corregido) fail('el texto nuevo es idéntico al publicado — no hay corrección')
    ficha![key] = corregido
  }

  ficha!.corrections = [
    ...(ficha!.corrections ?? []),
    {
      field: field as CampoCorregible,
      original,
      corrected: corregido,
      reason,
      editor,
      correctedAt: new Date().toISOString().slice(0, 10),
    },
  ]

  const validado = validateEficienciaFindingsSnapshot(
    JSON.stringify({ ...snap, generatedAt: new Date().toISOString() }),
  )
  writeFileSync(PUBLICADOS, JSON.stringify(validado, null, 2) + '\n')
  process.stdout.write(
    `[correct-indicador] «${findingId}» · ${field} corregido · ` +
      `${validado.items.find((f) => f.id === findingId)!.corrections!.length} corrección(es) en el registro\n`,
  )
}

main()

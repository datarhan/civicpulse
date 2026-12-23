#!/usr/bin/env tsx
/**
 * Derecho de réplica sobre una ficha de /eficiencia.
 *
 *   npm run indicador-reply -- <findingId> <respondente> "<cita literal>" [url]
 *   … --ministerio <clave>   # obligatoria con «ministerio», y sólo con él
 *
 * `respondente` es institucional —ayuntamiento, intervencion, concesionario,
 * ministerio— y el validador rechaza cualquier otra cosa. Esta familia de
 * hallazgos no nombra a personas ni a grupos políticos, así que tampoco puede
 * atribuirles una respuesta: quien explica una cifra es quien la lleva.
 *
 * La cita se publica ÍNTEGRA y verbatim. No se resume ni se parafrasea, igual
 * que en las réplicas de pleno: si el texto se acorta, la réplica pasa a ser
 * nuestra y deja de ser suya.
 *
 * Una réplica nueva SUSTITUYE a la anterior en la ficha, y eso es deliberado —
 * la ficha muestra la posición vigente de quien responde—; el historial de git
 * conserva todas, que es donde vive el registro.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  validateEficienciaFindingsSnapshot,
  CLAVES_MINISTERIO,
  MINISTERIOS,
  RESPONDENTES,
  type Ministerio,
  type Respondente,
} from '../src/scraper/eficiencia-finding'
import { falloDeMinisterio, leFaltaElMinisterio } from '../src/scraper/ministerios'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import {
  diaDeReplica,
  ejecutar,
  enlaceDeFuente,
  pararReplicaEnVeda,
  renglones,
  sinSobras,
} from './lib/ordenes-replica'

const PUBLICADOS = resolve('public/data/eficiencia-findings.json')

function fail(msg: string, code = 1): never {
  process.stderr.write(`[indicador-reply] ${renglones(msg)}\n`)
  process.exit(code)
}

function main(): void {
  // Antes de leer nada: una opción que este CLI no conoce no se ignora
  // (src/scraper/opciones-cli.ts).
  rechazarOpcionesDesconocidas('indicador-reply', { conValor: ['--ministerio'] })
  const argv = process.argv.slice(2)
  const i = argv.indexOf('--ministerio')
  const ministerio = i < 0 ? undefined : argv.splice(i, 2)[1]
  const [findingId, from, quote, url, ...sobra] = argv
  if (!findingId || !from || !quote) {
    fail(
      `usage: indicador-reply <findingId> <${RESPONDENTES.join('|')}> "<cita literal ≥20>" [url]\n` +
        `  con «ministerio», cuál: --ministerio <${CLAVES_MINISTERIO.join('|')}>`,
      2,
    )
  }
  if (!(RESPONDENTES as readonly string[]).includes(from)) {
    fail(
      `«${from}» no es un respondente válido. Sólo instituciones: ${RESPONDENTES.join(', ')}. ` +
        `Esta familia de hallazgos no nombra a personas ni a grupos, y por tanto tampoco ` +
        `les atribuye respuestas.`,
      2,
    )
  }
  const fallo = falloDeMinisterio(from, ministerio)
  if (fallo) fail(`--ministerio: ${fallo}`, 2)
  if (quote.trim().length < 20) fail('la cita debe ser literal y de al menos 20 caracteres', 2)
  sinSobras(sobra)
  const sourceUrl = enlaceDeFuente(url)
  pararReplicaEnVeda('indicador-reply')
  if (!existsSync(PUBLICADOS)) fail(`falta ${PUBLICADOS}`)

  // La réplica que se sustituye, si es de un ministerio y no dice cuál, no deja
  // validar el fichero: sin apartarla, esta orden no podría corregirla.
  const crudo = JSON.parse(readFileSync(PUBLICADOS, 'utf8'))
  for (const f of crudo.items ?? []) {
    if (f?.id === findingId && leFaltaElMinisterio(f.response)) f.response = null
  }
  const snap = validateEficienciaFindingsSnapshot(JSON.stringify(crudo))
  const ficha = snap.items.find((f) => f.id === findingId)
  if (!ficha) {
    const retirada = (snap.retractions ?? []).some((r) => r.findingId === findingId)
    fail(
      retirada
        ? `«${findingId}» fue retirada: ya no hay ficha a la que replicar`
        : `«${findingId}» no está publicada. Vivas: ${snap.items.map((f) => f.id).join(', ') || '(ninguna)'}`,
    )
  }

  ficha!.response = {
    from: from as Respondente,
    ...(ministerio ? { ministerio: ministerio as Ministerio } : {}),
    quote: quote.trim(),
    ...(sourceUrl ? { sourceUrl } : {}),
    respondedAt: diaDeReplica(undefined),
  }

  const validado = validateEficienciaFindingsSnapshot(
    JSON.stringify({ ...snap, generatedAt: new Date().toISOString() }),
  )
  writeFileSync(PUBLICADOS, JSON.stringify(validado, null, 2) + '\n')
  process.stdout.write(
    `[indicador-reply] réplica de ${ministerio ? MINISTERIOS[ministerio as Ministerio] : from} publicada en «${findingId}»\n`,
  )
}

void ejecutar('indicador-reply', main)

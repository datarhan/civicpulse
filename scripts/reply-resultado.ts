#!/usr/bin/env tsx
/**
 * Derecho de réplica sobre un resultado de /eficiencia («Consigue»).
 *
 *   npm run resultado-reply -- <servicioId> <resultadoId> <respondente> "<cita literal>" [url]
 *   … --recibida AAAA-MM-DD   # el día en que llegó; sin ella, hoy
 *
 * Los dos ids son los de `indicadores.json`: el del servicio está en la dirección
 * de su ficha, y con uno que no existe la orden dice los que hay. `respondente` es
 * institucional, como en `indicador-reply`.
 *
 * La cita se publica íntegra y literal. Una réplica nueva sustituye a la anterior
 * del mismo resultado; el historial de git conserva todas. Las reglas, y por qué
 * vive en un fichero aparte, en src/scraper/resultado-replica.ts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import {
  MINIMO_CITA,
  ReplicaRechazada,
  incorporarReplica,
  validarReplicas,
} from '../src/scraper/resultado-replica'
import { pararReplicaEnVeda } from './lib/veda'

const REPLICAS = resolve('public/data/resultados-replicas.json')
const PANEL = resolve('public/data/indicadores.json')

function fail(msg: string, code = 1): never {
  process.stderr.write(`[resultado-reply] ${msg}\n`)
  process.exit(code)
}

function main(): void {
  rechazarOpcionesDesconocidas('resultado-reply', { conValor: ['--recibida'] })
  const argv = process.argv.slice(2)
  const ix = argv.indexOf('--recibida')
  const recibida = ix < 0 ? undefined : argv.splice(ix, 2)[1]
  const [servicioId, resultadoId, from, quote, sourceUrl, ...sobra] = argv
  if (!servicioId || !resultadoId || !from || !quote) {
    fail(
      `uso: resultado-reply <servicioId> <resultadoId> <${RESPONDENTES.join('|')}> ` +
        `"<cita literal ≥${MINIMO_CITA}>" [url] [--recibida AAAA-MM-DD]`,
      2,
    )
  }
  // Una cita sin comillas llega partida: se publicaría su primera palabra.
  if (sobra.length > 0) fail('sobran argumentos: la cita va entera entre comillas', 2)
  pararReplicaEnVeda('resultado-reply')
  if (!existsSync(PANEL)) fail(`falta ${PANEL}`)

  const ahora = new Date()
  const previo = existsSync(REPLICAS)
    ? validarReplicas(JSON.parse(readFileSync(REPLICAS, 'utf8')))
    : null
  const { snapshot, replica, sustituida } = incorporarReplica(
    previo,
    JSON.parse(readFileSync(PANEL, 'utf8')),
    {
      servicioId,
      resultadoId,
      from,
      quote,
      sourceUrl: sourceUrl || undefined,
      receivedAt: recibida ?? ahora.toISOString().slice(0, 10),
    },
    ahora,
  )
  writeFileSync(REPLICAS, JSON.stringify(snapshot, null, 2) + '\n')

  process.stdout.write(
    `[resultado-reply] réplica de ${replica.from} a «${replica.resultadoId}» ` +
      `(${replica.servicioId}, cifra de ${replica.periodo}) escrita en ${REPLICAS}\n` +
      `  recibida: ${replica.receivedAt}` +
      `${recibida ? '' : ' (hoy; si llegó otro día, repite la orden con --recibida)'}\n` +
      `  fuente: ${replica.sourceUrl ?? 'sin enlace'}\n` +
      `  «${replica.quote}»\n` +
      (sustituida
        ? `  sustituye a la de ${sustituida.from} recibida el ${sustituida.receivedAt}\n`
        : ''),
  )
}

try {
  main()
} catch (e) {
  fail((e as Error).message, e instanceof ReplicaRechazada ? e.codigo : 1)
}

#!/usr/bin/env tsx
/**
 * Derecho de réplica sobre un resultado de /eficiencia («Consigue»).
 *
 *   npm run resultado-reply -- <servicioId> <resultadoId> <respondente> "<cita literal>" [url] --periodo <p>
 *   … --recibida AAAA-MM-DD   # el día en que llegó; sin ella, hoy
 *   … --ministerio <clave>    # obligatoria con «ministerio», y sólo con él
 *
 * `--periodo` es el de la cifra que la institución contestó, no el que el panel
 * enseñe hoy: es obligatorio, y sin él la orden dice los que hay.
 *
 * Los dos ids son los de `indicadores.json`: el del servicio está en la dirección
 * de su ficha, y con uno que no existe la orden dice los que hay. `respondente` es
 * institucional, como en `indicador-reply`.
 *
 * La cita se publica íntegra y literal. Una réplica nueva sustituye a la anterior
 * del mismo resultado; el historial de git conserva todas. Las reglas, y por qué
 * vive en un fichero aparte, en src/scraper/resultado-replica.ts.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CLAVES_MINISTERIO, MINISTERIOS, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import { hoyEnMadrid } from '../src/scraper/rendimiento-plenos'
import {
  MINIMO_CITA,
  ReplicaRechazada,
  incorporarReplica,
  sinLaQueSeCorrige,
  validarReplicas,
  type ReplicaResultado,
} from '../src/scraper/resultado-replica'
import { leerJson } from './lib/snapshot-io'
import { pararReplicaEnVeda, renglones } from './lib/ordenes-replica'

const REPLICAS = resolve('public/data/resultados-replicas.json')
const PANEL = resolve('public/data/indicadores.json')

function fail(msg: string, code = 1): never {
  process.stderr.write(`[resultado-reply] ${renglones(msg)}\n`)
  process.exit(code)
}

const quien = (r: ReplicaResultado): string => (r.ministerio ? MINISTERIOS[r.ministerio] : r.from)

function main(): void {
  rechazarOpcionesDesconocidas('resultado-reply', {
    conValor: ['--periodo', '--recibida', '--ministerio'],
  })
  const argv = process.argv.slice(2)
  const saca = (nombre: string): string | undefined => {
    const i = argv.indexOf(nombre)
    return i < 0 ? undefined : argv.splice(i, 2)[1]
  }
  const recibida = saca('--recibida')
  const periodo = saca('--periodo')
  const ministerio = saca('--ministerio')
  const [servicioId, resultadoId, from, quote, sourceUrl, ...sobra] = argv
  if (!servicioId || !resultadoId || !from || !quote) {
    fail(
      `uso: resultado-reply <servicioId> <resultadoId> <${RESPONDENTES.join('|')}> ` +
        `"<cita literal ≥${MINIMO_CITA}>" [url] --periodo <p> [--recibida AAAA-MM-DD]\n` +
        `  con «ministerio», cuál: --ministerio <${CLAVES_MINISTERIO.join('|')}>`,
      2,
    )
  }
  // Una cita sin comillas llega partida: se publicaría su primera palabra.
  if (sobra.length > 0) fail('sobran argumentos: la cita va entera entre comillas', 2)
  pararReplicaEnVeda('resultado-reply')
  if (!existsSync(PANEL)) fail(`falta ${PANEL}`)

  const ahora = new Date()
  const previo = existsSync(REPLICAS)
    ? validarReplicas(sinLaQueSeCorrige(leerJson(REPLICAS), servicioId, resultadoId))
    : null
  const { snapshot, replica, sustituida } = incorporarReplica(
    previo,
    leerJson(PANEL),
    {
      servicioId,
      resultadoId,
      from,
      ministerio,
      quote,
      sourceUrl: sourceUrl || undefined,
      receivedAt: recibida ?? hoyEnMadrid(ahora),
      periodo,
    },
    ahora,
  )
  writeFileSync(REPLICAS, JSON.stringify(snapshot, null, 2) + '\n')

  process.stdout.write(
    `[resultado-reply] réplica de ${quien(replica)} a «${replica.resultadoId}» ` +
      `(${replica.servicioId}, cifra de ${replica.periodo}) escrita en ${REPLICAS}\n` +
      `  recibida: ${replica.receivedAt}` +
      `${recibida ? '' : ' (hoy; si llegó otro día, repite la orden con --recibida)'}\n` +
      `  fuente: ${replica.sourceUrl ?? 'sin enlace'}\n` +
      `${renglones(`«${replica.quote}»`)}\n` +
      (sustituida
        ? `  sustituye a la de ${quien(sustituida)} recibida el ${sustituida.receivedAt}\n`
        : ''),
  )
}

try {
  main()
} catch (e) {
  fail((e as Error).message, e instanceof ReplicaRechazada ? e.codigo : 1)
}

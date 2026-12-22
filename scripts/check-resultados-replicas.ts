#!/usr/bin/env tsx
/**
 * check:resultados-replicas — ¿cada réplica publicada tiene la cifra que contesta?
 *
 *   npm run check:resultados-replicas
 *
 * La página une réplica y resultado por sus ids. Si el resultado cambia de id o
 * deja de publicarse, la réplica no se pinta en ninguna parte, y una institución
 * a la que se le publicó una respuesta la habría perdido sin que nadie lo dijera.
 *
 *   con su resultado   la cifra sigue publicada. Si ya es de otro periodo que el
 *                      que contestó, se avisa: la página dice cuál era → sale 0
 *   sin resultado      no hay cifra bajo la que pintarla, porque falta el resultado
 *                      o su servicio → sale 1
 *   sin fichero        nadie ha replicado todavía. No es un visto bueno: lleva la
 *                      marca NO COMPROBADO que lee el parte → sale 0
 *
 * Un fichero que no valida, o un panel del que no se lee ningún resultado, salen
 * 1 con su propio motivo: no son «sin resultado».
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'
import { MINISTERIOS } from '../src/scraper/ministerios'
import {
  cotejarReplicas,
  validarReplicas,
  type ReplicaResultado,
} from '../src/scraper/resultado-replica'
import { leerJson } from './lib/snapshot-io'

const REPLICAS = resolve('public/data/resultados-replicas.json')
const PANEL = resolve('public/data/indicadores.json')
const quien = (r: ReplicaResultado) => (r.ministerio ? MINISTERIOS[r.ministerio] : r.from)
const di = (s: string) => process.stdout.write(`${s}\n`)

function main(): void {
  rechazarOpcionesDesconocidas('check-replicas', {})
  if (!existsSync(REPLICAS)) {
    di('[check-replicas] NO COMPROBADO: no hay resultados-replicas.json, nada que comprobar')
    return
  }
  const snap = validarReplicas(leerJson(REPLICAS))
  if (snap.items.length === 0) {
    di('[check-replicas] NO COMPROBADO: el fichero no trae ninguna réplica, nada que comprobar')
    return
  }
  const { vivas, huerfanas } = cotejarReplicas(snap, leerJson(PANEL))
  di(
    `[check-replicas] ${snap.items.length} réplica(s): ${vivas.length} con su resultado, ` +
      `${huerfanas.length} sin resultado`,
  )
  for (const { replica: r, periodoActual, otroPeriodo } of vivas) {
    di(
      `  · ${r.servicioId} / ${r.resultadoId} (${quien(r)})` +
        (otroPeriodo
          ? `: contestó a ${r.periodo} y la cifra publicada ya es ${periodoActual}`
          : ''),
    )
  }
  for (const r of huerfanas) {
    process.stderr.write(
      `  ✗ ${r.servicioId} / ${r.resultadoId} (${quien(r)}): ese resultado o su servicio ya no está ` +
        'en el panel y la réplica no se ve en ninguna página\n',
    )
  }
  if (huerfanas.length > 0) process.exit(1)
}

try {
  main()
} catch (e) {
  process.stderr.write(`[check-replicas] ${(e as Error).message}\n`)
  process.exit(1)
}

#!/usr/bin/env tsx
/**
 * ¿Hay veda electoral en este `promises.json`? Lo pregunta `empujar-replica.sh`
 * después de rebasar, porque `main` puede haber entrado en veda entretanto.
 *
 *   npx tsx scripts/parar-en-veda.ts <promises.json>
 *
 * Sale con 0 si no la hay, con SALIDA_VEDA si la hay y con 1 si no se puede saber.
 */
import { SALIDA_VEDA, vedaActiva } from './lib/veda'

try {
  const hasta = vedaActiva(process.argv[2])
  if (hasta) {
    console.error('[parar-en-veda] periodo electoral (LOREG): no se publica ninguna réplica')
    process.exit(SALIDA_VEDA)
  }
} catch {
  console.error('[parar-en-veda] no se ha podido leer si hay veda: no se publica nada')
  process.exit(1)
}

#!/usr/bin/env tsx
/**
 * ¿Está ya publicado este voto en este `pleno-votes.json`? Lo pregunta
 * `empujar-replica.sh voto` cuando `main` se ha movido: otro puede haberlo
 * publicado entretanto.
 *
 *   PLENO_ID=… ITEM=… npx tsx scripts/voto-ya-publicado.ts <pleno-votes.json>
 *
 * Sale con 0 si no lo está, con SALIDA_YA_PUBLICADA si lo está y con 1 si no se
 * puede saber.
 */
import { readFileSync } from 'node:fs'

import { SALIDA_YA_PUBLICADA, yaPublicada } from './lib/voto-formulario'

try {
  const { PLENO_ID, ITEM } = process.env
  if (!PLENO_ID || !ITEM) throw new Error('faltan PLENO_ID o ITEM')
  const { items } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  if (yaPublicada(items, PLENO_ID, ITEM)) {
    console.error(`[voto-ya-publicado] ${PLENO_ID}, punto ${ITEM}: ya está publicada`)
    process.exit(SALIDA_YA_PUBLICADA)
  }
} catch {
  console.error('[voto-ya-publicado] no se ha podido leer qué hay publicado: no se publica nada')
  process.exit(1)
}

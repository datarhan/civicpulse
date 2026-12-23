/**
 * Un directorio temporal con lo que leen las órdenes de votaciones, y cómo correrlas
 * en él: nunca contra el public/data/ del repositorio.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { PlenoVotesSnapshot } from '../../src/scraper/pleno-votes'
import { TSX_DIRECTO } from '../setup/tsx-directo'
import { FICHEROS_DE_CORPORACION } from './pleno-votes-snapshot'

export const SESION = 'fixa'
export const FECHA = '2026-03-12'
export const ACTA_DE_SESION =
  'https://regmeet.com/files/uploads/aytoribarroja/12-03-2026.Pleno2026-03-13/documentos/2026-07-30_13-45-56_0.pdf'
export const PAGINA_DE_SESION =
  'https://regmeet.com/aytoribarroja/participaciones/abc?idioma=castellano'
export const VIDEO_DE_SESION = 'https://www.youtube.com/watch?v=C5ZVIzmEK4U'

/** Los ficheros que dicen qué documentos son de `SESION`. */
export const FICHEROS_DE_SESION = {
  'plenos.json': { items: [{ id: SESION, date: FECHA, link: PAGINA_DE_SESION }] },
  'pleno-actas.json': { items: [{ plenoId: SESION, url: ACTA_DE_SESION }] },
  'pleno-videos.json': { items: [] },
  'pleno-videos-regmeet.json': { items: [{ plenoId: SESION, ytId: 'C5ZVIzmEK4U' }] },
}

export function mesaDeVotaciones() {
  const d = mkdtempSync(join(tmpdir(), 'votaciones-'))
  mkdirSync(join(d, 'public/data/pleno-transcripts'), { recursive: true })
  const dato = (f: string, v: unknown) =>
    writeFileSync(join(d, 'public/data', f), JSON.stringify(v, null, 2) + '\n')
  for (const [f, v] of Object.entries({ ...FICHEROS_DE_CORPORACION, ...FICHEROS_DE_SESION }))
    dato(f, v)
  const texto = () => readFileSync(join(d, 'public/data/pleno-votes.json'), 'utf8')
  const orden = (script: string, ...argv: string[]) => {
    const antes = texto()
    const r = spawnSync(process.execPath, [...TSX_DIRECTO, resolve('scripts', script), ...argv], {
      cwd: d,
      encoding: 'utf8',
      timeout: 60_000,
    })
    const despues = texto()
    return { ...r, intacto: antes === despues, snap: JSON.parse(despues) as PlenoVotesSnapshot }
  }
  return {
    d,
    dato,
    orden,
    /** `npm run pleno-vote -- --file` con ese voto. */
    publica: (v: unknown, ...firma: string[]) => {
      writeFileSync(join(d, 'voto.json'), JSON.stringify(v))
      return orden('apply-pleno-vote.ts', '--file', 'voto.json', ...firma)
    },
    cierra: () => rmSync(d, { recursive: true, force: true }),
  }
}

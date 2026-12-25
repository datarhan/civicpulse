#!/usr/bin/env tsx
/**
 * Coteja cada desglose por grupos publicado en `pleno-votes.json` contra la
 * votación de FONDO del acta de su sesión (`src/scraper/cotejo-votos-acta.ts`).
 *
 * Sólo informa: no escribe ningún fichero. Una contradicción la arregla una
 * persona con `npm run corregir-voto`, que deja constancia firmada; nada
 * automático reescribe un desglose publicado (CLAUDE.md, regla 4).
 *
 * Mira también si el reparto publicado da el resultado publicado: depende de la
 * corporación, que cambia en otro fichero, y las órdenes sólo juzgan lo que escriben.
 *
 * Sale 1 cuando `resumenCotejo` falla: hay una contradicción o una desmentida, había actas y no
 * se pudo cotejar nada, o «no-encontrada» pasa del 20 % de lo evaluado. Un
 * cotejo que no evaluó nada no puede salir en verde (regla 2).
 *
 * Imprime además la COMPLETITUD de cada acta (`completitudActa`): los puntos sin
 * votación de fondo leída ni motivo para no tenerla, y los indicios de votación que
 * ninguna cláusula leída cubre. Señala dónde puede haber callado el parser; no
 * prueba que un acta esté completa. Sólo informa y no cambia el código de salida:
 * son puntos para que los lea una persona, y hoy los hay en muchas actas.
 *
 * Lee el texto de `.cache/pleno-actas/<plenoId>.txt`, que deja `scrape:pleno-actas`.
 *
 * Uso: npm run check:votos-acta
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  completitudActa,
  DESENLACES_COMPLETITUD,
  parseVotacionesActa,
  type VotacionActa,
} from '../src/scraper/acta-votos'
import { cotejarVoto, resumenCotejo, type Cotejo } from '../src/scraper/cotejo-votos-acta'
import { cuentasDe, desmentidas, validateSnapshot } from '../src/scraper/pleno-votes'
import { corporacionPublicada } from './lib/corporacion'

const VOTOS = resolve('public/data/pleno-votes.json')
const ACTAS = resolve('public/data/pleno-actas.json')
const CACHE = resolve('.cache/pleno-actas')

function main(): number {
  const votos = validateSnapshot(JSON.parse(readFileSync(VOTOS, 'utf8')))
  if (!existsSync(ACTAS)) {
    console.error(`[votos-acta] falta ${ACTAS} — corre scrape:pleno-actas`)
    return 1
  }
  const indice = JSON.parse(readFileSync(ACTAS, 'utf8')) as { items?: Array<{ plenoId: string }> }
  const conActa = new Set((indice.items ?? []).map((a) => a.plenoId))

  const leidas = new Map<string, VotacionActa[] | 'sin-texto'>()
  const votacionesDe = (plenoId: string) => {
    if (!leidas.has(plenoId)) {
      const txt = join(CACHE, `${plenoId}.txt`)
      leidas.set(
        plenoId,
        existsSync(txt) ? parseVotacionesActa(readFileSync(txt, 'utf8')) : 'sin-texto',
      )
    }
    return leidas.get(plenoId)!
  }

  const cotejos: Cotejo[] = []
  let sinDesglose = 0
  for (const v of votos.items) {
    if (v.votes.length === 0) {
      sinDesglose += 1
      continue
    }
    if (!conActa.has(v.plenoId)) {
      cotejos.push(cotejarVoto(v, null))
      continue
    }
    const actas = votacionesDe(v.plenoId)
    cotejos.push(
      actas === 'sin-texto'
        ? {
            voteId: v.id,
            resultado: 'no-encontrada',
            detalle: 'texto no descargado — corre scrape:pleno-actas',
          }
        : cotejarVoto(v, actas),
    )
  }

  const escanosEn = corporacionPublicada()
  const mal = new Map(desmentidas(votos, escanosEn).map(({ id, ...d }) => [id, d]))
  for (const c of cotejos) {
    const d = mal.get(c.voteId)
    if (!d) continue
    c.detalle = `«aprobado» con ${cuentasDe(d)} · frente al acta: ${c.resultado}, ${c.detalle}`
    c.resultado = 'desmentida'
  }
  const conReparto = votos.items.filter((v) => v.votes.length > 0)
  const juzgados = conReparto.filter((v) => escanosEn(v.plenoDate)?.length).length

  for (const c of cotejos) {
    if (c.resultado !== 'coincide')
      console.log(`${c.resultado.padEnd(13)} ${c.voteId}  ${c.detalle}`)
  }
  const r = resumenCotejo(cotejos)
  const cuenta = Object.entries(r.porResultado)
    .map(([k, n]) => `${k} ${n}`)
    .join(' · ')
  console.log(
    `[votos-acta] ${cotejos.length} desgloses publicados · evaluados ${r.evaluados} · ${cuenta}` +
      ` · sin desglose (no se cotejan) ${sinDesglose}`,
  )
  console.log(
    `[votos-acta] resultado frente a su reparto: ${juzgados} juzgados de ${conReparto.length}` +
      ` (los demás, sin corporación conocida en su fecha)`,
  )
  informarCompletitud([...conActa])
  if (conReparto.length > 0 && juzgados === 0) {
    console.error('[votos-acta] FALLA: no se sabe la corporación de ninguna sesión')
    return 1
  }
  if (r.falla) {
    console.error(`[votos-acta] FALLA: ${r.motivo}`)
    return 1
  }
  console.log('[votos-acta] ok')
  return 0
}

/** Actas con texto, sin texto y —de las que lo tienen— sin ningún punto numerado, cada cuenta aparte (regla 2). */
function informarCompletitud(plenoIds: string[]): void {
  const porDesenlace = Object.fromEntries(DESENLACES_COMPLETITUD.map((d) => [d, 0]))
  let conTexto = 0
  let sinTexto = 0
  let sinEncabezados = 0
  let aRevisar = 0
  let conIndicio = 0
  let conIncompleto = 0
  for (const plenoId of plenoIds.sort()) {
    const txt = join(CACHE, `${plenoId}.txt`)
    if (!existsSync(txt)) {
      sinTexto += 1
      continue
    }
    const c = completitudActa(readFileSync(txt, 'utf8'))
    conTexto += 1
    if (c.sinEncabezados) {
      sinEncabezados += 1
      console.log(`completitud   ${plenoId}  sin ningún punto numerado: léase entera`)
    }
    if (c.aRevisar) aRevisar += 1
    for (const p of c.puntos) {
      porDesenlace[p.desenlace] += 1
      if (p.indicios > 0) conIndicio += 1
      if (p.repartosIncompletos > 0) conIncompleto += 1
      if (p.desenlace === 'sin-leer' || p.indicios > 0 || p.repartosIncompletos > 0) {
        console.log(
          `completitud   ${plenoId}-${p.itemNumber}  ${p.desenlace}` +
            ` · indicios ${p.indicios} · repartos incompletos ${p.repartosIncompletos} · ${p.titulo.slice(0, 90)}`,
        )
      }
    }
  }
  const cuenta = DESENLACES_COMPLETITUD.map((d) => `${d} ${porDesenlace[d]}`).join(' · ')
  const evaluadas = conTexto - sinEncabezados
  console.log(
    `[votos-acta] completitud: ${plenoIds.length} actas · con texto ${conTexto} · sin texto ${sinTexto}` +
      ` · con texto y sin puntos numerados ${sinEncabezados} · evaluadas ${evaluadas}` +
      ` · a revisar ${aRevisar} · puntos: ${cuenta} · puntos con indicios ${conIndicio}` +
      ` · con reparto incompleto ${conIncompleto}`,
  )
  if (evaluadas === 0) {
    console.log('[votos-acta] completitud: NO COMPROBADO — no se evaluó ningún acta')
  }
}

process.exit(main())

/**
 * Run the deterministic verifier over every claim in
 * public/data/pleno-claims-suggestions.json and write a parallel file
 * public/data/pleno-claims-verified.json carrying verdicts + evidence
 * citations alongside each claim.
 *
 *   npm run verify:pleno-claims
 *
 * Pure local pass — no LLM, no network. Rebuild from scratch every run so
 * a dataset refresh (e.g. new tenders) re-evaluates every claim.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type { PlenoClaim } from '../src/scraper/pleno-claim'
import {
  verifyClaim,
  type ClaimVerification,
  type ClaimVerdict,
} from '../src/scraper/claim-verifier'
import { resumirSinDatos } from '../src/scraper/claim-verdicts'
import { BASE, VERIFIED, rebuildVerified } from './verified-rebuild'
import { rechazarOpcionesDesconocidas } from '../src/scraper/opciones-cli'

const CLAIMS = resolve('public/data/pleno-claims-suggestions.json')
const DATA = resolve('public/data')

function loadIfExists(name: string): unknown {
  const p = resolve(DATA, name)
  if (!existsSync(p)) return null
  return JSON.parse(readFileSync(p, 'utf8'))
}

async function main() {
  // Antes de leer nada: una opción que este CLI no conoce no se ignora
  // (src/scraper/opciones-cli.ts).
  rechazarOpcionesDesconocidas('verify', { banderas: ['--base-only'] })
  if (!existsSync(CLAIMS)) {
    process.stderr.write(
      '[verify] ' + CLAIMS + ' not found — run `npm run extract:pleno-claims -- <plenoId>` first\n',
    )
    process.exit(1)
  }

  const claims = JSON.parse(readFileSync(CLAIMS, 'utf8')) as { items: PlenoClaim[] }
  const [tenders, tendersTed, bdns, budget, promises] = await Promise.all([
    loadIfExists('tenders.json'),
    loadIfExists('tenders-ted.json'),
    loadIfExists('bdns.json'),
    loadIfExists('budget.json'),
    loadIfExists('promises.json'),
  ])

  // tendersTed: EU TED notices merged into the amount cross-ref (audit R3 — the
  // production runner used to omit them, so EU-threshold/DANA/NextGen contracts
  // read as sin-datos). priorClaims feeds the promesa-repetida audit trail.
  const verifications: ClaimVerification[] = claims.items.map((c) =>
    verifyClaim({
      claim: c,
      tenders,
      tendersTed,
      bdns,
      budget,
      promises,
      priorClaims: claims.items,
    }),
  )

  const byVerdict: Record<ClaimVerdict, number> = {
    verificado: 0,
    parcial: 0,
    contradicho: 0,
    'sin-datos': 0,
    'promesa-repetida': 0,
  }
  for (const v of verifications) byVerdict[v.verdict] = (byVerdict[v.verdict] ?? 0) + 1

  // Zip claims + verifications so the UI can render them together in one
  // pass. Keep claims list ordering for stability.
  const items = claims.items.map((c, i) => ({
    claim: c,
    verification: verifications[i],
  }))

  const out = {
    generatedAt: new Date().toISOString(),
    source: {
      description:
        'Fact-check verdicts for every pleno-claims-suggestions.json entry. Cross-references against tenders / BDNS / budget / promises. Pure deterministic — no LLM judgement.',
      contract:
        'Machine-written verdicts; a curator reviews before surfacing contradicho or promesa-repetida editorially.',
    },
    stats: {
      total: verifications.length,
      byVerdict,
      // `sin-datos` contesta dos preguntas con un número. Se desglosa —no se
      // guarda— desde `checkedAgainst`: ver `resumirSinDatos`.
      sinDatosPorque: resumirSinDatos(verifications),
    },
    items,
  }
  // Write the deterministic BASE. The published verified.json is base ⊕ overlay
  // (second-pass + curator decisions), rebuilt below — so re-running this never
  // clobbers those decisions (audit R4/B5).
  writeFileSync(BASE, JSON.stringify(out, null, 2) + '\n')
  process.stdout.write(
    `[verify] ${verifications.length} claims · ` +
      Object.entries(byVerdict)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => `${k}:${n}`)
        .join(' · ') +
      ` → base\n`,
  )
  // `--base-only`: escribir el base y PARAR.
  //
  // Existe para CI, y sólo para CI. El base está gitignorado —8,6 MB
  // reproducibles— así que un runner recién clonado no lo tiene, y desde el
  // 2026-08-11 tres ficheros de prueba y `compute:finding-quote-provenance` lo
  // exigen: la nocturna llevaba tres noches roja y el despliegue bloqueado por
  // eso. CI necesita que el fichero EXISTA; no necesita republicar nada.
  //
  // Sin la bandera, esto reescribe además verified.json, los trozos que lee la
  // SPA y factcheck.json, que sí están committeados. Que la nocturna empiece a
  // republicar verdictos cada madrugada es una decisión editorial —bajan, y una
  // declaración nueva estrena el suyo— y no algo que deba colarse de rebote al
  // arreglar un runner. Se decide aparte o no se decide.
  if (process.argv.includes('--base-only')) {
    process.stdout.write('[verify]   --base-only: no se tocan verified.json ni los trozos\n')
    return
  }

  // Merge base ⊕ overlay → verified.json + chunks (the SPA reads the chunks).
  //
  // Un aborto aquí es un fallo de la pasada, no un aviso. Las guardas de la
  // recomposición fallan CERRADO —una acusación publicada que subiría, un
  // overlay que el validador rechaza, la atribución que se perdería, el techo de
  // retirada de los trozos— y quien llama lee el código de salida:
  // `retract-attribution`, `extract-and-verify`, la tubería de /hallazgos. Hasta
  // el 04-10-2026 esto imprimía «rebuild FAILED» y salía 0, así que todos leían
  // «recompuesto» donde no se había recompuesto nada (DATA_INTEGRITY, regla 2).
  //
  // Y se dice qué quedó hecho, porque no siempre es lo mismo: las guardas
  // abortan antes de escribir, pero los trozos se escriben DESPUÉS del monolito
  // y pueden abortar con él ya reescrito. Se mira el fichero, no se supone.
  const publicadoAntes = existsSync(VERIFIED) ? readFileSync(VERIFIED, 'utf8') : null
  try {
    const r = await rebuildVerified()
    process.stdout.write(
      `[verify]   merged base ⊕ overlay (${r.overlayApplied} overlay entries) → verified.json + chunks · ` +
        `${r.subidasRetenidas} subida(s) sin firma retenida(s)\n`,
    )
  } catch (err) {
    const monolitoReescrito =
      (existsSync(VERIFIED) ? readFileSync(VERIFIED, 'utf8') : null) !== publicadoAntes
    process.stderr.write(
      `[verify]   recomposición ABORTADA: ${err instanceof Error ? err.message : String(err)}\n` +
        (monolitoReescrito
          ? '[verify]   hecho: la base determinista y pleno-claims-verified.json · sin hacer: los ' +
            'trozos — lo que sirve el sitio ya no sigue al monolito\n'
          : '[verify]   hecho: la base determinista · sin tocar: pleno-claims-verified.json y ' +
            'los trozos — lo publicado sigue como estaba\n'),
    )
    // `exitCode` y no `exit()`: en macOS stderr por tubería es asíncrono, y
    // salir en seco puede cortar justo las dos líneas que dicen por qué.
    process.exitCode = 1
  }
}

main().catch((err) => {
  process.stderr.write(`[verify] FATAL: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})

#!/usr/bin/env bash
# Run every autonomous scraper independently.
#
# Why this exists (do not collapse back to a single `&&` chain):
# the previous one-liner short-circuited at the first failure and the
# trailing `|| true` masked it from CI. Result: scrape:officials hit
# ECONNRESET on the brittle http://www.ribarroja.es host, and every
# scraper after it (including scrape:press) silently stopped running
# for 8+ nights without CI going red.
#
# Each scraper here runs in isolation; a single failure no longer
# poisons the rest. The script exits non-zero if ANY scraper failed,
# so CI surfaces the breakage even when most adapters succeed.
set -uo pipefail

# DELIBERATELY ABSENT: scrape:coste-efectivo.
#
# Its source is the ~45 MB CESEL national workbook, and the ministry publishes
# one entrega a year. A nightly re-download would be 45 MB a night against a
# public administration for data that cannot have changed — the opposite of the
# "keep scrapers polite" rule. It caches locally, but a CI runner starts cold
# every time. Run it by hand when a new entrega lands: npm run scrape:coste-efectivo

# SÓLO EN LOCAL: no se intentan aquí, y el parte lo dice cada noche. Su refresco
# es `scrape-ci-blocked.sh` (lo fija tests/nightly-budget.test.js) y quien vigila
# que no se quede sin él es check:cadence.
#
#   scrape:agua-pares — una pasada son unas 260 peticiones a SINAC y cuesta unos
#   27 min: no es que el runner esté bloqueado. Pasada entera desde el portátil el
#   01-11-2026: 26,9 min, 261 peticiones, 57 de 59 municipios. Con los mismos 18
#   municipios, 494 s desde el portátil y 540 s desde el runner el 31-10, y Jávea
#   agotando sus 30 s en los dos sitios. La ficha de una red tarda 7,5 s de mediana
#   y llega a 30, así que esto nunca cupo en un paso de 30 min donde arrancaba entre
#   los minutos 10 y 18: sólo parecía caber porque es semanal y seis noches de cada
#   siete sale al instante. Y no se cura sola: si no acaba no escribe, y si no
#   escribe la noche siguiente vuelve a tocar. Del 29 al 31-10 tumbó tres
#   nocturnas. Dejarla con tope sería peor que quitarla: unas 60 peticiones cada
#   noche a un ministerio para cortar siempre una pasada que sólo escribe al
#   terminar.
SOLO_LOCAL=(scrape:agua-pares)

# El reloj de los adaptadores, en dos capas, porque ninguna basta sola.
#
# Sin tope, un adaptador lento lo pagan todos los de detrás: el hacha del paso
# cae dentro de él y se lleva las derivaciones, las guardas y el `npm test` de la
# noche, y un fallo «blando» tumba lo mismo que uno duro. El tope por adaptador
# corta sólo a ése. Pero tres atascados la misma noche ya no caben en el paso, y el
# hacha volvería a caer sobre la cola. El presupuesto común deja de arrancar
# adaptadores a tiempo, y lo que no llegó a correr se dice NO intentado, que no es
# lo mismo que fallido ni que hecho.
#
# Medido en 45 noches hasta el 31-10-2026: el peor adaptador que TERMINÓ tardó
# 436 s (pleno-agendas, 21-09), la noche más larga de las 40 que acabaron 19,9 min
# y la cola 1,7. Ninguna de las dos capas habría cortado nada sano: son respaldo.
# La cuenta contra el `timeout-minutes` del paso la fija tests/nightly-budget.test.js.
TOPE_ADAPTADOR_S=${SCRAPE_TOPE_ADAPTADOR_S:-480}
PRESUPUESTO_ADAPTADORES_S=${SCRAPE_PRESUPUESTO_ADAPTADORES_S:-1500}

SCRAPERS=(
  scrape:officials
  scrape:transparency
  scrape:ispa
  scrape:budget
  scrape:budget-execution
  scrape:tenders
  scrape:tenders-ted
  scrape:boe
  scrape:bop
  scrape:padron
  scrape:participa
  scrape:press
  scrape:events
  scrape:geo
  scrape:civic-poi
  scrape:streets
  scrape:metro-network
  scrape:fgv-gtfs
  scrape:bdns
  scrape:paro
  scrape:plenos
  scrape:pleno-agendas
  scrape:empleo
  scrape:procesos-selectivos
  scrape:asociaciones
  scrape:obras
  scrape:wikidata
  scrape:ctbg
  scrape:sindicatura
  scrape:sindic-expedientes
  scrape:rendicion-cuentas
  scrape:consell-cv
  scrape:agua
  scrape:promise-suggestions
  extract:all-pleno-votes
  scrape:elections
)

# Best-effort adapters: known-flaky or near-static upstreams whose failure
# must NOT red the nightly — and therefore must not block the commit of the
# adapters that DID refresh. They still run, still log, and still surface in
# the summary as a soft warning; they just don't count toward the exit code.
#   - scrape:metro-network — OSM Overpass routinely 429s; metro geometry is
#     near-static, so yesterday's snapshot is fine for another day.
#   - scrape:geo — same OSM Overpass upstream (boundary + neighborhoods +
#     railways), also near-static. Shares metro's mirror-retry now, but a
#     simultaneous outage of all Overpass mirrors still must not freeze the
#     whole site.
#   - scrape:participa — participa.ribarroja.es was decommissioned (the host
#     now serves the main portal's 404 behind a wrong-host TLS cert). Upstream
#     problem, not ours; we keep hitting it so it self-heals if the council
#     ever restores the Votiveu WordPress API.
#   - scrape:empleo — external portalemp SaaS behind an OWASP-CSRFProtector
#     handshake + ~73 sequential detail fetches. Brittle by construction (token
#     rotation, session cookies), and an employment-portal outage must never
#     block the whole site's deploy; the prior snapshot stays live meanwhile.
#   - scrape:budget-execution — single-source SICALWIN PDFs on ribarroja.es;
#     a PDF-layout change (or the WAF) breaking the parser must not red the
#     whole run, and the prior quarter's snapshot stays valid meanwhile.
#   - scrape:procesos-selectivos — single-source server-rendered HTML list on
#     ribarroja.es; a markup change breaking the parser must not red the whole
#     run, and the prior snapshot of hiring processes stays valid meanwhile.
#   - scrape:asociaciones — single-source dated register PDF on ribarroja.es;
#     a PDF-layout change breaking the parser must not red the whole run, and
#     the prior register snapshot stays valid meanwhile.
#   - scrape:obras — two ficha listings (PDF) on ribarroja.es (transparency
#     FEDER 2019-20 + urbanismo Plan RENOVE 2023-24); depends on the
#     geo/streets/civic-poi gazetteer for pin placement. A ficha layout change,
#     a missing gazetteer, or either listing 404ing must not red the whole run;
#     the prior obras snapshot stays valid meanwhile.
#   - scrape:pleno-agendas — regmeet.com (the council's session platform)
#     blackholes GitHub-runner IPs: every convocatoria fetch dies with a
#     bare `fetch failed` from CI while the same URLs answer fine from a
#     laptop. That red every single night from 2026-07-21 onward, and since
#     the deploy hook only fires on a green run it quietly disabled the
#     nightly deploy path. The adapter's own circuit breaker already refuses
#     to publish a truncated agenda set, so a soft failure costs nothing but
#     freshness — the prior agendas snapshot stays valid meanwhile.
#   - scrape:plenos — la misma plataforma. Era su último adaptador crítico, y
#     el certificado de regmeet.com caducó el 31-10-2026: una caducidad ajena, que
#     no se arregla desde aquí y que no se relaja, habría dejado la nocturna sin
#     despliegue noche tras noche. El adaptador funde sobre lo publicado, así que
#     una caída no encoge la lista, y con un año sin leer no mueve su
#     `generatedAt`: un fallo blando sólo cuesta frescura, y pasados 3 días lo dice
#     check:cadence.
#   - scrape:sindic-expedientes — elsindic.com desde un runner de GitHub está
#     SIN MEDIR, y el precio de equivocarse es asimétrico: si no llega, la
#     nocturna se pone roja y con ella se cae el despliegue, que es lo que costó
#     ocho noches en agosto. Entra en blando y con su refresco garantizado en
#     scrape-ci-blocked.sh; el día que se vea que CI sí llega, se saca de aquí.
#     El adaptador ya se niega a publicar un recorte o un cero, así que un
#     fallo blando sólo cuesta frescura — y esa la vigila check:cadence.
#   - scrape:rendicion-cuentas — la Plataforma de Rendición de Cuentas, un
#     formulario POST sin sesión. Que un runner llegue a rendiciondecuentas.es
#     está SIN MEDIR: mismo caso que sindic-expedientes, en blando y con su
#     refresco garantizado en scrape-ci-blocked.sh. Se niega a escribir ante
#     cualquier fallo, así que uno blando sólo cuesta frescura.
#   - scrape:agua — SINAC (Ministerio de Sanidad), a session-based form. Whether
#     a GitHub runner reaches sinac.sanidad.gob.es is UNMEASURED; it goes in
#     soft for the same asymmetric reason as sindic-expedientes, with its
#     guaranteed refresh in scrape-ci-blocked.sh. The adapter refuses to write
#     on any failure, so a soft failure only costs freshness — and the archive
#     it keeps is why that matters: SINAC shows only the latest bulletins, so a
#     long gap loses the ones that rotate off the page. check:cadence watches it.
#   - scrape:fgv-gtfs — el horario del metro, de la web de FGV. Que un runner llegue
#     a metrovalencia.es está SIN MEDIR: mismo caso que sindic-expedientes, en
#     blando y con su refresco garantizado en scrape-ci-blocked.sh. El adaptador
#     no escribe si ningún feed sirve, y lo publicado vale hasta la fecha que él
#     mismo dice; check:cadence avisa catorce días antes de esa fecha.
#   - scrape:consell-cv — two near-static yearly GVA tables. The adapter now
#     refuses to write a partial snapshot when a year is unreachable (that
#     would delete the missing year's resoluciones), so an upstream blip
#     should hold yesterday's file rather than red the run.
BEST_EFFORT=(
  # SEPE blackholes GitHub runner IPs the same way ribarroja.es and regmeet do.
  # It was the last critical failure keeping the nightly red — and it works
  # first time from a residential IP, so it belongs with the other six in
  # scripts/scrape-ci-blocked.sh, not in the gate.
  scrape:paro
  # LLM step, and CI has no backend by design: no API keys, and ollama is out of
  # every fallback chain. It cannot pass on a runner, so gating the nightly on it
  # meant the run could only ever be red. It surfaced the moment scrape:paro was
  # demoted — one critical failure had been hiding the next.
  # The real vote extraction runs curator-side in hallazgos-pipeline.sh.
  extract:all-pleno-votes
  scrape:pleno-agendas
  scrape:plenos
  scrape:consell-cv
  scrape:elections
  scrape:metro-network
  scrape:empleo
  scrape:budget-execution
  scrape:procesos-selectivos
  scrape:asociaciones
  scrape:obras
  scrape:geo
  scrape:civic-poi
  scrape:streets
  scrape:participa
  scrape:bop
  scrape:transparency
  scrape:ispa
  scrape:sindicatura
  scrape:sindic-expedientes
  scrape:rendicion-cuentas
  scrape:agua
  scrape:fgv-gtfs
)

is_best_effort() {
  local needle="$1" x
  for x in "${BEST_EFFORT[@]}"; do
    [ "$x" = "$needle" ] && return 0
  done
  return 1
}

failures=()
soft_failures=()
# Steps deliberately not attempted here (e.g. LLM work with no backend). Kept
# apart from failures: "never attempted" and "tried and failed" are different
# facts, and folding them together is how a run reports work it never did.
skipped=()
# `x` y no `s`: `app-graph.ts` deriva «qué programa este guion» del bucle cuya
# variable acaba en `npm run`, y éste no programa nada.
for x in "${SOLO_LOCAL[@]}"; do
  skipped+=("$x — sólo en scrape-ci-blocked.sh; su frescura la vigila check:cadence")
done
# La regla 2 de docs/DATA_INTEGRITY.md: el parte del final tiene que cuadrar.
intentados=0
hechos=0
fallidos=0
agotados=0

# Steps that need an LLM. CI has no backend by design — no API keys, and ollama
# is out of every fallback chain — so these cannot do their work there. Running
# them anyway is not merely wasteful: they still WRITE their output file, so a
# runner that extracted nothing overwrites a snapshot a curator had regenerated
# locally. `pleno-votes-suggestions.json` collided that way twice in two days,
# once landing literal conflict markers in main. Skip rather than clobber.
LLM_STEPS=(extract:all-pleno-votes)
needs_llm() {
  local x
  for x in "${LLM_STEPS[@]}"; do [ "$x" = "$1" ] && return 0; done
  return 1
}
has_llm_backend() {
  [ -n "${OPENAI_API_KEY:-}" ] || [ -n "${ANTHROPIC_API_KEY:-}" ] || \
  [ -n "${GEMINI_API_KEY:-}" ] || command -v claude >/dev/null 2>&1 || \
  command -v agy >/dev/null 2>&1
}

for s in "${SCRAPERS[@]}"; do
  echo ""
  echo "================================================================"
  echo "[scrape-all] running: $s"
  echo "================================================================"
  if needs_llm "$s" && ! has_llm_backend; then
    echo "[scrape-all] SKIPPED: $s — needs an LLM backend and none is available here."
    echo "[scrape-all]   It runs curator-side (hallazgos-pipeline.sh). Skipping so this"
    echo "[scrape-all]   run does not overwrite the snapshot with an empty result."
    skipped+=("$s — necesita un backend LLM y aquí no hay")
    continue
  fi
  restante=$((PRESUPUESTO_ADAPTADORES_S - SECONDS))
  if [ "$restante" -le 0 ]; then
    echo "[scrape-all] NO INTENTADO: $s — presupuesto de ${PRESUPUESTO_ADAPTADORES_S} s agotado"
    skipped+=("$s — presupuesto de adaptadores agotado")
    # Un crítico que no corrió tampoco ha ido bien.
    is_best_effort "$s" || failures+=("$s (no intentado)")
    continue
  fi
  tope=$TOPE_ADAPTADOR_S
  [ "$restante" -lt "$tope" ] && tope=$restante
  intentados=$((intentados + 1))
  if node "$(dirname "$0")/con-tope.mjs" "$tope" npm run "$s"; then
    hechos=$((hechos + 1))
    echo "[scrape-all] ok: $s"
  else
    code=$?
    nombre="$s"
    if [ "$code" -eq 124 ]; then
      agotados=$((agotados + 1))
      nombre="$s, que AGOTÓ SU TOPE de ${tope} s"
      echo "[scrape-all] AGOTÓ SU TOPE de ${tope} s: $s — cortado; lo de detrás sigue"
    else
      fallidos=$((fallidos + 1))
    fi
    if is_best_effort "$s"; then
      echo "[scrape-all] SOFT-FAILED ($code): $s — best-effort, not counted"
      soft_failures+=("$nombre")
    else
      echo "[scrape-all] FAILED ($code): $s"
      failures+=("$nombre")
    fi
  fi
done

# ── Derivations, driven by the dependency graph ─────────────────────────
# These three used to run unconditionally, one hard-coded block each. That was
# safe but blind: it could not tell that press-trust.json had gone stale because
# press.json was rescraped this morning, and it recomputed the other two whether
# or not anything they read had moved.
#
# `npm run refresh` walks src/scraper/data-graph.ts, rebuilds the derived nodes
# whose inputs actually changed, and stamps each output with the hashes it was
# built from. It also NAMES the work this environment cannot do — the LLM tier
# lives on the laptop crons — so a green CI run cannot look complete when it is
# not. See docs/OPERATIONS.md.
# El corpus del verificador, si este entorno no lo tiene.
#
# `pleno-claims-verified-base.json` está gitignorado —8,6 MB reproducibles— y su
# comentario en .gitignore promete desde siempre «reproducible via `npm run
# verify:pleno-claims`». Nadie cumplía esa promesa: verify sólo aparecía en
# hallazgos-pipeline.sh, el cron del portátil. Así que un runner recién clonado
# no lo tenía nunca, y desde el 2026-08-11 —cuando tres pruebas y
# `compute:finding-quote-provenance` empezaron a exigirlo— la nocturna salía
# roja TODAS las noches y la Health gate bloqueaba el despliegue. Tres noches
# publicando datos frescos que no llegaban a la web.
#
# Determinista, sin LLM y sin red; su entrada (pleno-claims-suggestions.json)
# está committeada. Medido: 73s, que cabe de sobra en los 22 min del paso.
#
# `--base-only` a propósito: CI necesita que el fichero EXISTA, no republicar
# verified.json ni los trozos que lee la SPA. Que la nocturna reescriba verdictos
# cada madrugada es una decisión editorial aparte, no un efecto secundario de
# arreglar un runner.
#
# En la nocturna esto es un NO-OP: el workflow lo hace antes, en su propio paso,
# porque aquí dentro compite por los 22 min del scrape y el 2026-08-13 murió por
# eso —los adaptadores se comieron el reloj y la regeneración cayó a los 44
# segundos de empezar—. La guarda se queda para cualquier otro que ejecute
# `npm run scrape:all` en una máquina sin el corpus.
if [ ! -f public/data/pleno-claims-verified-base.json ]; then
  echo ""
  echo "================================================================"
  echo "[scrape-all] running: verify:pleno-claims --base-only (corpus ausente)"
  echo "================================================================"
  if ! npm run verify:pleno-claims -- --base-only; then
    echo "[scrape-all] FAILED: verify:pleno-claims — sin corpus, la procedencia de citas no se puede recomputar"
    failures+=("verify:pleno-claims")
  fi
fi

echo ""
echo "================================================================"
echo "[scrape-all] running: refresh (dependency-driven derivations)"
echo "================================================================"
if ! npm run refresh; then
  echo "[scrape-all] FAILED: refresh"
  failures+=("refresh")
fi

# The graph declares what the deterministic tier cannot reach. Printed even on
# success, because "nothing to report" and "an LLM stage is overdue and this
# runner has no model" must not look the same in the nightly log.
#
# And a bare heading with nothing under it reads as "nothing owed", which is the
# very failure this block exists to prevent. So say which of the two it is:
# today the graph declares no `llm` nodes at all, so an empty list means the
# tier is UNMODELLED, not idle.
echo ""
LLM_BACKLOG=$(npm run --silent refresh -- --list llm 2>/dev/null || true)
if [ -n "$LLM_BACKLOG" ]; then
  echo "[scrape-all] LLM-tier backlog the laptop crons still owe:"
  echo "$LLM_BACKLOG" | sed 's/^/  · /'
elif npx tsx -e 'import{DATA_GRAPH}from"./src/scraper/data-graph.ts";process.exit(DATA_GRAPH.some(n=>n.tier==="llm")?0:1)' 2>/dev/null; then
  echo "[scrape-all] LLM tier: every declared node is fresh."
else
  echo "[scrape-all] LLM tier: NOT MODELLED in data-graph.ts yet — this says nothing"
  echo "[scrape-all]   about whether transcription, speaker maps or extraction are overdue."
  echo "[scrape-all]   Those still run from the laptop crons on their own backlogs."
fi

echo ""
echo "================================================================"
echo "[scrape-all] queja-contract-relations: now owned by the graph"
echo "================================================================"
# It reads tender-geo.json, tenders.json, quejas.json and promises.json and
# fetches nothing, so it is a `derived` node like any other and `refresh`
# above already rebuilt it — in topological order, AFTER tender-geo, which it
# depends on and which the explicit call here used to merely assume.
echo "[scrape-all] (see the refresh report above)"

echo ""
echo "================================================================"
echo "[scrape-all] running: check:relations (report-only)"
echo "================================================================"
# Cross-snapshot referential-integrity audit (findings→claims, manifest→
# chunks, relations→quejas/tenders, …). --soft: report, never fail the
# nightly — a partial scrape night must not red the commit-then-gate
# design. Strict mode (exit 1 on error-level breakage) is the default
# for manual runs: `npm run check:relations`.
if ! npm run check:relations -- --soft; then
  echo "[scrape-all] SOFT-FAILED: check:relations — best-effort, not counted"
  soft_failures+=("check:relations")
fi

# The most basic invariant, and nothing was checking it: is every published
# snapshot actually a JSON document? `pleno-votes-suggestions.json` sat in main
# for a day with literal `<<<<<<< Updated upstream` markers from an unresolved
# stash pop. Every semantic check in this file validates MEANING — do the ids
# resolve, do the quotes trace — and not one asked whether the bytes parse.
# Milliseconds, no network, no keys.
if ! npm run check:json; then
  echo "[scrape-all] SOFT-FAILED: check:json — unparseable snapshot or conflict markers"
  soft_failures+=("check:json")
fi

# Las cuatro guardas de procedencia de veredictos (2026-08-27). Van AQUÍ y no
# sólo en `monitor:health` porque comprueban los artefactos publicados justo
# después de regenerarlos, y porque `check:guards` sólo ve las llamadas desde
# .sh, workflows y husky: una guarda cableada únicamente desde un .ts sale como
# SIN INVOCAR, y tiene razón — el digest corre una vez al día y esto tiene que
# mirar cada noche, pegado a lo que acaba de cambiar.
#
# Soft-failed a propósito, como sus vecinas: una noche parcial no debe tumbar el
# despliegue, pero tiene que salir nombrada en el parte.
for guarda in check:verified-compose check:cobertura check:veredictos check:solicitudes; do
  echo "[scrape-all] running: $guarda"
  if ! npm run "$guarda"; then
    echo "[scrape-all] SOFT-FAILED: $guarda"
    soft_failures+=("$guarda")
  fi
done

# Which transcript each published verbatim comes from, and what the editorial
# gate would do with the claim behind it. Derived from the findings snapshot,
# the transcript corpus and the verifier corpus (base ⊕ overlay), and it must
# run BEFORE check:corpus below: that gate re-derives the same classification
# and fails when the committed file disagrees, which is exactly what a night
# that re-transcribed a session — or re-judged a claim — would produce. Reads
# four snapshots, writes a fifth, never touches pleno-findings.json.
if ! npm run compute:finding-quote-provenance; then
  echo "[scrape-all] SOFT-FAILED: compute:finding-quote-provenance — /hallazgos puede quedar con marcas viejas"
  soft_failures+=("compute:finding-quote-provenance")
fi

# El panel de /eficiencia, recompuesto sobre lo que se acaba de descargar.
#
# NO estaba aquí, y eso significaba que sólo se recomputaba cuando alguien
# corría el comando a mano. La mitad de fricción del panel se deriva de
# tenders.json, budget-execution.json, budget.json y pmp.json —los cuatro se
# refrescan de noche—, así que la página publicaba porcentajes calculados
# sobre una instantánea de contratos de hace semanas sin que nada lo dijera.
# Composición pura: sin red, sin LLM, sin coste.
#
# `scrape:coste-efectivo` sigue deliberadamente ausente (ver la cabecera): ese
# sí baja un volcado enorme y sólo cambia cuando el ministerio publica entrega.
if ! npm run compute:indicadores; then
  echo "[scrape-all] SOFT-FAILED: compute:indicadores — /eficiencia puede quedar con cifras viejas"
  soft_failures+=("compute:indicadores")
fi

# El experimento de frontera sale del MISMO snapshot, así que envejece con él.
# Se recompone aquí y no a mano: si el ministerio revisa una entrega, la
# puntuación publicada deja de reproducirse y `check:dea` lo dice esa noche.
if ! npm run compute:dea; then
  echo "[scrape-all] SOFT-FAILED: compute:dea — /laboratorio/frontera puede quedar con cifras viejas"
  soft_failures+=("compute:dea")
fi

# Y la cola de curación detrás, para que lo que se le propone a una persona
# describa el panel de hoy y no el de la última vez que alguien se acordó.
# Escribe en editorial/, que está gitignorado: nada de esto se publica.
if ! npm run draft:indicadores; then
  echo "[scrape-all] SOFT-FAILED: draft:indicadores — la cola de /eficiencia puede quedar vieja"
  soft_failures+=("draft:indicadores")
fi

echo ""
echo "================================================================"
echo "[scrape-all] running: check:transcripts + check:finding-quotes (report-only)"
echo "================================================================"
# Both of these existed for months with NO caller anywhere — not in a
# workflow, not in a pipeline script — while finding real problems: 25 of 180
# published finding quotes no longer appear in the transcript they cite, and
# the transcript sanity gate is the only thing standing between a degenerate
# Whisper run and a published "verbatim". A check nobody runs is a check that
# does not exist.
#
# Report-only for the same reason as check:relations: a partial scrape night
# must not block the commit. They are loud in the log and in the summary.
# One call, because the two are the same question: does the published text still
# support the published quotes? It reports the DELTA against the last accepted
# state, so a steady 30 untraceable quotes does not cry wolf every night while a
# NEW one does.
if ! npm run check:corpus; then
  echo "[scrape-all] SOFT-FAILED: check:corpus — quarantined transcript(s), newly untraceable quote(s) or a quote not from audio"
  soft_failures+=("check:corpus")
fi

# Published figures that no longer match the data they came from. Pure
# arithmetic — a frozen reportaje total against its live counterpart — so it
# cannot invent a drift. Report-only: freezing is intentional, and the answer to
# a drift is a curator deciding whether it needs a correction note, never an
# automatic edit of published prose.
if ! npm run check:drift; then
  echo "[scrape-all] SOFT-FAILED: check:drift — published figure(s) diverged from live data"
  soft_failures+=("check:drift")
fi

# Has an upstream changed the words it uses? A field where a large share of rows
# falls back to `unknown` means the parser is misreading the source — that is
# how `formalized` cost €53.5M for months. A new or vanished value also exits 1
# since 2026-10-19 (it used to warn and nobody read it): soft here, and
# `monitor:health` sends it in its digest.
if ! npm run check:vocabulary; then
  echo "[scrape-all] SOFT-FAILED: check:vocabulary — upstream vocabulary drifted"
  soft_failures+=("check:vocabulary")
fi

# ¿Aplicó scrape:tenders cada corrección curada del registro de contratos, y
# sigue haciendo falta? Blanda: una corrección que sobra no tumba la noche, y el
# parte de salud la manda igual.
if ! npm run check:contract-corrections; then
  echo "[scrape-all] SOFT-FAILED: check:contract-corrections — a curated contract correction was not applied or is no longer needed"
  soft_failures+=("check:contract-corrections")
fi

# ¿Sigue cada snapshot dentro de su propia cadencia? El check existía con sus
# presupuestos por fichero y NO LO INVOCABA NADIE — el modo de fallo 1 de
# check:guards, en el propio guardián de la frescura. Soft: un dato viejo
# avisa, no bloquea el dato bueno de esta noche.
if ! npm run check:cadence; then
  echo "[scrape-all] SOFT-FAILED: check:cadence — algún snapshot lleva más de su presupuesto sin refrescarse"
  soft_failures+=("check:cadence")
fi

# ¿Sigue cada cifra de /eficiencia resolviendo a su celda, y sigue diciendo el
# panel lo que afirman las fichas firmadas? Lo segundo es propio de esta
# familia: una cita de pleno se queda quieta, un número no, y el ministerio
# revisa entregas.
#
# Estas tres iban a `soft_failures`, que imprime una línea y deja la pasada
# saliendo 0 bajo el mensaje «all critical scrapers succeeded», y
# monitor-health tampoco las miraba. O sea que el desenlace que estas guardas
# existen para detectar —una ficha FIRMADA, publicada y con nombre de curador,
# cuya fuente ya no la sostiene— no llegaba a nadie. Es el mismo defecto que
# `r?.findings ?? []`: la guarda es correcta, corre, y su veredicto muere en un
# log que nadie lee.
#
# Ahora son críticas. No es «all-or-nothing»: en el nocturno el paso de scrape
# captura su rc sin abortar, el commit va con `!cancelled()` y publica lo que sí
# se refrescó, y la puerta de salud tiñe la pasada DESPUÉS de comitear. Es
# decir: el dato bueno de la noche se sigue publicando, y el deploy se bloquea
# hasta que un humano decida entre refrescar la medición y retirar la ficha.
# Que la decisión sea humana no la hace opcional.
if ! npm run check:indicadores; then
  echo "[scrape-all] FAILED: check:indicadores — cifra publicada sin celda que la respalde"
  failures+=("check:indicadores")
fi
if ! npm run check:eficiencia-findings; then
  echo "[scrape-all] FAILED: check:eficiencia-findings — ficha firmada que su fuente ya no sostiene"
  failures+=("check:eficiencia-findings")
fi
# Una réplica se une a su cifra por id: si el resultado o su servicio dejan de
# publicarse, la respuesta de la institución desaparece de la página sin avisar.
if ! npm run check:resultados-replicas; then
  echo "[scrape-all] FAILED: check:resultados-replicas — réplica publicada que ya no tiene cifra donde verse"
  failures+=("check:resultados-replicas")
fi
# La opinión del editor cita hechos del mismo panel: si una entrega nueva los
# cambia, la opinión firmada pasa a afirmar algo que su fuente ya no dice.
if ! npm run check:opiniones; then
  echo "[scrape-all] FAILED: check:opiniones — opinión firmada cuyo hecho ya no se sostiene"
  failures+=("check:opiniones")
fi
# Mira el desplegable del ministerio: el coste efectivo llega con año y pico de
# desfase, así que la entrega nueva aparece sin previo aviso y sin que nada más
# lo note. Con el ministerio caído dice «NO COMPROBADO» y sale 0 — no tiñe la
# nocturna por una avería ajena, pero tampoco firma un visto bueno.
if ! npm run check:cesel-entregas; then
  echo "[scrape-all] FAILED: check:cesel-entregas — el ministerio publicó una entrega que aquí no consta"
  failures+=("check:cesel-entregas")
fi
if ! npm run check:dea; then
  echo "[scrape-all] FAILED: check:dea — la frontera no se reproduce, o nombra a un tercero"
  failures+=("check:dea")
fi
if ! npm run check:coste-esperado; then
  echo "[scrape-all] FAILED: check:coste-esperado — la recta no se reproduce, o nombra a un tercero"
  failures+=("check:coste-esperado")
fi

# `competencias.json` dice qué concejal responde de cada servicio, y se firma a
# mano justamente porque `officials.json` se raspa CADA NOCHE. Sin esta guarda un
# cambio de cartera movería en silencio el nombre que se pinta junto a una cifra
# publicada — que es el daño concreto que la capa entera existe para evitar. La
# guarda se escribió con la capa y estuvo un tiempo sin que la invocara nadie:
# exactamente el modo de fallo que el bloque de abajo documenta.
# Cuatro desenlaces y sólo dos tiñen: «reformulado» avisa sin tumbar, porque una
# redacción nueva del cargo no es una competencia distinta.
if ! npm run check:competencias; then
  echo "[scrape-all] FAILED: check:competencias — el nombre publicado ya no tiene esa competencia"
  failures+=("check:competencias")
fi

# La hermana de la de arriba para /cargos. El encaje declarado se firma a mano
# por (concejal × área) y `officials.json` se raspa cada noche: un concejal con
# delegación y sin fila firmada no pinta NADA en su ficha —ni «pendiente»— y ese
# silencio se lee como limpio. Llegó con el encaje y no la invocaba nadie:
# `check:guards` lo decía cada noche en un aviso de sólo informe que nadie leía.
if ! npm run check:area-fit; then
  echo "[scrape-all] FAILED: check:area-fit — un área delegada sin firma, o firmada para quien ya no la tiene"
  failures+=("check:area-fit")
fi

# `officials-corrections.json` corrige el padrón raspado con lo que el acta ya
# acordó y la web del ayuntamiento aún no recoge: una renuncia de mayo de 2025
# seguía sin reflejarse en septiembre de 2026. Dos ejes: ¿se aplicó al fichero
# publicado? (bloquea: una nocturna sin la capa devolvería a la cesada) y
# ¿sigue haciendo falta contra la página viva? — con NO COMPROBADO cuando la
# página no contesta, que es su estado desde el 02-09-2026, y «absorbida» dicho
# en voz alta cuando la web se pone al día y toca retirar la entrada.
if ! npm run check:officials-corrections; then
  echo "[scrape-all] FAILED: check:officials-corrections — una corrección del padrón no se aplicó, se contradice o perdió su fuente"
  failures+=("check:officials-corrections")
fi

# Un `sparse-checkout` ajeno poda el árbol, y una nocturna que raspa sobre un
# árbol podado escribe snapshots contra medio repositorio sin que nada chille.
# Va aquí arriba y en el pre-commit: milisegundos, y el modo de fallo es pérdida
# de ficheros del disco sin que `git status` lo note.
if ! npm run check:sparse; then
  echo "[scrape-all] FAILED: check:sparse — el árbol está podado por un sparse-checkout ajeno"
  failures+=("check:sparse")
fi

# Tres guardas que existían y no invocaba NADIE — ni un workflow, ni un
# pipeline, ni un hook. Es el modo de fallo 1 que el propio `check:guards`
# documenta («la guarda es correcta y nada la ejecuta»), y lo destapó él
# mismo. Las tres son puras, sin red y de milisegundos:
#
#   check:summary-gate  ¿reproduce un sumario publicado una cita que la puerta
#                       editorial retiene? Es una comprobación de seguridad
#                       sobre prosa publicada, y era la que más falta hacía.
#   check:data-graph    ¿sigue el grafo de dependencias escrito a mano
#                       describiendo lo que los scripts hacen de verdad?
#   check:queues        ¿describen las colas del curador lo que hay publicado,
#                       o hablan de hallazgos que ya se retiraron?
if ! npm run check:summary-gate; then
  echo "[scrape-all] SOFT-FAILED: check:summary-gate — un sumario reproduce una cita retenida"
  soft_failures+=("check:summary-gate")
fi
if ! npm run check:data-graph; then
  echo "[scrape-all] SOFT-FAILED: check:data-graph — el grafo de dependencias no describe el código"
  soft_failures+=("check:data-graph")
fi
if ! npm run check:queues; then
  echo "[scrape-all] SOFT-FAILED: check:queues — cola de curación que habla de lo que ya no existe"
  soft_failures+=("check:queues")
fi

# Which snapshots have quietly stopped refreshing. Distinct from a scraper
# FAILING: six adapters are unreachable from GitHub runners and marked
# best-effort, so the nightly goes green while their data ages with no working
# refresh path. That is what this catches.
if ! npm run check:cadence; then
  echo "[scrape-all] SOFT-FAILED: check:cadence — dataset(s) past their expected cadence"
  soft_failures+=("check:cadence")
fi

# Did the LLM passes that ran overnight actually do work? A run that judged
# nothing, or whose every call failed having consumed zero tokens, reports
# success today. See src/scraper/run-manifest.ts for the three incidents.
if ! npm run check:runs; then
  echo "[scrape-all] SOFT-FAILED: check:runs — a run reported success without doing work"
  soft_failures+=("check:runs")
fi

# Structural half of the citation check: does every claim cite a source that
# exists, is every quote card verbatim in the excerpt it points at, can every
# citation still be re-verified. Free, no network.
#
# --offline is not a cost saving, it is the only honest setting HERE. The URL
# probe needs a residential IP: ribarroja.es fronts a WAF and regmeet.com
# blackholes GitHub's ranges, so a runner would mark most of the corpus
# `unverifiable`, find nothing, and report a clean bill of health — a check
# that cannot fail. The probing half runs in scrape-ci-blocked.sh, which is
# where everything needing a residential IP already lives.
if ! npm run check:citations -- --offline; then
  echo "[scrape-all] SOFT-FAILED: check:citations — a published claim's citation does not hold"
  soft_failures+=("check:citations")
fi

# Is every guard above actually invoked by something? `check:automation` was
# hooked to nothing at all for weeks — a correct check nobody runs. This is the
# wiring half only (free, reads files); the fault-injection half mutates
# snapshots and stays manual: `npm run check:guards -- --inject`.
if ! npm run check:guards; then
  echo "[scrape-all] SOFT-FAILED: check:guards — a guard is not invoked anywhere"
  soft_failures+=("check:guards")
fi

# Can the embedding corpora still be searched? --offline keeps this free and
# CI-safe (structural + sidecar checks only, no API calls); the self-retrieval
# probe runs curator-side where a key is present. A corpus queried at the wrong
# width scores 0 on every row and reports it as "no candidates" — the failure
# that left 653 claims unjudged.
if ! npm run check:retrieval -- --offline; then
  echo "[scrape-all] SOFT-FAILED: check:retrieval — corpus unsearchable or mis-shaped"
  soft_failures+=("check:retrieval")
fi

# Companies named in published finding prose that appear in none of our data.
# Catches a spoken allegation written up as documentary fact — a finding once
# told readers "según el registro municipal ... la empresa FCC" when FCC
# appeared in zero of 1,231 contract rows. Baseline-compared, so it reports only
# names nobody has reviewed yet.
if ! npm run check:finding-entities; then
  echo "[scrape-all] SOFT-FAILED: check:finding-entities — unreviewed company name in a published finding"
  soft_failures+=("check:finding-entities")
fi

# What still runs unattended, and what quietly stopped. A measurement ageing out
# past MEASUREMENT_MAX_AGE_DAYS demotes its class back to curator-only WITHOUT
# any other signal: the pipeline keeps running, drafts keep being written, and
# publication just stops. Nothing else would report that.
if ! npm run check:automation; then
  echo "[scrape-all] SOFT-FAILED: check:automation — a measurement expired; a class reverted to curator-only"
  soft_failures+=("check:automation")
fi

# ---- último sello: rederivar lo que los computes de arriba hayan despintado
#
# El `refresh` de la línea 245 SELLA los nodos derivados con su `builtFrom`, y
# luego `compute:finding-quote-provenance` (línea 313) reescribe uno de ellos a
# mano y se lleva el sello por delante — sólo `refresh` escribe `builtFrom`. Ese
# compute no puede moverse: tiene que correr antes de `check:corpus`. Así que se
# vuelve a sellar aquí, al final, que además deja la regla uniforme en las tres
# tuberías: lo último antes de que el árbol se comitee es `npm run refresh`.
#
# Barato e idempotente: sólo reconstruye lo que sus entradas hayan movido. Lo
# encontró `check:derivados`, que vio `finding-quote-provenance.json` publicado
# «built before provenance was recorded» — y al rederivarlo cambiaban cifras
# reales (citasConVeredictoDeOverlay 30 → 104), o sea que llevaba rancio de
# contenido, no sólo sin sellar.
echo "[scrape-all] running: refresh (segundo paso — resellar tras los computes)"
if ! npm run refresh; then
  echo "[scrape-all] SOFT-FAILED: refresh (resellado final)"
  soft_failures+=("refresh (resellado final)")
fi

echo ""
echo "================================================================"
echo "[scrape-all] summary"
echo "================================================================"
parte="$((${#SCRAPERS[@]} + ${#SOLO_LOCAL[@]})) previstos · $intentados intentados · $hechos hechos · $fallidos fallidos · $agotados agotaron su tope · ${#skipped[@]} no intentados"
echo "[scrape-all] adaptadores: $parte"
# Va también a la página de la ejecución: un adaptador blando cortado no tiñe
# nada, y una línea de un registro de mil no la lee nadie.
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  echo "- Adaptadores: \`$parte\`" >> "$GITHUB_STEP_SUMMARY"
fi
if [ ${#skipped[@]} -gt 0 ]; then
  echo "[scrape-all] ${#skipped[@]} paso(s) NO intentado(s):"
  for f in "${skipped[@]}"; do
    echo "  - $f"
  done
fi
if [ ${#soft_failures[@]} -gt 0 ]; then
  echo "[scrape-all] ${#soft_failures[@]} best-effort soft-failure(s) (not fatal):"
  for f in "${soft_failures[@]}"; do
    echo "  - $f"
  done
fi
if [ ${#failures[@]} -eq 0 ]; then
  echo "[scrape-all] all critical scrapers + compute:dept-stats succeeded"
  exit 0
else
  echo "[scrape-all] ${#failures[@]} critical failure(s):"
  for f in "${failures[@]}"; do
    echo "  - $f"
  done
  exit 1
fi

# Data sources

Per-domain reference for the ingestion pipeline. Read the section for the
adapter you are touching; you do not need the rest.

Companion docs: [`DATA_INTEGRITY.md`](DATA_INTEGRITY.md) (read this before
writing an adapter), [`OPERATIONS.md`](OPERATIONS.md) (what runs when, and what
is allowed to fail).

## The convention

```
scripts/scrape-<x>.ts   fetch + CLI wrapper (the only place `fetch` lives)
  → src/scraper/<x>.ts  pure parser, no network, unit-tested against a fixture
  → public/data/<x>.json  typed snapshot, committed
  → src/hooks/use<X>.js   one hook per domain, returns { loading, error, data }
```

Most pipeline scripts follow it exactly. Derive the file names rather than
looking them up. `compute-*` and `build-*` scripts derive a snapshot from other
snapshots instead of fetching.

**Exceptions** (parser is inline in the script, or the output name differs):
`build-cpv-labels`, `compute-dept-stats` (writes into `plenos-agendas.json.stats`),
`compute-press-analytics`, `scrape-fgv-gtfs` (→ `metro-schedule.json` + `metro-dia.json`),
`scrape-officials`, `scrape-pleno-agendas` (→ `plenos-agendas.json`),
`scrape-promise-suggestions`, `scrape-transparency` (→ `transparency-docs.json`).

Counts of rows, contracts, euros and sessions are **not** recorded here. Every
one that used to be was wrong when audited on 2026-08-03 — some by 4×. Each
snapshot carries its own `stats` block; that is the only figure that cannot go
stale.

## Who may write what

Three write-contracts. Mixing them is how libel-bearing prose reaches a page.

### Scraper-owned — regenerated nightly, never hand-edited

Everything produced by the convention above. Safe to delete and rebuild.

### Curated — human-edited only, NEVER written by automation

| File                                                | Schema / CLI                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `promises.json`                                     | `src/scraper/promises.ts` · `npm run reply`, `freeze:set`, `freeze:clear`, `aviso-promesas`, `corregir-promesa`                                                                                                                                                                                                                   |
| `pleno-votes.json`                                  | `src/scraper/pleno-votes.ts` · `npm run pleno-vote`, `promote-vote`, `retract-vote`, `corregir-voto`, `corregir-resultado`                                                                                                                                                                                                        |
| `pleno-findings.json`                               | `src/scraper/pleno-finding.ts` · `npm run promote-claim`, `finding-reply`, `correct-pleno-finding`                                                                                                                                                                                                                                |
| `press-findings.json`                               | `src/scraper/press-finding.ts` · rows arrive only through `npm run auto-curate-press` (`informational` only) · `correct-press-finding`                                                                                                                                                                                            |
| `journalist-reports.json` (+ `journalist-reports/`) | `src/scraper/journalist.ts` · `npm run promote-report`, `correct-journalist-report`, `journalist-reply`, `repoint-source-url`, `journalist:archive`, `journalist:archive-sources`                                                                                                                                                 |
| `quejas-responses.json`                             | `scripts/apply-queja-response.ts` · `npm run queja-reply`                                                                                                                                                                                                                                                                         |
| `sindic.json`                                       | `src/scraper/sindic.ts` · `npm run sindic:add`                                                                                                                                                                                                                                                                                    |
| `plantilla.json`, `dedicaciones.json`               | curated · cited · `src/scraper/dedicaciones.ts`                                                                                                                                                                                                                                                                                   |
| `place-overrides.json`                              | `src/scraper/place-suggestion.ts` · `npm run promote-place`                                                                                                                                                                                                                                                                       |
| `gazetteer-supplement.json`                         | `src/scraper/gazetteer-supplement.ts`                                                                                                                                                                                                                                                                                             |
| `entity-overrides.json`                             | `src/scraper/entities.ts` · `npm run entity-alias`                                                                                                                                                                                                                                                                                |
| `area-fit.json`                                     | `src/scraper/area-fit.ts` · `npm run promote-area-fit`                                                                                                                                                                                                                                                                            |
| `requisitos-cargo.json`                             | curated · cited al BOE · hand-edit via PR                                                                                                                                                                                                                                                                                         |
| `eficiencia-findings.json`                          | `src/scraper/eficiencia-finding.ts` · `npm run promote-indicador`, `correct-indicador`, `retract-indicador`                                                                                                                                                                                                                       |
| `eficiencia-preguntas.json`                         | `src/scraper/eficiencia-preguntas.ts` · curated · hand-edit via PR                                                                                                                                                                                                                                                                |
| `resultados-replicas.json`                          | `src/scraper/resultado-replica.ts` · `npm run resultado-reply` · `check:resultados-replicas` · absent until the first reply                                                                                                                                                                                                       |
| `competencias.json`                                 | `src/scraper/competencias.ts` · curated · hand-edit via PR · `npm run competencia-reply` · `check:competencias`                                                                                                                                                                                                                   |
| `opiniones-editor.json`                             | `src/scraper/opinion-editor.ts` · `npm run opinion -- publicar / replica / corregir / retirar / corregir-retirada` · `check:opiniones` · drafts in `editorial/opiniones/`                                                                                                                                                         |
| `officials-corrections.json`                        | `src/scraper/officials-corrections.ts` · `npm run roster-correction` (`--alta` / `--baja` / `--retirar` / `--reply` / `--apply`) · `check:officials-corrections`                                                                                                                                                                  |
| `contract-corrections.json`                         | `src/scraper/contract-corrections.ts` · `npm run contract-correction` (`--add` / `--add-repeticion` / `--retirar`) · `check:contract-corrections`                                                                                                                                                                                 |
| `temas-cargos.json`                                 | `src/scraper/temas-cargos.ts` · `npm run tema-cargo` (`--add` / `--retirar` / `--list`) · word → delegated area, names nobody; drift (an area nobody holds today) reds `tests/temas-cargos.test.ts`                                                                                                                               |
| `sociedades.json`                                   | `src/scraper/sociedades.ts` · curated · hand-edit via PR · material vía `npm run scrape:borme`                                                                                                                                                                                                                                    |
| `pleno-video-decisiones.json`                       | `src/scraper/pleno-video-decisiones.ts` · `npm run video:decidir` (`<plenoId> --elige` / `--retirar` / `--lista`) · which video is a pleno's when the channel and regmeet disagree; a decision lapses if either source changes, and `check:relations` (`video-fuentes`, `video-decisiones`) reds again                            |
| `pleno-claims-verified.json`                        | `src/scraper/verified-merge.ts` · never edited: `scripts/verified-rebuild.ts` recomposes it from the base and the four files below                                                                                                                                                                                                |
| `pleno-claims-overlay.json`                         | `src/scraper/verified-merge.ts` · `npm run downgrade-verdict` (+`--amend-reason`: a curator's reason, or the explanation of an engine retraction), `subir-veredicto`, `apply-gold-downgrades`, `corregir-rotulo-motor` (only an engine entry's label, with `labelCorrections`), the engine; never NLI (proposes, in `editorial/`) |
| `pleno-claim-reclassifications.json`                | `src/scraper/verified-merge.ts` · `npm run reclassify-claim` (sólo ALEJÁNDOSE de `acusacion_publica`)                                                                                                                                                                                                                             |
| `pleno-claim-reanchors.json`                        | `src/scraper/verified-merge.ts` · `npm run reanchor-claim` (sólo sobre citas SIN procedencia, y el literal ha de constar entero en un acta)                                                                                                                                                                                       |
| `pleno-claim-relabels.json`                         | `src/scraper/atribucion-firmada.ts` · `npm run relabel-attribution` (y `--retirar`): el grupo lo firma una persona, sólo grupos con varios escaños, con el tramo escuchado                                                                                                                                                        |
| `solicitudes-acceso.json`                           | `src/scraper/solicitud-acceso.ts` · `npm run solicitud -- add` / `responder` / `reclamar` · `check:solicitudes`                                                                                                                                                                                                                   |

Each CLI re-validates the whole snapshot before writing, so an invariant
(≥20-char verbatim quote, ≥10-char title) cannot silently slip. Route
algorithmic output through the CLI, never straight into the file — the schema
validator and the git history are the audit trail.

A signed raise (`subir-veredicto`) replaces its claim's overlay entry, so it
keeps who wrote the entry it replaced, when, and that entry's signed records
(`labelCorrections`, `reasonAmendments`) under `sustituye` — never its summary
or reason, which would re-serve the machine prose the person replaced. Raises
written before 2026-10-11 dropped it; `subir-veredicto --backfill-sustituye
<commit> <claimId>…` restores it from git, stamped with the commit it came from.

No rebuild raises a published verdict without that signature
(`retenerSubidasSinFirma`, `src/scraper/verified-merge.ts`). A claim with no
overlay entry follows the deterministic base, which moves with the
contracts, BDNS and promises snapshots; when today's base would say more than
what is published, `rebuildVerified` keeps the published verification, names the claim on
stderr and goes on. Accusations still abort the rebuild. `check:veredictos` lists
the held ones (exit 0) and `monitor:health` shows them as a queue: a person
raises each with `subir-veredicto`, or lowers what is published if it no longer
stands. One limit: a claim with a new id publishes its first verdict, so a
re-extraction that rewrites a session's ids is not covered; the rebuild counts
those on stderr. Without the published file it refuses to run, since it would
have nothing to compare with.

Nothing rewrites a signed raise, so `check:veredictos` re-derives every signed
contract row against today's `public/data/tenders.json` (`cotejarSubidasFirmadas` in
`src/scraper/subida-firmada.ts`): `coincide`; `movido` (same contract, amount,
date and expediente — only the writer's format or the awardee's spelling
changed; exit 0, fixed by re-signing); `contradice` (amount, status, date,
awardee or contract differ, or the CLI would no longer write the row) and
`sin-registro` (the contract or lot is gone), which exit 1. It also re-applies
today's statement rules to every signed raise: it exits 1 on `[promesa]` (a
contract supporting a promise) and `[importe]` (a `verificado` whose figure no
row prints); a later record with its `registroPosterior` motivo is listed; a
later record without one is a `[posterior-sin-motivo]` notice that exits 0,
because raises signed before 2026-10-19 could not record it — the curator adds
the motivo on the next signing or retires the raise. A person decides each one.
The engine keeps the same record when it re-derives (`--ids`) or trims
(`--recortar`) one of its own retractions that carries signed records
(`sustituidaPorElMotor`); before 2026-10-13 it dropped them. A curator
downgrade or retirada over an engine retraction still replaces it whole unless
its chain reaches a signed raise (`heredaSustituida`).

`competencias.json` is curated for a reason worth stating, because it is the
only file here that puts a living person's name beside a cost figure. It maps
each panel indicator to the delegated portfolio that answers for it, and the
`cargo` strings come from the council's own
[corporación municipal](https://www.ribarroja.es/es/ayuntamiento/corporacion_municipal)
page — the same page `scrape-officials.ts` reads every night. That nightly
scrape is exactly why the map is frozen: derive the name at render time and a
cron could change which person appears on a published page. `check:competencias`
compares the two and goes red instead, with four outcomes — `coincide`,
`reformulado`, `desaparecido`, `oficial-inexistente` — the last two exiting 1.
Each row also declares whether the jump from portfolio to service is `literal`
(the portfolio names the service) or `editorial` (we made the link), and an
editorial row does not publish without its `razon`.

`repoint-source-url` is the odd one out and worth knowing about: when a
publisher MOVES a document, the claim, the excerpt and `retrievedAt` are all
still right — only the address is stale. That is not a correction, and filing it
under `corrections[]` would tell readers we got something wrong. It records
`previousUrl` + `relocatedAt` instead, and **refuses to move a citation unless
the frozen excerpt still appears verbatim in the document at the new URL** — so
"repoint" can never quietly become "swap the evidence".

### Machine-written suggestions — a curator promotes, nothing auto-publishes

`officials-social-suggestions.json`, `place-suggestions.json`,
`pleno-claims-suggestions.json`, `pleno-votes-suggestions.json`,
`press-claims-suggestions.json`, `promise-suggestions.json`.

Every row carries `requiresHumanApproval: true`, and the corresponding published
schema **rejects** that field — defence in depth.

> **These six sit under `public/` and are therefore served.** "Not rendered by
> any page" is not "not published". Vercel serves the whole directory, so any
> file there is fetchable by URL whether or not something links to it. Weigh
> that before adding a seventh: if the rows are unreviewed machine prose about a
> named living person, they belong in `editorial/` (gitignored), which is where
> the journalist drafts were moved on 2026-08-01 after 24 of them were
> discovered web-fetchable. See [`JOURNALIST_AGENT.md`](JOURNALIST_AGENT.md).

### Bot-owned

`quejas.json` — written by `bot/src/services/snapshot.ts` on the Fly.io bot and
pulled into the repo daily by `pull-quejas.yml`. Do not hand-edit; the next pull
overwrites it. Change the bot's SQLite instead.

---

## Domains

### Mayor + 20 councillors + party + portfolios + photos + CV links

- **Pipeline** — `corporacion.ts` → `officials.json`
- **Corrections** — `officials.json` is scraped ⊕ corrected. The council's page lags what its own Pleno already decided (a resignation of May 2025 was still unreflected in September 2026), so `officials-corrections.json` — curated, each entry citing the acta verbatim and signed — is applied by `scripts/scrape-officials.ts` after parsing (`composeOfficialsSnapshot`). The published file carries `officials[]` (sitting; `count` and `composition` derive only from these), `formerOfficials[]` (with `until`, `reason`, `replacedBy`, `source`) and a `corrections` block. An `alta` row carries `correccion: {tipo, since, source}` and `photoNote` when the source publishes no portrait; `email: null` means «sin correo publicado». When the page cannot be scraped (403 since 2026-09-02) `npm run roster-correction -- --apply` recomposes the published file from its own rows. `check:officials-corrections` asks two questions with four outcomes each: was it applied (`aplicada` / `no-aplicada`, blocks) and is it still needed against the live page (`vigente` / `absorbida` → retire it / `contradicha` / `NO COMPROBADO` when the page does not answer).
- **Source** — Scraped HTML from `ribarroja.es/ayuntamiento/corporacion_municipal`; photos mirrored into `public/data/photos/<slug>.jpg`
- **Surfaces** — `/cargos` "Corporación Municipal" section; Direction D editorial column (`AlcaldeBox` + `CoalitionRing`); `/eficiencia/:id` "Quién responde de esta área" (the portrait only — the NAME on that card comes from the curated `competencias.json`, never from here, and the join key is the signed `oficial` slug). A councillor may ask for their portrait to be withdrawn while keeping the rest of the record: the switch is `fotoRetirada` in `competencias.json`, **not** deleting the mirrored file, because `scrape:officials` re-downloads it nightly. `check:competencias` reports a photo axis with four outcomes — `presente` / `retirada` / `falta` / `enlazada`, the last one catching a failed mirror that left `photoUrl` pointing back at ribarroja.es.

### Municipal budget (9 income + 9 expense chapters + 6 program groups)

- **Pipeline** — `budget.ts` → `budget.json`
- **Source** — MinHac **CONPREL** XLS, sheet "Comunitat Valenciana". Parser tries 2025→2024→2023
- **Surfaces** — `/presupuesto` (KPIs + 3 chapter charts); Direction D KPI strip

### Settled accounts by programme (yearly, from 2014)

- **Pipeline** — `scripts/lib/conprel-fetch.ts` → `ejecucion-programas.ts` →
  `scrape:ejecucion-programas` → `ejecucion-programas.json`. The groups are
  mapped to services in `servicios-municipales.ts`. Manual, after each release; not
  nightly, because each database is about 50 MB zipped and over 400 MB open.
- **Comparison with similar councils** — `npm run compute:reparto-pares` reads the same
  cached databases and writes the median share of each service among the Valencian councils
  of 15,000–40,000 people to `editorial/` (not published). It names nobody.
- **Source** — MinHac **CONPREL**, «Liquidaciones», one Access database per year
  for the whole of Spain, read with `mdb-reader`; plus the summary workbook of
  the same year, a separate file, which the totals must match to the cent.
- **Surfaces** — `/laboratorio/ciudad`, `/datos`.
- **Magnitudes** — spending is _obligaciones reconocidas netas_, income
  _derechos reconocidos netos_ (`importer`), collected or not. No budget credit goes
  through this file. The script compares both totals with the council's own
  year-end sheets and prints whether they agree; a disagreement does not stop it.
- **The 500 trap** — asking for a year that is still provisional as `Definitiva`
  answers 500 with an HTML page. The fetch checks the status and the first bytes
  before caching, and the first bytes again when it reads the cache.
- **Provisional years** — the database does not say so: a provisional year carries
  the same `estado` as the rest. Only the CONPREL page does, in «Consulta datos
  avance». Its workbook also names the sheet differently. When no year is provisional
  the page drops that block altogether (seen 2027-01-01); the fetch reads that as «none»
  only if the block of final years is there and no provisional link remains.
- **Four code lengths** — `tb_funcional` holds the same money at several levels
  (`1`, `15`, `153`, `1531`). Only the three-digit groups are read; adding every row
  counts the money three times or more. In `tb_economica` the column order changes
  between years, so `importer` is read by name.
- **Reserve codes** (`tb_remanente`) — `01` total = `011` cash + `012` to collect −
  `013` to pay + `2` pending items; `0` for general spending = `01` − `02` doubtful −
  `03` earmarked; `1` adjusted = `0` − `04` − `05`. In 2014 there is no `2`: the
  source nets those items inside `012` and `013`, so those two do not compare with
  later years. It is published as `null`.
- **Seams** (`COSTURAS`) — the years a series breaks because of how money was
  coded, not because it changed. The largest: in 2019 staff costs leave group 920
  and rise in every other group with staff, with the total almost equal; in 2017
  groups 320 and 330 disappear and their staff reappears elsewhere, mostly in
  education. Service totals do not compare across them. In 2015 the programme
  classification changes and some codes name something else.
- **An unmapped programme group fails the run**; it never falls into «otros». A
  missing row is absent from the file, never 0.
- **Adding a year** — one entry in `EJERCICIOS`. A provisional year and its final
  version have different names in the cache, so the final one is always
  downloaded. The script prints every published figure that moves before writing.

### Budget execution (ejecutado vs presupuestado, quarterly)

- **Pipeline** — `budget-execution.ts` → `budget-execution.json`
- **Source** — Ayuntamiento estados de ejecución PDFs (SICALWIN; 2T 2023, the
  Ministry's F.1.1 forms)
- **Surfaces** — `/presupuesto` "Ejecución presupuestaria", its «En breve», `/gestion`
- **Gotchas** — a year's page carries every quarter's sheets side by side, and
  «Fecha de listado igual a: …» is the report's PARAMETER, not the data's
  cut-off: the 2025 2T sheet, printed 30-06-2025, says 31/12/2025. The cut-off
  is the earlier of that and the print date in the header (`fechaDeCorte`);
  `elegirDocumento` takes the latest cut-off, then the most chapters. Until
  2026-10-22 only chapters counted, the 2T and 4T tied at 8, and the June
  spending sheet was published as the year's close (30 % executed; the close
  says 60 %) beside December income — which also manufactured a «chapter 6
  opened at zero» and a 4 M€ disagreement with CONPREL that the close sheet
  does not have. A period whose two sides have different cut-offs is dropped.
- **Periods, not pages** — a period is a year and a quarter, read off each PDF
  link («1T», «2T2025», «1T 2026», «2 y 3T2024», «30-06-23») and, failing that,
  off the page (`periodosDelIndice`). Reading one sheet per page published only
  2025's close and none of 2026. `latest` is the newest period published;
  `ultimoCierre` is the newest one cut at 31 December, and what measures a
  year — the `/gestion` indicators — reads that one, never a quarter in
  progress. Pages describing a year in progress say so in the present tense
  (`esCierre`).
- **Four templates** — the SICALWIN listing («Estado de ejecución de Gastos»,
  until 2T 2025), by economic chapter or — 1T 2024 and 1T 2025 expenses —
  by PROGRAMME, with no «Total Capítulo»: its chapters are the sum of its
  line items by the first digit of the economic code, and the sum must give
  the «Total Gastos» to the cent. The 1T 2024 income listing has no chapter
  totals either and is summed from its «Total Concepto» rows. Since 3T 2025,
  «1_2 ITEM 37 Ejecución trimestral»: a «Resumen por capítulos» per side
  (initial, final, recognised) beside detail sheets with no chapter totals;
  no «Fecha de listado», so its cut-off is the print date. And 2T 2023: the
  Ministry's F.1.1 quarterly forms, each side split into a current and a
  capital sheet (`unirPartes` joins them).
- **Sheets with no text layer** — 3T 2025's six sheets and the income side of
  2024's close are «Microsoft: Print To PDF» output with every glyph drawn as
  a path: not scans, but pdf-parse gets nothing. They are read by OCR
  (`budget-execution-ocr.ts`, pure; `budget-execution-ocr-fetch.ts`: mupdf +
  tesseract.js, all WebAssembly, because the nightly runner has no poppler) and
  published only if the reading adds up: every printed percentage matches
  executed ÷ final to the rounding, the chapters sum to the printed total to
  the cent, and — for the old SICALWIN income sheet — six identities per row
  hold. A detail sheet is never published; its «Total» cross-checks the
  summary chapters it covers. Amounts are read from their digits alone (every
  figure has two decimals; separators are what OCR gets wrong).
- **Income is NET recognised rights** — SICALWIN's income rows run over two
  lines; the gross «DR» is on the first, the «DR Netos» the sheet's own
  percentage uses on the second. Until 2026-10-29 the parser read the gross
  column: 2T 2025 said 61,8 % and the 2025 close 85,4 % where the sheets print
  61,37 % and 84,29 %. Count the net column from the start of the second line:
  the close sheet's first copy of each «Total Capítulo» misprints the last
  column of the first line, and counted straight through, chapter 9 read 0.
  The OCR reads the same net column for that layout.
- **Every period reconciles or is dropped** (`motivoDeDescarte`) — chapters
  sum to the total; the total's percentage is the one the sheet prints (each
  period's `cotejo` carries it); the «definitivo» is the credit at the cut-off,
  not an estimate; and income was posted. So 2T 2023 is dropped although it
  reads and sums: the F.1.1 forms' «definitivo» is the «Estimación … al final
  de ejercicio», modifications planned to year end included, and they print
  no percentage. And 1T 2024 is dropped although it reconciles: printed on
  9-4-2024, its income ledger had chapter 4 — where the State's monthly
  payments go — below zero in NET rights, more refunded than recognised, so
  its 0,08 % says what had been entered, not what came in.
- **What is not read, and why** — the snapshot's `lectura` block lists every
  period dropped with its reason, every sheet with no text layer, and
  (`hojasOcr`) what the OCR did with each: read, used to cross-check, dropped
  with the figure that did not add up, or no reader.

### Coste efectivo de los servicios (art. 116 ter LRSAL)

- **Pipeline** — `coste-efectivo.ts` → `coste-efectivo.json` → `indicadores.ts` →
  `indicadores.json`
- **Source** — Ministerio de Hacienda, CESEL. Two shapes, one row type: the
  national workbook (whole peer universe, one GET, ~45 MB — cached under
  `.cache/`, **never committed**) and the ASP.NET consulta app (the only way to
  reach the other entregas). Sheets CE2 = cost, CE3 = physical units, joined on
  `(Ente, Programa)`.
- **Peers** — `cv-15k-40k`, sized from `parseConprelRoster`. Ten entregas
  (2014–2024) for both the town and the band.
- **Surfaces** — `/eficiencia` (unit cost per service, peer band, own series)
- **Gate** — `check:indicadores`: every published figure resolves back to the
  cell it cites
- **The five traps** that shape the parser — a concession books €0, a zero means
  "I did not declare", a service can have contradictory duplicate rows, not every
  CE3 attribute is a quantity (one is a periodicity CODE), and tonnage is demand
  rather than achievement. See `docs/superpowers/specs/2026-08-12-medicion-eficiencia-design.md`.
- **CE4 (supramunicipal)** — `parseCe4` reads sheets CE4a/CE4b of the same CCAA
  books: which entity declares SERVING this municipality (the Mancomunitat Camp
  de Túria: turismo, ferias, promoción del deporte, ocio). It is the table that
  explains the €0 rows, it exists even for the entrega the council itself did
  not file (2020), and it feeds both the card caveat («sólo la parte
  municipal») and the «Lo que presta…» block on `/eficiencia`.
- **Deflactor** — `ipc.ts` → `ipc.json` (`npm run scrape:ipc`): INE Tempus3
  JSON API, table 24077, annual means of full years only. The series on
  `/eficiencia` render in constant euros of the titling entrega; the peer
  cross-section stays nominal on purpose (same-year comparison). The GDP
  deflator would be the textbook index for public spending; the INE API does
  not serve it as a series, and no reading on the page depends on the choice —
  the module docstring carries the full reasoning.

### Periodo medio de pago (PMP)

- **Pipeline** — `pmp.ts` → `pmp.json`
- **Source** — Ministerio de Hacienda, RD 1040/2017 quarterly returns. 30-day
  legal threshold.
- **Surfaces** — `/gestion` (municipal panel: plazos, concurrencia, ejecución);
  the first signed
  `eficiencia-finding`
- **Cadence** — class `manual` in `snapshot-cadence.ts` (130 days), with the
  refresh command in the stale note. They were deliberately OUT of the check on
  the argument that a short deadline leaves a quarterly source permanently red —
  true, and the answer was a LONG budget, not absence: outside the check,
  `scrape:pmp` silently never being run again was invisible, and PMP feeds a
  signed finding. `coste-efectivo.json` (430d) and `ipc.json` (400d) carry the
  same class.

### Obligaciones pendientes de aplicar al presupuesto (cuenta 413)

- **Pipeline** — `scrape-cuenta-413.ts` → `cuenta-413.ts` → `cuenta-413.json` →
  `compute:indicadores`
- **Source** — Ministerio de Hacienda, CDI, «Saldo de la cuenta 413». One workbook
  for every council, signed by each council's _intervención_. The file name carries
  its publication date, so the CLI finds it through the page; zero or two links stop it.
- **Surfaces** — `/gestion` (indicator `pendiente-de-aplicar`), `/datos`
- **Traps** — «Saldo negativo» replaces the amount and a blank means not reported:
  neither is zero. «4º Trimestre» and «Liquidación» of the same year differ. A quarter
  is not comparable with a year-end close, so only closes enter the series and the
  peer comparison. It is a balance, never spending. One population per council for
  every year.
- **Cadence** — class `manual` (130 days): the ministry announces no calendar.
  Afterwards run `compute:indicadores`, or `check:indicadores` turns red.

### Deuda viva del ayuntamiento

- **Pipeline** — `scrape-deuda-viva.ts` → `deuda-viva.ts` → `deuda-viva.json`
- **Source** — Ministerio de Hacienda, CDI, «Deuda Viva de las Entidades
  Locales». One workbook per closed exercise, ~8.100 municipalities each.
- **Surfaces** — `/presupuesto` (series + percentile), `/datos`
- **Cadence** — class `manual` (430 days). Annual delivery published months
  after the exercise closes; deliberately out of `scrape:all` for the same
  reason as `coste-efectivo`: re-downloading 5 workbooks nightly against a
  public administration for data that changes once a year is the opposite of
  the "keep scrapers polite" rule.
- **Traps, both measured** — the ministry does **not** name every delivery the
  same way: 2022–2025 are `-<YYYY>12.xlsx`, 2021 is `-<YYYY>1231.xlsx`. With a
  single pattern the adapter reported 2021 as unpublished while the file was
  there, and the series then began in 2022 — right after the year the debt
  doubled. And matching by NAME finds `Riba-roja d'Ebre` (Tarragona, 43125)
  before Riba-roja de Túria (46214): the join is on the INE code, which the
  workbook carries in two separate columns.
- **What is NOT published** — only the national _distribution_, never the table.
  Naming eight thousand councils would sign a claim about each of them, and they
  have no right of reply here. Same line `/laboratorio/frontera` draws.

### Rendición de la Cuenta General

- **Pipeline** — `scrape-rendicion-cuentas.ts` → `rendicion-cuentas.ts` →
  `rendicion-cuentas.json`
- **Source** — Plataforma de Rendición de Cuentas (rendiciondecuentas.es), shared
  by the Tribunal de Cuentas and the regional audit bodies, the Sindicatura de
  Comptes among them. A POST search (no session) gives the last three
  ejercicios, a history page the earlier ones, and one page per ejercicio its
  eight dates. Pages are ISO-8859-1. The entity id is `7174`, checked against
  the search's name on every run.
- **Surfaces** — `/presupuesto` («Cuándo se aprueban y se rinden las cuentas»),
  `/datos`, `/lab-health`
- **Cadence** — class `ci-blocked` (8 days): soft in the nightly, guaranteed in
  `scrape-ci-blocked.sh`, because whether a runner reaches the platform is
  unmeasured. A run fetches the search and the history and only re-reads the
  page of an ejercicio that is new, changed status or was last read over 30
  days ago (`--completo` re-reads all), so a normal morning is two requests. It
  refuses to write when a page lacks its dates table or when a year the last
  snapshot had is no longer listed.
- **Traps, both measured** — an ejercicio the platform does not offer answers
  HTTP 500 (2026, on 2026-11-09), so the years come from what the pages link,
  never from a loop: a 500 is not «no rendida». And only three of the eight
  dates are judged against a deadline (`PLAZOS`: arts. 169.2, 212.4 and 223.2
  TRLRHL), the ones where the published date IS the act the law dates; the
  liquidation and the Comisión's report have deadlines for a different act.
  Verdicts are computed when the page renders, not stored, so an open deadline
  does not stay open in a stale snapshot.
- **Why it is on the site** — presenting the Cuenta General to the Sindicatura
  is a condition for the Fondo de Cooperación Municipal (Ley 5/2021, art. 4.2).

### Contratación menor

- **Pipeline** — no adapter of its own: `minorContract` already rides in
  `tenders.json` from ribalicita. `contratos-menores.ts` summarises it.
- **Surfaces** — `/contratos`
- **Trap** — the art. 118 ceiling is on the value **excluding tax**. Measured on
  gross amounts, 15 contracts sit above the ceiling; on net amounts, 4. The
  eleven in between are €39.900 net read as €48.279 with 21 % VAT. Publishing
  the gross count would assert the council breaks the law eleven times more
  often than it does.
- **What this does not claim** — the `minorContract` flag comes from the
  contracting portal, not from us. The surface measures the distance to the
  legal ceiling; calling it an infringement is a curator's step, not a
  program's.

### Frontera del gasto (DEA · laboratory experiment)

- **Pipeline** — `lp-simplex.ts` + `dea.ts` + `dea-bootstrap.ts` +
  `dea-especificacion.ts` + `declaracion-congelada.ts` → `compute:dea` →
  `dea.json`
- **Source** — no new fetch: recomposed from `coste-efectivo.json`
- **Surfaces** — `/laboratorio/frontera`, `/metodologia#frontera`
- **Gate** — `check:dea`, which asks two things a unit test cannot: does the
  score still reproduce from source with the published seed, and does the served
  JSON name any municipality other than Riba-roja
- **Why it is not on `/eficiencia`** — every other figure here is a
  transcription or a division of published numbers. A DEA score is this site's
  own model output, and its modelling choices move it. Read the block in
  `CLAUDE.md` under "Legally material surfaces" before touching it.
- **The measurement worth knowing** — across the ten entregas, most physical-unit
  series repeat the same value entrega after entrega while essentially no cost
  series does. That asymmetry, not any θ, is the useful result: a unit cost whose
  denominator is a copy can only rise.

### Coste esperado (OLS · laboratory experiment)

- **Pipeline** — `coste-esperado.ts` → `compute:coste-esperado` →
  `coste-esperado.json`
- **Source** — no new fetch: the cached CCAA-17 books (`.cache/cesel/ccaa/`,
  parsed WITHOUT `soloEntes` — the whole Comunitat, ~500 municipios) plus the
  CONPREL census (`conprel-cv.xls`) for population. Refresh path is manual and
  yearly, same as `coste-efectivo.json`; `snapshot-cadence` carries it in the
  `manual` class (430d) and it is deliberately NOT recomposed nightly — the
  inputs only change with the annual entrega, and a nightly recompute would
  churn a 300 KB file's `generatedAt` for nothing.
- **Surfaces** — `/laboratorio/coste-esperado`, `/metodologia#coste-esperado`
- **Gate** — `check:coste-esperado` (critical in the nightly): reproduces the
  OLS exactly from the anonymous sample published in the snapshot (analytic
  prediction intervals — no seed, no resampling), re-runs the whole analysis
  against the cached book when present (and SAYS so when it cannot), and scans
  the served JSON for any municipality other than Riba-roja against the
  542-name CONPREL census.
- **Cleaning** — the panel's own rules applied unchanged: direct management
  only (regla 4), duplicated cost rows exclude the municipality (regla 1), and
  declarations beyond ±`ATIPICO_FACTOR` of the service's median €/inhabitant
  are excluded as implausible (regla 9 — the real book carries councils
  declaring 1 € of schools cost). The cost+units row pair some programs
  publish per municipality is NOT a duplicate; duplication is judged among
  cost-bearing rows only.

### Incendios forestales (landing map layer)

- **Pipeline** — `incendios.ts` → `scrape:incendios` → `incendios.json`
  (attributes, centroid, bbox) + `incendios-perimetros.json` (rings only). Two
  files because `/datos` calls the hook purely to read `stats` and must not
  pull the geometry to render a row count.
- **Source** — MapServer of the Institut Cartogràfic Valencià (GVA),
  `tm_medio_ambiente/prevencion_de_incendios`, CC BY 4.0. One layer per year;
  the CLI **discovers** them instead of carrying a list, so a new year is
  picked up rather than silently missed. Queried with the municipal boundary
  from `geo.json` as the query geometry — the server does the intersect, so
  there is no turf.js and no client-side point-in-polygon.
- **Surfaces** — `/` (StylizedMap «Incendios forestales» layer), `/datos`
- **Gotchas** — four, all measured:
  1. **Never filter by `nom_mun`.** The source files the same town as
     «Riba-roja de Túria» and «RIBA-ROJA DEL TÚRIA»; a `LIKE '%Riba-roja%'`
     sweep returns **zero for 2019** and looks healthy. Matching goes through
     `RIBA_ROJA_ALIASES`.
  2. **`outFields=*`, never a field list.** The schema changes between layers —
     `detecp_txt` does not exist before ~2010 — and ArcGIS answers 400 «Failed
     to execute query» to an unknown field name instead of ignoring it. The
     explicit list took down half the series with an error that looked
     intermittent and was deterministic.
  3. **A 200 can carry an error envelope.** `{"error":{"code":400}}` in the
     body is not «zero fires»; the CLI rejects it, retries, and never caches
     it. Each layer is also counted twice — a `returnCountOnly` probe against
     the download — because a run has to prove it did work.
  4. **Attribution and cartography disagree.** `1994VL0267` (128 ha, the
     largest in the series) is filed under Riba-roja and drawn 5 km outside the
     boundary. It ships with `intersecta: false`: counted in `universe`, never
     painted. `sup_f` is always the WHOLE fire's area, never clipped.
     Cadence `manual` 400d — the ICV publishes annually, a year-plus behind.

### Criminalidad municipal (outcome beside the police cost card)

- **Pipeline** — `criminalidad.ts` → `scrape:criminalidad` →
  `criminalidad.json`; `compute:indicadores` embeds the validated copy as a
  `resultados` item (never divided by cost — the three rules live in
  `resultados.ts`).
- **Source** — Portal Estadístico de Criminalidad (Ministerio del Interior),
  deterministic Jaxi CSV per T4 balance; rate uses same-year population (INE
  DPOP). Ley 37/2007; attribution «Origen de los datos: Portal Estadístico de
  Criminalidad» travels in the snapshot and the card.
- **Surfaces** — `/eficiencia` (police card result block), `/datos`
- **Gotchas** — era joins are BY NORMALIZED NAME (INE-keyed joins silently
  dropped 2020–2022); T4 = full year; which other years a
  file carries is read from its header (the 2022 one has 2019 and 2021).
  Cadence `manual` 420d.

### Calidad del agua de consumo (outcome beside the water-supply card)

- **Pipeline** — `sinac.ts` → `scrape:agua` → `agua.json`; `compute:indicadores`
  embeds `resultadoAgua()` as the `resultados` item
  `agua-nitrato-red-principal` (nitrate, annual mean of the main network's
  complete analyses, closed years only).
- **Source** — SINAC, Ministerio de Sanidad: the citizen query
  (`sinac.sanidad.gob.es/CiudadanoWeb`), a session form answered by plain POSTs
  (municipality → networks → network ficha → bulletin detail). No bulk
  download. Reuse per the ministry's legal notice: cite the source and the date
  of last update; both travel in the snapshot.
- **Archive** — the page shows only the latest bulletins per section (10
  control, 10 complete, 5 radioactivity), so `agua.json` is an ARCHIVE:
  `fusionarBoletines` keeps what rotates off the page, newest read wins.
  Complete-analysis details are fetched once per bulletin id (`.cache/sinac/`).
- **Surfaces** — `/eficiencia` (water-supply card result block, «Cuesta ·
  Consigue»), `/datos`
- **Gotchas** — the header says iso-8859-1, the body is UTF-8; section legends
  changed wording within one day («Análisis de completo» → «Análisis completo»),
  so an unrecognised «Análisis …» section fails the run; a parameter with no
  figure is `null`, never 0; the main network is chosen by population served,
  not by id. The two «no apta» bulletins in the archive are in small networks
  with their own private operator, and the caveat says so. CI reach unmeasured:
  soft in the nightly, refreshed by `scrape-ci-blocked.sh`, cadence
  `ci-blocked` 8d.
- **Band** — `scrape:agua-pares` → `agua-pares.json`: the same SINAC flow over
  the cost band (`coste-efectivo.json` → `pares.filas`, Riba-roja excluded).
  Every network's ficha, plus the complete-analysis detail of each town's
  MAIN network only, for a like-for-like nitrate band (`paresNitrato`, ≥ 15
  towns or no band) and a «no apta» tally that separates networks run by an
  operator other than the town's main one (`noAptaEnPares`). Weekly by itself
  (exits 0 inside 7 days; `--forzar`), soft-fails a town with its reason,
  refuses to publish if > 20 % fail or ≥ 10 % of gradings are unreadable. Runs
  only in `scrape-ci-blocked.sh`, cadence `ci-blocked` 15d: not because runners
  are blocked but because SINAC is slow from anywhere and a pass, which writes
  only when it ends, does not fit in the nightly (`SOLO_LOCAL` in
  `scrape-all.sh`).
  Cadence `ci-blocked` 15d.
- **Whole year** — `informe-agua.ts` → `scrape:agua-informe` →
  `agua-informe-anual.json`: Annex I of the ministry's annual report «Calidad
  del agua de consumo humano en España», one row per supply zone and year
  (`pdftotext -layout`). SINAC's citizen query shows only the latest bulletins;
  this counts the whole year (hundreds in the main zone), and it is what showed
  55 «no apto» of 485 in 2021 where the SINAC window showed none. Two formats,
  never converted into each other: counts up to 2022, «% Aptos» from 2023. The
  definitions of «apto»/«no apto» change by year and travel verbatim. Columns
  must sum to the total or the run fails; RIBA-ROJA D'EBRE (Tarragona) is a
  decoy the matcher excludes. Years are an explicit list (URLs move between
  `docs/` and `informesAnteriores/docs/`); 2019–2020 are listed as pending
  (font-obfuscated text, needs OCR). Licence on the cover: reproducible citing
  the source. Cadence `manual` 400d.

### Biblioteca: prestatarios y visitas (outcome beside the library card)

- **Pipeline** — `bibliotecas.ts` → `scrape:bibliotecas` → `bibliotecas.json`;
  `compute:indicadores` embeds `resultadosBibliotecas()` as two `resultados`
  items on `a3321-330p-coste-unitario`: `biblioteca-prestatarios-por-mil`
  (headline, the one «Cuesta · Consigue» carries) and
  `biblioteca-visitas-por-habitante`.
- **Source** — Estadística de Bibliotecas Públicas, Ministerio de Cultura
  (`mcu.es/alziraweb`), annex 28 «Visitas y usuarios inscritos»: one HTML table
  per province and year, read with a plain GET; the years come from the page's
  own drop-down. Data collected by the autonomous communities on a common
  questionnaire (ISO 2789). Reuse under the general conditions of RD 1495/2011
  (the ministry's legal notice): «Origen de los datos: Ministerio de Cultura»,
  no implied endorsement; the page carries no update date to cite.
- **Peers** — `coste-efectivo.json` → `pares.miembros` (cv-15k-40k) minus
  Riba-roja, all three provinces. Latest-year percentile over every member with
  data (own `n`); the year-by-year line (`paresSerie`) is the median of a FIXED
  panel, the members with data every year. Population: INE padrón tables
  2856/2865/2903 by INE code; Riba-roja's is cross-checked against
  `padron.json` before writing.
- **Surfaces** — `/eficiencia` («Cuesta · Consigue», with the peer line),
  `/eficiencia/a3321-330p-coste-unitario` (both results), `/datos`
- **Gotchas** — answers 429 to the cloud container every time; run it from the
  curator's machine (cadence `manual` 430d). Pages are ISO-8859-1 with HTML
  entities. «-» is no data (null), never 0; rows must sum to the TOTAL row or
  the run fails. Names are the ministry's, not the INE's («L' Alfàs del Pi»,
  «Xàbia/Jávea», «Montcada/Moncada»): resolved by per-language variants without
  article, by equality — «Eliana» is inside «Meliana» — and a tie is a miss.
  Registered users only ever rise, so they are not an outcome; loans are the
  cost card's divisor, so they are not used either. Raw pages cached under
  `.cache/bibliotecas/`.

### Recogida selectiva 2022 (single-edition outcome, waste card)

- **Pipeline** — `reciclaje.ts` → `scrape:reciclaje` → `reciclaje.json`;
  `compute:indicadores` embeds it as the `resultados` item
  `reciclaje-selectiva-2022` (FORS-arranque caveat is mandatory).
- **Source** — ICV/GVA WFS layer `0503_Residuos`
  (`ms:TasasGeneracion.Municipios_wfs`), CC BY 4.0, all fractions for 542
  municipios. ONE machine-readable edition: later years live only in a Power
  BI viewer, and that ABSENCE stays published on `/eficiencia`.
- **Edition proof** — the layer does not state its year; it was established by
  MEASUREMENT (file's habitantes for Riba-roja = INE padrón 2022 = 23.050),
  and the scraper fails if that equality breaks rather than publishing «2022»
  over some other year.
- **Gotchas** — decimal POINT (en-US), verified via kg/hab = tn·1000/hab; an
  empty fraction is null, never zero; the WKT geometry is discarded (and
  stubbed in the fixture). Peer band = coste-efectivo band ∩ usable rate, own
  n declared. Cadence `manual` 800d — the long budget is the re-check-upstream
  reminder, not a refresh promise.

### Estado declarado (EIEL · outcome beside four cost cards)

- **Pipeline** — `eiel.ts` + `eiel-resultados.ts` → `scrape:eiel` →
  `eiel.json`, absent until the first confirmed run; `compute:indicadores`
  embeds its `resultados` items. `/metodologia#estado-declarado` and every
  sentence about it render only while the panel carries one of them.
- **Source** — Encuesta de Infraestructura y Equipamientos Locales, one JSON
  response per table and phase. Municipality and phase travel in the request
  headers, not in the URL.
- **Two permissions, both the ministry's to give** — asking
  (`consultaAutomatizadaAdmitida`) and publishing (`licenciaComprobada` with its
  attribution and licence). They are independent: the first gates only the
  network preview, the second gates every write.
- **Two steps** — a preview that writes nothing under `public/`, then
  `npm run scrape:eiel -- --confirmar`, which rebuilds that same preview from
  `.cache/eiel/` within 24 hours. In the electoral freeze it writes nothing that
  changes.
- **By hand, if programs may not ask but reuse is allowed** —
  `npm run scrape:eiel -- --de-carpeta <dir> --listar` prints which responses are
  missing, what to ask for and what to call each file (`<TABLA>-<fase>.json`); it
  reads nothing, writes no manifest and exits 0. Then
  `npm run scrape:eiel -- --de-carpeta <dir> --descargado-por "<Nombre Apellido>" --el YYYY-MM-DD [--vacias TABLA-fase,…] [--sin-fase YYYY,…]`
  reads them without any request. The folder must be outside the repository and
  the download at most 30 days old. Same parser and checks as the network path,
  all or nothing, and confirmed the same way.
- **Gotcha: empty responses** — an empty response carries neither municipality
  nor phase, so on the hand path every one must be declared with `--vacias`, and
  every phase the public page does not offer with `--sin-fase`. A table that is
  empty in the newest phase with data, or in every phase, is refused even when
  declared: it would silently move or delete a published figure.
- **What is published about the download** — `fuente.descarga` says how, when and
  what was declared, never who: its validator rejects a name. The name stays in
  `.cache/eiel/avance.json` and the run manifest, both gitignored. Do not put it in
  the commit message either: the repository's history is public.
- **Gotcha: npm's `--`** — without it npm keeps the flags as its own
  configuration and the script receives none; it refuses when it finds them in the
  environment.

### Municipal hiring (procesos selectivos)

- **Pipeline** — `procesos-selectivos.ts` → `procesos-selectivos.json`
- **Source** — ribarroja.es procesos-selectivos list; for each link the list
  cuts with «…», that process's own page (`og:title`). The application windows
  come from the BOE and the BOP de València (below; the BOP is read from the copy
  the portal links), and both credits say so
- **Surfaces** — `/empleo-publico`
- **Gate** — an empty list is never written (`exigeProcesos`), so a markup
  change keeps the prior snapshot instead of publishing «no hay procesos». Only
  `https://www.ribarroja.es` pages are fetched (`esPaginaDelPortal`), and one
  reached by a redirect is not used: the link's URL is the process's identity. A cut link keeps its text when its page has no whole
  title or one about something else, and the snapshot's `titulos` block counts
  whole, completed, reused-from-the-prior-run and still-cut titles separately
- **Application window** (`plazoSolicitudes`, `plazo-solicitudes.ts`) — the
  council publishes no «open/closed»; the BOE (II.B) and the BOP de València
  publish a date and a literal rule («veinte días naturales a contar desde el
  siguiente…»). The scraper reads every process page and the PDFs it links
  (text cached in `.cache/procesos-pdf/`), walks the BOE daily summaries from
  the last day walked (`.cache/boe-sumarios/`; the ledger of read announcements
  rides in the snapshot's `boe` block, failed days retried), and counts the
  window with `FESTIVOS_DE_LA_SEDE`: naturales with the art. 30.5 extension,
  hábiles without weekends or holidays. A year without its full calendar gives
  no last day (`hasta: null`, `sinCalendario`, a `hastaNoAntesDe` floor). A
  BOE announcement goes to a process only when that process's documents cite
  the same bases BOP (number and date) and no other process does; a BOP
  announcement only when the page links it and its rule runs from the BOP
  itself. A page document that reopens the window (`leeReapertura`) gives
  `null` with the reason `reabierto` and a link to that document, not the old
  dates — unless that PDF could not be read that day, when the previous
  snapshot's window stands until it can (`prestaAnterior`); a page with several windows stays `varios-plazos`. Anything ambiguous is `null` — the page says «no hemos localizado su
  plazo». Open/closed is computed at reading time. `TECHO_SIN_REGLA` fails the
  run if too many announcements read without a rule. First run or a gap:
  `npm run scrape:procesos-selectivos -- --boe-desde AAAA-MM-DD`

### Association register

- **Pipeline** — `asociaciones.ts` → `asociaciones.json`
- **Source** — Registro Municipal de Asociaciones PDF (since the 2026-07-09 register, with a CIF column between domicilio and correo; parsed, not published — neither is the correo)
- **Surfaces** — `/datos` entidades directory
- **Gate** — the CLI refuses to write when `motivosParaNoPublicar` finds a correo or a CIF inside a nombre/domicilio, more rows without tipo than `TECHO_SIN_TIPO`, or no rows; best-effort keeps the prior snapshot and `check:cadence` flags it if it ages

### Obras municipales (fichas 2019–2024)

- **Pipeline** — `obras.ts` → `obras.json`
- **Source** — Portal de Transparencia · obras-de-infraestructuras-en-curso fichas (FEDER 2019–20) + urbanismo/vias_y_obras Plan RENOVE fichas (2023–24, zona afectada → gazetteer geo)
- **Surfaces** — `/contratos` section + landing-map layer

### Contracts + tenders

- **Pipeline** — `tenders.ts` → `tenders.json`
- **Cited by `subir-veredicto`** — an awarded or formalized contract (kind `tender`) and, since 2026-10-10, the tender of a dynamic purchasing system (_sistema dinámico de adquisición_), which has no contract of its own (kind `licitacion`, same corpus). The SDA row is written from the record — whole title, expediente, opening date — and never prints the status (meaningless for an SDA here: ESDA2/2022, with 45 derived contracts, stands in «Evaluación Previa» on PLACSP) or the estimated value (a multi-year ceiling, not spend). Recognized by the title's start; its link matches in either encoding, since ESDA1/2025 is two rows (`deeplink:` and `deeplink%3A`) The contract row names each figure and date for what it is (`filaDeContrato`): «con IVA» only when `finalAmount` and `finalAmountNoTaxes` differ; a concession (`isConcession`) prints its `estimatedValue` as «valor estimado por todo su plazo (N años)», never «adjudicado por», and no amount on a lot, whose estimated value is the whole expediente's; and `awardDate` is rotulated «adjudicación publicada el …», because it is the day the award notice was published on PLACSP, not the day of the award agreement (checked on seven PLACSP pages, 2018–2026, on 2026-10-19; the water concession was agreed by the Pleno on 2026-07-27 and published 2026-08-06). Since 2026-10-19 the row also: decodes the HTML entities Gobierto leaves in names («Arnau&amp;March»); for a title that is a CPV code («92000000-Servicios de esparcimiento…») uses its tender's title or, for a contract derived from an SDA (whose Gobierto id is the SDA's, `1794430#10511696` → ESDA2/2022), «Contrato derivado del sistema dinámico de adquisición <exp> · objeto según su CPV: …», and refuses to cite one with neither; says a land sale (`ingresoMunicipal` = `enajenacion`, by the title's start) is paid by the awardee to the council; and refuses to cite the exploitation of a municipal bar or kiosk (`explotacion`), whose amount the record does not say is a yearly fee, a whole-term fee or anything else. A contract's date for the statement check is its `awardDate` (the later and more conservative of the tender's opening and the award notice); a contract without one is not citable. A record later than the statement is refused unless the signer passes `--registro-posterior "<motivo>"` (curator's decision, 2026-10-19: a later record can corroborate the description of a contract then in process — its object, its lots — but not that something was already done); the motivo is stored as the entry's `registroPosterior`, travels on the published verification and is printed beside the record on both claim cards (`MotivoDeRegistroPosterior.jsx`). A contract never supports a `promesa`, with or without a motivo, and a statement's figure reaches `verificado` only if a cited row prints that figure within 1 % (`IMPORTE_PRACTICAMENTE_EXACTO`, the verifier's own threshold) — a concession's whole-term estimated value never counts.
- **Source** — **Gobierto** SQL-over-HTTP API at `ribalicita.ribarroja.es/api/v1/data/data.csv?sql=select * from {contratos,licitaciones}` — public mirror of PLACSP. Parser keeps the full row incl. `duration`/`estimatedValue`/`contractorType` and the winner (`assignee`, NOT `contractor` = the buyer).
- **Status** — the `contracts` words mean what they say (checked on PLACSP: `void` = Desierto, #325; `revoked` = Renuncia and `abandoned` = Desistimiento, 2026-10-19). The `tenders` words do not, and `estadoDeLicitacion` translates them to PLACSP's state, keeping Gobierto's in `sourceStatus` (#390). A contract row with a cancelled status beside a `formalizedDate` and no signed sibling lot is impossible (renuncia and desistimiento precede formalisation, art. 152 LCSP), so the parser leaves it at `unknown` with `sourceStatus` (`sinEstadoImposible`).
- **Ids** — Gobierto repeats `id` across the rows of one expediente (one per lot, one per contract derived from a dynamic purchasing system), and only `contract_id` tells them apart: `permalink` + lot collides, and one pair is identical in everything else. So a repeated id publishes as `<id>#<contract_id>`, on every row of that expediente, the first included; an id with no suffix means the only row of that id. An id names one source row or none: an old reference dangles rather than re-pointing. A row does lose its id if the source re-parents it (2026-07-30, derived contracts moved to their DPS's id) or if its expediente gains a second row (`idsDeFilas`). `exigeClaveDeFuente` stops the adapter, keeping yesterday's copy, if the column disappears. Before 2026-11-01 the suffix was `#n` by CSV order, under a query with no `ORDER BY`.
- **Repeated awards** — Gobierto can publish one award in two rows: same `permalink`, lot, award date, net amount, awardee and status, different `contract_id`, usually one with the official object and one with a CPV label. A blank lot counts as the only numbered lot among such rows: 153/2025 BSDA published one lotless notice as lot 3 and as a blank lot. A row with no award date takes the date of its twin, the row identical to it in every parsed field but the ids, the title and the date, when all such twins agree on one date: 13/2026 BSDA and 110/2026 BSDA each had a row with no Gobierto `id`, no tender and no date beside the dated one (checked on PLACSP on 2026-11-02: one award notice each). Checked on PLACSP on 2026-11-01: each such expediente has a single award notice and no lots. `sinAdjudicacionesRepetidas` counts it once, keeping the row with the official object, then the dated row, then the numbered lot, and, between equals, the lowest id, and `scripts/scrape-tenders.ts` lists what it withdrew in `contractCorrections.adjudicacionesRepetidas`. The rule under-matches on purpose: equal-priced lots, a blank lot beside two numbered ones, void rows sharing a link, and a dateless row that differs in anything else (196/2023: same link, amount and awardee, another lot, term and start) are not repeats.
- **Corrections** — `tenders.json` is scraped ⊕ corrected for contracts: `contract-corrections.json` — curated, each entry citing verbatim the PLACSP notice that gives the state and the one that explains the discrepancy, signed — restores a committed state and its winner where Gobierto publishes it wrong (first case: 51/2022, LED street lighting, whose formalisation NOTICE was annulled for re-publication with FEDER funding and which Gobierto turned into `revoked`). Matched by `permalink` + lot, not by `id`: the notice cites the link, and a row's `id` can change (see **Ids** below). Applied by `scripts/scrape-tenders.ts`; a corrected row carries `correccion: {url, motivo, curatedAt}`, and the file a `contractCorrections` block (`sinEstadoPorImposible`, `aplicadas`, `sobran`). A correction that no longer corrects is not applied and is listed in `sobran` rather than failing the adapter; `check:contract-corrections` reds on it, and on one a later run did not apply, and says NO COMPROBADO before the first run after signing. Its `repeticiones` list retires a row that repeats another row's award when the two differ in more than the rule tolerates and the award notice says they are one (first case: 196/2023, a workshop derived from ESDA2/2022, published as lot 3 with no date and 1,095 days and as a blank lot dated 2023-04-19 with 30; checked on PLACSP on 2026-11-02, the notice holds a single result, 1,000 € and «1 Mes(es)», filed under the DPS category the notice itself numbers 3). It names an awardee, so it is signed: `--add-repeticion` takes an unsigned draft and `--curator`. Both rows are found by `permalink` + `sourceRowId`, since a lot does not tell twins apart; nothing is retired, and the entry goes to `repeticionesSobrantes`, if either row is missing or they no longer share the signed lots, net amount, awardee and a committed status. `scripts/scrape-tenders.ts` applies it after `sinAdjudicacionesRepetidas` and before the state corrections, lists it in `contractCorrections.repeticionesRetiradas` and drops it from the identity comparison too.
- **Row key** — `sourceRowId` is Gobierto's `contract_id` on every row, including those whose `id` carries no suffix, where nothing else publishes it. Multi-row ids are built from this key, so a row that changes key changes id. Each `scrape:tenders` compares itself with the snapshot it overwrites (`src/scraper/identidad-de-filas.ts`) and writes the `identidadDeFilas` block: rows that kept their key for the same link, lot, amounts and date, those that did not, the same count for multi-row rows alone, and a capped history of the runs in which something moved, because most nights nothing does and each night overwrites the last. `check:contract-corrections` prints it and never reds on it; a run that could not measure says NO COMPROBADO, which the health digest counts as unchecked. A row edited and re-keyed in the same run reads as one `baja` and one `alta`, and a row that only moved shows nothing, since no id depends on position any more. A row retired as a repeated award is taken out of the snapshot being compared too (`sinFilasRetiradas`): it left the snapshot, not the source, and a `baja` in that history stays there.
- **Surfaces** — `/contratos` (`Últimos contratos adjudicados`); Direction D editorial column (`LiveContracts`); the shared `ContractCard` (winner + baja% + CPV label + procedimiento + nº licitadores) on the landing `PlacePopup` + `/contratos` `ZoneDrilldown`

### Street/camino gazetteer

- **Pipeline** — `streets.ts` → `streets.json`
- **Source** — **OSM Overpass API** — every named `highway` way inside `wikidata=Q23701`, segments merged per accent/case-folded name, point = the longest segment's middle vertex (on-street)
- **Surfaces** — Input to the tender **place-resolver** (`compute-tender-geo.ts`) — never fetched at runtime

### CPV-2008 → Spanish labels

- **Pipeline** — `build-cpv-labels.ts` → `cpv-labels.json`
- **Source** — Official **EU/TED CPV-2008** vocabulary (`ted.europa.eu/…/cpv_2008_xml`, EU open data). Occasional curator build; `src/lib/cpv.js` degrades to embedded 2-digit division labels for misses
- **Surfaces** — `ContractCard` CPV chips on the money popups + `/contratos` drilldown

### Subsidies (BDNS convocatorias)

- **Pipeline** — `bdns.ts` → `bdns.json`
- **Source** — MinHac **BDNS** REST endpoint `/bdnstrans/api/convocatorias/busqueda?vpd=GE&descripcion=riba-roja`, paginated
- **Filter** — the search also returns Riba-roja d'Ebre (Tarragona). A convocatoria not convoked by the Ayuntamiento is kept only if a BDNS field places it here: a concesión to the council's NIF `P4621600H` (not `P4621400C`, which is Real's) or a NUTS region in ES52/ES523 on its ficha. Anything else goes to `descartadas` with its reason (`ubicarConvocatoria`, `src/scraper/bdns.ts`); the CLI refuses to write if more than a quarter of received rows cannot be placed
- **Received, by NIF** — the name search only finds convocatorias whose text names the town; a Generalitat or Diputación call open to every municipality names none. So the CLI also reads `/bdnstrans/api/concesiones/busqueda?vpd=GE&nifCif=P4621600H` (all pages) into `concesiones`: one row per **concession**, with its `importe` — what was _awarded_, not what was paid. Euros are summed there and only there (`resumirConcesiones` → `stats.concesiones`), because one convocatoria can carry several concessions. Their convocatorias do **not** join `items`, which is what the verifier reads (`claim-verifier.ts`, `embed-verifier-corpus.ts`): measured on 2026-10-11, adding them moved 14 published pleno claims from `sin-datos` to `parcial` on lexical overlap and none down, and an automated verdict does not go up without a measured precision. So `items`, `stats.received` and `granted` are what the name search gives. The NIF query returns nothing before a rolling start year (on 2026-10-11, 2015–2021 gave zero rows), so older received convocatorias still arrive only through the name search. `rechazoDeLasConcesiones` refuses to write on zero rows, a cut pagination, another NIF in the results, a renamed `importe` or instrument, or a fall of more than half against the previous snapshot
- **Surfaces** — `/contratos` (`Subvenciones · BDNS` card in «Contratación y subvenciones»; «Subvenciones · Base Nacional», which lists the latest municipal convocatorias and the latest concessions received), `/datos`, `/cambios`; the verifier and its corpus read `items` only

### Population (Total / Hombres / Mujeres)

- **Pipeline** — `padron.ts` → `padron.json`
- **Source** — **INE Tempus3** CSV table 2903 (Valencia province)
- **Surfaces** — `/datos` full-width SVG chart; Direction D KPI strip (Población panel)

### Registered unemployment (monthly series)

- **Pipeline** — `paro-fetch.ts` (the walk) → `paro.ts` (parser + `componerSerieParo`) → `paro.json`
- **Source** — **SEPE** Muniacteco XLS feeds (3-sheet: AMBOS / HOMBRES / MUJERES); CLI walks back up to 24 months. A month the walk does not read keeps the row the published file already had — only a fresh reading adds, changes or drops one — and `stats` names every month kept or missing, with its state (`ausente` / `ilegible` / `sin-respuesta`)
- **Surfaces** — Direction D KPI strip (Paro panel with MoM delta + 12-month sparkline)

### Plenos (council sessions)

- **Pipeline** — `scripts/scrape-plenos.ts` → `plenos.ts` → `plenos.json`. Best-effort in `scrape-all.sh`: a failed pass merges over what is published, and one that leaves a year unread keeps its `generatedAt`, so `check:cadence` sees it age
- **Source** — regmeet's per-year session list (`regmeet.com/aytoribarroja/sesiones_categorias/<entity>/<year>`; `ribarroja.es/plenos/<year>` until 2026-05-25), Spanish-date → ISO, kind classifier (ordinario / extraordinario / urgente / otro). The year page lists sessions already held, not convened ones (checked 2026-10-27).
- **Surfaces** — the `/plenos` session table, «El último pleno» and `/plenos/:id`. Sessions are linked by a readable alias, `/plenos/<date>-<kind>` (`src/scraper/ruta-de-sesion.ts`); the id stays canonical and is what the sitemap lists, and `prerender-meta` writes each alias page with the id's card and canonical. «¿Cuándo es el próximo?» shows a session from today on if the list has one; otherwise the session schedule the Pleno approved on 2023-07-07, quoted from that session's acta, and how many ordinary sessions fell on a Monday and on the first Monday (`src/scraper/proximo-pleno.ts`).

### Citizen participation

- **Pipeline** — `participa.ts` → `participa.json`
- **Source** — WordPress REST API at `participa.ribarroja.es/wp-json/wp/v2/posts` + `/categories`
- **Surfaces** — Direction D editorial column (`ParticipaBlockD`)

### Press (multi-source · Google News + infoturia + Ayuntamiento RSS)

- **Pipeline** — `press.ts` → `press.json`
- **Source** — Three feeds merged with FNV fingerprint dedup: (1) Google News RSS `news.google.com/rss/search?q="Riba-roja de Túria"` covering national + regional Spanish outlets (Levante-EMV, Las Provincias, Valencia Plaza, elDiario.es, Cadena SER, Comunica GVA, …); (2) `infoturia.com/riba-roja-de-turia/feed/` — direct WordPress feed of the local comarcal paper _Periòdic del Camp de Túria_, catches stories the Google News indexer misses; (3) `ribarroja.es/es/noticias/rss.xml` — the **Ayuntamiento's OWN** Drupal news feed (primary source), stamped `official:true` + a `Sección` taxonomy by `parseOfficialNewsRss`, merged FIRST so its attribution wins on a fingerprint collision (needs a Mozilla-leading UA for the ribarroja.es WAF). Each feed has its own parser (`parseGoogleNewsRss` for the " - Pub" suffix quirk; `parseStandardRss` for plain WordPress RSS; `parseOfficialNewsRss` for the official Drupal feed + section lift); one feed failing does not block the others.
- **Surfaces** — `/laboratorio/prensa` + Direction D editorial column (`PressBlockD`, with an "Oficial" badge on town-hall rows)

### Geo (municipal boundary 484 pts + 21 neighborhoods)

- **Pipeline** — `geo.ts` → `geo.json`
- **Source** — **OSM Overpass API** — relation 342356 stitched from outer ways + `place=neighbourhood/suburb/quarter/hamlet/village` inside the muni area
- **Surfaces** — Direction D StylizedMap: dashed boundary polyline + OSM neighborhood dots/labels

### Ciudad gemela (buildings, streets, ground, relief, flood, places)

- **Pipeline** — `scripts/lib/ciudad/{fuentes,transforma,lugares}.ts` →
  `src/ciudad/formato.ts` → `build:ciudad` → `public/data/ciudad/`. By hand, once
  a year; not nightly.
- **Sources, one file each** — so that a licence never reaches another source's data:

  | File                                      | Source                                  | Licence                  |
  | ----------------------------------------- | --------------------------------------- | ------------------------ |
  | `edificios.bin`                           | D.G. del Catastro, INSPIRE buildings    | ours, derived; see below |
  | `calles.bin`, `suelo.bin`, `lugares.json` | OpenStreetMap                           | ODbL                     |
  | `relieve.bin`                             | IGN, 5 m terrain model averaged to 40 m | CC BY 4.0 scne.es        |
  | `inundacion.bin`                          | ICV, October 2024 flood footprint       | CC BY 4.0 Generalitat    |
  | `hitos.bin`                               | our own Blender models of landmarks     | ours; see below          |

  `ciudad.json` is the manifest: bytes, hash, rows, credit and access date of each.

- **Surfaces** — `/laboratorio/ciudad` (the 3D town, `src/ciudad/escena/`), `/datos`.
  Which service a building belongs to and which side faces the street are worked out
  in the browser, so nothing from OSM reaches the Catastro file.
- **Format** — little-endian, magic `CPCG`, versioned. The deploy guard strips any
  `.bin` under `dist/data` that does not carry a known magic.
- **Catastro terms** — only transformed products may be distributed, credited to
  the D.G. del Catastro and never presented as cadastral cartography. No cadastral
  reference is written; a test looks for every one of them in the served bytes.
- **46216, not 46214** — Catastro numbers municipalities its own way. Its 46214 is
  another town.
- **Years** — a building has the year it was built if after 2014, and 2014
  otherwise: the page starts there. One with no year in the source says so
  (`sinAnio`). Demolished buildings are not in the source.
- **What is dropped** — parts under 14 m² and parts without floors. The script
  prints how many.
- **Landmarks** — `scripts/blender/hitos.py` → `build:ciudad-hitos` (needs Blender
  5.2) → `src/ciudad/hitos.ts` format. Plans from the Catastro, orientation and
  sizes from the PNOA orthophoto, heights and details estimated by looking at
  Commons photographs, none of them copied; the manifest lists their authors.
  Each says which Catastro pieces it hides; the published-file test checks it
  hides only its own building. `build:ciudad` keeps the file as it is. Without
  it the page draws the Catastro volumes instead.
- **Places** — `lugares.ts` is a closed list, each with the official page that says
  the council owns or runs it. OSM gives the position, never the ownership.

### Civic POIs (schools/health/parks/sport/culture/civic incl. townhall/cemetery)

- **Pipeline** — `civic-poi.ts` → `civic-poi.json`
- **Source** — **OSM Overpass API** — `amenity`/`leisure`/`healthcare`/`tourism` civic tags inside the `wikidata=Q23701` area. Requires a `name` on the noisy `leisure` bucket so the ~1.5k private backyard pools never reach the map; parser drops unnamed + dedups node/area
- **Surfaces** — Direction D StylizedMap "Servicios" layer (category-coloured markers + legend)

### Mapa base de los seis mapas (no snapshot — teselas en vivo)

- **Pipeline** — _(ninguno — teselas ráster)_ · la URL y la clave viven en `src/lib/basemap.js`, en un solo sitio
- **Source** — **CARTO Voyager** (`basemaps.cartocdn.com/rastertiles/voyager`), cartografía derivada de **OpenStreetMap** (ODbL). Capa gratuita de CARTO para uso no comercial: 5M teselas/mes, clave en `VITE_CARTO_API_KEY`
- **Surfaces** — los seis mapas Leaflet: portada (`StylizedMap`), `/quejas` (`QuejasHeatmap`), `/contratos` (`GastoMap`), `/empleo` (`EmpleoMap`), `/reportajes/matriculas-y-moviles` (`MapaPliego`), `/reportajes/reconstruccion-dana` (`MapaDana`)
- **Atribución** — obligatoria por partida doble (la capa gratuita de CARTO la exige por escrito; la ODbL de OSM la exige igual) y se sirve desde `BASEMAP_ATTRIBUTION`. La portada usa su propia línea de crédito; los otros tres, el control de Leaflet sin prefijo
- **Trampa medida (3-sep-2026)** — sin clave, CARTO NO falla: devuelve `200 image/png` con «API KEY REQUIRED» estampado en diagonal. Y una clave **inválida** devuelve esa misma tesela **byte a byte** —sin 401 ni 403— así que un secreto sin poner en Vercel, una clave revocada o la cuota agotada son indistinguibles de acertar por HTTP. Lo mira `npm run check:basemap`, comparando la tesela con clave contra la de sin clave; entra en el parte nocturno, no en el pre-commit

### Flood-risk zones (no snapshot — live WMS)

- **Pipeline** — _(none — WMS overlay)_
- **Source** — **PATRICOVA** WMS · Generalitat Valenciana / ICV `carto.icv.gva.es/…/WMSServer`, capa «Riesgo de Inundación» (EPSG:3857). El número de capa vive en `src/lib/patricova.js` y **se mueve**: el ICV republicó el servicio y pasó de la 59 a la 60, con el mapa pidiendo la vieja sin que nada lo dijera —un WMS al que se le pide una capa que no existe responde `200 image/png` con la imagen en blanco. Lo vigila `npm run check:wms`, que busca por TÍTULO y nombra el id nuevo
- **Surfaces** — Direction D StylizedMap "Riesgo inundación" layer (`WMSTileLayer`, off by default)

### Full Metrovalencia network (L1–L10)

- **Pipeline** — `scrape-metro-network.ts` → `src/scraper/metro-network.ts` (fixture `tests/fixtures/overpass_metro-network_2026-09-15.json`) → `metro-network.json`
- **Source** — **OSM Overpass API** — every `route=subway\|tram\|light_rail` relation tagged `network=Metrovalencia` or `operator=FGV`; platform polygons filtered out. Brand colours sourced from metrovalencia.es icon SVGs
- **Scope** — FGV also operates the TRAM d'Alacant, whose relations answer the `operator` clause and whose line refs collide with València's (L1–L5 and L9, measured 2026-09-15). Before the parser split them, the legend titled València lines with TRAM names and the snapshot carried Alicante's stations. `ambitoDeLaRelacion` keeps a relation only when its `network` is Metrovalencia, or it has none, and none of its geometry lies south of latitude 39.0 (between Dénia and Castelló). The snapshot's `ambito` block counts the relations queried, included, without a line ref, and excluded by reason and network; `tests/metro-network-ambito.test.ts` reds on anything out of scope in the published file
- **Surfaces** — Direction D StylizedMap `FullNetwork` layer: thin coloured polylines + small station dots across the whole region, plus a line-legend pill row

### Mapa de situación de «matrículas y móviles» (figura congelada de un reportaje)

- **Pipeline** — `npm run build:mapa-pliego` (`scripts/build-mapa-pliego.ts`) → `src/scraper/mapa-pliego.ts` (fixture `tests/fixtures/osm_matriculas-pliego_2026-10-18.json`, la respuesta a `--ql`) → bloque `mapa` de `reportajes/matriculas-y-moviles.json`. A mano, no en la nocturna: como toda cifra de un reportaje, se congela con la fecha de su consulta
- **Source** — **OSM Overpass API** — la relación 3774370 (Parc Natural del Túria), las tres calles junto a las que el pliego del expediente 98/2025 sitúa sus aparcamientos con cámaras (por su nombre OSM exacto, en `mapa-pliego-config.ts`), el Riu Túria, y los nodos de Porxinos y del pueblo
- **Scope** — dibuja la CALLE que nombra el pliego, nunca un pin donde creemos que está el aparcamiento. El build se niega a escribir si alguna calle cae dentro del parque (par-impar con los huecos), porque la pieza afirma lo contrario; la prueba comprueba además que `dentro` sí da «dentro» para el cauce
- **Surfaces** — `/reportajes/matriculas-y-moviles`, §03: Leaflet sobre el mapa base del sitio (ver abajo), cargado perezoso. El río y el pueblo del bloque no se dibujan: el mapa base ya los trae

### Metrovalencia GTFS static schedule (L9 + L2 at 4 local stations)

- **Pipeline** — `scrape-fgv-gtfs.ts` → `src/scraper/fgv-gtfs.ts` (parser, fixture `tests/fixtures/fgv-gtfs_2026-12-13/`) + `src/scraper/fgv-gtfs-eleccion.ts` (which feed) → `metro-schedule.json` (departures per station and timetable, and which timetable rules each date) + `metro-dia.json` (the trips of a normal week through those stations)
- **Source** — FGV's own feed, `metrovalencia.es/google_transit_feed/google_transit.zip`; the **MobilityDatabase mdb-1054** copy (`files.mobilitydatabase.org`) only if FGV's cannot be used. Until 2026-12-29 the adapter read an older address of that copy, last updated in November 2025, whose feed ended 2025-12-31. Read **date by date** from `calendar.txt` + `calendar_dates.txt`: sorting services into weekday/Saturday/Sunday dropped the Sunday one, which also runs on public holidays. A feed out of force is never written; with none usable the published file stays, and `check:cadence` warns 14 days before it expires
- **Surfaces** — Direction D topbar L9 chip (next scheduled departure) + StylizedMap `GtfsSchedulePopup` (both directions per line on click); `/datos`. No page draws `metro-dia.json` yet

### Municipal facts (area 57.5 km², 125 m alt., coords, INE/OSM/GeoNames/Commons cross-refs + images)

- **Pipeline** — `wikidata.ts` → `wikidata.json`
- **Source** — Wikidata `Special:EntityData/Q23701.json`
- **Surfaces** — `/datos` `WikidataCard` above the population chart

### Pleno agendas

- **Pipeline** — `pleno-agenda.ts` → `plenos-agendas.json`. `generatedAt` is the last pass in which the live source served the newest sessions, not the last time the script ran: with regmeet down the file ages, which is what `check:cadence`, `/datos` and `/departamentos` read. What the archive rescues is still merged, and the run's log says why the stamp held (`selloDeAgendas`)
- **Source** — each session's page on `regmeet.com` (aytoribarroja), whose `#tableOrdenDia` is the ORDEN DEL DÍA; the old `ribarroja.es` convocatorias still parse, for Wayback captures. Resolves department + expediente tuples. regmeet does not mark the part of each item, so the split into {resolutiva / informativa / ruegos} is read from the item's title, in Castilian and Valencian (`seccionPorTitulo`), and re-derived for every stored session on each run (`reclasificaSecciones`): only the newest sessions are fetched again, and the ones convened in Valencian are older
- **Surfaces** — `/plenos`: «El último pleno» on top, each item of the last session held as a plain label (`etiquetaDelPunto` in `src/scraper/etiqueta-llana.ts`, grouped by part in `src/scraper/en-breve-plenos.ts`), then «Los plenos del último año» (each earlier session of the last twelve months with its first two items to decide, the acta approval left out but counted, `sesionesDelUltimoAnio`), then the session table and the area breakdown. `/plenos/:id`: the «Resumen» tab opens with the same plain-label card for that session (`src/components/plenos/OrdenDelDiaEnBreve.jsx`) and names the source words its titles carry (`vocabularioDelOrdenDelDia`), each with its glossary entry; the «Orden del día» tab keeps the literal titles, with the part of each item as a pill. The department counts also feed `/departamentos`, `/cargos/:slug` and the landing
- **Cited by** — `subir-veredicto --evidencia <session link> --punto <n>` (since 2026-10-10): a signed raise may cite one agenda item as evidence (kind `agenda`, corpus `plenos-agendas`). The row is written from the record — session, date, part and the item's whole title — and never says «aprobado»; a later session cannot support an earlier statement, and with a figure in the statement no agenda row reaches `verificado` (`comprobarRegistrosConLaDeclaracion` in `src/scraper/subida-firmada.ts`)

### Pleno actas (signed minutes, regmeet «Documentos» tab)

- **Pipeline** — `scripts/scrape-pleno-actas.ts` → `regmeet-documentos.ts` (`parseRegmeetDocumentos`, `clasificarDocumento`) → `pleno-actas.json`; the text goes to the gitignored `.cache/pleno-actas/<plenoId>.txt` (`pdftotext`, no `-layout`) and is never published, because an acta names every councillor and private persons
- **Source** — the «Documentos» tab of each session page on `regmeet.com` (aytoribarroja), where the council publishes the signed actas. A PDF counts as an acta by its text («ACTA SESIÓN …» with the session's date), never by its link label (an internal code). regmeet blocks GitHub runners, so the only refresh is `scrape-ci-blocked.sh`. Each daily pass is incremental (`tocaPedir` in `src/scraper/pleno-actas-pasada.ts`): the 6 newest sessions, any whose acta text is missing from `.cache`, and a rotating window of 8 of the rest; the others are kept without a request, so the whole archive is re-read within 8 days, the age `check:cadence` allows the file. Fetching all ~63 sessions daily made regmeet refuse the connection (ECONNREFUSED) mid-pass from 2026-10-16. `-- --completo` forces a full pass
- **Outputs** — `pleno-actas.json`: per session the PDF URL, label, upload date, page count (`pdfinfo`; null if unknown, never 0) and the PDF's `sha256Short`. No text. `stats` reports con acta / sin documentos / sólo otros / fecha no coincide / fallidas / sin intentar / conservadas (not due today) separately
- **Surfaces** — ninguna todavía; la usa check:votos-acta (`scripts/check-votos-acta.ts` over `acta-votos.ts` + `cotejo-votos-acta.ts`), which compares every published per-bloc tally in `pleno-votes.json` against the acta's vote on the merits (fondo, never the urgency vote) and only reports. It also prints, per acta, the agenda items with neither a vote read nor a reason for none, and the vote-like passages no read clause covers (`completitudActa`): places for a person to look, not proof that an acta is complete, and they never change the exit code

### Pleno videos (two sources)

- **Pipelines** — `scripts/scrape-pleno-videos.ts` → `pleno-videos.ts` → `pleno-videos.json` (the channel), and `scripts/scrape-pleno-videos-regmeet.ts` → `regmeet-video.ts` (`parseRegmeetVideo`) + `pleno-videos-regmeet-pasada.ts` → `pleno-videos-regmeet.json` (the session pages). They are joined at read time by `pleno-video-fuentes.ts` (`videoDeSesion`), never merged into one file
- **Sources** — `canal`: the council's YouTube channel through `yt-dlp --flat-playlist`, a window over its latest uploads, matched to a session by the date its title writes (Valencian or Spanish, in the title's original language since PR #448; a title with no day or no year stays undated and tied to no session); a session's video drops out when the channel uploads other things. `regmeet`: the hidden `#videoId` that each session page on `regmeet.com` hands its own YouTube player, so it is tied to the session and does not age out. **It makes no request of its own**: it reads the session pages `scrape:pleno-actas` already downloads (the 6 newest and a rotating window, the whole archive within 8 days) and saves to the gitignored `.cache/regmeet-sesiones/` (`scripts/lib/regmeet-paginas.ts`), so it runs right after that pass in `scrape-ci-blocked.sh`. Measured on 2026-10-27: a pass of its own over the 63 pages read 20 before regmeet reset the connection and refused it for about an hour, and the actas and agenda passes already spend that budget every morning
- **Outputs** — `pleno-videos-regmeet.json`: one row per session read, `lectura` `con-video` or `sin-video` with the day its page was downloaded (`comprobadoEl`, the cached file's date); `generatedAt` is the download time of the newest page read, not the run's, so the file ages if the actas pass stops fetching. A page without the marker (`sin-marcador`) or with one that is not a YouTube video (`ilegible`) writes no row and keeps the previous one: a session with no row has not been read, which is not «sin vídeo». A video that was there and is gone is kept and reported (`desaparecidos`); one that changed is written and reported (`cambiados`). `stats` reports each outcome, plus the sessions with no cached page yet — those that keep an earlier row and those never read — separately
- **Disagreements** — when both sources speak of a session and differ (`otro-video`, `otra-fecha`, `otra-sesion`), neither wins: `/plenos/:id` shows no video, `resolve-pleno-video.ts` refuses to transcribe, and `check:relations` reports it as `video-fuentes` (error, so it reaches `monitor:health`; `--soft` in the nightly)
- **Transcription** — the backlog (`hallazgos-pipeline.sh`, `transcribe-pleno-batch-list.mjs`, `resolve-pleno-video.ts`, the health counts) reads the channel only. A video only regmeet has is shown, not transcribed: transcribing another session publishes new statements, and that is the operator's decision
- **Surfaces** — `/plenos/:id` «Ver vídeo» (`indexVideosByPleno`), the landing's in-session pulse (channel only), `findings-crosschecked-video`

### Open job vacancies

- **Pipeline** — `empleo.ts` → `empleo.json`
- **Source** — **portalemp** SaaS at `ribaocupacio.portalemp.com` — the Riba-roja municipal employment agency (Agència de Col·locació · ADL). The offer list loads via an AJAX POST guarded by OWASP CSRFProtector: GET for the `CSRFPTOKEN` cookie → POST `ofertas.html?acc=tableData` echoing that token in a same-named field → HTML `<table>` fragment; then a plain GET per `?fo=<id>` for the server-rendered detail "ficha". Comarca-wide (agency brokers jobs beyond the town), so NOT municipality-filtered — each row carries an `inRibaRoja` flag (RIBA_ROJA_ALIASES) for the client toggle. Best-effort in `scrape-all.sh`; also emits an RSS 2.0 feed `empleo-rss.xml` (`src/scraper/empleo-rss.ts`, 60 newest)
- **Surfaces** — `/empleo` (filter-reactive stats + charts + opt-in municipality map + filters + pagination + rich cards + RSS link) · `/empleo/:id` (ficha) · landing `EmpleoBlockD` (closing-soon teaser in the editorial column) · `/datos` catalog

### Promises — PSOE / PP / VOX / Compromís

- **Pipeline** — **human-curated** · `promises.ts` validates the schema
- **Source** — Hand-seeded from press citations (`press.json`) + real pleno votes + budget/tender snapshots. Every record has verbatim quote + source URL + publisher + ISO date
- **Surfaces** — `/promesas`, `/` landing editorial column (`PromesasBlockD`), `/metodologia`, `/aviso-legal`
- **Deadline (`dueBy`)** — set only by `npm run corregir-promesa -- plazo <id> <YYYY-MM-DD|YYYY-MM> --fuente "<verbatim fragment of the quote>" --motivo "<…>" --editor "<person>" [--dry-run]`, cleared by `quitar-plazo <id>`. A month publishes as its last day (rule `fin-de-mes`). The validator requires `dueBySource` (≥20 chars, an exact substring of the published `quote`), a real day no earlier than `madeAt`, and a chained, signed `dueByLog` whose last entry is the published deadline; setting needs a person (`rechazoDeFirma`), clearing only rejects the hole (`rechazoDeMarcador`). Both refuse during the LOREG freeze. Read by `/departamentos` («Plazos vencidos»).

### Promise suggestions (inference layer)

- **Pipeline** — `promise-inference.ts` → `promise-suggestions.json`
- **Source** — Scans `press.json` + `plenos-agendas.json` for keyword matches; light Spanish stemmer; conservative enum (never `inviable`, never publishes `cumplida`/`no-ejecutada` automatically)
- **Surfaces** — `/promesas` — "propuesta automática · pendiente de revisión humana" block under each card

### Third-party fact-checks (Newtral, Maldita, EFE Verifica, AFP Factual, …)

- **Pipeline** — `factcheck.ts` → `factcheck.json`
- **Source** — Two sources merged via `mergeFactCheckRows`: (1) Google Fact Check Tools API `factchecktools.googleapis.com/v1alpha1/claims:search` queried with `"Riba-roja de Túria"` (`languageCode=es`) — requires `GOOGLE_FACT_CHECK_API_KEY` (free tier; skipped gracefully when absent); (2) Maldita.es + Newtral RSS feeds (`parseFactcheckRss`) filtered to items mentioning Riba-roja, category-mapped onto our `ClaimVerdict` enum. The press verifier cross-references every press claim against the merged index and emits `kind:'factcheck'` evidence rows when a published fact-check matches by token overlap; sin-datos verdicts are upgraded to the fact-checker consensus.
- **Surfaces** — `/laboratorio/prensa` — "Verificaciones externas" widget in the dashboard rail · per-claim cross-check row when an external fact-check matches. It lands in a press finding's `crossChecked[]`, never `contradiction[]`, even when the fact-checker's rating is "Falso": the directional judgement is theirs, our match is token overlap, and `contradiction[]` gates `severity: critical` about a named outlet.

### EU TED tenders (Tenders Electronic Daily, 54+ notices for Riba-roja)

- **Pipeline** — `tenders-ted.ts` → `tenders-ted.json`
- **Source** — TED v3 API at `api.ted.europa.eu/v3/notices/search`. Free, no auth. Expert-query syntax: `buyer-name~"Riba-roja"`. Catches contracts above the EU threshold (~€143k for supplies/services in 2026), NextGenerationEU + DANA recovery spending that PLACSP publishes late or routes via national funding lines. `asTenderRow()` projects each row onto the same `TenderRow` shape the verifier uses, so `[...local.contracts, ...ted.items]` merges cleanly in the amount-based cross-ref.
- **Surfaces** — `/laboratorio/prensa` — surfaces as `kind:'tender'` evidence rows on press findings whose amount + buyer-name match a TED notice. Auto-upgrades sin-datos → verificado when matched.

### BOE (Boletín Oficial del Estado)

- **Pipeline** — `boe.ts` → `boe.json`
- **Source** — Walks the last 30 days of the open-data sumario JSON at `boe.es/datosabiertos/api/boe/sumario/{YYYYMMDD}`. Free, no auth. Filters each item's titulo to those mentioning Riba-roja / Ribarroja. Catches convenios, expropiaciones, subvenciones nominativas, sanciones — actos administrativos PLACSP misses. Defensive parser: `epigrafe` and `item` can each be single object OR array.
- **Surfaces** — `/laboratorio/prensa` — press verifier's `applyBoeCrossRef` requires the press claim to contain an acto-administrativo trigger word (ordenanza / decreto / resolución / convenio / expropiación / sanción / plan general / subvención) AND token-overlap with a BOE titulo. Sin-datos → verificado on match. `kind:'boe'` evidence row.

### Catastro (OVC cadastre)

- **Pipeline** — **curator-only** · `catastro.ts` lookup helper, no snapshot file
- **Source** — Wraps `ovc.catastro.meh.es/.../Consulta_DNPLOC` (by address) and `Consulta_DNPRC` (by RefCat). Free, no auth. WCF stack is brittle (returns HTML help pages on malformed queries; municipio spellings vary "RIBA-ROJA DE TURIA" / "RIBARROJA"); the helper never auto-feeds the verifier — libel discipline keeps the human in the loop.
- **Surfaces** — Curator CLI `npm run lookup-catastro` (stdout-only). Used when investigating a press claim that names a specific address or RefCat.

### Press link rot + Wayback archival index

- **Pipeline** — **derived** · `audit-press-links.ts` → `press-link-rot.json`
- **Source** — Daily job. HEAD-checks every unique `articleUrl` in `press-claims-suggestions.json`, calls Wayback's Availability API to find an existing snapshot, optionally Save Page Now for dead/forced URLs — only when the lookup ANSWERED that none exists, never when it was refused. **A Wayback copy does not vanish, and the snapshot used to say it did**: measured on 2026-09-20 over the last fourteen runs, most of the URLs that showed a copy in some run «lost» it in a later one and got it back afterwards — on `/promesas`, a citation's archived-copy link blinking from one day to the next, and a `stats.archived` that wandered over the same URL set. The API fails to report a copy in two ways, both seen that day: it refuses the lookup (429), or it answers a clean 200 with `archived_snapshots: {}` for a URL that has a capture. So the copy an earlier run found is kept until a lookup finds another (`archiveCarried: true`), no save is spent on a page that has one, each row says what Wayback answered today (`archiveLookup: found\|saved\|none\|failed` — `failed` is «could not look», never «no copy»), and `stats` counts `archivedCarried`, `lookupNone` and `lookupFailed` beside `archived`: a low `archived` with a high `lookupFailed` is «could not look today», not «few copies». The limit: a capture Wayback has since excluded keeps being linked, and nothing checks those links yet. Writes `{articleUrl, status: alive\|dead\|error, archivedUrl, archivedAt, archiveLookup, archiveCarried?, checkedAt, …}`. Chained nightly after `auto-curate-press`.
- **Surfaces** — `/laboratorio/prensa` — each press card shows "🔗 Wayback ↗" when a snapshot exists; "Ver original" link flips to red ⚠︎ when status='dead' so curators cite the snapshot instead.

### Press finding corrections log

- **Pipeline** — **human-curated** · `correct-press-finding.ts` CLI · embedded inside `press-findings.json`
- **Source** — Per-correction record `{field: title\|summary\|severity, original, corrected, reason ≥20 chars, editor, correctedAt ISO}` appended to `PressFinding.corrections[]`. CLI re-validates the whole snapshot before writing — invariants like ≥10-char title / ≥40-char summary stay intact. IFCN signatory pillar #5 (open corrections policy).
- **Surfaces** — `/laboratorio/prensa` — collapsible "Bitácora de correcciones" expander on each finding card with strike-through diff.

### Pleno finding corrections log

- **Pipeline** — **human-curated** · `correct-pleno-finding.ts` CLI · embedded inside `pleno-findings.json`
- **Source** — Same shape as press corrections. Same IFCN-compliant trail for the editorial findings auto-curated from pleno transcripts.
- **Signer** — before reading anything, every mode refuses as `--editor` the hole of an unfilled prepared command: `<…>`, a word of the marker list, or no letter at all (the exception queue composes `"<nombre y apellidos>"`, the support and re-anchoring queues `"<tu nombre>"`, `check:summary-gate` and `downgrade-verdict` print `"…"`). Only the hole — the operator signs `--field`/`--redact`/`--remove` with the role account `civicpulse-curator`, and that convention stays; `--amend-reason` additionally requires a person. `retract-finding`, `reclassify-claim` and a plain `downgrade-verdict` (no `--amend-reason`, no `--literal-no-dicho`) run the same check, `rechazoDeMarcador` in `src/scraper/firma-de-persona.ts`. So, since 2026-10-05, do nine more CLIs, still accepting the role account: `reanchor-claim` (its queue composes `"<tu nombre>"`), `retract-vote` (the `pleno-votes.ts` validator asks for `--unretract … --editor "…"`), `review:finding-exception --reviewer` (the exception queue composes `"<nombre y apellidos>"`; its usage line prints the queue's own short holes, so a copied `--note` fails the 20-char floor), and `correct-press-finding`, `corregir-promesa`, `correct-indicador`, `retract-indicador`, `correct-journalist-report` and `repoint-source-url`, whose only hole is their own usage line — the last never stores its signer, but an unfilled command still does not run. Since 2026-10-06, so do the promotions — `promote-claim`, `promote-place`, `promote-relation`, `promote-report`, `promote-indicador` and `promote-social`, on `--curator` — plus `entity-alias` and `journalist:archive` on `--curator` and `override-speaker-assignment` on `--by`, still accepting the role account and each CLI's own default (`civicpulse-curator`; `curator` in `entity-alias`). A promotion publishes and is tier C, so one signed with the hole published the hole as its curator (`editado por <name>` on `/hallazgos`). Their hole is their own usage line, which `suggest:place-geocode`, `suggest:officials-social` and the `draft:indicadores` queue print too; `override-speaker-assignment` never publishes its signer (`pleno-speakers/` is outside `public/`), but an unfilled command still does not run. `reconcile:attribution` takes no signer: it signs its retractions with its own constant through `correct-pleno-finding`, which runs the check. Since 2026-10-11, so do `promote-area-fit` and `backfill:self-declared` on `--curator`, in every mode the flag appears in, still accepting the role account. The first signs the area-fit rows and avisos on `/cargos/:slug` — legally material — whose validator asks only that `curatedBy` be non-empty, and the local `/curator` dashboard passes it whatever is typed; its hole is its usage line, `"<nombre>"`. The second signs the line it appends to the served `curatorNotes` of `journalist-reports.json`; its usage line prints no hole. `tests/firma-sin-rellenar-cli.test.ts` runs each one.
- **Amending a row's reason** — `--amend-reason <i>` replaces `corrections[i].reason` and records the change on that same row as `reasonAmendments[]` (`previous` = `motivo · sha256:…` digest of the replaced reason, never its text · `reason` ≥20 · `editor` must name a person, checked by `src/scraper/firma-de-persona.ts` · `amendedAt`). No row is appended and the row keeps its own `editor`/`correctedAt`. The validator rejects a role account or a process as the signer and preserves the key on every rewrite; the CLI refuses a new text that reproduces a withheld literal (`tramosRetenidosEn`). `--dry-run` validates and prints without writing. Rationale: the ENMIENDA DEL MOTIVO block in `src/scraper/pleno-finding.ts`.
- **Surfaces** — `/hallazgos` and `/hallazgos/:id` — collapsible "Bitácora de correcciones" expander on each `FindingDetailCard`; an amended reason says so in text ("Motivo (enmendado el …)") with each amendment's date, signer, reason and digest.

### Provenance of every published verbatim (which transcript, and what the gate says)

- **Pipeline** — **derived** · `compute-finding-quote-provenance.ts` → `src/scraper/quote-provenance.ts` (+ `quote-contrast.ts`) → `finding-quote-provenance.json` → `useFindingQuoteProvenance.js`
- **Source** — `pleno-findings.json` × the transcript corpus (`pleno-transcripts/` and `pleno-transcripts/superseded/`). Four states per quote, keyed by finding id + quote index: `en-vigente` (matches the current transcript), `solo-en-sustituida` (matches only the pre-re-transcription text, and the current file has no fewer words — so the absence is degraded ASR, not missing coverage), `sin-determinar` (cannot tell: no current transcript, or the current one has FEWER words than the one it replaced), `transcripcion-dudosa` (the current audio transcript fails `assessTranscriptSanity`, so nothing is checked against it; since 2026-11-24, and the same state is stamped on served declarations; the fix is re-transcribing, so the re-anchoring queue skips it). A quote in **neither** transcript gets no label at all — the pass refuses to write, because that is the fabrication question and `check:finding-quotes` owns it.
- **Why derived, not curated** — the status is a fact about two files on disk. Writing it into `pleno-findings.json` would need dozens of curated corrections for something no human judged. Nothing here writes the findings snapshot; the only writer stays `npm run correct-pleno-finding`.
- **Matcher** — one, shared: `src/scraper/quote-match.ts`. And one classifier: `check:finding-quotes` re-derives through the same `classifyQuoteProvenance` and **exits 1 when the committed snapshot disagrees**, so a marker on the page cannot go stale silently. `check:relations` carries `findings-quote-provenance` so the count stays visible in the routine report.
- **Origin, not in the file** — `/metodologia#citas-transcripcion` says these quotes come from the automatic transcript and not from an acta, and acta text sits in the same directory with the same line shape, so the matcher cannot tell them apart. `origenDeCita` asks `transcriptKind` about the file the quote was actually found in (a session's superseded file can be the acta while its current one is audio). `acta` and `unknown` make `check:finding-quotes` exit 1, and `origenSanityFailure` refuses a pass whose detector recognises no acta in the whole corpus, which is what an «everything is audio» bug would look like. There is no baseline, because the sentence says «the quotes», not «the new quotes». `check:corpus` ignores that script's exit code, so `corpus-delta.ts` reads `fueraDeAudio` from its JSON; and because a nightly soft failure only reaches the log, `monitor:health` runs the gate directly. To allow an acta quote, change `/metodologia` first, then `ORIGEN_PUBLICABLE`.
- **Second axis, same file** — `gate` per quote: what `src/scraper/claim-public-gate.ts` would do with the claim behind the verbatim, in the gate's own `shown`/`toggle`/`hidden` vocabulary. The gate governs `/plenos`; `/hallazgos` never consulted it, and it would hide a large share of what that page quotes — every hidden one an `acusacion_publica` the verifier could not ground. (Hasta el 27-08-2026: desde entonces `/hallazgos` también la obedece y pinta la retenida como el hueco «Literal retenido» — `citaRetenida`.) Read from `mergeVerified(pleno-claims-verified-base.json, pleno-claims-overlay.json)` through `scripts/lib/verified-corpus.ts`: **the base alone gives the opposite answer** for most quotes, so the pass counts how many were decided on an overlay verdict and refuses to write when the overlay had entries and reached none of them. Nothing re-derives a verdict; `classifyClaimVisibility` decides and this records.
- **Re-anchoring** — `npm run triage:quote-reanchor` → `editorial/quote-reanchor-queue.json` (gitignored, never under `public/`), surfaced in `/curator`. It **proposes passages and selects none**; a curator applies the change with `npm run correct-pleno-finding -- <id> --field quote.<i>.text`.
- **El sumario al lado de una cita retenida** — `npm run triage:finding-exception` → `editorial/finding-exception-queue.json` (gitignored, nunca bajo `public/`), en `/curator`. Una fila por ficha con al menos una cita cuyo literal retiene la puerta, elegida con el predicado de la página (`citaRetenida`, `src/lib/cita-retenida.js`), y una pregunta: **¿dice el sumario, con otras palabras, lo que la cita retenida no puede decir?** Es la paráfrasis que `check:summary-gate` y la criba de 40 caracteres (`TRAMO_MINIMO_EN_CARACTERES`) dejan a una persona a propósito. Hasta el 30-09-2026 preguntaba si cada ficha sin ninguna cita mostrable «merecía la excepción»: desde el 27-08 la respuesta no cambiaba nada de la página, y el filtro encolaba casi todas las fichas. **Presenta la evidencia y no elige** (`decision` es siempre `null`); cada fila trae compuestas las cuatro respuestas, que firma una persona en su terminal y ninguna se ejecuta desde la cola: mantener (`npm run review:finding-exception`, atada a la huella del sumario, así que un sumario editado vuelve a la cola), corregir el sumario (`npm run correct-pleno-finding -- <id> --redact summary`, que no deja legible el sumario viejo en la bitácora pública), `npm run reclassify-claim` si la cita no era una acusación, y `npm run retract-finding`. El registro de revisiones pasó a la v2 con la pregunta: las «keep» de la v1 quedan en `anteriores` y no cuentan. `check:relations` lleva `findings-quote-contrast`, que vuelve a derivar de la salida viva del verificador el veredicto de la puerta de cada cita y se pone en rojo cuando la marca publicada deja de coincidir.
- **Surfaces** — `/hallazgos`, `/hallazgos/:id` and `/plenos/:id` (per-quote chips + per-card note, shared `QuoteProvenanceMark`/`QuoteProvenanceNote` in `PlenoFindings.jsx`; a quote can carry one mark from each axis and renders both), and the published editorial contract at `/metodologia#citas-transcripcion` and `/metodologia#citas-contraste`.

### Editorial findings as ClaimReview JSON-LD

- **Pipeline** — **published** · `src/components/ClaimReviewJsonLd.jsx`
- **Source** — Every press + pleno finding card embeds a `<script type="application/ld+json">` payload conforming to schema.org/ClaimReview. Two builders: `_buildPayload` (press — itemReviewed.appearance points at outlets) and `_buildPlenoPayload` (pleno — itemReviewed.appearance points at the council session). Severity maps to a 1-5 reviewRating.
- **Surfaces** — `/laboratorio/prensa`, `/hallazgos` and `/hallazgos/:id` (the review's `url` is the finding's own page). Lets Google's Rich Results Test recognise us as a fact-check publisher — same standard the Fact Check Tools API indexes (we both consume + publish).

### CTBG resoluciones (state-level, 10,551 rows, 12 yearly sheets)

- **Pipeline** — `ctbg.ts` → `ctbg.json`
- **Source** — MinHac **CTBG** official XLSX; parser flattens sheets + filters by orthographic variants of Riba-roja/Ribarroja de Túria with Ebro-dam disambiguation
- **Surfaces** — `/quejas` `CtbgCard` — honest "0 matches" surface when nothing hits

### Sindicatura de Comptes CV fiscalización reports (ex-post audit court)

- **Pipeline** — `sindicatura.ts` (+ `sindicatura-findings.ts`) → `sindicatura.json`
- **Source** — **Sindicatura de Comptes CV** `/informes` search (`text=Riba-roja de Túria&type=full`, indexes PDF content). Parser classifies each result row: `dedicated` (TITLE names the town) vs `sectoral` (Riba-roja inside a local-entities sweep, `isLocalEntityReport` filter). The CLI also **pdf-parses** the dedicated "control interno" report into structured findings — the 27 numbered _salvedades_ grouped by area + the 5 recomendaciones (`parseAuditFindings`) — and pulls Riba-roja's **art. 218 rendition row** (En plazo / ACR _acuerdos contrarios a reparos_ / OFP / AI) from the annual control-interno EELL report (`parseControlInternoArt218`, the freshest signal). curl-reachable (unlike PLACSP).
- **Surfaces** — `/quejas` `SindicaturaCard` — the ex-post audit pillar next to Síndic + CTBG; art. 218 status box (freshest), dedicated audits with a "27 deficiencias" expander, sectoral in a collapsible

### Síndic de Greuges CV — índice de expedientes (scraped)

- **Pipeline** — `scripts/scrape-sindic-expedientes.ts` → `src/scraper/sindic-expedientes.ts` → `sindic-expedientes.json`
- **Source** — `POST https://www.elsindic.com/wp-admin/admin-ajax.php?action=buscador_expedientes_elastic_search`, el buscador Elasticsearch de `/actuaciones/`. Un solo campo `params` con JSON; devuelve HTML. El `robots.txt` del organismo lo permite explícitamente (`Allow: /wp-admin/admin-ajax.php`). **Dos ejes que NO se suman**: texto `"Riba-roja"` (todo lo que menciona el municipio) y facet `poblacion` (expedientes cuyo QUEJOSO vive aquí — **no** la administración reclamada: de sus 16 filas una va contra el Ayuntamiento de València). La puerta es el campo `Administración`, y reparte en «contra el Ayuntamiento» / «vecinos ante otras administraciones» / menciones descartadas. Materia, asunto y el título de cada resolución se transcriben **verbatim**: el vocabulario del Síndic (20 materias) no se recodifica al nuestro (15), porque «Servicios públicos y medio ambiente» es una suya y dos nuestras y el resto acabaría en `otros`. Se raspa en blando en la nocturna y en firme en `scrape-ci-blocked.sh` — la accesibilidad desde un runner de GitHub está sin medir
- **Surfaces** — `/quejas` `SindicCard` (las dos listas, separadas y con su nota de cobertura) and the «¿Y si no contestan?» card of the plain reading (`sindicEnBreve` in `src/scraper/en-breve-quejas.ts`: the count of expedientes and the first year) · `/datos` · `/lab-health`

### Síndic de Greuges CV resoluciones (curated)

- **Pipeline** — **human-curated** · `sindic.ts` schema validator
- **Source** — Added via `npm run sindic:add` after a curator READS the resolución PDF. La división con el índice de arriba es la que importa: aquél transcribe un registro público sin emitir juicio y puede ser automático; una ficha de aquí lleva el `resumen` **verbatim** y un `sentido` que alguien ha decidido, y eso no lo escribe un cron. El `id` se **deriva** del expediente + el documento del PDF (`idResolucion`) y el validador comprueba la derivación: `sindic-<expediente>` colisionaba entre las dos resoluciones de un mismo expediente
- **Surfaces** — `/quejas` `SindicCard`, contadas aparte de los expedientes del índice para que un 0 firmado nunca se lea como «no hay nada», and the «¿Y si no contestan?» card, where «se dirigió al Ayuntamiento» counts these fichas and never the index's resolutions (one of those goes to the Conselleria)
- **El índice es un suelo, no un techo** — la cifra de resoluciones de consideraciones de `/quejas` es la UNIÓN por PDF de lo que el buscador lista y lo que una ficha firmada cita (`src/lib/sindic-consideraciones.js`), no el bloque `stats` del índice. El 18-09-2026 el Síndic reindexó tres expedientes: durante unas horas su buscador declaró menos resultados y la página publicó más fichas que resoluciones; después uno volvió listando sólo su cierre. Una ficha cotejada cada noche contra su PDF (`check:sindic-fichas`) es conocimiento que el índice no puede restar, y cuando el buscador deja de listar una, la tarjeta lo dice con el número de expediente.

### Ciudad con IA (what a model did with the same money)

- **Pipeline** — `ciudad:pasadas` (private runs in `editorial/ciudad-gemela/pasadas/`) →
  `src/scraper/reparto-publica.ts` → `build:ciudad-ia` → `ciudad-ia.json` (what the page
  reads) and `ciudad-ia-pasadas.json` (every run: amounts and reason codes, no sentences).
  By hand; no scheduled job writes them.
- **Sources** — `ejecucion-programas.json` (Hacienda) for the money shared out, frozen inside
  the download; the model's answers; the median share of similar councils, unnamed.
- **Sentences** — published only with a person's signature over the exact sheet
  (`ciudad:firma`). Code withholds the ones it marks.
- **Check** — `check:ciudad-ia` rebuilds every figure from the two public files and says what
  it cannot rebuild from them.
- **Surfaces** — `/laboratorio/ciudad?ciudad=ia`, `/metodologia#ciudad-ia`, behind
  `VITE_ENABLE_CIUDAD_IA`. Not in `/datos`: the build drops both files when the flag is off
  and during the electoral freeze (`retirarCiudadIaEnDist`).

### Ciudad gemela, un día (timetables of buses, cleaning and centres)

- **Pipeline** — `scripts/lib/ciudad/horarios.ts`, copied by hand from posters and official
  pages → `build:ciudad-horarios` → `ciudad-dia/horarios.json`; `-- --osm` fetches the routes,
  stops and area names again → `ciudad-dia/recorridos.json` (ODbL, metres). The metro is
  `metro-dia.json`, from the same GTFS run as the landing's timetable.
- **Sources** — the council, ATMV, the schools' own pages, the Generalitat, the Consorcio
  Valencia Interior and OpenStreetMap. Every row points to its source, with the day it was
  copied and either the literal that must still be there or the hash of the document.
- **Check** — `check:ciudad-horarios` opens every source again: `coincide`, `cambiado`,
  `caducado`, `sin comprobar`. In `monitor:health`, from the maintainer's computer, because the
  council's site refuses GitHub.
- **Expiry** — a row past its `hasta` is neither drawn nor listed as an hour; the page says until
  when it applied. The metro does the same.
- **Left out on purpose** — police shifts and patrols, health staffing, school bus stops and
  their times, names of employees. The crowd at the schools is illustration, at the hours each
  school publishes; no file has a stop, line or time for a school bus.
- **Surfaces** — `/laboratorio/ciudad?ciudad=dia`, `/metodologia#ciudad-dia`, `/datos`. It would
  stay if `frozenUntil` were set (unused today): it has no money and names nobody.

### Quejas ciudadanas (Telegram-captured, SQLite-backed)

- **Pipeline** — **bot-owned** · `bot/src/services/snapshot.ts`
- **Source** — The bot runs on **Fly.io** (`munigraph-ribarroja`, webhook mode) and serves its own snapshot at `/export/quejas.json` behind `EXPORT_TOKEN`; `pull-quejas.yml` fetches it daily at 04:00 UTC. `npm run export` is the local equivalent, writing from whatever SQLite is on the host — useful in development, not the production path. Payload is Open311 GeoReport v2-flavoured; only non-PII fields are published
- **Surfaces** — `/quejas` feed + heatmap · `/quejas/dashboard` analytics (incl. «Quejas por responsable político») · `/quejas/:id` detail view · `/cargos` QuejaBadge · `/cargos/:slug` ficha. Las tres cifras de respuesta (resueltas · pendientes · silencios) salen por `src/lib/reloj-lpacap.js` en las tres superficies que las ponen al lado de un nombre: sin registro no hay reloj LPACAP, así que enseñan «—» con su motivo
- **Días inhábiles de la sede** — `FESTIVOS_DE_LA_SEDE` en `src/scraper/queja-router.ts`: curado a mano, por PR, un año cada vez y cada día con la disposición que lo declara (BOE para los nacionales, DOGV para los autonómicos y las fiestas locales de Riba-roja); `problemasDelCalendario` lo valida en la suite. Vive en código y no en `public/data` porque el bot lo usa para decidir el silencio y su despliegue sólo mira lo que `bot/src` importa directamente (`tests/bot-despliegue.test.js`). `relojDelPlazo` prorroga con él el último día inhábil de un plazo (art. 30.5 LPACAP); un año que falta, o que no pasa el validador, **no** es un año sin festivos: el plazo que acaba en él sale `sin-calendario` — la ficha da el día nominal «o el primer día hábil siguiente» sin contar días, el panel lo marca «Sin calendario» y el bot no lo pasa a silencio (`sinCalendario` en el cron). Añade el año siguiente cuando el DOGV publique sus fiestas locales (el 18-11-2024 las de 2025, el 14-11-2025 las de 2026, el 4-12-2026 las de 2027): el `/health` del bot se pone degradado a 30 días del día nominal más próximo que caiga en un año sin tabla (`AVISO_SIN_CALENDARIO_DIAS`, `plazosSinCalendario` en el cron) y `ops-alarm.yml` sale en rojo; `/metodologia#camino-de-una-queja` pinta la tabla desde el código

### Queja responses (curated, right-of-reply)

- **Pipeline** — **human-curated** · `apply-queja-response.ts` validator
- **Source** — Added via `npm run queja-reply` after receiving an official reply via the `.github/ISSUE_TEMPLATE/queja-response.yml` form
- **Surfaces** — `/quejas/:id` verbatim response card under the timeline

### Sociedades mercantiles (BORME · fichas societarias de adjudicatarias)

- **Pipeline** — `borme.ts` (parser puro) + `borme-fetch.ts` → `.cache/borme/`
  → **curado a mano** en `sociedades.json`, validado por `sociedades.ts`
- **Source** — **API de datos abiertos del BOE**, que sí sirve BORME:

  ```
  GET boe.es/datosabiertos/api/borme/sumario/YYYYMMDD
    → data.sumario.diario[].seccion[codigo=A].item[]   (una por provincia)
    → item.url_html  →  boe.es/diario_borme/txt.php?id=BORME-A-…
  ```

  Esto **deroga una limitación declarada**: la skill `biografia-concejal` decía
  que no había camino («buscar/borme.php 404, libreborme tras Cloudflare»), y
  llevaba tiempo sin ser cierto. Una limitación caduca hace que nadie vuelva a
  intentarlo, que es el peor efecto posible de documentar un muro.

- **NO es un adaptador nocturno.** `npm run scrape:borme --desde --hasta
--provincia --empresa` es una herramienta de reportaje: escribe a `.cache/`,
  nunca a `public/data/`, y no entra en `scrape-all.sh`. Un barrido de BORME
  cada noche contra el BOE sería justo lo contrario de la regla de scrapers
  educados.
- **Cada dato lleva su cita literal del anuncio y su URL**; el validador exige
  `cita` de ≥25 caracteres y un bloque `limites` no vacío. Los agregadores
  (axesor, einforma, infoempresa) sirven para orientar la búsqueda y **no se
  citan jamás**: una paráfrasis del resumen de un modelo se coló como cita y la
  cazó `revisar-borrador`, no una comprobación.
- **Dos gramáticas que costaron datos**: el sumario **colapsa a objeto** las
  colecciones de un solo elemento (tiró dos días de barrido con «object is not
  iterable»), y tres variantes de «Datos registrales» devolvían **null en
  silencio** — prefijo tomo/folio, punto suelto, inscripción con letra— dejando
  3 de 20 anuncios sin identificador citable. El test que las caza recorre
  **todos** los anuncios y exige que ninguno quede sin leer.
- **Surfaces** — ficha societaria en `/reportajes/coste-efectivo`

### Pleno votes (curated, one citation per claim)

- **Pipeline** — **human-curated** · `pleno-votes.ts` schema validator
- **Source** — Added via `npm run pleno-vote` or the `.github/ISSUE_TEMPLATE/pleno-vote.yml` form ingested by `ingest-pleno-votes.yml`. Misattribution is a libel risk, so the schema enforces a verbatim ≥20 char title + per-bloc tuples with duplicate-bloc detection
- **Provenance is per claim, not per row.** A vote asserts two facts with two
  different sources, and `provenance.outcome` / `provenance.breakdown` cite them
  separately. `VOTE_SOURCE_KINDS` records what each kind of source actually
  publishes, and `BREAKDOWN_SOURCE_KINDS` is derived from it: regmeet publishes
  the orden del día and the result and **no per-bloc tally**, so the validator
  refuses a breakdown attributed to it. Until 2026-08-05 every row carried one
  `sourceUrl`, on all 17 of them regmeet, while the tallies came off an uncited
  Whisper transcript — `check:citations` could not see it because the URL
  resolves, it just does not carry half the claim. Read-side twins:
  `check:relations` → `votes-breakdown-source` (error) and
  `votes-breakdown-verified` (warn, currently red for every unverified row).
  One-shot migration: `scripts/migrate-vote-provenance.ts`
- **«verificado» means cotejado against an INDEPENDENT document.** A ref marked
  `verificado` must carry a verbatim quote, a curator signature and
  `verifiedAgainst` — the citation it was checked against — and
  `isIndependentVerificationSource` refuses a same-kind document whatever its
  URL (two Whisper runs share the failure mode they claim to rule out) and
  anything derived from the source under check. It ACCEPTS the session video
  over a transcript-derived tally: the error being checked is the transcription
  step and the video is upstream of it. The surfaces name the document actually
  consulted, never «el acta» by default. Until 2026-08-09 the gate asked only
  for a quote ≥20 chars and a name, so quoting the transcript a tally was read
  off passed as a verification of it. `isIndependentlyVerified` is the one
  predicate the validator, `check:relations`, `/datos` and `VoteProvenance` all
  read — none of them re-expresses the rule.
- **The acta is reachable since 2026-10-13.** Until then it was believed
  unreachable: only ribarroja.es had been measured
  (`scripts/fetch-pleno-actas.ts`, legacy). The signed actas are in each
  regmeet session's «Documentos» tab; `scripts/scrape-pleno-actas.ts` indexes
  them into `pleno-actas.json`, `npm run check:votos-acta` coteja each
  published tally against its acta, and `npm run corregir-voto` replaces a
  wrong one with a signed record. `npm run corregir-resultado` does the same for
  a wrong outcome or title, citing the session's acta or portal page; both write
  `corrections[]`, where an entry with no `scope` is a breakdown one.
  `npm run pleno-vote -- --file … --reason … --editor …` changes what is not the
  claim on a published vote — área, cotejo marks, expediente, note
  (`CAMPOS_ACTUALIZABLES`) — and records every field in `updates[]`, a separate
  ledger that no page renders and that is absent while empty.
  «Aprobado» is refused only when the seats against exceed those for plus every seat
  of the corporation the tally does not list (`contradiceElReparto`); the seats on the
  session's date come from `officials.json` (`scripts/lib/corporacion.ts`), and with an
  unknown corporation or a listed group without seats nothing is judged. The commands
  refuse only when **their own row** would be left contradicted, and never refuse a
  withdrawal; any other contradicted row is a warning naming it, because a change in the
  roster can contradict a row nobody touched. `check:votos-acta` reports each one as
  `desmentida` and exits 1. When a command writes an «aprobado» it could not judge, it
  says so on stderr with the row and what is missing. A new vote, typed or from a file,
  must belong to a pleno in `plenos.json`, with that pleno's date.
  A half marked `verificado` must cite a document of **that session** — the indexed acta
  or the session's video (`scripts/lib/documento-de-sesion.ts`), never one of the kind it
  already cites, so an outcome cited to regmeet is verified only by the acta — and a
  person signs it.
  A breakdown cited to the acta itself carries
  no «sin cotejar» caveat; `breakdownNeedsCaveat` is the one predicate the vote
  card, `/datos` and `check:relations` read for it
- **Withdrawal** — `npm run retract-vote` is the only way out. Three scopes, because the
  parts of a record do not share a provenance: `--reason/--editor` alone withdraws
  the **whole vote** (it leaves `items[]`, so it stops counting everywhere that reads
  `items`); `--breakdown` withdraws **only the per-bloc tally** and leaves item,
  outcome and source published; and `--plazo` withdraws **only the deadline** —
  `dueBy` and `dueBySource` leave the row, which keeps a signed `dueByRetracted` stamp,
  and the ledger entry archives the withdrawn date and clause in `originalPlazo`, so an
  `--unretract` puts both back or refuses. The third scope exists because a `dueBy` is
  only as good as the verbatim clause under it, and withdrawing the whole record would
  also retract an outcome that IS sourced — the case was `rx4hb4-11`, whose «clause»
  paraphrased a Whisper line about a grant application deadline. `/plenos` names the scope
  in its retraction sentence and `/datos` counts it, but **the row's own `dueByRetracted`
  stamp is rendered nowhere**: on `/departamentos/:slug` the vote simply shows no deadline,
  where a withdrawn breakdown shows `VoteBreakdownRetracted` in the tally's place. Retractions are tombstoned into `retractions[]` with the
  original content, and `validateSnapshot` then refuses to let that id back into `items[]`
  — `pleno-vote` and `promote-vote` both run it, so a withdrawn vote cannot reappear
  without an explicit signed `--unretract`. Read-side twin: `check:relations`
  → `votes-retractions`
  A vote with a tally or a deadline already withdrawn can still be withdrawn whole: the
  partial entry stays live, the row comes back with its stamp, and the partial is lifted
  only while the vote is published.
  A scope can be withdrawn again once its previous withdrawal is lifted: only one entry
  per vote and scope is live, and it is always the last one.
- **Surfaces** — `/plenos` — `PlenoVotesBlock` (empty-state honest when no votes registered).
  A withdrawn breakdown renders `VoteBreakdownRetracted` in the tally's place on
  `/plenos/:id` and `/departamentos/:slug`; a withdrawn record simply is not there.
  `VoteProvenance` names both sources under every vote on those two pages —
  `/departamentos/:slug` used to show one link labelled «Acta oficial» pointing
  at regmeet, and `/plenos/:id` showed none at all. Each provenance row's
  caveat comes from `VOTE_SOURCE_KINDS[kind].unverifiedNote`, which is null for
  `acta` and `regmeet` (the document states the claim in the council's own
  words) — before 2026-08-09 one hard-coded «sin cotejar con el acta» was
  printed under both rows, so every vote carried the acta caveat twice and the
  one under the outcome was false. `/datos` states the uncotejado count WITH its
  denominator («N de M desgloses»), so it cannot be read against the row count

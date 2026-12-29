# Journalist agent

The first iterative-LLM subsystem in the repo. Surfaces at
`/laboratorio/agentes` and `/laboratorio/agentes/:assignmentId`.

The journalist agent is the first iterative-LLM subsystem in the repo.
It accepts an investigative assignment (kickoff: a public-record
biography of alcalde Robert Raga, slug `robert-raga-gadea`) and emits a
machine-drafted report that a curator promotes before publication.

Files (mirror the promises → claims → findings 3-layer contract):

- `public/data/journalist-assignments.json` — curator-seeded via
  `npm run journalist:assign`. Status: `pending → running → drafted →
promoted | failed`.
- `editorial/journalist-drafts/journalist-reports-suggestions.json` —
  **machine-written**, gitignored, **not web-served**. Every record carries
  `requiresHumanApproval:true`; only the `/curator` preview reads it.

  > This lived under `public/data/` until 2026-08-01. Nothing linked to it,
  > which is why it went unnoticed that **24 unreviewed drafts about named
  > councillors were fetchable by URL for weeks** — one of them carrying Caso
  > Malaya sources about an entirely different man. Vercel serves the whole
  > directory: "not rendered" is not "not published". Never move it back.

- `public/data/journalist-reports.json` — **curator-promoted**, what
  the SPA renders. The validator strips `requiresHumanApproval` and
  refuses to accept it on this shape.

Architecture:

Each of the three big modules below was decomposed (May 2026) into a directory
behind a thin **barrel** of the same name — every `import … from
  '…/scraper/journalist*'` keeps resolving unchanged, and the barrels re-export
only the original public surface.

- Schemas + validators: `src/scraper/journalist.ts` — barrel over
  `journalist/{types,core,sections,validators}.ts` (vanilla TS, mirrors
  `pleno-finding.ts` discipline — `must()` invariants, snapshot-wide
  re-validation on every write). `journalist/validators.ts` owns the single
  `isHighSensitivity()` libel predicate shared by the validator and
  `computeLegalSensitivity` (no drift).
- Tools: `src/scraper/journalist-tools.ts` — barrel over
  `journalist-tools/{internal,local,web,gazette,bio-extract,citations}.ts`
  (pure functions — `searchLocalSnapshots`, `fetchOfficialBySlug`,
  `fetchPressForSubject`, `fetchWikidata`, `fetchWikipedia`, `fetchUrl`,
  `webSearch` Exa, `audit` with Wayback). Network results cached at
  `.research-cache/<sha256>.json` (the `internal` module).
- **The research cache expires.** `src/scraper/research-cache-policy.ts` owns
  the whole rule as pure functions (`decideCacheWrite` / `decideCacheRead`,
  clock injected — same shape as `decideSnapshotWrite`). Three things it does
  that the original cache did not:
  1. a payload carrying a truthy `error` is **never written** — the caller still
     gets it, but a `401` or a timeout cannot become the stored answer, and any
     good entry already on disk survives;
  2. `fetchedAt` is finally read, so an entry past its TTL is a miss;
  3. an **empty** answer gets a much shorter TTL than a populated one.
     `TOOL_TTL_HOURS` sets both per call site — Wikidata/Wikipedia are stable
     (30d), an empty `webSearch` is not (12h, so the next Mon/Thu 09:30 run always
     retries it). Anything unregistered falls to a deliberately short default.
     This is not housekeeping: with no TTL, the 21-councillor batch of 31 Jul /
     1 Aug 2026 froze 21 empty education/social-media searches, and the resulting
     `gaps-detected` sections went on publishing "we found nothing" about named
     living people with no way for the cron to revisit it.
     Inspect and prune with `npm run cache:research` (report; `--list`, `--json`)
     and `npm run cache:research -- clear --expired|--errors|--empty|--tool <t>|
--older-than <h>|--all [--yes]` — dry-run unless `--yes`. The CLI calls the
     same `decideCacheRead` the agent does, so what it prints as expired is what
     the agent treats as a miss.
- 4-stage pipeline: `src/scraper/journalist-agent.ts` — the orchestrator
  (helpers + section builders extracted to `journalist-agent/{shared,builders}.ts`)
  — `runJournalistAgent`:
  1. **Plan** (LLM, `JOURNALIST_PLAN_VERSION`) — emits 4–8 research questions, each tagged with a tool.
  2. **Research** (deterministic Node) — dispatches each question through the tools; accumulates `SourceCitation[]` + parallel `evidence[]` rows.
  3. **Synth** (LLM, `JOURNALIST_SYNTH_VERSION`) — projects the evidence into a draft skeleton (portrait, narratives, timeline, relationships, sparkline, promise-board, quote-cards).
  4. **Verify** (LLM, `JOURNALIST_VERIFY_VERSION`) — re-reads the draft + sources, escalates `legalSensitivity`, appends warnings.
- LLM I/O via the existing `callLLM` infra (cache, telemetry, backend
  fallback chain). Token budget per assignment: `JOURNALIST_TOKEN_BUDGET`
  (default 200K).
- **Stage 3.5 (deterministic grounding, 2026-07-29):**
  `journalist-agent/grounding.ts` checks every narrative against the
  excerpts of the sources it cites — figures absent from cited evidence
  (the fabricated-number tell) + a lexical-overlap floor → `[grounding]`
  warnings that persist into the draft and feed the verify LLM
  (prompt v2: evidence-only judging, temporal rule, softening bias).
  Warn-only; zero LLM cost.
- **Web-citation trust** comes from the curated domain table
  (`journalist-tools/domain-trust.ts`): official/institutional zones →
  high, established Spanish/Valencian press + IFCN fact-checkers →
  medium, unknown domains → low (an unknown domain gets the curator's
  attention, not the benefit of the doubt). Explicit `trust` overrides
  still win.
- Right-of-reply: `.github/ISSUE_TEMPLATE/journalist-report-response.yml`
  - `.github/workflows/ingest-journalist-responses.yml` — the form's own
    labels (`derecho-replica` + `periodista`) only route the issue. It fires
    when a maintainer with write permission adds `publicar`, and then only posts
    the exact text it would publish. When a maintainer confirms that text with
    the code in the comment, it calls `npm run journalist-reply`, commits and
    closes the issue. Permission is re-checked both times.
  - Who signs (`RESPONSE_BLOCS`): a municipal group; `person`, the person the
    report is about — published under the assignment subject's name, so
    never use it for anyone else; or `aludido`, an institution or another
    person the report names, with `--nombre`, which is what «Réplica de …»
    prints.

Curator CLIs (`scripts/`):

```bash
npm run journalist:assign -- --id a-robert-raga-bio --kind biography \
    --subject-slug robert-raga-gadea --subject-name "Robert Raga Gadea" \
    --subject-kind official --brief "<≥40 chars>"

EXA_API_KEY=… npm run journalist:run -- a-robert-raga-bio \
    [--token-budget N] [--dry-run] [--stop-after plan|research|synth|verify]

npm run promote-report -- a-robert-raga-bio \
    [--curator "<name>"] [--curator-notes "<text>"] \
    [--ack-legal-review]      # required when draft.legalSensitivity = 'high'
    [--edit]                  # write to /tmp instead of persisting

npm run correct-journalist-report -- <reportId> \
    --field <narrative.<heading>.bodyMarkdown | narrative.<heading>.heading | quote.<index>.attributedTo \
            | portrait.portfolios[<index>] | warnings[<index>] | career-political[<index>].endYear \
            | timeline[<index>].label | sources.<id>.excerpt | gaps.<field>.reason \
            | financial[<index>].description | career-political[<index>].role | curatorNotes \
            | relationships.nodes[<index>].label | relationships.edges[<index>].relation> \
    --new "<text>" --reason "<≥20 chars>" --editor "<name>"
npm run correct-journalist-report -- <reportId> \
    --add-source <fuente.json> --section "<narrative heading>" --reason "<≥20 chars>"
npm run correct-journalist-report -- <reportId> \
    --amend-reason <i> --new "<motivo nuevo>" --reason "<≥20 chars>" --editor "<Nombre Apellido>"
npm run correct-journalist-report -- <reportId> \
    --redact <campo> --new "<texto>" --reason "<≥20 chars>" --editor "<Nombre Apellido>"
npm run correct-journalist-report -- <reportId> \
    --birth-year-only --reason "<≥20 chars>" --editor "<Nombre Apellido>"

npm run journalist:archive -- <assignmentId> --superseded-by <newAssignmentId> \
    --reason "<≥20 chars>" [--curator "<name>"] [--dry-run]

npm run journalist:archive-sources -- <assignmentId> [--dry-run] [--min-gap-ms 10000] [--max N]

npm run journalist:sondeo -- --nombre "<nombre completo>" [--slug <slug>] [--anios 2019,2023] [--semantico] [--out <ruta>]

npm run journalist-reply -- <reportId> <PSOE|PP|VOX|Compromís|Ciudadanos|EU-Podem|person|aludido> \
    "<verbatim ≥20 chars>" [sourceUrl] [YYYY-MM-DD] [--nombre "<who signs>"]   # --nombre only with aludido
```

**Libel rules — non-negotiable, encoded in code:**

1. **`legalSensitivity:'high'` blocks `promote-report` without
   `--ack-legal-review`.** Auto-stamped by `computeLegalSensitivity()` +
   schema validator whenever a `SourceCitation.excerpt`/`title` or a
   `warnings[]` row matches `JUDICIAL_TOKENS` regex set (`PA \d+/\d+`,
   `Sentencia`, `recurso contencioso-administrativo`, `querella`,
   `demanda penal`, `imputad[oa]`, `investigad[oa]`).
2. **The published-report shape forbids `requiresHumanApproval`.** The
   curator promotion step strips it; the validator rejects on its
   presence — defence in depth.
3. **Every narrative + every relationship edge must cite ≥1 known
   `sourceId`.** Unsupported prose is dropped at section-build time;
   schema rejects orphan refs.
4. **The agent's prompts** in `src/llm/prompts.ts` explicitly forbid
   inventing facts about living persons, paraphrasing court rulings
   without a verbatim docket cite, or drawing causal lines between
   officials and contractors without evidence.
5. **LOREG freeze** (`isJournalistFrozen`) halts both `journalist:run`
   and `promote-report` — same gate as `auto-curate-findings.ts`.
6. **Corrections log is mandatory** (`corrections: []` on every
   published row); the CLI is the only path that mutates a published
   report.

**Web-search backend (Stage 2):** the agent's `web-search` tool prefers a
self-hosted **SearXNG** instance over the paid Exa REST API. Nobody starts it
by hand: `journalist:run` and `suggest:officials-social` call
`searxngForThisRun()` (`scripts/lib/searxng-lease.ts`), which sets
`SEARXNG_URL=http://127.0.0.1:8888` when it is unset, opens Docker Desktop
if the daemon is down, brings the container up from the **main checkout's**
`scripts/searxng/docker-compose.yml` (never a worktree's — on 2026-10-18 a
container created from a since-deleted worktree mounted an empty directory
over `settings.yml` and would not start), and checks a JSON search answers.
If it does not answer within a few minutes the run exits 1 before doing any
work, naming the step that failed. On exit, Ctrl+C or error the run drops its
lease, and the last run out stops the container — but only one a run started:
an instance brought up by hand with `npm run searxng:up` is never stopped. A
`SEARXNG_URL` that is not this machine on 8888 is only health-checked. The
dispatcher in
`src/scraper/journalist-tools.ts::webSearch()` picks SearXNG first, falls
back to Exa only when `SEARXNG_URL` is unset AND `EXA_API_KEY` is set,
and otherwise returns an empty result set with a helpful error so the
agent silently skips open-web queries and relies on local snapshots +
Wikidata + Wikipedia.

**Phase A→D — soul.md dossier & editorial-longform UI (May 2026):**

- **New research tools** (`src/scraper/journalist-tools.ts`):
  `fetchPdfUrl` (pdf-parse v1), `fetchUrlHeadless` (Playwright SPA renderer
  with hostname allowlist), `fetchBoeForSubject`, `fetchDogvForSubject`,
  `fetchDialnet`, `fetchHemerotecaQuery`, `extractBioEntities` (Spanish
  regex for DOB/birthplace/degrees/career/judicial refs).
- **10 new ReportSection kinds** (`src/scraper/journalist.ts`):
  `identity`, `education`, `career-political`, `career-professional`,
  `legal-record`, `financial`, `online-presence`, `awards`, `publications`,
  `gaps-detected`. Schema validators enforce three new libel rules:
  legal-record auto-bumps `legalSensitivity:'high'`; family rows with
  names require all-`trust:'high'` citations; financial rows must cite
  hosts on `FINANCIAL_SOURCE_ALLOW` (transparentia.newtral.es, boe.es,
  dogv.gva.es).
- **New Stage 2c (bio-extract)** (`src/scraper/journalist-agent.ts`):
  LLM call between research and synth that distills fetched bodies +
  regex hints into a `JournalistBioResponse` the agent projects into
  the new section kinds. Falls back to regex-only when the LLM fails.
  Always emits `gaps-detected` for biography/profile assignments.
- **soul.md exporter** (`src/scraper/journalist-soul-export.ts` +
  `scripts/journalist-export-soul.ts`):
  deterministic `JournalistReport → markdown` with footnote-cited
  sources, written to `public/data/souls/<slug>.md`. CLI:
  `npm run journalist:export-soul -- <assignmentId>`.
- **UI redesign** (`src/pages/AgenteReporte.jsx` +
  `src/components/journalist/index.jsx` — a barrel over
  `journalist/{Citations,HeroBand,Navigation,Sections,SourceLedger}.jsx` +
  the `ReportSectionRenderer` dispatcher): editorial-longform 3-col grid
  (hero band + sticky TOC + main content + sticky facts sidebar +
  full-width sortable source ledger). Citation pills carry hover
  popovers. Relationship graph zoom-modal. Mobile collapses to one
  column. Typography tokens in `src/index.css`
  (`--type-display`, `--type-h2`, etc.).
- **Prompts** (`src/llm/prompts.ts`): synth v2; **plan v3** — the planner
  knows `pdf-fetch / headless-fetch / boe-search / dogv-search /
dialnet-search / hemeroteca-search`, AND those six are now present in the
  `JournalistPlanQuestion.suggestedTool` Zod enum (`src/llm/schemas.ts`), so
  validated plan output can actually request them (until May 2026 they were
  advertised but the schema rejected them — they were unreachable). The plan
  prompt also states `officials/press/plenoclaims/promises` are pre-seeded
  and must not be requested; the research dispatch treats them as explicit
  no-ops and `warns` on any genuinely-unhandled tool kind instead of dropping
  it silently. A planner-requested URL that fetches nothing now appends a
  `warnings[]` row (it used to be dropped silently).
- **PDF auto-routing:** `fetchTopUrls` detects URLs whose pathname ends
  in `.pdf` (case-insensitive, query/fragment stripped) via the local
  `looksLikePdf()` helper and routes them through `fetchPdfUrl`
  (pdf-parse) instead of `fetchUrl` (HTML). Validated against the PSOE
  flyer: same URL now returns 871 chars of clean text, which the regex
  extractor parses into a birth date, birthplace `RIBA-ROJA DE
TÚRIA`, 4 degrees, 4 career spans. The bio-extract LLM stage receives
  the same body, so subsequent biography drafts populate
  identity/education/career-professional from PDFs the agent finds via
  the year-binned web sweep.

## Curator seeds, supersession, archiving, sondeo (2026-09)

Four doors added for the investigative pass over the biographies (skill
`investigar-cargo`). Each exists because the previous way was either a hand
edit the guard now denies or a promise the site was not keeping.

- **`journalist:run --seed <file>`** — the investigation finds documents the
  planner would not (press that blocks the crawler, a BOP PDF, a 2011
  candidacy). They travel in a JSON file under `editorial/investigaciones/`,
  **never in the assignment brief**: the brief is served at
  `/data/journalist-assignments.json` and rendered on `/laboratorio/agentes`.
  `src/scraper/journalist-agent/seeds.ts` parses it (`capturedVia:
fetch|pdf|chrome`; `trust` is never accepted from the file — it comes from
  the domain table; a `chrome` capture must carry the verbatim excerpt and
  when it was read), fetches the fetchable ones with the agent's own readers
  before Stage 1, lists them in the plan prompt as already fetched, and ranks
  them ahead of the synth's 18-row evidence cap
  (`journalist-agent/evidence-rank.ts`). A seeded excerpt for a fetched
  document is used only if it is literal in the body; otherwise the body's
  opening is cited and a warning says so. The research summary reports
  `seeds: {attempted, fetched, manual, failed, notInBody}`.
- **`journalist:archive`** — retires a published report once a v2 about the
  same subject is promoted: assignment → `archived`, report removed from the
  index, chunk unlinked, and a dated `DEPURACIÓN EDITORIAL` paragraph appended
  to the snapshot-level `curatorNotes`. Refuses unless the superseder is
  promoted, published, and about the same subject. Until this CLI the only
  path was the hand edit that removed Raga v1–v3 (f4e7c5bd).
- **`journalist:archive-sources`** — gives a report's cited `web` /
  `official-doc` / `boe` sources a Wayback copy (`archiveUrl`): lookup first,
  Save Page Now only when the lookup ANSWERED that none exists, saves spaced
  10 s apart, every target reported as existing / archived / failed / not
  attempted, run manifest included. 0 of 380 published sources had a copy
  before it, because the agent's `fetchUrl` deliberately never saves.
  **A refused lookup is not «no copy».** On 2026-09-20 the Availability API
  answered 429 to everything, `findExistingSnapshot` returned the same
  `ok:false` it returns for «none», and the CLI spent a save on every source —
  all refused as well, each refusal extending the block. So the lookup now says
  `found` / `none` / `failed`; nothing saves on `failed`; and after the first
  429 from Save Page Now the pass stops saving, keeps looking up, and counts
  the rest as not attempted rather than failed. The first pass with the fixed
  tool showed what the old one had been hiding: more than half of the sources
  it had reported as «failed» already HAD a copy, most of them made by its own
  first pass that morning — Save Page Now captures the page and answers 500
  anyway, so **a failed save is not proof there is no copy; the next lookup
  is**. And it showed that the API's «none» is not reliable either: a clean 200
  with `archived_snapshots: {}` for URLs whose captures, hours old, were in the
  CDX index. So this CLI (and only this one — it takes seconds per URL) asks
  the index whenever the API does not produce a copy, refused or «none».
  The daily press-link audit and the agent's `audit()` had the same
  save-on-refusal branch and follow the same rule. Re-run the CLI later for
  what was left: it only asks for sources that still have no copy.
  **The copy may be under another URL.** One source stayed «uncopied» through
  five passes while its copy had existed since the first: the cited link answers
  301 to the article's canonical URL, Save Page Now followed the redirect and
  archived that one, and every lookup asked for the cited one — a different key
  to Wayback. After a «none», the CLI now asks where the URL PERMANENTLY
  redirects (301/308 only — a 302 is how consent walls and logins answer) and
  looks there before spending a save; `redirectTargetStandsIn` under-matches on
  purpose (not the home page, not the section the cited path hangs from, not
  another site, not an error or login page). The last source of that report
  needed the Save Page Now web form, which captures with a browser where the
  anonymous endpoint cannot — and whose own «406 not acceptable» message arrived
  with a stored 200 capture of the whole article. No answer from a save endpoint
  proves anything; the index does, and then the content of the copy.
- **`journalist:sondeo`** — one door over the readers the repo already has
  (BOE, DOGV, Dialnet, hemeroteca, press, plenos, local snapshots, the
  officials row, and a whole-word surname sweep of `tenders.json` winners),
  printing JSON with hallado / vacío / fallo per source and a run manifest.
  The semantic corpus is queried only with `--semantico` and otherwise
  reported as not requested, so it never reads as "searched, found nothing".
- **`promote-report` now honours the LOREG freeze** (rule 5 above was
  documented but only the agent enforced it).
- **`correct-journalist-report` has a sixth path**,
  `career-political[<index>].endYear`, to close a mandate (a councillor who
  leaves mid-term stayed «desde 2023» on her page); never `null`, never below
  `startYear`, never a no-op.
- **The cards, the header and the notes** (2026-12-28):
  `financial[<index>].description`, `career-political[<index>].role`,
  `relationships.nodes[<index>].label`, `relationships.edges[<index>].relation`
  and `curatorNotes`. The words only; amounts, years and who is joined to whom
  are other claims.
- **`--redact` takes personal data off a page without printing it in the
  ledger**: the row and any earlier row on that field keep a fixed mark
  (`texto · no se reproduce`), a person signs it, the soul.md is rewritten, and
  the command prints which other fields of the report still carry the data (it
  cannot tell a lone surname from the subject's). It also cuts the excerpt of an
  external source, marking each cut «[…]». The git history is public and keeps
  the text.
- **`--birth-year-only` leaves only the year of birth** (2026-12-29), in every
  field of the report at once and with one signed ledger row. In our prose the
  sentence is rewritten («nació en 1966»); in an excerpt or an earlier ledger row
  the cut is marked («[…] 1966»). `promote-report` applies the same rule to what it publishes and
  refuses a draft whose text gives a birth date its identity card lacks; drafts
  keep the full date. It also refuses a full date that MAY be the birth without
  saying so — «(Valencia, 11 de julio de 1951)», or a bare day in a CV excerpt:
  any day from 1930 to 2009 when the card has no date, only that year's when it
  has one. A person looks at the fields it names: if it is the birth, put it in
  `identity.dateOfBirth`; if none is, `--ack-not-birth-date`. The rule checks its own result and stops if it still
  recognises the date in another spelling; one it cannot recognise at all gets
  past it, so read the excerpts. No age is shown: a year does not give one.
- **…and a seventh, `timeline[<index>].label`** (2026-10-18), to reword one
  dated event — a 2023 row still said a councillor «percibe» a salary the
  pleno had since raised. The wording only: the date and the sources are what
  make the row an event. One timeline section, index in range, no blank, no
  no-op.
- **…and three more on 2026-10-28**, all from the reader review of #478's audit:
  - `sources.<id>.excerpt` rewords the excerpt of one of OUR measurements
    (`kind: 'local-snapshot'`) and refuses an external one, which is the
    document's own words. Four bios cited «804 contratos adjudicados
    examinados» from a corpus of 804 expedientes, adjudicados o no.
  - `--add-source <fuente.json> --section "<heading>"` adds a citation and links
    it to one narrative section, because a correction that puts a new figure in
    signed prose needs the document that carries it. Excerpt required; a URL the
    report already cites is refused; ledger row `sources.<id>`, from '' to
    «title · url».
  - `--amend-reason <i>` replaces the reason of a ledger row and leaves the
    amendment in it, through the same `enmendarMotivoDeFila` as
    `correct-pleno-finding`: previous reason only as a digest, signed by a person,
    no new row. The bio's `CorrectionLog` renders it as /hallazgos does, and the
    soul prints the same words: the row keeps its signer, so an amended reason
    under the plain label would attribute it to them.
  - `gaps.<field>.reason` rewords why one «Laguna detectada» is a gap, addressed
    by the row's name (split on the LAST dot: some names carry one), never by
    index. Six bios corrected to «804 expedientes, adjudicados o no» still said
    «Las comprobaciones nominales (804 contratos, …)» in their gaps. The reason
    only; one gaps-detected section, one row with that name, no blank, no no-op.
  - Except on `--redact` and `--birth-year-only`, the correction CLI does not re-export `public/data/souls/<slug>.md`: after
    a correction run `npm run journalist:export-soul -- <assignmentId>`, or
    `journalist-souls.test.ts` goes red.

What the first v2 taught (Gimeno, 2026-09-06/07), each fixed in code:

- **A v2 is a superset, and the synth does not make it one.** Seeded with the
  investigation's documents, the agent wrote a four-section _update_ and
  dropped every verified v1 section (election, declaration, checks); it also
  published an anonymous allegation one seed had excerpted. The v2 that shipped
  was built by a validated one-shot (biografia-concejal §5 pattern): the
  published v1 sections as corrected, plus the new narratives, plus the new
  sources renumbered. Before promoting a v2, diff its section headings against
  the v1's; anything missing is a loss the archive step then makes permanent.
- **The CLI watchdog killed the synth.** `LLM_CLI_TIMEOUT_MS` defaults to 180 s
  for short extractions; with `--output-format json` the `claude` CLI is silent
  until it finishes, and a biography synth with 18 evidence rows takes longer.
  Two runs died as «timed out after 180s (no output; killed)» and still exited
  0 with a «sin síntesis» draft. `journalist:run` now sets
  `JOURNALIST_CLI_TIMEOUT_MS` (25 min, `journalist-agent/shared.ts`) unless the
  variable is already set, and logs the value it runs with.
- **Gazette readers report failure instead of emptiness.** `gazette.ts` is
  two layers: `leerBoe/leerDogv/leerDialnet/leerHemeroteca` throw a
  `GazetteReadError` on network failure, non-2xx or the DOGV's bodiless 302
  (redirects are not followed there), and `journalist:sondeo` uses them, so a
  gazette that could not be asked is `fallo` with its reason. The agent's
  `fetch*` readers wrap them in the research cache and degrade to `[]`, but a
  read error is never cached. Before this every failure was «vacío».
- **`buscar-bop-historico` has three zeros.** It exits 1 when it read no
  bulletin («no miré») and when it read bulletins but extracted no anuncio
  («no supe leer»: the pre-platform sumarios lack the register number the
  parser anchors on — 28/04/2015 gave 306 pages and 0 anuncios). `--texto`
  searches the whole bulletin text instead, tolerant to the shifted glyphs some
  old PDFs carry (`src/scraper/bop-glifos.ts`: «Don» comes out as «'RQ»; a
  plain grep for «GIMENO CALVO» missed a namesake on the 2011 PP list).
- **`FINANCIAL_SOURCE_ALLOW` accepts dival.es**, the Diputació de València's
  transparency portal (personal eventual with decree, BOP reference and yearly
  gasto), so a provincial-payroll figure can enter `financial` cited by its
  own document.
  What the second v2 taught (Pamblanco, 2026-09-07):

- **A v2 for a councillor WITH portfolios archives a report that
  `area-fit.json` cites.** Four signed «encaje declarado» rows and one mirrored
  aviso point at the v1 `reportId` and at its source ids; the archive step
  makes them dangle, the validator rejects the file and `check:relations` reds.
  `npm run promote-area-fit -- --rebind --from <v1 id> --to <v2 id>` moves only
  `reportId` (judgement, signature, evidence and aviso index untouched) and
  revalidates the whole snapshot against the v2, which therefore has to keep
  the v1 sources under the same ids and the v1 warnings in the same order.
  Order: promote the v2, rebind, then archive the v1.
- **A seed excerpt over 500 characters is fatal before the run starts** —
  the published citation cap, applied at parse time so a bad seed cannot become
  a citation. Trim the excerpt to a contiguous verbatim span; do not paraphrase.
- **The run reads `SEARXNG_URL` from its own environment.** A worktree has no
  `.env`, so a run launched there once logged «web-search backend: NONE» and
  would have skipped every open-web query while still exiting 0 with a draft.
  The run now sets `http://127.0.0.1:8888` itself when the variable is unset
  and refuses to start if SearXNG does not answer; still read the backend line
  it prints.
- What the third v2 taught (the mayor, 2026-09-20), all four caught by a gate
  AFTER the promotion, none by reading the draft:
  - **A v2 must not reword a `career-professional` or `education` row that a
    signed «encaje declarado» row cites.** `area-fit.json` stores the credential
    by its WHOLE label (`role @ org`), and `tests/parse-area-fit.test.ts` reds
    when the report no longer has that text. In this model the row IS the
    credential as the official declares it; what a gazette says instead («personal
    eventual adscrito al Grupo Socialista», where the CV says «Asesor
    institucional») goes in the narrative, the timeline and the graph. The rebind
    moves `reportId`, not labels.
  - **Look at the v2 at 375 px even when no component changed.** A section citing
    15 sources made the citation-pill row 536 px wide and the whole page 600 px in
    a 361 px viewport; no v1 had ever cited more than eight. Data can trigger a
    layout defect that no code change introduced.
  - **Re-promoting wipes every `archiveUrl`,** and the Wayback Machine may be
    answering 429 that day. A post-promotion patch copies them from the published
    chunk into the draft (match on id AND url) before re-promoting.
  - **High sensitivity: `cmp` the sign-off sheet before every promotion.** The
    editor signs a rendered sheet, not a JSON. Regenerating that sheet from the
    draft and comparing it byte for byte with the signed copy is what proves a
    later patch did not touch a signed sentence.
- **`journalist:entorno`** (2026-09-07) — a councillor's business surroundings,
  read from the file outward and never from the family inward. It starts from
  what is public because it is the council's (awardees in `tenders.json`,
  subsidy beneficiaries when the BDNS snapshot carries them, people named in
  BOP edicts), resolves each company's administrators and apoderados in the
  yearly BORME cache, and only then asks whether any of those people is the
  councillor, a DOCUMENTED relative (`--llaves`: name, kinship and the dated
  document that proves it; the parser refuses a key without one) or someone
  sharing both surnames (a lead, never a finding). It also lists abstentions
  with a stated motive in the pleno transcripts, which are candidates for an
  official kinship key in the acta. People sharing one surname, or both
  surnames in a company that is not a counterparty, are counted and never
  named. Output goes under `editorial/` only (it refuses `public/`), with
  found / empty / failed per source. `src/scraper/journalist-entorno.ts` is
  the pure core; the rules are in the skill's `references/limites.md`.

Update `/metodologia` whenever this pipeline's behavior changes —
that page is the published editorial contract.

Councillor photos are re-hosted from the Ayuntamiento's own publication.
Keep scrapers polite: every CLI sends a `User-Agent` identifying the
project; never run them in a tight loop; cache raw payloads locally
first when iterating. Any PII concerns (e.g. citizen complaints in
Sprint 5 onwards) should be aggregated to neighborhood level before
landing in `public/data/*`.

# Operations — what runs when, and what is allowed to fail

## Nightly refresh (GitHub Actions)

`.github/workflows/nightly-scrape.yml` runs `npm run scrape:all` at **04:30 UTC**
(06:30 Madrid summer, 05:30 winter). The job:

1. installs deps and walks the adapters in sequence,
2. runs vitest against the fresh snapshots (`continue-on-error`, so a flaky test
   cannot skip the data commit),
3. `git add public/data && git commit && git push` **even when a scraper failed**
   (`if: !cancelled()`), so the adapters that did refresh always land,
4. a trailing **health gate** reds the run only on a critical scraper failure or
   a test failure — the commit has already happened either way,
5. `deploy-vercel.yml` fires on completion via `workflow_run` and redeploys
   **only if the run concluded `success`**, so a red night commits its partial
   data and defers the deploy to the next green one.

### Commit-then-gate — do not collapse this back

The May 2026 fix made `scrape-all.sh` exit non-zero on any failure. That
loudly surfaced breakage, but because the commit step was gated on the scrape
step succeeding, a single flaky adapter froze the commit of ~18 healthy ones and
the live site went stale for 25 days before anyone noticed. The commit must not
depend on the gate.

### Why the `workflow_run` trigger exists — do not remove it

The nightly pushes with `secrets.GITHUB_TOKEN`, and GitHub deliberately does not
trigger downstream workflows for pushes authored by that token (anti-loop
protection). Without the `workflow_run` hook the `chore(data): nightly real-data
refresh` commits land on `main` and never deploy — the site silently freezes on
the last human push. This happened between 2026-05-03 and 2026-05-12; fixed by
`8917053`.

### Best-effort adapters

`scrape-all.sh` splits its adapter list in two. A **best-effort** failure still
runs, logs, and appears in the summary, but does not count toward the exit code.
As of 2026-08-03 that is **19 of the 34** entries — read the `BEST_EFFORT` array
in `scripts/scrape-all.sh`, which carries a per-adapter rationale, rather than
trusting a list copied into a doc. It has grown steadily and this one was wrong
by 9.5× when audited.

Two classes dominate:

- **Blocked from GitHub runners.** SEPE, `ribarroja.es` and `regmeet.com`
  blackhole runner IPs. These work first time from a residential IP, so they
  belong in `scripts/scrape-ci-blocked.sh` (local launchd agent, below) rather
  than in the gate.
- **Needs an LLM backend.** CI has no keys by design and ollama is out of every
  fallback chain, so `extract:all-pleno-votes` can only ever be red on a runner.
  The real extraction runs curator-side in `hallazgos-pipeline.sh`.

Demoting an adapter hides the next failure behind it — `scrape:paro`'s demotion
immediately surfaced `extract:all-pleno-votes`. Expect to repeat the exercise,
and prefer fixing the source over growing the array.

Because best-effort failures go green, freshness needs its own check:
`check:cadence` catches snapshots that have quietly stopped refreshing, and
`check:runs` catches a run that reported success having done no work. Both are
report-only inside `scrape:all`.

### The clock inside the scrape step

Best-effort governs the exit code, not the time an adapter takes, and a step
timeout falls wherever the clock happens to be. On 2026-10-29 to 31 a soft
adapter that needs half an hour ate the rest of «Run scraper(s)» three nights
running: everything after it was lost, derivations and `npm test` included.
`scrape-all.sh` now spends the step's time in two layers:

- **`TOPE_ADAPTADOR_S`**, per adapter, enforced by `scripts/con-tope.mjs`
  (`timeout` does not exist on a Mac). It kills the whole process tree and exits 124. A soft adapter cut this way stays soft, and a critical one reds the run,
  but the run carries on either way.
- **`PRESUPUESTO_ADAPTADORES_S`**, shared, so that several slow adapters cannot
  add up to the same failure. Once it is spent nothing else starts: what is left
  is reported as not attempted, which reds the run if any of it was critical.

Neither has ever cut healthy work: both defaults sit above the worst night
measured, and the reasoning and figures are in the script's header.
`tests/nightly-budget.test.js` fixes the sum against the step's `timeout-minutes`,
which stays as the backstop. Everything after the adapters runs regardless.

The run ends with one line, also written to the run's summary page: planned ·
attempted · done · failed · cut by the limit · not attempted. **Read that line,
not the colour**: a soft adapter cut every night is green, and its data ages
until `check:cadence` says so.

`SOLO_LOCAL` in the same script names what the nightly does not attempt because
it cannot fit — today `scrape:agua-pares`, about half an hour against SINAC from
any IP. A test requires each of them to be in `scrape-ci-blocked.sh`, so they
have a refresh path, and `check:cadence` watches them. If that local job stops,
nothing else refreshes them.

### What the run says when something is cut

The step timeout stays as a backstop, and when it falls the script gets no last
word. So the scrape step tees its output to `$RUNNER_TEMP/scrape-all.log`, and the
health gate reads it to name the stage the axe fell in and the critical adapters
that failed.

The gate tells apart a scrape that was cut from one that never ran, because an
earlier step failed. It also asks for `success` from `npm test`, not for the
absence of `failure`: tests that did not run are not tests that passed.

Everything from the Playwright cache to `npm test` runs under `!cancelled()`, so a
red step before them does not skip them. Without that, four nights of October 2026
had no tests: a slow `apt` on the 26th and the scrape timeout from the 29th to the
31st. A test broken by the data went unseen for three days, and only an unrelated
PR showed it. After a cut the test step re-derives first, or
`data-graph-frescura` would report the cut instead of what is really wrong.
`tests/nocturna-tras-un-corte.test.js` runs these scripts for real.

Two limits remain. A job cancelled at its own timeout skips the tests on purpose,
because it has to reach the commit. And the commit gives up on a rebase conflict:
it names the files and loses that night's data, which the next run rebuilds. On
2026-10-29 the file was `budget-execution.json`, a scraper output a PR had
regenerated while the run was going, so "scraper outputs" and "commits to main" do
overlap. Merging such a PR during the run costs that night.

`workflow_dispatch` takes an `adapters` input for on-demand re-runs; add new
adapter names to the `case` switch.

### A pipeline publishes what its own commit made stale

`refresh` rebuilds derived snapshots, and `tests/refresco-antes-de-comitear.test.ts`
already required every pipeline that writes a derived node's **output** to run it.
The other half — a pipeline that writes an **input** — left the rederivation to the
nightly, and that opened a window where `main` failed its own
`tests/data-graph-frescura.test.ts`. Measured on 2026-09-16 by checking out each
commit's `public/data` and running that gate against it: eighty minutes red across
three pipelines, and the only casualty was an unrelated pull request whose CI
happened to build inside the window. Data-only commits do not run the suite on
`main`, so the red always surfaces somewhere other than its cause.

So `npm run refresh -- --rebuilt-paths` writes to stdout **only** the paths that
pass rebuilt — the human report goes to stderr — and every committing pipeline adds
them to its pathspec. The pathspec stays as narrow as it was: it gains exactly the
derived outputs that this commit's input change invalidated, never another cron's
work. `tests/frescura-de-las-tuberias.test.ts` derives the pipeline list from the
graph and from the literal paths each script names, so a new pipeline is covered
without anyone editing a list.

When a push is rejected, every local agent that publishes runs `pull --rebase`, re-runs
`refresh` and pushes again, so it cannot inherit staleness from whichever cron landed
first, which is what happened to `94359907` on 2026-09-16. `scrape-ci-blocked` and
`auto-curate-promises` do it through `cron_git_push_con_reintento`
(`scripts/lib/cron-git.sh`), up to five attempts; `hallazgos` and `press-lab` keep
their own copy, with one retry. `auto-curate-weekly.sh` was retired on 2026-11-22 and exits 1 at its top: a
new finding is written and signed by a person. A rejection left unretried is worse than one lost run: once the nightly
rewrites the same files, every agent's opening pull conflicts, and only
`scrape-ci-blocked` can resolve that by itself (see «When the push is rejected»).

## The other GitHub workflows

| Workflow                          | Trigger                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e.yml`                         | push / PR — three parallel jobs: `estatico` (lint, format, the four publication scans, typecheck), `unidad` (`npm test`, split into two halves on separate runners, after installing the Chromium binary without system packages: its one browser test renders no text and the runner already has Chromium's libraries) and `playwright` (build, then Playwright). apt runs only in `playwright`, for the fonts the e2e renders: its .deb files come from the Actions cache (`scripts/ci-apt-debs.sh`) rather than the Ubuntu mirror, and the install runs under a 5-minute cap (`scripts/ci-apt-con-tope.sh`), so a slow mirror fails that job with a named annotation instead of eating the budget. Sets `VITE_ENABLE_PERIODISTAS=true` (absent locally, so `/cargos`'s Biografía spec always reds on a local run)                                                                                                          |
| `deploy-vercel.yml`               | push, plus `workflow_run` after **every** workflow that pushes to `main` (see below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `batch-reminder.yml`              | Mondays 08:00 UTC — nudges the queja batch registrar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `pull-quejas.yml`                 | daily 04:00 UTC (before the scrape), and dispatched by the bot on every confirmed `/olvidar` when `GITHUB_DISPATCH_TOKEN` is set on Fly; two runs never overlap (`concurrency`) — pulls the bot's `/export/quejas.json` from Fly.io into `public/data/`, then `scripts/fotos-quejas.mjs` prunes the photos of quejas no longer in it and fetches the anonymized photos it links from `/export/quejas-photos/`. Live since 2026-08-02. Needs `vars.BOT_EXPORT_URL`: without it the run fails (`exit 1`) and its step summary says how to set it. The bot anonymizes the photos hourly on its volume (`QUEJAS_PHOTOS_DIR`); without `GEMINI_API_KEY` on Fly it holds every one                                                                                                                                                                                                                                                  |
| `ingest-finding-responses.yml`    | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue labelled `derecho-replica` **and** `hallazgo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ingest-journalist-responses.yml` | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue labelled `derecho-replica` **and** `periodista`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `ingest-pleno-votes.yml`          | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue from the `pleno-vote.yml` form                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `ingest-queja-responses.yml`      | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue from the `queja-response.yml` form                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `ingest-eficiencia-responses.yml` | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue labelled `derecho-replica` **and** `eficiencia`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `ingest-resultado-responses.yml`  | label `publicar`, or a comment `/publicar <code>`, by a maintainer, on an issue labelled `derecho-replica` **and** `resultado`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `bot.yml`                         | PR touching `bot/**` or a file the bot reads outside it, and called by `bot-deploy.yml` (`workflow_call`) on every deploy — typechecks the bot and runs its own suite, both with `working-directory: bot`. Its tests ran in no workflow until 2026-09-09 and its types in none until 2026-09-14: the root `npm test` only globs `tests/**` and `src/**`, and the root `tsc` does not cover `bot/`. The bot's tests read a fixture for the LOREG freeze (`PROMISES_JSON`), never the live `promises.json`: otherwise a `freeze:set` would turn them red and block the very deploy that carries the freeze                                                                                                                                                                                                                                                                                                                      |
| `bot-deploy.yml`                  | push to `main` touching `bot/**` or a file the bot image reads outside it — the LOREG `frozenUntil` lives in `promises.json`; `tests/bot-despliegue.test.js` derives the list from `bot/src` — first runs `bot.yml` and **deploys only if it is green** (until 2026-09-27 the two ran in parallel, so a red bot reached Fly anyway), then `flyctl deploy --remote-only --env GIT_SHA=…`, then polls `/health` (the URL comes from `WEBHOOK_URL` in `bot/fly.toml`) for up to three minutes and goes red unless it reports **that** commit as `version` with `webhookAuthenticated: true`. Refuses to run from any ref but `main`, and deploys queue rather than cancel each other. Committing is not deploying: on 2026-09-09 the calendar gained a prize closing in 36 days while Fly still served a build from hours earlier, with every check green. Fails loudly if `FLY_API_TOKEN` is missing rather than skipping green |
| `cesel-entrega.yml`               | Mondays 06:00 UTC in **November, December and January only** — the one window in which a new coste-efectivo entrega can appear (see below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `ops-alarm.yml`                   | daily 13:23 UTC — the rules of `monitor:health`, run from a GitHub runner instead of the laptop: stale snapshots (`check:cadence`), the laptop's daily heartbeat commit, the nightly's red streak or silence, the site and the bot's `/health`. It sends nothing: it goes red, and a red run already reaches a person through the Fly bot's hourly poller and GitHub's email. See «The watcher outside the laptop» below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

Each ingest workflow parses the structured form, calls the matching curator CLI,
commits, and closes the issue with a permalink. Git history is the sole audit
trail.

**Nothing publishes on submission.** The form's own labels only route the issue.
Publishing takes two acts by someone with write access, and the workflow checks
that access through the API in both. Until 2026-09-25 the template's label was
enough to commit to `main` and deploy, and `edited` re-ran the ingest on every
edit, so anyone with a GitHub account could publish a text under a group's name.
`tests/ingesta-aprobacion.test.js` holds the rule.

1. Confirm the reply comes from who it claims (the group's or institution's
   email), then add the label `publicar`, which no template applies. The
   workflow publishes nothing. It reads the issue as it is now, tries the
   curator CLI on a throwaway checkout, and posts one comment: every field that
   would be written, each in its own code block with its length, and a code. Long
   lines are wrapped for reading only, and the comment says where.
2. Read that comment in full (not the issue, which GitHub may render
   differently) and reply with the line it gives and nothing else:
   `/publicar <16 hex digits>`. The workflow publishes, commits and closes the
   issue.

By hand it is the same: run the workflow with `issue_number`, then again with
the code in `confirmacion`. The label has to be on the issue both times.

**What was confirmed is what publishes.** The extract carries a SHA-256 over the
form, the issue number and every field that gets written, and a random number
drawn for that comment; the code is the start of a second hash over both
(`scripts/lib/ingesta-replica.ts`). So whoever writes the text cannot choose or
predict its code, and putting the label back always shows a new one. The second
run finds the last extract the workflow itself posted, however many comments
came after, and publishes only if the code is that extract's **and** its whole
hash matches the text as it is now. An edit that changes one published character
voids it; one that changes nothing published does not. The hash goes into the
commit message (`Extracto-SHA256:`), which is how a repeated confirmation is told
«Ya está publicada». If the CLI changes nothing, the issue closes with «Ya estaba
publicada: no se ha cambiado nada». The date of a reply that carries none is the
day it is confirmed, and the extract says so.

A refusal comments why. To retry, remove `publicar` and put it back: that posts
a new extract to read, with a new code. A comment by someone with write access
that starts with `/publicar` and is not exactly the order gets the exact line to
write; spaces or line breaks after the code do not matter, but with any before the
order the run does not start and there is no answer. Any other comment is
ignored with no answer, and so is one from somebody who is not a collaborator, or
on an issue without the label. A run by hand on an issue without the form's labels
goes red and says so only in its log. Before any of this the script refuses text
that is not plain (HTML, formatted links, tables, headings, renumbered lists,
invisible characters) and form headings that are repeated or out of place, quoting
the line. A text whose extract does not fit in a GitHub comment (65,536 characters)
cannot be confirmed this way: the workflow says so, and a maintainer runs the CLI.

**One queue per issue.** Replies on different issues run independently; two runs
on the same issue wait for each other. Each run checks out today's default
branch, not the event's commit, so re-running an old one reads the current
freeze. If `main` moves meanwhile, `scripts/empujar-replica.sh` rebases, checks
the freeze again and retries. Two replies that touch the same file within a
minute can conflict: the loser is refused with a «No se ha publicado» comment on
its own issue, and publishes after a new extract is confirmed.

Several templates share the `derecho-replica` label, so each ingest routes on
the label that only its own template applies (`hallazgo`, `periodista`,
`eficiencia`, `resultado`). GitHub applies a form's label only if it already
exists in the repository, so a new one has to be created there first. Routing by
exclusion (`ingest-finding-responses.yml` used to
skip only `eficiencia`) made the pleno ingester fire on promise, competencia and
journalist replies and comment «no se pudieron extraer los campos obligatorios»
on a valid reply — indistinguishable, to whoever wrote it, from a rejection.

### The November window — `cesel-entrega.yml`

The coste efectivo is the slowest datum on the site, and its calendar is fixed
by Orden HAP/2075/2014: an exercise is filed **before 1 November of the
following year** and the ministry publishes after that. So the page legitimately
titles in 2024 throughout 2026 — and the day that stops being true is invisible
unless something looks.

When it lands was **measured**, not assumed, by parsing the ministry's own
`ddlEntrega` out of the Internet Archive:

| snapshot     | newest entrega  |
| ------------ | --------------- |
| `2024-11-25` | 2022            |
| `2024-11-30` | 2023 ← appeared |
| `2025-10-28` | 2023            |
| `2025-12-10` | 2024 ← appeared |

Late November, three to four weeks _after_ the filing deadline. A single annual
shot on 10 November would have found nothing both years and then waited twelve
months; hence Mondays across November–January.

Two properties worth keeping:

- **The expensive step is gated behind a cheap one.** Each run first calls
  `check:cesel-entregas` — one small HTML GET. The ~45 MB national workbook is
  only downloaded when a new entrega genuinely exists. That is also why
  `scrape:coste-efectivo` is deliberately absent from the nightly.
- **It opens a PR; it never commits to `main`.** A new entrega moves every unit
  cost, every percentile and both lab experiments at once, and can flip a signed
  `/eficiencia` ficha to `contradice`. The guards run and their verdict goes in
  the PR body — including when they are red, because a red guard is precisely
  what a human needs to see. Deciding between refreshing the measurement and
  retracting the ficha stays human, as the nightly already declares.
- **GitHub has to let it.** Opening the PR needs the repository setting "Allow
  GitHub Actions to create and approve pull requests" (Settings → Actions →
  General); without it the branch is pushed and the PR is not. The run then goes
  red with the link to open it by hand, the guards' verdict stays in the run
  summary, and later Mondays stop at the leftover branch before downloading
  anything. That is what happened to the 2025 entrega on 2026-12-14.

Year-round cover comes from the same check running in `scrape:all`, which
notices an off-season publication but does not fetch it.

### By hand twice a year — `scrape:ejecucion-programas`

The Ministry publishes the settled accounts of the closed year as a provisional
release (_avance_) at the end of November, and the final one (_definitiva_) weeks
later (2025's came out on 2026-12-30). Nothing runs this automatically: the
databases are too heavy for the nightly. `check:cadence` reminds at 400 days.

1. Add the year to `EJERCICIOS` (`src/scraper/ejecucion-programas.ts`).
2. `npm run scrape:ejecucion-programas`. Read the list of published figures that
   change: a closed year should not move. It reads the cache; to look for a revised
   release of a year already downloaded, add `-- --refetch` (every year again).
3. If a programme group is new, the run stops: place it in
   `src/scraper/servicios-municipales.ts`, or in `FUERA` with its reason.
4. Rebuild the comparison with similar councils, which reads the national
   database and can move when this town's figures do not:
   `compute:reparto-pares`, `build:ciudad-ia`, `check:ciudad-ia`. They need the
   private `editorial/ciudad-gemela/`; without it `check:ciudad-ia` still passes
   and does not look at that comparison.

### By hand once a year — `build:ciudad`

Rebuilds the files of the city model. `check:cadence` reminds at 400 days. It needs
GDAL (`brew install gdal`).

1. `npm run build:ciudad -- --refetch` downloads the four sources again, about
   100 MB in all. Without the flag it uses `.cache/ciudad/crudo/`.
2. Read what it prints: how much was dropped, and the total weight. If a check
   fails it writes nothing and says which.
3. A place that no longer matches a building stops it: look for it in OSM and
   correct `scripts/lib/ciudad/lugares.ts`, with its source.

### By hand every term — `build:ciudad-horarios`

The timetables of «Un día en Riba-roja». Review them in September, January and June, when
schools and buses change, and whenever `check:ciudad-horarios` says `cambiado` or `caducado`.

1. Open the source. Correct `scripts/lib/ciudad/horarios.ts`: the hours, `hasta`, the day it was
   checked and its literal or hash. Never edit the JSON: a test rebuilds it and reds.
2. `npm run build:ciudad-horarios`, then `npm run check:ciudad-horarios`.
3. Have somebody else read every changed row against its source. No test catches a mistyped hour.
4. Never copy a school bus stop or its time, a police shift, or an employee's name.

### By hand — `build:ciudad-ia`

1. `npm run ciudad:pasadas -- --modelo claude --tanda principal`, then `con-nombre`,
   `medio-paso` and `doble-paso`. It resumes where it stopped. `npm run check:ciudad-gemela`
   replays them.
2. `npm run build:ciudad-ia` writes both public files and the sheet
   `editorial/ciudad-gemela/hoja-frases.md`. A person reads every sentence there and signs with
   `npm run ciudad:firma -- --firma "…" --fuera … --comprobadas …`; then build again. A
   signature dies when the sheet changes.
3. `npm run check:ciudad-ia`.

Launched on 2026-12-28 with `VITE_ENABLE_CIUDAD_IA: 'true'` in `deploy-vercel.yml` and
`e2e.yml` (there in two steps: the build and Playwright). To switch it off, remove it from both.
In an electoral freeze the build drops both files whatever the flag says, so the change of
`frozenUntil` has to be deployed: never with `[no-deploy]`. `check:ciudad-ia-servida` asks the
live site after each deploy and in the daily `monitor:health`. It covers the site, not the
repository, which is public.

### Every pusher must appear in `deploy-vercel.yml`

The `workflow_run` list held **one** workflow of six until 2026-08-12. The other
five — the four right-of-reply ingesters and `pull-quejas.yml` — committed to
`main` and deployed nothing, because GitHub does not chain workflows after a
`GITHUB_TOKEN` push. The visible consequence: a group exercised its legal right
to reply, the bot commented «✅ Réplica publicada · visible en …», and it was
not visible until the nightly happened to push again. `tests/deploy-triggers.test.js`
re-derives the list from the workflow directory and reds on a missing pusher.

It distinguishes pushing `main` from pushing a PR branch: `git push` and
`git push origin HEAD` publish and must trigger a deploy, while
`git push origin "$RAMA"` (what `cesel-entrega.yml` does) publishes nothing —
the merge does, and that already arrives through `push: branches: [main]`. The
distinction is made **in the test**, never dodged in the workflow: a workflow
worded to avoid the phrase `git push` would sail past the control while still
pushing to `main`, which is the failure the control exists to catch. The
classifier is unit-tested on both shapes so that loosening it cannot quietly
turn it into a function that returns `false` for everything.

### The watcher outside the laptop — `ops-alarm.yml`

`monitor:health` runs from the laptop's cron, so when the Mac is off, asleep or
logged out, the watcher goes down with what it watches and nothing turns red:
the 49-day and 9-day silent outages below had exactly that shape. `ops-alarm.yml`
runs the same rules (`src/scraper/health-monitor.ts`, gathered by
`src/scraper/ops-alarm.ts`) from a GitHub runner once a day, looking only at
what needs no laptop: snapshot freshness, the laptop's daily heartbeat commit
(`scrape-ci-blocked.sh`, found by its subject), the nightly's red streak and
whether GitHub launched it at all, the public site and the bot's `/health`
(degraded counts). Whatever it cannot check — no `gh`, no bot URL — is an alert,
not a zero. It goes red rather than messaging anyone, because a red run already
reaches a person twice: the Fly bot's hourly poller DMs «🔴 Workflow FALLIDO»,
and GitHub emails the failure.

## Local scheduled jobs (the curator's laptop)

Anything needing an LLM backend or a residential IP runs here, not in CI.

| When            | How     | Script                                                                                                                                                                                                                                                                                                                      |
| --------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 06:45 daily     | launchd | `scrape-ci-blocked.sh` — the adapters runners cannot reach or that do not fit in the nightly (`paro`, `pleno-agendas`, `asociaciones`, `obras`, `procesos-selectivos`, `sindicatura`, `consell-cv`, `sindic-expedientes`, `rendicion-cuentas`, `transparency`, `pleno-actas`, `pleno-videos-regmeet`, `agua`, `agua-pares`) |
| 07:30 Mon + Thu | launchd | `review-sweep.sh` — reads every public route, plus one data-picked instance of each `:param` route, as a visitor; then `triage:senalamientos` leaves `editorial/senalamientos/<date>.md`, each live flag with its figures located and a second reading (report-only, commits nothing)                                       |
| 08:30 Mon       | launchd | `auto-curate-promises-daily.sh` — `/promesas` status-change miner                                                                                                                                                                                                                                                           |
| 09:30 Mon + Thu | launchd | `hallazgos-pipeline.sh` — transcribe → extract → recover one stranded extraction → verify → push (no auto-curate since 2026-11-22)                                                                                                                                                                                          |
| 10:15 Mon       | launchd | `press-lab-pipeline.sh` — `/laboratorio/prensa` press fact-check pass                                                                                                                                                                                                                                                       |
| 11:00 daily     | cron    | `monitor-health-cron.sh` — first `colas:rehacer` (rebuilds curator queues gone stale by a retraction, never one holding an unapplied choice), then the digest                                                                                                                                                               |
| after hallazgos | launchd | `com.civicpulse.parte-tras-plenos` — the same `monitor-health-cron.sh`, started by the marker `hallazgos-pipeline.sh` leaves on exit (`WatchPaths` on `.cache/parte-tras-plenos/`); see «The run's last lines and the digest after it» below                                                                                |

### Cadence: why the LLM agents are not daily

Until 2026-09-23 the four agents that call the model ran every morning. They
use `claude-code` on the Max plan, which costs no cash but draws on the same
quota as interactive sessions, and their own logs showed most of those runs
producing nothing: the promise auto-curator's digests had auto-published and
queued nothing for two months, the press pass kept extracting claims no source
could verify, `hallazgos` had pushed no new finding since late July because
plenos are roughly monthly, and the reader sweep — the largest consumer — was
re-reading pages whose data had not moved. So `review-sweep` and `hallazgos`
run Monday and Thursday, `press-lab` and `auto-curate-promises` on Mondays, and
`scrape-ci-blocked`, which makes no model call, stays daily. Per-run caps did
not go up to compensate: raising them would spend the saving back.

What moved with it, so the health digest does not cry wolf on a normal gap:
`check:cron` reads `Weekday` and array-form `StartCalendarInterval`;
`check:runs` gives these passes 192h (the Thursday→Monday gap plus one missed
run), and counts an extraction run that found its queue empty with claude
answering as a run (`extraccion:pendiente --constancia` leaves the manifest,
only when every transcript is extracted or acta text); `DIAS_FRESCURA` and the
transcription/extraction stall alerts are five days; and the press-lab snapshots
carry a nine-day budget (`local-llm` class in `snapshot-cadence.ts`) so
`/lab-health` does not paint them stale every Monday morning. The cost is
latency: a new pleno video, or a sentence a data change has made false, can wait
up to four days for its pass.

The detail routes (`/plenos/:id`, `/hallazgos/:id`, `/cargos/:slug` and the
rest) are read through one instance each, which `scripts/lib/fichas-representativas.ts`
picks from the snapshots on every run; none was read by any pass before
2026-09-29. The pick moves only when the data does, so the content-hash cache
still holds, but a moved pick is a new key: the next sweep reads that page
cold, and `check:surfaces` reports it unread until then. The pleno instance
opens its tabs (`[pestanas]`), so it costs several pages' worth of fragments;
what one would cost is measurable for free, before spending anything, by
pointing the reader at a dead backend: `env -u OPENAI_API_KEY -u
ANTHROPIC_API_KEY LLM_BACKEND=claude-code CLAUDE_CODE_BIN=/nonexistent npm run
review:surfaces -- --json <keys>` prints each key's characters and fragments.
Unsetting the keys is not optional: `buildBackendChain` falls through from
`claude-code` to any metered backend whose key is in the environment.

### launchd or cron: the rule, and the two times it was applied wrong

**A launchd user agent runs inside the Aqua session and can open the login
keychain. A cron job cannot** — `env -i … claude -p ok` exits 1 with
«Not logged in». So: **agent for anything that needs the credential, cron for
the purely deterministic.**

The trap is deciding which is which by reading what the script _calls_. Twice
that was wrong, and both were silent:

- `auto-curate-promises-daily.sh` calls the model outright and was in cron
  anyway. It failed every morning from 2026-07-08 for 49 days, and pinned
  `/departamentos` to a 6 July stamp.
- `scrape-ci-blocked.sh` really is deterministic — until its `git push`. The
  pre-push hook reads the touched routes **with the model**, so from cron it
  published every morning with «SIN REVISAR: ningún backend respondió» against
  all of them. The scraping never needed the credential; publishing it did.

So the rule has a second clause: **pushing drags in the hook, and the hook needs
the credential.** `monitor-health-cron.sh` is the one that genuinely stays in
cron — it neither calls the model nor pushes. Its second caller,
`com.civicpulse.parte-tras-plenos`, is a launchd agent only because a file
change starts it, which cron cannot do; it needs no credential.

And a consequence, once the hook could finally run: **the review does not fit
inside a push.** Git opens the SSH connection and _then_ runs the hook, so a
multi-minute read leaves it idle until GitHub drops it. Measured twice on the
same commit — 474 s then 367 s, «Connection to github.com closed by remote
host», push failed both times. Caching does not save it: the cost is one route
whose model call hangs and is killed at the 180 s timeout, doubled by the
retry, on every push whether warm or cold.

So `scrape-ci-blocked.sh` runs the hook itself — `PREPUSH_RANGE=… sh
.husky/pre-push`, the escape hatch the hook documents for exactly this — and
then pushes with `--no-verify`. Same routes, same range, same report in the
same log; the connection is only open for the transfer, which takes about two
seconds. This is safe **because the hook is advisory**: every path in it exits
0 and its whole job is to print. Give it something that must genuinely block a
push and this `--no-verify` has to be revisited.

Install the agents with `scripts/launchd-install-llm-pipelines.sh` (its `probe`
subcommand checks keychain, PATH and TCC) and
`scripts/launchd-install-auto-curate-promises.sh`. A job must live in exactly
one scheduler: leaving the old `crontab` line behind runs it twice.

`scrape-ci-blocked.sh`, `auto-curate-promises-daily.sh`, `hallazgos-pipeline.sh`,
`press-lab-pipeline.sh` and the retired `auto-curate-weekly.sh` all
commit and push, and all share `scripts/lib/cron-git.sh`. `review-sweep.sh`
shares the branch guard and nothing else: it is report-only and writes no
commit, because a reader-review finding is a lead for a person, not data. It **refuses to run
off `main`** — before the pull and before any model call — because on a feature
branch they would rebase _that_ branch onto `origin/main`, commit there, and
then push an untouched local `main`, so the run's work would never reach the
site. A skipped run exits 0; it is not a failure. `CRON_GIT_ALLOW_BRANCH=1`
overrides it for a deliberate off-main run — and brings the old hazard back with
it: if a `git pull --rebase` fires under you mid-work, `git rebase --abort` is
the safe exit. The same helper limits each commit to the paths its own cron
owns, so whatever else is staged stays staged.

That check is not a one-off at the top. It **records the HEAD it approved** —
the ref, plus a count of branch switches read from HEAD's reflog, because a
branch can be left and re-entered and the name alone would match again — and
**re-checks it before every later git write**: the opening pull, the `git add`,
the commit and the retry pull. A run whose branch moves under it (an agent
branching off mid-run is how commit 30277ab landed on a feature branch) stops
there. It commits nothing, discards nothing, prints the `git status` of the
snapshots it produced so you know they are still in the working tree, and exits
**non-zero** — unlike the opening guard, because a run that did the work and
cannot publish it _is_ a failure. Under `CRON_GIT_ALLOW_BRANCH=1` or the
`PRESS_LAB_NO_REMOTE` rehearsal the branch it pins is the one you actually
started on, not `main`.

`scripts/cron-install-hallazgos.sh` and `scripts/cron-install-press-lab.sh`
are retired: they refuse to install (a crontab line would run the agent a
second time, and daily), and only `uninstall` still works, to remove an old
line.

### When the push is rejected

The reader review's minutes are also the window in which `main` moves. On
2026-10-27 a single `git push` lost that race with `fetch first`, and the script
exited saying «el próximo run reintenta». That was false: the nightly rewrote the
same JSON that morning, so every opening pull collided with the unpublished
commit, aborted and scraped nothing, until a person undid it on 2026-11-01.
Since `scrape:agua-pares` runs only in this cron, a jam there leaves that data
with no other path, and `check:cadence` takes 15 days to say so.

`scrape-ci-blocked.sh` now recovers in three places:

- **The same run** retries the push through `cron_git_push_con_reintento`
  (`CRON_GIT_PUSH_INTENTOS`, default 5), and each retry waits, rebases and
  re-derives, in that order. The wait comes before the rebase, the reverse of the
  nightly's Commit step, because waiting after it reopens the race. The review is
  not repeated: what the rebase brought was reviewed by whoever pushed it, and
  three more minutes would be another window.
- **The next run's opening pull** resolves the conflict when every conflicted
  path is a derived node or is listed in the script's `SNAPSHOTS`: it takes
  origin's side and scrapes on top. Those snapshots are not all idempotent
  (`agua.json` and `paro.json` merge with their own previous output, and SINAC
  shows only its latest bulletins), so the local commit is saved first, at
  `refs/respaldo/cron/<sha>`, with the ref named in the log. To read the discarded
  side: `git show refs/respaldo/cron/<sha>:public/data/agua.json`.
- **A morning with nothing new** still publishes a pending commit. It used to
  exit on «no changes» before reaching the push.

Three cases still stop the run, and all three leave the commit local. If the
retries run out, the next run picks the commit up. If `refresh` fails after a
rebase that brought something in, the run does not publish, because a derived
node nobody rebuilt is what `tests/data-graph-frescura.test.ts` reds on; the next
run picks that up too. If anything else is in conflict, a curated file above all,
the whole rebase aborts and the run scrapes nothing. That one needs a person, and
`check:cron` says so (`cron-sin-publicar`, `cron-pull-atascado`).

A conflict resolved this way logs `pull-estado ok`, so `check:cron` stays quiet
about it: the local side's only trace is the ref and the lines in
`scripts/logs/scrape-ci-blocked.log`. A row only that side held would not raise
anything. To look: `git for-each-ref refs/respaldo/cron`.

Only this cron declares `CRON_GIT_RASPADOS_PROPIOS`, because only a snapshot's
owner can promise to scrape it again. The other pipelines keep aborting on such a
conflict.

### Extraction: re-probed, and recovered when a run fails

Since 2026-11-22 (plan step 0.2) `hallazgos-pipeline.sh` re-runs the claude-code
probe (`scripts/lib/claude-probe.sh`) immediately before each extraction, not
only at 09:30. On 2026-11-19 the morning probe passed, the OAuth session expired
while `51k7yx` was being transcribed, and its 311 windows all failed. A failed
re-probe marks the run DEGRADED from that point and leaves the transcript on
disk.

A recovery pass then extracts what earlier runs left behind:
`npm run --silent extraccion:pendiente -- --why` lists the transcripts that are
**audio** (`src/lib/transcript-kind.js`; acta text is the secretary's summary,
not what was said, so a quote from it is not a councillor's words), pass the
extractor's quality gate, and have no claims — or were extracted only partly
(windows left unanswered, listed in `.cache/extraccion-parcial.txt`) — newest
first. Its stderr, in the run log, says what it left out and why. At most
`RECUPERA_MAX` (1) per run, since an extraction costs ~465 claude-code calls,
and each recovered session also gets its vote suggestions.

The extractor exits 1 when it gets nothing, whether claude died or the session
really yields nothing, so after a failure the run probes claude again. If claude
is down, the attempt does not count. If claude is up — or the attempt left the session partial again, which a window that never answers would do every run — it counts in
`.cache/extraccion-fallos.txt`, and after `FALLOS_MAX` (3) the session moves to
`.cache/extraccion-sin-declaraciones.txt` and is no longer retried
automatically, so it cannot block the rest of the queue; delete its line to
retry it. `extract-pleno-claims --pending` run by hand has no audio filter and
would extract acta text too.

### The run's last lines and the digest after it

Since 2026-11-22 (plan steps 0.3 and 0.4) a run ends with three things.

**A yield line**, from `npm run --silent rendimiento:plenos`
(`src/scraper/rendimiento-plenos.ts`):

- extracted claims from **audio** sessions that carry a bloc of
  `SPEAKER_GROUPS`, over all claims from audio sessions (acta-derived claims can
  never carry one); a `speakerGroup` outside that list is counted apart, never
  as attribution;
- the claims served to the site apart, so the line is not read as what the site
  shows;
- speaker maps that are finished (`isMapComplete`), with how many wrote chunks
  off, how many are half done, how many cannot be read, and how many sessions
  with a finished map have no claim with a bloc;
- the newest published finding. Since 2026-11-22 only a person publishes one.

Whatever could not be read prints «?», never 0. Attributing to a bloc with one
seat names a person (`singleSeatBlocs`, tier C), so the unattended ceiling is
well under 100 %. The same line, and the last run's verdict below, are in
`monitor:health --explain` and at the end of every digest it sends (outside the
fingerprint, since the days-since-finding change daily). Both are printed on
nights where nothing changed too.

**A verdict against the previous run** (`.cache/rendimiento-plenos.json`,
disposable; a file that cannot be read is said so). «DEGRADADO» used to mean
«the manifest has any error or warning», which was every run from 26-10 to
19-11. Now it means the run did worse:

- a numerator of attribution went down: claims with a bloc, sessions with a
  bloc, or maps finished **without** written-off chunks (a map that is finished
  only because it gave up on its failed chunks is not new attribution);
- or one session lost claims with a bloc, even if another gained more;
- or the manifest has more errors than the last run that could count them.
  Warnings are not compared: they grow with the number of windows.

A drop can be a correct retraction or relabel; it is worded «bajó desde la
pasada anterior» and a person looks. «SIN AVANCE (n pasadas)» means work is
pending and nothing went up, and says how many numerators it could compare when
not all; it
is printed but does not make the run unclean. The manifest counts are always
printed (`manifiesto: N error(es), M aviso(s)`, or «sin manifiestos en la
ventana», or «sin leer»), the last two never compared as a zero, and its
ERROR/WARN lines are copied beneath whenever there are any, on both exits.
Partial maps, a failed verify and a missing text backend keep their own words. A
DEGRADADO also reaches the digest as its own warning (`avisoDePasada`), once per
run and for five days at most, so a day with no other alert still carries it.

**A marker that starts the digest.** `monitor:health` ran only at 11:00, and a
Monday or Thursday run ends between about 10:55 and 11:45, so those days'
digest described a run half done. On any exit except a signal the pipeline
writes `.cache/parte-tras-plenos/marca` (written aside and moved over it: the
agent watches the directory, and rewriting an existing file in place does not
change it). The launchd agent `com.civicpulse.parte-tras-plenos` (installed by
`launchd-install-llm-pipelines.sh`) then runs `monitor-health-cron.sh` with
`PARTE_ORIGEN=hallazgos-pipeline`, logging to
`scripts/logs/parte-tras-plenos.log`. It is a separate agent rather than a call
from the pipeline because a hung digest inside it would keep
`com.civicpulse.hallazgos` alive, and launchd does not start a second instance
of a running job. `check:cron` judges it by its marker: its log must be newer
than the marker within the usual tolerance. **Known gap:** a run killed by a
signal after 11:00 writes no marker, and the 11:00 digest stepped aside for it,
so that day has no digest; the next 11:00 one covers it. With the signal traps, bash acts on a
manual `kill` only when the current step (whisper, say) returns.

Both locks now hold the pid of their owner. `monitor-health-cron.sh` takes its
own (`scripts/.monitor-health.lock`), so the two callers cannot send the same
Telegram twice or rebuild the queues at once. The 11:00 run steps aside only
while the pipeline is really running: a live process named
`hallazgos-pipeline.sh` whose pid is in the pipeline's lock. A lock whose pid is
gone is a run that died; it is taken at once, since that is the day the digest
must go out (a lock without a pid falls back to its age). Each guard inside
`monitor:health` is cut at 10 minutes and reported red with that reason; the
cut kills `npm`, not what it started.

Fixed on the way: the stale-lock test in `hallazgos-pipeline.sh` and
`press-lab-pipeline.sh` read `find`'s exit code, which is 0 whether or not it
matched, so every lock «was stale» and was stolen; neither lock had ever stopped
a second run.

### The speaker-map sweep: a job measured in weeks, not nights

`hallazgos-pipeline.sh` carries one step that is not a nightly refresh but a
**multi-week backlog burn**: `extract:speaker-map` works through the sessions
that have no `pleno-speaker-map/<id>.json`, ~18 chunks per run (Mon + Thu) against the
Gemini free tier's 20 requests/day. `npm run speaker-map:backlog -- --why`
reports where it is. Two gates sit in front of it (decision 4.4, 2026-11-22):

- **Under the LOREG freeze the whole step is skipped.** The run asks
  `npm run --silent veda:activa` (the shared `isFrozen`, via
  `scripts/lib/veda.ts`) and logs `veda electoral: <date|no>`; if the query
  fails it is treated as a freeze. Every script that writes `speakerGroup` or a
  speaker map checks the freeze itself too — `tests/veda-escritores-atribucion.test.ts`
  reds on one that does not.
- **At most `REATRIBUCION_MAX` (2) already-published sessions get groups per
  run.** A newly mapped session is joined to its map by `atribuye_con_mapa`,
  one of two ways:
  - **Already published** → `npm run reunir:atribucion -- --write --max 1
--pleno <id>`: the extractor's join applied to the statements already
    extracted (no model call, no new ids, no text backend needed), never over
    an existing or signed group or one a finding withdrew, and holding back
    one-seat groups. Until 2026-11-23 these were re-extracted, and the
    extractor's orphan guard refuses that for any session a finding cites
    (`<id> SKIPPED — n cited claim(s) would be orphaned`), so the session sat
    on the pending list forever and published no group.
  - **Nothing published yet** → re-extracted (`extract:pleno-claims`), not
    capped. A re-extraction an extractor guard leaves without effect
    (`PRESERVED`/`SKIPPED`/`CONSERVADA`) stays on the list.

  The rest keep their new map and go into
  `.cache/reatribucion-pendiente.txt` (gitignored), which every later run works
  through under the same cap — a complete map takes a session out of
  `speaker-map:backlog`, so without the list nothing would ever join it. The
  same list catches a re-extraction held for lack of a text backend, and a join
  or re-extraction that failed. The run logs every join outcome separately,
  zeros included: `re-unión de sesiones publicadas: N unida(s) · N sin nada que
unir · N no intentada(s) · N fallida(s) · N en espera por el tope`. Only
  `unida` spends cap; `unida` and `sin nada que unir` (the map vouches for
  nothing publishable that is missing) leave the list; `no intentada` (no
  readable transcript, no extracted statements, freeze) and `fallida` stay. A
  join counts as an extraction for the verify gate, so the same run rebuilds
  what is published with `verify:pleno-claims` and stamps
  `pleno-claims-suggestions.json`; if that verify fails, the log names the
  sessions whose groups are in the suggestions but not yet published.
  `reunir:atribucion` without `--write` is a dry run, and `--max` raises the
  cap for a run someone reviews. Under the freeze, `extract-pleno-claims` also
  refuses to re-extract a session that already carries groups (re-extracting
  would strip them), `reunir:atribucion --write` refuses outright, and
  `verified-rebuild` refuses a recomposition that would add or change a group,
  so a re-attribution whose verify failed just before the freeze waits for its
  end. A freeze longer than eight days leaves `check:runs` reporting the
  speaker-map pass overdue: that is the freeze, not a dead step.

Three things follow from the shape, and each one has cost a night or more:

- **A backend outage must not stop it.** This step runs on `GEMINI_API_KEY`,
  which is not the text backend the rest of the pipeline uses, and Gemini's
  daily quota does not accumulate. The preflight therefore marks the run
  DEGRADED and skips only the steps that need the text backend (extraction,
  auto-curation, the post-map re-extraction) rather than exiting. It used to
  `exit 0` on the whole run, and on 2026-08-15 a claude-code outage cost a full
  night of unrelated quota — the same shape as the nine-day keychain incident
  below, at one night a time.
- **The audio is cached in `.cache/speaker-map-audio/`** and dropped when a
  session's map closes. A long pleno needs several nights, and re-fetching a
  2-to-4-hour video for each of them is both waste and, most likely, what got
  the downloads refused on 2026-08-13.
- **A chunk that keeps failing is written off, not retried forever** — after
  `GIVE_UP_AFTER_ATTEMPTS` separate nights, stamped with the prompt version and
  coverage floor that gave up on it. Move either and every write-off reopens.
  The hole stays declared in the map's `failedChunks`; what stops is the asking.
  It is a **spend limit, not a verdict on the audio**: `15uvjew` chunk 8 failed
  at exactly 66% three times, looked deterministic, and passed clean on the
  fourth. Coverage failures here are flaky, so a retired chunk may well be
  readable — which is why the gap stays visible and the gate stamp lets a whole
  cohort of them back in.

Watch it through `check:runs`, which now has a rule that can fire on a run with
no attempts at all: a manifest carrying `owed > 0` and `attempted: 0` is an
error (`nothing-attempted`). Every other rule there is gated on `attempted > 0`,
so a pass that died during setup was unfalsifiable — `extract-speaker-map`
crashed on its download two nights running and `check:runs` printed a ✓ over
both. `owed` comes from `speakerMapBacklog()`, the same function the pipeline
picks its work from. It is optional by design: a pass that cannot cheaply count
its backlog omits it and is judged as before.

### Why the repo lives in `~/dev/`, not `~/Documents/`

macOS TCC protects `~/Documents`, `~/Desktop` and `~/Downloads`, and the two
schedulers fail there in opposite directions. Measured on 2026-08-11 with a
one-shot probe agent:

|                                    | cron                    | launchd user agent               |
| ---------------------------------- | ----------------------- | -------------------------------- |
| read the repo under `~/Documents/` | ✓ (FDA granted to cron) | ✗ denied — `pwd` came back empty |
| unlock the login keychain          | ✗ `Not logged in`       | ✓ `claude -p` exits 0            |

Neither could do both, and that cost nine days: from 2026-08-03 the
`claude` credential moved into the login keychain, cron stopped being able to
read it, and `hallazgos-pipeline` deferred every morning while
`press-lab-pipeline` no-opped its LLM steps. No transcription, no extraction,
no findings, and `monitor:health` printing `✓ sin avisos` throughout because it
measures source freshness and the deterministic scrapers kept running.

Moving the checkout out of `~/Documents/` removes the TCC half for every
scheduler at once, without granting Full Disk Access to `/bin/bash` — a
permission that would apply to every bash script on the machine, not just
these. Keep the repo outside the three protected directories.

The 2026-07 plan documents under `docs/superpowers/plans/` still say
`~/Documents/CivicPulse`; they are a record of what was true then and are left
alone deliberately.

`launchctl list` may still show `com.civicpulse.munigraph.{bot,export}` in that
failed state. They are leftovers from before the bot moved to Fly.io and the
export became a GitHub Action; nothing depends on them.

## The bot

Deployed on **Fly.io** — app `munigraph-ribarroja`, region `cdg`, webhook mode
(`WEBHOOK_URL` set), SQLite on a persistent volume. It ran locally under launchd
and then Docker Compose during development; neither is the runtime now, and
`bot/docker-compose.yml` is for local work only.

Deploys must run from the repo root, because the Dockerfile reads
`queja-router` and `officials.json` from the monorepo:

```bash
flyctl deploy --config bot/fly.toml --dockerfile bot/Dockerfile --remote-only .
```

Full setup, secrets and volume creation: the header of `bot/fly.toml` and
`bot/DEPLOY.md`.

The webhook only accepts Telegram. At boot the bot registers it with a `secret_token`
derived from `BOT_TOKEN` (`bot/src/services/webhook-telegram.ts`) and requires that
header on every update: anything without it gets 401 before its body is read, and
anything that is not a POST to the webhook path gets 404. There is no extra secret to
set, and it rotates with the bot token. Until 2026-09-17 it had none, and anyone could
post an update claiming to be any account, the admin included. `/health` reports
`webhookAuthenticated`; if the bot stops answering right after a deploy, check that
field first — a registered secret that differs from the required one mutes the bot.

Outside a private chat it only answers the public commands (`COMANDOS_PUBLICOS`,
`bot/src/services/solo-en-privado.ts`): until 2026-09-17 every command replied wherever
it was typed, so an admin's `/curar` in a group showed the whole unreviewed draft to
everyone there, and a resident's `/mis` their complaints. Group joining is disabled in
BotFather as well; the guard keeps that true if the setting is ever switched back on.

grammY answers 500 to an update still running after ten seconds and lets it run on, so
Telegram resends it — and moves on to that chat's next updates — with the first one
still in progress. The conversations plugin cannot take two updates of one chat at
once: on 2026-09-28 a repeated last step of `/queja` created a second queja with its own
review cards and hung both deliveries, and every later update from that resident did
the same until a restart. The first middleware (`bot/src/services/una-vez-y-en-orden.ts`)
drops an `update_id` seen in the last day, runs one update per chat at a time, and logs
a failing update instead of rejecting it, because a rejection after the timeout crashed
the process. In `flyctl logs`, `telegram.repetido` is a resent update that was not
handled again and `telegram.update` one that failed; a run of either means the Telegram
API, or a queja's card lock, is slow. Both live in memory, which is one more reason the
bot stays on one machine.

Besides the webhook, the bot runs its own hourly ticks. One anonymizes the queja
photos on the volume (`QUEJAS_PHOTOS_DIR`) and needs `GEMINI_API_KEY` and
`GEMINI_NIVEL=pago` — the same statement that turns on the text review, because the
image may only go to Gemini on Google's paid terms (/aviso-legal says so): without
either it holds every photo, and its boot line says which one is missing. On a confirmed `/olvidar` the
bot dispatches `pull-quejas.yml` with `GITHUB_DISPATCH_TOKEN` (a fine-grained token
limited to this repository, «Actions: Read and write»); without it, the withdrawal
waits for the daily run.

Another tick, hourly, moves a registered queja to `silencio_negativo` once its plazo
has lapsed, counted in the sede's calendar of días inhábiles (`FESTIVOS_DE_LA_SEDE`
in `src/scraper/queja-router.ts`). That table is copied by hand, a whole year at a
time, and a year can only be completed once the DOGV publishes its local holidays,
between mid-November and early December (18-11-2024 for 2025, 14-11-2025 for 2026,
4-12-2026 for 2027). A plazo that ends in a
year the table lacks is not decided: the queja stays `registrada`, which the cron
said only in its log. Since 2026-09-30 `/health` goes degraded 30 days before the
nearest such nominal day (`AVISO_SIN_CALENDARIO_DIAS`), so `ops-alarm.yml` goes red
from 2 December at the earliest, with the source already out or, as in 2026, due within days; the line says how
many quejas, which year, and where to add it. Merging the year redeploys the bot and
clears it. The access requests the reportajes publish count their plazos with three
calendars (`src/scraper/calendarios-inhabiles.ts`) that nothing alarms on: add the
year there too, as each source comes out — Madrid's local holidays come out in
December (BOCM, 12-12-2025 for 2026, 14-12-2026 for 2027).

## Health checks

All report-only inside `scrape:all`; run any of them directly.

| Command                           | Catches                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `check:relations`                 | cross-snapshot FK breakage (findings→claims, votes→plenos, …)                |
| `check:cadence`                   | snapshots past their expected refresh interval                               |
| `check:runs`                      | a run that reported success without doing work — or without trying           |
| `check:citations`                 | a published claim whose citation no longer holds                             |
| `check:guards`                    | a guard in this table that nothing invokes                                   |
| `check:drift`, `check:vocabulary` | upstream shape / vocabulary changes                                          |
| `check:corpus`, `check:retrieval` | embedding corpus integrity, self-retrieval probe                             |
| `check:finding-quotes`            | a `/hallazgos` quote untraceable, stale-marked, or not from audio            |
| `check:transcripts`               | degenerate transcripts in the published corpus                               |
| `check:json`                      | unparseable snapshot or merge-conflict marker (also in pre-commit)           |
| `check:automation`                | which action classes are gated, and on what measurement                      |
| `check:summary-gate`              | a summary reproducing any version of a quote the gate withholds (ids only)   |
| `check:data-graph`                | the hand-written dependency graph drifting from what scripts do              |
| `check:queues`                    | a curator worklist describing findings that no longer exist                  |
| `check:surfaces`                  | public pages nobody has read lately, or a reader-review flag left standing   |
| `check:indicadores`               | a `/eficiencia` figure that no longer resolves to its source cell            |
| `check:eficiencia-findings`       | a signed ficha asserting a figure its source has since revised               |
| `check:resultados-replicas`       | an institution's published reply whose figure is no longer on the page       |
| `check:dea`                       | a frontier score that no longer reproduces, or names a third party           |
| `check:competencias`              | a nightly `officials.json` moving the name printed beside a published figure |
| `check:sparse`                    | a working tree pruned by a foreign `sparse-checkout` (also in pre-commit)    |
| `check:hooks`                     | a worktree where git silently skips the hooks (pre-commit, `monitor:health`) |

`check:guards` is the one that keeps this table honest, and on 2026-08-12 it
found three of these — `summary-gate`, `data-graph`, `queues` — defined,
tested, and invoked by **nothing**: not a workflow, not a pipeline, not a hook.
That is its own documented failure mode 1. Every guard is wired now; a few still
have no fault injection, and it says so rather than counting them as proven.

It happened again on 2026-08-23, with the most delicate one: `check:competencias`
— the only thing standing between a nightly scrape and a change to which living
person appears beside a published figure — shipped with the competencias layer
and was invoked by nothing for eleven days, so `check:guards` had been exiting 1
on main that whole time. Wiring is not a finishing touch; it is the difference
between a control and a decoration.

And wired is not read. `check:summary-gate` has run in the nightly since it was
wired, and from 2026-08-27 it blocked every night on a signed summary that
printed a withheld quote almost whole — as a `soft_failures` line in
`scrape-all.sh`, which no screen reads. A reader found it by hand a month later.
It runs in `monitor:health` now, printing ids and never the literal, since that
digest travels by Telegram.

**Three traps in `--inject` itself**, all found by using it. It refuses to inject
into a file with uncommitted changes and says so in a line that is easy to skim
past — with nightly churn in the tree it will skip a guard and still finish
cheerfully, which is «green by not running» one level up. A guard can be
wired, tested and still toothless: `check:drift` reported `✗` for a year because
the one figure its injection targets carried a `scope` note that exempted it from
the threshold, and `check:solicitudes` read the very block its injection removes
as SALTADO, exit 0, from the day both were written (2026-08-27) to 2026-10-06. A
manifest without `porClaseDocumental` cannot be legitimate — its one writer
always emits it, and `/laboratorio/cobertura` would print a 0 for every class —
so it is a red now (`[sin-cruce-documental]`). And a red exit proves nothing on
its own: on 2026-10-04 the `check:veredictos` injection corrupted
`pleno-claims/index.json`, a file that guard never opens (silent, and copied from
`check:cobertura`'s), while between #226 and #228 the same guard already exited
1 with nothing injected, so any injection would have read FIRES. Since
2026-10-05 each injected guard runs once on the untouched tree first; one that is
already red is reported **SIN PRUEBA** with its exit code (reported, not fatal:
some guards are red by design), and an injection may name the mark its guard
prints for that fault (`espera`), so a red run without it counts as unproven
too. Read the per-guard line, not the exit code.

Baselines (`.vocabulary-census.json`, `.transcript-check-baseline.json`) are
**committed on purpose**. Gitignored, CI would write a fresh one each night and
report "no change" forever.

`check:vocabulary` is the exception to "report-only": any finding exits 1, and
`monitor:health` sends it in its digest, because until 2026-10-19 a new
upstream value warned with exit 0 and nobody read it. Three things keep that
from being noise: a field only counts as vocabulary if its values repeat and
its name is not an id, link, date, stamp or email; words a translation of ours
writes (`CAMPOS_TRADUCIDOS` in `src/scraper/vocabulary-census.ts`) are not
findings, and the upstream word is watched in its own field (`sourceStatus`);
and accepting stays a human step — check the parser handles each value, then
`npm run check:vocabulary -- --accept` and commit the census.

`check:citations` is split across two runners, and the split is the point. The
free structural half (does every claim cite a source that exists, is every quote
verbatim in its excerpt) runs in `scrape:all` with `--offline`. The URL probe
runs in `scrape-ci-blocked.sh`, because it needs a residential IP for the same
reason the adapters there do — a runner would mark most of the corpus
`unverifiable`, find nothing, and report a clean bill of health. The blocking
copy runs at promote time, against the draft.

It probes the evidence refs on published `pleno-findings.json` rows as well as
journalist-report sources — mostly PLACSP tender permalinks, which nothing
followed until 2026-08-09. That is a different question from
`check:relations`' `findings-crosschecked-tenders`, which joins the same refs
against `tenders.json`: the join catches a fabricated expediente, the probe
catches a link that has rotted, and neither substitutes for the other. Note
what `alive` can and cannot mean on PLACSP — it answers 200 for a deeplink id
it does not recognise, so a live status proves the permalink resolves, not that
the tender is behind it. Findings ride with the published corpus only, never
with `--draft`: another curator's link rot must not block a promotion.

### Proving the guards still guard

```bash
npm run check:guards            # wiring: is each guard above invoked anywhere?
npm run check:guards -- --inject   # break what each one watches, confirm it fires (worktree only)
```

`--inject` mutates real snapshots, restores them from git, and **verifies the
restoration** (exit 2 if it cannot). It refuses to touch a file with uncommitted
changes, and since 2026-10-06 it refuses to run at all in the **main checkout**
(exit 3, nothing written): the
[local agents](#local-scheduled-jobs-the-curators-laptop) commit and push from
there on their own schedule, so a commit landing mid-injection would publish the
corruption — one injection raises a published `sin-datos` to `verificado`. That
includes any plain clone: it is its own main checkout and cannot be told apart
from the curator's, so a clone pays one `git worktree add`. Run it from a
worktree; the refusal prints the commands
(`git worktree add --detach .claude/worktrees/inyeccion`, link `node_modules`,
copy the two gitignored inputs it reads, run, `git worktree remove`). The wiring
audit writes nothing and runs anywhere, and it is the only half the nightly
runs. It also names every guard it has no injection for, rather than letting a
partial pass read as full coverage — as of 2026-08-03 that is 11 of 15. Before a
guard's first injection it runs that guard on the untouched tree: an injection
only proves something against a guard that was green without it. The overlay
injection of `check:veredictos` needs the gitignored base on disk; without it, it
reports «not exercised» rather than a silence it did not measure.

### The health digest: red, clean, or «sin comprobar»

Besides the guards, the digest warns when `yt-dlp` is over 28 days old or does
not answer. It does not know whether a newer release exists.

`monitor:health` runs every guard in its list and reads each one four ways
(`clasificarGuarda` in `src/scraper/health-monitor.ts`): **red**, exit ≠ 0 — a 🔴
integrity alert, even when the output also says SALTADO; **clean**, exit 0;
**«sin comprobar»**, exit 0 with the guard saying in its own words that it
measured nothing, or nothing of one part: «SALTADO» or «NO COMPROBADO»; or
**«nada todavía»**, exit 0 with «SIN RÉPLICAS TODAVÍA», when what it guards has
never existed. That last one is a plain note in the day's summary
(`monitor:health --explain`), never in an alert, with no streak, and
only `check:resultados-replicas` prints it, after asking git that the file is not
a lost one: tracked or in the history but absent from disk is red. Until
2026-10-06 the digest knew only the first two. `runCheck` read any exit 0 as
clean, so `check:queues` without `editorial/`, `check:verified-compose` and
`check:veredictos` without the gitignored base, `check:solicitudes` without a
manifest, `check:basemap` and `check:wms` with their service down and
`check:officials-corrections` against a 403 all reached the screen as
«integridad: sin fallos» and «✓ sin avisos». Each guard printed its skip
honestly; the digest folded it in.

Now the `--explain` line never says «sin fallos» while one is pending, each skip
prints its own reason underneath, and the closing line drops its ✓ («sin avisos,
pero … sin comprobar … — eso no es un visto bueno»). The match is strict on
purpose — upper case, whole words — because the same family appears in lower case
in every night's clean output: `no-comprobado 0` in officials-corrections'
counts, «saltados 24 binarios» in `check:privado`. **A guard that gains an exit-0
path that measures nothing must print one of the two markers**; worded any other
way, the digest reads it as clean.
Five guards on the list broke that until 2026-10-12, each honest in its own
words and read as clean: `check:privado` with nothing to scan,
`check:eficiencia-findings` with no published ficha, `check:hooks` outside a
repository, on a machine without git hooks or with no `.husky/` hooks,
`check:officials-corrections` without its corrections file and `check:runs`
without `.run-manifests/`. They now say NO COMPROBADO, and
`tests/guardas-marca-sin-comprobar.test.ts` drives each real guard into that
state and feeds what it printed to `clasificarGuarda`.

**When a skip alerts.** Not on its first day: the chronic case is a public site
answering 403, and a red every night for that teaches everyone to mute the
channel, which mutes the real alerts with it. Not never, either: that is a guard
that stopped guarding, visible only in a log. After 7 consecutive calendar days
the same guard raises a 🟠 `sin-comprobar:<check>` warning with its own reason
line — which names the part it skipped, such as veredictos' base comparison or
officials-corrections' `vigencia` axis — the day the streak began, and the two
ways out: make it measure again, or retire or redefine that part in the guard.
Alone in a digest it repeats weekly rather than every 3 days, so a chronic 403
costs one message a week; beside any other alert the digest keeps that alert's
3-day cadence and the skip rides along at no extra cost. The first day the guard
measures clears the streak, and so does a red day, since that red already has
someone looking at the guard. Streak start dates live in
`.health-monitor-state.json` (`sinComprobarDesde`), written only by real runs:
`--dry-run` writes nothing. Skips still inside their first week are listed in a
«Sin comprobar» block at the end of any digest that goes out, never in its
fingerprint, so a skip appearing or clearing does not resend an unchanged
digest. Both cadences count calendar days, not multiples of 24 hours: a daily
run that starts a minute earlier than the one it is compared with no longer
waits an extra day.

## Git hooks

- **pre-commit** — `lint`, `format:check`, `check:json`, `check:secrets --staged`,
  `check:privado --staged`, `check:editorial --staged`, `check:metadatos --staged`,
  `check:sparse`, `check:hooks --desde-gancho`. Fails on errors only; lint
  warnings stay warnings, and `check:hooks` never fails it.

  The four `--staged` gates each ask what the others cannot, and the split
  is the point. `check:secrets` recognises a credential **by its shape** — a
  Telegram token looks like a Telegram token. `check:privado` catches what has
  no shape: our own submitted-application reference, our own salary target, the
  amount **we** ask for. On 2026-09-09 an NLnet proposal code went into a file
  that both deploys and is publicly readable; `check:secrets` looked straight at
  it and correctly reported zero.

  Its discriminator is that **the subject is us**, and that matters more here
  than anywhere: this site publishes councillor salaries and municipal budgets —
  that is its job. So a hit needs the line to say the pay or the ask is ours
  **and** the file to name a funder. The first version checked only the line and
  produced 66 findings over the tree, nearly all false; each of the six false
  positives is now a test. Full-tree audit: `npm run check:privado`, which also
  runs inside `monitor:health` — a gate that only inspects what arrives today
  passes everything from yesterday, and yesterday was where the exposure was.

  `check:editorial` is about **third parties**, which `check:privado` leaves out
  by design: unreviewed prose about a living person. On 2026-09-10
  `git ls-files editorial/` returned 27 journalist-agent drafts about named
  councillors, all on `main`. `editorial/` had been in `.gitignore` since
  August, but `.gitignore` only stops new files from being added — it does not
  untrack what is already tracked — and the drafts had gone in with
  `git add -f` while the repository was still private. Full audit:
  `npm run check:editorial`.

  `check:metadatos` is the one that opens the file. The other three read text,
  and a name can live inside a file's binary structure: on 2026-09-28
  `conprel_CV_2024.xls`, a real Hacienda download committed in April, turned out
  to carry two ministry employees' names — one in `LastAuthor`, one in the BIFF
  `WRITEACCESS` record that SheetJS `Props` never shows — plus the tail of a
  third in that record's padding. It reads OLE property sets and `WRITEACCESS`,
  OOXML and ODF metadata parts, comment and tracked-change authors, every
  `/Author` revision and XMP packet in a PDF, and EXIF/XMP/IPTC in images;
  policy and reasons are in `src/scraper/metadatos/index.ts`. Document
  authorship always fails unless it is an institution or a program on
  `AUTORIA_INSTITUCIONAL`; a photographer's credit stays (it is rights
  information); serial numbers, original file names, disk paths and GPS fail in
  any image; a queja photo may carry nothing at all. It reads the **staged
  blob**, not the working copy, **masks** what it finds (the CI log of a public
  repository is public), and counts an unreadable file as a failure, never as
  clean. `npm run fixture:sin-autoria -- <file>` blanks the flagged fields in
  place without re-saving the file, so a fixture stays the real download byte
  for byte outside those fields. Full audit: `npm run check:metadatos`, which
  also runs in `monitor:health` because queja photos arrive through
  `pull-quejas.yml`, where no hook runs; `-- --historia` reads every version of
  every file in any ref. Removing a file from the tip does not remove it from
  history.

- **pre-push** — reads, as a visitor would, the pages this push can have
  broken. **Never blocks**: a probabilistic check that can block a push teaches
  everyone to type `--no-verify`, and then it protects nothing. It is also too
  slow to hold a push open — see the note under the local jobs above for why the
  CI-blocked cron invokes it directly instead.

  Which pages is computed, not listed. The hook diffs `origin/main...HEAD` —
  three dots, after refreshing `origin/main` with a 10 s cap, because two dots
  or a stale ref count everything `main` moved as changed here — and hands the
  files to `scripts/routes-for-changes.ts`, which walks the import graph
  (`scripts/lib/route-graph.ts`) and returns the routes ordered: those whose own
  page module changed first, the rest by inverse fan-out. A push that reaches
  no page (tooling, scrapers, tests) says so and stops, and so does a missing
  `claude` CLI: the review runs only on `claude-code`, the $0 backend.
  `PREPUSH_RANGE=HEAD~3..HEAD sh .husky/pre-push` runs the whole hook without
  pushing.

  "Never blocks" is structural, not a promise — the promise was false for eight
  commits. Husky runs the hook as `sh -e`, and under `-e` a command that fails
  inside the EXIT trap aborts the shell with its status; the trap's `kill` of an
  already-dead preview did exactly that, so the hook printed «el push continúa»
  and exited 1. It now sets `set +e`, ends its trap on `:`, and `exit 0`s on
  every path. All three are needed: a trailing `exit 0` alone still exits 1,
  because the trap runs after it.

  It is also **bounded and partial by design**: 150 s per route, capped at
  180 s, so in practice one route fits. The low cap is the decision, not an
  oversight — the hook gives the measurements behind both numbers. What does
  not fit is not lost: `--rotate-desde` keeps the direct routes at the head and
  rotates only the tail, stalest first, so what this push left out enters the
  next one, and the Monday and Thursday sweep reads every route. The budget
  never buys silence — routes the clock did not reach are named, half-read
  pages are not cached, and `npm run review:surfaces -- <route>` is the
  unhurried pass. The build uses the launch flags the deploy uses
  (`VITE_ENABLE_PERIODISTAS`, `VITE_ENABLE_EFICIENCIA`,
  `VITE_ENABLE_CIUDAD_IA`; `tests/deploy-triggers.test.js` compares them): without them
  `/eficiencia` redirects to `/`, and the review read the landing page believing
  it was the route it had asked for. The hook takes its own free port from 4189
  up, so a `npm run preview` on 4173 neither kills it nor gets silently reviewed
  in its place.

  Because it can no longer block, its **last line is the whole report** — nobody
  reads an exit code that cannot stop anything. So every path that read nothing
  says so: a failed build prints «LA BUILD FALLÓ — revisión OMITIDA (omitida ≠
  limpia)» with the routes left unread, and a review that never emitted its
  `[review]` coverage summary prints «la revisión NO llegó a emitir resumen —
  leídas 0 de N ruta(s)». Fault injection found the old hook printing «parcial
  por diseño» over a Playwright crash that had reviewed zero pages. A run that
  did read ends on «revisión completa» or «revisión INCOMPLETA», with how many
  routes it read in full and how many were skipped as unchanged. INCOMPLETA
  whenever the summary names any route left unread — cut off by the budget,
  unmounted, unreachable, or SIN REVISAR because the backend did not answer.
  Until 2026-09-27 only the first of those counted, and the agents' logs held 32
  «revisión completa» lines over reviews with routes SIN REVISAR, some with all
  eight of eight. And a push that touches the map's layers
  (`src/components/LiveCity/`) is told that their prose only exists with the
  layer switched on, so this pass has not read it; the sweep reads it as
  `/ [capas]`.

**Where they run.** Every worktree runs the main checkout's hooks, because
`core.hooksPath` in the shared `.git/config` is the absolute path of the main
checkout's `.husky/_`. husky writes it relative (`.husky/_`) every time it runs
— it is not a dependency and nothing here invokes it, so someone runs it by
hand — and git resolves a relative value against each worktree's own root,
where the gitignored `.husky/_` does not exist: there git runs no hook and says
nothing. On 2026-09-27 that was nine worktrees of twelve, found because a push
printed no `[pre-push]` line. The Claude desktop app hides it: it pins each
worktree it creates to the absolute path in that worktree's `config.worktree`,
so `git config core.hooksPath` read inside one of those looks right, while
worktrees made by `EnterWorktree` or `git worktree add` inherit the relative
value.

`check:hooks` asks git where each worktree looks for its hooks and checks the
whole chain — husky's stub, its `h` runner, the `.husky/` script — because two
links fail silently and one fails open: pointed at `.husky` itself (what the
desktop app does when `core.hooksPath` is unset), git runs the script without
husky's `sh -e`, and a failing step lets the commit through. `--fix` restores
the absolute path. The pre-commit runs it with `--desde-gancho`: repair, report,
never block, because the launchd agents commit through that same hook.
`monitor:health` runs it strictly, and that is its only red — a worktree without
hooks never runs the pre-commit that would notice. It is not in `scrape:all`:
the nightly runs in Actions, where there are no hooks by design, and it would
pass there without looking at anything. `prepare` re-applies it right after
husky, on the machines where husky exists.

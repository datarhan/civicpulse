# Ciudad gemela, step 5: the AI city Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a reader can switch `/laboratorio/ciudad` to the city whose purchases and grants an AI shared out, see it beside the real accounts, and check every figure.

**Architecture:** the private run files in `editorial/` are reduced by a pure function to two public files: a small one the page reads and a download with every run in amounts and reason codes. A public check rebuilds the first from the second. The page adds a second mode; the drawn town does not change. The build leaves both files out when the switch is off, during the electoral freeze, or when it cannot tell.

**Tech Stack:** existing engine (`src/scraper/reparto*.ts`), React 18, Vite 6, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md` §5.4–§6, §8, §9, §12.

## Global Constraints

- No person, party or other municipality is named. The page says the period coincides with one government, without naming it.
- Never «mejor», «peor», «ahorro» or «derroche» about the difference. «No sabemos si la ciudad estaría mejor o peor» is the one exception.
- The difference with the council is in euros, never a direction. Directions are against inertia only.
- No model sentence is published without a person's signature on that exact text.
- Never publish `intentos[].crudo` or any field of `ficha` other than the model and program version.
- Money through `lib/formatters.js`; UI strings in both locales; both themes and 375 px.
- No metered backend and no local model started by the code.

## Decided before reading any result of the main batch

This file is committed while the main batch runs and before its output is opened.

1. **Central run:** among the 24 principal runs without a failed decision (all 24 if there is none), the one whose fifteen deviations add up to the smallest absolute distance from the per-service medians; ties go to the lowest seed. The page shows its amounts, because one run's amounts add up to the pot and medians do not, and beside them the lowest and highest of the 24.
2. **Headline:** built from the verdicts, never written by hand. With at least one direction: which services get more and which less than if nothing were touched. With none: «Sin dirección clara en ningún servicio». Same type size in both cases.
3. **2015–2020 verdicts** sit in the same table. If a direction does not hold there, the row says so.
4. **Trial batches** (real name, half step, double step; 8 runs each) show their medians beside the principal one, with no verdict: the test was fixed for 24.
5. **Every service is shown**, passed or not, in the fixed order of the list.
6. **Gemma has not run.** The page says one model was tried. The format holds a list of models, so a second one needs data and no new code.

### Amended after two reviews of this plan, still before opening any result

Where this list and a task differ, this list holds.

1. **Headline cases, all of them.** (a) A service is named as «más» or «menos» without a caveat only if the 2015–2020 verdict says the same and the median of the runs without failures has the same sign. (b) If it passes for the whole period but not (a), it is named in the headline with «no se mantiene si sólo se miran 2015–2020», or «no se mantiene sin las pasadas con fallos». (c) With no direction: «Sin dirección clara en ninguno de los N servicios probados; otros M no se prueban». (d) If every verdict is «casi iguales»: «Las pasadas salen casi iguales entre sí: no se prueba ninguna dirección». Services not tested are always counted in the headline.
2. **Central run:** the medians are over all 24. If none is free of failures, the page says the run shown has one. It is chosen on the eleven-year mean and shown year by year.
3. **2015–2020** is measured against its own chance (10,000 new trajectories on those years, same seed), its own reach and its own clean runs.
4. **Reach** is what the engine gives when a service is held at its minimum or maximum every year. It is a recipe, not a proven limit.
5. **Also published:** the whole euros the model answered (so the check repeats the rounding), each year's total spending (so the share is rebuilt), how many decisions touched a limit per service, the distance between runs beside the distance between chance runs, the lowest and highest deviation of every batch, and the hash of the download inside the summary.
6. **The check says what it did not compare:** peers, dates and sentences cannot be rebuilt from public files. On this computer it also compares the download with the private runs. The pilot is not published.
7. **Beside the figures, not at the bottom:** the panel and the year's table carry «No sabemos si la ciudad estaría mejor o peor» and «son dos repartos del mismo dinero, no una nota al Ayuntamiento». The difference has no colour. 2020, 2021, 2024 and 2025 say what happened, because the council was answering to it.
8. **Same words, same money:** the column is «Ayuntamiento, sólo compras, contratos y ayudas», because the real city shows each service's whole spending. A service that enters says «empieza con el importe del Ayuntamiento» instead of a zero difference. Peers are a share, next to the shares of both repartos, never euros. The page says the lowest and highest do not add up.
9. **Three notices, not one:** withdrawn for the election (only when `promises.json` says so), could not be loaded, and loading.
10. **Changed accounts:** the page compares the real cells with today's file.
11. **Sentences:** a sentence about the law or a fact is published only if whoever signs lists it as checked (`--comprobadas`). Marks are recomputed with today's `officials.json`. The summary carries a hash of the published texts and the check verifies it.
12. **`/metodologia#ciudad-ia` has no results,** only the method, so it stays during a freeze and says the city goes. The sentence there about nothing being withdrawn automatically gains this exception.
13. **The site is asked too:** `check:ciudad-ia-servida` runs after a deploy and in `monitor:health`, because a `[no-deploy]` commit or a red build would leave the old site up.
14. **Not in `/datos`:** the catalogue would advertise files that are withdrawn. The link and its licence are on the page. Building and signing stop during a freeze (`vedaActiva`).
15. **Kept:** the button says «Ciudad con IA» and the text at once says it is one model. The files are not in the curated list: a script writes them and a unit test replays them in CI, so a hand edit reds.

## The switch, and why it ships off

`VITE_ENABLE_CIUDAD_IA` goes in neither workflow. The maintainer still has to choose a launch date and sign or discard the sentences. Launching is adding the variable to `deploy-vercel.yml` and `e2e.yml` in the same change; `tests/deploy-triggers.test.js` reds on one alone. With it off, the site shows nothing of the AI city. The repository is public: committing the two data files publishes them there whatever the switch says.

**Before launch the maintainer decides, and the launch commit says so:** (1) whether saying that the period coincides with one government is enough, so close to a vote; (2) the sentences, signed or left out; (3) the date.

## Review Focus

- A freeze date that cannot be parsed, a missing key, or a `promises.json` that answers with the page's HTML: the AI city must be hidden.
- The accounts are corrected after the runs: the page must show the accounts that were shared out, say they have changed, and not mix the two.
- A service that starts mid-period (transport, 2016): no amount before, and never a zero.
- A run with a failed decision: counted, shown, and not called a choice.
- Signature on an older sheet: sentences must disappear, not stay with the wrong text.

---

### Task 1: what gets published, as a pure function

**Files:** Create `src/scraper/reparto-publica.ts`; Modify `src/scraper/reparto-comparado.ts`; Test `tests/reparto-publica.test.ts`

**Interfaces — Produces:**

```ts
// reparto-comparado.ts
export type Causa = 'iguales' | 'un-lado' | 'quieta' | 'pocas' | 'redaccion' | 'azar' | 'cumple'
// Veredicto gains `causa: Causa`; `motivo` stays.
export function alcance(
  ejs: Ejercicio[],
  l?: Limites,
): Record<ServicioId, { bajo: number; alto: number }>
// deviation when a service is pushed to its minimum / maximum every year (`cuadra` squares the rest)

// reparto-publica.ts
export interface PasadaPublica {
  id: string
  modelo: string
  tanda: string
  redaccion: Redaccion
  semilla: number
  limites: Limites
  huella: string /* sha256 of the private file */
  ejercicios: {
    anio: number
    valida: boolean
    intentos: number
    centimos: Reparto
    motivos: Partial<Record<ServicioId, Motivo>>
  }[]
}
export interface PasadasPublicas {
  version: 1
  cuentas: Ejercicio[]
  pasadas: PasadaPublica[]
}
export interface Firma {
  hoja: string
  firma: string
  firmadoEl: string
  fuera: string[] /* 'anio:servicio' */
}
export function pasadaPublica(lineas: Linea[], huella: string): PasadaPublica
export function repasaPublica(p: PasadaPublica, ejs: Ejercicio[]): string[] // problems; [] = same limits, sums, entries
export function corridaPublica(p: PasadaPublica, ejs: Ejercicio[], hasta?: number): Corrida
export function central(corridas: { id: string; semilla: number; corrida: Corrida }[]): string
export function resume(d: PasadasPublicas, extra: { pares; parte; fichas; generadoEl }): CiudadIA // without sentences
export function ponFrases(c: CiudadIA, hoja: Hoja, firma: Firma | null): CiudadIA
```

`CiudadIA` holds, per model: identity (model, program version, first and last day), counts (runs, decisions, first-attempt, failed), `central`, per year and service `{ real, central, bajo, alto, inercia, tope?, motivo?, frase? }` in cents, `veredictos` (with `alcance` and `hasta2020`), `pruebas` (batch, runs, medians), `frases` (`{ firma, firmadoEl, publicadas, retenidas }` or `null`). Top level: `version`, `generadoEl`, `cuentas` (fingerprint), `limites`, `azar: { trayectorias, semilla }`, `pares`, `parte` (decidable ÷ total spending, per year).

- [ ] Tests first, on `tests/fixtures/reparto-cuentas_2026-12-27.json` and invented runs: `alcance` reproduces the spec's «Farthest» column to 0.1; `central` picks the medoid, skips a run with a failed decision, breaks ties by seed; `pasadaPublica` of a line with `crudo` and a probe text yields JSON containing neither; `repasaPublica` reports a cent moved, an amount over the maximum, a missing year and an extra service; `corridaPublica` equals `corridaDe` on the same run; transport is absent in 2015; `resume` amounts of the central run add up to each year's pot; a failed decision carries `valida: false` and no reason; `ponFrases` with another sheet's hash publishes none, and never one marked other than `ley`/`hecho`.
- [ ] Run, see them fail; implement; run, see them pass; `tsc` clean; commit.

### Task 2: the commands

**Files:** Create `scripts/build-ciudad-ia.ts`, `scripts/ciudad-ia-firma.ts`, `scripts/check-ciudad-ia.ts`, `scripts/lib/hoja-frases.ts`; Modify `package.json`; Test `tests/ciudad-ia-hoja.test.ts`

- `npm run build:ciudad-ia` — refuses unless every Claude batch is complete and `repasa` finds nothing; writes `public/data/ciudad-ia.json`, `public/data/ciudad-ia-pasadas.json` and the reading sheet `editorial/ciudad-gemela/hoja-frases.md` (every sentence of the central run, its marks, its hash). Reads `editorial/ciudad-gemela/firma.json` if it exists.
- `npm run ciudad:firma -- --firma "Nombre" [--fuera 2021:salud,…]` — refuses a placeholder signer (`rechazoDeMarcador`), refuses if the sheet on disk is not the one the current runs give, refuses an unknown `--fuera`; writes `firma.json` and tells the person to rebuild.
- `npm run check:ciudad-ia` — from public files only: replays every published run, rebuilds the summary, compares every figure. Outcomes per file: `coincide`, `contradice`, `movido` (today's accounts differ; exit 0), nothing to compare (exit 1). Joins `check:ciudad-gemela` as the public half; a unit test runs the same function over the committed files so CI does too.

- [ ] Tests: hash changes with one letter; sheet lists every sentence; signing rules above; check reds on a tampered cent in either file. RED, implement, GREEN, commit.

### Task 3: the switch and the freeze

**Files:** Create `src/lib/ciudad-ia-visible.js`, `scripts/check-ciudad-ia-servida.ts`; Modify `src/flags.js`, `publication-denylist.js`, `.github/workflows/deploy-vercel.yml`, `scripts/set-promises-freeze.ts`; Test `tests/ciudad-ia-veda.test.ts`

```js
/** 'visible' only when it is certain that no freeze is on; anything else hides. */
export function ciudadIaVisible(promesas, ahora = new Date()) // boolean
export const FICHEROS_IA = ['/data/ciudad-ia.json', '/data/ciudad-ia-pasadas.json']
```

`true` only if the object has its own `frozenUntil` and it is `null`, or a valid date already past. The build guard reads `promises.json` from the built output and the variable from Vite's `config.env`, and removes both files unless the switch is `'true'` and `ciudadIaVisible`. If removal fails, the build fails. After each deploy, `check:ciudad-ia-servida` reads the checkout's `promises.json`; during a freeze, or if it cannot read it, it asks the site for both files and exits 1 if either answers JSON or it cannot find out. `freeze:set` prints that the AI city goes with the push that deploys.

- [ ] Tests: the predicate on `null`, past, future, today, empty string, bad text, missing key, `undefined`; a real build in a temp folder is too slow, so the guard's decision is an exported function tested on its inputs, and `publication-denylist.test.ts` checks the built `dist/`. RED, GREEN, commit.
- [ ] Then by hand: build with the switch off, on, and on with a frozen copy; list `dist/data/ciudad-ia*` each time.

### Task 4: the page

**Files:** Create `src/hooks/useCiudadIa.js`, `src/components/ciudad/{PanelIa,ReparteIa}.jsx`, `src/ciudad/ia.ts`; Modify `src/pages/Ciudad.jsx`, `src/ciudad/ciudad.css`, `src/i18n.jsx`; Test `tests/ciudad-ia-pagina.test.jsx`, `tests/e2e/ciudad.spec.ts`

- `?ciudad=ia` selects the mode; two buttons with `aria-pressed`, «Ciudad real» and «Ciudad con IA», above the scene. Files load only when the mode is asked for. While loading, or if hidden, missing or answered as HTML, the real city stays and a line says «No está disponible. Se retira durante el periodo electoral.»
- **Panel:** per service, real, AI and difference in euros, with the range. First line: it is purchases, contracts and grants only, and what share of that year's spending that is. 2014 shows the common starting point. Reason code, signed sentence if any («Lo que escribió el modelo»), and the peers' median share open with the service.
- **Below the scene,** in this order: the headline and the fixed line «No sabemos si la ciudad estaría mejor o peor»; the year's table (real, AI, lowest, highest, difference, if nothing were touched, peers' share); the directions table; the trial batches; how it was done; what it cannot say (every bullet of spec §12); the download with its licence (CC BY 4.0).
- If today's accounts differ from the shared-out ones, a line says so and the page shows the ones that were shared out.

- [ ] Component tests on a small invented `CiudadIA`: each headline case; every service in both tables; transport 2015 says «sin importe en ese ejercicio»; hidden on doubt; the banned words are absent from every `ciudad.ia.*` string in both locales except the fixed line; both locales have the same keys. e2e, skipped without the switch: every table cell of one year equals the file; freeze (promises answered with a future date) shows the notice and no figure; HTML answer the same; axe strict in both themes; 375 px no sideways scroll; keyboard reaches the switch. RED, GREEN, commit.

### Task 5: the method, in the same change

**Files:** Modify `src/pages/Metodologia.jsx`, `src/pages/AvisoLegal.jsx` if a statement there stops being true, `docs/DATA_SOURCES.md`, `docs/OPERATIONS.md`, `docs/LLM_BACKENDS.md`, `CLAUDE.md`

- [ ] A section `#ciudad-ia` behind the same switch: rule, limits and that they are ours, what the model is told word for word (the instruction, from the code, not retyped), what it does not know, runs and batches, chance and the three conditions, the farthest reach, what failed, how to repeat it, who signs sentences, one government without naming it, the freeze. Written with `escritura-sin-marcas`. Its figures come from the published file.
- [ ] `npm run build:prose-map`; commit.

### Task 6: the real results

- [ ] When the four batches end: `check:ciudad-gemela` exit 0, `build:ciudad-ia`, `check:ciudad-ia`. Read the result against each headline rule by hand; recompute one verdict and the central run with a separate script.
- [ ] Read the page in a browser: light, dark, 375 px, each mode, 2014, 2015, 2025. `review:surfaces` on both routes.
- [ ] Whole unit suite in two halves, lint, format, types, prose map; e2e of the page and `/metodologia` with the switch on, and once with it off.
- [ ] Final review by fresh reviewers from two angles; one fix pass; stop. Nothing pushed.

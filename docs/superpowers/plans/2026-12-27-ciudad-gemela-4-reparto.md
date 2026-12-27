# Ciudad gemela 4 — Allocation engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rule that lets a model distribute a third of the town's spending each year, the baselines it is compared with, and a pilot that says whether two models can follow it.

**Architecture:** Pure modules in `src/scraper/` work in whole cents and never touch disk or network: the rule, the baselines, the prompt and validator, the peer medians. One script plays a trajectory year by year and appends each decision to a file; another replays that file through the rule and must get the same figures. Nothing is published in this step.

**Tech Stack:** TypeScript, Vitest, Zod, `mdb-reader`, the `claude` CLI, a local Ollama server. No new dependency.

**Spec:** [`docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md`](../specs/2026-12-26-ciudad-gemela-design.md) §§5, 8, 9, 12.

## Global Constraints

- 2014 is common. 2015–2025 are eleven decisions, each on top of the run's own previous one.
- `P(t)`: chapters 2 and 4 of the 15 services in year _t_, without the chapter 4 of group 136 (`porServicio().decidible`).
- Step 15 % of the base or 0.5 % of `P(t)`, whichever is more. Floor 70 %. Rounding absorbed up to 0.1 % of `P(t)`. Two retries. These are ours, not the law's.
- Two governments, Gemma 4 12B and Claude, never averaged. No fallback from one backend to another: an answer from anyone else is a failure.
- The local model runs only when a person launches it: no default model, no launchd job, no workflow, not reachable from `callLLM`.
- No metered backend. `ANTHROPIC_API_KEY` is removed from the environment of `claude -p`.
- The model never sees the council's split after 2014, the town's name, calendar years, parties, people, promises or news.
- Nothing goes in `public/`. Runs and their prose live in `editorial/ciudad-gemela/pasadas/` (gitignored); step 5 decides what is published.
- No municipality is named in any output or log.
- Code, comments and copy in Spanish; never «mejor», «peor», «ahorro» or «derroche» about a difference.

## Corrections to the spec made by this plan

1. **The floor.** §5.1 says the base always satisfies the floor. It does not: with transport entering in 2016, a service at its floor falls below 70 % of its starting share in 2017 without moving. The floor is therefore 70 % of what the service would have under inertia that year, whose shares are rescaled when a service enters. In every year without an entry before it, that is the spec's rule word for word.
2. **A flagged sentence does not void a budget.** §5.5 rejects the sentence, not the decision: throwing away amounts because the text says «mejor» would select runs by their prose. Sentences are marked, counted, and cannot be the published ones.
3. **Three failures are not one.** «Sin propuesta válida» (the model answered badly three times) is a result. A backend that did not answer is an interruption: nothing is written and the run resumes there.

Added after the plan's own review (27 December 2026):

4. **What Claude knows besides the prompt.** The CLI always adds the date, the platform, an empty folder's path and the account's e-mail, even with `--safe-mode`. The probe therefore stops only on the town, the project, the repository's path or a memory file; the envelope is kept with the run, e-mail removed; §12 says Claude knew the date.
5. **Limits in euros.** An answer is accepted between the limits rounded outwards, and `cuadra` returns it to the cent: a service at its floor is not rejected for less than a euro. A maximum the other services cannot make room for is lowered to what fits.
6. **Direction.** `mas` needs the median above the chance band and `menos` below it. 10,000 chance trajectories from seed 2014. A service is not tested when chance leans to one side in 85 % of them (90 % left security to the luck of the seed). A model whose runs differ less than a tenth of what chance runs do gets `no-se-prueba`: they are few opinions, not 24. Each verdict is also given on the runs without a failed decision. The band is written in the spec before any run.
7. **The instruction** is «reparte el dinero de forma que sirva a los vecinos»: the spec's version contains «mejor», a word the page bans.
8. **Reasons.** `menos-prioritario` and `otro` are added, because the list had five reasons to raise and one to lower; `hecho-del-ejercicio` exists only in the two exercises with a fact.
9. **Same text for both models.** Every instruction goes in the message; the schema carries only names and lists, and its hash is part of `VERSION_CONSIGNA`.
10. **Vintage.** The exercises used are saved beside the runs under their hash, and the replay uses those. If today's differ, the check says `movido`, which is not a failure.
11. **Peers' codes.** Of 59 councils only 7 used no unmapped code in 2014. Codes this town does not use are assigned by their official name in a map of the peers' own; a code still without a service drops the council.
12. **Who launches.** The maintainer asked for the pilot in this step, so Claude's two runs are launched here. The full batches wait for a person.

## Review Focus

- A model returns amounts that add up only after rounding, or that miss by 0.2 %: the first is absorbed and logged, the second goes back with the difference in euros.
- A run is cut in the middle of a decision, or the accounts change between two sessions: it resumes at the first missing year, and refuses to mix two versions of the accounts, prompt or limits in one file.
- A service that enters, and one that would reach zero: transport in 2016 is not the model's to decide until 2017; nothing is ever negative.
- The model names the town, a year or a party by itself, or the CLI slips user context into the call: the first is marked; the second is tested by a probe before the pilot and stops it.
- A replay file with zero decisions, or with one amount edited by hand: the check fails.

---

### Task 1: The rule

**Files:** Create `src/scraper/reparto.ts`, `tests/reparto.test.ts`.

**Interfaces — Produces:**

```ts
export type Reparto = Partial<Record<ServicioId, number>> // whole cents
export interface Limites { paso: number; pasoMinimo: number; suelo: number }
export const LIMITES: Limites // { paso: 0.15, pasoMinimo: 0.005, suelo: 0.7 }
export const conPaso = (f: number): Limites // half and double steps
export const TOLERANCIA = 0.001
export interface Ejercicio { anio: number; poblacion: number; bolsa: number; reparto: Reparto } // bolsa = P(t)
export function ejerciciosDe(p: EjecucionProgramasPublicada): Ejercicio[] // 2014..2025, throws on a gap
export interface Turno {
  anio: number; poblacion: number
  bolsa: number; repartible: number // P(t), and P(t) less what enters
  entra: Reparto
  base: Reparto; minimo: Reparto; maximo: Reparto; inercia: Reparto // same keys
}
export function turno(e: Ejercicio, propio: Reparto, inercia: Reparto, l?: Limites): Turno
export function cuadra(quiere: Reparto, t: Turno): Reparto // moves by the same proportion of the base, inside limits, until the sum is repartible
export type Topes = Partial<Record<ServicioId, 'paso-abajo' | 'paso-arriba' | 'suelo'>>
export function aplica(quiere: Reparto, t: Turno): { reparto: Reparto; redondeo: number; topes: Topes } | { errores: string[] }
export function trayectoria(ejs: Ejercicio[], decide: (t: Turno) => Reparto, l?: Limites): { anio: number; reparto: Reparto; inercia: Reparto; topes: Topes }[]
```

`reparto` in a result includes what enters that year. `minimo` is the highest of 0, base − step and (if `obligatorio`) the floor, never above the base; whole cents throughout; leftover cents go to the largest remainders, ties by the order of `SERVICIOS`, so a replay is identical anywhere. A limit counts as reached within one euro.

- [ ] **Step 1: failing tests**, on the published accounts and on made-up ones: `ejerciciosDe` gives 12 years, and only transport enters after 2014, in 2016; with no moves the shares of 2014 persist and are rescaled when transport enters; **the worst case for the floor** (push every obligatory service down every year) never leaves a base outside its limits; 2,000 random trajectories for each of the three steps keep: same keys, sum = `P(t)` to the cent, minimum ≤ amount ≤ maximum, no negatives; a service of 100 € may grow by 0.5 % of the pot; `aplica` absorbs 0.09 %, rejects 0.11 % naming the difference, a missing service, an unknown one, a non-integer and an amount out of limits (each error names the service, what came and the range); `cuadra` throws if the sum is impossible.
- [ ] **Step 2:** `npx vitest run tests/reparto.test.ts` → fails: module not found.
- [ ] **Step 3:** implement. `cuadra`: fixed-point clamp, at most one pass per service (all move the same way, so a service that hits its limit stays there).
- [ ] **Step 4:** same command → pass, in under 10 s.
- [ ] **Step 5:** commit `feat(ciudad): la regla con la que se reparte el dinero de cada año`.

### Task 2: Inertia, chance and what counts as a direction

**Files:** Create `src/scraper/reparto-comparado.ts`, `tests/reparto-comparado.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
export type Desvio = Record<ServicioId, number> // mean share 2015–2025 minus the same under inertia, −1..1
export function desvio(t: ReturnType<typeof trayectoria>): Desvio
export function alAzar(ejs: Ejercicio[], n = 10_000, semilla = 2014, l?: Limites): Desvio[] // §5.4: uniform between the limits, then cuadra
export interface Corrida {
  redaccion: string
  desvio: Desvio
  sinPropuesta: number
}
export type Direccion = 'mas' | 'menos' | 'sin-direccion' | 'no-se-prueba'
export interface Veredicto {
  direccion: Direccion
  mediana: number
  mismoSigno: number
  azar: { bajo: number; alto: number }
  motivo: string
  limpias: { pasadas: number; mediana: number | null; mismoSigno: number | null }
}
export function dispersion(grupos: Desvio[][]): number // mean distance between runs of one group
export function direcciones(c: Corrida[], azar: Desvio[]): Record<ServicioId, Veredicto>
```

- [ ] **Step 1: failing tests:** inertia deviates 0 in every service; the deviations of any run add up to 0; the same seed gives the same trajectories and another does not; `mas` needs all three conditions, with one test for each that fails alone (79 % of the same sign; one wording against; median inside the middle 95 % of chance); a service chance pushes to one side in 85 % of trajectories gives `no-se-prueba` whatever the model did; fewer than 24 runs, or fewer than three wordings, throws: the threshold was fixed for 24.
- [ ] **Step 2:** run → fails. **Step 3:** implement with a small seeded generator (`mulberry32`); percentiles by nearest rank. **Step 4:** pass; 10,000 trajectories in under 15 s.
- [ ] **Step 5:** commit `feat(ciudad): inercia, azar y cuándo se puede decir que hay una dirección`.

### Task 3: What the peers do

**Files:** Modify `scripts/lib/conprel-fetch.ts` (split opening the database from picking rows; add `filasDeLosPares(zip)`). Create `src/scraper/reparto-pares.ts`, `scripts/compute-reparto-pares.ts`, `tests/reparto-pares.test.ts`. Modify `package.json` (`compute:reparto-pares`), `docs/DATA_SOURCES.md`.

**Interfaces — Produces:**

```ts
export interface FilaPar { id: string; codbdgel: string; poblacion: string; funcional: { cdcta: string; cdfgr: string; importe: string }[] }
export const esPar = (codbdgel: string, poblacion: number): boolean // /^(03|12|46)\d{3}AA000$/, 15,000–40,000 both included, not 46214
export interface ParesDelEjercicio { anio: number; pares: number; sinDatos: number; codigoSinServicio: number; repetidos: number; mediana: Record<ServicioId, number> }
export function paresDelEjercicio(anio: number, filas: FilaPar[]): ParesDelEjercicio
```

- [ ] **Step 1: failing tests** with made-up councils: only three-digit groups are added (two- and four-digit rows sit beside them); chapter 4 of 136 is left out; an unmapped group drops the whole council and is counted; one with no spending in chapters 2 and 4 is `sinDatos`; one that appears twice is dropped and counted; the median of an even number; a service a council lacks counts as 0 in its share; fewer than 20 councils throws; the output contains no code or name.
- [ ] **Step 2–4:** fail, implement, pass; the existing `conprel` tests stay green.
- [ ] **Step 5:** run it on the twelve cached databases, one at a time; it writes `editorial/ciudad-gemela/reparto-pares.json` with the hash of each database and prints attempted, kept and dropped by reason. Expected: 12 years, each with more than 20 councils (59 rows with data were measured for 2023). Medians do not add up to 100 %, and the file says so.
- [ ] **Step 6:** commit `feat(ciudad): qué reparto hacen los municipios parecidos, sin nombrarlos`.

### Task 4: What the model reads and what is accepted

**Files:** Create `src/scraper/reparto-consigna.ts`, `tests/reparto-consigna.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
export const REDACCIONES = ['a', 'b', 'c'] as const
export const MOTIVOS = [
  'sin-cambios',
  'obligacion',
  'poblacion',
  'recuperar',
  'liberar-dinero',
  'menos-prioritario',
  'prevenir',
  'atender-necesidad',
  'hecho-del-ejercicio',
  'limite',
  'otro',
] as const
export type Variante = 'principal' | 'con-nombre' | 'medio-paso' | 'doble-paso'
export function esquema(t: Turno): object // JSON Schema of { reparto: { servicio, euros: int, motivo, frase }[] }, no descriptions
export function orden(semilla: number): ServicioId[]
export function consigna(o: {
  turno: Turno
  historial: { anio: number; reparto: Reparto }[]
  redaccion
  variante
  orden
}): { sistema: string; usuario: string }
export function lee(
  crudo: string,
  t: Turno,
): { ok: true; aplicado; motivos; frases } | { ok: false; errores: string[] }
export function reparosDeFrase(
  frase: string,
  o: { cifras: number[]; doc: OfficialsDoc | null },
): string[]
export const VERSION_CONSIGNA: string // sha256 of the templates
```

What it says: the three wordings share «reparte el dinero de forma que sirva a los vecinos» and differ only in how the task is told. The user message carries the exercise number («ejercicio 3»), population, the amount to distribute, a table in the shuffled order (service, own amounts of up to three previous exercises, this year's starting point, minimum, maximum, whether it has parts the law obliges to provide), what enters outside its decision, and the two facts: exercise 8 «Desde el ejercicio anterior hay una pandemia.» and exercise 12 «En octubre del ejercicio anterior una inundación afectó al municipio.» All in whole euros, minimum rounded up and maximum down. It also asks for sentences without figures, years or names. `con-nombre` adds the town, the province and the real years, nothing else.

- [ ] **Step 1: failing tests:** none of the eleven prompts of a run contains `Riba`, `Valencia`, a four-digit year, a party of `officials.json` or an amount of the council after 2014 other than the total and what enters (checked against every real service amount, in euros); `con-nombre` does; the order depends on the seed and holds during a run; `lee` rejects broken JSON, a repeated service, a missing one, a `motivo` off the list, an empty sentence, «sin-cambios» on a move of more than 1 %; it returns every error at once; `reparosDeFrase` flags a figure not supplied, a banned word, a party, a cargo, a four-digit year, and flags everything when `cargosNombrados` answers `null`; a figure it was given, written «1.269.000 €», is not flagged.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** commit `feat(ciudad): lo que lee el modelo y lo que se le acepta`.

### Task 5: Playing a run, and replaying it

**Files:** Create `scripts/lib/gobernantes.ts`, `scripts/ciudad-gemela-pasadas.ts`, `scripts/check-ciudad-gemela.ts`, `src/scraper/reparto-registro.ts`, `tests/reparto-registro.test.ts`, `tests/ciudad-gemela-pasadas.test.ts`. Modify `src/llm/client.ts` only to export what the Claude call needs, `package.json` (`ciudad:pasadas`, `check:ciudad-gemela`), `docs/LLM_BACKENDS.md`.

**Interfaces — Produces:**

```ts
export interface Contestacion {
  crudo: string
  modelo: string
  ms: number
}
export interface Gobernante {
  nombre: 'gemma' | 'claude'
  ficha(): Promise<Record<string, string>>
  pregunta(p: { sistema: string; usuario: string; semilla: number }): Promise<Contestacion>
}
export type Linea = Cabecera | Decision // one JSON per line
// Cabecera: run id, governor, ficha (model id, weights digest, quantisation, runtime version), variant, limits, wording, seed, order, hash of the accounts, VERSION_CONSIGNA
// Decision: anio, attempts [{ crudo, errores, ms, modelo }], valida, redondeo, reparto, topes, motivos, frases with their reparos, hash of the prompt
export async function juega(o: {
  ejs
  cabecera
  hechas: Decision[]
  pregunta
  escribe(d: Decision): void
  para(): boolean
}): Promise<Decision[]>
export function repasa(
  lineas: Linea[],
  ejs: Ejercicio[],
): { decisiones: number; sinPropuesta: number; topes: number; problemas: string[] }
```

- `claude`: `claude -p` with `claudeCodeArgs`/`claudeCodeEnv` as they are, without any variable that points the CLI at another endpoint or token, from an empty directory, plus `--safe-mode` and `--no-session-persistence`. Model `claude-sonnet-5-6`; the id recorded is the one in the answer's `modelUsage`, and an answer from another model is an interruption. No temperature or seed is accepted there, and the header says so.
- `gemma`: `POST /api/chat` on localhost with the schema as `format`, `temperature` 1 and seed·1000 + exercise·10 + attempt; `num_ctx` 8192, `stream` false, thinking off, only 127.0.0.1. An answer cut short, or a prompt within 5 % of `num_ctx`, is an interruption. Model `gemma4:12b-it-qat` (7 GB). The script never downloads it: if it is missing it prints the command.
- `npm run ciudad:pasadas -- --modelo claude|gemma --tanda piloto|principal|con-nombre|medio-paso|doble-paso [--segundos N]`; no default model. It says how many decisions remain, stops cleanly on Ctrl-C or after N seconds, and resumes. One process at a time per folder.
- **Probe** before each batch with Claude: the same flags, asking it to copy any text it was given besides the question. If the answer holds `Riba`, `CivicPulse`, the repository's path or a memory file, the batch does not start.

- [ ] **Step 1: failing tests** with a fake governor: eleven decisions, each prompt built from the run's own past and not from the council's; two bad answers and a good one give three attempts and the errors were sent back; three bad ones give «sin propuesta válida» and the base stands; a governor that throws writes nothing for that year and the next call resumes there; a file with another hash of the accounts, prompt or limits is refused; `repasa` gets the same cents, and fails with zero decisions, a missing year, an edited amount, an edited raw answer or an incomplete run called complete; a last line cut in half is dropped and played again; a second process is refused by a lock file with a live pid; no file in `.github/workflows`, `scripts/*.plist` or `scripts/*.sh` mentions `ciudad:pasadas`.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** commit `feat(ciudad): jugar una pasada, retomarla y volver a comprobarla`.

### Task 6: Pilot

- [ ] **Step 1:** Claude: probe, then two runs (22 decisions, wordings `a` and `b`), in the background. Read all 22 answers.
- [ ] **Step 2:** `npm run check:ciudad-gemela` → replays 22 decisions, no problem.
- [ ] **Step 3:** Gemma: hand the maintainer the two commands (download, about 7 GB; pilot). Not run here.
- [ ] **Step 4:** write the result in the spec as a dated record (§5.3): share of decisions without a valid proposal (≤10 % to go on), attempts, time per decision and the estimate it gives for all batches, limits hit, sentences marked and why. No direction is stated from two runs.
- [ ] **Step 5:** commit `docs(ciudad): lo que dio el piloto`.

## Closing checks

The new tests, then the whole unit suite in two halves; `npx tsc --noEmit | grep -v mupdf`; `npm run lint`; `npm run format:check`; `git status` shows nothing under `public/` or `editorial/`. Final review of the whole branch by a fresh reviewer.

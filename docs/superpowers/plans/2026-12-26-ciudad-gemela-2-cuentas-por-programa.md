# Ciudad gemela 2 — Accounts by programme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish `ejecucion-programas.json`: what Riba-roja took in and spent each year from 2014 to 2025, by programme and chapter, checked against a second Ministry file.

**Architecture:** A manual script reads one Access database per year with `mdb-reader`, keeps only this council's rows and hands them to a pure parser. A gate compares three sums before anything is written. A separate module holds the closed map from programme groups to the 15 services. No page changes, except the row in `/datos`.

**Tech Stack:** TypeScript, Vitest, `mdb-reader` 4.0.0 (dev dependency), the existing `xlsx`.

**Spec:** [`docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md`](../specs/2026-12-26-ciudad-gemela-design.md) §§4.1, 4.2. Read [`docs/DATA_INTEGRITY.md`](../../DATA_INTEGRITY.md) and CLAUDE.md «TDD cadence» first.

## Global Constraints

- Not nightly: the databases are about 50 MB zipped each and over 400 MB open.
- Only _obligaciones reconocidas_ are called spending and _derechos reconocidos netos_ income; a budget credit is never «gastado».
- An unmapped programme code fails the run; it never falls into «otros».
- A missing row reads «sin importe en ese ejercicio», never «0 €»: it is absent from the file, not zero.
- Sums in whole cents, to the cent, not «within one euro»: all twelve years were measured to match exactly.
- Fixtures carry only this council's rows. Its codes: `codbdgel` `46214AA000`, INE `46214`.
- `User-Agent`: `CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)`; one request at a time, 1.5 s apart, answers cached in `.cache/conprel/`.
- `importer` is read by its name, never by its position: the column order changes between databases. In the published file the magnitudes are written in full: «obligaciones reconocidas netas», «derechos reconocidos netos».
- Three commits per adapter: RED, GREEN, wire. Never write a total or a row count into a doc.

## Review Focus

- The Ministry answers 500 with an HTML page (it does today for 2025 as `Definitiva`): the run stops; the page is never cached as data nor read as «provisional».
- Rows of four digits (`1531`) and of two (`15`) sit beside the three-digit ones: adding every row counts the money two or three times.
- The council appears twice, or under another internal `id`: the run stops instead of taking the first.
- A year already published as final comes back with other amounts: the change is printed, year by year, before it is written.
- A download is cut half-way: the next run does not read the broken file from the cache.

---

### Task 1: Fixture and parser

**Files:**

- Create: `src/scraper/ejecucion-programas.ts`, `tests/fixtures/conprel_liquidaciones_ribarroja_2014-2017-2024-2025.json`
- Test: `tests/parse-ejecucion-programas.test.ts`

**Interfaces:**

- Produces:

```ts
export const ESTADOS = ['definitiva', 'avance'] as const
export type Estado = (typeof ESTADOS)[number]
/** Rows as mdb-reader gives them, trimmed; amounts are strings with a dot. */
export interface FilasConprel {
  inventario: {
    id: string
    codbdgel: string
    codente: string
    nombreente: string
    poblacion: string
    estado: string
  }[]
  funcional: { id: string; idente: string; cdcta: string; cdfgr: string; importe: string }[]
  economica: { id: string; idente: string; tipreig: 'I' | 'G'; cdcta: string; importer: string }[]
  remanente: { id: string; idente: string; cdrmte: string; importe: string }[]
  nombresPrograma: Record<string, string>
  nombresEconomica: Record<string, string> // clave «I72», «G2»
}
export interface Remanente {
  total: number
  fondosLiquidos: number
  pendienteCobro: number
  pendientePago: number
  partidasPendientes: number | null // null en 2014: la fuente las trae ya descontadas
  dudosoCobro: number
  financiacionAfectada: number
  gastosGenerales: number
  obligacionesSinAplicar: number
  devolucionesSinAplicar: number
  gastosGeneralesAjustado: number
}
export const NOMBRES_REMANENTE: Record<keyof Remanente, string> // los de tb_cuentasRemanente, sin retocar
export interface EjercicioProgramas {
  anio: number
  estado: Estado
  poblacion: number
  ingresos: { total: number; capitulos: Partida[]; conceptos: Partida[] } // conceptos: dos cifras
  gastos: {
    total: number
    capitulos: Partida[]
    programas: { codigo: string; nombre: string; porCapitulo: Record<string, number> }[]
  }
  remanente: Remanente
}
export interface Partida {
  codigo: string
  nombre: string
  importe: number
}
export function centimos(texto: string): number // «844837.00» → 84483700; admite signo; lanza si no es un importe
export function leerEjercicio(anio: number, estado: Estado, f: FilasConprel): EjercicioProgramas
export function comprobarEjercicio(
  e: EjercicioProgramas,
  resumen: { gastos: number; ingresos: number },
): string[] // vacío = cuadra
```

- [ ] **Step 1: Make the fixture** from `.cache/conprel/ext/{2014,2017,2024,2025}.json`, which hold only this council's rows under other keys: `inv`, `func`, `eco`, `rem`, `nm`, `ne`. 2024 is there for its negative reserve. Shape: `{ "2014": FilasConprel, … }`, `funcional` complete, `economica` with codes of one and two digits, names only for the codes present. No `_cons` tables. They include dependent bodies; for this council they equal the plain ones row for row in all twelve years, which is why the Ministry's consolidated summary can check the plain table. If that stops holding, the gate fails and a person looks.

- [ ] **Step 2: Write the failing test**

```ts
const leer = (a: 2014 | 2017 | 2024 | 2025) =>
  leerEjercicio(a, a === 2025 ? 'avance' : 'definitiva', F[a])
const euros = (e: EjercicioProgramas, cod: string, cap: string) =>
  e.gastos.programas.find((p) => p.codigo === cod)?.porCapitulo[cap]

it.each([
  [2014, 21099456.12, 24489737.84, 21499, 49],
  [2017, 27591752.59, 29281190.46, 21626, 47],
  [2024, 37738690.08, 36845461.01, 24230, 52],
  [2025, 40344388.83, 58166697.85, 24616, 54],
] as const)('%i: totales, habitantes y programas', (a, gasto, ingreso, hab, n) => {
  const e = leer(a)
  expect([e.gastos.total, e.ingresos.total, e.poblacion]).toEqual([gasto, ingreso, hab])
  expect(e.gastos.programas).toHaveLength(n)
  expect(e.gastos.programas.every((p) => /^\d{3}$/.test(p.codigo))).toBe(true)
})
it('la cuenta de una partida concreta', () => {
  expect(euros(leer(2017), '136', '4')).toBe(152848.35)
  expect(euros(leer(2017), '943', '4')).toBe(86185.79)
})
it('un capítulo sin importe no aparece, no sale a cero', () => {
  expect(euros(leer(2017), '136', '1')).toBeUndefined()
})
it('remanente: los códigos, con su signo', () => {
  expect(leer(2025).remanente).toMatchObject({
    total: 29515133.33,
    gastosGenerales: 3338606.87,
    partidasPendientes: -585906.34,
  })
})
it('remanente negativo: conserva el signo', () => {
  expect(leer(2024).remanente).toMatchObject({
    gastosGenerales: -1783564.73,
    gastosGeneralesAjustado: -3959424.27,
  })
})
it('2014 no trae partidas pendientes: null, no cero', () => {
  expect(leer(2014).remanente.partidasPendientes).toBeNull()
})
it('cuadra con el resumen, y lo dice si falta un céntimo', () => {
  expect(comprobarEjercicio(leer(2025), { gastos: 40344388.83, ingresos: 58166697.85 })).toEqual([])
  expect(
    comprobarEjercicio(leer(2025), { gastos: 40344388.82, ingresos: 58166697.85 }),
  ).toHaveLength(1)
})
it.each([
  ['ninguna fila del municipio', (f) => (f.inventario = [])],
  ['dos fichas del municipio', (f) => f.inventario.push({ ...f.inventario[0], id: '9' })],
  ['un importe ilegible', (f) => (f.funcional[0].importe = '12abc')],
  ['una partida repetida', (f) => f.funcional.push({ ...f.funcional[0] })],
  ['sin remanente', (f) => (f.remanente = [])],
])('se para con %s', (_n, rompe) => {
  const f = structuredClone(F[2025])
  rompe(f)
  expect(() => leerEjercicio(2025, 'avance', f)).toThrow()
})
```

- [ ] **Step 3: Run it** · `npx vitest run tests/parse-ejecucion-programas.test.ts` · Expected: FAIL, module not found. Commit `test: add reproducer for ejecucion-programas (RED)` (fixture and test, by path).

- [ ] **Step 4: Implement.** Join by the `id` of the single inventory row whose `codbdgel` is `46214AA000`. Programmes: `cdfgr` of exactly three digits and `cdcta` of one. Income and chapters: `importer`, `cdcta` of one digit (chapters) and two (concepts). Reserve codes: `01` total, `011` cash, `012` to collect, `013` to pay, `2` pending items, `02` doubtful, `03` earmarked, `0` for general spending, `04`, `05` and `1` (adjusted). An inventory `estado` other than `C`, or rows with another `idente`, stop the run. A source amount of `0.00` is kept as 0; only an absent row is absent. `comprobarEjercicio` adds in cents and checks, one message each: programmes by chapter = chapters; programmes = summary spending; chapters of income = summary income; concepts = chapters of income; `01 = 011 + 012 − 013 + 2`, where an absent `2` adds nothing; `0 = 01 − 02 − 03`; `1 = 0 − 04 − 05`. A chapter present on one side and absent on the other counts as 0 here (chapter 7 in 2015 and 2017). The summary's amounts are floats: `Math.round(x * 100)`.

- [ ] **Step 5: Run it** · Expected: PASS. Commit `fix: implement ejecucion-programas (GREEN)`.

### Task 2: The 15 services

**Files:**

- Create: `src/scraper/servicios-municipales.ts`
- Test: `tests/servicios-municipales.test.ts`

**Interfaces:**

- Consumes: `EjercicioProgramas` (Task 1).
- Produces:

```ts
export interface Servicio {
  id: ServicioId
  nombre: string
  grupos: readonly string[]
  obligatorio: boolean
}
export const SERVICIOS: readonly Servicio[] // los 15 de §4.2, en ese orden
export const FUERA: Readonly<Record<string, string>> // 011, 211, 221, 941, 943 → motivo
export const COSTURAS: readonly { servicio: ServicioId; anio: number; nota: string }[]
export function servicioDe(grupo: string): ServicioId | 'fuera' // lanza si no está en ninguno
export function porServicio(
  e: EjercicioProgramas,
): Map<ServicioId, { total: number; decidible: number }>
```

`decidible` is chapters 2 and 4, without chapter 4 of group 136. A service with no row that year is missing from the map. Ids, in the order of §4.2: `seguridad`, `calles-agua-urbanismo`, `residuos-limpieza`, `parques`, `sociales`, `empleo`, `salud`, `educacion`, `cultura`, `fiestas`, `deporte`, `comercio-turismo`, `transporte`, `informacion`, `gobierno`. `COSTURAS` holds the three of §4.2: `residuos-limpieza` 2014, `transporte` 2016, `calles-agua-urbanismo` 2023 (lighting). `obligatorio` and the grouping are ours, and the published file says so. Sums go in cents here too.

- [ ] **Step 1: Write the failing test**

```ts
it('cada grupo está en un sitio y sólo en uno', () => {
  const g = [...SERVICIOS.flatMap((s) => s.grupos), ...Object.keys(FUERA)]
  expect(new Set(g).size).toBe(g.length)
  expect(SERVICIOS).toHaveLength(15)
  expect(SERVICIOS.filter((s) => s.obligatorio)).toHaveLength(7)
})
it('un grupo desconocido para la pasada', () => expect(() => servicioDe('999')).toThrow(/999/))
it('2025: total y parte decidible', () => {
  expect(redondo(porServicio(leer(2025)).get('educacion'))).toEqual({
    total: 6631417,
    decidible: 1654540,
  })
  expect(redondo(porServicio(leer(2025)).get('gobierno'))).toEqual({
    total: 6226969,
    decidible: 1899230,
  })
})
it('2017: las subvenciones del 136 no se reparten', () =>
  expect(redondo(porServicio(leer(2017)).get('seguridad'))).toEqual({
    total: 1783915,
    decidible: 209214,
  }))
it('2014: el transporte no existe, no vale cero', () =>
  expect(porServicio(leer(2014)).has('transporte')).toBe(false))
it('servicios más lo de fuera suman el gasto entero', () => {
  /* para 2014, 2017 y 2025, en céntimos: Σ total + Σ programas con servicioDe === 'fuera' === gastos.total */
})
```

- [ ] **Step 2: Run it, see it fail; implement; run it, see it pass** · `npx vitest run tests/servicios-municipales.test.ts`
- [ ] **Step 3: Commit** `feat(presupuesto): los quince servicios en que se agrupan los programas`

### Task 3: The download

**Files:**

- Create: `scripts/lib/conprel-fetch.ts`
- Modify: `package.json`, `package-lock.json`
- Test: `tests/conprel-fetch.test.ts`

**Interfaces:**

- Consumes: `FilasConprel`, `Estado` (Task 1); `parseConprelBudget(buffer, { ineCode, year, sheetName })` from `src/scraper/budget.ts`.
- Produces:

```ts
export function ejerciciosEnAvance(html: string): number[] // sólo Liquidaciones; lanza si no encuentra el bloque
export function urlConprel(anio: number, que: 'access' | Estado): string
export async function traer(
  url: string,
  destino: string,
  o: { firma: 'zip' | 'hoja'; fetch: typeof fetch; refetch: boolean },
): Promise<Buffer>
export const CACHE: { access(a: number): string; hoja(a: number, e: Estado): string }
export async function filasDelMunicipio(
  zip: string,
): Promise<{ filas: FilasConprel; huella: string }> // huella: sha256 del .accdb
export function resumenDelMinisterio(
  hoja: Buffer,
  anio: number,
  estado: Estado,
): { gastos: number; ingresos: number }
```

- [ ] **Step 1: Install without touching the main checkout.** `node_modules` in this worktree is a link to the main one, so installing through it would change the live tree:

```bash
rm node_modules && npm ci --ignore-scripts && npm i -D -E --ignore-scripts mdb-reader@4.0.0 && npm run check:hooks
```

Expected: `check:hooks` says every worktree resolves; `git diff --stat` shows only `package.json` and `package-lock.json`. `--ignore-scripts` keeps `prepare` from running husky, which rewrites `core.hooksPath`.

- [ ] **Step 2: Write the failing test**

```ts
it('lee qué ejercicio es avance, y no confunde presupuestos con liquidaciones', () => {
  expect(ejerciciosEnAvance(PAGINA)).toEqual([2025]) // la página también anuncia Presupuestos 2026
  expect(() => ejerciciosEnAvance('<html>mantenimiento</html>')).toThrow()
})
it('un 500 con HTML se para y no deja nada en la caché', async () => {
  await expect(
    traer(U, destino, {
      firma: 'hoja',
      refetch: false,
      fetch: async () => new Response('<html>', { status: 500 }),
    }),
  ).rejects.toThrow(/500/)
  expect(existsSync(destino)).toBe(false)
})
it('un 200 que no es lo que dice ser tampoco se guarda', async () => {
  await expect(
    traer(U, destino, { firma: 'zip', refetch: false, fetch: async () => new Response('<html>') }),
  ).rejects.toThrow(/zip/)
  expect(existsSync(destino)).toBe(false)
})
it('lo que ya está en la caché no se vuelve a pedir', async () => {
  /* fetch que lanza; devuelve el fichero */
})
it('el nombre de la hoja cambia entre definitiva y avance', () => {
  expect(resumenDelMinisterio(libro('Comunitat Valenciana'), 2024, 'definitiva').gastos).toBe(10)
  expect(resumenDelMinisterio(libro('Com. Valenciana-Entidades'), 2025, 'avance').gastos).toBe(10)
  expect(() => resumenDelMinisterio(libro('Otra'), 2025, 'avance')).toThrow()
})
```

`PAGINA` is the fragment of the CONPREL page from «Consulta datos avance» to the next heading, in the test file. `libro(hoja)` builds a one-row workbook with the columns documented in `parseConprelBudget`.

- [ ] **Step 3: Implement.** Base `https://serviciostelematicosext.hacienda.gob.es/SGFAL/CONPREL`; file route `/Consulta/DescargaFichero?CCAA=<c>&TipoDato=Liquidaciones&Ejercicio=<a>&TipoPublicacion=<t>` with `c`,`t` = empty,`Access` · `17`,`Definitiva` · empty,`Avance`. `traer` checks status, then the first bytes (`50 4B` for `zip`; `50 4B` or `D0 CF` for `hoja`), writes to `destino + '.parcial'` and renames. `filasDelMunicipio` unzips to a new temporary folder with `unzip`, reads the single `.accdb` or `.mdb`, trims every text, filters by the inventory row, and deletes the folder. Tables: `tb_inventario`, `tb_funcional`, `tb_economica`, `tb_remanente`, `tb_cuentasProgramas`, `tb_cuentasEconomica`; a missing one stops the run. `CACHE` uses the names already on disk, so nothing is downloaded twice: `liquidaciones-<a>-access.zip`, `Liquidaciones_<a>.xls`, `liquidaciones-<a>-avance.xlsx`.

- [ ] **Step 4: Run it, see it pass; commit** `feat(presupuesto): descarga de las liquidaciones completas de CONPREL`

### Task 4: The script, the file and its place in the site

**Files:**

- Create: `scripts/scrape-ejecucion-programas.ts`, `public/data/ejecucion-programas.json` (generated), `src/hooks/useEjecucionProgramas.js`
- Modify: `package.json` (`scrape:ejecucion-programas`), `src/lib/catalogo-datos.js`, `src/pages/Datos.jsx`, `src/i18n.jsx`, `src/scraper/snapshot-cadence.ts`, `.claude/hooks/prosa-map.json` (generated), `docs/DATA_SOURCES.md`, `docs/OPERATIONS.md`, `src/pages/Metodologia.jsx`
- Test: `tests/ejecucion-programas-publicado.test.ts`

**Interfaces:**

- Consumes: everything above; `startRun`, `NO_LLM_STATS` from `src/scraper/run-manifest.ts`.
- Produces: `{ generatedAt, fuente: { nombre, url, atribucion }, ineCode, ejercicios: (EjercicioProgramas & { huella: string; descargado: string })[], magnitudes, nombresRemanente, servicios, costuras, stats: { ejercicios, enAvance } }`; `useEjecucionProgramas()` → `{ loading, error, data }`; `cambios(antes, ahora): string[]` exported from `src/scraper/ejecucion-programas.ts`.

- [ ] **Step 1: Write the failing test** on the published file:

```ts
it('doce ejercicios seguidos, y sólo el último en avance', () => {
  expect(D.ejercicios.map((e) => e.anio)).toEqual([
    2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
  ])
  expect(D.ejercicios.filter((e) => e.estado === 'avance').map((e) => e.anio)).toEqual([2025])
})
it('cada ejercicio cuadra consigo mismo y todos sus grupos tienen servicio', () => {
  /* comprobarEjercicio con el resumen = sus propios totales → []; servicioDe no lanza; > 0 programas vistos */
})
it('cada servicio es continuo desde su primer año, y si no empieza en 2014 hay costura', () => {
  /* porServicio de los doce años, contra COSTURAS */
})
it('coincide con la ejecución que publica el Ayuntamiento para los cierres de 2024 y 2025', () => {
  /* budget-execution.json, periodos 2024-4 y 2025-4: gastos.total.ejecutado === gastos.total del año */
})
it('la población es la del padrón', () => {
  /* padron.json series.total, los doce años */
})
it('cambios() dice qué cifra publicada se mueve', () => {
  expect(cambios(D, conOtroImporte(D, 2023))).toEqual([expect.stringMatching(/^2023 · /)])
  expect(cambios(D, D)).toEqual([])
})
```

- [ ] **Step 2: Write the script.** `npm run scrape:ejecucion-programas [-- --refetch]`, years in an exported list, `EJERCICIOS`, 2014 to 2025: adding a year is one line, on purpose. If the page announces a provisional year that is not in the list, it says so. `descargado` is the date of the cached file, because `generatedAt` is only that of the run. Per year: rows, summary, `leerEjercicio`, `comprobarEjercicio`, `servicioDe` for every group. All years or nothing: a message from any of them prints and exits 1 without writing. Before writing it prints `cambios` against the published file; the electoral freeze does not stop it, like `scrape:budget`: these are official figures about nobody, and nothing published derives from them yet. (`scrape:eiel` does stop, because a re-delivery there moves figures already read on a legally material page.) The manifest counts attempted, done and skipped years separately.

- [ ] **Step 3: Run it** · the cache already holds the twelve databases. `.cache/conprel/Liquidaciones_2025.xls` there is the Ministry's error page: delete it first. Expected: twelve years «cuadra», file written. Run it again: no changes besides `generatedAt`.

- [ ] **Step 4: Register it.** Catalogue: `licencia: 'ley-37-2007'`, `codigo: 'scripts/scrape-ejecucion-programas.ts'`, `esquema: 'src/scraper/ejecucion-programas.ts'`, `nota: 'datos.licencia.nota.ejecucion-programas'` («El último ejercicio puede ser un avance del Ministerio.» / «L’últim exercici pot ser un avanç del Ministeri.»), `fila: 'datos.fila.ejecucion-programas'` («Un ejercicio, con ingresos por concepto y gastos por programa y capítulo» / «Un exercici, amb ingressos per concepte i despeses per programa i capítol»), `periodo: { lista: 'ejercicios', campo: 'anio' }`; no `tabla`, because a year is not a flat row. Cadence: `manual`, 400 days, hint `npm run scrape:ejecucion-programas (cada noviembre, tras el avance)`. In `Datos.jsx` the row goes in `items`, with `source` before `path`, and the hook's data in `cargados`; not in `EXTRA_DATASETS`. `/datos` row name: «Cuentas liquidadas por programa». `/metodologia`: one sentence beside the CONPREL one, with source, magnitude and that the last year may be provisional. `DATA_SOURCES.md`: source, the 500 trap, the three code lengths, the reserve codes, the seams.

- [ ] **Step 5: Check it all**

```bash
npm run build:prose-map
npx vitest run tests/ejecucion-programas-publicado.test.ts tests/catalogo-datos.test.js tests/components/datos-catalogo-tabla.test.jsx
npm run typecheck && npm run lint && npm run format:check
npm test
npm run build
```

Then open `/datos` in a browser, light and dark, 375 px: the row, its years «2014–2025» and its link work.

- [ ] **Step 6: Commit** `feat(presupuesto): cuentas liquidadas por programa, 2014–2025`, push the branch and open the PR. Before merging: independent review of the diff, and CI green.

Not in this plan: showing these accounts in `/presupuesto`, and the peers' median (step 4 of the design).

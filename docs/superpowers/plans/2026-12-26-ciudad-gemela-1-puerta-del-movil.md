# Ciudad gemela 1 — Phone gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Know, from a measurement on the maintainer's own phone, whether the approved town can be drawn there, and with how many effects.

**Architecture:** The approved mockup gets a meter: for three minutes it moves by itself, times every frame, and posts the numbers to a small server on the Mac. A pure function turns the numbers into a verdict. Everything is throwaway and stays in the gitignored `editorial/`; the only thing committed is the result, as a paragraph in the design.

**Tech Stack:** the mockup's own sources and its own `node_modules` (three.js 0.188), the main checkout's esbuild and Playwright, Node's `http` and `node:test`. Nothing is added to the repository.

**Spec:** [`docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md`](../specs/2026-12-26-ciudad-gemela-design.md) §7 «Phone gate»

## Global Constraints

- Pass: 30 frames per second while panning and no overheating in three minutes.
- Fail order: the same with fewer effects; one block per building; MapLibre; the static image with the table.
- Nothing is deployed or published. The page is reachable only on the home network and only while the server runs.
- Work directory, already holding the mockup and able to build: `editorial/ciudad-gemela/boceto/` in this branch's worktree (gitignored). Call it `B`. Never the main checkout.
- The page's language is Spanish.

## Review Focus

- The phone locks its screen in the middle of the run: the run is void and says so; it is never a pass.
- The phone is in low-power mode, or enters it half-way, which caps the browser at 30: the result says so instead of «va justo».
- WebGL loses its context, or the page crashes and reloads itself: recorded as a failure, not as a missing result.
- A phone that draws exactly 30 measures 29.9: it passes.
- The result cannot reach the Mac: it stays on the phone's screen, complete.

---

### Task 1: The verdict

**Files:**

- Create: `B/juez.mjs`
- Test: `B/juez.test.mjs`

**Interfaces:**

- Produces: `juzga(m: Medida): { veredicto: 'pasa' | 'no-pasa' | 'nula', motivo: string, media: number, final: number, p95: number, peor: number, largas: number, bajando: boolean }`, with `Medida = { marcos: number[], oculta: boolean, perdida: boolean, reposo: number }`.
- `marcos`: milliseconds of each frame. `reposo`: frames per second the phone reaches with the town stopped, the lower of a reading before and one after. `media` and `final` are frames divided by seconds, `final` over the last 30 seconds. `p95` and `peor` are milliseconds; `largas`, frames over 100 ms. `bajando`: `final` under 85 % of the first 30 seconds.

- [ ] **Step 1: Write the failing test**

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { juzga } from './juez.mjs'

const min3 = (ms) => Array(Math.round(180000 / ms)).fill(ms)
const base = { oculta: false, perdida: false, reposo: 60 }
const v = (x) => juzga({ ...base, ...x })

test('60 por segundo pasa', () => assert.equal(v({ marcos: min3(16.7) }).veredicto, 'pasa'))
test('30 clavados, que miden 29,9, pasan', () =>
  assert.equal(v({ marcos: min3(33.4) }).veredicto, 'pasa'))
test('28 no pasa', () => assert.equal(v({ marcos: min3(35.7) }).veredicto, 'no-pasa'))
test('acaba a 24: no pasa, y dice dónde', () => {
  const r = v({ marcos: [...Array(9000).fill(16.7), ...Array(720).fill(41.7)] })
  assert.equal(r.veredicto, 'no-pasa')
  assert.match(r.motivo, /últimos 30 segundos/)
})
test('de 60 a 45: pasa, y avisa de que va bajando', () => {
  const r = v({ marcos: [...Array(9000).fill(16.7), ...Array(1351).fill(22.2)] })
  assert.deepEqual([r.veredicto, r.bajando], ['pasa', true])
})
test('una de cada diez imágenes tarda 120 ms: va a tirones, no pasa', () => {
  const r = v({ marcos: min3(16.7).map((x, i) => (i % 10 ? x : 120)) })
  assert.equal(r.veredicto, 'no-pasa')
  assert.match(r.motivo, /tirones/)
})
test('la pantalla se apagó: nula', () =>
  assert.equal(v({ oculta: true, marcos: min3(16.7) }).veredicto, 'nula'))
test('menos de 170 segundos medidos: nula', () =>
  assert.equal(v({ marcos: Array(600).fill(16.7) }).veredicto, 'nula'))
test('el teléfono limita a 30: nula y lo dice', () => {
  const r = v({ reposo: 30, marcos: min3(33.3) })
  assert.equal(r.veredicto, 'nula')
  assert.match(r.motivo, /bajo consumo/)
})
test('contexto perdido: no pasa', () =>
  assert.equal(v({ perdida: true, marcos: min3(16.7) }).veredicto, 'no-pasa'))
```

- [ ] **Step 2: Run it to make sure it fails**

Run in `B`: `node --test juez.test.mjs` · Expected: FAIL, `Cannot find module './juez.mjs'`

- [ ] **Step 3: Implement `juzga`**

Order of the rules: `perdida` → `no-pasa`; `oculta` → `nula`; under 170 s in total → `nula`; `reposo` under 40 → `nula`; mean frame time over 34 ms in the whole run or in the last 30 seconds → `no-pasa`; `p95` over 55 ms → `no-pasa`.

- [ ] **Step 4: Run it to make sure it passes** · Expected: `# pass 10`, `# fail 0`

### Task 2: The meter

**Files:**

- Create: `B/v3/medidor.js`, `B/servidor.mjs`
- Modify: `B/build.sh` (`v3/medidor.js` last in the `cat`), `B/v3/base.js`, `B/v3/ui.js`, `B/v3/vida.js` (read the level)
- Test: `B/puerta.test.mjs`

**Interfaces:**

- Consumes: `juzga` (Task 1); from the mockup, `window.EST`: `cam`, `ctl`, `renderer`, `est`, `volando()`, and the functions `dibuja`, `sombra` and the buttons `#todo`, `#play` in the same bundle.
- Produces: `arranca({ puerto, carpeta }): Promise<{ url, cierra() }>` from `servidor.mjs`, which run directly prints the address to open. Each run writes `<carpeta>/<fecha y hora>-<nivel>.json` with `{ nivel, medida, juicio, gpu, extensiones, pantalla: [ancho, alto, densidad], triangulos, carga }`.

Levels, read once from `?nivel=`. The third is written only if the second fails:

| `nivel`   | What it draws                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------- |
| `boceto`  | The phone version exactly as approved (default)                                                               |
| `ligero`  | No contact shadow, glow or edge blur; density 1; shadow map 1024; no grass or people                          |
| `bloques` | As `ligero`, and one plain block per building, no balconies, roofs or roof objects (changes `v3/edif.js` too) |

- [ ] **Step 1: Write the failing test** — Playwright, viewport 390×844, `hasTouch`, launched with the same `--use-angle=metal` flags as `shot.mjs`; server on a free port and a new temporary folder; `?nivel=<n>&segundos=8`:

```js
for (const n of ['boceto', 'ligero'])
  test(`${n}: mide, redibuja sombras y entrega el resultado`, async () => {
    const r = await corre(n) // abre, pulsa «Empezar», espera el fichero en la carpeta
    assert.equal(r.nivel, n)
    assert.ok(r.medida.marcos.length > 60)
    assert.ok(r.triangulos > 100000)
    assert.ok(r.medida.sombras >= 1)
    assert.equal(r.juicio.veredicto, 'nula') // 8 segundos no bastan para juzgar
  })
test('ligero dibuja menos que boceto', () => assert.ok(tri.boceto > tri.ligero))
test('contexto perdido a mitad: no pasa', async () => {
  // EST.renderer.forceContextLoss() a los 3 segundos
  assert.equal(r.juicio.veredicto, 'no-pasa')
})
test('recarga a mitad: entrega un fallo, no un hueco', async () => {
  // pagina.reload() a los 3 segundos, sin pulsar nada después
  assert.equal(r.medida.perdida, true)
})
```

- [ ] **Step 2: Run it to make sure it fails** · `node --test puerta.test.mjs` · Expected: FAIL, `Cannot find module './servidor.mjs'`

- [ ] **Step 3: Write `servidor.mjs`** — `node servidor.mjs [--puerto 4180]`. Listens on the Mac's Wi-Fi address (first private IPv4 of `os.networkInterfaces()`), not on every interface; the test passes `127.0.0.1`. Two routes: `GET /` (the built HTML) and `POST /resultado` (JSON of at most 2 MB, runs `juzga`, writes the file, answers the verdict); 404 for the rest. The file name comes from the server's clock and the closed list of levels, never from the body.

- [ ] **Step 4: Write `medidor.js`** — A sheet over the page, `#medidor`, with one button «Empezar» and these lines: «Sube el bloqueo automático a 5 minutos», «Quita el modo de bajo consumo», «Sin cargador y con la funda que lleve siempre». On «Empezar»:
  1. `reposo`: two seconds with `EST.est.tabla = true`, which stops the drawing; again at the end.
  2. `triangulos`: with `renderer.info.autoReset = false`, `reset()`, one `dibuja()` at the opening view, read, restore.
  3. Wait for `!EST.volando()`, discard 3 seconds and time every frame for `segundos` (180 by default), split by elapsed time, never by frames: 1/3 panning around the old town and the river, 1/6 with the whole municipality in view (`#todo`), 1/6 with the years playing (`#play`), 1/3 panning again.
  4. Panning repeats a cycle of `min(11, segundos / 6)` seconds whose last second is still. It moves `ctl.target` and `cam.position` by the same amount, 40 metres per second along a closed loop. The stops matter: the mockup redraws its shadows 140 ms after the camera stops, the heaviest moment there is, and a pan without stops never pays for it. `medida.sombras` counts those redraws.
  5. `webglcontextlost` sets `perdida`; `visibilitychange` sets `oculta`. A `sessionStorage` mark set at the start and removed at the end turns a self-reload into a delivered result with `perdida: true`.
  6. Verdict, mean, last 30 seconds, p95 and worst frame in large type; then the post. If it fails: «No he podido enviarlo: haz una captura de esta pantalla».

- [ ] **Step 5: Run the tests** · `sh build.sh && node --test puerta.test.mjs juez.test.mjs` · Expected: `# fail 0`. This says that the meter works, not that a phone passes.

- [ ] **Step 6: Look at it** — a screenshot of each level at 390×844: each is a town, and the sheet does not hide its own button.

### Task 3: The measurement, with the maintainer

**Files:**

- Modify: `docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md` (§7 and §14)

- [ ] **Step 1: Start the server** with `run_in_background`, check from the Mac that the address answers 200, and give the maintainer the address. macOS may ask whether Node may accept connections: that answer is the maintainer's.
- [ ] **Step 2: The maintainer runs `boceto`** and says whether the phone felt hot. «It burned» counts as a failure whatever the numbers say.
- [ ] **Step 3: Only if it fails, run `ligero`; only if that fails, write and run `bloques`,** with five minutes between runs so that one does not heat the next. A void run is repeated, not counted.
- [ ] **Step 4: If there is a second phone at hand, better an ordinary Android, the same run there.** It can lower the level chosen; it cannot raise it.
- [ ] **Step 5: Stop the server** by its own process id.
- [ ] **Step 6: Write the result in the design:** kind of phone and its age (the exact model only if the maintainer agrees: the repository is public), date, each level tried with its numbers, and the level chosen. If the only phone measured is a recent high-end one and it stays under 55 frames per second, the page starts in `ligero`. If none passed, step 3 starts from MapLibre. It also says what this did not measure: pinching, the first load over mobile data, memory, a summer's day.
- [ ] **Step 7: Commit**

```bash
git add -- docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md
git commit -m "docs(laboratorio): lo que midió el teléfono con la ciudad gemela" -- docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md
```

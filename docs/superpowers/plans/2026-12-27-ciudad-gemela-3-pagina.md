# Ciudad gemela 3 — The real city page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish `/laboratorio/ciudad`: the approved 3D town with a 2014–2025 slider and, for each year, what the council took in and spent, by service and programme group.

**Architecture:** A manual script turns four public sources into small binary files, one per source. The page is plain React and works without 3D: panel, slider, table, credits. The 3D scene is a separate imperative module, loaded after the text, that receives the year, the service and the layers and returns nothing the page needs to be complete.

**Tech Stack:** React 18, `three` 0.188.0 (pinned, new dependency), TypeScript for the script and pure modules, Vitest, Playwright. GDAL on the curator's machine, for the terrain only.

**Spec:** [`docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md`](../specs/2026-12-26-ciudad-gemela-design.md) §§4.2, 6, 7, 8, 9, 14. Read `docs/DATA_INTEGRITY.md` and CLAUDE.md «Checking what a reader sees» first.

**Reference:** the approved mockup, `editorial/ciudad-gemela/boceto/` in this worktree (gitignored). Call it `B`. It is the source to port and the picture to match. Raw geography: `.cache/ciudad/`, also ignored. Neither has another copy: do not delete this worktree before the page ships.

## Decisions this plan takes

1. **The AI switch is not drawn.** No button that leads to nothing. It arrives with the AI city (step 5).
2. **Accounts do not wait for the electoral freeze.** They are official figures, name nobody and already move `/presupuesto`. This closes the question §8 left to this plan.
3. **Years are split where the accounts do not compare.** The seams marked `todos` cut the slider into 2014, 2015–2018 and 2019–2025. The panel always says which stretch the year belongs to. The page computes no change between two years; the only ones it shows are inside the file's own seam notes. Inside a stretch, a service with its own seam carries its own notice.
4. **A service's bar is its share of what the 15 services spent that year**, in a fixed order. Not of all spending: debt repaid was 18.6 % of 2015 and 1.6 % of 2016, and every bar would move for that reason alone. What stays outside the services has its own line.
5. **OSM never touches the Catastro file.** The mockup wrote two OSM-derived things into it: which service a building belongs to and which side faces the street. Both would risk extending the ODbL to the Catastro file. They are now worked out in the browser, and the places live in a file of their own.
6. **Files are counted uncompressed.** `.bin` may be served without gzip (not checked with Vercel). The mockup's five files are 579 KB raw. The budget of 600 KB covers everything in `public/data/ciudad/`, JSON included. This is stricter than §9, which counts gzip.
7. **No scene without a graphics card.** `failIfMajorPerformanceCaveat: true` on the first try. Measured: Playwright's Chromium refuses it, a real graphics card accepts it. Without this, software drawing blocks the page 18 s at desktop size (4.5 s at 375 px), and every sweep of this route would pay it. The reader gets the page, a sentence and a button «Dibujar la ciudad de todos modos».
8. **The flood belongs to 2024.** Turning the layer on moves the slider to 2024; leaving 2024 turns it off. Cars and people are hidden while it is on.
9. **The sharpness rule changes little.** It lowers after two bad seconds in a row and raises only with proof of spare time (Task 5). On a phone capped at 30 a frame of 33 ms proves nothing, so there it recovers only when the page is opened again.
10. **Landmarks stay as the mockup draws them**, labelled as artistic versions, until step 6.

## Global Constraints

- Never «cartografía catastral». Credit: «Edificios: elaboración propia a partir de datos de la D.G. del Catastro», with the access date. No published file or screen carries a cadastral reference, an address or a number of dwellings. The screen never states a year for one building; the file does carry the year from 2015 on, because the slider needs it.
- Raw GML, GeoTIFF and Overpass answers stay in `.cache/ciudad/`, outside git, fixtures included: fixtures are synthetic.
- No party, person, cargo or other municipality on the page; no link to `competencias.json`. No «mejor», «peor», «ahorro», «derroche» in our own copy, as whole words: group 172 is officially «Protección y mejora del medio ambiente».
- Income is «derechos reconocidos netos» and spending «obligaciones reconocidas netas», each named once in full. A missing amount reads «sin importe en ese ejercicio», never «0 €». Money only through `src/lib/formatters.js`.
- «Remanente de Tesorería para gastos generales» keeps its official name and its sign, with no adjective. So does the adjusted figure.
- Chrome strings in both locales in `src/i18n.jsx`; service, group and reserve names stay as the file has them. Credits stay in view on the scene without a click, with «OpenStreetMap» linked to `openstreetmap.org/copyright`. All reader copy goes through `escritura-sin-marcas`.
- City files ≤ 600 KB raw together; route script ≤ 260 KB gzip. `three` is imported only from `src/ciudad/escena/`.
- Phone: automatic sharpness between 1.5 and 1; the approved look. `?nitidez=`, `?nivel=` and `?prueba=` do not reach the page.
- `User-Agent`: `CivicPulse/1.0 (civic monitor Riba-roja; +https://github.com/datarhan/civicpulse)`; one request at a time, answers cached.
- One heavy job at a time (`editorial/contraste/bin/tras-otros.sh` in the main checkout). Targeted tests with `--maxWorkers=2`. Read checks by exit code.
- Nothing is pushed without the maintainer's word.

## Review Focus

- A city file is missing: the host answers 200 with the page's HTML. The decoder must refuse it by its header and the page must say the town could not be drawn, with the accounts intact.
- The reader leaves while the scene loads, or comes back: no second canvas, no loop left running, no context leak (browsers allow about 16).
- The phone drops the WebGL context in the background: the page says so and offers to draw it again.
- A touch on the canvas must not trap the reader: there is always a way down to the table that is not a drag.
- Year 2014 or 2015 with transport chosen: no amount, no bar and no «0 €».

---

## File map

| File                                                  | Responsibility                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/ciudad/formato.ts`                               | Binary layout: encode, decode, header. Shared by script and browser           |
| `scripts/lib/ciudad/fuentes.ts`                       | Downloads and cache, one function per source                                  |
| `scripts/lib/ciudad/transforma.ts`                    | Pure: projection, simplification, clean building shapes                       |
| `scripts/lib/ciudad/lugares.ts`                       | Closed list of municipal places, each with the source of its ownership        |
| `scripts/build-ciudad.ts`                             | Orchestrates, gates, writes `public/data/ciudad/`                             |
| `src/ciudad/cuentas.ts`                               | Pure: what the panel and the table show for a year                            |
| `src/ciudad/escena/*.js`                              | The three.js scene. Nothing outside knows about three                         |
| `src/pages/Ciudad.jsx`, `src/components/ciudad/*.jsx` | Page, panel, slider, table, credits, scene holder                             |
| `src/ciudad/ciudad.css`                               | Responsive layout (inline styles cannot do it); colours go in `src/index.css` |

Published: `edificios.bin` (Catastro), `calles.bin` and `suelo.bin` (OSM), `relieve.bin` (IGN), `inundacion.bin` (ICV), `lugares.json` (OSM), `ciudad.json` (manifest), all in `public/data/ciudad/`.

---

### Task 1: Binary format and publication guard

**Files:**

- Create: `src/ciudad/formato.ts`
- Modify: `publication-denylist.js` (`FIRMAS_DE_IMAGEN`)
- Test: `tests/ciudad-formato.test.ts`, `tests/publication-denylist-derivada.test.ts`

**Interfaces:**

- Produces:

```ts
export const FIRMA = [0x43, 0x50, 0x43, 0x47] as const // «CPCG»
export const TIPOS = ['edificios', 'calles', 'suelo', 'relieve', 'inundacion'] as const
export type Tipo = (typeof TIPOS)[number]
export const ORIGEN = { x: 709600, y: 4376700 } // EPSG:25830; coordinates are int16 quarter metres from here
export const REJILLA = { columnas: 250, filas: 315, lado: 40, oeste: 704600, norte: 4383000 }
export const CENTRO = { x: -510, y: 3604 } // old town, metres from ORIGEN: camera and shadows never depend on a place
export const USOS = [
  'residencial',
  'agrario',
  'industrial',
  'oficinas',
  'comercio',
  'publico',
] as const
export interface Edificio {
  aparece: number // 2014 = «2014 o antes»; else the year from 2015 on
  sinAnio: boolean
  uso: (typeof USOS)[number] | null // null: Catastro gives none; shown as «uso no consta», never as empty
  plantas: number
  plantasMax: number
  aislado: boolean
  grupo: number // pieces of one building share it; numbered by position on the map, never by the order of the source
  contorno: Float32Array // x, y in metres from ORIGEN
}
export interface Calle {
  clase: number
  contorno: Float32Array
  cruces: number[]
} // cruces: vertices shared by three or more arms
export interface Area {
  clase: number
  contorno: Float32Array
}
export function codifica(
  tipo: Tipo,
  datos: Edificio[] | Calle[] | Area[] | Float32Array,
): Uint8Array
export function descodifica(tipo: 'edificios', b: ArrayBuffer): Edificio[] // and one overload per type
```

- Header: 4 bytes `FIRMA`, 1 byte version (1), 1 byte index in `TIPOS`, 2 bytes zero, then uint32 count, little-endian. Record layouts as in `B/prep.py`, less the service byte, plus the crossing vertices of each street. Terrain in decimetres, uint16.
- `Tipo`-independent classes of street and land are exported as `CLASES_CALLE` and `CLASES_SUELO`, copied from `HW` and `LU` in `B/prep.py`, with 12 = «cauce seco».

- [ ] **Step 1: Write the failing tests**

```ts
it.each(TIPOS)('%s: ida y vuelta', (t) => expect(descodifica(t, codifica(t, EJEMPLO[t]).buffer)).toEqual(EJEMPLO[t]))
it('una página HTML no pasa por ciudad', () => {
  const html = new TextEncoder().encode('<!doctype html><html></html>').buffer
  expect(() => descodifica('edificios', html)).toThrow(/no es un fichero de la ciudad/)
})
it('un fichero de otro tipo, de otra versión o cortado se rechaza', …) // three toThrow
it('una coordenada fuera de alcance falla, no da la vuelta', …) // 8 200 m → toThrow
it('2029 cabe y 2030 falla', …) // four bits: 2014 + 0–15
```

In the guard test: `textoDeHoja` returns text for bytes starting with `FIRMA` that include a zero; still returns `null` for other binaries; and a `CPCG` file whose bytes contain `"requiresHumanApproval": true` is a draft.

- [ ] **Step 2: Run** `npx vitest run --maxWorkers=2 tests/ciudad-formato.test.ts tests/publication-denylist-derivada.test.ts`. Expected: FAIL, module not found, and `null` for `CPCG`.
- [ ] **Step 3: Implement.** In the guard rename the list to `FIRMAS_DE_BINARIO` and add the signature with a comment naming the page.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `test:` then `feat(laboratorio): formato binario de la ciudad y su firma en la guarda`.

---

### Task 2: City files from the four sources

**Files:**

- Create: `scripts/lib/ciudad/fuentes.ts`, `scripts/lib/ciudad/transforma.ts`, `scripts/lib/ciudad/lugares.ts`, `scripts/build-ciudad.ts`, `public/data/ciudad/*`
- Create: `src/hooks/useCiudad.js` (reads `ciudad.json`)
- Modify: `package.json` (`build:ciudad`; `fast-xml-parser` as a dev dependency), `scripts/lib/route-graph.ts`, `tests/catalogo-datos.test.js`, `src/lib/catalogo-datos.js`, `src/pages/Datos.jsx`, `src/i18n.jsx`, `src/scraper/snapshot-cadence.ts` (`manual`, 400 days), `docs/DATA_SOURCES.md`, `docs/OPERATIONS.md`
- Test: `tests/ciudad-transforma.test.ts`, `tests/ciudad-publicada.test.ts`, `tests/route-graph-ciudad.test.ts`

**Interfaces:**

- Consumes: Task 1.
- Produces:

```ts
export function aUtm30(lat: number, lon: number): [number, number] // EPSG:25830, series to the millimetre
export function simplifica(linea: Punto[], tolerancia: number): Punto[]
export type Punto = [number, number] // metres from ORIGEN
export interface EdificioGml {
  ref: string
  uso: string | null
  anio: number | null
}
export interface ParteGml {
  ref: string
  plantas: number
  contorno: Punto[]
}
/** One element of the Overpass answer with `out geom`. */
export interface ElementoOsm {
  type: 'way' | 'relation' | 'node'
  id: number
  tags?: Record<string, string>
  nodes?: number[]
  geometry?: { lat: number; lon: number }[]
  members?: { role: string; geometry?: { lat: number; lon: number }[] }[]
}
export function leeEdificios(gml: string): EdificioGml[]
export function leePartes(gml: string): ParteGml[]
export function callesDeOsm(elementos: ElementoOsm[]): Calle[] // clipped to the terrain
export function sueloDeOsm(elementos: ElementoOsm[]): Area[] // clipped to the terrain
export function inundacionDeGml(gml: string): Area[] // over 400 m², simplified to 5 m
export function edificiosLimpios(edificios: EdificioGml[], partes: ParteGml[]): Edificio[]
export interface Lugar {
  osm: string
  nombre: string
  servicio: ServicioId
  titularidad: { url: string; consultado: string }
}
export const LUGARES: readonly Lugar[]
```

`lugares.json`: `{ lugares: [{ nombre, servicio, punto?: [x, y], contorno?: [x, y][] }] }`, metres from `ORIGEN`, plus `termino`, the municipal boundary the ground is masked with (`boundary.polygon` in `public/data/geo.json`, from OSM). `ciudad.json`: `{ generatedAt, ficheros: { [tipo | 'lugares']: { bytes, sha256, registros, fuente, url, atribucion, licencia, consultado } }, cobertura: { edificios, sinAnio, partesLeidas, partesDescartadas } }`.

**Sources** (each saved in `.cache/ciudad/crudo/` with its access date; `--refetch` downloads again):

| Source   | Request                                                                                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catastro | `https://www.catastro.hacienda.gob.es/INSPIRE/Buildings/46/46216-RIBA%20ROJA%20DE%20TURIA/A.ES.SDGC.BU.46216.zip`: `building.gml` (year, use) and `buildingpart.gml` (outline, floors). 46216 is Catastro's own number; 46214 there is another town |
| OSM      | Overpass, box 39.4650, −0.6140, 39.5650, −0.5180, the query kept as a constant with its text copied from the header of `B/prep.py`'s classes (`HW`, `LU`, `railway`, `amenity`) and `out geom`                                                      |
| IGN      | `https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&coverageId=Elevacion25830_5&format=image/tiff&subset=x(704600,714600)&subset=y(4370400,4383000)`, then `gdalwarp -tr 40 40 -r average -of ENVI`            |
| ICV      | `https://terramapas.icv.gva.es/00_DANA2024`, WFS 2.0.0, `typeNames=ms:DANA2024.ZonasInundadas.HuellaInundacion`, `srsName=EPSG:25830`                                                                                                               |

If `gdalwarp` is missing, stop and say `brew install gdal`.

- [ ] **Step 1: Verify the places before writing them.** The mockup lists sixteen, chosen by name. For each, find an official page that says the council owns or runs it (the council's own directory; the Generalitat's register of schools gives the owner). Public infant and primary schools count as municipal places because the council maintains the building (LRBRL 25.2.n), and the entry cites that. **A place with no source found is left out** and listed in the commit message. Secondary schools, the health centre, the Guardia Civil, private schools and clubs are out.
- [ ] **Step 2: Write the failing tests**, on synthetic GML of three buildings:
  - `aUtm30(39.5469545, -0.5666236)` is within 0.05 m of what `gdaltransform -s_srs EPSG:4326 -t_srs EPSG:25830` prints (run it once, paste the result).
  - Two adjoining parts with the same floors become one piece; a part of under 14 m² or zero floors is dropped **and counted**.
  - A building with no year has `sinAnio: true` and `aparece: 2014`; one of 2019 has `aparece: 2019`; one of 1850 has 2014.
  - An unknown `currentUse` throws; a missing one gives `null`.
  - Simplifying never removes a vertex shared by two or more ways: two streets that meet mid-way keep the crossing. (Without this, half of the mockup's 2,677 crossings disappear.)
  - A street or an area that leaves the terrain is cut at its edge, not refused.
  - No field of the output, and no byte of the encoded file, contains the input's `localId`.
- [ ] **Step 3: Run.** Expected: FAIL, module not found. **Commit RED.**
- [ ] **Step 4: Implement** `transforma.ts` by porting from `B/prep.py`: `rdp`, `ring`, `obb`, `rect`, the merge per building and `det`. Leave out money, trajectories, street furniture, zebra crossings, `dcalle` and services.
- [ ] **Step 5: Run.** Expected: PASS. **Commit GREEN.**
- [ ] **Step 6: Write `build-ciudad.ts`.** It writes nothing unless all hold: at least 7,000 buildings (`grupo`, not pieces) and 95 % of them with a year; every terrain cell between 0 and 600 m; every street class known; every place of `LUGARES` found in the OSM answer **and lighting at least one building, or an outline of its own** (by point alone, 6 of the mockup's 16 light nothing); raw total ≤ 600 KB. It prints read, kept, dropped with reason. Unchanged content leaves the files alone, as the accounts script does.
- [ ] **Step 7: Write `ciudad-publicada.test.ts`:** each file decodes, its hash, bytes and count match the manifest; total ≤ 600 KB; the number of buildings with `aparece > 2014` is above zero; no `ref` of the raw GML, urban or rural, appears in any published file (when the raw file is on disk), and the decoded records have only the fields of `Edificio`; every place's service is in `SERVICIOS`.
- [ ] **Step 8: Run** `npm run build:ciudad`, then the test. Expected: PASS. Pieces and crossings must match the mockup's (`b` and `nd` in `B/datos.json`) within 1 %, or the commit explains why.
- [ ] **Step 9: Catalogue.** One `/datos` row per file, with its licence: buildings `propia`, with the note «A partir de datos de la D.G. del Catastro. Sin valor catastral.» and its licence PDF as origin (only transformed products may be distributed, and they must not be presented as cadastral cartography); streets, land and places `odbl`; IGN and ICV `cc-by-4.0`. The IGN asks for «Obra derivada de {producto} {fecha} CC-BY 4.0 {productor}»: take product and date from the service's metadata, do not guess them. Counts and dates come from `ciudad.json`; `esquema` is `src/ciudad/formato.ts`. The catalogue tests read every route as JSON: for `.bin` they read the manifest entry. Sections in `DATA_SOURCES.md` and `OPERATIONS.md`.
- [ ] **Step 10: Teach the route graph the folder.** `scripts/lib/route-graph.ts` only sees `/data/<name>.json`, so a change in `public/data/ciudad/` would never call for a review of the page. RED first: a change to `edificios.bin` and one to `ciudad.json` each select `/datos`, which reads the manifest. Task 4 adds the same for `/laboratorio/ciudad`.
- [ ] **Step 11: Run** `npx vitest run --maxWorkers=2 tests/ciudad-*.test.ts tests/catalogo-datos.test.js tests/csv-datos.test.js tests/route-graph-ciudad.test.ts tests/components/datos-catalogo-tabla.test.jsx` and `npm run build`. Expected: PASS, and the guard reports no unreadable leaf. **Commit** `feat(laboratorio): los ficheros de la ciudad`.

---

### Task 3: What the panel says for a year

**Files:**

- Create: `src/ciudad/cuentas.ts`
- Test: `tests/ciudad-cuentas.test.ts` (on the published `ejecucion-programas.json`)

**Interfaces:**

- Consumes: `EjecucionProgramasPublicada` (plan 2).
- Produces:

```ts
export interface Tramo {
  desde: number
  hasta: number
}
export function tramos(d: EjecucionProgramasPublicada): Tramo[]
export interface VistaServicio {
  id: ServicioId
  nombre: string
  importe: number | null // null: no row that year
  parte: number | null // of what the 15 services spent that year, 0–1
  grupos: { codigo: string; nombre: string; importe: number }[]
  avisos: string[] // this service's own seams that fall inside the year's stretch
}
export interface VistaAnio {
  anio: number
  provisional: boolean
  poblacion: number
  entro: number
  prestamos: number // chapter 9 of income; it is inside `entro`
  salio: number
  tramo: Tramo
  avisoTramo: string | null // the note of the `todos` seam that opens it
  servicios: VistaServicio[] // always 15, in the file's order
  fuera: { codigo: string; nombre: string; importe: number }[]
  remanente: { clave: string; nombre: string; importe: number | null }[] // the file's keys, in its order
  notaRemanente: string | null // only in the years it speaks of (2014)
}
export function vistaDelAnio(d: EjecucionProgramasPublicada, anio: number): VistaAnio
```

- [ ] **Step 1: Write the failing tests**

```ts
it('los tramos salen de las costuras', () =>
  expect(tramos(D)).toEqual([{ desde: 2014, hasta: 2014 }, { desde: 2015, hasta: 2018 }, { desde: 2019, hasta: 2025 }]))
it.each(ANIOS)('%i: servicios y lo de fuera suman todo lo gastado, al céntimo', …)
it('transporte en 2014 y 2015 no tiene importe, no cero', …) // importe null, parte null, grupos []
it('una costura de servicio se avisa sólo en su tramo', () => {
  const avisos = (a: number) => vistaDelAnio(D, a).servicios.find((s) => s.id === 'cultura')!.avisos.length
  expect([2014, 2016, 2017, 2018, 2019].map(avisos)).toEqual([0, 1, 1, 1, 0])
})
it('el remanente negativo de 2023 conserva su signo y su nombre oficial', …) // −973 445,62
it('los préstamos se ven dentro de lo que entró', …) // 4 500 000 in 2021 and 2022, 1 783 564,73 in 2025, 0 in 2016
it('2014 no tiene partidas pendientes, y la nota explica por qué', …) // importe null and notaRemanente not null
it('las partes de los 15 servicios suman 1', …) // every year
it('el ejercicio en avance lo dice', …) // provisional follows `estado`, not the year 2025
it('un año que no está falla', () => expect(() => vistaDelAnio(D, 2013)).toThrow())
```

- [ ] **Step 2: Run** `npx vitest run --maxWorkers=2 tests/ciudad-cuentas.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement**, adding in whole cents (`enCentimos`).
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(laboratorio): lo que dice el panel de la ciudad en cada año`.

---

### Task 4: The page, complete without 3D

**Files:**

- Create: `src/pages/Ciudad.jsx`, `src/components/ciudad/{Panel,Linea,Tabla,Fuentes}.jsx`, `src/ciudad/ciudad.css` (layout)
- Modify: `src/index.css` (the colour variables: `tests/tokens-colgantes.test.js` reads them only there), `src/App.jsx`, `src/nav.js` (`id: 'ciudad'`, group `laboratorio`), `src/components/SectionGlyph.jsx`, `src/pages/Laboratorio.jsx` (`PREGUNTA_DE`), `src/i18n.jsx`, `tests/e2e/_rutas.ts`, `tests/e2e/mobile.spec.ts`, `README.md`
- Test: `tests/components/ciudad-pagina.test.jsx`, `tests/e2e/ciudad.spec.ts`

**Interfaces:**

- Consumes: `vistaDelAnio`, `tramos`, `useEjecucionProgramas`.
- Produces: `Ciudad` holds the state `{ anio, servicio, luz, capas: { relieve, inundacion, vida } }` and passes it down. The year goes in the address as `?anio=2019`; an unknown value falls back to the last year. Task 5 fills `<div data-escena>`.

**What the reader finds, in order:**

1. `h1` «Ciudad gemela», and one sentence saying what it is and that it is an experiment.
2. The scene area with the approved controls over it: totals of the year, panel (left; a drawer from below on phones, closed at first), slider with play, light, layers, «Casco urbano» and «Todo el término». The credits line is always visible under the canvas. Its height leaves at least 56 px of the next section in view (`svh`, not `vh`), and a button «Ver las cuentas en tabla» jumps there.
3. `#cuentas`: the table. Rows: entró, salió, population, the 15 services, what stays outside, the reserve. Columns: the years, grouped under a heading per stretch. It scrolls sideways inside a focusable region.
4. How it was made, what it cannot tell you, sources and licences.

**Fixed copy** (the rest is the builder's, through `escritura-sin-marcas`):

- Stretch: «No compares los servicios de {desde}–{hasta} con los de otros años: cambió la forma de anotar el gasto. Dentro de esos años, mira el aviso de cada servicio.» For 2014 alone: «No compares los servicios de 2014 con los de otros años: cambió la forma de anotar el gasto.»
- Money: «Entró y salió rara vez coinciden. Lo que entró incluye préstamos y derechos que aún no se han cobrado, y una subvención puede llegar un año y gastarse en otro. La diferencia no es un déficit ni un superávit.»
- Buildings: «Faltan los edificios derribados desde entonces. Los que no tienen año en el Catastro se ven en otro tono desde el principio.»
- Illustration: «Tejados, ventanas, árboles, farolas, pasos de cebra, tráfico y gente son ilustración. Las alturas suponen unos 3 metros por planta.»
- 2025: «Provisional: el Ministerio lo publica como avance, no como cierre definitivo», from `provisional`.

- [ ] **Step 1: Write the failing component tests:** the slider announces «2019» through `aria-valuetext`; year 2014 with transport opened reads «sin importe en ese ejercicio» and no amount is zero: after turning every kind of space into a plain one, nothing matches `/(^|[^\d.,])0(,00)? €/`, and a planted «0 €» does; the only «%» on the page are the 15 shares; no banned word in the page's i18n strings, both locales (`/\b(mejor|peor|ahorro|derroche)\b/i`); in Valencià the chrome changes and the service names do not; with accounts that fail to load, the page says so and draws no zero.
- [ ] **Step 2: Write `ciudad.spec.ts`:** every service × year of the file appears in the table with `euros()`; the count of cells compared is above 150; axe strict passes and evaluated nodes; the slider, play, layers and panel work with the keyboard only; `?anio=2016` opens 2016; at 375 px the button to the table works. In `mobile.spec.ts` add the route to `ready`, which measures 375 and 320 px, and to no exception list.
- [ ] **Step 3: Run the component tests.** Expected: FAIL.
- [ ] **Step 4: Implement.** Layout and colour variables from the `<style>` of `B/page.html`, renamed with the prefix `cp-ciudad`. Dark glass panels in both themes. Light starts at «noche» when the site is in dark mode, «día» otherwise. Play advances one year every 1.4 s, stops at the end, and never starts by itself. Motion off with `prefers-reduced-motion`.
- [ ] **Step 5: Run** the component tests, `tests/route-graph-ciudad.test.ts` with its new case (a change to `edificios.bin` selects `/laboratorio/ciudad`), `tests/laboratorio-indice.test.js`, `tests/nav-grupos.test.js`, `tests/nav-activa.test.js`, then `npm run build` and the **whole** `ciudad.spec.ts`. Expected: PASS.
- [ ] **Step 6: Look at it** at 1280 and 375 px, light and dark. **Commit** `feat(laboratorio): la página de la ciudad, sin 3D todavía`.

---

### Task 5: The scene

**Files:**

- Create: `src/components/ciudad/Escena.jsx`, `src/ciudad/escena/{indice,terreno,calles,edificios,hitos,vida,luz,camara,efectos,lugares,mobiliario,nitidez,trozos}.js`
- Modify: `package.json` (`three` 0.188.0, exact)
- Pure functions live in: `nitidez.js` (`regula`), `lugares.js` (`asignaLugares`), `calles.js` (`pasosDeCebra`, `fachadaALaCalle`), `mobiliario.js` (`mobiliario`)
- Test: `tests/ciudad-escena-{nitidez,trozos,lugares,calles,mobiliario}.test.js`, `tests/e2e/ciudad.spec.ts`

**Interfaces:**

- Consumes: `descodifica`, the published files.
- Produces:

```js
/** Resolves when the first frame is on screen. `contexto` is the WebGL2 context Escena.jsx already obtained. */
export async function montaCiudad(caja, ficheros, { movil, quieto, contexto, alTocar, alPerderse })
// → { ponAnio(n), ponServicio(id | null), ponLuz('dia' | 'tarde' | 'noche'), ponCapas({ relieve, inundacion, vida }),
//     enfoca('casco' | 'todo'), estado(), destruye() }
// estado() → { edificios, edificiosDibujados, lugaresEncendidos, triangulos }
export function regula(inicial, { minimo }) // → (ms) => new sharpness, or 0 if it stays
export function asignaLugares(edificios, lugares) // → Map<grupo, ServicioId>; no match, no entry
export function pasosDeCebra(calles) // → crossings, from the stored vertices
export function fachadaALaCalle(contorno, calles) // → outline rotated so that side 0 faces the nearest street
export function mobiliario(edificios, calles, suelo, semilla) // → lamps and trees; same seed, same result
```

**Where each part comes from:**

| Module                          | From `B`                                                         |
| ------------------------------- | ---------------------------------------------------------------- |
| `terreno`, `calles`, `luz`      | `v3/base.js`: noise image, water only where there is water, sky  |
| `edificios`, `trozos`           | `v3/edif.js`, `v3/trozos.mjs`                                    |
| `hitos`                         | `hitos.js` and `HITOS_P` in `v3/edif.js`                         |
| `vida`                          | `v3/vida.js`: far trees in one order per species                 |
| `efectos`, `camara`, `indice`   | `v3/ui.js`: contact shadow, glow, focus, flights, draw on demand |
| `lugares`, furniture, crossings | `prep.py`: `SV`, `dcalle`, `mob`, `zb`, now in the browser       |

- [ ] **Step 1: Write the failing pure tests.**
  - `trozos`: port `B/v3/trozos.test.mjs`, including that a building not yet built is not drawn.
  - `nitidez`, feeding frames in ms: steady 33.4 for 60 s changes nothing, up or down; one frame of 200 among them changes nothing; two whole seconds in a row above 34.5 lower one step (1.5 → 1.25 → 1). A gap over 250 ms pauses the count and never clears it: bursts of 1.5 s at 50 ms with pauses between them do lower. It raises one step only after 15 s with a mean ≤ 34.5 × (now / next)²: steady 16.7 at 1 raises, steady 33.4 at 1 never does. Never below `minimo` nor above the start.
  - `lugares`: a point inside a building lights every piece of its `grupo`; an outline lights every building whose centre it holds; a point in the street lights nothing.
  - `calles`: the façade turns to the nearest street; `mobiliario` puts nothing inside a building and repeats exactly.
- [ ] **Step 2: Run** `npx vitest run --maxWorkers=2 tests/ciudad-escena-*.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement the pure modules.** Neighbours through a grid, never all against all: that comparison was most of the 90 s wait on the phone (§7). With a grid, all of it measured 0.24 s in Node on the laptop. Run: PASS. **Commit.**
- [ ] **Step 4: Port the scene whole, then split it.** The mockup's files share one scope and call each other in circles, so no single module runs alone. First commit: the mockup's code inside `montaCiudad`, reading the new files, with no `window.DATOS`, no `EST` and no DOM lookups, compared with the mockup (Step 7). Then one commit per module extracted, comparing again each time. The order: `luz`, `terreno`, `calles`, `edificios`, `hitos`, `vida`, `efectos`, `camara`.
  - `movil` is a narrow screen, a coarse pointer or `MAX_TEXTURE_SIZE` under 8192. A tablet must not get the desktop's 8192 px canvas. No canvas exceeds 4096 px a side when `movil`.
  - Keys work only with the scene focused; the wheel zooms only with Ctrl or ⌘ or after a click on the scene. The page must keep scrolling.
  - `destruye()` stops the loop, disposes geometries, materials, textures and targets, sets every 2D canvas to 0 × 0, removes the lost-context listener and only then calls `forceContextLoss()`.
- [ ] **Step 5: `Escena.jsx`.** Once the text is on screen, ask a bare canvas for `webgl2` with `failIfMajorPerformanceCaveat: true`, before downloading anything. Refused: the sentence and the button, which asks again without that condition. Granted: load the module and the files with `import()` and hand over the context. If the page was left meanwhile, call `destruye()` on the result (StrictMode does this on every mount in development). Any failure: «No se pudo dibujar la ciudad. Las cuentas están completas aquí abajo.» `alPerderse`: a button to draw it again. The canvas is `aria-hidden`; a status line says year and place in words.
- [ ] **Step 6: e2e at 375 px.** 4.5 s in software on the laptop; on CI not measured. The scene tests run in series, with `test.slow()`. The first one only asks for a software context: if CI gives none, stop and tell the maintainer, do not skip in silence. Then: the first visit shows the sentence and no canvas, and downloads neither `three` nor a `.bin`; pressing the button gives a canvas whose holder carries `data-edificios-dibujados` above 5,000 in 2025 and a lower number in 2014; leaving and coming back leaves one canvas; with `edificios.bin` answered as HTML and the button pressed, the table stays and the page says the town could not be drawn; the arrow keys scroll the page when the scene has no focus.
- [ ] **Step 7: Compare with the approved look.** Same cameras as `B/shot.mjs`, people and traffic off, mockup and page. Two measures: `estado()` counts per year, equal or explained; and the share of pixels that differ by more than 24 of 255, at most 5 % per view (trees and lamps move, because the browser cannot repeat Python's random numbers). Then look at both side by side: old town, whole municipality, street level; day, dusk, night; desktop and 375 px. List every difference; fix it or say in the commit why it stays. Run with a graphics card (`--use-angle=metal`).
- [ ] **Step 8: Commit** `feat(laboratorio): la ciudad en 3D`.

---

### Task 6: Service, building and flood

**Files:**

- Modify: `src/pages/Ciudad.jsx`, `src/components/ciudad/*.jsx`, `src/ciudad/escena/*.js`, `src/i18n.jsx`
- Create: `src/ciudad/donde.ts`
- Test: `tests/ciudad-donde.test.ts`, `tests/components/ciudad-pagina.test.jsx`, `tests/e2e/ciudad.spec.ts`

**Interfaces:**

- Produces: `export const DONDE: Record<ServicioId, 'calles' | 'parques' | 'lugares' | null>`.
  - `calles-agua-urbanismo` and `residuos-limpieza`: `calles`, meaning only `residential`, `living_street`, `pedestrian` and `unclassified`. Motorways, main roads and tracks are not lit: many belong to the State, the Generalitat or the Diputació. Streets tagged `access=private` or `no` are left out when the file is built. The note adds «El mapa no dice de quién es cada calle».
  - `parques`: only `leisure=park`; `garden` includes private ones. Its class is separate in `CLASES_SUELO`.
  - `seguridad`, `sociales`, `educacion`, `cultura`, `deporte`, `gobierno`: `lugares`.
  - The other six: `null`.

- [ ] **Step 1: Write the failing tests:** `DONDE` has the 15 services, no more; every service marked `lugares` has at least one place in `lugares.json`, and if none passed verification it is `null`; choosing `empleo` says «Este gasto no tiene un sitio en el mapa»; choosing any other says what is lit and «Dice dónde, no cuánto»; turning the flood on moves the year to 2024 and hides cars; moving to 2023 turns it off; with it on, a touch on a building opens nothing; a building's card has use («uso no consta» if `null`) and floors and nothing else; choosing `educacion` adds «El Ayuntamiento mantiene los edificios de los colegios públicos; la enseñanza es de la Generalitat»; turning `relieve` off flattens the ground and the buildings stay on it; a landmark's card adds its name.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The flood drapes over the terrain at ground height, as an area, with the note «Zona inundada en octubre de 2024, según la Generalitat Valenciana (publicada por el Institut Cartogràfic Valencià). No indica daños en un edificio.» It no longer repaints the ground canvases. People and traffic: off by default on phones and with reduced motion, and labelled «ilustración».
- [ ] **Step 4: Run** the three test files (the spec whole). Expected: PASS. Look at each of the 15 services once. **Commit** `feat(laboratorio): dónde ocurre cada servicio, y la inundación de 2024`.

---

### Task 7: Published contract, weight, phone and closing checks

**Files:**

- Modify: `src/pages/Metodologia.jsx` (sources; its Catastro line speaks only of the curator's review; add the buildings of this page beside it), `src/pages/AvisoLegal.jsx` (licences), `docs/DATA_SOURCES.md`, `CLAUDE.md` (maps paragraph), `docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md` (§7 result, §8 the freeze decision), `.github/workflows/e2e.yml`
- Modify: `vite.config.js`, `.gitignore` (`dist-medidor/`)
- Create: `tests/ciudad-peso.test.ts`, `src/ciudad/escena/medidor.js`

- [ ] **Step 1: Weight test on `dist/`**, beside the publication-guard test that CI already runs after the build: with `build.manifest` turned on in `vite.config.js`, the chunks reached from `src/pages/Ciudad.jsx` and not from the entry add up to ≤ 260 KB gzip; no chunk outside them contains `WebGLRenderer`; none contains `?nitidez` or `juez`. The mockup's script is 243 KB, so the margin is thin: if it does not fit, drop unused `three` add-ons first, then stop and ask, never raise the limit alone. Skips without `dist/`, like its neighbour. Watch it fail with a limit of 10 KB first.
- [ ] **Step 2: Contract.** Sources, licences and access dates in both pages; one sentence saying that these accounts keep updating during the electoral freeze and why; what is illustration; that services are our grouping and which years do not compare. Regenerate `npm run build:prose-map`.
- [ ] **Step 3: Phone gate, again.** The browser now does work the gate measured as already done, so the old result does not carry over. Port `B/v3/medidor.js` behind `VITE_CIUDAD_MEDIDOR=true`, absent from both workflows, build it to `dist-medidor/` (gitignored, so the weight test never reads it), and serve it over https with `B/puerta.sh` as model. **Stop and ask the maintainer for the three-minute run.** Pass: `B/juez.mjs` unchanged (29.4 frames per second on average), ready in 5 s or less. If either fails, stop and show the numbers.
- [ ] **Step 4: Whole suite, build, typecheck (mupdf lines filtered with `grep -v`), lint, format, whole `ciudad.spec.ts`, `mobile.spec.ts`, axe.** Expected: exit 0 each.
- [ ] **Step 5: Look at it** with a graphics card: light and dark, 1280 and 375 px, Castilian and Valencià, 2014, 2016, 2019 and 2025. `npm run review:surfaces -- /laboratorio/ciudad /metodologia /aviso-legal`.
- [ ] **Step 6: One fresh review** of the branch (Fable), then one fix pass. **Commit. Stop:** pushing and the pull request wait for the maintainer.

## Not in this plan

- The AI city, its switch, its files and the freeze pieces that hide it (steps 4 and 5).
- Blender landmarks (step 6).
- A test on an Android phone, on mobile data or on a hot day. Not measured, and the page claims nothing about it.

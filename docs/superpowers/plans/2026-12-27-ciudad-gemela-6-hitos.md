# Twin city, step 6: landmarks modelled in Blender — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** nine landmarks of the real city modelled in Blender from openly licensed photographs and the IGN orthophoto, in place of the boxes of `hitos.js`, without exceeding the page's weight limits.

**Architecture:** a Python script builds every landmark in headless Blender and writes a plain mesh file. A TypeScript script packs it into `public/data/ciudad/hitos.bin` with our own compact format and registers it in `ciudad.json`. The scene reads it, hides the Catastro volumes each landmark replaces, and draws the landmark. If the file is missing or broken, the city is drawn with its Catastro volumes and no landmark.

**Tech Stack:** Blender 5.2 LTS (headless, `bpy`), TypeScript, three (already in the page), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md` (§9 «Blender», §11)

## What the references showed (27 December 2026)

Photographs: the Commons categories of each place. Plan and orientation: Catastro outlines over the IGN orthophoto.

- **The church faces the wrong way.** `hitos.js` puts the towers on the west end; the front looks east, onto the square. It also lacks the ribbed blue-tiled dome over the crossing (centre about −587, 3642; 14 m across).
- **The castle has no battlements.** It is a group of plain masonry volumes with tiled roofs around a terrace, and one taller flat-topped block.
- **The metro stops have no long red canopies.** Each has low platforms, railings, and a small white shelter with a thin flat roof.
- **The town hall is not a block with three flags on its roof**: ochre front, corner tower with a tiled hipped roof, three doors, a long balcony, an arched central window.
- The old station is taller than wide on its short side, with a hipped roof and a white steel canopy on its **south** side.
- The Pont Vell is longer than drawn, with segmental arches of unequal span and cutwaters.

## Decisions

1. **Nine landmarks:** Església de l'Assumpció, Castell, Ajuntament, Pont Vell, Pont Nou, Antiga Estació, Metro Riba-roja de Túria, Metro Masia de Traver, Biblioteca del Trinquet.
2. **Left out, and why:** the market and the pavilion (no open photographs found); the flour mill (photographs exist, but their coordinates do not settle which building it is); the Cervantes school (its Catastro volume already shows it well enough, and replacing traced volumes needs a reason). The Porxinos aqueduct has no open photograph either: it stays as `hitos.js` draws it.
3. **Decoration is not touched.** The spec also lists trees, vehicles and lamps for Blender. They are instanced by the thousand, they passed the phone test as they are, and the request is the landmarks.
4. **No glTF.** The spec says glTF with meshopt. It needs a loader and a decoder in the page, and a compressor that is not among our dependencies. Own format instead: about a hundred lines, tested, same header as the other city files.
5. **Heights are estimated** from the photographs, by proportion with a known plan width. Plans come from Catastro or OSM outlines. The page already says «Versión artística: no es su forma exacta»; it gains one sentence on how they were made.
6. **No texture and no pixel of any photograph is used or published.** Colours are a fixed palette of ours. Photographers are thanked by name and licence anyway, and the orthophoto carries its attribution.
7. **Weight:** the city's files stay at or under 600,000 raw bytes, all together. Today they are 596,461. `relieve.bin` changes to differences between neighbours (lossless, about half), which makes the room. `hitos.bin` has its own ceiling: 60,000 bytes. Script ceiling stays at 260 KB.
8. **Triangles:** at most 40,000 for the nine together, and at most 9,000 in one.
9. **What a landmark replaces is lit with its service.** The town hall and the library replace a municipal building: with «Gobierno» or «Cultura» chosen, the landmark keeps its colour as the Catastro volume did.
10. The `.blend` is saved in `editorial/ciudad-gemela/hitos/` (not published) so the maintainer can open it. The script is the source of truth.

## Global Constraints

- Blender runs headless from the script. The maintainer's open Blender, if any, is not touched. No generated 3D, no paid service, no asset library.
- Site copy in Castilian and Valencian through `escritura-sin-marcas`. No figure in prose that is not derived.
- `three` only inside `src/ciudad/escena/`.
- One heavy job at a time (`tras-otros.sh`), `--maxWorkers=2`.
- Branch `laboratorio/ciudad-gemela-6-hitos`, stacked on step 5. Nothing is pushed.

## Review Focus

1. A landmark must stand on the ground: no gap under a corner on the slope, none buried. (Task 4)
2. The Catastro volumes under a landmark must be hidden **only** if the landmark is drawn, and no neighbour's house may vanish. (Task 4)
3. `hitos.bin` missing, cut or answered with the SPA's HTML: the city must still appear. (Task 4)
4. Service, year, night, flood and click must treat a landmark as before. (Task 4)
5. A phone must not draw more than today plus the triangle ceiling, and materials must not multiply. (Tasks 3, 5)

---

### Task 1: relief in differences

**Files:** Modify `src/ciudad/formato.ts`, `scripts/build-ciudad.ts` (only if it needs it), `public/data/ciudad/relieve.bin`, `public/data/ciudad/ciudad.json`. Test `tests/ciudad-formato.test.ts`, `tests/ciudad-publicada.test.ts`.

**Produces:** `codifica('relieve')` and `descodifica('relieve')` with unchanged signatures. File version 2 for relief only; the other types stay at 1. Each height in decimetres is the zigzag varint of its difference from the previous one (the first of a row, from the first of the row above).

- [ ] Tests: round trip of a full grid with a 60 m jump, a 0 and a 600; a v1 relief file is refused with «versión 1 desconocida»; a cut file throws; `relieve.bin` weighs under 100,000 bytes.
- [ ] Run them and see them fail. Implement. See them pass.
- [ ] Before regenerating, save today's decoded heights; run `npm run build:ciudad`; check all 78,750 heights are identical, and that `git status` shows only `relieve.bin` and `ciudad.json` changed.
- [ ] Commit.

### Task 2: the landmarks' format

**Files:** Create `src/ciudad/hitos.ts`. Test `tests/ciudad-hitos.test.ts`.

**Produces:**

```ts
export interface Pieza {
  vertices: number[] /* x,y,z cm */
  caras: { color: number; v: number[] }[]
}
export interface Puesta {
  pieza: number
  x: number
  y: number
  z: number /* cm */
  giro: number /* 0–255 of a turn */
}
export interface Hito {
  nombre: string
  x: number
  y: number /* m from ORIGEN, north up */
  giro: number /* rad */
  alto: number /* m, for the label */
  servicio: ServicioId | null
  metro: boolean
  mudo: boolean
  apoyo: 'suelo' | 'tablero' | 'cauce'
  oculta: [number, number][][]
  puestas: Puesta[]
}
export interface Hitos {
  paleta: { color: string; textura: 'lisa' | 'piedra' | 'teja' }[]
  piezas: Pieza[]
  hitos: Hito[]
}
export function codificaHitos(h: Hitos): Uint8Array
export function descodificaHitos(b: ArrayBuffer): Hitos
export function triangulos(h: Hitos, i?: number): number
```

Layout: the city header (`FIRMA`, version 1, type 5), a JSON head with its length, then pieces and placements as zigzag varints. Faces are convex polygons, fanned on reading.

- [ ] Tests: round trip; HTML and a cut file are refused; an index out of range is refused; `triangulos` of a cube is 12 and of two placements 24; a colour out of the palette is refused.
- [ ] RED, implement, GREEN, commit.

### Task 3: the models

**Files:** Create `scripts/blender/hitos.py` (builds, renders, writes the mesh JSON), `scripts/build-ciudad-hitos.ts` (`npm run build:ciudad-hitos`), `scripts/lib/ciudad-hitos.ts` (manifest entry, shared with `build-ciudad.ts` so that rebuilding the city keeps the landmarks). Create `public/data/ciudad/hitos.bin`; modify `ciudad.json`, `package.json`. Test `tests/ciudad-publicada.test.ts`.

Axes in Blender: local metres, x along the front to the right seen from outside, y inwards, z up, 0 at the lowest ground. Each landmark is a collection of objects; objects that share a mesh become placements. Hidden faces (undersides on the ground, faces inside another volume) are not modelled.

- [ ] Tests on the served file: the nine names, exactly; ceiling of bytes and triangles; every landmark inside its plan (the footprint of the model does not leave the outline it replaces by more than 2.5 m, bridges and stops aside); the church's towers are east of its dome; every `oculta` hides at least one Catastro volume, and no volume of `uso` residential.
- [ ] Model one by one. After each, render it from the photograph's point of view and compare the two side by side; note in the ledger what does not match.
- [ ] Pack, write the manifest entry (source, attribution, licence, date), GREEN, commit.

### Task 4: into the scene

**Files:** Modify `src/ciudad/escena/hitos.js`, `edificios.js` (drop `HITOS_P`; take the outlines to hide), `indice.js`, `mundo.js`, `src/components/ciudad/Escena.jsx`. Test `tests/ciudad-hitos.test.ts`, `tests/e2e/ciudad.spec.ts`.

- [ ] Tests: `ocultos(edificios, hitos)` returns the groups to hide, by centroid, and none when `hitos` is null; base height is the lowest ground under the plan for `suelo`; e2e: the page with `hitos.bin` answered 404 still reaches `lista` with **more** buildings drawn than with it, and with the file the scene reports nine landmarks.
- [ ] One mesh and one shared material family per landmark (they need their own `luce`), geometry merged. The stone pattern follows the wall's own direction (from its normal) and is drawn only on `piedra`; `teja` gets rows down the slope; `lisa` nothing.
- [ ] A plinth of 3 m below ground for `suelo`, so no slope shows a gap.
- [ ] Metro, bridges: same anchors as today for the train and the river road (`via9`, `TAB`).
- [ ] Commit.

### Task 5: words, credits, checks

**Files:** Modify `src/i18n.jsx`, `src/components/ciudad/Fuentes.jsx`, `src/lib/catalogo-datos.js`, `src/pages/AvisoLegal.jsx`, `docs/DATA_SOURCES.md`, spec §9 and §15. Test `tests/components/ciudad-pagina.test.jsx`, `tests/catalogo-datos.test.js`.

- [ ] Sources list: «Monumentos y edificios singulares», how they were made, IGN orthophoto attribution, photographers with licence, licence of the file. Same in Valencian.
- [ ] `ciudad.limites.ilustracion`: shapes are ours, heights estimated from photographs, drawn the same in every year.
- [ ] Look at the city in light, dusk, night, flood, with each of the two services, at 375 px, and each landmark close up; compare triangles and time to first picture before and after.
- [ ] Weight tests, full suite, e2e with the AI switch off and on, lint, format, types. Commit.

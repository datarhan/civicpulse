# Twin city, step 6: landmarks modelled in Blender — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** eight landmarks of the real city modelled in Blender from openly licensed photographs and the IGN orthophoto, in place of the boxes of `hitos.js`, without exceeding the page's weight limits.

**Architecture:** a Python script builds every landmark in headless Blender and writes a plain mesh file. A TypeScript script packs it into `public/data/ciudad/hitos.bin` with our own compact format and registers it in `ciudad.json`. The scene reads it, hides the Catastro volumes each landmark replaces, and draws the landmark. If the file is missing or broken, the city is drawn with its Catastro volumes and no landmark.

**Tech Stack:** Blender 5.2 LTS (headless, `bpy`), TypeScript, three (already in the page), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-ciudad-gemela-design.md` (§7 «Blender», §11)

## What the references showed (27 December 2026)

Photographs: the Commons categories of each place. Plan and orientation: Catastro outlines over the IGN orthophoto.

- **The church faces the wrong way.** `hitos.js` puts the towers on the west end; the front looks east, onto the square. It also lacks the ribbed blue-tiled dome over the crossing (centre about −587, 3642; 14 m across).
- **The castle has no battlements.** It is a group of plain masonry volumes with tiled roofs around a terrace, and one taller flat-topped block.
- **The metro stops have no long red canopies.** Each has low platforms, railings, and a small white shelter with a thin flat roof.
- **The town hall is not a block with three flags on its roof**: ochre front, corner tower with a tiled hipped roof, three doors, a long balcony, an arched central window.
- The old station is taller than wide on its short side, with a hipped roof and a white steel canopy on its **south** side.
- The Pont Vell is longer than drawn, with segmental arches of unequal span and cutwaters.

## Decisions

Amended on 27 December 2026 after two independent reviews (engineering; fidelity, licences and honesty).

1. **Eight landmarks:** Església de l'Assumpció, Castell de Riba-roja, Ayuntamiento, Pont Vell, Pont Nou, Antiga Estació, Metro Riba-roja de Túria, Metro Masia de Traver.
2. **Left out, and why:** the library (one open photograph, of one façade, and nothing settles which side it is: three walls would be invented); the market and the pavilion (no open photograph); the flour mill (its coordinates do not settle which building it is); the Cervantes school (its Catastro volume is enough). The Porxinos aqueduct has no open photograph either: it stays as the code draws it, keeps the old «versión artística» card, and is not counted among the eight.
3. **Decoration is not touched.** Trees, vehicles and lamps are instanced by the thousand and passed the phone test as they are.
4. **No glTF.** It needs a loader and a decoder in the page and a compressor we do not have. Own format, same header as the other city files.
5. **Where the shapes come from.** Plans: the Catastro outlines (the ones already published in `edificios.bin`) and measurements on the IGN orthophoto (flown May–June 2024). **Never an OpenStreetMap outline**, so ODbL stays in its own files. The Pont Nou and the stops take their position and angle in the page, from the road and the track, and nothing of that is written into `hitos.bin`. Heights and details: estimated from the photographs by proportion. `oculta` polygons are loose boxes drawn by hand.
6. **No photograph is reproduced**, whole or in part: not in the file, not in the repository, not in the `.blend`. The photographs are listed as «consulted», with author and licence; that is courtesy, not a derived work. Licence of the file: ours (CC BY 4.0), like the buildings.
7. **Weight:** all the city's files at or under 600,000 raw bytes. After Task 1 they weigh 522,060. `hitos.bin` at most 60,000. Script ceiling stays at 260 KB.
8. **Triangles:** at most 40,000 drawn for the eight, at most 9,000 in one. A box that is not repeated costs about 90 bytes; what repeats is a placement.
9. **Ground.** z = 0 is: for `suelo`, the mean ground at the corners of what the model occupies, with a skirt down to the lowest one minus 2 m, as the Catastro volumes do (the lowest ground would bury the uphill doors 4–5 m); for `tablero`, `TAB.y`; for `cauce` (Pont Vell), the higher of its two ends; for `via`, the ground at the stop.
10. **Pieces are hidden one by one**, by their centre, not by group: the town hall's annex and rear block have no photograph and stay as Catastro volumes. The castle replaces group 5628 only; its neighbours 5630–5632 stay.
11. **Service light.** The format carries no service. When the page mounts, a landmark takes it from the pieces it hides, and is tinted orange like them.
12. **The castle's click.** The special case for its courtyard goes: the courtyard floor is now a face.
13. **Without the file** the city keeps its Catastro volumes, the aqueduct and a plain deck for the Pont Nou, so the road does not hang over the river. No stops, no Pont Vell.
14. The `.blend` is saved in `editorial/ciudad-gemela/hitos/` (not published). The script is the source of truth.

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
  metro: boolean
  mudo: boolean
  apoyo: 'suelo' | 'tablero' | 'cauce' | 'via'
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

Layout: the city header (`FIRMA`, version 1, type 5, written as a literal so that a new type in `TIPOS` cannot renumber it), a JSON head with its length, then pieces and placements as zigzag varints. Faces are convex polygons, fanned on reading.

- [ ] Tests: round trip; HTML and a cut file are refused; an index out of range is refused on writing **and on reading**; `triangulos` of a cube is 12 and of two placements 24; a colour out of the palette is refused.
- [ ] RED, implement, GREEN, commit.

### Task 3: the models

**Files:** Create `scripts/blender/hitos.py` (builds, renders, writes the mesh JSON), `scripts/build-ciudad-hitos.ts` (`npm run build:ciudad-hitos`), `scripts/lib/ciudad-hitos.ts` (manifest entry, shared with `build-ciudad.ts` so that rebuilding the city keeps the landmarks). Create `public/data/ciudad/hitos.bin`; modify `ciudad.json`, `package.json`. Test `tests/ciudad-publicada.test.ts`.

Axes in Blender: local metres, x along the front to the right seen from outside, y inwards, z up, 0 as decision 9 says. Each landmark is a collection of objects; objects that share a mesh become placements. Hidden faces (undersides on the ground, faces inside another volume) are not modelled.

- [ ] Tests on the served file: the eight names, exactly; ceiling of bytes and triangles; the four on the ground do not leave what they replace by more than 2.5 m (the station's canopy aside); the Pont Vell measures 60–75 m; in the scene's axes, the church's towers are east of its dome, and the town hall's tower is north of its front's midpoint and its front faces west; every `oculta` hides at least one Catastro piece, and none of `uso` residential; the town hall's annex stays.
- [ ] In the same commit, everything that reads the manifest: `src/lib/catalogo-datos.js`, `src/pages/Datos.jsx`, `Fuentes.jsx`, `tests/ciudad-publicada.test.ts`, `tests/catalogo-datos.test.js`, and the total weight in `build-ciudad.ts`. `build:ciudad-hitos` does not touch `generatedAt`: the page reads it as the date of every file.
- [ ] Model one by one. After each, render it from the photograph's point of view and compare the two side by side; note in the ledger what does not match.
- [ ] Pack, write the manifest entry (source, attribution, licence, date), GREEN, commit.

### Task 4: into the scene

**Files:** Modify `src/ciudad/escena/hitos.js`, `edificios.js` (drop `HITOS_P`; take the outlines to hide), `indice.js`, `mundo.js`, `src/components/ciudad/Escena.jsx`. Test `tests/ciudad-hitos.test.ts`, `tests/e2e/ciudad.spec.ts`.

- [ ] Tests: `oculto(x, y, hitos)` by centre, with a group of two pieces where only one goes, and false when `hitos` is null; e2e: with `hitos.bin` answered 200 with the SPA's HTML (what production does) and with 404, the page still reaches `lista` with **more** buildings drawn than with it; with the file the scene reports eight landmarks; a click on the castle's courtyard opens its card.
- [ ] One mesh and one shared material family per landmark (they need their own `luce`), geometry merged. The stone pattern follows the wall's own direction (from its normal) and is drawn only on `piedra`; `teja` gets rows down the slope; `lisa` nothing.
- [ ] The skirt of decision 9.
- [ ] Metro, bridges: same anchors as today for the train and the river road (`via9`, `TAB`).
- [ ] Commit.

### Task 5: words, credits, checks

**Files:** Modify `src/i18n.jsx`, `src/components/ciudad/{Fuentes,Tarjeta}.jsx`, `src/pages/AvisoLegal.jsx`, `docs/DATA_SOURCES.md`, spec §7, §9 and §15. Test `tests/components/ciudad-pagina.test.jsx`.

- [ ] Sources list: «Monumentos y edificios singulares», made by us; Catastro and PNOA attribution (derived work, 2024); «fotografías consultadas» with author and licence. Same in Valencian.
- [ ] `ciudad.limites.ilustracion`: plan from Catastro and orthophoto; heights and details estimated from photographs taken between two years (from the manifest); can be off by several metres; drawn the same in every year; the houses around them are still Catastro volumes.
- [ ] Card of the eight: made by hand from photographs, heights and details estimated, not for measuring. The aqueduct keeps its card.
- [ ] Look at the city in light, dusk, night, flood, with «Gobierno» lit, at 375 px, and each landmark close up; compare triangles and time to first picture before and after.
- [ ] Weight tests, full suite, e2e with the AI switch off and on, lint, format, types. Commit.

# Ciudad gemela — `/laboratorio/ciudad` (the real town, and the same town with an AI allocating the budget)

**Status:** look and design approved by the maintainer on 2026-12-26; nothing built.
Three independent reviews (builder, method, editorial) changed §§4–8 (§13); the
mockups changed the camera, the light and the budget (§14). Plans: §10.

**Figures** in this document were measured on 2026-12-26 to test the design
against real data. This is a dated record: the page derives every figure and
none is copied from here.

## 1. Intent

A resident who will never open a budget PDF should be able to look at their own
town as if it were SimCity, move a year slider from 2014 to 2025, and see what
came in, what went out and on what, with the source of every euro. Then flip a
switch and see the same town, with the same money, if an AI had chosen how to
spend the part that could be chosen.

The maintainer asked for: a SimCity look with real streets and infrastructure,
real population, income and spending from official documents; a second version
governed by AI; and the use of a local LLM if it is good enough. They chose
**the whole period 2014–2025** for the AI, over this term only or a 2027 draft.

### Goals

1. The real city: real buildings, streets and terrain, real population per
   year, real settled income and spending per service and year.
2. The AI city: the same envelope each year, reallocated by a model within
   published limits, many times over, with the spread shown.
3. Everything replayable: data, prompts, raw proposals, rejections, code.

### Non-goals

- Visitors do not play. They look, move the slider and compare.
- No forecast. No outcome is simulated for the AI city.
- No simulated residents with opinions, votes or biographies.
- No claim about taxes, borrowing, staffing or investment in the AI city.

### Anti-goals: it fails, even if it works, when

- a reader leaves believing the AI town would be cleaner, safer or richer;
- a reader takes the difference as proof of bad government;
- the pretty city makes an invented detail look like a fact;
- it freezes a phone.

## 2. What was found

### Money

- The Ministry publishes settled accounts per council at full breakdown (CONPREL,
  «máximo nivel de desglose», one Access file per year): programme × chapter,
  every income line and the year-end reserve (_remanente_).
- All twelve years 2014–2025 have Riba-roja, **2020 included**. The programme
  rows of each year add up to the Ministry's published total for that council
  with a difference under one euro. 2025 is an _avance_, published 2026-11-30;
  its total equals the council's own year-end statement.
- This replaces the earlier idea of using the _coste efectivo_ return, which has
  no 2020, is almost empty for 2014 and jumps between entregas. **So there is
  no 2020 gap in the money.**
- Programme codes were re-assigned over time: 75 three-digit groups appear, 26
  of them in all twelve years. Merging them into 15 broad services (§4.2) removes
  most of the artificial jumps, not all.
- **Chapters 2 (goods and services) and 4 (grants)** of those services are the
  part that can be decided year by year: 34 % of the whole period's spending,
  between 27 % and 40 % depending on the year. Staff (chapter 1) is 40–53 %.

### City

- Catastro INSPIRE, municipality **46216** in its own numbering (46214 there is
  another town): 7,495 buildings, 23,808 parts, 10,985 dwellings. Floors are on
  the parts; there is no height in metres. Year of construction on 7,478.
- Its licence authorises public distribution of transformed value-added products
  and forbids distributing the original. It also forbids presenting the result
  as «cartografía catastral».
- OSM has the streets (ODbL) but about a quarter of the buildings.
- IGN's 5 m terrain model (CC BY 4.0) fits in under 100 KB at 20 m.
- The ICV publishes the October 2024 flood extent (CC BY 4.0).
- INE: population per year; per census section, sex and age.

### AI

- Four models given the national social budgets of Spain and Germany gave housing
  about four times its real share and pensions about a third of theirs; one
  model's health share for Spain ranged from 7 % to 24 % across six runs
  ([arXiv 2605.10234](https://arxiv.org/abs/2605.10234)).
- The best of the models tested on constrained optimisation met every constraint in 65 %
  of tasks ([arXiv 2602.22465](https://arxiv.org/abs/2602.22465)).
- Digital twins of real people correlate about 0.2 with them at individual
  level ([arXiv 2509.19088](https://arxiv.org/html/2509.19088v4)).
- No usable evidence was found of what an extra euro of municipal spending buys
  in a Spanish town, and no maintained model specialised in municipal budgets.
- On the maintainer's 16 GB M5, Gemma 4 12B (7–8 GB, Apache 2.0) should fit. Its
  speed there is an estimate (about 16 tokens/s) until the pilot measures it.

## 3. Approaches considered

| Approach                                                                                             | For                                                                                              | Against                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. The AI distributes chapters 2 and 4, starting each year from its own previous budget (chosen)** | Yearly totals equal reality; nothing invented; it can end up far from the council or close to it | Two thirds of spending stays untouched                                                                                                       |
| A2. The AI makes bounded changes to the council's real split of that year                            | Simplest                                                                                         | Discarded after simulating it: at most 5 % of spending could change service, results stuck to our limits, and it showed the model the answer |
| B. Let the AI set the whole budget, taxes and debt                                                   | Closest to «the AI governs»                                                                      | Needs invented revenue, staffing and legal effects; no evidence to support any of them                                                       |
| C. A game simulation with satisfaction, crime, growth                                                | Most like SimCity                                                                                | Every outcome would be made up                                                                                                               |

For drawing: **plain three.js (chosen)** gives a free camera and our
own palette and light. MapLibre (about 400 KB with its worker) looks like a
map; it is the fallback if the phone gate fails. A Unity or Godot export is far
heavier and leaves the site's accessibility and text layer behind.

For the AI: **stored runs from two models (chosen)**. A live model per visitor
would show each person a different, unreviewed government.

## 4. The money

### 4.1 Adapter

New domain `ejecucion-programas`, by the usual convention (fetch → pure parser →
snapshot → hook), read against `docs/DATA_INTEGRITY.md` first.

- The files are 50 MB zipped and over 400 MB open, so this is **not** nightly: a
  manual script, raw files cached outside git, run when the Ministry publishes.
- `mdb-reader` (MIT) as a dev dependency, used only by the fetch helper. The
  parser takes plain rows, so its fixture is small.
- The Access file does not say that a year is provisional: 2025 carries the same
  status code as the rest. Only the CONPREL page does, in «Consulta datos avance».
  Asking for 2025 as `Definitiva` answers 500 with an HTML page.
- The reserve's parts satisfy three identities to the cent. In 2014 the pending items
  come already netted inside what is owed and due, so those two parts do not compare
  with 2015; the file says so. «Para gastos
  generales» was negative at the end of 2023 and 2024: it is printed with
  its full official name and its sign, without an adjective.
- Snapshot: per year, state (`definitiva` | `avance`), population, income by
  chapter and by two-digit article, spending by programme group × chapter, reserve,
  and a hash of the source file.
- Fixtures are synthetic or carry only this council's rows.
- Gate before writing: every year's programmes sum to its chapters, and to the
  total of the Ministry's separate summary spreadsheet, to the cent (measured: all
  twelve years do). Otherwise it writes nothing.
- An unmapped programme code fails the run; it never falls into «otros».
- «Never call a budget credit _gastado_»: only _obligaciones reconocidas_ appear
  as spending and _derechos reconocidos netos_ as income, each named once in full.
- «Entró» and «Salió» are all chapters, financial ones included. They rarely
  match, and that is not a deficit or a hidden surplus: grants arrive in one year
  and are spent in another. The panel says so and shows the reserve beside them.

### 4.2 Services

A closed exported map. The **real city shows the programme groups themselves**;
the 15 services exist to compare over time and for the AI.

| Service                                   | Groups                                          | Has obligatory parts (LRBRL 26.1) |
| ----------------------------------------- | ----------------------------------------------- | --------------------------------- |
| Seguridad y emergencias                   | 130, 132–136                                    | yes                               |
| Calles, luz, agua, urbanismo y cementerio | 150–153, 155, 160, 161, 164, 165, 452, 454, 459 | yes                               |
| Residuos y limpieza                       | 162, 163                                        | yes                               |
| Parques y medio ambiente                  | 170–172                                         | yes                               |
| Servicios sociales                        | 230–233                                         | yes                               |
| Empleo                                    | 241                                             |                                   |
| Salud pública                             | 311–313                                         |                                   |
| Educación                                 | 320–327                                         |                                   |
| Cultura, bibliotecas y ocio               | 330, 332–337                                    | yes                               |
| Fiestas                                   | 338                                             |                                   |
| Deporte                                   | 340–342                                         | yes                               |
| Comercio, turismo, empresa y consumo      | 414, 422, 425, 430–433, 493                     |                                   |
| Transporte                                | 441, 442                                        |                                   |
| Sociedad de la información                | 462, 491, 492                                   |                                   |
| Gobierno y administración                 | 912, 920, 924, 925, 929, 931–934                |                                   |

Outside the AI's reach in both cities: debt (011), pensions and staff benefits
(211, 221), transfers to other administrations (941, 943) and the grants of group
136: the fee paid to consortia (concept 467), booked under 943 until 2016.

Known seams, declared in the snapshot and on the page: 2014 has no
street-cleaning row (it moves with waste, hence the merge); transport starts in
2016; street lighting jumps in 2023 and the source does not say why. The data audit of
27 December 2026 found two larger ones: in 2017 the general groups of culture (330)
and education (320) disappear and their staff reappears mostly in education; in 2019
staff costs leave group 920 and rise in every other group with staff, with the total
almost equal. Total spending by service does not compare across those years, and the
page must say so. A missing row reads «sin importe en ese ejercicio», never «0 €».

## 5. The AI city

### 5.1 Rule

2014 is the common starting point: both cities are identical. From 2015 the AI
decides eleven budgets in a row, each on top of **its own** previous one.

For year _t_, `P(t)` is what the council really spent that year in chapters 2 and
4 of the 15 services. The AI distributes exactly `P(t)`.

1. **Base:** the AI's previous budget, scaled to `P(t)` less any service entering that
   year (rule 5). Doing nothing means
   keeping last year's shares.
2. **Same total:** the 15 amounts add up to `P(t)`, to the cent. Income, staff,
   debt, investment and yearly totals are the same in both cities.
3. **Step:** a service moves from its base by at most 15 % of it, or 0.5 % of
   `P(t)` if that is more, so that a tiny service can grow.
4. **Floor:** a service with obligatory parts never falls below 70 % of its
   share under inertia that year: its starting share, rescaled when a service enters.
5. A service that first appears in a later year enters both cities with its real
   amount and is the AI's to decide from the next year.

Rule 1's base always satisfies rules 2–4, so a valid budget exists every year.
Simulated independently on the real accounts, 2,000 trajectories with normal,
half and double steps: none without a solution. An AI with fixed preferences
ends with about 27 % of the pot in other services than under inertia (up to 46
%); the council itself ended with 23 %. The AI has roughly the freedom the
council turned out to use.

15, 0.5 and 70 are ours, not the law's, and the page says so. For each service
it also reports in how many decisions the model hit a limit, so that a result
made by the limits can be told from a choice. A small batch with half and with
double steps (both the 15 % and the 0.5 %) shows how much they matter. We encode
the duty to keep certain services, not municipal law: the page never says
«legal».

### 5.2 What the model sees and returns

- Sees: its own amounts per service for the previous three years, `P(t)`, the
  minimum and maximum per service, population, which services have minimum
  services under art. 26.1 of the LRBRL, last year's population and, as neutral facts known when a budget is drawn up, the pandemic (for 2021) and the October 2024 flood (for 2025). The council knew them too.
- Is told what the money is (purchases, contracts and grants; staff and investment go apart)
  and that the limits are ours, not the law's. Both were added after the first pilot, whose
  sentences spoke of works this money does not pay for and of «lo que exige la ley».
- **Never sees how the council split the money after 2014**, only each year's total
  and the first amount of a service that enters (transport, 2016). Nor does it see the town's name, calendar
  years («ejercicio 3»), parties, names, promises, complaints or news. The two facts
  give away the period, and models have read about it: hiding labels reduces
  hindsight, it does not remove it. A small batch with real name and years
  measures how much it matters.
- The order of services is shuffled in every run, so a taste for the top of the
  list cannot pass as a priority.
- Returns JSON: an integer amount in euros per service, and for each move a reason
  code from a closed list plus one sentence in Spanish. Code absorbs a rounding
  difference of up to 0.1 % of `P(t)` proportionally, within the limits, and logs it. Anything else is rejected.
- Invalid answers get the validator's errors and two retries. Then the year is
  recorded as «sin propuesta válida» and the base stands. Nothing is repaired silently.

### 5.3 Runs

One run is one eleven-year trajectory.

| Batch                     | Runs per model | Decisions |
| ------------------------- | -------------- | --------- |
| Main: 3 wordings × 8      | 24             | 264       |
| Real name and years       | 8              | 88        |
| Half steps / double steps | 8 + 8          | 176       |

- **Gemma 4 12B, local**, and **Claude** through the `claude` program,
  outside `callLLM` (`docs/LLM_BACKENDS.md`), exact model id recorded. Two governments, never averaged together.
- The three wordings share a neutral instruction («reparte el dinero de forma que
  sirva a los vecinos»). Temperature above 0 and a recorded seed where the backend
  accepts them; `claude-code` may not. If its runs come out nearly identical, the
  page says so and counts them as few opinions, not as 24.
- The local model runs **only when a person launches it**, never from launchd or
  as a fallback of `callLLM`. It runs in resumable chunks and stops on request.
  Estimate, to be measured: around five hours for the main batch, ten for all.
- **Pilot first:** two runs per model. Go on only if at most 10 % of decisions end
  without a valid proposal, the reasons are readable Spanish, and the measured
  time is acceptable to the maintainer. If Gemma fails, Qwen3.5 9B gets the same
  pilot. If both fail, the page says a local model could not do it and publishes
  only Claude's runs.
- **Pilots, 27 December 2026 (dated record).** Claude (`claude-sonnet-5-6`), two runs each time,
  wordings a and b. The first gave 22 valid decisions of 22, all at the first attempt. The review
  of its 326 sentences found that the prompt let the model take our limits for the law's and
  purchases for the whole budget, so the prompt was corrected (§5.2) and piloted again. The
  thresholds of §5.4 did not change. The first pilot is kept in `editorial/`; it replays with the
  code of commit 9c1d6e847.
- **Second pilot, the one that counts.** 22 valid of 22, 20 of them at the first attempt (twice a
  service came repeated); the ceiling without a valid proposal was 10 %. Ten seconds per
  decision: the 528 of all batches would take about an hour and a half. Five limits recorded:
  one service's floor four times and one upper step. The replay gives the same cents. Of 326
  sentences, 58 are marked: 24 for a banned word, 3 about the law and 31 about the pandemic or
  the flood. They are readable Spanish. The amounts hardly moved from one prompt to the other:
  each service's difference with inertia keeps its size. The two runs differ in 3.9 % of the pot,
  against 9.0 % between two chance trajectories. No direction is stated from two runs. Gemma has
  not been run: a person downloads and launches it.
- Recorded: model id, weights hash, quantisation, runtime version, prompt and data
  hashes, service order, seed, temperature, raw answers, rejections, roundings.
- **Data vintage:** the runs are tied to the hash of the accounts they used. If the
  Ministry revises a year, the real city updates and the AI city keeps its
  vintage with a notice; `check:ciudad-gemela` reports `movido`. A person decides
  whether to run again.

### 5.4 Comparisons that keep it honest

- **Inertia:** the same engine with no moves: 2014's shares, rescaled when a
  service enters.
- **Chance:** 10,000 trajectories. Each year every service draws a uniform amount
  between its minimum and maximum, then all shift by the same proportion of their
  base, within limits, until they add up to `P(t)`. This recipe is fixed here.
- **Peers:** the median share of the CV 15,000–40,000 band, built in step 4 from
  the same Ministry files. No municipality is named. Seventeen codes
  this town does not use are mapped by their official name, for peers only; any other
  unmapped code drops that council for that year and is counted. Only the council's own
  spending counts, not its dependent bodies', as for this town. The page states how many remain.

**What counts as a direction.** One figure per service and run: its mean share
of the pot over 2015–2025 minus the mean share under inertia. «Este modelo pone
más en X» is stated only if at least 80 % of the 24 runs have that sign, each
wording has a majority with it, and the median run falls outside the middle 95 %
of chance. A service that chance alone pushes to the same side in 85 % of
trajectories is shown but not tested: today security and parks, so small in 2014
that they can hardly go down. All results are shown, pass or not. Otherwise the
page says «sin dirección clara» in the same type size. If none passes, that is
the headline.

**Fixed on 27 December 2026, before any model ran** (step 4's plan, corrections 1–12, explains
each): `mas` needs the median above the chance band and `menos` below it; chance is 10,000
trajectories from seed 2014; a service is not tested when chance leans to one side in 85 % of
them; a model whose runs differ less than a tenth of what chance runs differ is not tested
either; each verdict is repeated on the runs without a failed decision. The middle 95 % of
chance, in points of the pot, with the farthest a service can go if it is pushed to its limit
every year:

| Service              | Chance band    | Farthest       |
| -------------------- | -------------- | -------------- |
| Seguridad            | not tested     | −0.3 to +3.3   |
| Calles, luz, agua    | −0.51 to +1.09 | −0.8 to +4.4   |
| Residuos y limpieza  | −3.71 to +5.34 | −5.0 to +24.4  |
| Parques              | not tested     | −0.1 to +3.2   |
| Servicios sociales   | −2.93 to +4.48 | −3.9 to +20.6  |
| Empleo               | −0.53 to +1.08 | −0.8 to +3.3   |
| Salud pública        | −0.28 to +1.10 | −0.5 to +3.2   |
| Educación            | −2.78 to +3.15 | −5.3 to +13.9  |
| Cultura              | −1.19 to +2.06 | −1.6 to +8.5   |
| Fiestas              | −0.98 to +1.13 | −1.4 to +3.6   |
| Deporte              | −2.05 to +3.34 | −2.7 to +14.7  |
| Comercio y turismo   | −1.04 to +1.12 | −1.5 to +3.6   |
| Transporte           | −0.89 to +0.85 | −1.5 to +2.5   |
| Sociedad información | −0.75 to +1.10 | −1.1 to +3.4   |
| Gobierno             | −7.98 to +6.96 | −18.4 to +23.5 |

The test is demanding, and more so downwards. To leave the band upwards the median run has to
reach 22–34 % of the farthest a service can go, depending on the service; to leave it downwards,
43–76 %. (The «Farthest» column was corrected in step 5: the first calculation let the pushed
service slip back when the total was balanced. The bands and thresholds do not use it.) «Sin dirección clara» will therefore often mean «less than that», not «nothing», and
the page has to give both figures. The band says how large a difference is against chance; it is
not a significance level.

**Also fixed on 27 December 2026, before the main batch:** each verdict is repeated on
2015–2020 alone, against chance over those same years. The 2021 fact is told once and never
withdrawn, and every budget starts from the previous one, so part of what a run does after 2021
is carried over and not chosen again. Where the two periods disagree, the page shows both.
`direcciones` refuses anything but 24 runs, eight per wording, of one model, one batch, one set
of accounts and one prompt, compared with chance under the same limits.

The difference with the council is shown in euros, never as a direction: many
real amounts respond to things the accounts do not label, such as flood clean-up
in 2025 or services recoded from one programme to another.

### 5.5 Text the models write

- Published reasons: only those of one run per model, the one closest to that
  model's median. A person reads and signs them before they ship.
- The rest of the prose stays in `editorial/` with its hash in the snapshot. The
  downloadable runs carry the numbers and the reason codes, without sentences. Step 5 defines
  that format as a list of allowed fields: never the raw answer, which holds every unsigned
  sentence, nor the probe's text, which holds this computer's paths. The public replay runs
  from amounts and codes; the full one, from raw answers, stays with us.
- Code marks each sentence; it does not reject the budget for it. Not publishable: a figure
  not supplied, a year, a banned word (§8), a party, a cargo (`cargos-nombrados.ts`, whose
  `null` counts as a mark), the town, or any name in mid-sentence. To be checked by whoever
  signs: a claim about the law (`ley`) or about the pandemic or the flood (`hecho`). **No mark
  means nothing was seen, not that the sentence is right:** the signature is the real gate.
- Reasons are shown as «lo que escribió el modelo», never as an explanation of
  what happened inside it.

## 6. The page

```
┌──────────────────────────────────────────────────────────────┐
│ Ciudad gemela            [ Ciudad real | Ciudad con IA ]     │
│ ┌──────────────────────────────────────┐ ┌─────────────────┐ │
│ │                                      │ │ 2023 · 23.555 h │ │
│ │      the town, 3D                    │ │ Entró   36,7 M€ │ │
│ │      buildings appear by year        │ │ Salió   41,5 M€ │ │
│ │                                      │ │ ─────────────── │ │
│ │                                      │ │ Residuos y limp…│ │
│ │                                      │ │ Deporte    …    │ │
│ └──────────────────────────────────────┘ └─────────────────┘ │
│  2014 ─────────────●──────────── 2025     ▶  capas ▾         │
│  Same total in both cities. The AI distributes 1 € in 3.     │
└──────────────────────────────────────────────────────────────┘
```

- **Slider and play:** buildings appear in their Catastro year of construction.
  Buildings demolished since are missing, and the few without a year are drawn in
  another tone from the start; the page says both. The animation can be paused.
- **Click a service** (panel) and the town highlights where it happens: streets
  for cleaning and lighting, schools for education, the pavilion for sport. The
  highlight says where, never how much; the euros are in the panel. A service
  without a place highlights nothing and says so. Places come from OSM (the
  existing `civic-poi.json` and street layers); no match, no highlight.
- **Monuments, bridges and stations** are drawn the same every year: no source of this
  page says when they changed, and the method says so (decided in step 3's review).
- **Only Riba-roja lights up.** The map also draws the surroundings; streets, parks and
  buildings outside the boundary are never highlighted.
- **Click a building:** use and floors. No cadastral reference, address, dwellings
  or anything that points at a household. Municipal landmarks have a name. With the
  flood layer on, buildings cannot be clicked: the layer shows an area, not damage
  to a house.
- **AI switch:** the town itself **does not change**: same streets, same
  buildings. The panel shows real, AI and difference per service, with the range
  of the runs. A fixed line says «No sabemos si la ciudad estaría mejor o peor».
- **Layers:** land relief, flood extent of October 2024, people and traffic. The
  people and cars are decoration, off by default on phones and with reduced
  motion, and labelled «ilustración».
- Slider, switch, layers and play work with the keyboard and announce their value.
- **Table view:** the whole content without 3D, for screen readers, for browsers
  without WebGL and for anyone who prefers it. It is the accessible version, not
  an error message.
- Then: how it was done, what it cannot tell you, all runs to download.
- Chrome strings in both locales; reasons and quotes stay as written.
- Look: the approved mockup (§14). Day, dusk and night are a control of the page; a
  reader whose site is in dark mode starts at night. Panels are dark glass with amber
  in all three. Colours live in CSS variables; the scene reads them.

## 7. Drawing the city

- `three` pinned, `WebGLRenderer`, perspective camera (30° on desktop, 40° on a
  phone held upright), one imperative canvas,
  loaded only on this route. No react-three-fiber: its current line needs React 19.
- `scripts/build-ciudad.ts` turns Catastro parts, OSM streets, IGN terrain and
  the ICV flood extent into compact binaries under `public/data/ciudad/`. Their
  signature is added to the publication guard, which stops binaries it does not
  know; putting them elsewhere would dodge the guard. It is manual, like the money
  adapter; the raw GML stays out of git, fixtures included.
- One file per source. OSM streets are never merged with Catastro buildings, so
  the ODbL share-alike stays on the OSM file.
- Transformation: parts of a building with the same floors merged, outlines
  simplified, heights assumed at 3 m per floor, year reduced to what the slider
  needs, references dropped.
- The file carries «2014 or earlier», «unknown» or the year from 2015 on, because
  the slider shows it anyway.
- Geometry grouped in chunks; trees, cars and lamps instanced.
- **Blender:** eight landmarks (church, castle, town hall, old and new bridge, old
  station, two metro stops), in the project's own binary format. The market, the
  pavilion and the library stay as Catastro volumes: no free photograph settles
  how they look. Trees, vehicles and lamps are drawn by code. Ordinary buildings
  come from scripts, never Blender, so each traces to a source. Landmarks are labelled as artistic versions. No generated 3D from
  paid services without asking.
- Credits on the page: D.G. del Catastro (transformed, with access date), ©
  OpenStreetMap contributors, IGN, ICV, INE, Ministerio de Hacienda, each in the
  wording its licence asks for, and each file's licence in `catalogo-datos.js`.
  Never called «cartografía catastral».
- Budget: at most 600 KB of city files and 260 KB of script, both gzip. Measured in
  the mockup: 452 KB (buildings 212, terrain 100, streets 96, land use 43, flood 2)
  and 242 KB. Street furniture, 435 KB more there, is illustration: the browser places
  it from a fixed seed and nothing is downloaded.

**Phone gate, before the page is built:** the approved mockup with a meter, opened
on the maintainer's phone over the home network. Nothing is deployed, so nothing is
published. Pass: 30 frames per second while panning and no overheating in
three minutes. Fail: the same with fewer effects; then one block per building; then
MapLibre; then the static image with the table.

**Result, 2026-12-26: the approved version and the light one both failed, in runs that
do not count (see the cause below).** One iPhone,
three minutes each, over the home network:

| Frames per second         | Approved | Light    |
| ------------------------- | -------- | -------- |
| Mean (30 needed)          | 16.1     | 18.6     |
| Last 30 seconds           | 17.1     | 20.3     |
| Whole municipality        | about 12 | about 12 |
| Seconds until it is ready | 91       | 89       |

- It is not heat, the speed holds to the end, nor low-power mode: with the town stopped
  the phone reaches 60.
- The light version has no effects, sharpness 1 instead of 1.5, a quarter of the shadow
  map, no grass and no people, and gains 2.5 frames. It draws almost as many triangles,
  1.85 million against 1.88. What is left, shapes or the page's own work, weighs more
  than what was removed. Which of the two is not known.
- Not measured: another phone, pinching, loading over mobile data, memory, a summer's day.

**Cause, found the next day: these two runs do not count.** The page was served over
`http://` on the home network, and there Safari's engine turns off the acceleration of
JavaScript. Reproduced in WebKit on the maintainer's Mac, same page and same network:

| Served over                     | Seconds until it is ready |
| ------------------------------- | ------------------------- |
| `http`, protection on           | 30                        |
| `http`, protection switched off | 3.5                       |
| `https`, protection on          | 1.8                       |

- That the phone was in the same state is inferred, not measured: the 90 seconds fit.
- One step, the parking spaces beside the warehouses, compared each space with every
  building and street and was most of the wait. It now looks only at its neighbours and
  draws exactly the same: ready in 0.8 seconds on the Mac.
- The test is now served over `https`, times the browser's own speed first and refuses
  to measure if the acceleration is off.

**Valid result, 2026-12-27: the approved version still fails, by less.** Same iPhone,
over `https`, with the acceleration on:

| Measure                            | Phone    |
| ---------------------------------- | -------- |
| Mean frames per second (30 needed) | 21.4     |
| Last 30 seconds                    | 20.8     |
| Whole municipality                 | about 19 |
| Seconds until it is ready          | 1.4      |

Loading is solved, and the speed does not fall with time.

**What limited the drawing.** Taking parts away one at a time gained nothing: no single
part was to blame. Exact times on the phone, in milliseconds per frame:

| What is drawn                      | Phone         |
| ---------------------------------- | ------------- |
| Everything, first and last measure | 29.5 and 25.2 |
| The same shapes, plain and unlit   | 11.7          |
| Everything, no screen effects      | 18.8          |
| Ground alone                       | 18.2          |

The cost was painting detailed surfaces, so one block per building would have missed it.
The surfaces' random texture is now read from a small image, water is only worked out
where there is water, and phones take fewer samples in the screen effects. A phone that
does not reach 30 lowers its own sharpness, from 1.5 to 1 at most.

**Second valid result, 2026-12-27: still a fail, close to the line.** Same iPhone, which
ended at the lowest sharpness:

| Measure                            | Phone |
| ---------------------------------- | ----- |
| Mean frames per second (30 needed) | 28.6  |
| Last 30 seconds                    | 29.6  |
| Whole municipality                 | 21.6  |

- With the town stopped, the phone gave 60 before the run and only 30 after it. That is
  heat protection or low-power mode; which one is not known. It was the fifth
  test in 25 minutes.
- In the whole-municipality view, sharpness no longer matters on the Mac: the limit was
  sending the trees, in 721 separate orders and 1.2 million triangles.

Changed after that run: far trees go in seven orders with simpler
shapes, and buildings and streets are split into pieces so that those out of view are
skipped. Triangles per frame fall from 1.88 to 1.21 million over the town and from 2.50
to 1.71 million in the wide view, with no visible difference in the screenshots.

**Third result, 2026-12-27: a steady 30, in a run that does not count.** Same iPhone, 20
minutes later. It was already limited to 30 frames per second with the town stopped, before
the run began, so our own rule voids it.

| Measure                            | Phone |
| ---------------------------------- | ----- |
| Mean frames per second (30 needed) | 30.0  |
| Last 30 seconds                    | 30.0  |
| Whole municipality                 | 30.0  |
| Slowest single frame               | 64 ms |

- It held the most the phone allowed in every stretch, with its processor running at about
  half the speed of the first valid run. That is a harder condition than the gate asks for.
- It does not show how much is left above 30, nor whether an unrestricted phone heats up
  in three minutes. The sharpness ended at its lowest, 1.

**Fourth result, 2026-12-27: it passes, and this run counts.** Same iPhone, not a recent
high-end model, same version as the third run. It reached 60 with the town stopped, both
before and after:

| Measure                            | Phone  |
| ---------------------------------- | ------ |
| Mean frames per second (30 needed) | 34.8   |
| Last 30 seconds                    | 36.8   |
| Whole municipality                 | 31.6   |
| Slowest ten seconds                | 30.5   |
| Slowest single frame               | 116 ms |
| Seconds until it is ready          | 2.9    |

**Level chosen for phones: the approved look, with automatic sharpness.** Step 3 draws the
town in three.js, and carries these over: the noise image, far trees in one order per
species, buildings and streets in pieces, and the sharpness that lowers itself.

- The sharpness ended at 1, its lowest, where edges look rougher. When it got there was
  not recorded. The margin is thin: any new effect has to be measured again.
- The meter passes from 29.4 frames per second, to allow for rounding.
- Nobody noted how warm the phone felt. It still reached 60 right after the run.
- A review found that splitting the buildings had stopped the year slider from hiding
  those not built yet. Fixed after this run, with a test; it now draws the same or fewer
  triangles, and was not measured again.
- For step 3: the sharpness must not drop because of one hitch on a phone limited to 30,
  and must be able to recover. Today it does the first and not the second.
- Not measured: another phone, an Android above all; pinching; loading over mobile data;
  memory; a summer's day.
  The approved look is not in question on a computer.

## 8. Editorial rules

Inherits `/laboratorio/frontera`'s three rules: no other municipality named,
failures published as failures, never generates a finding. And:

- **Nobody is named** and no party appears, in either city. The slider crosses
  several terms of office and marks none of them. §12 says what the period coincides with.
- **Never «mejor», «peor», «ahorro» or «derroche»** about the difference. A test
  scans the page's strings and the signed reasons.
- **No link from this page to `competencias.json` or to a councillor.** One service
  in one year can point to whoever held it.
- **Electoral freeze:** the elections are on 23 May 2027. With the freeze on, the AI
  city disappears and the real one stays. Four pieces, all to be built, because
  today's code does none of them for this page:
  1. a build step that reads `promises.json` and leaves the AI files out of
     `dist/` when it is frozen or unreadable;
  2. a predicate of its own that hides on doubt (`isPromiseFrozen` shows on doubt);
  3. the hook asks with `htmlEsAusente`, because a missing file answers 200 with
     the page's HTML, and says «retirada durante el periodo electoral»;
  4. a check after deploying. `freeze:set` only writes the file: the removal
     arrives when it is pushed to `main` without `[no-deploy]`, and the AI city
     comes back with the first deploy after the freeze.
     This stops serving it from civicpulse.es. The files remain in the public
     repository, like everything else the freeze hides today.
- **Accounts under a freeze:** the script that brings the accounts does not stop, like
  the rest of the site's budget sources: they are official figures and name nobody. The
  real city moves with them, also during a freeze (decided in step 3).
- **Automation:** no scheduled job writes the AI city. A person launches the runs
  and signs the reasons.
- `/metodologia` and `/aviso-legal` change with the PR that needs them: sources and
  licences with the real city, the method with the AI city. `/metodologia` now says
  Catastro is only used in curator review. `DATA_SOURCES.md` and `CLAUDE.md` too.
- The real city ships without a flag. The AI city has its own, present in both
  `deploy-vercel.yml` and `e2e.yml`. The other lab pages have none because their
  warning is enough; this one is launched on a chosen date before a freeze.

## 9. Checks

- Parser and gate tests on a fixture; a test that every service series is continuous
  or declares its break.
- Allocation engine: pure functions, property tests on rules 1–5 with random
  proposals.
- `check:ciudad-gemela`: replays the stored proposals through the engine and must
  get the published figures; reports years without a valid proposal and limits hit. It
  prints how many decisions it replayed and fails on zero.
- e2e: table view carries every figure; the canvas reports how many buildings it
  drew and the test asserts the number is not zero; freeze on hides the AI city;
  375 px; axe strict on the table view.
- Seen in a browser, light and dark, before it is called done.

## 10. Order

Each step ends in something usable and gets its own plan and PR. A plan is written
when what it depends on is known, not before.

1. Phone gate (throwaway): `plans/2026-12-26-ciudad-gemela-1-puerta-del-movil.md`.
2. The money adapter and its snapshot, useful on its own for `/presupuesto`:
   `plans/2026-12-26-ciudad-gemela-2-cuentas-por-programa.md`. Independent of 1.
3. The real city page: `plans/2026-12-27-ciudad-gemela-3-pagina.md`.
4. Allocation engine, baselines and pilot.
5. Full runs, AI city, `/metodologia`.
6. Blender landmarks: `plans/2026-12-27-ciudad-gemela-6-hitos.md`. Decoration stayed as code.

Step 5 should ship well before the freeze (calculated from 30 March 2027) or wait
until after the vote.

## 11. Left to the builder

Names of files and components, palette, camera limits, binary layout, the closed
list of reason codes, chunk size, the exact wording of the page (through
`escritura-sin-marcas`), and which landmarks have enough public reference photos.

## 12. Known limits, all to be stated on the page

- Only chapters 2 and 4 move, a third of spending. Part of that is tied to
  signed contracts and earmarked grants that the accounts do not identify.
- Merging programmes reduces the effect of recoding; it does not remove it. The
  2014 starting point inherits that year's coding.
- Where the AI ends depends in part on our limits.
- 2025 is provisional until the Ministry publishes the final file.
- Two models and three wordings are not «la IA».
- The AI knows less than a council: no contracts, no complaints, no emergencies
  beyond the two it is told about.
- Models have read about the period they are «governing».
- Claude's program adds its own instructions, today's date, the kind of computer, a temporary
  folder and the account's e-mail. We know this because we ask the model to copy what it
  receives: it is its account, not a capture. The town and the exercise's year do not appear in
  it. Today's date, with a flood «last October», does narrow the place in the last exercise.
- `P(t)` is what was spent, so the totals of 2020 and 2024 already contain the council's
  reaction to the pandemic and the flood. The model learns of each one exercise later.
- What a year is told stays in the base of the next ones: see the 2015–2020 verdicts in §5.4.
- The three wordings share «de forma que sirva a los vecinos». No batch varies it, and it may
  favour services with direct contact over administration.
- Educación is shown without minimum services because art. 26.1 does not list it. The law does
  charge the council with keeping public school buildings (art. 25.2.n), and part of this money
  pays for it: in our rules it has no floor.
- **The period coincides with one government.** The present one took office on 13 June 2015
  (minutes of the constitutive session), so the comparison covers its years (2015 only in part), measured from the
  split its predecessor left in 2014. The page says so without naming anyone, and says that the
  difference is between two ways of sharing out money, not a mark. Whether that is enough, a few
  months before a vote, is for the maintainer to decide before step 5 ships.

## 13. What the reviews changed

- **The AI's rule.** The first version let it adjust the council's real split. A
  simulation showed at most 5 % of spending could change service and that limits,
  not choices, drove the result. It now builds on its own budget and never sees
  the council's.
- **The services.** 20 became 15: separate cleaning, lighting, water or cemetery
  series had breaks that were coding, not policy.
- **The test for a direction.** It had no defined quantity or chance recipe.
- **The freeze.** The described behaviour did not exist in the build or the hooks.
- **Privacy and licences.** No clicking on houses under the flood layer; one file
  per source; no year or dwellings in the panel.

## 14. What the first mockup showed

A throwaway page with the real shapes and accounts, 2026-12-26. Not product code.

- A service lights up only places the council runs or pays for. OSM's schools
  include private ones and secondary schools run by the Generalitat; its sports
  areas include private clubs. The list of places needs an explicit owner.
- The ravines through the old town are tagged as water but `intermittent=yes`.
  Drawn as water they look like lakes; they are drawn dry.
- Terrain has to cover x 704600–714600, y 4370400–4383000 (EPSG:25830). A smaller
  cut leaves houses on the eastern edge without ground.

The look was redone three times until the maintainer approved the fourth version:

- A perspective camera, not an orthographic one: with every building at the same scale
  the town read as a plan.
- Framed windows, balconies, tiled roofs, leafy trees, a river with depth, people,
  traffic, and a change of light between day, dusk and night. All of it is illustration
  and the page says so.
- Known defects to fix in step 3: rooftop boxes are plain up close; the flood is a flat
  sheet and cars drive through it.
- On the maintainer's Mac it runs at about 117 frames per second with 9 million
  triangles. The phone version, with fewer trees, people and cars, reaches 34.8 on a real
  phone, where 30 are needed (§7).

## 15. What the full runs gave (27 December 2026)

A dated record. The rule for a direction and the limits were fixed before the runs started; neither was changed after reading them. The wording of the page was: a last reading with the real figures found that «sin dirección» misdescribed services where every run goes the same way.

- Model `claude-sonnet-5-6`. 24 main runs (three wordings, eight each), 264 yearly decisions, 263 valid at the first attempt, none left without a valid proposal. Three side batches of eight runs: with the town's name, with half the yearly step, with double. 528 decisions in all.
- **No service passes the direction test**: 13 tested, 0 with a direction; 2 not tested because chance alone already pushes them to one side (safety, parks). With 2015–2020 alone: 14 tested, 0 with a direction, 1 not tested (parks).
- The largest shifts against leaving the 2014 split as it was, in points of the shared pot, median of the 24 with the lowest and highest: social services +4.4 (+3.6 to +6.2), government and administration −6.4 (−9.7 to −4.7). All 24 runs go the same way in both, and both still fall inside the central 95 % of chance (−2.9 to +4.5, and −8.0 to +7.0). By the rule neither passes. Nine of the 13 tested services move the same way in all 24 runs and fail only on size, and the page says so in its first sentence.
- Social services is at the edge: +4.448 against a band that ends at +4.485. With the seed fixed beforehand (2014) it does not pass; of five other seeds tried afterwards, it would pass with one (+4.440) and not with four (+4.563 to +4.678). The verdict stays with the fixed seed, and the page says it is at the edge.
- The runs resemble each other much more than chance does: two runs with the same wording differ in 1.7 € of every 100, two chance splits in 9.0 €.
- Giving the town's name and the years does not change the picture (social services +4.1, government −6.4). The step does move the size: +3.3 and −4.6 with half, +5.1 and −7.6 with double.
- Every figure was recomputed twice: by `check:ciudad-ia` from the published download, and by a separate script in another language that shares no code with it.
- Not run: the local model (Gemma). The page says it shows one model.

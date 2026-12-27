---
paths:
  - 'src/pages/reportajes/**'
  - 'src/components/reportajes/**'
  - 'src/reportajes.js'
  - 'public/data/reportajes/**'
  - 'public/infografias/**'
---

# Reportajes

Each pieza is an **explicit route**, not a `:slug` param, with its figures
frozen in `public/data/reportajes/<slug>.json`. `src/reportajes.js` lists the
slugs; the index, the landing teaser and «Más reportajes» show a pieza only when
`meta.estado === 'publicado'`, but its own URL renders before then under a
«Borrador editorial» banner — unlisted, not private.

- What every pieza shares lives once: the layout route
  `pages/reportajes/Armazon.jsx` (reading bar, «Más reportajes» — outside the
  pieza's container, because the corrections log must stay its last block) and
  `components/reportajes/Pieza.jsx` (`SecHead`, the section index read from the
  DOM, the reveal-on-view hook).
- Figure motion animates marks, never text, and the resting state is the
  complete figure.
- Body text sits on a ~70-character reading measure (`.cp-pieza`); boxed
  elements and headline-size type keep the full column, and everything shares
  one left edge — never centre the measure. `.cp-pie`, `.cp-texto` and
  `.cp-ancho` mark the exceptions; `src/index.css` explains each beside
  `.cp-pieza`.
- A header card whose value the figure prints verbatim hides where the figure
  shows (`cifrasDelEmblema`, guarded by a test that reads the drawn SVG).
- In a figure, red (`fallo`) marks only what the piece documents as a failure;
  what it merely looks at is petrol (`foco`).

---
paths:
  - 'src/scraper/**'
  - 'scripts/**'
  - 'tests/fixtures/**'
---

# TDD cadence for adapters

Three commits per adapter:

1. `test: add reproducer for <adapter> (RED)` — commit a real payload to
   `tests/fixtures/<source>_<date>.<ext>` and pin the parser contract. It should
   fail; the module does not exist yet.
2. `fix: implement <adapter> (GREEN)` — the minimal pure parser.
3. `feat(<domain>): wire real <domain>` — CLI, hook, UI, and the generated
   `public/data/*.json` committed alongside the code.

Fixtures are the RED contract; commit them — without anyone's name in their
metadata: a real download carries its author in `LastAuthor`, `meta.xml` or
a BIFF `WRITEACCESS` record that SheetJS `Props` never shows.
`check:metadatos` catches it at commit time, and `npm run fixture:sin-autoria`
blanks it in place, because re-saving the file would stop it being the real
download. Shared primitives live in
`src/scraper/normalize.ts` and `src/scraper/hash.ts` — `fnv32` / `sha256Short`
are the stable IDs rows key on, so never fork a local copy. Nor "correct" them:
`fnv32` multiplies without `Math.imul`, so it is not textbook FNV-1a, and making
it so would re-key every row ID.

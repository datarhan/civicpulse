---
paths:
  - 'tests/e2e/**'
  - 'playwright.config.ts'
  - 'src/flags.js'
  - '.github/workflows/**'
---

# e2e suite and launch flags

The e2e suite covers per-route specs, `chrome.spec.ts` (Cmd+K, dark mode, i18n,
sidebar), a 375px mobile shell, and an axe-core WCAG 2.1 AA strict pass. The
launch flags in `src/flags.js` (`VITE_ENABLE_PERIODISTAS`,
`VITE_ENABLE_EFICIENCIA`, `VITE_ENABLE_CIUDAD_IA`) are always on in `npm run dev` but read at BUILD time
by a production build, which is what e2e serves. CI builds with all three `true`;
locally they are absent, so the specs that follow a Biografía link (in
`cargos.spec.ts` and `chrome.spec.ts`) fail — that is the flag, not a defect —
and the `/eficiencia` and `/gestion` specs skip. `vite preview` is reused
between runs, so rebuild before expecting a gated spec to run.

**A launch flag belongs in both `deploy-vercel.yml` and `e2e.yml` or neither.**
In the first alone, a route ships to the public while its whole spec skips
itself in CI — green by not running. A flag that a spec reads with `process.env` also
goes in the step that runs Playwright (`ciudad.spec.ts`: locally, build and run it with
`VITE_ENABLE_CIUDAD_IA=true`), and every flag goes in the builds of `.husky/pre-push` and
`scripts/review-sweep.sh`. `tests/deploy-triggers.test.js` reds on all of it.

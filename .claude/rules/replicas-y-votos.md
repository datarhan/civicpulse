---
paths:
  - '.github/workflows/ingest-*.yml'
  - '.github/ISSUE_TEMPLATE/**'
  - 'scripts/*repl*'
  - 'scripts/apply-*-response.ts'
  - 'scripts/apply-officials-correction.ts'
  - 'scripts/opinion.ts'
  - 'scripts/*vot*'
  - 'scripts/lib/*replica*'
  - 'scripts/lib/voto-formulario.ts'
  - 'src/scraper/pleno-votes.ts'
  - 'tests/ingesta-*'
  - 'tests/*vot*'
  - 'public/data/pleno-votes.json'
---

# Replies and pleno votes

The rules that always apply are in `CLAUDE.md`, «What may publish». This is how
the reply gate and the vote commands work.

- **Right of reply is end-to-end, and a maintainer publishes it, in two acts.**
  Replies arrive by GitHub Issue form or by email
  (`/aviso-legal#rectificacion`); filing only routes one. When someone with
  write permission adds `publicar` — a label no template applies — the
  `ingest-*` workflow publishes nothing: it reads the issue as it is then,
  tries the validator-fronted CLI on its own checkout, and posts the extract,
  every field it would write, with a SHA-256 over the form, the issue number
  and those fields, and a code derived from that hash and a random number drawn for that extract
  (`scripts/lib/ingesta-replica.ts`). It publishes when someone with write
  permission comments `/publicar <code>` and nothing else:
  `scripts/ingesta-replica.ts` re-reads the issue and goes on only if the label
  is still there, the code is that of the last extract the workflow itself
  posted, and that extract's hash is the hash of the text as it is now.
  Permission is checked through the API both times, on whoever labelled or
  commented. The commit carries `Extracto-SHA256:`, which is how a repeat is
  told «Ya está publicada». What is approved is the extract, not the issue: the
  plain-text refusals are a first filter, not a proof, and every extract carries a new code, so after a new label read the extract again. A reply whose form has no date field is dated the day it is confirmed; a `resultado-response` that leaves its date blank takes the day the issue was opened, and the extract shows it. The extract is trusted because the workflow
  wrote it, so no other workflow may comment on an issue with text taken from
  it. `issue_comment` runs only from the default branch, so a pull request
  cannot exercise a change to this gate: it takes effect once it is on `main`.
  `ingest-pleno-votes.yml` publishes a vote
  record, not a reply, through the same gate and reader. Promise, competencia,
  opinion and roster-correction replies have no workflow: a maintainer runs
  `npm run reply`, `competencia-reply`, `opinion replica` or
  `roster-correction --reply`. `tests/ingesta-aprobacion.test.js` pins the gate
  for every `ingest-*.yml` and `tests/ingesta-flujos.test.js` runs their steps.
  Keep new claim types wired the same way.
- **The pleno-vote form only adds.** `scripts/lib/voto-formulario.ts` refuses a
  `plenoId + itemNumber` already published or ever withdrawn whole (corrections
  go through `corregir-voto` / `corregir-resultado` / `retract-vote`), cites
  one document for both halves as `sin-verificar`, takes the submitter's stated
  day as `retrievedAt`, and publishes no deadline. It checks the source against
  our own acta and video lists and the groups against the corporation's seats
  — not the vote against the source: outcome, tally and title are whatever the
  form says, so approving means opening the document. By hand,
  `npm run pleno-vote` refuses to change what a published vote says (outcome,
  title, deadline, source). It changes the area, the verification marks, the day a source was consulted, its locator, the expediente or the note only with `--reason` and `--editor` (a person), and
  records the change in `updates[]`, which no page renders but the file
  serves. `verificado` needs a named person and a document of that session, of another kind than the one already cited: for the outcome, its indexed acta or its portal page; for the tally, its indexed acta or its video. So an outcome cited to the portal is verified only by the acta. The command checks the session and the person; the validator checks only the kinds.
- **A published vote is corrected in place and signed.** `npm run corregir-voto`
  for the tally, `npm run corregir-resultado` for the outcome or the title: tier
  C, signed by a person. `corregir-resultado` takes only the session's acta as
  `pleno-actas.json` lists it, or its portal page. `corregir-voto` refuses the
  portal, which publishes no tally, and checks that a regmeet PDF is that
  session's acta; it still accepts a video, a transcript or another site's PDF
  unchecked, so cite the acta. Each appends to `corrections[]`
  (`scope: 'resultado'`; no `scope` means a tally correction). The card shows
  the previous outcome or title; for a tally it shows only the mark, date and
  reason, and the old tally stays in the ledger. `validateSnapshot` holds a row
  to its last correction of each kind and its last update, and lets a vote
  corrected before it was withdrawn whole come back only with the same session,
  item, date, outcome, title, tally, deadline and sources — except a deadline
  or tally whose own withdrawal is lifted afterwards. The vote commands refuse
  to leave their own vote «aprobado» when the seats against exceed those for
  plus every seat the tally does not list, by the corporation on the session's date (nothing is judged if a listed group states no seats or the corporation on that date is unknown); they never refuse a withdrawal and only warn about other rows, and
  `check:votos-acta` reports any such row. A whole withdrawal is possible over
  a partial one, lifting any withdrawal takes a person, and a lifted one can be
  followed by a new one. No command adds a new deadline to a published vote,
  and none of the vote commands reads `frozenUntil`.

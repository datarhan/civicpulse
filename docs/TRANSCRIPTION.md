# Pleno transcription & speaker identification

Turns council-session video into the transcripts the claim extractor reads.
Affects `bash scripts/transcribe-pleno.sh` and `npm run transcribe:batch` only —
the script header carries the full help.

Everything past step 1 is **opt-in and off by default**. Plain Whisper output
keeps the dependency surface minimal; each stage below buys attribution quality
at a cost in setup, runtime or money.

**Which sessions can be transcribed** is decided by `pleno-videos.json` alone —
the council's YouTube channel, matched by the date in the title. Since
2026-10-27 a second source, the video each session page on regmeet embeds
(`pleno-videos-regmeet.json`), fills `/plenos/:id` for sessions the channel no
longer lists, but it does **not** join the backlog: a session only regmeet
knows is shown, not transcribed, until the operator decides otherwise, because
each new transcript feeds the claim extractor and, from there, published
statements. What regmeet does change here is a refusal: when the session page
and the channel name different videos, `resolve-pleno-video.ts` will not pick
one (`docs/DATA_SOURCES.md`, «Pleno videos»).

## 1 · Whisper engine (`WHISPER_ENGINE`)

| Value    | Cost / speed                                  | Notes                                                                                                                                                                                                                                                                              |
| -------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai` | per-minute, cents per pleno, 30–60 s          | **The `hallazgos-pipeline` cron default since 2026-07-07.** Plenos go to `gpt-4o-transcribe-diarize` (`OPENAI_TRANSCRIBE_MODEL`), the curator's `transcribe-file.ts` to `gpt-transcribe` (`OPENAI_TRANSCRIBE_FILE_MODEL`) — see below. Zero local GPU/CPU. Needs `OPENAI_API_KEY`. |
| `mlx`    | ~5–10× realtime, $0, local                    | **Refused for plenos: it translates Valencian into Castilian (below).** lightning-whisper-mlx on the Apple Neural Engine. Was the nightly default until 2026-07-07. Pins the local GPU and trips the Metal watchdog on 5 h+ sessions.                                              |
| `local`  | ~0.3× realtime, $0                            | **Refused for plenos, for the same reason.** faster-whisper CPU int8.                                                                                                                                                                                                              |
| `gemini` | **$0** free tier (25 req/day), ~1-2 min/chunk | Gemini 3.5 Transcribe via the Interactions API, verbatim mode + word timestamps. Needs `GEMINI_API_KEY`. **Opt-in only, never a fallback — and MEASURED WORSE than `openai` on the markers that carry attribution; read the A/B result below before using it.**                    |

### The local engines translate, so plenos refuse them (2026-12-25)

`mlx` and `local` run Whisper large-v3 with `language='es'`. On this bilingual
chamber that does not transcribe the Valencian, it translates it, and the
transcript is where published verbatim quotes come from. Same recording
(`1xmr0do`), both engines:

- `gpt-4o-transcribe-diarize`: «la radiografia de la gestió deixa molt que desitjar»
- `mlx`: «la radiografía de la gestión dice mucho que desechar»

Another setting does not fix it. On two 6-minute windows of `1sk3q3c`, `ca`
translated part of the Castilian instead, and detecting the language every 30 s added
«Gràcies» the published transcript does not have and dropped sentences. `local`
was not measured; it is the same weights with the same forced language. No human
transcript exists to score any engine against, so this compares two machines.

`transcribe-pleno.sh` therefore accepts only `openai` and `gemini`, and stops
before downloading anything otherwise — including when `WHISPER_ENGINE` is unset
or misspelt, which used to mean `local`. `TRANSCRIBE_ALLOW_TRANSLATING=1` runs a
local engine anyway, for experiments; it writes to the published path, so do not
commit the result. When OpenAI has no credit, transcription waits:
`monitor:health` says so.

The curator's `transcribe-file.ts` is a separate script and still accepts both.

Each `yt-dlp` call in `transcribe-pleno.sh` (is the video live, and the audio)
gets three attempts 30 s apart and logs why each one failed
(`scripts/lib/ytdlp-reintentos.sh`). If it cannot tell whether the video is live
it downloads nothing. A 403 that survives all three also logs the age of the
`yt-dlp` binary, and `monitor:health` warns when that passes 28 days: the fix is
`brew upgrade yt-dlp`.

`WHISPER_MODEL` chooses the weights (`large-v3` default; `medium`/`small` trade
WER for speed).

For `transcribe-file.ts` or an experiment, `mlx` needs a one-time bootstrap. Both `transcribe-pleno.sh` and the curator's
`transcribe-file.ts` look for the venv at exactly this path:

```bash
python3.10 -m venv ~/.local/civicpulse-mlx/venv
~/.local/civicpulse-mlx/venv/bin/pip install lightning-whisper-mlx
```

The first run downloads the weights into `mlx_models/` under the directory it
runs from — the repo root, where that folder is gitignored.

### The Gemini quota, measured rather than read

**25 requests/day**, established on 2026-09-03 by exhausting it and reading the
quota name back out of the 429 (`GenerateRequestsPerDayPerProjectPerModel-FreeTier`,
`quotaValue: 25`, `model: gemini-3.5-transcribe`). It refills slowly rather than
resetting on a clock — a single request slipped through 13 minutes after the wall,
and a 20-min chunk sent right after did not — so treat it as ~1 request/hour of
headroom once spent, not as "back at midnight".

**The per-minute ceiling for this model is NOT measured.** 15/minute is what
`gemini-3.5-flash-lite` reported (`GenerateRequestsPerMinutePerProjectPerModel-FreeTier`,
`quotaValue: 15`) and these quotas are per-model, so carrying that number across
would be a guess wearing a measurement's clothes. The engine's retry backoff
(60/120/180 s) is sized for an unknown RPM, not for a known one.

Two things follow from the daily budget, and neither is guessable from the
pricing page:

- **It is a different pot from the speaker-map sweep.** The daily budget is
  per-MODEL, and `extract:speaker-map` runs on `gemini-3.5-flash` (20/day,
  measured 2026-08-10). Transcribing does not eat that multi-week backlog burn,
  and the burn does not eat transcription.
- **A pleno must fit in one day.** 25 requests at 20-min chunks is ~8 h of
  audio, about four sessions. `transcribe-pleno.sh` refuses up front rather
  than 429-ing half way and publishing a partial session — a truncated
  transcript is the `rx4hb4` defect, where 44 claims were extracted from 7% of
  a session.

The consumer **Google AI Pro subscription grants none of this.** It is a chat
subscription with no API quota attached; every call above goes through
`GEMINI_API_KEY`. Do not reason about cost from the subscription.

### Speakers stay `UNKNOWN` on the Gemini path, deliberately

`gemini-3.5-transcribe` will diarize, but **at most three speakers**, and this
chamber seats 21 councillors. Asking for it does not fail — it returns three
confident clusters with 21 people folded into them, and those labels feed
`voice-id.ts` and the attribution join the extractor makes. That is a wrong
attribution wearing a confident label: the `Otro` sentinel again, in a new
place. So the engine emits `(UNKNOWN)` and attribution comes from the
speaker-map step, which reads the turn grants the chair says out loud.
`GEMINI_DIARIZE=1` exists for experiments and should not be used on a real
session.

`scripts/transcribe-file.ts` (the curator dashboard's non-pleno ingest) does NOT
have the Gemini engine — it still validates `mlx|local|openai` and exits 2 on anything
else. That is a loud failure rather than a silent fall-through, so an exported
`WHISPER_ENGINE=gemini` cannot quietly change what the dashboard does; it just
stops. Wire it there too if the A/B says this engine wins.

### A/B before switching anything

```bash
set -a; source .env; set +a
npm run eval:transcribe -- <plenoId> --start 1800 --secs 1200
```

Transcribes one 20-minute window with the candidate engine and diffs it against
the **published** transcript of the same seconds. It reports word counts,
word-set overlap and a marker table (party names, the contractor, the chair's
turn grants) — not a WER, because no human-verified reference transcript exists
here and a number implying one would be a lie. The markers are the decision: the
published 27-jul-2026 transcript contains `EU-Podem` and `Hidraqua` zero times
in 1,962 lines, and a name the engine cannot hear is a quote that can never be
cited.

### What the A/B actually said: do not adopt this engine (2026-09-03)

Ran on `15uvjew`, window [3600, 4800)s. **`gemini-3.5-transcribe` lost ground on
every marker that carries attribution and gained none:**

| marker         | published (`gpt-4o-transcribe-diarize`) | `gemini-3.5-transcribe` |
| -------------- | --------------------------------------- | ----------------------- |
| Esquerra Unida | 3                                       | **0**                   |
| VOX            | 2                                       | **0**                   |
| Podem          | 5                                       | 1                       |
| Compromís      | 2                                       | 1                       |
| té la paraula  | 1                                       | **0**                   |

Word count 95% of published and word-set overlap 81%, so it is transcribing the
same speech, not a different window. It simply dissolves the Valencian proper
nouns. The passage that settles it, same seconds, both engines:

- published: «aprofitant el vot a favor que tenim per part d'**Esquerra Unida** podem»
- gemini: «aprofitant ehm el vot a favor que tenim eh per part **dels que reunida** Podem»

That is the identical failure mode this repo already documented for the OLD
engine («Compromís, Rafa» → «Más palabras, compromiso, razón») — only now it is
Gemini doing it. Verbatim mode is working (the «ehm»/«eh» are faithfully kept);
what fails is the domain vocabulary.

**The counterintuitive part, and the reason this note exists:** the 2026-08-10
measurement that made a Gemini path look attractive was `gemini-3.5-flash`, the
GENERAL multimodal model, which got those same turn-grants right. The
SPECIALISED speech-to-text model is worse here — presumably it brings less world
knowledge to a proper noun it has never heard. Do not carry a result from one
Gemini model to another; they are not interchangeable, and this engine takes
`GEMINI_TRANSCRIBE_MODEL` precisely so the next candidate can be tried without
new code.

Caveat kept honest: **n = 1 window.** The free-tier quota ran out before a second
one could run. That is enough to stop an adoption, not enough to close the
question — and the cheap next step is `--start 5400`, since the audio is already
cached.

### Two Gemini models at once: on trial, publishes nothing (2026-12-25)

```bash
npm run transcribe:doble -- <id> --audio <file>   # → .cache/transcripcion-doble/<id>/
```

Neither model is usable alone. `gemini-3.8-flash` writes each sentence in the
language it was said in and hears the turn grants, but its timestamps drift (in
one of two identical runs, by 120 s). `gemini-transcribe-1` times every word and
separates voices, but moves Castilian speech into Valencian. So the **text always
comes from the first and the time and voice from the second**
(`src/scraper/transcripcion-doble.ts`).

Where they disagree the line is marked, never corrected, and listed in
`disputas.json` as `cifra`, `nombre`, `lengua`, `solo-uno` or `texto`. A flag does
not say who is right: it says one machine alone holds that sentence, so it cannot
be quoted until someone listens. Both models are Google's, so agreement is not
independent verification.

**What one full session said** (`1sk3q3c`, 270 min, 27 chunks, free tier): every
chunk came back, the sanity gate passed, and it was not poorer than the published
OpenAI text. That text has 45 lines with English words in them; this one has 1. It
writes the town's name correctly 40 times against 2. 350 of 2,356 lines carry a
flag, 33 of them on a number. The flags earn their place: at 1:28:13 Flash wrote
«12.000» where the other two transcripts have «200.000», and at 1:48:49 «17 dies»
where they have 7. These are differences between machines, not
error rates.

**Agreement proves nothing; the minutes do a little (2026-12-27).** Each disputed
number and name is checked against the session's acta (`.cache/pleno-actas/`, left
by `scrape:pleno-actas`) and the roster (`src/scraper/cotejo-oficial.ts`), and the
result goes into `disputas.json` as `cotejo`. It never changes the text, lifts a
flag or proposes a third name. In the same session, two engines agreed on
«1.115 €» where the acta says 115.043,41; the vote count, the resolution numbers
and «Compromís, Rafa» were settled for Flash, and 46.702 against its «46.712».
`ninguno` means neither version is in the source, not that nobody said it. What
cannot be judged is counted apart as `sinComprobar`: small numbers, ordinary words
with a capital («Podem» is also «we can»), a first name two councillors share.
That was 72 of 117 lines. It can also back the wrong name («Riba» for «Reva», in the BSC
trial below). A session's acta can take a year to appear; without it
only the roster is checked.

**Lines with an estimated time.** `gemini-transcribe-1` leaves no gap where it skips
speech: it stretches the next word over it, or resumes late. At 40:19 it lost about
85 seconds and every skipped sentence landed on the same second. Those words are now
spread over the shortest nearby window that fits them, and the line carries
`horaEstimada`: right to within seconds at best, so not good enough to link a quote
to its moment in the video.

Before it could feed anything public:

- a person who speaks good Valencian listens to a sample of flagged **and
  unflagged** lines; nobody has yet;
- whatever publishes a transcript of this engine leaves its `disputas.json` in
  `pleno-disputas/<id>.json`. `extract:pleno-claims` reads it there: it hides
  every flagged or estimated-time line from the model, drops any quote that does
  not sit whole inside a run of clean lines, and refuses the session if the file
  does not match the text (`src/scraper/citas-sin-disputa.ts`). A missing file is
  only noticed on the machine that ran the engine, by its copy in `.cache/`;
- every other reader of a transcript is looked at. None knows about the flags:
  not the session page, which serves the raw text; not votes, promise
  suggestions, the speaker map or the agents' corpus; not the checks that a
  published quote is in its transcript, which would confirm one resting on a
  flagged line. That is why the command refuses to write under `public/` and
  neither `transcribe-pleno.sh` nor the /hallazgos pipeline calls it;
- the session is checked for quotes already published from the old text.

A line only one model heard has no voice (`UNKNOWN`): inheriting the previous one
would put the chair's «Vox.» in the mouth of whoever had just spoken. Responses are
cached per chunk, so a run cut short by the daily quota resumes; with a chunk
missing, no transcript is written.

**Do not give the models a list of local names (2026-12-27).** Tried on the same
session: the 21 councillors on that date, the political groups and the map's place names,
with the instruction to write a name only if it is heard. The acta was left out because it
is the check. Two controls ran beside it: the same request again with no list, and a list
of 10 invented councillors and 11 invented places (group names kept).

| run (list given to `gemini-3.8-flash` only) | lines | flagged     |
| ------------------------------------------- | ----- | ----------- |
| original, no list                           | 2,356 | 350 (14.9%) |
| repeated, no list                           | 2,266 | 323 (14.3%) |
| real list                                   | 2,262 | 305 (13.5%) |
| invented list                               | 2,240 | 324 (14.5%) |

All four rows use the same stored output of the timing model, which had no list. Asking
again removed 27 flags and the list a further 18, so much of the gain may be chance. Flags
on names did not fall: 86 original, 97 repeated, 95 with the list. The list turned «Riba»
into «Reva» twice in one sentence (3:59:53) the repeat left alone; the timing model
already had «Reva» there. «Torremocha Dárraga» became the councillor's real name,
«Tortajada Raga», but in the repeat too.

**Two invented names got into the text**, both where Flash had not settled on a name
without a list:

- For councillor Pedro Tortajada Raga it wrote «Pedro Tortosa Ragués», a name made up for
  the test. The timing model, without the list, wrote «Torcal Garraga», so the name was
  flagged. Given the invented list too (its `custom_vocabulary`, on three of the 27
  chunks), it wrote «Tortosa Raguá» and the name was **no longer flagged**; the line kept
  a flag only for an unrelated «PP».
- When the chair gives the floor at 2:36:13, the original has «Partit Popular, Andrés.»,
  the repeat «Partit Popular, [inaudible].» and the invented list «Partit Popular,
  Vicent.», after an invented PP councillor. The real list gives «Alberto», and the roster
  check then backs it. That check cannot tell a name that was heard from one copied off a
  list made from the same roster.

So a list can put a wrong name on a real person, the defect that rejected OpenAI's
`keywords` (below). If one is ever used, the timing model must not see it, and a roster
match no longer counts as support. The safer use is after transcription, below. One
session, one repeat, and nobody listened to the audio.

**Possible names are proposed afterwards, to a person (2026-12-28).** The models see no
list; their two versions are compared with the roster and the map once they are done
(`src/scraper/sugerencia-nombre.ts`). Taking the closest name was tried first and was
noise: «Pero» gave «Pedro». So it asks for more, and stays silent when in doubt:

- **a councillor**: a first name nobody disputes, right before the disputed surname, and
  a surname that resembles that of exactly one councillor with that first name;
- **a place**: one model wrote a one-word place name exactly as on the map, the other
  something similar, and that other word is not itself a councillor or another place.

On `1sk3q3c` that gives 2 proposals for the 86 lines with a disputed name. «Pedro
Tortajada Raga» for «Pedro Torremocha Dárraga» is right: the acta has him taking office.
«La Reva · Poio de Reva» for «Riba» is **open**: the acta check in the same run backs
«Riba», also the town's short name, while BSC's model heard «reba». Each proposal carries
that check beside it.

**No proposal does not mean the name is right.** A wrong name both models agree on is not
flagged, so it gets none, and a visitor who shares a councillor's first name and has a
similar surname would get a wrong one. The two-surname and the place thresholds were each
set looking at one case, and no other session has been tried.

They go to `sugerencias.json`, not to `disputas.json`: the second would travel with a
published transcript, and a proposed councillor is a name neither model wrote. Nothing
reads the new file yet: it is for whoever listens to the flagged lines.

### BSC's Whisper models: not an engine (2026-12-25), nor a useful third vote (2026-12-27)

Two models from the Barcelona Supercomputing Center, free (Apache-2.0) and local,
on two six-minute clips of `1sk3q3c` (from 7200 s and 8640 s), against what
`gemini-3.8-flash` and the published text have there. One configuration each, and
nobody listened: read it as differences between machines.

- **`BSC-LT/whisper-large-v3-LoS-punctuated`** (four languages): **no.** Told
  «ca», it moves a Castilian speech into Valencian («estan preocupats…»,
  «podrien ser fins a còmiques»), which is the defect that rules out `mlx`. Left
  to detect the language it is no better, and it loses sentences.
- **`BSC-LT/faster-whisper-3cat-cv21-valencian`** (trained on Corts Valencianes):
  much better than its training suggests. Most Castilian stays Castilian. But it
  drifts where the language changes («vamos a donar el recolzament» for «vamos a
  dar el apoyo»), evens out colloquial speech («doncs» for «pues», «per
  descomptat» for «per supost»), looped once («xiquets i xiquets…», fifteen times),
  and drops the chair's turn grants, which are what attribution hangs on. No
  punctuation, no speakers.

So neither replaces an engine. The Valencian one took 252 s for 360 s of audio on
two CPU threads, too slow for whole sessions on the curator's laptop. Never run it
beside another model there.

**As a third vote on flagged lines it settles too little (2026-12-27).** It is not
Google's, so it was tried as a tie-breaker. The session's 350 flagged lines were cut into
193 passages, joining lines that sit close together, and 81 were transcribed: the 44 with
a dispute the acta or the roster could be asked about, 30 of the rest drawn at random, and
7 from the start of the session.

- It would have lifted the flag, by backing Flash's text on every dispute in the line, in
  10 of the 157 flagged lines there, and in 1 of the 60 in the random passages. Nothing
  lifts flags today.
- Where the acta or the roster picks one side (24 disputes), it took that side in about
  half, and in the rest it mostly backed neither. That was scored by rule, with some rows
  corrected by hand, so do not read it more finely.
- Scored against the wrong passage it almost never backed either version, so its support
  means something. Its silence does not: on the 92 unflagged lines inside those passages,
  most of them very short, it matched only 72% of the words.
- Sometimes both Geminis are wrong and it is right: it heard «Pedro Tortajada Raga» where
  they had «Torremocha Dárraga» and «Torcal Garraga».

It is not wired in. One session, scored against the acta and the roster, not by ear.

It also showed a limit of the official check. At 3:59:53 that check backs Flash's «Riba»
over the timing model's «Reva», because the acta has «Riba» (in the town's own
name) and not «Reva». This model heard «reba», and La Reva is a real place here. A name found in the acta may be
there for another reason, and one missing from it may still have been said.

### OpenAI's models, re-checked against their own guide (2026-09-23)

OpenAI's transcription guide now names `gpt-transcribe` the default for file
transcription, `gpt-4o-transcribe-diarize` the model for speaker-labelled
transcripts, and `whisper-1` only for word timestamps, subtitles and
translation-to-English; `gpt-4o-transcribe` / `-mini-` are legacy. Measured on
`15uvjew` [3600, 4810)s, same clip for all four:

| request                                    | wall | Esquerra Unida | VOX | Podem | Compromís |
| ------------------------------------------ | ---- | -------------- | --- | ----- | --------- |
| `whisper-1`, `language=es`                 | 63 s | 3              | 1   | 3     | 1         |
| `gpt-transcribe`                           | 23 s | 4              | 2   | 4     | 2         |
| `gpt-transcribe`, `languages[]` ca+es      | 25 s | 4              | 1   | 4     | 2         |
| … + `keywords[]` (parties, town, Hidraqua) | 25 s | 5              | 2   | 5     | 2         |

The counts are close; the text is not. On the passage the published transcript
renders «aprofitant el vot a favor que tenim per part d'Esquerra Unida podem»,
**`whisper-1` wrote «aprovechando el voto a favor que tenemos»** — it put the
whole Valencian turn into Spanish, the translation failure the sanity gate
exists for, and in this window it did so for every Valencian line. Every
`gpt-transcribe` variant kept the turn verbatim. So:

- **Plenos stay on `gpt-4o-transcribe-diarize`.** `gpt-transcribe` returns
  `text` + `languages` and no speaker labels, and losing diarization fails the
  impoverishment gate on its own.
- **`transcribe-file.ts` moved from `whisper-1` to `gpt-transcribe`** with
  `languages[]=ca` + `es`, no `keywords` (it ingests arbitrary recordings, and a
  fixed vocabulary biases all of them), and 20-min chunks by duration rather
  than by the old ≤24 MB test. The same pass found that branch had never run:
  it called `require('node:fs')` in an ESM package, so `--engine openai` died
  with `require is not defined` before any upload.
- **`keywords[]` for plenos: tested, rejected** — see below.

**Meta's `muse-voice-transcribe-1.0` was considered and not tried.** Catalan is
not among the 25 languages Meta validates, and file transcription caps at 10
min, so a pleno would be 12–18 separately diarized pieces whose speaker labels
do not carry across. Its published WER is English-only. Revisit if Catalan is
validated.

### Party-name `keywords`: they write the party over what was said (2026-09-23)

Two structural facts first, both from 400s rather than from the guide:

- **`gpt-4o-transcribe-diarize` takes no hint at all.** `keywords[]` →
  `invalid_parameter`; `prompt` → «Prompt is not supported for diarization
  models»; `languages[]` → «not supported for this model». Hints and speaker
  labels cannot come from the same request.
- **`gpt-transcribe` returns no timestamps.** Only `json`/`text`;
  `verbose_json`, `srt` and `diarized_json` are «not compatible», and
  `timestamp_granularities[]` is silently ignored. Every published line is
  `[start → end] (SPEAKER_NN) text`, so its output cannot be joined to pyannote's
  turns either. The only way in would be one request per diarized turn.

That route was only worth building for a clean gain, so the gain was measured:
`gpt-transcribe` + `languages[]` ca, es, with and without eight party-name
keywords (`PSOE`, `Partit Socialista`, `Partido Popular`, `Partit Popular`,
`VOX`, `Compromís`, `Esquerra Unida-Podem`, `EU-Podem`), on four 20-min windows
from four plenos (`15uvjew`@3600, `1du4rf5`@8400, `brxx5g`@2400,
`rx4hb4`@6000). Marker totals across the four:

| marker         | published | no keywords | keywords |
| -------------- | --------- | ----------- | -------- |
| PSOE           | 10        | 11          | 16       |
| socialista     | 31        | 32          | 32       |
| Popular        | 37        | 39          | 40       |
| VOX            | 20        | 19          | 22       |
| Compromís      | 20        | 23          | 23       |
| Esquerra Unida | 15        | 23          | 23       |
| Podem          | 17        | 23          | 24       |

Reading every disputed occurrence, the extra count is mostly not recovery.
Two real fixes («demane al SOE» → «PSOE»; «Vox. Escarnia Compromís» → «VOX,
Esquerra Unida-Podem, Compromís»). Against them, **four places where the
keyword overwrote a word that sounds like it**:

- «malgrat **els vots** en contra de PP i Vox» → «malgrat **es Vox** en contra…»
- «i per tant **et pose ahí** en contra d'un cert electorat» → «i per tant **el
  PSOE** en contra…» — the published transcript agrees it was not the party
- «alguns companys… **per parlar d'això**» → «… **del PSOE**»
- «una comisión de investigación, **vos**,» → «…, **Vox**,»

plus spoken forms normalized to the keyword's spelling («amb Esquerra Unida
Podem» → «amb EU-Podem»; a stumbled «Esquerra Unida... Esquerra Unida... Ui.
Podemos» smoothed into one clean name). The second one is the reason to stop:
it puts a position in a party's mouth, and this site publishes quotes
attributed to named groups. **A keyword is a prior toward writing that word,
and a party name is the word most likely to be wrong in a way that matters.**
Do not add keywords to the pleno path.

The finding worth keeping is the middle column: **`gpt-transcribe` with no
hints hears the parties better than the published model** — Esquerra Unida 23
against 15, where the published text has «Esquerra Minga Podem», «a ells que
no hi podem» and «Esquerra Republicana, Podemos». What blocks it is the missing
timestamps, not its accuracy. If OpenAI ships timestamps or diarization for
it, that is the A/B to rerun. (Encoding, measured: `keywords[]=` as repeated
form fields; a JSON-array string is a 400.)

**Audio over 25 min is split into 20-min chunks** re-encoded to 64 kbps mono
opus. whisper-1 fed ONE multi-hour request degenerates into hallucination loops
— that plus a truncated download published 7% of a pleno as if it were the whole
thing (2026-07-29 postmortem, commit `9dd8f07`). Per-chunk uploads also sit far
under the 25 MB cap.

**The cuts land in a silence, not on the clock** (2026-11-19). Each chunk is
transcribed and diarized on its own, with nothing from the one before (the
diarize model takes no `prompt`), so whatever straddles a cut is split: the
sentence, and the speaker, who comes back under a new chunk-local label. Cut
blind every 1200 s, 71 of 195 seams in 23 transcripts fell mid-sentence, and
`rx4hb4-075-pro-4b9e8e` published a quote ending «la redacción» because its
sentence went on in the next chunk. Now `trocear_audio` runs ffmpeg
`silencedetect` over the session and `src/scraper/cortes-audio.ts` moves each
cut to the middle of the longest silence within ±60 s of its mark, logging how
many found none. A remainder under 120 s joins the chunk before it rather than
going up alone (30 s until 2026-11-23, when 63 s of `1237hbp`'s closing music,
sent alone, came back as an empty 200 and the empty-chunk rule refused the
whole session). The offsets come from the real cut points. Overlapping chunks
was rejected: reconciling two transcriptions of the same audio rewrites text,
which a verbatim quote cannot survive.

Two guards ride with it. A chunk that comes back `200` with no text now fails
the run, as the Gemini branch already did (`src/scraper/trozo-diarizado.ts`),
and each chunk logs its span of speech and its largest gap. And
`blocResolverFor` (`src/scraper/speaker-map-align.ts`) returns no bloc for a
quote whose lines carry two different blocs; it used to take the bloc of the
line where the quote began.

**Every engine's output must clear the degenerate-transcript sanity gate**
(`src/scraper/transcript-sanity.ts`). Repetition-loop, dominant-line,
loop-run and no-content transcripts are quarantined rather than published, and
the pleno stays in the backlog for retry. `loop-run` (2026-11-23) catches the
loop that eats only the session's edges — the music before and after, heard as
«La Lucha de los Malditos» window after window — which the whole-file shares
miss; the extractor's `assessTranscript` refuses the same files. Sweep the published corpus any time with
`npm run check:transcripts` (exit 1 on any failure).

**And the second failure mode: the engine TRANSLATES instead of transcribing.**
Whisper returns a passage in English — «but that the readjustment that we have
had in this reorganization in 2023-2024» — with `language='es'` set on both
transcriber paths, so this is not a missing flag: it is the model switching task
mid-session, sometimes inside one speaker's turn. Measured 2026-09-05 across the
44 published transcripts: 12 carry an English run, the longest 6 lines, and
`1r6yy0` reaches 6.9% of the file. It matters for the same reason a repetition
loop does — what gets published is what a named councillor said, and a
translation is not what they said.

`translated-passages` therefore joins the gate, failing above 5% of the judgeable
lines or a run of 8. Both criteria are needed and they see different things: the
share catches an engine that drifts in and out all session, the run catches one
whole stretch translated at once, which in a long file can be a small percentage
and still be an entire intervention put into somebody's mouth in another
language. Lines too short or with no function words either way are excluded from
the denominator rather than counted as clean.

**And the gate now also asks whether the new transcript IMPOVERISHES the one it
replaces**, which nothing did before: every other threshold judges the file on
its own. Measured 2026-09-05, re-transcribing `1r6yy0` with
`WHISPER_ENGINE=gemini` to remove 55 translated lines — it removed them, and took
half the session with them:

|              | antes      | Gemini              |
| ------------ | ---------- | ------------------- |
| text         | 188.254 ch | 94.233 ch (−49,9 %) |
| SPEAKER tags | 1.249      | 0                   |
| coverage     | 163 min    | 163 min             |

Both reach minute 163, so this is not truncation but half the record dissolved
throughout, plus the whole diarization — on which claim attribution is resolved.
It passed with `ok=true` and no reason, because 131 lines at 95% unique and
90.467 characters are healthy numbers _in a file considered alone_. The floor is
80% of the previous text, and losing diarization outright fails on its own;
`TRANSCRIBE_ALLOW_POORER=1` overrides and says so.

The same run exposed a second hole, now closed: **the superseded rotation lived
inside the `openai` branch**, so `gemini`, `mlx` and the default `local` were
overwriting the published transcript without archiving it — precisely the defect
that block was written to prevent. It now runs before the engine dispatch, so
whatever is published is archived first whichever engine follows, and the gate
compares against it.

**Never translate it back.** Rendering the passage into Spanish would make it
our sentence, and a quote we wrote is exactly what this repo exists not to
publish. Detect, quarantine, re-transcribe. Where an earlier transcription got
it right the original survives in `pleno-transcripts/superseded/` — that is where
`qz6weg`'s Spanish still is, and why `check:claim-provenance` reads that passage
as `solo-superseded` rather than as missing.

## 2 · Noise reduction (`WHISPER_DENOISE=1`, off)

Re-encodes the downloaded audio through ffmpeg's `afftdn` (FFT noise reduction,
built in) before Whisper sees it — 12 dB with adaptive noise-floor tracking.

Off by default: aggressive denoise clips consonants on already-clean
recordings. A/B the word count first. Worth it for marathon sessions, distant
mics, and echoey post-DANA recovery rooms.

## 3 · Diarization (`WHISPER_DIARIZE=1`, off)

Runs pyannote.audio `speaker-diarization-3.1` after Whisper and tags every line
`(SPEAKER_NN)`. Cuts the extractor's null-`speakerGroup` rate from ~65% to <30%
on real plenos. ~0.5× realtime on CPU.

Bootstrap — or just run `bash scripts/bootstrap-voice-id.sh`, which automates
steps 3–4 and smoke-tests the pipeline:

1. Accept the user agreements at `huggingface.co/pyannote/speaker-diarization-3.1`,
   `…/segmentation-3.0` and `…/speaker-diarization-community-1` (pyannote 4.x
   routes 3.1 model loads through community-1; the bootstrap script detects this
   gate).
2. Set `HUGGINGFACE_TOKEN` in `.env`.
3. `python3.10 -m venv ~/.local/civicpulse-pyannote/venv`
4. `~/.local/civicpulse-pyannote/venv/bin/pip install 'pyannote.audio>=4.0,<5'`

## 4 · Voice ID (`WHISPER_IDENTIFY=1`, off)

Matches each diarized `SPEAKER_NN` cluster to an enrolled councillor voiceprint.
Requires `WHISPER_DIARIZE=1` and ≥1 enrolled voice in `.voiceprints/`, and the
session audio at `tmp/transcribe/<plenoId>/audio.mp3`. `transcribe-pleno.sh`
works in a `mktemp` directory deleted on exit, so that file is not there after a
normal run: identification needs the audio fetched again.

**A cluster is a speaker inside one 20-minute chunk, not a person across the
session.** The OpenAI engine labels `SPEAKER_NN` as `chunkIdx*20 + order`
(`transcribe-pleno.sh`), because each chunk is diarized on its own. A councillor
is many clusters, and any per-person share has to sum them. `WHISPER_DIARIZE=1`
then runs pyannote over lines that already carry OpenAI labels.

In an election freeze (`frozenUntil`) the matcher does not run.

It slices the longest contiguous segments of each cluster, embeds them with the
same speechbrain ECAPA-TDNN model used at enrollment (192-dim, L2-normalised so
cosine is a dot product), cosine-ranks against the enrolled set, and writes
`pleno-speakers/<plenoId>.json`. Benchmark: same-speaker self-similarity ~0.85,
cross-speaker noise floor ~0.10.

| Tier   | Rule                                        | In the named copy (`--apply`)            |
| ------ | ------------------------------------------- | ---------------------------------------- |
| High   | cosine ≥ 0.6 **and** margin over 2nd ≥ 0.15 | `(<councillor name>)`                    |
| Medium | below margin                                | `(SPEAKER_NN ≈ <name>?)`, curator review |
| Low    | below threshold                             | stays `(SPEAKER_NN)`                     |

The thresholds were never fitted to this chamber: in-room clips of two
different councillors have scored 0.61 (`propose-voice-references.ts`), and the
0.85 / 0.10 benchmark above was not measured here.

**The published transcript never carries names.** `--apply` writes the named
copy to `pleno-speakers/<plenoId>.identified.txt`, gitignored and outside
`public/`. Until 2026-11-23 it rewrote `public/data/pleno-transcripts/<id>.txt`
in place, which `/plenos/:id` serves raw, and `transcribe-pleno.sh` passed it.
Nothing published ever carried a name from it. A re-run keeps the curator's
overrides only if the diarization is unchanged (`huellaDiarizacion`): after a
re-transcription the same label is a different voice, so the script stops
rather than carry them. The per-speaker WAVs are deleted after each run.

```bash
# Standalone (no env gate; runs against an existing diarized transcript)
npm run identify-pleno-speakers -- <plenoId> [--apply]   # --apply: named copy in pleno-speakers/

# Enrollment — admin only; curator dashboard at /curator
npm run enroll-voice -- --slug <officials-slug> --url <public-audio-url>
npm run enroll-voice -- --slug robert-raga-gadea --audio path/to/sample.mp3
npm run delete-voiceprint -- --slug <officials-slug>
npm run enroll-voices-batch -- --file enrollments.json   # [{slug,url}], serial

# Curator override — auto-match is preserved untouched for audit
npm run override-speaker-assignment -- --pleno-id <id> --speaker SPEAKER_NN \
    --slug <officials-slug> [--reason "…"]
npm run override-speaker-assignment -- --pleno-id <id> --speaker SPEAKER_NN --clear
npm run override-speaker-assignment -- --pleno-id <id> --speaker SPEAKER_NN --remove-override

# Did voice-id actually improve attribution? Two passes over the named copy.
npm run voice-id-ab -- <plenoId>     # cost: 2× a normal extract; needs --apply first
```

`.voiceprints/` is local-only and gitignored. Back it up encrypted — the `.f32`
vectors are the genuinely irreplaceable part. Audio caches could be re-fetched
from `sourceUrl` in `index.json`, but the three current entries have
`sourceUrl: null`, so their source reel is recorded only in the audio filename:

```bash
bash scripts/backup-voiceprints.sh [output-dir]   # tar + openssl AES-256-CBC
bash scripts/restore-voiceprints.sh <blob.tar.gz.enc>
```

**Curator review surface**: `/curator` → "Voice ID assignments per pleno" lists
every `pleno-speakers/<plenoId>.json` with the auto-match tier, top-3 candidates
and cosine scores, and a dropdown to override. Overrides land in a sibling
`curatorOverride` field. Effective assignment for downstream consumers:
curatorOverride wins → else high-tier match → else nothing. **None of it feeds
the published extraction** (since 2026-11-23): `extract-pleno-claims` reads no
assignment and refuses a transcript carrying names. Only `voice-id-ab`, a
measurement that writes to `scripts/logs/`, reads the named copy.
`GET /api/curator/pleno-speakers/<id>/audio/<SPEAKER_NN>` streams an 8-second
mp3 from the midpoint of the cluster's longest segment so the curator can listen
before deciding.

> **Editorial guard — voice-id is signal, not a libel green light.** The LLM
> extractor's `speakerGroup` stays one of `SPEAKER_GROUPS` or `null`, joined
> from the speaker map, never from a voiceprint. A `speakerSlug` with no bloc,
> or of a one-seat bloc, is dropped (`pleno-claim-llm.ts`). A curator names a
> speaker per finding with `promote-claim --individual-speaker <slug>
--escuchado <desde>-<hasta>`: the default is `none`, `auto` is refused, the
> listened stretch is stored with the finding, the freeze refuses it, and a
> one-seat bloc needs `--nivel-c` (`src/scraper/nombrar-orador.ts`).
> `/hallazgos` renders the `individualSpeaker` chip beside the bloc tag — that
> is the boundary crossing where a named person becomes publicly visible.

**Known bias:** enrolling voiceprints from pleno audio and transcribing with
`gpt-4o-transcribe-diarize` + `known_speaker_references` (the path
`propose-voice-refs` uses) dumped 90%+ of a session onto the enrolled speakers on
2026-08-01 — the chair's own lines got credited to another councillor. Partial
in-room enrollment is worse than none, and **that API** gives no confidence score
to threshold on. The local speechbrain matcher above does expose cosine, but it
has never been evaluated against a full in-room set.

## 5 · Proper-noun second pass (opt-in)

```bash
npm run refine-transcript -- <plenoId> [--apply]
```

Builds a vocabulary from `officials.json` + `geo.json` + `wikidata.json` + the
top-50 contractors in `tenders.json` and asks the LLM (Gemini Pro by default) to
fix Whisper-mistranscribed proper nouns **only**, leaving uncertain tokens
alone. Writes `<id>.txt.refined`; `--apply` applies it after preserving the
pristine original as `<id>.txt.orig` (written once, reversible). Per-replacement
audit log at `scripts/logs/refine-transcript-<id>-<ts>.log`. ~$0 on a Gemini Pro
plan, ~$0.30 metered.

## 6 · Speaker map from the text (`SPEAKER_MAP_BACKEND=texto`, off)

```bash
SPEAKER_MAP_BACKEND=texto npm run extract:speaker-map -- <plenoId>   # → .cache/speaker-map-texto/
npx tsx scripts/medir-mapa-texto.ts --gemini DIR --texto DIR          # the measurement
npx tsx scripts/muestra-escucha-mapa.ts --gemini DIR --texto DIR --out HOJA.tsv
```

A replacement for the Gemini-audio speaker map that spends no Gemini quota. It
was built when the free tier returned only 503 and 429 for three days running.
The published transcript already separates speakers, so Claude (`claude -p`, $0)
only has to NAME labels from the text, and it writes the same «Bloque 2» the
audio prompt asks for. The same parser and validator read it. The extra gates the
text needs, and why, are in the header of `src/scraper/speaker-map-texto.ts`.
The two that matter most:

- **A grant names the run it opens, not the label.** A published label is one
  acoustic cluster from a 1200 s chunk, and the diarizer puts several people in
  it: the chair and a councillor, or two councillors minutes apart. Naming the
  whole label from one «…Alberto.» attributed another group's speech to PP.
- **A name is required, whole-word, in the quote and in the resolved
  councillor.** Party alone never suffices, because «no ho podem acceptar» reads
  as EU-Podem, a one-seat bloc.

It is **not** the default, and nothing here makes it one. It writes to `.cache/`
unless given `--out pleno-speaker-map`. Even then it refuses to overwrite a map
from another model or prompt without `--reemplazar`, and it stops during the
LOREG freeze. The measurement and the listening sheet that would have to pass
first are described in `scripts/medir-mapa-texto.ts` and
`scripts/muestra-escucha-mapa.ts`. Gemini is not ground truth and the eight
signed relabels are corrections, not a sample, so only a listened sample decides.

The pyannote variant (`--turnos`, from `scripts/pyannote-sesion.py`) relabels
the published lines with ONE session-wide diarization. Decode to WAV first:
pyannote 4.0.4 aborts on an mp3 with «resulted in N samples instead of the
expected 480000».

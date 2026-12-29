#!/usr/bin/env bash
# Transcribe a single pleno video via yt-dlp + whisper.
#
# Usage:
#   WHISPER_ENGINE=openai bash scripts/transcribe-pleno.sh <plenoId>   # the one to use: ~30s, paid
#   WHISPER_ENGINE=gemini bash scripts/transcribe-pleno.sh <plenoId>   # \$0 free tier, 25 req/day; measured worse
#
# `mlx` and `local` are REFUSED: they translate Valencian into Castilian, and the
# output feeds verbatim quotes. scripts/lib/motor-transcripcion.sh has the
# measurement; TRANSCRIBE_ALLOW_TRANSLATING=1 runs them anyway, for experiments.
#
# Looks up the pleno in public/data/pleno-videos.json, downloads audio (mp3,
# 16kHz mono), transcribes it for Spanish/Catalan mixed content, writes the
# transcript to public/data/pleno-transcripts/<plenoId>.txt, and then runs
# the inference engine to produce suggestions.
#
# Engine choice (WHISPER_ENGINE env):
#   local             · REFUSED (translates). faster-whisper on M-series CPU
#                       int8, free, ~0.3× realtime. Still what an unset
#                       WHISPER_ENGINE means, so say which engine you want.
#   mlx               · REFUSED (translates).
#                       lightning-whisper-mlx large-v3 on Apple Neural Engine,
#                       free, ~5× realtime. Better WER on technical terms than
#                       OpenAI's whisper-1 in our benchmark (UNE norms,
#                       "exhaustivo" — mispronounced by OpenAI, correct by MLX).
#                       30-second chunks, local, no data exfil.
#   openai            · OpenAI Whisper API, ~\$0.006/min (\$0.72 / 2h pleno),
#                       done in 30-60s. Requires OPENAI_API_KEY exported.
#                       Audio is re-encoded to 16 kbps mono opus (≈12 MB per
#                       2h pleno) so we stay under the 25 MB upload limit
#                       without chunking.
#   gemini            · Gemini 3.5 Transcribe (Interactions API). \$0 on the
#                       free tier — 25 requests/day, MEASURED 2026-09-03 by
#                       exhausting it, not read off a docs page. (The
#                       per-MINUTE ceiling for this model is NOT measured; the
#                       15/min figure came from flash-lite and quotas are
#                       per-model.) That daily pot is per-model, so it is NOT the
#                       20/day of gemini-3.5-flash the speaker-map sweep runs
#                       on. Paid rate if billing is ever enabled is
#                       \$0.003/min — half the OpenAI path. Requires
#                       GEMINI_API_KEY. Opt-in only, never a fallback.
#                       Verbatim mode with word timestamps; speakers stay
#                       UNKNOWN on purpose (see GEMINI_DIARIZE below).
#
# Gemini-only knobs:
#   GEMINI_TRANSCRIBE_MODEL · defaults to gemini-3.5-transcribe
#   GEMINI_DIARIZE=1        · ask for speaker clusters. OFF by default and
#                             think before turning it on: the model diarizes at
#                             most EIGHT speakers —Google marca EXPERIMENTAL la
#                             atribución de tres o más— y esta cámara sienta a
#                             21, so what comes back is 21 people folded into 8
#                             confident labels — feeding a wrong attribution
#                             into voice-id and the extractor. Attribution here
#                             comes from the speaker-map step, which reads the
#                             chair's spoken turn grants instead.
#
# Model choice (WHISPER_MODEL env — only applies when WHISPER_ENGINE=local|mlx):
#   large-v3 (default) · best WER, ~0.3× realtime on M-series int8 CPU
#   medium            · ~2-3× faster, small quality drop on clean audio
#   small             · ~5-6× faster, noticeable quality drop — not recommended
#
# Prereqs (one-time):
#   brew install yt-dlp ffmpeg
#   Local engine:  pipx install faster-whisper
#   MLX engine:    python3.10 -m venv ~/.local/civicpulse-mlx/venv \
#                  && ~/.local/civicpulse-mlx/venv/bin/pip install lightning-whisper-mlx
#                  (Python 3.10-3.12 — tiktoken has no 3.13+ wheels yet.
#                  First run downloads the model into ./mlx_models/ under the
#                  cwd — gitignored at the repo root.)
#   OpenAI engine: export OPENAI_API_KEY=sk-…  (add to .env or shell rc)
set -euo pipefail
WHISPER_MODEL="${WHISPER_MODEL:-large-v3}"
WHISPER_ENGINE="${WHISPER_ENGINE:-local}"

if [ $# -ne 1 ]; then
  echo "usage: bash scripts/transcribe-pleno.sh <plenoId>" >&2
  exit 2
fi

PLENO_ID="$1"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=lib/motor-transcripcion.sh
. "$REPO_ROOT/scripts/lib/motor-transcripcion.sh"
exige_motor_fiel "$WHISPER_ENGINE" || exit 2
# shellcheck source=lib/ytdlp-reintentos.sh
. "$REPO_ROOT/scripts/lib/ytdlp-reintentos.sh"
VIDEOS_JSON="$REPO_ROOT/public/data/pleno-videos.json"
TRANSCRIPT_DIR="$REPO_ROOT/public/data/pleno-transcripts"

# Una transcripción con un dato personal retirado no se vuelve a oír: el motor lo
# traería otra vez. Ver src/scraper/dato-retirado.ts. Si la lista no se puede leer
# tampoco se transcribe: «no pude mirar» no es «no está».
RETIRADOS="$REPO_ROOT/scripts/lib/sesiones-con-datos-retirados.txt"
if [ ! -r "$RETIRADOS" ]; then
  echo "[transcribe] no se puede leer la lista de datos retirados: no se transcribe." >&2
  exit 2
elif [ -n "$(awk -v id="$PLENO_ID" '$1 == id' "$RETIRADOS")" ]; then
  echo "[transcribe] $PLENO_ID tiene un dato personal retirado: no se regenera." >&2
  exit 2
fi

WORKDIR="$(mktemp -d -t civicpulse-pleno-XXXXXX)"
CURL_AUTH_CONF="$WORKDIR/curl-auth.conf"
(umask 077; : > "$CURL_AUTH_CONF")
trap 'rm -rf "$WORKDIR"' EXIT

mkdir -p "$TRANSCRIPT_DIR"

# Resolve the video URL via the tested matcher (src/scraper/pleno-video-match.ts).
# It matches by date, disambiguates by kind, and ABORTS on a missing/ambiguous
# match rather than risk transcribing the WRONG recording (which would attribute
# claims to the wrong session). Warnings (e.g. kind mismatch) print to stderr.
VIDEO_URL=$(npx tsx "$REPO_ROOT/scripts/resolve-pleno-video.ts" "$PLENO_ID") || {
  echo "[transcribe] video resolution failed (see message above) — refusing to transcribe" >&2
  exit 1
}

echo "[transcribe] pleno $PLENO_ID → $VIDEO_URL"
echo "[transcribe] workdir: $WORKDIR"

# Reject live streams — yt-dlp would loop indefinitely on an ongoing broadcast.
# Sin respuesta no se baja nada: no saber si es un directo no es saber que no.
IS_LIVE=$(ytdlp_reintenta "saber si está en directo" --print "%(is_live)s" --skip-download "$VIDEO_URL") || {
  echo "[transcribe] no se pudo saber si el vídeo está en directo — refusing to transcribe" >&2
  exit 1
}
IS_LIVE="${IS_LIVE%%$'\n'*}"
if [ "$IS_LIVE" = "True" ]; then
  echo "[transcribe] video is still LIVE — can't transcribe an ongoing stream. Retry once the recording is archived." >&2
  exit 1
fi

echo "[transcribe] downloading audio via yt-dlp…"
# Sin --quiet ni --no-warnings: lo que yt-dlp diga es lo único que distingue un
# rechazo pasajero de un vídeo retirado o de un binario viejo.
ytdlp_reintenta "descarga del audio" \
  -x --audio-format mp3 --audio-quality 5 \
  --output "$WORKDIR/audio.%(ext)s" \
  "$VIDEO_URL" >/dev/null || {
  echo "[transcribe] audio download failed" >&2
  exit 1
}

AUDIO="$WORKDIR/audio.mp3"
if [ ! -f "$AUDIO" ]; then
  echo "[transcribe] audio download failed" >&2
  exit 1
fi
echo "[transcribe] audio size: $(du -h "$AUDIO" | cut -f1)"

# ── Pre-flight: refuse silent/broken audio before paying for ASR ────────
# A dead audio track (e.g. the 22-min "Part I" 2023 upload that produced an
# all-dots transcript on 2026-07-10) still costs real money to "transcribe"
# and can only yield hallucination. Whole-file mean level below -45 dB means
# there is no speech to find — bail while it's still free.
MEAN_DB=$(ffmpeg -hide_banner -i "$AUDIO" -af volumedetect -f null - 2>&1 | sed -n 's/.*mean_volume: \(-*[0-9.]*\) dB.*/\1/p')
if [ -n "$MEAN_DB" ] && awk "BEGIN{exit !($MEAN_DB < -45)}"; then
  echo "[transcribe] audio mean level ${MEAN_DB} dB < -45 dB — track is silent/broken, refusing to transcribe" >&2
  exit 1
fi
echo "[transcribe] audio mean level: ${MEAN_DB:-n/a} dB"

# ── Optional pre-Whisper denoise ────────────────────────────────────────
# Default OFF. When `WHISPER_DENOISE=1`, we re-encode `$AUDIO` through
# ffmpeg's `afftdn` (FFT-based noise reduction, built-in — no extra
# dependencies) and point all three Whisper backends at the cleaned
# file. Worth a try on noisy plenos (long marathon sessions, distant
# microphones, post-DANA echoey recovery sessions). Skip on already-
# clean audio: aggressive denoise can clip consonant transients.
#
# Filter parameters:
#   nr=12 dB   moderate reduction. <8 dB inaudible; >20 dB starts
#              chewing on speech consonants.
#   nf=-25 dB  noise-floor seed. With tn=1 the filter auto-adapts as
#              the floor drifts (AC hum during quiet passages,
#              applause/cross-talk during debate).
#   tn=1       track noise floor adaptively.
#
# Empirical guidance: A/B word-count between with/without on each
# pleno before adopting. Drop the flag if the cleaned-audio transcript
# loses >5% of words vs the baseline.
if [ "${WHISPER_DENOISE:-0}" = "1" ]; then
  CLEAN="$WORKDIR/audio-clean.mp3"
  echo "[transcribe] WHISPER_DENOISE=1 — running ffmpeg afftdn (FFT noise reduction)…"
  ffmpeg -hide_banner -loglevel error -y \
    -i "$AUDIO" \
    -af "afftdn=nr=12:nf=-25:tn=1" \
    "$CLEAN"
  if [ ! -f "$CLEAN" ]; then
    echo "[transcribe] denoise failed; keeping original audio" >&2
  else
    AUDIO="$CLEAN"
    echo "[transcribe]   denoised audio: $(du -h "$AUDIO" | cut -f1)"
  fi
fi

OUT_PATH="$TRANSCRIPT_DIR/$PLENO_ID.txt"

# ── Archivar la que está publicada, ANTES de que ningún motor la pise ────────
#
# Esto vivía DENTRO de la rama de `openai`, que es la que corre la nocturna. Las
# otras tres —gemini, mlx y la de por defecto, `local`— sobreescribían la
# transcripción publicada sin archivarla: exactamente el defecto que este bloque
# se escribió para impedir. Medido el 5-09-2026 al re-transcribir `1r6yy0` a mano
# con gemini — la anterior desapareció del disco y sólo quedaba en git, que es
# suerte y no diseño; la misma frase que este bloque ya llevaba escrita sobre
# k4olcs, unas líneas más abajo.
#
# Va antes del reparto de motores, así que da igual cuál escriba después y da
# igual que la pasada acabe fallando: lo que había queda guardado.
INCUMBENTE=""
# Declarado FUERA del `if`, igual que INCUMBENTE: la línea que elige el
# incumbente lo lee siempre, y con `set -u` una sesión que nunca se había
# transcrito moría ahí mismo, antes del reparto de motores, sin escribir nada —y
# a la mañana siguiente, igual—. Medido: `1xmr0do`, la sesión más reciente, cayó
# así el 15, el 16 y el 17 de septiembre de 2026, bajando cada vez su audio para
# nada. Lo fija tests/scripts/transcribe-primera-vez.test.ts.
SUPERSEDED_MAIN=""
if [ -f "$OUT_PATH" ]; then
  SUPERSEDED_DIR="$(dirname "$OUT_PATH")/superseded"
  SUPERSEDED_MAIN="$SUPERSEDED_DIR/$(basename "$OUT_PATH")"
  mkdir -p "$SUPERSEDED_DIR"
  # Idéntica no se aparta: apartarla llenaría la carpeta de copias del mismo
  # texto cada vez que una re-transcripción sale byte a byte igual.
  if [ -f "$SUPERSEDED_MAIN" ] && ! cmp -s "$SUPERSEDED_MAIN" "$OUT_PATH"; then
    ROTADA="${SUPERSEDED_MAIN%.txt}.$(date -u +%Y-%m-%d).txt"
    n=1
    while [ -e "$ROTADA" ]; do
      ROTADA="${SUPERSEDED_MAIN%.txt}.$(date -u +%Y-%m-%d)-${n}.txt"
      n=$((n + 1))
    done
    mv "$SUPERSEDED_MAIN" "$ROTADA"
    echo "[transcribe] la sustituida anterior se aparta en $(basename "$ROTADA")" >&2
  fi
  cp "$OUT_PATH" "$SUPERSEDED_MAIN"
fi
if [ -f "$SUPERSEDED_MAIN" ]; then INCUMBENTE="$SUPERSEDED_MAIN"; fi


# ── Troceo del audio (las dos ramas de API) ───────────────────────────────
# Más de 25 min se parte en trozos de unos 20 min re-codificados a 64 kbps mono
# opus. Los cortes ya no caen a ciegas cada 1200 s: cada uno busca el silencio
# más largo a ±60 s de su marca, y un resto de segundos se suma al trozo anterior
# (src/scraper/cortes-audio.ts cuenta por qué: 71 de 195 costuras partían una
# frase, y una declaración publicada quedó cortada en «la redacción»).
# Deja CHUNK_DIR, N_CHUNKS y OFFSETS (el segundo donde empieza cada trozo).
trocear_audio() {
  CHUNK_DIR="$WORKDIR/chunks"
  mkdir -p "$CHUNK_DIR"
  OFFSETS=(0)
  local CORTES="" CIEGOS=0 SIL="$WORKDIR/silencios.log"
  if [ "$DUR_S" -gt 1500 ]; then
    ffmpeg -hide_banner -nostats -i "$AUDIO" \
      -af "$(cd "$REPO_ROOT" && npx tsx scripts/cortes-audio.ts --filtro)" -f null - 2> "$SIL" || true
    { read -r CORTES; read -r CIEGOS; } < <(cd "$REPO_ROOT" && npx tsx scripts/cortes-audio.ts --duracion "$DUR_S" --silencios "$SIL")
    if [ -z "$CORTES" ]; then
      echo "[transcribe] FATAL: no cut points for ${DUR_S}s of audio." >&2
      exit 1
    fi
    IFS=, read -r -a _CORTES <<< "$CORTES"
    OFFSETS+=("${_CORTES[@]}")
    echo "[transcribe] audio ${DUR_S}s > 1500s — ${#OFFSETS[@]} chunks cut at ${CORTES//,/, } s (${CIEGOS} with no silence nearby) @ 64 kbps mono opus…"
    ffmpeg -hide_banner -loglevel error -y \
      -i "$AUDIO" -f segment -segment_times "$CORTES" -reset_timestamps 1 \
      -ac 1 -ar 16000 -c:a libopus -b:a 64k \
      "$CHUNK_DIR/chunk-%03d.ogg"
  else
    echo "[transcribe] audio ${DUR_S}s ≤ 1500s — single request @ 64 kbps mono opus…"
    ffmpeg -hide_banner -loglevel error -y \
      -i "$AUDIO" -ac 1 -ar 16000 -c:a libopus -b:a 64k \
      "$CHUNK_DIR/chunk-000.ogg"
  fi
  N_CHUNKS=$(ls "$CHUNK_DIR"/chunk-*.ogg | wc -l | tr -d ' ')
  # A partial download decodes to far less audio than its container header
  # claims, and ffmpeg then emits correspondingly fewer segments without
  # failing. That is exactly how session rx4hb4 was published covering 17.5
  # minutes of a 4h21m pleno: DUR_S said 15650, the segmenter produced ONE
  # chunk, every upload returned 200, and 44 claims were extracted from 7% of
  # the session. Comparing the two numbers costs nothing and catches it.
  if [ "$N_CHUNKS" -lt "${#OFFSETS[@]}" ]; then
    echo "[transcribe] FATAL: ${DUR_S}s of audio should split into ${#OFFSETS[@]} chunk(s), got ${N_CHUNKS}." >&2
    echo "[transcribe] The download is truncated or corrupt. Refusing to publish a partial transcript." >&2
    exit 1
  fi
  if [ "$N_CHUNKS" -gt "${#OFFSETS[@]}" ]; then
    echo "[transcribe] FATAL: asked ffmpeg for ${#OFFSETS[@]} chunk(s), got ${N_CHUNKS}: their offsets would be wrong." >&2
    exit 1
  fi
}

if [ "$WHISPER_ENGINE" = "openai" ]; then
  # ── OpenAI Whisper API branch ────────────────────────────────────────────
  # Requires OPENAI_API_KEY. Uploads the audio in chunks of about 20 min
  # (trocear_audio, above), one request per chunk.
  if [ -z "${OPENAI_API_KEY:-}" ]; then
    # Fall back to .env in the repo root if the shell env doesn't have it.
    if [ -f "$REPO_ROOT/.env" ]; then
      # shellcheck disable=SC1090
      set -a; . "$REPO_ROOT/.env"; set +a
    fi
  fi
  if [ -z "${OPENAI_API_KEY:-}" ]; then
    echo "[transcribe] OPENAI_API_KEY not set — export it or add to .env" >&2
    exit 1
  fi
  # Written once per run, mode 0600, inside the per-run temp dir the script's
  # trap removes. `printf %s` (not echo) so a key containing a backslash or a
  # leading dash survives verbatim.
  printf 'header = "Authorization: Bearer %s"\n' "$OPENAI_API_KEY" > "$CURL_AUTH_CONF"

  # ── Chunked upload (duration-based) ──────────────────────────────────────
  # POSTMORTEM 2026-07-29: whisper-1 given ONE multi-hour request reliably
  # degenerates into a hallucination loop on this corpus — the music/silence
  # intro seeds a repeated line ("Más información www.alimmenta.com", "Más
  # palabras"…) that conditioning never escapes, and the WHOLE session comes
  # back as garbage (brxx5g, rmtyr, anrfd5, 1r6yy0; five published transcripts
  # were 100% loop before the 2026-07-29 sweep caught them). The old trigger
  # split only above 24 MB, but 3 h at the old 16 kbps ≈ 21-23 MB — long
  # plenos ALWAYS went single-shot. So: split by DURATION. Anything over
  # 25 min is segmented into 20-min chunks re-encoded straight from the
  # source audio (fresh headers per chunk; -reset_timestamps keeps whisper's
  # per-chunk times at 0 so the offset math below holds), and a loop can
  # contaminate at most one chunk — the sanity gate below catches what's left.
  # Per-chunk uploads also lift the 25 MB single-file pressure, so chunks get
  # 64 kbps (A/B on real pleno audio 2026-07-29: measurably better WER than
  # 16 kbps; same API price — whisper-1 bills minutes, not bytes). 20 min @
  # 64 kbps ≈ 9.6 MB; a ≤25-min single file ≤ 12 MB. Both far under the cap.
  DUR_S=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$AUDIO" 2>/dev/null | cut -d. -f1)
  DUR_S=${DUR_S:-0}
  trocear_audio
  echo "[transcribe] uploading ${N_CHUNKS} chunk(s) to OpenAI…"

  # Post each chunk and collect verbose_json responses. Chunk index → file.
  # Accumulate in the WORKDIR (auto-cleaned by the EXIT trap) and mv into
  # place only after EVERY chunk succeeded — writing $OUT_PATH directly left
  # a 0-byte transcript behind on upload failure, which the pipeline's
  # backlog detector counted as "transcribed" and silently skipped forever.
  TMP_TXT="$WORKDIR/transcript-openai.txt"
  : > "$TMP_TXT"
  IDX=0
  for CHUNK in "$CHUNK_DIR"/chunk-*.ogg; do
    OFFSET="${OFFSETS[$IDX]}"
    RESP_JSON="$WORKDIR/response-${IDX}.json"
    # Per-chunk retry with exponential backoff — handles transient SSL /
    # 429 / 5xx without discarding progress from earlier chunks. 4 tries
    # total (0s, 2s, 4s, 8s).
    HTTP_CODE=000
    for TRY in 0 1 2 3; do
      if [ "$TRY" -gt 0 ]; then
        BACKOFF=$(( 2 ** TRY ))
        echo "[transcribe]   chunk ${IDX} retry ${TRY}/3 after ${BACKOFF}s (prev HTTP $HTTP_CODE)" >&2
        sleep "$BACKOFF"
      fi
      # --max-time caps a wedged connection (server-side transcription of a
      # 3h pleno takes ~5-15 min; 30 min is generous). `|| true` keeps the
      # -w %{http_code} output (curl prints 000 itself on connect failure —
      # the old `|| echo 000` double-appended it as "000000").
      # gpt-4o-transcribe-diarize, NOT whisper-1. Benchmarked on a real pleno
      # 2026-08-01: whisper-1 invented speaker headers ("SEÑOR PRESIDENTE DE
      # LA ASAMBLEA DE EXTREMADURA" in a Riba-roja session), garbled the
      # contractor Hidraqua into "hidracoa", wrote "Riva Roja", and flattened
      # the bilingual chamber into Spanish. Those transcripts feed the claim
      # extractor, so a fabricated speaker header is a fabricated attribution.
      #
      # BOTH language hints matter. With a single `language=` the model
      # normalises the session into one tongue; with ca+es it follows the
      # speakers' real mid-sentence code-switching, which is how this council
      # actually talks.
      #
      # NO known_speaker_references. Enrolling a subset of speakers from this
      # same room made the API dump 90%+ of a session onto them — the chair's
      # own "Passem a la votació" landed on another councillor. Anonymous
      # clusters are honest; naming waits for a reference set that does not
      # over-match. See the voice-id channel-bias note.
      # The key goes in a 0600 config file, not on the command line: curl's
      # argv is world-readable in the process table, so `ps ax` on this machine
      # printed the full OPENAI_API_KEY for the entire duration of every upload
      # — and a pleno upload runs for tens of minutes.
      HTTP_CODE=$(curl -sS -o "$RESP_JSON" -w "%{http_code}" \
        --config "$CURL_AUTH_CONF" \
        --connect-timeout 30 --max-time 1800 \
        https://api.openai.com/v1/audio/transcriptions \
        -F file="@$CHUNK" \
        -F model="${OPENAI_TRANSCRIBE_MODEL:-gpt-4o-transcribe-diarize}" \
        -F "language[]=ca" \
        -F "language[]=es" \
        -F chunking_strategy="auto" \
        -F response_format="diarized_json" 2>/dev/null || true)
      if [ "$HTTP_CODE" = "200" ]; then
        break
      fi
    done
    if [ "$HTTP_CODE" != "200" ]; then
      echo "[transcribe] chunk ${IDX} gave up after 4 attempts (last HTTP $HTTP_CODE)" >&2
      cat "$RESP_JSON" >&2 2>/dev/null || true
      exit 1
    fi
    # Append segments with their chunk's real start offset. A 200 with no text
    # is refused (exit 1), as the Gemini branch already did: an empty chunk is a
    # failed read, not twenty minutes of silence. Logic and tests in
    # src/scraper/trozo-diarizado.ts.
    if ! (cd "$REPO_ROOT" && OFFSET_S="$OFFSET" CHUNK_IDX="$IDX" N_CHUNKS="$N_CHUNKS" \
          RESP_JSON="$RESP_JSON" OUT_PATH="$TMP_TXT" npx tsx scripts/trozo-openai.ts); then
      echo "[transcribe] chunk ${IDX} unusable — refusing to publish a transcript with a hole in it." >&2
      exit 1
    fi
    IDX=$(( IDX + 1 ))
  done
  # Every chunk succeeded — but "succeeded" only means every HTTP call
  # returned 200. Coverage is the thing that matters and nothing upstream
  # measures it, so check it here, against two references.
  #
  # `check:transcripts` cannot do this job: it sees only the finished file,
  # where a 91-line transcript of a 4-hour session looks identical to a
  # 91-line transcript of a 15-minute one. Duration is knowable only here.
  COVERAGE_MSG=$(DUR_S="$DUR_S" NEW="$TMP_TXT" OLD="$OUT_PATH" node -e '
    const fs = require("fs")
    const lastTs = (p) => {
      if (!p || !fs.existsSync(p)) return null
      let last = 0
      for (const line of fs.readFileSync(p, "utf8").split("\n")) {
        const m = line.match(/^\[\s*[\d.]+\s*→\s*([\d.]+)\s*\]/)
        if (m) last = Math.max(last, Number(m[1]))
      }
      return last
    }
    const dur = Number(process.env.DUR_S)
    const now = lastTs(process.env.NEW)
    const prev = lastTs(process.env.OLD)
    const pct = (n) => (dur > 0 ? ((n / dur) * 100).toFixed(1) : "?")
    // Calibrated on the 2026-08 re-transcription batch: ten healthy sessions
    // landed at 98.8-99.6% coverage, a very tight cluster — trailing silence
    // and music cost seconds, not minutes. The original 0.6 floor was set by
    // guesswork and would have PASSED `15uvjew` at 66.3% (106.8 of 160.9 min,
    // 54 minutes missing). 0.85 leaves a wide margin under every genuine run
    // while catching a loss that size.
    if (now !== null && dur > 0 && now < dur * 0.85)
      console.log(`FAIL covers ${(now/60).toFixed(1)} min of ${(dur/60).toFixed(1)} min (${pct(now)}%)`)
    // A shorter re-transcription is the batch-regression case: the published
    // file is evidence that more of this session is reachable.
    else if (prev !== null && now !== null && prev > 0 && now < prev * 0.7)
      console.log(`FAIL shrank from ${(prev/60).toFixed(1)} min to ${(now/60).toFixed(1)} min`)
    else console.log("OK")
  ')
  if [ "${COVERAGE_MSG#FAIL}" != "$COVERAGE_MSG" ]; then
    if [ "${TRANSCRIBE_ALLOW_SHRINK:-0}" = "1" ]; then
      echo "[transcribe] coverage check ${COVERAGE_MSG} — overridden by TRANSCRIBE_ALLOW_SHRINK=1" >&2
    else
      mv "$TMP_TXT" "$OUT_PATH.rejected"
      echo "[transcribe] REJECTED: ${COVERAGE_MSG}" >&2
      echo "[transcribe] candidate kept at $OUT_PATH.rejected; the published transcript is untouched." >&2
      echo "[transcribe] Re-run, or set TRANSCRIBE_ALLOW_SHRINK=1 if the shorter one is genuinely correct." >&2
      exit 1
    fi
  fi
  # Keep what we are replacing. Published findings quote councillors verbatim
  # from whatever transcript was current when the quote was lifted, and a
  # re-transcription rewrites punctuation, proper nouns and segmentation — so
  # an honest citation stops matching the file it came from. Without the old
  # text, `check:finding-quotes` cannot tell that apart from a fabrication.
  #
  # Y no se pisa la anterior. Una sesión se re-transcribe más de una vez, y este
  # `cp` sobreescribía la ranura: k4olcs pasó por aquí el 24-abr, el 28-abr y el
  # 1-ago-2026, y la segunda vez se llevó por delante el texto del que se habían
  # sacado citas publicadas. Medido el 4-09-2026: tres declaraciones del corpus
  # publicado sin procedencia por esto, dos de ellas a nombre del PSOE. Se
  # recuperaron de git, que es suerte y no diseño.
  #
  # Antes de ocupar la ranura principal, la que hubiera se aparta con la fecha
  # de hoy. Ver src/scraper/superseded-archive.ts para la convención de nombres.
  # Record what this cost, so `npm run llm:cost` can see it.
  #
  # This script calls the audio API with raw curl and, until now, wrote no
  # telemetry at all — while the chat client writes a .llm-cache record per
  # call. So the cost dashboard reported "$0 billed" on days when
  # transcription was spending real metered money, and the first anyone knew
  # was `credit_balance_exhausted` mid-batch. A blind spot in the one place
  # you look to answer "did that run cost anything".
  #
  # Estimated, not billed: whisper-1 / gpt-4o-transcribe are priced per minute
  # of audio (~$0.006), and the response carries no usage figures. Good enough
  # to make the spend visible, which is the whole point.
  AUDIO_MIN=$(python3 -c "print(f'{${DUR_S:-0}/60:.2f}')" 2>/dev/null || echo 0)
  COST=$(python3 -c "print(f'{${DUR_S:-0}/60*0.006:.4f}')" 2>/dev/null || echo 0)
  mkdir -p "$REPO_ROOT/.llm-cache"
  printf '{"backend":"openai-audio","model":"%s","promptVersion":"transcribe-v1","tokenCount":0,"costUSD":%s,"latencyMs":0,"retryCount":0,"createdAt":"%s","result":"%s (%s min)"}\n' \
    "${OPENAI_TRANSCRIBE_MODEL:-gpt-4o-transcribe-diarize}" \
    "$COST" \
    "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" \
    "$PLENO_ID" "$AUDIO_MIN" \
    > "$REPO_ROOT/.llm-cache/audio-$PLENO_ID-$(date -u +%s).json"

  # Only now does the transcript become visible to the backlog detector.
  mv "$TMP_TXT" "$OUT_PATH"

  # Re-check the corpus against this new transcript.
  #
  # Replacing a transcript can strand a published verbatim: the quote was lifted
  # from the old text and the new one words it differently. That is not a
  # failure of THIS run, so it never blocks the transcription (|| true) — but it
  # is something a curator has to see, and it used to surface only if somebody
  # happened to run the checks by hand.
  #
  # Reports the DELTA, not the totals: "30 untraceable" reads the same whether
  # it is yesterday's 30 or 30 the run just created.
  if [ "${SKIP_CORPUS_CHECK:-0}" != "1" ] && [ -x "$REPO_ROOT/scripts/verify-transcript-corpus.sh" ]; then
    echo "[transcribe] re-checking the transcript corpus…"
    bash "$REPO_ROOT/scripts/verify-transcript-corpus.sh" || true
  fi
elif [ "$WHISPER_ENGINE" = "gemini" ]; then
  # ── Gemini 3.5 Transcribe branch ─────────────────────────────────────────
  # $0 on the free tier and HALF the price of the OpenAI path if it ever goes
  # paid ($0.003/min vs $0.006/min). Needs GEMINI_API_KEY.
  #
  # NEVER reachable by fallback. Like every metered-capable backend here it is
  # opt-in only: WHISPER_ENGINE=gemini, explicitly. The free tier is generous
  # but it is not infinite, and a silent fall-through is how an unattended run
  # starts spending.
  #
  # QUOTA, measured 2026-09-03 by exhausting it: 25 requests/day
  # (GenerateRequestsPerDayPerProjectPerModel-FreeTier, quotaValue 25). It
  # refills slowly rather than resetting on a clock. The per-MINUTE ceiling is
  # NOT measured for this model — 15/min is flash-lite's number and quotas are
  # per-model, so the backoff below is sized for an unknown, not a known, RPM.
  # The daily budget is PER MODEL, so it is a different
  # pot from the 20/day of gemini-3.5-flash that the speaker-map sweep in
  # hallazgos-pipeline.sh lives on — transcribing here does not eat that
  # backlog burn, and vice versa. At 20-min chunks, 25 requests is ~8 h of
  # audio a day: about four plenos.
  if [ -z "${GEMINI_API_KEY:-}" ] && [ -f "$REPO_ROOT/.env" ]; then
    # shellcheck disable=SC1090
    set -a; . "$REPO_ROOT/.env"; set +a
  fi
  if [ -z "${GEMINI_API_KEY:-}" ]; then
    echo "[transcribe] GEMINI_API_KEY not set — export it or add to .env" >&2
    exit 1
  fi

  # Same duration-based chunking as the OpenAI path, and for one extra reason
  # on top of the 2026-07-29 hallucination-loop postmortem: gemini-3.5-transcribe
  # accepts 1 h per request, but only 30 min once word-level timestamps are on,
  # and this branch always asks for them (the coverage gate below is computed
  # from the last timestamp — without them a truncated transcript is invisible).
  # 20-min chunks sit inside both ceilings.
  DUR_S=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$AUDIO" 2>/dev/null | cut -d. -f1)
  DUR_S=${DUR_S:-0}
  trocear_audio
  if [ "$N_CHUNKS" -gt 25 ]; then
    echo "[transcribe] ${N_CHUNKS} chunks exceeds the measured free-tier ceiling of 25 requests/day." >&2
    echo "[transcribe] The run would 429 part-way and publish a partial session. Split it across days" >&2
    echo "[transcribe] or use WHISPER_ENGINE=openai for this one." >&2
    exit 1
  fi
  echo "[transcribe] sending ${N_CHUNKS} chunk(s) to ${GEMINI_TRANSCRIBE_MODEL:-gemini-3.5-transcribe}…"

  TMP_TXT="$WORKDIR/transcript-gemini.txt"
  : > "$TMP_TXT"
  IDX=0
  for CHUNK in "$CHUNK_DIR"/chunk-*.ogg; do
    OFFSET="${OFFSETS[$IDX]}"
    REQ_JSON="$WORKDIR/request-${IDX}.json"
    RESP_JSON="$WORKDIR/response-${IDX}.json"
    # The request body is assembled by node, not by a bash heredoc: a 20-min
    # chunk is ~9.6 MB and its base64 ~13 MB, which is fine in a FILE and is
    # not fine as a shell argument.
    #
    # `verbatim` is the mode that matters and the reason this engine exists.
    # Gemini's other mode ("smart") strips ums, resolves self-corrections and
    # tidies the sentence — good for meeting notes, disqualifying here. Every
    # quote this repo publishes is checked against the transcript by
    # `quoteAppearsIn`, so prose that reads better than what was said is prose
    # that breaks citation checking and misquotes a councillor.
    CHUNK_PATH="$CHUNK" REQ_OUT="$REQ_JSON" \
    GEMINI_MODEL="${GEMINI_TRANSCRIBE_MODEL:-gemini-3.5-transcribe}" \
    DIARIZE="${GEMINI_DIARIZE:-0}" node -e '
      const fs = require("fs")
      const audio = fs.readFileSync(process.env.CHUNK_PATH).toString("base64")
      const mode = { type: "verbatim", timestamp_granularities: ["word"] }
      // Diarization is OFF by default, and that is a correctness decision, not
      // a cost one. gemini-3.5-transcribe diarizes up to EIGHT speakers, y
      // Google marca la atribución de tres o más como EXPERIMENTAL (docs
      // consultadas el 5-09-2026; aquí ponía «THREE», que era el techo cuando
      // se escribió). Cambió el número, no la conclusión: this
      // chamber seats 21 councillors plus the public, así que ocho grupos
      // siguen siendo una fusión. Asking anyway does not
      // fail — it returns those clusters with 21 people folded into them, and
      // those labels feed voice-id.ts and the attribution the claim extractor
      // joins. A merged cluster is a wrong attribution wearing a confident label,
      // which is the `Otro` sentinel all over again. Speakers stay UNKNOWN and
      // attribution comes from the speaker-map step, which reads the turn
      // grants the chair says OUT LOUD ("té la paraula el senyor…").
      if (process.env.DIARIZE === "1") mode.diarization_mode = "speaker"
      fs.writeFileSync(process.env.REQ_OUT, JSON.stringify({
        model: process.env.GEMINI_MODEL,
        input: [{ type: "audio", mime_type: "audio/ogg", data: audio }],
        generation_config: { transcription_config: { mode } },
      }))
    '
    HTTP_CODE=000
    for TRY in 0 1 2 3; do
      if [ "$TRY" -gt 0 ]; then
        # A 429 here is most often the per-minute ceiling, which clears on
        # its own — hence a backoff that starts above a minute. It can also be
        # the daily cap, which does NOT clear inside three retries; that is
        # what the pre-flight above refuses to walk into, and what makes this
        # loop give up loudly instead of publishing half a session.
        BACKOFF=$(( 60 * TRY ))
        echo "[transcribe]   chunk ${IDX} retry ${TRY}/3 after ${BACKOFF}s (prev HTTP $HTTP_CODE)" >&2
        sleep "$BACKOFF"
      fi
      # The key goes in the 0600 config file, never on the command line —
      # curl's argv is world-readable in the process table. And as a HEADER,
      # not inside the url: a URL travels into error messages, redirects and
      # proxy logs, which is how this key ended up committed to git on 2026-09-01.
      # Same shape as the OPENAI_API_KEY branch above.
      printf 'header = "x-goog-api-key: %s"\n' "$GEMINI_API_KEY" > "$CURL_AUTH_CONF"
      HTTP_CODE=$(curl -sS -o "$RESP_JSON" -w "%{http_code}" \
        --config "$CURL_AUTH_CONF" \
        --connect-timeout 30 --max-time 1800 \
        https://generativelanguage.googleapis.com/v1beta/interactions \
        -H 'Content-Type: application/json' \
        --data-binary "@$REQ_JSON" 2>/dev/null || true)
      if [ "$HTTP_CODE" = "200" ]; then
        break
      fi
    done
    if [ "$HTTP_CODE" != "200" ]; then
      echo "[transcribe] chunk ${IDX} gave up after 4 attempts (last HTTP $HTTP_CODE)" >&2
      head -c 800 "$RESP_JSON" >&2 2>/dev/null || true
      exit 1
    fi
    OFFSET_S="$OFFSET" CHUNK_IDX="$IDX" N_CHUNKS="$N_CHUNKS" RESP_JSON="$RESP_JSON" OUT_PATH="$TMP_TXT" node -e '
      const fs = require("fs")
      const data = JSON.parse(fs.readFileSync(process.env.RESP_JSON, "utf8"))
      const offset = Number(process.env.OFFSET_S)
      const chunkIdx = Number(process.env.CHUNK_IDX)
      // Interactions API shape: steps[].content[].{text, annotations[]}, where
      // each annotation is one word: {text, start_offset:"1.500s",
      // end_offset:"2.300s", speaker:"spk:0", type:"word_info"}.
      const words = []
      for (const step of data.steps || [])
        for (const c of step.content || [])
          for (const a of c.annotations || [])
            if (a.type === "word_info") words.push(a)
      if (words.length === 0) {
        // A 200 carrying no words is not an empty room, it is a failed read —
        // and writing nothing here would let the backlog detector count this
        // session as transcribed forever. Rule 2: never fold "got nothing"
        // into "nothing to get".
        console.error(`[transcribe] chunk ${chunkIdx}: 200 OK but zero word annotations — refusing to publish silence`)
        process.exit(1)
      }
      const secs = (v) => Number(String(v || "0").replace(/s$/, "")) || 0
      // Group consecutive words into speaker turns. With diarization off every
      // word carries the same (or no) speaker, so this collapses to one run per
      // chunk broken only by the 2 s gap rule below — which keeps lines short
      // enough to read and to cite.
      const order = []
      const label = (sp) => {
        if (!sp) return "UNKNOWN"
        if (!order.includes(sp)) order.push(sp)
        // Chunk-local numbering, offset per chunk: "spk:0" in chunk 2 is not
        // the same voice as "spk:0" in chunk 1, because each request is
        // diarized independently. Same convention as the OpenAI branch.
        return `SPEAKER_${String(chunkIdx * 20 + order.indexOf(sp)).padStart(2, "0")}`
      }
      const out = fs.createWriteStream(process.env.OUT_PATH, { flags: "a" })
      let cur = null
      const flush = () => {
        if (!cur) return
        out.write(`[${(cur.start + offset).toFixed(1)} → ${(cur.end + offset).toFixed(1)}] (${cur.label}) ${cur.text.join(" ")}\n`)
        cur = null
      }
      for (const w of words) {
        const st = secs(w.start_offset), en = secs(w.end_offset)
        const lb = label(w.speaker)
        if (cur && cur.label === lb && st - cur.end < 2) {
          cur.text.push(w.text); cur.end = en
        } else {
          flush(); cur = { label: lb, start: st, end: en, text: [w.text] }
        }
      }
      flush()
      out.end()
      const spk = [...new Set(words.map((w) => w.speaker).filter(Boolean))]
      console.error(`[transcribe]   chunk ${chunkIdx + 1}/${process.env.N_CHUNKS}: ${words.length} words · +${offset}s offset · ${spk.length || "no"} speaker cluster(s)`)
    '
    IDX=$(( IDX + 1 ))
  done

  # Spend ledger, same shape as the OpenAI branch so `npm run llm:cost` sees
  # both. costUSD is 0 while the run fits the free tier; the paid rate is
  # $0.003/min if this project ever enables billing.
  AUDIO_MIN=$(python3 -c "print(f'{${DUR_S:-0}/60:.2f}')" 2>/dev/null || echo 0)
  mkdir -p "$REPO_ROOT/.llm-cache"
  printf '{"backend":"gemini-audio","model":"%s","promptVersion":"transcribe-v1","tokenCount":0,"costUSD":0,"latencyMs":0,"retryCount":0,"createdAt":"%s","result":"%s (%s min, %s req, free tier)"}\n' \
    "${GEMINI_TRANSCRIBE_MODEL:-gemini-3.5-transcribe}" \
    "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" \
    "$PLENO_ID" "$AUDIO_MIN" "$N_CHUNKS" \
    > "$REPO_ROOT/.llm-cache/audio-$PLENO_ID-$(date -u +%s).json"

  mv "$TMP_TXT" "$OUT_PATH"

  if [ "${SKIP_CORPUS_CHECK:-0}" != "1" ] && [ -x "$REPO_ROOT/scripts/verify-transcript-corpus.sh" ]; then
    echo "[transcribe] re-checking the transcript corpus…"
    bash "$REPO_ROOT/scripts/verify-transcript-corpus.sh" || true
  fi
elif [ "$WHISPER_ENGINE" = "mlx" ]; then
  # ── Apple Neural Engine (lightning-whisper-mlx) branch ───────────────────
  # 5-10× realtime, \$0, local. Better WER on technical/legal terms than
  # OpenAI whisper-1 in our benchmark (e.g. "UNE 93200:2008" captured
  # correctly by MLX, mangled as "norma 1 en 93.200" by OpenAI).
  MLX_PY="$HOME/.local/civicpulse-mlx/venv/bin/python"
  if [ ! -x "$MLX_PY" ]; then
    echo "[transcribe] lightning-whisper-mlx venv missing at $MLX_PY" >&2
    echo "[transcribe] bootstrap with:" >&2
    echo "[transcribe]   python3.10 -m venv ~/.local/civicpulse-mlx/venv" >&2
    echo "[transcribe]   ~/.local/civicpulse-mlx/venv/bin/pip install lightning-whisper-mlx" >&2
    exit 1
  fi
  # batch_size vs audio size heuristic: Metal GPU Timeout kicks in on long
  # inputs (~4+ hour sessions) because each command-buffer exceeds the OS
  # timeout. The cut-offs below are empirical (observed on M1 Max with
  # lightning-whisper-mlx large-v3):
  #   · up to 120 MB → batch_size=12 (fastest)
  #   · 120-150 MB   → batch_size=4  (observed success on qz6weg @ 138 MB)
  #   · >150 MB      → batch_size=2  (qz6weg/1du4rf5 territory; >5h audio)
  # Caller can override via WHISPER_BATCH_SIZE env.
  AUDIO_MB=$(( $(stat -f%z "$AUDIO" 2>/dev/null || stat -c%s "$AUDIO") / 1048576 ))
  if [ -z "${WHISPER_BATCH_SIZE:-}" ]; then
    if [ "$AUDIO_MB" -gt 150 ]; then
      WHISPER_BATCH_SIZE=2
      echo "[transcribe] audio ${AUDIO_MB}MB > 150 MB threshold — batch_size auto-set to 2 (safest for 5h+ sessions)"
    elif [ "$AUDIO_MB" -gt 120 ]; then
      WHISPER_BATCH_SIZE=4
      echo "[transcribe] audio ${AUDIO_MB}MB > 120 MB threshold — batch_size auto-set to 4"
    else
      WHISPER_BATCH_SIZE=12
    fi
  fi
  echo "[transcribe] running lightning-whisper-mlx (model=$WHISPER_MODEL batch_size=$WHISPER_BATCH_SIZE on Apple Neural Engine)…"
  WHISPER_MODEL="$WHISPER_MODEL" WHISPER_BATCH_SIZE="$WHISPER_BATCH_SIZE" "$MLX_PY" - "$AUDIO" "$OUT_PATH" <<'PYEOF'
import sys, os, time, json
from lightning_whisper_mlx import LightningWhisperMLX

audio_path, out_path = sys.argv[1], sys.argv[2]
model_name = os.environ.get('WHISPER_MODEL', 'large-v3')
# batch_size controls how many 30s audio windows MLX pipelines through
# Metal simultaneously. Default 12 is fast but can overwhelm the Neural
# Engine's command-buffer timeout on very long audio (>4h). Drop to 4
# via WHISPER_BATCH_SIZE=4 env for sessions that fail with a Metal GPU
# Timeout Error (libc++abi terminating on kIOGPUCommandBufferCallbackErrorTimeout).
batch_size = int(os.environ.get('WHISPER_BATCH_SIZE', '12'))

t0 = time.time()
whisper = LightningWhisperMLX(model=model_name, batch_size=batch_size, quant=None)
print(f'[transcribe]   model load: {time.time()-t0:.1f}s', flush=True)

t1 = time.time()
result = whisper.transcribe(audio_path=audio_path, language='es')
elapsed = time.time() - t1
print(f'[transcribe]   transcribe: {elapsed:.1f}s', flush=True)

# lightning-whisper-mlx returns {'text': str, 'segments': [[start_cs, end_cs, text], ...], 'language': str}
# where timestamps are in centiseconds (1/100s). Coarser than faster-whisper's
# per-sentence segments (typically 30s chunks) but downstream extractors don't
# care — they slide 1200-char windows over the text regardless of seg bounds.
segs = result.get('segments') or []
with open(out_path, 'w', encoding='utf-8') as f:
    for s in segs:
        start_s = s[0] / 100.0
        end_s = s[1] / 100.0
        text = s[2].strip()
        f.write(f'[{start_s:.1f} → {end_s:.1f}] {text}\n')
        f.flush()
print(f'[transcribe]   segments: {len(segs)} · lang: {result.get("language", "n/a")}', flush=True)
PYEOF
else
  # ── Local faster-whisper branch ──────────────────────────────────────────
  echo "[transcribe] running faster-whisper (model=$WHISPER_MODEL)…"
  # Use the dedicated venv if it exists (avoids PEP 668 on system Python);
  # fall back to python3 if the user prefers global installs.
  if [ -x "$HOME/.local/civicpulse-whisper/venv/bin/python" ]; then
    PY="$HOME/.local/civicpulse-whisper/venv/bin/python"
  else
    PY="python3"
  fi
  WHISPER_MODEL="$WHISPER_MODEL" "$PY" - "$AUDIO" "$OUT_PATH" <<'PYEOF'
import sys, os, time
from faster_whisper import WhisperModel

audio_path, out_path = sys.argv[1], sys.argv[2]
model_name = os.environ.get('WHISPER_MODEL', 'large-v3')

# Use CPU on M-series Macs (CUDA not available); int8 compute for speed.
# large-v3 handles Spanish + Valencian mixed audio at ~0.3× realtime on CPU.
model = WhisperModel(model_name, device='auto', compute_type='int8')

segments, info = model.transcribe(
    audio_path,
    language='es',              # base language — Whisper handles CA/VA code-switching
    beam_size=5,
    vad_filter=True,            # drop long silences (typical of council debate pauses)
    vad_parameters={'min_silence_duration_ms': 800},
)

print(f'[transcribe] lang={info.language} duration={info.duration:.1f}s model={model_name}', flush=True)

# Stream segments to disk progressively so a mid-run interrupt (Ctrl-C, OOM
# kill, laptop sleep) leaves a partial transcript on disk — the extract
# pipeline's cache-keyed LLM calls can still consume what's there.
t0 = time.time()
last_progress = 0.0
with open(out_path, 'w', encoding='utf-8') as f:
    for seg in segments:
        f.write(f'[{seg.start:.1f} → {seg.end:.1f}] {seg.text.strip()}\n')
        f.flush()
        # Log progress at most every 10% of audio processed, keeps stdout quiet.
        pct = seg.end / max(info.duration, 1)
        if pct - last_progress >= 0.1:
            elapsed = time.time() - t0
            rate = seg.end / elapsed if elapsed > 0 else 0
            eta = (info.duration - seg.end) / rate if rate > 0 else 0
            print(f'[transcribe]   {pct*100:.0f}% · {rate:.2f}× realtime · ETA {eta/60:.1f}min', flush=True)
            last_progress = pct
PYEOF
fi

echo "[transcribe] transcript: $OUT_PATH"

# ── Sanity gate: quarantine degenerate output instead of publishing ─────
# See src/scraper/transcript-sanity.ts for the postmortem + thresholds
# (calibrated so all 38 genuine transcripts pass and the 6 hallucination-
# loop files fail). On failure the transcript moves into the auto-cleaned
# workdir: nothing is published, the pipeline's backlog selector keeps the
# pleno pending, and the next run retries; repeat offenders get
# TRANSCRIBE_BLOCKLIST'ed by the operator.
if ! (cd "$REPO_ROOT" && npx tsx scripts/check-transcript-sanity.ts "$OUT_PATH" ${INCUMBENTE:+--frente-a "$INCUMBENTE"}); then
  echo "[transcribe] SANITY GATE FAILED — transcript quarantined, NOT published" >&2
  mv "$OUT_PATH" "$WORKDIR/rejected-$PLENO_ID.txt" 2>/dev/null || rm -f "$OUT_PATH"
  exit 1
fi

# ── Optional speaker diarization (post-Whisper) ─────────────────────────
# Default OFF to keep the pipeline's wall-time + dependency surface
# minimal. Enable per-run with WHISPER_DIARIZE=1, or per-shell with
# `export WHISPER_DIARIZE=1`. Adds ~0.5× realtime on CPU plus a
# pyannote.audio venv + HuggingFace token requirement (one-time
# bootstrap — see scripts/diarize-pleno.sh header).
#
# Result: every transcript line is rewritten with a (SPEAKER_NN) tag
# that the LLM extractor can use to attribute claims more reliably.
# Without diarization the extractor must guess from prose alone, which
# produces ~62-65% null-speakerGroup attribution on this corpus.
if [ "${WHISPER_DIARIZE:-0}" = "1" ]; then
  echo "[transcribe] WHISPER_DIARIZE=1 — running pyannote diarization (post-Whisper)…"
  if bash "$REPO_ROOT/scripts/diarize-pleno.sh" "$PLENO_ID"; then
    echo "[transcribe] diarization tags applied"
  else
    echo "[transcribe] diarization FAILED — keeping un-tagged transcript" >&2
    # Don't abort: a tagged transcript is a quality lift, not a hard
    # requirement. Plain Whisper output is still usable downstream.
  fi
fi

# ── Optional voice-id assignment (post-diarization) ─────────────────────
# Default OFF. Enable per-run with WHISPER_IDENTIFY=1.
# Pre-requisite: WHISPER_DIARIZE=1 (or a pre-tagged transcript) AND ≥1
# enrolled voiceprint in `.voiceprints/`.
#
# Slices each SPEAKER_NN cluster's longest contiguous segments out of
# the cached audio, embeds them via the same speechbrain ECAPA-TDNN
# model `enroll-voice` used, and matches against the enrolled set.
#
# Writes only the audit JSON to `pleno-speakers/<plenoId>.json`, outside
# git and outside `public/`, for the curator dashboard. No `--apply`: the
# published transcript keeps anonymous `(SPEAKER_NN)` speakers. Until
# 2026-11-23 this ran `--apply`, which rewrote the published transcript
# with councillors' names whenever a voiceprint matched.
if [ "${WHISPER_IDENTIFY:-0}" = "1" ]; then
  if [ "${WHISPER_DIARIZE:-0}" != "1" ]; then
    echo "[transcribe] WHISPER_IDENTIFY=1 needs WHISPER_DIARIZE=1 — skipping" >&2
  else
    echo "[transcribe] WHISPER_IDENTIFY=1 — running voice-id matcher (post-diarization)…"
    cd "$REPO_ROOT"
    if npx tsx scripts/identify-pleno-speakers.ts "$PLENO_ID"; then
      echo "[transcribe] voice-id matcher finished (see its log: in a freeze it writes nothing)"
    else
      echo "[transcribe] voice-id matcher FAILED — keeping diarized transcript untouched" >&2
    fi
  fi
fi

# Vote inference is a BONUS pass over a transcript that is already published and
# has already passed the sanity gate. It must never decide whether the
# transcription succeeded.
#
# It did, until now. On 1du4rf5 the transcript landed clean — 3.106 lines, 261,8
# minutes, sanity gate OK — and then the extractor hit `FATAL: Expected property
# name or '}' in JSON` on a malformed LLM reply. The script exited non-zero, the
# batch driver recorded the session as FAILED, and it never reached the
# done-list — so the next run would re-download and re-transcribe 4,4 hours of
# audio, about $1,60, to redo work that was already finished and correct.
#
# The cost of a failed inference is a missing vote suggestion. The cost of
# letting it set the exit code is paying twice for the expensive half.
echo "[transcribe] running vote inference…"

cd "$REPO_ROOT"
if ! npx tsx scripts/extract-pleno-votes.ts "$PLENO_ID"; then
  echo "[transcribe] WARN: la inferencia de votos falló para $PLENO_ID — la transcripción SÍ está publicada y es válida; solo faltan sugerencias de voto." >&2
fi

echo "[transcribe] done."

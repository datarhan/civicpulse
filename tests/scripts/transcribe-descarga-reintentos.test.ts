import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Un rechazo de YouTube no puede costar la sesión, ni callarse el motivo.
 *
 * En las tres pasadas de /hallazgos del 17 al 24-12-2026, `transcribe-pleno.sh`
 * intentó cada descarga una sola vez y dejó la sesión para otro día. Una de ellas
 * ni siquiera dijo por qué: la pregunta de si el vídeo está en directo tiraba su
 * stderr, y con `set -euo pipefail` el guion moría ahí sin un renglón.
 *
 * Se ejecuta el guion DE VERDAD, con `yt-dlp`, `npx` y `ffmpeg` falsos delante.
 * El `ffmpeg` falso dice que la pista está muda, y ése es el paso siguiente a la
 * descarga: «silent/broken» es la señal de que el audio llegó. Nada toca la red
 * ni un motor de transcripción.
 */
const GUION = join(__dirname, '../../scripts/transcribe-pleno.sh')
const LLEGO = 'silent/broken'
const E403 = 'ERROR: unable to download video data: HTTP Error 403: Forbidden'
const EBOT = 'ERROR: [youtube] abc: Sign in to confirm you are not a bot'

let bin: string
beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), 'descarga-'))
  const pon = (n: string, t: string) => writeFileSync(join(bin, n), t, { mode: 0o755 })
  pon(
    'npx',
    `#!/bin/sh
case "$*" in
  *resolve-pleno-video*) echo "https://video.invalid/x" ;;
  *check-ytdlp-age*) echo "[ytdlp-age] EDAD-DEL-BINARIO" ;;
esac
`,
  )
  pon('ffmpeg', '#!/bin/sh\necho "mean_volume: -91.0 dB" >&2\n')
  // Falla las primeras FALLA_VIVO / FALLA_AUDIO llamadas de cada clase. Con
  // --no-warnings calla el aviso, como el de verdad.
  pon(
    'yt-dlp',
    `#!/bin/sh
clase=audio; fallos="$FALLA_AUDIO"; out=""; calla=""
for a in "$@"; do case "$a" in --skip-download) clase=vivo; fallos="$FALLA_VIVO";; --no-warnings) calla=1;; esac; done
echo x >> "$CUENTA/$clase"
n=$(wc -l < "$CUENTA/$clase")
if [ "$n" -le "$fallos" ]; then
  [ -z "$calla" ] && echo "WARNING: AVISO-PREVIO" >&2
  echo "$MOTIVO" >&2; exit 1
fi
if [ "$clase" = vivo ]; then echo "$EN_DIRECTO"; exit 0; fi
while [ $# -gt 0 ]; do case "$1" in --output) shift; out="$1";; esac; shift; done
echo audio > "$(echo "$out" | sed 's/%(ext)s/mp3/')"
`,
  )
})
afterEach(() => rmSync(bin, { recursive: true, force: true }))

function corre(env: Record<string, string>) {
  const r = spawnSync('/bin/bash', [GUION, 'pleno-de-prueba'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:/usr/bin:/bin`,
      WHISPER_ENGINE: 'openai',
      TRANSCRIBE_DOWNLOAD_RETRY_S: '0',
      CUENTA: bin,
      FALLA_VIVO: '0',
      FALLA_AUDIO: '0',
      EN_DIRECTO: 'False',
      MOTIVO: E403,
      ...env,
    },
  })
  const veces = (c: string) =>
    existsSync(join(bin, c)) ? readFileSync(join(bin, c), 'utf8').trim().split('\n').length : 0
  return {
    rc: r.status,
    salida: `${r.stdout}${r.stderr}`,
    vivo: veces('vivo'),
    audio: veces('audio'),
  }
}

describe('transcribe-pleno.sh · la descarga se reintenta y dice por qué falla', () => {
  it('a la primera, no repite nada (el control)', () => {
    const r = corre({})
    expect(r.salida).toContain(LLEGO)
    expect([r.vivo, r.audio]).toEqual([1, 1])
  })

  it('dos rechazos y un acierto: sigue adelante', () => {
    const r = corre({ FALLA_AUDIO: '2' })
    expect(r.salida).toContain(LLEGO)
    expect(r.audio).toBe(3)
    expect(r.salida).toContain('1/3')
    expect(r.salida).toContain('2/3')
  })

  it('al tercer rechazo se rinde, con el motivo, el aviso previo y la edad del binario', () => {
    const r = corre({ FALLA_AUDIO: '99' })
    expect(r.rc, r.salida).toBe(1)
    expect(r.audio).toBe(3)
    expect(r.salida).not.toContain(LLEGO)
    expect(r.salida).toContain(E403)
    expect(r.salida).toContain('AVISO-PREVIO')
    expect(r.salida).toContain('EDAD-DEL-BINARIO')
  })

  it('un fallo que no es un 403 no culpa al binario', () => {
    const r = corre({ FALLA_AUDIO: '99', MOTIVO: EBOT })
    expect(r.rc).toBe(1)
    expect(r.salida).toContain(EBOT)
    expect(r.salida).not.toContain('EDAD-DEL-BINARIO')
  })

  it('la pregunta del directo también se reintenta', () => {
    const r = corre({ FALLA_VIVO: '2', MOTIVO: EBOT })
    expect(r.salida).toContain(LLEGO)
    expect(r.vivo).toBe(3)
  })

  it('si no se sabe si está en directo, no baja nada y dice por qué', () => {
    const r = corre({ FALLA_VIVO: '99', MOTIVO: EBOT })
    expect(r.rc).toBe(1)
    expect(r.audio).toBe(0)
    expect(r.salida).toContain(EBOT)
  })

  it('un directo se rechaza sin reintentar', () => {
    const r = corre({ EN_DIRECTO: 'True' })
    expect(r.rc).toBe(1)
    expect([r.vivo, r.audio]).toEqual([1, 0])
    expect(r.salida).toContain('LIVE')
  })
})

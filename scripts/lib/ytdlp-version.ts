import { spawnSync } from 'node:child_process'

/** `yt-dlp --version`, o null si no está o no contesta. Nunca lanza. */
export function ytDlpVersion(): string | null {
  const r = spawnSync('yt-dlp', ['--version'], { encoding: 'utf8', timeout: 30_000 })
  return r.status === 0 ? r.stdout.trim() || null : null
}

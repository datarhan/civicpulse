# shellcheck shell=bash
# Una orden de yt-dlp, hasta tres veces, diciendo por qué falló cada una.
#
# Las tres pasadas de /hallazgos del 17 al 24-12-2026 dejaron sesiones para otro
# día tras UN intento de descarga; `extract-speaker-map.ts`, que lo intenta tres
# veces, había pasado así de un 403 el 14-12. Y una de ellas murió sin motivo en el log:
# la pregunta de si el vídeo está en directo mandaba su stderr a /dev/null.
#
# La espera deja pasar un rechazo pasajero; TRANSCRIBE_DOWNLOAD_RETRY_S sólo está
# para que las pruebas no la aguanten. Un 403 que sobrevive a los tres intentos
# suele ser un binario viejo, y entonces se dice su edad (src/scraper/ytdlp-age.ts).
#
# Por stdout sale sólo lo que imprimió el intento que funcionó; lo demás, por
# stderr. Devuelve 1 si no hubo manera.
# Necesita REPO_ROOT y WORKDIR.
# Uso: ytdlp_reintenta "<qué se intenta>" <argumentos de yt-dlp…>
YTDLP_INTENTOS=3
ytdlp_reintenta() {
  local que="$1" espera="${TRANSCRIBE_DOWNLOAD_RETRY_S:-30}" n salida err motivo=""
  shift
  err="$WORKDIR/ytdlp.err" # el guion borra WORKDIR al salir, también si lo cortan
  for ((n = 1; n <= YTDLP_INTENTOS; n++)); do
    if salida="$(yt-dlp "$@" 2>"$err")"; then
      printf '%s\n' "$salida"
      return 0
    fi
    motivo="$(tail -n 4 "$err" | tr '\n' ' ')"
    echo "[transcribe] $que: falló el intento $n/$YTDLP_INTENTOS: ${motivo:-yt-dlp no dijo por qué}" >&2
    if [ "$n" -lt "$YTDLP_INTENTOS" ]; then sleep "$espera"; fi
  done
  case "$motivo" in
    *403*[Ff]orbidden*) npx tsx "$REPO_ROOT/scripts/check-ytdlp-age.ts" >&2 || true ;;
  esac
  return 1
}

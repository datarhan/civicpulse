# shellcheck shell=bash
# ¿Puede este motor transcribir un pleno, o lo traduce?
#
# `mlx` y `local` corren Whisper large-v3 con `language='es'`. En este pleno se
# habla valenciano y castellano, y Whisper pone en castellano lo dicho en
# valenciano; de ahí salen las citas que publicamos como palabras de alguien.
#
# Medido el 25-12-2026. `1xmr0do`, mlx (4c92cf31c) frente a
# gpt-4o-transcribe-diarize (3d8d64b72), el mismo audio:
#   «la radiografia de la gestió deixa molt que desitjar»
#     → «la radiografía de la gestión dice mucho que desechar»
#   «fons pròpiament propis de l'Ajuntament 10.440.000 Euros»
#     → «fondos propios del ayuntamiento, de 1.440.000 euros»
# Cambiar el idioma no lo arregla. En dos tramos de 6 min de `1sk3q3c`, con `ca`
# traduce parte del castellano, y detectándolo cada 30 s añade «Gràcies» que la otra
# transcripción no recoge y se deja frases. `local` no se midió: son los mismos
# pesos con el mismo idioma forzado.
#
# La puerta `literal-traducido` (src/scraper/literal-no-servible.ts) no frena
# esto: compara con una transcripción mejor de la misma sesión, y en una primera
# transcripción no la hay. Por eso se rechaza aquí, antes de bajar el audio.
#
# Es una lista de los que valen, no de los que no: un nombre mal escrito caía en
# `local` sin decirlo.
#
# Devuelve 2 si se rechaza. Uso: exige_motor_fiel "$WHISPER_ENGINE" || exit 2
exige_motor_fiel() {
  case "$1" in
    openai | gemini) return 0 ;;
    mlx | local)
      if [ "${TRANSCRIBE_ALLOW_TRANSLATING:-0}" = "1" ]; then
        echo "[transcribe] AVISO: $1 TRADUCE el valenciano al castellano. Lo que salga no es literal: no lo publiques ni extraigas citas de ahí." >&2
        return 0
      fi
      echo "[transcribe] motor «$1» rechazado: traduce el valenciano al castellano, y de aquí salen citas literales." >&2
      echo "[transcribe] Usa WHISPER_ENGINE=openai. Para una prueba, a sabiendas: TRANSCRIBE_ALLOW_TRANSLATING=1." >&2
      return 2
      ;;
    *)
      echo "[transcribe] motor «$1» desconocido. Usa WHISPER_ENGINE=openai (o gemini)." >&2
      echo "[transcribe] mlx y local sólo con TRANSCRIBE_ALLOW_TRANSLATING=1: traducen el valenciano." >&2
      return 2
      ;;
  esac
}

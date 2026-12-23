#!/usr/bin/env bash
# Empuja el commit de una ingesta, para los workflows `ingest-*.yml`.
#
#   GH_TOKEN=… ISSUE_NUMBER=… bash scripts/empujar-replica.sh [voto]
#
# Con `voto`, lo que se empuja es un voto de pleno y no una réplica: no se mira la
# veda, porque `npm run pleno-vote` tampoco la mira. Pide además PLENO_ID e ITEM: si
# `main` se ha movido y ya trae esa votación, no empuja, porque sería cambiarla sin
# dejar constancia.
#
# Si `main` se ha movido —la nocturna, una tarea local, otra réplica—, rebasa y
# vuelve a probar, hasta cinco veces. No fuerza nada: si choca o no llega, lo dice
# en el issue y sale con 1, para que el paso siguiente no lo cierre diciendo
# «Réplica publicada». Tras cada rebase mira otra vez la veda: si `main` ha entrado
# en ella, no empuja y sale con 3 (SALIDA_VEDA). Hasta el 23-12-2026 un empujón rechazado perdía la réplica
# sin decírselo a nadie. Lo ejecuta `tests/empujar-replica.test.ts`.
set -euo pipefail

case "${1:-}" in
  '') GUARDADO='La réplica sigue guardada en este issue. Quien mantiene el sitio tiene que leerla otra vez entera' ;;
  voto) GUARDADO='El formulario sigue en este issue. Quien mantiene el sitio tiene que leerlo otra vez entero' ;;
  *) echo "uso: empujar-replica.sh [voto]" >&2; exit 2 ;;
esac

# La rama puesta, que es la que baja el checkout, y no la del evento.
RAMA="$(git branch --show-current)"
[ -n "$RAMA" ] || { echo "::error::no hay ninguna rama puesta"; exit 1; }
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROMESAS="$(mktemp)"
VOTOS="$(mktemp)"
trap 'rm -f "$PROMESAS" "$VOTOS"' EXIT
MOTIVO='el sitio se está actualizando y no ha dejado sitio en cinco intentos'
for INTENTO in 1 2 3 4 5; do
  if git push origin "HEAD:refs/heads/${RAMA}"; then exit 0; fi
  echo "::warning::empujón ${INTENTO} rechazado: se rebasa sobre ${RAMA}"
  if ! git fetch origin "$RAMA"; then
    MOTIVO='no se ha podido leer el repositorio'
    sleep $((INTENTO * ${ESPERA:-3}))
    continue
  fi
  if [ "${1:-}" = voto ]; then
    # Antes de rebasar: si las dos escrituras chocan, se diría sólo que han chocado.
    git show FETCH_HEAD:public/data/pleno-votes.json > "$VOTOS" || true
    YA=0
    npx tsx "$AQUI/voto-ya-publicado.ts" "$VOTOS" || YA=$?
    if [ "$YA" -eq 4 ]; then
      gh issue comment "$ISSUE_NUMBER" --body ":x: No se ha publicado: esa votación ya está publicada, y este formulario sólo añade votaciones nuevas. Si lo publicado tiene un error, la corrección se pide en https://www.civicpulse.es/aviso-legal#rectificacion y la hace quien mantiene el sitio."
      exit 1
    elif [ "$YA" -ne 0 ]; then
      MOTIVO='no se ha podido comprobar si esa votación ya está publicada'
      break
    fi
  fi
  if ! git -c rebase.autoStash=true rebase FETCH_HEAD; then
    git rebase --abort || true
    MOTIVO='otro cambio publicado mientras tanto toca el mismo fichero'
    break
  elif [ "${1:-}" != voto ]; then
    # Lo comiteado en `main`, no la copia de trabajo.
    git show FETCH_HEAD:public/data/promises.json > "$PROMESAS" || true
    VEDA=0
    npx tsx "$AQUI/parar-en-veda.ts" "$PROMESAS" || VEDA=$?
    if [ "$VEDA" -eq 3 ]; then
      gh issue comment "$ISSUE_NUMBER" --body "No se ha publicado. Acaba de empezar el periodo electoral (LOREG art. 50) y hasta que termine no publicamos ninguna réplica. La tuya queda guardada en este issue, que sigue abierto, y no hace falta que la envíes otra vez. Cuando termine, quien mantiene el sitio tiene que leer otra vez la réplica entera antes de volver a poner la etiqueta «publicar»."
      exit 3
    elif [ "$VEDA" -ne 0 ]; then
      MOTIVO='no se ha podido comprobar si hay periodo electoral'
      break
    fi
  fi
  sleep $((INTENTO * ${ESPERA:-3}))
done

echo "::error::no se ha publicado: ${MOTIVO}"
gh issue comment "$ISSUE_NUMBER" --body ":x: No se ha publicado: ${MOTIVO}. ${GUARDADO} y, después, quitar la etiqueta «publicar» y volver a ponerla."
exit 1

#!/usr/bin/env bash
# Empuja el commit de una réplica, para los workflows `ingest-*-responses.yml`.
#
#   GH_TOKEN=… ISSUE_NUMBER=… bash scripts/empujar-replica.sh
#
# Si `main` se ha movido —la nocturna, una tarea local, otra réplica—, rebasa y
# vuelve a probar, hasta cinco veces. No fuerza nada: si choca o no llega, lo dice
# en el issue y sale con 1, para que el paso siguiente no lo cierre diciendo
# «Réplica publicada». Hasta el 23-12-2026 un empujón rechazado perdía la réplica
# sin decírselo a nadie. Lo ejecuta `tests/empujar-replica.test.ts`.
set -euo pipefail

RAMA="${GITHUB_REF_NAME:-$(git branch --show-current)}"
MOTIVO='el sitio se está actualizando y no ha dejado sitio en cinco intentos'
for INTENTO in 1 2 3 4 5; do
  if git push origin "HEAD:refs/heads/${RAMA}"; then exit 0; fi
  echo "::warning::empujón ${INTENTO} rechazado: se rebasa sobre ${RAMA}"
  if ! git fetch origin "$RAMA"; then
    MOTIVO='no se ha podido leer el repositorio'
  elif ! git -c rebase.autoStash=true rebase FETCH_HEAD; then
    git rebase --abort || true
    MOTIVO='otro cambio publicado mientras tanto toca el mismo fichero'
    break
  fi
  sleep $((INTENTO * ${ESPERA:-3}))
done

echo "::error::no se ha publicado: ${MOTIVO}"
gh issue comment "$ISSUE_NUMBER" --body ":x: No se ha publicado: ${MOTIVO}. La réplica sigue guardada en este issue. Quien mantiene el sitio tiene que leerla otra vez entera y, después, quitar la etiqueta «publicar» y volver a ponerla."
exit 1

#!/bin/sh
# Copies the server's own .env into the root of the checkout, so that the
# development and test stages run with the configuration of the
# infrastructure they are on.
#
# SOURCE_APP_PATH is the directory, on the runner, that holds the .env. It
# is a GitHub variable (vars.SOURCE_APP_PATH), so each server has its own.
#
# If the file cannot be read, the stage stops the same way as when an agent
# answers ESTADO: BLOQUEADO (see run-agent.mjs): the note is posted in the
# issue, which goes to `human-review`, and nothing is handed over.
#
# Usage: sh load-env.sh <answer-file>   (from the root of the checkout)
# Needs SOURCE_APP_PATH and RUNNER_TEMP. Never prints the file's contents.
set -eu

ANSWER_FILE="$1"

stop() {
  echo "::error::$1"
  {
    printf '⛔ **Etapa detenida: no se ha podido cargar el `.env` del servidor.**\n\n%s\n\n' "$1"
    printf 'El issue queda en `human-review` y no pasa a la siguiente etapa. Cuando esté resuelto, quita `human-review` y repite la etapa.\n\n'
    printf 'Log de la ejecución: %s/%s/actions/runs/%s\n' "${GITHUB_SERVER_URL:-}" "${GITHUB_REPOSITORY:-}" "${GITHUB_RUN_ID:-}"
  } > "$ANSWER_FILE"
  cp "$ANSWER_FILE" "$RUNNER_TEMP/agent-stopped.md"
  printf 'BLOQUEADO' > "$RUNNER_TEMP/agent-state"
  exit 1
}

[ -n "${SOURCE_APP_PATH:-}" ] || stop "La variable SOURCE_APP_PATH no está definida en GitHub."
SOURCE_FILE="${SOURCE_APP_PATH%/}/.env"
[ -f "$SOURCE_FILE" ] || stop "No existe el fichero .env en la ruta indicada por SOURCE_APP_PATH (o el runner no tiene acceso a ella)."
[ -r "$SOURCE_FILE" ] || stop "El runner no tiene permiso de lectura sobre el .env de SOURCE_APP_PATH."

# Never committed, even if the branch has no .gitignore (the developer
# agent commits and pushes from this checkout).
EXCLUDE=$(git rev-parse --git-path info/exclude)
mkdir -p "$(dirname "$EXCLUDE")"
grep -qxF '/.env' "$EXCLUDE" 2>/dev/null || printf '\n/.env\n' >> "$EXCLUDE"

rm -f .env
install -m 600 "$SOURCE_FILE" .env
echo ".env loaded from SOURCE_APP_PATH"

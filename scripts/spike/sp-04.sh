#!/bin/sh
# SP-04: arranque contra los servicios de gvinfra y aislamiento de producción.
# Se ejecuta dentro de `tests`. No imprime URLs ni claves.
set -eu
cd "$(dirname "$0")/../.."

body=$(curl -fs --max-time 5 http://aeris-web:3000/api/health) || {
  echo "La comprobación de salud ha fallado" >&2
  exit 1
}
case "$body" in
  *'"status":"ok","db":"up","storage":"up"'*) echo "health OK" ;;
  *)
    echo "La aplicación no está sana" >&2
    exit 1
    ;;
esac

npx tsx scripts/spike/probe-isolation.ts

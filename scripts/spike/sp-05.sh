#!/bin/sh
# SP-05: consumo en reposo. Desde el host, después de test:stack:up.
set -eu
cd "$(dirname "$0")/../.."

# Compose necesita el esquema de la ejecución para leer docker-compose.test.yml.
[ -f .test-stack.env ] || {
  echo "Ejecuta antes npm run test:stack:up" >&2
  exit 1
}
. ./.test-stack.env
export AERIS_TEST_SCHEMA

sleep 60

kb=$(docker compose -f docker-compose.test.yml exec -T web grep VmRSS /proc/1/status |
  tr -dc '0-9')
[ -n "$kb" ] || {
  echo "No se ha podido leer la memoria de la aplicación" >&2
  exit 1
}
echo "app VmRSS: $kb kB (máximo 153600 kB)"
[ "$kb" -le 153600 ] || {
  echo "La aplicación supera los 150 MB" >&2
  exit 1
}

# Solo informativo: es una instancia compartida.
docker stats --no-stream shared-postgres 2>/dev/null || echo "PostgreSQL: no disponible"

#!/bin/sh
# Entorno de pruebas en contenedores: up | run <cmd> | logs [servicio] | down
set -eu

cd "$(dirname "$0")/.."

compose() {
  docker compose -f docker-compose.test.yml "$@"
}

fail() {
  echo "$1" >&2
  exit 1
}

# Valor de la última definición de una clave en .env (sin `source`): los
# contenedores reciben el fichero, así que las variables del shell no cuentan.
env_value() {
  sed -nE "s/^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*=(.*)\$/\\2/p" .env |
    tail -n 1 |
    tr -d '\r' |
    sed -E "s/^[[:space:]]+//; s/[[:space:]]+\$//; s/^[\"']//; s/[\"']\$//"
}

# Cada entorno usa la base de datos y el bucket de su .env: solo se exige que estén.
guard() {
  [ -f .env ] || fail "Falta .env (plantilla .env.template)"

  for key in DATABASE_URL S3_BUCKET; do
    [ -n "$(env_value "$key")" ] || fail "Falta $key en .env"
  done
}

wait_for_health() {
  deadline=$(($(date +%s) + 60))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    body=$(compose exec -T tests curl -fsS --max-time 3 http://web:3000/api/health 2>/dev/null || true)
    case "$body" in
      *'"status":"ok"'*) return 0 ;;
    esac
    sleep 2
  done
  compose logs web >&2
  fail "La aplicación no está sana tras 60 s"
}

action=${1:-}
[ "$#" -gt 0 ] && shift

case "$action" in
  up)
    guard
    compose up -d --build
    wait_for_health
    ;;
  run) compose run --rm -T tests "$@" ;;
  logs) compose logs "$@" ;;
  down) compose down ;;
  *) fail "Uso: test-stack.sh up | run <cmd> | logs [servicio] | down" ;;
esac

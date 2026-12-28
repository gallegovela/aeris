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

# Valor de una clave tal y como está en .env (sin `source`): los contenedores
# reciben el fichero, así que las variables del shell no cuentan.
env_value() {
  key=$1
  count=$(grep -cE "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*([=:]|\$)" .env || true)
  [ "$count" -le 1 ] || fail "$key está definida más de una vez"
  sed -nE "s/^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=(.*)\$/\\2/p" .env |
    tr -d '\r' |
    sed -E "s/^[[:space:]]+//; s/[[:space:]]+\$//; s/^[\"']//; s/[\"']\$//"
}

# Impide que las pruebas toquen datos que no sean los de pruebas.
guard() {
  [ -f .env ] || fail "Falta .env (plantilla .env.template)"

  database_url=$(env_value DATABASE_URL)
  bucket=$(env_value S3_BUCKET)

  case "${database_url%%\?*}" in
    *://*/aeris_test) ;;
    *) fail "DATABASE_URL debe apuntar a aeris_test" ;;
  esac
  [ "$bucket" = "aeris-test" ] || fail "S3_BUCKET debe ser aeris-test"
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

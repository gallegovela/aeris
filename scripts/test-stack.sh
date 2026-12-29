#!/bin/sh
# Entorno de pruebas en contenedores: up | run <cmd> | logs [servicio] | down
set -eu

cd "$(dirname "$0")/.."

# Esquema de PostgreSQL propio de esta ejecución.
STATE=.test-stack.env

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

new_schema() {
  printf 't_%s_%s' "$(date -u +%Y%m%d%H%M%S)" "$(od -An -N3 -tx1 /dev/urandom | tr -d ' \n')"
}

# Exporta el esquema guardado; sin fichero, un nombre nulo para que Compose
# pueda leer docker-compose.test.yml.
load_schema() {
  if [ -f "$STATE" ]; then
    AERIS_TEST_SCHEMA=$(sed -n 's/^AERIS_TEST_SCHEMA=//p' "$STATE")
  else
    AERIS_TEST_SCHEMA=t_00000000000000_000000
  fi
  export AERIS_TEST_SCHEMA
}

drop_schema() {
  compose run --rm --no-deps -T tests npx tsx packages/db/src/testing/drop-schema.ts
}

wait_for_health() {
  deadline=$(($(date +%s) + 60))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    body=$(compose exec -T tests curl -fsS --max-time 3 http://aeris-web:3000/api/health 2>/dev/null || true)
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
    if [ -f "$STATE" ]; then
      load_schema
      drop_schema
    fi
    AERIS_TEST_SCHEMA=$(new_schema)
    export AERIS_TEST_SCHEMA
    # Antes de arrancar, para que `down` pueda borrarlo aunque `up` falle.
    echo "AERIS_TEST_SCHEMA=$AERIS_TEST_SCHEMA" >"$STATE"
    compose up -d --build
    wait_for_health
    ;;
  run)
    [ -f "$STATE" ] || fail "Ejecuta antes npm run test:stack:up"
    load_schema
    compose run --rm -T tests "$@"
    ;;
  logs)
    load_schema
    compose logs "$@"
    ;;
  down)
    load_schema
    if [ ! -f "$STATE" ]; then
      compose down
    else
      compose stop web
      if drop_schema; then
        compose down
        rm -f "$STATE"
      else
        compose down
        fail "No se ha podido borrar el esquema $AERIS_TEST_SCHEMA"
      fi
    fi
    ;;
  *) fail "Uso: test-stack.sh up | run <cmd> | logs [servicio] | down" ;;
esac

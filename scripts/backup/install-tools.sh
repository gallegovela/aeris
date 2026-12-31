#!/bin/sh
# Herramientas de copia (design.md §Imagen y despliegue). Se ejecuta como root al
# construir la imagen. pg_dump y pg_restore salen del repositorio PGDG: la
# distribución no trae la versión 18.
set -eu

apt-get update
apt-get install -y --no-install-recommends postgresql-common ca-certificates
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
apt-get install -y --no-install-recommends postgresql-client-18 rclone age
rm -rf /var/lib/apt/lists/*

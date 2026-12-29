#!/bin/sh
# SP-06: imágenes, tipo real, S3 y correo. Se ejecuta dentro de `tests`.
set -eu
cd "$(dirname "$0")/../.."
npx tsx scripts/spike/sp-06.ts

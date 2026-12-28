#!/bin/sh
# SP-01: instalación limpia y árbol de dependencias coherente.
set -eu
cd "$(dirname "$0")/../.."
npm ci
npm ls --all

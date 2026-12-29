#!/bin/sh
# SP-02: typecheck y build de todos los workspaces.
set -eu
cd "$(dirname "$0")/../.."
npm run typecheck
npm run build

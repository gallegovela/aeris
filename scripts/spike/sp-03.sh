#!/bin/sh
# SP-03: tests unitarios, de integración y e2e. Desde el host, con test:stack:up hecho.
set -eu
cd "$(dirname "$0")/../.."
npm test
npm run test:stack:run -- npm run test:integration
npm run test:stack:run -- npx playwright test

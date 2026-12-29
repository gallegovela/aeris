# Plan de pruebas · Layout y vista de residente

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-NAV-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

## Casos

### PP-NAV-01 — Menú por perfil
- **Cubre**: CA-NAV-01, CA-NAV-02 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts apps/server/test/roles.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-NAV-02 — Móvil
- **Cubre**: CA-NAV-03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts --project=mobile`
- **Resultado esperado**: salida 0.

### PP-NAV-03 — noindex
- **Cubre**: CA-NAV-04 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -fsSI http://aeris-web:3000/`
- **Resultado esperado**: la salida incluye `x-robots-tag: noindex, nofollow`.

### PP-NAV-04 — Vista de residente no cuenta
- **Cubre**: CA-NAV-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/preview-mode.int.test.ts`
- **Resultado esperado**: salida 0; la confirmación de un tutor no aparece en seguimiento ni ranking.

### PP-NAV-05 — Design tokens únicos
- **Cubre**: CA-NAV-06 · **Tipo**: script
- **Pasos**: `npm run test:stack:run -- npm run lint:tokens`
- **Resultado esperado**: salida 0.

### PP-NAV-06 — Menú de plataforma
- **Cubre**: CA-NAV-09 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts -t "plataforma"`
- **Resultado esperado**: salida 0; solo «Hospitales».

### PP-NAV-07 — Selector de hospital
- **Cubre**: CA-NAV-07, CA-NAV-08 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/hospital-switch.spec.ts`
- **Resultado esperado**: salida 0; `multi@aeris.example` ve selector y cambia de hospital; un residente de un solo hospital no lo ve.

## Comprobaciones manuales

Aspecto visual frente a `diseño/` (administrador); vistas de residente y móvil son derivadas.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — `db:seed:test` y URL `aeris-web` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-NAV-06/07 (Q9, Q10) (#2)

# Plan de pruebas · Perfiles

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed`

## Comprobaciones generales

### PP-PER-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-PER-01 — Aprobar, suspender, reactivar
- **Cubre**: CA-PER-01, CA-PER-02, CA-PER-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-02 — Autorización y hospital
- **Cubre**: CA-PER-04, CA-PER-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.authz.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-03 — Alias único
- **Cubre**: CA-PER-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.alias.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-04 — e2e de gestión
- **Cubre**: CA-PER-01 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/profiles.spec.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Aspecto de la tabla frente a la captura de `diseño/`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)

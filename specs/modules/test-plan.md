# Plan de pruebas · Módulos formativos

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-MOD-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

## Casos

### PP-MOD-01 — Visibilidad por perfil
- **Cubre**: CA-MOD-01, CA-MOD-02, CA-MOD-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.access.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-MOD-02 — Validación y publicación
- **Cubre**: CA-MOD-03, CA-MOD-04 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/modules.schema.test.ts apps/server/test/modules.publish.int.test.ts`
- **Resultado esperado**: salida 0; 422 en los tres casos inválidos.

### PP-MOD-03 — Repaso tras el plazo
- **Cubre**: CA-MOD-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.review.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-MOD-04 — Seed del catálogo
- **Cubre**: CA-MOD-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; 7 módulos, 1 publicado, 12 preguntas.

### PP-MOD-05 — e2e de catálogo y configuración
- **Cubre**: CA-MOD-01, CA-MOD-02 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/modules.spec.ts`
- **Resultado esperado**: salida 0.

### PP-MOD-06 — Alcance por itinerario
- **Cubre**: CA-MOD-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.itinerary.int.test.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Ilustraciones de portada y aspecto frente a `diseño/`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — PP-MOD-06 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)

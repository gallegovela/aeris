# Plan de pruebas · Casos clínicos

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-CAS-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-CAS-01 — Decisión y versiones
- **Cubre**: CA-CAS-01, CA-CAS-02, CA-CAS-03, CA-CAS-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-CAS-02 — Sin efecto en avance
- **Cubre**: CA-CAS-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.isolation.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-CAS-03 — Privacidad de decisiones
- **Cubre**: CA-CAS-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.test.ts -t "casos"`
- **Resultado esperado**: salida 0.

### PP-CAS-04 — Seed
- **Cubre**: CA-CAS-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts -t "casos"`
- **Resultado esperado**: salida 0; 2 casos publicados.

### PP-CAS-05 — e2e
- **Cubre**: CA-CAS-01 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/cases.spec.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Revisión docente del contenido clínico ficticio (pendiente del cliente).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)

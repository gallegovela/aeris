# Plan de pruebas · Biblioteca

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-BIB-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

## Casos

### PP-BIB-01 — Recursos del residente y búsqueda
- **Cubre**: CA-BIB-01, CA-BIB-02, CA-BIB-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/library.int.test.ts`
- **Resultado esperado**: salida 0; 4 referencias para R1; «Bolonia» → 1.

### PP-BIB-02 — Enlace no HTTPS
- **Cubre**: CA-BIB-03 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/modules.schema.test.ts -t "https"`
- **Resultado esperado**: salida 0.

### PP-BIB-03 — e2e
- **Cubre**: CA-BIB-01 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/library.spec.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Las referencias reales del piloto las revisa el cliente.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)

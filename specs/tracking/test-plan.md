# Plan de pruebas · Progreso y seguimiento

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-SEG-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-SEG-01 — Escenario del cliente
- **Cubre**: CA-SEG-01, CA-SEG-02, CA-SEG-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.int.test.ts`
- **Resultado esperado**: salida 0; 120/300 → 40 %, `behind`, faltan 30; +30 → 50 %, `on_track`; 275 tras el límite → `overdue`; 300 → `completed`; revisar y simular no suman.

### PP-SEG-02 — Sin campos privados
- **Cubre**: CA-SEG-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.test.ts -t "tracking"`
- **Resultado esperado**: salida 0.

### PP-SEG-03 — Permisos y filtros
- **Cubre**: CA-SEG-05, CA-SEG-06, CA-SEG-07, CA-SEG-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.authz.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-SEG-05 — Retiradas y varios hospitales
- **Cubre**: CA-SEG-09, CA-SEG-10, CA-SEG-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.retired.int.test.ts apps/server/test/tracking.multi.int.test.ts`
- **Resultado esperado**: salida 0; 150/300 con una retirada confirmada → 149/299 y la fila de `question_confirmation` sigue; retirada no confirmada → total 299 y hechas igual; el avance es solo del hospital activo.

### PP-SEG-04 — e2e
- **Cubre**: CA-SEG-01, CA-SEG-08 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts`
- **Resultado esperado**: salida 0.

### PP-SEG-06 — Alcance del tutor
- **Cubre**: CA-SEG-12 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.scope.int.test.ts`
- **Resultado esperado**: salida 0; con un residente inscrito en R1 en dos itinerarios, el tutor de R1 del primero solo recibe las filas de los módulos del primero, y `done` de cada fila es igual al número de confirmaciones (no el doble).

## Comprobaciones manuales

Aspecto de la tabla frente a la captura de seguimiento de `diseño/`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — PP-SEG-06 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-SEG-05 (Q9, Q14) (#2)

# Plan de pruebas · Banco de preguntas

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-BNK-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-BNK-01 — Validación de pregunta
- **Cubre**: CA-BNK-01 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/questions.schema.test.ts`
- **Resultado esperado**: salida 0.

### PP-BNK-02 — Edición crea versión
- **Cubre**: CA-BNK-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-versions.int.test.ts`
- **Resultado esperado**: salida 0; versión 2; confirmación sigue en versión 1; avance igual.

### PP-BNK-03 — Importación CSV
- **Cubre**: CA-BNK-03, CA-BNK-04 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/csv.test.ts apps/server/test/question-csv.int.test.ts`
- **Resultado esperado**: salida 0; informe con 3 importadas, 1 repetida, 1 error.

### PP-BNK-04 — Solo docentes
- **Cubre**: CA-BNK-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-bank.authz.int.test.ts`
- **Resultado esperado**: salida 0; residente → 403.

### PP-BNK-05 — Retirar
- **Cubre**: CA-BNK-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-retire.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-BNK-06 — Seed del piloto
- **Cubre**: CA-BNK-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts -t "preguntas"`
- **Resultado esperado**: salida 0; 12 preguntas, 3 por tema, todas con comentario.

### PP-BNK-07 — e2e
- **Cubre**: CA-BNK-01..03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/question-bank.spec.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Zoom de imagen en móvil; revisión docente del contenido piloto (pendiente de revisión por el cliente).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)

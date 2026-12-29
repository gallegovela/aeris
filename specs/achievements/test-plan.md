# Plan de pruebas · Logros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-LOG-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-LOG-01 — Ciclo de revisión
- **Cubre**: CA-LOG-01, CA-LOG-02, CA-LOG-03, CA-LOG-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.int.test.ts`
- **Resultado esperado**: salida 0; devolver no suma; validar una vez suma; validar dos veces → 409.

### PP-LOG-02 — Año de imputación
- **Cubre**: CA-LOG-04 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/achievements/achievements.year.test.ts`
- **Resultado esperado**: salida 0.

### PP-LOG-03 — Permisos
- **Cubre**: CA-LOG-05, CA-LOG-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.authz.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-LOG-04 — Justificante inválido
- **Cubre**: CA-LOG-08 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.int.test.ts -t "justificante"`
- **Resultado esperado**: salida 0; 9 MB → 413; ejecutable → 415.

### PP-LOG-06 — Dos hospitales y solo alias
- **Cubre**: CA-LOG-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.multi.int.test.ts`
- **Resultado esperado**: salida 0; el logro de A no aparece en B; la respuesta docente no contiene `email` ni `fullName`.

### PP-LOG-05 — e2e
- **Cubre**: CA-LOG-01, CA-LOG-03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts`
- **Resultado esperado**: salida 0.

### PP-LOG-07 — Alcance del tutor
- **Cubre**: CA-LOG-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.scope.int.test.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Aviso de pacientes legible en móvil.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — PP-LOG-07 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-LOG-06 (Q9, Q16, Q17) (#2)

# Plan de pruebas · Estudio y simulacros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-PRA-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-PRA-01 — Contar una sola vez
- **Cubre**: CA-PRA-01, CA-PRA-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.int.test.ts`
- **Resultado esperado**: salida 0; 2 confirmaciones (también concurrentes) → avance +1; cursor conservado.

### PP-PRA-02 — Versiones
- **Cubre**: CA-PRA-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.versions.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PRA-03 — Recorrido móvil
- **Cubre**: CA-PRA-01, CA-PRA-04 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/study-mobile.spec.ts --project=mobile`
- **Resultado esperado**: salida 0.

### PP-PRA-04 — Temporizador y corrección
- **Cubre**: CA-PRA-05, CA-PRA-06, CA-PRA-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.int.test.ts`
- **Resultado esperado**: salida 0; intento vencido corregido; solución oculta mientras está abierto.

### PP-PRA-05 — Nota
- **Cubre**: CA-PRA-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/grading.test.ts`
- **Resultado esperado**: salida 0.

### PP-PRA-06 — Aislamiento del avance
- **Cubre**: CA-PRA-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.isolation.int.test.ts`
- **Resultado esperado**: salida 0; avance y ranking idénticos antes y después de 3 simulacros.

### PP-PRA-07 — Privacidad de intentos
- **Cubre**: CA-PRA-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.authz.int.test.ts`
- **Resultado esperado**: salida 0; tutor, admin y otro residente → 404.

### PP-PRA-08 — Nota congelada tras retirar una pregunta
- **Cubre**: CA-PRA-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.frozen.int.test.ts` (ver también PP-REG-11)
- **Resultado esperado**: salida 0; la nota 6,0 de un intento entregado no cambia tras retirar y editar una de sus preguntas; un intento nuevo no incluye la retirada.

### PP-PRA-09 — Permisos y privacidad de las rutas de práctica (aplazado de #9)
- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11 (y CA-REG-13 con PP-PRA-08) · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0; las rutas de práctica están declaradas como `self` y con sonda; ningún tutor, admin ni `platform_admin` recibe datos del residente.

## Comprobaciones manuales

Fluidez percibida del estudio en un móvil real; zoom de imagen con pellizco.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — PP-PRA-09: lo que 0b aplaza a este módulo (#9)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-PRA-08 (Q14) (#2)

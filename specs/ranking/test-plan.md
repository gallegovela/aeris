# Plan de pruebas · Ranking y baremo

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-RNK-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-RNK-01 — Ejemplo del cliente y varios módulos
- **Cubre**: CA-RNK-01, CA-RNK-02, CA-RNK-03, CA-RNK-04, CA-RNK-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.int.test.ts`
- **Resultado esperado**: salida 0; 34 puntos; estudio 10 con dos módulos; más aciertos o simulacros no cambian la cifra.

### PP-RNK-02 — Año natural
- **Cubre**: CA-RNK-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.year.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-RNK-03 — Visibilidad
- **Cubre**: CA-RNK-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.visibility.int.test.ts`
- **Resultado esperado**: salida 0; ninguna fila de tutor/admin; residente sin alias ajenos.

### PP-RNK-04 — Empates
- **Cubre**: CA-RNK-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/ranking.test.ts -t "empates"`
- **Resultado esperado**: salida 0; posiciones 1, 1, 3.

### PP-RNK-05 — Baremo
- **Cubre**: CA-RNK-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/rubric.int.test.ts`
- **Resultado esperado**: salida 0; admin 200, tutor y residente 403.

### PP-RNK-07 — Sin redondeo y formato
- **Cubre**: CA-RNK-10, CA-RNK-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.rounding.int.test.ts`
- **Resultado esperado**: salida 0; `20×225/299` se devuelve sin redondear y se muestra «15,05»; 15,0501 va por delante de 15,0499 en posiciones distintas.

### PP-RNK-08 — Retiradas y varios hospitales
- **Cubre**: CA-RNK-11, CA-RNK-12 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.retired.int.test.ts apps/server/test/ranking.multi.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-RNK-06 — e2e
- **Cubre**: CA-RNK-06 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/ranking.spec.ts`
- **Resultado esperado**: salida 0.

### PP-RNK-09 — Por itinerario
- **Cubre**: CA-RNK-14 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/ranking.itinerary.int.test.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Aspecto de la clasificación y del bloque de baremo.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — PP-RNK-09 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-RNK-07/08 (Q9, Q13, Q14) (#2)

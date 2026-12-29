# Plan de pruebas · Motor de reglas

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-REG-G1 — Calidad

- **Pasos**: `npm run test:stack:run -- npm run lint`, `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: ambos con salida 0.

## Casos

### PP-REG-01 — Cambio de hora y de año
- **Cubre**: CA-REG-01 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/dates.test.ts`
- **Resultado esperado**: salida 0; incluye 2026-03-29, 2026-10-25 y el límite 2026/2027.

### PP-REG-02 — Ritmo del cliente
- **Cubre**: CA-REG-02 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/pace.test.ts -t "cliente"`
- **Resultado esperado**: salida 0; 120/300 → `behind` y `missingForPace=30`; 150 → `on_track`; 275 tras el límite → `overdue`.

### PP-REG-03 — Bordes del ritmo
- **Cubre**: CA-REG-03 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/pace.test.ts -t "bordes"`
- **Resultado esperado**: salida 0; `due==start`, una fecha, ninguna y `total=0` sin NaN ni excepción.

### PP-REG-04 — Una confirmación por pregunta
- **Cubre**: CA-REG-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/progress.int.test.ts`
- **Resultado esperado**: salida 0; dos confirmaciones concurrentes dejan 1 fila y el avance sube 1.

### PP-REG-05 — Barrera de importaciones privadas
- **Cubre**: CA-REG-05 · **Tipo**: lint
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/architecture.test.ts`
- **Resultado esperado**: salida 0; ningún import de `db/src/private` fuera de las carpetas permitidas.

### PP-REG-06 — Endpoints docentes sin campos privados
- **Cubre**: CA-REG-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.test.ts`
- **Resultado esperado**: salida 0; recorre todas las rutas `x-audience: staff` como tutor, admin y `platform_admin` sin membresía (este último recibe 403/404 en negocio y nunca un campo privado).

### PP-REG-07 — Matriz de permisos
- **Cubre**: CA-REG-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/authorize.int.test.ts`
- **Resultado esperado**: salida 0; pendiente/rechazado/suspendido → 403; recurso de otro hospital → 404.

### PP-REG-08 — Nota de simulacro
- **Cubre**: CA-REG-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/grading.test.ts`
- **Resultado esperado**: salida 0; 6/10 con 1 en blanco → 6,0.

### PP-REG-09 — Puntuación de ranking
- **Cubre**: CA-REG-08 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/ranking.test.ts`
- **Resultado esperado**: salida 0; 225/300 + 6 + 5 + 8 = 34; más aciertos no cambian la cifra.

### PP-REG-10 — Mínimo un administrador
- **Cubre**: CA-REG-09, CA-REG-10, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/admins.int.test.ts apps/server/test/last-admin.concurrent.int.test.ts`
- **Resultado esperado**: salida 0; un admin suspende a otro (permitido); el último no puede suspenderse, cambiar de rol ni darse de baja (409 `LastAdmin`); dos peticiones concurrentes dejan siempre un admin activo.

### PP-REG-11 — Preguntas retiradas y simulacros congelados
- **Cubre**: CA-REG-12, CA-REG-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/retired.int.test.ts`
- **Resultado esperado**: salida 0; 225/300 con una retirada con confirmación → 224/299 y la fila de `question_confirmation` sigue en BD; la nota de un simulacro previo no cambia.

### PP-REG-12 — Puntos sin redondear y formato
- **Cubre**: CA-REG-14 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/ranking.test.ts -t "formato"`
- **Resultado esperado**: salida 0; `studyPoints(225,299,20)` conserva todos los decimales y `formatPoints` devuelve 2.

## Comprobaciones manuales

Ninguna.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-REG-06/10 reescritos; PP-REG-11/12 nuevos (Q10, Q11, Q13, Q14) (#2)

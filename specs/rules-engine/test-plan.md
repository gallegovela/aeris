# Plan de pruebas · Motor de reglas

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).

No hace falta seed: las pruebas con BD crean y borran su propio esquema temporal.

En los casos con `-t`, Vitest sale con 0 aunque ningún nombre coincida: el resultado solo vale si informa de **al menos 1 test superado**.

## Comprobaciones generales

### PP-REG-G1 — Lint
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

### PP-REG-G2 — Tipos
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

### PP-REG-G3 — Tests unitarios
- **Pasos**: `npm run test:stack:run -- npm test`
- **Resultado esperado**: salida 0, sin tests omitidos.

### PP-REG-G4 — Tests de integración
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0, sin tests omitidos (incluye los de 0a-2, que siguen pasando).

### PP-REG-G5 — Build y versiones
- **Pasos**: `npm run test:stack:run -- npm run build`, `npm run test:stack:run -- npm run check:versions`, `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: los tres con salida 0.

## Casos

### PP-REG-01 — Cambio de hora y de año
- **Cubre**: CA-REG-01 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/dates.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0; la salida muestra casos de 2026-03-29, 2026-10-25 y del límite 2026/2027.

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
- **Resultado esperado**: salida 0; dos confirmaciones, secuenciales y concurrentes, dejan 1 fila, `created` es `true` una sola vez y el avance sube 1.

### PP-REG-05 — Barrera de importaciones privadas
- **Cubre**: CA-REG-05 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/architecture.test.ts packages/db/src/private/index.test.ts`
- **Resultado esperado**: salida 0; no hay imports de `schema/private` ni de `private/` fuera de lo permitido, los infractores ficticios se detectan y `asOwner` rechaza actores sin membresía activa. La regla de ESLint configurada da error a `tracking` al importar `@aeris/db/private`, no se lo da a `practice`, y sí se lo da a `practice` al importar `schema/private`.

### PP-REG-06 — Privacidad de las respuestas
- **Cubre**: CA-REG-05, CA-REG-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0; se llama como tutor, admin, segundo residente y `platform_admin` sin y con hospital elegido (este último solo tiene éxito en `PLATFORM_READ_OPERATIONS`, #27); sobre la aplicación real, ninguna falta; sobre la aplicación con rutas de prueba que filtran, el comprobador informa de cada una: centinela, clave privada, `platform_admin` con 200, ruta sin sonda, sonda ineficaz y, en la prueba diferencial (cambian solo los datos privados del titular), el agregado `successRate` en una ruta `staff` y en una ruta `self` vista por el segundo residente.

### PP-REG-07 — Matriz de permisos y estados
- **Cubre**: CA-REG-06, CA-REG-11 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts apps/server/test/authorize.test.ts`
- **Resultado esperado**: salida 0; suspendido → 403 (ya no hay pendientes ni rechazados, #13); sin inscripción que lo permita → 403; recurso de otro hospital → 404; `platform_admin` sin membresía ni hospital elegido → 403 en toda acción de hospital (con uno elegido, ver PP-REG-16, #27); petición autorizada sin `Content-Type` a una ruta con cuerpo → 422.

### PP-REG-08 — Nota de simulacro
- **Cubre**: CA-REG-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/grading.test.ts`
- **Resultado esperado**: salida 0; 6 aciertos, 1 en blanco y 3 fallos → 6,0.

### PP-REG-09 — Puntuación de ranking
- **Cubre**: CA-REG-08 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/ranking.test.ts`
- **Resultado esperado**: salida 0; 225/300 + 2 sesiones + 1 curso + 1 comunicación = 34; empates en la misma posición (1, 1, 3).

### PP-REG-10 — Mínimo un administrador (función y disparador)
- **Cubre**: CA-REG-09, CA-REG-10, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/admins.int.test.ts apps/server/test/last-admin.concurrent.int.test.ts apps/server/test/last-admin.trigger.int.test.ts`
- **Resultado esperado**: salida 0; con dos admins se puede suspender a uno; quitar al último (suspender, rol, baja) lanza `LastAdmin` (estado 409); en 20 rondas concurrentes con un solo admin ninguna petición lo quita; en 20 rondas con dos admins que se quitan mutuamente a la vez, exactamente uno lo consigue y el otro recibe `DomainError("LastAdmin")` de `assertNotLastAdmin` (no un `23514` del disparador). Los endpoints se prueban en `profiles` (PP-PER-07).

### PP-REG-11 — Preguntas retiradas y versiones usadas
- **Cubre**: CA-REG-12, CA-REG-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/retired.int.test.ts`
- **Resultado esperado**: salida 0; 225/300 con una retirada confirmada → 224/299 y la fila de `question_confirmation` sigue; tras retirar y editar una pregunta, la nota calculada con los `version_id` originales no cambia. El simulacro guardado se prueba en `practice` (PP-PRA-08).

### PP-REG-12 — Puntos sin redondear y formato
- **Cubre**: CA-REG-14 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/ranking.test.ts -t "formato"`
- **Resultado esperado**: salida 0; `studyPoints(225,299,20)` es igual a `4500/299` y `formatPoints` devuelve `"15,05"`.

### PP-REG-13 — Rutas declaradas y 401
- **Cubre**: CA-REG-15 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts`
- **Resultado esperado**: salida 0; la aplicación real no tiene faltas; una ruta sin declarar, oculta o creada sin `defineRoute` se detecta; sin actor → 401 aunque se envíen cabeceras de suplantación.

### PP-REG-14 — Contrato publicado y rutas públicas
- **Cubre**: CA-REG-15 · **Tipo**: curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -sS -w " %{http_code}" http://aeris-web:3000/api/openapi.json`
  2. `npm run test:stack:run -- curl -sS -w " %{http_code}" -H "x-test-actor: admin" http://aeris-web:3000/api/health`
  3. `npm run test:stack:run -- curl -sS -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/no-existe`
- **Resultado esperado**: (1) JSON con `"openapi":"3.0.0"` y `200`; (2) `"status":"ok"` y `200`; (3) `404`.

### PP-REG-15 — Promoción de curso
- **Cubre**: RF-REG-05 (CA-AUT-05) · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts`
- **Resultado esperado**: salida 0; sube en cada aniversario dentro del itinerario, tope en su último curso, sin fecha no cambia (#13).

### PP-REG-16 — Lista cerrada de la consulta de plataforma
- **Cubre**: CA-REG-11, CA-REG-16 (#27) · **Tipo**: Vitest
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts -t "consulta de plataforma"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts`
- **Resultado esperado**: salida 0 en ambos y en (1) al menos un test superado; solo las acciones de la lista literal dan `allow` sin membresía, ninguna escritura ni acción privada; una ruta no `GET` con una acción de la lista no se puede definir.

## Comprobaciones manuales

Ninguna.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-30 — PP-REG-06 con la consulta de plataforma; PP-REG-16 (#27)
- 2026-12-30 — Revisión del arquitecto: PP-REG-07 precisa «sin membresía ni hospital elegido» (#27)
- 2026-12-29 — PP-REG-07 sin pendientes ni rechazados; PP-REG-15 con tope en el último curso del itinerario (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-REG-06/10 reescritos; PP-REG-11/12 nuevos (Q10, Q11, Q13, Q14) (#2)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2026-12-29 — Plan reescrito para 0b: sin endpoints ni sesiones (PP-REG-06, 07, 10), PP-REG-G1..G5, PP-REG-13..15; ya no necesita seed (#9)
- 2026-12-29 — Revisión del arquitecto: PP-REG-05 (ESLint), 06 (diferencial y segundo residente), 07 (sin `Content-Type`), 10 (dos admins) (#9)

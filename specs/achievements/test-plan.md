# Plan de pruebas · Logros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (lo hace el workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-LOG-G1 — Calidad

- **Pasos**: `npm run test:stack:run -- npm run lint` · `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

### PP-LOG-G2 — Pruebas unitarias e integración

- **Pasos**: `npm run test:stack:run -- npm test` · `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0.

### PP-LOG-G3 — Migraciones y specs

- **Pasos**: `npm run test:stack:run -- npm run db:check` · `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0.

## Casos

Todos los ficheros `*.int.test.ts` necesitan PostgreSQL y Mailpit del stack.

En los casos con `vitest -t` o `playwright -g`, «salida 0» no basta: tiene que haberse ejecutado **al menos una prueba** (Vitest sale con 0 aunque el filtro no encuentre nada y todo quede omitido).

### PP-LOG-01 — Ciclo de revisión

- **Cubre**: CA-LOG-01, CA-LOG-02, CA-LOG-03, CA-LOG-07 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.int.test.ts -t "ciclo de revisión"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; pendiente y devuelto no cuentan; validado cuenta 1; validar dos veces → 409 sin cambiar el recuento; reenviar deja `pending` sin comentario.

### PP-LOG-02 — Año de imputación

- **Cubre**: CA-LOG-04 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.int.test.ts -t "años"` · `npm run test:stack:run -- npx vitest run packages/shared/src/achievements.test.ts`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada en cada paso; 2026-12-31 cuenta en 2026 y 2027-01-01 en 2027.

### PP-LOG-03 — Permisos

- **Cubre**: CA-LOG-05, CA-LOG-06 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.authz.int.test.ts -t "permisos"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; residente → 403 en la validación; 404 sobre el logro y el justificante de otro.

### PP-LOG-04 — Justificante inválido

- **Cubre**: CA-LOG-08 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.int.test.ts -t "justificante"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; 9 MB → 413; ejecutable → 415.

### PP-LOG-05 — Recorrido completo en el navegador

- **Cubre**: CA-LOG-01, CA-LOG-03, CA-LOG-07 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts -g "ciclo"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; registrar con PDF ficticio, devolver con comentario, reenviar y validar.

### PP-LOG-06 — Dos hospitales y solo alias

- **Cubre**: CA-LOG-09 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.multi.int.test.ts`
- **Resultado esperado**: salida 0; el logro de A no aparece en B; la respuesta docente no contiene correo, nombre ni apellidos.

### PP-LOG-07 — Alcance del tutor y logro propio

- **Cubre**: CA-LOG-10 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.scope.int.test.ts -t "alcance del tutor"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; 404 fuera de sus cursos; 403 sobre el propio.

### PP-LOG-08 — Contenido cambiado durante la revisión

- **Cubre**: CA-LOG-11 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.int.test.ts -t "contenido cambiado"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; 409 `AchievementChanged` y sigue `pending`.

### PP-LOG-09 — Un justificante, un logro

- **Cubre**: CA-LOG-12 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.proof.int.test.ts`
- **Resultado esperado**: salida 0; reutilización → 409 (también simultánea: exactamente un 201); tras borrar o sustituir, el fichero anterior → 404.

### PP-LOG-10 — Fecha futura

- **Cubre**: CA-LOG-13 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.int.test.ts -t "fecha futura"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; mañana → 422, hoy → 201, según el día de Madrid.

### PP-LOG-11 — Pendiente del año anterior

- **Cubre**: CA-LOG-14 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.dashboard.int.test.ts` · `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts -g "año anterior"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada en el paso con `-g`; cuenta en «Logros por validar» y se llega a él desde la validación.

### PP-LOG-12 — Consulta de plataforma

- **Cubre**: CA-LOG-15 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.authz.int.test.ts -t "consulta de plataforma"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; lista y abre el justificante (200); validar y devolver → 403.

### PP-LOG-13 — Móvil de 390 px

- **Cubre**: CA-LOG-16 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts -g "390:"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada.

### PP-LOG-14 — Residente suspendido

- **Cubre**: CA-LOG-17 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.scope.int.test.ts -t "suspendido"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; no sale ni cuenta; revisarlo → 404.

### PP-LOG-15 — Paneles de inicio

- **Cubre**: CA-LOG-18 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/achievements.dashboard.int.test.ts` · `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts -g "Inicio"` · `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada en cada paso; la cifra exacta, con la del tutor limitada a sus cursos, se comprueba en integración.

### PP-LOG-16 — Avisos del formulario

- **Cubre**: CA-LOG-19 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/achievements.spec.ts -g "avisos"`
- **Resultado esperado**: salida 0 y al menos una prueba ejecutada; se ven los dos avisos y «Guardar» está desactivado mientras se sube el justificante.

### PP-LOG-17 — Privacidad y rutas declaradas

- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11 sobre las rutas de logros · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.int.test.ts apps/server/test/routes.test.ts apps/server/test/architecture.test.ts`
- **Resultado esperado**: salida 0.

### PP-LOG-18 — Sin sesión

- **Cubre**: CA-LOG-05 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -sS -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/achievements` · `npm run test:stack:run -- curl -sS -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/achievements/review`
- **Resultado esperado**: `401` en los dos.

## Comprobaciones manuales

- En un móvil real: los dos avisos del formulario se leen bien y el justificante se puede adjuntar desde la cámara o los archivos.
- Producción, antes de usarlo: `FILE_ENC_KEY` configurada y con copia; nginx con `client_max_body_size 13m;`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2027-01-01 — Revisión del arquitecto: pruebas ejecutadas con `-t`/`-g`, integración en PP-LOG-15, subida en curso en PP-LOG-16 y alias `aeris-web` en PP-LOG-18 (#46)
- 2027-01-01 — Plan actualizado al diseño: G1..G3, PP-LOG-08..18; PP-LOG-01..07 con los ficheros y comandos actuales (#46)
- 2026-12-29 — PP-LOG-07 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2026-12-26 — PP-LOG-06 (Q9, Q16, Q17) (#2)
- 2026-12-25 — Creado (#2)

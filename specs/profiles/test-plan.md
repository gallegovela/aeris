# Plan de pruebas · Perfiles

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-PER-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-PER-01 — Suspender y reactivar
- **Cubre**: CA-PER-02, CA-PER-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-02 — Autorización y hospital
- **Cubre**: CA-PER-04, CA-PER-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.authz.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-03 — Alias único
- **Cubre**: CA-PER-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.alias.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-05 — Edición de inscripciones y administrador
- **Cubre**: CA-PER-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.edit.int.test.ts`
- **Resultado esperado**: salida 0; rol de plataforma → 422; combinación no permitida → 409 `EnrollmentConflict`.

### PP-PER-06 — Correo y nombre real solo en Perfiles; alias por hospital
- **Cubre**: CA-PER-08, CA-PER-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.privacy.int.test.ts apps/server/test/profiles.multi.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-PER-04 — e2e de gestión
- **Cubre**: CA-PER-02 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/profiles.spec.ts`
- **Resultado esperado**: salida 0.

### PP-PER-07 — `LastAdmin` en los endpoints (aplazado de #9)
- **Cubre**: CA-REG-09, CA-REG-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.last-admin.int.test.ts`
- **Resultado esperado**: salida 0; `suspend` y `PATCH` de rol sobre el único admin → 409 `LastAdmin`; dos peticiones concurrentes dejan siempre un admin activo.

### PP-PER-08 — Permisos y privacidad de las rutas de perfiles (aplazado de #9)
- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/privacy.int.test.ts apps/server/test/profiles.authz.int.test.ts`
- **Resultado esperado**: salida 0; las rutas de perfiles están declaradas y con sonda; 403 a perfiles no activos, 404 a otro hospital, 403/404 al `platform_admin` sin membresía ni hospital elegido (con uno elegido, solo lee `profile.list`, #27).

### PP-PER-09 — Cambiar nombre, apellidos y alias
- **Cubre**: CA-PER-10 · **Tipo**: Vitest + BD
- **Precondiciones**: ninguna (se ejecuta en la PR de #20, junto con [courses/test-plan](../courses/test-plan.md)).
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profile.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye «nombre y alias», «alias repetido» y «suspendido» (con `alias`, 403 `ProfileNotActive`; solo nombre y apellidos, 204).

### PP-PER-10 — Datos en el primer acceso y «Mi perfil»
- **Cubre**: CA-PER-11, CA-PER-10 · **Tipo**: Vitest + Playwright
- **Precondiciones**: preparación hecha (seed de pruebas).
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/person.schema.test.ts -t "paso pendiente"`
  2. `npm run test:stack:run -- npx playwright test e2e/profile.spec.ts`
- **Resultado esperado**: salida 0 en ambos, sin omitidos en el segundo; incluye «completa sus datos», «mi perfil» y «390»; «paso pendiente» cubre la cuenta sin nombres con invitación y solo una membresía suspendida (`accept`).

## Comprobaciones manuales

Aspecto de la tabla frente a la captura de `diseño/`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-30 — PP-PER-09 y 10: Mi perfil y datos del primer acceso (#20)
- 2026-12-29 — PP-PER-01, 04 y 05 sin aprobación y con inscripciones (#13)
- 2026-12-29 — PP-PER-07 y 08: lo que 0b aplaza a este módulo (#9)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-PER-05/06 (Q11, Q16, Q17); PP-PER-01 cubre ahora la suspensión entre admins (#2)

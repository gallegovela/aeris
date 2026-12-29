# Plan de pruebas · Itinerarios, cursos e inscripciones

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (lo hace el workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

En los casos con `vitest -t` o `playwright -g`, «salida 0» exige además que **al menos un test se haya ejecutado**.

## Comprobaciones generales

### PP-CUR-G1 — App viva
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: JSON con `"status":"ok"`.

### PP-CUR-G2 — Lint
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

### PP-CUR-G3 — Tipos
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

### PP-CUR-G4 — Tests unitarios y migraciones sin cambios pendientes
- **Pasos**: `npm run test:stack:run -- npm test`, después `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0 en ambos; el segundo imprime `Sin cambios`.

### PP-CUR-G5 — Build
- **Pasos**: `npm run test:stack:run -- npm run build`
- **Resultado esperado**: salida 0.

### PP-CUR-G6 — Regresión de integración y e2e
- **Pasos**: `npm run test:stack:run -- npm run test:integration`, después `npm run test:stack:run -- npx playwright test`
- **Resultado esperado**: salida 0 en ambos, sin tests omitidos.

### PP-CUR-G7 — Especificaciones e índice
- **Pasos**: `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0.

## Casos

### PP-CUR-01 — Itinerario R1–R5 en hospitales nuevos y sembrados
- **Cubre**: CA-CUR-01 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/db/src/courses.int.test.ts -t "itinerario"`
- **Resultado esperado**: salida 0; tras el alta y tras `seedProduction` dos veces hay un itinerario «Cirugía General y Digestiva» por hospital con R1–R5 en posiciones 1–5.

### PP-CUR-02 — Invitado residente de R2, de principio a fin (curl)
- **Cubre**: CA-CUR-02, CA-CUR-03, CA-CUR-04 · **Tipo**: curl
- **Precondiciones**: preparación hecha. `pp-cur02@fixture.example` solo se usa en este caso.
- **Pasos**:
  1. `npm run test:stack:run -- npx tsx packages/db/src/testing/invite.ts valme pp-cur02@fixture.example resident:R2`
  2. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"pp-cur02@fixture.example"}' http://aeris-web:3000/api/auth/magic-link`
  3. `npm run test:stack:run -- curl -fsS "http://aeris-mailpit:8025/api/v1/search?query=to:pp-cur02@fixture.example"` (tomar el `ID`; si `messages_count` es 0, repetir cada 2 s hasta 20 s)
  4. `npm run test:stack:run -- curl -fsS http://aeris-mailpit:8025/api/v1/message/<ID>` (tomar `<TOKEN>` de la URL `…/acceso/entrar#token=<TOKEN>` de `Text`)
  5. `npm run test:stack:run -- curl -s -D - -o /dev/null -X POST -H "content-type: application/json" -d '{"token":"<TOKEN>"}' http://aeris-web:3000/api/auth/redeem` (tomar `<S>` = valor de `aeris_session` del `Set-Cookie`)
  6. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<S>" http://aeris-web:3000/api/me` (tomar `<H>` = `invitations[0].hospitalId`)
  7. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<S>" -H "content-type: application/json" -d '{"hospitalId":"<H>","alias":"PP Cur02","role":"tutor","isAdmin":true,"course":5}' http://aeris-web:3000/api/memberships/accept`
  8. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<S>" -H "content-type: application/json" -d '{"hospitalId":"<H>","alias":"PP Cur02"}' http://aeris-web:3000/api/memberships/accept`
  9. Repetir el paso 6.
  10. Repetir el paso 8 con `"alias":"PP otra"`.
- **Resultado esperado**: 1 → `OK: invitación creada`; 2 → `202`; 5 → `204`; 6 → `membership` nulo e `invitations[0].courses` con un elemento `resident` `R2`; 7 → `422` `ValidationError`; 8 → `201` con `status` `active`, `isAdmin` `false` y una inscripción `resident` `R2`; 9 → `membership` igual que 8 e `invitations` vacío; 10 → `409` `AlreadyMember`.

### PP-CUR-03 — Aceptación: curso, datos ajenos, sin invitación y suspendido
- **Cubre**: CA-CUR-02, CA-CUR-03, CA-CUR-04, CA-CUR-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/invitation-accept.int.test.ts`
- **Resultado esperado**: salida 0, sin omitidos; incluye «residente de R2», «no admite rol», «sin invitación», «usada o retirada» y «suspendido».

### PP-CUR-04 — Invitado desde el navegador
- **Cubre**: CA-CUR-02 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/login.spec.ts -g "invitado residente"`
- **Resultado esperado**: salida 0; no hay campos de rol ni curso y al crear el perfil se ve «Residente · R2 · Cirugía General y Digestiva».

### PP-CUR-05 — Alcance del tutor
- **Cubre**: CA-CUR-06 · **Tipo**: Vitest
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts -t "alcance del tutor"`
  2. `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts -t "aniversario"`
  3. `npm run test:stack:run -- npx vitest run apps/server/test/session-scope.int.test.ts`
- **Resultado esperado**: salida 0 en los tres; R1 y R2 permitidos; R3, otro itinerario y otro hospital negados; tras el aniversario el residente de R2 queda fuera; quien es tutor y hoy residente de R2 no alcanza los datos de R2 ni puede invitar a R2, pero sigue editando el contenido del itinerario.

### PP-CUR-06 — Contenido por itinerario
- **Cubre**: CA-CUR-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts -t "contenido por itinerario"`
- **Resultado esperado**: salida 0.

### PP-CUR-07 — Quién puede invitar qué
- **Cubre**: CA-CUR-08 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts packages/shared/src/enrollment.test.ts -t "invita|concesión"`
- **Resultado esperado**: salida 0.

### PP-CUR-08 — Restricciones de inscripción
- **Cubre**: CA-CUR-09 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/enrollment.test.ts -t "conflictos"`
  2. `npm run test:stack:run -- npx vitest run packages/db/src/courses.int.test.ts -t "inscripciones"`
- **Resultado esperado**: salida 0 en ambos.

### PP-CUR-09 — Último curso
- **Cubre**: CA-CUR-10 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts -t "último curso"`
- **Resultado esperado**: salida 0.

### PP-CUR-10 — Migración desde el esquema anterior
- **Cubre**: CA-CUR-11, CA-CUR-01 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/db/src/courses-migration.int.test.ts`
- **Resultado esperado**: salida 0, sin omitidos; el hospital migrado tiene «Cirugía General y Digestiva» con R1–R5 en posiciones 1–5; administradores `is_admin` y `active`; el residente activo queda inscrito como residente en el curso de su antiguo número, con su fecha de incorporación; `module_course` apunta al itinerario del módulo y al curso de la misma posición, y el módulo y el baremo, al itinerario del hospital; no quedan `pending` ni `rejected` ni sus sesiones; el suspendido sigue suspendido; el tutor antiguo sin inscripciones; invitaciones antiguas retiradas.

### PP-CUR-11 — Mínimo un administrador
- **Cubre**: CA-CUR-12 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/admins.int.test.ts apps/server/test/last-admin.concurrent.int.test.ts apps/server/test/last-admin.trigger.int.test.ts`
- **Resultado esperado**: salida 0, sin omitidos.

### PP-CUR-12 — Barrera de privacidad
- **Cubre**: CA-CUR-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0, sin omitidos.

### PP-CUR-13 — Aislamiento entre hospitales e itinerarios
- **Cubre**: RF-CUR-01, RF-CUR-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/db/src/isolation-hospital.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye el caso «cursos»: la base de datos rechaza con `23503` una `enrollment` y una `invitation_course` con un curso de otro hospital, y un `module_course` con un curso de otro itinerario.

## Pruebas globales del módulo

## Comprobaciones manuales

- Textos y aspecto de la pantalla del invitado y de la portada provisional en un móvil.
- **Antes de fusionar**: copia `pg_dump` de la base de producción (la migración no es reversible).
- Tras desplegar: el administrador real entra y ve «Administrador».

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — Creado (#13)
- 2026-12-29 — Revisión del arquitecto: PP-CUR-13; PP-CUR-05 y 10 ampliados (#13)

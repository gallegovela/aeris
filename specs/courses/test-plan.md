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
  7. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<S>" -H "content-type: application/json" -d '{"hospitalId":"<H>","alias":"PP Cur02","firstName":"Prueba","lastName":"Ficticia","role":"tutor","isAdmin":true,"course":5}' http://aeris-web:3000/api/memberships/accept`
  8. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<S>" -H "content-type: application/json" -d '{"hospitalId":"<H>","alias":"PP Cur02","firstName":"Prueba","lastName":"Ficticia"}' http://aeris-web:3000/api/memberships/accept`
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
- **Resultado esperado**: salida 0; el invitado llega a `/acceso/perfil`, rellena nombre, apellidos y alias, no hay campos de rol, curso ni fecha y al crear el perfil se ve «Residente · R2 · Cirugía General y Digestiva».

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

### PP-CUR-14 — Invitar desde el panel, de principio a fin (curl)
- **Cubre**: CA-CUR-14, CA-CUR-17, CA-CUR-21, CA-CUR-22 · **Tipo**: curl
- **Precondiciones**: preparación hecha, sin ejecuciones anteriores de este caso sobre la misma base. `admin2@valme.example`, `pp-cur14@fixture.example` y `pp-cur14b@fixture.example` solo se usan aquí y en PP-CUR-15.
- **Pasos**:
  1. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"admin2@valme.example"}' http://aeris-web:3000/api/auth/magic-link`
  2. Obtener `<TOKEN>` y la cookie `<A>` como en los pasos 3 a 5 de PP-CUR-02, con `admin2@valme.example`.
  3. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<A>" http://aeris-web:3000/api/courses` (tomar `<C>` = `id` del curso `R2`)
  4. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<A>" -H "content-type: application/json" -d '{"email":"pp-cur14@fixture.example","alias":"PP Cur14","role":"resident"}' http://aeris-web:3000/api/courses/<C>/invitations` (tomar `<I>` = `invitationId`)
  5. `npm run test:stack:run -- curl -fsS "http://aeris-mailpit:8025/api/v1/search?query=to:pp-cur14@fixture.example"` (tomar `ID`) y `npm run test:stack:run -- curl -fsS http://aeris-mailpit:8025/api/v1/message/<ID>`
  6. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<A>" http://aeris-web:3000/api/courses/<C>/invitations`
  7. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<A>" -H "content-type: application/json" -d '{"email":"pp-cur14b@fixture.example","alias":"pp cur14","role":"resident"}' http://aeris-web:3000/api/courses/<C>/invitations`
  8. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X DELETE -H "cookie: aeris_session=<A>" http://aeris-web:3000/api/courses/<C>/invitations/<I>`
  9. Repetir el paso 6.
  10. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"pp-cur14@fixture.example"}' http://aeris-web:3000/api/auth/magic-link`, esperar 5 s y repetir la búsqueda del paso 5
- **Resultado esperado**: 1 → `202`; 4 → `201` con `extended` `false` y `emailSent` `true`; 5 → un mensaje «Te han invitado a AERIS» cuyo `Text` contiene `http://aeris-web:3000/acceso` y no contiene `token` ni `PP Cur14`; 6 → la invitación `<I>` con `status` `pending`, `role` `resident`, `alias` `PP Cur14`, `withdrawable` `true`; 7 → `409` `AliasTaken`; 8 → `204`; 9 → sin `<I>`; 10 → `202` y `messages_count` sigue en 1 (no hay enlace de acceso).

### PP-CUR-15 — Alcance del panel: residente y tutor (curl)
- **Cubre**: CA-CUR-15, CA-CUR-16, CA-CUR-23 · **Tipo**: curl
- **Precondiciones**: PP-CUR-14 hecho (`<A>`, `<C>`). `tutor@valme.example` es tutor de R1 y R2; `residente3@valme.example`, residente.
- **Pasos**:
  1. Con `<A>`, del paso 3 de PP-CUR-14 tomar `<C3>` = `id` del curso `R3`.
  2. Obtener las cookies `<T>` de `tutor@valme.example` y `<R>` de `residente3@valme.example` como en PP-CUR-14.
  3. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<T>" http://aeris-web:3000/api/courses`
  4. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<T>" http://aeris-web:3000/api/courses/<C>/students`
  5. `npm run test:stack:run -- curl -s -w " %{http_code}" -H "cookie: aeris_session=<T>" http://aeris-web:3000/api/courses/<C3>/students`
  6. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "cookie: aeris_session=<T>" -H "content-type: application/json" -d '{"email":"pp-cur15@fixture.example","alias":"PP Cur15","role":"tutor"}' http://aeris-web:3000/api/courses/<C>/invitations`
  7. `npm run test:stack:run -- curl -s -w " %{http_code}" -H "cookie: aeris_session=<R>" http://aeris-web:3000/api/courses`
  8. `npm run test:stack:run -- curl -s -w " %{http_code}" -H "cookie: aeris_session=<R>" http://aeris-web:3000/api/courses/<C3>/students`
  9. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<A>" http://aeris-web:3000/api/courses/<C>/students`
- **Resultado esperado**: 3 → solo `R1` y `R2`; 4 → incluye «Residente 2» y ningún objeto tiene las claves `email`, `firstName` ni `lastName`; 5 → `404`; 6 → `403`; 7 y 8 → `403`; 9 → «Residente 2» con `email` `residente2@valme.example`, `firstName` y `lastName`.

### PP-CUR-16 — Invitar: usuario creado, alias, segundo curso, límite y aviso fallido
- **Cubre**: CA-CUR-14, CA-CUR-17, CA-CUR-19, CA-CUR-25 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/course-invite.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye «crea el usuario», «alias repetido», «a la vez», «segundo curso», «ampliar tras el tope», «aviso fallido», «límite» y «sin datos en el log».

### PP-CUR-17 — Alcance, listas y privacidad del panel
- **Cubre**: CA-CUR-15, CA-CUR-16, CA-CUR-21, CA-CUR-23 · **Tipo**: Vitest
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/course-panel.int.test.ts --reporter=verbose`
  2. `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts -t "cursos gestionados"`
- **Resultado esperado**: salida 0 en ambos, sin omitidos en el primero.

### PP-CUR-18 — Primer acceso del invitado y aniversario
- **Cubre**: CA-CUR-18, CA-CUR-19, CA-CUR-24 · **Tipo**: Vitest
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/invitation-accept.int.test.ts --reporter=verbose`
  2. `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts -t "curso de una invitación"`
- **Resultado esperado**: salida 0 en ambos; el primero incluye «alias propuesto», «dos cursos», «aniversario antes de aceptar», «aniversario que junta residente y tutor» y «alias ocupado al aceptar».

### PP-CUR-19 — Inscripción directa de un miembro
- **Cubre**: CA-CUR-20 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/course-enroll.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye «inscribe», «no válida», «suspendido» (el administrador recibe `MemberSuspended`) y «tutor» (ante un miembro activo o suspendido recibe `MemberNeedsAdmin`).

### PP-CUR-20 — Retirar invitaciones
- **Cubre**: CA-CUR-22 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/invitation-withdraw.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye «un curso», «dos filas», «borra el usuario», «conserva el usuario» y «ajena».

### PP-CUR-21 — Migración: cuentas de las invitaciones activas
- **Cubre**: CA-CUR-26 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/db/src/accounts-migration.int.test.ts`
- **Resultado esperado**: salida 0, sin omitidos; solo la invitación activa sin cuenta gana una cuenta sin verificar.

### PP-CUR-22 — Panel en el navegador
- **Cubre**: CA-CUR-14, CA-CUR-18, CA-CUR-21 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/courses.spec.ts`
- **Resultado esperado**: salida 0, sin omitidos; incluye «invitar y aceptar», «tutor» y «390».

Los casos de «Mi perfil» y del primer acceso (CA-PER-10 y 11) están en [profiles/test-plan](../profiles/test-plan.md): PP-PER-09 y PP-PER-10.

## Pruebas globales del módulo

## Comprobaciones manuales

- Textos y aspecto de la pantalla del invitado y de la portada provisional en un móvil.
- Panel del curso, «Mi perfil» y «Completa tus datos» en un móvil real (#20).
- Tras desplegar (#20): invitar a una dirección propia desde un curso y comprobar que el correo llega y no cae en correo no deseado.
- **Antes de fusionar**: copia `pg_dump` de la base de producción (la migración no es reversible).
- Tras desplegar: el administrador real entra y ve «Administrador».

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — Creado (#13)
- 2026-12-29 — Revisión del arquitecto: PP-CUR-13; PP-CUR-05 y 10 ampliados (#13)
- 2026-12-30 — Panel, invitaciones y alumnos: PP-CUR-14..22; PP-CUR-02 y 04 piden nombre y apellidos (#20)
- 2026-12-30 — Revisión del arquitecto: PP-CUR-16, 18, 19 y 20 ampliados (#20)

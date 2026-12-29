# Plan de pruebas · Autenticación

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (lo hace el workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

En los casos con `vitest -t` o `playwright -g`, «salida 0» exige además que **al menos un test se haya ejecutado** (no todos omitidos).

## Comprobaciones generales

### PP-AUT-G1 — App viva
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: JSON con `"status":"ok"`.

### PP-AUT-G2 — Lint
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

### PP-AUT-G3 — Tipos
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

### PP-AUT-G4 — Tests unitarios
- **Pasos**: `npm run test:stack:run -- npm test`
- **Resultado esperado**: salida 0.

### PP-AUT-G5 — Build
- **Pasos**: `npm run test:stack:run -- npm run build`
- **Resultado esperado**: salida 0.

## Casos

### PP-AUT-01 — Enlace mágico de un solo uso y caducidad
- **Cubre**: CA-AUT-01 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "un solo uso"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "caducado"`
- **Resultado esperado**: salida 0 en ambos.

### PP-AUT-02 — Correo sin acceso
- **Cubre**: CA-AUT-02 · **Tipo**: curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"nadie@example.org"}' http://aeris-web:3000/api/auth/magic-link`
  2. `npm run test:stack:run -- curl -fsS "http://aeris-mailpit:8025/api/v1/search?query=to:nadie@example.org"`
- **Resultado esperado**: `202`; la búsqueda (hecha 5 s después, `npm run test:stack:run -- sleep 5` entre los dos pasos) devuelve `"messages_count":0`.
- **Además**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "sin acceso"` → salida 0 (incluye membresías rechazada y suspendida sin invitación activa).

### PP-AUT-03 — Administradores del hospital
- **Cubre**: CA-AUT-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "administradores del hospital"`
- **Resultado esperado**: salida 0; `email_verified_at` nulo antes del primer acceso y con valor después; entra como `admin` `active`.

### PP-AUT-04 — Estados sin acceso
- **Cubre**: CA-AUT-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/access-states.int.test.ts`
- **Resultado esperado**: salida 0; pendiente, rechazado y suspendido → 403 en la ruta de prueba y 200 en `/api/me`.

### PP-AUT-05 — Promoción de curso
- **Cubre**: CA-AUT-05 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts`
- **Resultado esperado**: salida 0.

### PP-AUT-06 — Baja completa
- **Cubre**: CA-AUT-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "baja completa"`
- **Resultado esperado**: salida 0.

### PP-AUT-07 — Límite de solicitudes por correo
- **Cubre**: CA-AUT-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/rate-limit.int.test.ts -t "por correo"`
- **Resultado esperado**: salida 0; la sexta da 429.

### PP-AUT-08 — Flujo e2e de acceso
- **Cubre**: CA-AUT-01, CA-AUT-08, CA-AUT-12, CA-AUT-15 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/login.spec.ts`
- **Resultado esperado**: salida 0; incluye «elegir hospital» con `multi@aeris.example`.

### PP-AUT-09 — Usuario con dos hospitales
- **Cubre**: CA-AUT-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "dos hospitales"`
- **Resultado esperado**: salida 0.

### PP-AUT-10 — Cambio de hospital emite sesión nueva
- **Cubre**: CA-AUT-09, CA-AUT-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "sesión nueva"`
- **Resultado esperado**: salida 0; la cookie antigua da 401; un `hospitalId` ajeno da 403.

### PP-AUT-11 — Baja en un hospital no afecta a otro
- **Cubre**: CA-AUT-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "baja parcial"`
- **Resultado esperado**: salida 0.

### PP-AUT-12 — Abrir el enlace no lo gasta (aplicación arrancada)
- **Cubre**: CA-AUT-12, CA-AUT-01 · **Tipo**: curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"admin2@valme.example"}' http://aeris-web:3000/api/auth/magic-link`
  2. `npm run test:stack:run -- curl -fsS "http://aeris-mailpit:8025/api/v1/search?query=to:admin2@valme.example"` (tomar el `ID` del primer mensaje; el envío no es inmediato: si `messages_count` es 0, repetir cada 2 s hasta 20 s antes de darlo por fallido. La cuenta `admin2` es solo de este caso)
  3. `npm run test:stack:run -- curl -fsS http://aeris-mailpit:8025/api/v1/message/<ID>` (tomar de `Text` la URL `http://aeris-web:3000/acceso/entrar#token=<TOKEN>`)
  4. Dos veces: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/acceso/entrar`
  5. `npm run test:stack:run -- curl -s -D - -o /dev/null -X POST -H "content-type: application/json" -d '{"token":"<TOKEN>"}' http://aeris-web:3000/api/auth/redeem`
  6. `npm run test:stack:run -- curl -fsS -H "cookie: aeris_session=<VALOR>" http://aeris-web:3000/api/me` (valor del `Set-Cookie` del paso 5)
  7. Repetir el paso 5.
  8. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "cookie: aeris_session=<VALOR>" http://aeris-web:3000/api/auth/logout`
  9. Repetir el paso 6 sin `-f`, con `-s -o /dev/null -w "%{http_code}"`.
- **Resultado esperado**: 1 → `202`; 4 → `200`; 5 → `204` con `Set-Cookie: aeris_session=…` que lleva `HttpOnly` y `SameSite=Lax`, y no lleva `Secure` (el stack usa `http`); 6 → `membership.role` `admin` y `hospital.name` «Hospital Universitario de Valme»; 7 → `400` `InvalidToken`; 8 → `204`; 9 → `401`.

### PP-AUT-13 — Curso actual en la solicitud
- **Cubre**: CA-AUT-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/membership-request.int.test.ts -t "curso actual"`
- **Resultado esperado**: salida 0; R3 con dos años → R3 hoy, R4 en el siguiente aniversario; fecha incompatible → 422 `CourseMismatch`.

### PP-AUT-14 — Nueva solicitud tras un rechazo
- **Cubre**: CA-AUT-14 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/membership-request.int.test.ts -t "tras un rechazo"`
- **Resultado esperado**: salida 0; una sola fila, en `pending`.

### PP-AUT-15 — Administrador sembrado, de principio a fin
- **Cubre**: CA-AUT-15 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/login.spec.ts -g "administrador sembrado"`
- **Resultado esperado**: salida 0.

### PP-AUT-16 — Solicitud aprobada con la sesión abierta
- **Cubre**: CA-AUT-16 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "aprobada después"`
- **Resultado esperado**: salida 0.

### PP-AUT-17 — Origen ajeno rechazado
- **Cubre**: CA-AUT-17 · **Tipo**: Vitest + curl
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/origin.test.ts`
  2. `npm run test:stack:run -- curl -s -w " %{http_code}" -X POST -H "origin: https://otro.example" -H "content-type: application/json" -d '{"email":"origen@example.org"}' http://aeris-web:3000/api/auth/magic-link`
  3. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "origin: http://aeris-web:3000" -H "content-type: application/json" -d '{"email":"origen@example.org"}' http://aeris-web:3000/api/auth/magic-link`
- **Resultado esperado**: 1 → salida 0; 2 → `"error":"Forbidden"` y `403`; 3 → `202`.

### PP-AUT-18 — Límite de solicitudes por IP
- **Cubre**: CA-AUT-18 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/rate-limit.int.test.ts -t "por IP"`
- **Resultado esperado**: salida 0; la vigésima primera da 429.

### PP-AUT-19 — Rutas declaradas y privacidad
- **Cubre**: CA-AUT-04, CA-REG-05, CA-REG-06, CA-REG-11 (definición de hecho de piezas con endpoints) · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0, sin tests omitidos.

### PP-AUT-20 — Regresión de integración y de extremo a extremo
- **Cubre**: CA-AUT-01..21 (configuración, arranque y portada) · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npm run test:integration`
  2. `npm run test:stack:run -- npx playwright test` (todo, incluido `e2e/smoke.spec.ts`)
- **Resultado esperado**: salida 0 en ambos.

### PP-AUT-21 — Hospital archivado
- **Cubre**: CA-AUT-19 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "hospital archivado"`
- **Resultado esperado**: salida 0; sin correo, sesión previa 401, sin cambio ni solicitud; la cuenta de plataforma sigue entrando.

### PP-AUT-22 — Cuenta de plataforma
- **Cubre**: CA-AUT-20 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "cuenta de plataforma"`
- **Resultado esperado**: salida 0.

### PP-AUT-23 — `APP_URL` obligatoria y válida
- **Cubre**: CA-AUT-21 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/config.test.ts scripts/env-templates.test.ts`
- **Resultado esperado**: salida 0.

## Pruebas globales del módulo

## Comprobaciones manuales

- Aspecto del correo recibido y del flujo en un móvil real; abrir el enlace desde un correo corporativo con filtro antiphishing.
- **Antes de fusionar**: el `.env` de producción tiene `SMTP_URL`, `MAIL_FROM` y `APP_URL` con `https`; el nginx del host tiene `proxy_set_header X-Real-IP $remote_addr;`.
- Tras desplegar: pedir un enlace a un administrador real y comprobar que llega.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — Revisión del arquitecto: PP-AUT-21..23; PP-AUT-02, 04, 08, 12 y 20 ajustados (#11)
- 2026-12-29 — Plan de 1a: PP-AUT-G2..G5 y PP-AUT-12..20; PP-AUT-01, 03, 04, 07, 08 actualizados (#11)
- 2026-12-29 — `db:seed:test` y URL `aeris-web`/`aeris-mailpit`; PP-AUT-03 verifica CA-AUT-03 redactado de nuevo (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-AUT-09..11 (hospital activo, Q9) (#2)

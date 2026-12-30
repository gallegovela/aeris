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
- **Además**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "sin acceso"` → salida 0 (incluye membresía suspendida e invitación usada o retirada).

### PP-AUT-03 — Administradores del hospital
- **Cubre**: CA-AUT-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "administradores del hospital"`
- **Resultado esperado**: salida 0; `email_verified_at` nulo antes del primer acceso y con valor después; entra como `admin` `active`.

### PP-AUT-04 — Estados sin acceso
- **Cubre**: CA-AUT-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/access-states.int.test.ts`
- **Resultado esperado**: salida 0; suspendido y sin membresía → 403 en la ruta de prueba y 200 en `/api/me` (#13).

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
- **Resultado esperado**: 1 → `202`; 4 → `200`; 5 → `204` con `Set-Cookie: aeris_session=…` que lleva `HttpOnly` y `SameSite=Lax`, y no lleva `Secure` (el stack usa `http`); 6 → `membership.isAdmin` `true` y `hospital.name` «Hospital Universitario de Valme»; 7 → `400` `InvalidToken`; 8 → `204`; 9 → `401`.

### ~~PP-AUT-13~~ (retirado #13: sustituido por PP-CUR-03)

### ~~PP-AUT-14~~ (retirado #13: no hay rechazo)

### PP-AUT-15 — Administrador sembrado, de principio a fin
- **Cubre**: CA-AUT-15 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/login.spec.ts -g "administrador sembrado"`
- **Resultado esperado**: salida 0.

### PP-AUT-16 — Invitación aceptada con la sesión abierta
- **Cubre**: CA-AUT-16 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "aceptada después"`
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
- **Cubre**: CA-AUT-01..27 (configuración, arranque y portada) · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npm run test:integration`
  2. `npm run test:stack:run -- npx playwright test` (todo, incluido `e2e/smoke.spec.ts`)
- **Resultado esperado**: salida 0 en ambos.

### PP-AUT-21 — Hospital archivado
- **Cubre**: CA-AUT-19 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "hospital archivado"`
- **Resultado esperado**: salida 0; sin correo, sesión previa 401, sin cambio ni aceptación; la cuenta de plataforma sigue entrando.

### PP-AUT-22 — Cuenta de plataforma
- **Cubre**: CA-AUT-20 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "cuenta de plataforma"`
- **Resultado esperado**: salida 0.

### PP-AUT-23 — `APP_URL` obligatoria y válida
- **Cubre**: CA-AUT-21 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/config.test.ts scripts/env-templates.test.ts`
- **Resultado esperado**: salida 0.

### PP-AUT-24 — Registro de un envío aceptado
- **Cubre**: CA-AUT-22 · **Tipo**: Vitest + BD + curl
- **Precondiciones**: `db:seed:test`. `tutor@valme.example` solo lo usa este caso.
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "aceptado"`
  2. `npm run test:stack:run -- node -e "console.log(require('node:crypto').createHash('sha256').update('tutor@valme.example').digest('hex').slice(0,8))"` (huella)
  3. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "x-real-ip: 192.0.2.24" -H "content-type: application/json" -d '{"email":"tutor@valme.example"}' http://aeris-web:3000/api/auth/magic-link`
  4. `npm run test:stack:run -- sleep 5`
  5. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 → salida 0; 3 → `202`; 5 → con `"email":"<huella>"` hay, en orden, `"event":"mail.requested"`, `"mail.sending"` y `"mail.accepted"` con el **mismo** `requestId`; la última lleva `durationMs`, `messageId` y `response` que empieza por `250`. Ninguna línea dice «entregado».

### PP-AUT-25 — Registro de un correo sin acceso
- **Cubre**: CA-AUT-23 · **Tipo**: Vitest + BD + curl
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "sin acceso"`
  2. `npm run test:stack:run -- node -e "console.log(require('node:crypto').createHash('sha256').update('pp25-sin-acceso@example.org').digest('hex').slice(0,8))"`
  3. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "x-real-ip: 192.0.2.25" -H "content-type: application/json" -d '{"email":"pp25-sin-acceso@example.org"}' http://aeris-web:3000/api/auth/magic-link`
  4. `npm run test:stack:run -- sleep 5`
  5. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 → salida 0; 3 → `202`; 5 → con esa huella hay `mail.requested` y `mail.no_access` con el mismo `requestId`, y ninguna `mail.sending`.

### PP-AUT-26 — Registro del límite superado
- **Cubre**: CA-AUT-24 · **Tipo**: Vitest + BD + curl
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "límite"`
  2. `npm run test:stack:run -- node -e "console.log(require('node:crypto').createHash('sha256').update('pp26-limite@example.org').digest('hex').slice(0,8))"`
  3. Seis veces: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "x-real-ip: 192.0.2.26" -H "content-type: application/json" -d '{"email":"pp26-limite@example.org"}' http://aeris-web:3000/api/auth/magic-link`
  4. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 → salida 0 (incluye «por correo» y «por IP»); 3 → cinco `202` y el sexto `429`; 4 → una línea `mail.rate_limited` con esa huella, `"limit":"correo"` y `"level":40`.

### PP-AUT-27 — Fallo al enviar: fase y diagnóstico
- **Cubre**: CA-AUT-25 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "servidor inaccesible"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "mensaje rechazado"`
  3. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "fallo antes de enviar"`
- **Resultado esperado**: salida 0 en los tres; `mail.failed` con `stage` y `error.code`; en el rechazo, además `command` y `responseCode` 550; en «fallo antes de enviar» (tabla `magic_link` renombrada en el esquema temporal), `stage` «guardar enlace» y `code` `42P01`, sin la dirección ni el hash del token.

### PP-AUT-28 — El registro no lleva datos personales ni secretos
- **Cubre**: CA-AUT-26 · **Tipo**: Vitest + revisión del registro
- **Precondiciones**: ejecutar después de PP-AUT-24..26.
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/src/auth/mail-log.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/mail-log.int.test.ts -t "sin datos personales"`
  3. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 y 2 → salida 0; 3 → la salida no contiene `tutor@valme.example`, `pp25-sin-acceso@`, `pp26-limite@`, `/acceso/entrar#token=`, `#token=` ni `smtp://`.

### PP-AUT-29 — Verificación del servidor de correo al arrancar
- **Cubre**: CA-AUT-27 · **Tipo**: Vitest + BD (imagen `runtime`) + registro
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/mail-startup.int.test.ts`
  2. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 → salida 0 (con servidor inaccesible: `mail.verify_failed` con `error.code` y `/api/health` 200); 2 → `mail.config` con `"host":"aeris-mailpit"`, `"port":1025`, `"secure":false`, `"hasCredentials":false`, `"appOrigin":"http://aeris-web:3000"`, y `mail.verify_ok`. Si aparece `mail.verify_failed`, comprobar antes que `aeris-mailpit` estaba arrancado (`web` no lo espera) y reiniciar `web` antes de darlo por un defecto.

### PP-AUT-30 — Invitado entra con un proveedor
- **Cubre**: CA-AUT-28 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "invitado sin cuenta verificada"`
- **Resultado esperado**: salida 0.

### PP-AUT-31 — Miembro activo con Google o LinkedIn
- **Cubre**: CA-AUT-29 · **Tipo**: Vitest + BD (proveedor simulado)
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "miembro activo"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "descubrimiento en subruta"`
- **Resultado esperado**: salida 0 en ambos (el segundo, con la forma de LinkedIn: documento bajo `/oauth` que declara otro emisor).

### PP-AUT-32 — Correo sin acceso con un proveedor
- **Cubre**: CA-AUT-30 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "sin acceso"`
- **Resultado esperado**: salida 0.

### PP-AUT-33 — Correo ausente o no verificado
- **Cubre**: CA-AUT-31 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "correo no verificado"`
- **Resultado esperado**: salida 0.

### PP-AUT-34 — Vuelta no válida
- **Cubre**: CA-AUT-32 · **Tipo**: Vitest
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "intercambio no válido"`
  2. `npm run test:stack:run -- npx vitest run apps/server/src/auth/oidc-flow.test.ts apps/server/src/auth/oidc.test.ts`
- **Resultado esperado**: salida 0 en ambos.

### PP-AUT-35 — Sin credenciales (aplicación arrancada)
- **Cubre**: CA-AUT-33 · **Tipo**: curl + Vitest (imagen `runtime`) + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/auth/providers`
  2. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/auth/oidc/google/start`
  3. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/auth/oidc/linkedin/callback`
  4. `npm run test:stack:run -- npx vitest run apps/server/src/config.test.ts -t "sin credenciales"`
  5. `npm run test:stack:run -- npx vitest run apps/server/test/oidc-startup.int.test.ts`
  6. `npm run test:stack:run -- npx playwright test e2e/sso.spec.ts -g "sin proveedores"`
- **Resultado esperado**: 1 → `{"providers":[]}`; 2 y 3 → `404`; 4 y 5 → salida 0 (con solo las credenciales de Google la imagen `runtime` arranca, `/api/health` da 200, lista solo `google` y LinkedIn da 404); 6 → salida 0 (en `/acceso` está el formulario de correo y ningún «Continuar con»).

### PP-AUT-36 — Proveedor añadido por configuración, de principio a fin
- **Cubre**: CA-AUT-34, CA-AUT-28 · **Tipo**: Vitest + Playwright
- **Precondiciones**: `db:seed:test`.
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "proveedor adicional"`
  2. `npm run test:stack:run -- npx playwright test e2e/sso.spec.ts`
- **Resultado esperado**: salida 0 en ambos; el e2e ve «Continuar con Proveedor de pruebas», entra, llega a `/acceso/perfil` y ve «Te han invitado como», y al cancelar ve «Has cancelado el acceso».

### PP-AUT-37 — Registro sin datos personales ni secretos
- **Cubre**: CA-AUT-35 · **Tipo**: Vitest + BD + registro
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "sin datos personales"`
  2. `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" "http://aeris-web:3000/api/auth/oidc/google/callback?code=pp37-codigo&state=pp37-state"`
  3. `npm run test:stack:logs -- web`
- **Resultado esperado**: 1 → salida 0; 2 → `404`; 3 → la salida no contiene `pp37-codigo` ni `pp37-state`, y hay una línea `"event":"sso.config"` con `"providers":[]`.

### PP-AUT-38 — Límite por IP en las rutas nuevas
- **Cubre**: CA-AUT-36 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "límite por IP"`
- **Resultado esperado**: salida 0.

### PP-AUT-39 — Página de condiciones
- **Cubre**: CA-AUT-37 · **Tipo**: curl + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- curl -fsS -D - http://aeris-web:3000/condiciones.html`
  2. `npm run test:stack:run -- npx playwright test e2e/sso.spec.ts -g "condiciones"`
- **Resultado esperado**: 1 → `200`, `content-type` `text/html` y el texto contiene `Condiciones y privacidad`, `Responsable del tratamiento`, `nombre y apellidos`, `Encargados del tratamiento`, `[COMPLETAR: proveedor del servidor]`, `[COMPLETAR: proveedor del correo]` y `Acceso con Google o LinkedIn` (no es el `index.html` de la aplicación: sin `id="root"`); 2 → salida 0.

### PP-AUT-40 — Proveedor caído
- **Cubre**: CA-AUT-38 · **Tipo**: Vitest + BD + Mailpit
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts -t "proveedor caído"`
- **Resultado esperado**: salida 0.

### PP-AUT-41 — Cambio a un hospital ajeno sin rol de plataforma
- **Cubre**: CA-AUT-10 (#27) · **Tipo**: Vitest + BD + Mailpit
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "sin rol de plataforma"`
- **Resultado esperado**: salida 0 en ambos; 403 `NotAMember`, sin cookie nueva y la sesión sigue en su hospital.

### PP-AUT-42 — Hospitales consultables en `/api/me`
- **Cubre**: CA-AUT-39 (#27) · **Tipo**: Vitest + BD + Mailpit
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "hospitales consultables"`
- **Resultado esperado**: salida 0; la plataforma recibe los hospitales activos (no el archivado), y tras elegir uno ajeno `membership: null` con `memberships: []`; un tutor recibe `platformHospitals: []`.

### PP-AUT-43 — Migración de `session` sobre sesiones existentes
- **Cubre**: CA-AUT-40 (#27) · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/db/src/session-migration.int.test.ts`
  2. `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: (1) salida 0, sin omitidos; (2) `Sin cambios`.

## Pruebas globales del módulo

## Comprobaciones manuales

- Aspecto del correo recibido y del flujo en un móvil real; abrir el enlace desde un correo corporativo con filtro antiphishing.
- **Antes de fusionar**: el `.env` de producción tiene `SMTP_URL`, `MAIL_FROM` y `APP_URL` con `https`; el nginx del host tiene `proxy_set_header X-Real-IP $remote_addr;`.
- Tras desplegar: pedir un enlace a un administrador real y comprobar que llega.
- Tras desplegar (#16): en `docker compose -p aeris-prod logs app`, revisar `mail.config`, `mail.verify_ok` o `mail.verify_failed`, y las líneas de la huella de ese administrador.

- **Antes de usar Google o LinkedIn en producción** (#19): aplicaciones creadas con las direcciones de retorno de [design](design.md) §Aplicación y configuración; las variables `OIDC_*` en el `.env` de producción; textos «[COMPLETAR: …]» de `condiciones.html` rellenados y validados por el delegado de protección de datos; conviene que el nginx del host no registre la consulta de `/api/auth/oidc/`.
- **Antes de usar LinkedIn en producción** (#19): `curl -fsS https://www.linkedin.com/oauth/.well-known/openid-configuration` y comprobar que `issuer` es `https://www.linkedin.com`; si no, ajustar la entrada `linkedin` de `providers.ts`.
- **Tras desplegar** (#19): un acceso real con Google y otro con LinkedIn, y uno cancelado. No verificado: que el comportamiento real de LinkedIn coincida con su documentación, y los requisitos de publicación de ambos. Si LinkedIn falla, revisar `sso.failed` en `docker compose -p aeris-prod logs app`.
- Aspecto de la pantalla de acceso y de las condiciones a 390 px.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-30 — PP-AUT-41..43 (consulta de plataforma) (#27)
- 2026-12-30 — Revisión del arquitecto: PP-AUT-31, 35 y 39 ampliados y consulta del documento de LinkedIn (#19)
- 2026-12-30 — PP-AUT-30..40 (Google, LinkedIn, proveedor simulado y condiciones) y comprobaciones manuales (#19)
- 2026-12-30 — Revisión del arquitecto: PP-AUT-27 precisado y nota en PP-AUT-29 (#16)
- 2026-12-30 — PP-AUT-24..29 (registro del envío y verificación al arrancar); PP-AUT-20 ampliado (#16)
- 2026-12-29 — Retirados PP-AUT-13 y 14; PP-AUT-02, 04, 12, 16 y 21 ajustados al modelo de inscripciones (#13)
- 2026-12-29 — Revisión del arquitecto: PP-AUT-21..23; PP-AUT-02, 04, 08, 12 y 20 ajustados (#11)
- 2026-12-29 — Plan de 1a: PP-AUT-G2..G5 y PP-AUT-12..20; PP-AUT-01, 03, 04, 07, 08 actualizados (#11)
- 2026-12-29 — `db:seed:test` y URL `aeris-web`/`aeris-mailpit`; PP-AUT-03 verifica CA-AUT-03 redactado de nuevo (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-AUT-09..11 (hospital activo, Q9) (#2)

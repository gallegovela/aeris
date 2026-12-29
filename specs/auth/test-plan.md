# Plan de pruebas · Autenticación

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-AUT-G1 — App viva
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: JSON con `"status":"ok"`.

## Casos

### PP-AUT-01 — Enlace mágico de un solo uso
- **Cubre**: CA-AUT-01 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "un solo uso"`
- **Resultado esperado**: salida 0.

### PP-AUT-02 — No invitado
- **Cubre**: CA-AUT-02 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d '{"email":"nadie@example.org"}' http://aeris-web:3000/api/auth/magic-link` y `npm run test:stack:run -- curl -fsS "http://aeris-mailpit:8025/api/v1/search?query=to:nadie@example.org"`
- **Resultado esperado**: `202`; la búsqueda devuelve `"messages_count":0`.

### PP-AUT-03 — Administradores reservados
- **Cubre**: CA-AUT-03 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "admins invitados"`
- **Resultado esperado**: salida 0; el administrador creado con el hospital tiene `email_verified_at` nulo antes del primer acceso, y después queda verificado y entra como `admin` activo (#6).

### PP-AUT-04 — Estados sin acceso
- **Cubre**: CA-AUT-04 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/access-states.int.test.ts`
- **Resultado esperado**: salida 0; pendiente, rechazado y suspendido → 403.

### PP-AUT-05 — Promoción de curso
- **Cubre**: CA-AUT-05 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/course.test.ts`
- **Resultado esperado**: salida 0.

### PP-AUT-06 — Baja completa
- **Cubre**: CA-AUT-06 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/auth.int.test.ts -t "baja completa"`
- **Resultado esperado**: salida 0.

### PP-AUT-07 — Límite de solicitudes
- **Cubre**: CA-AUT-07 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/rate-limit.int.test.ts`
- **Resultado esperado**: salida 0; la sexta da 429.

### PP-AUT-09 — Usuario con dos hospitales
- **Cubre**: CA-AUT-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "dos hospitales"` (usa `multi@aeris.example`)
- **Resultado esperado**: salida 0; sin hospital → 409 `NoActiveHospital`; tras `switch` a Valme solo ve datos de Valme.

### PP-AUT-10 — Cambio de hospital emite sesión nueva
- **Cubre**: CA-AUT-09, CA-AUT-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "sesión nueva"`
- **Resultado esperado**: salida 0; la cookie antigua da 401; un `hospitalId` ajeno da 403.

### PP-AUT-11 — Baja en un hospital no afecta a otro
- **Cubre**: CA-AUT-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospital-switch.int.test.ts -t "baja parcial"`
- **Resultado esperado**: salida 0.

### PP-AUT-08 — Flujo e2e de acceso
- **Cubre**: CA-AUT-01, CA-AUT-03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/login.spec.ts`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Aspecto del correo recibido y del flujo en un móvil real.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — `db:seed:test` y URL `aeris-web`/`aeris-mailpit`; PP-AUT-03 verifica CA-AUT-03 redactado de nuevo (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-AUT-09..11 (hospital activo, Q9) (#2)

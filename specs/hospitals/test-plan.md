# Plan de pruebas · Hospitales

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow). PostgreSQL y Garage son los del servidor, en la red `gvinfra`.
2. `npm run test:stack:run -- npm run db:migrate`
3. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-HOS-G1 — Valme y `prueba` sembrados
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; existen `valme` y `prueba`, cada uno con ≥1 administrador activo; existe una cuenta con rol de plataforma y sin membresía.

## Casos

### PP-HOS-01 — Crear hospital
- **Cubre**: CA-HOS-01, CA-HOS-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospitals.int.test.ts`
- **Resultado esperado**: salida 0; con uno o dos correos → 201 y, antes de ningún acceso, cada correo tiene cuenta sin verificar y membresía `admin` activa (CA-HOS-01, #6); con `adminEmails: []` → 422.

### PP-HOS-02 — Aislamiento entre hospitales
- **Cubre**: CA-HOS-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/isolation.int.test.ts`
- **Resultado esperado**: salida 0; todas las rutas con id ajeno devuelven 404.

### PP-HOS-03 — Alias por hospital
- **Cubre**: CA-HOS-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.alias.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-HOS-04 — Rol de plataforma
- **Cubre**: CA-HOS-05 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/hospitals`
- **Resultado esperado**: `401` (sin sesión). Con sesión de residente (en PP-HOS-01): 403.

### PP-HOS-05 — No dejar un hospital sin administrador
- **Cubre**: CA-HOS-06, CA-HOS-07, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.int.test.ts`
- **Resultado esperado**: salida 0; suspender, cambiar rol y baja del único admin → 409 `LastAdmin`; con dos admins, uno suspende al otro (204) y el segundo ya no puede suspender al primero (409).

### PP-HOS-06 — Concurrencia
- **Cubre**: CA-HOS-08, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.concurrent.int.test.ts`
- **Resultado esperado**: salida 0; en 20 repeticiones de dos suspensiones simultáneas queda siempre exactamente 1 admin activo.

### PP-HOS-07 — Disparador de BD
- **Cubre**: CA-HOS-09, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.trigger.int.test.ts`
- **Resultado esperado**: salida 0; un `UPDATE membership SET status='suspended'` directo sobre el único admin falla al confirmar con el error del disparador.

### PP-HOS-08 — Plataforma sin datos de negocio y último administrador de plataforma
- **Cubre**: CA-HOS-10, CA-HOS-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-no-business.int.test.ts apps/server/test/platform-roles.int.test.ts`
- **Resultado esperado**: salida 0; la cuenta de plataforma sin membresía recibe 403/404 en módulos, seguimiento y práctica; retirar el último `platform_admin` → 409 `LastPlatformAdmin`.

### PP-HOS-09 — Variables de un solo uso
- **Cubre**: RF-HOS-07 (arranque de plataforma), Valme sembrado · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed-once.int.test.ts`
- **Resultado esperado**: salida 0; en un esquema temporal vacío (#6), tras ejecutar el seed de producción con `PLATFORM_BOOTSTRAP_EMAIL` y `SEED_HOSPITAL_ADMINS`, una segunda ejecución con otros valores no crea cuentas, membresías ni roles de plataforma nuevos (las variables no se vuelven a leer).

## Comprobaciones manuales

Pantalla `/plataforma/hospitales` (fuera del piloto).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — `db:seed:test`, URL `aeris-web`, PP-HOS-01 (CA-HOS-01) y PP-HOS-09 en esquema vacío propio (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-HOS-05..08 (mínimo un administrador, plataforma) (#2)
- 2026-12-26 — PP-HOS-09 variables de un solo uso (#2, revisión del arquitecto)

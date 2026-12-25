# Plan de pruebas · Hospitales

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed`

## Comprobaciones generales

### PP-HOS-G1 — Valme sembrado
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; existe `valme` con 2 `reserved_admin`.

## Casos

### PP-HOS-01 — Crear hospital
- **Cubre**: CA-HOS-01, CA-HOS-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospitals.int.test.ts`
- **Resultado esperado**: salida 0; con dos correos → 201; con uno → 422.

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
- **Pasos**: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://web:3000/api/hospitals`
- **Resultado esperado**: `401` (sin sesión). Con sesión de residente (cubierto en PP-HOS-01): 403.

## Comprobaciones manuales

Pantalla `/plataforma/hospitales` (fuera del piloto).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)

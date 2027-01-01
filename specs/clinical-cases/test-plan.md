# Plan de pruebas · Casos clínicos

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Las pruebas usan solo datos ficticios y no dan por hecho que la base de datos esté vacía. En los casos de Vitest no se usa `-t`: se ejecuta el fichero entero, y los nombres citados deben aparecer entre sus pruebas.

## Comprobaciones generales

La CI no está activa: estas comprobaciones son la regresión completa.

### PP-CAS-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint` y `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-CAS-G2 — Unitarios, specs y versiones
- **Pasos**: `npm run test:stack:run -- npm test`, `npm run test:stack:run -- npm run check:specs` y `npm run test:stack:run -- npm run check:versions`
- **Resultado esperado**: salida 0 en los tres.

### PP-CAS-G3 — Sin migraciones pendientes
- **Pasos**: `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0 y «Sin cambios».

### PP-CAS-G4 — Integración completa
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0. Incluye el test de privacidad con las 7 operaciones de casos (CA-REG-05, 06 y 11).

### PP-CAS-G5 — Extremo a extremo completo
- **Pasos**: `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0.

## Casos

### PP-CAS-01 — Decisión y versiones
- **Cubre**: CA-CAS-01, CA-CAS-02, CA-CAS-03, CA-CAS-04, CA-CAS-09, CA-CAS-15 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.int.test.ts`
- **Resultado esperado**: salida 0. «decide»: una fila para la versión y respuesta con explicación y referencia; «409»: segunda decisión rechazada y la primera intacta; «versión 2»: se puede decidir y quedan dos filas; «borrador»: 404 y fuera de la lista; «sin solución»: la respuesta previa no tiene las claves `referenceOption` ni `explanation`; «caso cambiado»: 409 y ninguna fila.

### PP-CAS-02 — Sin efecto en avance
- **Cubre**: CA-CAS-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.isolation.int.test.ts`
- **Resultado esperado**: salida 0; tras decidir, mismas confirmaciones, módulos completados, logros y avance en `GET /api/modules`.

### PP-CAS-03 — Acceso y privacidad
- **Cubre**: CA-CAS-06, CA-CAS-10, CA-CAS-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.authz.int.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`. «decisiones»: ninguna respuesta docente las incluye; «otro itinerario» y «otro hospital»: 404 sin cambios; «plataforma»: lee lista y detalle y recibe 403 al crear y editar.

### PP-CAS-04 — Seed
- **Cubre**: CA-CAS-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; 2 casos publicados.

### PP-CAS-05 — e2e
- **Cubre**: CA-CAS-01, CA-CAS-12, CA-CAS-14, CA-CAS-15 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/cases.spec.ts`
- **Resultado esperado**: salida 0; incluye los casos «crear, previsualizar y publicar» (aviso de datos de pacientes; la vista previa muestra la explicación sin peticiones distintas de `GET` bajo `/api/`), «decidir» (desde la ficha; tras recargar sigue «Resuelto»), «caso cambiado» (el residente elige, el tutor edita y el residente confirma sin recargar: aviso «El caso ha cambiado», ninguna opción marcada y el caso sigue «Pendiente»), «consulta» y «390».

### PP-CAS-06 — Publicar no crea versión
- **Cubre**: CA-CAS-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.versions.int.test.ts packages/db/src/case-published-migration.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`; tras «despublicar» y volver a publicar, o guardar «sin cambios», hay las mismas versiones y el caso sigue decidido; la migración conserva publicado y borrador.

### PP-CAS-07 — Imagen para el residente
- **Cubre**: CA-CAS-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/cases.image.int.test.ts`
- **Resultado esperado**: salida 0; 200 publicado y visible; 404 en borrador, módulo no asignado o sin publicar e imagen solo en una versión anterior.

### PP-CAS-08 — `requisites.md` actualizado
- **Cubre**: RF-CAS-06 (documentación) · **Tipo**: documental
- **Pasos**: `npm run test:stack:run -- sh -c '! grep -n "PENDIENTE.*estructura exacta del caso" requisites.md'`
- **Resultado esperado**: salida 0 y sin líneas.

## Comprobaciones manuales

- Revisión docente del contenido clínico ficticio (pendiente del cliente).
- Zoom de la imagen de un caso en un móvil real.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2027-01-01 — Regresión completa; PP-CAS-01 a 05 ampliados y PP-CAS-06 a 08 nuevos para CA-CAS-08..15 (#43)
- 2027-01-01 — PP-CAS-05 añade «caso cambiado» y cubre CA-CAS-15 (revisión del arquitecto, #43)

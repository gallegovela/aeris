# Plan de pruebas · Biblioteca

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Las pruebas usan solo datos ficticios y no dan por hecho que la base de datos esté vacía.

## Comprobaciones generales

### PP-BIB-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint` y `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-BIB-G2 — Unitarios y specs
- **Pasos**: `npm run test:stack:run -- npm test` y `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0 en ambos.

### PP-BIB-G3 — Sin migraciones pendientes
- **Pasos**: `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0, sin cambios de esquema.

## Casos

### PP-BIB-01 — Recursos por perfil y aislamiento
- **Cubre**: CA-BIB-01, CA-BIB-04, CA-BIB-05, CA-BIB-06, CA-BIB-07, CA-BIB-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/library.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0 y `Test Files  1 passed (1)`, sin pruebas omitidas, y la lista muestra como superados los casos «piloto del residente», «no asignado», «tutor», «otro hospital», «consulta de plataforma», «empezado» y «suspendido».

### PP-BIB-02 — Enlace no HTTPS
- **Cubre**: CA-BIB-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/modules.schema.test.ts apps/server/test/modules.publish.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)` (incluyen el rechazo de `http://` en la bibliografía).

### PP-BIB-03 — Buscador y menú
- **Cubre**: CA-BIB-02, CA-BIB-12 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/library/library-view.test.ts apps/web/src/components/layout/nav-items.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`.

### PP-BIB-04 — e2e del residente
- **Cubre**: CA-BIB-01, CA-BIB-02, CA-BIB-08, CA-BIB-12 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/library.spec.ts -g "residente"`
- **Resultado esperado**: salida 0, al menos 1 prueba superada; llega desde el menú, ve las 4 referencias, «Bolonia» deja una, el enlace lleva `target="_blank"` y `rel="noopener noreferrer"` y no hay «Editar recursos».

### PP-BIB-05 — e2e de edición, consulta de plataforma y móvil
- **Cubre**: CA-BIB-05, CA-BIB-07, CA-BIB-09, CA-BIB-11 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/library.spec.ts -g "editar recursos|plataforma|390"`
- **Resultado esperado**: salida 0 y al menos 3 pruebas superadas, sin omitidas.

### PP-BIB-06 — Sin sesión
- **Cubre**: CA-BIB-04 (solo con sesión) · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/library`
- **Resultado esperado**: imprime `401`.

### PP-BIB-07 — Rutas declaradas, privacidad y barrera
- **Cubre**: CA-BIB-06, CA-BIB-07; CA-REG-05, CA-REG-06, CA-REG-11 sobre `GET /api/library` · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  4 passed (4)`.
- **Pasos**: `npm run test:stack:run -- grep -c "GET /api/library" apps/server/test/support/privacy.ts`
- **Resultado esperado**: imprime `2` (sonda y lectura de plataforma).

### PP-BIB-08 — `requisites.md`
- **Cubre**: CA-BIB-13 · **Tipo**: documental
- **Pasos**: `npm run test:stack:run -- sh -c 'grep -c "PENDIENTE.*ficheros subidos (PDF)" requisites.md; grep -c "resuelto (Q42 de #1)" requisites.md; grep -c "categorías pendientes sin priorizar" requisites.md; grep -cE "^\| 2027-01-01 \| La Biblioteca sale sin categorías.*\| Biblioteca \(#39\) \| Arquitecto \|" requisites.md'`
- **Resultado esperado**: imprime, en este orden, `0`, `1`, `2` (M11 y §5) y `1` (fila de §6).

### PP-BIB-09 — Regresión
- **Cubre**: CA-BIB-12, CA-NAV-10, CA-NAV-11 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run test:integration` y `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0 en ambos.

## Comprobaciones manuales

- Aspecto de la página frente a la captura de la Biblioteca en `diseño/` (11.00.25).
- Las referencias reales (título, fuente y enlace) las revisa el cliente.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2027-01-01 — PP-BIB-01..03 reescritos, PP-BIB-04..09 y G2..G3 para CA-BIB-04..13 (#39)

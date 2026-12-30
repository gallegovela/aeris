# Plan de pruebas · Módulos formativos

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Las pruebas usan solo datos ficticios y no dan por hecho que la base de datos esté vacía.

## Comprobaciones generales

### PP-MOD-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint` y `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-MOD-G2 — Unitarios y specs
- **Pasos**: `npm run test:stack:run -- npm test` y `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0 en ambos.

### PP-MOD-G3 — Sin migraciones pendientes
- **Pasos**: `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0, sin cambios de esquema.

## Casos

### PP-MOD-01 — Visibilidad por perfil
- **Cubre**: CA-MOD-01, CA-MOD-02, CA-MOD-06, CA-MOD-09, CA-MOD-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.access.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  1 passed (1)`. Comprueba: el residente R1 solo ve publicados suyos; el módulo nuevo es borrador; 404 para no destinatario, borrador y despublicado (aunque esté empezado); las respuestas de opciones y ficha al tutor no contienen `firstName`, `lastName`, `email` ni ningún correo.

### PP-MOD-02 — Validación y publicación
- **Cubre**: CA-MOD-03, CA-MOD-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/modules.schema.test.ts apps/server/test/modules.publish.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)` (se ejecutan los dos ficheros). 422 sin preguntas vigentes, sin destinatarios, al dejar sin destinatarios un publicado, con límite < inicio, nombre de 91 caracteres y enlace `http://`.

### PP-MOD-03 — Repaso tras el plazo
- **Cubre**: CA-MOD-05 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.review.int.test.ts packages/shared/src/modules.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`. Comprueba: el residente que empezó sigue viendo ficha y avance «tras el plazo» y tras «cambio de curso»; «sin empezar», con cambio de curso, recibe 404; «fuera de plazo» solo para quien no completó pasado el día límite, en catálogo y ficha.

### PP-MOD-04 — Seed del catálogo
- **Cubre**: CA-MOD-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; 7 módulos, 1 publicado, 12 preguntas.

### PP-MOD-05 — e2e de catálogo y configuración
- **Cubre**: CA-MOD-01, CA-MOD-02, CA-MOD-03, CA-MOD-09, CA-MOD-13, CA-MOD-14 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/modules.spec.ts`
- **Resultado esperado**: salida 0; incluye los casos «catálogo», «crear y configurar», «publicar y despublicar», «ficha» y «390». En «catálogo», el residente ve «Fuera de plazo» en la tarjeta y no ve «Banco de preguntas» ni «Configurar módulo».
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/modules/catalog.test.ts apps/web/src/components/modules/save-module.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`; búsqueda sin mayúsculas ni acentos, contadores de pestañas y los dos avisos de fallo parcial.

### PP-MOD-06 — Alcance por itinerario
- **Cubre**: CA-MOD-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.itinerary.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  1 passed (1)`.

### PP-MOD-07 — Consulta de plataforma
- **Cubre**: CA-MOD-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.platform.int.test.ts`
- **Resultado esperado**: salida 0; lectura 200 con borradores y `canEdit: false`; crear, editar, publicar y despublicar 403 sin cambios en la base de datos.

### PP-MOD-08 — Decisiones registradas
- **Cubre**: CA-MOD-12 · **Tipo**: documental
- **Pasos**: `npm run test:stack:run -- grep -cE "^\| 2026-12-30 \|.*Q(3[6-9]|4[0-4])[^0-9].*\| Responsable del proyecto \|$" requisites.md`
- **Resultado esperado**: imprime `9`.
- **Pasos**: `npm run test:stack:run -- sh -c 'for q in 36 37 38 39 40 41 42 43 44; do grep -q "Q$q[^0-9]" requisites.md || echo FALTA Q$q; done'`
- **Resultado esperado**: no imprime ninguna línea `FALTA`.
- **Pasos**: `npm run test:stack:run -- sh -c 'grep -c "PENDIENTE.*borrado/archivado" requisites.md; grep -c "resuelto (Q43 de #1)" requisites.md'`
- **Resultado esperado**: imprime `0` y `1`.

### PP-MOD-09 — Rutas declaradas, privacidad y barrera
- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11 sobre las rutas de `modules`; CA-MOD-10, CA-MOD-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts apps/server/test/privacy.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  4 passed (4)`.
- **Pasos**: `npm run test:stack:run -- grep -cE "\"(GET|POST|PUT) /api/(modules|module-options)[^\"]*\": " apps/server/test/support/privacy.ts`
- **Resultado esperado**: imprime `7` (una sonda por operación).

### PP-MOD-10 — Regresión del menú y del resto de pantallas
- **Cubre**: CA-NAV-10, CA-NAV-11 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run test:integration` y `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0 en ambos.

### PP-MOD-11 — Otro hospital y perfil suspendido
- **Cubre**: CA-REG-06 sobre las rutas de `modules` · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/modules.isolation.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  1 passed (1)`, con los casos «otro hospital», «itinerario de otro hospital», «destinatario de otro hospital» y «perfil suspendido»: 404 sin cambios sobre módulos de otro hospital, catálogo y opciones sin datos ajenos, 404 al crear con itinerario ajeno, 422 al asignar curso o residente ajeno y 403 en lecturas y escrituras del suspendido.

## Comprobaciones manuales

- Ilustraciones de portada (provisionales) y aspecto del catálogo, la ficha y el diálogo frente a `diseño/`.
- En producción, publicar un módulo sin banco de preguntas muestra «Para publicar hace falta al menos una pregunta.».

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-30 — PP-MOD-11 (otro hospital y suspendido), número de ficheros exigido en los casos con Vitest, unitarios de la web en PP-MOD-05 y cierre del [PENDIENTE] de M05 en PP-MOD-08 (#31)
- 2026-12-30 — Casos para CA-MOD-09..14, comprobaciones generales, consulta de plataforma, privacidad y regresión (#31)
- 2026-12-29 — PP-MOD-06 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2026-12-25 — Creado (#2)

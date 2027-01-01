# Plan de pruebas · Banco de preguntas

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Las pruebas usan solo datos ficticios y no dan por hecho que la base de datos esté vacía. En los casos de Vitest, `-t` no se usa: se ejecuta el fichero entero, y los nombres citados deben aparecer entre sus pruebas.

## Comprobaciones generales

La CI no está activa: estas comprobaciones son la regresión completa.

### PP-BNK-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint` y `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-BNK-G2 — Unitarios, specs y versiones
- **Pasos**: `npm run test:stack:run -- npm test`, `npm run test:stack:run -- npm run check:specs` y `npm run test:stack:run -- npm run check:versions`
- **Resultado esperado**: salida 0 en los tres.

### PP-BNK-G3 — Sin migraciones pendientes
- **Pasos**: `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0, sin cambios de esquema.

### PP-BNK-G4 — Integración completa
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0. Incluye el test de privacidad (`privacy.int.test.ts`) con las 8 operaciones del banco (CA-REG-05, 06 y 11).

### PP-BNK-G5 — Extremo a extremo completo
- **Pasos**: `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0.

## Casos

### PP-BNK-01 — Validación de pregunta
- **Cubre**: CA-BNK-01 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/questions.schema.test.ts apps/server/test/question-bank.crud.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`; 422 con una opción, sin comentario, con opciones iguales y con imagen subida y enlace a la vez.

### PP-BNK-02 — Edición crea versión
- **Cubre**: CA-BNK-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-versions.int.test.ts`
- **Resultado esperado**: salida 0; versión 2; la confirmación sigue en la versión 1; avance igual.

### PP-BNK-03 — Importación CSV
- **Cubre**: CA-BNK-03, CA-BNK-04, CA-BNK-14, CA-BNK-15 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/question-bank/csv.test.ts apps/server/test/question-csv.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`. «informe»: 3 importadas, 1 repetida, 1 error con su número de fila; «otro módulo» e «imagen subida»: preguntas idénticas; «BOM» con `;`: creadas; «fórmula»: el fichero lleva `'=` y la pregunta reimportada empieza por `=`; «errores de fichero»: 422 sin UTF-8 o sin cabecera y 413 con más de 2 MB.

### PP-BNK-04 — Acceso al banco
- **Cubre**: CA-BNK-05, CA-BNK-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-bank.authz.int.test.ts`
- **Resultado esperado**: salida 0; residente 403; tutor de otro itinerario y docente de otro hospital 404 en las 7 operaciones con recurso (todas menos la plantilla), sin cambios en la base de datos; el residente, además, 403 en la plantilla.

### PP-BNK-05 — Retirar
- **Cubre**: CA-BNK-06, CA-BNK-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-retire.int.test.ts`
- **Resultado esperado**: salida 0; el total baja en 1; la última de un módulo publicado da 422 `LastPublishedQuestion` y sigue vigente.

### PP-BNK-06 — Seed del piloto
- **Cubre**: CA-BNK-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; 12 preguntas, 3 por tema.

### PP-BNK-07 — Consulta de plataforma
- **Cubre**: CA-BNK-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-bank.platform.int.test.ts`
- **Resultado esperado**: salida 0; listar, ver, exportar y plantilla 200 con `canEdit: false`; crear, editar, retirar e importar rechazados (403) sin cambios.

### PP-BNK-08 — Imagen para el residente
- **Cubre**: CA-BNK-13 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/question-image.int.test.ts`
- **Resultado esperado**: salida 0; 200 publicado y asignado; 404 en borrador, no asignado, pregunta retirada e imagen solo en una versión anterior no confirmada (la confirmada se prueba en PP-PRA-12).

### PP-BNK-09 — e2e: crear, publicar, editar y eliminar
- **Cubre**: CA-BNK-08, CA-BNK-12, CA-BNK-16 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/question-bank.spec.ts`
- **Resultado esperado**: salida 0; incluye los casos «crear y publicar» (la cabecera del banco pasa a «Publicado» al publicar desde él y el residente ve «1 pregunta»), «vista previa» (solución visible y ninguna petición distinta de `GET` bajo `/api/`), «menú y filtros», «editar y eliminar», «importar y exportar», «consulta» y «390».

### PP-BNK-10 — Filtros, enlaces de imagen y sin `Referer`
- **Cubre**: CA-BNK-16, CA-BNK-17 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/question-bank/filter.test.ts apps/web/src/components/files/files-ui.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`; la prueba «referrer» comprueba `referrerpolicy="no-referrer"` en las dos imágenes del visor.

### PP-BNK-11 — Librería CSV sin avisos
- **Cubre**: RF-BNK-05 (dependencia) · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm audit --json`
- **Resultado esperado**: la salida trae el objeto `vulnerabilities` sin las claves `csv-parse` ni `csv-stringify`. El código de salida puede ser distinto de 0 por otros paquetes y no cuenta. Si la salida no trae `vulnerabilities` (no se pudo consultar el registro), el caso queda como no ejecutado, con el motivo.

### PP-BNK-12 — `requisites.md` actualizado
- **Cubre**: RF-BNK-01, RF-BNK-03 (documentación) · **Tipo**: documental
- **Pasos**: `npm run test:stack:run -- sh -c '! grep -nE "PENDIENTE.*editar una pregunta|Probar estudio" requisites.md'`
- **Resultado esperado**: salida 0 y sin líneas.

## Comprobaciones manuales

- Zoom de la imagen en un móvil real.
- Abrir en Excel en español un CSV exportado: columnas separadas, acentos correctos y ninguna celda ejecutada como fórmula; guardarlo como «CSV UTF-8» y reimportarlo.
- Revisión docente del contenido piloto (pendiente del cliente).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — PP-BNK-08: imagen de una versión confirmada, en PP-PRA-12 (#42)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2027-01-01 — Casos para CA-BNK-08..17, regresión completa, consulta de plataforma, imágenes, CSV y dependencia; PP-BNK-06 deja de filtrar por nombre (#38)
- 2027-01-01 — Revisión del arquitecto: PP-BNK-04 (7 operaciones con recurso), PP-BNK-09 (cabecera al publicar), PP-BNK-11 y PP-BNK-12 (comandos) (#38)

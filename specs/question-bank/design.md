# Diseño técnico · Banco de preguntas

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Módulos: [modules](../modules/design.md) · Ficheros: [files](../files/design.md)

Sin migraciones ni cambios de esquema: `question` y `question_version` ya existen. Una dependencia que sube de versión (`csv-parse`). Una sola PR.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/questions.schema.ts` (exportar en `index.ts`) | contratos Zod |
| modificar | `packages/shared/src/permissions.ts` | acción `question.read`, en `PLATFORM_READS` |
| modificar | `packages/shared/src/errors.ts` | 4 errores |
| modificar | `packages/shared/src/modules.schema.ts` | `canReadBank` en `moduleCardSchema` |
| crear | `packages/db/src/questions.ts` (exportar en `index.ts`) | repositorio |
| crear | `apps/server/src/question-bank/{question-bank.routes,question-bank.service,csv,image-policy}.ts` | API, reglas, CSV y lectura de imágenes |
| modificar | `apps/server/src/{routes.ts,files/read-policies.ts,modules/modules.service.ts}` | cableado y `canReadBank` |
| modificar | `apps/server/package.json`, `package-lock.json`, `specs/plataforma/stack.md` | `csv-parse` |
| crear | `apps/web/src/routes/banco/{index,module}.tsx` | entrada general y banco del módulo |
| crear | `apps/web/src/components/question-bank/{QuestionDialog,ImportDialog,QuestionPreview}.tsx`, `filter.ts` | UI del banco |
| crear | `apps/web/src/components/questions/QuestionView.tsx` | presentación de una pregunta (la reutiliza `practice`) |
| crear | `apps/web/src/hooks/use-questions.ts` | consultas |
| modificar | `apps/web/src/{main.tsx,routes/modulos/module.tsx,components/modules/ModuleCardView.tsx,components/layout/nav-items.ts,components/files/ImageViewer.tsx}` | rutas, enlaces, menú, `referrerPolicy` |
| modificar | `apps/web/src/components/modules/ConfigureModuleDialog.tsx` | al guardar invalida también `["questions"]` |
| modificar | `apps/server/test/support/{privacy,fixtures}.ts`, `e2e/support/db.ts`, `e2e/modules.spec.ts`, `packages/shared/src/permissions.test.ts`, `apps/web/src/components/layout/nav-items.test.ts` | soporte y pruebas existentes |
| modificar | `requisites.md` M10 | ver §Cambios en `requisites.md` |

## Permisos

Acción nueva `"question.read": hospital(staff, { within: "itinerary" })`, añadida a `PLATFORM_READS`. `question.write` no cambia.

| Operación | Acción |
| --- | --- |
| listar, ver, exportar, plantilla | `question.read` |
| crear, editar, retirar, importar | `question.write` |

- Las lecturas toman el hospital de `readScope(actor)`; las escrituras, de `membershipOf(actor)` (`courses.service.ts`).
- Resultado: residente → 403; tutor de otro itinerario, módulo o pregunta de otro hospital, retirados o inexistentes → 404; consulta de plataforma → lee, y al escribir 403 (o 404 si su membresía es de otro hospital).

## Contratos (`shared/questions.schema.ts`)

Longitudes en puntos de código, como en `modules.schema.ts`. Todo texto pasa por un `clean`: `\r\n` y `\r` → `\n`, `trim`, y se rechaza `\u0000` (PostgreSQL no lo admite; sin esto, 500).

```ts
export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const letterSchema = z.enum(LETTERS);
export const questionInputSchema = z.strictObject({
  topic,        // clean, 1..120
  stem,         // clean, 1..4000
  options,      // array(clean, 1..1000).min(2).max(6); la letra es el índice
  correct: letterSchema,
  explanation,  // clean, 1..4000
  reference,    // clean, 0..500 ("" = sin referencia)
  sourceUrl: httpsUrlSchema.nullable(),   // el de modules.schema.ts (`https://` en minúsculas, como el CHECK)
  imageFileId: z.uuid().nullable(),
  imageUrl: httpsUrlSchema.nullable(),
})
  // options distintas: s.replace(/\s+/g, " ") — path ["options"]
  // LETTERS.indexOf(correct) < options.length — path ["correct"]
  // !(imageFileId && imageUrl) — path ["imageUrl"]
export type QuestionInput = z.infer<typeof questionInputSchema>;
```

Mensajes: «Escribe el tema (máximo 120 caracteres).», «Escribe el enunciado (máximo 4.000 caracteres).», «Cada opción necesita un texto (máximo 1.000 caracteres).», «Pon entre 2 y 6 opciones.», «Las opciones deben ser distintas.», «Marca como correcta una de las opciones.», «El comentario explicativo es obligatorio (máximo 4.000 caracteres).», «La referencia admite 500 caracteres como máximo.», «Elige una imagen subida o un enlace, no ambos.», y el de `httpsUrlSchema`.

```ts
export const questionRowSchema = z.object({ id: z.uuid(), position: z.number().int(),
  topic: z.string(), stem: z.string(), version: z.number().int(), hasImage: z.boolean() });
export const questionListSchema = z.object({
  module: z.object({ id: z.uuid(), name: z.string(), published: z.boolean(), pilotNotice: z.boolean(),
    topics: z.array(z.string()) }),      // topicsOf(syllabus)
  canEdit: z.boolean(),                   // can(actor, "question.write", …)
  questions: z.array(questionRowSchema) }); // vigentes, por `position`
export const questionDetailSchema = z.object({ id: z.uuid(), moduleId: z.uuid(), position: z.number().int(),
  version: z.number().int(), topic: z.string(), stem: z.string(), options: z.array(z.string()),
  correct: letterSchema, explanation: z.string(), reference: z.string(),
  sourceUrl: z.string().nullable(), imageFileId: z.uuid().nullable(), imageUrl: z.string().nullable() });
export const csvReportSchema = z.object({ imported: z.number().int(),
  duplicates: z.array(z.object({ row: z.number().int(), stem: z.string() })),
  errors: z.array(z.object({ row: z.number().int(), message: z.string() })),
  warnings: z.array(z.object({ row: z.number().int(), message: z.string() })) });
export const questionIdSchema = z.object({ id: z.uuid() });
export function outsideSyllabus(topic: string, topics: readonly string[]): boolean;
// topics.length > 0 && !topics.includes(topic.trim())
export const TOPIC_WARNING = "Este tema no está en el temario del módulo.";
```

Tipos derivados: `QuestionRow`, `QuestionList`, `QuestionDetail`, `CsvReport`, `Letter`.

## Repositorio (`packages/db/src/questions.ts`)

Todas filtran `hospital_id`. «Vigente» = `question.retired_at IS NULL` y módulo sin retirar. `type Db = NodePgDatabase | Tx`.

```ts
export type QuestionContent = { stem: string; options: string[]; correct: string; explanation: string;
  reference: string | null; sourceUrl: string | null; imageFileId: string | null; imageUrl: string | null };
export type QuestionRecord = QuestionContent & { id: string; moduleId: string; position: number;
  topic: string; version: number };                                    // versión actual
export function listQuestions(db: Db, hospitalId, moduleId): Promise<QuestionRecord[]>;   // vigentes, por position
export function findQuestion(db: Db, hospitalId, id): Promise<QuestionRecord | null>;     // vigente
export function nextPosition(tx: Tx, hospitalId, moduleId): Promise<number>;  // max(position), retiradas incluidas, + 1
export function insertQuestions(tx: Tx, hospitalId, moduleId,
  items: (QuestionContent & { id: string; topic: string; position: number })[]): Promise<void>;
export function appendVersion(tx: Tx, hospitalId, questionId,
  input: QuestionContent & { topic: string; version: number }): Promise<void>;
export function retireQuestionRow(tx: Tx, hospitalId, id, now: Date): Promise<void>;
export function questionsUsingImage(db: Db, hospitalId, fileId): Promise<{ moduleId: string }[]>;
// vigentes cuya versión ACTUAL tiene ese image_file_id
```

- `insertQuestions`: por lotes de 500: filas de `question` (sin versión actual) → `question_version` (versión 1, uuid v7) → un `update question set current_version_id = v.id from question_version v …`.
- `appendVersion`: inserta la versión, y actualiza `current_version_id` y `question.topic` (el tema no está versionado).
- `reference` vacía se guarda `NULL` y se devuelve `""`.

## Servicio (`question-bank.service.ts`)

`QuestionDeps = Pick<AppDeps, "db"> & { now: () => Date }`.

```ts
export function listBank(deps, actor, moduleId): Promise<QuestionList>;
export function getQuestion(deps, actor, id): Promise<QuestionDetail>;
export function createQuestion(deps, actor, moduleId, input: QuestionInput): Promise<{ id: string }>;
export function updateQuestion(deps, actor, id, input: QuestionInput): Promise<void>;
export function retireQuestion(deps, actor, id): Promise<void>;
export function importQuestions(deps, actor, moduleId, data: Buffer): Promise<CsvReport>;
export function exportQuestions(deps, actor, moduleId): Promise<string>;
export function templateCsv(): string;
```

- Cada operación comprueba en el servicio, además del middleware, el módulo (`findModule`) y `can(actor, accion, { hospitalId, itineraryId })`; si no → `NotFound`.
- **Toda escritura** va en una transacción con el módulo bloqueado (`lockModule`, el mismo cerrojo que `setPublished`). Así no se repiten números ni versiones, y publicar y retirar no se cruzan.
- **Orden al editar y retirar**: dentro de la transacción, (1) `findQuestion` solo para obtener `moduleId`, que nunca cambia (`null` → `NotFound`); (2) `lockModule` de ese módulo; (3) `findQuestion` otra vez (`null` → `NotFound`). La versión actual, la vigencia y el recuento salen de esta segunda lectura, nunca de la primera ni de la del cargador de recurso.
- **Crear**: `assertUsableFile(deps.db, { hospitalId, fileId, purpose: "question_image" })` si hay `imageFileId` (antes de la transacción; si no sirve → `NotFound`); `nextPosition`; `insertQuestions` con un elemento.
- **Editar**: igual comprobación de imagen; `appendVersion` con `version` actual + 1, aunque nada haya cambiado.
- **Retirar**: si el módulo está publicado y `countQuestions` da 1 → `LastPublishedQuestion`; `retireQuestionRow`. Una ya retirada → `NotFound`.
- **Importar**: `parseQuestionCsv(data)` fuera de la transacción (errores de fichero antes de escribir); `assertUsableFile` por cada `imageFileId` distinto (si falla, error de fila «La imagen interna no existe o no es una imagen de pregunta de este hospital.»). Dentro de la transacción: enunciados vigentes del módulo normalizados; en orden de fila, si `normalizeStem(stem)` ya está → `duplicates`; si no, se añade al conjunto y a las nuevas. `warnings` con `TOPIC_WARNING` para las importadas con tema fuera del temario. Las filas con error no cuentan como vistas. Posiciones consecutivas desde `nextPosition`; `insertQuestions`.
- **Exportar**: `formatQuestionCsv(listQuestions(...))`.

## CSV (`apps/server/src/question-bank/csv.ts`, puro)

```ts
export const CSV_HEADER = ["Tema","Pregunta","A","B","C","D","E","F","Correcta","Comentario",
  "Referencia","Enlace","Imagen"] as const;
export const IMAGE_REF_PREFIX = "aeris-imagen:";
export const CSV_MAX_BYTES = 2 * 1024 * 1024;
export function neutralize(cell: string): string;    // /^'*[=+\-@\t\r]/ → "'" + cell
export function denormalize(cell: string): string;   // /^'+[=+\-@\t\r]/ → cell.slice(1)
export function normalizeStem(s: string): string;
// NFD, quitar U+0300, U+0301 y U+0308, minúsculas, /\s+/g → " ", trim, NFC
export function parseQuestionCsv(data: Buffer):
  { rows: { row: number; input: QuestionInput }[]; errors: { row: number; message: string }[] };
export function formatQuestionCsv(questions: readonly CsvQuestion[]): string;
export type CsvQuestion = Pick<QuestionRecord, "topic"|"stem"|"options"|"correct"|"explanation"
  |"reference"|"sourceUrl"|"imageFileId"|"imageUrl">;
```

Lectura:

1. `new TextDecoder("utf-8", { fatal: true })`; fallo → `CsvEncoding`. El BOM se quita.
2. Separador: en la primera línea, `;` si hay más `;` que `,`; si no, `,`.
3. `csv-parse/sync` a matrices, con `delimiter`, `record_delimiter: ["\r\n", "\n", "\r"]`, `relax_column_count: true` y sin saltar líneas; si lanza (comillas mal cerradas) → `CsvInvalid`.
4. Cabecera: las 13 columnas, sin distinguir mayúsculas ni espacios exteriores, en cualquier orden. Se ignoran las columnas de nombre vacío y sin datos. Falta, sobra o se repite una → `CsvInvalid`.
5. `row` = índice del registro + 1 (la cabecera es la 1; coincide con la fila de la hoja). Las filas con todas las celdas vacías se ignoran. Una celda no vacía más allá de la cabecera → error «La fila tiene más columnas que la cabecera.».
6. Cada celda pasa por `denormalize`. Opciones: de `A` a `F` hasta la última no vacía; un hueco → «Las opciones deben ser consecutivas desde A.». `Correcta` en mayúsculas y sin espacios. `Referencia` vacía → `""`; `Enlace` vacío → `null`. `Imagen`: vacía → sin imagen; `aeris-imagen:<uuid>` → `imageFileId`; `https://…` → `imageUrl`; otra → «Imagen debe ser un enlace https:// o una referencia exportada por AERIS.».
7. `questionInputSchema.safeParse`; el error de fila es «<columna>: <primer mensaje>».

Escritura: `csv-stringify/sync` con `delimiter: ";"`, `bom: true`, `record_delimiter: "\r\n"`, `quoted: true`; cabecera `CSV_HEADER`; todas las celdas por `neutralize`; `Imagen` = `aeris-imagen:<imageFileId>`, `imageUrl` o vacío.

Plantilla (`templateCsv`): la cabecera y una fila ficticia (tema «Apendicitis», cuatro opciones «Opción ficticia N», correcta `A`, comentario ficticio, sin enlaces ni imagen).

## Endpoints (`question-bank.routes.ts`, `x-audience: staff`)

Registrados con `app.route("/api", questionBankRoutes(deps))`.

| Método y ruta | `auth` | Respuestas |
| --- | --- | --- |
| `GET /api/modules/{id}/questions` | `question.read` + módulo | 200 `questionListSchema`; 401; 403; 404 |
| `POST /api/modules/{id}/questions` | `question.write` + módulo | 201 `{ id }`; 401; 403; 404; 422 |
| `GET /api/questions/csv-template` | `question.read` (sin recurso) | 200 CSV; 401; 403 |
| `GET /api/questions/{id}` | `question.read` + pregunta | 200 `questionDetailSchema`; 401; 403; 404 |
| `PUT /api/questions/{id}` | `question.write` + pregunta | 204; 401; 403; 404; 422 |
| `DELETE /api/questions/{id}` | `question.write` + pregunta | 204; 401; 403; 404; 422 `LastPublishedQuestion` |
| `POST /api/modules/{id}/questions/import` | `question.write` + módulo | 200 `csvReportSchema`; 401; 403; 404; 413; 422 |
| `GET /api/modules/{id}/questions/export` | `question.read` + módulo | 200 CSV; 401; 403; 404 |

- `csv-template` se registra **antes** que `{id}`.
- Cargadores de recurso (como en `modules.routes.ts`): lecturas con `readScope(actor)?.hospitalId`, escrituras con `actor.membership?.hospitalId`; sin él → `{}` (decide 403); id que no es uuid o sin fila → `null` (404); si no, `{ hospitalId, itineraryId }` del módulo (en preguntas, del módulo de la pregunta).
- Importar: `multipart/form-data` con `file`; `bodyLimit` de `CSV_MAX_BYTES + 64 KB` con `onError` → `CsvTooLarge`, y el servicio comprueba `file.size`. La extensión y el `Content-Type` del cliente se ignoran.
- CSV de salida: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="preguntas-<moduleId>.csv"` (`plantilla-preguntas.csv`), `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.

## Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `ValidationError` (existe) | 422 | Revisa los datos enviados. |
| `LastPublishedQuestion` | 422 | Un módulo publicado no puede quedarse sin preguntas. Despublícalo antes de eliminar la última. |
| `CsvEncoding` | 422 | El fichero debe estar en UTF-8. |
| `CsvInvalid` | 422 | No se puede leer el CSV. Conserva la cabecera de la plantilla y revisa las comillas. |
| `CsvTooLarge` | 413 | El CSV supera 2 MB. |

## Imágenes del residente (`image-policy.ts`)

`export const questionImagePolicy: ImageReadPolicy`; `IMAGE_READ_POLICIES = { question_image: questionImagePolicy }`.

1. `questionsUsingImage(db, hospitalId, fileId)`; vacío → `false`.
2. Para cada módulo: `findModule`, `listModuleRecipients(db, hospitalId, moduleId)` y `startedModules(db, hospitalId, actor.membership.id)`; `true` si algún `moduleAccess(actor, { hospitalId, ...record, ...destinatarios }, started.has(moduleId)).asResident`.

Desde #42 los candidatos incluyen además los módulos donde quien pide confirmó una versión con ese fichero ([practice](../practice/design.md) §Imagen de la versión confirmada).

Desde #47, `IMAGE_READ_POLICIES.question_image` es `questionImagePolicy` **o** `attemptImagePolicy`, que vive en `practice` porque lee datos privados ([practice](../practice/design.md) §Imágenes del intento).

## `modules`

`moduleCardSchema` añade `canReadBank: z.boolean()` = `access.staff` (coincide con `question.read`). La ficha lo hereda.

## Web

Textos exactos (los usa el e2e). Solo design tokens; sin desbordamiento a 390 px; elementos nativos, `Button`, `Input`, `Label`; formularios con `react-hook-form` + `zodResolver`.

- `nav-items.ts`: «Banco de preguntas» → `/banco`; `to` admite `"/banco"`; `sectionTitle` devuelve «Banco de preguntas» para `/banco` y `/banco/x`.
- `ModuleCardView` y la ficha: con `canReadBank`, enlace «Banco de preguntas» a `/banco/$moduleId` (en la tarjeta, `aria-label="Banco de preguntas de {nombre}"`); desaparece el botón desactivado. «Configurar módulo» sigue con `canEdit`.
- `hooks/use-questions.ts`: `useBank(moduleId)`, `useQuestion(id | null)`; `retry: false`; clave `["questions", membershipId ?? hospitalId, …]`. Tras crear, editar, retirar o importar se invalidan `["questions"]` y `["modules"]`.
- `ConfigureModuleDialog`: al guardar (se publique o no) invalida `["modules"]` **y** `["questions"]`, porque la cabecera del banco (nombre, estado, aviso piloto y temario) sale de `["questions"]`.
- `/banco`: `<h1>` «Banco de preguntas», `<select>` «Módulo» con «Elige un módulo» y los de `useModules()` con `canReadBank`; al elegir navega a `/banco/$moduleId`. Sin ninguno: «No hay módulos».
- `/banco/$moduleId`: el mismo `<h1>` y selector (con el módulo elegido), nombre del módulo, «Publicado»/«Borrador», «Banco piloto pendiente de revisión docente», «N preguntas · M temas» («1 pregunta», «1 tema»), campo «Buscar pregunta», `<select>` «Tema» («Todos los temas» y los temas de las preguntas), y una lista `<ol aria-label="Preguntas">` con «{position} · {tema}», enunciado, y `TOPIC_WARNING` si `outsideSyllabus`. Botones por fila con nombre accesible «Vista previa {position}», «Editar pregunta {position}», «Eliminar pregunta {position}». Cabecera: «Nueva pregunta», «Importar CSV», enlace «Exportar CSV», «Configurar módulo» (si el módulo tiene `canEdit`, con `ConfigureModuleDialog`). Con `canEdit: false` (consulta) quedan «Vista previa» y «Exportar CSV». Sin preguntas: «Todavía no hay preguntas»; filtro sin resultados: «Ninguna pregunta coincide». 403/404 → `role="alert"`.
- `filter.ts` (puro): `filterQuestions(rows, { query, topic })` (número, tema o enunciado, sin mayúsculas ni acentos) y `bankSummary(rows): string`.
- «Eliminar»: `<dialog aria-label="Eliminar pregunta">` con «Dejará de contar para el avance. No se puede deshacer.», «Eliminar» y «Cancelar»; el 422 se muestra dentro con `role="alert"`.
- `QuestionDialog` (`<dialog aria-label="Pregunta">`, «Nueva pregunta» / «Editar pregunta»): «Tema» (con `datalist` del temario y `TOPIC_WARNING` en vivo), «Enunciado», `ImageUpload purpose="question_image"` y «Enlace de la imagen (HTTPS)» (cada uno desactiva el otro; el enlace válido se previsualiza con `ImageViewer`), «Número de opciones» (2–6), por cada letra un radio «Correcta {letra}» y el campo «Opción {letra}», «Comentario explicativo», «Referencia bibliográfica», «Enlace a la fuente (HTTPS)», «Guardar», «Cerrar». Al reducir opciones se descartan las últimas; si la correcta desaparece, no queda ninguna marcada. Al editar, el formulario toma sus valores una sola vez y nunca de una caché antigua: como `ConfigureModuleDialog`, muestra «Cargando…» hasta que `useQuestion(id)` tiene datos **y** `isFetchedAfterMount`; si falla, `role="alert"`.
- `ImportDialog` (`<dialog aria-label="Importar CSV">`): enlace «Descargar plantilla», «Fichero CSV» (`accept=".csv,text/csv"`), «Importar»; informe «Importadas: N», «Repetidas: N» con «Fila R: {enunciado}», «Errores: N» y «Avisos: N» con «Fila R: {mensaje}»; «Cerrar».
- `QuestionView` (sin hooks ni peticiones):

```ts
export type QuestionViewProps = {
  topic: string; stem: string; options: string[]; imageSrc: string | null;
  selected: Letter | null; onSelect: (letter: Letter) => void; onConfirm: () => void;
  /** `null` hasta confirmar. */
  solution: { correct: Letter; explanation: string; reference: string; sourceUrl: string | null } | null;
};
```

Radios «{letra}. {texto}», botón «Confirmar respuesta» (desactivado sin selección). Con `solution`: radios desactivados, «Respuesta correcta» o «Respuesta incorrecta» en `role="status"`, «Correcta: {letra}», comentario, referencia y enlace «Fuente» (`target="_blank" rel="noopener noreferrer"`).

- `QuestionPreview` (`<dialog aria-label="Vista previa">`): pide `GET /api/questions/{id}`, guarda selección y confirmación solo en estado de React; muestra «Vista previa: no se guarda nada». `imageSrc` = `fileUrl(imageFileId)` o `imageUrl`.
- `ImageViewerView`: las dos `<img>` llevan `referrerPolicy="no-referrer"`.

## Librerías

- `csv-parse`: 6.2.1 tiene aviso de `npm audit`. Subir a la última 7.x publicada sin avisos, con versión exacta, y actualizar la fila y el [PENDIENTE] de [stack](../plataforma/stack.md). Si no hay versión sin avisos, preguntar en el issue.
- `csv-stringify` 6.9.0 se mantiene si no tiene avisos.

## Cambios en `requisites.md`

M10: «Probar estudio (abre la vista de residente)» → «Vista previa de cada pregunta, sin guardar nada (Q38)»; sustituir el «[PENDIENTE]: si editar una pregunta ya confirmada…» por «La edición no invalida la realización del residente (Q5).». En M07, la línea «Accesible también desde «Probar estudio»…» se sustituye por «El equipo docente comprueba las preguntas con la vista previa del banco (Q38).».

## Seguridad y privacidad

- Ninguna respuesta lleva confirmaciones, respuestas ni datos de residentes.
- `correct` de `GET /api/questions/{id}` es la solución docente, no la respuesta de nadie: se añade a `ALLOWED_KEYS` con ese comentario.
- Todo se pinta como texto de React (sin HTML). Los enlaces solo admiten `https://`.

## Pruebas

Soporte:

- `support/privacy.ts`: sondas de las 8 operaciones (`DELETE` restaura `retired_at = null` en `prepare`; importar usa `form`); las 4 lecturas en `PLATFORM_READ_OPERATIONS`; `ALLOWED_KEYS["GET /api/questions/{id}"] = ["correct"]`.
- `permissions.test.ts`: fila `question.read` y `PLATFORM_READS`.
- `e2e/support/db.ts`: sin cambios si bastan `addModule` y `addPlatformAdmin`.
- `e2e/modules.spec.ts` «ficha»: «Banco de preguntas» sale de la lista de botones «Próximamente» y se comprueba como enlace del contenido principal a `/banco/{id}`.
- `e2e/modules.spec.ts` «catálogo» (CA-MOD-13): la ausencia para el residente se comprueba con `resident.getByRole("main").getByRole("link", { name: /Banco de preguntas/ })` → 0. Buscar un botón se cumpliría siempre.
- `nav-items.test.ts`: el caso de destinos espera `home`, `modules`, `["question-bank", "/banco"]` y `courses`, en ese orden (actualizar su nombre); `sectionTitle("/banco")` y `sectionTitle("/banco/x")` → «Banco de preguntas».
- `e2e/question-bank.spec.ts` «crear y publicar»: publica con «Configurar módulo» desde `/banco/$moduleId` y comprueba que la cabecera pasa de «Borrador» a «Publicado» sin recargar.

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-BNK-01 | `packages/shared/src/questions.schema.test.ts`; `apps/server/test/question-bank.crud.int.test.ts` («422») | unit + BD |
| CA-BNK-02 | `apps/server/test/question-versions.int.test.ts` | Vitest + BD |
| CA-BNK-03, 04, 14, 15 | `apps/server/src/question-bank/csv.test.ts`; `apps/server/test/question-csv.int.test.ts` («informe», «otro módulo», «imagen subida», «BOM», «fórmula», «errores de fichero») | unit + BD |
| CA-BNK-05, 10 | `apps/server/test/question-bank.authz.int.test.ts` («residente», «otro itinerario», «otro hospital», «suspendido») | Vitest + BD |
| CA-BNK-06, 09 | `apps/server/test/question-retire.int.test.ts` («total», «última publicada», «número no reutilizado») | Vitest + BD |
| CA-BNK-07 | `apps/server/test/seed.int.test.ts` | Vitest + BD |
| CA-BNK-11 | `apps/server/test/question-bank.platform.int.test.ts` | Vitest + BD |
| CA-BNK-12 | `apps/server/test/question-bank.crud.int.test.ts` («lectura no guarda»); `e2e/question-bank.spec.ts` («vista previa») | BD + Playwright |
| CA-BNK-13 | `apps/server/test/question-image.int.test.ts` | Vitest + BD |
| CA-BNK-16 | `apps/web/src/components/question-bank/filter.test.ts`; `e2e/question-bank.spec.ts` («menú y filtros», «390») | unit + Playwright |
| CA-BNK-17 | `apps/web/src/components/files/files-ui.test.ts` («referrer») | unit |
| CA-BNK-08 | `e2e/question-bank.spec.ts` («crear y publicar») | Playwright |
| RF-BNK-01, 06, 08 | `e2e/question-bank.spec.ts` («editar y eliminar», «importar y exportar», «consulta») | Playwright |

Las pruebas nuevas no dan por hecho que la base de datos esté vacía.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — Política de imagen compuesta con la de los simulacros (#47)
- 2027-01-01 — La política de imagen incluye las versiones confirmadas (#42)
- 2026-12-29 — Alcance del tutor por itinerario en todos los endpoints (#13)
- 2026-12-29 — `QuestionInput` rechaza `imageFileId` e `imageUrl` a la vez (422) (#6)
- 2026-12-30 — Contrato de `files` para las imágenes (#30)
- 2027-01-01 — Diseño completo contra el código: `question.read`, entrada general, vista previa, política de imagen y CSV; `InvalidQuestion` pasa a `ValidationError`, se retiran el 415 y los filtros en la consulta (#38)
- 2027-01-01 — Revisión del arquitecto: orden del bloqueo al editar y retirar, invalidación desde «Configurar módulo», carga del formulario de edición y pruebas existentes afectadas (#38)

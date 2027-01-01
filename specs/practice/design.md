# Diseño técnico · Estudio y simulacros

Requisitos: [README](README.md) · Datos privados: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Módulos: [modules](../modules/design.md) · Banco: [question-bank](../question-bank/design.md)

Dos piezas (Q37): el **estudio guiado** (#42) y los **simulacros** (#47, §Simulacros).

## Estudio guiado (#42)

Sin migraciones, sin cambios de esquema, sin dependencias npm nuevas y sin cambios en `PERMISSIONS` (`study.use` ya existe). Una sola PR.

### Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/practice.schema.ts` | contratos Zod |
| crear | `packages/shared/src/study.ts` | funciones puras del mapa |
| modificar | `packages/shared/src/{errors,index}.ts` | error `QuestionChanged` y reexportación |
| crear | `packages/db/src/private/study.ts` | respuestas, marcas y cursor |
| modificar | `packages/db/src/private/index.ts` | `export * from "./study.js"` |
| modificar | `packages/db/src/{questions,progress,index}.ts` | `findStudyQuestion`, `confirmedImageModules`, `recordModuleCompletion` |
| crear | `apps/server/src/practice/{practice.routes,study.service}.ts` | API y reglas |
| modificar | `apps/server/src/routes.ts` | `app.route("/api", practiceRoutes(deps))` |
| modificar | `apps/server/src/question-bank/image-policy.ts` | imagen de la versión confirmada |
| crear | `apps/web/src/routes/modulos/study.tsx` | pantalla de estudio |
| crear | `apps/web/src/components/study/{StudyMap,StudyPanel}.tsx` | mapa y pregunta con marcas |
| crear | `apps/web/src/hooks/use-study.ts` | consultas y escrituras |
| modificar | `apps/web/src/{main.tsx,routes/modulos/module.tsx}` | ruta y enlace de la ficha |
| crear | `packages/shared/src/study.test.ts`, `apps/server/test/study.{int,access.int,versions.int,completion.int,image.int}.test.ts`, `e2e/study.spec.ts` | pruebas |
| modificar | `apps/server/test/support/privacy.ts`, `apps/server/test/privacy.int.test.ts`, `e2e/support/db.ts`, `e2e/modules.spec.ts` | sondas y pruebas existentes |
| modificar | `requisites.md` M07 | ver §Cambios en `requisites.md` |

### Contratos (`shared/practice.schema.ts`)

`letterSchema` es el de `questions.schema.ts`.

```ts
export const studyProgressSchema = z.object({ done: z.number().int(), total: z.number().int() });
export const studyMapItemSchema = z.object({ questionId: z.uuid(), position: z.number().int(),
  status: z.enum(["pending", "ok", "ko"]), favorite: z.boolean(), doubtful: z.boolean() });
export const studyStateSchema = z.object({
  module: z.object({ id: z.uuid(), name: z.string() }),
  items: z.array(studyMapItemSchema),               // vigentes, por `position`
  resumeQuestionId: z.uuid().nullable(),            // `null` solo sin preguntas
  progress: studyProgressSchema });
export const studyQuestionSchema = z.object({
  questionId: z.uuid(), versionId: z.uuid(), position: z.number().int(), topic: z.string(),
  stem: z.string(), options: z.array(z.string()),
  imageFileId: z.uuid().nullable(), imageUrl: z.string().nullable(),
  answer: z.object({ selected: letterSchema, correct: letterSchema, explanation: z.string(),
    reference: z.string(), sourceUrl: z.string().nullable() }).nullable() }); // `null` sin confirmar
export const confirmInputSchema = z.strictObject({ selected: letterSchema, versionId: z.uuid() });
export const confirmResultSchema = z.object({ alreadyConfirmed: z.boolean(),
  question: studyQuestionSchema, progress: studyProgressSchema });
export const cursorInputSchema = z.strictObject({ questionId: z.uuid() });
export const marksInputSchema = z.strictObject({ favorite: z.boolean(), doubtful: z.boolean() });
export const studyParamsSchema = z.object({ moduleId: z.uuid() });
export const studyQuestionParamsSchema = z.object({ moduleId: z.uuid(), questionId: z.uuid() });
```

Tipos con `z.infer`: `StudyState`, `StudyMapItem`, `StudyQuestion`, `ConfirmInput`, `ConfirmResult`, `MarksInput`.

### Funciones puras (`shared/study.ts`)

```ts
export type StudyFilter = "all" | "favorite" | "doubtful" | "failed";
export function firstPending(items: readonly StudyMapItem[]): string | null;
/** El cursor si sigue en el mapa; si no, la primera pendiente; si no, la primera; sin elementos, null. */
export function resumeQuestionId(items: readonly StudyMapItem[], cursor: string | null): string | null;
export function filterStudyMap(items: readonly StudyMapItem[], filter: StudyFilter): StudyMapItem[]; // failed: status "ko"
```

### Repositorio privado (`packages/db/src/private/study.ts`)

Único sitio que lee y escribe `question_answer`, `question_mark` y `study_cursor`. Todas reciben `PrivateScope` (`import type` desde `./index.js`) y filtran por `hospital_id` y `membership_id`. `type Db = NodePgDatabase | Tx`.

```ts
export type StoredAnswer = { questionId: string; versionId: string; selected: string; isCorrect: boolean };
export function listStudyAnswers(db, scope, moduleId): Promise<StoredAnswer[]>;       // answer ⨝ confirmation ⨝ question
export function findStudyAnswer(db, scope, questionId): Promise<StoredAnswer | null>; // answer ⨝ confirmation
export function insertStudyAnswer(tx, scope, input: { confirmationId: string; selected: string; isCorrect: boolean }): Promise<void>;
export function listStudyMarks(db, scope, moduleId): Promise<{ questionId: string; favorite: boolean; doubtful: boolean }[]>;
export function saveStudyMarks(db, scope, questionId, marks: { favorite: boolean; doubtful: boolean }): Promise<void>; // upsert
export function findStudyCursor(db, scope, moduleId): Promise<string | null>;
export function saveStudyCursor(db, scope, moduleId, questionId, now: Date): Promise<void>; // upsert
```

### Repositorio público

```ts
// questions.ts. Pregunta vigente del módulo con la versión pedida (de esa pregunta) o, sin ella, la actual.
export type StudyQuestionRecord = QuestionContent & { questionId: string; versionId: string; position: number; topic: string };
export function findStudyQuestion(db, hospitalId, moduleId, questionId, versionId?: string): Promise<StudyQuestionRecord | null>;
// questions.ts. Módulos donde la membresía confirmó una versión con ese fichero, en preguntas y módulos vigentes.
export function confirmedImageModules(db, hospitalId, membershipId, fileId): Promise<{ moduleId: string }[]>;
// progress.ts. `onConflictDoNothing` sobre `module_completion` (PK membresía + módulo).
export function recordModuleCompletion(db, input: { hospitalId: string; membershipId: string; moduleId: string; now: Date }): Promise<void>;
```

`QuestionRecord` no cambia (`getQuestion` del banco lo copia entero a la respuesta). El listado del mapa reutiliza `listQuestions`. La clave correcta sale de `StudyQuestionRecord.correct` de la versión usada; `getVersionKeys` queda para los simulacros.

### Servicio (`practice/study.service.ts`)

`StudyDeps = Pick<AppDeps, "db"> & { now: () => Date }`.

```ts
export function getStudyState(deps, actor, moduleId): Promise<StudyState>;
export function getStudyQuestion(deps, actor, moduleId, questionId): Promise<StudyQuestion>;
export function confirmAnswer(deps, actor, moduleId, questionId, input: ConfirmInput): Promise<ConfirmResult>;
export function setCursor(deps, actor, moduleId, questionId): Promise<void>;
export function setMarks(deps, actor, moduleId, questionId, input: MarksInput): Promise<void>;
```

**Acceso** (función interna, primera línea de las cinco):

1. `scope = asOwner(actor)` (suspendido → `ProfileNotActive`).
2. `findModule(db, scope.hospitalId, moduleId)`; `null` → `NotFound`.
3. `listModuleRecipients(db, hospitalId, moduleId)` y `startedModules(db, hospitalId, scope.ownerMembershipId)`.
4. `moduleAccess(actor, { hospitalId, ...record, courseIds, residentIds }, started.has(moduleId)).asResident`; si no → `NotFound`. No se miran las fechas.

Una pregunta retirada, de otro módulo o inexistente → `NotFound` (`findStudyQuestion` con `null`).

- **Estado**: `listQuestions` + `listStudyAnswers` + `listStudyMarks` + `findStudyCursor` + `moduleProgress`. `status` = `pending` sin respuesta, `ok`/`ko` según `isCorrect`; sin marca, `false`. `resumeQuestionId(items, cursor)`. No escribe.
- **Pregunta**: si hay `findStudyAnswer`, `findStudyQuestion(..., answer.versionId)` y `answer` relleno; si no, la versión actual y `answer: null`. El objeto se construye campo a campo: sin confirmar **no** se copian `correct`, `explanation`, `reference` ni `sourceUrl`. `reference` nula → `""`. El tema no está versionado: sale el actual.
- **Confirmar**, en una transacción (`READ COMMITTED`):
  1. `pg_advisory_xact_lock(hashtextextended(<membershipId>:<moduleId>, 0))` (parámetro enlazado con `sql`). Serializa las confirmaciones de un residente en un módulo: sin él, dos confirmaciones simultáneas de las dos últimas pendientes no verían la otra y el módulo no quedaría completado.
  2. `findStudyQuestion` (actual); `null` → `NotFound`.
  3. Si ya hay `findStudyAnswer`: devolver la guardada con `alreadyConfirmed: true`, sin mirar `versionId` ni `selected` y sin escribir.
  4. `input.versionId !== current.versionId` → `QuestionChanged` (no se guarda nada).
  5. Índice de `selected` ≥ número de opciones → `ValidationError`.
  6. `recordConfirmation` (`@aeris/db`). Con `created`, `insertStudyAnswer` (`isCorrect = selected === current.correct`) y `saveStudyCursor`. Con `created: false` (inalcanzable con el cerrojo) → `Error`.
  7. `moduleProgress`; si `total > 0 && done === total` → `recordModuleCompletion`.
  Devuelve `{ alreadyConfirmed, question, progress }`.
- No hace falta bloquear el módulo: si se edita a la vez, la confirmación queda ligada a la versión que el residente vio y con cuya clave se corrigió.
- **Completado**: solo se comprueba al confirmar. Si `done` alcanza `total` porque se retira una pendiente, no se marca.

### Endpoints (`practice.routes.ts`, `x-audience: self`, `auth: { action: "study.use" }` sin recurso)

Registrados con `app.route("/api", practiceRoutes(deps))`.

| Método y ruta | Cuerpo | Respuestas |
| --- | --- | --- |
| `GET /api/study/{moduleId}` | — | 200 `studyStateSchema`; 401; 403; 404; 422 |
| `GET /api/study/{moduleId}/questions/{questionId}` | — | 200 `studyQuestionSchema`; 401; 403; 404; 422 |
| `POST /api/study/{moduleId}/questions/{questionId}/confirm` | `confirmInputSchema` | 200 `confirmResultSchema`; 401; 403; 404; 409 `QuestionChanged`; 422 |
| `PUT /api/study/{moduleId}/cursor` | `cursorInputSchema` | 204; 401; 403; 404; 422 |
| `PUT /api/study/{moduleId}/questions/{questionId}/marks` | `marksInputSchema` | 204; 401; 403; 404; 422 |

403: membresía suspendida, sin membresía (incluida la consulta de plataforma) o sin ningún rol. 404: todo lo que el actor no puede estudiar.

### Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `QuestionChanged` (nuevo) | 409 | La pregunta ha cambiado. Revísala y vuelve a responder. |
| `NotFound` (existe) | 404 | No encontrado. |

### Imagen de la versión confirmada (`question-bank/image-policy.ts`)

Los candidatos son la unión de `questionsUsingImage` (versión actual) y `confirmedImageModules(db, hospitalId, membership.id, fileId)`. Vacía → `false`. Después, la misma comprobación de hoy: `true` si algún módulo candidato da `asResident`. No importa nada privado (`question_confirmation` es agregable). Las preguntas retiradas no cuentan.

### Web

Textos exactos (los usa el e2e). Solo design tokens; sin desbordamiento a 390 px; elementos nativos y `Button`.

- `module.tsx`: «Continuar con el estudio» sale de la lista de «Próximamente». Con `module.progress !== null` (es `asResident`), `Button asChild` con `Link` a `/modulos/$moduleId/estudio`; si no, no se muestra.
- Ruta `/modulos/$moduleId/estudio` bajo `campusRoute` (`studyRoute`; las migas siguen diciendo «Módulos»). Enlace «Volver a la ficha», `<h1>` «Estudio guiado», nombre del módulo y «Tu avance: D de T preguntas (P %)». Errores de carga → `role="alert"`.
- `use-study.ts`: `useStudy(moduleId)`, `useStudyQuestion(moduleId, questionId | null)`, `useConfirm(moduleId)`, `useSaveCursor(moduleId)`, `useSaveMarks(moduleId)`; `retry: false`; claves `["study", membershipId, moduleId, "state" | "question", …]`. Las **tres** escrituras comparten `scope: { id: `study:${membershipId}:${moduleId}` }` de TanStack Query: salen de una en una y en orden, así que un salto hecho con la confirmación en curso guarda el cursor después que ella.
- `study.tsx` es quien usa las tres escrituras (nunca un componente que se desmonte al cambiar de pregunta) y quien guarda la pregunta actual y el aviso.
- La pregunta actual es estado de React, que se inicia **una sola vez** con `resumeQuestionId` cuando el estado llega con `isFetchedAfterMount` (nunca de una caché antigua; antes, «Cargando…»). Cada cambio por el mapa o los botones guarda el cursor (su fallo no muestra nada) y borra el aviso.
- `StudyPanel` (sin peticiones) recibe `question: StudyQuestion`, `marks: MarksInput` (las del estado), `savingMarks: boolean`, `notice: string | null`, `onMarks(marks: MarksInput)`, `onConfirm(selected: Letter)`, `onPrevious: (() => void) | null` y `onNext: (() => void) | null`. Muestra «Pregunta {position}», botones `aria-pressed` «Favorita» y «Dudosa», el aviso en `role="alert"`, `StudyAnswer` y, debajo, «Anterior» y «Siguiente» (por `position`, sin depender del filtro; desactivados con `null`, en los extremos).
- **Marcas**: cada botón envía las dos, partiendo de `marks`. Los **dos** se desactivan mientras `useSaveMarks().isPending`, y el `onSuccess` de la mutación **devuelve** la promesa de invalidar el estado, de modo que sigue pendiente hasta tener las marcas nuevas. Así la segunda pulsación nunca borra la primera.
- `StudyAnswer` (en `StudyPanel.tsx`) es quien guarda `selected` (`useState`) y pinta `QuestionView`, que es controlado. `StudyPanel` lo monta con `key={`${question.questionId}:${question.versionId}`}` para que una versión nueva borre la selección. `imageSrc` = `fileUrl(imageFileId)` o `imageUrl`. Con `answer`, `selected = answer.selected` y `solution = answer`.
- **Confirmar**: borra el aviso; al responder, sustituye la pregunta en la caché e invalida el estado y `["modules"]`. Sin actualización optimista. Con 409 `QuestionChanged`: invalida la pregunta y pone el mensaje en el aviso, que vive en `study.tsx` (fuera de `StudyAnswer`) y por eso sigue visible al cargar la versión nueva. Con 404: invalida el estado, pone el aviso y, si la pregunta ya no está en el mapa, pasa a `resumeQuestionId` sin borrarlo. Otro error (también al guardar marcas) → aviso y se conserva la selección. El aviso de una pregunta que ya no es la actual no se muestra.
- `StudyMap`: `<nav aria-label="Mapa de preguntas">`, botón «Volver a la primera pendiente» (desactivado sin pendientes), `<select>` «Filtro» («Todas», «Favoritas», «Dudosas», «Falladas») y una lista de botones en rejilla (`flex-wrap`, altura máxima con desplazamiento). Nombre accesible «Pregunta {position}: {pendiente|acertada|fallada}», más «, favorita» y «, dudosa»; la actual lleva `aria-current="step"`. El estado se distingue también sin color (✓, ✗, ★, ?). Filtro sin resultados: «Ninguna pregunta con ese filtro». Sin pendientes: «Has contestado todas las preguntas».

### Cambios en `requisites.md`

En la misma PR, al final de la lista de M07 añadir:

- «Solo estudia quien ve el módulo como residente; puede seguir tras la fecha límite.»
- «Una pregunta retirada no se ofrece y sale del total. Si se edita antes de confirmarla, se vuelve a cargar.»
- «Al confirmar la última pendiente, el módulo queda completado.»

### Seguridad y privacidad

Respuesta, acierto, marcas y cursor solo salen en rutas `self` y de la membresía de la sesión: no hay ningún parámetro de persona. La solución no sale antes de confirmar. No se registran en el log cuerpos ni opciones elegidas.

### Pruebas

Soporte:

- `support/privacy.ts`: sondas de las 5 operaciones, con `params` `{ moduleId: f.moduleId, questionId: f.questions[0].id }`; cuerpos `{ selected: "A", versionId }`, `{ questionId }` y `{ favorite: true, doubtful: false }`. Ninguna entra en `PLATFORM_READ_OPERATIONS` ni en `ALLOWED_KEYS`. Comparten un `prepare` propio (`studyProbe`), porque las escrituras de práctica se recorren después de las de módulos y banco:
  1. vuelve a publicar el módulo (la sonda de `unpublish` lo deja en borrador);
  2. quita `retiredAt` de la pregunta (la sonda de `DELETE` la retira);
  3. en `confirm`, lee la `currentVersionId` de la pregunta y la escribe en `body.versionId` (la sonda de `PUT` crea otra versión; el cuerpo se serializa después de `prepare`). **No** se restaura `currentVersionId` a la versión 1: en la segunda pasada la sonda de `PUT /api/questions/{id}` calcularía otra vez la versión 2, chocaría con la restricción única y fallaría como `ineffective-probe`.
- `privacy.int.test.ts`, «la aplicación real no tiene faltas»: como el comprobador no exige éxito en las rutas `self`, comprueba además que las sondas escribieron: el segundo residente (`otherResidentMembershipId`) queda con una fila en `question_confirmation`, otra en `question_mark` y otra en `study_cursor`.
- `e2e/support/db.ts`: `addModule` admite `numbered?: boolean` (enunciados «Pregunta ficticia N») e `imageUrl?: string` (en la primera pregunta). El e2e sirve esa imagen con `page.route`.
- `e2e/modules.spec.ts` «ficha» (la ve un tutor): «Continuar con el estudio» sale del bucle de botones desactivados y se comprueba que no hay botón ni enlace con ese nombre.
- `question-image.int.test.ts` sigue igual (quien no confirmó recibe 404 en la versión anterior).

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-PRA-01, 02 | `study.int.test.ts` («avanza una vez», «concurrentes», «cursor») | Vitest + BD |
| CA-PRA-12 | `study.int.test.ts` («sin solución») | Vitest + BD |
| CA-PRA-15, 19 | `study.int.test.ts` («plazo vencido», «marcas») | Vitest + BD |
| CA-PRA-09, 13, 14 | `study.access.int.test.ts` («no asignado», «borrador», «otro hospital», «docente», «suspendido», «solo lo propio») | Vitest + BD |
| CA-PRA-03, 16, 20 | `study.versions.int.test.ts` («versión confirmada», «409», «retirada») | Vitest + BD |
| CA-PRA-17 | `study.completion.int.test.ts` («una vez», «a la vez») | Vitest + BD |
| CA-PRA-18 | `study.image.int.test.ts` | Vitest + BD |
| CA-PRA-19 (puro) | `shared/src/study.test.ts` | unit |
| CA-PRA-01, 04, 19, 21 | `e2e/study.spec.ts` («fallar y volver», «mapa y marcas», «390», «ficha») | Playwright |
| CA-PRA-09 (CA-REG-05, 06, 11) | `routes.test.ts`, `privacy.int.test.ts`, `architecture.test.ts` | unit + BD |

En `e2e/study.spec.ts`, «mapa y marcas» pulsa «Favorita» y enseguida «Dudosa», espera a que los botones vuelvan a estar activos, recarga y comprueba que **las dos** siguen marcadas.

Las pruebas nuevas no dan por hecho que la base de datos esté vacía.

## Simulacros (#47)

Sin migraciones (las tablas `attempt` y `attempt_item` bastan), sin dependencias npm nuevas y sin cambios en `PERMISSIONS` (`attempt.use` ya existe). Una sola PR. En la interfaz se llama «simulacro»; en el código y las rutas, `attempt`.

### Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/attempts.schema.ts` | contratos Zod |
| crear | `packages/shared/src/attempts.ts` | selección y azar, puros |
| modificar | `packages/shared/src/{errors,index}.ts` | tres errores y reexportación |
| crear | `packages/db/src/private/attempts.ts` | único sitio que lee y escribe `attempt` y `attempt_item` |
| modificar | `packages/db/src/private/index.ts` | `export * from "./attempts.js"` |
| modificar | `packages/db/src/{questions,index}.ts` | `listSimulationPool`, `listVersionContents` |
| crear | `apps/server/src/practice/access.ts` | acceso de residente, común a estudio y simulacros |
| modificar | `apps/server/src/practice/study.service.ts` | usa `access.ts`; exporta `loadStudyItems` |
| crear | `apps/server/src/practice/{attempts.service,attempts.routes,image-policy}.ts` | reglas, API e imagen |
| modificar | `apps/server/src/practice/practice.routes.ts` | `router.route("/", attemptRoutes(app))` (así `routes.ts` no cambia) |
| modificar | `apps/server/src/files/read-policies.ts` | compone la política de imagen |
| crear | `apps/web/src/routes/simulacros/{index,new,attempt}.tsx` | historial, configuración e intento/revisión |
| crear | `apps/web/src/components/simulations/{AttemptRunner,AttemptReview}.tsx` | intento abierto y corrección |
| crear | `apps/web/src/hooks/use-attempts.ts` | consultas y escrituras |
| modificar | `apps/web/src/main.tsx`, `routes/modulos/module.tsx`, `components/layout/{nav-items.ts,nav-items.test.ts}` | rutas, ficha y menú |
| crear | `packages/shared/src/attempts.test.ts`, `apps/server/test/attempts.{int,authz.int,isolation.int,frozen.int,image.int}.test.ts`, `apps/server/test/support/attempts.ts`, `e2e/simulations.spec.ts` | pruebas |
| modificar | `apps/server/test/support/{privacy,fixtures}.ts`, `apps/server/test/privacy.int.test.ts`, `e2e/support/db.ts` | sondas y datos de prueba |
| modificar | `e2e/modules.spec.ts` | «ficha»: «Generar simulacro» es un enlace |
| modificar | `requisites.md` M08 | ver §Cambios en `requisites.md` (M08) |

### Contratos (`shared/attempts.schema.ts`)

```ts
export const simulationStatusSchema = z.enum(["all", "answered", "failed", "favorite", "doubtful"]);
export const MAX_MINUTES = 525_600; // límite técnico: un año; evita fechas inválidas
export const attemptConfigSchema = z.strictObject({
  count: z.number().int().min(1),                 // sin tope (Q40)
  topics: z.array(z.string()),                    // [] = todos
  status: simulationStatusSchema,
  shuffleOptions: z.boolean(),
  minutes: z.number().int().min(0).max(MAX_MINUTES) }); // 0 = sin límite

const moduleRefSchema = z.object({ id: z.uuid(), name: z.string() });
const resultSchema = z.object({ correct: z.number().int(), score: z.number() });
const statusSchema = z.enum(["open", "submitted", "expired"]);

export const attemptSetupSchema = z.object({
  module: moduleRefSchema,
  total: z.number().int(),                        // preguntas vigentes
  topics: z.array(z.string()) });                 // de las vigentes, sin repetir, por orden de aparición

export const attemptSchema = z.object({
  id: z.uuid(), module: moduleRefSchema, status: statusSchema,
  createdAt: z.iso.datetime(), deadlineAt: z.iso.datetime().nullable(), closedAt: z.iso.datetime().nullable(),
  remainingSeconds: z.number().int().nullable(),  // solo abierto con límite: ceil, mínimo 0
  result: resultSchema.nullable(),                // `null` abierto
  items: z.array(z.object({
    itemId: z.uuid(), position: z.number().int(), topic: z.string(), stem: z.string(),
    imageFileId: z.uuid().nullable(), imageUrl: z.string().nullable(),
    /** `letter` es la letra DEL BANCO; el orden del array es el de presentación. */
    options: z.array(z.object({ letter: letterSchema, text: z.string() })),
    selected: letterSchema.nullable(),            // letra del banco
    solution: z.object({ correct: letterSchema, explanation: z.string(), reference: z.string(),
      sourceUrl: z.string().nullable() }).nullable() })) }); // `null` abierto

export const attemptSummarySchema = z.object({
  id: z.uuid(), module: moduleRefSchema, status: statusSchema,
  createdAt: z.iso.datetime(), deadlineAt: z.iso.datetime().nullable(), closedAt: z.iso.datetime().nullable(),
  total: z.number().int(), answered: z.number().int(), result: resultSchema.nullable() });
export const attemptsResponseSchema = z.object({ attempts: z.array(attemptSummarySchema) });
export const saveSelectionSchema = z.strictObject({ selected: letterSchema.nullable() });
export const attemptModuleParamsSchema = z.object({ moduleId: z.uuid() });
export const attemptParamsSchema = z.object({ attemptId: z.uuid() });
export const attemptItemParamsSchema = z.object({ attemptId: z.uuid(), itemId: z.uuid() });
```

Tipos con `z.infer`: `SimulationStatus`, `AttemptConfig`, `AttemptSetup`, `Attempt`, `AttemptItemView`, `AttemptSummary`, `AttemptsResponse`.

Orden de las opciones: **abierto**, el de `option_order` (`option_order[i]` = índice del banco que se presenta en la posición `i`); **cerrado**, siempre el del banco. `selected` guarda la letra del banco, así que la corrección no traduce nada.

### Funciones puras (`shared/attempts.ts`)

```ts
/** Temas (vacío = todos) y estado. `answered`: status distinto de "pending"; el resto, `filterStudyMap`. */
export function filterPool<T extends StudyMapItem & { topic: string }>(
  items: readonly T[], filter: { topics: readonly string[]; status: SimulationStatus }): T[];
/** Fisher-Yates sobre una copia; `randomInt(n)` devuelve un entero en [0, n). */
export function shuffled<T>(items: readonly T[], randomInt: (max: number) => number): T[];
```

### Repositorio privado (`packages/db/src/private/attempts.ts`)

Todas reciben `PrivateScope` y filtran por `hospital_id` y `membership_id`. Id con `uuidv7()`.

```ts
export type StoredAttempt = { id: string; moduleId: string; status: "open" | "submitted" | "expired";
  deadlineAt: Date | null; createdAt: Date; closedAt: Date | null; correctCount: number | null; score: number | null }; // `numeric` → Number
export type StoredAttemptItem = { id: string; position: number; questionId: string; versionId: string;
  optionOrder: number[]; selected: string | null };
export function insertAttempt(tx, scope, input: { id: string; moduleId: string; config: AttemptConfig;
  deadlineAt: Date | null; now: Date; items: Omit<StoredAttemptItem, "selected">[] }): Promise<void>; // ítems en lotes de 500
export function findAttempt(db, scope, attemptId): Promise<StoredAttempt | null>;
export function lockAttempt(tx, scope, attemptId): Promise<StoredAttempt | null>;        // SELECT … FOR UPDATE
export function listAttemptRows(db, scope): Promise<(StoredAttempt & { total: number; answered: number })[]>; // created_at desc, id desc
export function listAttemptItems(db, scope, attemptId): Promise<StoredAttemptItem[]>;    // por position
export function findAttemptItem(db, scope, attemptId, itemId): Promise<StoredAttemptItem | null>;
export function saveAttemptSelection(tx, scope, itemId, selected: string | null): Promise<void>;
export function closeAttempt(tx, scope, attemptId, result: { status: "submitted" | "expired";
  closedAt: Date; correctCount: number; score: number }): Promise<void>;                   // solo si sigue "open"
/** Módulos de los intentos propios cuya versión congelada usa ese fichero. No filtra preguntas retiradas. */
export function listAttemptImageModules(db, scope, fileId): Promise<string[]>;
```

`config` se guarda y **no se lee** (las filas de las fixtures no siguen el esquema).

### Repositorio público (`questions.ts`)

```ts
/** Vigentes, por `position`, con la versión actual. */
export function listSimulationPool(db, hospitalId, moduleId): Promise<{ questionId: string; versionId: string;
  position: number; topic: string; optionCount: number }[]>;
/** Por id de versión. Incluye preguntas retiradas; el tema es el actual de la pregunta. */
export function listVersionContents(db, hospitalId, versionIds: readonly string[]):
  Promise<Map<string, QuestionContent & { topic: string }>>;
```

### Acceso (`practice/access.ts`)

```ts
/** El módulo, si el actor lo ve como residente; si no, `null`. Las fechas no intervienen. */
export function findResidentModule(db, actor, scope: PrivateScope, moduleId): Promise<ModuleRecord | null>;
/** `asOwner` + `findResidentModule`; `null` → `NotFound`. */
export function studyAccess(db, actor, moduleId): Promise<{ scope: PrivateScope; record: ModuleRecord }>;
```

Es la función `access` de `study.service.ts` movida tal cual; el estudio no cambia de comportamiento. En el mismo servicio, la construcción del mapa se extrae a `loadStudyItems(db, scope, moduleId): Promise<(StudyMapItem & { topic: string })[]>`, que usan `getStudyState` (que quita `topic` al responder) y la creación de simulacros. Así «falladas», «contestadas», «favoritas» y «dudosas» significan lo mismo en los dos.

### Servicio (`practice/attempts.service.ts`)

`AttemptDeps = { db; now: () => Date; randomInt: (max: number) => number }` (`crypto.randomInt` en las rutas).

```ts
export function getAttemptSetup(deps, actor, moduleId): Promise<AttemptSetup>;
export function createAttempt(deps, actor, moduleId, config: AttemptConfig): Promise<Attempt>;
export function listAttempts(deps, actor): Promise<AttemptsResponse>;
export function getAttempt(deps, actor, attemptId): Promise<Attempt>;
export function saveSelection(deps, actor, attemptId, itemId, selected: Letter | null): Promise<void>;
export function submitAttempt(deps, actor, attemptId): Promise<Attempt>;
```

- **Setup y crear**: `studyAccess` → si `!record.simulationsAllowed`, `SimulationsDisabled`. El acceso va primero: quien no es residente recibe 404 aunque el módulo no admita simulacros.
- **Crear**: `listSimulationPool` + `loadStudyItems` → `filterPool` → vacío: `NoQuestionsMatch` → `shuffled(pool)` y los primeros `min(count, pool.length)` (`position` 1..n en ese orden) → `optionOrder` = `[0..k-1]`, barajado con `shuffled` si `shuffleOptions` → `deadlineAt = minutes === 0 ? null : now + minutes * 60_000` → `insertAttempt` en una transacción. Devuelve la vista abierta.
- **Vencido**: `status === "open" && deadlineAt !== null && now >= deadlineAt`.
- **Cerrar** (función interna, dentro de una transacción con `lockAttempt`): si ya no está `open`, no hace nada. `listAttemptItems` + `getVersionKeys` → `gradeAttempt` (clave ausente → `Error`) → `closeAttempt`. Vencido: `status = "expired"`, `closedAt = deadlineAt`. Entrega: `"submitted"`, `closedAt = now`.
- **Intento propio** (lo que comparten `get`, `save` y `submit`): `asOwner` → `findAttempt`, `null` → `NotFound` → `findResidentModule(record.moduleId)`, `null` → `NotFound`. No mira `simulationsAllowed` (RF-PRA-19).
- **Ver**: si está vencido, cerrar; devolver la vista. Un intento cerrado **no recalcula**: nota guardada.
- **Lista**: `listAttemptRows`; se descartan los de módulos donde `findResidentModule` da `null` (una vez por módulo distinto); de los visibles se cierran los vencidos y se releen. Sin paginación.
- **Hora en guardar y entregar**: `deps.now()` se llama **después** de que `lockAttempt` devuelva, nunca antes: quien esperó el bloqueo se compara con el límite con la hora real. Ese mismo valor sirve para decidir el vencimiento y como `closedAt` de la entrega.
- **Guardar** (transacción): `lockAttempt`; cerrado → resultado `closed`; vencido → cerrar y resultado `closed`; ítem que no es del intento → `NotFound`; letra cuyo índice no está en `optionOrder` → `ValidationError`; `saveAttemptSelection`. **Después del commit**, con `closed`, lanzar `AttemptClosed` (lanzarlo dentro desharía el cierre). No lee contenidos ni el resto de ítems (bancos grandes).
- **Entregar** (transacción): `lockAttempt`; abierto → cerrar como vencido o entregado según la hora; cerrado → nada. Devuelve siempre 200 con la revisión (doble pulsación idempotente).
- **Vista**: campo a campo. Abierto: `solution: null`, `result: null`, y no se copian `correct`, `explanation`, `reference` ni `sourceUrl`. `reference` nula → `""`.
- Ninguna operación escribe en `question_confirmation`, `module_completion`, `question_mark` ni `study_cursor`.

### Endpoints (`attempts.routes.ts`, `x-audience: self`, `auth: { action: "attempt.use" }` sin recurso)

| Método y ruta | Cuerpo | Respuestas |
| --- | --- | --- |
| `GET /api/modules/{moduleId}/attempts/setup` | — | 200 `attemptSetupSchema`; 401; 403; 404; 422 |
| `POST /api/modules/{moduleId}/attempts` | `attemptConfigSchema` | 201 `attemptSchema`; 401; 403 `SimulationsDisabled`; 404; 422 `NoQuestionsMatch` |
| `GET /api/attempts` | — | 200 `attemptsResponseSchema`; 401; 403 |
| `GET /api/attempts/{attemptId}` | — | 200 `attemptSchema`; 401; 403; 404; 422 |
| `PUT /api/attempts/{attemptId}/items/{itemId}` | `saveSelectionSchema` | 204; 401; 403; 404; 409 `AttemptClosed`; 422 |
| `POST /api/attempts/{attemptId}/submit` | — | 200 `attemptSchema`; 401; 403; 404; 422 |

403: membresía suspendida, sin membresía (incluida la consulta de plataforma) o sin rol. 404: lo ajeno y lo que el actor no puede estudiar.

### Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `SimulationsDisabled` | 403 | Este módulo no admite simulacros. |
| `AttemptClosed` | 409 | El intento ya está cerrado. |
| `NoQuestionsMatch` | 422 | No hay preguntas con esos filtros. |

### Imágenes del intento (`practice/image-policy.ts`)

`attemptImagePolicy: ImageReadPolicy`: sin membresía → `false`; `listAttemptImageModules(db, asOwner(actor), fileId)`; `true` si `findResidentModule` de alguno no es `null`. En `read-policies.ts`:

```ts
question_image: async (input) => (await questionImagePolicy(input)) || attemptImagePolicy(input),
```

`question-bank` no puede importar lo privado, por eso la política vive en `practice` (la barrera de `architecture.test.ts` no cambia).

### Web

Textos exactos (los usa el e2e). Solo design tokens; sin desbordamiento a 390 px; elementos nativos y `Button`, `Input`, `Label`. Errores de carga → `role="alert"`; antes, «Cargando…».

- **Menú**: «Simulacros» → `/simulacros` (`NavItem.to` admite la ruta); `sectionTitle` de `/simulacros` y `/simulacros/x` → «Simulacros».
- **Ficha**: con `module.progress !== null && module.simulationsAllowed`, enlace «Generar simulacro» a `/modulos/$moduleId/simulacro`; si no, nada. Desaparece «Próximamente».
- **`/modulos/$moduleId/simulacro`** (`new.tsx`): «Volver a la ficha», `<h1>` «Generar simulacro», nombre del módulo, «N preguntas en el banco». Formulario (`react-hook-form` + `zodResolver(attemptConfigSchema)`): «Número de preguntas» (número, inicial = total), `<fieldset>` «Temas» con una casilla por tema y el texto «Sin marcar ninguno entran todos», `<select>` «Preguntas» («Todas», «Contestadas», «Falladas», «Favoritas», «Dudosas»), casilla «Mezclar opciones», «Tiempo en minutos (0 = sin límite)» (inicial 0), botón «Empezar simulacro» (desactivado mientras se envía). Al crear, navega a `/simulacros/$attemptId`; error → `role="alert"` y se conserva el formulario.
- **`/simulacros`** (`index.tsx`): `<h1>` «Simulacros», `<ul aria-label="Historial de simulacros">`; cada elemento: módulo, fecha y hora (Europe/Madrid), «Abierto» | «Entregado» | «Vencido», «A de T contestadas», y en cerrados «Nota: 6,0» (un decimal, coma). Enlace «Continuar» o «Revisar» (`aria-label` «Continuar simulacro de {módulo}» / «Revisar simulacro de {módulo}»). Vacío: «Todavía no has hecho ningún simulacro. Genera uno desde la ficha de un módulo.» con enlace a `/modulos`.
- **`/simulacros/$attemptId`** (`attempt.tsx`): «Volver a Simulacros», `<h1>` «Simulacro», módulo; `open` → `AttemptRunner`, si no → `AttemptReview`.
- **`AttemptRunner`**: posición actual en estado de React (inicial: la primera sin contestar; si no hay, la primera). «Pregunta P de T», tema, enunciado, `ImageViewer`, radios «{letra de presentación A..F}. {texto}» (`name` por ítem; el `value` es la letra del banco), botón «Dejar en blanco», «Anterior», «Siguiente», `<nav aria-label="Mapa del simulacro">` con botones «Pregunta P: {contestada|en blanco}» (`aria-current="step"`, distinguible sin color). Con límite, «Tiempo restante: mm:ss» (`h:mm:ss` desde una hora), ver §Cuenta atrás. La marca del radio sale de §Guardado de respuestas; el mapa y el recuento de blancos, **solo de la caché** (lo aceptado por el servidor). «Entregar simulacro» abre en la propia página «Has dejado N en blanco. ¿Entregar?» con «Sí, entregar» y «Seguir»; «Sí, entregar» se desactiva mientras haya guardados o la entrega en curso.
- **`AttemptReview`**: «Nota: 6,0», «A aciertos de T», «Entregado» o «Vencido: corregido con lo guardado»; lista de todas las preguntas con las opciones en el orden del banco («{letra}. {texto}»), la elegida marcada «Tu respuesta», la correcta «Correcta», y «En blanco» si no hay; «Respuesta correcta»/«Respuesta incorrecta», comentario, referencia y enlace «Fuente» (`target="_blank" rel="noopener noreferrer"`). No reutiliza `QuestionView`, que es controlado, de una sola pregunta y con botón de confirmar.
- **`use-attempts.ts`**: `useAttemptSetup(moduleId)`, `useCreateAttempt(moduleId)`, `useAttempts()`, `useAttempt(id)`, `useSaveSelection(id)`, `useSubmitAttempt(id)`; `retry: false`, `refetchOnMount: "always"`; claves `["attempts", membershipId, …]`. Guardar y entregar comparten `scope: { id: `attempt:${membershipId}:${id}` }` (salen en orden) y usan `networkMode: "always"` (sin red fallan enseguida en lugar de quedar en pausa). Entregar sustituye la caché con la respuesta. Crear y entregar invalidan la lista.

#### Cuenta atrás

La hora límite del cliente se fija **solo al recibir datos del servidor** y no se recalcula con las escrituras de la caché. No se usa `dataUpdatedAt`.

```ts
export type ClientAttempt = Attempt & { deadlineMs: number | null };
/** `remainingSeconds === null` → `null`; si no, `now + remainingSeconds * 1000`. */
export function toClientAttempt(attempt: Attempt, now: number): ClientAttempt;
```

`useAttempt` guarda en la caché `toClientAttempt(respuesta, Date.now())` (dentro de `queryFn`); la entrega, igual antes de `setQueryData`. Guardar una respuesta copia el objeto y cambia solo `selected`, así que `deadlineMs` se conserva. Restante = `max(0, ceil((deadlineMs - Date.now()) / 1000))`, repintado cada segundo. Al llegar a 0 invalida el intento **una vez por valor de `deadlineMs`** (el servidor lo cierra; si aún no ha vencido, llega un `deadlineMs` nuevo).

#### Guardado de respuestas

Una respuesta que el servidor no aceptó **no se muestra como guardada**. No hay actualización optimista de la caché ni deshacer: la caché solo contiene lo aceptado.

- `useSaveSelection(id)`: `mutationKey` = `["attempts", membershipId, id, "save"]`, variables `{ itemId: string; position: number; selected: Letter | null }`.
- `onMutate`: si `client.isFetching` de la consulta del intento es > 0, marca `needsReload` (un `useRef`); después la cancela (una lectura antigua no pisa lo guardado). Borra el error de ese ítem.
- `onSuccess`: `setQueryData` con el `selected` aceptado. `onError`: anota el error del ítem y marca `needsReload`.
- `onSettled`: si `needsReload` y es el último guardado (`client.isMutating({ mutationKey }) === 1`), invalida el intento (así no se recarga entero en cada respuesta). No devuelve la promesa.
- El radio muestra el último `selected` **en curso o en cola** de ese ítem (`useMutationState` con esa `mutationKey` y `status: "pending"`) y, sin ninguno, el de la caché. Mientras lo haya, «Guardando…». Al fallar, la pregunta vuelve sola a lo último aceptado, también con varios guardados en cola. «Dejar en blanco» sigue la misma regla.
- Errores: los devuelve el hook (`errors: { itemId, position, message }[]`) y los pinta `attempt.tsx` (sigue visible si un 409 cambia a la revisión) en un `role="alert"`: «No se ha guardado la respuesta de la pregunta P.», seguido del `message` de `ApiError` si el servidor respondió (p. ej., «El intento ya está cerrado.»).

### Cambios en `requisites.md` (M08)

En la misma PR: sustituir la línea «[PENDIENTE]: fórmula de la nota…» por «Nota = aciertos / total del intento × 10, sin penalización (Q4).» y añadir «Simula quien puede estudiar el módulo. Si deja de admitir simulacros, los ya creados se continúan y revisan.», «Las preguntas se eligen y ordenan siempre al azar; «Mezclar opciones» afecta solo a las opciones.», «Los filtros de estado usan los datos del estudio guiado.» y «Con opciones mezcladas, la revisión las muestra en el orden del banco.».

### Enlace desde «Mi progreso» (RF-SEG-01)

Si al incorporar `main` existe la pantalla «Mi progreso», esta PR le añade el enlace «Historial de simulacros» a `/simulacros` y lo comprueba en `e2e/simulations.spec.ts`. Si no existe, no hace nada: lo añade seguimiento.

### Seguridad y privacidad

Todo sale solo en rutas `self` y de la membresía de la sesión. La solución y la nota no salen antes de cerrar. No se registran en el log cuerpos ni opciones elegidas. El temporizador del navegador es informativo.

### Pruebas

Soporte:

- `support/fixtures.ts`: el primer intento del titular y su primer ítem usan ids fijos entre estados `a` y `b` (`fixture.attemptId`, `fixture.attemptItemId`), para que las sondas apunten a un intento real ajeno.
- `support/privacy.ts`: sondas de `GET …/attempts/setup`, `POST …/attempts` (cuerpo `{ count: 2, topics: [], status: "all", shuffleOptions: true, minutes: 0 }`; `prepare`: módulo publicado y con `simulationsAllowed: true`, primera pregunta sin retirar), `GET /api/attempts/{attemptId}`, `PUT …/items/{itemId}` (`{ selected: "A" }`) y `submit`. `GET /api/attempts` no necesita sonda. Ninguna entra en `PLATFORM_READ_OPERATIONS` ni en `ALLOWED_KEYS`.
- `privacy.int.test.ts`: además, el segundo residente queda con al menos una fila en `attempt` (la sonda de creación escribió de verdad).
- `e2e/support/db.ts`: `addModule` admite `simulationsAllowed?: boolean` y `correct` sigue siendo «A».
- `nav-items.test.ts`: el caso de destinos añade `["simulations", "/simulacros"]` tras `modules` y actualiza su nombre.
- `e2e/modules.spec.ts` «ficha» (la ve un tutor): su `addModule` pasa `simulationsAllowed: true` (por defecto es `false` y la comprobación no probaría nada); «Generar simulacro» entra en el bucle que comprueba que no hay **botón ni enlace**, y desaparece la comprobación suelta del botón. El test pasa a llamarse «ficha: datos, actividades y enlaces externos».
- `e2e/simulations.spec.ts` «cuenta atrás»: con 5 minutos, lee «Tiempo restante», espera 3 s, responde, espera a que desaparezca «Guardando…» y comprueba que el valor, en segundos, es menor que el primero.
- `e2e/simulations.spec.ts` «no guardada»: con `page.route` responde 500 a `PUT **/api/attempts/*/items/*` (y otra variante con `route.abort()`); al elegir una opción aparece el `role="alert"` «No se ha guardado la respuesta de la pregunta 1.», ningún radio queda marcado, el mapa dice «en blanco» y «Has dejado N en blanco» cuenta esa pregunta. Con una respuesta ya guardada, un fallo al cambiarla deja marcada la anterior.

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-PRA-05, 06, 07, 10, 23, 25, 27, 29, 31 | `attempts.int.test.ts` (reloj y azar inyectados: «sin solución», «vencido», «6,0», «no permitidos», «409», «filtros», «historial», «una vez») | Vitest + BD |
| CA-PRA-09, 24, 30 | `attempts.authz.int.test.ts` («ajeno», «docente», «plataforma», «suspendido», «despublicado») | Vitest + BD |
| CA-PRA-08 | `attempts.isolation.int.test.ts` | Vitest + BD |
| CA-PRA-11, 22 | `attempts.frozen.int.test.ts` («retirada y editada», «mezcladas») | Vitest + BD |
| CA-PRA-26 | `attempts.image.int.test.ts` | Vitest + BD |
| CA-PRA-25 (puro) | `shared/src/attempts.test.ts` | unit |
| CA-PRA-05, 27, 28, 29 | `e2e/simulations.spec.ts` («generar y entregar», «historial», «390», «ficha») | Playwright |
| CA-PRA-06 | `e2e/simulations.spec.ts` («vencido»: adelanta `deadline_at` en la BD y recarga) | Playwright |
| CA-PRA-05 (cuenta atrás, RF-PRA-11) | `e2e/simulations.spec.ts` («cuenta atrás») | Playwright |
| CA-PRA-29 (RF-PRA-10) | `e2e/simulations.spec.ts` («no guardada») | Playwright |
| CA-MOD-14 | `e2e/modules.spec.ts` («ficha») | Playwright |
| CA-PRA-09 (CA-REG-05, 06, 11) | `routes.test.ts`, `privacy.int.test.ts`, `architecture.test.ts` | unit + BD |

## Historial de cambios

- 2027-01-01 — Revisión del arquitecto: hora límite del cliente fijada con datos del servidor, respuestas no aceptadas nunca mostradas como guardadas, `now()` tras el bloqueo y ficha como enlace en `e2e/modules.spec.ts` (#47)
- 2027-01-01 — Simulacros diseñados contra el código: contratos, repositorio privado, acceso común, vencimiento perezoso, imagen del intento y web; `max(240)` pasa a un límite técnico de un año (#47)
- 2027-01-01 — Revisión del arquitecto: marcas sin pérdidas, `StudyAnswer` con la `key` y aviso fuera, un solo `scope` de escritura y sondas que llegan a escribir (#42)
- 2027-01-01 — Estudio guiado diseñado contra el código (contratos, repositorios, acceso, confirmación, imagen confirmada y web); rutas bajo `/api/study/{moduleId}`; fuera la «vista de residente»; `AttemptConfig` sin tope (Q40) (#42)
- 2026-12-30 — `ImageZoom` se sustituye por `ImageViewer` de `files` (#30)
- 2026-12-29 — Usa `asOwner(actor)` y el repositorio de avance de 0b (#9)
- 2026-12-26 — `membership_id` (Q9) y nota congelada de simulacros con preguntas retiradas (Q14) (#2)
- 2026-12-25 — Creado (#2)

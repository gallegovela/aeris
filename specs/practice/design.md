# Diseño técnico · Estudio y simulacros

Requisitos: [README](README.md) · Datos privados: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Módulos: [modules](../modules/design.md) · Banco: [question-bank](../question-bank/design.md)

Dos piezas (Q37): el **estudio guiado** (#42, detallado aquí) y los **simulacros** (ola 4, §Simulacros, provisional).

## Estudio guiado (#42)

Desde #48, la pantalla admite `?desde=pendiente` para abrirse en la primera pendiente («Retomar», [tracking](../tracking/design.md#estudio-studytsx)); sin él, sigue abriendo la última vista.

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

## Simulacros (ola 4, provisional)

Se revisará contra el código en su issue.

### Motor y esquemas

`shuffleOptions(options, seed): { order: number[] }` (PRNG con semilla guardada) y los filtros de selección (tema y estado), reutilizando `shared/study.ts`.

```ts
export const AttemptConfig = z.object({ count: z.number().int().min(1), // sin tope (Q40): hasta todo el banco
  topics: z.array(z.string()).optional(), status: z.enum(["all","answered","failed","favorite","doubtful"]),
  shuffleOptions: z.boolean(), minutes: z.number().int().min(0).max(240) });
export type AttemptView = { id; status:"open"|"submitted"|"expired"; deadlineAt:string|null; items: AttemptItemView[]; score?: number };
```

### Servicio

`apps/server/src/practice/attempts.service.ts`, con repositorio privado y el mismo acceso que el estudio: `createAttempt(actor, moduleId, config)` (congela `attempt_item.version_id` y `option_order`, `deadline_at = now()+minutes` o null; solo preguntas vigentes); `saveAnswer(actor, attemptId, itemId, selected|null)` (409 si cerrado; comprueba vencimiento); `submit`; `getAttempt` — **expira de forma perezosa**: si `now() > deadline_at` y abierto, corrige con `gradeAttempt` y `getVersionKeys` y lo marca `expired`; un intento cerrado **no recalcula**: nota guardada y `version_id` congelados; `listAttempts(actor, moduleId)`.

### Endpoints (`x-audience: self`)

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `POST /api/modules/:moduleId/attempts` | residente del módulo | 201 `AttemptView`; 403 simulacros no permitidos; 422 sin preguntas |
| `GET /api/attempts?moduleId=` / `GET /api/attempts/:id` | titular | 200; 404 si no es titular |
| `PUT /api/attempts/:id/items/:itemId` | titular | 204; 409 cerrado |
| `POST /api/attempts/:id/submit` | titular | 200 corrección |

Errores: `SimulationsDisabled` 403 «Este módulo no admite simulacros.»; `AttemptClosed` 409 «El intento ya está cerrado.»; `NoQuestionsMatch` 422 «No hay preguntas con esos filtros.». Web: `simulacros/*`; temporizador del cliente solo informativo.

### Pruebas

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PRA-05/06/10 | `attempts.int.test.ts` (reloj inyectado) | Vitest + BD |
| CA-PRA-07 | `grading.test.ts` | Vitest |
| CA-PRA-08 | `attempts.isolation.int.test.ts` | Vitest + BD |
| CA-PRA-09 | `attempts.authz.int.test.ts` | Vitest + BD |
| CA-PRA-11 | `attempts.frozen.int.test.ts` | Vitest + BD |

## Historial de cambios

- 2027-01-01 — La pantalla de estudio admite `?desde=pendiente` (#48)
- 2027-01-01 — Revisión del arquitecto: marcas sin pérdidas, `StudyAnswer` con la `key` y aviso fuera, un solo `scope` de escritura y sondas que llegan a escribir (#42)
- 2027-01-01 — Estudio guiado diseñado contra el código (contratos, repositorios, acceso, confirmación, imagen confirmada y web); rutas bajo `/api/study/{moduleId}`; fuera la «vista de residente»; `AttemptConfig` sin tope (Q40) (#42)
- 2026-12-30 — `ImageZoom` se sustituye por `ImageViewer` de `files` (#30)
- 2026-12-29 — Usa `asOwner(actor)` y el repositorio de avance de 0b (#9)
- 2026-12-26 — `membership_id` (Q9) y nota congelada de simulacros con preguntas retiradas (Q14) (#2)
- 2026-12-25 — Creado (#2)

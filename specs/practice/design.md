# Diseño técnico · Estudio y simulacros

Requisitos: [README](README.md) · Datos privados: [data-model](../plataforma/data-model.md)

## Motor común

`packages/shared/src/question-engine.ts` (puro): `buildMap(questions, confirmations, cursor, marks): MapItem[]`; `firstPending(map): number|null`; `filterIds(map, filter): string[]`; `shuffleOptions(options, seed): { order:number[] }` (PRNG con semilla guardada). Lo usan estudio y simulacro.

## Esquemas (`packages/shared/src/practice.schema.ts`)

```ts
export const ConfirmInput = z.object({ selected: Letter, versionId: z.string().uuid() });
export type StudyQuestion = { id; position; topic; stem; options:string[]; imageUrl:string|null; version:number };
export type ConfirmResult = { alreadyConfirmed:boolean; isCorrect:boolean; correct:Letter; explanation:string; reference:string|null; sourceUrl:string|null; progress:{done:number; total:number} };
export type StudyMapItem = { questionId; position; state:"current"|"pending"|"done"; result?: "ok"|"ko"; favorite:boolean; doubtful:boolean };
export const AttemptConfig = z.object({ count: z.number().int().min(1).max(100), topics: z.array(z.string()).optional(),
  status: z.enum(["all","answered","failed","favorite","doubtful"]), shuffleOptions: z.boolean(), minutes: z.number().int().min(0).max(240) });
export type AttemptView = { id; status:"open"|"submitted"|"expired"; deadlineAt:string|null; items: AttemptItemView[]; score?: number };
```

## Servicio y repositorio (privados: `packages/db/src/private/`)

`apps/server/src/practice/study.service.ts`:
`getStudyState(session, moduleId): { map; cursor; progress }`; `getQuestion(session, moduleId, questionId): StudyQuestion` (sin solución si no está confirmada); `confirm(session, questionId, input): ConfirmResult` — transacción: `INSERT INTO question_confirmation … ON CONFLICT (membership_id, question_id) DO NOTHING RETURNING`; si inserta, `INSERT question_answer`; si no, devuelve la guardada (`alreadyConfirmed=true`); `setCursor(session, moduleId, questionId)`; `setMark(session, questionId, {favorite?, doubtful?})`.
`apps/server/src/practice/attempts.service.ts`:
`createAttempt(session, moduleId, config): AttemptView` (selecciona preguntas con `filterIds`, congela `attempt_item.version_id` y `option_order`, `deadline_at = now()+minutes` o null); `saveAnswer(session, attemptId, itemId, selected|null)` (409 si cerrado; al guardar comprueba vencimiento); `submit(session, attemptId)`; `getAttempt(session, attemptId)` — **expira de forma perezosa**: si `now() > deadline_at` y abierto, llama a `gradeAttempt`, lo marca `expired` y devuelve corrección; `listAttempts(session, moduleId)`.
Cualquier función privada recibe `PrivateScope` vía `asOwner(actor)` (`@aeris/db/private`, #9). La confirmación usa `recordConfirmation`, `moduleProgress` y `getVersionKeys` de `@aeris/db` ([rules-engine](../rules-engine/design.md)). **Retiradas (Q14)**: `createAttempt` y el mapa de estudio solo ofrecen preguntas con `retired_at IS NULL`; `getAttempt` de un intento ya cerrado **no recalcula**: usa la nota guardada y `attempt_item.version_id` (nota congelada), de modo que retirar o editar una pregunta después no la cambia.

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/study/:moduleId` | perfil activo con acceso | 200 estado y mapa |
| `GET /api/study/:moduleId/questions/:questionId` | ídem | 200 `StudyQuestion` |
| `POST /api/study/questions/:questionId/confirm` | ídem | 200 `ConfirmResult` (idempotente); 404; 422 |
| `PUT /api/study/:moduleId/cursor` `{questionId}` | ídem | 204 |
| `PUT /api/study/questions/:questionId/marks` | ídem | 200 |
| `POST /api/modules/:moduleId/attempts` | ídem | 201 `AttemptView`; 403 simulacros no permitidos; 422 sin preguntas |
| `GET /api/attempts?moduleId=` / `GET /api/attempts/:id` | titular | 200; 404 si no es titular |
| `PUT /api/attempts/:id/items/:itemId` | titular | 204; 409 cerrado |
| `POST /api/attempts/:id/submit` | titular | 200 corrección |

Todas con `x-audience: "self"`. Un tutor en «vista de residente» usa estas rutas con su propio perfil.

## Frontend

`apps/web/src/routes/estudio/$moduleId.tsx`, `apps/web/src/components/study/{QuestionCard,QuestionMap,Marks}.tsx`, `simulacros/*`. TanStack Query con **actualización optimista** al confirmar (revierte ante error); precarga de la pregunta siguiente; imágenes con `ImageViewer` de [files](../files/design.md) (#30). Temporizador del cliente solo informativo (`deadlineAt` del servidor).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `NotAssigned` | 404 | Módulo no disponible. |
| `SimulationsDisabled` | 403 | Este módulo no admite simulacros. |
| `AttemptClosed` | 409 | El intento ya está cerrado. |
| `NoQuestionsMatch` | 422 | No hay preguntas con esos filtros. |

## Seguridad

Respuestas, aciertos y marcas solo salen a `owner`. Los respuestas de la pregunta (correcta) solo se envían tras confirmar o cerrar el intento. Intentos de otro usuario → 404.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PRA-01/02 | `study.int.test.ts` (incluye concurrencia con `Promise.all`) | Vitest + BD |
| CA-PRA-03 | `study.versions.int.test.ts` | Vitest + BD |
| CA-PRA-04 | `e2e/study-mobile.spec.ts` (proyecto móvil: falla, sale, vuelve, amplía imagen) | Playwright |
| CA-PRA-05/06/10 | `attempts.int.test.ts` (reloj simulado con `vi.setSystemTime`) | Vitest + BD |
| CA-PRA-07 | `grading.test.ts` | Vitest |
| CA-PRA-08 | `attempts.isolation.int.test.ts` | Vitest + BD |
| CA-PRA-09 | `privacy.test.ts` (REG) + `attempts.authz.int.test.ts` | Vitest + BD |

## Tests añadidos (#2, Q14)

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PRA-11 | `attempts.frozen.int.test.ts` | Vitest + BD |

## Historial de cambios

- 2026-12-30 — `ImageZoom` se sustituye por `ImageViewer` de `files` (#30)
- 2026-12-29 — Usa `asOwner(actor)` y el repositorio de avance de 0b (#9)
- 2026-12-26 — `membership_id` (Q9) y nota congelada de simulacros con preguntas retiradas (Q14) (#2)
- 2026-12-25 — Creado (#2)

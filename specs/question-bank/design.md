# Diseño técnico · Banco de preguntas

Requisitos: [README](README.md) · Tablas `question`, `question_version` en [data-model](../plataforma/data-model.md)

## Esquemas (`packages/shared/src/questions.schema.ts`)

```ts
export const Letter = z.enum(["A","B","C","D","E","F"]);
export const QuestionInput = z.object({
  topic: z.string().trim().min(1).max(120),
  stem: z.string().trim().min(1).max(4000),
  options: z.array(z.string().trim().min(1).max(1000)).min(2).max(6),   // A.. consecutivas por índice
  correct: Letter,
  explanation: z.string().trim().min(1).max(4000),
  reference: z.string().max(500).optional(),
  sourceUrl: z.string().url().startsWith("https://").optional(),
  imageFileId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().url().startsWith("https://").nullable().optional(),
}).refine(unique options).refine(correct índice < options.length)
  .refine(q => !(q.imageFileId && q.imageUrl),   // imagen subida O enlace, nunca ambas (CHECK en question_version)
    { message: "elige una imagen subida o un enlace, no ambos", path: ["imageUrl"] });
// Incumplirlo es `InvalidQuestion` (422) en POST y PUT; no debe llegar a la BD (23514 → 500).
export type QuestionRow = { id; position:number; topic; stem; version:number; hasImage:boolean };
export type CsvReport = { imported:number; duplicates:{row:number; stem:string}[]; errors:{row:number; message:string}[] };
```

## Servicio y repositorio

`apps/server/src/question-bank/question-bank.service.ts`:
`listQuestions(scope, moduleId, {q,topic}): QuestionRow[]`; `getQuestion(scope,id)` (con solución: solo docente); `createQuestion(scope, moduleId, input): Question`; `updateQuestion(scope, id, input): Question` (inserta `question_version` n+1 y actualiza `current_version_id` en una transacción; no toca confirmaciones); `retireQuestion(scope,id)`; `importCsv(scope, moduleId, buf): CsvReport`; `exportCsv(scope, moduleId): string`.
Utilidades: `packages/shared/src/csv.ts` → `parseQuestionCsv(text): { rows: QuestionInput[]; errors }`, `normalizeStem(s)` (minúsculas, sin acentos ni espacios repetidos). `packages/db/src/questions.ts`: `insertQuestionWithVersion`, `appendVersion`, `findDuplicateStems(hospitalId, moduleId, normalized[])`.

## Endpoints (todos `x-audience: staff`)

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/modules/:id/questions?q=&topic=` | tutor, admin | 200 `QuestionRow[]` |
| `POST /api/modules/:id/questions` | tutor, admin | 201; 422 |
| `PUT /api/questions/:id` | tutor, admin | 200 (versión nueva); 422; 404 |
| `DELETE /api/questions/:id` | tutor, admin | 204 (retira) |
| `POST /api/modules/:id/questions/import` (multipart CSV) | tutor, admin | 200 `CsvReport`; 413 > 2 MB; 415 |
| `GET /api/modules/:id/questions/export` | tutor, admin | 200 `text/csv; charset=utf-8` |
| `GET /api/questions/csv-template` | tutor, admin | 200 CSV de ejemplo con datos ficticios |

**Alcance por itinerario (#13)**: todos estos endpoints sobre un módulo o una pregunta (también las lecturas) comprueban `question.write` con `resource.itineraryId` = itinerario del módulo guardado ([rules-engine](../rules-engine/design.md) §`permissions.ts`); sin él, un tutor alcanzaría preguntas de cualquier itinerario. La plantilla CSV no tiene recurso.

El docente **ve la solución y comentario**, pero estos endpoints jamás devuelven datos de confirmación de residentes.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `InvalidQuestion` | 422 | Revisa la pregunta: {detalle}. |
| `CsvEncoding` | 422 | El fichero debe estar en UTF-8. |
| `CsvTooLarge` | 413 | El CSV supera 2 MB. |

## Pantallas

`/banco/:moduleId` (tabla, buscador, filtro tema, diálogo `QuestionDialog` con selector 2–6 opciones y radio de correcta, importar/exportar), reutiliza `ImageUpload` de `files`.

Contrato con [files](../files/design.md) (#30): antes de guardar `imageFileId`, `assertUsableFile` con propósito `question_image`; los residentes no ven ninguna imagen hasta que esta pieza añada su política `IMAGE_READ_POLICIES.question_image`. Se muestran con `ImageViewer`.

## Fuera del piloto

Reordenación manual de preguntas.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-BNK-01 | `questions.schema.test.ts` | Vitest |
| CA-BNK-02 | `question-versions.int.test.ts` | Vitest + BD |
| CA-BNK-03/04 | `csv.test.ts`, `question-csv.int.test.ts` | Vitest |
| CA-BNK-05 | `question-bank.authz.int.test.ts` | Vitest + BD |
| CA-BNK-06 | `question-retire.int.test.ts` | Vitest + BD |
| CA-BNK-07 | `seed.int.test.ts` | Vitest + BD |
| UI | `e2e/question-bank.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-30 — Contrato de `files` para las imágenes (#30)
- 2026-12-29 — `QuestionInput` rechaza `imageFileId` e `imageUrl` a la vez (422) (#6)
- 2026-12-29 — Alcance del tutor por itinerario en todos los endpoints (#13)
- 2026-12-25 — Creado (#2)

# Diseño técnico · Logros

Requisitos: [README](README.md) · Tabla `achievement` en [data-model](../plataforma/data-model.md)

## Esquemas (`packages/shared/src/achievements.schema.ts`)

```ts
export const Category = z.enum(["publication","research","congress","course","clinical_session","other"]);
export const AchievementInput = z.object({
  category: Category, title: z.string().trim().min(1).max(200),
  doneOn: z.string().date(), description: z.string().max(2000).optional(),
  proofFileId: z.string().uuid(),   // subido antes con POST /api/files/proofs
});
export const ReviewInput = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("validate") }),
  z.object({ decision: z.literal("return"), comment: z.string().trim().min(1).max(1000) }),
]);
export type AchievementRow = { id; category; title; doneOn:string; year:number; description:string|null; status:"pending"|"validated"|"returned"; reviewComment:string|null; proofFileId:string };
export type AchievementStaffRow = AchievementRow & { alias:string; courseName:string /* curso actual, #13 */ };
```

## Servicio y repositorio

`apps/server/src/achievements/achievements.service.ts`: `create(session, input)`; `listMine(session, year)`; `update(session, id, input)` (solo `pending|returned`; vuelve a `pending`); `remove(session, id)` (solo `pending`); `listForReview(scope, {year,status?,q?}): {rows; counts}`; `review(scope, id, input)` — `UPDATE … SET status=… WHERE id=$1 AND hospital_id=$2 AND status IN ('pending','returned') RETURNING`; 0 filas → 409. Año = `madridYear` de `done_on` (fecha pura → año de la cadena). `packages/db/src/achievements.ts`. El permiso de lectura del justificante lo aplica `files.readFile` con el titular del fichero y sus cursos actuales, sin consultar `achievement` ([files](../files/design.md), #30). Antes de guardar `proofFileId`, el servicio llama a `assertUsableFile` con el `ownerMembershipId` del residente.

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `POST /api/achievements` | residente activo | 201; 404 fichero ajeno; 422 |
| `GET /api/achievements?year=` | residente | 200 `AchievementRow[]` |
| `PUT /api/achievements/:id`, `DELETE /api/achievements/:id` | titular | 200/204; 409 si validado |
| `GET /api/achievements/review?year=&status=&q=` | tutor, admin | 200 `{rows: AchievementStaffRow[], counts}` |
| `POST /api/achievements/:id/review` | tutor, admin | 200; 409 ya validado; 422 sin comentario |

Los logros **no son práctica privada**: pueden leerlos el administrador del hospital y los tutores del curso actual del residente. `achievement.read`, `achievement.review` y el justificante se evalúan con `resource = { ownerMembershipId, courseIds }` y los listados se filtran con `tutorScope` (CA-LOG-10, #13). Todas las consultas filtran por `hospital_id` y `membership_id` de la sesión (hospital activo); `AchievementStaffRow` lleva solo `alias` (nunca correo ni nombre real, Q16). Reenvío de un logro devuelto (Q17): `PUT /api/achievements/:id` sobre `returned` lo deja en `pending` y borra `review_comment`.

## Pantallas

`/logros` (formulario `AchievementDialog` con `ProofUpload` y aviso de pacientes; lista por año), `/logros/validacion` (pestañas con contador, buscador, botones Validar / Devolver).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `AlreadyReviewed` | 409 | Este logro ya está validado. |
| `CommentRequired` | 422 | Indica el motivo de la devolución. |
| `NotEditable` | 409 | Este logro ya no se puede modificar. |

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-LOG-01/02/03/07 | `achievements.int.test.ts` | Vitest + BD |
| CA-LOG-04 | `achievements.year.test.ts` | Vitest |
| CA-LOG-05/06 | `achievements.authz.int.test.ts` | Vitest + BD |
| CA-LOG-08 | `files.int.test.ts` (FIL) | Vitest |
| CA-LOG-09 | `achievements.multi.int.test.ts` | Vitest + BD |
| CA-LOG-10 | `achievements.scope.int.test.ts` | Vitest + BD |
| UI | `e2e/achievements.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-30 — Contrato de `files` para el justificante (#30)
- 2026-12-29 — Alcance del tutor por curso (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Membresías, solo alias, reenvío de devueltos (Q9, Q16, Q17) (#2)

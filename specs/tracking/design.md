# Diseño técnico · Progreso y seguimiento

Requisitos: [README](README.md)

## Esquemas (`packages/shared/src/tracking.schema.ts`)

```ts
export type TrackingState = "completed" | "on_track" | "behind" | "overdue" | "no_pace";
export type ProgressRow = { moduleId; moduleName; startDate:string|null; dueDate:string|null; done:number; total:number; percent:number;
  state:TrackingState; missingForPace:number; missingToComplete:number; resumeQuestionId:string|null };
export type TrackingRow = { profileId; alias; course:number; moduleId; moduleName; startDate; dueDate; done; total; percent; state:TrackingState; missingForPace:number; missingToComplete:number };
export const TrackingQuery = z.object({ moduleId: z.string().uuid().optional(), profileId: z.string().uuid().optional(), onlyBehind: z.boolean().default(false) });
```

`TrackingRow` **no** incluye correo, aciertos ni nada privado.

## Servicio y repositorio

`apps/server/src/tracking/tracking.service.ts`: `myProgress(session, today): ProgressRow[]` (módulos accesibles; `resumeQuestionId` = primera pendiente, derivada de confirmaciones propias); `trackingRows(scope, query, today): TrackingRow[]` (filtra residentes activos y módulos obligatorios publicados; llama a `paceState`). `today = madridToday(new Date())` inyectable para pruebas.
`packages/db/src/tracking.ts`: `countConfirmationsByProfileModule(hospitalId, {moduleId?, profileId?})` — única consulta SQL: `SELECT profile_id, module_id, count(*) FROM question_confirmation c JOIN question q ON q.id=c.question_id AND q.retired_at IS NULL … JOIN profile p ON p.role='resident' AND p.status='active' GROUP BY …`. Lee **solo** `question_confirmation` (agregable), nunca `question_answer`.
Total del módulo = preguntas vigentes. Destinatarios: residentes activos cuyo curso (`currentCourse`) esté en `module_course` o que estén en `module_resident`, más quienes ya han confirmado ≥1 pregunta (RF-MOD-06).
`completed_at`: columna `module_completion(profile_id, module_id, completed_at)` rellenada al confirmar cuando done == total (idempotente).

## Endpoints

| Método y ruta | Rol | Audiencia | Respuestas |
| --- | --- | --- | --- |
| `GET /api/progress` | residente activo (y docentes en vista de residente) | `self` | 200 `ProgressRow[]` |
| `GET /api/tracking?moduleId=&profileId=&onlyBehind=` | tutor, admin | `staff` | 200 `TrackingRow[]` |

## Pantallas

`/mi-progreso` (tarjetas por módulo, botón «Retomar», enlace al historial de simulacros), `/seguimiento` (tabla con filtros, insignias de estado, estado vacío).

## Errores

Sin errores de dominio propios; 403 si rol insuficiente.

## Seguridad

La consulta del seguimiento sólo importa el repositorio público; el test de arquitectura (REG) impide importar `db/src/private`.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-SEG-01/02/03 | `tracking.int.test.ts` (300 preguntas sembradas por test, `today` inyectado) | Vitest + BD |
| CA-SEG-04 | `privacy.test.ts` (REG) | Vitest + BD |
| CA-SEG-05/06/07/08 | `tracking.authz.int.test.ts` | Vitest + BD |
| UI | `e2e/tracking.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-25 — Creado (#2)

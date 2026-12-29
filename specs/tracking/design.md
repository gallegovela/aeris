# Diseño técnico · Progreso y seguimiento

Requisitos: [README](README.md)

## Esquemas (`packages/shared/src/tracking.schema.ts`)

```ts
export type TrackingState = "completed" | "on_track" | "behind" | "overdue" | "no_pace";
export type ProgressRow = { moduleId; moduleName; startDate:string|null; dueDate:string|null; done:number; total:number; percent:number;
  state:TrackingState; missingForPace:number; missingToComplete:number; resumeQuestionId:string|null };
export type TrackingRow = { membershipId; alias; courseName:string /* curso actual, #13 */; moduleId; moduleName; startDate; dueDate; done; total; percent; state:TrackingState; missingForPace:number; missingToComplete:number };
export const TrackingQuery = z.object({ moduleId: z.string().uuid().optional(), membershipId: z.string().uuid().optional(), onlyBehind: z.boolean().default(false) });
```

`TrackingRow` **no** incluye correo, aciertos ni nada privado.

## Servicio y repositorio

`apps/server/src/tracking/tracking.service.ts`: `myProgress(session, today): ProgressRow[]` (módulos accesibles; `resumeQuestionId` = primera pendiente, derivada de confirmaciones propias); `trackingRows(scope, query, today): TrackingRow[]` (filtra residentes activos y módulos obligatorios publicados; llama a `paceState`). `today = madridToday(new Date())` inyectable para pruebas.
`packages/db/src/tracking.ts`: `countConfirmationsByMembershipModule(hospitalId, {moduleId?, membershipId?})` — única consulta SQL: `SELECT c.membership_id, q.module_id, count(*) FROM question_confirmation c JOIN question q ON q.id=c.question_id AND q.retired_at IS NULL JOIN module mo ON mo.id=q.module_id … JOIN membership m ON m.id=c.membership_id AND m.status='active' JOIN enrollment e ON e.membership_id=m.id AND e.role='resident' AND e.itinerary_id=mo.itinerary_id /* #13 */ WHERE c.hospital_id=$1 GROUP BY …`. La inscripción se une **también por el itinerario del módulo**: un residente en dos itinerarios tiene dos filas en `enrollment` y sin esa condición `count(*)` duplica sus confirmaciones (el índice único de residente garantiza como mucho una fila por itinerario). El `JOIN … retired_at IS NULL` implementa Q14: la retirada sale del numerador, y el total usa el mismo filtro. Lee **solo** `question_confirmation` (agregable), nunca `question_answer`.
Total del módulo = preguntas vigentes. Destinatarios: residentes activos cuyo curso actual (`resolveEnrollments`) esté en `module_course` o que estén en `module_resident`, más quienes ya han confirmado ≥1 pregunta (RF-MOD-06). Alcance (CA-SEG-12, #13): cada fila residente–módulo se evalúa con el curso actual del residente **en el itinerario de ese módulo** (es también su `courseName`). Un tutor no administrador solo recibe las filas en las que ese curso está en `tutorScope(actor).courseIds`; el resto de itinerarios del residente no cuentan. Si se comprueba con `can(actor, "tracking.read", resource)`, `resource.courseIds` lleva solo ese curso.
`completed_at`: columna `module_completion(membership_id, module_id, completed_at)` rellenada al confirmar cuando done == total (idempotente).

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
| CA-SEG-09/10 | `tracking.retired.int.test.ts` | Vitest + BD |
| CA-SEG-11 | `tracking.multi.int.test.ts` (`multi@aeris.example`) | Vitest + BD |
| CA-SEG-12 | `tracking.scope.int.test.ts` | Vitest + BD |
| UI | `e2e/tracking.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-29 — Inscripciones y alcance del tutor (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — `membership_id` (Q9), retiradas fuera de numerador y total (Q14) (#2)

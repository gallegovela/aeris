# Diseño técnico · Módulos formativos

Requisitos: [README](README.md) · Tablas `module`, `module_course`, `module_resident`, `module_link` en [data-model](../plataforma/data-model.md)

## Esquemas (`packages/shared/src/modules.schema.ts`)

```ts
export const ModuleInput = z.object({
  name: z.string().trim().min(1).max(90),
  cover: z.number().int().min(1).max(6),
  description: z.string().max(1500).default(""),
  syllabus: z.string().max(15000).default(""),
  itineraryId: z.string().uuid(),      // #13: no cambia después de crear
  courseIds: z.array(z.string().uuid()), // del itinerario; si no, 422 RecipientOutsideItinerary
  residentIds: z.array(z.string().uuid()),
  startDate: z.string().date().nullable(),
  dueDate: z.string().date().nullable(),
  mandatory: z.boolean(),
  simulationsAllowed: z.boolean(),
  pilotNotice: z.boolean(),
  published: z.boolean(),
  activities: z.array(LinkInput),      // { title, url https }
  bibliography: z.array(BibInput),     // { title, source?, url https }
}).refine(v => !v.startDate || !v.dueDate || v.dueDate >= v.startDate);
export type ModuleCard = { id; name; cover; published; itineraryId; courses:{ id; name }[]; questionCount:number; progress?: { done:number; total:number } };
export type ModuleDetail = ModuleInput & { id; topics: string[]; questionCount:number };
```

## Servicio y repositorio

`apps/server/src/modules/modules.service.ts`: `listModules(scope, filter): ModuleCard[]` (residente: `published AND (curso actual IN module_course OR id IN module_resident)`, más los que ya empezó; tutor: módulos de sus itinerarios, con `tutorScope`; `module.*` pasa `itineraryId` como recurso, #13), `getModule(scope,id): ModuleDetail`, `createModule(scope,input)` (siempre `published=false`), `updateModule(scope,id,input)`, `setPublished(scope,id,value)` (valida ≥1 pregunta y ≥1 destinatario). `topics` se deriva del temario (una línea = un tema). `packages/db/src/modules.ts`: `selectModules(hospitalId, …)`, etc.

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/modules?status=&q=` | activo | 200 `ModuleCard[]` |
| `GET /api/modules/:id` | activo con acceso | 200 `ModuleDetail`; 404 |
| `POST /api/modules` | tutor, admin | 201; 422 |
| `PUT /api/modules/:id` | tutor, admin | 200; 422; 404 |
| `POST /api/modules/:id/publish` / `unpublish` | tutor, admin | 200; 422 `NoQuestions`/`NoRecipients` |

## Pantallas

`/modulos` (catálogo), `/modulos/:id` (ficha), diálogo `ConfigureModuleDialog` (`apps/web/src/components/modules/`). Portadas: 6 ilustraciones en `apps/web/public/covers/` (placeholders hasta recibir el arte; [PENDIENTE]).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `NoQuestions` | 422 | Para publicar hace falta al menos una pregunta. |
| `NoRecipients` | 422 | Para publicar hace falta al menos un destinatario. |
| `InvalidRange` | 422 | La fecha límite no puede ser anterior al inicio. |
| `RecipientOutsideItinerary` | 422 | Los destinatarios deben ser del itinerario del módulo. |

## Seguridad

Todas las consultas con `hospitalId`; `residentIds` se validan en el mismo hospital; el residente nunca recibe borradores.

## Fuera del piloto

Archivado, duplicado, cierre de convocatoria, «otras actividades» con más de enlaces.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-MOD-01/02/06 | `modules.access.int.test.ts` | Vitest + BD |
| CA-MOD-03/04 | `modules.schema.test.ts`, `modules.publish.int.test.ts` | Vitest |
| CA-MOD-05 | `modules.review.int.test.ts` | Vitest + BD |
| CA-MOD-07 | `seed.int.test.ts` | Vitest + BD |
| CA-MOD-08 | `modules.itinerary.int.test.ts` | Vitest + BD |
| UI | `e2e/modules.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-29 — Itinerario y destinatarios por curso (#13)
- 2026-12-25 — Creado (#2)

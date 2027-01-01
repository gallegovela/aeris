# Diseño técnico · Casos clínicos

Requisitos: [README](README.md)

## Modelo

Tablas `clinical_case(id, hospital_id, module_id, current_version_id, retired_at)`, `clinical_case_version(id, case_id, version, title, body, options jsonb, reference_option, explanation, image_file_id, published)` (inmutable) y `case_decision(membership_id, case_version_id, selected, decided_at)` **privada**, `unique(membership_id, case_version_id)`.

## Esquemas (`packages/shared/src/cases.schema.ts`)

```ts
export const CaseInput = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(6000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
  referenceOption: Letter,
  explanation: z.string().trim().min(1).max(4000),
  imageFileId: z.string().uuid().nullable().optional(),
  published: z.boolean(),
});
export type CaseCard = { id; title; version:number; decided:boolean };
export type CaseView = { id; versionId; title; body; options:string[]; imageUrl:string|null; decision?: { selected:Letter; explanation:string; referenceOption:Letter } };
```

## Servicio

`apps/server/src/clinical-cases/cases.service.ts`: docente — `listCasesStaff(scope, moduleId)`, `createCase(scope, moduleId, input)`, `updateCase(scope, id, input)` (nueva versión), `retireCase(scope,id)`; residente — `listCases(session, moduleId): CaseCard[]` (solo publicados vigentes), `getCase(session, id): CaseView` (la explicación solo si hay decisión de la versión actual), `decide(session, id, selected): CaseView` (`INSERT … ON CONFLICT DO NOTHING`; si no inserta → 409). Repositorio `packages/db/src/cases.ts` y `packages/db/src/private/case-decisions.ts`.

## Endpoints

| Método y ruta | Rol | Audiencia | Respuestas |
| --- | --- | --- | --- |
| `GET /api/modules/:id/cases/manage` | tutor, admin | `staff` | 200 (sin decisiones) |
| `POST /api/modules/:id/cases` | tutor, admin | `staff` | 201; 422 |
| `PUT /api/cases/:id` | tutor, admin | `staff` | 200; 404 |
| `GET /api/modules/:id/cases` | activo con acceso | `self` | 200 `CaseCard[]` |
| `GET /api/cases/:id` | ídem | `self` | 200 `CaseView`; 404 |
| `POST /api/cases/:id/decision` `{selected}` | ídem | `self` | 200; 409 ya decidido; 404 |

**Alcance por itinerario (#13)**: los endpoints docentes (`/cases/manage`, crear y editar) comprueban `case.write` con `resource.itineraryId` = itinerario del módulo guardado ([rules-engine](../rules-engine/design.md) §`permissions.ts`); sin él, un tutor alcanzaría casos de cualquier itinerario.

## Pantallas

`/modulos/:id/casos` (lista), `/casos/:id` (caso, opciones, explicación), edición en el Banco de preguntas (pestaña «Casos»). Imagen con `ImageViewer` de [files](../files/design.md). Antes de guardar `imageFileId`, `assertUsableFile` con propósito `case_image`; los residentes no ven la imagen hasta que esta pieza añada `IMAGE_READ_POLICIES.case_image` (#30).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `AlreadyDecided` | 409 | Ya has resuelto esta versión del caso. |
| `CaseNotFound` | 404 | Caso no disponible. |

## Seguridad

`case_decision` solo vía `asOwner`; los endpoints docentes no devuelven decisiones ni recuentos por opción.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-CAS-01/02/03/04 | `cases.int.test.ts` | Vitest + BD |
| CA-CAS-05 | `cases.isolation.int.test.ts` | Vitest + BD |
| CA-CAS-06 | `privacy.test.ts` (REG) | Vitest + BD |
| CA-CAS-07 | `seed.int.test.ts` | Vitest + BD |
| UI | `e2e/cases.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-30 — Visor y contrato de imágenes de `files` (#30)
- 2026-12-29 — Alcance del tutor por itinerario en los endpoints docentes (#13)
- 2026-12-25 — Creado (#2)

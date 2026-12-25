# Diseño técnico · Perfiles

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/profiles.schema.ts` | `ProfileStatus`, `ProfileRow = { id; alias; email; role; status; course:number\|null; joinDate:string\|null; createdAt:string; isSelf:boolean }`, `ProfileListQuery = { status?: ProfileStatus; q?: string }`, `AliasUpdate = { alias: string(2..30) }`, `ProfileAdminUpdate = { course?: 1..5; joinDate?: date }` |
| `apps/server/src/profiles/profiles.service.ts` | `listProfiles(scope, q): Promise<ProfileRow[]>`, `approve(scope,id)`, `reject(scope,id)`, `suspend(scope,id)`, `reactivate(scope,id)`, `updateAdminFields(scope,id,input)`, `updateOwnAlias(scope, alias)` |
| `packages/db/src/profiles.ts` | consultas con `hospitalId` |
| `apps/web/src/routes/perfiles/index.tsx`, `mi-perfil.tsx` | UI (tabla shadcn, pestañas con contador, diálogos de confirmación) |

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/profiles?status=&q=` | admin | 200 `ProfileRow[]` |
| `POST /api/profiles/:id/approve`, `/reject`, `/suspend`, `/reactivate` | admin | 200 `ProfileRow`; 404; 409 transición inválida o `AdminLimit` |
| `PATCH /api/profiles/:id` | admin | 200; 422 |
| `PATCH /api/me/alias` | cualquier perfil activo | 200; 409 alias repetido |

Transiciones válidas: `pending→active|rejected`; `active→suspended`; `suspended→active`; `rejected→pending` no (el usuario debe volver a solicitar tras una nueva invitación).

Mi perfil usa `GET /api/me` ([layout](../layout/design.md)); el curso se muestra con `currentCourse`.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `InvalidTransition` | 409 | Ese cambio de estado no es posible. |
| `AdminLimit` | 409 | No se puede modificar a un administrador. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |

## Seguridad y privacidad

`ProfileRow` no contiene datos de práctica. Auditoría en `audit_event`. El correo solo lo ven admins del hospital.

## Fuera del piloto

Edición de rol por admin; pantalla «Aviso de proceso de invitación» se limita a texto estático.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PER-01/02/03 | `profiles.int.test.ts` | Vitest + BD |
| CA-PER-04/06 | `profiles.authz.int.test.ts` | Vitest + BD |
| CA-PER-05 | `profiles.alias.int.test.ts` | Vitest + BD |
| UI | `e2e/profiles.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-25 — Creado (#2)

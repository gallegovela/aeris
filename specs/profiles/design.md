# Diseño técnico · Perfiles

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/profiles.schema.ts` | `MembershipStatus`, `ProfileRow = { id; alias; email; fullName:string\|null; role; status; course:number\|null; joinDate:string\|null; createdAt:string; isSelf:boolean }` (`email` y `fullName` **solo** en este tipo, devuelto solo por `GET /api/profiles`; cualquier otro tipo público de persona lleva `{ id; alias }`), `ProfileListQuery = { status?: MembershipStatus; q?: string }`, `AliasUpdate = { alias: string(2..30) }`, `ProfileAdminUpdate = { course?: 1..5; joinDate?: date; role?: "resident"\|"tutor"\|"admin" }` (cualquier otro valor de `role` → 422) |
| `apps/server/src/profiles/profiles.service.ts` | `listProfiles(scope, q): Promise<ProfileRow[]>`, `approve(scope,id)`, `reject(scope,id)`, `suspend(scope,id)`, `reactivate(scope,id)`, `updateAdminFields(scope,id,input)` (cambio de rol dentro de la transacción de `assertNotLastAdmin`), `updateOwnAlias(scope, alias)` |
| `packages/db/src/profiles.ts` | consultas sobre `membership` con `hospitalId` |
| `apps/web/src/routes/perfiles/index.tsx`, `mi-perfil.tsx` | UI (tabla shadcn, pestañas con contador, diálogos de confirmación) |

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/profiles?status=&q=` | admin | 200 `ProfileRow[]` |
| `POST /api/profiles/:id/approve`, `/reject`, `/suspend`, `/reactivate` | admin | 200 `ProfileRow`; 404; 409 transición inválida o `LastAdmin` |
| `PATCH /api/profiles/:id` | admin | 200; 422; 409 `LastAdmin` si el cambio de rol deja el hospital sin admin |
| `PATCH /api/me/alias` | cualquier perfil activo | 200; 409 alias repetido |

Transiciones válidas: `pending→active|rejected`; `active→suspended`; `suspended→active`; `rejected→pending` no (el usuario debe volver a solicitar tras una nueva invitación).

Mi perfil usa `GET /api/me` ([layout](../layout/design.md)); el curso se muestra con `currentCourse`.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `InvalidTransition` | 409 | Ese cambio de estado no es posible. |
| `LastAdmin` | 409 | El hospital no puede quedarse sin administrador activo. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |

## Seguridad y privacidad

`ProfileRow` no contiene datos de práctica. Auditoría en `audit_event`. El correo y el nombre real solo los ven admins del hospital, y solo en `GET /api/profiles`. Todas las operaciones de suspender, cambiar rol y baja llaman a `assertNotLastAdmin` de `@aeris/db` dentro de su transacción y antes del cambio (ver [rules-engine](../rules-engine/design.md), #9). `MembershipStatus` se importa de `permissions.ts`. Las rutas se declaran con `defineRoute` y añaden sus sondas al test de privacidad. La acción de invitar, si el responsable la aprueba (#1), la añade este módulo a `PERMISSIONS`.

## Fuera del piloto

Pantalla «Aviso de proceso de invitación» se limita a texto estático.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PER-01/02/03 | `profiles.int.test.ts` | Vitest + BD |
| CA-PER-04/06 | `profiles.authz.int.test.ts` | Vitest + BD |
| CA-PER-05 | `profiles.alias.int.test.ts` | Vitest + BD |
| CA-PER-07 | `profiles.edit.int.test.ts` | Vitest + BD |
| CA-PER-08 | `profiles.privacy.int.test.ts` (recorre las respuestas JSON de todos los endpoints buscando `email`/`fullName`) | Vitest + BD |
| CA-PER-09 | `profiles.multi.int.test.ts` | Vitest + BD |
| UI | `e2e/profiles.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-29 — `assertNotLastAdmin` en `packages/db` y declaración de rutas (#9)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Membresías, edición de rol, mínimo un admin, correo/nombre solo en Perfiles (Q11, Q16, Q17) (#2)

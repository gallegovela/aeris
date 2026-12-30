# Diseño técnico · Perfiles

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/profiles.schema.ts` | `MembershipStatus`, `ProfileRow = { id; alias; email; fullName:string\|null; isAdmin; status; enrollments; createdAt:string; isSelf:boolean }` (`enrollments` como en [courses](../courses/design.md), #13) (`email` y `fullName` **solo** en este tipo, devuelto solo por `GET /api/profiles`; cualquier otro tipo público de persona lleva `{ id; alias }`), `ProfileListQuery = { status?: MembershipStatus; q?: string }`, `AliasUpdate = { alias: string(2..30) }`, `ProfileAdminUpdate = { isAdmin?: boolean; enrollments?: { courseId; role: "resident"\|"tutor"; joinDate?: date }[] }` (objeto estricto; cualquier otro rol → 422) |
| `apps/server/src/profiles/profiles.service.ts` | `listProfiles(scope, q): Promise<ProfileRow[]>`, `suspend(scope,id)`, `reactivate(scope,id)`, `updateAdminFields(scope,id,input)` (cambio de la marca de administrador dentro de la transacción de `assertNotLastAdmin`), `updateOwnAlias(scope, alias)` |
| `packages/db/src/profiles.ts` | consultas sobre `membership` con `hospitalId` |
| `apps/web/src/routes/perfiles/index.tsx`, `mi-perfil.tsx` | UI (tabla shadcn, pestañas con contador, diálogos de confirmación) |

## Mi perfil (#20)

El diseño de la primera entrega (contratos, repositorio, rutas, pantallas y tests) está en [courses/design](../courses/design.md) §Mi perfil. `PATCH /api/me/profile` sustituye a `PATCH /api/me/alias`, y `account.first_name` + `account.last_name` sustituyen a `fullName` en `ProfileRow` (`firstName: string | null; lastName: string | null`).

## Endpoints

| Método y ruta | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/profiles?status=&q=` | admin | 200 `ProfileRow[]` |
| `POST /api/profiles/:id/suspend`, `/reactivate` | admin | 200 `ProfileRow`; 404; 409 transición inválida o `LastAdmin` |
| `PATCH /api/profiles/:id` | admin | 200; 422; 409 `EnrollmentConflict`; 409 `LastAdmin` si quita el último administrador |
| `PATCH /api/me/profile` (#20) | sesión; el alias exige perfil activo | 204; 409 alias repetido |

Transiciones válidas: `active→suspended`; `suspended→active` (#13).

Mi perfil usa `GET /api/me` ([auth](../auth/design.md)), que ya trae el curso actual.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `InvalidTransition` | 409 | Ese cambio de estado no es posible. |
| `LastAdmin` | 409 | El hospital no puede quedarse sin administrador activo. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |

## Seguridad y privacidad

`ProfileRow` no contiene datos de práctica. Auditoría en `audit_event`. El correo y el nombre real solo los ven admins del hospital, y solo en `GET /api/profiles`. Todas las operaciones de suspender, cambiar rol y baja llaman a `assertNotLastAdmin` de `@aeris/db` dentro de su transacción y antes del cambio (ver [rules-engine](../rules-engine/design.md), #9). `MembershipStatus` se importa de `permissions.ts`. Las rutas se declaran con `defineRoute` y añaden sus sondas al test de privacidad. La acción `invitation.create` y la regla `canInvite` ya existen (#13); las operaciones de invitar son de la pieza de invitaciones.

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

- 2026-12-30 — Mi perfil se diseña en `courses`; `PATCH /api/me/profile`; nombre y apellidos sustituyen a `fullName` (#20)
- 2026-12-29 — Inscripciones en lugar de rol y curso; sin aprobar ni rechazar (#13)
- 2026-12-29 — `assertNotLastAdmin` en `packages/db` y declaración de rutas (#9)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Membresías, edición de rol, mínimo un admin, correo/nombre solo en Perfiles (Q11, Q16, Q17) (#2)

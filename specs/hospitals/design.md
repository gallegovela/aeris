# Diseño técnico · Hospitales

Requisitos: [README](README.md) · Modelo: `hospital`, `membership`, `platform_role_assignment` en [data-model](../plataforma/data-model.md)

## Contratos

Esquemas en `packages/shared/src/hospitals.schema.ts`:

```ts
export const HospitalCreate = z.object({
  name: z.string().min(3).max(120),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  adminEmails: z.array(z.string().email()).min(1).max(10), // sin duplicados (minúsculas)
});
export const HospitalUpdate = z.object({ name: z.string().min(3).max(120) });
export const PlatformRoleGrant = z.object({ email: z.string().email() });
export type Hospital = { id: string; name: string; slug: string; status: "active"|"archived" };
```

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/hospitals` | `hospital.manage` (plataforma) | — | 200 `Hospital[]` |
| `POST /api/hospitals` | `hospital.manage` | `HospitalCreate` | 201 `Hospital`; 409 `SlugTaken`; 422 `AdminsRequired` |
| `PATCH /api/hospitals/:id` | `hospital.manage` | `HospitalUpdate` | 200 |
| `POST /api/hospitals/:id/archive` | `hospital.manage` | — | 204 (cierra sesiones del hospital) |
| `GET /api/platform/admins` | `platform.roles` | — | 200 `{ email }[]` |
| `POST /api/platform/admins` | `platform.roles` | `PlatformRoleGrant` | 201; crea la cuenta si no existe |
| `DELETE /api/platform/admins/:accountId` | `platform.roles` | — | 204; 409 `LastPlatformAdmin` |

Servicio `apps/server/src/hospitals/hospitals.service.ts`: `createHospital(input): Promise<Hospital>` (una transacción con `insertHospitalWithAdmins` de [plataforma](../plataforma/design.md): `hospital` + por correo, `account` sin verificar si no existe, `membership` con `is_admin` activa y el itinerario por defecto, #13; sin `invitation`), `updateHospital`, `archiveHospital`, `grantPlatformRole(email)`, `revokePlatformRole(accountId)`. Repositorio `packages/db/src/hospitals.ts` (excepción: no recibe `hospitalId` al listar).

**Último administrador** (CA-HOS-06..09). `assertNotLastAdmin(tx, hospitalId, membershipId, change)` en `packages/db/src/admins.ts` ([rules-engine](../rules-engine/design.md), #9); la usan `profiles` (suspender, cambiar rol, baja). Algoritmo: dentro de la transacción, `SELECT id FROM membership WHERE hospital_id=$1 AND is_admin AND status='active' ORDER BY id FOR UPDATE`; si la operación quita a `membershipId` de ese conjunto y el conjunto resultante queda vacío → lanza `LastAdmin` (409). El orden fijo de bloqueo evita interbloqueos; la segunda petición concurrente espera el bloqueo y ve el estado ya cambiado. Segunda barrera en BD (creada en 0a-2): disparadores diferidos `membership_min_admin` y `hospital_min_admin` ([plataforma](../plataforma/design.md) §Disparador); fallan con `23514` / `hospital_min_admin`, que el servicio traduce a `LastAdmin`. Como el hospital y su primer admin se crean en la misma transacción, no bloquean el alta.

**Arranque de plataforma**: `db:seed` lee `PLATFORM_BOOTSTRAP_EMAIL` solo si `platform_role_assignment` está vacía; en otro caso la ignora. `grantPlatformRole` y `revokePlatformRole` comprueban que no se retire el último.

Seeds (0a-2, [plataforma](../plataforma/design.md) §Seed de producción y §Seed de pruebas): `db:seed` crea Valme con los administradores de `SEED_HOSPITAL_ADMINS` (un solo uso) y la cuenta de plataforma; `db:seed:test` carga los datos ficticios (hospital `prueba`, `multi@aeris.example`, contenido del piloto).

El rol de plataforma **no accede a datos de negocio**: `PERMISSIONS` solo le concede `hospital.manage` y `platform.roles`; sin membresía no hay permisos de negocio.

## Pantallas

`/plataforma/hospitales` (solo `platform_admin`): tabla y diálogo «Nuevo hospital» (shadcn `Table`, `Dialog`, `Form`) y lista de administradores de plataforma. Fuera del piloto: las pantallas (en el piloto basta el seed y la API).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `SlugTaken` | 409 | Ya existe un hospital con ese identificador. |
| `AdminsRequired` | 422 | Hace falta al menos un correo de administrador. |
| `LastAdmin` | 409 | El hospital no puede quedarse sin administrador activo. |
| `LastPlatformAdmin` | 409 | No se puede retirar el último administrador de plataforma. |

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-HOS-01/02 | `hospitals.int.test.ts` | Vitest + BD |
| CA-HOS-03 | `isolation.int.test.ts` | Vitest + BD |
| CA-HOS-04 | `profiles.alias.int.test.ts` | Vitest + BD |
| CA-HOS-05 | `hospitals.int.test.ts` | Vitest + BD |
| CA-HOS-06/07 | `last-admin.int.test.ts` | Vitest + BD |
| CA-HOS-08 | `last-admin.concurrent.int.test.ts` (dos conexiones, `Promise.all`) | Vitest + BD |
| CA-HOS-09 | `last-admin.trigger.int.test.ts` (SQL directo) | Vitest + BD |
| CA-HOS-10 | `platform-no-business.int.test.ts` | Vitest + BD |
| CA-HOS-11 | `platform-roles.int.test.ts` | Vitest + BD |

## Historial de cambios

- 2026-12-29 — `is_admin` e itinerario en el alta (#13)
- 2026-12-29 — `assertNotLastAdmin` pasa a `packages/db` (#9)
- 2026-12-29 — Alta con cuenta y membresía directas; disparadores y seeds de 0a-2 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Mínimo un administrador (3 capas), roles de plataforma, arranque con `PLATFORM_BOOTSTRAP_EMAIL` (#2)

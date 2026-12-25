# Diseño técnico · Hospitales

Requisitos: [README](README.md) · Modelo: `hospital`, `reserved_admin`, `account.is_platform_admin` en [data-model](../plataforma/data-model.md)

## Contratos

Esquemas en `packages/shared/src/hospitals.schema.ts`:

```ts
export const HospitalCreate = z.object({
  name: z.string().min(3).max(120),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  adminEmails: z.tuple([z.string().email(), z.string().email()]), // distintos
}).refine(v => v.adminEmails[0].toLowerCase() !== v.adminEmails[1].toLowerCase());
export const HospitalUpdate = z.object({ name: z.string().min(3).max(120) });
export type Hospital = { id: string; name: string; slug: string; status: "active"|"archived" };
```

| Método y ruta | Rol | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/hospitals` | platformAdmin | — | 200 `Hospital[]` |
| `POST /api/hospitals` | platformAdmin | `HospitalCreate` | 201 `Hospital`; 409 `slug` repetido; 409 correo ya asignado a otro hospital |
| `PATCH /api/hospitals/:id` | platformAdmin | `HospitalUpdate` | 200 |
| `POST /api/hospitals/:id/archive` | platformAdmin | — | 204 (cierra sesiones del hospital) |

Servicio `apps/server/src/hospitals/hospitals.service.ts`: `createHospital(input): Promise<Hospital>` (transacción: `hospital` + 2 `reserved_admin` + 2 `invitation`), `updateHospital`, `archiveHospital`. Repositorio `packages/db/src/hospitals.ts` (excepción: no recibe `hospitalId` al listar). Seed en `packages/db/src/seed.ts`: Valme con `SEED_ADMIN_EMAILS` (dos correos).

El administrador de plataforma **no accede a datos de negocio**: su `profile` no existe; `authorize` solo le concede `hospital.manage`.

## Pantallas

`/plataforma/hospitales` (solo platformAdmin): tabla y diálogo «Nuevo hospital» (shadcn `Table`, `Dialog`, `Form`). Fuera del piloto: la pantalla (en el piloto basta el seed y la API).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `SlugTaken` | 409 | Ya existe un hospital con ese identificador. |
| `EmailAssigned` | 409 | Ese correo ya pertenece a otro hospital. |
| `AdminsRequired` | 422 | Hacen falta dos correos de administrador distintos. |

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-HOS-01/02 | `hospitals.int.test.ts` | Vitest + BD |
| CA-HOS-03 | `isolation.int.test.ts` (recorre rutas con ids del otro hospital) | Vitest + BD |
| CA-HOS-04 | `profiles.alias.int.test.ts` | Vitest + BD |
| CA-HOS-05 | `hospitals.int.test.ts` | Vitest + BD |

## Historial de cambios

- 2026-12-25 — Creado (#2)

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

## Consulta de plataforma (#27)

El rol de plataforma tiene `hospital.manage`, `platform.roles` y, **con un hospital elegido**, las lecturas de `PLATFORM_READS`. No hay membresías ficticias. Alternativas descartadas: «todo lo del administrador menos las escrituras» (una acción nueva quedaría abierta por olvido) y membresías de administrador (contarían como administradores, tendrían alias y podrían escribir).

```mermaid
sequenceDiagram
  participant P as Administrador de plataforma
  participant A as API
  participant B as BD
  P->>A: GET /api/me
  A->>P: platformHospitals
  P->>A: POST /api/session/switch {hospitalId}
  A->>B: sesión nueva (hospital sí, membresía nula si no es miembro)
  P->>A: GET /api/courses
  A->>B: rol y hospital, comprobados en cada petición
  A->>P: como un administrador del hospital
  P->>A: POST /api/courses/{id}/invitations
  A->>P: 403
```

| Pieza | Dónde |
| --- | --- |
| `PLATFORM_READS`, `Actor.platformView`, `readScope`, acción `course.read` | [rules-engine](../rules-engine/design.md) §Consulta de plataforma |
| Sesión, cambio de hospital, `GET /api/me`, migración | [auth](../auth/design.md) §Consulta de plataforma |
| Lecturas del panel del curso | [courses](../courses/design.md) §Consulta de plataforma |

Sin interfaz: el selector y las pantallas son de una pieza posterior de #25. Las consultas no se auditan (fuera de alcance).

### Documentación que cambia fuera de `specs/` (RF-HOS-10)

El desarrollador copia estos textos sin modificarlos.

**`requisites.md` §6**, cinco filas al final de la tabla:

```markdown
| 2026-12-30 | El administrador de plataforma consulta en solo lectura cualquier hospital activo y ve lo que ve su administrador, incluidos nombres y correos. La práctica privada sigue sin verla nadie. | `specs/hospitals`, `rules-engine`, `auth` (#25) | Responsable del proyecto |
| 2026-12-30 | Se retira la «Vista de residente»: cada persona ve lo que corresponde a sus roles. | M19, `specs/layout` (#25) | Responsable del proyecto |
| 2026-12-30 | `/` es la portada «Quiénes somos» y el campus empieza en Inicio, con un panel según el rol mayor (plataforma, administrador del hospital, tutor, residente). | M01, M03 (#25) | Responsable del proyecto |
| 2026-12-30 | Se guarda la fecha de último acceso. | Paneles de inicio, RGPD (#25) | Responsable del proyecto |
| 2026-12-30 | El menú lateral suma las opciones de todos los roles y el selector de hospital está arriba a la derecha. | M03, `specs/layout` (#25) | Responsable del proyecto |
```

**`CLAUDE.md`** §Reglas de negocio invariantes, sustituye tres viñetas enteras:

```markdown
- **Datos separados por hospital.** El correo define una cuenta única; rol, estado, curso y alias son de cada hospital. El rol de plataforma gestiona hospitales y puede consultar, en solo lectura, cualquier hospital activo como lo ve su administrador; por ese rol no modifica nada.
```

```markdown
- **Alias único por hospital**, sin distinguir mayúsculas. Es el identificador en las vistas compartidas. El nombre real de los alumnos solo lo ven los administradores del hospital y el rol de plataforma; su correo, ellos y, en las invitaciones que haya creado, el tutor.
```

```markdown
- **Los simulacros y los casos no afectan** al avance obligatorio ni al ranking.
```

Y en §Convenciones, «Textos de la interfaz», se quita el ejemplo retirado; la viñeta queda:

```markdown
- **Textos de la interfaz**: reutilizar los textos del cliente que aparecen en las guías y en las capturas (por ejemplo «Entrar al campus», «Fuera de plazo»).
```

No queda en `CLAUDE.md` ninguna mención de la vista de residente (#26 no toca ese fichero).

**`apps/web/public/condiciones.html`**, sección nueva antes de `<h2>Acceso con Google o LinkedIn</h2>`, con la indentación del fichero:

```html
<h2>Quién puede ver tus datos</h2>
<ul>
  <li>Los administradores de tu hospital ven tus datos de cuenta, perfil y formación.</li>
  <li>
    Los tutores ven tu alias y el estado de tu acceso en sus cursos, y tu correo en las
    invitaciones que hayan creado.
  </li>
  <li>
    El administrador de la plataforma puede consultar los datos de cualquier hospital, incluidos
    nombre, apellidos y correo, sin modificarlos.
  </li>
  <li>
    Nadie más que tú ve tus respuestas, aciertos y fallos, marcas, notas de simulacro ni
    decisiones en casos.
  </li>
</ul>
```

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
| CA-HOS-11 | `platform-roles.int.test.ts` | Vitest + BD |
| CA-HOS-10, 12, 14..17 (#27) | `apps/server/test/platform-view.int.test.ts` (§Tests de la consulta) | Vitest + BD + Mailpit |
| CA-HOS-12, 13 | `apps/server/test/privacy.int.test.ts`, `packages/shared/src/permissions.test.ts` | Vitest |
| Migración de `session` | `packages/db/src/session-migration.int.test.ts` | Vitest + BD |

### Tests de la consulta (`platform-view.int.test.ts`, #27)

Con `withAuth` y sesiones reales. Dos hospitales, cada uno con sus dos administradores; en A, además, un tutor, un residente y una invitación pendiente. La cuenta de plataforma se inserta en `platform_role_assignment`. Cada `it` contiene este texto:

| `it` | Comprueba |
| --- | --- |
| «lo mismo que un administrador» | `GET /api/courses`, `…/students` y `…/invitations` de la plataforma son iguales a los de un administrador de A, salvo `withdrawable` (siempre `false`), `inviteRoles` (`[]`) y `canEnroll` (`false`) (#33); hay nombre y correo; `/api/me` con `hospital` A, `membership: null` y `platformHospitals` |
| «hospitales consultables» | CA-AUT-39 ([auth](../auth/design.md) §Consulta de plataforma): con un tercer hospital archivado, la plataforma recibe los activos; tras elegir uno ajeno, `membership: null` y `memberships: []`; un tutor recibe `platformHospitals: []` |
| «no modifica nada» | `POST …/invitations`, `DELETE …/invitations/{id}`, `POST …/enrollments` y `PATCH /api/me/profile` con `alias` → 403; las filas de `membership`, `enrollment`, `invitation`, `invitation_course`, `account` y `audit_event` son las mismas antes y después |
| «otro hospital» | con A elegido, el curso de B → 404 en alumnos e invitaciones |
| «sin hospital» | recién entrada, `hospital: null` y `GET /api/courses` y alumnos de A → 403 |
| «sin rol de plataforma» | el tutor de A pide `switch` a B → 403 `NotAMember`, sin cookie nueva y sigue en A; la plataforma pide un hospital archivado o inexistente → 403 `NotAMember` |
| «retirar el rol» | se borra la asignación: la siguiente petición de la sesión en A → 401 |
| «retirar el rol siendo miembro» | tutor con rol de plataforma: se borra la asignación y ve solo sus cursos (200) |
| «archivar el hospital» | `status='archived'` en A: la siguiente petición → 401 |
| «miembro con rol menor» | tutor de R1 en A con rol de plataforma: `GET /api/courses` da los cinco; lee alumnos de R2 con nombres; invita en R1 (201) y en R2 recibe 404; en una invitación ajena de R1 `withdrawable: false` |
| «no cuenta como miembro» | tras consultar A: ninguna `membership` de la cuenta, no aparece en alumnos, `/api/me` con `memberships: []`; `assertNotLastAdmin` sobre el único administrador activo que quede lanza `LastAdmin` |

El ranking aún no existe: parte de `enrollment` y `membership`, que la consulta no crea.

## Historial de cambios

- 2026-12-31 — La lista de cursos de la plataforma difiere de la del administrador también en `inviteRoles` y `canEnroll`; la interfaz de la consulta es de [dashboard](../dashboard/design.md) (#33)
- 2026-12-30 — Consulta de plataforma de solo lectura, textos de `requisites.md`, `CLAUDE.md` y condiciones, y tests (#27)
- 2026-12-30 — Revisión del arquitecto: tutores en las condiciones y retirada de la vista de residente en `CLAUDE.md` (#27)
- 2026-12-29 — `is_admin` e itinerario en el alta (#13)
- 2026-12-29 — `assertNotLastAdmin` pasa a `packages/db` (#9)
- 2026-12-29 — Alta con cuenta y membresía directas; disparadores y seeds de 0a-2 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Mínimo un administrador (3 capas), roles de plataforma, arranque con `PLATFORM_BOOTSTRAP_EMAIL` (#2)

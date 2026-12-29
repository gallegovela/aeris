# Diseño técnico · Itinerarios, cursos e inscripciones

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Acceso: [auth](../auth/design.md)

Sin dependencias npm nuevas. Se entrega en **una sola PR**: al quitar `membership.role` todo deja de compilar a la vez, y dejar las dos representaciones está descartado (#13).

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/enrollment.ts` | tipos, `validateGrant`, `enrollmentConflict`, `DEFAULT_ITINERARY` |
| modificar | `packages/shared/src/course.ts` | curso actual sobre cursos como datos (§Curso actual) |
| modificar | `packages/shared/src/permissions.ts` | actor con inscripciones, alcance, `canInvite` ([rules-engine](../rules-engine/design.md) §`permissions.ts`) |
| modificar | `packages/shared/src/auth.schema.ts`, `errors.ts`, `index.ts` | contratos (§Contratos), errores |
| modificar | `packages/db/src/schema/{core,content,achievements}.ts` | §Modelo |
| crear | `packages/db/src/schema/courses.ts` (exportar en `schema/index.ts` y `drizzle.config.ts`) | `itinerary`, `course`, `enrollment`, `invitationCourse` |
| crear | `packages/db/migrations/0002_*.sql`, `0003_courses_data.sql`, `0004_*.sql` y `meta/` | §Migración |
| crear | `packages/db/src/courses.ts` (exportar en `index.ts`) | repositorio (§Repositorio) |
| modificar | `packages/db/src/auth.ts`, `hospitals.ts`, `admins.ts`, `index.ts` | §Repositorio |
| crear | `packages/db/src/testing/invite.ts` | invitación desde la línea de comandos (§Pruebas) |
| modificar | `packages/db/src/testing/{seed-test,fixtures}.ts` | §Seed |
| modificar | `apps/server/src/auth/{auth.routes,auth.service,session}.ts`, `me/{me.service,me.routes}.ts` | §Servidor |
| modificar | `apps/web/src/routes/home.tsx`, `routes/acceso/profile.tsx` | §Web |
| modificar | `apps/server/test/**`, `packages/db/src/**/*.test.ts`, `e2e/{login.spec.ts,support/db.ts}` | §Pruebas |

## Modelo de datos

Columnas y restricciones completas en [data-model](../plataforma/data-model.md). Resumen:

| Cambio | Detalle |
| --- | --- |
| nueva `itinerary` | `id, hospital_id, name, created_at`; `unique(hospital_id, id)`; único `(hospital_id, lower(name))` |
| nueva `course` | `id, hospital_id, itinerary_id, position smallint, name, created_at`; `unique(hospital_id, id)`, `unique(hospital_id, itinerary_id, id)`, `unique(itinerary_id, position)`, `position > 0`; FK `(hid, itinerary_id)` |
| nueva `enrollment` | `id, hospital_id, membership_id, itinerary_id, course_id, role, join_date?, created_at`; FK `(hid, membership_id) → membership`, `(hid, itinerary_id, course_id) → course`; `role in ('resident','tutor')`; `join_date is null or role = 'resident'`; único `(membership_id, itinerary_id) where role='resident'`; único `(membership_id, course_id) where role='tutor'` |
| nueva `invitation_course` | `hospital_id, invitation_id, itinerary_id, course_id, role`; PK `(invitation_id, course_id)`; FK `(hid, invitation_id) → invitation`, `(hid, itinerary_id, course_id) → course`; único `(invitation_id, itinerary_id) where role='resident'` |
| `membership` | se quitan `role`, `course`, `join_date`; `is_admin bool not null default false`; `status in ('active','suspended')`; índice `(hospital_id, is_admin, status)` |
| `invitation` | se quita `role`; `is_admin bool not null default false`, `used_at?`; `unique(hospital_id, id)`; el índice único de activa pasa a `where revoked_at is null and used_at is null` |
| `module` | `itinerary_id` no nulo, FK `(hid, itinerary_id)`; `unique(hospital_id, itinerary_id, id)` |
| `module_course` | `course smallint` → `course_id`; añade `itinerary_id`; PK `(module_id, course_id)`; FK `(hid, itinerary_id, module_id) → module` y `(hid, itinerary_id, course_id) → course` (el destinatario es del itinerario del módulo) |
| `rubric` | añade `itinerary_id`; PK `(hospital_id, itinerary_id, year)` |
| `module_resident`, `achievement` | sin cambios. Que el residente concreto sea del itinerario del módulo lo valida `modules` |

La combinación «mismo curso como residente y tutor» **no** puede ser una restricción de BD: el curso del residente es calculado. La comprueba `enrollmentConflict`. Si, ya inscrito, un residente avanza hasta un curso del que es tutor, los datos no se tocan, pero `tutorScope`, `decide` (reglas `within: "course"`) y `canInvite` **excluyen** ese curso mientras sea hoy residente en él; así no ve el seguimiento ni los logros de sus compañeros. El acceso al contenido del itinerario no cambia ([rules-engine](../rules-engine/design.md) §`permissions.ts`).

## Curso actual (`shared/course.ts`)

```ts
export type CourseRef = { id: string; itineraryId: string; position: number };
export type StoredEnrollment = { courseId: string; role: EnrollmentRole; joinDate: string | null };
export function anniversariesSince(joinDate: string, today: string): number; // sin cambios
/** `courses`: cursos del hospital; avanza por `position` dentro del itinerario de `courseId`, con tope en el último. */
export function currentCourseId(courseId: string, joinDate: string | null, courses: readonly CourseRef[], today: string): string;
/** Curso a guardar para estar hoy en `courseId`; `null` si la fecha no encaja (antes del primero). */
export function courseIdAtJoin(courseId: string, joinDate: string | null, courses: readonly CourseRef[], today: string): string | null;
/** ÚNICA función de curso actual: la usan la sesión, `/api/me` y el alcance del tutor. Las de tutor no avanzan. */
export function resolveEnrollments(stored: readonly StoredEnrollment[], courses: readonly CourseRef[], today: string): Enrollment[];
```

`currentCourse` y `courseAtJoin` (numéricos, tope 5) se eliminan. Un `courseId` que no esté en `courses` lanza `RangeError`.

## `shared/enrollment.ts`

```ts
export type EnrollmentRole = "resident" | "tutor";
export type Enrollment = { itineraryId: string; courseId: string; role: EnrollmentRole }; // curso ACTUAL
export type Grant = { admin: boolean; courses: readonly Enrollment[] };
export type EnrollmentConflict = "resident_twice" | "same_course" | "admin_resident";
/** `existing` y `candidate` con curso actual. */
export function enrollmentConflict(isAdmin: boolean, existing: readonly Enrollment[], candidate: Enrollment): EnrollmentConflict | null;
/** Válida: concede algo y, aplicando `enrollmentConflict` par a par, no hay conflicto ni curso repetido. */
export function validateGrant(grant: Grant): boolean;
export const DEFAULT_ITINERARY = { name: "Cirugía General y Digestiva", courses: ["R1", "R2", "R3", "R4", "R5"] } as const;
```

`same_course` cubre residente+tutor y tutor+tutor del mismo curso.

## Repositorio (`packages/db`)

```ts
// courses.ts
export type CourseRecord = { id: string; itineraryId: string; itineraryName: string; position: number; name: string };
export type EnrollmentRecord = { id: string; itineraryId: string; courseId: string; role: EnrollmentRole; joinDate: string | null }; // curso GUARDADO
export function insertDefaultItinerary(tx: Tx, hospitalId: string): Promise<{ itineraryId: string; courseIds: string[] /* R1..R5 */ }>;
export function findCourses(db: Db, hospitalId: string): Promise<CourseRecord[]>;           // orden: itinerario, position
export function findEnrollments(db: Db, hospitalId: string, membershipId: string): Promise<EnrollmentRecord[]>;
export function addEnrollment(tx: Tx, input: { hospitalId: string; membershipId: string; courseId: string;
  role: EnrollmentRole; joinDate: string | null }, today: string): Promise<string>;
```

`addEnrollment`: `SELECT … FOR UPDATE` de la membresía (serializa altas de la misma persona), resuelve las inscripciones con `resolveEnrollments`, aplica `enrollmentConflict` → `DomainError("EnrollmentConflict")`; curso o membresía de otro hospital → `DomainError("NotFound")`; inserta. No la usa ninguna ruta todavía (la usarán invitaciones y perfiles).

```ts
// auth.ts
export type InvitationRecord = { id: string; hospitalId: string; hospitalName: string; isAdmin: boolean;
  courses: { itineraryId: string; courseId: string; role: EnrollmentRole }[] };
export function findInvitations(db: Db, email: string): Promise<InvitationRecord[]>; // sustituye findInvitedHospitals: hospital activo, revoked_at y used_at nulos
export function lockInvitation(tx: Tx, hospitalId: string, email: string): Promise<InvitationRecord | null>; // FOR UPDATE, mismos filtros
export function createMember(tx: Tx, input: { hospitalId: string; accountId: string; alias: string; isAdmin: boolean;
  enrollments: { itineraryId: string; courseId: string /* guardado */; role: EnrollmentRole; joinDate: string | null }[] }): Promise<{ id: string }>;
export function markInvitationUsed(tx: Tx, hospitalId: string, invitationId: string, now: Date): Promise<void>;
export function findMembership(db: Db, hospitalId: string, accountId: string): Promise<{ id: string } | null>; // cualquier estado
```

- `requestMembership` se elimina. `MembershipRecord` pierde `role`, `course`, `joinDate` y gana `isAdmin: boolean`; `status: "active" | "suspended"`.
- `canReceiveLink`: invitación activa (`findInvitations`), membresía `active` o rol de plataforma.
- `revokeHospitalAccess`: solo revoca invitaciones sin usar; el resto igual.
- `hospitals.ts` `insertHospitalWithAdmins`: llama a `insertDefaultItinerary` y crea los admins con `is_admin = true`. Misma firma y resultado.
- `admins.ts`: el filtro pasa a `is_admin = true and status = 'active'`. Firma sin cambios (`"role"` sigue significando quitar la marca de administrador).

## Migración

`0000` y `0001` no se editan. Tres ficheros, en este orden (se aplican en una sola transacción). Se separan para que `drizzle-kit` no pregunte por renombrados (es interactivo) y para mover datos antes de borrar columnas.

`drizzle-kit` compara el esquema (`src/schema/*.ts`) con la última instantánea de `meta/`, así que las tres se generan **en este orden y con estos estados del esquema**:

1. Dejar el esquema en su **estado intermedio** (solo añadidos sobre el actual) y generar `0002`.
2. Sin tocar el esquema, generar la custom `0003` y escribir su SQL.
3. Dejar el esquema en su **estado final** (§Modelo) y generar `0004`.

`scripts/db-generate.ts` ya quita `"public".` de los `.sql` nuevos. Añadir `./src/schema/courses.ts` a `drizzle.config.ts` antes del paso 1.

1. **`0002` generada** (`npm run db:generate`) con **solo añadidos**: las cuatro tablas (con sus FK), `membership.is_admin`, `invitation.is_admin`/`used_at`, `module.itinerary_id`, `module_course.itinerary_id`/`course_id`, `rubric.itinerary_id` (estos **nulos** y **sin FK** por ahora) y los `unique` nuevos de `module` e `invitation`. No cambia `CHECK`, índices ni claves primarias existentes. **Revisar el orden del SQL**: el `ALTER TABLE invitation ADD CONSTRAINT … UNIQUE(hospital_id, id)` tiene que ir **antes** de la FK de `invitation_course` que lo usa (`drizzle-kit` suele emitir las FK antes; mover la sentencia a mano).
2. **`0003_courses_data.sql`** (`npm run db:generate -- --custom --name courses_data`), sentencias separadas por `--> statement-breakpoint`, en este orden:

```sql
-- Primero: sin él no se puede borrar `role` y los UPDATE dejarían eventos diferidos pendientes.
DROP TRIGGER membership_min_admin ON membership;
INSERT INTO itinerary (id, hospital_id, name)
  SELECT gen_random_uuid(), id, 'Cirugía General y Digestiva' FROM hospital;
INSERT INTO course (id, hospital_id, itinerary_id, position, name)
  SELECT gen_random_uuid(), i.hospital_id, i.id, n, 'R' || n FROM itinerary i CROSS JOIN generate_series(1, 5) AS n;
UPDATE membership SET is_admin = true WHERE role = 'admin';
DELETE FROM session WHERE active_membership_id IN (SELECT id FROM membership WHERE status IN ('pending','rejected'));
DELETE FROM membership WHERE status IN ('pending','rejected');
INSERT INTO enrollment (id, hospital_id, membership_id, itinerary_id, course_id, role, join_date)
  SELECT gen_random_uuid(), m.hospital_id, m.id, c.itinerary_id, c.id, 'resident', m.join_date
  FROM membership m JOIN course c ON c.hospital_id = m.hospital_id AND c.position = m.course
  WHERE m.role = 'resident';
-- Las invitaciones antiguas no fijan curso: ninguna sigue valiendo.
UPDATE invitation SET revoked_at = now() WHERE revoked_at IS NULL;
UPDATE module SET itinerary_id = i.id FROM itinerary i WHERE i.hospital_id = module.hospital_id;
UPDATE module_course mc SET itinerary_id = c.itinerary_id, course_id = c.id
  FROM course c WHERE c.hospital_id = mc.hospital_id AND c.position = mc.course;
UPDATE rubric r SET itinerary_id = i.id FROM itinerary i WHERE i.hospital_id = r.hospital_id;
CREATE OR REPLACE FUNCTION assert_hospital_has_admin() …  -- igual que en 0001, con `is_admin` en vez de `role = 'admin'`
CREATE CONSTRAINT TRIGGER membership_min_admin AFTER UPDATE OR DELETE ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (OLD.is_admin AND OLD.status = 'active')
  EXECUTE FUNCTION assert_hospital_has_admin();
CREATE FUNCTION assert_admin_not_resident() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE m uuid;
BEGIN
  IF TG_TABLE_NAME = 'membership' THEN m := NEW.id; ELSE m := NEW.membership_id; END IF;
  PERFORM 1 FROM membership WHERE id = m FOR NO KEY UPDATE;
  IF EXISTS (SELECT 1 FROM membership WHERE id = m AND is_admin)
     AND EXISTS (SELECT 1 FROM enrollment WHERE membership_id = m AND role = 'resident') THEN
    RAISE EXCEPTION 'admin_cannot_be_resident' USING ERRCODE = '23514', CONSTRAINT = 'membership_admin_not_resident';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER enrollment_admin_not_resident AFTER INSERT OR UPDATE ON enrollment
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_admin_not_resident();
CREATE CONSTRAINT TRIGGER membership_admin_not_resident AFTER INSERT OR UPDATE OF is_admin ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_admin_not_resident();
```

`gen_random_uuid()` (PostgreSQL, sin extensiones) es la única excepción a «los uuid v7 los genera la app».

3. **`0004` generada** con **solo retiradas y cambios**: borra `membership.role/course/join_date`, `invitation.role`, `module_course.course`; pone `not null` los `itinerary_id`/`course_id`; cambia `CHECK` de `status`, índices, PK de `module_course` y `rubric`, y añade las FK que usan esas columnas. Revisar el SQL: si `drizzle-kit` intenta borrar una PK que ya cayó con la columna, ordenar la retirada de la PK antes. `npm run db:check` debe decir «Sin cambios».

Si queda cualquier referencia inesperada a una membresía borrada, la FK hace fallar la migración y no se aplica nada.

## Servidor

### Sesión y actor

`sessionResolver`, tras elegir la membresía (mismo algoritmo, con `status` `active`/`suspended`): carga `findEnrollments` y `findCourses` de ese hospital y devuelve

```ts
membership: { id, hospitalId, isAdmin, status, enrollments: resolveEnrollments(stored, courses, madridToday(now)) }
```

### Aceptar invitación

`POST /api/memberships/accept` (`auth: "session"`, `x-audience: "self"`) **sustituye** a `POST /api/memberships/request`. Cuerpo `acceptInvitationSchema`; 201 `membershipSchema`. Errores: 401; 403 `NotInvited`; 409 `AlreadyMember` / `AliasTaken`; 422 `ValidationError` / `CourseMismatch`.

`acceptInvitation(deps, actor, input): Promise<MembershipView>`, en **una** transacción:

1. `findAccount`; sin cuenta → `Unauthenticated`.
2. `lockInvitation(hospitalId, email)`. Si no hay: si `findMembership` existe → `AlreadyMember`; si no → `NotInvited`.
3. `findMembership` existe (cualquier estado) → `AlreadyMember`. La invitación **no** se toca.
4. `findCourses`; `validateGrant({ admin: isAdmin, courses })` falso → `NotInvited`.
5. Por cada curso concedido: residente → `courseIdAtJoin(courseId, joinDate, …)`, `null` → `CourseMismatch`; guarda ese curso y `joinDate ?? null`. Tutor → curso concedido, sin fecha. Los curso y rol salen **solo** de la invitación.
6. `createMember`, `markInvitationUsed`.
7. Violación de `membership_hospital_id_alias_uq` → `AliasTaken`; de `membership_hospital_id_account_id_uq` → `AlreadyMember`.

La sesión no se reemite: con una sola membresía activa, la siguiente petición la elige.

## Contratos (`shared/auth.schema.ts`)

```ts
export const acceptInvitationSchema = z.strictObject({   // `role`, `course`, `isAdmin`… → 422
  hospitalId: z.uuid(),
  alias: z.string().trim().refine((s) => [...s].length >= 2 && [...s].length <= 30),
  joinDate: z.iso.date().optional(),                     // se ignora si no concede «residente»
});
export const enrollmentSchema = z.object({
  itineraryId: z.uuid(), itineraryName: z.string(), courseId: z.uuid(), courseName: z.string(), // curso ACTUAL
  role: z.enum(["resident", "tutor"]), joinDate: z.string().nullable(),
});
export const membershipSchema = z.object({
  id: z.uuid(), hospitalId: z.uuid(), alias: z.string(), isAdmin: z.boolean(),
  status: z.enum(["active", "suspended"]), enrollments: z.array(enrollmentSchema), // orden: itinerario, position, rol
});
export const meResponseSchema = z.object({
  account: z.object({ email: z.string() }),
  membership: membershipSchema.nullable(),
  hospital: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
  memberships: z.array(z.object({ hospitalId: z.uuid(), hospitalName: z.string(), isAdmin: z.boolean(),
    status: membershipSchema.shape.status })),
  invitations: z.array(z.object({ hospitalId: z.uuid(), hospitalName: z.string(), isAdmin: z.boolean(),
    courses: z.array(enrollmentSchema.omit({ joinDate: true })) })), // activas y sin membresía en ese hospital
  platformRoles: z.array(z.literal("platform_admin")),
});
```

`membershipRequestSchema` y `requestable` se eliminan.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `EnrollmentConflict` (nuevo) | 409 | Esa inscripción no es compatible con las que ya tiene. |
| `CourseMismatch` | 422 | La fecha de incorporación no encaja con el curso de la invitación. |
| `ProfileNotActive` | 403 | Tu perfil no está activo. |

`NotInvited`, `AlreadyMember`, `AliasTaken` sin cambios.

## Web

- `/`: con membresía activa, una línea (`<p>`) por concesión: «Administrador», «Residente · R2 · Cirugía General y Digestiva», «Tutor · R1 · Cirugía General y Digestiva»; sin ninguna, «Sin cursos asignados». Suspendida: «Acceso no disponible». Desaparece «Solicitud pendiente». Si `invitations` no está vacío: botón «Crear mi perfil».
- `/acceso/perfil`: selector de hospital si hay varias invitaciones; bloque de solo lectura «Te han invitado como» con las mismas líneas; «Alias»; «Fecha de incorporación (opcional)» solo si concede «residente»; botón «Crear mi perfil» (`<button type="submit">`) → `/`. Sin campos de rol ni de curso. `react-hook-form` + `zodResolver(acceptInvitationSchema)`; no registrar campos que no estén en el esquema.

## Seed de pruebas

- `ensureHospital` usa los cursos del itinerario (creados por el alta; para un hospital ya existente sin itinerario, `insertDefaultItinerary`).
- Membresías: administradores con `is_admin`; `tutor@valme.example` tutor de **R1 y R2**; `residente1..5@valme.example` residentes de R1..R5; `multi@aeris.example` residente de R1 en los dos hospitales. Inscripciones con `onConflictDoNothing`.
- Módulos con `itinerary_id`; `module_course` por `course_id` (posición = antiguo número).

## Seguridad y privacidad

El hospital, rol y curso nunca salen del cliente: `hospitalId` solo selecciona una invitación del correo de la sesión. El cuerpo es estricto. Todas las consultas nuevas filtran `hospital_id`. No se tocan tablas privadas ni se registran correos o alias.

## Pruebas

- `testing/invite.ts` (excluido del build, se niega con `NODE_ENV=production`): `npx tsx packages/db/src/testing/invite.ts <slug> <correo> <concesión>…`, concesión = `admin`, `resident:R2` o `tutor:R1` (itinerario por defecto). Sale 0 e imprime `OK: invitación creada`; concesión no válida (`validateGrant`) o hospital inexistente → sale 1.
- `apps/server/test/support`: `auth.ts` `invite(hospitalId, email, grant?: { admin?: boolean; resident?: "R1".."R5"; tutor?: string[] })` (por defecto `{ resident: "R1" }`) y `addMember(hospitalId, email, { admin?, status?, resident?, tutor? })`; `actors.ts` `memberActor({ role })` conserva la firma y construye `isAdmin`/`enrollments` con ids ficticios (`itinerary-1`, `course-1`, opción `enrollments`); `fixtures.ts` inscribe tutor y residentes en el itinerario y el módulo lo lleva. `privacy.ts`: sonda `"POST /api/memberships/accept": (f) => ({ body: { hospitalId: f.hospitalId, alias: "sonda" } })`.
- `e2e/support/db.ts`: `inviteToValme(email, course = "R2")` inserta `invitation` e `invitation_course`.
- `packages/db/src/schema.int.test.ts`: 32 tablas documentadas. `seed.int.test.ts`, `isolation-hospital.int.test.ts`, `last-admin.*`: adaptados a `is_admin` e inscripciones, conservando cada caso. `seedHospital` de `isolation-hospital.int.test.ts` crea el módulo con el itinerario del hospital (lo crea el alta).
- `isolation-hospital.int.test.ts`, casos nuevos en un `it` cuyo nombre contiene «cursos»; los tres fallan con `23503`: (1) `enrollment` del hospital A con un curso (y su itinerario) del hospital B; (2) `invitation_course` del hospital A con un curso del hospital B; (3) `module_course` de un módulo del itinerario 1 con un curso de un segundo itinerario del **mismo** hospital (insertado por SQL), tanto declarando `itinerary_id` 1 como 2.

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-CUR-01 | `packages/db/src/courses.int.test.ts` («itinerario»: alta, y `seedProduction` dos veces) y `courses-migration.int.test.ts` | Vitest + BD |
| CA-CUR-02 | `apps/server/test/invitation-accept.int.test.ts` («residente de R2»: también con incorporación un año antes, curso actual R2, y fecha incompatible 422) y `e2e/login.spec.ts` («invitado residente») | Vitest + Playwright |
| CA-CUR-03 | `invitation-accept.int.test.ts` («no admite rol») | Vitest + BD |
| CA-CUR-04 | `invitation-accept.int.test.ts` («sin invitación», «usada o retirada», dos envíos a la vez: una sola membresía) | Vitest + BD |
| CA-CUR-05 | `invitation-accept.int.test.ts` («suspendido»: sigue suspendido y la invitación sin usar) | Vitest + BD |
| CA-CUR-06 | `packages/shared/src/permissions.test.ts` («alcance del tutor»), `course.test.ts` («aniversario»), `apps/server/test/session-scope.int.test.ts` («curso actual del actor») | unit + BD |
| CA-CUR-07 | `permissions.test.ts` («contenido por itinerario») | unit |
| CA-CUR-08 | `permissions.test.ts` («quién invita»), `enrollment.test.ts` («concesión») | unit |
| CA-CUR-09 | `enrollment.test.ts` («conflictos») y `courses.int.test.ts` («inscripciones»: `addEnrollment`, `UPDATE` directo de `is_admin` rechazado, concurrencia) | unit + BD |
| CA-CUR-10 | `course.test.ts` («último curso») | unit |
| CA-CUR-11 | `packages/db/src/courses-migration.int.test.ts` («base anterior»: migra con copia de la carpeta solo hasta `0001`, inserta por SQL 2 admins, residente activo y suspendido, tutor activo, pendiente y rechazada con sesión, invitación, módulo con `module_course` y baremo; migra entera y comprueba: R1–R5 del itinerario en posiciones 1–5 en el hospital migrado; administradores `is_admin` y `active`; el residente activo inscrito como `resident` en el curso de su antiguo número, con su `join_date`; suspendido igual; tutor sin inscripciones; sin `pending`/`rejected` ni sus sesiones; invitación retirada; módulo, `module_course` (curso de la misma posición) y baremo asignados al itinerario del hospital) | Vitest + BD |
| RF-CUR-01, 08 (integridad) | `packages/db/src/isolation-hospital.int.test.ts` («cursos») | Vitest + BD |
| CA-CUR-12 | `apps/server/test/{admins,last-admin.concurrent,last-admin.trigger}.int.test.ts` | Vitest + BD |
| CA-CUR-13 | `routes.test.ts`, `authorize.test.ts`, `architecture.test.ts`, `privacy.int.test.ts` | unit + BD |

## Producción

La fusión despliega y migra al arrancar; no hay que repetir `db:seed`. La migración **no es reversible**: borra columnas y las solicitudes pendientes o rechazadas, y retira las invitaciones antiguas. Volver al commit anterior exige restaurar un `pg_dump` previo. La PR lo avisa.

## Historial de cambios

- 2026-12-29 — Creado (#13)
- 2026-12-29 — Revisión del arquitecto: exclusión del curso propio del alcance del tutor, orden de generación de migraciones y casos de aislamiento (#13)

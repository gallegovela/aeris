# Diseño técnico · Itinerarios, cursos e inscripciones

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Acceso: [auth](../auth/design.md)

Sin dependencias npm nuevas. Se entrega en **una sola PR**: al quitar `membership.role` todo deja de compilar a la vez, y dejar las dos representaciones está descartado (#13).

> Las secciones siguientes describen la pieza #13, ya fusionada. **[§Panel, invitaciones y perfil (#20)](#panel-invitaciones-y-perfil-20)** la amplía y prevalece donde difieran (aceptación, contratos, errores y web).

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

- `/inicio` ([layout](../layout/design.md) §Inicio, #26): con membresía activa, una línea (`<p>`) por concesión: «Administrador», «Residente · R2 · Cirugía General y Digestiva», «Tutor · R1 · Cirugía General y Digestiva»; sin ninguna, «Sin cursos asignados». Suspendida: «Acceso no disponible». Desaparece «Solicitud pendiente». Si `invitations` no está vacío: botón «Crear mi perfil».
- `/acceso/perfil`: selector de hospital si hay varias invitaciones; bloque de solo lectura «Te han invitado como» con las mismas líneas; «Alias»; «Fecha de incorporación (opcional)» solo si concede «residente»; botón «Crear mi perfil» (`<button type="submit">`) → `/inicio`. Sin campos de rol ni de curso. `react-hook-form` + `zodResolver(acceptInvitationSchema)`; no registrar campos que no estén en el esquema.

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

## Panel, invitaciones y perfil (#20)

Sin dependencias npm nuevas. **Una sola PR**, por capas en el orden del plan.

### Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/person.schema.ts` | alias, nombres, `profileUpdateSchema`, `pendingProfileStep` |
| crear | `packages/shared/src/courses.schema.ts` | contratos del panel |
| modificar | `packages/shared/src/{auth.schema,course,permissions,errors,index}.ts` | §Contratos, §Curso de una invitación, §Permisos, §Errores |
| modificar | `packages/db/src/schema/{core,courses}.ts` | §Datos |
| crear | `packages/db/migrations/0005_*.sql`, `0006_invitation_accounts.sql`, `meta/` | §Datos |
| crear | `packages/db/src/{invitations,profiles,audit}.ts` (exportar en `index.ts`) | §Repositorio |
| modificar | `packages/db/src/auth.ts` | `InvitationRecord` ampliado |
| modificar | `packages/db/src/testing/{invite,seed-test}.ts` | §Datos de prueba |
| crear | `apps/server/src/courses/{courses.routes,courses.service,invitations.service,invitation-mail}.ts` | §Servidor |
| modificar | `apps/server/src/auth/{auth.service,mailer}.ts`, `me/{me.routes,me.service}.ts`, `routes.ts` | §Servidor |
| crear | `apps/web/src/routes/{completar-datos,mi-perfil}.tsx`, `routes/cursos/{index,course,invite-form}.tsx`, `components/app-nav.tsx` | §Web |
| modificar | `apps/web/src/{main.tsx,routes/root.tsx,routes/acceso/profile.tsx,lib/api.ts}` | §Web |

### Datos

| Cambio | Detalle |
| --- | --- |
| `account.first_name? text`, `account.last_name? text` | `full_name` no se toca (sin uso) |
| `invitation.alias? text` | `check invitation_alias_ck` (`alias is null or char_length(alias) between 2 and 30`); índice único `invitation_hospital_id_alias_uq (hospital_id, lower(alias)) where revoked_at is null and used_at is null` |
| `invitation.join_date? date` | fecha de incorporación del residente; nula si no concede «residente» (lo garantiza el servicio) |
| `invitation_course.granted_on date not null default (now() at time zone 'Europe/Madrid')::date` | día (en Madrid) en que `course_id` era el curso concedido. El servicio envía siempre `madridToday`; el valor por defecto **no** usa `current_date` (zona de la BD) |
| PK de `invitation_course` | pasa a `(invitation_id, course_id, role)` (`invitation_course_pk`): tras un aniversario, las filas de residente y de tutor pueden coincidir en el mismo curso |

- `0005`: generada con `npm run db:generate` (columnas, `check`, índice y cambio de la PK). Revisar que el SQL borra `invitation_course_pk` antes de crearla de nuevo con las tres columnas.
- `0006`: `npm run db:generate -- --custom --name invitation_accounts`:

```sql
INSERT INTO account (id, email)
  SELECT gen_random_uuid(), lower(i.email) FROM invitation i
  WHERE i.revoked_at IS NULL AND i.used_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM account a WHERE lower(a.email) = lower(i.email))
  GROUP BY lower(i.email);
```

Las invitaciones anteriores quedan con `alias` nulo: el invitado lo escribe. La migración es compatible con el código anterior.

### Curso de una invitación (`shared/course.ts`)

`invitation_course` guarda el curso concedido **en `granted_on`**. Así un aniversario entre invitar y aceptar avanza al residente en vez de hacerlo retroceder (CA-CUR-24).

```ts
export type InvitedCourse = { itineraryId: string; courseId: string; role: EnrollmentRole; grantedOn: string };
/** Curso a guardar en la inscripción. Tutor o sin fecha: `courseId`. */
export function invitedStoredCourseId(item: InvitedCourse, joinDate: string | null, courses: readonly CourseRef[]): string;
/** Curso que tendría hoy al aceptar. */
export function invitedCourseId(item: InvitedCourse, joinDate: string | null, courses: readonly CourseRef[], today: string): string;
```

- `invitedStoredCourseId`: `role != "resident"` → `courseId`; si no, `courseIdAtJoin(courseId, joinDate, courses, grantedOn) ?? courseId`.
- `invitedCourseId`: `role != "resident"` → `courseId`; si no, `currentCourseId(invitedStoredCourseId(…), joinDate, courses, today)`.
- **Rebase** (antes de modificar una invitación pendiente): cada fila pasa a `{ courseId: invitedCourseId(…, today), grantedOn: today }`. Representa lo mismo. El rebase puede dejar una fila de residente y otra de tutor en el mismo curso: la PK incluye `role` para admitirlo (al aceptar, ampliar o retirar).

### Permisos (`shared/permissions.ts`)

```ts
"course.list": hospital(staff),
"course.manage": hospital(staff, { within: "course" }),
"enrollment.create": hospital(admin),
/** Administrador activo: todos; tutor activo: `tutorScope(actor).courseIds`; resto: ninguno. */
export function managedCourseIds(actor: Actor, courses: readonly CourseRef[]): string[];
```

Las rutas con `{courseId}` declaran `resource: async (c) => ({ courseIds: [c.req.param("courseId") ?? ""] })`. Resultado: residente → 403; tutor con un curso ajeno → 404; el administrador pasa y el **servicio** responde 404 si el curso no es de su hospital (`findCourses(db, hospitalId)`). `canInvite` decide además qué rol se concede o retira.

### Contratos

```ts
// person.schema.ts
export const aliasSchema;       // string, trim, 2..30 puntos de código
export const personNameSchema;  // string, trim, 1..80 puntos de código
export const profileUpdateSchema = z.strictObject({
  firstName: personNameSchema, lastName: personNameSchema, alias: aliasSchema.optional() });
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
/**
 * `null` si la cuenta tiene nombre y apellidos. Si falta alguno:
 * "accept" si `invitations` no está vacío y ninguna de `memberships` está `active`
 * (incluye no tener membresías o tenerlas solo suspendidas); "complete" en otro caso.
 */
export function pendingProfileStep(me: MeResponse): "accept" | "complete" | null;

// auth.schema.ts
export const acceptInvitationSchema = z.strictObject({   // `joinDate`, `role`, `course`… → 422
  hospitalId: z.uuid(), alias: aliasSchema, firstName: personNameSchema, lastName: personNameSchema });
// meResponseSchema cambia:
//   account: { email: string; firstName: string | null; lastName: string | null }
//   invitations[]: añade alias: string | null; courses con `invitedCourseId` de hoy

// courses.schema.ts (los dos cuerpos: `joinDate` con `role: "tutor"` → 422)
export const inviteSchema = z.strictObject({ email: z.email().max(254), alias: aliasSchema,
  role: z.enum(["resident", "tutor"]), joinDate: z.iso.date().optional() });
export const enrollMemberSchema = z.strictObject({ email: z.email().max(254),
  role: z.enum(["resident", "tutor"]), joinDate: z.iso.date().optional() });
export const coursesResponseSchema = z.object({ courses: z.array(z.object({ id: z.uuid(),
  itineraryId: z.uuid(), itineraryName: z.string(), name: z.string(), position: z.number().int() })) });
export const studentsResponseSchema = z.object({ students: z.array(z.object({
  membershipId: z.uuid(), alias: z.string(), status: z.enum(["active", "suspended"]),
  // Solo para administradores: al tutor NO se le envían las claves.
  firstName: z.string().nullable().optional(), lastName: z.string().nullable().optional(),
  email: z.string().optional() })) });
export const invitationsResponseSchema = z.object({ invitations: z.array(z.object({
  id: z.uuid(), email: z.string(), alias: z.string().nullable(), role: z.enum(["resident", "tutor"]),
  status: z.enum(["pending", "accepted"]), withdrawable: z.boolean() })) });
export const inviteResultSchema = z.object({ invitationId: z.uuid(), extended: z.boolean(), emailSent: z.boolean() });
export const enrollResultSchema = z.object({ enrollmentId: z.uuid() });
```

### Endpoints

| Método y ruta | `auth` · audiencia | Respuestas |
| --- | --- | --- |
| `GET /api/courses` | `course.list` · `staff` | 200 `coursesResponseSchema` (solo los gestionados) |
| `GET /api/courses/{courseId}/students` | `course.manage` · `staff` | 200; 403; 404 |
| `GET /api/courses/{courseId}/invitations` | `course.manage` · `staff` | 200; 403; 404 |
| `POST /api/courses/{courseId}/invitations` | `course.manage` · `staff` | 201 `inviteResultSchema`; 403; 404; 409 `AliasTaken`/`EnrollmentConflict`/`InvitationExists`/`MemberExists`/`MemberNeedsAdmin`/`MemberSuspended`; 422 `ValidationError`/`CourseMismatch`; 429 |
| `DELETE /api/courses/{courseId}/invitations/{invitationId}` | `course.manage` · `staff` | 204; 403; 404 |
| `POST /api/courses/{courseId}/enrollments` | `enrollment.create` · `staff` | 201 `enrollResultSchema`; 403; 404; 409 `EnrollmentConflict`/`MemberSuspended`; 422 |
| `PATCH /api/me/profile` | `session` · `self` | 204; 401; 403 `ProfileNotActive` (solo si se envía `alias`)/`Forbidden`; 409 `AliasTaken`/`NoActiveHospital`; 422 |

`courseId` e `invitationId` se validan como `z.uuid()` en `request.params`.

### Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `MemberExists` (nuevo) | 409 | Esa persona ya es miembro del hospital. Inscríbela directamente en el curso. |
| `MemberNeedsAdmin` (nuevo) | 409 | Esa persona ya es miembro del hospital. Pide al administrador que la inscriba. |
| `MemberSuspended` (nuevo; solo lo recibe un administrador) | 409 | Esa persona está suspendida en el hospital. |
| `InvitationExists` (nuevo) | 409 | Ese correo ya tiene una invitación pendiente. Pide al administrador que añada el curso. |
| `AlreadyMember` (cambia) | 409 | Ya tienes un perfil en ese hospital. |
| `CourseMismatch` (cambia) | 422 | La fecha de incorporación no encaja con ese curso. |

### Repositorio (`packages/db`)

Todas las consultas filtran `hospital_id`, salvo las de `account` (sin hospital).

```ts
// auth.ts: InvitationRecord añade email: string; alias: string | null; joinDate: string | null;
//          createdBy: string | null; courses[].grantedOn: string
// (lo devuelven `findInvitations` y `lockInvitation`, que sirve también para invitar)

// invitations.ts
export function lockAccountEmail(tx: Tx, email: string): Promise<void>; // pg_advisory_xact_lock de `aeris:account:<correo en minúsculas>`, la clave de `redeemToken`
export function findInvitation(db: Db, hospitalId: string, id: string): Promise<InvitationRecord | null>; // pendiente
export function lockInvitationById(tx: Tx, hospitalId: string, id: string): Promise<InvitationRecord | null>; // pendiente, FOR UPDATE
export function isAliasTaken(db: Db, hospitalId: string, alias: string, exceptInvitationId?: string): Promise<boolean>; // membresías (cualquier estado) o invitaciones pendientes, con lower()
export function findMemberByEmail(db: Db, hospitalId: string, email: string): Promise<{ id: string; isAdmin: boolean; status: MembershipStatus } | null>;
export function insertInvitation(tx: Tx, i: { id: string; hospitalId: string; email: string; alias: string; joinDate: string | null; createdBy: string }): Promise<void>;
export function updateInvitation(tx: Tx, hospitalId: string, id: string, set: { alias?: string; joinDate?: string | null; revokedAt?: Date }): Promise<void>;
export function replaceInvitationCourses(tx: Tx, hospitalId: string, invitationId: string, courses: readonly InvitedCourse[]): Promise<void>; // borra e inserta
export function listInvitations(db: Db, hospitalId: string, filter: { createdBy?: string }): Promise<(InvitationRecord & { usedAt: Date | null })[]>; // no retiradas, de la más reciente a la más antigua
export function listResidents(db: Db, hospitalId: string, itineraryId: string): Promise<{ membershipId: string; alias: string; status: MembershipStatus; courseId: string /* guardado */; joinDate: string | null; firstName: string | null; lastName: string | null; email: string }[]>;
export function deleteUnusedAccount(tx: Tx, email: string): Promise<boolean>;

// profiles.ts
export function updateAccountNames(tx: Tx, accountId: string, names: { firstName: string; lastName: string }): Promise<void>;
export function updateAlias(tx: Tx, hospitalId: string, membershipId: string, alias: string): Promise<void>;
// `findAccount` devuelve además firstName y lastName.

// audit.ts
export type AuditAction = "invitation.create" | "invitation.extend" | "invitation.withdraw" | "account.delete" | "enrollment.create";
export function recordAudit(tx: Tx, e: { hospitalId: string; actorAccountId: string; action: AuditAction; target: string /* uuid */ }): Promise<void>;
```

`deleteUnusedAccount` borra la cuenta de ese correo solo si `email_verified_at` es nulo y no tiene membresía (en ningún hospital), rol de plataforma, sesión, `audit_event` como actor ni invitación pendiente (en ningún hospital).

### Servidor

```ts
// courses.service.ts
export function listCourses(deps, actor): Promise<CoursesResponse>;
export function listStudents(deps, actor, courseId): Promise<StudentsResponse>;
export function listCourseInvitations(deps, actor, courseId): Promise<InvitationsResponse>;
export function enrollMember(deps, actor, courseId, input: EnrollMember): Promise<{ enrollmentId: string }>;
// invitations.service.ts
export const INVITE_LIMITS = { perActor: 60, windowMs: 3_600_000 } as const;
export function invite(deps, actor, courseId, input: Invite): Promise<InviteResult>;
export function withdraw(deps, actor, courseId, invitationId): Promise<void>;
// deps: Pick<AppDeps, "db" | "mailer" | "appUrl" | "smtpSecrets" | "smtpUnreliable"> & { now: () => Date }
// invitation-mail.ts
export function sendNotice(deps, email: string, hospitalName: string): Promise<boolean>; // no rechaza
// auth/mailer.ts: Mailer añade
sendInvitation(to: string, input: { url: string; hospitalName: string }): Promise<MailReceipt>;
```

El hospital y la membresía salen **siempre** del actor. El curso se busca en `findCourses(db, hospitalId)`; si no está → `NotFound`. Los correos se pasan a minúsculas.

**Alumnos:** `listResidents` del itinerario del curso, filtrado por `currentCourseId(…) === courseId`, ordenado por alias (`localeCompare` `"es"`). Solo con `actor.membership.isAdmin` se copian `firstName`, `lastName` y `email` (objeto construido campo a campo).

**Lista de invitaciones:** administrador, todas; tutor, `createdBy` = su membresía. Por cada fila de curso: pendiente → `invitedCourseId` de hoy; aceptada → `courseId`. Se devuelven las que coinciden con el curso; primero las pendientes. `withdrawable` = pendiente y `canInvite` de esa fila.

**Invitar:**

1. Curso del hospital → `canInvite(actor, { admin: false, courses: [candidato] })` falso → `Forbidden`.
2. `countRateHit("invite:<membershipId>")` > 60 → `RateLimited`.
3. En **una** transacción, en este orden: `lockAccountEmail`; `lockInvitation`; `findMemberByEmail` → si existe: actor **no** administrador → `MemberNeedsAdmin`, esté activo o suspendido (no se le revela la suspensión); actor administrador → `MemberSuspended` si está suspendido, si no `MemberExists`.
4. Con invitación pendiente y actor no administrador que no la creó → `InvitationExists`.
5. `isAliasTaken(…, invitación?.id)` → `AliasTaken`.
6. `joinDate = input.joinDate ?? invitación?.joinDate ?? null`. Rebase de las filas existentes (con su fecha anterior). `enrollmentConflict(invitación?.isAdmin ?? false, filas, candidato)` → `EnrollmentConflict`. `CourseMismatch` si `courseIdAtJoin(…, joinDate, …, today) === null` en: el candidato, si es de residente; y las filas de residente ya existentes **solo** si la petición cambia la fecha (`input.joinDate` presente y distinta de `invitación.joinDate`). Sin ese cambio las existentes no se comprueban: un residente que ya topó en el último curso hace años daría un falso rechazo. Sin filas de residente, `joinDate = null`.
7. `ensureAccount`; `insertInvitation` o `updateInvitation` (alias y fecha); `replaceInvitationCourses` (`grantedOn = madridToday(now)` en todas las filas); `recordAudit` (`invitation.create` o `invitation.extend`, `target` = id de la invitación).
8. Violación de `invitation_hospital_id_alias_uq` → `AliasTaken`; de `invitation_hospital_id_email_uq` → `InvitationExists`.
9. **Fuera** de la transacción, `sendNotice` → `emailSent`.

**Retirar** (una transacción): `findInvitation` (para saber el correo) → `lockAccountEmail` → `lockInvitationById`; no hay, o el actor no es administrador ni quien la creó → `NotFound`. Rebase; filas cuyo curso sea `courseId` (pueden ser dos: residente y tutor, tras un aniversario), si no hay → `NotFound`. Se quitan las que el actor puede conceder (`canInvite` de cada fila): el administrador, ambas; el tutor, solo la de residente; si no puede quitar ninguna → `Forbidden`. `replaceInvitationCourses` con el resto. Sin resto y sin `isAdmin`: `updateInvitation({ revokedAt })` y `deleteUnusedAccount` (audita `account.delete` si borra). Sin filas de residente: `joinDate = null`. Audita `invitation.withdraw`.

**Inscribir a un miembro** (una transacción): `findMemberByEmail` → no hay → `NotFound`; suspendido → `MemberSuspended`. Residente: `courseIdAtJoin(courseId, joinDate ?? null, …, today)`, `null` → `CourseMismatch`. `addEnrollment` (lanza `EnrollmentConflict`; una violación de `enrollment_resident_uq` o `enrollment_tutor_uq` se traduce igual). Audita `enrollment.create`.

**Aceptar** (cambia `acceptInvitation`; se conservan el orden y los errores de #13):

- Concesión válida = concede algo y no es a la vez administrador y residente → si no, `NotInvited`. Un choque curso residente/tutor surgido por un aniversario se admite (RF-CUR-04).
- Cada fila: residente → `invitedStoredCourseId(fila, invitation.joinDate, …)` con `invitation.joinDate`; tutor → su curso, sin fecha. Desaparece `input.joinDate`.
- En la misma transacción: `updateAccountNames`, `createMember` con `input.alias`, rebase y `replaceInvitationCourses` (la lista de aceptadas muestra el curso del día de aceptación), `markInvitationUsed`.

**Perfil** (`PATCH /api/me/profile`): cuenta inexistente → `Unauthenticated`. Nombre y apellidos son de la cuenta: se guardan aunque la membresía del actor no esté activa o no la haya. Con `alias` y `actor.membership` no activa → `ProfileNotActive` (no se guarda nada). Con `alias` y sin membresía → `NoActiveHospital` si `needsHospitalChoice`, si no `Forbidden`. En una transacción: `updateAccountNames` y, con alias, `updateAlias`; violación de `membership_hospital_id_alias_uq` → `AliasTaken`.

**Alias:** la unicidad entre miembros la garantiza su índice y la de invitaciones pendientes, el suyo. Una invitación pendiente **no** reserva el alias frente a un miembro que lo cambia o a otro invitado que acepta: el invitado que lo encuentre ocupado elige otro (409 al aceptar).

**Aviso:** asunto «Te han invitado a AERIS»; texto plano: «Te han invitado al campus AERIS de <hospital>.», «Entra con este correo desde:», `<origen de APP_URL>/acceso`, «Si no esperabas esta invitación, ignora este correo.». Sin token, alias ni curso. `sendNotice` espera como máximo 10 s (`Promise.race`); registra `mail.invite_accepted` o `mail.invite_failed` con `{ event, email: emailFingerprint, requestId, durationMs }` y `error: diagnose(…)` con los mismos secretos y `omitMessage` que [auth](../auth/design.md) §Registro del envío.

### Web

Textos y etiquetas exactos (los usa el e2e). Formularios con `react-hook-form` + `zodResolver`; elementos nativos, `Button`, `Input`, `Label`; solo design tokens; sin desbordamiento horizontal a 390 px (las listas son tarjetas, no tablas). `lib/api.ts` añade `patchJson` y `deleteJson`.

| Ruta | Contenido |
| --- | --- |
| `root.tsx` | `Outlet`. Con sesión y `pendingProfileStep(me) != null`, redirige a `/acceso/perfil` (`accept`) o `/completar-datos` (`complete`); no redirige en `/`, `/acceso` ni `/acceso/entrar` (#26) |
| Menú | el armazón y el menú son de [layout](../layout/design.md), que sustituye a `AppNav` (#26) |
| `/acceso/perfil` | «Nombre», «Apellidos» (precargados si la cuenta los tiene), «Alias» (precargado con el de la invitación; cambia al cambiar de hospital); sin fecha; «Crear mi perfil»; «Cerrar sesión» |
| `/completar-datos` | título «Completa tus datos», «Nombre», «Apellidos», «Guardar», «Cerrar sesión» → `/` |
| `/mi-perfil` | «Nombre», «Apellidos», «Alias» (solo con membresía activa); de solo lectura: correo, hospital, líneas de `grantLines` y «Incorporación: dd/mm/aaaa»; «Guardar» → «Datos guardados.» |
| `/cursos` | un enlace por curso («R2 · Cirugía General y Digestiva»); sin ninguno, «No tienes cursos que gestionar» |
| `/cursos/$courseId` | secciones «Alumnos», «Invitaciones» e «Invitar». 403/404 → su mensaje |

- Alumnos: alias, estado («Activo»/«Suspendido») y, si llegan, nombre, apellidos y correo. Sin alumnos: «Sin alumnos».
- Invitaciones (una tarjeta por elemento, con `key` = `id` + `role`: una invitación puede salir dos veces): correo, alias, «Residente»/«Tutor», «Pendiente»/«Aceptada»; si `withdrawable`, «Retirar» y después «Confirmar retirada». Sin ninguna: «Sin invitaciones».
- Invitar: «Correo», «Alias», «Rol» (solo administradores; el tutor envía `resident`), «Fecha de incorporación (opcional)» (solo rol residente), «Enviar invitación». Éxito: «Invitación enviada.» o «Invitación creada, pero no se ha podido enviar el correo.». Error: su mensaje; con `MemberExists`, además el botón «Inscribir en este curso» → «Inscrito en el curso.».
- Tras cada operación se invalidan las consultas del curso; tras guardar el perfil, `ME_KEY`.

### Datos de prueba

- `testing/invite.ts`: además de las concesiones admite `alias=<texto>` y `join=<aaaa-mm-dd>`; crea la cuenta; `granted_on` = hoy en Madrid.
- `seed-test.ts`: las cuentas sembradas sin nombre reciben «Nombre» y «Apellidos ficticios» (no se sobrescribe).
- `apps/server/test/support/auth.ts`: `addMember` pone nombres salvo `names: false`; `invite` crea la cuenta y admite `alias`, `joinDate`, `createdBy` y `grantedOn` (por defecto, el reloj del arnés); `withAuth` admite `{ failInvitationMail: true }` (envuelve el mailer para que `sendInvitation` rechace).
- `e2e/support/db.ts`: `inviteToValme(email, course = "R2", alias?)` crea la cuenta; `addValmeMember(email, { admin?, tutor?: string[], names?: boolean })`.
- `e2e/login.spec.ts`: `enter` espera el botón «Cerrar sesión»; el invitado llega solo a `/acceso/perfil` y rellena nombre, apellidos y alias.
- `privacy.ts`: `Probe` admite `prepare?: () => Promise<void>`, que se ejecuta antes de **cada** llamada (las escrituras se repiten). Sonda para las 7 operaciones nuevas. `fixtures.ts` añade `courseId` (R1), `otherCourseId` (R2), `invitationId` (pendiente, de residente, creada por el tutor) y da `accountId` real al actor administrador. `ALLOWED_KEYS` no cambia.
- Todos los mailers falsos añaden `sendInvitation`.

### Seguridad y privacidad

Del cliente solo llegan el curso, el correo, el alias, el rol y la fecha; hospital, membresía y alcance salen de la sesión. No se registran correos, alias ni nombres. `audit_event.target` es un uuid. Ninguna consulta toca tablas privadas. La regla de acceso (`canReceiveLink`) no cambia: una cuenta sin invitación ni membresía no recibe enlace.

### Tests

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-CUR-02, 18, 19, 24; CA-CUR-03 | `apps/server/test/invitation-accept.int.test.ts` («residente de R2», «alias propuesto», «dos cursos», «aniversario antes de aceptar», «aniversario que junta residente y tutor» —invitado como residente de R1 con fecha y tutor de R2; acepta tras el aniversario: 201 con ambas inscripciones en R2—, «no admite rol» —incluye `joinDate`—, «alias ocupado al aceptar») | Vitest + BD |
| CA-CUR-14, 17, 19, 25 | `apps/server/test/course-invite.int.test.ts` («crea el usuario», «alias repetido», «a la vez», «segundo curso», «ampliar tras el tope» —residente de R5 con incorporación de hace más de cinco años: añadirle tutor de R4 sin fecha responde 201—, «aviso fallido», «límite», «sin datos en el log») | Vitest + BD + Mailpit |
| CA-CUR-15, 16, 21, 23 | `apps/server/test/course-panel.int.test.ts` («alcance del panel», «residente sin acceso», «alumnos», «lista de invitaciones», «sin datos de alumnos») | Vitest + BD |
| CA-CUR-20 | `apps/server/test/course-enroll.int.test.ts` («inscribe», «no válida», «suspendido» —al administrador, `MemberSuspended`—, «tutor» —al invitar a un miembro activo o suspendido recibe `MemberNeedsAdmin`—) | Vitest + BD |
| CA-CUR-22 | `apps/server/test/invitation-withdraw.int.test.ts` («un curso», «dos filas» —residente y tutor juntas en el curso: el tutor quita solo la de residente y el administrador las dos—, «borra el usuario», «conserva el usuario», «ajena») | Vitest + BD |
| CA-CUR-26 | `packages/db/src/accounts-migration.int.test.ts` (migra hasta `0004`, inserta invitaciones activa, usada, retirada y una con cuenta previa; migra entera) | Vitest + BD |
| CA-CUR-24 (puro) | `packages/shared/src/course.test.ts` («curso de una invitación») | unit |
| CA-CUR-15 (puro) | `packages/shared/src/permissions.test.ts` («cursos gestionados») | unit |
| CA-PER-10 | `apps/server/test/profile.int.test.ts` («nombre y alias», «alias repetido», «suspendido» —con `alias`, 403 `ProfileNotActive` y nada cambia; solo nombre y apellidos, 204—) | Vitest + BD |
| CA-PER-11 | `packages/shared/src/person.schema.test.ts` («paso pendiente», incluido: sin nombres, con invitación y solo una membresía suspendida → `accept`) y `e2e/profile.spec.ts` («completa sus datos», «mi perfil», «390») | unit + Playwright |
| CA-CUR-14, 18, 21 (pantallas) | `e2e/courses.spec.ts` («invitar y aceptar», «tutor», «390») | Playwright |

## Consulta de plataforma (#27)

Ver [rules-engine](../rules-engine/design.md) §Consulta de plataforma. Sustituye lo anterior en estos puntos:

| Ruta | Acción |
| --- | --- |
| `GET /api/courses` | `course.list` (sin cambios) |
| `GET /api/courses/{courseId}/students` y `…/invitations` | **`course.read`** (mismo `resource`) |
| `POST` y `DELETE …/invitations` | `course.manage` (sin cambios) |

`courses.service.ts`:

```ts
export function readerOf(actor: Actor): ReadScope; // readScope(actor) o DomainError("Forbidden")
```

- `listCourses`, `listStudents` y `listCourseInvitations` usan `readerOf` (no `membershipOf`); los nombres y correos salen si `asAdmin`; las invitaciones se filtran por `createdBy: membershipId` solo si **no** `asAdmin`.
- `withdrawable` describe lo que puede hacer quien llama **con su membresía**: `pending && actor.membership !== null && (actor.membership.isAdmin || invitation.createdBy === actor.membership.id) && canInvite(actor, …)`. Así, la plataforma sin membresía ve todo `false`, y un tutor con rol de plataforma no ve como retirables las invitaciones de otros.
- Las escrituras (`invite`, `withdraw`, `enrollMember`) siguen con `membershipOf`.

**#33:** cada curso de `GET /api/courses` lleva `inviteRoles` y `canEnroll`, y las pantallas funcionan sin membresía ([dashboard/design](../dashboard/design.md) §Acciones de escritura por curso y §Cursos).

## Historial de cambios

- 2026-12-31 — `inviteRoles` y `canEnroll` en la lista de cursos; pantallas sin membresía (#33)
- 2026-12-30 — `AppNav` lo sustituye el menú de `layout`; `/` no redirige; los roles y cursos se ven en `/inicio` y aceptar la invitación lleva allí (#26)
- 2026-12-30 — Consulta de plataforma: `course.read`, `readerOf` y `withdrawable` (#27)
- 2026-12-30 — Panel del curso, invitaciones, alumnos, perfil y primer acceso (#20)
- 2026-12-30 — Revisión del arquitecto: PK de `invitation_course` con `role`, nombres editables con membresía suspendida, `CourseMismatch` al ampliar, suspensión oculta al tutor y `granted_on` en Europe/Madrid (#20)
- 2026-12-29 — Creado (#13)
- 2026-12-29 — Revisión del arquitecto: exclusión del curso propio del alcance del tutor, orden de generación de migraciones y casos de aislamiento (#13)

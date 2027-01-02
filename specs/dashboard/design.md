# Diseño técnico · Paneles de inicio

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md)

Sin dependencias npm nuevas. **Una sola PR.** Una migración.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| modificar | `packages/shared/src/dates.ts` | `addDays` |
| modificar | `packages/shared/src/permissions.ts` | acciones `dashboard.*`, `PLATFORM_READS`, exportar `effectiveTutorCourses` |
| crear | `packages/shared/src/dashboard.ts` | cálculo puro de cifras |
| crear | `packages/shared/src/dashboard.schema.ts` | contratos de los tres paneles |
| modificar | `packages/shared/src/{courses.schema,index}.ts` | `inviteRoles`, `canEnroll`; reexportar |
| modificar | `packages/db/src/schema/core.ts` | `membership.lastAccessOn` |
| crear | `packages/db/migrations/0008_*.sql` y `meta/` | columna `last_access_on` |
| crear | `packages/db/src/dashboard.ts` (exportar en `index.ts`) | repositorio |
| modificar | `packages/db/src/testing/{seed-test,fixtures}.ts`, `apps/server/test/seed.int.test.ts` | §Datos de prueba |
| modificar | `apps/server/src/auth/session.ts` | registrar el último acceso |
| crear | `apps/server/src/dashboard/{dashboard.routes,dashboard.service}.ts` | endpoints |
| modificar | `apps/server/src/routes.ts`, `courses/courses.service.ts` | router; permisos de escritura por curso |
| crear | `apps/web/src/lib/{dashboard-view,cache-scope}.ts`, `hooks/use-dashboard.ts` | lógica y consultas |
| crear | `apps/web/src/components/dashboard/{Stat,ComingSoon,AdminPanel,TutorPanel,ResidentPanel,PlatformPanel,Dashboard}.tsx` | paneles |
| modificar | `apps/web/src/routes/inicio.tsx`, `routes/cursos/{index,course,invite-form}.tsx`, `hooks/use-courses.ts` | §Web |
| modificar | `apps/web/src/lib/roles.ts`, `components/layout/{nav-items,hospital-choices}.ts`, `AppShell.tsx` | consulta de plataforma |
| modificar | `apps/web/public/condiciones.html` | aviso |

## Modelo de datos

`membership.last_access_on date` **nulo** (`lastAccessOn: date("last_access_on")`). Sin valor por defecto, índice ni `CHECK`. Las filas existentes quedan nulas. Migración: `npm run db:generate -- --name last_access` (número siguiente al último de `main`; regla de [lines](../plataforma/lines.md) §Migraciones entre líneas).

## `packages/shared`

### `dates.ts`

```ts
/** Día de calendario `date` + `days` (puede ser negativo). Lanza `RangeError` si `date` no es real. */
export function addDays(date: string, days: number): string;
```

### `permissions.ts`

```ts
"dashboard.admin": hospital(admin),
"dashboard.tutor": hospital(["tutor"]),
"dashboard.platform": platform,
// PLATFORM_READS añade "dashboard.admin" al final.
export function effectiveTutorCourses(membership: Pick<NonNullable<Actor["membership"]>, "enrollments">): string[];
```

`coursesAs` pasa a recibir el mismo `Pick`.

### `dashboard.schema.ts`

```ts
const count = z.number().int().nonnegative();
const byRoleSchema = z.strictObject({ total: count, admin: count, tutor: count, resident: count });
export const hospitalFiguresSchema = z.strictObject({
  activeUsers: z.strictObject({ last7Days: byRoleSchema, last30Days: byRoleSchema }),
  newMembers30Days: count,
  invitations: z.strictObject({ pending: count, pendingOver7Days: count, accepted30Days: count }),
  suspended: count,
  people: z.strictObject({ residents: count, tutors: count, coursesWithoutTutor: count }),
});
export const adminDashboardSchema = hospitalFiguresSchema.extend({
  courses: z.array(z.strictObject({ courseId: z.uuid(), courseName: z.string(), itineraryName: z.string(),
    residents: count, tutors: count })),
});
export const tutorDashboardSchema = z.strictObject({
  courses: z.array(z.strictObject({ courseId: z.uuid(), courseName: z.string(), itineraryName: z.string(),
    residents: count })),
  activeResidents7Days: count,
  pendingInvitations: count,
  progress: z.strictObject({ done: count, total: count }),   // #48, tracking
  residentsAtRisk: count,                                    // #48, tracking
});   // con logros (#46) en `main`, además `achievementsToReview`: tracking/design §Convivencia con logros
export const platformDashboardSchema = z.strictObject({
  hospitals: z.array(z.strictObject({ hospitalId: z.uuid(), hospitalName: z.string(),
    figures: hospitalFiguresSchema })),
  totals: hospitalFiguresSchema,
});
export type HospitalFigures, AdminDashboard, TutorDashboard, PlatformDashboard; // z.infer de cada uno
```

«Curso sin tutor» es `tutors === 0` (no hay clave aparte).

### `dashboard.ts` (puro)

```ts
export type ActivityMember = { id: string; status: MembershipStatus; isAdmin: boolean; createdOn: string;
  lastAccessOn: string | null; enrollments: readonly Enrollment[] /* curso ACTUAL */ };
export type ActivityInvitation = { createdBy: string | null; createdOn: string; usedOn: string | null; revoked: boolean };
export type DashboardCourse = { id: string; name: string; itineraryName: string };
type Activity = { courses: readonly DashboardCourse[]; members: readonly ActivityMember[];
  invitations: readonly ActivityInvitation[]; today: string };

export function summarizeHospital(activity: Activity): AdminDashboard;
export function summarizeTutor(activity: Activity & { membershipId: string; courseIds: readonly string[] }): TutorDashboard;
export function toFigures(dashboard: AdminDashboard): HospitalFigures;            // sin `courses`
export function sumFigures(rows: readonly HospitalFigures[]): HospitalFigures;    // [] → todo 0
```

Todas las fechas son días `YYYY-MM-DD` de Madrid.

| Cifra | Regla |
| --- | --- |
| `last7Days` / `last30Days` | `status == "active"` y `lastAccessOn >= addDays(today, -6)` / `-29` |
| `.total` | cada miembro una vez |
| `.admin`, `.tutor`, `.resident` | roles de `rolesOf(member)`; con varios, suma en cada uno |
| `newMembers30Days` | `createdOn >= addDays(today, -29)`, cualquier estado |
| `pending` | `usedOn == null && !revoked` |
| `pendingOver7Days` | pendiente y `daysBetween(createdOn, today) > 7` |
| `accepted30Days` | `usedOn != null && usedOn >= addDays(today, -29)` |
| `suspended` | `status == "suspended"` |
| `courses[].residents` | miembros `active` con inscripción `resident` en ese curso actual |
| `courses[].tutors` | miembros `active` con el curso en `effectiveTutorCourses` |
| `people.residents` / `.tutors` | miembros `active` distintos con alguna inscripción de residente / algún curso efectivo de tutor |
| `people.coursesWithoutTutor` | cursos con `tutors == 0` |
| `activeResidents7Days` | miembros `active` distintos, residentes en alguno de `courseIds`, con acceso en 7 días |
| `pendingInvitations` | pendientes con `createdBy == membershipId` |

`courses` conserva el orden de entrada (itinerario y posición). En `summarizeTutor` solo salen los de `courseIds`.

## Repositorio (`packages/db/src/dashboard.ts`)

```ts
type Db = NodePgDatabase | Tx;
/** Como mucho una escritura por membresía y día. */
export function touchLastAccess(db: Db, hospitalId: string, membershipId: string, today: string): Promise<void>;
export function hospitalDashboard(db: Db, hospitalId: string, today: string): Promise<AdminDashboard>;
export function tutorDashboard(db: Db, hospitalId: string,
  tutor: { membershipId: string; courseIds: readonly string[] }, today: string): Promise<TutorDashboard>;
/** EXCEPCIÓN al filtro por hospital: recorre los activos y devuelve solo agregados. */
export function listHospitalFigures(db: Db, today: string): Promise<PlatformDashboard["hospitals"]>;
```

- `touchLastAccess`: `UPDATE membership SET last_access_on = today WHERE hospital_id = ? AND id = ? AND status = 'active' AND (last_access_on IS NULL OR last_access_on < today)`. No lee la fecha.
- Una función **no exportada** `loadActivity(db, hospitalId, today)` carga, siempre con `hospital_id`: cursos (`findCourses`), membresías, inscripciones (y aplica `resolveEnrollments` por miembro) e invitaciones. `created_at` y `used_at` se convierten con `madridToday`. **Las fechas de acceso no salen de `packages/db`.**
- `listHospitalFigures`: `listActiveHospitals` y, por cada uno **en serie**, `toFigures(summarizeHospital(loadActivity(…)))`. Así la fila y el panel comparten una sola definición.

## Servidor

### Último acceso (`auth/session.ts`)

Tras elegir la membresía, y antes de devolver el actor:

```ts
if (membership?.status === "active") {
  await touchLastAccess(deps.db, membership.hospitalId, membership.id, madridToday(now));
}
```

Cubre la membresía de la sesión y la que se acaba de guardar. Sin membresía (consulta de plataforma, hospital sin elegir) o suspendida no se llama.

### Endpoints

| Método y ruta | `auth` · audiencia | 200 | Errores |
| --- | --- | --- | --- |
| `GET /api/dashboard/admin` | `dashboard.admin` · `staff` | `adminDashboardSchema` | 401; 403 `Forbidden`/`ProfileNotActive`; 409 `NoActiveHospital` |
| `GET /api/dashboard/tutor` | `dashboard.tutor` · `staff` | `tutorDashboardSchema` | los mismos |
| `GET /api/dashboard/platform` | `dashboard.platform` · `platform` | `platformDashboardSchema` | 401; 403 |

Sin parámetros ni cuerpo: el hospital sale **siempre** de la sesión.

```ts
// dashboard.routes.ts
export function dashboardRoutes(deps: AppDeps): OpenAPIHono; // app.route("/api", dashboardRoutes(deps))
// dashboard.service.ts
type Deps = Pick<AppDeps, "db"> & { now: () => Date };
export function adminDashboard(deps: Deps, actor: Actor): Promise<AdminDashboard>;       // readerOf(actor); sin asAdmin → Forbidden
export function tutorDashboardFor(deps: Deps, actor: Actor): Promise<TutorDashboard>;    // membershipOf(actor) + tutorScope(actor).courseIds
export function platformDashboard(deps: Deps): Promise<PlatformDashboard>;               // totals = sumFigures(hospitals.map(h => h.figures))
```

`readerOf` y `membershipOf` se importan de `courses/courses.service.ts`.

### Acciones de escritura por curso

`coursesResponseSchema.courses[]` añade `inviteRoles: z.array(z.enum(["resident","tutor"]))` y `canEnroll: z.boolean()`. En `listCourses`, por curso:

```ts
inviteRoles = (["resident", "tutor"] as const).filter((role) =>
  can(actor, "course.manage", { courseIds: [course.id] }) &&
  canInvite(actor, { admin: false, courses: [{ itineraryId: course.itineraryId, courseId: course.id, role }] }));
canEnroll = can(actor, "enrollment.create");
```

`course.manage` y `enrollment.create` no están en `PLATFORM_READS`: la consulta sin membresía recibe `[]` y `false`. Retirar ya lo indica `withdrawable` (#27).

## Web

### Lógica

```ts
// lib/dashboard-view.ts
export type DashboardView = { platform: boolean; panel: "admin" | "tutor" | "resident" | null };
export function dashboardView(me: Pick<MeResponse, "membership" | "platformRoles" | "hospital">): DashboardView;
// lib/cache-scope.ts: `${email}|${hospital?.id ?? ""}|${membership?.id ?? ""}`
export function cacheScope(me: Pick<MeResponse, "account" | "hospital" | "membership">): string;
// lib/roles.ts
/** Rol de plataforma con un hospital elegido: ve además como su administrador. */
export function platformConsults(me: Pick<MeResponse, "platformRoles" | "hospital">): boolean;
/** Consulta sin membresía activa en él: se indica «Solo consulta». */
export function consultOnly(me: Pick<MeResponse, "platformRoles" | "hospital" | "membership">): boolean;
```

- `dashboardView`: con rol de plataforma → `{ platform: true, panel: me.hospital ? "admin" : null }`; si no, el mayor de `membershipRoles`.
- `navFor(me)` recibe además `hospital`; los roles visibles son `membershipRoles(me)` más `"admin"` si `platformConsults(me)`.
- `hospitalChoices(me)` recibe además `platformHospitals`: opciones = hospitales con membresía activa y, detrás, los de `platformHospitals` que no estén ya (en su orden). `select` si hay más de una, o si hay una y no es la de la sesión; `value` = id del hospital de la sesión si está en las opciones, si no `""`.
- `AppShell`: si `consultOnly(me)`, primera línea de `<main>`: `<p>Solo consulta</p>`. `campusRole` no cambia.

### Consultas (`hooks/use-dashboard.ts`)

`useAdminDashboard(scope)`, `useTutorDashboard(scope)`, `usePlatformDashboard(scope)`: `queryKey: ["dashboard", "<panel>", scope]`, `retry: false`, `staleTime: 0`. `useCourses(scope)` pasa a `["courses", scope]` y el panel del curso a `["course", scope, courseId]`.

### Inicio

`routes/inicio.tsx` conserva saludo, hospital, rol, concesiones y estados, con estos cambios:

- se quita «Próximamente verás aquí tu actividad.» y se añade `<Dashboard me={me} />` al final;
- «Acceso no disponible» no sale a una cuenta con rol de plataforma;
- los botones de elegir hospital propio no salen si `platformConsults(me)`.

El contenedor pasa de `max-w-2xl` a `max-w-3xl`.

`Dashboard({ me })`: si `platform`, `PlatformPanel` y, con `panel === "admin"`, una sección con `<h2>` = nombre del hospital y `AdminPanel`; si no, `AdminPanel`, `TutorPanel`, `ResidentPanel` o nada. Cada panel con datos muestra «Cargando…» y, si falla, `error.message` en `role="alert"`.

`Stat({ label, value })` es `<div><dt>{label}</dt><dd>{value}</dd></div>` dentro de un `<dl>`. Cada bloque es `<section aria-label={título}>` con `<h2>` o `<h3>`. Listas en tarjetas, no tablas; solo design tokens.

| Componente | Secciones (textos exactos) |
| --- | --- |
| `AdminPanel` | «Usuarios activos»: «Últimos 7 días» y «Últimos 30 días», cada uno «Total», «Administradores», «Tutores», «Residentes» · «Altas y suspensiones»: «Altas (30 días)», «Suspendidos» · «Invitaciones»: «Pendientes», «Sin usar más de 7 días», «Aceptadas (30 días)» · «Personas por curso»: tarjeta «{curso} · {itinerario}» con «Residentes», «Tutores» y, si `tutors === 0`, «Curso sin tutor» · `ComingSoon` |
| `TutorPanel` | «Alumnos por curso»: tarjeta «{curso} · {itinerario}» con «Alumnos» (sin cursos: «No tienes cursos que gestionar») · «Actividad»: «Alumnos que han entrado en 7 días» · «Invitaciones»: «Mis invitaciones pendientes» · «Avance» y «Atención» ([tracking](../tracking/design.md#inicio), #48) · `ComingSoon` |
| `ResidentPanel` | «Continuar estudiando», «Mis módulos» y «Fecha límite» ([tracking](../tracking/design.md#inicio), #48) · `ComingSoon` |
| `PlatformPanel` | «Todos los hospitales»: un `<li>` por hospital (nombre; «Activos (7 días)», «Activos (30 días)», «Altas (30 días)», «Residentes», «Tutores», «Cursos sin tutor», «Invitaciones pendientes», «Sin usar más de 7 días», «Aceptadas (30 días)», «Suspendidos») y, fuera de la lista, la tarjeta «Totales» con las mismas · «Los totales suman membresías: quien está en dos hospitales cuenta dos veces.» · sin hospital elegido: «Elige un hospital para ver su panel.» |

En `PlatformPanel`, «Activos» es `activeUsers.*.total`.

`ComingSoon({ blocks: string[] })`: `<section aria-label="Próximamente">`, una tarjeta por bloque de RF-DSH-08 con su título y «Próximamente». Sin cifras.

### Cursos

- `CoursesPage` y `CoursePage` se pintan con `me.hospital` (no con `me.membership`); sin hospital, «No tienes cursos que gestionar».
- `Panel({ scope, courseId })`: la sección «Invitar» sale solo si el curso de `useCourses` tiene `inviteRoles.length > 0`.
- `InviteForm({ courseId, roles, canEnroll, onChange })` sustituye `isAdmin`: valor inicial `roles[0]`; «Rol» sale si `roles.length > 1`; «Inscribir en este curso» solo si `canEnroll`.

### `condiciones.html`

En «Datos que tratamos y para qué», párrafo nuevo, literal:

> Guardamos la fecha (solo el día) de tu último acceso a cada hospital, para contar cuántas personas han usado el campus en los últimos 7 y 30 días. Nadie ve la fecha de una persona concreta: solo totales.

## Errores

No hay códigos nuevos: `Unauthenticated`, `Forbidden`, `ProfileNotActive`, `NoActiveHospital`.

## Seguridad y privacidad

- Permiso comprobado en cada ruta; el hospital no llega del cliente.
- Respuestas construidas campo a campo desde funciones puras; no existe ruta que devuelva filas de actividad.
- Aparte de las búsquedas de los datos propios de una persona (por cuenta, correo o token), `listHospitalFigures` es la única función que abarca varios hospitales, y solo devuelve agregados.
- Ninguna consulta toca `schema/private.ts`.
- La privacidad comprueba además que la fecha de acceso no sale (§Tests).

## Datos de prueba

- `testing/fixtures.ts`: `ACCESS_DAYS_AGO` (`admin1@valme` 0, `admin2@valme` 12, `tutor@valme` 2, `residente1..5@valme` 0, 6, 7, 29, 40, `admin@prueba` 3) y `SEED_INVITATIONS` en Valme, curso R2 como residente, `createdBy` = tutor, ids `fixtureId(7, n)`: (1) `seed-pendiente@valme.example`, creada hoy; (2) `seed-antigua@valme.example`, hace 10 días; (3) `residente2@valme.example`, creada hace 20 y usada hace 5. Alias «Invitado pendiente», «Invitado antiguo», «Invitado aceptado».
- `testing/seed-test.ts`: fechas relativas a hoy en Madrid. Las membresías de `residente3..5` se **insertan** con `created_at` de hace 90 días. `last_access_on` se rellena solo si es nulo. De cada correo invitado se crea la cuenta con `ensureAccount` (como al invitar, RF-CUR-13). Cada invitación se inserta con `onConflictDoNothing` y sus `invitation_course` solo si la invitación se ha insertado. Sin membresías nuevas por las invitaciones.
- `apps/server/test/seed.int.test.ts`: `TABLES` añade `invitation` e `invitation_course`, para que repetir el seed pruebe que no se duplican (tras la primera pasada, 3 y 3).
- `e2e/support/db.ts`: `addPlatformAdmin(email: string): Promise<void>` (cuenta con nombres y rol de plataforma).

### Cuentas y datos de los e2e nuevos (`e2e/dashboard.spec.ts`)

- **Solo cuentas `uniqueEmail`**, creadas con `addValmeMember`, `addMember` o `addPlatformAdmin`; nunca las del seed ni `plataforma@aeris.example` (límite de 5 enlaces por hora y por correo, y estos e2e se ejecutan dos veces).
- `test.use({ extraHTTPHeaders: ownIp() })`, como `layout.spec.ts`.
- La base se comparte con otros tests: **no se esperan cifras exactas**, solo secciones, textos y presencia o ausencia de acciones.
- «Curso sin tutor» se comprueba en la tarjeta «R3 · Cirugía General y Digestiva» de Valme. Ningún e2e nuevo pone un tutor en R3.

## Tests por criterio de aceptación

Entre comillas, el texto que debe contener el nombre.

| CA | Test | Tipo |
| --- | --- | --- |
| CA-DSH-01 | `apps/web/src/lib/dashboard-view.test.ts` («rol mayor», incluido plataforma sobre administrador); `e2e/dashboard.spec.ts` («rol mayor») | Vitest + Playwright |
| CA-DSH-02 | `packages/shared/src/dashboard.test.ts` («usuarios activos»: hoy−6/−7 y hoy−29/−30; «altas e invitaciones»: pendiente sin usar de 7 días no cuenta en `pendingOver7Days` y de 8 sí; altas y aceptadas de hoy−29 cuentan y de hoy−30 no); `dates.test.ts` («addDays»); `apps/server/test/dashboard.int.test.ts` («cifras del administrador»: instantes a ambos lados de la medianoche de Madrid) | unit + BD |
| CA-DSH-03 | `dashboard.test.ts` y `dashboard.int.test.ts` («curso sin tutor»: sin tutor, con tutor suspendido y con tutor que hoy es residente del curso); `e2e` («curso sin tutor») | unit + BD + Playwright |
| CA-DSH-04 | `dashboard.int.test.ts` («panel del tutor»: claves exactas); `e2e` («tutor:») | BD + Playwright |
| CA-DSH-05 | `dashboard.int.test.ts` («residente sin paneles»: 403 en las tres); `e2e` («residente:») | BD + Playwright |
| CA-DSH-06 | `apps/server/test/last-access.int.test.ts` («una sola escritura»: `xmin` igual tras la segunda petición; «al día siguiente»; «suspendido»; «consulta de plataforma») | BD |
| CA-DSH-07 | `dashboard.int.test.ts` («filas y totales», con un hospital archivado; «solo plataforma»); `e2e` («plataforma:») | BD + Playwright |
| CA-DSH-08 | `dashboard.int.test.ts` («consulta de plataforma»); `course-panel.int.test.ts` («acciones que indica el servidor»); `nav-items.test.ts` y `hospital-choices.test.ts` («consulta»); `e2e` («consulta de plataforma») | unit + BD + Playwright |
| CA-DSH-09 | `course-panel.int.test.ts` («tutor con plataforma»); `e2e` («tutor con plataforma») | BD + Playwright |
| CA-DSH-10 | `dashboard.int.test.ts` («aislamiento») | BD |
| CA-DSH-11 | `e2e/dashboard.spec.ts` («390:»: plataforma, administrador, tutor y residente) | Playwright |
| CA-DSH-12 | `e2e/dashboard.spec.ts` («condiciones») | Playwright |

Además:

- `permissions.test.ts`: `describe("paneles")` y la lista literal de `PLATFORM_READS` con `dashboard.admin`.
- `test/support/privacy.ts`: sondas de las tres rutas; `PLATFORM_READ_OPERATIONS` añade `"GET /api/dashboard/admin"`; regla nueva `last-access`: falta si una respuesta de cualquier audiencia tiene una clave que case `/last_?access/i` o contiene `2001-02-03`. `fixtures.ts` pone esa fecha en `last_access_on` de todas las membresías. `privacy.int.test.ts` añade una ruta infractora para la regla.
- `platform-view.int.test.ts` («lo mismo que un administrador»): la respuesta de `/api/courses` es igual salvo `inviteRoles` (`[]`) y `canEnroll` (`false`).

## Fuera del piloto

Ver [README](README.md) §Fuera de alcance.

## Historial de cambios

- 2027-01-01 — Panel del tutor con `progress` y `residentsAtRisk`; `summarizeTutor` y `tutorDashboard` devuelven `TutorActivity`; panel del residente con progreso ([tracking](../tracking/design.md), #48)
- 2026-12-31 — Revisión del arquitecto: cuentas y datos de los e2e, cuentas de las invitaciones del seed, límites en los tests y redacción de la consulta entre hospitales (#33)
- 2026-12-31 — Creado (#33)

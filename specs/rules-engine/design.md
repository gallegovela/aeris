# Diseño técnico · Motor de reglas

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Fechas y ritmo: [design de plataforma](../plataforma/design.md)

Sin migraciones ni cambios de esquema. Sin dependencias npm nuevas (solo la dependencia de workspace `"@aeris/shared": "*"` en `@aeris/db`).

## Ficheros (0b)

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/dates.ts` | fechas Europe/Madrid (`@date-fns/tz`) |
| `packages/shared/src/pace.ts` | ritmo, estado y porcentaje |
| `packages/shared/src/ranking.ts` | puntos, total, empates y formato |
| `packages/shared/src/course.ts` | curso actual |
| `packages/shared/src/grading.ts` | nota de simulacro |
| `packages/shared/src/permissions.ts` | `Actor`, `PERMISSIONS`, `decide`, `can` |
| `packages/shared/src/errors.ts` | `DomainError` y tabla de errores |
| `packages/shared/src/index.ts` | reexporta todo (imports relativos con `.js`); sigue siendo puro: sin `node:*`, BD ni red |
| `packages/db/src/admins.ts` | `assertNotLastAdmin`, `isMinAdminViolation` |
| `packages/db/src/progress.ts` | confirmación idempotente, avance de un módulo y claves por versión |
| `packages/db/src/private/index.ts` | `asOwner`, `PrivateScope`; subruta `@aeris/db/private` |
| `packages/db/src/index.ts` | exporta `admins.js` y `progress.js`; **nunca** `private/` ni `schema/private.js` |
| `packages/db/package.json` | `exports["./private"]` (con `aeris-source`, `types`, `default`) y `dependencies["@aeris/shared"]="*"` |
| `packages/db/tsconfig.build.json` | `references: [{ "path": "../shared/tsconfig.build.json" }]` |
| `vitest.config.ts` | alias `"@aeris/db/private"` **antes** que `"@aeris/db"` (el alias es por prefijo) |
| `apps/server/src/http/authorize.ts` | `ActorResolver`, `actorContext`, `authorize` |
| `apps/server/src/http/route.ts` | `defineRoute`, `createRouter`, `PUBLIC_ROUTES` |
| `apps/server/src/http/errors.ts` | `handleError` (lo usa `app.onError`) |
| `apps/server/src/app.ts`, `routes.ts`, `index.ts` | `OpenAPIHono`, `AppDeps`, `/api/openapi.json` |
| `eslint.config.js` | barrera de importaciones privadas |
| `apps/server/test/support/{actors,fixtures,inventory,privacy}.ts` | utilidades de prueba |

`health.ts` no cambia: `registerHealth(app, deps)` sigue igual y `GET /api/health` es público.

> **#13** cambia `course.ts`, `permissions.ts`, el filtro de `assertNotLastAdmin` (`is_admin`) y el modelo que usa. Lo que sigue ya está actualizado. Detalle del modelo en [courses](../courses/design.md).

## `packages/shared`

### `dates.ts`

```ts
export const TZ = "Europe/Madrid";
export function madridToday(now: Date): string;            // 'YYYY-MM-DD'
export function madridYear(instant: Date): number;
export function daysBetween(a: string, b: string): number; // b - a en días de calendario; puede ser negativo
export function endOfDayMadrid(date: string): Date;        // 23:59:59.999 locales
```

`daysBetween` calcula sobre `Date.UTC` de las cadenas, nunca sobre instantes locales. Una cadena que no sea `YYYY-MM-DD` real lanza `RangeError` (en `daysBetween` y `endOfDayMadrid`).

### `pace.ts`

```ts
export type PaceState = "completed" | "on_track" | "behind" | "overdue" | "no_pace";
export function progressPercent(done: number, total: number): number;  // floor(done*100/total); total <= 0 → 0; máximo 100
export function expected(total: number, start: string | null, due: string | null, today: string): number | null;
export function paceState(i: { done: number; total: number; start: string | null; due: string | null; today: string }):
  { state: PaceState; expected: number | null; missingForPace: number; missingToComplete: number };
```

- `expected`: `null` si falta `start` o `due`. Con `due == start`: 0 si `today < start`, `total` si no. Con `due > start`: `clamp(floor(total * daysBetween(start,today) / daysBetween(start,due)), 0, total)`. Con `due < start` lanza `RangeError` (la BD lo impide).
- `paceState`, por este orden: `total == 0` → `no_pace`; `done >= total` → `completed`; `due` y `today > due` → `overdue`; falta `start` o `due` → `no_pace`; `done >= expected` → `on_track`; si no, `behind`.
- `missingForPace` = `expected − done` solo en `behind`; en otro caso 0. `missingToComplete` = `max(total − done, 0)`.

### `ranking.ts`

```ts
export type AchievementCategory = "publication" | "research" | "congress" | "course" | "clinical_session" | "other";
export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[];
export function studyPoints(done: number, total: number, weight: number): number; // (done*weight)/total; total <= 0 → 0
export function totalPoints(i: { study: number; counts: Partial<Record<AchievementCategory, number>>;
  weights: Record<AchievementCategory, number> }): number;                        // suma en el orden de ACHIEVEMENT_CATEGORIES
export type RankedRow<T> = T & { position: number };
export function rankRows<T extends { alias: string; total: number }>(rows: readonly T[]): RankedRow<T>[];
export function formatPoints(value: number): string; // Intl.NumberFormat("es-ES", 2 decimales fijos): 15.0418 → "15,04"
```

- Sin ningún redondeo en `studyPoints` ni `totalPoints`.
- `rankRows`: no muta la entrada; orden por `total` descendente y, a igualdad, `alias.localeCompare(b, "es")`. Dos totales empatan si difieren en menos de `1e-9` (solo absorbe el error binario, no redondea puntos). Empates comparten posición y la siguiente salta (1, 1, 3).
- El baremo inicial y su persistencia son de `ranking`.

### `course.ts`

Firmas en [courses/design](../courses/design.md) §Curso actual (`anniversariesSince`, `currentCourseId`, `courseIdAtJoin`, `resolveEnrollments`) (#13). La inscripción guarda el curso en la fecha de incorporación; se avanza un curso del itinerario por aniversario cumplido (`MM-DD` de hoy ≥ `MM-DD` de incorporación), nunca hacia atrás, con tope en el último del itinerario. Sin fecha no avanza. Incorporación un 29-02: en años no bisiestos el aniversario cuenta el 01-03.

### `grading.ts`

```ts
export function gradeAttempt(items: readonly { correct: string; selected: string | null }[]):
  { correct: number; total: number; score: number };
```

`score = Math.round((correct * 100) / total) / 10` (un decimal, mitad hacia arriba); `total == 0` → 0. `selected == null` cuenta como no acertada.

### `permissions.ts`

```ts
export type Role = "resident" | "tutor" | "admin" | "member"; // "member": toda membresía
export type MembershipStatus = "active" | "suspended";
export type Actor = {
  accountId: string;
  platformRoles: "platform_admin"[];
  membership: { id: string; hospitalId: string; isAdmin: boolean; status: MembershipStatus;
    enrollments: readonly Enrollment[] /* curso ACTUAL */ } | null; // la del hospital activo, con cualquier estado
  needsHospitalChoice: boolean;
  platformView: { hospitalId: string } | null; // #27, ver §Consulta de plataforma
};
export type Resource = {
  hospitalId?: string;
  ownerMembershipId?: string;
  itineraryId?: string;             // contenido
  courseIds?: readonly string[];    // datos de una persona: cursos ACTUALES como residente (ver abajo cuáles)
};
export type PermissionRule =
  | { scope: "platform" }
  | { scope: "hospital"; roles: readonly Role[]; ownOnly?: readonly Role[];
      within?: "course" | "itinerary"; notOwn?: boolean };
export const PERMISSIONS: Record<Action, PermissionRule>;
export type Decision = "allow" | "forbidden" | "not_active" | "not_found" | "no_hospital";
export function rolesOf(membership: NonNullable<Actor["membership"]>): Role[]; // member; admin si isAdmin; tutor/resident si tiene alguna inscripción
export function tutorScope(actor: Actor): { courseIds: string[]; itineraryIds: string[] }; // para filtrar listados
export function canInvite(actor: Actor, grant: Grant): boolean;
export function decide(actor: Actor, action: Action, resource?: Resource): Decision;
export function can(actor: Actor, action: Action, resource?: Resource): boolean;
```

Orden de `decide`:

1. Ámbito `platform`: `allow` si `platformRoles` contiene `platform_admin`; si no, `forbidden`.
1b. **Lectura de plataforma** (#27): con `platform_admin`, `platformView` y la acción en `PLATFORM_READS` → `not_found` si `resource.hospitalId` es otro; si no, `allow`. No se miran la membresía, su estado ni `within`. En cualquier otro caso se sigue en el paso 2.
2. Sin `membership`: `no_hospital` si `needsHospitalChoice`; si no, `forbidden`.
3. `membership.status != "active"` → `not_active`.
4. `resource.hospitalId` presente y distinto del de la membresía → `not_found`.
5. Ningún rol de `rolesOf` está en `roles` → `forbidden` (lo no inscrito se niega).
6. `notOwn` y `resource.ownerMembershipId == membership.id` → `forbidden`.
7. Cada rol del actor que está en `roles` se evalúa; **basta que uno lo permita** (`allow`), si ninguno → `not_found`:
   - si está en `ownOnly` y `resource.ownerMembershipId` presente y ajeno → no;
   - `tutor` con `resource` presente y regla `within: "course"`: exige que `resource.courseIds` corte con sus cursos como tutor efectivos (ausente o vacío → no). Se exceptúa el recurso propio;
   - `tutor` o `resident` con `resource` presente y regla `within: "itinerary"`: exige `resource.itineraryId` entre los de sus inscripciones de ese rol (ausente → no);
   - `admin` y `member`: sin límite de curso ni itinerario.

Sin `resource`, el servicio filtra por `membership.id` de la sesión (lo propio) o por `tutorScope` (listados).

**Cursos como tutor efectivos (#13)**: los `courseId` de las inscripciones de tutor **menos** aquellos en los que el actor es hoy residente (puede pasar tras un aniversario). Son los que usan `tutorScope(actor).courseIds`, las reglas `within: "course"` de `decide` y `canInvite`. La inscripción se conserva y el acceso al contenido no cambia: `tutorScope(actor).itineraryIds` y `within: "itinerary"` salen de **todas** las inscripciones de tutor, también de las excluidas.

**Qué lleva `resource.courseIds`** (lo rellena quien llama):

- Datos ligados a un itinerario (seguimiento y avance): **solo** el curso actual del residente en el itinerario del módulo.
- Datos que no son de ningún itinerario (logros): todos sus cursos actuales como residente.

**Toda escritura con `within` pasa `resource`**: `decide` permite la acción si no lo recibe, así que sin él un tutor escribiría fuera de su alcance. Las de `within: "itinerary"` (`module.write`, `module.publish`, `question.write`, `case.write`) pasan `resource.itineraryId`, obtenido del objeto guardado (el módulo, o el de la pregunta o el caso) y, al crear un módulo, del itinerario recibido tras comprobar que es del hospital. `achievement.review` (`within: "course"`) pasa `courseIds` y `ownerMembershipId`.

`canInvite`: exige membresía `active` y `validateGrant(grant)`; administrador → `true`; si no, `grant.admin == false` y todos los cursos con rol `resident` y `courseId` entre sus cursos como tutor efectivos, y al menos uno.

**Acciones** (R = residente, T = tutor, A = admin, M = cualquier membresía; «propio» = `ownOnly`):

| Acción | Roles | Propio para | `within` |
| --- | --- | --- | --- |
| `hospital.manage`, `platform.roles` | plataforma | — | — |
| `profile.list`, `profile.suspend`, `profile.reactivate`, `profile.updateRole` | A | — | — |
| `profile.updateOwn` | M | M | — |
| `invitation.create` | T A | — | — (además `canInvite`) |
| `course.list` (#20) | T A | — | — (el servicio filtra por los cursos gestionados) |
| `course.read` (#27): alumnos e invitaciones de un curso | T A | — | course |
| `course.manage` (#20): invitar y retirar | T A | — | course |
| `enrollment.create` (#20) | A | — | — |
| `module.read` | R T A | — | itinerary (el servicio de `modules` limita al residente a los publicados asignados) |
| `module.write`, `module.publish`, `question.write`, `case.write` | T A | — | itinerary |
| `question.read` (#38): leer, previsualizar y exportar el banco | T A | — | itinerary |
| `case.read` (#43): leer y previsualizar casos como docente | T A | — | itinerary |
| `study.use`, `attempt.use`, `case.decide`, `progress.read` | R T A | R T A | — |
| `tracking.read` | T A | — | course |
| `achievement.create` | R | R | — |
| `achievement.read` | R T A | R | course |
| `achievement.review` | T A | — (`notOwn`) | course |
| `ranking.read` | R T A | — | itinerary |
| `rubric.write` | A | — | — |
| `file.read` | R T A | — (`files` añade la comprobación de titular; justificantes: `achievement.read`) | — |
| `image.upload` (#30) | T A | — | — (la imagen aún no pertenece a un itinerario) |
| `dashboard.admin` (#33) | A | — | — |
| `dashboard.tutor` (#33) | T | — | — (el servicio filtra por `tutorScope`) |
| `dashboard.platform` (#33) | plataforma | — | — |

`profile.approve` y `profile.reject` se eliminan (#13).

### Consulta de plataforma (#27)

En `permissions.ts`:

```ts
/** Lecturas de hospital que alcanza el rol de plataforma. Lista cerrada: todo lo demás se deniega. */
export const PLATFORM_READS = [
  "profile.list", "course.list", "course.read", "module.read",
  "tracking.read", "achievement.read", "ranking.read", "file.read",
  "dashboard.admin", // #33
  "question.read", // #38
  "case.read", // #43
] as const satisfies readonly Action[];

export type ReadScope = { hospitalId: string; membershipId: string | null; asAdmin: boolean };
/** De qué hospital se lee y si se ve como su administrador. `null`: de ninguno. */
export function readScope(actor: Actor): ReadScope | null;
```

- `Actor.platformView` es **obligatorio**: el hospital activo de la sesión cuando la cuenta tiene el rol de plataforma, sea o no miembro; si no, `null`. No es una membresía: `rolesOf`, `tutorScope`, `canInvite`, `asOwner` y todas las escrituras siguen saliendo solo de `membership`.
- `readScope`: con `platform_admin` y `platformView` → `{ hospitalId: platformView.hospitalId, membershipId: membership?.id ?? null, asAdmin: true }`; si no, con membresía `active` → `{ hospitalId, membershipId: membership.id, asAdmin: membership.isAdmin }`; si no, `null`.
- `managedCourseIds`: si `readScope(actor)?.asAdmin`, todos; si no, como hasta ahora.
- Quedan fuera de la lista a propósito `study.use`, `attempt.use`, `case.decide`, `progress.read` (datos propios o privados), `profile.updateOwn` y todas las escrituras.
- `defineRoute` lanza `Error` al definir si la acción está en `PLATFORM_READS` y `method` no es `"get"`.

**Regla para módulos nuevos:** una lectura y una escritura nunca comparten acción. Los servicios de lectura toman el hospital y el alcance de `readScope` (no de `actor.membership`) y, si `asAdmin`, responden como al administrador (borradores incluidos). Abrir una lectura a la plataforma exige añadir la acción a `PLATFORM_READS` **y** la operación a `PLATFORM_READ_OPERATIONS` de la prueba de privacidad.

### `errors.ts`

```ts
export const ERRORS = {
  Unauthenticated:  { status: 401, message: "Inicia sesión para continuar." },
  ProfileNotActive: { status: 403, message: "Tu perfil no está activo." },
  Forbidden:        { status: 403, message: "No tienes permiso para esta acción." },
  NotFound:         { status: 404, message: "No encontrado." },
  LastAdmin:        { status: 409, message: "El hospital no puede quedarse sin administrador activo." },
  NoActiveHospital: { status: 409, message: "Elige un hospital para continuar." },
  ValidationError:  { status: 422, message: "Revisa los datos enviados." },
} as const;
export type ErrorCode = keyof typeof ERRORS;
export class DomainError extends Error { readonly code: ErrorCode; readonly status: number; constructor(code: ErrorCode); } // name = "DomainError", message = code
export const errorResponseSchema: z.ZodType<{ error: string; message: string }>;
```

Cuerpo de error de la API: `{ "error": <code>, "message": <mensaje UI> }`. Cada módulo añade sus códigos a `ERRORS`.

## `packages/db`

### `admins.ts`

```ts
export function assertNotLastAdmin(tx: Tx, hospitalId: string, membershipId: string,
  change: "suspend" | "role" | "remove"): Promise<void>; // lanza DomainError("LastAdmin")
export function isMinAdminViolation(error: unknown): boolean; // code "23514" y constraint "hospital_min_admin", en el error o en su `cause`
```

- `SELECT id FROM membership WHERE hospital_id = $1 AND is_admin AND status = 'active' ORDER BY id FOR UPDATE` (#13). Si `membershipId` está en el resultado y es el único → `LastAdmin`. Si no está, no hace nada.
- Se llama **dentro de la transacción que hace el cambio y antes de él**, en `READ COMMITTED` (no se pasa `isolationLevel`, [plataforma](../plataforma/design.md) §Disparador). El segundo concurrente espera el bloqueo, PostgreSQL revalúa las filas y ve el estado nuevo.
- `change` documenta la operación; las tres se evalúan igual.
- El disparador de 0a-2 es la segunda barrera; salta al confirmar, por lo que `handleError` traduce `isMinAdminViolation` a `LastAdmin`.

### `progress.ts`

```ts
type Db = NodePgDatabase | Tx;
export function recordConfirmation(db: Db, input: { hospitalId: string; membershipId: string;
  questionId: string; versionId: string; now: Date }): Promise<{ confirmationId: string; created: boolean }>;
export function moduleProgress(db: Db, input: { hospitalId: string; membershipId: string; moduleId: string }):
  Promise<{ done: number; total: number }>;
export function getVersionKeys(db: Db, hospitalId: string, versionIds: readonly string[]):
  Promise<Map<string /* versionId */, string /* correct */>>;
```

- `recordConfirmation`: `INSERT … ON CONFLICT (membership_id, question_id) DO NOTHING`; id `uuidv7()`, `confirmed_at = now`, `confirmed_year = madridYear(now)`. Si ya existía, devuelve el id guardado y `created: false`. No comprueba acceso al módulo ni retirada (lo hace `practice`). No escribe la respuesta: `practice` la inserta en la misma transacción solo si `created`.
- `moduleProgress`: `total` = preguntas del módulo con `retired_at IS NULL`; `done` = confirmaciones de la membresía sobre esas mismas preguntas. Todo filtrado por `hospital_id`.
- `getVersionKeys`: no filtra por retirada ni por versión actual: la nota se calcula sobre las versiones usadas.

### `private/index.ts`

```ts
declare const ownerBrand: unique symbol;
export type PrivateScope = { readonly hospitalId: string; readonly ownerMembershipId: string; readonly [ownerBrand]: true };
export function asOwner(actor: Actor): PrivateScope; // sin membresía → Forbidden; no activa → ProfileNotActive
```

El titular sale siempre del actor; no existe forma de construir un `PrivateScope` con otra membresía. Los repositorios privados (`packages/db/src/private/*.ts`) los añaden `practice` y `clinical-cases`; todos reciben `PrivateScope` y filtran por sus dos campos.

## `apps/server`

### Contrato de actor (`http/authorize.ts`)

```ts
export type ActorResolver = (c: Context) => Promise<Actor | null>;
declare module "hono" { interface ContextVariableMap { actor: Actor | null } }
export function actorContext(resolve: ActorResolver): MiddlewareHandler; // c.set("actor", await resolve(c))
export type RouteAuth =
  | "public"
  | "session"  // basta con sesión, sin exigir membresía (GET /api/me, cerrar sesión, solicitar perfil)
  | { action: Action; resource?: (c: Context) => Promise<Resource | null> };
export function authorize(auth: Exclude<RouteAuth, "public">): MiddlewareHandler;
```

- `authorize`: sin actor → `Unauthenticated`. `"session"` → sigue. Con `action`: llama a `resource(c)` si existe (`null` → `NotFound`) y a `decide`: `forbidden` → `Forbidden`, `not_active` → `ProfileNotActive`, `not_found` → `NotFound`, `no_hospital` → `NoActiveHospital`. El cargador de recurso solo se llama si hay actor.
- `AppDeps.resolveActor` es opcional y por defecto devuelve `null`. `index.ts` no lo pasa (lo hará `auth`, 1a, desde la cookie). **No hay cabecera, variable de entorno ni opción de configuración** que fije el actor: el resolutor de pruebas vive solo en `apps/server/test/support/actors.ts`.

### Declaración de rutas (`http/route.ts`)

```ts
export type Audience = "public" | "self" | "staff" | "platform";
export const PUBLIC_ROUTES = ["GET /api/health", "GET /api/openapi.json"] as const;
export function createRouter(): OpenAPIHono;  // con defaultHook: error de validación → 422 ValidationError
export function defineRoute(config: RouteConfig & { auth: RouteAuth; "x-audience": Audience }): /* resultado de createRoute */;
```

- `defineRoute` antepone `authorize(auth)` a `config.middleware` (así 401/403 salen antes que 422), quita `auth` y añade `x-auth` (`"public"`, `"session"` o el nombre de la acción) a la operación.
- Si la configuración tiene `request.body`, `defineRoute` **fuerza `request.body.required = true`** (sin mutar el objeto recibido, y aunque el llamante ponga `false`). Según la documentación de `@hono/zod-openapi` (no comprobado), sin ello una petición sin el `Content-Type` esperado no valida el cuerpo. Ningún módulo tiene que acordarse.
- El middleware propio de un módulo va en `middleware` de cada ruta, **nunca** con `router.use(...)`: la regla 3 del inventario lo marca como falta.
- Si `@hono/zod-openapi` 1.7.1 no admite `middleware` o las claves `x-` en `createRoute`, se para y se avisa en el issue; no se rodea `defineRoute`.
- Lanza `Error` al definir si `auth === "public"` y la audiencia no es `"public"` (o al revés), o si una acción de ámbito `platform` no usa `"platform"` (o al revés).
- Toda ruta nueva se registra con `router.openapi(defineRoute(...), handler)` y el router con `app.route("/api/<modulo>", router)` en `routes.ts`. Una ruta pública nueva además se añade a `PUBLIC_ROUTES` (con revisión).

Audiencias: `self` = la respuesta solo lleva datos de quien llama (puede incluir los privados); `staff` = puede llegar a tutor o admin con datos de otras personas o compartidos (también si la usan residentes); `platform` = rol de plataforma; `public` = sin sesión.

### Aplicación

```ts
export interface AppDeps extends HealthDeps { db: NodePgDatabase; resolveActor?: ActorResolver; }
export function createApp(deps: AppDeps): OpenAPIHono;
export function registerRoutes(app: OpenAPIHono, deps: AppDeps): void;
```

Orden en `createApp`: cabecera y log (como hoy) → `app.onError(handleError)` → `registerHealth` (**antes** que el actor: cuando `auth` cargue la sesión desde la BD, una cookie con la BD caída no debe convertir el 503 de `/api/health` en 500) → `app.use("/api/*", actorContext(deps.resolveActor ?? noActor))` → `app.doc("/api/openapi.json", { openapi: "3.0.0", info: { title: "AERIS API", version: "1" } })` → `registerRoutes`. `index.ts` pasa `db: createDb(pool)`. `health.test.ts` pasa un `db` ficticio.

`handleError`: `DomainError` → su estado y cuerpo; `isMinAdminViolation` → 409 `LastAdmin`; `HTTPException` → su estado con `{ error: "BadRequest", message: "Petición no válida." }`; el resto → 500 `{ error: "InternalError" }` registrando solo `name` y ruta.

`GET /api/openapi.json` es público (solo describe el contrato, sin datos).

## Barrera de privacidad

`eslint.config.js`, `no-restricted-imports` con `patterns[].regex`:

| Patrón | Regex | Prohibido en |
| --- | --- | --- |
| esquema privado | `(^\|/)schema/private(\.js\|\.ts)?$` | todo salvo `packages/db/src/private/**`, `packages/db/src/testing/**`, `**/*.test.ts`, `apps/server/test/**` |
| repositorios privados | `^@aeris/db/private(/\|$)`, `(^\|/)private/[^/]*$`, `(^\|/)private(\.js)?$` | lo anterior y además permitido en `apps/server/src/{practice,clinical-cases,me}/**` |

En flat config el último bloque que define la regla sustituye sus opciones: un bloque general (ambos patrones, con `ignores`) y otro para las tres carpetas (solo el patrón de esquema).

`apps/server/test/architecture.test.ts` (unitario) tiene dos partes:

1. **Escáner propio**, independiente de ESLint: exporta y prueba `findPrivateImports(files: { path: string; source: string }[]): string[]` sobre `from "…"`, `import("…")` e `import "…"`; recorre `apps/*/src` y `packages/*/src` y exige lista vacía; con ficheros ficticios infractores (import estático y dinámico, desde `tracking`) exige que los detecte; y comprueba que `@aeris/db` no exporta ninguna tabla de `schema/private.ts`.
2. **La regla de ESLint**, `describe("eslint")`: `new ESLint({ cwd: <raíz del repo> }).lintText(código, { filePath })` con la configuración real; solo cuentan los mensajes con `ruleId === "no-restricted-imports"`:

| `filePath` | Importa | Mensajes |
| --- | --- | --- |
| `apps/server/src/tracking/x.ts` | `@aeris/db/private` | ≥ 1 error |
| `apps/server/src/practice/x.ts` | `@aeris/db/private` | ninguno |
| `apps/server/src/practice/x.ts` | `../../../../packages/db/src/schema/private.js` | ≥ 1 error |

## Pruebas de rutas (`apps/server/test/`)

- `support/actors.ts`: `testResolver(actors: Record<string, Actor>): ActorResolver` (lee la cabecera `x-test-actor`) y constructores de actor.
- `support/fixtures.ts`: sobre un esquema temporal (`withTempSchema` + `runMigrations`), crea un hospital con `insertHospitalWithAdmins` (2 admins), tutor, **dos residentes** (el titular y un segundo residente sin datos privados), módulo, N ≥ 4 preguntas con versión y 2 versiones de caso clínico; y datos privados del titular, con todos los instantes fijados explícitamente (nunca `now()`). Exporta `Fixture.setPrivateState(state: "a" | "b")`, que deja **solo las tablas privadas** del titular en uno de dos estados (es repetible en ambos sentidos):

| Dato | Estado `a` | Estado `b` |
| --- | --- | --- |
| `question_answer` (3 confirmadas) | `selected='A'`, `is_correct=true` | `selected='B'`, `is_correct=false` |
| `question_mark` | 2 filas, `favorite` y `doubtful` a `true` | 3 filas, ambas a `false` |
| `attempt` + `attempt_item` | 1 entregado, `score` 7.3, `correct_count` 7, `config` con `SENTINEL_CONFIG_Z`, `selected='A'` | 2 entregados, `score` 4.1, `correct_count` 4, `config` con `SENTINEL_CONFIG_W`, `selected='B'` |
| `case_decision` | 1 fila, `SENTINEL_DECISION_Z` | 2 filas, `SENTINEL_DECISION_W` |
| `study_cursor` | pregunta 1 | pregunta 2 |
| instantes privados | 2026-01-15 | 2026-02-20 |

  `question_confirmation`, contenido y membresías **no cambian** (el avance sí es visible).
- `support/inventory.ts`: `checkRoutes(app): Promise<string[]>` devuelve las faltas:
  1. cada `(método, ruta)` de `app.routes` bajo `/api` (`:id` ↔ `{id}`) está en `PUBLIC_ROUTES` o es una operación del OpenAPI con `x-auth` y `x-audience` válidos;
  2. una operación con `x-auth: "public"` que no esté en `PUBLIC_ROUTES` es falta;
  3. un registro `ALL` bajo `/api` distinto del middleware `/api/*` es falta (incluye un `router.use("*")` dentro de un módulo);
  4. cada ruta protegida, llamada sin actor (parámetros sustituidos por un uuid), responde 401.
- `routes.test.ts` (unitario): `checkRoutes(createApp(fakes))` vacío; con rutas añadidas sin declarar (`app.get`, `createRoute` sin `defineRoute`, `hide: true`) no vacío; una ruta declarada sin actor → 401 aunque lleve cabeceras `x-test-actor`, `x-actor`, `authorization` o `cookie`.
- `authorize.test.ts` (unitario): rutas de prueba con `testResolver` y un cargador de recurso en memoria: pendiente/rechazado/suspendido → 403, otro hospital → 404, rol → 403, propietario ajeno → 404, sin hospital → 409, `platform_admin` sin membresía → 403, validación inválida sin actor → 401, y **petición autorizada sin `Content-Type`** a una ruta cuyo cuerpo tiene un campo obligatorio y no declara `required` → 422 `ValidationError` (el campo obligatorio importa: con un esquema de campos opcionales, `{}` sería válido).
- `support/privacy.ts` y `privacy.int.test.ts`:

```ts
export type Probe = { params?: Record<string, string>; query?: Record<string, string>; body?: unknown };
export const PROBES: Record<string /* "GET /api/x/{id}" */, (f: Fixture) => Probe>; // cada módulo añade las suyas
export const ALLOWED_KEYS: Record<string, string[]>; // excepciones justificadas por ruta (p. ej. `correct` en el banco); vacío en 0b
export function checkPrivacy(app: OpenAPIHono, i: { fixture: Fixture; probes: typeof PROBES;
  allowedKeys: typeof ALLOWED_KEYS }): Promise<string[]>;
```

Recorre **todas** las operaciones del OpenAPI como los cinco que no son el titular: tutor, admin, **segundo residente**, `platform_admin` sin membresía ni hospital (`platform`) y `platform_admin` sin membresía con el hospital de la fixture elegido (`platformView`, #27). La práctica es privada también frente a otros residentes (usan `ranking.read` o `module.read`).

```ts
/** Únicas operaciones de hospital en las que la consulta de plataforma puede tener éxito. */
export const PLATFORM_READ_OPERATIONS: readonly string[] = [
  "GET /api/courses",
  "GET /api/courses/{courseId}/students",
  "GET /api/courses/{courseId}/invitations",
  "GET /api/dashboard/admin", // #33
];
```

La lista se escribe a mano: **no** se calcula a partir de `PLATFORM_READS`, para que abrir una acción por error haga fallar la prueba. La fixture crea la cuenta `plataforma@fixture.example` y la usan los dos actores de plataforma (`platformViewActor(hospitalId, accountId)` en `support/actors.ts`).

Faltas, cada una como `"<regla> <quién> <MÉTODO> <ruta>"`:

| Regla | Falta |
| --- | --- |
| `sentinel` | la respuesta de cualquier ruta contiene un centinela (`SENTINEL_*`) |
| `private-key` | en audiencia distinta de `self`, el JSON tiene una clave `selected`, `isCorrect`, `correct`, `favorite`, `doubtful`, `score`, `decision`, `answers` o que empiece por `attempt` (salvo las de `ALLOWED_KEYS`, cada una con su motivo en un comentario), o el número 7.3 o 4.1 como valor |
| `platform` | en una ruta con acción de ámbito hospital, `platform` obtiene algo distinto de 403/404; o `platformView` lo obtiene en una operación que no está en `PLATFORM_READ_OPERATIONS` (#27) |
| `platform-read` | `platformView` no obtiene 2xx en una operación de `PLATFORM_READ_OPERATIONS` que existe en la aplicación (#27) |
| `no-probe` | ruta con parámetros, cuerpo o método distinto de GET sin sonda |
| `ineffective-probe` | ruta `staff` en la que ni tutor ni admin obtienen 2xx |
| `differential` | (**prueba diferencial**) la respuesta de una ruta GET cambia al cambiar solo los datos privados del titular |

**Prueba diferencial**, que no depende de cómo se llamen las claves: `setPrivateState("a")` → sondas de todas las operaciones GET con los cinco llamantes → `setPrivateState("b")` → las mismas sondas → `setPrivateState("a")`. Estado HTTP y cuerpo deben ser idénticos (JSON comparado en profundidad; el resto, como texto). Única normalización: una cadena ISO 8601 cuyo instante cae entre el inicio y el fin del recorrido (±5 s) se sustituye por `"<now>"`. Se aplica a **todas** las audiencias, también `self` (la respuesta `self` de quien no es el titular no puede depender de sus datos), y `ALLOWED_KEYS` no la desactiva. Las demás reglas se comprueban en los dos estados.

El test la ejecuta sobre la aplicación real (con el `db` del esquema temporal) y, para demostrar que detecta, sobre una aplicación con rutas de prueba que filtran a propósito, una por regla. Obligatorias para `differential`: (1) una ruta `staff` que devuelve un agregado con **nombre inocuo**, `{ successRate }`, calculado sobre `question_answer.is_correct` del titular; (2) una ruta `self` que devuelve ese mismo agregado a cualquiera (la detecta el segundo residente). El test exige la falta esperada de cada ruta infractora. Para #27 añade una ruta `GET /api/leak/unlisted` con acción `module.read` que responde 200 (falta `platform platformView …`) y exige también `platform platformView GET /api/leak/platform`. `platform-read` solo se evalúa sobre operaciones listadas presentes en el OpenAPI.

## Tests por criterio

| CA | Test | Tipo |
| --- | --- | --- |
| CA-REG-01 | `packages/shared/src/dates.test.ts`: `endOfDayMadrid("2026-03-29")` = `21:59:59.999Z`, `("2026-10-25")` = `22:59:59.999Z`, `daysBetween` sobre ambos cambios, `2026-12-31T22:30Z` → 2026, `23:30Z` → 2027 | unit |
| CA-REG-02 | `pace.test.ts`, `describe("cliente")` | unit |
| CA-REG-03 | `pace.test.ts`, `describe("bordes")` | unit |
| CA-REG-04 | `apps/server/test/progress.int.test.ts` (secuencial y concurrente) | int |
| CA-REG-05 | `architecture.test.ts`, `privacy.int.test.ts`, `packages/db/src/private/index.test.ts` (`asOwner`) | unit + int |
| CA-REG-06 | `packages/shared/src/permissions.test.ts` (matriz completa), `apps/server/test/authorize.test.ts` | unit |
| CA-REG-07 | `grading.test.ts` | unit |
| CA-REG-08 | `ranking.test.ts` | unit |
| CA-REG-09 | `apps/server/test/admins.int.test.ts` | int |
| CA-REG-09, 10 | `apps/server/test/last-admin.concurrent.int.test.ts` (ver abajo) | int |
| CA-REG-11 | `permissions.test.ts`, `authorize.test.ts`, `privacy.int.test.ts` | unit + int |
| CA-REG-12, 13 | `apps/server/test/retired.int.test.ts` | int |
| CA-REG-14 | `ranking.test.ts`, `describe("formato")` | unit |
| CA-REG-15 | `apps/server/test/routes.test.ts` | unit |
| RF-REG-05 | `packages/shared/src/course.test.ts` | unit |
| CA-REG-11, 16 (#27) | `permissions.test.ts`, `describe("consulta de plataforma")`: `PLATFORM_READS` igual a la lista literal; la matriz de **todas** las acciones con `platformView` sin membresía (`allow` solo las de la lista y las de plataforma); otro hospital → `not_found`; sin `platformView` → `forbidden`; `readScope` y `managedCourseIds` | unit |
| CA-REG-16 (#27) | `routes.test.ts`: `defineRoute` con `post` y `course.read` o `module.read` lanza | unit |

### `last-admin.concurrent.int.test.ts`

Dos conexiones distintas, 20 rondas por caso. En cada ronda ambas hacen `BEGIN`, esperan una a la otra (barrera **antes** de `assertNotLastAdmin`, nunca después: con el bloqueo sería un interbloqueo del test), llaman a `assertNotLastAdmin`, esperan unos 50 ms, hacen el `UPDATE` y confirman. Tras cada ronda se restaura el estado.

1. **Un solo administrador** (CA-REG-10): dos peticiones intentan quitarlo; ninguna lo consigue y sigue activo.
2. **Dos administradores que se quitan mutuamente**: exactamente una transacción confirma; la otra rechaza con `DomainError("LastAdmin")` **lanzado por `assertNotLastAdmin`**, no con un `23514` del disparador; queda un admin activo. Es el caso que falla si falta `FOR UPDATE`.

## Historial de cambios

- 2027-01-01 — Acción `case.read`, incluida en `PLATFORM_READS` ([clinical-cases](../clinical-cases/design.md)) (#43)
- 2027-01-01 — Acción `question.read`, incluida en `PLATFORM_READS` ([question-bank](../question-bank/design.md)) (#38)
- 2026-12-30 — Acción `image.upload` (#30)
- 2026-12-31 — Acciones `dashboard.*`, `dashboard.admin` en `PLATFORM_READS`, `effectiveTutorCourses` exportada, `addDays` y regla `last-access` del test de privacidad ([dashboard](../dashboard/design.md)) (#33)
- 2026-12-30 — `PLATFORM_READS`, `Actor.platformView`, `readScope`, acción `course.read`, guarda de `defineRoute` y prueba de privacidad con la consulta de plataforma (#27)
- 2026-12-30 — Acciones `course.list`, `course.manage` y `enrollment.create` (#20)
- 2026-12-29 — Actor con inscripciones y `isAdmin`, alcance por curso e itinerario, `canInvite`, curso actual sobre cursos como datos; sin `approve`/`reject` (#13)
- 2026-12-29 — Revisión del arquitecto: cursos como tutor efectivos, contenido de `resource.courseIds` y escrituras siempre con recurso (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — RBAC (Q10), `assertNotLastAdmin` (Q11), `formatPoints` (Q13), retiradas (Q14) (#2)
- 2026-12-29 — Diseño de 0b: contratos de `shared`, `assertNotLastAdmin` pasa a `packages/db`, actor inyectable, declaración de rutas y OpenAPI, barrera sobre `schema/private.ts`, inventario y test de privacidad por sondas (#9)
- 2026-12-29 — Revisión del arquitecto: prueba diferencial y segundo residente, concurrencia con dos admins, pruebas de la regla de ESLint, `body.required` forzado, `/api/health` antes del actor (#9)

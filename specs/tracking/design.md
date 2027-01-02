# Diseño técnico · Progreso y seguimiento

Requisitos: [README](README.md) · Reglas: [rules-engine](../rules-engine/design.md) · Módulos: [modules](../modules/design.md) · Estudio: [practice](../practice/design.md) · Inicio: [dashboard](../dashboard/design.md)

Sin migraciones, sin cambios de esquema, sin dependencias npm nuevas y sin cambios en `PERMISSIONS` (`progress.read` y `tracking.read` ya existen; `tracking.read` ya está en `PLATFORM_READS`). Una sola PR.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/tracking.schema.ts` | contratos Zod |
| crear | `packages/shared/src/tracking.ts` | cálculo puro |
| modificar | `packages/shared/src/modules.ts` | extraer `isAssigned` |
| modificar | `packages/shared/src/{dashboard.schema,dashboard,index}.ts` | `progress`, `residentsAtRisk`, `TutorActivity`; reexportar |
| crear | `packages/db/src/tracking.ts` (exportar en `index.ts`) | dos consultas agregadas |
| modificar | `packages/db/src/dashboard.ts` | `tutorDashboard` devuelve `TutorActivity` |
| crear | `apps/server/src/tracking/{tracking.routes,tracking.service}.ts` | API y reglas |
| modificar | `apps/server/src/dashboard/dashboard.service.ts` | `tutorDashboardFor` suma avance y atención |
| modificar | `apps/server/src/routes.ts` | `app.route("/api", trackingRoutes(deps))` |
| crear | `apps/web/src/hooks/use-tracking.ts` | consultas |
| crear | `apps/web/src/routes/{mi-progreso,seguimiento}.tsx` | pantallas |
| crear | `apps/web/src/components/tracking/{StateLabel,ProgressCard,TrackingCard}.tsx` | piezas |
| modificar | `apps/web/src/routes/modulos/study.tsx` | `?desde=pendiente` |
| modificar | `apps/web/src/components/dashboard/{Stat,TutorPanel,ResidentPanel,Dashboard}.tsx` | cifras de Inicio |
| modificar | `apps/web/src/main.tsx`, `components/layout/nav-items.ts` | rutas, menú y migas |
| crear | `packages/shared/src/tracking.test.ts`, `apps/server/test/{tracking,tracking.scope}.int.test.ts`, `e2e/tracking.spec.ts` | pruebas |
| modificar | `apps/server/test/support/{privacy,fixtures}.ts`, `apps/server/test/dashboard.int.test.ts`, `packages/shared/src/dashboard.test.ts`, `apps/web/src/components/layout/nav-items.test.ts`, `e2e/{dashboard,layout}.spec.ts`, `e2e/support/db.ts` | sondas, fixture y pruebas existentes |

## Modelo de datos

Sin cambios. Solo se leen `membership`, `enrollment`, `course`, `module`, `module_course`, `module_resident`, `question` y `question_confirmation`. Nunca `schema/private.ts` ni `db/src/private`.

## Contratos (`shared/tracking.schema.ts`)

```ts
export const trackingStateSchema = z.enum(["completed", "on_track", "behind", "overdue", "no_pace"]); // = PaceState
const count = z.number().int().nonnegative();
const figures = {
  moduleId: z.uuid(), moduleName: z.string(), courseName: z.string(),
  startDate: z.string().nullable(), dueDate: z.string().nullable(),
  done: count, total: count, percent: count, state: trackingStateSchema,
  missingForPace: count, missingToComplete: count,
};
export const progressRowSchema = z.strictObject({ ...figures, itineraryName: z.string() });
export const progressResponseSchema = z.strictObject({ rows: z.array(progressRowSchema) });
export const trackingRowSchema = z.strictObject({ membershipId: z.uuid(), alias: z.string(), ...figures });
export const trackingResponseSchema = z.strictObject({
  rows: z.array(trackingRowSchema),                                   // tras filtrar
  modules: z.array(z.strictObject({ moduleId: z.uuid(), moduleName: z.string() })),   // antes de filtrar
  residents: z.array(z.strictObject({ membershipId: z.uuid(), alias: z.string() })),  // antes de filtrar
});
export const trackingQuerySchema = z.object({
  moduleId: z.uuid().optional(), membershipId: z.uuid().optional(),
  onlyBehind: z.enum(["true", "false"]).optional(),
});
```

Tipos con `z.infer`: `ProgressRow`, `ProgressResponse`, `TrackingRow`, `TrackingResponse`, `TrackingQuery`.

## Cálculo puro (`shared`)

### `modules.ts`

La condición de asignación de `moduleAccess` pasa a una función exportada que `moduleAccess` usa (sin cambiar su resultado):

```ts
/** Publicado, con alguna inscripción de residente y: su curso, asignación individual o empezado. */
export function isAssigned(
  module: Pick<ModuleTarget, "published" | "courseIds" | "residentIds">,
  resident: { membershipId: string; courseIds: readonly string[] /* actuales, como residente */ },
  started: boolean,
): boolean;
```

### `tracking.ts`

```ts
export type Figures = Pick<TrackingRow, "done" | "total" | "percent" | "state" | "missingForPace" | "missingToComplete">;
export function figuresOf(input: { done: number; total: number; startDate: string | null;
  dueDate: string | null; today: string }): Figures;          // paceState + progressPercent; sin `expected`

export type TrackedModule = { id: string; name: string; itineraryId: string; startDate: string | null;
  dueDate: string | null; published: boolean; mandatory: boolean;
  courseIds: readonly string[]; residentIds: readonly string[]; total: number };
export type TrackedResident = { membershipId: string; alias: string;
  courses: readonly { itineraryId: string; courseId: string; courseName: string }[] }; // residente, curso actual
export type ConfirmationCount = { membershipId: string; moduleId: string; done: number };

export function buildTrackingRows(input: {
  modules: readonly TrackedModule[];       // en orden de catálogo
  residents: readonly TrackedResident[];   // solo membresías activas
  counts: readonly ConfirmationCount[];    // presencia = empezado, aunque `done` sea 0
  courseIds: readonly string[] | null;     // `null`: todo el hospital
  today: string;
}): TrackingRow[];
export const isBehind: (state: PaceState) => boolean;          // behind | overdue
export function filterTracking(rows: readonly TrackingRow[], query: TrackingQuery): TrackingRow[];
export function trackingOptions(rows: readonly TrackingRow[]): Pick<TrackingResponse, "modules" | "residents">;
export function trackingSummary(rows: readonly TrackingRow[]):
  { progress: { done: number; total: number }; residentsAtRisk: number };
export function nextToStudy(rows: readonly ProgressRow[]): ProgressRow | null;
export function nextDue(rows: readonly ProgressRow[]): ProgressRow | null;
export const STATE_LABELS: Record<PaceState, string>;
// completed «Completado», on_track «Al día», behind «Con retraso», overdue «Fuera de plazo», no_pace «Sin ritmo»
```

`buildTrackingRows`, por cada módulo `published && mandatory` y cada residente:

1. Curso de la fila = el del residente cuyo `itineraryId` es el del módulo. Sin él, no hay fila (un residente en dos itinerarios no se mezcla).
2. `isAssigned(module, { membershipId, courseIds: todos sus cursos }, hay entrada en counts)`.
3. Si `courseIds !== null`, el curso de la fila debe estar en él (CA-SEG-12).
4. `courseName` = el del curso de la fila; `done` = el de `counts` o 0.

Orden: alias (`localeCompare(..., "es")`) y, dentro, orden de catálogo.

`trackingOptions`: residentes distintos (orden por alias) y módulos distintos (orden por nombre, `localeCompare(..., "es")`) de las filas **sin filtrar**.

`nextToStudy`: filas con `total > 0` y `state !== "completed"`; la de `dueDate` más antigua, `null` al final; a igualdad, la primera en el orden recibido.
`nextDue`: filas con `total > 0`, `dueDate !== null` y `state` distinto de `completed` y `overdue`; la de `dueDate` menor. No necesita «hoy».

## Repositorio (`packages/db/src/tracking.ts`)

```ts
type Db = NodePgDatabase | Tx;
/** Membresías `active` con inscripción `resident`, una fila por inscripción. Sin nombre ni correo. */
export function listTrackedResidents(db: Db, hospitalId: string):
  Promise<{ membershipId: string; alias: string; courseId: string /* guardado */; joinDate: string | null }[]>;
/** Una fila por residente y módulo empezado; `done` cuenta solo preguntas vigentes. */
export function countConfirmationsByMembershipModule(db: Db, hospitalId: string):
  Promise<{ membershipId: string; moduleId: string; done: number }[]>;
```

La segunda es **una** consulta: `question_confirmation` ⨝ `question` (por `hospital_id` e id), `count(*) filter (where question.retired_at is null)`, `group by membership_id, module_id`. No une `enrollment`, así que no puede duplicar.

## Servidor (`apps/server/src/tracking/`)

```ts
export type TrackingDeps = Pick<AppDeps, "db"> & { now: () => Date };
export function myProgress(deps: TrackingDeps, actor: Actor): Promise<ProgressResponse>;
export function hospitalRows(deps: TrackingDeps, hospitalId: string, courseIds: readonly string[] | null): Promise<TrackingRow[]>;
export function getTracking(deps: TrackingDeps, actor: Actor, query: TrackingQuery): Promise<TrackingResponse>;
export function trackingRoutes(deps: AppDeps): OpenAPIHono;
```

- `today = madridToday(deps.now())` (`app.now` inyectable).
- `myProgress`: `membershipOf(actor)`; `startedModules` → `listAccessibleModules` y quedarse con `access.asResident`; totales con `countQuestions`; `done` = valor de `startedModules` o 0; `itineraryName` del módulo; `courseName` = curso actual de residente en ese itinerario (`""` si no tiene). Orden de catálogo. Incluye obligatorios y no obligatorios.
- `hospitalRows`: `listModuleRecords`, `listModuleRecipients`, `countQuestions`, `findCourses`, `listTrackedResidents` (curso actual con `currentCourseId`) y `countConfirmationsByMembershipModule`; llama a `buildTrackingRows`. Número fijo de consultas.
- `getTracking`: `readerOf(actor)`; `courseIds = asAdmin ? null : tutorScope(actor).courseIds`; `rows = hospitalRows(...)`; responde `{ rows: filterTracking(rows, query), ...trackingOptions(rows) }`. Un `moduleId` o `membershipId` fuera del alcance da `rows: []` (200), no 404.

| Método y ruta | `auth` · audiencia | 200 | Errores |
| --- | --- | --- | --- |
| `GET /api/progress` | `progress.read` · `self` | `progressResponseSchema` | 401; 403 `Forbidden`/`ProfileNotActive`; 409 `NoActiveHospital` |
| `GET /api/tracking` | `tracking.read` · `staff` | `trackingResponseSchema` | los mismos; 422 `ValidationError` |

Rutas con `defineRoute`. Quien no es residente recibe `{ rows: [] }` en `/api/progress`.

### Inicio del tutor

`dashboard.schema.ts` añade a `tutorDashboardSchema`: `progress: z.strictObject({ done: count, total: count })` y `residentsAtRisk: count`. `export type TutorActivity = Omit<TutorDashboard, "progress" | "residentsAtRisk">`: es lo que devuelven `summarizeTutor` y el repositorio `tutorDashboard`. Con logros (#46) en `main`, `TutorActivity` omite además `achievementsToReview`, que suma el servicio ([Convivencia con logros](#convivencia-con-logros-46)).

`tutorDashboardFor` = `{ ...tutorDashboard(...), ...trackingSummary(await hospitalRows(deps, hospitalId, courseIds)) }`, con `courseIds = tutorScope(actor).courseIds` aunque también sea administrador.

## Web

- `hooks/use-tracking.ts`: `useProgress(scope)` → `["progress", scope]`; `useTracking(scope, filters)` → `["tracking", scope, filters]`, con `placeholderData: keepPreviousData`. Ambas `retry: false`. `scope = cacheScope(me)`.
- `StateLabel({ state })`: texto de `STATE_LABELS`; `text-danger` si `isBehind`, `text-primary` en `completed` y `on_track`, `text-muted` en `no_pace`.
- Las listas son tarjetas (`<ul>` / `<li>`, clase `card` de `dashboard/Stat.tsx`), no tablas; solo design tokens. Fechas `dd/mm/aaaa`; sin fecha, «Sin fecha».

### `/mi-progreso` (`progressRoute`, hija de `campusRoute`)

`<h1>Mi progreso</h1>`. Una `ProgressCard` por fila: `<h2>` nombre del módulo · «{itinerario} · {curso}» (con `courseName === ""`, solo «{itinerario}», sin separador) · «{percent} %» · «{done} hechas · {missingToComplete} pendientes» · `StateLabel` · si `state === "behind"`, «Faltan {missingForPace} para el ritmo» · «Inicio: {fecha}» · «Fecha límite: {fecha}» · si `total > 0`, enlace «Retomar» a `/modulos/$moduleId/estudio?desde=pendiente`. Sin filas: «No tienes módulos asignados». Cargando y error como `Pending`.

Si al incorporar `main` existe la ruta `/simulacros`, bajo el título va el enlace «Historial de simulacros»; si no existe, no se añade nada.

### `/seguimiento` (`trackingRoute`)

`<h1>Seguimiento</h1>` y «El cumplimiento se mide por preguntas realizadas, independientemente de los aciertos.» Filtros: `<select aria-label="Módulo">` («Todos los módulos»), `<select aria-label="Residente">` («Todos los residentes») y casilla «Solo retrasos». Una `TrackingCard` por fila: `<h2>` alias · «{curso} · {módulo}» · «Fecha límite: {fecha}» · «{done} hechas · {missingToComplete} pendientes» · «{percent} %» · `StateLabel` · «Faltan {n} para el ritmo» si `behind`.

- `residents.length === 0`: «Sin residentes activos» y «El seguimiento aparece cuando un residente aprobado tiene un módulo asignado.» (sin filtros).
- Con residentes y `rows` vacío: «Ninguna fila con estos filtros».
- Al pie (texto del cliente): «Con ambas fechas configuradas, se compara el número de preguntas hechas con el ritmo previsto para el trimestre. Los resultados de los simulacros son privados.»

### Estudio (`study.tsx`)

```ts
validateSearch: (search: Record<string, unknown>): { desde?: "pendiente" } =>
  search.desde === "pendiente" ? { desde: "pendiente" } : {},
```

La posición inicial pasa a ser `desde === "pendiente" ? (firstPending(state.data.items) ?? state.data.resumeQuestionId) : state.data.resumeQuestionId`. Abrir no guarda el cursor. Sin cambios en la API de estudio ni en el enlace de la ficha.

### Inicio

- `Stat.value`: `number | string`.
- `TutorPanel`: antes de `ComingSoon`, `Block` «Avance» con `Stat` «Preguntas hechas» = `"{done} / {total}"` y `Block` «Atención» con `Stat` «Residentes con retraso o fuera de plazo». Bloques «Próximamente»: «Preguntas confirmadas», «Fechas límite», «Logros por validar».
- `ResidentPanel({ scope })` (`Dashboard` le pasa `scope`), con `useProgress`:
  - `Block` «Continuar estudiando»: nombre de `nextToStudy` y enlace «Retomar»; si es `null`, «No tienes módulos pendientes».
  - `Block` «Mis módulos»: lista «{módulo}», «{percent} %», `StateLabel`, y enlace «Ver mi progreso»; sin filas, «No tienes módulos asignados».
  - `Block` «Fecha límite»: «{módulo} · {fecha}» de `nextDue`; si es `null`, «Sin fechas límite próximas».
  - Mientras `useProgress` no tiene datos (cargando o error), cada uno de los tres bloques lleva su título y, dentro, `<Pending error={progress.error} />`. Los textos de vacío solo salen con respuesta.
  - `ComingSoon`: «Mi actividad», «Puntos», «Ranking», «Logros».

### Convivencia con logros (#46)

La PR #49 toca el mismo panel, esquema y specs de `dashboard`. Lo descrito arriba y en [dashboard](../dashboard/design.md) es sin logros; al incorporar `main` se mira si ya están:

| | Sin logros en `main` | Con logros en `main` |
| --- | --- | --- |
| Claves del panel del tutor | `activeResidents7Days`, `courses`, `pendingInvitations`, `progress`, `residentsAtRisk` | las mismas y `achievementsToReview` |
| `TutorActivity` | `Omit<TutorDashboard, "progress" \| "residentsAtRisk">` | omite además `achievementsToReview` |
| `tutorDashboardFor` | actividad + `trackingSummary` | actividad + `trackingSummary` + `achievementsToReview` |
| `TutorPanel` · «Próximamente» | «Preguntas confirmadas», «Fechas límite», «Logros por validar» | «Preguntas confirmadas», «Fechas límite» (se conserva `ReviewBlock`) |
| `ResidentPanel` · «Próximamente» | «Mi actividad», «Puntos», «Ranking», «Logros» | «Mi actividad», «Puntos», «Ranking» (se conserva el bloque «Logros» con sus cifras) |

Si logros llega primero, esta pieza conserva lo suyo (cifras, bloques y pruebas) y añade lo de progreso; las expectativas de `e2e/dashboard.spec.ts` y `dashboard.int.test.ts` son las de la segunda columna.

### Menú y migas

`nav-items.ts`: `to` de `progress` = `/mi-progreso` y de `tracking` = `/seguimiento` (ampliar la unión de `NavItem.to`); `sectionTitle` devuelve «Mi progreso» y «Seguimiento».

## Errores

Sin errores de dominio propios.

## Seguridad y privacidad

- Permiso en el servidor en cada ruta; hospital y membresía salen del actor.
- `/api/progress` no admite parámetros: solo el propio.
- Respuestas construidas campo a campo y `strictObject`; sin nombres, correos ni datos privados.
- `apps/server/src/tracking/` no puede importar `@aeris/db/private` (ESLint y `architecture.test.ts` ya lo impiden).
- `test/support/privacy.ts`: sondas `"GET /api/progress"` y `"GET /api/tracking"`, ambas vacías (`() => ({})`, **sin `prepare`**); `PLATFORM_READ_OPERATIONS` añade `"GET /api/tracking"`.
- `test/support/fixtures.ts`: el módulo de la fixture, que ya se publica, pasa a crearse además obligatorio (`.set({ published: true, mandatory: true })`), para que el seguimiento tenga filas. No puede hacerlo la sonda: la prueba diferencial compara dos barridos de lecturas y cambiar el módulo a mitad del primero daría fallos `differential` en `GET /api/modules/{id}` y `GET /api/dashboard/tutor`.

## Tests por criterio de aceptación

Entre comillas, el texto que debe contener el nombre. Datos ficticios sembrados por test y `now` inyectado.

| CA | Test | Tipo |
| --- | --- | --- |
| 01, 02, 03 | `shared/tracking.test.ts` («escenario del cliente»); `tracking.int.test.ts` («escenario del cliente», 300 preguntas; «medianoche de Madrid»: a las 23:30 UTC ya es el día siguiente) | unit + BD |
| 04 | `tracking.scope.int.test.ts` («sin campos privados»); `privacy.int.test.ts` | BD |
| 05 | `tracking.scope.int.test.ts` («permisos») | BD |
| 06 | `tracking.scope.int.test.ts` («docentes sin fila») | BD |
| 07 | `tracking.test.ts` y `tracking.scope.int.test.ts` («solo retrasos») | unit + BD |
| 08 | `tracking.scope.int.test.ts` («sin residentes»); `e2e` («vacío:», administrador del Hospital de Prueba) | BD + Playwright |
| 09, 10 | `tracking.int.test.ts` («retiradas») | BD |
| 11 | `tracking.scope.int.test.ts` («dos hospitales») | BD |
| 12 | `tracking.scope.int.test.ts` («alcance del tutor») | BD |
| 13 | `e2e/tracking.spec.ts` («retomar:») | Playwright |
| 14 | `tracking.test.ts` («avance y atención»); `dashboard.int.test.ts` («avance y atención»: coinciden con `/api/tracking`) ; `e2e` («tutor:») | unit + BD + Playwright |
| 15 | `tracking.scope.int.test.ts` («consulta de plataforma»: misma respuesta que el administrador; y, con `listOperations(app)` de `support/inventory.ts`, las operaciones cuya ruta es `/api/tracking` o `/api/progress` son exactamente `GET /api/progress` y `GET /api/tracking`); `e2e` («plataforma:») | BD + Playwright |
| 16 | `tracking.scope.int.test.ts` («no obligatorio»); `e2e` («no obligatorio:») | BD + Playwright |
| 17 | `e2e/tracking.spec.ts` («390:»: Mi progreso, Seguimiento, Inicio de residente y de tutor) | Playwright |
| 18 | `tracking.test.ts` («continuar y fecha límite»); `e2e` («residente:») | unit + Playwright |

### e2e (`e2e/tracking.spec.ts`)

Cuentas `uniqueEmail` con `addValmeMember`/`addMember`, `ownIp()`, módulos propios con nombre único y sin esperar cifras globales. `addModule` admite además `mandatory?: boolean`.

## Historial de cambios

- 2027-01-02 — Revisión del arquitecto: módulo obligatorio en la fixture y sondas sin `prepare`, convivencia con logros, «Mi progreso» sin curso, Inicio del residente mientras carga y comprobación de rutas solo `GET` (#48)
- 2027-01-01 — Diseño completo: contratos, cálculo compartido, «Retomar» y cifras de Inicio; se retira `resumeQuestionId` de la fila y el filtro `profileId` pasa a `membershipId` (#48)
- 2026-12-29 — Inscripciones y alcance del tutor (#13)
- 2026-12-26 — `membership_id` (Q9), retiradas fuera de numerador y total (Q14) (#2)
- 2026-12-25 — Creado (#2)

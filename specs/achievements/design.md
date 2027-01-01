# Diseño técnico · Logros

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Justificantes: [files](../files/design.md) · Reglas: [rules-engine](../rules-engine/design.md)

Sin dependencias npm nuevas. **Una sola PR.** Una migración. Sin acciones de permiso nuevas.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/achievements.schema.ts` | contratos |
| crear | `packages/shared/src/achievements.ts` (+ `.test.ts`) | `achievementYear`, `inReviewScope` |
| modificar | `packages/shared/src/{index,errors,dashboard,dashboard.schema}.ts` | exportar, códigos, cifra de los paneles |
| modificar | `packages/db/src/schema/achievements.ts` | `revision` y unicidad de `file_id` |
| crear | `packages/db/migrations/NNNN_achievement_revision.sql` y `meta/` | migración |
| crear | `packages/db/src/achievements.ts` (exportar en `index.ts`) | repositorio |
| crear | `apps/server/src/achievements/{achievements.routes,achievements.service}.ts` | API |
| modificar | `apps/server/src/routes.ts` | una línea: `app.route("/api", achievementRoutes(deps))` |
| modificar | `apps/server/src/courses/courses.service.ts`, `files/files.service.ts` | `residentCourseIds` compartida |
| modificar | `apps/server/src/dashboard/dashboard.service.ts` | cifra «Logros por validar» |
| crear | `apps/web/src/hooks/use-achievements.ts` | consultas |
| crear | `apps/web/src/routes/logros/{index,validacion}.tsx` | páginas |
| crear | `apps/web/src/components/achievements/{AchievementDialog,AchievementCard,ReturnDialog}.tsx`, `view.ts` (+ `.test.ts`) | componentes y lógica pura |
| modificar | `apps/web/src/main.tsx`, `components/layout/nav-items.ts` (+ `.test.ts`) | rutas y menú |
| modificar | `apps/web/src/components/dashboard/{AdminPanel,TutorPanel,ResidentPanel,Dashboard}.tsx` | paneles |
| modificar | `apps/web/src/components/files/{FileUploadField,ProofUpload}.tsx` | `onBusyChange` durante la subida |
| modificar/crear | `apps/server/test/…`, `e2e/…` | §Tests |

## Modelo de datos

La tabla `achievement` ya existe. Cambios:

- `revision integer not null default 1`: sube en 1 en cada edición y en cada revisión.
- `unique("achievement_hospital_id_file_id_uq").on(hospitalId, fileId)`: un fichero, un logro.

`npm run db:generate -- --name achievement_revision`; si `main` trae migraciones nuevas, regenerar ([lines](../plataforma/lines.md) §Migraciones entre líneas). No hay filas previas (ninguna ruta las creaba).

## `packages/shared`

### `achievements.schema.ts`

`Category` y la lista salen de `ranking.ts` (`AchievementCategory`, `ACHIEVEMENT_CATEGORIES`); no se duplican.

```ts
export const ACHIEVEMENT_STATUSES = ["pending", "validated", "returned"] as const;
export type AchievementStatus = (typeof ACHIEVEMENT_STATUSES)[number];
export const CATEGORY_LABELS: Record<AchievementCategory, string>;
// Publicación · Trabajo de investigación · Comunicación a congreso · Curso certificado · Sesión clínica · Otro mérito
export const STATUS_LABELS: Record<AchievementStatus, string>; // Pendiente · Validado · Devuelto
export const PROOF_VISIBILITY_NOTICE =
  "Los administradores del hospital y de la plataforma y los tutores de tu curso podrán ver el documento completo, con todo lo que figure en él.";
export const RETURN_COMMENT_REQUIRED = "Indica el motivo de la devolución."; // = ERRORS.CommentRequired.message

export const achievementInputSchema = z.strictObject({
  category: z.enum(ACHIEVEMENT_CATEGORIES, "Elige una categoría."),
  title: clean(1, 200, "Escribe el título (máximo 200 caracteres)."),
  doneOn: z.iso.date("Indica la fecha de realización.")
    .refine((d) => d >= "1900-01-01", "Indica la fecha de realización."),
  description: clean(0, 2000, "La descripción admite 2.000 caracteres como máximo."), // "" → se guarda null
  proofFileId: z.uuid("Adjunta el justificante."),
});
export const reviewInputSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("validate"), revision: z.number().int().positive() }),
  z.strictObject({ decision: z.literal("return"), revision: z.number().int().positive(),
    comment: clean(0, 1000, "El comentario admite 1.000 caracteres como máximo.") }),
]);
export const achievementIdSchema = z.object({ id: z.uuid() });
export const achievementYearSchema = z.object({ year: z.coerce.number().int().min(1900).max(9999).optional() });

const yearCount = z.strictObject({ year: z.number().int(), count: z.number().int().positive() });
export const achievementRowSchema = z.strictObject({
  id: z.uuid(), category: z.enum(ACHIEVEMENT_CATEGORIES), title: z.string(), doneOn: z.iso.date(),
  year: z.number().int(), description: z.string().nullable(), status: z.enum(ACHIEVEMENT_STATUSES),
  reviewComment: z.string().nullable(), proofFileId: z.uuid(), revision: z.number().int().positive(),
});
export const achievementStaffRowSchema = achievementRowSchema.extend({
  alias: z.string(),
  courseNames: z.array(z.string()), // cursos actuales como residente (puede haber dos itinerarios)
  canReview: z.boolean(),
});
export const myAchievementsSchema = z.strictObject({
  year: z.number().int(), years: z.array(z.number().int()),
  returnedOtherYears: z.array(yearCount), rows: z.array(achievementRowSchema),
});
export const achievementReviewListSchema = z.strictObject({
  year: z.number().int(), years: z.array(z.number().int()),
  pendingOtherYears: z.array(yearCount),
  counts: z.strictObject({ all: count, pending: count, validated: count, returned: count }),
  rows: z.array(achievementStaffRowSchema),
});
export const achievementSummarySchema = z.strictObject({
  year: z.number().int(), pending: count, returned: count, validated: count,
});
// `count = z.number().int().nonnegative()`. Tipos con z.infer: AchievementInput, ReviewInput,
// AchievementRow, AchievementStaffRow, MyAchievements, AchievementReviewList, AchievementSummary.
```

`years`: el año actual, el seleccionado y los que tienen logros (en el alcance de quien consulta), de mayor a menor. `returnedOtherYears` / `pendingOtherYears`: años distintos del seleccionado con cifra > 0, de mayor a menor.

### `achievements.ts` (puro)

```ts
export function achievementYear(doneOn: string): number; // Number(doneOn.slice(0, 4)): es un día, sin zona horaria
export type ReviewViewer = { membershipId: string | null; asAdmin: boolean; courseIds: readonly string[] };
export type ReviewOwner = { membershipId: string; status: MembershipStatus; courseIds: readonly string[] };
/** RF-LOG-09: única definición de la cola y de «Logros por validar». */
export function inReviewScope(owner: ReviewOwner, viewer: ReviewViewer): boolean;
// owner.status === "active" && owner.membershipId !== viewer.membershipId
// && (viewer.asAdmin || owner.courseIds.some((id) => viewer.courseIds.includes(id)))
```

### Errores (`errors.ts`)

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `FutureDate` | 422 | La fecha de realización no puede ser posterior a hoy. |
| `CommentRequired` | 422 | Indica el motivo de la devolución. |
| `ProofAlreadyUsed` | 409 | Ese justificante ya está en otro logro. Adjunta el fichero de nuevo. |
| `NotEditable` | 409 | Este logro ya no se puede modificar. |
| `AlreadyReviewed` | 409 | Este logro ya está validado. |
| `AchievementChanged` | 409 | El logro ha cambiado. Revísalo antes de decidir. |

### Paneles

- `adminDashboardSchema` y `tutorDashboardSchema` añaden `achievementsToReview: count`. `hospitalFiguresSchema` no cambia (las cifras de plataforma tampoco).
- `dashboard.ts`: `summarizeHospital` devuelve `Omit<AdminDashboard, "achievementsToReview">` (tipo exportado `HospitalActivity`), `toFigures` recibe `HospitalActivity` y `summarizeTutor` devuelve `Omit<TutorDashboard, "achievementsToReview">`. El repositorio de paneles usa esos tipos.

## Repositorio (`packages/db/src/achievements.ts`)

Todas las funciones filtran por `hospital_id`.

```ts
export type AchievementRecord = { id: string; hospitalId: string; membershipId: string;
  category: AchievementCategory; title: string; doneOn: string; description: string | null;
  fileId: string; status: AchievementStatus; reviewComment: string | null; revision: number };
export type AchievementValues = Pick<AchievementRecord, "category"|"title"|"doneOn"|"description"|"fileId">;
export type FileLinkError = "file_used" | "file_missing"; // 23505 de la unicidad · 23503 de achievement_file_id_fk

export function findAchievement(db, hospitalId: string, id: string): Promise<AchievementRecord | null>;
/** Todos los años; orden done_on desc, created_at desc, id desc. */
export function listAchievementsOf(db, hospitalId: string, membershipId: string): Promise<AchievementRecord[]>;
/** Todo el hospital con alias y estado de la membresía del titular; mismo orden.
 *  Con `status`, solo los de ese estado (la cifra de Inicio pide `pending`). */
export function listHospitalAchievements(db, hospitalId: string, status?: AchievementStatus):
  Promise<(AchievementRecord & { alias: string; memberStatus: MembershipStatus })[]>;
/** Inscripciones como residente de todo el hospital, por membresía. */
export function listResidentEnrollments(db, hospitalId: string): Promise<Map<string, StoredEnrollment[]>>;
export function insertAchievement(db, record: { id: string; hospitalId: string; membershipId: string } & AchievementValues):
  Promise<"inserted" | FileLinkError>;
/** En transacción: `SELECT … FOR UPDATE`, y luego status='pending', review_comment/reviewed_by/reviewed_at = null, revision+1. */
export function updateAchievement(db, hospitalId: string, membershipId: string, id: string, values: AchievementValues):
  Promise<{ result: "updated"; previousFileId: string } | { result: "missing" | "not_editable" | FileLinkError }>;
/** `DELETE … WHERE … AND status='pending' RETURNING file_id`. */
export function deletePendingAchievement(db, hospitalId: string, membershipId: string, id: string):
  Promise<{ result: "deleted"; fileId: string } | { result: "missing" | "not_editable" }>;
/** UPDATE … revision=revision+1 WHERE hospital_id AND id AND revision=? AND status IN ('pending','returned').
 *  0 filas: se relee → `missing`, `validated` o `changed`. */
export function reviewAchievement(db, hospitalId: string, id: string, review: { revision: number;
  status: "validated" | "returned"; comment: string | null; reviewerId: string; at: Date }):
  Promise<"reviewed" | "missing" | "validated" | "changed">;
/** Contrato con `ranking` (RF-LOG-16): status='validated' y done_on entre `${year}-01-01` y `${year}-12-31`.
 *  Incluye a todas las membresías; quién entra en el ranking lo decide esa pieza. */
export function countValidatedAchievements(db, hospitalId: string, year: number):
  Promise<{ membershipId: string; counts: Partial<Record<AchievementCategory, number>> }[]>;
```

Unicidad con `isUniqueViolation(error, "achievement_hospital_id_file_id_uq")`; la clave ajena, como `files.ts` (directa o en `cause`).

## Servidor

### Curso actual (compartido)

`courses.service.ts` exporta `residentCourseIds(db, hospitalId, membershipId, today: string): Promise<string[]>`, movida de `files.service.ts`, que pasa a importarla. Sin cambio de comportamiento.

### Endpoints (`achievements.routes.ts`, con `defineRoute`)

| Método y ruta | `auth` · audiencia | 2xx | Errores |
| --- | --- | --- | --- |
| `GET /api/achievements?year=` | `achievement.create` · `self` | 200 `myAchievementsSchema` | 401, 403, 409, 422 |
| `GET /api/achievements/summary` | `achievement.create` · `self` | 200 `achievementSummarySchema` | 401, 403, 409 |
| `POST /api/achievements` | `achievement.create` · `self` | 201 `{id}` | 401, 403, 404 (fichero), 409 `ProofAlreadyUsed`, 422 `ValidationError`/`FutureDate` |
| `PUT /api/achievements/{id}` | `achievement.create` + recurso · `self` | 204 | los anteriores, 404, 409 `NotEditable` |
| `DELETE /api/achievements/{id}` | `achievement.create` + recurso · `self` | 204 | 401, 403, 404, 409 `NotEditable` |
| `GET /api/achievements/review?year=` | `achievement.read` · `staff` | 200 `achievementReviewListSchema` | 401, 403, 409, 422 |
| `POST /api/achievements/{id}/review` | `achievement.review` + recurso · `staff` | 204 | 401, 403, 404, 409 `AlreadyReviewed`/`AchievementChanged`, 422 `ValidationError`/`CommentRequired` |

Recursos (patrón de `cases.routes.ts`; hospital = `actor.membership?.hospitalId`; sin él → `{}`, y `decide` responde 403/409; id mal formado o logro inexistente → `null` → 404):

- titular (`PUT`, `DELETE`): `{ hospitalId, ownerMembershipId }`. Un residente recibe 404 sobre el logro de otro.
- revisión: `{ hospitalId, ownerMembershipId, courseIds: residentCourseIds(…) }`; si el titular no está `active` → `null` (404). `notOwn` → 403 en el propio.

### Servicio (`achievements.service.ts`)

```ts
export type AchievementDeps = { db: AppDeps["db"]; files: FilesDeps; now: () => Date };
export function listMine(deps, actor: Actor, year?: number): Promise<MyAchievements>;
export function mySummary(deps, actor: Actor): Promise<AchievementSummary>;
export function createAchievement(deps, actor: Actor, input: AchievementInput): Promise<{ id: string }>;
export function updateMine(deps, actor: Actor, id: string, input: AchievementInput): Promise<void>;
export function deleteMine(deps, actor: Actor, id: string): Promise<void>;
export function listForReview(deps, actor: Actor, year?: number): Promise<AchievementReviewList>;
export function reviewOne(deps, actor: Actor, id: string, input: ReviewInput): Promise<void>;
export function countPendingReview(deps: Pick<AchievementDeps, "db"|"now">, hospitalId: string, viewer: ReviewViewer): Promise<number>;
```

`FilesDeps` se construye como en `files.routes.ts` (extraer allí `filesDeps(app: AppDeps): FilesDeps` y reutilizarla).

- **Año** por defecto: el de `madridToday(now())`.
- **Crear y editar**: `doneOn > madridToday(now())` → `FutureDate`. Si `proofFileId` es nuevo, `assertUsableFile({ hospitalId, fileId, purpose: "achievement_proof", ownerMembershipId: <titular> })`. `file_used` → `ProofAlreadyUsed`; `file_missing` → `NotFound`.
- **Fichero anterior** (editar con otro justificante, borrar): tras confirmar el cambio, `deleteFile(files, hospitalId, previo)`. Si lanza, se registra `{ event: "achievements.proof_cleanup_failed", fileId }` y la petición responde bien. `deleteFile` borra primero la fila, así que un fallo del almacén no deja el fichero legible.
- **`listForReview`**: `scope = readerOf(actor)`; si `!scope.asAdmin` y la membresía no tiene el rol `tutor` → `Forbidden` (el residente cumple `achievement.read`, pero no es su pantalla). `viewer = { membershipId: scope.membershipId, asAdmin: scope.asAdmin, courseIds: tutorScope(actor).courseIds }`. Filtra con `inReviewScope`; después calcula `years`, `pendingOtherYears`, `counts` (del año) y las filas del año. `canReview = can(actor, "achievement.review", { hospitalId, ownerMembershipId, courseIds })` (falso en consulta de plataforma).
- **`reviewOne`**: `return` con comentario vacío → `CommentRequired`. Repositorio: `validated` → `AlreadyReviewed`; `changed` → `AchievementChanged`; `missing` → `NotFound`. `validate` guarda `comment = null`.
- **Filas**: se construyen campo a campo; nunca correo ni nombre real.
- **`mySummary`**: `pending` y `returned` de todos los años; `validated` del año actual.

### Paneles

`dashboard.service.ts`:

- `adminDashboard`: `{ ...hospitalDashboard(), achievementsToReview: countPendingReview(deps, hospitalId, { membershipId: scope.membershipId, asAdmin: true, courseIds: [] }) }`.
- `tutorDashboardFor`: igual, con `{ membershipId: id, asAdmin: false, courseIds }`.

`countPendingReview` cuenta los `pending` de todos los años que pasan `inReviewScope`. Como se ejecuta en cada carga de Inicio, lee solo los pendientes: `listHospitalAchievements(db, hospitalId, "pending")`.

### Flujo de revisión

```mermaid
sequenceDiagram
  participant R as Revisor
  participant A as API
  participant D as BD
  R->>A: GET /achievements/review (revision=1)
  Note over D: el residente edita → revision=2
  R->>A: POST /{id}/review {validate, revision:1}
  A->>D: UPDATE … WHERE revision=1
  D-->>A: 0 filas
  A-->>R: 409 AchievementChanged
  R->>A: GET /achievements/review (recarga)
```

## Interfaz

Solo tokens de diseño; tarjetas, sin tablas; textos largos con `break-words` y `min-w-0`.

- `FileUploadField` y `ProofUpload`: prop opcional `onBusyChange?: (busy: boolean) => void`, llamada con `true` al empezar la subida y con `false` al terminar, también si falla. `ImageUpload` no cambia.
- `hooks/use-achievements.ts`: `useMyAchievements(year)`, `useAchievementSummary()`, `useReviewList(year)`, `invalidateAchievements(client)` (`["achievements"]` y `["dashboard"]`). Clave con la membresía u hospital (como `use-cases.ts`), `retry: false`, `staleTime: 0`.
- `components/achievements/view.ts`: `type StatusTab = "all" | AchievementStatus`; `filterReview(rows, tab, q)` (busca en alias, título, descripción y etiqueta de categoría, sin mayúsculas ni tildes); `formatDay(day)` → `dd/mm/aaaa`.
- Menú: `achievements.to = "/logros"`, `achievement-review.to = "/logros/validacion"`; `sectionTitle` → «Logros» para `/logros*`.
- **`/logros`**: `<h1>Logros</h1>`; botón «Registrar logro»; selector «Año»; aviso «Tienes {n} logros devueltos en {año}.» con botón «Ver {año}» por cada `returnedOtherYears`; vacío «Todavía no hay logros en {año}»; `<ul aria-label="Logros">` de `AchievementCard` (categoría, título, fecha, descripción, estado, «Motivo de la devolución: …», «Ver justificante» → `fileUrl`, «Editar» si no está validado, «Borrar» si está pendiente, con confirmación en un `<dialog>` «¿Borrar este logro y su justificante?»). Si la consulta falla (403 de un no residente), `role="alert"` con el mensaje.
- **`AchievementDialog`** (`<dialog>` nativo, título «Registrar logro» / «Corregir logro»): «Categoría», «Título», «Fecha de realización» (`type="date"`, `max` = hoy en Madrid), «Descripción o referencia (opcional)», `PROOF_VISIBILITY_NOTICE`, `ProofUpload` (ya muestra el aviso de pacientes). Botón «Guardar», en un `returned` «Reenviar»; **desactivado mientras se sube un fichero** (`ProofUpload onBusyChange`), porque hasta que termina el formulario conserva el justificante anterior. Errores de campo con `lib/field-errors.ts` y del servidor en `role="alert"`.
- **`/logros/validacion`**: `<h1>Validación de logros</h1>`; selector «Año»; aviso «Hay {n} logros pendientes en {año}.» con «Ver {año}» (selecciona el año y la pestaña Pendientes) por cada `pendingOtherYears`; pestañas «Todos», «Pendientes», «Validados», «Devueltos» con contador (pestaña inicial Todos); buscador «Buscar»; vacío del año «Todavía no hay logros en {año}»; filtro sin resultados «No hay logros con ese filtro»; `<ul aria-label="Logros">` con alias, cursos y los datos del logro. Si `canReview` y no está validado: «Validar» y «Devolver» (`ReturnDialog`, «Motivo de la devolución», obligatorio). Ante `AchievementChanged` o `AlreadyReviewed`: se muestra el mensaje y se recarga la lista.

### Paneles

- `AdminPanel` y `TutorPanel`: bloque «Logros por validar» con la cifra (`Stat`) y enlace «Ir a validación» → `/logros/validacion`; se quita de `ComingSoon`.
- `ResidentPanel({ scope })`: bloque «Logros» con «Pendientes de validar», «Devueltos», «Validados en {año}» y enlace «Ver mis logros» → `/logros`; se quita «Logros» de `ComingSoon`. «Puntos» y «Ranking» siguen en «Próximamente». Con `Pending` mientras carga.
- `Dashboard` pasa `scope` a `ResidentPanel`.

## Seguridad y privacidad

- Permiso en cada ruta; el hospital y el titular salen de la sesión.
- Los logros no son práctica privada; las respuestas docentes son `strictObject` con alias.
- El justificante se autoriza en `files.readFile`; este módulo no toca almacén ni cifrado.
- Los logs no llevan títulos, descripciones, comentarios ni alias.

## Datos de prueba

- Sin cambios en el seed: los e2e crean cuentas `uniqueEmail` con `addValmeMember` y sus logros por la interfaz.
- `test/support/fixtures.ts`: `Fixture.achievementId`, un logro `pending` del titular con su fila `file` (`achievement_proof`, sin objeto en el almacén).
- `test/support/privacy.ts`: sondas de las siete rutas (la de revisión restaura antes `status='pending'` y lee la `revision` vigente en `prepare`; la de `POST /api/achievements` usa un uuid cualquiera); `PLATFORM_READ_OPERATIONS` añade `"GET /api/achievements/review"`.

## Tests

| CA | Test (entre comillas, texto que debe contener el nombre) | Tipo |
| --- | --- | --- |
| CA-LOG-01, 02, 03, 07 | `apps/server/test/achievements.int.test.ts` («ciclo de revisión»; recuento con `countValidatedAchievements`) | BD |
| CA-LOG-04 | mismo fichero («años»); `packages/shared/src/achievements.test.ts` («achievementYear») | BD + unit |
| CA-LOG-05, 06 | `apps/server/test/achievements.authz.int.test.ts` («permisos») | BD |
| CA-LOG-08 | `apps/server/test/files.int.test.ts` («justificante», ya existe) | BD |
| CA-LOG-09 | `apps/server/test/achievements.multi.int.test.ts` | BD |
| CA-LOG-10, 17 | `apps/server/test/achievements.scope.int.test.ts` («alcance del tutor», «suspendido»); `achievements.test.ts` («inReviewScope») | BD + unit |
| CA-LOG-11 | `achievements.int.test.ts` («contenido cambiado») | BD |
| CA-LOG-12 | `apps/server/test/achievements.proof.int.test.ts` («justificante»: reutilización, dos `POST` con `Promise.all` → un 201 y un 409, ajeno → 404, borrar y sustituir → `GET /api/files/{old}` 404) | BD |
| CA-LOG-13 | `achievements.int.test.ts` («fecha futura», reloj a ambos lados de la medianoche de Madrid) | BD |
| CA-LOG-14, 18 | `apps/server/test/achievements.dashboard.int.test.ts` («Logros por validar»); `e2e` («Inicio») | BD + Playwright |
| CA-LOG-15 | `achievements.authz.int.test.ts` («consulta de plataforma») | BD |
| CA-LOG-14, 16, 19 y recorrido | `e2e/achievements.spec.ts` («ciclo», «año anterior», «390:», «avisos») | Playwright |
| RF-LOG-02, 03 | `apps/web/src/components/achievements/view.test.ts` | Vitest |
| CA-REG-05, 06, 11 | `privacy.int.test.ts`, `routes.test.ts`, `architecture.test.ts` (ya existen) | BD |

**Datos compartidos en los e2e**: los casos comparten el hospital del seed, así que la cifra del administrador o del tutor incluye logros de otras pruebas. Ningún e2e afirma un total exacto sobre datos compartidos («Logros por validar», contadores de las pestañas, «Hay {n} logros pendientes en {año}»): se comprueba que el bloque o el aviso está y que los logros propios del caso se encuentran por su título. Las cifras exactas se comprueban en integración.

El e2e «avisos» comprueba los dos avisos y, reteniendo `POST /api/files/proofs` con `page.route`, que «Guardar» está desactivado durante la subida y se activa al terminar.

Tests existentes que cambian: `nav-items.test.ts` (destinos), `dashboard.test.ts` y `dashboard.int.test.ts` (claves de los paneles), `e2e/dashboard.spec.ts` (bloques «Próximamente» y cifra), `e2e/layout.spec.ts` si exige «Próximamente» en «Logros».

El almacén y la clave de cifrado de los tests de integración con sesión: `withAuth` admite `files?: AppDeps["files"]` y lo pasa a `createApp` (almacén en memoria y `TEST_KEY`).

## Producción (la PR lo repite)

- `FILE_ENC_KEY` (base64 de 32 bytes, con copia fuera del servidor) es necesaria: sin ella el registro de logros da 503 al adjuntar.
- nginx: `client_max_body_size 13m;` en el `location` de AERIS.

## Historial de cambios

- 2027-01-01 — Revisión del arquitecto: aviso de quién ve el justificante, guardado desactivado durante la subida, e2e sin totales exactos y cifra de Inicio leyendo solo pendientes (#46)
- 2027-01-01 — Diseño completo: revisión optimista (`revision`), un fichero por logro, cola única, endpoints, pantallas, paneles, contrato con `ranking` y pruebas; el filtro por estado y el buscador pasan al navegador (#46)
- 2026-12-30 — Contrato de `files` para el justificante (#30)
- 2026-12-29 — Alcance del tutor por curso (#13)
- 2026-12-26 — Membresías, solo alias, reenvío de devueltos (Q9, Q16, Q17) (#2)
- 2026-12-25 — Creado (#2)

# Diseño técnico · Módulos formativos

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Cursos: [courses](../courses/design.md) · Armazón: [layout](../layout/design.md)

Sin migraciones, sin cambios de esquema y sin dependencias npm nuevas. Las tablas `module`, `module_course`, `module_resident` y `module_link` ya existen. Sin cambios en `PERMISSIONS` ni en `PLATFORM_READS`. **Una sola PR.**

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/modules.schema.ts` | contratos Zod y `topicsOf` |
| crear | `packages/shared/src/modules.ts` | `moduleAccess` (regla pura de acceso) |
| modificar | `packages/shared/src/{errors,index}.ts` | 3 errores y reexportación |
| crear | `packages/db/src/modules.ts` (exportar en `index.ts`) | repositorio |
| crear | `apps/server/src/modules/{modules.routes,modules.service}.ts` | rutas y servicio |
| modificar | `apps/server/src/routes.ts` | `app.route("/api", moduleRoutes(deps))` |
| crear | `apps/web/src/routes/modulos/{index,module}.tsx` | catálogo y ficha |
| crear | `apps/web/src/components/modules/{catalog.ts,covers.ts,ModuleCardView.tsx,ConfigureModuleDialog.tsx,save-module.ts}` | UI |
| crear | `apps/web/src/hooks/use-modules.ts` | consultas |
| crear | `apps/web/public/covers/{1..6}.svg` | portadas provisionales |
| modificar | `apps/web/src/{main.tsx,lib/api.ts,components/layout/nav-items.ts}` | rutas, `putJson`, menú |
| modificar | `apps/server/test/support/{privacy,fixtures}.ts`, `e2e/support/db.ts`, `e2e/layout.spec.ts` | pruebas |
| modificar | `requisites.md` §6 | decisiones Q36–Q44 |

## Regla de acceso (`shared/modules.ts`)

```ts
export type ModuleTarget = { hospitalId: string; itineraryId: string; published: boolean;
  courseIds: readonly string[]; residentIds: readonly string[] };
export type ModuleAccess = { visible: boolean; staff: boolean; canEdit: boolean; asResident: boolean };
export function moduleAccess(actor: Actor, module: ModuleTarget, started: boolean): ModuleAccess;
```

- Sin `readScope(actor)` o con `scope.hospitalId != module.hospitalId` → todo `false`.
- `staff` = `scope.asAdmin`, o membresía activa con `module.itineraryId` en `tutorScope(actor).itineraryIds`.
- `asResident` = `module.published`, membresía activa de ese hospital con alguna inscripción de residente y (`courseIds` corta con sus cursos actuales como residente, o `residentIds` incluye su membresía, o `started`). **Las fechas no intervienen.**
- `canEdit` = `can(actor, "module.write", { hospitalId, itineraryId })`. La consulta de plataforma no lo tiene: `module.write` no está en `PLATFORM_READS`.
- `visible` = `staff || asResident`.

Es la única regla de acceso a un módulo: `practice`, `clinical-cases` y `library` la reutilizan.

## Contratos (`shared/modules.schema.ts`)

Las longitudes se miden en puntos de código (`[...s].length`), como `char_length` de la base de datos.

```ts
export const httpsUrlSchema;   // string, trim, ≤ 2000, empieza por "https://" (minúsculas, como el CHECK) y es URL válida
                               // mensaje: "El enlace debe empezar por https://"
export const activityInputSchema = z.strictObject({ title: /* trim, 1..200 */, url: httpsUrlSchema });
export const bibliographyInputSchema = z.strictObject({ title: /* trim, 1..200 */,
  source: /* trim, 0..200 */, url: httpsUrlSchema });
// Campos comunes (todos obligatorios: el PUT sustituye el módulo entero)
//   name: trim, 1..90 · cover: int 1..6 · description: 0..1500 · syllabus: 0..15000
//   courseIds: uuid[] (≤ 100) · residentIds: uuid[] (≤ 500)
//   startDate, dueDate: z.iso.date().nullable()
//   mandatory, simulationsAllowed, pilotNotice: boolean
//   activities: activityInput[] (≤ 50) · bibliography: bibliographyInput[] (≤ 50)
export const createModuleSchema;  // strict: campos comunes + itineraryId: uuid
export const updateModuleSchema;  // strict: campos comunes; `itineraryId` o `published` → 422
// Ambos: refine(!startDate || !dueDate || dueDate >= startDate, { path: ["dueDate"],
//   message: "La fecha límite no puede ser anterior al inicio." })

export const moduleCardSchema = z.object({ id: z.uuid(), name: z.string(), cover: z.number().int(),
  published: z.boolean(), itineraryId: z.uuid(), itineraryName: z.string(),
  courses: z.array(z.object({ id: z.uuid(), name: z.string() })), // por `position`
  questionCount: z.number().int(),                                 // vigentes
  canEdit: z.boolean(),
  progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable() }); // el de quien llama, si `asResident`
export const modulesResponseSchema = z.object({ modules: z.array(moduleCardSchema),
  staff: z.boolean(),      // pinta las pestañas: `asAdmin` o tutor de algún itinerario
  canCreate: z.boolean() });// membresía activa y (admin o tutor de algún itinerario)
export const moduleDetailSchema = moduleCardSchema.extend({ description: z.string(), syllabus: z.string(),
  startDate: z.string().nullable(), dueDate: z.string().nullable(), mandatory: z.boolean(),
  simulationsAllowed: z.boolean(), pilotNotice: z.boolean(),
  activities: z.array(activityInputSchema), bibliography: z.array(bibliographyInputSchema),
  // Residentes concretos; `null` si quien llama no es `staff` de este módulo. Sin nombres ni correos.
  residents: z.array(recipientResidentSchema).nullable() });
export const recipientResidentSchema = z.object({ membershipId: z.uuid(), alias: z.string(),
  courseName: z.string(), status: z.enum(["active", "suspended"]) });
export const moduleOptionsSchema = z.object({ itineraries: z.array(z.object({ id: z.uuid(), name: z.string(),
  courses: z.array(z.object({ id: z.uuid(), name: z.string() })),
  residents: z.array(recipientResidentSchema) })) });
export const moduleIdSchema = z.object({ id: z.uuid() });

export function topicsOf(syllabus: string): string[]; // líneas recortadas, no vacías, sin repetidas, en orden
```

Tipos derivados con `z.infer`: `CreateModule`, `UpdateModule`, `ModuleCard`, `ModulesResponse`, `ModuleDetail`, `ModuleOptions`, `RecipientResident`.

## Repositorio (`packages/db/src/modules.ts`)

Todas las consultas filtran `hospital_id` y, en `module`, `retired_at IS NULL`. Ninguna importa nada privado.

```ts
export type ModuleRecord = { id; itineraryId; itineraryName; name; cover; description; syllabus;
  startDate: string | null; dueDate: string | null; mandatory; simulationsAllowed; pilotNotice; published };
export function listModuleRecords(db, hospitalId): Promise<ModuleRecord[]>;          // orden: created_at, id
export function findModule(db, hospitalId, id): Promise<ModuleRecord | null>;
export function lockModule(tx, hospitalId, id): Promise<ModuleRecord | null>;        // FOR UPDATE OF module
export function listModuleRecipients(db, hospitalId, moduleId?): Promise<{ courses: { moduleId; courseId }[];
  residents: { moduleId; membershipId }[] }>;
export function listModuleLinks(db, hospitalId, moduleId): Promise<{ kind: "activity" | "bibliography";
  title; source: string | null; url }[]>;                                            // orden: kind, position
export function countQuestions(db, hospitalId): Promise<Map<string /* moduleId */, number>>; // `retired_at` nulo
/** Una entrada por módulo empezado (con alguna confirmación, también de retiradas); `done` cuenta solo las vigentes. */
export function startedModules(db, hospitalId, membershipId): Promise<Map<string, number>>;
export function insertModule(tx, input): Promise<void>;                              // published = false
export function updateModuleRecord(tx, hospitalId, id, fields): Promise<void>;
export function setModulePublished(tx, hospitalId, id, published: boolean): Promise<void>;
export function replaceModuleRecipients(tx, hospitalId, moduleId, itineraryId, courseIds, residentIds): Promise<void>;
export function replaceModuleLinks(tx, hospitalId, moduleId, activities, bibliography): Promise<void>; // posición 1..n por tipo
```

`source` vacío se guarda como `NULL` y se devuelve como `""`.

## Servicio (`apps/server/src/modules/modules.service.ts`)

`deps: Pick<AppDeps, "db"> & { now: () => Date }`. El hospital sale siempre del actor: lecturas con `readerOf` (`courses.service.ts`), escrituras con `membershipOf`.

```ts
export function listModules(deps, actor): Promise<ModulesResponse>;
export function getModule(deps, actor, id): Promise<ModuleDetail>;        // `!visible` o no existe → NotFound
export function getModuleOptions(deps, actor): Promise<ModuleOptions>;
export function createModule(deps, actor, input: CreateModule): Promise<{ id: string }>;
export function updateModule(deps, actor, id, input: UpdateModule): Promise<void>;
export function setPublished(deps, actor, id, published: boolean): Promise<void>;
```

- **Lecturas**: `moduleAccess` por módulo. `progress` = `asResident ? { done, total: questionCount } : null`; nunca el de otra persona. `residents` = los de `module_resident`, construidos campo a campo desde `listResidents` del itinerario, con el curso actual (`currentCourseId`), ordenados por alias (`"es"`).
- **Opciones**: itinerarios donde puede escribir (administrador: todos; tutor: `tutorScope(actor).itineraryIds`), con sus cursos y los residentes del itinerario. Objeto construido campo a campo: **nunca** `firstName`, `lastName` ni `email`, tampoco para el administrador.
- **Crear**: en una transacción: el itinerario es de ese hospital → si no, `NotFound`; `decide(actor, "module.write", { hospitalId, itineraryId })` distinto de `allow` → `NotFound`; destinatarios; insertar módulo (uuid v7), destinatarios y enlaces.
- **Editar**: en una transacción: `lockModule` → `NotFound`; permiso sobre su itinerario → `NotFound`; destinatarios; si está publicado y quedan 0 cursos y 0 residentes → `NoRecipients`; actualizar y sustituir destinatarios y enlaces.
- **Destinatarios** (ids sin duplicados): cada `courseId` es de un curso del itinerario del módulo y cada `residentId` es residente de ese itinerario (`listResidents`) **o ya estaba asignado** al módulo; si no → `RecipientOutsideItinerary`.
- **Publicar**: en una transacción: `lockModule`; permiso `module.publish`. Solo al pasar de borrador a publicado: 0 preguntas vigentes → `NoQuestions`; 0 destinatarios → `NoRecipients` (en ese orden). Repetir la operación no es un error. Despublicar no comprueba nada.

## Endpoints (`modules.routes.ts`)

| Método y ruta | `auth` · audiencia | Respuestas |
| --- | --- | --- |
| `GET /api/modules` | `module.read` · `staff` | 200 `modulesResponseSchema`; 401; 403 |
| `GET /api/modules/{id}` | `module.read` · `staff` | 200 `moduleDetailSchema`; 401; 403; 404; 422 |
| `GET /api/module-options` | `module.write` · `staff` | 200 `moduleOptionsSchema`; 401; 403 |
| `POST /api/modules` | `module.write` · `staff` | 201 `{ id }`; 401; 403; 404; 422 |
| `PUT /api/modules/{id}` | `module.write` + recurso · `staff` | 204; 401; 403; 404; 422 `ValidationError`/`NoRecipients`/`RecipientOutsideItinerary` |
| `POST /api/modules/{id}/publish` | `module.publish` + recurso · `staff` | 204; 401; 403; 404; 422 `NoQuestions`/`NoRecipients` |
| `POST /api/modules/{id}/unpublish` | `module.publish` + recurso · `staff` | 204; 401; 403; 404 |

Las lecturas no llevan `resource`: la visibilidad la decide `moduleAccess` (un residente asignado o que empezó no depende del itinerario de la ruta).

Cargador de recurso de las escrituras con `{id}`:

1. `actor.membership == null` → `{}` (así `decide` responde 403).
2. `id` que no es un uuid → `null` (404; sin esto el `SELECT` falla con 500 antes de validar).
3. `findModule(db, membership.hospitalId, id)` → `null` si no existe; si no, `{ hospitalId, itineraryId }`.

## Web

Textos exactos (los usa el e2e). Solo design tokens; sin desbordamiento horizontal a 390 px; elementos nativos, `Button`, `Input`, `Label`; formularios con `react-hook-form` + `zodResolver`. `lib/api.ts` añade `putJson`.

- `nav-items.ts`: `to` admite `"/modulos"` y «Módulos» lo usa; `sectionTitle` devuelve «Módulos» para `/modulos` y `/modulos/x`.
- Rutas bajo `campusRoute`: `/modulos` (`routes/modulos/index.tsx`) y `/modulos/$moduleId` (`module.tsx`).
- `hooks/use-modules.ts`: `useModules()`, `useModule(id)`, `useModuleOptions(enabled)`; `retry: false`; clave `["modules", me.membership?.id ?? me.hospital?.id, …]`. Tras guardar se invalida `["modules"]`.
- `covers.ts`: `COVERS = [{ id: 1, label: "Intestino" }, …]` en este orden: Intestino, Instrumental, Tórax, Hígado, Colon, Estómago; imagen `/covers/<id>.svg`. Placeholders propios, sin copiar imágenes de `diseño/`.
- `catalog.ts` (puro): `filterModules(modules, { tab: "all" | "published" | "draft", query })` (nombre, sin distinguir mayúsculas ni acentos) y `tabCounts(modules)` (no les afecta la búsqueda).

**Catálogo**: `<h1>` «Módulos formativos»; «Crear módulo» si `canCreate`; si `staff`, botones `aria-pressed` «Todos N», «Publicados N», «Borradores N»; campo «Buscar módulo»; botones «Vista de tarjetas» y «Vista de lista» (`aria-pressed`). Cada módulo es un `<li>`: portada, «Publicado»/«Borrador» (solo si `staff`), nombre (enlace a la ficha), cursos «R1 · R2», «N preguntas» («1 pregunta»), avance «D de T preguntas» si `progress`, «Banco de preguntas» desactivado con «Próximamente» y botón «Configurar módulo» (nombre accesible «Configurar módulo {nombre}») si `canEdit`. Sin resultados: «No hay módulos».

**Ficha**: portada, `<h1>` nombre, «Publicado»/«Borrador» (solo equipo docente: `residents !== null`), descripción, sección «Temario» (`topicsOf`; se omite vacía), cursos, «Inicio: dd/mm/aaaa» y «Fecha límite: dd/mm/aaaa» (o «Sin fecha»; se formatea la cadena, sin zonas horarias), «Estudio obligatorio» si `mandatory`, banda «Banco piloto pendiente de revisión docente» si `pilotNotice`. Con `progress`: «Tu avance: D de T preguntas (P %)» (`progressPercent`) y «Fuera de plazo» si `paceState(…, today: madridToday(new Date())).state === "overdue"`. Actividades, todas desactivadas (`disabled`) con «Próximamente»: «Continuar con el estudio», «Generar simulacro» (solo si `simulationsAllowed`), «Casos clínicos»; con `canEdit`, además «Banco de preguntas». Secciones «Bibliografía» y «Otras actividades» (se omiten vacías): enlaces con `target="_blank" rel="noopener noreferrer"`. Si `residents?.length`: sección «Destinatarios» con los alias. Con `canEdit`, botón «Configurar módulo». 403/404 → `role="alert"` con el mensaje.

**Diálogo** (`<dialog aria-label="Configurar módulo">`, `showModal()`, botón «Cerrar»): «Itinerario» (solo al crear y con más de uno), «Nombre del módulo», «Portada» (6 radios con su etiqueta), «Descripción», «Temario trimestral» (marcador «Un tema por línea»); «Asignación y calendario»: casillas de cursos, casillas de residentes «{alias} · {curso}» (activos y los ya asignados; « · Suspendido»), «Inicio», «Fecha límite», «Estudio obligatorio», «Permitir simulacros»; «Otras actividades» («Añadir actividad», «Título», «Enlace HTTPS», «Quitar actividad»); «Bibliografía» («Añadir recurso», «Título», «Fuente», «Enlace HTTPS», «Quitar recurso»); «Publicar para residentes asignados», «Mostrar aviso de contenido piloto»; «Guardar».

`save-module.ts`, `saveModule({ id, wasPublished, publish, input })`, en este orden: (1) si `wasPublished && !publish`, `unpublish`; (2) `PUT` o `POST`; (3) si `publish && !wasPublished`, `publish`. Si falla (3), el módulo queda guardado en borrador: el diálogo sigue abierto, ya como edición de ese id, y muestra «Los cambios se han guardado, pero no se ha publicado.» y el `message` del error. Cualquier otro error muestra su `message`.

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `NoQuestions` (nuevo) | 422 | Para publicar hace falta al menos una pregunta. |
| `NoRecipients` (nuevo) | 422 | Para publicar hace falta al menos un destinatario. |
| `RecipientOutsideItinerary` (nuevo) | 422 | Los destinatarios deben ser del itinerario del módulo. |

Los campos no válidos (incluidos fechas y enlaces) dan 422 `ValidationError`; la web muestra el mensaje del esquema junto al campo.

## Seguridad y privacidad

Todas las consultas con `hospital_id`; el residente nunca recibe borradores ni destinatarios individuales. Ninguna respuesta lleva avance o práctica de otra persona, ni nombres reales o correos. No se tocan tablas privadas ni se registran alias. El nombre accesible y el `href` de los enlaces docentes son los únicos datos externos que se pintan: React los escapa y el esquema solo admite `https://`.

## Pruebas

- `test/support/fixtures.ts`: el módulo de la fixture pasa a **publicado y asignado a R1**, y `Fixture` expone `itineraryId`.
- `test/support/privacy.ts`: sondas de las 7 operaciones (`PUT` envía `courseIds: [f.courseId]`); añadir `"GET /api/modules"` y `"GET /api/modules/{id}"` a `PLATFORM_READ_OPERATIONS`.
- `e2e/support/db.ts`: `addModule({ name, courses: string[], published?, questions?: number, dueDate?: string }): Promise<string>` en Valme (preguntas ficticias con su versión).
- `e2e/layout.spec.ts`, caso «Próximamente»: usa «Biblioteca» en lugar de «Módulos».

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-MOD-01, 02, 06, 09 | `apps/server/test/modules.access.int.test.ts` («catálogo del residente», «nace borrador», «ficha 404», «despublicar») | Vitest + BD |
| CA-MOD-11 | `modules.access.int.test.ts` («sin nombres ni correos»: opciones y ficha, como tutor) | Vitest + BD |
| CA-MOD-03 | `apps/server/test/modules.publish.int.test.ts` («sin preguntas», «retiradas», «sin destinatarios», «publicado sin destinatarios») | Vitest + BD |
| CA-MOD-04 | `packages/shared/src/modules.schema.test.ts`; `modules.publish.int.test.ts` («datos no válidos») | unit + BD |
| CA-MOD-05 | `apps/server/test/modules.review.int.test.ts` («tras el plazo», «cambio de curso», «sin empezar») | Vitest + BD |
| CA-MOD-07 | `apps/server/test/seed.int.test.ts` | Vitest + BD |
| CA-MOD-08 | `apps/server/test/modules.itinerary.int.test.ts` | Vitest + BD |
| CA-MOD-10 | `apps/server/test/modules.platform.int.test.ts` | Vitest + BD |
| CA-MOD-01, 05, 06 (puro) | `packages/shared/src/modules.test.ts` (matriz de `moduleAccess`) | unit |
| CA-MOD-13 | `apps/web/src/components/modules/catalog.test.ts`; `e2e/modules.spec.ts` («catálogo») | unit + Playwright |
| CA-MOD-14 | `e2e/modules.spec.ts` («ficha») | Playwright |
| CA-MOD-02, 03, 09 (pantallas) | `e2e/modules.spec.ts` («crear y configurar», «publicar y despublicar», «390») | Playwright |

## Historial de cambios

- 2026-12-30 — Diseño completo: `moduleAccess`, contratos, repositorio, endpoints (opciones de destinatarios en `/api/module-options`, filtros en el cliente), web y pruebas (#31)
- 2026-12-29 — Itinerario y destinatarios por curso (#13)
- 2026-12-25 — Creado (#2)

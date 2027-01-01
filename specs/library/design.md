# Diseño técnico · Biblioteca

Requisitos: [README](README.md) · Acceso y datos: [modules](../modules/design.md) · Reglas: [rules-engine](../rules-engine/design.md) · Armazón: [layout](../layout/design.md)

Solo lectura. Sin migraciones, sin cambios de esquema y sin dependencias npm nuevas. Sin cambios en `PERMISSIONS` ni en `PLATFORM_READS` (se usa `module.read`). La regla de acceso es `moduleAccess` (`@aeris/shared`), sin variantes. **Una sola PR.**

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/library.schema.ts` | contratos Zod |
| modificar | `packages/shared/src/index.ts` | reexportación |
| crear | `packages/db/src/library.ts` (exportar en `index.ts`) | `listBibliography` |
| modificar | `apps/server/src/modules/modules.service.ts` | extraer y exportar `listAccessibleModules` |
| crear | `apps/server/src/library/{library.routes,library.service}.ts` | ruta y servicio |
| modificar | `apps/server/src/routes.ts` | `app.route("/api", libraryRoutes(deps))` |
| crear | `apps/web/src/routes/biblioteca.tsx` | página |
| crear | `apps/web/src/components/library/library-view.ts` | filtros puros |
| modificar | `apps/web/src/components/modules/catalog.ts` | exportar `fold` |
| modificar | `apps/web/src/components/modules/ConfigureModuleDialog.tsx` | propiedad `section` |
| modificar | `apps/web/src/hooks/use-modules.ts` | `useLibrary` |
| modificar | `apps/web/src/{main.tsx,components/layout/nav-items.ts}` | ruta y menú |
| modificar | `requisites.md` M11, §5 y §6 | ver §Cambios en `requisites.md` |
| crear | `apps/server/test/library.int.test.ts`, `apps/web/src/components/library/library-view.test.ts`, `e2e/library.spec.ts` | pruebas |
| modificar | `apps/server/test/support/privacy.ts`, `e2e/support/db.ts`, `e2e/layout.spec.ts`, `apps/web/src/components/layout/nav-items.test.ts` | pruebas |

## Contratos (`shared/library.schema.ts`)

```ts
export const libraryQuerySchema = z.object({ moduleId: z.uuid().optional() });
export const libraryModuleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  published: z.boolean(),                       // `false` → «Borrador»
  canEdit: z.boolean(),                         // «Editar recursos»
  resources: z.array(bibliographyInputSchema),  // { title, source, url }; `source` vacío = ""
});
export const libraryResponseSchema = z.object({ modules: z.array(libraryModuleSchema) });
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;
export type LibraryModule = z.infer<typeof libraryModuleSchema>;
export type LibraryResponse = z.infer<typeof libraryResponseSchema>;
```

`bibliographyInputSchema` se importa de `modules.schema.ts`.

## Repositorio (`packages/db/src/library.ts`)

```ts
export type BibliographyRow = { moduleId: string; title: string; source: string | null; url: string };
/** `hospital_id`, `kind = 'bibliography'` y `module_id in moduleIds`; orden: module_id, position.
 *  Con `moduleIds` vacío devuelve [] sin consultar. */
export function listBibliography(db: NodePgDatabase | Tx, hospitalId: string,
  moduleIds: readonly string[]): Promise<BibliographyRow[]>;
```

## Servicio

En `modules.service.ts` se extrae el cálculo de acceso que hoy hace `listModules`, sin cambiar su comportamiento, y `listModules` pasa a usarlo:

```ts
export type AccessibleModule = { record: ModuleRecord; recipients: Recipients; access: ModuleAccess };
/** Módulos vigentes del hospital de `readerOf(actor)` con `access.visible`, por created_at, id.
 *  `started`: el de `startedModules` de quien llama (vacío sin membresía). */
export function listAccessibleModules(db: Db, actor: Actor,
  started: ReadonlyMap<string, number>): Promise<AccessibleModule[]>;
```

`apps/server/src/library/library.service.ts`:

```ts
export function listLibrary(deps: Pick<AppDeps, "db">, actor: Actor,
  query: LibraryQuery): Promise<LibraryResponse>;
```

1. `{ hospitalId, membershipId } = readerOf(actor)`.
2. `started` = `membershipId ? startedModules(...) : new Map()`; `entries = listAccessibleModules(db, actor, started)`.
3. Con `query.moduleId`: dejar solo esa entrada; si no está → `DomainError("NotFound")` (no existe, es de otro hospital, está retirado o no es visible: misma respuesta).
4. `listBibliography(db, hospitalId, ids)` y agrupar por `moduleId`.
5. Devolver, en el orden de `entries`, los módulos con algún recurso **o** con `access.canEdit`. Objeto construido campo a campo; `source: row.source ?? ""`.

No se lee ningún dato privado, nombre ni correo.

## Endpoint (`library.routes.ts`, con `defineRoute`)

| Método y ruta | `auth` · audiencia | Petición | Respuestas |
| --- | --- | --- | --- |
| `GET /api/library` | `module.read` · `staff` | query `libraryQuerySchema` | 200 `libraryResponseSchema`; 401; 403 (suspendido o sin hospital); 404 `moduleId` no visible; 422 `moduleId` que no es uuid |

Sin `resource`: la visibilidad la decide `moduleAccess`. La consulta de plataforma la alcanza porque `module.read` está en `PLATFORM_READS`.

## Web

Textos exactos (los usa el e2e), tomados de `diseño/` (captura de las 11.00.25). Solo design tokens; elementos nativos, `Button` e `Input`.

- `nav-items.ts`: `to` admite `"/biblioteca"` y «Biblioteca» lo usa; `sectionTitle("/biblioteca")` → «Biblioteca».
- `main.tsx`: `libraryRoute` (exportada por `routes/biblioteca.tsx`, `path: "/biblioteca"`) bajo `campusRoute`.
- `use-modules.ts`: `useLibrary()` → `apiFetch<LibraryResponse>("/api/library")`, clave `[...MODULES_KEY, scope, "library"]`, `enabled: ready`, `retry: false`. Al colgar de `["modules"]`, guardar en el diálogo la refresca sin más código.
- `library-view.ts` (importa `fold` con ruta relativa):

```ts
export function filterLibrary(modules: readonly LibraryModule[],
  filter: { moduleId: string; query: string }): LibraryModule[];
```

  - `moduleId === ""`: todos; si no, solo ese.
  - `query` recortada; un recurso coincide si `fold(title)` o `fold(source)` la contienen. Cada módulo devuelto lleva solo sus recursos coincidentes.
  - Se descartan los módulos sin recursos coincidentes, salvo que haya `moduleId`, la búsqueda esté vacía y el módulo no tenga recursos.

  El filtrado es del navegador, como en el catálogo: una sola petición y búsqueda sin acentos. `?moduleId=` existe en la API para pedir un módulo por su identificador; la web no lo usa.

**Página**: contenedor como el catálogo (`mx-auto max-w-5xl p-6`). `<h1>` «Biblioteca», `<p>` «Guías y lecturas de cada módulo.». `<select aria-label="Módulo">` con «Todos los módulos» (valor `""`) y una opción por cada módulo de la respuesta. `<Input type="search" aria-label="Buscar recurso" placeholder="Buscar recurso">`. En móvil el selector y el buscador pueden apilarse (`flex-wrap`), ambos con `min-w-0`.

Cada módulo: `<section aria-label={name}>` con `<h2>` nombre (`break-words`), «Borrador» si `!published` y, si `canEdit`, `Button` «Editar recursos» (`aria-label="Editar recursos de {name}"`). Dentro, `<ul>`; cada `<li>` es un único `<a href={url} target="_blank" rel="noopener noreferrer">` con el título, debajo la fuente (se omite si es `""`) y a la derecha el icono `ExternalLink` de `lucide-react` (`aria-hidden`). Sin recursos (solo el caso de RF-BIB-06): «Sin recursos todavía.».

Estados: «Cargando…»; error en `role="alert"`; lista filtrada vacía → «No hay recursos».

**Edición**: la página guarda `editing: string | undefined` y pinta `<ConfigureModuleDialog moduleId={editing} section="bibliography" onClose=…>`.

`ConfigureModuleDialog` admite `section?: "bibliography"` y la pasa al formulario. El grupo «Bibliografía» (`<fieldset tabIndex={-1}>` con `ref`) hace al montarse el formulario, solo si `section === "bibliography"`, `scrollIntoView({ block: "start" })` y `focus()`. Sin `section`, como hoy.

## Seguridad y privacidad

Todas las consultas con `hospital_id`. El residente nunca recibe borradores (`moduleAccess`). Los únicos datos externos pintados son los enlaces: React los escapa y el esquema y la restricción de la tabla solo admiten `https://`. La ruta entra en el test de privacidad.

## Cambios en `requisites.md`

En la misma PR:

- M11, sustituir la línea «**[PENDIENTE]**: ¿solo enlaces externos o también ficheros subidos (PDF)? ¿categorías/etiquetas?» por: «Solo enlaces externos (Q42 de #1); categorías pendientes sin priorizar.»
- §5, punto 6: «**Biblioteca**: resuelto (Q42 de #1): solo enlaces; categorías pendientes sin priorizar.»
- §6, fila nueva al final de la tabla (la de Q42, que solo habla de enlaces, se queda como está):

```md
| 2027-01-01 | La Biblioteca sale sin categorías, que quedan pendientes sin priorizar; el año va en el texto libre «fuente». | Biblioteca (#39) | Arquitecto |
```

## Pruebas

- `test/support/privacy.ts`: sonda `"GET /api/library": () => ({})`, como la de `GET /api/modules` (sin `moduleId`, para barrer el listado completo que usa la web; el 404 y el aislamiento por identificador los cubre `library.int.test.ts`), y `"GET /api/library"` en `PLATFORM_READ_OPERATIONS`.
- `library.int.test.ts` usa `withAuth`. Para el piloto: `seedTest(h.db)`, buscar el hospital `valme` y añadirle con `h.addMember` un residente R1 de correo único (no se entra con las cuentas del seed: Mailpit es compartido).
- `e2e/support/db.ts`: `addModule` admite `bibliography?: { title: string; source?: string; url: string }[]` (posición desde 1, `kind = 'bibliography'`).
- `e2e/layout.spec.ts`, caso «Próximamente»: usa «Seguimiento» en lugar de «Biblioteca».
- `nav-items.test.ts`: «solo … tienen destino» incluye `["library", "/biblioteca"]`; `sectionTitle` incluye `/biblioteca`.
- Como el entorno e2e es compartido, cada prueba filtra por sus propios nombres de módulo (sufijo aleatorio), salvo el piloto «Urgencias básico» (nombre exacto).

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-BIB-01 | `library.int.test.ts` («piloto del residente»: 4 recursos del piloto, en orden, y nada de un módulo de otro curso ni de un borrador con bibliografía) | Vitest + BD |
| CA-BIB-02 | `library-view.test.ts` («Bolonia», «sin acentos», «por fuente», «por módulo», «módulo sin recursos») | unit |
| CA-BIB-03 | `modules.schema.test.ts` y `modules.publish.int.test.ts` (ya existen) | unit + BD |
| CA-BIB-04 | `library.int.test.ts` («no asignado»: ausente y 404 por `moduleId`, otro curso y borrador; `moduleId=x` → 422) | Vitest + BD |
| CA-BIB-05 | `library.int.test.ts` («tutor»: borrador con `published: false`, `canEdit: true`, nada de otro itinerario; módulo editable sin recursos incluido con `resources: []`, ausente para el residente) | Vitest + BD |
| CA-BIB-06 | `library.int.test.ts` («otro hospital»: listado sin él y 404) | Vitest + BD |
| CA-BIB-07 | `library.int.test.ts` («consulta de plataforma»: igual que el administrador con `canEdit: false`); `e2e/library.spec.ts` («plataforma») | BD + Playwright |
| CA-BIB-10 | `library.int.test.ts` («empezado»: visible tras cambiar de curso; oculto y 404 al despublicar) | Vitest + BD |
| CA-BIB-01, 08, 12 | `e2e/library.spec.ts` («residente»: llega por el menú, ve las 4 referencias del piloto, «Bolonia» deja una, atributos del enlace, sin «Editar recursos») | Playwright |
| CA-BIB-05, 11 | `e2e/library.spec.ts` («editar recursos»: tutor, borrador sin recursos elegido en «Módulo», «Editar recursos» enfoca «Bibliografía», añadir y guardar, aparece con «Borrador») | Playwright |
| CA-BIB-09 | `e2e/library.spec.ts` («390»: título, fuente y URL largos; `expectNoOverflow`) | Playwright |

Con un perfil suspendido, `GET /api/library` responde 403 (`library.int.test.ts`, «suspendido»).

## Coordinación

`question-bank` se construye en paralelo y toca `nav-items.ts` y su test, `main.tsx`, `routes.ts`, `support/privacy.ts` y `e2e/support/db.ts`. La PR que se fusione segunda incorpora `main` y conserva ambas entradas.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — Diseño completo sobre `moduleAccess`: respuesta agrupada, filtros en el cliente, edición con el diálogo de módulos, web y pruebas (#39)

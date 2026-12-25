# Diseño técnico · Biblioteca

Requisitos: [README](README.md)

## Contratos

`packages/shared/src/library.schema.ts`: `LibraryItem = { id:string; moduleId:string; moduleName:string; title:string; source:string|null; url:string }`; `LibraryQuery = { moduleId?: string; q?: string }`.

`apps/server/src/library/library.service.ts`: `listLibrary(scope, query): Promise<LibraryItem[]>` — reutiliza la regla de acceso de `modules` (`accessibleModuleIds(scope)`); filtra por `title ILIKE` y `source ILIKE`. `packages/db/src/library.ts`: `selectBibliography(hospitalId, moduleIds, q)`.

| Endpoint | Rol | Respuestas |
| --- | --- | --- |
| `GET /api/library?moduleId=&q=` | activo | 200 `LibraryItem[]`; 404 si `moduleId` no accesible |

La edición de recursos se hace con `PUT /api/modules/:id` ([modules](../modules/design.md)); no hay endpoint propio.

## Pantalla

`/biblioteca`: `apps/web/src/routes/biblioteca.tsx` con `Select` de módulo, `Input` de búsqueda con *debounce* y listado agrupado; enlaces `target="_blank" rel="noopener noreferrer"`. El botón «Editar recursos» enlaza a la configuración del módulo (solo tutor/admin).

## Fuera del piloto

Ficheros subidos y categorías.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-BIB-01/02/04 | `library.int.test.ts` | Vitest + BD |
| CA-BIB-03 | `modules.schema.test.ts` | Vitest |
| UI | `e2e/library.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-25 — Creado (#2)

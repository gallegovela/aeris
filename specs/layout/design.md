# Diseño técnico · Layout y vista de residente

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `apps/web/src/styles/tokens.css` | `@theme` de Tailwind 4: `--color-ink:#122f45; --color-nav:#112f45; --color-teal:#086f69; --color-gold:#ab813b; --color-error:#a03e35; --color-bg:#f6f8f9; --color-line:#dce3e6; --color-text:#344b5d; --color-muted:#607384; --color-pale-green:#eaf4f1; --font-serif: Lora; --font-sans: Inter` |
| `apps/web/src/components/layout/AppShell.tsx` | Sidebar + Header + `<Outlet/>` + Footer |
| `apps/web/src/components/layout/nav-items.ts` | `navFor(roles: readonly Role[], viewAs: "staff"\|"resident"): NavSection[]` (función pura; unión de secciones) |
| `apps/web/src/components/layout/Sidebar.tsx`, `Header.tsx`, `Breadcrumbs.tsx`, `UserMenu.tsx` | UI |
| `apps/web/src/hooks/use-me.ts` | `useMe()` → `GET /api/me` (TanStack Query, `staleTime` 5 min) |
| `apps/web/src/hooks/use-view-mode.ts` | `useViewMode(): { mode: "staff"\|"resident"; toggle() }`, estado en `sessionStorage` |

`GET /api/me` lo define y entrega [`auth`](../auth/design.md) (#9); aquí solo se consume. `membership` es la del hospital activo (nulo si no hay hospital elegido). `HospitalSwitcher` (`apps/web/src/components/layout/HospitalSwitcher.tsx`) lista `memberships` activas y llama a `POST /api/session/switch`; con una sola, no se muestra. `navFor` recibe además `platformRoles`: con `platform_admin` y sin membresía solo devuelve «Hospitales».

## Vista de residente

Solo en cliente: `mode="resident"` cambia `navFor` y las rutas de práctica (`/estudio`, `/simulacros`, `/casos`) se sirven con el **mismo perfil** del docente. El servidor no tiene modo suplantación: las rutas de práctica aceptan cualquier rol activo y operan sobre `session.membershipId`. La exclusión de seguimiento/ranking se garantiza porque ambos parten de inscripciones `resident` ([courses](../courses/design.md), #13). Quien es residente y además tutor tiene las dos navegaciones; `navFor` recibe `rolesOf(membership)`. La barra muestra «Volver a tutoría» y una banda «Vista de residente: tu actividad de prueba no cuenta».

## Pantallas

Shell responsive (corte 940 px); componentes shadcn `Sheet` para el menú móvil, `DropdownMenu` para el usuario, `Breadcrumb`. Capturas de `diseño/` solo cubren administrador: las vistas de residente y móvil se **derivan** del sistema visual §1.5 y se marcan como derivadas.

## Seguridad

Ocultar en UI no es seguridad: cada ruta usa `authorize` (REG). `X-Robots-Tag` lo añade el middleware de la app.

## Fuera del piloto

Campana de notificaciones.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-NAV-01/02 | `nav-items.test.ts` + `roles.int.test.ts` (403) | Vitest |
| CA-NAV-03 | `e2e/layout.spec.ts` (proyecto móvil 390×844) | Playwright |
| CA-NAV-04 | `e2e/layout.spec.ts` + `curl -I` | Playwright |
| CA-NAV-05 | `e2e/preview-mode.spec.ts` y `tracking.int.test.ts` | Playwright + Vitest |
| CA-NAV-06 | `npm run lint:tokens` (script que busca `#[0-9a-f]{6}` fuera de `tokens.css`) | script |
| CA-NAV-07/08 | `e2e/hospital-switch.spec.ts` y `nav-items.test.ts` | Playwright + Vitest |
| CA-NAV-09 | `nav-items.test.ts` | Vitest |

## Historial de cambios

- 2026-12-29 — `navFor` recibe la lista de roles (#13)
- 2026-12-29 — `GET /api/me` pasa a `auth` (#9)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — `/api/me` con `memberships` y `platformRoles`, selector de hospital (Q9, Q10) (#2)

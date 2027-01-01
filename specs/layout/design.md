# Diseño técnico · Layout del campus

Requisitos: [README](README.md)

Solo cliente (`apps/web`), salvo el destino de la redirección del proveedor externo. Sin endpoints, tablas, migraciones ni dependencias nuevas. Consume `GET /api/me` y `POST /api/session/switch` ([auth](../auth/design.md)).

## Rutas

| Ruta | Armazón | Fichero |
| --- | --- | --- |
| `/` | no (portada, [landing](../landing/design.md)) | `routes/index.tsx` |
| `/acceso`, `/acceso/entrar`, `/acceso/perfil`, `/completar-datos` | no | sin cambios de ruta |
| `/inicio` | sí | `routes/inicio.tsx` |
| `/mi-perfil`, `/cursos`, `/cursos/$courseId` | sí | ya existen |

`routes/campus.tsx` exporta `campusRoute`, ruta sin segmento (`createRoute({ getParentRoute: () => rootRoute, id: "campus", component: CampusLayout })`). Las rutas con armazón cambian su `getParentRoute` a `campusRoute`. En `main.tsx`:

```ts
rootRoute.addChildren([
  landingRoute, emailRoute, enterRoute, profileRoute, completeDataRoute,
  campusRoute.addChildren([inicioRoute, myProfileRoute, coursesRoute, courseRoute]),
])
```

`routes/home.tsx` y `components/app-nav.tsx` se borran. `root.tsx` queda en `<Outlet />` más la redirección por paso pendiente, con `OPEN = ["/", "/acceso", "/acceso/entrar"]`.

`CampusLayout`, en este orden:

1. `me.isPending` → «Cargando…».
2. `me.isError` → `role="alert"` con `me.error.message`.
3. `me.data === null` → `<Navigate to="/acceso" />`.
4. `<AppShell me={me.data}><Outlet /></AppShell>`.

Las páginas del campus cambian su `<main>` por `<div>` (el `<main>` es del armazón), conservan las clases y pierden su `<Navigate to="/acceso" />`.

## Lógica pura

### `apps/web/src/lib/roles.ts`

```ts
export type CampusRole = "platform_admin" | "admin" | "tutor" | "resident";
export const ROLE_LABELS: Record<CampusRole, string>; // «Administrador de plataforma», «Administrador», «Tutor», «Residente»
/** Roles de la membresía del hospital activo; [] sin membresía o suspendida. Usa `rolesOf` de `@aeris/shared`, sin `member`. */
export function membershipRoles(me: Pick<MeResponse, "membership">): ("admin" | "tutor" | "resident")[];
/** El mayor: platform_admin > admin > tutor > resident; `null` sin ninguno. */
export function campusRole(me: Pick<MeResponse, "membership" | "platformRoles">): CampusRole | null;
/** Alias de la membresía; si no hay, nombre y apellidos; si no, el correo. */
export function displayName(me: Pick<MeResponse, "account" | "membership">): string;
```

### `apps/web/src/components/layout/nav-items.ts`

Sin JSX ni iconos.

```ts
export type NavItemId = "home" | "modules" | "simulations" | "question-bank" | "library"
  | "progress" | "achievements" | "ranking" | "courses" | "tracking" | "achievement-review"
  | "staff-ranking" | "profiles" | "hospitals" | "platform-admins";
export type NavItem = { id: NavItemId; label: string; to?: "/inicio" | "/cursos" | "/modulos" | "/banco" | "/biblioteca" | "/simulacros" }; // sin `to`: «Próximamente»
export type NavSection = { id: "top" | "campus" | "training" | "tutoring" | "admin" | "platform"; title: string | null; items: NavItem[] };
export function navFor(me: Pick<MeResponse, "membership" | "platformRoles">): NavSection[];
export function sectionTitle(pathname: string): string; // «Inicio», «Cursos» (también `/cursos/x`), «Módulos» (también `/modulos/x`, #31), «Banco de preguntas» (`/banco` y `/banco/x`, #38), «Simulacros» (`/simulacros` y `/simulacros/x`, #47), «Mi perfil»; otro: «»
```

Una tabla constante declara cada opción una vez con `roles: ("admin"|"tutor"|"resident")[]` (o `"all"` / `"platform"`), en el orden de la tabla del README. `navFor` filtra por `membershipRoles` y `platformRoles` y omite las secciones vacías. Títulos: `null` (Inicio), «Campus», «Formación», «Tutoría», «Administración», «Plataforma». «Logros» y «Ranking anual» de Formación y de Tutoría son opciones distintas: quien es residente y tutor ve las dos.

### `apps/web/src/components/layout/hospital-choices.ts`

```ts
export type HospitalChoices =
  | { kind: "select"; value: string; options: { id: string; name: string }[] }
  | { kind: "label"; name: string }
  | { kind: "none" };
export function hospitalChoices(me: Pick<MeResponse, "memberships" | "hospital">): HospitalChoices;
```

`active` = membresías `status === "active"`. `select` si `active.length > 1`, o si `active.length === 1` y no es el hospital de la sesión. `value` es el `id` del hospital de la sesión si está en `active`; si no, `""`. En otro caso, `label` con `me.hospital.name`, o `none` sin hospital.

## Componentes (`apps/web/src/components/layout/`)

| Fichero | Contrato |
| --- | --- |
| `AppShell.tsx` | `AppShell({ me, children })`. Columna izquierda (`hidden desk:flex`, ancho `w-60`) con logo y `NavMenu`; a la derecha `Header`, `<main>` y `<footer>` |
| `Header.tsx` | `Header({ me })`. `<header>` `sticky top-0 z-10 h-14`: botón «Abrir menú» (`desk:hidden`), migas `<nav aria-label="Ruta">`, y en `hidden desk:flex` (a la derecha) `HospitalSwitcher` + `UserMenu` |
| `NavMenu.tsx` | `NavMenu({ sections, onNavigate?: () => void })`. `<nav aria-label="Principal">`. Con `to`: `<Link>` con `activeProps`. Sin `to`: `<span aria-disabled="true">` con la etiqueta y `<span>Próximamente</span>`; no enfocable. Icono por `id` (`lucide-react`) |
| `MobileMenu.tsx` | `MobileMenu({ me, open, onClose })`. `<dialog aria-label="Menú">` nativo abierto con `showModal()`; botón «Cerrar menú»; dentro `HospitalSwitcher`, `NavMenu`, nombre, rol (se omite si `campusRole` es `null`), enlace «Mi perfil» y `LogoutButton`. `onClose` en el evento `close`; navegar lo cierra |
| `HospitalSwitcher.tsx` | `HospitalSwitcher({ me })`. `select` → `<select aria-label="Hospital">` (opción «Elige un hospital», deshabilitada, si `value === ""`); `label` → `<span>`; `none` → nada. Usa `useSwitchHospital`; el error va en `role="alert"` |
| `UserMenu.tsx` | `UserMenu({ me })`. Botón con `popoverTarget` cuyo nombre accesible es «Menú de usuario: {nombre} {rol}» (prefijo en `sr-only`); sin rol (`campusRole` es `null`), «Menú de usuario: {nombre}» y no se pinta el rol. `div popover="auto"` con `Link` «Mi perfil» y `LogoutButton`, con las clases `fixed inset-auto top-14 right-4 m-0`: arriba a la derecha, justo bajo la cabecera y su botón (sin ellas el popover nativo sale centrado). No usa CSS *anchor positioning*. Cierra al navegar (`hidePopover()`). Sin dependencias: popover nativo |

Pie: `Cirugía General y del Aparato Digestivo` + ` · {me.hospital.name}` si hay hospital.

El logo es `<img src="/img/aeris.png" alt="AERIS">`, enlazado a `/inicio`.

## Hooks

- `apps/web/src/hooks/use-switch-hospital.ts` — `useSwitchHospital()`: `useMutation` de `POST /api/session/switch`; `onSuccess` navega a `/inicio`; `onSettled` invalida `ME_KEY`. Lo usan `HospitalSwitcher` e Inicio.
- `components/logout-button.tsx` — `onSuccess` navega a `/` antes de invalidar `ME_KEY` (así el armazón no salta a `/acceso`).

No hay `use-view-mode` ni modo de vista.

## Inicio (`routes/inicio.tsx`)

En este orden, dentro de un `<div>`:

| Condición | Contenido |
| --- | --- |
| siempre | `<h1>` «Hola, {account.firstName}» (sin nombre: «Hola») |
| `me.hospital` | `<p>` nombre del hospital |
| `campusRole(me) != null` | `<p>` `ROLE_LABELS[campusRole(me)]` |
| membresía activa | un `<p>` por línea de `grantLines(false, enrollments)` |
| membresía activa sin roles | «Sin cursos asignados» |
| membresía suspendida, o sin membresías, invitaciones ni rol de plataforma | «Acceso no disponible» |
| sin membresía, con membresías activas y sin rol de plataforma | «Elige un hospital» |
| sin membresía activa (nula o suspendida) y con activas | un botón por hospital activo (`useSwitchHospital`) |
| `invitations.length > 0` | enlace «Crear mi perfil» a `/acceso/perfil` |
| `campusRole(me) != null` | «Próximamente verás aquí tu actividad.» |

> **#33** cambia `navFor`, `hospitalChoices`, `AppShell` e Inicio (paneles y consulta de plataforma). Prevalece [dashboard/design](../dashboard/design.md) §Web.

## Entrada al campus

| Origen | Cambio |
| --- | --- |
| `routes/acceso/enter.tsx`, `routes/acceso/profile.tsx`, `routes/completar-datos.tsx` | `navigate({ to: "/inicio" })` |
| `routes/acceso/profile.tsx` «Volver al inicio» | `to="/inicio"` |
| `apps/server/src/auth/oidc.service.ts` (éxito) | `location: "/inicio"` |

No cambia la sesión ni los permisos.

## Estilos

`tokens.css` añade `--breakpoint-desk: 941px` (variante `desk:`). El oro de las migas, el teal de la opción activa (`bg-success-soft text-primary`) y la tinta salen de tokens. `index.css`: con `prefers-reduced-motion: reduce`, sin transiciones ni animaciones. Las capturas solo cubren administrador en escritorio: móvil, tutor y residente se **derivan** de §1.5.

## Seguridad

Ocultar en UI no es seguridad: cada ruta de la API usa `authorize`. El menú no se guarda ni decide nada en el servidor. `X-Robots-Tag` ya lo añade `app.ts`.

## Errores

| Caso | Respuesta | En pantalla |
| --- | --- | --- |
| `GET /api/me` 401 | — | redirección a `/acceso` |
| `GET /api/me` 5xx | — | mensaje en `role="alert"` |
| `POST /api/session/switch` 403 u otro | el de `auth` | `message` junto al selector |

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-NAV-04 | `e2e/layout.spec.ts` («noindex») | Playwright |
| CA-NAV-06 | `apps/web/src/styles/tokens.test.ts`: recorre `apps/web/src` y falla si hay `#[0-9a-fA-F]{3,8}\b` fuera de `tokens.css` | Vitest |
| CA-NAV-09, 10 | `nav-items.test.ts` («residente», «tutor», «administrador», «suma», «plataforma», «sin roles»); `lib/roles.test.ts` | Vitest |
| CA-NAV-09 | `e2e/layout.spec.ts` («solo de plataforma») | Playwright |
| CA-NAV-10, 11, 12, 15 | `e2e/layout.spec.ts` («menú», «Próximamente», «barra superior», «sin vista de residente») | Playwright |
| CA-NAV-13 | `e2e/layout.spec.ts` («390») | Playwright |
| CA-NAV-14 | `hospital-choices.test.ts`; `e2e/layout.spec.ts` («cambiar de hospital», «un solo hospital») | Vitest + Playwright |
| CA-NAV-16 | `e2e/layout.spec.ts` («sin sesión») | Playwright |
| CA-NAV-17 | ver [Entradas](#entradas-ca-nav-17) | Playwright + Vitest |

### Entradas (CA-NAV-17)

El *helper* `enter` acepta tres URL (`/inicio`, `/completar-datos`, `/acceso/perfil`), así que no demuestra el criterio. Cada camino termina con `await expect(page).toHaveURL(/\/inicio$/)` en la prueba indicada:

| Camino | Prueba que termina en `/inicio` |
| --- | --- |
| Enlace por correo | `e2e/login.spec.ts`, «el administrador sembrado entra…», tras `enter` |
| Proveedor externo | `e2e/sso.spec.ts`, **nueva** «un miembro activo entra con el proveedor y llega a Inicio» (`addValmeMember`); además `apps/server/test/oidc.int.test.ts` (`location: "/inicio"`) |
| Aceptar invitación | `e2e/login.spec.ts`, «invitado residente…», tras «Crear mi perfil» |
| Completar datos | `e2e/profile.spec.ts`, «completa sus datos antes de continuar», tras «Guardar» |

### Cierre de sesión

La portada muestra «Entrar al campus» también con sesión: ver ese enlace no demuestra que se haya salido. `e2e/login.spec.ts`, «el administrador sembrado…», tras «Cerrar sesión» (menú de usuario), comprueba en este orden:

1. el enlace «Entrar al campus» es visible;
2. `page.getByText("Sesión iniciada")` tiene 0 elementos;
3. tras `page.goto("/inicio")`, `toHaveURL(/\/acceso$/)`.

### Datos de los e2e

`e2e/support/db.ts`:

```ts
export async function addMember(
  email: string,
  hospital: "valme" | "prueba", // slug
  options?: { admin?: boolean; tutor?: string[]; resident?: string; names?: boolean },
): Promise<void>; // `resident`: nombre del curso; inserta `enrollment` con role 'resident' y sin `join_date`
export const addValmeMember: (email: string, options?) => Promise<void>; // addMember(email, "valme", options)
```

| Caso | Cuenta |
| --- | --- |
| Residente, tutor, administrador, suma | correo único + `addValmeMember` (`resident: "R2"`; `tutor: ["R2"]`; `admin: true`; `admin: true, tutor: ["R2"]`) |
| «cambiar de hospital» | correo único: `addMember(email, "valme", { admin: true })` y `addMember(email, "prueba", { tutor: ["R1"] })`. Roles distintos: en Valme hay «Perfiles» y en Prueba no. `multi@aeris.example` no sirve (residente R1 en los dos) |
| «un solo hospital» | correo único + `addValmeMember` |
| «solo de plataforma» | `plataforma@aeris.example` (seed de pruebas, sin membresía). Solo la usa ese caso entre los e2e: el límite es de 5 enlaces por hora y correo |

No hay proyecto móvil en `playwright.config.ts`: los casos móviles usan `page.setViewportSize({ width: 390, height: 844 })` y su título empieza por «390:».

## Historial de cambios

- 2027-01-01 — «Simulacros» enlaza a `/simulacros` (#47)
- 2027-01-01 — «Banco de preguntas» enlaza a `/banco` (#38)
- 2026-12-30 — «Módulos» enlaza a `/modulos` (#31)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — `/api/me` con `memberships` y `platformRoles`, selector de hospital (Q9, Q10) (#2)
- 2026-12-29 — `GET /api/me` pasa a `auth` (#9)
- 2026-12-29 — `navFor` recibe la lista de roles (#13)
- 2026-12-30 — Armazón del campus, `/inicio`, menú móvil y selector; sin vista de residente; `navFor(me)` (#26)
- 2026-12-30 — Revisión del arquitecto: pruebas de cierre de sesión y de cada entrada a `/inicio`, posición del menú de usuario, usuario sin rol y datos de los e2e (#26)
- 2026-12-31 — Remisión a `dashboard` para menú, selector, «Solo consulta» y paneles (#33)

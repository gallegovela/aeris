# Diseño técnico · Autenticación

Requisitos: [README](README.md) · Visión general: [plataforma/design](../plataforma/design.md) §Autenticación · Contratos de rutas y actor: [rules-engine](../rules-engine/design.md)

**Sin migraciones**: `account`, `invitation`, `magic_link`, `session`, `rate_limit`, `membership` y `platform_role_assignment` ya existen (#6). `SESSION_SECRET` no se usa: los tokens son aleatorios y en BD solo se guarda su SHA-256.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/auth.schema.ts` | esquemas Zod y tipos (§Contratos) |
| modificar | `packages/shared/src/course.ts`, `errors.ts`, `index.ts` | `anniversariesSince`, `courseAtJoin`; errores nuevos; reexportar |
| crear | `packages/db/src/auth.ts` (y exportar en `index.ts`) | repositorio (§Repositorio) |
| crear | `apps/server/src/auth/auth.routes.ts` | rutas de acceso, cambio de hospital y solicitud |
| crear | `apps/server/src/auth/auth.service.ts` | lógica (§Servicio) |
| crear | `apps/server/src/auth/session.ts` | `sessionResolver`, cookie |
| crear | `apps/server/src/auth/tokens.ts` | `newToken(): { token: string; hash: string }` (32 B base64url; SHA-256 hex), `hashToken(token): string` |
| crear | `apps/server/src/auth/rate-limit.ts` | límites por IP y correo |
| crear | `apps/server/src/auth/client-ip.ts` | IP del cliente |
| crear | `apps/server/src/auth/mailer.ts` | `Mailer` con Nodemailer |
| crear | `apps/server/src/http/origin.ts` | comprobación de `Origin` |
| crear | `apps/server/src/me/me.routes.ts`, `me.service.ts` | `GET /api/me` |
| modificar | `apps/server/src/app.ts`, `routes.ts`, `index.ts`, `config.ts`, `http/route.ts` | dependencias, registro, `PUBLIC_ROUTES` |
| modificar | `.env.example`, `.env.template`, `docker-compose.test.yml` | `MAIL_FROM` (§Configuración) |
| crear | `apps/server/src/config.test.ts` | validación de `APP_URL` |
| modificar | `apps/web/src/main.tsx`, `routes/home.tsx` | `QueryClientProvider`, rutas nuevas, pantalla provisional |
| crear | `apps/web/src/routes/acceso/{email,enter,profile}.tsx` | pantallas (§Web) |
| crear | `apps/web/src/lib/api.ts`, `hooks/use-me.ts`, `components/ui/{input,label}.tsx` | cliente `fetch`, `useMe`, campos de formulario (sin dependencias nuevas) |

## Contratos (`packages/shared/src/auth.schema.ts`)

Zod sin extensiones de OpenAPI; cada esquema exporta su tipo.

```ts
export const magicLinkRequestSchema = z.object({ email: z.email().max(254) });
export const redeemRequestSchema = z.object({ token: z.string().min(1).max(200) });
export const switchHospitalRequestSchema = z.object({ hospitalId: z.uuid() });
export const membershipRequestSchema = z.object({
  hospitalId: z.uuid(),
  alias: z.string().trim().refine((s) => [...s].length >= 2 && [...s].length <= 30), // como char_length
  role: z.enum(["resident", "tutor"]),
  course: z.number().int().min(1).max(5).optional(),
  joinDate: z.iso.date().optional(),
}).refine((v) => v.role !== "resident" || v.course !== undefined, { path: ["course"] });
// tutor: `course` y `joinDate` se ignoran y se guardan nulos.

export const membershipSchema = z.object({
  id: z.uuid(), hospitalId: z.uuid(), alias: z.string(),
  role: z.enum(["resident", "tutor", "admin"]),
  status: z.enum(["pending", "active", "rejected", "suspended"]),
  course: z.number().int().nullable(),   // curso ACTUAL (currentCourse), no el guardado
  joinDate: z.string().nullable(),
});
export const meResponseSchema = z.object({
  account: z.object({ email: z.string() }),
  membership: membershipSchema.nullable(),          // la del actor (hospital activo), con cualquier estado
  hospital: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(), // el de `membership`
  memberships: z.array(z.object({ hospitalId: z.uuid(), hospitalName: z.string(),
    role: membershipSchema.shape.role, status: membershipSchema.shape.status })),
  requestable: z.array(z.object({ hospitalId: z.uuid(), hospitalName: z.string() })), // invitación activa y sin membresía, o `rejected`
  platformRoles: z.array(z.literal("platform_admin")),
});
```

### `course.ts`

```ts
export function anniversariesSince(joinDate: string, today: string): number; // ≥ 0, sin tope; 29-02 cuenta el 01-03
export function courseAtJoin(current: number, joinDate: string | null, today: string): number | null;
// sin fecha → current; si no, current − aniversarios; null si el resultado < 1
```

`currentCourse` pasa a usar `anniversariesSince`, con el mismo comportamiento. Una fecha futura da 0 aniversarios y se admite.

### Errores (añadir a `ERRORS`)

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `RateLimited` | 429 | Demasiados intentos. Inténtalo más tarde. |
| `InvalidToken` | 400 | El enlace no es válido o ha caducado. |
| `NotInvited` | 403 | No tienes invitación para ese hospital. |
| `NotAMember` | 403 | No perteneces a ese hospital. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |
| `AlreadyMember` | 409 | Ya tienes un perfil o una solicitud en ese hospital. |
| `CourseMismatch` | 422 | La fecha de incorporación no encaja con el curso indicado. |

`NoActiveHospital`, `Unauthenticated`, `Forbidden` y `ValidationError` ya existen.

## Endpoints

| Método y ruta | `auth` · audiencia | Cuerpo | Respuestas |
| --- | --- | --- | --- |
| `POST /api/auth/magic-link` | `public` · `public` | `magicLinkRequestSchema` | 202 sin cuerpo (siempre); 422; 429 |
| `POST /api/auth/redeem` | `public` · `public` | `redeemRequestSchema` | 204 con `Set-Cookie`; 400 `InvalidToken` |
| `POST /api/auth/logout` | `session` · `self` | — | 204, borra la sesión y la cookie; 401 |
| `POST /api/session/switch` | `session` · `self` | `switchHospitalRequestSchema` | 204 con cookie nueva; 403 `NotAMember`; 401 |
| `POST /api/memberships/request` | `session` · `self` | `membershipRequestSchema` | 201 `membershipSchema`; 403 `NotInvited`; 409 `AliasTaken`/`AlreadyMember`; 422 `ValidationError`/`CourseMismatch`; 401 |
| `GET /api/me` | `session` · `self` | — | 200 `meResponseSchema`; 401 |

- Se declaran con `createRouter` + `defineRoute` y se montan con `app.route("/api", …)` en `routes.ts`. No se usa `router.use`.
- `PUBLIC_ROUTES` añade `"POST /api/auth/magic-link"` y `"POST /api/auth/redeem"`.
- No existe `GET /api/auth/callback`: lo sustituye `POST /api/auth/redeem`.
- Cada operación nueva añade su sonda en `PROBES` (`apps/server/test/support/privacy.ts`): `magic-link` `{ body: { email: "nadie@fixture.example" } }`; `redeem` `{ body: { token: "no-valido" } }`; `logout` `{}`; `switch` `{ body: { hospitalId: f.hospitalId } }`; `request` `{ body: { hospitalId: f.hospitalId, alias: "sonda", role: "tutor" } }`; `GET /api/me` `{}`. Las operaciones que leen la cookie no pueden fallar con 500 cuando el actor llega sin ella (resolutor de pruebas), y `GET /api/me` responde 401 si la cuenta del actor no existe.

## Aplicación

```ts
// app.ts
export interface AppDeps extends HealthDeps {
  db: ReturnType<typeof createDb>;
  resolveActor?: ActorResolver;
  mailer: Mailer;
  appUrl: string;
  now?: () => Date;             // reloj inyectable; por defecto () => new Date()
}
// auth/mailer.ts
export interface Mailer { sendMagicLink(to: string, url: string): Promise<void> }
export function createMailer(options: { smtpUrl: string; from: string }): Mailer;
// auth/session.ts
export const SESSION_COOKIE = "aeris_session";
export function sessionResolver(deps: { db: AppDeps["db"]; now?: () => Date }): ActorResolver;
export function setSessionCookie(c: Context, token: string, appUrl: string): void;
export function clearSessionCookie(c: Context, appUrl: string): void;
// http/origin.ts
export function originGuard(appUrl: string): MiddlewareHandler;
// auth/client-ip.ts
export function clientIp(c: Context): string;
// auth/rate-limit.ts
export const MAGIC_LINK_LIMITS = { perEmail: 5, perIp: 20, windowMs: 3_600_000 } as const;
export function allowMagicLink(db: AppDeps["db"], input: { email: string; ip: string }, now: Date): Promise<boolean>;
```

- `index.ts` pasa `resolveActor: sessionResolver({ db })`, `mailer: createMailer(…)` y `appUrl`. Es la **única** vía para fijar el actor.
- Orden en `createApp`: cabecera y log (añade `Referrer-Policy: no-referrer`) → `onError` → salud → `app.use("/api/*", originGuard(appUrl))` → `app.use("/api/*", actorContext(…))` → OpenAPI → rutas. Ambos `use` son `/api/*`, que el inventario admite.
- `originGuard`: en métodos distintos de `GET`, `HEAD` y `OPTIONS`, si hay cabecera `Origin` y no es igual a `new URL(appUrl).origin` (incluido `null`) → `DomainError("Forbidden")`. Sin cabecera se admite (los navegadores la envían en todo `POST` de otro origen; así siguen valiendo `curl` y las pruebas).

## Repositorio (`packages/db/src/auth.ts`)

`type Db = NodePgDatabase | Tx`. Los correos se comparan con `lower()`. Son consultas sobre la propia cuenta (cruzan hospitales por definición) o sobre tablas sin hospital; ninguna toca tablas privadas.

**Hospitales archivados (RF-AUT-16):** `canReceiveLink`, `findMemberships` y `findInvitedHospitals` unen con `hospital` y exigen `hospital.status = 'active'`. El rol de plataforma no depende del hospital. De ellas salen el actor, `/api/me`, el canje, el cambio de hospital y la solicitud.

```ts
export function canReceiveLink(db: Db, email: string): Promise<boolean>; // RF-AUT-01
export function insertMagicLink(db: Db, i: { tokenHash: string; email: string; expiresAt: Date; now: Date }): Promise<void>; // borra además las filas con expires_at <= now (minimización de datos)
export function consumeMagicLink(db: Db, tokenHash: string, now: Date): Promise<string | null>; // UPDATE … SET used_at WHERE used_at IS NULL AND expires_at > now RETURNING email
export function markEmailVerified(db: Db, accountId: string, now: Date): Promise<void>; // solo si es nulo
export function findAccount(db: Db, accountId: string): Promise<{ id: string; email: string } | null>;
export function findMemberships(db: Db, accountId: string): Promise<MembershipRecord[]>; // con nombre y slug del hospital; orden created_at desc
export function findPlatformRoles(db: Db, accountId: string): Promise<"platform_admin"[]>;
export function findInvitedHospitals(db: Db, email: string): Promise<{ hospitalId: string; hospitalName: string }[]>; // revoked_at IS NULL
export function createSession(db: Db, i: { idHash: string; accountId: string;
  active: { hospitalId: string; membershipId: string } | null; createdAt: Date; expiresAt: Date; lastSeenAt: Date }): Promise<void>;
export function findSession(db: Db, idHash: string, now: Date): Promise<SessionRecord | null>; // expires_at > now
export function updateSession(db: Db, idHash: string, set: Partial<{ activeHospitalId: string;
  activeMembershipId: string; lastSeenAt: Date; expiresAt: Date }>): Promise<void>;
export function deleteSession(db: Db, idHash: string): Promise<void>;
export function requestMembership(tx: Tx, i: { hospitalId: string; accountId: string; alias: string;
  role: "resident" | "tutor"; course: number | null; joinDate: string | null }):
  Promise<{ outcome: "created" | "reopened"; id: string } | { outcome: "exists" }>;
export function revokeHospitalAccess(tx: Tx, i: { hospitalId: string; accountId: string; now: Date }): Promise<void>;
export function countRateHit(db: Db, key: string, now: Date, windowMs: number): Promise<number>;
export function isUniqueViolation(error: unknown, constraint: string): boolean; // "23505", en el error o su `cause`
```

- `requestMembership`: `SELECT … FOR UPDATE` de la fila `(hospital_id, account_id)`. No existe → `INSERT` `pending`. `rejected` → `UPDATE` de la misma fila a `pending` con alias, rol, curso y fecha nuevos. Otro estado → `exists`. Transacción en `READ COMMITTED`.
- `revokeHospitalAccess`: `invitation.revoked_at = now` para (hospital, correo de la cuenta) sin revocar, y borra las sesiones de la cuenta con `active_hospital_id = hospitalId` **o nulo**. No cambia la membresía: `profiles` la suspende en la misma transacción.
- `countRateHit`: cubos de un minuto en `rate_limit`. Borra los de esa clave anteriores a `now − windowMs`, hace `INSERT … ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1` y devuelve la suma de la clave en la ventana (incluida la petición actual).

## Servicio

### Pedir enlace

1. La ruta llama a `allowMagicLink`. Clave `ip:<sha256>` primero (si pasa de 20 → 429 y **no** se cuenta el correo); después `email:<sha256 del correo en minúsculas>` (si pasa de 5 → 429). Se aplica igual tenga o no acceso el correo. Las peticiones rechazadas también cuentan.
2. Responde 202 y lanza **sin esperar** `issueMagicLink(deps, email): Promise<void>` (`void …catch`): `canReceiveLink` → si no, termina; `newToken`, `insertMagicLink` (caduca en 15 min) y `mailer.sendMagicLink(email, url)`. Todo el trabajo que depende del acceso queda fuera del tiempo de respuesta.
3. El fallo se registra con `{ error: error.name, email: <8 hex del SHA-256> }`; nunca el correo, el token ni la URL.

`url = <origen de APP_URL>/acceso/entrar#token=<token>`. Correo de texto plano, asunto «Tu enlace de acceso a AERIS», cuerpo: «Pulsa este enlace para entrar en AERIS. Caduca en 15 minutos y solo sirve una vez.», la URL y «Si no lo has pedido, ignora este correo.».

### Canjear

En una transacción:

1. `consumeMagicLink`; sin fila → `InvalidToken`.
2. `canReceiveLink` otra vez (puede haber habido una baja); si no → `InvalidToken` (la transacción revierte).
3. `pg_advisory_xact_lock(hashtextextended('aeris:account:' || email, 0))`, `ensureAccount` y `markEmailVerified`.
4. Si la petición trae cookie, `deleteSession` de la anterior.
5. `createSession`: con exactamente **una** membresía `active`, con ese hospital; si no, sin hospital. `expires_at = now + 12 h`.

No crea ninguna membresía.

### Sesión y actor (`sessionResolver`)

Devolver `null` significa **no hay actor** (401). En los demás casos devuelve un `Actor`, aunque `actor.membership` sea `null`.

1. Sin cookie o sin sesión vigente → sin actor (`null`).
2. Carga roles de plataforma y membresías de la cuenta (`findMemberships` ya excluye los hospitales archivados).
3. Con hospital en la sesión → `actor.membership` es esa membresía, con cualquier estado. Si no está en la lista (hospital archivado) → sin actor (`null`): se trata como una baja.
4. Sin hospital: una sola `active` → se usa **y se guarda** en la sesión (CA-AUT-16); dos o más → actor con `membership: null` y `needsHospitalChoice: true`; ninguna activa → la membresía más reciente, sin guardarla (así 403 `ProfileNotActive`); sin membresías → actor con `membership: null` y `needsHospitalChoice: false` (un invitado nuevo recibe 200 en `/api/me` y puede solicitar el perfil).
5. Renovación: si `now − last_seen_at > 5 min`, `last_seen_at = now` y `expires_at = min(now + 12 h, created_at + 30 días)`.

Cookie: `Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` y `Secure` solo si `APP_URL` empieza por `https:` (el stack de pruebas usa `http://aeris-web:3000`, donde el navegador descartaría una cookie `Secure`). La caducidad real la impone el servidor.

### Cambiar de hospital

Membresía `active` de la cuenta en ese hospital; si no, `NotAMember` y la sesión no cambia. En una transacción: crea la sesión nueva **conservando el `created_at`** de la anterior (no alarga el tope de 30 días) y borra la anterior.

### Solicitar perfil

1. El correo de la cuenta tiene invitación activa en `hospitalId`; si no, `NotInvited`. Es el único caso en que se acepta un `hospitalId` del cliente, y se valida contra la invitación.
2. Residente: `courseAtJoin(course, joinDate ?? null, madridToday(now))`; `null` → `CourseMismatch`. Tutor: curso y fecha nulos.
3. `requestMembership`; `exists` → `AlreadyMember`; violación de `membership_hospital_id_alias_uq` → `AliasTaken`; de `membership_hospital_id_account_id_uq` (dos envíos a la vez) → `AlreadyMember`.

### IP del cliente

`clientIp`: cabecera `X-Real-IP` si es una IP válida (`node:net` `isIP`); si no, la dirección del socket (`getConnInfo`); si no hay, `"unknown"`. No se lee `X-Forwarded-For`. El nginx del host debe **sobrescribirla** en el `location` de AERIS:

```nginx
proxy_set_header X-Real-IP $remote_addr;
```

Sin esa directiva un cliente podría fijarla, o todos compartirían el límite de 20/hora: es requisito previo a fusionar. La app solo publica en `127.0.0.1`.

## Web

| Ruta | Contenido |
| --- | --- |
| `/` | Título «AERIS». Sin sesión: enlace «Entrar al campus» → `/acceso`. Con sesión: «Sesión iniciada», hospital y rol (Residente, Tutor, Administrador, Plataforma) o «Solicitud pendiente» / «Acceso no disponible»; «Elige un hospital» si `membership` es nulo y hay varias membresías activas; un botón por hospital activo (su texto es el nombre del hospital) si hay varios; «Crear mi perfil» → `/acceso/perfil` si `requestable` no está vacío; «Cerrar sesión» |
| `/acceso` | campo «Correo» y botón «Enviar enlace»; después «Revisa tu correo» («Si tu correo tiene acceso, te hemos enviado un enlace. Caduca en 15 minutos.»). 429 → su mensaje |
| `/acceso/entrar` | lee `#token=` al montar (estado inicial perezoso), lo quita con `history.replaceState` y muestra el botón **«Entrar»**. **No llama a la API hasta que se pulsa.** Éxito → `/`. Sin token o 400 → mensaje de `InvalidToken` y enlace a `/acceso` |
| `/acceso/perfil` | requiere sesión (401 → `/acceso`); selector de hospital si `requestable` tiene más de uno; «Alias», «Rol» (Residente/Tutor), y solo para residente «Curso actual» (R1–R5) y «Fecha de incorporación (opcional)»; «Enviar solicitud» → `/` |

- `lib/api.ts`: `apiFetch<T>(path, init?): Promise<T>`; mismo origen, JSON; lanza `ApiError { status, code, message }`.
- `useMe()`: TanStack Query `["me"]`; 401 → `null` (sin reintentos). Entrar, salir, cambiar de hospital y solicitar invalidan la consulta.
- Formularios con `react-hook-form` + `zodResolver` sobre los esquemas compartidos. Elementos nativos y `Button`; textos en español; utilizable a 390 px. Sin literales de color fuera de `tokens.css`.

## Configuración

| Clave | Uso | Plantillas | Stack de pruebas |
| --- | --- | --- | --- |
| `APP_URL` (ya existía) | **obligatoria**, sin valor por defecto: `z.url({ protocol: /^https?$/ })` | ya está en ambas | la fija el compose |
| `SMTP_URL` (ya existía) | pasa a obligatoria en `loadConfig` | ambas | la fija el compose |
| `MAIL_FROM` (nueva, obligatoria) | remitente, p. ej. `AERIS <no-responder@dominio>` | ambas (`.env.example`: `AERIS <no-responder@<dominio>>`) | la fija `docker-compose.test.yml` en `web` y `tests`: `AERIS <no-responder@aeris.example>` |

`Config` añade `smtpUrl` y `mailFrom`; `REQUIRED_ENV_KEYS` añade `APP_URL`, `SMTP_URL` y `MAIL_FROM`; se quita el valor por defecto `http://localhost:3000`. Producción necesita las tres **antes de fusionar**, con `APP_URL` `https` (si faltan, la app no arranca tras el despliegue). En desarrollo local con `dev:web`, `APP_URL=http://localhost:5173` (comentario en `.env.template`), o el control de origen rechazará los `POST`.

## Dependencias

Nodemailer ya está (7.0.13). El desarrollador ejecuta `npm audit`: si sigue avisando sobre `nodemailer`, sube a la primera versión sin aviso (exacta) y lo anota en [stack](../plataforma/stack.md). Si el paquete no trae tipos, añade `@types/nodemailer` (devDependency, versión exacta).

## Seguridad y privacidad

Tokens y sesiones solo como hash; el token va en el fragmento y en el cuerpo del `POST`, nunca en ruta ni consulta; no se registran correos, cuerpos ni cookies; `GET /api/me` solo devuelve datos de quien llama; ninguna consulta toca datos de práctica ni de pacientes.

## Tests

| CA | Test (nombre que debe contener) | Tipo |
| --- | --- | --- |
| CA-AUT-01 | `apps/server/test/auth.int.test.ts` («un solo uso», «caducado») | Vitest + BD + Mailpit |
| CA-AUT-02 | `auth.int.test.ts` («sin acceso»: correo desconocido y membresías `rejected` y `suspended` sin invitación activa; 202 y ningún correo) | ídem |
| CA-AUT-19 | `auth.int.test.ts` («hospital archivado»: sin correo, sesión previa 401, cambio `NotAMember`, solicitud `NotInvited`, y el rol de plataforma sigue entrando) | ídem |
| CA-AUT-20 | `auth.int.test.ts` («cuenta de plataforma»: recibe enlace, entra, `/api/me` con `membership: null` y `platform_admin`) | ídem |
| CA-AUT-21 | `apps/server/src/config.test.ts` («APP_URL»: ausente, no URL, `ftp:`; `http` y `https` válidas) | Vitest `unit` |
| CA-AUT-03 | `auth.int.test.ts` («administradores del hospital») | ídem |
| CA-AUT-06 | `auth.int.test.ts` («baja completa») | Vitest + BD |
| CA-AUT-12 | `auth.int.test.ts` («no consume») y `e2e/login.spec.ts` | Vitest + Playwright |
| CA-AUT-04 | `apps/server/test/access-states.int.test.ts` (pendiente, rechazada y suspendida) | Vitest + BD |
| CA-AUT-05 | `packages/shared/src/course.test.ts` | Vitest `unit` |
| CA-AUT-07, 18 | `apps/server/test/rate-limit.int.test.ts` («por correo», «por IP») | Vitest + BD |
| CA-AUT-08..11, 16 | `apps/server/test/hospital-switch.int.test.ts` («dos hospitales», «sesión nueva», «baja parcial», «aprobada después») | Vitest + BD |
| CA-AUT-13, 14 | `apps/server/test/membership-request.int.test.ts` («curso actual», «tras un rechazo»; además 403, `AliasTaken`, `AlreadyMember`, `CourseMismatch`) y `course.test.ts` | Vitest + BD |
| CA-AUT-15 | `e2e/login.spec.ts` («administrador sembrado»; además «solicitud de perfil») | Playwright |
| CA-AUT-08 (pantalla) | `e2e/login.spec.ts` («elegir hospital»: `multi@aeris.example` ve «Elige un hospital», pulsa uno y ve su nombre y rol; pulsa el otro y cambia) | Playwright |
| CA-AUT-17 | `apps/server/test/origin.test.ts` (origen y atributos de la cookie, con `http` y `https`) | Vitest `unit` |

- Las pruebas de integración usan `withTempSchema`, `createApp` con `sessionResolver` real, un mailer real hacia `aeris-mailpit` (direcciones únicas) y reloj inyectado. Las invitaciones se insertan como dato.
- Las rutas de prueba con acción de hospital viven en el test, no en la aplicación.
- `e2e/login.spec.ts` lee el correo en `http://aeris-mailpit:8025` y, para la solicitud, inserta una invitación con correo único usando `pg` (`e2e/support/db.ts`, `search_path` = `DB_SCHEMA`); requiere `db:seed:test`. Envía un `X-Real-IP` propio de cada ejecución (`extraHTTPHeaders`) para no agotar el límite por IP.
- El límite por correo (5/hora) no lo evita `X-Real-IP` y PP-AUT-08, 12, 15 y 20 comparten BD. Cuentas fijas: `admin1@valme.example` solo en «administrador sembrado»; `multi@aeris.example` solo en «elegir hospital»; `admin2@valme.example` reservada para PP-AUT-12 (ningún e2e la usa); los demás escenarios e2e (incluidos «no consume» y «solicitud de perfil») usan correos únicos con invitación insertada.
- Para no canjear un token antiguo, el e2e borra antes de pedir el enlace (`DELETE http://aeris-mailpit:8025/api/v1/search?query=to:<correo>`) y espera con `expect.poll` a que llegue el mensaje.
- Los tests existentes que construyen `createApp` o llaman a `loadConfig` se adaptan a las dependencias y claves nuevas.

## Historial de cambios

- 2026-12-29 — Revisión del arquitecto: hospitales archivados, actor con `membership: null`, `APP_URL` obligatoria y validada, limpieza de enlaces caducados, cuentas fijas del e2e y tests añadidos (#11)
- 2026-12-29 — Diseño de 1a: `POST /api/auth/redeem` sustituye al callback, contratos, repositorio, sesión y actor, origen, IP, correo, pantallas y configuración; sin migraciones (#11)
- 2026-12-29 — `GET /api/me` pasa de `layout` a `auth`; resolutor de actor de 0b (#9)
- 2026-12-29 — Administradores iniciales sin invitación; alias de red de Mailpit (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Cuenta global, membresías, hospital activo y cambio de sesión (Q9) (#2)

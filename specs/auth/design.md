# Diseño técnico · Autenticación

Requisitos: [README](README.md) · Visión general: [plataforma/design](../plataforma/design.md) §Autenticación · Contratos de rutas y actor: [rules-engine](../rules-engine/design.md)

**Sin migraciones**: `account`, `invitation`, `magic_link`, `session`, `rate_limit`, `membership` y `platform_role_assignment` ya existen (#6). `SESSION_SECRET` no se usa: los tokens son aleatorios y en BD solo se guarda su SHA-256.

> Desde #13 la invitación fija rol y cursos: el detalle del modelo, los contratos de membresía y la aceptación están en [courses/design](../courses/design.md).
>
> Desde #20 la aceptación pide nombre, apellidos y alias (sin fecha de incorporación), `GET /api/me` devuelve además nombre y apellidos propios y el alias propuesto, `Mailer` añade `sendInvitation` y el mensaje de `AlreadyMember` es «Ya tienes un perfil en ese hospital.»: [courses/design](../courses/design.md). La regla de acceso (`canReceiveLink`) no cambia.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `packages/shared/src/auth.schema.ts` | esquemas Zod y tipos (§Contratos) |
| modificar | `packages/shared/src/course.ts`, `errors.ts`, `index.ts` | curso actual ([courses](../courses/design.md)); errores nuevos; reexportar |
| crear | `packages/db/src/auth.ts` (y exportar en `index.ts`) | repositorio (§Repositorio) |
| crear | `apps/server/src/auth/auth.routes.ts` | rutas de acceso, cambio de hospital y aceptación de invitación |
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
// acceptInvitationSchema, enrollmentSchema, membershipSchema y meResponseSchema: ver courses/design §Contratos (#13).
```

El curso actual está en [courses/design](../courses/design.md) §Curso actual. Una fecha futura da 0 aniversarios y se admite.

### Errores (añadir a `ERRORS`)

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `RateLimited` | 429 | Demasiados intentos. Inténtalo más tarde. |
| `InvalidToken` | 400 | El enlace no es válido o ha caducado. |
| `NotInvited` | 403 | No tienes invitación para ese hospital (también si ya está usada o retirada). |
| `NotAMember` | 403 | No perteneces a ese hospital. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |
| `AlreadyMember` | 409 | Ya tienes un perfil o una solicitud en ese hospital. |
| `CourseMismatch` | 422 | La fecha de incorporación no encaja con el curso de la invitación. |

`NoActiveHospital`, `Unauthenticated`, `Forbidden` y `ValidationError` ya existen.

## Endpoints

| Método y ruta | `auth` · audiencia | Cuerpo | Respuestas |
| --- | --- | --- | --- |
| `POST /api/auth/magic-link` | `public` · `public` | `magicLinkRequestSchema` | 202 sin cuerpo (siempre); 422; 429 |
| `POST /api/auth/redeem` | `public` · `public` | `redeemRequestSchema` | 204 con `Set-Cookie`; 400 `InvalidToken` |
| `POST /api/auth/logout` | `session` · `self` | — | 204, borra la sesión y la cookie; 401 |
| `POST /api/session/switch` | `session` · `self` | `switchHospitalRequestSchema` | 204 con cookie nueva; 403 `NotAMember`; 401 |
| `POST /api/memberships/accept` (#13) | `session` · `self` | `acceptInvitationSchema` | 201 `membershipSchema`; 403 `NotInvited`; 409 `AliasTaken`/`AlreadyMember`; 422 `ValidationError`/`CourseMismatch`; 401 |
| `GET /api/me` | `session` · `self` | — | 200 `meResponseSchema`; 401 |

- Se declaran con `createRouter` + `defineRoute` y se montan con `app.route("/api", …)` en `routes.ts`. No se usa `router.use`.
- `PUBLIC_ROUTES` añade `"POST /api/auth/magic-link"` y `"POST /api/auth/redeem"`.
- No existe `GET /api/auth/callback`: lo sustituye `POST /api/auth/redeem`.
- Cada operación nueva añade su sonda en `PROBES` (`apps/server/test/support/privacy.ts`): `magic-link` `{ body: { email: "nadie@fixture.example" } }`; `redeem` `{ body: { token: "no-valido" } }`; `logout` `{}`; `switch` `{ body: { hospitalId: f.hospitalId } }`; `accept` `{ body: { hospitalId: f.hospitalId, alias: "sonda" } }`; `GET /api/me` `{}`. Las operaciones que leen la cookie no pueden fallar con 500 cuando el actor llega sin ella (resolutor de pruebas), y `GET /api/me` responde 401 si la cuenta del actor no existe.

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
// Mailer, createMailer y el registro del envío: §Registro del envío (#16)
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
export type RateLimitKind = "ip" | "correo";
export function allowMagicLink(db: AppDeps["db"], input: { email: string; ip: string }, now: Date): Promise<RateLimitKind | null>; // null: permitida (#16)
```

- `index.ts` pasa `resolveActor: sessionResolver({ db })`, `mailer: createMailer(…)` y `appUrl`. Es la **única** vía para fijar el actor.
- Orden en `createApp`: cabecera y log (añade `Referrer-Policy: no-referrer`) → `onError` → salud → `app.use("/api/*", originGuard(appUrl))` → `app.use("/api/*", actorContext(…))` → OpenAPI → rutas. Ambos `use` son `/api/*`, que el inventario admite.
- `originGuard`: en métodos distintos de `GET`, `HEAD` y `OPTIONS`, si hay cabecera `Origin` y no es igual a `new URL(appUrl).origin` (incluido `null`) → `DomainError("Forbidden")`. Sin cabecera se admite (los navegadores la envían en todo `POST` de otro origen; así siguen valiendo `curl` y las pruebas).

## Repositorio (`packages/db/src/auth.ts`)

`type Db = NodePgDatabase | Tx`. Los correos se comparan con `lower()`. Son consultas sobre la propia cuenta (cruzan hospitales por definición) o sobre tablas sin hospital; ninguna toca tablas privadas.

**Hospitales archivados (RF-AUT-16):** `canReceiveLink`, `findMemberships`, `findInvitations` y `lockInvitation` unen con `hospital` y exigen `hospital.status = 'active'`. El rol de plataforma no depende del hospital. De ellas salen el actor, `/api/me`, el canje, el cambio de hospital y la aceptación.

```ts
export function canReceiveLink(db: Db, email: string): Promise<boolean>; // RF-AUT-01
export function insertMagicLink(db: Db, i: { tokenHash: string; email: string; expiresAt: Date; now: Date }): Promise<void>; // borra además las filas con expires_at <= now (minimización de datos)
export function consumeMagicLink(db: Db, tokenHash: string, now: Date): Promise<string | null>; // UPDATE … SET used_at WHERE used_at IS NULL AND expires_at > now RETURNING email
export function markEmailVerified(db: Db, accountId: string, now: Date): Promise<void>; // solo si es nulo
export function findAccount(db: Db, accountId: string): Promise<{ id: string; email: string } | null>;
export function findMemberships(db: Db, accountId: string): Promise<MembershipRecord[]>; // con nombre y slug del hospital; orden created_at desc
export function findPlatformRoles(db: Db, accountId: string): Promise<"platform_admin"[]>;
export function findInvitations(db: Db, email: string): Promise<InvitationRecord[]>; // revoked_at y used_at nulos
export function createSession(db: Db, i: { idHash: string; accountId: string;
  active: { hospitalId: string; membershipId: string } | null; createdAt: Date; expiresAt: Date; lastSeenAt: Date }): Promise<void>;
export function findSession(db: Db, idHash: string, now: Date): Promise<SessionRecord | null>; // expires_at > now
export function updateSession(db: Db, idHash: string, set: Partial<{ activeHospitalId: string;
  activeMembershipId: string; lastSeenAt: Date; expiresAt: Date }>): Promise<void>;
export function deleteSession(db: Db, idHash: string): Promise<void>;
// lockInvitation, createMember, markInvitationUsed, findMembership: firmas en courses/design §Repositorio
export function revokeHospitalAccess(tx: Tx, i: { hospitalId: string; accountId: string; now: Date }): Promise<void>;
export function countRateHit(db: Db, key: string, now: Date, windowMs: number): Promise<number>;
export function isUniqueViolation(error: unknown, constraint: string): boolean; // "23505", en el error o su `cause`
```

- `revokeHospitalAccess`: `invitation.revoked_at = now` para (hospital, correo de la cuenta) sin revocar ni usar, y borra las sesiones de la cuenta con `active_hospital_id = hospitalId` **o nulo**. No cambia la membresía: `profiles` la suspende en la misma transacción.
- `countRateHit`: cubos de un minuto en `rate_limit`. Borra los de esa clave anteriores a `now − windowMs`, hace `INSERT … ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1` y devuelve la suma de la clave en la ventana (incluida la petición actual).

## Servicio

### Pedir enlace

1. La ruta llama a `allowMagicLink`. Clave `ip:<sha256>` primero (si pasa de 20 → 429 y **no** se cuenta el correo); después `email:<sha256 del correo en minúsculas>` (si pasa de 5 → 429). Se aplica igual tenga o no acceso el correo. Las peticiones rechazadas también cuentan.
2. Responde 202 y lanza **sin esperar** `issueMagicLink(deps, email, trace): Promise<void>` (`void`; la función no rechaza nunca): `canReceiveLink` → si no, termina; `newToken`, `insertMagicLink` (caduca en 15 min) y `mailer.sendMagicLink(email, url)`. Todo el trabajo que depende del acceso queda fuera del tiempo de respuesta.
3. Cada paso y cada fallo se registran según §Registro del envío (#16); nunca el correo, el token ni la URL.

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
3. Con hospital en la sesión → `actor.membership` es esa membresía (`isAdmin`, `status` e inscripciones con el curso **actual**, [courses](../courses/design.md) §Sesión y actor), con cualquier estado. Si no está en la lista (hospital archivado) → sin actor (`null`): se trata como una baja.
4. Sin hospital: una sola `active` → se usa **y se guarda** en la sesión (CA-AUT-16); dos o más → actor con `membership: null` y `needsHospitalChoice: true`; ninguna activa → la membresía más reciente, sin guardarla (así 403 `ProfileNotActive`); sin membresías → actor con `membership: null` y `needsHospitalChoice: false` (un invitado nuevo recibe 200 en `/api/me` y puede aceptar su invitación).
5. Renovación: si `now − last_seen_at > 5 min`, `last_seen_at = now` y `expires_at = min(now + 12 h, created_at + 30 días)`.

Cookie: `Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` y `Secure` solo si `APP_URL` empieza por `https:` (el stack de pruebas usa `http://aeris-web:3000`, donde el navegador descartaría una cookie `Secure`). La caducidad real la impone el servidor.

### Cambiar de hospital

Membresía `active` de la cuenta en ese hospital; si no, `NotAMember` y la sesión no cambia. En una transacción: crea la sesión nueva **conservando el `created_at`** de la anterior (no alarga el tope de 30 días) y borra la anterior.

### Aceptar invitación (#13)

Ver [courses/design](../courses/design.md) §Aceptar invitación. Es el único caso en que se acepta un `hospitalId` del cliente, y se valida contra la invitación.

### IP del cliente

`clientIp`: cabecera `X-Real-IP` si es una IP válida (`node:net` `isIP`); si no, la dirección del socket (`getConnInfo`); si no hay, `"unknown"`. No se lee `X-Forwarded-For`. El nginx del host debe **sobrescribirla** en el `location` de AERIS:

```nginx
proxy_set_header X-Real-IP $remote_addr;
```

Sin esa directiva un cliente podría fijarla, o todos compartirían el límite de 20/hora: es requisito previo a fusionar. La app solo publica en `127.0.0.1`.

## Registro del envío (#16)

Solo `apps/server`. Sin migraciones, dependencias, variables de entorno ni cambios en `web`, en `packages/*` o en las respuestas HTTP. Se usa el `logger` de `src/logger.ts` (sin cambios), llamando siempre `logger.<nivel>(objeto, mensaje)`.

### Ficheros

| Acción | Ruta (`apps/server/`) | Contenido |
| --- | --- | --- |
| crear | `src/auth/mail-log.ts` | huella, identificador, saneado, diagnóstico, resumen de `SMTP_URL` y verificación al arrancar |
| crear | `src/auth/mail-log.test.ts` | tests unitarios |
| modificar | `src/auth/mailer.ts` | devuelve el acuse y expone `verify` |
| modificar | `src/auth/rate-limit.ts` | devuelve qué límite se supera |
| modificar | `src/auth/auth.service.ts`, `auth.routes.ts` | líneas de cada solicitud |
| modificar | `src/app.ts` | `AppDeps.smtpSecrets?` y `smtpUnreliable?` |
| modificar | `src/index.ts` | pasa `smtpSecrets` y `smtpUnreliable`; `void checkMail(…)` tras `serve` |
| modificar | `test/support/auth.ts` | `withAuth` admite `{ smtpUrl }` y pasa a la app `smtpSecrets` y `smtpUnreliable` |
| modificar | `src/health.test.ts`, `test/authorize.test.ts`, `test/origin.test.ts`, `test/privacy.int.test.ts`, `test/routes.test.ts` | el mailer falso devuelve `{}` |
| crear | `test/mail-log.int.test.ts` | CA-AUT-22..26 con BD |
| crear | `test/mail-startup.int.test.ts` | CA-AUT-27 sobre `AERIS_RUNTIME_DIR` |
| crear | `test/support/smtp.ts` | servidor SMTP falso y captura del `logger` |

### Contratos

```ts
// auth/mailer.ts
export interface MailReceipt { messageId?: string; response?: string }
export interface Mailer { sendMagicLink(to: string, url: string): Promise<MailReceipt> }
export interface SmtpMailer extends Mailer { verify(): Promise<void> }
export function createMailer(options: { smtpUrl: string; from: string }): SmtpMailer;
// AppDeps.mailer sigue siendo `Mailer`. verify = `await transport.verify()`.

// auth/mail-log.ts
export function emailFingerprint(email: string): string;   // hashToken(email.toLowerCase()).slice(0, 8)
export function newRequestId(): string;                    // randomBytes(8).toString("hex")
export interface MailTrace { email: string; requestId: string } // email = huella, nunca la dirección
export interface SmtpSummary {
  parsed: boolean;
  host?: string; port?: number; secure?: boolean; hasCredentials?: boolean;
}
export function describeSmtpUrl(smtpUrl: string): SmtpSummary;
export function smtpSecrets(smtpUrl: string): string[];
export function addressSecrets(address: string): string[];  // [dirección, parte local si tiene 3 caracteres o más]
export function sanitize(text: string, secrets?: readonly string[]): string;
export interface MailDiagnostic {
  name: string; code?: string; command?: string; responseCode?: number; message?: string;
}
export function diagnose(
  error: unknown,
  secrets?: readonly string[],
  options?: { omitMessage?: boolean },
): MailDiagnostic;
export function checkMail(deps: { mailer: SmtpMailer; smtpUrl: string; appUrl: string }): Promise<void>; // no rechaza nunca
```

`AppDeps` y `AuthDeps` añaden, opcionales, `smtpSecrets?: readonly string[]` y `smtpUnreliable?: boolean`. `index.ts` pasa `smtpSecrets(config.smtpUrl)` y `!describeSmtpUrl(config.smtpUrl).parsed`; `authRoutes` los copia a `AuthDeps`.

- **`describeSmtpUrl`**: `new URL(smtpUrl)` dentro de `try`. La URL **no es fiable** (`{ parsed: false }`, sin más campos) si lanza, si el protocolo no es `smtp:` o `smtps:`, si no hay `hostname`, si hay un `@` en `pathname`, `search` o `hash`, o si el texto contiene `@` y `url.username` está vacío. Motivo: un `#`, `/` o `?` sin codificar en la contraseña no hace fallar el análisis, sino que convierte un trozo de ella en nombre de servidor (`smtp://usuario:P@ss#1@smtp.example.org:587` da contraseña `P` y servidor `ss`). Si es fiable: `host = hostname`; `secure = protocol === "smtps:"` o parámetro `secure=true`; `port = Number(url.port)` o, sin puerto, 465 si `secure` y 587 si no; `hasCredentials = username !== ""`.
- **`smtpSecrets`**: la URL completa; y el usuario y la contraseña, codificados y decodificados (`decodeURIComponent` en `try`). Siempre que la URL **no sea fiable** (`describeSmtpUrl(…).parsed === false`, no solo cuando `new URL` lanza), se toman por texto: la parte entre `://` y el último `@`, separada por el primer `:`. Se descartan los valores de menos de 3 caracteres.
- **`addressSecrets`**: la dirección y, si tiene 3 caracteres o más, su parte local (una respuesta como «user juan.perez unknown» escribiría un nombre). Puede tapar palabras inofensivas como `info`; se acepta.
- **`sanitize`**, en este orden: (1) cada secreto, de más largo a más corto y sin distinguir mayúsculas → `[oculto]`; (2) `[a-z][a-z0-9+.-]*://\S+` → `[url]`; (3) `token=[^\s&"'<>]+` → `token=[oculto]`; (4) `[^\s<>"'(),;:]+@[^\s<>"'(),;:]+` → `[correo]`; (5) secuencias `[A-Za-z0-9+/_=-]{24,}` (tokens, hashes, base64 de credenciales) → `[oculto]`; (6) saltos y espacios seguidos → un espacio; (7) recorte a 300 caracteres. El recorte va **al final**, para no dejar medio secreto.
- **`diagnose`**: si el valor no es `Error` → `{ name: "unknown" }`. Solo si es el error de consulta de Drizzle (tiene las propiedades `query` y `params`; su mensaje lleva la consulta y sus **parámetros**: correo y hash del token) la fuente es `error.cause`; si ese error no tiene un `cause` de tipo `Error`, se devuelve solo `name` (y `code` si lo hay), **sin `message`**. En cualquier otro error, incluidos los de Nodemailer aunque traigan `cause`, la fuente es `error`. Copia solo `name`, `code` y `command` (texto, saneados), `responseCode` (número) y `message = sanitize(response ?? message)`. Con `omitMessage: true` (URL no fiable) no incluye `message`: un `ENOTFOUND ss` filtraría un trozo de la contraseña. Nada más: ni `stack` ni el objeto (Nodemailer añade `rejected` y `rejectedErrors` con la dirección).
- **Secretos de cada solicitud**: `issueMagicLink` usa `[...(deps.smtpSecrets ?? []), ...addressSecrets(address)]` en el diagnóstico de `mail.failed` (con `omitMessage: deps.smtpUnreliable`) y en el `response` de `mail.accepted`.

### Sucesos

`T` = `{ email: <huella>, requestId }`. La clave `event` es estable (los tests filtran por ella); el mensaje es el texto en español.

| `event` | Nivel | Campos además de `event` | Mensaje |
| --- | --- | --- | --- |
| `mail.config` | info | `SmtpSummary` + `appOrigin` | `configuración de correo` |
| `mail.verify_ok` | info | ídem | `servidor de correo verificado` |
| `mail.verify_failed` | error | ídem + `error: MailDiagnostic` | `no se ha podido verificar el servidor de correo` |
| `mail.requested` | info | `T` | `solicitud de enlace recibida` |
| `mail.rate_limited` | warn | `T`, `limit: "ip" \| "correo"` | `solicitud de enlace rechazada por límite` |
| `mail.no_access` | info | `T` | `no se envía el enlace: el correo no tiene acceso` |
| `mail.sending` | info | `T` | `enviando el enlace` |
| `mail.accepted` | info | `T`, `durationMs`, `messageId?`, `response?` (saneada) | `enlace aceptado por el servidor de correo` |
| `mail.failed` | error | `T`, `stage`, `durationMs`, `error` | `no se ha podido enviar el enlace` |

- `stage`: `"comprobar acceso"` (`canReceiveLink`), `"guardar enlace"` (`insertMagicLink`) o `"enviar"` (`sendMagicLink`). `durationMs`: desde que empieza `issueMagicLink` hasta el resultado (`performance.now()`, redondeado; no el reloj inyectable).
- `messageId` se registra tal cual (lo genera Nodemailer con el dominio del remitente; lleva `@` pero no es la dirección del destinatario). Ningún texto dice «entregado»: que el servidor acepte no significa que llegue al buzón.
- La ruta genera `T` tras la validación Zod (un 422 no registra líneas de correo), registra `mail.requested`, llama a `allowMagicLink` y, si devuelve un límite, registra `mail.rate_limited` y lanza `RateLimited`. Si `allowMagicLink` falla (BD caída), se comporta como hoy (500, `handleError`).
- `issueMagicLink(deps: AuthDeps, email: string, trace: MailTrace): Promise<void>`.
- `checkMail` calcula `appOrigin = new URL(appUrl).origin`, registra `mail.config`, ejecuta `mailer.verify()` y registra el resultado, con `smtpSecrets(smtpUrl)` en el diagnóstico y `omitMessage: !describeSmtpUrl(smtpUrl).parsed`. `index.ts`: `const mailer = createMailer(…)`, se pasa a `createApp` y, **después** de `serve`, `void checkMail({ mailer, smtpUrl, appUrl })`. Ni se espera ni participa en `/api/health`. Se usan los tiempos de espera por defecto de Nodemailer (cambiarlos está fuera de alcance).
- Si `createTransport` lanzase con una `SMTP_URL` ilegible, el comportamiento de arranque no cambia respecto a hoy.

### Cómo seguir un correo

```sh
printf '%s' correo@dominio | sha256sum | cut -c1-8   # correo en minúsculas
docker compose -p aeris-prod logs app | grep <huella>
```

## Proveedores externos (#19)

**Sin migraciones.** Una dependencia nueva, aprobada en #18: `openid-client` 6.x en `apps/server`, con versión exacta (`npm install --save-exact -w @aeris/server openid-client@6`).

```mermaid
sequenceDiagram
  participant N as Navegador
  participant A as AERIS
  participant P as Proveedor
  N->>A: GET /api/auth/oidc/{id}/start
  A->>N: 302 y cookie aeris_oidc (10 min)
  N->>P: autenticación
  P->>N: 302 con code y state
  N->>A: GET /api/auth/oidc/{id}/callback
  A->>P: canje del código (servidor a servidor)
  P->>A: ID token / userinfo
  A->>N: 302 a / con aeris_session, o a /acceso?error=…
```

### Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| crear | `apps/server/src/auth/providers.ts` | catálogo y credenciales |
| crear | `apps/server/src/auth/oidc.ts` | adaptador OpenID Connect (único que importa `openid-client`) |
| crear | `apps/server/src/auth/oidc-flow.ts` | cookie del intento |
| crear | `apps/server/src/auth/oidc.service.ts` | lógica de inicio y vuelta, y registro |
| crear | `apps/server/src/auth/oidc.routes.ts` | rutas |
| crear | `apps/server/src/auth/open-session.ts` | regla de acceso y sesión, compartida con el canje |
| modificar | `apps/server/src/auth/auth.service.ts` | `redeemToken` usa `openSession` (sin cambiar su comportamiento) |
| modificar | `apps/server/src/auth/rate-limit.ts` | `OIDC_LIMITS`, `allowOidc` |
| modificar | `apps/server/src/{app,routes,index,config}.ts`, `http/route.ts` | dependencias, registro, configuración y `PUBLIC_ROUTES` |
| modificar | `packages/shared/src/auth.schema.ts` | contratos nuevos (ya reexportado) |
| modificar | `apps/web/src/routes/acceso/email.tsx` | botones, mensajes y enlace a condiciones |
| crear | `apps/web/public/condiciones.html` | condiciones y privacidad |
| modificar | `.env.example`, `.env.template`, `docker-compose.test.yml` | variables opcionales |
| crear/modificar | tests (§Tests de #19) | |

### Catálogo y credenciales (`providers.ts`)

```ts
export interface ProviderDefinition {
  id: string;        // /^[a-z][a-z0-9-]*$/; forma la URL y el nombre de las variables
  label: string;     // texto del botón: «Continuar con <label>»
  issuer: string;    // emisor que declaran los metadatos y el ID token, https
  discoveryUrl?: string; // documento de descubrimiento (URL completa con /.well-known/), https; solo si no cuelga del emisor
  scope: string;
  pkce: boolean;
  nonce: boolean;
  authParams?: Readonly<Record<string, string>>;
}
export interface ProviderCredentials { clientId: string; clientSecret: string }
export type EnabledProvider = ProviderDefinition & ProviderCredentials;
export const PROVIDERS: readonly ProviderDefinition[];
export function providerEnvKeys(id: string): { clientId: string; clientSecret: string };
// "OIDC_<ID en mayúsculas, "-" → "_">_CLIENT_ID" y "…_CLIENT_SECRET"
export function enabledProviders(
  env: NodeJS.ProcessEnv,
  catalog?: readonly ProviderDefinition[],   // por defecto PROVIDERS
): { providers: EnabledProvider[]; incomplete: { provider: string; missing: string }[] };
```

| `id` | `label` | `issuer` | `discoveryUrl` | `scope` | `pkce` | `nonce` | `authParams` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `google` | Google | `https://accounts.google.com` | — | `openid email` | sí | sí | `prompt=select_account` |
| `linkedin` | LinkedIn | `https://www.linkedin.com` | `https://www.linkedin.com/oauth/.well-known/openid-configuration` | `openid email` | no | no | — |

- Un valor vacío o solo de espacios cuenta como ausente. Con las dos variables → activo; con una → inactivo y figura en `incomplete` (`missing` = nombre de la variable que falta); sin ninguna → inactivo.
- El orden de `providers` es el del catálogo (orden de los botones).
- Añadir un proveedor OpenID Connect: una entrada en `PROVIDERS` y sus dos variables. Nada más.
- **LinkedIn**, según su [documentación oficial](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2) (actualizada en 2024-08, consultada en la revisión del arquitecto): el descubrimiento está bajo `/oauth` pero declara `issuer: "https://www.linkedin.com"` (de ahí `discoveryUrl`); permisos `openid` y `email`; `email` y `email_verified` (booleano) son opcionales; no menciona PKCE ni `nonce`, que quedan desactivados. `state` más el secreto de cliente protegen el intercambio.
- **Sin verificar:** que el documento público de LinkedIn declare hoy lo mismo. Se consulta antes de usarlo en producción y se prueba con un acceso real tras el despliegue (Comprobaciones manuales); cualquier ajuste es un cambio de esa entrada.

### Adaptador (`oidc.ts`)

```ts
export interface FlowChecks { state: string; nonce?: string; codeVerifier?: string }
export interface ExternalProvider {
  id: string;
  label: string;
  pkce: boolean;
  nonce: boolean;
  secrets: readonly string[];   // para sanear el registro
  authorizationUrl(checks: FlowChecks, redirectUri: string): Promise<URL>;
  /** `callbackUrl` es `redirectUri` más la consulta recibida. `null`: sin correo verificado. */
  verifiedEmail(callbackUrl: URL, checks: FlowChecks): Promise<string | null>;
}
export function createOidcProvider(
  provider: EnabledProvider,
  options?: { allowInsecureIssuer?: boolean },
): ExternalProvider;
```

- `createOidcProvider` lanza `Error` si `issuer` o `discoveryUrl` no son `https` y no lleva `allowInsecureIssuer`. Esa opción **solo se pasa desde los tests** (argumento de función): no hay variable de entorno, ajuste ni `NODE_ENV` que la active, e `index.ts` no la usa.
- Descubrimiento perezoso en el primer uso (nunca al arrancar) y en caché; si falla no se guarda y se reintenta en la siguiente petición: `client.discovery(new URL(discoveryUrl ?? issuer), clientId, clientSecret, undefined, { timeout: 10, execute: [client.enableNonRepudiationChecks, …(allowInsecureIssuer ? [client.allowInsecureRequests] : [])] })`. La autenticación del cliente es la de la librería por defecto (`client_secret_post`).
- **Emisor y descubrimiento distintos:** con una URL que contiene `/.well-known/`, `openid-client` 6 la pide tal cual y no compara ese texto con el `issuer` declarado; el `iss` del ID token se sigue validando contra los metadatos. **El desarrollador lo confirma en el código de la librería.** En todos los casos, tras el descubrimiento el adaptador exige `config.serverMetadata().issuer === issuer`; si no, lanza `Error` y no guarda la configuración. Si la librería no se comporta así, se pregunta antes de saltarse ninguna comprobación.
- `authorizationUrl`: `client.buildAuthorizationUrl` con `redirect_uri`, `scope`, `state`, `authParams`; `nonce` si `checks.nonce`; `code_challenge` (`calculatePKCECodeChallenge`) y `code_challenge_method=S256` si `checks.codeVerifier`. `response_type=code` lo pone la librería.
- `verifiedEmail`: `client.authorizationCodeGrant(config, callbackUrl, { expectedState: checks.state, expectedNonce: checks.nonce, pkceCodeVerifier: checks.codeVerifier, idTokenExpected: true })`. Fuente del correo: las *claims* del ID token si traen `email` **y** `email_verified`; si no, y hay `userinfo_endpoint`, `client.fetchUserInfo(config, access_token, claims.sub)`. No se mezclan las dos fuentes.
- Se acepta solo si `email_verified` es `true` o la cadena `"true"` y `email` pasa `z.email().max(254)`; devuelve el correo en minúsculas. En otro caso, `null`.
- Los tokens no salen de la función.

### Cookie del intento (`oidc-flow.ts`)

```ts
export const OIDC_COOKIE = "aeris_oidc";
export const OIDC_TTL_MS = 600_000;
export interface OidcFlow extends FlowChecks { provider: string; expiresAt: number }
export function sealFlow(flow: OidcFlow, key: Buffer): string;   // base64url(JSON) + "." + HMAC-SHA256 base64url
export function openFlow(value: string | undefined, key: Buffer, now: Date): OidcFlow | null;
// null: ausente, firma distinta (timingSafeEqual), JSON no válido o expiresAt <= now
```

- `key = randomBytes(32)`, creada al montar las rutas: sin variable nueva. Un reinicio anula los intentos a medias (se vuelve a pulsar el botón). La app es un solo proceso.
- Atributos: `HttpOnly; SameSite=Lax; Path=/api/auth/oidc; Max-Age=600` y `Secure` como la cookie de sesión. `Lax` la envía en la vuelta, que es una navegación `GET`.
- `state`, `nonce` y `codeVerifier` son `newToken().token` (43 caracteres base64url, válido como verificador PKCE).
- El servidor **no anota los intentos usados**. Una repetición la impiden el borrado de la cookie en el navegador y el código de un solo uso del proveedor: con una copia de la cookie, el canje del mismo código falla (`fallo`).

### Regla de acceso y sesión (`open-session.ts`)

```ts
/** false: el correo no tiene acceso; no escribe nada. Se llama dentro de una transacción. */
export function openSession(
  tx: Tx,
  i: { email: string; previousSession: string | undefined; sessionHash: string; now: Date },
): Promise<boolean>;
```

Contiene, sin cambios, los pasos 2 a 5 de §Canjear (`canReceiveLink`, cerrojo por cuenta, `ensureAccount`, `markEmailVerified`, borrado de la sesión anterior y `createSession`). `redeemToken` lanza `InvalidToken` si devuelve `false`.

### Rutas (`oidc.routes.ts`)

| Método y ruta | `auth` · audiencia | Respuesta |
| --- | --- | --- |
| `GET /api/auth/providers` | `public` · `public` | 200 `authProvidersResponseSchema` (lista vacía sin proveedores); 429 `RateLimited` |
| `GET /api/auth/oidc/{provider}/start` | `public` · `public` | 302 al proveedor con `aeris_oidc`; 302 a `/acceso?error=limite\|fallo`; 404 `NotFound` si no está activo |
| `GET /api/auth/oidc/{provider}/callback` | `public` · `public` | 302 a `/inicio` con `aeris_session` (#26), o a `/acceso?error=<código>`; 404 `NotFound` si no está activo |

```ts
// packages/shared/src/auth.schema.ts
export const authProvidersResponseSchema = z.object({
  providers: z.array(z.object({ id: z.string(), label: z.string() })),
});
export type AuthProvidersResponse = z.infer<typeof authProvidersResponseSchema>;
export const SSO_ERRORS = ["cancelado", "sin_correo", "sin_acceso", "fallo", "limite"] as const;
export type SsoError = (typeof SSO_ERRORS)[number];
```

- Parámetro de ruta declarado con `request: { params: z.object({ provider: z.string() }) }` (`z` de `@hono/zod-openapi`). La consulta de la vuelta no se declara (depende del proveedor): se lee de `c.req.url`.
- `PUBLIC_ROUTES` añade `"GET /api/auth/providers"`, `"GET /api/auth/oidc/{provider}/start"` y `"GET /api/auth/oidc/{provider}/callback"`.
- `start` y `callback` responden con `Cache-Control: no-store`. `redirectUri = <origen de APP_URL>/api/auth/oidc/<id>/callback`; nunca se toma de la petición. Las redirecciones a la web son rutas relativas fijas (sin redirección abierta).

**Límites** (`rate-limit.ts`, con `countRateHit`; las rechazadas también cuentan):

```ts
export const OIDC_LIMITS = { providers: 600, start: 100, callback: 100, windowMs: 3_600_000 } as const;
export function allowOidc(db: AppDeps["db"], kind: "providers" | "start" | "callback", ip: string, now: Date): Promise<boolean>;
// clave: `oidc-<kind>:<sha256 de la IP>`
```

Son más altos que los del enlace porque un hospital sale a Internet por una sola IP.

**Inicio** (`startLogin`): 1) proveedor activo; si no, `NotFound` (sin tocar la BD). 2) límite. 3) `state`, y `nonce` y `codeVerifier` si el proveedor los admite. 4) `authorizationUrl`; si falla → `sso.failed` (`stage: "iniciar"`) y `error=fallo`. 5) cookie y 302.

**Vuelta** (`finishLogin`), en este orden:

1. Proveedor activo; si no, `NotFound`.
2. Límite → `limite`.
3. `openFlow`; **se borra la cookie siempre**. Sin intento válido, `flow.provider` distinto del de la ruta o `state` de la consulta distinto de `flow.state` → `fallo` (`sso.rejected`, `reason: "estado"`).
4. Consulta con `error`: `access_denied`, `user_cancelled_login` o `user_cancelled_authorize` → `cancelado`; otro → `fallo` (`sso.failed`, `stage: "canjear"`, `error: { name: "ProviderError", oauthError }`). No se llama al proveedor.
5. `verifiedEmail(new URL(redirectUri + consulta), flow)`; si lanza (incluye `nonce` incorrecto y código ya usado) → `fallo`; `null` → `sin_correo`.
6. Transacción con `openSession`; `false` → `sin_acceso`; si lanza → `fallo` (`stage: "sesion"`).
7. `setSessionCookie` y 302 a `/inicio`.

Ningún error de los pasos 3 a 6 llega a `handleError`: la persona está navegando y siempre vuelve a `/acceso`.

**Proveedor caído:** el descubrimiento queda en caché. Si el proveedor cae después, el inicio redirige a él y la persona ve el error del proveedor, no `/acceso`. Vuelven a `/acceso` los fallos al descubrir (inicio) y al canjear (vuelta); el enlace por correo no depende del proveedor.

### Registro

Mismo `logger` y forma que §Registro del envío. Nunca `message`, `stack`, la URL, la consulta ni el objeto de error.

| `event` | Nivel | Campos además de `event` | Mensaje |
| --- | --- | --- | --- |
| `sso.config` | info | `providers: string[]` | `proveedores de acceso externos` |
| `sso.incomplete_config` | warn | `provider`, `missing` (nombre de la variable) | `proveedor desactivado: falta configuración` |
| `sso.ok` | info | `provider`, `email` (huella) | `acceso con proveedor externo` |
| `sso.rejected` | info | `provider`, `reason` (`cancelado`, `sin_correo`, `sin_acceso`, `estado`, `limite`); `email` (huella) solo con `sin_acceso` | `acceso con proveedor externo rechazado` |
| `sso.failed` | error | `provider`, `stage` (`iniciar`, `canjear`, `sesion`), `error: { name, code?, oauthError? }` | `no se ha podido completar el acceso externo` |

`code` = `error.code` o, si no hay, `error.cause.code`; `oauthError` = `error.error` (texto). Los tres pasan por `sanitize(…, provider.secrets)`. El límite de `GET /api/auth/providers` no registra línea propia (queda el 429 del registro de peticiones). `sso.config` y `sso.incomplete_config` las escribe `index.ts`.

### Aplicación y configuración

- `AppDeps.providers?: readonly ExternalProvider[]` (por defecto `[]`); `index.ts` pasa `config.oidc.providers.map((p) => createOidcProvider(p))`. `routes.ts` monta `oidcRoutes(deps)` con `app.route("/api", …)`.
- `Config.oidc: { providers: EnabledProvider[]; incomplete: { provider: string; missing: string }[] }`, de `enabledProviders(env)`. Las variables son opcionales: no entran en `REQUIRED_ENV_KEYS` ni hacen fallar `loadConfig`.

| Variable | Plantillas | Stack de pruebas |
| --- | --- | --- |
| `OIDC_GOOGLE_CLIENT_ID`, `OIDC_GOOGLE_CLIENT_SECRET` | las dos, vacías, con comentario de la URL de retorno | `""` en `environment` de `web` y `tests` |
| `OIDC_LINKEDIN_CLIENT_ID`, `OIDC_LINKEDIN_CLIENT_SECRET` | ídem | ídem |

El `""` del stack impide que unas credenciales del `.env` activen en las pruebas un proveedor real.

**Para el responsable** — direcciones de retorno que hay que registrar (con el dominio de `APP_URL`):

- Google: `https://<dominio>/api/auth/oidc/google/callback`
- LinkedIn: `https://<dominio>/api/auth/oidc/linkedin/callback` (producto «Sign In with LinkedIn using OpenID Connect»)
- Página de privacidad y condiciones que piden ambos: `https://<dominio>/condiciones.html`

### Web de #19 (`/acceso`)

- `useQuery({ queryKey: ["auth-providers"] })` sobre `GET /api/auth/providers`; si falla o está vacío no se muestran botones ni separador, y el formulario de correo funciona igual.
- Por proveedor, `<Button asChild variant="outline"><a href="/api/auth/oidc/<id>/start">Continuar con <label></a></Button>` (navegación completa). Después, el separador «o» y el formulario actual.
- `validateSearch`: `(search): { error?: SsoError }`, solo valores de `SSO_ERRORS`. Con `error`, un `<p role="alert">` encima de los botones:

| `error` | Texto |
| --- | --- |
| `cancelado` | Has cancelado el acceso. Puedes volver a intentarlo o entrar con tu correo. |
| `sin_correo` | No hemos podido confirmar tu correo con ese proveedor. Entra con el enlace por correo. |
| `sin_acceso` | Esa cuenta no tiene acceso a AERIS. Usa el correo con el que te invitaron o pide el enlace por correo. |
| `fallo` | No se ha podido completar el acceso. Vuelve a intentarlo o entra con el enlace por correo. |
| `limite` | Demasiados intentos. Inténtalo más tarde. |

- Al pie (también en «Revisa tu correo»): `<a href="/condiciones.html">Condiciones y privacidad</a>`.

### Página de condiciones

`apps/web/public/condiciones.html` (carpeta `public` de Vite: se copia a `dist` y la sirve `serveStatic`; no hay código de servidor). HTML autónomo en español: `lang="es"`, `meta charset` y `viewport`, `<title>Condiciones y privacidad · AERIS</title>`, CSS mínimo en la propia página solo de disposición (ancho máximo, márgenes, fuente del sistema; **sin colores**), sin scripts ni recursos externos, enlace «Volver al acceso» a `/acceso`. Editarla es cambiar ese fichero y desplegar.

Contenido: `<h1>Condiciones y privacidad</h1>`, aviso «Borrador pendiente de revisión» y estos `<h2>`:

1. «Condiciones de uso»: campus de formación de los residentes de Cirugía General y del Aparato Digestivo del H. U. de Valme; acceso solo por invitación, personal e intransferible; prohibido introducir o subir datos de pacientes.
2. «Responsable del tratamiento»: `[COMPLETAR: responsable del tratamiento]`, `[COMPLETAR: contacto del delegado de protección de datos]`.
3. «Datos que tratamos y para qué»: correo, nombre y apellidos (perfil, #20), alias, curso y actividad de formación; `[COMPLETAR: base legal]`.
4. «Acceso con Google o LinkedIn»: es opcional (siempre se puede usar el enlace por correo); si se elige, ese proveedor sabe que se está entrando en AERIS y AERIS recibe su correo y si está verificado; no se guardan la cuenta externa, el nombre, la foto ni los tokens; el proveedor trata los datos según su propia política.
5. «Cookies»: solo técnicas (sesión e intento de acceso); sin analítica ni publicidad.
6. «Conservación y derechos»: `[COMPLETAR: plazos de conservación]`, `[COMPLETAR: cómo ejercer los derechos de acceso, rectificación y supresión]`.
7. «Encargados del tratamiento»: el proveedor del servidor, `[COMPLETAR: proveedor del servidor]`, y el del correo, `[COMPLETAR: proveedor del correo]`.

No se inventa ningún dato legal.

### Tests de #19

| CA | Test (nombre que debe contener) | Tipo |
| --- | --- | --- |
| 28 | `apps/server/test/oidc.int.test.ts` («invitado sin cuenta verificada»: sesión, `email_verified_at` y aceptación de la invitación) | Vitest + BD |
| 29 | `oidc.int.test.ts` («miembro activo»: proveedores `google` y `linkedin` del catálogo apuntados al falso, correo en mayúsculas, `/api/me` igual que con el enlace; uno da el correo en el ID token y otro en userinfo) | ídem + Mailpit |
| 29 | `oidc.int.test.ts` («descubrimiento en subruta»: entrada `linkedin` contra un falso con el documento en `/oauth/.well-known/openid-configuration` que declara como `issuer` el origen: entra; si `issuer` de la entrada no coincide con el declarado → `error=fallo`) | Vitest + BD |
| 30 | `oidc.int.test.ts` («sin acceso»: cinco casos; `error=sin_acceso`, sin `aeris_session` y sin filas nuevas en `account` ni `session`) | ídem |
| 31 | `oidc.int.test.ts` («correo no verificado»: sin `email`, sin `email_verified`, `false`, `"false"`; y `"true"` sí entra) | ídem |
| 32 | `oidc.int.test.ts` («intercambio no válido»: `state`, `nonce`, PKCE, caducada con el reloj, cookie alterada, sin cookie, de otro proveedor, repetida con la misma cookie, cancelada) | ídem |
| 33 | `apps/server/src/config.test.ts` («sin credenciales»), `apps/server/test/oidc-startup.int.test.ts` (imagen `runtime`) y `e2e/sso.spec.ts` («sin proveedores») | unit, Vitest + BD y Playwright |
| 34 | `oidc.int.test.ts` («proveedor adicional»: entrada `pruebas` pasada por `enabledProviders`) y `e2e/sso.spec.ts` | Vitest + Playwright |
| 35 | `oidc.int.test.ts` («sin datos personales», con `captureLogs`, también con el fallo de canje y el de `error_description` que cita correo y secreto) | Vitest + BD |
| 36 | `oidc.int.test.ts` («límite por IP»: las tres rutas; el falso no recibe peticiones tras el límite) | ídem |
| 37 | `e2e/sso.spec.ts` («condiciones») | Playwright |
| 38 | `oidc.int.test.ts` («proveedor caído»: emisor en un puerto cerrado → `error=fallo` al iniciar, el enlace funciona y al volver el falso entra sin reiniciar; y falso cerrado entre el inicio y la vuelta → `error=fallo`) | Vitest + BD + Mailpit |
| — | `apps/server/src/auth/oidc-flow.test.ts`; `oidc.test.ts` (`issuer` o `discoveryUrl` con `http` rechazados sin la opción; los del catálogo son `https`) | unit |

- `apps/server/test/support/oidc.ts`: `startFakeOidc(options: { clientId: string; clientSecret: string; port?: number; interactive?: boolean; discoveryPath?: string })` → `{ issuer: string; discoveryUrl: string; setUser(claims); set(behaviour: { claimsIn?: "id_token" | "userinfo"; nonce?: "wrong" | "omit"; authorizeError?: string }); hits: { token: number; authorize: number }; close(): Promise<void> }`. Con `node:http` y `node:crypto` (RS256, `generateKeyPairSync`), sin dependencias: descubrimiento, `authorize`, `token` (comprueba secreto, código de un solo uso y PKCE), `userinfo` y `jwks`. Con `interactive`, `authorize` devuelve un formulario con el campo «Correo» y los botones «Autorizar» y «Cancelar». `issuer` es siempre el origen (`http://127.0.0.1:<puerto>`, también en el `iss` del ID token); `discoveryPath` es el prefijo del documento (por defecto `""`; con `"/oauth"` se sirve en `/oauth/.well-known/openid-configuration` y declara el mismo `issuer`, la forma de LinkedIn). `discoveryUrl` es la URL completa del documento.
- `test/support/auth.ts`: `withAuth(fn, { providers? })` pasa `providers` a `createApp`; `call` devuelve además `location` y `setCookies` (`response.headers.getSetCookie()`).
- `test/support/privacy.ts` (`PROBES`): `"GET /api/auth/oidc/{provider}/start"` y `"…/callback"` con `{ params: { provider: "google" } }`.
- `e2e/sso.spec.ts` arranca en `beforeAll` `npx tsx --conditions=aeris-source e2e/support/sso-app.ts` y lo detiene en `afterAll`: proveedor falso interactivo en `http://127.0.0.1:3101` y AERIS en `http://localhost:3100` (misma base y esquema del stack, `createApp` con `sessionResolver` real y un único proveedor `pruebas`, «Proveedor de pruebas», con `allowInsecureIssuer`; `checkDb`/`checkStorage` devuelven `true`). Son sitios distintos, así que prueba las cookies `SameSite=Lax`. Usa `inviteToValme` y un correo único. El caso «sin proveedores» va contra `aeris-web` (`baseURL`, sin credenciales): abre `/acceso`, espera la respuesta de `GET /api/auth/providers` y comprueba que están el campo «Correo» y «Enviar enlace» y que no hay ningún texto «Continuar con».

### Seguridad y privacidad de #19

- Terceros nuevos: Google y LinkedIn, solo si la persona elige su botón: saben que entra en AERIS y AERIS recibe el correo y si está verificado (la tabla de [plataforma](../plataforma/design.md) §RGPD la actualiza #21).
- Un correo verificado hace tiempo puede haber cambiado de dueño: asumido en #18 al no restringir correos.
- El código de autorización viaja en la consulta de la vuelta. La app solo registra la ruta; el nginx del host puede registrar la consulta (el código es de un solo uso y sin el secreto no sirve): ver Comprobaciones manuales.

## Consulta de plataforma (#27)

Sustituye, para el rol de plataforma, lo dicho en §Sesión y actor y §Cambiar de hospital. Para quien no lo tiene, nada cambia.

### Migración `0007`

`packages/db/src/schema/core.ts`, tabla `session` (generar con `npm run db:generate`; no editar las aplicadas):

| Restricción | Antes | Después |
| --- | --- | --- |
| `session_active_ck` | los dos `active_*` nulos o los dos con valor | se elimina |
| `session_active_membership_ck` | — | `active_membership_id is null or active_hospital_id is not null` |
| `session_active_hospital_id_fk` | — | `active_hospital_id → hospital(id)` |
| `session_active_membership_fk` | compuesta | sin cambios (con membresía nula PostgreSQL no la comprueba) |

Las filas existentes cumplen las nuevas. Que solo el rol de plataforma tenga hospital sin membresía lo garantiza el servidor en cada petición, no un disparador.

### Repositorio (`packages/db/src/auth.ts`)

```ts
export interface HospitalRef { id: string; name: string; slug: string }
export function listActiveHospitals(db: Db): Promise<HospitalRef[]>;             // status = 'active', por nombre e id
export function findActiveHospital(db: Db, hospitalId: string): Promise<HospitalRef | null>; // no UUID → null
// createSession: active: { hospitalId: string; membershipId: string | null } | null
```

### `sessionResolver`

- Con hospital en la sesión y membresía de la cuenta en él: esa membresía; si la sesión no la tenía anotada (la cuenta se ha hecho miembro mientras consultaba), se guarda `activeMembershipId`.
- Con hospital y **sin** membresía: si la cuenta tiene rol de plataforma y `findActiveHospital` lo devuelve → actor con `membership: null`; si no → `null` (401).
- Sin hospital: como hasta ahora.
- `platformView = { hospitalId }` si hay rol de plataforma y la sesión tiene hospital (también el recién guardado por tener una sola membresía activa); si no, `null`. Con la membresía suspendida que no se guarda en sesión es `null`.
- Con membresía `active` en el hospital de la sesión, registra su último acceso (`touchLastAccess`, una escritura al día; [dashboard/design](../dashboard/design.md) §Último acceso) (#33).

### Cambiar de hospital (`switchHospital`)

1. `member` = membresía de la cuenta en `hospitalId` (`findMemberships`, con cualquier estado).
2. Con rol de plataforma y `findActiveHospital(hospitalId)` → destino `{ hospitalId, membershipId: member?.id ?? null }`.
3. Si no, `member.status === "active"` → destino con su membresía.
4. Si no → `NotAMember` (403) y la sesión no cambia. Un hospital archivado o inexistente cae aquí también para la plataforma.

El resto (sesión nueva con el mismo `created_at`, borrar la anterior) no cambia.

### `GET /api/me`

`meResponseSchema` (`packages/shared/src/auth.schema.ts`) añade un campo obligatorio:

```ts
/** Hospitales activos que puede consultar el rol de plataforma; `[]` sin él. */
platformHospitals: z.array(z.object({ id: z.uuid(), name: z.string(), slug: z.string() })),
```

`getMe`: lo rellena con `listActiveHospitals` si `actor.platformRoles` incluye `platform_admin`. `hospital` = el de la membresía actual; si no la hay, el de `platformHospitals` con `id === actor.platformView?.hospitalId`; si no, `null`.

### Tests

| CA | Test (nombre que debe contener) | Tipo |
| --- | --- | --- |
| CA-AUT-39 | `apps/server/test/platform-view.int.test.ts` («hospitales consultables»: con un tercero archivado; y un tutor recibe `[]`) | Vitest + BD |
| CA-AUT-40 | `packages/db/src/session-migration.int.test.ts`, como `courses-migration.int.test.ts`: migra hasta `0006`, inserta por SQL sesiones con y sin hospital, aplica el resto y comprueba que siguen y que fallan los tres `INSERT` no válidos (y que hospital sin membresía se admite) | Vitest + BD |
| CA-AUT-10 | `hospital-switch.int.test.ts` (sin cambios) y `platform-view.int.test.ts` («sin rol de plataforma») | Vitest + BD |

## Web

| Ruta | Contenido |
| --- | --- |
| `/`, `/inicio` | `/` es la portada ([landing](../landing/design.md)); el estado de la sesión se muestra en `/inicio` ([layout](../layout/design.md) §Inicio) (#26) |
| `/acceso` | campo «Correo» y botón «Enviar enlace»; después «Revisa tu correo» («Si tu correo tiene acceso, te hemos enviado un enlace. Caduca en 15 minutos.»). 429 → su mensaje |
| `/acceso/entrar` | lee `#token=` al montar (estado inicial perezoso), lo quita con `history.replaceState` y muestra el botón **«Entrar»**. **No llama a la API hasta que se pulsa.** Éxito → `/inicio`. Sin token o 400 → mensaje de `InvalidToken` y enlace a `/acceso` |
| `/acceso/perfil` | requiere sesión (401 → `/acceso`); selector de hospital si hay varias `invitations`; «Te han invitado como» (solo lectura); «Alias»; «Fecha de incorporación (opcional)» solo si concede «residente»; «Crear mi perfil» → `/inicio` ([courses](../courses/design.md) §Web) |

- `lib/api.ts`: `apiFetch<T>(path, init?): Promise<T>`; mismo origen, JSON; lanza `ApiError { status, code, message }`.
- `useMe()`: TanStack Query `["me"]`; 401 → `null` (sin reintentos). Entrar, salir, cambiar de hospital y aceptar la invitación invalidan la consulta.
- Formularios con `react-hook-form` + `zodResolver` sobre los esquemas compartidos. Elementos nativos y `Button`; textos en español; utilizable a 390 px. Sin literales de color fuera de `tokens.css`.

## Configuración

| Clave | Uso | Plantillas | Stack de pruebas |
| --- | --- | --- | --- |
| `APP_URL` (ya existía) | **obligatoria**, sin valor por defecto: `z.url({ protocol: /^https?$/ })` | ya está en ambas | la fija el compose |
| `SMTP_URL` (ya existía) | pasa a obligatoria en `loadConfig` | ambas | la fija el compose |
| `MAIL_FROM` (nueva, obligatoria) | remitente, p. ej. `AERIS <no-responder@dominio>` | ambas (`.env.example`: `AERIS <no-responder@<dominio>>`) | la fija `docker-compose.test.yml` en `web` y `tests`: `AERIS <no-responder@aeris.example>` |

`Config` añade `smtpUrl` y `mailFrom`; `REQUIRED_ENV_KEYS` añade `APP_URL`, `SMTP_URL` y `MAIL_FROM`; se quita el valor por defecto `http://localhost:3000`. Producción necesita las tres **antes de fusionar**, con `APP_URL` `https` (si faltan, la app no arranca tras el despliegue). En desarrollo local con `dev:web`, `APP_URL=http://localhost:5173` (comentario en `.env.template`), o el control de origen rechazará los `POST`.

## Dependencias

Nodemailer 10.1.4 (ver [stack](../plataforma/stack.md)). #16 no añade dependencias.

## Seguridad y privacidad

Tokens y sesiones solo como hash; el token va en el fragmento y en el cuerpo del `POST`, nunca en ruta ni consulta; no se registran correos, cuerpos ni cookies (del envío solo lo de §Registro del envío: la huella, nunca la dirección); `GET /api/me` solo devuelve datos de quien llama; ninguna consulta toca datos de práctica ni de pacientes.

## Tests

| CA | Test (nombre que debe contener) | Tipo |
| --- | --- | --- |
| CA-AUT-01 | `apps/server/test/auth.int.test.ts` («un solo uso», «caducado») | Vitest + BD + Mailpit |
| CA-AUT-02 | `auth.int.test.ts` («sin acceso»: correo desconocido, membresía `suspended` sin invitación activa e invitación usada o retirada; 202 y ningún correo) | ídem |
| CA-AUT-19 | `auth.int.test.ts` («hospital archivado»: sin correo, sesión previa 401, cambio `NotAMember`, aceptación `NotInvited`, y el rol de plataforma sigue entrando) | ídem |
| CA-AUT-20 | `auth.int.test.ts` («cuenta de plataforma»: recibe enlace, entra, `/api/me` con `membership: null` y `platform_admin`) | ídem |
| CA-AUT-21 | `apps/server/src/config.test.ts` («APP_URL»: ausente, no URL, `ftp:`; `http` y `https` válidas) | Vitest `unit` |
| CA-AUT-03 | `auth.int.test.ts` («administradores del hospital») | ídem |
| CA-AUT-06 | `auth.int.test.ts` («baja completa») | Vitest + BD |
| CA-AUT-12 | `auth.int.test.ts` («no consume») y `e2e/login.spec.ts` | Vitest + Playwright |
| CA-AUT-04 | `apps/server/test/access-states.int.test.ts` (suspendida y sin membresía) | Vitest + BD |
| CA-AUT-05 | `packages/shared/src/course.test.ts` | Vitest `unit` |
| CA-AUT-07, 18 | `apps/server/test/rate-limit.int.test.ts` («por correo», «por IP») | Vitest + BD |
| CA-AUT-08..11, 16 | `apps/server/test/hospital-switch.int.test.ts` («dos hospitales», «sesión nueva», «baja parcial», «aceptada después») | Vitest + BD |
| CA-AUT-15 | `e2e/login.spec.ts` («administrador sembrado»; además «invitado residente», CA-CUR-02) | Playwright |
| CA-AUT-08 (pantalla) | `e2e/login.spec.ts` («elegir hospital»: `multi@aeris.example` ve «Elige un hospital», pulsa uno y ve su nombre y rol; pulsa el otro y cambia) | Playwright |
| CA-AUT-17 | `apps/server/test/origin.test.ts` (origen y atributos de la cookie, con `http` y `https`) | Vitest `unit` |
| CA-AUT-22 | `apps/server/test/mail-log.int.test.ts` («aceptado») | Vitest + BD + Mailpit |
| CA-AUT-23 | `mail-log.int.test.ts` («sin acceso») | Vitest + BD |
| CA-AUT-24 | `mail-log.int.test.ts` («límite por correo», «límite por IP») | Vitest + BD |
| CA-AUT-25 | `mail-log.int.test.ts` («servidor inaccesible», «mensaje rechazado», «fallo antes de enviar») | Vitest + BD |
| CA-AUT-26 | `mail-log.int.test.ts` («sin datos personales») y `apps/server/src/auth/mail-log.test.ts` | Vitest + BD y `unit` |
| CA-AUT-27 | `apps/server/test/mail-startup.int.test.ts` («servidor inaccesible», «servidor correcto») | Vitest + BD |

- Registro (#16): el `logger` está en `silent` en test; `test/support/smtp.ts` captura con `vi.spyOn(logger, "info" | "warn" | "error")` y devuelve las líneas `{ level, fields, message }`. Cada test comprueba, por `event`, el conjunto **exacto** de claves de `fields`, y que `JSON.stringify` de todas las líneas no contiene la dirección, el token, `/acceso/entrar`, `SMTP_URL`, el usuario ni la contraseña. Como `issueMagicLink` no se espera, se aguarda la línea final con `expect.poll`.
- `test/support/smtp.ts` exporta `startFakeSmtp(): Promise<{ port: number; close(): Promise<void> }>`, `closedPort(): Promise<number>` (puerto libre sin escucha) y `captureLogs(): { lines(): { level: "info" | "warn" | "error"; fields: Record<string, unknown>; message: string }[]; restore(): void }`.
- El servidor falso usa `node:net` en `127.0.0.1` (puerto libre): saluda `220`, responde a `EHLO` anunciando `AUTH PLAIN`, acepta la autenticación (`235`) y `MAIL FROM`, responde a `RCPT TO` con `550 5.1.1 <dirección> usuario usuario-ficticio clave clave-ficticia rechazado, ver http://aeris-web:3000/acceso/entrar#token=<43 caracteres>` (en una sola línea) y atiende `RSET` y `QUIT`. El mailer se crea con `smtp://usuario-ficticio:clave-ficticia@127.0.0.1:<puerto>?ignoreTLS=true`. «Servidor inaccesible» usa `closedPort()`.
- `test/support/auth.ts`: `withAuth(fn, options?: { smtpUrl?: string })`; la URL (por defecto `process.env.SMTP_URL`) se usa para el mailer y para pasar `smtpSecrets` y `smtpUnreliable` a `createApp`.
- «Fallo antes de enviar»: con un correo con acceso, el test renombra la tabla del esquema temporal (`alter table magic_link rename to magic_link_oculta`) y pide el enlace. Espera `mail.failed` con `stage: "guardar enlace"` y `error.code: "42P01"`, y comprueba que las líneas no contienen la dirección ni el hash del token (ninguna coincidencia con `/[0-9a-f]{64}/`) ni `insert into`. Es el caso real de fuga del error de Drizzle.
- `mail-log.test.ts`, además del saneado y del recorte al final: `describeSmtpUrl` y `smtpSecrets` con `smtp://usuario:P@ss#1@smtp.example.org:587` y `smtp://usuario:P@ss/1@smtp.example.org:587` (`parsed: false`, sin `host`, y la contraseña completa entre los secretos); `diagnose` con `omitMessage`, con un error tipo Drizzle (con y sin `cause`) y con un error tipo Nodemailer que trae `cause` (conserva `command`, `responseCode` y `response`); `addressSecrets` con `sanitize("user juan.perez unknown", …)` → `user [oculto] unknown`.
- `mail-startup.int.test.ts`: como `startup-migrations.int.test.ts` (proceso de `runtime`, `NODE_ENV=production`, esquema temporal), con `SMTP_URL=smtp://usuario-ficticio:clave-ficticia@127.0.0.1:<puerto sin escucha>` y, en el segundo caso, el `SMTP_URL` del stack. Lee las líneas JSON reales de la salida.
- Las pruebas de integración usan `withTempSchema`, `createApp` con `sessionResolver` real, un mailer real hacia `aeris-mailpit` (direcciones únicas) y reloj inyectado. Las invitaciones se insertan como dato.
- Las rutas de prueba con acción de hospital viven en el test, no en la aplicación.
- `e2e/login.spec.ts` lee el correo en `http://aeris-mailpit:8025` y, para el invitado, inserta una invitación (`invitation` e `invitation_course`) con correo único usando `pg` (`e2e/support/db.ts`, `search_path` = `DB_SCHEMA`); requiere `db:seed:test`. Envía un `X-Real-IP` propio de cada ejecución (`extraHTTPHeaders`) para no agotar el límite por IP.
- El límite por correo (5/hora) no lo evita `X-Real-IP` y PP-AUT-08, 12, 15 y 20 comparten BD. Cuentas fijas: `admin1@valme.example` solo en «administrador sembrado»; `multi@aeris.example` solo en «elegir hospital»; `admin2@valme.example` reservada para PP-AUT-12 (ningún e2e la usa); los demás escenarios e2e (incluidos «no consume» e «invitado residente») usan correos únicos con invitación insertada.
- Para no canjear un token antiguo, el e2e borra antes de pedir el enlace (`DELETE http://aeris-mailpit:8025/api/v1/search?query=to:<correo>`) y espera con `expect.poll` a que llegue el mensaje.
- Los tests existentes que construyen `createApp` o llaman a `loadConfig` se adaptan a las dependencias y claves nuevas.

## Historial de cambios

- 2026-12-30 — La vuelta del proveedor lleva a `/inicio`; la pantalla provisional desaparece ([layout](../layout/design.md)) (#26)
- 2026-12-31 — La sesión registra el último acceso de la membresía (#33)
- 2026-12-30 — Consulta de plataforma: migración `0007` de `session`, repositorio, sesión, cambio de hospital, `platformHospitals` y tests (#27)
- 2026-12-30 — Nota sobre los cambios de aceptación, `/api/me` y `Mailer` (#20)
- 2026-12-30 — Revisión del arquitecto: `discoveryUrl` separada del emisor (LinkedIn), repetición y proveedor caído precisados, condiciones ampliadas y tests añadidos (#19)
- 2026-12-30 — Acceso con proveedores externos (OpenID Connect), `openSession` compartida, cookie del intento, rutas, límites, registro, pantalla de acceso, página de condiciones y tests (#19)
- 2026-12-30 — Revisión del arquitecto: URL SMTP no fiable, `error.cause` solo para Drizzle, parte local de la dirección oculta, `test/support/auth.ts` y tests precisados (#16)
- 2026-12-30 — Registro del envío y verificación SMTP al arrancar: `mail-log.ts`, `Mailer` con acuse, `allowMagicLink` devuelve el límite superado, sucesos, saneado y tests; Nodemailer 10.1.4 (#16)
- 2026-12-29 — Aceptación de invitación en lugar de solicitud de perfil; actor con inscripciones; repositorio, sesión, web y tests reescritos tras la revisión del arquitecto (#13)
- 2026-12-29 — Revisión del arquitecto: hospitales archivados, actor con `membership: null`, `APP_URL` obligatoria y validada, limpieza de enlaces caducados, cuentas fijas del e2e y tests añadidos (#11)
- 2026-12-29 — Diseño de 1a: `POST /api/auth/redeem` sustituye al callback, contratos, repositorio, sesión y actor, origen, IP, correo, pantallas y configuración; sin migraciones (#11)
- 2026-12-29 — `GET /api/me` pasa de `layout` a `auth`; resolutor de actor de 0b (#9)
- 2026-12-29 — Administradores iniciales sin invitación; alias de red de Mailpit (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Cuenta global, membresías, hospital activo y cambio de sesión (Q9) (#2)

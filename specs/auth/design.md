# Diseño técnico · Autenticación

Requisitos: [README](README.md) · Visión general: [plataforma/design](../plataforma/design.md) §Autenticación

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/auth.schema.ts` | `MagicLinkRequest = z.object({ email: z.string().email().max(254) })`; `ProfileRequest = z.object({ alias: z.string().trim().min(2).max(30), role: z.enum(["resident","tutor"]), course: z.number().int().min(1).max(5).optional(), joinDate: z.string().date().optional() })` (curso obligatorio si `role=resident`) |
| `apps/server/src/auth/tokens.ts` | `newToken(): { token:string; hash:string }` (32 B base64url; SHA-256) |
| `apps/server/src/auth/auth.service.ts` | `requestMagicLink(email, ip): Promise<void>`; `redeem(token): Promise<{ sessionId:string }>`; `requestMembership(accountId, hospitalId, input): Promise<Membership>`; `switchHospital(sessionId, hospitalId): Promise<{ sessionId:string }>` (valida membresía `active` de la cuenta, crea sesión nueva y borra la anterior); `logout(sessionId)` |
| `apps/server/src/auth/mailer.ts` | `sendMagicLink(to, url)` con Nodemailer (`SMTP_URL`) |
| `apps/server/src/auth/session.middleware.ts` | `ActorResolver` de [rules-engine](../rules-engine/design.md): carga `Actor` desde la cookie (`membership` de la sesión con cualquier estado; `needsHospitalChoice`); `index.ts` lo pasa como `resolveActor` |
| `apps/server/src/me/me.routes.ts` | `GET /api/me` (`auth: "session"`, audiencia `self`) |
| `apps/server/src/auth/rate-limit.ts` | contador por clave (BD tabla `rate_limit(key, window_start, count)`) |
| `packages/db/src/auth.ts` | `findInvitations(email)` (todas las activas), `findMemberships(accountId)`, `findPlatformRoles(accountId)`, `insertMagicLink`, `consumeMagicLink` (UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING), `createSession`, `deleteSessionsByAccount` |
| `apps/web/src/routes/acceso/*.tsx` | formulario de correo, «Revisa tu correo», formulario de solicitud de perfil, estado «Solicitud pendiente» |

## Endpoints

| Método y ruta | Auth | Cuerpo | Respuestas |
| --- | --- | --- | --- |
| `POST /api/auth/magic-link` | — | `MagicLinkRequest` | 202 siempre; 429 límite |
| `GET /api/auth/callback?token=` | — | — | 302 a `/` con cookie; 400 token inválido/caducado |
| `POST /api/auth/logout` | sesión | — | 204 |
| `POST /api/session/switch` | sesión | `{ hospitalId }` | 204 con cookie nueva; 403 sin membresía activa en ese hospital |
| `POST /api/memberships/request` | cuenta con invitación sin membresía en ese hospital | `ProfileRequest & { hospitalId }` | 201 `Membership` (`pending`); 403 sin invitación; 409 alias repetido en el hospital; 409 ya tiene membresía en él |
| `GET /api/me` | sesión | — | 200 `{ account:{email}, membership:{id,alias,role,status,course,joinDate}\|null, hospital:{id,name,slug}\|null, memberships:{hospitalId,hospitalName,role,status}[], platformRoles:("platform_admin")[] }`; 401 |

`hospitalId` de la solicitud debe corresponder a una `invitation` activa del correo. El administrador inicial no pasa por invitación: su cuenta y su membresía `admin` se crean con el hospital (#6), con `defaultAlias` ([plataforma](../plataforma/design.md)); podrá cambiar el alias en M18. `redeem` busca la cuenta existente por `lower(email)` y le pone `email_verified_at`. Con una sola membresía `active`, el callback crea la sesión con ese hospital. Los endpoints de negocio sin hospital activo devuelven 409 `NoActiveHospital`.

## Flujo

```mermaid
sequenceDiagram
  U->>API: POST /auth/magic-link {email}
  API->>DB: invitation/reserved?
  API-->>U: 202
  API->>SMTP: enlace (si procede)
  U->>API: GET /auth/callback?token
  API->>DB: consume token, crea session
  API-->>U: 302 + cookie
```

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `RateLimited` | 429 | Demasiados intentos. Inténtalo más tarde. |
| `InvalidToken` | 400 | El enlace no es válido o ha caducado. |
| `AliasTaken` | 409 | Ese alias ya está en uso. |
| `NoActiveHospital` | 409 | Elige un hospital para continuar. |
| `NotAMember` | 403 | No perteneces a ese hospital. |

## Seguridad

Token solo se guarda como hash; cookie `HttpOnly; Secure; SameSite=Lax`; el correo no aparece en logs (se registra hash corto); `Referrer-Policy: no-referrer` en el callback.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-AUT-01..03,06 | `auth.int.test.ts` (lee el correo en `aeris-mailpit:8025`) | Vitest + BD |
| CA-AUT-04 | `access-states.int.test.ts` | Vitest + BD |
| CA-AUT-05 | `course.test.ts` | Vitest |
| CA-AUT-07 | `rate-limit.int.test.ts` | Vitest + BD |
| CA-AUT-08..11 | `hospital-switch.int.test.ts` | Vitest + BD |
| Flujo completo | `e2e/login.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-29 — `GET /api/me` pasa de `layout` a `auth`; resolutor de actor de 0b (#9)
- 2026-12-29 — Administradores iniciales sin invitación; alias de red de Mailpit (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Cuenta global, membresías, hospital activo y cambio de sesión (Q9) (#2)

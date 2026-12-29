# Diseño técnico · Portada pública

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `apps/web/src/routes/index.tsx` | Página `/` (pública, sin `AppShell`) |
| `apps/web/src/components/landing/LandingHeader.tsx`, `Hero.tsx`, `About.tsx` | Presentación |
| `apps/web/src/components/landing/landing-cta.ts` | `landingCta(me: Me \| null): { label: string; href: string; status?: string }` (función pura) |
| `apps/web/public/img/` | logos y foto (placeholder) |

Tabla de `landingCta`: `null` → «Acceder» `/acceso`; `membership.status=active` (hospital activo) → «Entrar al campus» `/inicio` + «Sesión iniciada · {rol}»; con varias membresías y sin hospital elegido → «Elegir hospital»; sin membresía pero con invitación (`invitations`) → «Crear mi perfil» `/acceso/perfil`; `suspended` → «Acceso no disponible» (#13); cuenta solo de plataforma → «Entrar al campus» a `/plataforma/hospitales`.

Datos: `GET /api/me` (401 se trata como visitante). Sin endpoint nuevo. Texto «Quiénes somos» como constante en `apps/web/src/content/about.ts` (español).

## Errores

Sin errores propios; si `/api/me` falla con 5xx se muestra el modo visitante.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-POR-01/02 | `landing-cta.test.ts` | Vitest |
| CA-POR-01 | `e2e/landing.spec.ts` | Playwright |
| CA-POR-03 | `e2e/landing.spec.ts --project=mobile` | Playwright |

## Historial de cambios

- 2026-12-29 — `landingCta` sin pendiente ni rechazado (#13)
- 2026-12-25 — Creado (#2)

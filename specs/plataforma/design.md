# Diseño técnico · Plataforma

Requisitos: [README](README.md) · [stack](stack.md) · [modelo de datos](data-model.md) · [líneas](lines.md)

## Arquitectura (D1–D3)

Monolito modular: **un proceso Node** (`apps/server`, Hono) que sirve `/api/*` y la SPA estática (`apps/web/dist`), más **PostgreSQL** local. Las reglas de dominio puras viven en `packages/shared` y las usan servidor y cliente (por ejemplo, cálculo de ritmo para mostrar vistas previas).

```mermaid
flowchart LR
  B[Navegador SPA/PWA] -->|HTTPS cookie de sesión| P[Proxy inverso Caddy]
  P --> A[apps/server Hono]
  A --> D[(PostgreSQL local)]
  A --> F[(Volumen de ficheros)]
  A -->|SMTP| M[Correo]
```

Capas en el servidor (`apps/server/src/<modulo>/`): `routes.ts` (entrada, Zod OpenAPI) → `service.ts` (reglas, transacciones) → repositorio en `packages/db/src/<modulo>.ts`. Cada ruta declara `auth: { roles, requireActive }` y el middleware `authorize` (módulo `rules-engine`) lo aplica antes del manejador. Contrato: OpenAPI en `/api/openapi.json` generado desde los esquemas; el cliente usa tipos inferidos de `packages/shared` (sin generación de código aparte).

Frontend: rutas con carga diferida por pantalla; TanStack Query con caché y actualización optimista solo en confirmar respuesta y marcas (reglas lo permiten: la primera confirmación es idempotente); PWA con caché del shell (no se cachean respuestas de la API privada).

## Despliegue (RF-PLAT-03)

Servidor único en la UE (VM con Docker Compose; `docker-compose.yml` + `docker-compose.prod.yml` ya referenciados en `.github/workflows/deploy.yml`).

| Servicio | Imagen | Memoria objetivo |
| --- | --- | --- |
| `app` | Node 22 slim, `npm run start -w apps/server` | ≤ 150 MB |
| `postgres` | `postgres:17`, `shared_buffers=64MB`, `max_connections=30` | ≤ 150 MB |
| `caddy` | TLS automático, cabeceras (`X-Robots-Tag: noindex, nofollow`, HSTS) | ≤ 30 MB |
| `backup` | script `pg_dump` + `tar` por `cron` del host (03:00 Europe/Madrid) | puntual |

- **Copias** (Q6): `pg_dump -Fc` y `tar` del volumen `files` a `/backups/aeris-AAAAMMDD/`, cifradas con `age` (clave en gestor de secretos), copia **fuera del servidor principal** en la UE; retención 30 días (`find -mtime +30 -delete`). Restauración documentada y probada: `pg_restore` en BD vacía + extraer `tar`; PP-PLAT-07 la comprueba sobre una copia de prueba.
- **Observabilidad mínima**: `GET /api/health` (BD y volumen), logs JSON `pino` a stdout (nunca correo, alias, cuerpos ni tokens: lista de redacción), contador de errores 5xx en el log; alerta externa de disponibilidad sobre `/api/health`.
- **Secretos**: variables de entorno inyectadas desde el secreto del despliegue; `.env.example` solo con valores ficticios; claves: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `FILES_DIR`, `SEED_ADMIN_EMAILS`.

## Autenticación y sesiones (RF-PLAT-05)

1. `POST /api/auth/magic-link {email}` responde siempre 202 (no revela si está invitado). Si el correo está en `invitation` activa o `reserved_admin`, o es `is_platform_admin`, se crea `magic_link` (token 32 bytes aleatorios, guardado como SHA-256, TTL 15 min, un uso) y se envía el enlace.
2. `GET /api/auth/callback?token=` canjea, marca el correo verificado, crea `session` (cookie `aeris_session`, `HttpOnly; Secure; SameSite=Lax`, 12 h con renovación deslizante, máximo 30 días) y vincula el correo reservado como `admin`.
3. Límite de 5 solicitudes/hora por correo y 20/hora por IP (tabla en memoria + BD; sin dependencia extra).
4. **Baja completa** = `profile.status='suspended'` + `invitation.revoked_at` + borrar sus sesiones.
5. SSO: fuera de alcance; la interfaz `IdentityProvider` no se crea (YAGNI): se añadirá en su momento.

## Permisos (M20, ver `rules-engine`)

Matriz `can(actor, action, resource)` con actor `{ accountId, platformAdmin, profile?: { hospitalId, id, role, status } }`. Reglas comunes: (1) sin sesión → 401; (2) perfil no `active` → 403 salvo `GET /api/me` y alta de perfil; (3) recurso de otro hospital → 404 (no revela existencia); (4) propiedad para datos privados; (5) `admin` solo dentro de su hospital; `platformAdmin` gestiona hospitales y no ve datos de negocio.

## Fechas (D7, CA-PLAT-05)

Utilidad única `packages/shared/src/dates.ts` (`@date-fns/tz`, zona `Europe/Madrid`). Contratos:

```ts
export const TZ = "Europe/Madrid";
export function madridToday(now: Date): string;            // 'YYYY-MM-DD'
export function madridYear(instant: Date): number;         // año natural en Madrid
export function daysBetween(a: string, b: string): number; // días de calendario, b - a
export function endOfDayMadrid(date: string): Date;        // 23:59:59.999 locales
```

- La **fecha límite incluye el día completo** hasta las 23:59:59.999 Madrid; `inicio` es 00:00 Madrid. «Fuera de plazo» empieza el día siguiente al límite.
- Cambio de hora (último domingo de marzo/octubre): se trabaja con **días de calendario** (`daysBetween` sobre cadenas), no con milisegundos; un día de 23 o 25 h cuenta como un día.
- Año natural: una confirmación a 2026-12-31 23:30 Madrid (22:30 UTC) imputa a 2026; a 2027-01-01 00:30 Madrid (2026-12-31 23:30 UTC) imputa a 2027.

## Ritmo y estados (M13, CA-PLAT-05)

```ts
export type PaceState = "completed" | "on_track" | "behind" | "overdue" | "no_pace";
export function expected(total: number, start: string|null, due: string|null, today: string): number | null;
export function paceState(i: { done:number; total:number; start:string|null; due:string|null; today:string }): { state: PaceState; expected: number|null; missingForPace: number; missingToComplete: number };
```

`expected = clamp(floor(total × daysBetween(start,today) / daysBetween(start,due)), 0, total)` con ambas fechas y `due > start`. Casos definidos:

| Caso | Resultado |
| --- | --- |
| `done == total` (y `total>0`) | `completed` |
| `total == 0` | `no_pace` (el módulo no se publica sin preguntas) |
| `due != null && today > due && done<total` | `overdue` |
| Solo una fecha o ninguna | `no_pace` (muestra hechas/pendientes y %; sin «con retraso») |
| `due == start` | `expected = 0` si `today < start`; `total` si `today ≥ start` ([PENDIENTE] Q12) |
| `today < start` | `expected = 0` → `on_track` |
| `done >= expected` | `on_track`; si no, `behind` con `missingForPace = expected − done` |

Ejemplo del cliente: 300 preguntas, inicio D0, límite D100, hoy D50 → `expected=150`; 120 hechas → `behind`, faltan 30; con 150 → `on_track` (50 %); límite pasado con 275 → `overdue`.

## Ranking (M16, Q3)

`studyPoints = studyWeight × Σ done_in_year / Σ total` sobre los módulos **obligatorios** activos del hospital cuyo plazo toque el año (o sin plazo y publicados); `done_in_year` = confirmaciones con `confirmed_year = año`. Total = Σ preguntas vigentes de esos módulos. Puntos = `studyPoints + Σ validados del año × peso`. Redondeo: se calcula con `numeric` y se muestra a 2 decimales ([PENDIENTE] Q13). Ejemplo: 225/300 → 15; +6 +5 +8 = 34.

## Ficheros (D8, ver `files`)

Disco local en volumen privado (no servido por Caddy), acceso por **proxy autenticado** de la API (`GET /api/files/:id`), con comprobación de rol/hospital/propiedad. Justificantes cifrados AES-256-GCM en reposo (clave `FILE_ENC_KEY`). Se prefiere disco al almacenamiento de objetos propio por simplicidad y consumo (Q-B).

## Versionado (D9)

Preguntas y casos: `*_version` inmutables; confirmaciones, intentos y decisiones apuntan a `version_id`. Editar = insertar versión nueva y actualizar `current_version_id`; el total de la pregunta no cambia y las confirmaciones previas siguen contando (Q5).

## RGPD (RF-PLAT-09, hipótesis marcadas)

| Aspecto | Propuesta | Estado |
| --- | --- | --- |
| Base legal | Misión de interés público / relación formativa del Servicio; datos mínimos (correo, alias, curso) | Hipótesis, validar con el DPD |
| Datos tratados | Cuenta, perfil, actividad de estudio, logros y justificantes | Cerrado |
| Conservación | Activo: mientras dure la residencia. Tras la baja: 12 meses; luego **anonimización** (alias → `Residente anónimo`, correo → hash, se borran respuestas privadas y justificantes) | Hipótesis (Q6) |
| Supresión | Borrar perfil = borrar justificantes y datos privados inmediatamente; confirmaciones agregadas se anonimizan | Hipótesis |
| Copias | Diaria, 30 días, cifrada, en la UE; una supresión llega a las copias en ≤ 30 días | Hipótesis |
| Derechos | Exportación de los datos propios (`GET /api/me/export`) y supresión a petición del administrador del hospital | Fuera del piloto |
| Sin datos de pacientes | Avisos en subida; seeds y pruebas solo ficticios | Cerrado |
| Encargado de tratamiento | Proveedor del servidor y del correo en la UE; contrato de encargo | Validar |

## Pruebas en contenedores

El pipeline levanta el entorno con `npm run test:stack:up` (`docker-compose.test.yml`: `web` en `web:3000`, `postgres`, `minio`, `mailpit`, `tests`) y ejecuta comandos con `npm run test:stack:run -- <cmd>`. Este diseño usa `web` (app única), `postgres`, `mailpit` y `tests`; **no usa `minio`** (ficheros en disco), que puede omitirse o dejarse sin uso. Variables nuevas en `.env.example` y en `docker-compose.test.yml` (nombres de servicio, nunca `localhost`): `DATABASE_URL=postgres://aeris:aeris@postgres:5432/aeris`, `SMTP_URL=smtp://mailpit:1025`, `APP_URL=http://web:3000`, `FILES_DIR=/data/files`.

El test de integración usa PostgreSQL real, migra con `drizzle-kit migrate` y carga el seed de prueba (`npm run db:seed`): hospital Valme, dos administradores ficticios (`admin1@valme.example`, `admin2@valme.example`), un tutor, residentes R1–R5 ficticios, módulo Urgencias básico con 12 preguntas y 2 casos.

## Demo del piloto (CA-PLAT-06)

Recorrido: (1) `/` → «Acceder» con enlace mágico (Mailpit en pruebas); (2) residente R1 ve «Urgencias básico» → ficha → Estudio (12 preguntas, 3 por tema) → falla una, sale y vuelve; (3) simulacro; (4) 2 casos; (5) tutor: Seguimiento y Banco de preguntas; (6) admin: Perfiles; Logros y Ranking con datos ficticios. **Fuera del piloto**: campana de notificaciones, Biblioteca con ficheros, histórico de trimestres, SSO, exportación de datos propios.

## Propuesta para `CLAUDE.md` § «Stack y comandos» (RF-PLAT-11; a aprobar por el responsable)

```
Stack: TypeScript, Node 22, monorepo npm workspaces (apps/server Hono, apps/web React+Vite+Tailwind 4+shadcn/ui,
packages/shared Zod+reglas, packages/db Drizzle), PostgreSQL 17 local. Versiones exactas en package-lock.json.
Comandos: npm ci · npm run dev · npm run lint · npm run typecheck · npm test · npx playwright test
          npm run db:migrate · npm run db:seed · npm run build · npm run test:stack:up
Aclaración de flujo: bajo el pipeline por etiquetas mandan las etiquetas y las ramas issue-<n>;
la regla «esperar visto bueno / commit a petición» aplica al trabajo manual fuera del pipeline.
```

## Preguntas abiertas (resumen; detalle en el comentario del issue)

Q9 un correo = un hospital; Q10 rol de plataforma y quién crea hospitales; Q11 qué pasa si un hospital tiene <2 admins; Q12 límite = inicio; Q13 redondeo de puntos; Q14 borrar preguntas con confirmaciones; Q15 alias único por hospital; Q16 nombre real vs alias. Todas con propuesta por defecto en este diseño y marcadas `[PENDIENTE]` en los módulos afectados.

Cuestiones para el arquitecto (propuesta por defecto en el diseño): Q-A versiones exactas sin acceso al registro (se fijan en SP-01); Q-B ficheros en disco con proxy autenticado, sin MinIO (aprobado; el contrato de `files` oculta el almacenamiento tras una interfaz para poder pasar a S3 sin tocar los módulos); Q-C plan de pruebas de #2 sin código ejecutable (casos documentales).

## Tests por criterio

| CA | Test | Tipo |
| --- | --- | --- |
| CA-PLAT-01 | `scripts/check-specs.ts` comprueba que cada carpeta del índice tiene los tres ficheros | Vitest |
| CA-PLAT-02 | `npm ls --all` y `npm run check:versions` (sin `^`/`~`, una versión por librería) | Script |
| CA-PLAT-03 | test de esquema: toda tabla con `hospital_id`; invariantes por hospital | Vitest + BD |
| CA-PLAT-04 | test de endpoints docentes (PP-REG-06) | Vitest + BD |
| CA-PLAT-05 | `packages/shared/src/dates.test.ts`, `pace.test.ts` | Vitest |
| CA-PLAT-06 | `e2e/demo.spec.ts` | Playwright |
| CA-PLAT-07 | revisión de [`lines.md`](lines.md) | Documental |
| CA-PLAT-08 | revisión de `[PENDIENTE]` | Documental |

## Historial de cambios

- 2026-12-25 — Creado (#2)

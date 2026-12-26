# Diseño técnico · Plataforma

Requisitos: [README](README.md) · [stack](stack.md) · [modelo de datos](data-model.md) · [líneas](lines.md)

## Arquitectura (D1–D3)

Monolito modular: **un proceso Node** (`apps/server`, Hono) que sirve `/api/*` y la SPA estática (`apps/web/dist`). **PostgreSQL y Garage (S3) son servicios del servidor Ubuntu, instalados en el sistema, fuera del `docker-compose` de este repo**; ambos están en la red Docker externa `gvinfra`, a la que también se unen los contenedores de este repo. Las reglas de dominio puras viven en `packages/shared` y las usan servidor y cliente.

```mermaid
flowchart LR
  B[Navegador SPA] -->|HTTPS cookie de sesión| P[Caddy]
  subgraph gvinfra [red Docker externa gvinfra]
    P --> A[app: apps/server Hono]
    A --> D[(PostgreSQL del servidor)]
    A --> F[(Garage S3 del servidor)]
  end
  A -->|SMTP| M[Correo]
```

Capas en el servidor (`apps/server/src/<modulo>/`): `routes.ts` (entrada, Zod OpenAPI) → `service.ts` (reglas, transacciones) → repositorio en `packages/db/src/<modulo>.ts`. Cada ruta declara `auth: { roles, requireActive }` y el middleware `authorize` (módulo `rules-engine`) lo aplica antes del manejador. Contrato: OpenAPI en `/api/openapi.json` generado desde los esquemas; el cliente usa tipos inferidos de `packages/shared` (sin generación de código aparte).

Frontend: rutas con carga diferida por pantalla; TanStack Query con caché y actualización optimista solo en confirmar respuesta y marcas (reglas lo permiten: la primera confirmación es idempotente); PWA con caché del shell (no se cachean respuestas de la API privada).

## Despliegue (RF-PLAT-03)

Servidor único Linux/Ubuntu en la UE. **Decisión del responsable (#2, 2026-12-26)**: PostgreSQL y Garage están instalados en el sistema y **no forman parte del `docker-compose` de este repo** (ni en producción ni en pruebas). Los dos viven en la red Docker `gvinfra` (externa); el repo solo declara sus propios contenedores y los une a esa red (`networks: { gvinfra: { external: true } }`). El compose del repo **no define** servicios `postgres`, `garage` ni `minio`.

| Servicio | Dónde | Memoria objetivo |
| --- | --- | --- |
| `app` | contenedor de este repo (Node 22 slim, `npm run start -w apps/server`), red `gvinfra` | ≤ 150 MB |
| `caddy` | contenedor de este repo (o el proxy existente de `gvinfra`, [PENDIENTE] Q-F), TLS y cabeceras (`X-Robots-Tag: noindex, nofollow`, HSTS) | ≤ 30 MB |
| PostgreSQL 17 | servicio del servidor, accesible en `gvinfra` (`shared_buffers=64MB`, `max_connections=30`) | ≤ 150 MB |
| Garage | servicio del servidor, accesible en `gvinfra`; nodo único, replicación 1 | ligero |
| copias | `cron` del host (03:00 Europe/Madrid) | puntual |

Nombres de host de PostgreSQL y Garage en `gvinfra`: no se asumen; van **solo** en variables de entorno (`DATABASE_URL`, `S3_ENDPOINT`). [PENDIENTE] Q-E: confirmar los nombres (propuesta `postgres` y `garage`).

- **Copias** (Q6): volcado diario `pg_dump -Fc` y copia del bucket con `rclone sync` (Garage habla S3; no se copia el directorio de datos con el servicio activo). Se cifran con `age` (clave en gestor de secretos), copia **fuera del servidor principal** en la UE; retención 30 días. Restauración documentada y probada: `pg_restore` en BD vacía + `rclone copy` al bucket; PP-PLAT-07 comprueba ambas.
- **Observabilidad mínima**: `GET /api/health` (BD y almacén S3), logs JSON `pino` a stdout (nunca correo, alias, cuerpos ni tokens), contador de 5xx, alerta externa sobre `/api/health`.
- **Secretos**: variables de entorno inyectadas desde el secreto del despliegue; `.env.example` solo con valores ficticios; claves: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PLATFORM_BOOTSTRAP_EMAIL` (un solo uso, ver §Arranque de plataforma). `PLATFORM_ADMIN_EMAILS`, `SEED_ADMIN_EMAILS` y `FILES_DIR` desaparecen.
- **Arranque de plataforma (Q10)**: `npm run db:seed` crea la primera cuenta con rol `platform_admin` desde `PLATFORM_BOOTSTRAP_EMAIL`, **solo si no existe ninguna `platform_role_assignment`**; si ya existe, la variable se ignora. Después las altas y bajas de roles de plataforma se hacen en la aplicación (`hospitals`). Nunca se puede quitar el último `platform_admin`.

## Autenticación y sesiones (RF-PLAT-05)

1. `POST /api/auth/magic-link {email}` responde siempre 202 (no revela si está invitado). Si el correo tiene una `invitation` activa en algún hospital, una `membership` o una `platform_role_assignment`, se crea `magic_link` (token 32 bytes aleatorios, SHA-256, TTL 15 min, un uso) y se envía el enlace.
2. `GET /api/auth/callback?token=` canjea, marca el correo verificado, crea la `account` si no existe, convierte las invitaciones en `membership` (`pending`/`active` según el flujo de `auth`) y crea `session` (cookie `aeris_session`, `HttpOnly; Secure; SameSite=Lax`, 12 h con renovación deslizante, máximo 30 días).
3. **Hospital activo (Q9)**: si la cuenta tiene **una** membresía activa, la sesión nace con ese hospital; si tiene **varias**, nace sin hospital y la interfaz muestra el selector (no se recuerda el último usado; propuesta por defecto); si solo tiene rol de plataforma, no necesita hospital. `POST /api/session/switch {hospitalId}` valida la membresía activa y **emite una sesión nueva** (cookie nueva, la anterior se invalida): ninguna consulta usa un `hospital_id` enviado por el cliente. Sin hospital activo, los endpoints de negocio responden 409 `NoActiveHospital`.
4. Límite de 5 solicitudes/hora por correo y 20/hora por IP (tabla en BD; sin dependencia extra).
5. **Baja completa** = `membership.status='suspended'` + `invitation.revoked_at` de ese hospital + borrar las sesiones activas en ese hospital.
6. SSO: fuera de alcance; no se crea `IdentityProvider` (YAGNI).

## Permisos (M20, ver `rules-engine`)

Matriz `can(actor, action, resource)` con actor `{ accountId, platformRoles: string[], membership?: { hospitalId, id, role, status } }`. Los permisos son constantes del código (RBAC, ver `data-model.md`). Reglas comunes: (1) sin sesión → 401; (2) membresía no `active` → 403 salvo `GET /api/me` y alta de membresía; (3) recurso de otro hospital → 404 (no revela existencia); (4) propiedad para datos privados; (5) `admin` solo dentro de su hospital y sin poder asignar roles de plataforma; `platform_admin` gestiona hospitales y asignaciones de plataforma y **no accede a datos de negocio ni privados** por su rol; (6) ninguna operación deja un hospital sin administrador activo (`assertNotLastAdmin`).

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
| `due == start` | `expected = 0` si `today < start`; `total` si `today ≥ start` (decidido, Q12) |
| `today < start` | `expected = 0` → `on_track` |
| `done >= expected` | `on_track`; si no, `behind` con `missingForPace = expected − done` |

Ejemplo del cliente: 300 preguntas, inicio D0, límite D100, hoy D50 → `expected=150`; 120 hechas → `behind`, faltan 30; con 150 → `on_track` (50 %); límite pasado con 275 → `overdue`.

## Ranking (M16, Q3)

`studyPoints = studyWeight × Σ done_in_year / Σ total` sobre los módulos **obligatorios** activos del hospital cuyo plazo toque el año (o sin plazo y publicados); `done_in_year` = confirmaciones con `confirmed_year = año` de preguntas **no retiradas**. Total = Σ preguntas vigentes (no retiradas) de esos módulos. Puntos = `studyPoints + Σ validados del año × peso`. **Sin redondeo al calcular** (`numeric`); solo al mostrar, a 2 decimales con `formatPoints` (Q13, decidido). Ranking por hospital, solo membresías `resident` activas. Ejemplo: 225/300 → 15; +6 +5 +8 = 34.

## Ficheros (D8, ver `files`)

Almacenamiento S3 propio con **Garage** (servicio del servidor, red `gvinfra`), un bucket por entorno y claves `<hospital_id>/<file_id>`. Acceso por **proxy autenticado** de la API (`GET /api/files/:id`) con comprobación de rol/hospital/propiedad; **no hay URLs firmadas** al navegador y Garage no se expone. Justificantes cifrados en la aplicación (AES-256-GCM, `FILE_ENC_KEY`) antes de subir, porque Garage no cifra en servidor. Procesado (redimensionado, metadatos, DICOM) en la API antes de subir. La interfaz `FileStorage` de `files` tiene la implementación S3 y un doble en memoria para tests unitarios. Cliente: SDK de AWS v3 (`@aws-sdk/client-s3`), ligero alternativo a decidir en SP-06.

## Versionado (D9)

Preguntas y casos: `*_version` inmutables; confirmaciones, intentos y decisiones apuntan a `version_id`. Editar = insertar versión nueva y actualizar `current_version_id`; las confirmaciones previas siguen contando (Q5). Retirar una pregunta (Q14) la saca de numerador y denominador, conserva sus confirmaciones, y **un simulacro ya realizado conserva su nota** (congelada con las versiones de `attempt_item.version_id`).

## RGPD (RF-PLAT-09, hipótesis marcadas)

| Aspecto | Propuesta | Estado |
| --- | --- | --- |
| Base legal | Misión de interés público / relación formativa del Servicio; datos mínimos (correo, alias, curso) | Hipótesis, validar con el DPD |
| Datos tratados | Cuenta, perfil, actividad de estudio, logros y justificantes | Cerrado |
| Conservación | Activo: mientras dure la residencia. Tras la baja: 12 meses; luego **anonimización** (alias → `Residente anónimo`, correo → hash, se borran respuestas privadas y justificantes) | Hipótesis (Q6) |
| Supresión | Borrar perfil = borrar justificantes y datos privados inmediatamente; confirmaciones agregadas se anonimizan | Hipótesis |
| Copias | Diaria de BD y bucket (`rclone`), 30 días, cifrada, en la UE; una supresión llega a las copias en ≤ 30 días | Hipótesis |
| Derechos | Exportación de los datos propios (`GET /api/me/export`) y supresión a petición del administrador del hospital | Fuera del piloto |
| Sin datos de pacientes | Avisos en subida; seeds y pruebas solo ficticios | Cerrado |
| Encargado de tratamiento | Proveedor del servidor y del correo en la UE; contrato de encargo | Validar |

## Pruebas en contenedores

El pipeline levanta el entorno con `npm run test:stack:up` (`docker-compose.test.yml`) y ejecuta comandos con `npm run test:stack:run -- <cmd>`. **Decisión del responsable**: PostgreSQL y Garage de pruebas están instalados en el sistema (red `gvinfra`) y **no van en el compose del repo**; el compose de pruebas solo define `web` (en `web:3000`), `mailpit` y `tests`, unidos a `gvinfra` (externa). Se retiran `postgres` y `minio` del compose de pruebas actual (que los traía). Hay que **aislar el entorno de pruebas**: BD propia (`aeris_test`) y bucket propio (`aeris-test`) en esos servicios, con credenciales de prueba, y el seed/limpieza solo toca esa BD y ese bucket. Variables (nombres de host en `gvinfra`, nunca `localhost`; valores concretos [PENDIENTE] Q-E): `DATABASE_URL=postgres://aeris:<pwd>@<host-postgres>:5432/aeris_test`, `S3_ENDPOINT=http://<host-garage>:3900`, `S3_BUCKET=aeris-test`, `SMTP_URL=smtp://mailpit:1025`, `APP_URL=http://web:3000`.

El test de integración usa PostgreSQL real, migra con `drizzle-kit migrate` y carga el seed de prueba (`npm run db:seed`): hospital Valme con dos administradores ficticios (`admin1@valme.example`, `admin2@valme.example`), un tutor, residentes R1–R5 ficticios, módulo Urgencias básico con 12 preguntas y 2 casos; un **segundo hospital `prueba`** con un administrador ficticio; la cuenta de plataforma `plataforma@aeris.example` (rol `platform_admin`, **sin membresía**); y `multi@aeris.example`, residente en ambos hospitales (alias distintos).

### Aislamiento de las pruebas frente a producción (revisión #2, 2026-12-26)

`aeris_test` y el bucket `aeris-test` viven en el mismo PostgreSQL y Garage que producción. Por eso:

- Las pruebas usan un **rol de BD propio** (`aeris_test`, solo con permisos sobre la BD `aeris_test`, sin `CONNECT` a la BD de producción) y **claves S3 propias** limitadas al bucket `aeris-test`. Nunca reciben `DATABASE_URL`, claves S3 ni clave de cifrado de producción; el compose de pruebas lee solo `.env.test`.
- Un test de arranque (`test:stack:up`) falla si `DATABASE_URL` apunta a una BD distinta de `aeris_test` o si el bucket configurado no es `aeris-test`.
- Comprobación (SP-04 en L0a): con las credenciales de pruebas, `psql` contra la BD de producción debe fallar con permiso denegado y `aws s3 ls` sobre el bucket de producción debe devolver acceso denegado.

### Criterios de entrada y salida de 0a

- **Entrada**: el runner de CI tiene acceso a la red `gvinfra` (y, por tanto, a PostgreSQL y Garage). Si no lo tiene, 0a se **bloquea** y se pregunta al responsable; no se vuelve a añadir `postgres` ni `minio` al compose para esquivarlo. Quedan además confirmados Q-E (nombres de host) y Q-F (proxy).
- **Salida**: SP-01..06 superados y `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md` devuelve `0` (columna «Exacta» rellena con versiones reales), y lo mismo para `grep -c "se anota en SP-04" specs/plataforma/stack.md`.

## Demo del piloto (CA-PLAT-06)

Recorrido: (1) `/` → «Acceder» con enlace mágico (Mailpit en pruebas); (2) residente R1 ve «Urgencias básico» → ficha → Estudio (12 preguntas, 3 por tema) → falla una, sale y vuelve; (3) simulacro; (4) 2 casos; (5) tutor: Seguimiento y Banco de preguntas; (6) admin: Perfiles; Logros y Ranking con datos ficticios. **Fuera del piloto**: campana de notificaciones, Biblioteca con ficheros, histórico de trimestres, SSO, exportación de datos propios.

## Propuesta para `CLAUDE.md` § «Stack y comandos» (RF-PLAT-11; a aprobar por el responsable)

```
Stack: TypeScript, Node 22, monorepo npm workspaces (apps/server Hono, apps/web React+Vite+Tailwind 4+shadcn/ui,
packages/shared Zod+reglas, packages/db Drizzle). PostgreSQL 17 y Garage (S3) instalados en el servidor Ubuntu,
fuera del docker-compose del repo, en la red Docker externa gvinfra; los contenedores del repo se unen a ella.
Versiones exactas en package-lock.json.
Comandos: npm ci · npm run dev · npm run lint · npm run typecheck · npm test · npx playwright test
          npm run db:migrate · npm run db:seed · npm run build · npm run test:stack:up
Aclaración de flujo: bajo el pipeline por etiquetas mandan las etiquetas y las ramas issue-<n>;
la regla «esperar visto bueno / commit a petición» aplica al trabajo manual fuera del pipeline.
```

### Redacción nueva de las invariantes de `CLAUDE.md` (RF-PLAT-11; a aprobar por el responsable)

- **Cada pregunta cuenta una sola vez por membresía.** El avance cuenta preguntas confirmadas, no aciertos. Una pregunta retirada sale del total y sus confirmaciones se conservan pero dejan de contar (numerador y denominador salen juntos).
- **Mínimo un administrador activo por hospital.** Ninguna operación (suspender, cambiar rol, baja) puede dejar un hospital sin administrador; un administrador puede suspender a otro mientras quede uno activo. Los administradores no entran en el ranking.
- **Alias único por hospital**, sin distinguir mayúsculas. El alias se usa en todas las pantallas; correo y nombre real solo en Perfiles (M17), para administradores.
- **Cuenta global y membresías.** El correo define una cuenta única; el rol, el estado, el curso y el alias son de la membresía en cada hospital. El rol de plataforma gestiona hospitales y no ve práctica privada ni datos de negocio.
- La práctica privada no sale hacia tutores, administradores **ni el rol de plataforma**.

## Preguntas abiertas

Cerradas: Q9–Q17 y las respuestas del responsable del 2026-12-26 (cuenta de plataforma inicial por variable de un solo uso, administradores se pueden suspender entre sí mientras quede uno, nota de simulacro congelada, redacción de `CLAUDE.md` propuesta aquí, Garage y PostgreSQL fuera del compose en `gvinfra`).

Abiertas, con propuesta por defecto: Q-A versiones exactas sin acceso al registro (se fijan en SP-01); Q-C plan de pruebas de #2 documental; Q-E nombres de host de PostgreSQL y Garage en `gvinfra` y credenciales de pruebas (`[PENDIENTE]`, propuesta `postgres`/`garage`); Q-F proxy: Caddy propio en el compose del repo o el proxy ya existente en `gvinfra` (propuesta: el del repo, solo si `gvinfra` no tiene uno); Q-G la app corre en contenedor de este repo (propuesta, sustituye a la hipótesis «systemd» anterior).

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
| CA-PLAT-09 | `hospitals` PP-HOS-05..08 (concurrencia y disparador de BD) y PP-REG-10 | Vitest + BD |

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Aislamiento de las pruebas frente a producción y criterios de entrada/salida de 0a (#2, revisión del arquitecto)
- 2026-12-26 — Q9–Q17, Garage (S3), PostgreSQL/Garage fuera del compose en la red `gvinfra`, sesión con hospital activo, redacción de invariantes (#2)

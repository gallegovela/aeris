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
| `app` | contenedor de este repo (Node 22 slim, `CMD ["node","apps/server/dist/index.js"]`), red `gvinfra` | ≤ 150 MB RSS (criterio de SP-05) |
| `caddy` | contenedor de este repo (o el proxy existente de `gvinfra`, [PENDIENTE] Q-F), TLS y cabeceras (`X-Robots-Tag: noindex, nofollow`, HSTS) | ≤ 30 MB |
| PostgreSQL 18 | `shared-postgres`, instancia compartida del servidor, accesible en `gvinfra`; este repo no la configura | informativo (sin objetivo; se anota en SP-05) |
| Garage | servicio del servidor, accesible en `gvinfra`; nodo único, replicación 1 | ligero |
| copias | `cron` del host (03:00 Europe/Madrid) | puntual |

Nombres de host en `gvinfra`: PostgreSQL es `shared-postgres` (decisión del responsable en #4) y Garage es `garage`. El código no los asume: van **solo** en variables de entorno (`DATABASE_URL`, `S3_ENDPOINT`).

- **Versiones de los servicios** (RF-PLAT-21, #4): PostgreSQL **18** como versión mayor en todos los entornos, incluido producción (probada la 18.7); Garage probado, 2.5.0. No se exige la versión menor ni se cambia la configuración de `shared-postgres`. Las claves `uuid` v7 se siguen generando en la aplicación; no se usa `uuidv7()` de PostgreSQL.
- **Herramientas de copia** (RF-PLAT-22, #4): `pg_dump` y `pg_restore` de la versión **18 o superior** (`pg_dump` 17 no vuelca un servidor 18). El script de copia y el de restauración comprueban `pg_dump --version` / `pg_restore --version` y salen ≠ 0 si la versión mayor es menor que 18; no basta la que traiga la distribución.
- **Copias** (Q6): volcado diario `pg_dump -Fc` y copia del bucket con `rclone sync` (Garage habla S3; no se copia el directorio de datos con el servicio activo). Se cifran con `age` (clave en gestor de secretos), copia **fuera del servidor principal** en la UE; retención 30 días. Restauración documentada y probada: `pg_restore` en BD vacía + `rclone copy` al bucket; PP-PLAT-07 comprueba ambas.
- **Observabilidad mínima**: `GET /api/health` (BD y almacén S3), logs JSON `pino` a stdout (nunca correo, alias, cuerpos ni tokens), contador de 5xx, alerta externa sobre `/api/health`.
- **Secretos**: variables de entorno en un fichero `.env` no versionado (§Configuración de entorno); las plantillas `.env.example` y `.env.template` solo llevan valores ficticios; claves: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PLATFORM_BOOTSTRAP_EMAIL` (un solo uso, ver §Arranque de plataforma). `PLATFORM_ADMIN_EMAILS`, `SEED_ADMIN_EMAILS` y `FILES_DIR` desaparecen.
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

El pipeline levanta el entorno con `npm run test:stack:up` (`docker-compose.test.yml`) y ejecuta comandos con `npm run test:stack:run -- <cmd>`. **Decisión del responsable**: PostgreSQL y Garage de pruebas están instalados en el sistema (red `gvinfra`) y **no van en el compose del repo**; el compose de pruebas solo define `web` (en `web:3000`), `mailpit` y `tests`, unidos a `gvinfra` (externa). Se retiran `postgres` y `minio` del compose de pruebas actual (que los traía). **Decisión del responsable (#4)**: cada entorno tiene su base de datos y su bucket, y desarrollo y pruebas usan **siempre los configurados en `.env`**, sin nombres fijos. Variables (en el `.env` de la raíz, §Configuración de entorno; nombres de host en `gvinfra`, nunca `localhost`): `DATABASE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<bd del entorno>`, `S3_ENDPOINT=http://garage:3900`, `S3_BUCKET=<bucket del entorno>`, `SMTP_URL=smtp://mailpit:1025`, `APP_URL=http://web:3000`.

**`APP_URL` y `SMTP_URL` son propias del stack de pruebas** y no dependen del `.env`: `docker-compose.test.yml` las fija en el bloque `environment` de `web` y `tests` (`APP_URL: http://web:3000`, `SMTP_URL: smtp://mailpit:1025`), que prevalece sobre `env_file`. Así el e2e prueba la rama (y no una aplicación ya desplegada en la URL del `.env`) y ninguna prueba envía correo real. La BD y el bucket siguen saliendo del `.env`.

El test de integración usa PostgreSQL real, migra con `drizzle-kit migrate` y carga el seed de prueba (`npm run db:seed`): hospital Valme con dos administradores ficticios (`admin1@valme.example`, `admin2@valme.example`), un tutor, residentes R1–R5 ficticios, módulo Urgencias básico con 12 preguntas y 2 casos; un **segundo hospital `prueba`** con un administrador ficticio; la cuenta de plataforma `plataforma@aeris.example` (rol `platform_admin`, **sin membresía**); y `multi@aeris.example`, residente en ambos hospitales (alias distintos).

### Datos del entorno compartidos entre desarrollo y pruebas (RF-PLAT-20, RNF-PLAT-05, #4)

La BD y el bucket configurados contienen datos de desarrollo que las pruebas no deben destruir. Reglas para todo test, script y seed (esta pieza y las siguientes):

- Se puede migrar el esquema hacia delante e insertar datos ficticios.
- **Prohibido** `DROP DATABASE`, `DROP SCHEMA`, `TRUNCATE`, los `DELETE` sin filtrar por datos propios y vaciar el bucket.
- Cada test crea sus datos con identificadores únicos y borra solo lo que ha creado. Ningún test da por hecho que la BD o el bucket están vacíos ni cuenta filas globales.
- `db:seed` (0a-2) es idempotente: ejecutarlo dos veces no duplica ni sobrescribe.
- En 0a-1 solo escribe SP-06: un objeto bajo `spike/`, que borra al terminar, y un correo en Mailpit. `client.test.ts` hace `select 1` y `/api/health` solo lee.

#### Condiciones para 0a-2 (no cambian el código de 0a-1)

- **Migraciones sin fusionar**: una migración de una rama aplicada a la BD del entorno se queda aunque la PR cambie o se rechace, y puede romper las ramas siguientes. 0a-2 debe decidir cómo aislarlas antes de aplicar ninguna (una opción: un esquema por ejecución dentro de la BD configurada, que respeta la decisión del responsable).
- **Migraciones en PostgreSQL 18**: todavía no hay esquema, así que no está probado. 0a-2 debe comprobar que `drizzle-kit generate` y `drizzle-kit migrate` (0.31.11) funcionan contra la 18 y que un segundo `generate` no produce cambios.
- **Planes que suponen una BD vacía**: por ejemplo, el caso `seed-once` de `hospitals` depende de que no existan roles de plataforma. 0a-2 debe revisar esos casos en los `test-plan.md` antes de abrir las líneas.

### Aislamiento de desarrollo y pruebas frente a producción (revisión #2, actualizado en #4)

Los entornos comparten el PostgreSQL y el Garage del servidor con producción. Por eso:

- El usuario de BD y las claves S3 del `.env` de desarrollo y pruebas **no tienen acceso a producción** (sin `CONNECT` a su BD; claves no autorizadas en su bucket), se llamen como se llamen la BD y el bucket del entorno. Ese `.env` **no puede ser el de producción** (§Configuración de entorno).
- `test:stack:up` **no comprueba nombres**: solo que `.env` existe y da valor a `DATABASE_URL` y `S3_BUCKET`.
- Comprobación (SP-04): con las credenciales del `.env`, la conexión a la BD de producción debe fallar con permiso denegado y el listado del bucket de producción debe devolver acceso denegado. La sonda exige además que `PROD_DB_PROBE_URL` lleve el **mismo usuario** que `DATABASE_URL`: sin nombres fijos, es lo que garantiza que se prueba la credencial que usan las pruebas.

### Criterios de entrada y salida de 0a

- **Entrada**: el runner de CI tiene acceso a la red `gvinfra` (y, por tanto, a PostgreSQL y Garage). Si no lo tiene, 0a se **bloquea** y se pregunta al responsable; no se vuelve a añadir `postgres` ni `minio` al compose para esquivarlo. Quedan además confirmados Q-E (nombres de host) y Q-F (proxy).
- **Salida**: SP-01..06 superados y `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md` devuelve `0` (columna «Exacta» rellena con versiones reales), y lo mismo para `grep -c "se anota en SP-04" specs/plataforma/stack.md`.

## Esqueleto del monorepo (0a-1, issue #4)

Alcance: lo que hace falta para que `main` compile, pase lint/typecheck/tests y arranque con CI. **Fuera**: esquema de BD completo, migración inicial, seed (`db:migrate`, `db:seed`: 0a-2) y cualquier módulo funcional. Las entidades de `data-model.md` no se crean aquí.

### Estructura de ficheros

```
package.json              workspaces ["apps/*","packages/*"], scripts, overrides, engines
package-lock.json         único lockfile
.nvmrc                    versión exacta de Node 22 (p. ej. 22.x.y, la del spike)
tsconfig.base.json        strict, ES2023, moduleResolution "Bundler", noUncheckedIndexedAccess
eslint.config.js          flat config: typescript-eslint + prettier (sin reglas de estilo duplicadas)
.prettierrc.json
.env.example              plantilla del .env de PRODUCCIÓN (environment `prod`)
.env.template             plantilla del .env de DESARROLLO Y PRUEBAS (el que se guarda en SOURCE_APP_PATH)
.gitignore, .dockerignore excluyen .env y .env.* salvo las dos plantillas
Dockerfile                multi-stage: etapas `runtime` (Node 22 slim, usuario no root) y `test`
docker-compose.yml        servicio app (y caddy solo si Q-F lo decide); red gvinfra externa
docker-compose.prod.yml   override de producción que usa deploy.yml
docker-compose.test.yml   servicios web, mailpit, tests; red gvinfra externa
scripts/ci/ci.yml         workflow de CI; el responsable lo copia a .github/workflows/ci.yml
scripts/check-specs.ts
scripts/check-versions.ts
scripts/test-stack.sh     up | run | logs | down (sh POSIX, envoltorio de docker compose)
scripts/test-stack.test.ts, scripts/env-templates.test.ts
playwright.config.ts      en la raíz (§Playwright)
e2e/smoke.spec.ts         en la raíz; cada módulo añade aquí su e2e/<x>.spec.ts
scripts/spike/sp-01.sh … sp-06.sh, probe-isolation.ts, sp-06.ts   spike reproducible
apps/server/              Hono (src/index.ts, src/app.ts, src/routes.ts, src/health.ts, src/config.ts)
apps/web/                 Vite + React (index.html, src/main.tsx, src/styles/tokens.css, src/styles/index.css, src/routes/, src/components/ui/)
packages/shared/          src/index.ts, carpetas por módulo vacías no se crean (YAGNI); src/dates.ts NO va aquí (0b)
packages/db/              src/client.ts (pool `pg` + `drizzle`), src/index.ts; sin esquema
```

`apps/*` y `packages/*` declaran sus dependencias con versión exacta y se referencian entre sí con `"@aeris/shared": "*"` (workspace). Nombres: `@aeris/server`, `@aeris/web`, `@aeris/shared`, `@aeris/db`.

### Scripts de la raíz (contrato)

| Script | Comando | Notas |
| --- | --- | --- |
| `dev` | `npm run dev -w @aeris/server` (`tsx watch src/index.ts`) | API en `:3000` |
| `dev:web` | `npm run dev -w @aeris/web` (Vite, proxy `/api` → `:3000`) | segunda terminal; sin `concurrently` |
| `lint` | `eslint .` | falla con avisos (`--max-warnings 0`) |
| `typecheck` | `npm run typecheck --workspaces --if-present` (cada workspace: `tsc --noEmit -p .`) | |
| `test` | `vitest run --project unit` | solo el proyecto `unit`; no necesita BD ni red (§Prueba de BD) |
| `test:integration` | `vitest run --project integration` | solo `packages/db/src/client.test.ts`; se lanza únicamente dentro de `tests` (`test:stack:run -- npm run test:integration`) |
| `build` | `npm run build --workspaces --if-present` (web: `vite build`; server: `tsc -p tsconfig.build.json`) | server sirve `apps/web/dist` |
| `start` | `node apps/server/dist/index.js` | |
| `check:specs` | `tsx scripts/check-specs.ts` | CA-PLAT-01 |
| `check:versions` | `tsx scripts/check-versions.ts` | CA-PLAT-02 |
| `test:stack:up` | `sh scripts/test-stack.sh up` | construye imágenes, arranca `web`, `mailpit`, `tests`, espera a que `/api/health` responda |
| `test:stack:run` | `sh scripts/test-stack.sh run` | se invoca `npm run test:stack:run -- <cmd>` (npm consume el `--`); ejecuta `docker compose -f docker-compose.test.yml run --rm -T tests "$@"` |
| `test:stack:logs` | `sh scripts/test-stack.sh logs` | `npm run test:stack:logs -- <svc>` |
| `test:stack:down` | `sh scripts/test-stack.sh down` | |
| `e2e` | `playwright test` | usa `playwright.config.ts` de la raíz (§Playwright) |

`db:migrate` y `db:seed` **no existen** en 0a-1.

### `scripts/check-specs.ts` (CA-PLAT-01)

Sin argumentos; ejecuta desde la raíz. Lee `specs/README.md`, extrae de la tabla «Módulos» las carpetas con el patrón `\]\(([a-z-]+)/README\.md\)` y comprueba que existen `specs/<c>/README.md`, `design.md` y `test-plan.md`. Imprime `FALTA <c>/<fichero>` por cada ausencia y sale con código 1; si no falta nada imprime `OK: <n> módulos` y sale 0. Además falla (código 1) si encuentra una carpeta bajo `specs/` (salvo `_template`) que no está en el índice. Función pura exportada `checkSpecs(root: string): string[]` (lista de faltas) para el test unitario `scripts/check-specs.test.ts` con un directorio temporal.

### `scripts/check-versions.ts` (CA-PLAT-02)

`checkVersions(root: string): string[]` devuelve la lista de errores; el `main` los imprime y sale con 1 si hay alguno; si no, `OK`. Reglas:

1. En el `package.json` raíz y en los de todos los workspaces, cada valor de `dependencies`, `devDependencies`, `optionalDependencies` y `overrides` debe ser una versión exacta (`/^\d+\.\d+\.\d+(-[\w.]+)?$/`) o `"*"`/`workspace:*` solo para los paquetes `@aeris/*`. Cualquier `^`, `~`, `>`, `<`, `x`, `latest` o rango es error.
2. La misma librería directa declarada en varios workspaces lleva **la misma versión**.
3. En `package-lock.json`, `zod`, `react`, `react-dom`, `typescript`, `drizzle-orm`, `hono` y `@aws-sdk/client-s3` aparecen con **una sola versión** (todas las entradas `node_modules/**/<nombre>`). Lista exportada `SINGLETONS`.

**Alcance de CA-PLAT-02**: la versión única se exige solo a `SINGLETONS` y a las dependencias directas (regla 2). No se exige a toda la dependencia transitiva, porque forzar una sola versión de todo el árbol es inviable. `tsx` y Node (`.nvmrc`) llevan versión exacta (no «4.x»).
4. `engines.node` del raíz coincide con la major de `.nvmrc`.

Test unitario `scripts/check-versions.test.ts` con fixtures en memoria: un caso con `^1.0.0`, otro con dos versiones de `zod` y uno correcto.

### Servidor (`apps/server`)

```ts
// config.ts
export interface Config { databaseUrl: string; s3Endpoint: string; s3Region: string; s3Bucket: string;
  s3AccessKeyId: string; s3SecretAccessKey: string; appUrl: string; port: number; }
export function loadConfig(env: NodeJS.ProcessEnv): Config; // valida con Zod; lanza si falta DATABASE_URL o variables S3_*
// app.ts
export function createApp(deps: { checkDb: () => Promise<boolean>; checkStorage: () => Promise<boolean> }): Hono;
// health.ts: GET /api/health
```

- `GET /api/health` → **200** `{"status":"ok","db":"up","storage":"up"}`; si alguna comprobación falla o supera 2 s → **503** `{"status":"degraded","db":"up|down","storage":"up|down"}`. Sin autenticación, sin datos internos ni mensajes de error.
- `checkDb`: `select 1` con el pool de `packages/db`. `checkStorage`: `HeadBucketCommand` de `@aws-sdk/client-s3` con `forcePathStyle: true`, endpoint `S3_ENDPOINT`, región `S3_REGION`. La interfaz `FileStorage` completa es de `files` (0c); aquí solo se comprueba el bucket.
- `routes.ts`: `export function registerRoutes(app: Hono): void` con una línea por módulo (vacía salvo el router de salud). Sirve `apps/web/dist` con `serveStatic` y *fallback* a `index.html` para rutas que no empiecen por `/api`. Cabecera `X-Robots-Tag: noindex, nofollow` en todas las respuestas.
- Logs `pino` JSON a stdout; no se registran cabeceras ni cuerpos.
- Arranque: `index.ts` carga `loadConfig(process.env)`, crea el pool y llama a `serve({ fetch: app.fetch, port })`.
- Test unitario `apps/server/src/health.test.ts` con `createApp` y comprobaciones simuladas: 200 con ambas arriba; 503 con `db` caído; 503 con `storage` caído.

### Web (`apps/web`)

- Vite + React 19 + TanStack Router + Tailwind 4 (plugin `@tailwindcss/vite`) + shadcn/ui inicializado solo con los componentes que usa la pantalla (`Button`); `components.json` en `apps/web`. Fuentes `@fontsource-variable/lora` y `@fontsource-variable/inter` importadas en `index.css`.
- **Design tokens (RF-PLAT-13)**: un único fichero `src/styles/tokens.css` con `@theme { … }`:

| Token | Valor |
| --- | --- |
| `--color-ink` | `#122f45` |
| `--color-nav` | `#112f45` |
| `--color-primary` | `#086f69` |
| `--color-accent` | `#ab813b` |
| `--color-danger` | `#a03e35` |
| `--color-surface` | `#f6f8f9` |
| `--color-line` | `#dce3e6` |
| `--color-text` | `#344b5d` |
| `--color-muted` | `#607384` |
| `--color-success-soft` | `#eaf4f1` |
| `--font-serif` | `"Lora Variable", serif` |
| `--font-sans` | `"Inter Variable", sans-serif` |

  Ningún `.css` ni `.tsx` fuera de `tokens.css` contiene un literal `#rrggbb` (lo comprueba PP-PLAT-16 con `grep`). Las variables de shadcn (`--primary`, `--background`…) se mapean a estos tokens en `index.css`.
- `index.html` lleva `<title>AERIS</title>` (así `curl` puede comprobarlo sin ejecutar JavaScript).
- `src/routes/`: ruta raíz `/` con una página mínima («AERIS», texto provisional sin datos reales) y `src/components/ui/` con `button.tsx`. TanStack Router con carpeta de rutas por módulo (`routes/<modulo>/`) aún vacía. Sin PWA (después del piloto).
- Sin test de componentes (evita `@testing-library`, no justificado en `stack.md`): la raíz se cubre con el e2e de Playwright (§Playwright).

### Playwright

`@playwright/test` es devDependency **de la raíz**. La configuración y los tests viven en la raíz, no en `apps/web`, y los módulos ejecutan `npx playwright test e2e/<x>.spec.ts` desde ella.

```ts
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: process.env.APP_URL ?? "http://localhost:3000" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // sin webServer: la app ya está arrancada (servicio `web` o `npm run dev`)
});
```

Dentro de `tests`, `APP_URL=http://web:3000` la fija `docker-compose.test.yml` (`environment`), sea cual sea el valor del `.env`. `e2e/smoke.spec.ts`: `page.goto("/")` y ve el texto «AERIS»; `request.get("/api/health")` devuelve 200 y `status: "ok"`. Solo URL relativas.

**Vitest no recoge los `*.spec.ts`**: su patrón por defecto los incluiría, así que `vitest.config.ts` fija `include` explícito. Proyecto `unit`: `include: ["{apps,packages,scripts}/**/*.test.ts"]`, con `exclude` de `**/node_modules/**`, `**/dist/**` y `packages/db/src/client.test.ts`. Proyecto `integration`: `include: ["packages/db/src/client.test.ts"]`.

### `packages/shared` y `packages/db`

- `@aeris/shared` exporta `export const APP_NAME = "AERIS" as const;` y el esquema `healthResponseSchema` (Zod): `z.object({ status: z.enum(["ok","degraded"]), db: z.enum(["up","down"]), storage: z.enum(["up","down"]) })` con su tipo `HealthResponse`; lo usan servidor y test. Sin `dates.ts`, `pace.ts` ni `permissions.ts` (0b).
- `@aeris/db` exporta `createPool(databaseUrl: string): pg.Pool` y `createDb(pool): NodePgDatabase` (Drizzle); sin esquema. `drizzle.config.ts` se crea en 0a-2.

### Prueba de BD (SP-03)

Vitest con dos proyectos en la config raíz (patrones en §Playwright): `unit` (todos los `*.test.ts` salvo el de BD; sin BD) e `integration` (solo `packages/db/src/client.test.ts`). `npm test` ejecuta `unit`; `npm run test:integration` ejecuta `integration` y solo se lanza dentro de `tests` (`npm run test:stack:run -- npm run test:integration`).

`client.test.ts`: con `DATABASE_URL`, `createPool` y `select 1 as ok` devuelve `ok = 1`. Un segundo test (CA-PLAT-15) ejecuta `select current_setting('server_version_num')::int as num` y exige `Math.floor(num / 10000) === 18`. **No usa `skipIf` ni depende de `CI`**: si falta `DATABASE_URL`, el test falla (`expect(process.env.DATABASE_URL).toBeDefined()`).

### Compose

- `docker-compose.yml`: `app` (build del `Dockerfile`, target `runtime`, `env_file: .env`, `networks: [gvinfra]`, `healthcheck` con `GET /api/health` usando `node -e` con `fetch`); `networks: { gvinfra: { external: true } }`. **Sin** `postgres`, `garage` ni `minio`. Caddy solo si Q-F lo requiere.
- `docker-compose.prod.yml`: `services: { app: { restart: unless-stopped } }`, sin publicar puertos (el proxy accede por `gvinfra`). `deploy.yml` ejecuta `docker compose` con `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml`; sin este fichero el despliegue falla al fusionar en `main`. No usar `name:` ni `!reset` (el nombre del proyecto lo fija `deploy.yml`).
- `docker-compose.test.yml`: `web` (target `runtime`, puerto 3000 solo en la red, `env_file: .env`), `mailpit` (imagen oficial con versión exacta, 1025/8025) y `tests` (target `test`, `command: sleep infinity`, `env_file: .env`); `web` y `tests` llevan además `environment: { APP_URL: "http://web:3000", SMTP_URL: "smtp://mailpit:1025" }`, que prevalece sobre `env_file`; los tres con `networks: [gvinfra]` (externa). **Sin** `postgres` ni `minio`.
- `Dockerfile`, etapa `test`: parte de la etapa de build, con todo el árbol (incluidos `specs/`, `scripts/` y los compose), `curl` y `npx playwright install --with-deps chromium`. `.dockerignore` excluye `node_modules`, `.git`, `.env` y `.env.*` salvo las dos plantillas: **ningún `.env` real entra en una imagen**.
- `scripts/test-stack.sh up`: (1) hace `cd` a la raíz (`dirname "$0"/..`); si falta `.env`, sale 1 con `Falta .env (plantilla .env.template)`; (2) **antes de llamar a Docker**, lee `DATABASE_URL` y `S3_BUCKET` **del fichero `.env`** (no usa `source`): de la **última** línea que casa con `^[[:space:]]*(export[[:space:]]+)?<CLAVE>[[:space:]]*=` toma el texto tras `=`, sin `\r`, espacios en los extremos ni comillas; si no hay línea o el valor queda vacío, sale 1 con `Falta <CLAVE> en .env`. **No comprueba el valor** (ni nombre de BD ni de bucket) **ni las claves duplicadas** (la guarda de nombres desaparece en #4). Las variables del shell no cuentan: los contenedores reciben las del fichero (`env_file`); (3) `docker compose -f docker-compose.test.yml up -d --build`; (4) espera hasta 60 s a que `docker compose -f docker-compose.test.yml exec -T tests curl -fsS http://web:3000/api/health` devuelva `"status":"ok"`; si no, sale 1 con los logs de `web`. El nombre `web` solo se resuelve dentro de la red `gvinfra`, así que **todo `curl` a `http://web:3000` se ejecuta dentro de `tests`**, nunca desde el host (también en PP-PLAT-17).
- **Pipeline** (fuera de `specs/` y de la PR del desarrollador; lo aplica el responsable): tres prompts de `issue-pipeline.yml` mencionan `postgres` y `minio`: `develop` (≈ líneas 607-612), `testPR` (≈ 821-823) y `module-test` (≈ 1323). Texto correcto: los servicios del compose de pruebas son `web`, `mailpit` y `tests`; `shared-postgres` y `garage` viven en `gvinfra`, fuera del compose.

### Requisitos previos del responsable

1. Un `.env` en el `SOURCE_APP_PATH` de `ionosL1` y de `ionosS1`, según `.env.template`, con la BD y el bucket de ese entorno (nunca los de producción). `DATABASE_URL` empieza por un único `postgres://`. Los dos `.env` incluyen también `PROD_DB_PROBE_URL` y `PROD_S3_BUCKET`.
2. Esa BD, su usuario, el bucket y sus claves existen. El usuario de BD de desarrollo y pruebas **no puede ser el rol de la aplicación en producción** (si hoy `DATABASE_URL` usa ese rol, hay que crear otro usuario o CA-PLAT-10 no se cumple). La BD de desarrollo solo contiene datos ficticios, nunca una copia de producción.
3. BD y bucket de producción creados (pueden estar vacíos).
4. PostgreSQL concede `CONNECT` a `PUBLIC` por defecto: ejecutar `REVOKE CONNECT ON DATABASE <producción> FROM PUBLIC;` y `GRANT CONNECT ON DATABASE <producción> TO <rol de la aplicación>;` (y a los roles que lo necesiten, nunca al usuario de desarrollo o pruebas). Sin esto la sonda de aislamiento falla.
5. Docker, compose, red `gvinfra`, `shared-postgres` (PostgreSQL 18) y `garage` en `ionos-l1-claude`, `ionos-l1-test` e `ionos-s1-test`. Producción usa también PostgreSQL 18, y el host que hace las copias tiene `pg_dump` y `pg_restore` 18 o superior.
6. **Antes de fusionar** (`deploy.yml` se ejecuta al fusionar en `main`): en el environment `prod`, `SOURCE_APP_PATH` con el `.env` de **producción** (claves de `.env.example`); y red `gvinfra` en el runner `ionos-l1-docker`. Si faltan, el despliegue falla.

### Riesgo: ejecuciones simultáneas

Dos stacks de pruebas a la vez, u otro proyecto del servidor con un servicio `web`, comparten el alias `web` en `gvinfra`: las pruebas podrían responder contra otra rama y dar un resultado falso. También comparten la BD y el bucket configurados en el entorno, igual que el desarrollo que se haga a la vez. En 0a-1 se acepta el riesgo (no lanzar dos ejecuciones a la vez en el mismo servidor). Se resuelve en 0a-2 y es **condición antes de abrir líneas en paralelo** ([`lines.md`](lines.md)).

### Configuración de entorno (RF-PLAT-18, #4)

Decisión del responsable (#4): las pruebas corren en un runner y un *environment* de GitHub propios, y la variable `SOURCE_APP_PATH` de cada environment indica de dónde copiar el `.env`. **Desaparecen `.env.test` y `.env.test.example`.**

```
SOURCE_APP_PATH/.env ──load-env.sh──▶ <checkout>/.env ──env_file──▶ web, tests
```

| Fichero | Quién lo escribe | Para qué |
| --- | --- | --- |
| `.env.template` (versionado) | programador | copiar y rellenar como `SOURCE_APP_PATH/.env` en cada servidor de pruebas, o como `.env` local |
| `.env.example` (versionado) | programador | copiar y rellenar como el `.env` de producción (`SOURCE_APP_PATH` del environment `prod`, que lee `deploy.yml`) |
| `.env` (nunca versionado) | responsable / pipeline | valores reales |

- Claves de `.env.example`: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PLATFORM_BOOTSTRAP_EMAIL`.
- `.env.template`: las mismas, con `DATABASE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<base de datos del entorno>`, `S3_ENDPOINT=http://garage:3900`, `S3_BUCKET=<bucket del entorno>`, `SMTP_URL=smtp://mailpit:1025`, `APP_URL=http://web:3000`, y además `PROD_DB_PROBE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<bd de producción>` (mismo usuario que `DATABASE_URL`) y `PROD_S3_BUCKET` (solo SP-04).
- `scripts/env-templates.test.ts`: toda clave que exige `loadConfig` está en las dos plantillas; en `.env.template`, `DATABASE_URL` casa con `^postgres://<usuario>:<contraseña>@shared-postgres:5432/<[^>]+>$` y `S3_BUCKET` con `^<[^>]+>$` (sin nombres fijos), y existen `PROD_DB_PROBE_URL` y `PROD_S3_BUCKET`.
- El `.env` de desarrollo y pruebas es distinto del de producción: son environments de GitHub distintos (`ionosL1` e `ionosS1` frente a `prod`), cada uno con su `SOURCE_APP_PATH`.

| Etapa | Runner | Environment | Infraestructura necesaria |
| --- | --- | --- | --- |
| `develop` | `ionos-l1-claude` | `ionosL1` | Docker, compose, `gvinfra` |
| `testPR` y CI | `ionos-l1-test` | `ionosL1` | ídem |
| `module-test` | `ionos-s1-test` | `ionosS1` | ídem |

**Si en `develop` falta infraestructura** (`.env` incompleto o servicios inaccesibles): el programador implementa todo, ejecuta lo que no la necesita (`npm ci`, `check:*`, `lint`, `typecheck`, `npm test`, `build`), hace commit y push de la rama, **no abre la PR** y pregunta con `needs-info`, indicando qué falta. No simula el entorno.

### CI (`scripts/ci/ci.yml` → `.github/workflows/ci.yml`, RF-PLAT-15)

El `GITHUB_TOKEN` con el que empuja el programador no puede crear ni modificar ficheros de `.github/workflows/` (GitHub rechaza el push). Por eso el programador entrega `scripts/ci/ci.yml` y **el responsable lo copia** a `.github/workflows/ci.yml`.

Disparador: `pull_request` y `push` a `main`. Un único job en `runs-on: ionos-l1-test` con `environment: ionosL1`. Pasos: `actions/checkout@v6.0.0`, `actions/setup-node@v4.4.0` con `node-version-file: .nvmrc` y caché npm, `sh .github/scripts/load-env.sh "$RUNNER_TEMP/env-error.md"` (con `SOURCE_APP_PATH: ${{ vars.SOURCE_APP_PATH }}`), `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q`, `npm ci`, `npm run check:specs`, `npm run check:versions`, `npm run lint`, `npm run typecheck`, `npm test` (unit, en el host), `npm run build`, `npm run test:stack:up`, `npm run test:stack:run -- npm run test:integration`, `npm run test:stack:run -- npx playwright test`, y, con `if: always()`, `npm run test:stack:down` y `rm -f .env`. `COMPOSE_PROJECT_NAME: aeris-ci-${{ github.run_id }}`. Todas las acciones se fijan con `@vX.Y.Z` o SHA de 40 caracteres (no `@v4`, ni `@main`). Permisos del workflow: `contents: read`.

**Cuándo se activa**: el responsable copia el fichero a `main` **después de fusionar** la PR (añadirlo a la rama tras `testPR` cambiaría el commit probado y obligaría a repetir las pruebas); la CI en verde se comprueba en `main`. Las versiones de las acciones no se han verificado contra GitHub: se confirman en esa primera ejecución y la PR lo indica.

### Spike reproducible (RF-PLAT-17)

`scripts/spike/sp-0N.sh` implementa cada fila de [`stack.md`](stack.md) §Spike (mismos comandos y aceptación). `sp-04.sh` se ejecuta dentro de `tests` (sin Docker, `psql` ni CLI de AWS): comprueba `/api/health` y llama a `tsx scripts/spike/probe-isolation.ts`, que falla (sale ≠ 0, nombrando la variable, sin saltar la prueba) si faltan `PROD_DB_PROBE_URL` o `PROD_S3_BUCKET`. Antes de conectar, compara el usuario de `PROD_DB_PROBE_URL` con el de `DATABASE_URL` (`new URL(x).username`); si difieren, sale 1 con `PROD_DB_PROBE_URL debe usar el mismo usuario que DATABASE_URL` (si alguna no es una URL válida, sale 1 nombrando la variable, sin imprimir su valor). Después conecta con `pg` a `PROD_DB_PROBE_URL` (BD de producción) y exige el error `42501`; con `@aws-sdk/client-s3` y las claves de pruebas lista `PROD_S3_BUCKET` y exige `AccessDenied`. Cualquier otro resultado (conexión correcta, BD o bucket inexistente, error de red) es fallo. Imprime `permission denied`, `AccessDenied` e `ISOLATION OK`. **Ningún script del spike imprime URLs ni claves**: sin `set -x`, sin volcar el entorno ni `docker compose config` completo, y ante un error la sonda imprime solo un texto fijo y el código del error, nunca el objeto ni el mensaje. `sp-06.sh` ejecuta `scripts/spike/sp-06.ts` con las librerías directamente (`FileStorage` es de `files`, 0c), contra el bucket `S3_BUCKET` del entorno, sin comprobar su nombre; escribe solo bajo `spike/` y borra lo que escribe. `sp-01`, `sp-02` y `sp-03` envuelven los comandos de `stack.md`; `sp-05.sh` se ejecuta **en el host** (solo en `develop`), tras `test:stack:up` y 60 s en reposo: lee `VmRSS` de `/proc/1/status` del servicio `web` (`docker compose -f docker-compose.test.yml exec -T web grep VmRSS /proc/1/status`; PID 1 es `node`) y falla solo si supera 153600 kB (150 MB). Después muestra `docker stats --no-stream shared-postgres` como dato informativo; si no puede, imprime `PostgreSQL: no disponible` y no falla. No cambia la configuración de `shared-postgres`. El desarrollador rellena en `stack.md` la sección «Resultado del spike»: una fila `| R-SP-0N | OK | <medida> |` por cada prueba. El desarrollador anota en `stack.md` la versión exacta de cada librería (`npm ls <pkg> --depth=0`), la versión de PostgreSQL (`SHOW server_version`) y la de Garage, y sustituye los marcadores `SP-01` y «se anota en SP-04».

## Demo del piloto (CA-PLAT-06)

Recorrido: (1) `/` → «Acceder» con enlace mágico (Mailpit en pruebas); (2) residente R1 ve «Urgencias básico» → ficha → Estudio (12 preguntas, 3 por tema) → falla una, sale y vuelve; (3) simulacro; (4) 2 casos; (5) tutor: Seguimiento y Banco de preguntas; (6) admin: Perfiles; Logros y Ranking con datos ficticios. **Fuera del piloto**: campana de notificaciones, Biblioteca con ficheros, histórico de trimestres, SSO, exportación de datos propios.

## Propuesta para `CLAUDE.md` § «Stack y comandos» (RF-PLAT-11; a aprobar por el responsable)

```
Stack: TypeScript, Node 22, monorepo npm workspaces (apps/server Hono, apps/web React+Vite+Tailwind 4+shadcn/ui,
packages/shared Zod+reglas, packages/db Drizzle). PostgreSQL 18 y Garage (S3) instalados en el servidor Ubuntu,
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

Cerrada en #4: Q-E (`shared-postgres` y `garage`; las credenciales van en el `.env` de `SOURCE_APP_PATH`).

Abiertas, con propuesta por defecto: Q-A versiones exactas sin acceso al registro (se fijan en SP-01); Q-C plan de pruebas de #2 documental; Q-F proxy: Caddy propio en el compose del repo o el proxy ya existente en `gvinfra` (propuesta: el del repo, solo si `gvinfra` no tiene uno); Q-G la app corre en contenedor de este repo (propuesta, sustituye a la hipótesis «systemd» anterior).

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
| CA-PLAT-01 (0a-1) | `scripts/check-specs.test.ts` y `npm run check:specs` (PP-PLAT-11) | Vitest + script |
| CA-PLAT-02 (0a-1) | `scripts/check-versions.test.ts`, `npm ls --all`, `npm run check:versions` (PP-PLAT-12) | Vitest + script |
| CA-PLAT-10 | `scripts/spike/sp-01..06.sh` y `grep` sobre `stack.md` (PP-PLAT-13, PP-PLAT-14) | Script |
| CA-PLAT-11 | `ci.yml`, `test:stack`, `e2e/smoke.spec.ts` (PP-PLAT-15..18) | Script + Playwright |
| CA-PLAT-12 | `scripts/test-stack.test.ts` (PP-PLAT-19): copia el script a un directorio temporal con un `docker` falso en el `PATH`; sin `.env`, `DATABASE_URL` o `S3_BUCKET` ausentes o vacías (aunque estén en el shell) → sale 1 sin llamar a Docker; `.env` con cualquier nombre de BD y bucket → llama a Docker. PP-PLAT-19 comprueba además que `APP_URL` y `SMTP_URL` las fija el compose de pruebas | Vitest `unit` + script |
| CA-PLAT-13 | `scripts/env-templates.test.ts` (PP-PLAT-20) | Vitest `unit` |
| CA-PLAT-14 | paso `config -q` de CI y revisión estática (PP-PLAT-21) | Script |
| CA-PLAT-15 | `packages/db/src/client.test.ts`, test de la versión mayor, y `grep` sobre `stack.md`, `data-model.md` y `design.md` (PP-PLAT-22) | Vitest `integration` + script |
| CA-PLAT-16 | revisión estática de la regla en `design.md` (PP-PLAT-23); en 0a-2, `test:backup` (PP-PLAT-07) | Script |

## Historial de cambios

- 2026-12-29 — PostgreSQL 18 y Garage 2.5.0; `pg_dump`/`pg_restore` 18 o superior; test de la versión mayor y migraciones en la 18 para 0a-2 (#4)
- 2026-12-28 — Revisión del arquitecto: `APP_URL` y `SMTP_URL` fijadas en el compose de pruebas, `docker compose` en el despliegue, condiciones para 0a-2 y requisitos previos completados (#4)
- 2026-12-28 — Decisión del responsable: BD y bucket del `.env` de cada entorno; desaparece la guarda de nombres; reglas para datos compartidos; la sonda exige el mismo usuario; producción en el environment `prod` (#4)
- 2026-12-28 — Revisión del arquitecto: Playwright en la raíz, SP-05 solo sobre la app, guarda con claves duplicadas, requisitos previos, riesgo de ejecuciones simultáneas, activación de la CI (#4)
- 2026-12-28 — Nuevo diseño de entorno: `.env` copiado desde `SOURCE_APP_PATH`, `.env.template` y `.env.example`, `shared-postgres`, `docker-compose.prod.yml`, CI entregado en `scripts/ci/`, sonda de aislamiento en Node, versiones de las acciones (#4)

- 2026-12-26 — Revisión del arquitecto en #4: proyectos Vitest `unit`/`integration`, `curl` dentro de `tests`, runner `ionos-l1-test`, acciones con versión exacta, alcance de CA-PLAT-02, `sp-04.sh` sin saltos

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Aislamiento de las pruebas frente a producción y criterios de entrada/salida de 0a (#2, revisión del arquitecto)
- 2026-12-26 — Sección «Esqueleto del monorepo (0a-1)»: estructura, scripts, `check-specs`, `check-versions`, `/api/health`, tokens, compose, CI y spike (#4)
- 2026-12-26 — Q9–Q17, Garage (S3), PostgreSQL/Garage fuera del compose en la red `gvinfra`, sesión con hospital activo, redacción de invariantes (#2)

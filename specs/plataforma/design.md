# Diseño técnico · Plataforma

Requisitos: [README](README.md) · [stack](stack.md) · [modelo de datos](data-model.md) · [líneas](lines.md)

## Arquitectura (D1–D3)

Monolito modular: **un proceso Node** (`apps/server`, Hono) que sirve `/api/*` y la SPA estática (`apps/web/dist`). **PostgreSQL y Garage (S3) son servicios del servidor Ubuntu, instalados en el sistema, fuera del `docker-compose` de este repo**; ambos están en la red Docker externa `gvinfra`, a la que también se unen los contenedores de este repo. Las reglas de dominio puras viven en `packages/shared` y las usan servidor y cliente.

```mermaid
flowchart LR
  B[Navegador SPA] -->|HTTPS cookie de sesión| P[nginx del host]
  subgraph gvinfra [red Docker externa gvinfra]
    P --> A[app: apps/server Hono]
    A --> D[(PostgreSQL del servidor)]
    A --> F[(Garage S3 del servidor)]
  end
  A -->|SMTP| M[Correo]
```

Capas en el servidor (`apps/server/src/<modulo>/`): `routes.ts` (entrada, Zod OpenAPI) → `service.ts` (reglas, transacciones) → repositorio en `packages/db/src/<modulo>.ts`. Cada ruta se define con `defineRoute` (`auth` + `x-audience`) y el middleware `authorize` (módulo [`rules-engine`](../rules-engine/design.md)) lo aplica antes del manejador; una ruta sin declarar hace fallar las pruebas. Contrato: OpenAPI en `/api/openapi.json` generado desde los esquemas; el cliente usa tipos inferidos de `packages/shared` (sin generación de código aparte).

Frontend: rutas con carga diferida por pantalla; TanStack Query con caché y actualización optimista solo en confirmar respuesta y marcas (reglas lo permiten: la primera confirmación es idempotente); PWA con caché del shell (no se cachean respuestas de la API privada).

## Despliegue (RF-PLAT-03)

Servidor único Linux/Ubuntu en la UE. **Decisión del responsable (#2, 2026-12-26)**: PostgreSQL y Garage están instalados en el sistema y **no forman parte del `docker-compose` de este repo** (ni en producción ni en pruebas). Los dos viven en la red Docker `gvinfra` (externa); el repo solo declara sus propios contenedores y los une a esa red (`networks: { gvinfra: { external: true } }`). El compose del repo **no define** servicios `postgres`, `garage` ni `minio`.

| Servicio | Dónde | Memoria objetivo |
| --- | --- | --- |
| `app` | contenedor de este repo (Node 22 slim, `CMD ["node","apps/server/dist/index.js"]`), red `gvinfra` | ≤ 150 MB RSS (criterio de SP-05) |
| nginx | instalado en el host, fuera de este repo; TLS y HSTS (`X-Robots-Tag` la pone la app); proxy a `127.0.0.1:<HOST_PORT>` | informativo |
| PostgreSQL 18 | `shared-postgres`, instancia compartida del servidor, accesible en `gvinfra`; este repo no la configura | informativo (sin objetivo; se anota en SP-05) |
| Garage | servicio del servidor, accesible en `gvinfra`; nodo único, replicación 1 | ligero |
| copias | `cron` del host (03:00 Europe/Madrid) | puntual |

Nombres de host en `gvinfra`: PostgreSQL es `shared-postgres` (decisión del responsable en #4) y Garage es `garage`. El código no los asume: van **solo** en variables de entorno (`DATABASE_URL`, `S3_ENDPOINT`).

- **Versiones de los servicios** (RF-PLAT-21, #4): PostgreSQL **18** como versión mayor en todos los entornos, incluido producción (probada la 18.7); Garage probado, 2.5.0. No se exige la versión menor ni se cambia la configuración de `shared-postgres`. Las claves `uuid` v7 se siguen generando en la aplicación; no se usa `uuidv7()` de PostgreSQL.
- **Herramientas de copia** (RF-PLAT-22, #4): `pg_dump` y `pg_restore` de la versión **18 o superior** (`pg_dump` 17 no vuelca un servidor 18). El script de copia y el de restauración comprueban `pg_dump --version` / `pg_restore --version` y salen ≠ 0 si la versión mayor es menor que 18; no basta la que traiga la distribución.
- **Copias** (Q6): volcado diario `pg_dump -Fc` y copia del bucket con `rclone` (Garage habla S3; no se copia el directorio de datos con el servicio activo), cifrados con `age`, **fuera del servidor principal** en la UE; retención 30 días. Detalle en §Copias y restauración (#32).
- **Observabilidad mínima**: `GET /api/health` (BD y almacén S3), logs JSON `pino` a stdout (nunca correo, alias, cuerpos ni tokens), contador de 5xx, alerta externa sobre `/api/health`.
- **Secretos**: variables de entorno en un fichero `.env` no versionado (§Configuración de entorno); las plantillas `.env.example` y `.env.template` solo llevan valores ficticios; claves: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PLATFORM_BOOTSTRAP_EMAIL` (un solo uso, ver §Arranque de plataforma). `PLATFORM_ADMIN_EMAILS`, `SEED_ADMIN_EMAILS` y `FILES_DIR` desaparecen.
- **Arranque de plataforma (Q10)**: `npm run db:seed` (seed de producción, §Seed de producción) crea la primera cuenta con rol `platform_admin` desde `PLATFORM_BOOTSTRAP_EMAIL`, **solo si no existe ninguna `platform_role_assignment`**; si ya existe, la variable se ignora. Después las altas y bajas de roles de plataforma se hacen en la aplicación (`hospitals`). Nunca se puede quitar el último `platform_admin`.

## Autenticación y sesiones (RF-PLAT-05)

1. `POST /api/auth/magic-link {email}` responde siempre 202 (no revela si está invitado). Si el correo tiene una `invitation` activa (ni retirada ni usada) en algún hospital, una `membership` `active`, o una `platform_role_assignment`, se crea `magic_link` (token 32 bytes aleatorios, SHA-256, TTL 15 min, un uso) y se envía el enlace.
2. El enlace abre una pantalla con el botón «Entrar» (el token va en el fragmento de la URL); `POST /api/auth/redeem` canjea, crea la `account` si no existe, marca el correo verificado y crea `session` (cookie `aeris_session`, `HttpOnly; SameSite=Lax` y `Secure` si `APP_URL` es `https`, 12 h con renovación deslizante, máximo 30 días). **No crea membresías**: se crean, ya activas, al aceptar la invitación (ver [`courses`](../courses/design.md), #13).
3. **Hospital activo (Q9)**: si la cuenta tiene **una** membresía activa, la sesión nace con ese hospital; si tiene **varias**, nace sin hospital y la interfaz muestra el selector (no se recuerda el último usado; propuesta por defecto); si solo tiene rol de plataforma, no necesita hospital, y puede elegir cualquiera activo para consultarlo (#27). `POST /api/session/switch {hospitalId}` valida la membresía activa (o el rol de plataforma) y **emite una sesión nueva** (cookie nueva, la anterior se invalida): ninguna consulta usa un `hospital_id` enviado por el cliente. Sin hospital activo, los endpoints de negocio responden 409 `NoActiveHospital`.
4. Límite de 5 solicitudes/hora por correo y 20/hora por IP (tabla en BD; sin dependencia extra).
5. **Baja completa** = `membership.status='suspended'` + `invitation.revoked_at` de ese hospital + borrar las sesiones activas en ese hospital.
6. **SSO** (decisión del 2026-12-30, #18): acceso con Google y LinkedIn, ampliable a más proveedores, además del enlace, con la misma regla de acceso y la misma sesión. Su diseño pertenece a [`auth`](../auth/design.md) (#19).

## Permisos (M20, ver `rules-engine`)

Matriz `can(actor, action, resource)` con el `Actor` definido en [`rules-engine`](../rules-engine/design.md) (`accountId`, `platformRoles`, `membership`, `needsHospitalChoice`). Los permisos son constantes del código (RBAC, ver `data-model.md`). Reglas comunes: (1) sin sesión → 401; (2) membresía no `active` → 403 salvo `GET /api/me` y alta de membresía; (3) recurso de otro hospital → 404 (no revela existencia); (4) propiedad para datos privados; (5) `admin` solo dentro de su hospital y sin poder asignar roles de plataforma; `platform_admin` gestiona hospitales y asignaciones de plataforma, **consulta en solo lectura** el hospital elegido ([`rules-engine`](../rules-engine/design.md), #27) y **no accede a datos privados** ni escribe datos de negocio por su rol; (6) ninguna operación deja un hospital sin administrador activo (`assertNotLastAdmin`).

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

`studyPoints = studyWeight × Σ done_in_year / Σ total` sobre los módulos **obligatorios** activos del itinerario (#13) cuyo plazo toque el año (o sin plazo y publicados); `done_in_year` = confirmaciones con `confirmed_year = año` de preguntas **no retiradas**. Total = Σ preguntas vigentes (no retiradas) de esos módulos. Puntos = `studyPoints + Σ validados del año × peso`. **Sin redondeo al calcular** (`numeric`); solo al mostrar, a 2 decimales con `formatPoints` (Q13, decidido). Ranking por itinerario, con todos sus cursos; solo residentes inscritos con membresía activa (#13). Ejemplo: 225/300 → 15; +6 +5 +8 = 34.

## Ficheros (D8, ver `files`)

Almacenamiento S3 propio con **Garage** (servicio del servidor, red `gvinfra`), un bucket por entorno y claves `<hospital_id>/<file_id>`. Acceso por **proxy autenticado** de la API (`GET /api/files/:id`) con comprobación de rol/hospital/propiedad; **no hay URLs firmadas** al navegador y Garage no se expone. Justificantes cifrados en la aplicación (AES-256-GCM, `FILE_ENC_KEY`) antes de subir, porque Garage no cifra en servidor. Procesado (redimensionado, metadatos, DICOM) en la API antes de subir. La interfaz `FileStorage` de `files` tiene la implementación S3 y un doble en memoria para tests unitarios. Cliente: SDK de AWS v3 (`@aws-sdk/client-s3`), ligero alternativo a decidir en SP-06.

## Versionado (D9)

Preguntas y casos: `*_version` inmutables; confirmaciones, intentos y decisiones apuntan a `version_id`. Editar = insertar versión nueva y actualizar `current_version_id`; las confirmaciones previas siguen contando (Q5). Retirar una pregunta (Q14) la saca de numerador y denominador, conserva sus confirmaciones, y **un simulacro ya realizado conserva su nota** (congelada con las versiones de `attempt_item.version_id`).

## RGPD (RF-PLAT-09, hipótesis marcadas)

| Aspecto | Propuesta | Estado |
| --- | --- | --- |
| Base legal | Misión de interés público / relación formativa del Servicio; datos mínimos (correo, nombre y apellidos, alias, curso) | Hipótesis, validar con el DPD |
| Datos tratados | Cuenta (nombre y apellidos desde #20), perfil, actividad de estudio, logros y justificantes | Cerrado |
| Terceros de acceso: Google | Proveedor de SSO: recibe la petición de acceso de quien elige esa opción (cuenta, IP, navegador); AERIS solo usa el correo verificado que devuelve (#19) | **Validación del DPD pendiente** |
| Terceros de acceso: LinkedIn | Igual que Google (#19) | **Validación del DPD pendiente** |
| Conservación | Activo: mientras dure la residencia. Tras la baja: 12 meses; luego **anonimización** (alias → `Residente anónimo`, correo → hash, se borran respuestas privadas y justificantes) | Hipótesis (Q6) |
| Supresión | Borrar perfil = borrar justificantes y datos privados inmediatamente; confirmaciones agregadas se anonimizan | Hipótesis |
| Copias | Diaria de BD y bucket (`rclone`), 30 días, cifrada, en la UE; una supresión llega a las copias en ≤ 30 días | Hipótesis; diseñada (#32), **sin activar** (§Producción) |
| Derechos | Exportación de los datos propios (`GET /api/me/export`) y supresión a petición del administrador del hospital | Pendiente sin priorizar |
| Consulta entre hospitales | El administrador de plataforma ve en solo lectura los datos personales de cualquier hospital (decisión de #25; #27). Sin registro de las consultas | **Validación del DPD pendiente** |
| Sin datos de pacientes | Avisos en subida; seeds y pruebas solo ficticios | Cerrado |
| Encargado de tratamiento | Proveedor del servidor y del correo en la UE; contrato de encargo | Validar |

## Pruebas en contenedores

El pipeline levanta el entorno con `npm run test:stack:up` (`docker-compose.test.yml`) y ejecuta comandos con `npm run test:stack:run -- <cmd>`. **Decisión del responsable**: PostgreSQL y Garage de pruebas están instalados en el sistema (red `gvinfra`) y **no van en el compose del repo**; el compose de pruebas define `web` (en `aeris-web:3000`), `mailpit`, `tests` y, desde #32, `backup` (§Imagen y despliegue) (redes y alias en §Aislamiento entre ejecuciones, #6). Se retiran `postgres` y `minio` del compose de pruebas actual (que los traía). **Decisión del responsable (#4)**: cada entorno tiene su base de datos y su bucket, y desarrollo y pruebas usan **siempre los configurados en `.env`**, sin nombres fijos. Variables (en el `.env` de la raíz, §Configuración de entorno; nombres de host en `gvinfra`, nunca `localhost`): `DATABASE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<bd del entorno>`, `S3_ENDPOINT=http://garage:3900`, `S3_BUCKET=<bucket del entorno>`, `SMTP_URL=smtp://aeris-mailpit:1025`, `APP_URL=http://aeris-web:3000`.

**`APP_URL` y `SMTP_URL` son propias del stack de pruebas** y no dependen del `.env`: `docker-compose.test.yml` las fija en el bloque `environment` de `web` y `tests` (`APP_URL: http://aeris-web:3000`, `SMTP_URL: smtp://aeris-mailpit:1025`), que prevalece sobre `env_file`. Así el e2e prueba la rama (y no una aplicación ya desplegada en la URL del `.env`) y ninguna prueba envía correo real. La BD y el bucket siguen saliendo del `.env`.

El test de integración usa PostgreSQL real, en el esquema de la ejecución que migra la aplicación al arrancar, y carga el seed de prueba (`npm run db:seed:test`, §Seed de pruebas): hospital Valme con dos administradores ficticios (`admin1@valme.example`, `admin2@valme.example`), un tutor, residentes R1–R5 ficticios, módulo Urgencias básico con 12 preguntas y 2 casos; un **segundo hospital `prueba`** con un administrador ficticio; la cuenta de plataforma `plataforma@aeris.example` (rol `platform_admin`, **sin membresía**); y `multi@aeris.example`, residente en ambos hospitales (alias distintos).

### Datos del entorno compartidos entre desarrollo y pruebas (RF-PLAT-20, RNF-PLAT-05, #4)

La BD y el bucket configurados contienen datos de desarrollo que las pruebas no deben destruir. Reglas para todo test, script y seed (esta pieza y las siguientes):

- Se puede migrar el esquema hacia delante e insertar datos ficticios.
- **Prohibido** `DROP DATABASE`, `DROP SCHEMA`, `TRUNCATE`, los `DELETE` sin filtrar por datos propios y vaciar el bucket.
- Cada test crea sus datos con identificadores únicos y borra solo lo que ha creado. Ningún test da por hecho que la BD o el bucket están vacíos ni cuenta filas globales.
- `db:seed` y `db:seed:test` son idempotentes: ejecutarlos dos veces no duplica ni sobrescribe.
- Única excepción (#6): borrar un esquema `t_…` que la propia ejecución ha creado (§Aislamiento entre ejecuciones).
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

- **Entrada**: el runner de CI tiene acceso a la red `gvinfra` (y, por tanto, a PostgreSQL y Garage). Si no lo tiene, 0a se **bloquea** y se pregunta al responsable; no se vuelve a añadir `postgres` ni `minio` al compose para esquivarlo. Quedan además confirmados Q-E (nombres de host) y Q-F (proxy: nginx del host, 2026-12-29).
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
docker-compose.yml        servicio app; red gvinfra externa
docker-compose.prod.yml   override de producción que usa deploy.yml
docker-compose.test.yml   servicios web, mailpit, tests (y backup, #32); red gvinfra externa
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
export function loadConfig(env: NodeJS.ProcessEnv): Config; // valida con Zod; lanza si falta DATABASE_URL o variables S3_* (y, desde #11, APP_URL, SMTP_URL y MAIL_FROM: ver auth/design §Configuración)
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
- `src/routes/`: ruta raíz `/` con una página mínima («AERIS», texto provisional sin datos reales) y `src/components/ui/` con `button.tsx`. TanStack Router con carpeta de rutas por módulo (`routes/<modulo>/`) aún vacía. Sin PWA (pendiente sin priorizar).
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

Dentro de `tests`, `APP_URL=http://aeris-web:3000` (#6) la fija `docker-compose.test.yml` (`environment`), sea cual sea el valor del `.env`. `e2e/smoke.spec.ts`: `page.goto("/")` y ve el logo (imagen «AERIS», [landing](../landing/design.md), #26); `request.get("/api/health")` devuelve 200 y `status: "ok"`. Solo URL relativas.

**Vitest no recoge los `*.spec.ts`**: su patrón por defecto los incluiría, así que `vitest.config.ts` fija `include` explícito. Proyecto `unit`: `include: ["{apps,packages,scripts}/**/*.test.ts"]`, con `exclude` de `**/node_modules/**`, `**/dist/**` y `packages/db/src/client.test.ts`. Proyecto `integration`: `include: ["packages/db/src/client.test.ts"]`.

### `packages/shared` y `packages/db`

- `@aeris/shared` exporta `export const APP_NAME = "AERIS" as const;` y el esquema `healthResponseSchema` (Zod): `z.object({ status: z.enum(["ok","degraded"]), db: z.enum(["up","down"]), storage: z.enum(["up","down"]) })` con su tipo `HealthResponse`; lo usan servidor y test. Sin `dates.ts`, `pace.ts` ni `permissions.ts` (0b).
- `@aeris/db` exporta `createPool(databaseUrl: string): pg.Pool` y `createDb(pool): NodePgDatabase` (Drizzle); sin esquema. `drizzle.config.ts` se crea en 0a-2.

### Prueba de BD (SP-03)

Vitest con dos proyectos en la config raíz (patrones en §Playwright): `unit` (todos los `*.test.ts` salvo el de BD; sin BD) e `integration` (solo `packages/db/src/client.test.ts`). `npm test` ejecuta `unit`; `npm run test:integration` ejecuta `integration` y solo se lanza dentro de `tests` (`npm run test:stack:run -- npm run test:integration`).

`client.test.ts`: con `DATABASE_URL`, `createPool` y `select 1 as ok` devuelve `ok = 1`. Un segundo test (CA-PLAT-15) ejecuta `select current_setting('server_version_num')::int as num` y exige `Math.floor(num / 10000) === 18`. **No usa `skipIf` ni depende de `CI`**: si falta `DATABASE_URL`, el test falla (`expect(process.env.DATABASE_URL).toBeDefined()`).

### Compose

- `docker-compose.yml`: `app` (build del `Dockerfile`, target `runtime`, `env_file: .env`, `networks: [gvinfra]`, `healthcheck` con `GET /api/health` usando `node -e` con `fetch`); `networks: { gvinfra: { external: true } }`. **Sin** `postgres`, `garage` ni `minio`.
- `docker-compose.prod.yml`: servicio `app` con `restart: unless-stopped` y `ports: ["127.0.0.1:${HOST_PORT:-3000}:3000"]`: solo loopback, para el nginx del host (Q-F). `HOST_PORT` (opcional) sale del `.env`; no se usa `PORT`, que cambiaría el puerto dentro del contenedor y rompería el mapeo y el `healthcheck`. `deploy.yml` ejecuta `docker compose` con `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml`; sin este fichero el despliegue falla al fusionar en `main`. No usar `name:` ni `!reset` (el nombre del proyecto lo fija `deploy.yml`). Desde #32 define además `backup` (§Imagen y despliegue).
- `docker-compose.test.yml`: `web` (target `runtime`, puerto 3000 solo en la red, `env_file: .env`), `mailpit` (imagen oficial con versión exacta, 1025/8025) y `tests` (target `test`, `command: sleep infinity`, `env_file: .env`); `web` y `tests` llevan además `environment: { APP_URL: "http://aeris-web:3000", SMTP_URL: "smtp://aeris-mailpit:1025" }`, que prevalece sobre `env_file`; redes y alias según §Aislamiento entre ejecuciones (#6). **Sin** `postgres` ni `minio`.
- `Dockerfile`, etapa `test`: parte de la etapa de build, con todo el árbol (incluidos `specs/`, `scripts/` y los compose), `curl` y `npx playwright install --with-deps chromium`. `.dockerignore` excluye `node_modules`, `.git`, `.env` y `.env.*` salvo las dos plantillas: **ningún `.env` real entra en una imagen**.
- `scripts/test-stack.sh up`: (1) hace `cd` a la raíz (`dirname "$0"/..`); si falta `.env`, sale 1 con `Falta .env (plantilla .env.template)`; (2) **antes de llamar a Docker**, lee `DATABASE_URL` y `S3_BUCKET` **del fichero `.env`** (no usa `source`): de la **última** línea que casa con `^[[:space:]]*(export[[:space:]]+)?<CLAVE>[[:space:]]*=` toma el texto tras `=`, sin `\r`, espacios en los extremos ni comillas; si no hay línea o el valor queda vacío, sale 1 con `Falta <CLAVE> en .env`. **No comprueba el valor** (ni nombre de BD ni de bucket) **ni las claves duplicadas** (la guarda de nombres desaparece en #4). Las variables del shell no cuentan: los contenedores reciben las del fichero (`env_file`); (3) `docker compose -f docker-compose.test.yml up -d --build`; (4) espera hasta 60 s a que `docker compose -f docker-compose.test.yml exec -T tests curl -fsS http://aeris-web:3000/api/health` devuelva `"status":"ok"`; si no, sale 1 con los logs de `web`. El alias `aeris-web` solo se resuelve dentro de la red privada del stack, así que **todo `curl` a `http://aeris-web:3000` se ejecuta dentro de `tests`**, nunca desde el host (también en PP-PLAT-17).
- **Pipeline** (fuera de `specs/` y de la PR del desarrollador; lo aplica el responsable): tres prompts de `issue-pipeline.yml` mencionan `postgres` y `minio`: `develop` (≈ líneas 607-612), `testPR` (≈ 821-823) y `module-test` (≈ 1323). Texto correcto: los servicios del compose de pruebas son `web`, `mailpit`, `tests` y `backup` (#32); `shared-postgres` y `garage` viven en `gvinfra`, fuera del compose.

### Requisitos previos del responsable

1. Un `.env` en el `SOURCE_APP_PATH` de `ionosL1` y de `ionosS1`, según `.env.template`, con la BD y el bucket de ese entorno (nunca los de producción). `DATABASE_URL` empieza por un único `postgres://`. Los dos `.env` incluyen también `PROD_DB_PROBE_URL` y `PROD_S3_BUCKET`.
2. Esa BD, su usuario, el bucket y sus claves existen. El usuario de BD de desarrollo y pruebas **no puede ser el rol de la aplicación en producción** (si hoy `DATABASE_URL` usa ese rol, hay que crear otro usuario o CA-PLAT-10 no se cumple). La BD de desarrollo solo contiene datos ficticios, nunca una copia de producción.
3. BD y bucket de producción creados (pueden estar vacíos).
4. PostgreSQL concede `CONNECT` a `PUBLIC` por defecto: ejecutar `REVOKE CONNECT ON DATABASE <producción> FROM PUBLIC;` y `GRANT CONNECT ON DATABASE <producción> TO <rol de la aplicación>;` (y a los roles que lo necesiten, nunca al usuario de desarrollo o pruebas). Sin esto la sonda de aislamiento falla.
5. Docker, compose, red `gvinfra`, `shared-postgres` (PostgreSQL 18) y `garage` en `ionos-l1-claude`, `ionos-l1-test` e `ionos-s1-test`. Producción usa también PostgreSQL 18, y el host que hace las copias tiene `pg_dump` y `pg_restore` 18 o superior.
6. **Antes de fusionar** (`deploy.yml` se ejecuta al fusionar en `main`): en el environment `prod`, `SOURCE_APP_PATH` con el `.env` de **producción** (claves de `.env.example`); y red `gvinfra` en el runner `ionos-l1-docker`. Si faltan, el despliegue falla.

### Riesgo: ejecuciones simultáneas

**Resuelto en 0a-2** (§Aislamiento entre ejecuciones, #6). Situación que dejó 0a-1:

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

- Claves de `.env.example`: `DATABASE_URL`, `SESSION_SECRET`, `FILE_ENC_KEY`, `SMTP_URL`, `APP_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PLATFORM_BOOTSTRAP_EMAIL` y, opcional, `HOST_PORT` (3000 por defecto).
- `.env.template`: las mismas, con `DATABASE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<base de datos del entorno>`, `S3_ENDPOINT=http://garage:3900`, `S3_BUCKET=<bucket del entorno>`, `SMTP_URL=smtp://aeris-mailpit:1025`, `APP_URL=http://aeris-web:3000`, `SEED_HOSPITAL_ADMINS` (#6), y además `PROD_DB_PROBE_URL=postgres://<usuario>:<contraseña>@shared-postgres:5432/<bd de producción>` (mismo usuario que `DATABASE_URL`) y `PROD_S3_BUCKET` (solo SP-04).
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

## Base de datos, aislamiento y seed (0a-2, issue #6)

Modelo: [`data-model.md`](data-model.md). Sin dependencias npm nuevas. **Fuera**: APIs, pantallas, reglas de dominio, repositorios privados, copias de seguridad.

### Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/db/src/schema/{core,content,practice,achievements,private}.ts`, `schema/index.ts` | tablas Drizzle. `core`: hospital, cuenta, roles, membresía, invitación, enlace, sesión, límite, auditoría, `file`; `content`: módulos, preguntas, casos; `practice`: `question_confirmation`, `module_completion`; `achievements`: `achievement`, `rubric`; `private`: las seis privadas. `index.ts` reexporta todo **salvo `private.ts`** |
| `packages/db/drizzle.config.ts` | `dialect: "postgresql"`, `schema: "./src/schema/*.ts"` (excluido `index.ts` con `["./src/schema/core.ts", …]` explícitos), `out: process.env.DRIZZLE_OUT ?? "./migrations"`, sin credenciales |
| `packages/db/migrations/0000_init.sql` | generada |
| `packages/db/migrations/0001_min_admin.sql` | `drizzle-kit generate --custom`; disparadores (abajo). `0000` y `0001` forman la migración inicial |
| `packages/db/src/schema-name.ts`, `client.ts`, `migrate.ts`, `id.ts`, `alias.ts`, `hospitals.ts`, `index.ts` | contratos (abajo) |
| `packages/db/src/cli/migrate.ts`, `cli/seed.ts`, `seed/production.ts` | se compilan a `dist/` y van en la imagen `runtime` |
| `packages/db/src/testing/{seed-test,fixtures,temp-schema,drop-schema}.ts` | solo pruebas y desarrollo: **excluidos del build** (`tsconfig.build.json`), se ejecutan con `tsx` |
| `scripts/db-generate.ts` | genera y comprueba migraciones |

### Contratos (`packages/db`)

```ts
// schema-name.ts
export const DEFAULT_SCHEMA = "public";
export function assertSchemaName(name: string): string;   // /^[a-z_][a-z0-9_]{0,62}$/; si no, lanza
export const TEST_SCHEMA = /^t_[0-9]{14}_[0-9a-f]{6}$/;
// client.ts
export function createPool(databaseUrl: string, schema?: string): pg.Pool; // options: `-c search_path=<schema>`
export function createDb(pool: pg.Pool): NodePgDatabase;
// migrate.ts
export function runMigrations(databaseUrl: string, schema?: string, folder?: string): Promise<void>;
// id.ts
export function uuidv7(now?: number): string;             // RFC 9562, con globalThis.crypto
// alias.ts
export function defaultAlias(email: string, taken: ReadonlySet<string> /* en minúsculas */): string;
// hospitals.ts
export function insertHospitalWithAdmins(tx: Tx, input: { name: string; slug: string; adminEmails: string[] }):
  Promise<{ hospitalId: string; membershipIds: string[] }>;
export function ensureAccount(tx: Tx, email: string): Promise<string>; // busca por lower(email) o crea sin verificar
export type Tx = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];
```

- `defaultAlias`: parte local del correo recortada a 30; si mide menos de 2, `admin-<parte>`; si está en `taken`, sufijo `-2`, `-3`… (recortando la base para no pasar de 30).
- `insertHospitalWithAdmins`: correos en minúsculas y sin duplicados (mínimo 1; si no, lanza `AdminsRequired`); inserta `hospital` (`active`) y, por correo, `ensureAccount` + `membership` `admin`/`active` con `defaultAlias`, **en la transacción recibida**. No crea `invitation`. La reutiliza `hospitals` (0d).

### Migraciones

- `runMigrations`: abre un `pg.Client` propio (`search_path` = esquema, `connectionTimeoutMillis: 10000`), toma `pg_advisory_lock(hashtextextended('aeris:migrate:<esquema>', 0))`, llama a `migrate` de `drizzle-orm/node-postgres/migrator` con `{ migrationsFolder, migrationsSchema: <esquema>, migrationsTable: "__drizzle_migrations" }` y cierra la conexión (libera el bloqueo). `folder` por defecto: `new URL("../migrations", import.meta.url)`.
- Después comprueba que **cada `when` de `meta/_journal.json` está en `__drizzle_migrations.created_at`**; si falta alguno lanza `MigrationSkipped` (Drizzle omite en silencio una migración más antigua que la última aplicada). Filas de más (versión anterior de la app sobre una BD más nueva) solo se avisan.
- El migrador ejecuta `CREATE SCHEMA IF NOT EXISTS`, que exige `CREATE` sobre la base de datos aunque el esquema exista.
- `drizzle-kit` solo **genera**; no se usa `drizzle-kit migrate` (no está en la imagen `runtime` y la aplicación y las pruebas deben migrar con el mismo código). La condición de [§Condiciones para 0a-2](#condiciones-para-0a-2-no-cambian-el-código-de-0a-1) sobre `migrate` en la 18 se cumple con `runMigrations`.
- `drizzle-kit` 0.31 escribe `"public".` en claves foráneas. `scripts/db-generate.ts` lo ejecuta con `node --import tsx <bin de drizzle-kit> generate` (desde `packages/db`, para que resuelva los imports `.js`) y **elimina `"public".` de los `.sql` nuevos**. Con `--check` genera sobre una copia temporal de `migrations/` dentro de `packages/db` y sale 1 (`Hay cambios de esquema sin migración`) si aparece algún `.sql`, 0 (`Sin cambios`) si no; borra la copia.

### Disparador (`0001_min_admin.sql`)

```sql
CREATE FUNCTION assert_hospital_has_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE h uuid;
BEGIN
  IF TG_TABLE_NAME = 'hospital' THEN h := NEW.id; ELSE h := OLD.hospital_id; END IF;
  PERFORM 1 FROM hospital WHERE id = h AND status = 'active' FOR NO KEY UPDATE;
  IF FOUND AND NOT EXISTS (SELECT 1 FROM membership
       WHERE hospital_id = h AND role = 'admin' AND status = 'active') THEN
    RAISE EXCEPTION 'hospital_without_admin' USING ERRCODE = '23514', CONSTRAINT = 'hospital_min_admin';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_min_admin AFTER UPDATE OR DELETE ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (OLD.role = 'admin' AND OLD.status = 'active')
  EXECUTE FUNCTION assert_hospital_has_admin();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER hospital_min_admin AFTER INSERT OR UPDATE OF status ON hospital
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_hospital_has_admin();
```

- `SET search_path FROM CURRENT` ata la función al esquema en que se crea.
- El bloqueo de la fila del hospital evita que dos transacciones concurrentes suspendan cada una a un administrador distinto y ambas confirmen (cada una vería al otro todavía activo).
- Esa garantía **solo vale en `READ COMMITTED`** (el nivel por defecto): en `REPEATABLE READ`, la segunda transacción miraría una instantánea antigua y ambas podrían confirmar, dejando cero administradores. **Las transacciones que escriben en `membership` usan el nivel por defecto**; no se les pasa `isolationLevel`.
- El disparador sobre `hospital` impide crear o reactivar un hospital sin administrador. Borrar un hospital con sus membresías en la misma transacción está permitido (lo usan las pruebas para limpiar lo suyo).

> #13 añade las migraciones `0002`–`0004`, sustituye `role = 'admin'` por `is_admin` en los disparadores, da itinerario R1–R5 a cada alta de hospital y adapta el seed de pruebas: ver [courses/design](../courses/design.md).

### Aislamiento entre ejecuciones

- **Esquema**: `DB_SCHEMA` (opcional; por defecto `public`; vacío o no válido → la configuración falla). `Config` añade `dbSchema`. La usan la aplicación, los CLI, los seeds y las pruebas. Producción y desarrollo normal no la definen. No se añade a las plantillas como clave.
- **Stack de pruebas** (`scripts/test-stack.sh`): el fichero `.test-stack.env` (en `.gitignore` y `.dockerignore`) guarda `AERIS_TEST_SCHEMA=t_<AAAAMMDDhhmmss UTC>_<6 hex aleatorios>`.
  - `up`: tras la guarda, si el fichero existe borra ese esquema (es de este checkout) y después genera un nombre nuevo, lo **escribe antes de arrancar** y sigue como hasta ahora. Cada `up` parte de un esquema vacío.
  - `run`: sin fichero sale 1 con `Ejecuta antes npm run test:stack:up`.
  - `down`: para `web`, borra el esquema, ejecuta `compose down` y elimina el fichero. Si el borrado falla, hace `compose down`, conserva el fichero y sale 1. Sin fichero, solo `compose down`.
  - `logs`, `down` sin fichero: exportan `AERIS_TEST_SCHEMA=t_00000000000000_000000` solo para que Compose pueda leer el fichero.
  - Borrado: `compose run --rm --no-deps -T tests npx tsx packages/db/src/testing/drop-schema.ts`, que hace `DROP SCHEMA IF EXISTS "<DB_SCHEMA>" CASCADE` **solo si casa con `TEST_SCHEMA`**; si no, sale 1.
  - `docker-compose.test.yml`: `web` y `tests` añaden `DB_SCHEMA: ${AERIS_TEST_SCHEMA:?falta AERIS_TEST_SCHEMA}` en `environment`.
- **Excepción a RF-PLAT-20**: una ejecución (o un test) borra **solo esquemas que ella ha creado**. Sigue prohibido `DROP DATABASE`, `TRUNCATE`, borrar `public` u otro esquema y vaciar el bucket. Un job cancelado sin `down` deja un esquema `t_…` huérfano; no se limpia automáticamente.
- **Tests que necesitan una BD vacía**: `withTempSchema(fn: (schema: string) => Promise<T>): Promise<T>` (`testing/temp-schema.ts`) genera un nombre `t_…`, ejecuta y borra en `finally`.
- **Alias de red**: el nombre del servicio se registra en todas sus redes y no se puede quitar, así que las URL usan **alias propios de la red privada del proyecto Compose** (`default`), que ningún otro stack ni proyecto publica en `gvinfra`:

| Servicio | Redes | Alias en `default` | URL |
| --- | --- | --- | --- |
| `web` | `default`, `gvinfra` | `aeris-web` | `APP_URL=http://aeris-web:3000` |
| `mailpit` | solo `default` (sale de `gvinfra`) | `aeris-mailpit` | `SMTP_URL=smtp://aeris-mailpit:1025`; API en `http://aeris-mailpit:8025` |
| `tests` | `default`, `gvinfra` | — | — |

  Cambian `test-stack.sh` (espera de salud), `.env.template`, `scripts/spike/sp-04.sh` (URL `aeris-web`), `scripts/spike/sp-05.sh` (usa `docker compose` en el host: antes carga `.test-stack.env` con `. ./.test-stack.env` y exporta `AERIS_TEST_SCHEMA`; sin fichero sale 1) y los planes de prueba. `sp-06.ts` lee `SMTP_URL` del entorno y no cambia. Alternativa descartada: conservar `web` en la red privada (cualquier `web` de otro proyecto en `gvinfra` se mezclaría). Los prompts del pipeline y la skill `test-plan` (fuera de `specs/`) aún citan `web:3000` y `mailpit:8025`: los actualiza el responsable.

### Migración al arrancar (producción)

`apps/server/src/index.ts`: `loadConfig` → `await runMigrations(databaseUrl, dbSchema)` → `createPool(databaseUrl, dbSchema)` → `serve`. Si falla: log `{ code, error: message }` (nunca `detail`, URL ni credenciales) con «no se han podido aplicar las migraciones» y `process.exit(1)`; el puerto no llega a abrirse, `compose up --wait` falla y el despliegue falla. El contenedor anterior ya se ha sustituido: la recuperación es desplegar el commit anterior. Las migraciones pendientes van en una transacción que se revierte entera; el esquema y la tabla `__drizzle_migrations` los crea el migrador **antes** de abrirla, así que pueden quedar (la tabla, sin filas de la ejecución fallida). El `Dockerfile` copia `packages/db/migrations` a `runtime`. Alternativa descartada: paso en `deploy.yml` (lo tendría que aplicar el responsable).

### Scripts de la raíz (añadidos)

| Script | Comando |
| --- | --- |
| `db:generate` / `db:check` | `tsx scripts/db-generate.ts` / `… --check` |
| `db:migrate` | `node packages/db/dist/cli/migrate.js` |
| `db:seed` (**producción**) | `node packages/db/dist/cli/seed.js` |
| `db:seed:test` (**ficticio**) | `tsx packages/db/src/testing/seed-test.ts` |

`migrate` y `seed` leen `DATABASE_URL` y `DB_SCHEMA`, imprimen `OK: …` y salen 0; ante un error salen 1 sin imprimir URL ni credenciales. En local requieren `npm run build`.

### Seed de producción

`seedProduction(db, env: { SEED_HOSPITAL_ADMINS?: string; PLATFORM_BOOTSTRAP_EMAIL?: string }): Promise<{ hospital: "created"|"exists"; platformAdmin: "created"|"exists" }>`; una transacción con `pg_advisory_xact_lock(hashtextextended('aeris:seed', 0))`. Requiere el esquema migrado.

1. Si no existe el hospital `valme`: exige `SEED_HOSPITAL_ADMINS` (correos separados por comas; cada uno válido) y llama a `insertHospitalWithAdmins` con `name: "Hospital Universitario de Valme"`. Si existe, **no toca nada de él** y no lee la variable.
2. Si no hay ninguna `platform_role_assignment`: exige `PLATFORM_BOOTSTRAP_EMAIL`, `ensureAccount` y asigna `platform_admin`. Si hay alguna, no lee la variable.
3. Si falta una variable que se necesita, sale 1 con `Falta <CLAVE>` (o `Correo no válido en <CLAVE>`, sin imprimir el valor) y no queda nada escrito.

No crea módulos, preguntas ni ningún dato ficticio. Salida: `OK: hospital <created|exists>, plataforma <created|exists>` (sin correos). Ejecución única en producción, en el servidor: `docker exec -e SEED_HOSPITAL_ADMINS=<correos> aeris-prod-app-1 npm run db:seed` (no `docker compose exec`: `deploy.yml` borra el `.env` al terminar y Compose lo exige por `env_file`). El contenedor ya tiene `DATABASE_URL` y `PLATFORM_BOOTSTRAP_EMAIL` del despliegue. `SEED_HOSPITAL_ADMINS` se añade a `.env.template` (`admin1@valme.example,admin2@valme.example`) y `.env.example` (`<correo1>,<correo2>`); no es obligatoria para arrancar.

### Seed de pruebas

`seedTest(db): Promise<void>` (`testing/seed-test.ts`). Se niega si `NODE_ENV=production` (sale 1); además no está en la imagen `runtime`. Una transacción con el mismo bloqueo. **Idempotente sin sobrescribir**: hospitales, cuentas y membresías se buscan por clave natural y solo se insertan si faltan; módulos, enlaces, preguntas, casos y versiones usan `uuid` fijos (constantes de `fixtures.ts`) con `ON CONFLICT DO NOTHING`. `current_version_id` de preguntas y casos se fija con `UPDATE … WHERE id = <uuid fijo> AND current_version_id IS NULL`: una segunda ejecución no devuelve a la versión 1 una pregunta o un caso editados.

- Hospitales: `valme` y `prueba` («Hospital de Prueba»).
- Membresías activas (correos `@example`): Valme `admin1@valme.example`, `admin2@valme.example` (admin), `tutor@valme.example` (tutor), `residente1@valme.example`…`residente5@valme.example` (residentes R1–R5, alias «Residente 1»…«Residente 5», sin fecha de incorporación), `multi@aeris.example` (R1, alias «Multi Valme»); `prueba`: `admin@prueba.example` (admin), `multi@aeris.example` (R1, alias «Multi Prueba»).
- `plataforma@aeris.example`: `platform_admin` sin membresía.
- Módulos de Valme (7, `requisites.md` §1.3): «Urgencias básico» (R1; `published`, `mandatory`, `simulations_allowed`, `pilot_notice`; temario: Apendicitis, Colecistitis, Obstrucción intestinal, Diverticulitis, una por línea) y en borrador «Urgencias avanzado» (R2–R5), «ATLS y trauma» (R4–R5), «Hepatobiliopancreática» (R3–R5), «Cirugía colorrectal» (R3–R5), «Tracto digestivo superior» (R3–R5), «Cirugía endocrina» (R2–R5). Sin fechas. `cover` 1–6 en orden y 1 el séptimo.
- En «Urgencias básico»: 12 preguntas ficticias (posiciones 1–12, 3 por tema, 4 opciones, con comentario); 4 referencias (`kind='bibliography'`, `https://example.org/…`): «WSES 2020 · Apendicitis aguda», «WSES 2020 · Diverticulitis aguda», «WSES 2020 · Obstrucción intestinal», «Guías de Bolonia 2017 · Colecistitis aguda»; 2 casos publicados: «Dolor en hipocondrio derecho» y «Dolor en fosa ilíaca izquierda» (3 opciones).

El contenido docente real no lo carga ningún seed: lo introducen los docentes (o una pieza posterior).

### Cómo usan los tests las utilidades de `packages/db`

- Los tests de `apps/server/test/` importan `testing/` por **ruta relativa al código fuente**: `import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";` (igual `fixtures.js` y `seed-test.js`). Lo demás, desde `@aeris/db`.
- `@aeris/db` **no** gana ninguna subruta `./testing` ni `vitest.config.ts` un alias nuevo: el alias actual es por prefijo y `@aeris/db/testing` se resolvería como `…/index.ts/testing`.
- `apps/server/tsconfig.json`: `include: ["src", "test"]`. `apps/server/tsconfig.build.json` **debe declarar `include: ["src"]`** (si hereda `test`, `tsc -b` falla por `rootDir`).
- `packages/db/tsconfig.build.json`: `exclude: ["src/**/*.test.ts", "src/testing/**"]`. Nada de `src/` fuera de `testing/` importa de `testing/`.
- `npm run typecheck` debe pasar **sin `dist/`** (la CI lo ejecuta antes de `build`): la condición `aeris-source` resuelve `@aeris/db` y `@aeris/shared` al código fuente.

### Imagen de pruebas

En el `Dockerfile` la etapa `test` pasa a definirse **después** de `runtime` y añade `COPY --from=runtime /app /opt/runtime-app` y `ENV AERIS_RUNTIME_DIR=/opt/runtime-app`: las pruebas ejecutan la aplicación y el seed de producción tal como van en producción (sin dependencias de desarrollo). Los tests que lo usan fallan (no se omiten) si falta la variable.

### Copias (RF-PLAT-22, CA-PLAT-16): se mueven a 0f

No entran en 0a-2: el objetivo es el esquema; restaurar exige una BD y un bucket vacíos que no están aprovisionados (crear la BD pediría `CREATEDB`, contra la decisión del responsable), y `rclone`, `age` y `postgresql-client` 18 en la imagen. Se hacen en la pieza **0f · copias y restauración** ([`lines.md`](lines.md)), con PP-PLAT-07, **antes de cargar datos reales en producción**.

### Requisitos previos del responsable (0a-2)

1. **Antes de desarrollar**: `GRANT CREATE ON DATABASE <bd> TO <usuario>;` en la BD de desarrollo y pruebas.
2. **Antes de fusionar la PR** (fusionar despliega y la aplicación migra al arrancar; si faltan, el contenedor anterior ya se ha sustituido y producción queda caída): el mismo permiso en producción y, si el usuario no es el propietario de la BD, `GRANT USAGE, CREATE ON SCHEMA public TO <usuario>;` (desde PostgreSQL 15 `public` no es escribible por defecto). La PR lo avisa en su descripción.
3. Antes de ejecutar el seed de producción: `SEED_HOSPITAL_ADMINS` y `PLATFORM_BOOTSTRAP_EMAIL`.

Si falta el permiso en desarrollo, el programador pregunta con `needs-info`; no simula la BD.

### Errores

| Error | Efecto |
| --- | --- |
| `Configuración no válida: DB_SCHEMA` | la app no arranca |
| `MigrationSkipped` | la app no arranca |
| `AdminsRequired` | el alta no escribe nada (API: 422, 0d) |
| `hospital_without_admin` (`23514`, `hospital_min_admin`) | la transacción no confirma (API: 409 `LastAdmin`, 0d) |

## Copias y restauración (0f, issue #32)

Sin dependencias npm nuevas ni cambios de esquema. **Fuera**: alta disponibilidad, réplicas, recuperación a un instante concreto, avisos por correo y copia del `.env` o de `FILE_ENC_KEY`.

Flujo:

```mermaid
flowchart LR
  C[cron del host 03:00] -->|docker exec| B[contenedor backup]
  B -->|pg_dump -Fc| D[(PostgreSQL)]
  B -->|rclone copy| S[(bucket de Garage)]
  B -->|age + rclone copy| R[(destino fuera del servidor, UE)]
```

### Ficheros

| Ruta | Contenido |
| --- | --- |
| `apps/server/src/backup/config.ts` | variables de copia y restauración (Zod) |
| `apps/server/src/backup/tools.ts` | ejecución de `pg_dump`, `pg_restore`, `rclone`, `age` y `tar`; comprobación de versión |
| `apps/server/src/backup/retention.ts` | funciones puras de nombres y caducidad |
| `apps/server/src/backup/manifest.ts` | esquema Zod del manifiesto y `sha256File` |
| `apps/server/src/backup/backup.ts`, `restore.ts` | `runBackup`, `runRestore` |
| `apps/server/src/backup/cli.ts` | `node apps/server/dist/backup/cli.js backup \| restore [<copia>]` |
| `scripts/backup/install-tools.sh` | `postgresql-client-18` (repositorio PGDG), `rclone` y `age` |
| `Dockerfile` | etapas `backup-tools` y `backup`; las mismas herramientas en `test` |
| `docker-compose.prod.yml` | servicio `backup`, en espera; `app` sin las credenciales del destino |
| `docker-compose.test.yml` | servicio `backup`, para que `test:stack:up` construya la etapa |
| `package.json` | scripts `db:backup`, `db:restore` y `test:backup` (`vitest.config.ts` no cambia) |

### Contratos

```ts
// config.ts
export interface SourceConfig {
  databaseUrl: string; dbSchema: string;           // DATABASE_URL, DB_SCHEMA ('public')
  s3: { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string };
}
export interface BackupConfig extends SourceConfig {
  dest: string;                                    // BACKUP_DEST (regla abajo)
  ageRecipient: string;                            // BACKUP_AGE_RECIPIENT: 'age1…' (clave pública)
  filesPrefix?: string;                            // solo pruebas; no sale del entorno
}
export interface RestoreConfig {
  dest: string;                                    // BACKUP_DEST
  identityFile: string;                            // BACKUP_AGE_IDENTITY_FILE (clave privada)
  databaseUrl: string;                             // RESTORE_DATABASE_URL
  s3: SourceConfig["s3"];                          // S3_* con bucket = RESTORE_S3_BUCKET
}
export function loadBackupConfig(env: NodeJS.ProcessEnv): BackupConfig;   // lanza BackupError("Falta <CLAVE>" | "Valor no válido en <CLAVE>")
export function loadRestoreConfig(env: NodeJS.ProcessEnv): RestoreConfig; // idem
// Se informa solo la primera variable que falta, en este orden:
// copia: BACKUP_DEST, BACKUP_AGE_RECIPIENT, DATABASE_URL, S3_*;
// restauración: BACKUP_DEST, BACKUP_AGE_IDENTITY_FILE, RESTORE_DATABASE_URL, RESTORE_S3_BUCKET, S3_*.
// Ausente o vacía = `Falta`. BACKUP_DEST (copia y restauración): con NODE_ENV=production debe casar
// con /^backup:.+/ (el remoto se llama siempre `backup`); en otro caso, /^backup:.+/ o un directorio
// absoluto. Si no, `Valor no válido en BACKUP_DEST`: un directorio, o un remoto sin ':', dejaría la
// copia dentro del contenedor. BACKUP_AGE_RECIPIENT: /^age1[0-9a-z]+$/.

// tools.ts
export class BackupError extends Error {}          // mensaje sin URL, claves ni salida cruda de las herramientas
export function assertPgMajor(tool: "pg_dump" | "pg_restore", env?: NodeJS.ProcessEnv): Promise<number>; // lanza si < 18
export function run(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string>;              // execFile, sin shell
export function pgEnv(databaseUrl: string): NodeJS.ProcessEnv;   // PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE
export function rcloneEnv(s3: SourceConfig["s3"]): NodeJS.ProcessEnv;
// RCLONE_CONFIG_SRC_{TYPE=s3, PROVIDER=Other, ENDPOINT, REGION, ACCESS_KEY_ID, SECRET_ACCESS_KEY,
// FORCE_PATH_STYLE=true, NO_CHECK_BUCKET=true} y RCLONE_CONFIG_BACKUP_NO_CHECK_BUCKET=true: sin
// `no_check_bucket`, rclone puede intentar crear el bucket y unas claves limitadas fallan.
// `run` y `assertPgMajor` pasan al hijo { ...process.env, ...env } y capturan su stderr (no se reenvía).

// retention.ts
export const RETENTION_DAYS = 30;                  // hipótesis Q6, a validar con el DPD
export function snapshotName(now: Date): string;   // 'YYYYMMDDTHHmmssZ' (UTC)
export function parseSnapshotName(name: string): Date | null;
export function expiredSnapshots(names: string[], now: Date, keep: string): string[]; // edad > 30 días, nunca `keep`, ignora nombres ajenos

// manifest.ts
export interface Manifest {
  version: 1; createdAt: string; schema: string; pgDumpMajor: number;
  db: { sha256: string };
  files: { sha256: string; objects: string[] };    // claves completas del bucket (`<hospital_id>/<file_id>`)
  counts: Record<string, number>;                  // filas por tabla del esquema
}

// backup.ts / restore.ts
export function runBackup(config: BackupConfig, now?: Date): Promise<{ snapshot: string; files: number; pruned: string[] }>;
export function runRestore(config: RestoreConfig, snapshot?: string /* última completa */):
  Promise<{ snapshot: string; files: number; tables: number; missingFiles: number }>;
```

### Formato de una copia

`<BACKUP_DEST>/<YYYYMMDDTHHmmssZ>/` con `db.dump.age`, `files.tar.age` y `manifest.json.age`. El manifiesto se sube **el último**: una copia sin él está incompleta y no se restaura. Cada copia es completa (sin incrementales): el volumen de ficheros es pequeño y así la retención es borrar carpetas. Con 30 días de retención, el destino ocupa unas 30 veces el tamaño del bucket (más los volcados); se revisa si el bucket crece. Se descarta `rclone sync` sobre una sola copia, porque propagaría los borrados.

Cifrado con `age` **asimétrico**: el servidor solo tiene la clave pública (`BACKUP_AGE_RECIPIENT`); la privada se guarda fuera del servidor y solo se usa para restaurar. Los justificantes van además cifrados con `FILE_ENC_KEY`, que **no** está en la copia.

### `runBackup`

1. `assertPgMajor("pg_dump")`, antes de conectar o escribir nada.
2. Directorio temporal (`mkdtemp`, modo 700), borrado en `finally`.
3. En una conexión de `createPool(databaseUrl, dbSchema)` (`@aeris/db`): `BEGIN ISOLATION LEVEL REPEATABLE READ`, `pg_export_snapshot()` y `count(*)` de cada tabla del esquema (`pg_tables`).
4. `pg_dump -Fc --snapshot=<id> --schema=<dbSchema> -f db.dump`; `COMMIT`. Solo se vuelca el esquema de la aplicación (incluye `__drizzle_migrations`).
5. Crea `files/` y ejecuta `rclone copy src:<bucket> files/`, o `rclone copy src:<bucket>/<filesPrefix> files/<filesPrefix>` (las claves conservan el prefijo). Va después del volcado: lo que referencia la BD ya existe. Sin objetos, `files.tar` queda vacío.
6. `tar` de `files/`, `sha256` de ambos, `age -r <recipient>`.
7. `rclone copy` a `<dest>/<snapshot>/`: volcado, ficheros y, al final, manifiesto.
8. **Solo si todo ha ido bien**: `rclone lsf --dirs-only <dest>` y `rclone purge` de `expiredSnapshots(…, snapshot)`. Un fallo nunca borra copias anteriores.

### `runRestore`

1. `assertPgMajor("pg_restore")`, antes de descargar.
2. Descarga y descifra el manifiesto de la copia pedida (o de la más reciente que lo tenga); descarga, descifra y comprueba el `sha256` de volcado y ficheros (`ChecksumMismatch`).
3. **Destino vacío** o falla sin escribir nada: sin las tablas del esquema del manifiesto en `RESTORE_DATABASE_URL`, ni objetos bajo los prefijos de la copia en el bucket de destino. Los prefijos son el primer segmento de cada clave de `objects` (el `<hospital_id>`, o el prefijo de pruebas). No se exige que la BD o el bucket sean distintos de los de origen.
4. `CREATE SCHEMA IF NOT EXISTS`, con el mismo nombre de esquema que la copia (las funciones de los disparadores fijan su `search_path`); lista con `pg_restore -l`, quita las entradas `SCHEMA` y `COMMENT - SCHEMA` del esquema, y ejecuta `pg_restore -d <PGDATABASE> --exit-on-error --single-transaction --no-owner --no-privileges --use-list=…`.
5. `rclone copy files/ src:<RESTORE_S3_BUCKET>`.
6. Verifica: recuentos por tabla iguales a `counts` (`CountMismatch`); todos los `objects` existen en el destino (`MissingObject`). `missingFiles` = filas de `file` cuyo `storage_key` no está entre los objetos (solo se informa).

### Errores

Los CLI imprimen por **stdout** `OK: copia <snapshot>, <n> ficheros, <m> caducadas borradas` u `OK: restaurada <snapshot>: <t> tablas, <n> ficheros, <k> sin fichero` y salen 0; ante un error salen 1 con `ERROR: <mensaje>` por **stderr**, sin URL, claves ni datos. Una ejecución correcta no escribe nada en stderr (así el `cron` solo envía correo si falla).

| Caso | Mensaje |
| --- | --- |
| Variable ausente | `Falta <CLAVE>` |
| Variable con formato no válido | `Valor no válido en <CLAVE>` |
| Herramienta anterior a la 18 | `pg_dump 17: se exige 18 o superior` (igual `pg_restore`) |
| Fallo de una herramienta | `Falla <herramienta> (código <n>)` |
| No hay copia completa | `No hay ninguna copia completa` |
| Destino no vacío | `El destino no está vacío` |
| Integridad | `ChecksumMismatch`, `CountMismatch`, `MissingObject` |

### Imagen y despliegue

`scripts/backup/install-tools.sh` (`sh`, `set -eu`, como root): `apt-get update`; instala `postgresql-common` y `ca-certificates`; ejecuta `/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y`; instala `postgresql-client-18` (PGDG), `rclone` y `age` (distribución), siempre con `--no-install-recommends`; borra `/var/lib/apt/lists/*`.

`Dockerfile`: dos etapas nuevas entre `runtime` y `test` (`test` sigue siendo la última). `backup-tools` **no depende del código**: la caché de la instalación solo se invalida si cambia la imagen base o el script, y un despliegue normal no depende de `apt.postgresql.org`. `runtime` no cambia.

```dockerfile
FROM node:22.23.5-bookworm-slim AS backup-tools
COPY scripts/backup/install-tools.sh /tmp/install-tools.sh
RUN sh /tmp/install-tools.sh && rm /tmp/install-tools.sh

FROM backup-tools AS backup
WORKDIR /app
ENV NODE_ENV=production
COPY --from=runtime /app ./
USER node
# Falla la construcción (y no la primera copia) si falta algo.
RUN pg_dump --version | grep -qE '\(PostgreSQL\) 18\.' \
 && pg_restore --version | grep -qE '\(PostgreSQL\) 18\.' \
 && rclone version > /dev/null \
 && age --version > /dev/null \
 && test -f apps/server/dist/backup/cli.js
CMD ["sleep", "infinity"]
```

La etapa `test` añade `RUN sh scripts/backup/install-tools.sh`.

`docker-compose.prod.yml`: la aplicación, expuesta a internet, comparte `.env` con `backup` pero **no recibe las credenciales del destino** (`environment` prevalece sobre `env_file`); quien la comprometa no puede borrar las copias.

```yaml
services:
  app:
    # (restart y ports, como hasta ahora)
    environment:
      RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID: ""
      RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY: ""
  backup:
    build:
      context: .
      target: backup
    env_file: .env
    init: true
    restart: unless-stopped
    networks:
      - gvinfra
```

`docker-compose.test.yml`: servicio `backup` con `build: { context: ., target: backup }` e `init: true`, **sin** `env_file`, `environment`, `networks` propias ni puertos (queda en `default` y no recibe ningún secreto). Solo sirve para que `test:stack:up` construya la etapa y pase sus comprobaciones; los tests se ejecutan en `tests`.

`deploy.yml` no cambia: construye y arranca los dos servicios. El contenedor `backup` conserva las variables del despliegue, así que el `cron` no necesita ningún `.env` en el host. El `cron` sigue siendo el del host; no se añade un planificador. Sin `BACKUP_*` en el `.env`, la aplicación y el despliegue funcionan igual: solo falla la copia.

### Operación (responsable)

1. Crear el par de claves con `age-keygen` **fuera del servidor**; guardar la privada y una copia de `FILE_ENC_KEY` fuera del servidor.
2. En el destino (S3 compatible, en la UE, fuera del servidor): **un usuario y un bucket dedicados** a las copias, con versionado o bloqueo de objetos cuya duración sea compatible con la retención (que no impida borrar a los 30 días y que las versiones antiguas también caduquen, por el plazo de supresión del RGPD). Solo se admite y se prueba S3 compatible: SFTP exigiría montar clave SSH y `known_hosts`, que el diseño no contempla.
3. En el `.env` de producción, las variables de §Variables. Volver a desplegar.
4. `cron` del host, en la zona Europe/Madrid. Solo se redirige stdout: los errores van por stderr y llegan por correo (el host necesita poder enviarlo). Con `2>&1` `MAILTO` no avisaría.

   ```cron
   MAILTO=<correo del responsable>
   0 3 * * * docker exec aeris-prod-backup-1 node apps/server/dist/backup/cli.js backup >> /var/log/aeris-backup.log
   ```

5. Restaurar, siempre en una BD y un bucket **vacíos**. El usuario de BD necesita `CREATE` sobre la base y, si no es el propietario, `USAGE, CREATE` sobre `public`. La clave privada se pasa por la entrada estándar (con `docker cp` quedaría con otro propietario y `age` no podría leerla) y se borra al terminar:

   ```sh
   docker exec -i aeris-prod-backup-1 sh -c 'umask 077; cat > /tmp/key.txt' < key.txt
   docker exec -e RESTORE_DATABASE_URL=… -e RESTORE_S3_BUCKET=… -e BACKUP_AGE_IDENTITY_FILE=/tmp/key.txt \
     aeris-prod-backup-1 node apps/server/dist/backup/cli.js restore
   docker exec aeris-prod-backup-1 rm /tmp/key.txt
   ```

6. **Servidor nuevo: primero restaurar y después desplegar.** La BD de destino no puede haber arrancado antes con la aplicación (al migrar crea las tablas y deja de estar vacía). Con el `.env` en la raíz del repositorio y `COMPOSE_PROJECT_NAME=aeris-prod COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml`, `docker compose up -d --build backup` arranca solo `backup`; se restaura como en el punto 5 y después se despliega. Si la BD restaurada va a sustituir a la de producción en el mismo servidor, con la aplicación parada.
7. **RGPD:** al restaurar reaparecen los datos suprimidos después de la copia. Antes de volver a abrir la aplicación hay que aplicar otra vez esas supresiones.

### Variables

`.env.example` añade, comentadas como opcionales para la aplicación:

```
# BACKUP_DEST=backup:<bucket de copias>/aeris
# BACKUP_AGE_RECIPIENT=age1…
# RCLONE_CONFIG_BACKUP_TYPE=s3
# RCLONE_CONFIG_BACKUP_PROVIDER=Other
# RCLONE_CONFIG_BACKUP_ENDPOINT=https://<endpoint en la UE>
# RCLONE_CONFIG_BACKUP_REGION=<región>
# RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID=<clave de acceso>
# RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY=<clave secreta>
```

El remoto se llama siempre `backup`. `no_check_bucket` lo fija el código (`rcloneEnv`). Las dos variables secretas son las que `docker-compose.prod.yml` vacía en `app`; si se documentara otra credencial, hay que vaciarla también. `.env.template` **no cambia**.

`RESTORE_DATABASE_URL`, `RESTORE_S3_BUCKET` y `BACKUP_AGE_IDENTITY_FILE` son variables de la orden de restauración: se pasan al ejecutarla y no van en ningún `.env`. Las pruebas no necesitan configuración externa.

### Pruebas

Sin configuración externa ni proyectos Vitest nuevos. Todos usan la BD y el bucket del `.env`, esquemas temporales (`withTempSchema`), objetos bajo un prefijo propio (`test-backup-<uuid>`), `dest` en un directorio temporal y claves de `age-keygen`; borran solo lo que han creado (RF-PLAT-20 y su excepción).

- `unit`: `apps/server/src/backup/backup.test.ts` — configuración (incluidos los `BACKUP_DEST` rechazados en producción), retención, `rcloneEnv` y versiones con herramientas falsas en el `PATH`.
- `integration`: `apps/server/test/backup.int.test.ts` — copia, fallos, retención y CLI (`describe("CLI")`, con `NODE_ENV=test` en el proceso hijo, sobre `AERIS_RUNTIME_DIR`). El CLI no admite prefijo: copia el bucket del entorno entero.
- `integration`: `apps/server/test/backup-restore.int.test.ts` — (1) migra un esquema temporal, carga el seed de pruebas, inserta al menos una `question_confirmation` y sube dos objetos `<prefijo>/<hospital_id>/<file_id>`; (2) `runBackup` con `filesPrefix`; (3) borra **solo** ese esquema (`dropTestSchema`) y esos objetos; (4) `runRestore` con `databaseUrl` y bucket iguales a los del entorno; (5) compara recuentos por tabla y `sha256` de los objetos; (6) comprueba que en el esquema restaurado suspender al único administrador de un hospital falla (`hospital_min_admin`); (7) una segunda restauración falla con `El destino no está vacío` sin cambiar recuentos; (8) borra el esquema y los objetos.
- `npm run test:backup` = `vitest run apps/server/src/backup apps/server/test/backup` (solo los ficheros de copias).

La restauración en una BD y un bucket realmente vacíos es una comprobación manual de activación (§Operación y `test-plan.md`).

| CA | Test |
| --- | --- |
| CA-PLAT-16 | `backup.test.ts` (`pg_dump`/`pg_restore` 17) |
| CA-PLAT-29 | `backup.test.ts`, `backup.int.test.ts` |
| CA-PLAT-30 | `backup.test.ts`, `backup.int.test.ts` |
| CA-PLAT-31 | `backup-restore.int.test.ts` |
| CA-PLAT-32 | construcción de la etapa en `test:stack:up` y revisión estática de compose y Dockerfile (PP-PLAT-44) |

## Demo con el cliente (CA-PLAT-06)

Recorrido: (1) `/` → «Acceder» con enlace mágico (Mailpit en pruebas); (2) residente R1 ve «Urgencias básico» → ficha → Estudio (12 preguntas, 3 por tema) → falla una, sale y vuelve; (3) simulacro; (4) 2 casos; (5) tutor: Seguimiento y Banco de preguntas; (6) admin: Perfiles; Logros y Ranking con datos ficticios.

**Pendiente sin priorizar** (no es obligatorio; cada función necesitará su issue): campana de notificaciones, ficheros en la Biblioteca, histórico de trimestres y exportación de datos propios. Las secciones de otros módulos tituladas «Fuera del piloto» se leen con este mismo sentido.

## Producción (RF-PLAT-29, #21)

AERIS está en modo producción desde el 2026-12-30. La base de datos aún no contiene datos importantes y se prepara la demo con el cliente. Fusionar en `main` despliega (`deploy.yml`) y la aplicación migra al arrancar.

| Pendiente de producción | Estado | Referencia |
| --- | --- | --- |
| Copias de seguridad y restauración | **Diseñadas (#32), sin activar**: hasta que el responsable configure destino, clave y `cron`, producción no tiene copias. Necesarias antes de cargar datos reales | §Copias y restauración |
| CI en las PR | **Sin activar**: el flujo está en `scripts/ci/ci.yml`; lo copia el responsable a `.github/workflows/` | §CI |
| RGPD | **Sin validar** con el DPD: plazos de conservación, Google, LinkedIn y la consulta entre hospitales (#27) | §RGPD |

## `CLAUDE.md` (RF-PLAT-11, #21)

El desarrollador sustituye **todo** el contenido de `CLAUDE.md` por este texto:

> Texto inicial de #21. Desde su fusión manda `CLAUDE.md`; este bloque no se mantiene.

````markdown
# CLAUDE.md · AERIS

Instrucciones para trabajar en este proyecto. Léelas al empezar cada sesión.

## Contexto

AERIS es el campus de formación de los residentes de Cirugía General y del Aparato Digestivo del H. U. de Valme. **Lo construimos desde cero.** El cliente ya definió cómo funciona: no hay que rediseñar las reglas de negocio, sino implementarlas con fidelidad.

## Modo producción

AERIS está en **producción** (decisión del 2026-12-30); ya no hay piloto.

- Fusionar en `main` despliega, y la aplicación aplica las migraciones al arrancar. No se editan las migraciones ya aplicadas.
- La base de datos aún no contiene datos importantes; se prepara la demo con el cliente.
- **Acceso**: enlace por correo y SSO con Google y LinkedIn, ampliable a más proveedores (diseño y estado en `specs/auth`). Solo entra quien ha sido invitado, con cualquier dirección de correo; no hay registro público.
- **Pendiente**: copias de seguridad (no prioritarias por ahora), activar la CI en las PR y validar el RGPD con el delegado de protección de datos (`specs/plataforma/design.md` §Producción).

## Fuentes de verdad (por orden de prioridad)

1. **Decisiones registradas** en `requisites.md` §6 «Registro de decisiones». Prevalecen sobre todo lo demás.
2. `specs/`: requisitos y diseño vigentes de cada módulo, incluidas sus tablas de decisiones (índice en `specs/README.md`). Si una spec contradice una regla del cliente sin una decisión registrada, se pregunta.
3. `requisites.md`: análisis de requisitos, módulos (M01–M21), criterios de aceptación y cuestiones abiertas.
4. `aeris.md` y `Guia_modulos_AERIS.md`: definición funcional del cliente.
5. `diseño/`: capturas de referencia visual (vista de administrador).
6. `original/`: HTML guardado de la app de ChatGPT. **Solo como referencia** de textos, campos y estilos. No copiar su arquitectura (dependía del alojamiento de ChatGPT).

No modificar `diseño/`, `original/` ni los documentos del cliente.

## Forma de trabajar

### Agentes y flujo de trabajo

El trabajo de los issues lo hacen tres agentes (`.claude/agents/`) que avanzan por etapas marcadas con etiquetas. Dentro de ese flujo mandan las etiquetas, las ramas `issue-<n>` y el prompt de cada etapa. Las reglas «esperar el visto bueno» y «commit y push solo cuando se pida» son para el trabajo manual fuera de él.

### Ciclo por módulo

Se avanza **módulo a módulo**. Para cada uno:

1. **Revisar** el módulo y sus dependencias en `specs/` y `requisites.md`.
2. **Resolver los [PENDIENTE]** que le afecten: preguntar al usuario antes de implementar. Nunca inventar una regla de negocio que las fuentes no definan.
3. **Proponer un plan breve** (modelo de datos, endpoints, pantallas, pruebas) y esperar el visto bueno antes de escribir código.
4. **Implementar** en un cambio acotado al módulo.
5. **Probar**: pruebas automáticas de las reglas del módulo y de sus criterios de aceptación.
6. **Actualizar la documentación**: marcar el estado del módulo, registrar las decisiones tomadas y quitar los [PENDIENTE] resueltos.

### Orden previsto de construcción

1. Base: stack, estructura del repositorio, layout, sistema visual (M03, M21).
2. Acceso y perfiles (M02, M17, M18).
3. Módulos y contenido (M04, M05, M10, M11).
4. Experiencia del residente (M06, M07, M08, M09, M19).
5. Seguimiento (M12, M13).
6. Logros y ranking (M14, M15, M16).
7. Portada pública (M01) y notificaciones.

El orden se puede cambiar si el usuario lo pide.

### Decisiones

- Toda decisión que cierre una cuestión abierta se anota en `requisites.md` §6 con la fecha, la decisión y quién la tomó.
- Si al implementar aparece una ambigüedad nueva, se añade como [PENDIENTE] y se pregunta. No se resuelve en silencio.

## Reglas de negocio invariantes

Hay que respetarlas en todo el código y cubrirlas con pruebas:

- **El avance cuenta preguntas confirmadas, no aciertos.** Cada pregunta cuenta una sola vez por membresía. Una pregunta retirada sale del total y sus confirmaciones se conservan, pero dejan de contar.
- **La práctica es privada.** Respuestas elegidas, aciertos y fallos, favoritas y dudosas, notas de simulacro y decisiones de casos **nunca** salen hacia tutores, administradores ni el rol de plataforma. Esto se garantiza en el servidor, no solo ocultándolo en la interfaz.
- **Permisos comprobados en el servidor** en cada operación (rol + estado activo + propiedad del dato).
- **Datos separados por hospital.** El correo define una cuenta única; rol, estado, curso y alias son de cada hospital. El rol de plataforma gestiona hospitales y no ve datos de negocio.
- **Plazos y año natural en Europe/Madrid.**
- **Mínimo un administrador activo por hospital.** Ninguna operación puede dejar un hospital sin administrador; un administrador puede suspender a otro mientras quede uno. Los administradores no entran en el ranking.
- **Alias único por hospital**, sin distinguir mayúsculas. Es el identificador en las vistas compartidas. El nombre real de los alumnos solo lo ven los administradores; su correo, los administradores y, en las invitaciones que haya creado, el tutor.
- **Los simulacros, los casos y la vista de residente no afectan** al avance obligatorio ni al ranking.
- **Sin datos de pacientes.** Usar solo datos ficticios en seeds, pruebas y ejemplos.

## Convenciones

- **Idioma**
  - Interfaz, documentación y mensajes al usuario: **español**.
  - Código (identificadores, nombres de tablas y columnas): **inglés**.
  - Comentarios del código: español o inglés, de forma coherente dentro de cada archivo.
- **Textos de la interfaz**: reutilizar los textos del cliente que aparecen en las guías y en las capturas (por ejemplo «Entrar al campus», «Vista de residente», «Fuera de plazo»).
- **Diseño**: seguir el sistema visual de `requisites.md` §1.5 (Lora + Inter, paleta teal/tinta/oro, barra lateral, tarjetas). Los colores y las tipografías están como *design tokens* en `apps/web/src/styles/tokens.css`; ningún componente usa colores literales.
- **Simplicidad**: no añadir funcionalidades, dependencias ni abstracciones que no pida un requisito.

## Git

- El repositorio está en GitHub; la rama principal es `main`.
- Usar una rama por issue o tarea (`issue-<n>` en el flujo de agentes; `feat/…` o `fix/…` en el trabajo manual).
- Formato *conventional commits* (`feat:`, `fix:`, `docs:`, `test:`…). En español en el trabajo manual; en inglés en el flujo de agentes.
- En el trabajo manual, hacer commit y push **solo cuando el usuario lo pida**.
- No subir secretos (`.env`, credenciales) ni ficheros subidos por los usuarios.

## Stack y comandos

- **Lenguaje y monorepo**: TypeScript sobre Node 22, npm workspaces con versiones exactas.
  - `apps/server`: API con Hono; sirve también la SPA.
  - `apps/web`: React, Vite, TanStack Router y Query, Tailwind 4 y shadcn/ui.
  - `packages/shared`: esquemas Zod y reglas de dominio.
  - `packages/db`: Drizzle, migraciones y repositorios.
- **Servicios**: PostgreSQL 18 y Garage (S3) del servidor, fuera del `docker-compose` del repo, en la red Docker externa `gvinfra`.
- No se usa Next.js ni Prisma. Detalle en `specs/plataforma/stack.md`.
- **Configuración**: fichero `.env` no versionado (plantillas `.env.template` para desarrollo y pruebas, `.env.example` para producción).

| Para | Comando |
| --- | --- |
| Instalar | `npm ci` |
| Desarrollo (API y web) | `npm run dev` · `npm run dev:web` |
| Comprobar | `npm run lint` · `npm run typecheck` · `npm test` |
| Compilar y arrancar | `npm run build` · `npm run start` |
| Entorno de pruebas | `npm run test:stack:up` · `npm run test:stack:logs` · `npm run test:stack:down` |
| Pruebas con base de datos | `npm run test:stack:run -- npm run test:integration` |
| Extremo a extremo | `npm run test:stack:run -- npm run e2e` |
| Generar y comprobar migraciones | `npm run db:generate` · `npm run db:check` |
| Aplicar migraciones (tras compilar) | `npm run db:migrate` |
| Seed de producción (tras compilar) | `npm run db:seed` |
| Seed ficticio de pruebas | `npm run db:seed:test` |
| Specs y versiones | `npm run check:specs` · `npm run check:versions` |

## Comunicación

- Responder en español.
- Al terminar un módulo, resumir qué se ha hecho, qué pruebas pasan y qué queda pendiente.
- Si una prueba falla o un paso se omite, decirlo de forma explícita.
````

## `requisites.md` §6 (RF-PLAT-29, #21)

El desarrollador **añade** estas filas al final de la tabla, sin cambiar ninguna otra parte del fichero:

```markdown
| 2026-12 | Mínimo un administrador activo por hospital (sustituye «exactamente dos»): un administrador puede suspender a otro mientras quede uno activo; los administradores siguen fuera del ranking (Q11). | M17, `specs/hospitals` (#2) | Responsable del proyecto |
| 2026-12-30 | Fin del piloto: AERIS pasa a modo producción. | Alcance (#18) | Responsable del proyecto |
| 2026-12-30 | Lo que quedó fuera del primer alcance (campana, ficheros en la Biblioteca, histórico de trimestres y exportación de datos propios) pasa a pendiente sin priorizar. | Alcance (#18) | Arquitecto |
| 2026-12-30 | SSO con Google y LinkedIn, ampliable a más proveedores, además del enlace por correo. De Q1 solo cambia el «SSO más adelante». | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | No se restringen correos: el acceso depende de la invitación. No hay registro público. | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | Al invitar se crea el usuario y quien invita le asigna el alias; nombre, apellidos y alias se completan en el primer acceso y se pueden modificar. | M02, M17, M18 (#18) | Responsable del proyecto |
| 2026-12-30 | Las invitaciones se hacen desde el panel de cada curso, donde se consultan las pendientes, las aceptadas y los alumnos del curso. | `specs/courses` (#18) | Responsable del proyecto |
| 2026-12-30 | Página de condiciones en HTML. | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | Las copias de seguridad no son prioritarias por ahora. | NF-13 (#18) | Responsable del proyecto |
```

## Preguntas abiertas

Cerradas: Q9–Q17 y las respuestas del responsable del 2026-12-26 (cuenta de plataforma inicial por variable de un solo uso, administradores se pueden suspender entre sí mientras quede uno, nota de simulacro congelada, redacción inicial de `CLAUDE.md` en este documento, Garage y PostgreSQL fuera del compose en `gvinfra`).

Cerrada en #4: Q-E (`shared-postgres` y `garage`; las credenciales van en el `.env` de `SOURCE_APP_PATH`).

Abiertas, con propuesta por defecto: Q-A versiones exactas sin acceso al registro (se fijan en SP-01); Q-C plan de pruebas de #2 documental; Q-G la app corre en contenedor de este repo (propuesta, sustituye a la hipótesis «systemd» anterior).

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
| CA-PLAT-16 | revisión estática de la regla en `design.md` (PP-PLAT-23); en 0f, `test:backup` (PP-PLAT-07) | Script |
| CA-PLAT-17 | `packages/db/src/schema.int.test.ts` (tablas), `packages/db/src/migrations.test.ts` (`db:check`, sin `"public".`, journal creciente) (PP-PLAT-24, 25) | Vitest |
| CA-PLAT-18 | `packages/db/src/isolation-hospital.int.test.ts` (PP-PLAT-26) | Vitest + BD |
| CA-PLAT-19 | `apps/server/test/last-admin.trigger.int.test.ts` (PP-PLAT-27) | Vitest + BD |
| CA-PLAT-20 | `apps/server/test/seed.int.test.ts` (PP-PLAT-28) | Vitest + BD |
| CA-PLAT-21 | `apps/server/test/seed-once.int.test.ts` sobre `AERIS_RUNTIME_DIR` (PP-PLAT-29) | Vitest + BD |
| CA-PLAT-22 | `apps/server/test/isolation-runs.int.test.ts`, `scripts/test-stack.test.ts` (PP-PLAT-30, 31) | Vitest |
| CA-PLAT-23 | `apps/server/test/startup-migrations.int.test.ts` (PP-PLAT-32) | Vitest + BD |
| CA-PLAT-24..28 (#21) | pieza solo de documentación, sin tests nuevos: comprobaciones sobre los ficheros (PP-PLAT-34..38) | Script |

El proyecto Vitest `integration` pasa a `include: ["{apps,packages}/**/*.int.test.ts", "packages/db/src/client.test.ts"]`, y `unit` excluye además `**/*.int.test.ts`. `apps/server/tsconfig.json` incluye `test/`.

## Historial de cambios

- 2026-12-30 — 0f, revisión del arquitecto: restauración probada sin configuración externa, etapa `backup-tools` independiente del código, `backup` en el compose de pruebas, `app` sin credenciales del destino, `BACKUP_DEST` local rechazado en producción, `no_check_bucket` y operación ampliada (#32)
- 2026-12-30 — 0f: §Copias y restauración (servicio `backup`, formato de la copia, `age` asimétrico, restauración verificada); sustituye a `rclone sync` (#32)
- 2026-12-30 — La prueba de humo busca el logo de la portada (#26)
- 2026-12-30 — Consulta de plataforma de solo lectura en sesión, permisos, RGPD y pendientes de producción (#27)
- 2026-12-30 — Revisión del arquitecto: el tutor ve el correo en sus invitaciones, `specs/` no cambia reglas del cliente sin decisión registrada, idioma de los commits y el bloque de `CLAUDE.md` es solo el texto inicial (#21)
- 2026-12-30 — Paso a producción: SSO, Google y LinkedIn en RGPD, §Producción, texto completo de `CLAUDE.md` y filas de `requisites.md` §6; la demo deja de acotarse al piloto (#21)
- 2026-12-29 — Autenticación sin solicitud de perfil, ranking por itinerario y remisión a `courses` para las migraciones `0002`–`0004` (#13)
- 2026-12-29 — Autenticación: canje con `POST`, sin membresía al canjear, quién recibe enlace y `Secure` según `APP_URL`; claves `MAIL_FROM` y `SMTP_URL` obligatorias y `X-Real-IP` en nginx, detalladas en `auth` (#11)
- 2026-12-29 — Declaración de rutas con `defineRoute` y `Actor` remitidos a `rules-engine` (#9)
- 2026-12-29 — Decisión del responsable (cierra Q-F): el proxy de producción es el nginx del host; `docker-compose.prod.yml` publica `127.0.0.1:${HOST_PORT:-3000}`
- 2026-12-29 — Revisión del arquitecto: estado tras una migración fallida, permisos antes de fusionar y `docker exec` para el seed, `current_version_id` en el seed de pruebas, nivel de aislamiento del disparador e importación de `testing/` desde `apps/server` (#6)
- 2026-12-29 — 0a-2: esquema, migraciones y disparadores, un esquema por ejecución, alias de red `aeris-web`/`aeris-mailpit`, migración al arrancar, seeds de producción y de pruebas; copias a 0f; resuelve el riesgo de ejecuciones simultáneas y las condiciones para 0a-2 (#6)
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

# Plan de pruebas · Plataforma

Requisitos: [README](README.md) · Diseño: [design](design.md)

> Esta PR (#2) solo contiene `specs/`. Los casos PP-PLAT-01..06 y 08 son **documentales**: se ejecutan con `grep`, `ls` y `test -f` directamente en el repositorio, **sin stack** (sin `test:stack:*`, sin `package.json`).
>
> **No ejecutables en esta PR** (se marcan ⏭️ «no ejecutable en esta PR»; no cuentan como superado ni como fallo): SP-01..06 de [stack.md](stack.md) y PP-PLAT-07. Se ejecutan en L0a.

> **Issue #21 (producción, solo documentación)**: a su PR se le aplican **PP-PLAT-G1 y PP-PLAT-34..39** y, como regresión, **PP-PLAT-03 (solo los pasos 1, 2 y 4, con los tres comandos siguientes)**. Los demás casos no aplican.
>
> 1. `npm run test:stack:run -- grep -c "hospital_id" specs/plataforma/data-model.md` → 10 o más.
> 2. `npm run test:stack:run -- sh -c 'sed -n "/^## Invariantes por hospital/,/^## Preguntas retiradas/p" specs/plataforma/data-model.md | grep -c "^| "'` → `10`.
> 3. `npm run test:stack:run -- grep -c "membership" specs/plataforma/data-model.md` → 10 o más.

> **Issue #6 (0a-2)**: a su PR se le aplican **PP-PLAT-G1, PP-PLAT-24..33** y, como regresión, **PP-PLAT-11, 12, 14, 15, 17, 19, 20 y 22**. PP-PLAT-07 pasa a la pieza 0f (⏭️).

> **Issue #4 (0a-1)**: a la PR del esqueleto se le aplican **PP-PLAT-G1, PP-PLAT-11..23**. Los casos documentales PP-PLAT-01..06 y 08..10 eran de la PR de #2 y **no aplican**; PP-PLAT-07 tampoco (⏭️).

> **Issue #32 (0f, copias)**: a su PR se le aplican **PP-PLAT-G1, PP-PLAT-07, 23 y 40..45** y, como regresión, **PP-PLAT-20, 21, 25, 28, 31, 33, 34, 35 y 37** (PP-PLAT-28 sin cambios; en 33, `check:versions` incluido). No necesitan configuración externa.

## Preparación

Ejecutar desde la raíz del repositorio, en la rama de la PR. `.env` copiado desde `SOURCE_APP_PATH` (lo hace el workflow; plantilla `.env.template`, con la BD y el bucket del entorno, nunca los de producción). Los casos no borran datos ajenos ni dan por hecho que la BD o el bucket están vacíos. `npm run test:stack:up` (lo hace el workflow). **Todo se ejecuta con `npm run test:stack:run -- <cmd>`** (o `git`, para el historial): en `testPR` no hay Docker ni shell directos.

El contenedor `tests` no monta el repositorio: copia el árbol al construirse. Tras editar cualquier fichero (también `specs/`), hay que volver a ejecutar `npm run test:stack:up`, que reconstruye las imágenes, antes de pasar los casos.

## Comprobaciones generales

### PP-PLAT-G1 — Estructura de `specs/`

- **Pasos**: `npm run test:stack:run -- ls specs specs/plataforma specs/_template`
- **Resultado esperado**: existen `specs/README.md`, `specs/plataforma/{README,design,test-plan,stack,data-model,lines}.md` y `specs/_template/{README,design,test-plan}.md`.

## Casos

### PP-PLAT-01 — Un design y un test-plan por módulo (CA-PLAT-01)

- **Cubre**: CA-PLAT-01
- **Tipo**: documental
- **Pasos**: `for d in plataforma hospitals rules-engine files layout auth profiles landing modules question-bank library practice clinical-cases tracking achievements ranking courses; do for f in README design test-plan; do test -f specs/$d/$f.md || echo FALTA $d/$f; done; done`
- **Resultado esperado**: no imprime ninguna línea `FALTA`.

### PP-PLAT-02 — Versiones y una sola versión por librería (CA-PLAT-02)

- **Cubre**: CA-PLAT-02 (cubierto en diseño, cerrado en SP-01)
- **Tipo**: documental
- **Pasos**:
  1. `grep -c "3.x/4.x" specs/plataforma/stack.md`
  2. `grep -n "^| Librería | Línea | Exacta" specs/plataforma/stack.md`
  3. `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md` (filas cuya columna «Exacta» sigue con el marcador «SP-01», es decir, pendiente de fijar)
  4. `grep -n "^| Vitest" specs/plataforma/stack.md`
- **Resultado esperado**: (1) imprime `0` (Vitest ya no es ambiguo); (2) imprime una línea: la columna «Exacta» existe; (3) imprime un número ≥ 1 en esta PR (versiones pendientes de SP-01, aceptado y documentado) y **debe ser `0` como criterio de salida de L0a**; (4) una sola fila de Vitest con una única versión. Tras L0a la comprobación real es `npm ls --all` (SP-01).

### PP-PLAT-03 — Hospital en el modelo (CA-PLAT-03)

- **Cubre**: CA-PLAT-03
- **Tipo**: documental
- **Pasos**:
  1. `grep -c "hospital_id" specs/plataforma/data-model.md`
  2. `sed -n '/^## Invariantes por hospital/,/^## Preguntas retiradas/p' specs/plataforma/data-model.md | grep -c '^| '`
  3. `grep -rn "admin_slot\|reserved_admin\|PLATFORM_ADMIN_EMAILS\|SEED_ADMIN_EMAILS" specs --include=README.md --include=design.md --include=data-model.md --include=stack.md --include=lines.md | grep -v "Sin .admin_slot.\|desaparece\|Historial\|sustituye\|sin .admin_slot."`
  4. `grep -c "membership" specs/plataforma/data-model.md`
- **Resultado esperado**: (1) un número ≥ 10; (2) exactamente `10` (cabecera + separador + 8 invariantes: mínimo un administrador, ranking, un administrador no es residente, alias por hospital, cuenta global, simulacros/casos/vista, una realización por membresía, práctica privada frente a la plataforma); (3) no imprime nada (ningún resto del modelo antiguo fuera de menciones de retirada); (4) un número ≥ 10.

### PP-PLAT-04 — Datos privados y test de privacidad (CA-PLAT-04)

- **Cubre**: CA-PLAT-04
- **Tipo**: documental
- **Pasos**:
  1. `grep -n "question_answer\|attempt\|case_decision\|question_mark\|study_cursor" specs/plataforma/data-model.md`
  2. `grep -n -A8 "PP-REG-06" specs/rules-engine/test-plan.md`
  3. `grep -n "platform_admin" specs/rules-engine/test-plan.md`
- **Resultado esperado**: (1) lista de datos privados presente; (2) el caso PP-REG-06 existe con **pasos** (comando que recorre los endpoints docentes y falla si aparece un campo privado) y un resultado esperado; (3) el caso recorre también con un `platform_admin` sin membresía.

### PP-PLAT-05 — Fechas y ritmo definidos (CA-PLAT-05)

- **Cubre**: CA-PLAT-05
- **Tipo**: documental
- **Pasos**: `grep -ni "cambio de hora\|año natural\|madridYear\|due == start\|no_pace" specs/plataforma/design.md`
- **Resultado esperado**: aparecen líneas para los cuatro conceptos, con comportamiento definido: `Cambio de hora`, `Año natural` o `madridYear`, `due == start` y `no_pace`. Si falta alguno, el caso falla. Los tests reales son PP-REG-01..04.

### ~~PP-PLAT-06 — Demo del piloto y exclusiones~~ (retirado #21: ya no hay piloto; sustituido por PP-PLAT-37)

### PP-PLAT-07 — Restauración de copia (RF-PLAT-03)

- **Cubre**: RF-PLAT-03, RF-PLAT-32, CA-PLAT-31 (#32)
- **Tipo**: Vitest + BD + S3
- **Pasos**: `npm run test:stack:run -- npm run test:backup`
- **Resultado esperado**: sale 0, sin omitidos, y ejecuta `backup.test.ts`, `backup.int.test.ts` y `backup-restore.int.test.ts`. En el último: esquema temporal con el seed de pruebas, al menos una fila en `membership` y en `question_confirmation` y dos objetos bajo un prefijo propio; tras la copia se borran **solo** ese esquema y esos objetos y se restaura en la misma BD y bucket; los recuentos por tabla son iguales; los objetos tienen el mismo `sha256`; suspender al único administrador falla en el esquema restaurado; una segunda restauración falla con `El destino no está vacío` sin cambiar recuentos. Al terminar no quedan el esquema ni los objetos.

### PP-PLAT-09 — Administradores mínimos (CA-PLAT-09)

- **Cubre**: CA-PLAT-09
- **Tipo**: documental (la ejecución real está en PP-HOS-05..08 y PP-REG-10)
- **Pasos**: `grep -n "assertNotLastAdmin\|FOR UPDATE\|CONSTRAINT TRIGGER" specs/plataforma/data-model.md specs/rules-engine/design.md specs/hospitals/design.md` y `grep -n "PP-HOS-0[5-8]" specs/hospitals/test-plan.md`
- **Resultado esperado**: las tres capas (servicio con bloqueo, disparador de BD y alta atómica) aparecen descritas y existen los cuatro casos de prueba PP-HOS-05..08.

### PP-PLAT-10 — PostgreSQL y Garage fuera del compose (RNF-PLAT-04)

- **Cubre**: RNF-PLAT-04
- **Tipo**: documental (en L0a pasa a `docker compose config`, SP-04)
- **Pasos**: `grep -n "gvinfra" specs/plataforma/design.md specs/plataforma/stack.md`, `grep -rn "Pruebas en contenedores" -A2 specs/plataforma/design.md` y `grep -n "Aislamiento de las pruebas\|Criterios de entrada" specs/plataforma/design.md`
- **Resultado esperado**: aparece la red `gvinfra` y la decisión de que `postgres` y `garage` no están en el compose del repo, ni en el de pruebas; existe el apartado de aislamiento (rol de BD y claves S3 de pruebas distintos de producción) y el criterio de entrada de 0a (runner con acceso a `gvinfra`). En L0a, SP-04 comprueba que el rol de pruebas no se conecta a la BD de producción.

### PP-PLAT-08 — Líneas paralelas y [PENDIENTE] (CA-PLAT-07, CA-PLAT-08)

- **Cubre**: CA-PLAT-07, CA-PLAT-08
- **Tipo**: documental
- **Pasos**: `grep -c "flowchart" specs/plataforma/lines.md` y `grep -rn "PENDIENTE" specs --include=README.md`
- **Resultado esperado**: el primero ≥ 1; el segundo lista los [PENDIENTE] con propuesta por defecto en cada módulo afectado.

### PP-PLAT-11 — `check-specs` (CA-PLAT-01, #4)

- **Cubre**: CA-PLAT-01
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm run check:specs`
  2. `npm run test:stack:run -- npx vitest run scripts/check-specs.test.ts`
- **Resultado esperado**: (1) sale 0 e imprime `OK: 17 módulos` (16 más `courses`, #13); (2) sale 0 y el test incluye un caso con un módulo al que le falta un fichero (imprime `FALTA`, devuelve lista no vacía).

### PP-PLAT-12 — Versiones exactas y una sola versión (CA-PLAT-02, #4)

- **Cubre**: CA-PLAT-02
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm ls --all`
  2. `npm run test:stack:run -- npm run check:versions`
  3. `npm run test:stack:run -- grep -nE '"[^"]+": *"[\^~]' package.json apps/server/package.json apps/web/package.json packages/shared/package.json packages/db/package.json`
  4. `npm run test:stack:run -- npx vitest run scripts/check-versions.test.ts`
- **Nota de alcance**: `check:versions` exige una sola versión solo a `SINGLETONS` y a las dependencias directas, no a toda la dependencia transitiva.
- **Resultado esperado**: (1) sale 0 sin `invalid` ni `UNMET`; (2) sale 0 e imprime `OK`; (3) no imprime nada; (4) sale 0 e incluye casos de `^`, de `zod` duplicado y uno correcto.

### PP-PLAT-13 — Columna «Exacta» rellena (CA-PLAT-10, #4)

- **Cubre**: CA-PLAT-10
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md`
  2. `npm run test:stack:run -- grep -c "se anota en SP-04" specs/plataforma/stack.md`
  3. `npm run test:stack:run -- ls scripts/spike/sp-01.sh scripts/spike/sp-02.sh scripts/spike/sp-03.sh scripts/spike/sp-04.sh scripts/spike/sp-05.sh scripts/spike/sp-06.sh`
  4. `npm run test:stack:run -- grep -cE "^\| R-SP-0[1-6] \| OK \|" specs/plataforma/stack.md`
- **Resultado esperado**: (1) `0`; (2) `0`; (3) sale 0 y lista los seis; (4) `6`.

### PP-PLAT-14 — Spike ejecutable y aislamiento de pruebas (CA-PLAT-10, #4)

- **Cubre**: CA-PLAT-10
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- sh scripts/spike/sp-04.sh`
  2. `npm run test:stack:run -- sh scripts/spike/sp-06.sh`
  3. `npm run test:stack:run -- env -u PROD_DB_PROBE_URL sh scripts/spike/sp-04.sh`
  4. `npm run test:stack:run -- env PROD_DB_PROBE_URL=postgres://usuario_distinto:ficticia@shared-postgres:5432/ficticia sh scripts/spike/sp-04.sh`
- **Resultado esperado**: (1) sale 0, imprime `permission denied`, `AccessDenied` e `ISOLATION OK`; (2) sale 0 e imprime `OK: objeto recuperado idéntico`, con el bucket configurado en `.env`; (3) sale distinto de 0 y el mensaje nombra `PROD_DB_PROBE_URL`; (4) sale distinto de 0 con `PROD_DB_PROBE_URL debe usar el mismo usuario que DATABASE_URL`. SP-01..03 quedan cubiertos por PP-PLAT-12 y 15; SP-05 (usa `docker stats`) por la fila `R-SP-05` de PP-PLAT-13.

### PP-PLAT-15 — Lint, typecheck, tests y build (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run lint`; `npm run test:stack:run -- npm run typecheck`; `npm run test:stack:run -- npm test`; `npm run test:stack:run -- npm run test:integration`; `npm run test:stack:run -- npm run build`
- **Resultado esperado**: los cinco salen 0. `npm test` ejecuta el proyecto `unit` (incluye `apps/server/src/health.test.ts`) sin BD. `npm run test:integration` ejecuta `packages/db/src/client.test.ts` (consulta real a PostgreSQL de `gvinfra`) y el resumen de Vitest lo muestra como **pasado**, no omitido (`skipped` = 0).

### PP-PLAT-16 — Design tokens en un único sitio (RF-PLAT-13, #4)

- **Cubre**: CA-PLAT-11 (sistema visual del esqueleto)
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- grep -rnE "#[0-9a-fA-F]{6}" apps/web/src --include=*.css --include=*.ts --include=*.tsx --exclude=tokens.css`
  2. `npm run test:stack:run -- grep -cE -- "--color-(ink|nav|primary|accent|danger|surface|line|text|muted|success-soft):|--font-(serif|sans):" apps/web/src/styles/tokens.css`
- **Resultado esperado**: (1) no imprime nada (salida 1 de `grep`); (2) `12`.

### PP-PLAT-17 — Arranque con `shared-postgres` y `garage` de `gvinfra` (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático / curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health` (se ejecuta dentro de `tests`: `aeris-web` solo se resuelve en la red privada del stack, #6)
  2. `npm run test:stack:run -- curl -fsSI http://aeris-web:3000/` y `npm run test:stack:run -- curl -fsS http://aeris-web:3000/`
  3. `npm run test:stack:run -- npx playwright test` (usa `playwright.config.ts` y `e2e/smoke.spec.ts` de la raíz, con `baseURL` = `APP_URL`)
  4. `npm run test:stack:run -- grep -nE "^  [a-z-]+:" docker-compose.test.yml docker-compose.yml`
  5. `npm run test:stack:run -- grep -n "external: true" docker-compose.yml docker-compose.test.yml`
- **Resultado esperado**: (1) `{"status":"ok","db":"up","storage":"up"}`; (2) HTML con `<title>AERIS</title>` y la cabecera `X-Robots-Tag: noindex, nofollow`; (3) sale 0 (smoke: `/` y `/api/health`); (4) en el de pruebas los servicios son solo `web`, `mailpit`, `tests` y `backup` (#32), y la única red externa es `gvinfra` (se admiten las claves de red `default` y `gvinfra`); en el otro solo `app` y `gvinfra`; en ninguno `postgres`, `garage` ni `minio`; (5) una línea por fichero.

### PP-PLAT-18 — Workflow de CI (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático (estático)
- **Pasos**:
  1. `npm run test:stack:run -- sh -c 'for s in "npm ci" "check:specs" "check:versions" "npm run lint" "npm run typecheck" "npm test" "test:integration" "npm run build" "test:stack:up" "test:stack:down" "ionos-l1-test" "environment: ionosL1" "load-env.sh" "config -q" "playwright test" "rm -f .env"; do grep -q -- "$s" scripts/ci/ci.yml || echo FALTA "$s"; done'`
  2. `npm run test:stack:run -- sh -c 'grep -E "uses:" scripts/ci/ci.yml | grep -vE "uses: [^@]+@(v[0-9]+\.[0-9]+\.[0-9]+|[0-9a-f]{40})( |$)"'`
- **Resultado esperado**: (1) no imprime ninguna línea `FALTA`; (2) no imprime nada.

### PP-PLAT-19 — `.env` del entorno de pruebas y guarda (CA-PLAT-12, #4)

- **Cubre**: CA-PLAT-12
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run scripts/test-stack.test.ts`
  2. `npm run test:stack:run -- grep -n "env_file" -A1 docker-compose.test.yml`
  3. `npm run test:stack:run -- grep -rn "env\.test" docker-compose.test.yml scripts package.json`
  4. `npm run test:stack:run -- grep -rnE "aeris[_-]test" scripts apps/server/src packages/db/src .env.template docker-compose.test.yml`
  5. `npm run test:stack:run -- grep -nE "APP_URL|SMTP_URL" docker-compose.test.yml`
  6. `npm run test:stack:run -- sh -c 'echo "$APP_URL $SMTP_URL"'`
- **Resultado esperado**: (5) muestra dos veces (en `environment` de `web` y de `tests`, escritas en cada servicio) `APP_URL` con `http://aeris-web:3000` y `SMTP_URL` con `smtp://aeris-mailpit:1025`; (6) imprime `http://aeris-web:3000 smtp://aeris-mailpit:1025`, sea cual sea el valor del `.env`. (1) sale 0, sin omitidos, con los casos: sin `.env`; `DATABASE_URL` ausente o vacía; `S3_BUCKET` ausente o `""`; ambas solo en el shell (todos salen 1 sin llamar a Docker); y `.env` con nombres de BD y bucket arbitrarios, que llama a Docker; (2) `web` y `tests` usan `.env`; (3) y (4) no imprimen nada (salida 1 de `grep`).

### PP-PLAT-20 — Plantillas y ningún `.env` real (CA-PLAT-13, #4)

- **Cubre**: CA-PLAT-13
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run scripts/env-templates.test.ts`
  2. `npm run test:stack:run -- sh -c 'ls -A | grep "^\.env"'`
  3. `git log --oneline origin/main..HEAD -- .env`
  4. `npm run test:stack:run -- grep -n "shared-postgres" .env.template`
- **Resultado esperado**: (1) sale 0; (2) solo `.env.example` y `.env.template` (ningún `.env` en la imagen); (3) no imprime nada; (4) la línea `DATABASE_URL` es `postgres://<usuario>:<contraseña>@shared-postgres:5432/<base de datos del entorno>` (sin nombre fijo). Que las plantillas no lleven secretos reales: los valores sensibles son marcadores `<…>` (se revisa con `Read`).

### PP-PLAT-21 — Fichero de despliegue (CA-PLAT-14, #4)

- **Cubre**: CA-PLAT-14
- **Tipo**: automático (estático)
- **Pasos**: `npm run test:stack:run -- cat docker-compose.prod.yml`
- **Resultado esperado**: el fichero existe y define solo los servicios `app` y `backup` (#32), ambos con `restart: unless-stopped`; un único puerto publicado, el de `app`, `127.0.0.1:${HOST_PORT:-3000}:3000` (solo loopback); sin `postgres`, `garage` ni claves `name:`/`!reset`. La validación con `docker compose config` es manual (abajo).

### PP-PLAT-22 — PostgreSQL 18 y versiones anotadas (CA-PLAT-15, #4)

- **Cubre**: CA-PLAT-15
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm run test:integration`
  2. `npm run test:stack:run -- grep -nE "^\| (PostgreSQL|Garage)" specs/plataforma/stack.md`
  3. `npm run test:stack:run -- grep -nE "PostgreSQL 17|^\| PostgreSQL \| 17 " specs/plataforma/stack.md specs/plataforma/design.md specs/plataforma/data-model.md`
- **Resultado esperado**: (1) sale 0, sin omitidos, con dos tests pasados en `packages/db/src/client.test.ts`, uno de ellos el que exige la versión mayor 18; (2) la fila de PostgreSQL contiene `18.7` y la de Garage `2.5.0`; (3) no imprime ninguna línea (salida 1 de `grep`).

### PP-PLAT-23 — Herramientas de copia 18 o superior (CA-PLAT-16, #4)

- **Cubre**: CA-PLAT-16
- **Tipo**: automático (#32)
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/src/backup/backup.test.ts`
  2. `npm run test:stack:run -- pg_dump --version`
  3. `npm run test:stack:run -- pg_restore --version`
- **Resultado esperado**: (1) sale 0, sin omitidos, con los casos: con un `pg_dump` falso 17 en el `PATH`, `runBackup` falla con `se exige 18 o superior` sin escribir en el destino; con un `pg_restore` falso 17, `runRestore` falla igual antes de descargar; (2) y (3) imprimen versión 18.

### PP-PLAT-24 — Migración de un esquema vacío (CA-PLAT-17, #6)

- **Cubre**: CA-PLAT-17
- **Tipo**: automático
- **Precondiciones**: stack levantado (la aplicación ya ha migrado el esquema de la ejecución).
- **Pasos**:
  1. `npm run test:stack:run -- npm run db:migrate`
  2. `npm run test:stack:run -- npx vitest run packages/db/src/schema.int.test.ts`
- **Resultado esperado**: (1) sale 0 e imprime `OK: …` (segunda aplicación sin cambios); (2) sale 0, sin omitidos: en un esquema nuevo existen exactamente las tablas de las secciones «Entidades» y «Datos privados» de `data-model.md` más `__drizzle_migrations`.

### PP-PLAT-25 — Migraciones sin cambios pendientes ni `public.` (CA-PLAT-17, #6)

- **Cubre**: CA-PLAT-17
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm run db:check`
  2. `npm run test:stack:run -- npx vitest run packages/db/src/migrations.test.ts`
  3. `npm run test:stack:run -- grep -rnE "\"public\"\.|citext|CREATE EXTENSION" packages/db/migrations --include=*.sql`
  4. `npm run test:stack:run -- ls packages/db/migrations`
- **Resultado esperado**: (1) sale 0 e imprime `Sin cambios`; (2) sale 0; (3) no imprime nada (salida 1); (4) `0000_init.sql`, `0001_min_admin.sql`, `0002_*.sql`, `0003_courses_data.sql`, `0004_*.sql` y `meta` (#13; las piezas posteriores añaden las suyas).

### PP-PLAT-26 — `hospital_id` y aislamiento entre hospitales (CA-PLAT-18, #6)

- **Cubre**: CA-PLAT-18
- **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/db/src/isolation-hospital.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos. Comprueba sobre el catálogo que las tablas sin `hospital_id NOT NULL` son solo `account`, `audit_event`, `hospital`, `magic_link`, `platform_role_assignment`, `rate_limit`, `session` y `__drizzle_migrations`; que toda FK entre dos tablas con `hospital_id NOT NULL` lo incluye; y que enlazar con otro hospital (`module_resident`, `question_version`, `question_confirmation`, `attempt_item`, `question_answer` y, desde #13, `enrollment` e `invitation_course`) falla con `23503`, igual que un `module_course` con un curso de otro itinerario. Las tablas nuevas `itinerary`, `course`, `enrollment` e `invitation_course` llevan `hospital_id NOT NULL`.

### PP-PLAT-27 — Hospital sin administrador (CA-PLAT-19, #6)

- **Cubre**: CA-PLAT-19
- **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.trigger.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos, con los casos: `UPDATE` de estado y de rol y `DELETE` del único admin fallan al confirmar (`23514`, `hospital_min_admin`); insertar un hospital activo sin admin y reactivar uno archivado sin admin fallan; con dos admins, dos transacciones concurrentes que suspenden cada una a uno: confirma exactamente una (20 repeticiones); archivar, y borrar un hospital con sus membresías en la misma transacción, se permiten.

### PP-PLAT-28 — Seed de pruebas idempotente (CA-PLAT-20, #6)

- **Cubre**: CA-PLAT-20
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm run db:seed:test`
  2. `npm run test:stack:run -- npm run db:seed:test`
  3. `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
  4. `npm run test:stack:run -- env NODE_ENV=production npm run db:seed:test`
- **Resultado esperado**: (1) y (2) salen 0; (3) sale 0, sin omitidos: en un esquema temporal ejecuta el seed dos veces con los mismos recuentos, no sobrescribe una fila modificada entre ambas, y hay 2 hospitales, los administradores, tutor, R1–R5, `multi@aeris.example` en ambos, `plataforma@aeris.example` sin membresía, 7 módulos (solo «Urgencias básico» publicado), 12 preguntas (3 por tema), 4 referencias y 2 casos publicados; (4) sale distinto de 0.

### PP-PLAT-29 — Seed de producción en los ficheros de `runtime` (CA-PLAT-21, #6)

- **Cubre**: CA-PLAT-21
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/seed-once.int.test.ts`
  2. `npm run test:stack:run -- sh -c 'ls $AERIS_RUNTIME_DIR/packages/db/dist/cli/seed.js'`
  3. `npm run test:stack:run -- sh -c 'test ! -e $AERIS_RUNTIME_DIR/packages/db/dist/testing && test ! -e $AERIS_RUNTIME_DIR/node_modules/tsx'`
- **Resultado esperado**: (1) sale 0, sin omitidos: ejecutando `node` sobre `AERIS_RUNTIME_DIR` en un esquema temporal migrado se crean solo 1 hospital (`valme`), sus cuentas y membresías `admin` y la cuenta de plataforma, y ninguna fila en `module` ni `question`; una segunda ejecución con otros valores no crea nada; sin `SEED_HOSPITAL_ADMINS` en un esquema vacío sale 1 con `Falta SEED_HOSPITAL_ADMINS` y no escribe nada; (2) sale 0; (3) sale 0 (ni seed de pruebas ni `tsx` en `runtime`).

### PP-PLAT-30 — Dos ejecuciones con migraciones distintas (CA-PLAT-22, #6)

- **Cubre**: CA-PLAT-22
- **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/isolation-runs.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos: dos `runMigrations` simultáneos en dos esquemas `t_…`, uno con una migración adicional, dejan cada tabla, función, disparador y `__drizzle_migrations` en su esquema; la tabla adicional existe solo en uno; una fila escrita en uno no se ve en el otro; el disparador actúa en cada esquema; tras borrarlos no queda ninguno de los dos en `pg_namespace`; `drop-schema` rechaza `public`.

### PP-PLAT-31 — Stack con esquema y alias propios (CA-PLAT-22, #6)

- **Cubre**: CA-PLAT-22
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run scripts/test-stack.test.ts`
  2. `npm run test:stack:run -- sh -c 'echo "$DB_SCHEMA" | grep -E "^t_[0-9]{14}_[0-9a-f]{6}$"'`
  3. `npm run test:stack:run -- cat docker-compose.test.yml`
  4. `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
  5. `npm run test:stack:run -- curl -fsS http://aeris-mailpit:8025/api/v1/messages`
- **Resultado esperado**: (1) sale 0, con los casos (con `docker` falso): dos `up` en directorios distintos generan esquemas distintos; un segundo `up` borra el anterior antes de crear otro; `down` borra el esquema y el fichero; si el borrado falla, `down` sale 1 y conserva el fichero; `run` sin `up` sale 1; (2) sale 0 e imprime el esquema; (3) `web` y `tests` tienen `DB_SCHEMA` en `environment`; las redes de cada servicio son: `web`, `default` (con alias `aeris-web`) y `gvinfra`; `mailpit`, **solo** `default` (con alias `aeris-mailpit`), sin `gvinfra`; `tests`, `default` y `gvinfra`; `backup` (#32), sin `networks`, `env_file` ni `environment`; la única red externa es `gvinfra`; (4) `"status":"ok"`; (5) sale 0 y devuelve JSON.

### PP-PLAT-32 — Migración al arrancar (CA-PLAT-23, #6)

- **Cubre**: CA-PLAT-23
- **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/startup-migrations.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos, lanzando `node $AERIS_RUNTIME_DIR/apps/server/dist/index.js` sobre esquemas temporales: (a) con el bloqueo de migración tomado por el test, el puerto no responde; al soltarlo, `/api/health` da 200 y las tablas existen; (b) con una tabla `hospital` creada de antemano por el test, el proceso sale distinto de 0 y nunca abre el puerto; en el esquema solo quedan esa `hospital` y `__drizzle_migrations`, vacía (el migrador la crea antes de abrir la transacción).

### PP-PLAT-33 — Lint, tipos y pruebas con las piezas nuevas (RF-PLAT-23..27, #6)

- **Cubre**: regresión de CA-PLAT-17..23
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run lint`; `npm run test:stack:run -- npm run typecheck`; `npm run test:stack:run -- npm test`; `npm run test:stack:run -- npm run test:integration`; `npm run test:stack:run -- npm run check:versions`
- **Resultado esperado**: los cinco salen 0; `test:integration` sin omitidos.

### PP-PLAT-34 — `CLAUDE.md` actualizado (CA-PLAT-24, #21)

- **Cubre**: CA-PLAT-24
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- grep -niE "exactamente dos|Por decidir con el usuario|todavía no es un repositorio|inicializarlo" CLAUDE.md`
  2. `npm run test:stack:run -- sh -c 'for k in "## Modo producción" "Google y LinkedIn" "no hay registro público" "Mínimo un administrador activo por hospital" "## Stack y comandos" "El repositorio está en GitHub"; do grep -q -- "$k" CLAUDE.md || echo FALTA "$k"; done'`
- **Resultado esperado**: (1) no imprime nada (salida 1 de `grep`); (2) sale 0 sin ninguna línea `FALTA`.

### PP-PLAT-35 — Comandos de `CLAUDE.md` en `package.json` (CA-PLAT-25, #21)

- **Cubre**: CA-PLAT-25
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- node -e 'const s=require("./package.json").scripts;const t=require("fs").readFileSync("CLAUDE.md","utf8");const n=[...t.matchAll(/npm run ([a-z0-9:_-]+)/g)].map(m=>m[1]);if(t.includes("npm test"))n.push("test");const bad=n.filter(x=>!s[x]);const npx=t.match(/npx /g);console.log("citados",n.length,"faltan",bad.join(","),"npx",npx?npx.length:0);process.exit(bad.length||npx||n.length<15?1:0)'`
- **Resultado esperado**: sale 0; imprime `citados <n>` con n ≥ 15, `faltan` vacío y `npx 0`.

### PP-PLAT-36 — Decisiones en `requisites.md` §6 (CA-PLAT-26, #21)

- **Cubre**: CA-PLAT-26
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- sh -c 'for k in "Fin del piloto" "modo producción" "Google y LinkedIn" "No se restringen correos" "No hay registro público" "se crea el usuario" "le asigna el alias" "primer acceso" "panel de cada curso" "Página de condiciones en HTML" "no son prioritarias"; do grep "^| 2026-12-30 |.*| Responsable del proyecto |" requisites.md | grep -q -- "$k" || echo FALTA "$k"; done'`
  2. `npm run test:stack:run -- grep -n "^| 2026-12.*Mínimo un administrador activo por hospital" requisites.md`
  3. `git diff origin/main...HEAD -- requisites.md`
- **Resultado esperado**: (1) sale 0 sin ninguna línea `FALTA`; (2) sale 0 con una línea; (3) solo añade filas a la tabla de §6 (ninguna línea eliminada).

### PP-PLAT-37 — Specs de plataforma sin piloto y pendientes de producción (CA-PLAT-27, #21)

- **Cubre**: CA-PLAT-27 (y CA-PLAT-06)
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- sh -c 'for f in specs/plataforma/README.md specs/plataforma/design.md specs/plataforma/stack.md specs/plataforma/data-model.md specs/plataforma/lines.md; do sed "/^## Historial de cambios/,\$d" $f | grep -i "piloto" | grep -viE "sustituid|«el piloto»|sin piloto|fin del piloto|no hay piloto|Fuera del piloto»" | sed "s|^|$f: |"; done'`
  2. `npm run test:stack:run -- sh -c 'sed -n "/^## Producción/,/^## .CLAUDE.md/p" specs/plataforma/design.md | grep -E "^\| (Copias de seguridad|CI en las PR|RGPD)"'`
  3. `npm run test:stack:run -- grep -nE "^\| Terceros de acceso: (Google|LinkedIn) .*Validación del DPD pendiente" specs/plataforma/design.md`
  4. `npm run test:stack:run -- grep -n "Pendiente sin priorizar\*\*" specs/plataforma/design.md`
- **Resultado esperado**: (1) no imprime nada (las únicas menciones que quedan son decisiones sustituidas, el fin del piloto y la constatación de que no hay piloto); (2) tres líneas; (3) dos líneas; (4) al menos una línea que nombra campana, Biblioteca, histórico de trimestres y exportación.

### PP-PLAT-38 — `check:specs` (CA-PLAT-28, #21)

- **Cubre**: CA-PLAT-28
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: sale 0 e imprime `OK: 17 módulos`.

### PP-PLAT-39 — Solo documentación (RF-PLAT-29, #21)

- **Cubre**: RF-PLAT-29
- **Tipo**: automático
- **Pasos**: `git diff --name-only origin/main...HEAD`
- **Resultado esperado**: solo aparecen `CLAUDE.md`, `requisites.md` y ficheros bajo `specs/` (ni código ni `aeris.md`, `Guia_modulos_AERIS.md`, `diseño/` u `original/`).

### PP-PLAT-40 — Copia cifrada con manifiesto (CA-PLAT-29, #32)

- **Cubre**: CA-PLAT-29, RF-PLAT-30
- **Tipo**: Vitest + BD + S3
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/backup.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos: la copia de un esquema temporal y un prefijo propio deja en el destino una carpeta `YYYYMMDDTHHmmssZ` con `db.dump.age`, `files.tar.age` y `manifest.json.age`; los tres empiezan por `age-encryption.org`; descifrados con la clave del test, los `sha256` coinciden y el manifiesto lista los objetos (con su prefijo) y los recuentos; con el bucket de origen inexistente, falla y no queda ningún `manifest.json.age` nuevo.

### PP-PLAT-41 — Configuración de copias (CA-PLAT-29, #32)

- **Cubre**: CA-PLAT-29, RF-PLAT-33
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- env BACKUP_DEST= npm run db:backup`
  2. `npm run test:stack:run -- env BACKUP_DEST=/tmp/copias BACKUP_AGE_RECIPIENT= npm run db:backup`
  3. `npm run test:stack:run -- env BACKUP_DEST=/tmp/copias BACKUP_AGE_IDENTITY_FILE= npm run db:restore`
  4. `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
  5. `npm run test:stack:run -- env NODE_ENV=production BACKUP_DEST=/tmp/copias npm run db:backup`
  6. `npm run test:stack:run -- env NODE_ENV=production BACKUP_DEST=backup npm run db:backup`
- **Resultado esperado**: (1) sale 1 con `ERROR: Falta BACKUP_DEST`; (2) sale 1 con `ERROR: Falta BACKUP_AGE_RECIPIENT`; (3) sale 1 con `ERROR: Falta BACKUP_AGE_IDENTITY_FILE`; (4) `"status":"ok"` (la aplicación no exige configuración de copias); (5) y (6) salen 1 con `ERROR: Valor no válido en BACKUP_DEST`. Ningún paso imprime URL ni claves.

### PP-PLAT-42 — Orden de copia de extremo a extremo (CA-PLAT-29, #32)

- **Cubre**: CA-PLAT-29
- **Tipo**: Vitest + BD + S3
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/backup.int.test.ts -t "CLI"`
- **Resultado esperado**: sale 0 con al menos un test pasado (los de otros nombres salen como omitidos por el filtro `-t`): lanza `node $AERIS_RUNTIME_DIR/apps/server/dist/backup/cli.js backup` con un esquema temporal y `BACKUP_DEST` en un directorio temporal; sale 0, imprime `OK: copia <fecha>, <n> ficheros, 0 caducadas borradas`, deja los tres ficheros `.age` y la salida no contiene la URL de la BD ni las claves S3.

### PP-PLAT-43 — Retención de 30 días (CA-PLAT-30, #32)

- **Cubre**: CA-PLAT-30, RF-PLAT-31
- **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/backup/backup.test.ts apps/server/test/backup.int.test.ts`
- **Resultado esperado**: sale 0, sin omitidos, con los casos: `expiredSnapshots` borra las de más de 30 días, conserva la de 30 justos y la recién hecha e ignora nombres ajenos; una copia correcta con una carpeta de 31 días y otra de 29 borra solo la primera; una copia fallida no borra ninguna.

### PP-PLAT-44 — Servicio `backup` e imagen (CA-PLAT-32, #32)

- **Cubre**: CA-PLAT-32
- **Tipo**: automático (estático y herramientas)
- **Precondiciones**: `test:stack:up` ha terminado bien: construye el servicio `backup` de `docker-compose.test.yml`, cuya etapa comprueba sus herramientas al construirse.
- **Pasos**:
  1. `npm run test:stack:run -- cat docker-compose.prod.yml`
  2. `npm run test:stack:run -- cat Dockerfile`
  3. `npm run test:stack:run -- grep -nE -A4 "^  backup:" docker-compose.test.yml`
  4. `npm run test:stack:run -- sh -c 'pg_dump --version && rclone version && age --version && ls $AERIS_RUNTIME_DIR/apps/server/dist/backup/cli.js'`
- **Resultado esperado**: (1) `backup` con `build.target: backup`, `env_file: .env`, `init: true`, `restart: unless-stopped`, red `gvinfra` y sin `ports`; `app.environment` deja en `""` `RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID` y `RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY`; (2) la etapa `backup-tools` no copia más que `install-tools.sh`; `backup` parte de ella, copia `/app` desde `runtime` y tiene un `RUN` que comprueba `pg_dump` y `pg_restore` 18, `rclone`, `age` y `cli.js`; `test` ejecuta el mismo script; (3) `target: backup`, sin `env_file`; (4) sale 0.

### PP-PLAT-45 — Lint, tipos y pruebas (CA-PLAT-29..32, #32)

- **Cubre**: regresión
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run lint`; `npm run test:stack:run -- npm run typecheck`; `npm run test:stack:run -- npm test`; `npm run test:stack:run -- npm run test:integration`; `npm run test:stack:run -- npm run build`; `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: todos salen 0, sin omitidos.

## Comprobaciones manuales

- (#32) El programador construye la etapa `backup` (`docker build --target backup .`) y comprueba `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q`; lo anota en la PR.
- (#32) Tras fusionar, el responsable configura destino, clave y `cron`, ejecuta una copia real y **una restauración real** en una BD y un bucket realmente vacíos (design §Operación, incluido el esquema `public`), comprueba que el correo del `cron` llega ante un fallo y que puede leer un justificante con la copia de `FILE_ENC_KEY` cuando existan.
- (#21) El responsable lee el `CLAUDE.md` nuevo y las filas de `requisites.md` §6 y confirma que recogen sus decisiones.
- (#6) Dos stacks a la vez en el mismo servidor (dos *worktrees* con `COMPOSE_PROJECT_NAME` distinto, uno con una migración de más): ambos pasan `test:integration` y, tras los dos `down`, no queda ninguno de sus esquemas `t_…`. Lo ejecuta el programador y lo anota en la PR.
- (#6) **Antes de fusionar** (fusionar despliega y la aplicación migra al arrancar; sin permisos, producción queda caída): el responsable concede al usuario de producción `CREATE` sobre su BD y, si no es el propietario, `USAGE, CREATE` sobre `public`. La PR lo avisa en su descripción. Después del despliegue: ejecutar una vez, en el servidor, `docker exec -e SEED_HOSPITAL_ADMINS=<correos> aeris-prod-app-1 npm run db:seed`.
- PostgreSQL de producción es la versión 18 (`SHOW server_version` en la BD de producción, por el responsable) y el host de copias tiene `pg_dump` y `pg_restore` 18 o superior.
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q` sale 0 (lo ejecuta el programador y lo anota en la PR).
- **Después de fusionar**: copiar `scripts/ci/ci.yml` a `.github/workflows/ci.yml` en `main` y ver la CI en verde (confirma las versiones de las acciones).
- `docker compose -f docker-compose.test.yml config --services` lista solo `web`, `mailpit`, `tests` y `backup` (#32) (lo ejecuta el programador y lo anota en la PR).
- Revisión de contenido de `stack.md` por el arquitecto (elección de librerías).
- Validación del RGPD (hipótesis de Q6) con el DPD del Servicio.

## Limpieza

Ninguna a mano: `test:stack:down` (workflow) borra el esquema de la ejecución; los tests borran los esquemas temporales que crean.

## Historial de cambios

- 2026-12-30 — 0f, revisión del arquitecto: PP-PLAT-07 sin configuración externa, PP-PLAT-17, 31, 40, 41, 44 y 45 ajustados (#32)
- 2026-12-30 — 0f: PP-PLAT-07 y 23 pasan a ejecutables, PP-PLAT-21 admite `backup`, nuevos PP-PLAT-40..45 (CA-PLAT-29..32) (#32)
- 2026-12-30 — Revisión del arquitecto: comandos ejecutables para la regresión de PP-PLAT-03 y PP-PLAT-37 sin la exclusión `aviso` (#21)
- 2026-12-30 — PP-PLAT-34..39 (CA-PLAT-24..28, RF-PLAT-29); retirado PP-PLAT-06 (#21)
- 2026-12-29 — PP-PLAT-01, 03, 11, 25 y 26 ajustados a inscripciones y migraciones `0002`–`0004` (#13)
- 2026-12-29 — Revisión del arquitecto: PP-PLAT-32 (b), PP-PLAT-31 (redes por servicio), PP-PLAT-14 en la regresión y permisos de producción antes de fusionar (#6)
- 2026-12-29 — PP-PLAT-24..33 (CA-PLAT-17..23); URL `aeris-web`/`aeris-mailpit` en PP-PLAT-17 y 19; PP-PLAT-07 pasa a 0f (#6)
- 2026-12-29 — PP-PLAT-21: producción publica el puerto solo en loopback, para el nginx del host
- 2026-12-29 — Revisión del arquitecto: reconstruir el stack tras editar ficheros; PP-PLAT-07 comprueba también `pg_restore` 17 (#4)
- 2026-12-29 — PostgreSQL 18: PP-PLAT-22 y 23 (CA-PLAT-15 y 16); PP-PLAT-07 exige `pg_dump`/`pg_restore` 18 (#4)
- 2026-12-28 — Revisión del arquitecto: PP-PLAT-19 comprueba que `APP_URL` y `SMTP_URL` las fija el compose de pruebas (#4)
- 2026-12-28 — BD y bucket del `.env` del entorno: PP-PLAT-14 (usuario de la sonda), 19 (sin guarda de nombres) y 20 (plantilla) (#4)
- 2026-12-28 — Revisión del arquitecto: Playwright en la raíz (PP-PLAT-17), `playwright test` y `rm -f .env` (PP-PLAT-18), claves duplicadas (PP-PLAT-19), CI tras fusionar (#4)
- 2026-12-28 — Todos los casos de #4 se ejecutan con `test:stack:run`; `.env` en lugar de `.env.test`; PP-PLAT-19..21 (CA-PLAT-12..14) (#4)
- 2026-12-26 — Revisión del arquitecto en #4: `docker` falso en PP-PLAT-14, `test:integration` en PP-PLAT-15, `curl` dentro de `tests` en PP-PLAT-17, patrón de acciones en PP-PLAT-18, alcance en PP-PLAT-12 (#4)
- 2026-12-26 — PP-PLAT-11..18 para CA-PLAT-01, 02, 10 y 11 del esqueleto 0a-1 (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-25 — Casos documentales sin stack; PP-PLAT-02..04 reforzados; SP-01..06 y PP-PLAT-07 marcados no ejecutables (#2)
- 2026-12-26 — PP-PLAT-03/04/07 reforzados; PP-PLAT-09 (CA-PLAT-09) y PP-PLAT-10 (`gvinfra`) nuevos (#2)
- 2026-12-26 — Revisión del arquitecto: PP-PLAT-05 insensible a mayúsculas, PP-PLAT-02 comprueba la columna «Exacta», PP-PLAT-10 con aislamiento de pruebas (#2)

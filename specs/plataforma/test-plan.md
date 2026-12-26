# Plan de pruebas · Plataforma

Requisitos: [README](README.md) · Diseño: [design](design.md)

> Esta PR (#2) solo contiene `specs/`. Los casos PP-PLAT-01..06 y 08 son **documentales**: se ejecutan con `grep`, `ls` y `test -f` directamente en el repositorio, **sin stack** (sin `test:stack:*`, sin `package.json`).
>
> **No ejecutables en esta PR** (se marcan ⏭️ «no ejecutable en esta PR»; no cuentan como superado ni como fallo): SP-01..06 de [stack.md](stack.md) y PP-PLAT-07. Se ejecutan en L0a.

> **Issue #4 (0a-1)**: la PR del esqueleto añade los casos PP-PLAT-11..18, que **sí** son ejecutables con el stack (`npm run test:stack:up` lo hace el workflow). Los casos documentales PP-PLAT-01..06, 08..10 se pueden ejecutar igualmente en la rama de la PR. PP-PLAT-07 (restauración de copia) sigue sin ejecutarse: lo cubre la línea de ficheros/BD (0a-2 y siguientes), se marca ⏭️.

## Preparación

Ejecutar desde la raíz del repositorio, en la rama de la PR. Para PP-PLAT-11..18: `npm run test:stack:up` (lo hace el workflow) y comandos con `npm run test:stack:run -- <cmd>`. Los casos documentales no necesitan el stack.

## Comprobaciones generales

### PP-PLAT-G1 — Estructura de `specs/`

- **Pasos**: `ls specs specs/plataforma specs/_template`
- **Resultado esperado**: existen `specs/README.md`, `specs/plataforma/{README,design,test-plan,stack,data-model,lines}.md` y `specs/_template/{README,design,test-plan}.md`.

## Casos

### PP-PLAT-01 — Un design y un test-plan por módulo (CA-PLAT-01)

- **Cubre**: CA-PLAT-01
- **Tipo**: documental
- **Pasos**: `for d in plataforma hospitals rules-engine files layout auth profiles landing modules question-bank library practice clinical-cases tracking achievements ranking; do for f in README design test-plan; do test -f specs/$d/$f.md || echo FALTA $d/$f; done; done`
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
- **Resultado esperado**: (1) un número ≥ 10; (2) exactamente `9` (cabecera + separador + 7 invariantes: mínimo un administrador, ranking, alias por hospital, cuenta global, simulacros/casos/vista, una realización por membresía, práctica privada frente a la plataforma); (3) no imprime nada (ningún resto del modelo antiguo fuera de menciones de retirada); (4) un número ≥ 10.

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

### PP-PLAT-06 — Demo del piloto y exclusiones (CA-PLAT-06)

- **Cubre**: CA-PLAT-06
- **Tipo**: documental
- **Pasos**: `grep -n "Fuera del piloto" specs/plataforma/design.md`
- **Resultado esperado**: la sección menciona campana, Biblioteca con ficheros e histórico.

### PP-PLAT-07 — Restauración de copia (RF-PLAT-03)

- **Cubre**: RF-PLAT-03
- **Tipo**: ejecución
- **Estado en esta PR**: ⏭️ no ejecutable en esta PR (necesita código; se ejecuta en L0a).
- **Pasos (en L0a)**: `npm run test:stack:run -- npm run test:backup` (carga el seed en `aeris_test`; hace `pg_dump` y `rclone sync` del bucket `aeris-test`; restaura en una BD vacía y un bucket vacío; compara recuentos de `membership` y `question_confirmation` y las sumas de comprobación de los objetos).
- **Resultado esperado**: salida 0, recuentos iguales y mismos objetos.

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
- **Resultado esperado**: (1) sale 0 e imprime `OK: 16 módulos`; (2) sale 0 y el test incluye un caso con un módulo al que le falta un fichero (imprime `FALTA`, devuelve lista no vacía).

### PP-PLAT-12 — Versiones exactas y una sola versión (CA-PLAT-02, #4)

- **Cubre**: CA-PLAT-02
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- npm ls --all`
  2. `npm run test:stack:run -- npm run check:versions`
  3. `grep -nE '"[^"]+": *"[\^~]' package.json apps/server/package.json apps/web/package.json packages/shared/package.json packages/db/package.json`
  4. `npm run test:stack:run -- npx vitest run scripts/check-versions.test.ts`
- **Nota de alcance**: `check:versions` exige una sola versión solo a `SINGLETONS` y a las dependencias directas, no a toda la dependencia transitiva.
- **Resultado esperado**: (1) sale 0 sin `invalid` ni `UNMET`; (2) sale 0 e imprime `OK`; (3) no imprime nada; (4) sale 0 e incluye casos de `^`, de `zod` duplicado y uno correcto.

### PP-PLAT-13 — Columna «Exacta» rellena (CA-PLAT-10, #4)

- **Cubre**: CA-PLAT-10
- **Tipo**: automático
- **Pasos**:
  1. `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md`
  2. `grep -c "se anota en SP-04" specs/plataforma/stack.md`
  3. `test -f scripts/spike/sp-01.sh && test -f scripts/spike/sp-02.sh && test -f scripts/spike/sp-03.sh && test -f scripts/spike/sp-04.sh && test -f scripts/spike/sp-05.sh && test -f scripts/spike/sp-06.sh && echo OK`
- **Resultado esperado**: (1) `0`; (2) `0`; (3) `OK`.

### PP-PLAT-14 — Spike SP-01..06 y aislamiento de pruebas (CA-PLAT-10, #4)

- **Cubre**: CA-PLAT-10
- **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- bash scripts/spike/sp-01.sh`, y lo mismo con `sp-02.sh`, `sp-03.sh`, `sp-04.sh`, `sp-06.sh`
  2. `npm run test:stack:run -- bash scripts/spike/sp-05.sh`
  3. Crear un `docker` falso: `d=$(mktemp -d); printf '#!/bin/sh\ntouch %s/llamado\nexit 99\n' "$d" > "$d/docker"; chmod +x "$d/docker"` y ejecutar `PATH="$d:$PATH" DATABASE_URL=postgres://u:p@postgres:5432/aeris S3_BUCKET=aeris-test bash scripts/test-stack.sh up; echo "salida=$?"; test ! -e "$d/llamado" && echo SIN_DOCKER`
  4. Lo mismo con `PATH="$d:$PATH" DATABASE_URL=postgres://u:p@postgres:5432/aeris_test S3_BUCKET=aeris bash scripts/test-stack.sh up; echo "salida=$?"; test ! -e "$d/llamado" && echo SIN_DOCKER` (reutiliza el mismo `$d`; borrar `llamado` antes si existe)
  5. `env -u PROD_DB_PROBE_URL bash scripts/spike/sp-04.sh; echo "salida=$?"`
- **Resultado esperado**: (1) cada uno sale 0; el de `sp-04.sh` imprime `permission denied` (psql con el rol de pruebas contra la BD de producción) y `AccessDenied` (bucket de producción con las claves de pruebas) y termina con `ISOLATION OK`; (2) sale 0 e imprime RSS de la app ≤ 150 MB (si no se puede medir en el runner, ⏭️ con el motivo); (3) y (4) imprimen el mensaje de guarda, `salida=1` y `SIN_DOCKER` (el `docker` falso, que saldría con 99, no se ha llamado); (5) imprime `salida` distinto de 0 con un mensaje que nombra `PROD_DB_PROBE_URL` (no se salta en silencio).

### PP-PLAT-15 — Lint, typecheck, tests y build (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npm run lint`; `npm run test:stack:run -- npm run typecheck`; `npm run test:stack:run -- npm test`; `npm run test:stack:run -- npm run test:integration`; `npm run test:stack:run -- npm run build`
- **Resultado esperado**: los cinco salen 0. `npm test` ejecuta el proyecto `unit` (incluye `apps/server/src/health.test.ts`) sin BD. `npm run test:integration` ejecuta `packages/db/src/client.test.ts` (consulta real a PostgreSQL de `gvinfra`) y el resumen de Vitest lo muestra como **pasado**, no omitido (`skipped` = 0).

### PP-PLAT-16 — Design tokens en un único sitio (RF-PLAT-13, #4)

- **Cubre**: CA-PLAT-11 (sistema visual del esqueleto)
- **Tipo**: automático
- **Pasos**:
  1. `grep -rnE '#[0-9a-fA-F]{6}\b' apps/web/src --include=*.css --include=*.ts --include=*.tsx | grep -v 'styles/tokens.css'`
  2. `grep -cE -- '--color-(ink|nav|primary|accent|danger|surface|line|text|muted|success-soft)|--font-(serif|sans)' apps/web/src/styles/tokens.css`
- **Resultado esperado**: (1) no imprime nada; (2) `12`.

### PP-PLAT-17 — Arranque con `postgres` y `garage` de `gvinfra` (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático / curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -fsS http://web:3000/api/health` (se ejecuta dentro de `tests`: `web` solo se resuelve en la red `gvinfra`)
  2. `npm run test:stack:run -- curl -fsSI http://web:3000/` y `npm run test:stack:run -- curl -fsS http://web:3000/`
  3. `npm run test:stack:run -- npx playwright test`
  4. `docker compose -f docker-compose.test.yml config --services`
  5. `docker compose -f docker-compose.yml config --services`
  6. `grep -nE "^\s+(postgres|garage|minio):" docker-compose.yml docker-compose.test.yml`
  7. `grep -n "external: true" docker-compose.yml docker-compose.test.yml`
- **Resultado esperado**: (1) `{"status":"ok","db":"up","storage":"up"}`; (2) HTML con `AERIS` y la cabecera `X-Robots-Tag: noindex, nofollow` (comprobar con `curl -sI`); (3) sale 0 (smoke: `/` y `/api/health`); (4) `web`, `mailpit`, `tests`; (5) `app` (y `caddy` solo si se decidió) sin `postgres`, `garage` ni `minio`; (6) no imprime nada; (7) una línea por fichero (red `gvinfra`).

### PP-PLAT-18 — Workflow de CI (CA-PLAT-11, #4)

- **Cubre**: CA-PLAT-11
- **Tipo**: automático (estático)
- **Pasos**: `for s in "npm ci" "check:specs" "check:versions" "npm run lint" "npm run typecheck" "npm test" "test:integration" "npm run build" "test:stack:up" "test:stack:down" "ionos-l1-test"; do grep -q -- "$s" .github/workflows/ci.yml || echo FALTA "$s"; done` y `grep -E "uses:" .github/workflows/ci.yml | grep -vE "uses: [^@]+@(v[0-9]+\.[0-9]+\.[0-9]+|[0-9a-f]{40})( |$)"`
- **Resultado esperado**: no imprime ninguna línea `FALTA`; la segunda orden no imprime nada (toda acción va fijada a `@vX.Y.Z` o SHA de 40 caracteres; `@v4`, `@main` y `@master` aparecerían). Que la CI esté en verde en la propia PR lo comprueba el arquitecto en la etapa `merge`.

## Comprobaciones manuales

- Que la CI del PR (`ci.yml`) está en verde y el runner llega a `gvinfra`.
- Revisión de contenido de `stack.md` por el arquitecto (elección de librerías).
- Validación del RGPD (hipótesis de Q6) con el DPD del Servicio.

## Limpieza

Ninguna.

## Historial de cambios

- 2026-12-26 — Revisión del arquitecto en #4: `docker` falso en PP-PLAT-14, `test:integration` en PP-PLAT-15, `curl` dentro de `tests` en PP-PLAT-17, patrón de acciones en PP-PLAT-18, alcance en PP-PLAT-12 (#4)
- 2026-12-26 — PP-PLAT-11..18 para CA-PLAT-01, 02, 10 y 11 del esqueleto 0a-1 (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-25 — Casos documentales sin stack; PP-PLAT-02..04 reforzados; SP-01..06 y PP-PLAT-07 marcados no ejecutables (#2)
- 2026-12-26 — PP-PLAT-03/04/07 reforzados; PP-PLAT-09 (CA-PLAT-09) y PP-PLAT-10 (`gvinfra`) nuevos (#2)
- 2026-12-26 — Revisión del arquitecto: PP-PLAT-05 insensible a mayúsculas, PP-PLAT-02 comprueba la columna «Exacta», PP-PLAT-10 con aislamiento de pruebas (#2)

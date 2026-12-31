# Plataforma (`PLAT`)

Estado: borrador
Origen: issue #2, padre #1; paso a producción en #21, padre #18. Fuentes: `requisites.md`, `aeris.md`, `CLAUDE.md`.
Depende de: ninguno

## Objetivo

Definir el diseño técnico global de AERIS (21 módulos, multi-hospital) antes de escribir código: stack, arquitectura, modelo de datos, permisos, fechas, RGPD y líneas de implementación paralelas.

## Decisiones del responsable (propuesta de texto para `requisites.md` §6)

| Fecha | Decisión | Afecta a | Decidido por |
| --- | --- | --- | --- |
| 2026-12 | Q1: aplicación en servidor de la UE con BD local; acceso por enlace mágico con lista de correos invitados; SSO más adelante (esto último, sustituido el 2026-12-30) | M02, PLAT | Responsable (#1) |
| 2026-12 | Q2: multi-hospital desde el inicio, con CRUD de hospitales; el seed incluye Valme | todos | Responsable (#1) |
| 2026-12 | Q3: ranking con 20 puntos repartidos por avance global del año (Σ hechas / Σ total de los obligatorios) | M16 | Responsable (#1) |
| 2026-12 | Q4: simulacro 0–10, sin penalización; nota = aciertos / total de preguntas del intento; en blanco no acierta | M08 | Responsable (#1) |
| 2026-12 | Q5: editar una pregunta crea versión nueva; la realización confirmada se conserva y cuenta | M07, M10 | Responsable (#1) |
| 2026-12 | Q6: copia diaria de BD y ficheros, 30 días; tras la baja datos 12 meses y luego anonimización; justificantes borrados al borrar el perfil (**hipótesis**, validar con el DPD) | RGPD | Responsable (#1) |
| 2026-12 | Q7: piloto = Urgencias básico (R1), 12 preguntas, 2 casos; fuera del primer alcance: campana, Biblioteca con ficheros, histórico de trimestres (sustituida el 2026-12-30: fin del piloto) | alcance | Responsable (#1) |
| 2026-12 | Q8: stack libre en TypeScript; moderno, frontend fluido, backend API robusto y ligero | PLAT | Responsable (#1) |
| 2026-12 | Q9: cuenta global única por correo; `membership` por hospital (rol, estado, curso, fecha, alias); la sesión lleva el hospital activo y se puede cambiar | M02, M17, M18, M12–M16 | Responsable (#1) |
| 2026-12 | Q10: RBAC con ámbito plataforma/hospital; rol de plataforma gestiona hospitales y no ve práctica privada; `PLATFORM_ADMIN_EMAILS` desaparece | M20, PLAT | Responsable (#1) |
| 2026-12 | Q11: mínimo un administrador activo por hospital (sustituye «exactamente dos»); un admin puede suspender a otro mientras quede uno activo | M17, HOS | Responsable (#1, #2) |
| 2026-12 | Q12: límite = inicio → 0 esperadas antes y el total desde ese día; una sola fecha → «sin ritmo»; el límite incluye el día completo (Madrid) | M13 | Responsable (#1) |
| 2026-12 | Q13: puntos sin redondear al calcular; 2 decimales al mostrar | M16 | Responsable (#1) |
| 2026-12 | Q14: pregunta retirada sale del total; sus confirmaciones se conservan y dejan de contar (numerador y denominador) | M07, M10, M12, M16 | Responsable (#1) |
| 2026-12 | Q15: alias único por hospital, sin distinguir mayúsculas | M17 | Responsable (#1) |
| 2026-12 | Q16: alias en todas las pantallas; correo y nombre real solo en Perfiles para administradores | M17 | Responsable (#1) |
| 2026-12 | Q17: el administrador corrige curso, fecha y rol de su hospital (no roles de plataforma); un logro devuelto se corrige y reenvía | M14, M17 | Responsable (#1) |
| 2026-12-26 | Ficheros en Garage (S3); PostgreSQL y Garage instalados en el servidor, **fuera del docker-compose del repo**, en la red Docker externa `gvinfra`, a la que se unen los contenedores del repo (también en pruebas) | M21, PLAT | Responsable (#2) |
| 2026-12-26 | Primera cuenta de plataforma por variable de un solo uso en `db:seed`; nota de simulacro congelada con las versiones usadas; el analista propone la redacción de `CLAUDE.md` | M20, M08 | Responsable (#2) |
| 2026-12-28 | Cada entorno tiene su base de datos y su bucket: desarrollo y pruebas usan siempre los configurados en `.env`, sin nombres fijos | PLAT, M21 | Responsable (#4) |
| 2026-12-29 | La base de datos es PostgreSQL 18 (la del servidor, 18.7), no la 17; Garage 2.5.0 | PLAT, M21 | Responsable (#4) |
| 2026-12-30 | El rol de plataforma consulta en solo lectura cualquier hospital activo (cambia Q10); la práctica privada sigue sin verla nadie | HOS, M20 | Responsable (#25) |
| 2026-12-30 | Fin del piloto: AERIS pasa a modo producción | alcance | Responsable (#18) |
| 2026-12-30 | SSO con Google y LinkedIn, ampliable a más proveedores, además del enlace por correo | M02 | Responsable (#18) |
| 2026-12-30 | No se restringen correos: el acceso depende de la invitación; no hay registro público. Al invitar se crea el usuario y quien invita asigna el alias; nombre, apellidos y alias se completan en el primer acceso y se pueden modificar | M02, M17, M18 | Responsable (#18) |
| 2026-12-30 | Invitaciones desde el panel de cada curso, con pendientes, aceptadas y alumnos del curso; página de condiciones en HTML | M02, `courses` | Responsable (#18) |
| 2026-12-30 | Las copias de seguridad no son prioritarias por ahora | PLAT | Responsable (#18) |

## Requisitos funcionales

- RF-PLAT-01 — [`stack.md`](stack.md) lista cada librería con módulo, versión y comprobación de compatibilidad; una sola versión por librería.
- RF-PLAT-02 — [`stack.md`](stack.md) define el spike de compatibilidad (SP-01..SP-06) como plan ejecutable; se ejecuta en el primer hijo de la línea Base.
- RF-PLAT-03 — [`design.md`](design.md) §Despliegue: procesos, consumo, copias, restauración, observabilidad y secretos.
- RF-PLAT-04 — [`data-model.md`](data-model.md): entidades multi-hospital, claves únicas, versionado, índices y datos privados.
- RF-PLAT-05 — [`design.md`](design.md) §Autenticación y §Permisos.
- RF-PLAT-06 — [`../hospitals/README.md`](../hospitals/README.md): CRUD de hospitales y reglas por hospital.
- RF-PLAT-07 — un `design.md` por carpeta de módulo, con lo que queda pendiente sin priorizar (#21).
- RF-PLAT-08 — un `test-plan.md` por carpeta, con al menos un caso por criterio de aceptación.
- RF-PLAT-09 — [`design.md`](design.md) §RGPD.
- RF-PLAT-10 — [`lines.md`](lines.md).
- RF-PLAT-11 — `CLAUDE.md` refleja las decisiones vigentes (modo producción, SSO, mínimo un administrador, stack, comandos y repositorio), y el propio `CLAUDE.md` es el texto vigente (#21).

### Esqueleto 0a-1 (issue #4)

- RF-PLAT-12 — Esqueleto del monorepo (`apps/server`, `apps/web`, `packages/shared`, `packages/db`) que compila, pasa lint, typecheck y tests; detalle en [`design.md`](design.md) §Esqueleto del monorepo (0a-1).
- RF-PLAT-13 — Design tokens (colores y tipografías de `requisites.md` §1.5) definidos en un único fichero, `apps/web/src/styles/tokens.css`; ningún componente usa colores literales.
- RF-PLAT-14 — Scripts de verificación `scripts/check-specs.ts` y `scripts/check-versions.ts` (`npm run check:specs`, `npm run check:versions`).
- RF-PLAT-15 — CI en GitHub Actions: lint, typecheck, tests, build y `test:stack` en cada PR.
- RF-PLAT-16 — `GET /api/health` y entorno `test:stack` (`web`, `mailpit`, `tests` y, desde #32, `backup`) unido a `gvinfra`, sin `postgres` ni `garage` en el compose del repo. El compose de pruebas fija `APP_URL` y `SMTP_URL` para que las pruebas se hagan contra la rama y no salga correo real (#4).
- RF-PLAT-17 — Spike SP-01..06 reproducible con scripts en `scripts/spike/`, con la columna «Exacta» de [`stack.md`](stack.md) rellena al terminar.

- RF-PLAT-18 — Configuración por un único `.env` no versionado: el pipeline lo copia desde `SOURCE_APP_PATH` de cada environment; plantillas versionadas `.env.template` (desarrollo y pruebas) y `.env.example` (producción). PostgreSQL es `shared-postgres` (#4).
- RF-PLAT-19 — La rama principal se puede desplegar con `deploy.yml`: existe `docker-compose.prod.yml` (#4).
- RF-PLAT-20 — Desarrollo y pruebas usan **siempre** la base de datos (`DATABASE_URL`) y el bucket (`S3_BUCKET`) configurados en el `.env` del entorno; ningún script, test ni plantilla exige un nombre concreto (#4).
- RF-PLAT-21 — PostgreSQL **18** como versión mayor en todos los entornos (probada la 18.7); no se exige la versión menor. [`stack.md`](stack.md) anota las versiones probadas de PostgreSQL y de Garage (2.5.0) (#4).
- RF-PLAT-22 — Las copias y restauraciones usan `pg_dump` y `pg_restore` de la versión 18 o superior (#4).

### Base de datos, aislamiento y seed 0a-2 (issue #6)

Detalle en [`design.md`](design.md) §Base de datos, aislamiento y seed y [`data-model.md`](data-model.md).

- RF-PLAT-23 — Esquema completo de `data-model.md` con su migración inicial; los cambios posteriores van en migraciones nuevas, sin editar las aplicadas.
- RF-PLAT-24 — Cada ejecución del stack de pruebas usa su propio esquema de PostgreSQL y su propia aplicación; producción y desarrollo usan el esquema por defecto. **Excepción a RF-PLAT-20**: una ejecución puede borrar solo el esquema que ella ha creado.
- RF-PLAT-25 — La aplicación aplica las migraciones pendientes al arrancar, antes de servir, sin que dos procesos migren a la vez; si fallan, no arranca.
- RF-PLAT-26 — Seed de producción (`db:seed`): Valme, sus administradores y la cuenta de plataforma inicial desde `SEED_HOSPITAL_ADMINS` y `PLATFORM_BOOTSTRAP_EMAIL`; idempotente, sin datos ficticios, ejecutable en la imagen `runtime`.
- RF-PLAT-27 — Seed de pruebas (`db:seed:test`) con datos ficticios; idempotente y sin sobrescribir; nunca en producción.
- RF-PLAT-28 — La base de datos impide que un hospital activo quede sin administrador activo (también al crearlo, reactivarlo o con cambios concurrentes).

### Paso a producción (issue #21)

- RF-PLAT-29 — AERIS está en **modo producción**, sin piloto. Lo que quedó fuera del primer alcance (campana, ficheros en la Biblioteca, histórico de trimestres, exportación de datos propios) está **pendiente sin priorizar**, no es obligatorio. Los pendientes de producción (copias de seguridad, CI sin activar, RGPD sin validar) constan como tales en [`design.md`](design.md) §Producción. `requisites.md` §6 registra las decisiones.

### Copias y restauración 0f (issue #32)

Detalle en [`design.md`](design.md) §Copias y restauración. Concretan RF-PLAT-03 y RF-PLAT-22.

- RF-PLAT-30 — Una orden hace una copia completa de la base de datos y del bucket, cifrada, en un destino fuera del servidor; se programa a diario con el `cron` del host.
- RF-PLAT-31 — Las copias se conservan 30 días (hipótesis de Q6); solo se borran las caducadas y nunca tras una copia fallida.
- RF-PLAT-32 — Una orden restaura una copia en un destino vacío (sin las tablas de ese esquema ni objetos bajo los prefijos de la copia) y verifica recuentos y objetos.
- RF-PLAT-33 — La clave privada de descifrado no está en el servidor. La configuración de copias es opcional para la aplicación: sin ella arranca y se despliega igual. La aplicación no recibe las credenciales del destino, y en producción el destino ha de ser remoto.

## Requisitos no funcionales

- RNF-PLAT-01 — Un único proceso de aplicación (API + SPA estática) más PostgreSQL y Garage del servidor; consumo en reposo de la app ≤ 150 MB RSS sin carga (se mide en SP-05); el de PostgreSQL, instancia compartida, solo se anota como dato informativo.
- RNF-PLAT-04 — PostgreSQL y Garage no forman parte del `docker-compose` del repo; se alcanzan por la red externa `gvinfra`, a la que se unen los contenedores del repo (producción y pruebas).
- RNF-PLAT-05 — Las pruebas comparten la base de datos y el bucket del entorno: no borran ni vacían datos que no hayan creado ellas (#4).
- RNF-PLAT-02 — Un único lockfile (`package-lock.json`) y versiones exactas (sin `^` ni `~`).
- RNF-PLAT-03 — Contratos de API generados desde esquemas Zod compartidos (`packages/shared`).

## Criterios de aceptación

- CA-PLAT-01..09 — los del issue #2 (ver tabla de cobertura en [`test-plan.md`](test-plan.md)). CA-PLAT-09: ninguna operación (suspender, cambiar rol, baja) deja un hospital sin administrador.
- CA-PLAT-01 (0a-1, #4) — Dado el repositorio, cuando se ejecuta `scripts/check-specs.ts`, entonces cada carpeta del índice tiene sus tres ficheros.
- CA-PLAT-02 (0a-1, #4) — Dado el esqueleto, cuando se ejecutan `npm ls --all` y `npm run check:versions`, entonces no hay `^` ni `~` y hay una sola versión por librería.
- CA-PLAT-10 (nuevo, #4) — Dado el spike, cuando termina, entonces `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md` y `grep -c "se anota en SP-04" specs/plataforma/stack.md` devuelven `0`, y las credenciales del `.env` de desarrollo y pruebas no acceden a la BD ni al bucket de producción.
- CA-PLAT-11 (nuevo, #4) — Dado el commit, cuando corre la CI, entonces lint, typecheck, tests y build pasan, y `test:stack` arranca el servidor y la web contra `shared-postgres` y `garage` de `gvinfra`. El workflow se entrega en `scripts/ci/ci.yml` y el responsable lo activa.
- CA-PLAT-12 (#4) — Dado el `.env` de la raíz, cuando se ejecuta `test:stack:up`, entonces los contenedores usan la base de datos y el bucket configurados en ese fichero, sea cual sea su nombre; y si el fichero falta o no da valor a `DATABASE_URL` o a `S3_BUCKET`, falla antes de llamar a Docker.
- CA-PLAT-13 (#4) — Dado el repositorio, cuando se revisan las plantillas, entonces `.env.template` y `.env.example` contienen todas las claves que exige la aplicación, sin secretos reales ni nombres fijos de base de datos o bucket, y ningún `.env` real se versiona ni entra en una imagen.
- CA-PLAT-14 (#4) — Dado `main`, cuando `deploy.yml` combina `docker-compose.yml` y `docker-compose.prod.yml`, entonces la configuración es válida y solo publica el puerto de `app`; desde #32 define además el servicio `backup`, sin puertos.
- CA-PLAT-15 (#4) — Dado el `.env` del entorno, cuando las pruebas de integración consultan la versión del servidor, entonces la versión mayor es 18; y [`stack.md`](stack.md) anota 18.7 y Garage 2.5.0, sin referencias a PostgreSQL 17 como motor en las specs de plataforma.
- CA-PLAT-16 (#4) — Dado el diseño de copias, cuando se revisa o ejecuta, entonces exige `pg_dump` y `pg_restore` 18 o superior; con una versión anterior la copia falla. La ejecución se comprueba con PP-PLAT-07 en 0f (copias y restauración, #6).
- CA-PLAT-17 (#6) — Dado un esquema vacío, cuando se ejecuta `db:migrate`, entonces existen todas las tablas de `data-model.md`, y un segundo `drizzle-kit generate` no produce cambios (PostgreSQL 18).
- CA-PLAT-18 (#6) — Dado el esquema migrado, cuando se inspecciona, entonces toda tabla de negocio tiene `hospital_id`, y la BD rechaza enlazar filas de hospitales distintos.
- CA-PLAT-19 (#6) — Dado un hospital activo, cuando un `UPDATE` o `DELETE` directo (o dos concurrentes) lo dejaría sin administrador activo, o se crea o reactiva uno sin él, entonces falla al confirmar (CA-HOS-09).
- CA-PLAT-20 (#6) — Dado el seed de pruebas, cuando se ejecuta dos veces, entonces no duplica ni sobrescribe, y contiene los datos de `design.md`.
- CA-PLAT-21 (#6) — Dado el seed de producción, cuando se ejecuta en la imagen `runtime`, entonces crea solo Valme, sus administradores y la cuenta de plataforma, sin datos ficticios; una segunda ejecución con otros valores no crea nada.
- CA-PLAT-22 (#6) — Dadas dos ejecuciones simultáneas del stack con migraciones distintas, cuando ambas corren las pruebas, entonces cada una usa su esquema y su propia aplicación, y al terminar no queda nada suyo en la BD.
- CA-PLAT-23 (#6) — Dado el arranque de la aplicación con migraciones pendientes, cuando arranca, entonces las aplica antes de responder; si fallan, sale con error.

- CA-PLAT-24 (#21) — Dado `CLAUDE.md`, entonces no contiene «exactamente dos administradores», ni el [PENDIENTE] de stack, ni dice que el proyecto no es un repositorio; declara el modo producción, el SSO con Google y LinkedIn y el mínimo de un administrador activo por hospital.
- CA-PLAT-25 (#21) — Dado `CLAUDE.md`, entonces cada script de npm que cita existe en `package.json` y no cita comandos `npx`.
- CA-PLAT-26 (#21) — Dado `requisites.md` §6, entonces constan, con fecha 2026-12-30 y «Responsable del proyecto»: fin del piloto y modo producción; SSO con Google y LinkedIn; correos sin restringir y sin registro público; usuario creado al invitar, alias y primer acceso; panel de cada curso; condiciones en HTML; copias no prioritarias. Consta además el mínimo de un administrador activo por hospital.
- CA-PLAT-27 (#21) — Dadas las specs de plataforma, entonces nada se justifica ya por «el piloto», los pendientes de producción figuran como tales y Google y LinkedIn están en la tabla RGPD con la validación pendiente.
- CA-PLAT-28 (#21) — `npm run check:specs` pasa.

- CA-PLAT-29 (#32) — Dados datos y ficheros, cuando se ejecuta la copia, entonces el destino contiene una copia con fecha, cifrada (no se lee sin la clave privada) y con su manifiesto; sin las variables necesarias, con un destino local en producción o si falla un paso, sale con error y no hay copia completa nueva.
- CA-PLAT-30 (#32) — Dadas copias de más de 30 días, cuando una copia termina bien, entonces se borran solo esas; si la copia falla, no se borra ninguna.
- CA-PLAT-31 (#32) — Dada una copia, cuando se restaura en un destino vacío (sin las tablas de ese esquema ni objetos bajo los prefijos de la copia), entonces los recuentos (incluidos `membership` y `question_confirmation`) y los objetos son iguales y actúan los disparadores; en un destino con datos falla sin modificarlo.
- CA-PLAT-32 (#32) — Dado el despliegue, entonces existe un servicio `backup` con `pg_dump` y `pg_restore` 18, `rclone` y `age`; la aplicación arranca aunque no haya configuración de copias y no recibe las credenciales del destino.

## [PENDIENTE]

Q9–Q17 **ya no son pendientes** (decididas). Quedan, con propuesta por defecto, Q-A, Q-C y Q-G de [`design.md`](design.md) §Preguntas abiertas, y la validación con el DPD de los plazos RGPD y de Google y LinkedIn como terceros. Pendientes de producción: [`design.md`](design.md) §Producción.

## Estado de criterios

- CA-PLAT-02 — **cubierto en diseño, cerrado en SP-01** (versiones exactas; criterio de salida de L0a).
- Decisiones de la revisión del arquitecto (#2): `cron` del host; `vite-plugin-pwa` pendiente sin priorizar. La decisión «ficheros en disco sin MinIO» queda **sustituida** por Garage (2026-12-26).

## Historial de cambios

- 2026-12-30 — 0f, copias y restauración: RF-PLAT-30..33, CA-PLAT-29..32; precisa CA-PLAT-14 (#32)
- 2026-12-30 — Decisión de la consulta de plataforma (#27)
- 2026-12-30 — Paso a producción (fin del piloto): RF-PLAT-29, CA-PLAT-24..28; cambian RF-PLAT-07 y 11; decisiones de #18 (#21)
- 2026-12-29 — 0a-2: RF-PLAT-23..28 y CA-PLAT-17..23; excepción a RF-PLAT-20; PP-PLAT-07 pasa a 0f (#6)
- 2026-12-29 — PostgreSQL 18 y Garage 2.5.0: RF-PLAT-21/22 y CA-PLAT-15/16 (#4)
- 2026-12-28 — RF-PLAT-16: `APP_URL` y `SMTP_URL` fijas en el stack de pruebas (#4)
- 2026-12-28 — Desarrollo y pruebas usan la BD y el bucket del `.env` de cada entorno: RF-PLAT-20, RNF-PLAT-05; cambian CA-PLAT-10, 12 y 13 (#4)
- 2026-12-28 — RNF-PLAT-01 limita solo la app; CA-PLAT-12 cubre claves duplicadas (#4)
- 2026-12-28 — RF-PLAT-18/19 y CA-PLAT-12..14: `.env` desde `SOURCE_APP_PATH`, plantillas, `shared-postgres` y despliegue (#4)

- 2026-12-26 — RF-PLAT-12..17 y CA-PLAT-10/11 del esqueleto 0a-1; el esquema de BD, la migración y el seed pasan a 0a-2 (Q21) (#4)
- 2026-12-26 — Q9–Q17, Garage, `gvinfra` y CA-PLAT-09 (#2)
- 2026-12-25 — Aplicada la revisión del arquitecto (#2)

- 2026-12-25 — Creado (#2)

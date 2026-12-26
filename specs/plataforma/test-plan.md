# Plan de pruebas · Plataforma

Requisitos: [README](README.md) · Diseño: [design](design.md)

> Esta PR (#2) solo contiene `specs/`. Los casos PP-PLAT-01..06 y 08 son **documentales**: se ejecutan con `grep`, `ls` y `test -f` directamente en el repositorio, **sin stack** (sin `test:stack:*`, sin `package.json`).
>
> **No ejecutables en esta PR** (se marcan ⏭️ «no ejecutable en esta PR»; no cuentan como superado ni como fallo): SP-01..06 de [stack.md](stack.md) y PP-PLAT-07. Se ejecutan en L0a.

## Preparación

Ninguna. Ejecutar desde la raíz del repositorio, en la rama `issue-2`.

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

## Comprobaciones manuales

- Revisión de contenido de `stack.md` por el arquitecto (elección de librerías).
- Validación del RGPD (hipótesis de Q6) con el DPD del Servicio.

## Limpieza

Ninguna.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-25 — Casos documentales sin stack; PP-PLAT-02..04 reforzados; SP-01..06 y PP-PLAT-07 marcados no ejecutables (#2)
- 2026-12-26 — PP-PLAT-03/04/07 reforzados; PP-PLAT-09 (CA-PLAT-09) y PP-PLAT-10 (`gvinfra`) nuevos (#2)
- 2026-12-26 — Revisión del arquitecto: PP-PLAT-05 insensible a mayúsculas, PP-PLAT-02 comprueba la columna «Exacta», PP-PLAT-10 con aislamiento de pruebas (#2)

# Plan de pruebas · Plataforma

Requisitos: [README](README.md) · Diseño: [design](design.md)

> Esta PR (#2) solo contiene `specs/`. Los casos PP-PLAT-01..08 son **documentales**: se comprueban con comandos de lectura (`grep`, `ls`) ejecutados en el contenedor de pruebas. Los casos de ejecución real (SP-01..06 y PP-PLAT-07) se ejecutan cuando exista el esqueleto (primer hijo de L0); hasta entonces quedan `⏭️ no ejecutado` sin que eso bloquee esta PR.

## Preparación

1. `npm run test:stack:up` (lo hace el workflow; si la rama aún no tiene código, el arquitecto decide si se omite el stack: Q-C).

## Comprobaciones generales

### PP-PLAT-G1 — Estructura de `specs/`

- **Pasos**: `npm run test:stack:run -- ls specs specs/plataforma specs/_template`
- **Resultado esperado**: existen `README.md`, `plataforma/{README,design,test-plan,stack,data-model,lines}.md` y `_template/{README,design,test-plan}.md`.

## Casos

### PP-PLAT-01 — Un design y un test-plan por módulo (CA-PLAT-01)

- **Cubre**: CA-PLAT-01
- **Tipo**: documental
- **Pasos**: `npm run test:stack:run -- sh -c "for d in plataforma hospitals rules-engine files layout auth profiles landing modules question-bank library practice clinical-cases tracking achievements ranking; do for f in README design test-plan; do test -f specs/$d/$f.md || echo FALTA $d/$f; done; done"`
- **Resultado esperado**: no imprime ninguna línea `FALTA`; código de salida 0.

### PP-PLAT-02 — Versiones y una sola versión por librería (CA-PLAT-02)

- **Cubre**: CA-PLAT-02
- **Tipo**: documental (la comprobación real es SP-01)
- **Pasos**: `npm run test:stack:run -- grep -c "SP-01" specs/plataforma/stack.md`
- **Resultado esperado**: número ≥ 20 (cada librería remite a SP-01). La columna «Exacta» se rellena en el spike; mientras tanto el plan lo declara.

### PP-PLAT-03 — Hospital en el modelo (CA-PLAT-03)

- **Cubre**: CA-PLAT-03
- **Pasos**: `npm run test:stack:run -- grep -n "hospital_id" specs/plataforma/data-model.md` y `npm run test:stack:run -- grep -n "Invariantes por hospital" specs/plataforma/data-model.md`
- **Resultado esperado**: ambas devuelven líneas; la tabla de invariantes cubre los 6 invariantes de `CLAUDE.md` (dos administradores, ranking, alias, correo, simulacros/casos/vista, una realización).

### PP-PLAT-04 — Datos privados y test de privacidad (CA-PLAT-04)

- **Cubre**: CA-PLAT-04
- **Pasos**: `npm run test:stack:run -- grep -n "question_answer\|attempt\|case_decision\|question_mark\|study_cursor" specs/plataforma/data-model.md` y `npm run test:stack:run -- grep -n "PP-REG-06" specs/rules-engine/test-plan.md`
- **Resultado esperado**: lista de datos privados presente y referencia al test que recorre endpoints docentes.

### PP-PLAT-05 — Fechas y ritmo definidos (CA-PLAT-05)

- **Cubre**: CA-PLAT-05
- **Pasos**: `npm run test:stack:run -- grep -n "cambio de hora\|año natural\|due == start\|no_pace" specs/plataforma/design.md`
- **Resultado esperado**: aparecen los cuatro conceptos con comportamiento definido. Los tests reales son PP-REG-01..04.

### PP-PLAT-06 — Demo del piloto y exclusiones (CA-PLAT-06)

- **Cubre**: CA-PLAT-06
- **Pasos**: `npm run test:stack:run -- grep -n "Fuera del piloto" specs/plataforma/design.md`
- **Resultado esperado**: la sección menciona campana, Biblioteca con ficheros e histórico.

### PP-PLAT-07 — Restauración de copia (RF-PLAT-03)

- **Cubre**: RF-PLAT-03
- **Tipo**: ejecución (cuando exista el esqueleto, L0)
- **Pasos**: `npm run test:stack:run -- npm run test:backup` (el script crea una BD, carga el seed, hace `pg_dump`, restaura en una BD vacía y compara recuentos de `profile` y `question_confirmation`).
- **Resultado esperado**: salida 0 y recuentos iguales. Hasta L0: ⏭️.

### PP-PLAT-08 — Líneas paralelas y [PENDIENTE] (CA-PLAT-07, CA-PLAT-08)

- **Cubre**: CA-PLAT-07, CA-PLAT-08
- **Pasos**: `npm run test:stack:run -- grep -c "flowchart" specs/plataforma/lines.md` y `npm run test:stack:run -- grep -rn "PENDIENTE" specs --include=README.md`
- **Resultado esperado**: el primero ≥ 1; el segundo lista los [PENDIENTE] con propuesta por defecto en cada módulo afectado.

## Comprobaciones manuales

- Revisión de contenido de `stack.md` por el arquitecto (elección de librerías).
- Validación del RGPD (hipótesis de Q6) con el DPD del Servicio.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)

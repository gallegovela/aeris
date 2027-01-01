# Plan de pruebas · Estudio y simulacros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Las pruebas usan solo datos ficticios y no dan por hecho que la base de datos esté vacía. En los casos de Vitest, `-t` no se usa: se ejecuta el fichero entero, y los nombres citados deben aparecer entre sus pruebas.

La PR del estudio guiado (#42) ejecutó las comprobaciones generales y PP-PRA-01, 02, 03 y 09 a 18. La PR de simulacros (#47) ejecuta las comprobaciones generales, PP-PRA-04 a 08, 15, 16 y 19 a 28, y como regresión del estudio PP-PRA-01, 02, 09, 10, 12 y 17.

## Comprobaciones generales

La CI no está activa: estas comprobaciones son la regresión completa.

### PP-PRA-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint` y `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-PRA-G2 — Unitarios, specs y versiones
- **Pasos**: `npm run test:stack:run -- npm test`, `npm run test:stack:run -- npm run check:specs` y `npm run test:stack:run -- npm run check:versions`
- **Resultado esperado**: salida 0 en los tres.

### PP-PRA-G3 — Sin migraciones pendientes
- **Pasos**: `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0, sin cambios de esquema.

### PP-PRA-G4 — Integración completa
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0.

### PP-PRA-G5 — Extremo a extremo completo
- **Pasos**: `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0.

## Casos

### PP-PRA-01 — Contar una sola vez
- **Cubre**: CA-PRA-01, CA-PRA-02, CA-PRA-12, CA-PRA-15 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.int.test.ts`
- **Resultado esperado**: salida 0. «avanza una vez» y «concurrentes»: dos confirmaciones suman 1 y se conserva la primera respuesta; «cursor»: al volver, `resumeQuestionId` es la última vista; «sin solución»: `answer` es `null` y el cuerpo no tiene `correct`, `explanation`, `reference` ni `sourceUrl`; «plazo vencido»: 200 y cuenta.

### PP-PRA-02 — Versiones y retiradas
- **Cubre**: CA-PRA-03, CA-PRA-16, CA-PRA-20 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.versions.int.test.ts`
- **Resultado esperado**: salida 0. «versión confirmada»: tras editar, sigue contando y muestra el texto confirmado; «409»: `QuestionChanged` y ninguna confirmación, respuesta ni cursor nuevos; «retirada»: fuera del mapa y del total, 404 al pedirla y al confirmarla.

### PP-PRA-03 — Recorrido móvil
- **Cubre**: CA-PRA-01, CA-PRA-04, CA-PRA-19, CA-PRA-21 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/study.spec.ts`
- **Resultado esperado**: salida 0. Incluye «fallar y volver» (el avance sube una vez y se reabre la misma pregunta), «mapa y marcas» (favorita y dudosa marcadas una detrás de otra persisten **las dos** tras recargar, filtros, salto y «Volver a la primera pendiente»), «390» (la imagen se abre ampliada, «Acercar», sin desbordamiento) y «ficha» (el residente entra por «Continuar con el estudio»; el tutor no lo ve).

### PP-PRA-09 — Permisos y privacidad de las rutas de práctica
- **Cubre**: CA-PRA-09, CA-REG-05, CA-REG-06, CA-REG-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/privacy.int.test.ts apps/server/test/architecture.test.ts`
- **Resultado esperado**: salida 0; las rutas de práctica están declaradas como `self` y con sonda; las sondas de escritura llegan a escribir (el segundo residente queda con confirmación, marca y cursor); ningún tutor, admin, otro residente ni `platform_admin` recibe datos del titular.

### PP-PRA-10 — Acceso al estudio
- **Cubre**: CA-PRA-09, CA-PRA-13, CA-PRA-14 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.access.int.test.ts`
- **Resultado esperado**: salida 0. Módulo no asignado, borrador y de otro hospital → 404 en las 5 operaciones; tutor y administrador no residentes → 404 sin escribir nada; suspendido → 403; otro residente del módulo ve su propio estado vacío («solo lo propio»).

### PP-PRA-11 — Módulo completado
- **Cubre**: CA-PRA-17 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.completion.int.test.ts`
- **Resultado esperado**: salida 0. Una fila en `module_completion` tras la última; repetir no cambia `completed_at`; confirmar a la vez las dos últimas deja una fila.

### PP-PRA-12 — Imagen de la versión confirmada
- **Cubre**: CA-PRA-18 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.image.int.test.ts apps/server/test/question-image.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`. Quien confirmó lee la imagen antigua (200); otro residente, 404; con el módulo en borrador o la pregunta retirada, 404.

### PP-PRA-13 — Mapa, filtros y reanudación (funciones puras)
- **Cubre**: CA-PRA-19 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/study.test.ts`
- **Resultado esperado**: salida 0.

### PP-PRA-14 — Marcas y cursor en la API
- **Cubre**: CA-PRA-19 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/study.int.test.ts`
- **Resultado esperado**: salida 0. «marcas»: se guardan, se sustituyen y vuelven en el estado.

### PP-PRA-15 — Actividades de la ficha
- **Cubre**: CA-PRA-21, CA-PRA-29, CA-MOD-14 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/modules.spec.ts`
- **Resultado esperado**: salida 0; en «ficha», con un módulo que permite simulacros, el tutor no ve botón ni enlace «Continuar con el estudio», «Generar simulacro» ni «Casos clínicos».

### PP-PRA-16 — Sin dependencias nuevas ni migraciones
- **Cubre**: RF-PRA-08 (alcance de la pieza) · **Tipo**: automático
- **Pasos**: `git diff --stat origin/main...HEAD -- package-lock.json packages/db/migrations`
- **Resultado esperado**: salida vacía.

### PP-PRA-17 — Barrera del repositorio privado
- **Cubre**: CA-PRA-09 · **Tipo**: automático
- **Pasos**: `git grep -nE "questionAnswer|questionMark|studyCursor" -- apps/server/src packages/db/src ':!packages/db/src/private' ':!packages/db/src/schema' ':!packages/db/src/testing' ':!*.test.ts'`
- **Resultado esperado**: sin líneas (salida 1 de `git grep`).

### PP-PRA-18 — `requisites.md` actualizado
- **Cubre**: RF-PRA-16, RF-PRA-17 (documentación) · **Tipo**: documental
- **Pasos**: `git grep -n "Solo estudia quien ve el módulo como residente" -- requisites.md`
- **Resultado esperado**: salida 0 y una línea.

## Casos de simulacros (#47)

### PP-PRA-04 — Temporizador, vencimiento y permisos del módulo
- **Cubre**: CA-PRA-05, CA-PRA-06, CA-PRA-10, CA-PRA-23, CA-PRA-27 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.int.test.ts`
- **Resultado esperado**: salida 0. «sin solución»: abierto, `solution` y `result` son `null` y el cuerpo no tiene `correct`, `explanation`, `reference` ni `sourceUrl`; «vencido»: al consultarlo está `expired`, con nota y `closedAt` igual a `deadlineAt`; «409»: guardar después del límite da `AttemptClosed` y la nota usa solo lo anterior; «no permitidos»: crear da 403 `SimulationsDisabled` y los ya creados se continúan y revisan.

### PP-PRA-05 — Nota
- **Cubre**: CA-PRA-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/grading.test.ts apps/server/test/attempts.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`; «6,0»: 10 preguntas con 6 aciertos, 1 en blanco y 3 fallos.

### PP-PRA-06 — Aislamiento del avance
- **Cubre**: CA-PRA-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.isolation.int.test.ts`
- **Resultado esperado**: salida 0; tras 3 simulacros entregados, las confirmaciones, el avance, `module_completion`, las marcas y el cursor son idénticos (no hay ranking todavía).

### PP-PRA-07 — Privacidad de intentos
- **Cubre**: CA-PRA-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.authz.int.test.ts`
- **Resultado esperado**: salida 0. «ajeno»: tutor, admin y otro residente reciben 404 al ver, guardar y entregar, y su historial no lo contiene; «plataforma» y «suspendido»: 403.

### PP-PRA-08 — Nota congelada tras retirar una pregunta
- **Cubre**: CA-PRA-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.frozen.int.test.ts` (ver también PP-REG-11)
- **Resultado esperado**: salida 0; la nota 6,0 de un intento entregado no cambia tras retirar y editar una de sus preguntas; un intento nuevo no incluye la retirada.

### PP-PRA-19 — Opciones mezcladas
- **Cubre**: CA-PRA-22 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.frozen.int.test.ts`
- **Resultado esperado**: salida 0. «mezcladas»: con un orden distinto del banco, elegir la opción correcta puntúa; la revisión lista las opciones en el orden del banco con la elegida en `selected`.

### PP-PRA-20 — Quién puede crear
- **Cubre**: CA-PRA-24 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.authz.int.test.ts`
- **Resultado esperado**: salida 0. «docente»: tutor y administrador no residentes → 404; «plataforma»: 403; el recuento de filas de `attempt` no cambia.

### PP-PRA-21 — Selección por filtros
- **Cubre**: CA-PRA-25 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run packages/shared/src/attempts.test.ts apps/server/test/attempts.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  2 passed (2)`. «filtros»: 5 preguntas y 20 pedidas → 5; ninguna → 422 `NoQuestionsMatch` sin crear nada.

### PP-PRA-22 — Imagen de la versión congelada
- **Cubre**: CA-PRA-26 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.image.int.test.ts apps/server/test/study.image.int.test.ts apps/server/test/question-image.int.test.ts`
- **Resultado esperado**: salida 0 y `Test Files  3 passed (3)`. Tras editar la pregunta, el titular del intento recibe 200 por la imagen antigua; otro residente sin intento, 404; con el módulo en borrador, 404.

### PP-PRA-23 — Recorrido completo en el navegador
- **Cubre**: CA-PRA-05, CA-PRA-06, CA-PRA-27, CA-PRA-28, CA-PRA-29 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/simulations.spec.ts`
- **Resultado esperado**: salida 0. Incluye «generar y entregar» (sin solución hasta entregar), «historial» (continúa un abierto con lo guardado tras recargar y revisa el entregado; sigue visible al quitar los simulacros y «Generar simulacro» desaparece de la ficha), «vencido», «390» (configuración, intento, revisión e historial sin desbordamiento), «ficha» (el tutor no ve «Generar simulacro»), «cuenta atrás» (con límite, tras esperar unos segundos y responder, el tiempo restante no aumenta) y «no guardada» (con el `PUT` fallando, por 500 y por corte de red, aparece el aviso `role="alert"`, la pregunta queda como estaba y el recuento de blancos es correcto).

### PP-PRA-24 — Módulo que deja de ser accesible
- **Cubre**: CA-PRA-30 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.authz.int.test.ts`
- **Resultado esperado**: salida 0. «despublicado»: fuera del historial y 404 en ver, guardar y entregar; al republicar reaparece con sus respuestas.

### PP-PRA-25 — Cierre único
- **Cubre**: CA-PRA-31 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/attempts.int.test.ts`
- **Resultado esperado**: salida 0. «una vez»: dos entregas simultáneas dan 200 con el mismo `closedAt` y la misma nota; entrega a la vez que un guardado: la nota coincide con los `selected` que muestra la revisión.

### PP-PRA-26 — Menú y sección
- **Cubre**: CA-PRA-29 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts`
- **Resultado esperado**: salida 0; «Simulacros» tiene destino `/simulacros` y solo lo ve un residente.

### PP-PRA-27 — Barrera de los intentos
- **Cubre**: CA-PRA-09 · **Tipo**: automático
- **Pasos**: `git grep -nE "attemptItem[^A-Za-z]|\.from\(attempt\)|\.insert\(attempt\)|\.update\(attempt\)" -- apps/server/src packages/db/src ':!packages/db/src/private' ':!packages/db/src/schema' ':!packages/db/src/testing' ':!*.test.ts'`
- **Resultado esperado**: sin líneas (salida 1 de `git grep`).

### PP-PRA-28 — `requisites.md` de M08 actualizado
- **Cubre**: RF-PRA-19, RF-PRA-22 (documentación) · **Tipo**: documental
- **Pasos**: `git grep -n "Los filtros de estado usan los datos del estudio guiado" -- requisites.md`
- **Resultado esperado**: salida 0 y una línea.

## Comprobaciones manuales

- Fluidez percibida del estudio en un móvil real.
- Zoom de imagen con pellizco.
- Mapa manejable con un banco de 300 preguntas.
- Simulacro de unas 300 preguntas en un móvil real: generar, responder y revisar sin esperas molestas.
- La cuenta atrás se lee bien y no distrae.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2027-01-01 — Revisión del arquitecto: PP-PRA-15 con las tres actividades como enlaces y PP-PRA-23 con la cuenta atrás y la respuesta no guardada (#47)
- 2027-01-01 — Simulacros: PP-PRA-04 a 08 precisados y PP-PRA-19 a 28 nuevos (#47)
- 2027-01-01 — Revisión del arquitecto: PP-PRA-03 y 09 más precisos, PP-PRA-14 con el comando completo y PP-PRA-16 sin excepciones (#42)
- 2027-01-01 — Casos del estudio guiado (PP-PRA-01..03 rehechos, 09 ampliado, 10..18), regresión completa G1..G5; simulacros separados (#42)
- 2026-12-29 — PP-PRA-09: lo que 0b aplaza a este módulo (#9)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2026-12-26 — PP-PRA-08 (Q14) (#2)
- 2026-12-25 — Creado (#2)

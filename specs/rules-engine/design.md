# Diseño técnico · Motor de reglas

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Fechas y ritmo: [design de plataforma](../plataforma/design.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/dates.ts` | `TZ`, `madridToday`, `madridYear`, `daysBetween`, `endOfDayMadrid` (firmas en el diseño de plataforma) |
| `packages/shared/src/pace.ts` | `expected`, `paceState`, `progressPercent(done,total): number` |
| `packages/shared/src/ranking.ts` | `studyPoints(done:number, total:number, weight:number): number`; `rankRows(rows): RankedRow[]` (empates comparten posición, orden por puntos desc y alias) |
| `packages/shared/src/course.ts` | `currentCourse(course:number, joinDate:string\|null, today:string): number` (suma aniversarios cumplidos, máx. 5; sin fecha, devuelve `course`) |
| `packages/shared/src/grading.ts` | `gradeAttempt(items:{correct:string; selected:string\|null}[]): { correct:number; total:number; score:number }` con `score = round1(correct/total*10)` |
| `packages/shared/src/permissions.ts` | `type Actor`, `type Action`, `can(actor, action, resource?): boolean` |
| `apps/server/src/middleware/authorize.ts` | `authorize({ roles, resource? })`: 401, 403 (estado no activo/rol), 404 (otro hospital) |
| `packages/db/src/private/index.ts` | `asOwner(session): PrivateScope`; único punto de acceso a tablas privadas |

## Acciones (`Action`)

`hospital.manage`, `profile.list|approve|reject|suspend|reactivate|updateOwn`, `module.read|write|publish`, `question.write`, `study.*` (solo `owner`), `attempt.*` (solo `owner`), `case.write|decide`, `tracking.read` (tutor/admin, solo agregados), `achievement.create|read|review`, `ranking.read`, `rubric.write` (admin), `file.read`.

Matriz resumida (actor activo, mismo hospital):

| Acción | Residente | Tutor | Admin | Platform admin |
| --- | --- | --- | --- | --- |
| Módulos publicados asignados | leer | todo | todo | — |
| Escribir módulo/banco/casos/biblioteca | — | sí | sí | — |
| Estudio, simulacros, decisiones | **solo propios** | solo en vista de residente (propios) | ídem | — |
| Seguimiento | — | agregados | agregados | — |
| Validar logros | — | sí | sí | — |
| Perfiles, baremo | — | — | sí | — |
| Hospitales | — | — | — | sí |

Reglas adicionales: `suspend`/`reject` sobre admin → 409; crear tercer admin → 409; un admin no puede cambiar su propio rol.

## Errores

| Error | HTTP | Mensaje UI |
| --- | --- | --- |
| `Unauthenticated` | 401 | Inicia sesión para continuar. |
| `ProfileNotActive` | 403 | Tu perfil aún no está activo. |
| `Forbidden` | 403 | No tienes permiso para esta acción. |
| `NotFound` (incluye otro hospital) | 404 | No encontrado. |
| `AdminLimit` | 409 | Solo puede haber dos administradores. |

## Seguridad y privacidad

- Barrera: ESLint `no-restricted-imports` impide importar `packages/db/src/private/*` fuera de `apps/server/src/practice|clinical-cases/**` y `apps/server/src/me/**`. Test de arquitectura lo verifica (PP-REG-05).
- **Test de endpoints docentes** (`apps/server/test/privacy.test.ts`): siembra BD con respuestas, marcas, intento y decisión de un residente con valores centinela (`SENTINEL_ANSWER_Z`, nota 7.3); autentica como tutor y admin; recorre `/api/openapi.json` seleccionando rutas con `x-audience: "staff"`; las llama y falla si el JSON contiene alguna clave de la lista (`selected`, `isCorrect`, `correct`, `favorite`, `doubtful`, `score`, `decision`, `answers`, `attempt*`) o el valor centinela. Si una ruta nueva no declara `x-audience`, el test falla (obliga a clasificar).

## Tests por criterio

| CA | Test | Tipo |
| --- | --- | --- |
| CA-REG-01 | `dates.test.ts`: 2026-03-29 (23 h), 2026-10-25 (25 h), 2026-12-31 22:30 UTC→2026, 23:30 UTC→2027 | Vitest |
| CA-REG-02 | `pace.test.ts` caso cliente | Vitest |
| CA-REG-03 | `pace.test.ts` bordes | Vitest |
| CA-REG-04 | `progress.int.test.ts` con BD (`ON CONFLICT DO NOTHING`) | Vitest |
| CA-REG-05 | `privacy.test.ts` | Vitest + BD |
| CA-REG-06 | `authorize.int.test.ts` | Vitest + BD |
| CA-REG-07 | `grading.test.ts` | Vitest |
| CA-REG-08 | `ranking.test.ts` | Vitest |
| CA-REG-09 | `admins.int.test.ts` | Vitest + BD |

## Historial de cambios

- 2026-12-25 — Creado (#2)

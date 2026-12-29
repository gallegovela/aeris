# Diseño técnico · Ranking y baremo

Requisitos: [README](README.md) · Fórmula y lógica pura: [rules-engine](../rules-engine/design.md) (`ranking.ts`)

## Esquemas (`packages/shared/src/ranking.schema.ts`)

```ts
export const RubricInput = z.object({
  studyPoints: z.number().min(0).max(100),
  weights: z.object({ publication:z.number().min(0), research:..., congress:..., course:..., clinical_session:..., other:... }),
});
export type RankingRow = { position:number; label:string /* "Tú" | "Residente" | alias */; isSelf:boolean; total:number;
  breakdown?: { study:number; achievements:Record<Category, { count:number; points:number }> } };  // breakdown solo para el administrador, el tutor (residentes de sus cursos) y la fila propia
export type RankingView = { year:number; rows:RankingRow[]; rubric: RubricInput };
```

## Servicio

`apps/server/src/ranking/ranking.service.ts`: `getRanking(actor, itineraryId, year): RankingView` (#13: `ranking.read` con `resource.itineraryId`; `PUT` del baremo lleva también `itineraryId`; alias y desglose para el tutor solo de sus cursos) — 1) `getOrCreateRubric(hospitalId, itineraryId, year)`; 2) `countConfirmationsInYear(hospitalId, itineraryId, year)` por residente (`confirmed_year = year`, solo preguntas vigentes de módulos obligatorios aplicables **de ese itinerario**; la inscripción se une por el itinerario, para no duplicar filas) y el total de preguntas aplicables a cada residente, calculado también con `itineraryId` (#13); 3) `sumValidatedByCategory(hospitalId, year)`; 4) `studyPoints` + pesos, **sin redondear** (en BD `numeric`; en JS el cálculo se hace con el cociente entero `done/total` y `Number`, sin `Math.round`); 5) `rankRows` (empates por valor sin redondear). La serialización lleva `total:number` sin redondear y el cliente muestra `formatPoints(total)`. Si el actor es residente: `label` = «Tú»/«Residente» y se elimina `breakdown` de las filas ajenas y el alias. `updateRubric(scope, year, input)`.
Si el actor es tutor y no administrador, las filas de residentes cuyo curso actual en el itinerario no está en `tutorScope(actor).courseIds` llevan `label` «Residente», sin alias ni `breakdown`.
Módulos aplicables en el año: del itinerario pedido, obligatorios, publicados, cuyo intervalo `[start,due]` toca el año natural o sin fechas. Repositorio `packages/db/src/ranking.ts` (solo `question_confirmation`, `achievement`, `rubric`, `membership`; todas las consultas filtran `hospital_id` de la sesión y `question.retired_at IS NULL`).

## Endpoints

| Método y ruta | Rol | Audiencia | Respuestas |
| --- | --- | --- | --- |
| `GET /api/ranking?itineraryId=&year=` | activo del itinerario | `staff` (para tutor/admin) / `self` (residente) | 200 `RankingView` |
| `PUT /api/ranking/rubric/:itineraryId/:year` | admin | `staff` | 200 `RubricInput`; 403; 422 |

## Pantallas

`/ranking` con selector de año, tabla y bloque de baremo; diálogo «Editar baremo» (solo admin).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `InvalidYear` | 422 | Año no válido. |
| `RubricInvalid` | 422 | Revisa los pesos del baremo. |

## Seguridad

El anonimizado se hace en el servidor (no se envían alias al residente). El ranking nunca lee tablas privadas.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-RNK-01/02/03/04/09 | `ranking.int.test.ts` | Vitest + BD |
| CA-RNK-05 | `ranking.year.int.test.ts` | Vitest + BD |
| CA-RNK-06 | `ranking.visibility.int.test.ts` | Vitest + BD |
| CA-RNK-07 | `ranking.test.ts` (shared) | Vitest |
| CA-RNK-08 | `rubric.int.test.ts` | Vitest + BD |
| CA-RNK-10/13 | `ranking.rounding.int.test.ts` | Vitest + BD |
| CA-RNK-11 | `ranking.retired.int.test.ts` | Vitest + BD |
| CA-RNK-12 | `ranking.multi.int.test.ts` | Vitest + BD |
| CA-RNK-14 | `ranking.itinerary.int.test.ts` | Vitest + BD |
| UI | `e2e/ranking.spec.ts` | Playwright |

## Historial de cambios

- 2026-12-29 — Por itinerario (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Sin redondeo (Q13), retiradas (Q14), membresías (Q9) (#2)

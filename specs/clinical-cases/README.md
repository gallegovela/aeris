# Casos clínicos (`CAS`) · M09

Estado: borrador
Origen: `requisites.md` M09; `aeris.md` §4; issue #2.
Depende de: [modules](../modules/README.md), [files](../files/README.md)

## Requisitos funcionales

- RF-CAS-01 — Docente: crear y editar casos dentro de un módulo (título, texto, imagen opcional, opciones de decisión, explicación docente); cada edición crea una **versión nueva**; estado borrador/publicado por caso.
- RF-CAS-02 — Residente: lee el caso, toma **una decisión** y recibe la explicación. Una decisión por versión del caso; si el caso se actualiza puede resolverse de nuevo.
- RF-CAS-03 — La actividad es voluntaria y no da puntos ni afecta a avance, seguimiento o ranking.
- RF-CAS-04 — La decisión es privada (solo el titular).
- RF-CAS-05 — Sin datos de pacientes (aviso en la edición; casos ficticios).
- RF-CAS-06 — [PENDIENTE, propuesta por defecto] Estructura: **opciones cerradas** (2–6, una de ellas «de referencia») en **una sola etapa**; la explicación se muestra tras decidir. Estado por caso: borrador/publicado.

## Criterios de aceptación

- CA-CAS-01 — Dado un caso publicado, cuando el residente decide, entonces se guarda una decisión para esa versión y ve la explicación.
- CA-CAS-02 — Dada una decisión existente, cuando decide de nuevo en la misma versión, entonces 409.
- CA-CAS-03 — Dado un caso editado (versión 2), cuando el residente abre el caso, entonces puede decidir de nuevo; la decisión de la versión 1 se conserva.
- CA-CAS-04 — Dado un caso en borrador, cuando lo pide un residente, entonces 404.
- CA-CAS-05 — Decidir casos no cambia avance, seguimiento ni ranking.
- CA-CAS-06 — Tutor o admin no pueden leer decisiones de residentes (404/403).
- CA-CAS-07 — El seed contiene los 2 casos ficticios del piloto publicados (dolor en hipocondrio derecho; dolor en fosa ilíaca izquierda).

## Historial de cambios

- 2026-12-25 — Creado (#2)

# Logros y validación (`LOG`) · M14 + M15

Estado: borrador
Origen: `requisites.md` M14, M15, §4 «Méritos»; issue #2.
Depende de: [files](../files/README.md), [profiles](../profiles/README.md)

## Requisitos funcionales

- RF-LOG-01 — Residente registra un logro: categoría (publicación, trabajo de investigación, comunicación a congreso, curso certificado, sesión clínica, otro mérito), título, fecha de realización, descripción opcional y justificante PDF/imagen ≤ 8 MB con aviso de no incluir datos de pacientes.
- RF-LOG-02 — Listado propio por año (año Madrid de `done_on`) con estado pendiente / validado / devuelto (con comentario del revisor).
- RF-LOG-03 — Validación docente: página con selector de año, pestañas Todos/Pendientes/Validados/Devueltos con contador, buscador; cada registro muestra alias, categoría, título, fecha, descripción y acceso al justificante.
- RF-LOG-04 — Acciones **Validar** y **Devolver con comentario** (comentario obligatorio). Solo los validados puntúan; validar dos veces no suma dos veces (idempotente).
- RF-LOG-05 — Estado vacío «Todavía no hay logros en {año}».
- RF-LOG-06 — Un logro `returned` se corrige y se reenvía (vuelve a `pending`) (Q17, decidido); un `pending` puede editarse y borrarse; un `validated` no se toca.
- RF-LOG-07 — Los justificantes los ven el titular, los administradores del hospital y los tutores de los cursos actuales del titular (Q31, RF-FIL-10); se borran al borrar la membresía. Los logros pertenecen a la membresía del hospital activo; el revisor ve solo el alias (Q16).

## Criterios de aceptación

- CA-LOG-01 — Dado un logro nuevo con justificante, entonces queda `pending` y no puntúa.
- CA-LOG-02 — Dado un logro devuelto, entonces no suma puntos y el residente ve el comentario.
- CA-LOG-03 — Dado un logro validado una vez, entonces suma el peso de su categoría en el año de `done_on`; validar de nuevo da 409 y no suma.
- CA-LOG-04 — Dado un logro del 2026-12-31 y otro del 2027-01-01, entonces se imputan a años distintos.
- CA-LOG-05 — Dado un residente, cuando llama a la validación, entonces 403; ve solo sus logros.
- CA-LOG-06 — Dado un justificante de otro residente, cuando lo pide un residente, entonces 404.
- CA-LOG-07 — Dado un logro devuelto, cuando se corrige y reenvía, entonces vuelve a `pending`.
- CA-LOG-08 — Dado un justificante de 9 MB o `.exe`, entonces 413/415.
- CA-LOG-09 — Dado un residente con membresía en A y B, cuando registra un logro en A, entonces no aparece en el listado ni en la validación de B; y la respuesta de validación solo lleva alias (sin correo ni nombre real).
- CA-LOG-10 — Dado un tutor, cuando revisa logros, entonces solo ve y revisa los de residentes cuyo curso actual está entre sus cursos (404 los demás); nadie revisa un logro propio (403) (#13).

## Historial de cambios

- 2026-12-31 — RF-LOG-07: justificantes para titular, administradores y tutores de los cursos actuales del titular (Q31) (#30)
- 2026-12-29 — Revisión por curso y nadie revisa lo propio: CA-LOG-10 (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Reenvío de logros devueltos (Q17), membresías (Q9), solo alias (Q16); CA-LOG-09 (#2)

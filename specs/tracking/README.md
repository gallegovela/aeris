# Mi progreso y Seguimiento (`SEG`) · M12 + M13

Estado: borrador
Origen: `requisites.md` M12, M13, §4 «Seguimiento»; issue #2.
Depende de: [rules-engine](../rules-engine/README.md), [practice](../practice/README.md), [modules](../modules/README.md)

## Requisitos funcionales

- RF-SEG-01 — Mi progreso (residente): por módulo asignado, % de avance, hechas y pendientes, fechas y estado (al día / con retraso / fuera de plazo / completado); acceso para retomar (primera pendiente) y al historial de simulacros propios.
- RF-SEG-02 — Seguimiento docente: filtros por módulo, residente y «solo retrasos»; fila por residente-módulo con alias, curso, módulo, plazo, hechas, pendientes, % y estado.
- RF-SEG-03 — El ritmo y los estados se calculan con `paceState` ([plataforma/design](../plataforma/design.md)); estado extra `Sin ritmo` cuando falta una fecha.
- RF-SEG-04 — Solo residentes `active` y módulos **obligatorios** publicados entran en seguimiento. La actividad de tutores/admins (vista de residente) no entra.
- RF-SEG-05 — **Solo agregados**: el seguimiento no devuelve opciones elegidas, fallos, marcas, decisiones ni notas, ni siquiera a administradores.
- RF-SEG-06 — Estado vacío: «Sin residentes activos — el seguimiento aparece cuando un residente aprobado tiene un módulo asignado».
- RF-SEG-07 — Guardar `completed_at` (fecha de la última confirmación que completa el módulo) para distinguir completado en plazo/tarde ([PENDIENTE] mostrarlo: se guarda, no se muestra en el piloto).
- RF-SEG-08 — Fuera del piloto: exportación CSV/PDF e histórico de trimestres.
- RF-SEG-09 — Una pregunta retirada (Q14) sale a la vez del total y de las hechas del residente; sus confirmaciones se conservan. Todo se calcula por membresía en el hospital activo.

## Criterios de aceptación

- CA-SEG-01 — Con 300 preguntas a mitad de plazo y 120 hechas: 40 %, «Con retraso», faltan 30 para el ritmo.
- CA-SEG-02 — Revisar una pregunta ya confirmada o hacer un simulacro no suma; 30 confirmaciones nuevas → 150/300 = 50 %, «Al día».
- CA-SEG-03 — Tras el límite con 275/300: «Fuera de plazo» hasta completar; con 300: «Completado».
- CA-SEG-04 — La respuesta de `GET /api/tracking` no contiene campos privados (test de REG).
- CA-SEG-05 — Un residente no puede llamar a `/api/tracking` (403) y solo ve su propio progreso.
- CA-SEG-06 — Un tutor con actividad en vista de residente no aparece como fila.
- CA-SEG-07 — «Solo retrasos» devuelve únicamente `behind` y `overdue`.
- CA-SEG-08 — Sin residentes activos, devuelve lista vacía y la UI muestra el estado vacío.
- CA-SEG-09 — Con 150/300 hechas y una pregunta retirada que el residente tenía confirmada, el avance pasa a 149/299 y la confirmación sigue en BD.
- CA-SEG-10 — Con una pregunta retirada que el residente **no** había confirmado, el total baja a 299 y las hechas no cambian.
- CA-SEG-11 — Un residente con membresía en dos hospitales ve en `/api/progress` solo el avance del hospital activo; el seguimiento de un hospital nunca incluye al otro.
- CA-SEG-12 — Dado un tutor de R1 y R2, cuando pide el seguimiento, entonces solo recibe filas de residentes cuyo curso actual es R1 o R2 de sus itinerarios; el administrador, todas. De un residente inscrito además en otro itinerario, el tutor no recibe las filas de ese otro, y sus confirmaciones no se cuentan dos veces (#13).

## Historial de cambios

- 2026-12-29 — Alcance del tutor por curso: CA-SEG-12 (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Membresías (Q9) y preguntas retiradas (Q14); CA-SEG-09..11 (#2)

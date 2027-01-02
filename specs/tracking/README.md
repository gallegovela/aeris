# Mi progreso y Seguimiento (`SEG`) · M12 + M13

Estado: en desarrollo
Origen: `requisites.md` M12, M13, §4 «Seguimiento»; issues #2, #48.
Depende de: [rules-engine](../rules-engine/README.md), [practice](../practice/README.md), [modules](../modules/README.md), [courses](../courses/README.md)

## Objetivo

El residente ve su avance y estado por módulo y lo retoma; tutores y administradores ven el cumplimiento de sus residentes; Inicio muestra las cifras que salen del mismo cálculo.

## Requisitos funcionales

- RF-SEG-01 — **Mi progreso** (residente): por cada módulo asignado (obligatorio o no, la misma regla de acceso que [modules](../modules/README.md) RF-MOD-06), itinerario y curso, % de avance, hechas y pendientes, fechas de inicio y límite y estado, y «Retomar». El enlace al historial de simulacros propios solo existe cuando existe su pantalla (`/simulacros`, pieza de simulacros); lo añade la segunda de las dos piezas que llegue a `main` (#48).
- RF-SEG-02 — **Seguimiento docente**: filtros por módulo, residente y «Solo retrasos»; una fila por residente y módulo con alias, curso, módulo, plazo, hechas, pendientes, % y estado.
- RF-SEG-03 — El ritmo y los estados se calculan con `paceState` ([plataforma/design](../plataforma/design.md)): «Completado», «Al día», «Con retraso», «Fuera de plazo» y «Sin ritmo» (falta una fecha o no hay preguntas vigentes). «Retrasos» son «Con retraso» y «Fuera de plazo». Con retraso se muestra cuántas preguntas faltan para el ritmo. El estado se deriva de hechas y total, no de `module_completion` (#48).
- RF-SEG-04 — En Seguimiento solo entran residentes con membresía `active` y módulos **obligatorios** publicados. Quien no es residente del módulo no tiene fila. El tutor solo ve las filas de residentes cuyo curso actual, en el itinerario del módulo, está entre sus cursos efectivos; el administrador y el rol de plataforma en consulta, todas las del hospital, en solo lectura (#13, #48).
- RF-SEG-05 — **Solo agregados**: el seguimiento no devuelve opciones elegidas, fallos, marcas, decisiones ni notas, ni siquiera a administradores. Las filas identifican al residente por su alias: sin nombres ni correos.
- RF-SEG-06 — Estado vacío (texto del cliente): «Sin residentes activos» · «El seguimiento aparece cuando un residente aprobado tiene un módulo asignado.»
- RF-SEG-07 — `completed_at` (fecha de la confirmación que completa el módulo) lo guarda [practice](../practice/README.md) (#42). No se muestra (sin priorizar).
- RF-SEG-08 — Sin priorizar: exportación CSV/PDF e histórico de trimestres.
- RF-SEG-09 — Una pregunta retirada (Q14) sale a la vez del total y de las hechas del residente; sus confirmaciones se conservan. Todo se calcula por membresía en el hospital activo.
- RF-SEG-10 — «Retomar» abre el estudio en la **primera pendiente**; sin pendientes, donde abriría «Continuar con el estudio». «Continuar con el estudio» no cambia (#48).
- RF-SEG-11 — **Cifras de Inicio** ([dashboard](../dashboard/README.md), #48):
  - Tutor: «Avance» (suma de hechas / suma de totales de las filas de sus cursos) y «Atención» (número de residentes distintos con alguna fila con retraso o fuera de plazo). Sin nombres ni alias.
  - Residente, a partir de sus propios datos de Mi progreso: «Mis módulos» (cada módulo con % y estado), «Continuar estudiando» (el módulo sin completar con la fecha límite más antigua; los que no tienen fecha, al final; a igualdad, el orden del catálogo) y «Fecha límite» (la más próxima entre los módulos sin completar y no vencidos).

## Requisitos no funcionales

- RNF-SEG-01 — Todo se calcula al consultar, con consultas agregadas (ninguna por residente o por módulo). Sin tablas materializadas.
- RNF-SEG-02 — «Hoy» y los límites de día son de Europe/Madrid.

## Criterios de aceptación

- CA-SEG-01 — Con 300 preguntas a mitad de plazo y 120 hechas: 40 %, «Con retraso», faltan 30 para el ritmo.
- CA-SEG-02 — Revisar una pregunta ya confirmada no suma; 30 confirmaciones nuevas → 150/300 = 50 %, «Al día». (Que un simulacro no suma lo cubre CA-PRA-08, en la pieza de simulacros.)
- CA-SEG-03 — Tras el límite con 275/300: «Fuera de plazo» hasta completar; con 300: «Completado».
- CA-SEG-04 — La respuesta de `GET /api/tracking` no contiene campos privados, nombres ni correos.
- CA-SEG-05 — Un residente no puede llamar a `/api/tracking` (403) y solo ve su propio progreso.
- CA-SEG-06 — Un tutor o administrador que no es residente del módulo no aparece como fila.
- CA-SEG-07 — «Solo retrasos» devuelve únicamente `behind` y `overdue`.
- CA-SEG-08 — Sin residentes activos, devuelve lista vacía y la UI muestra el estado vacío.
- CA-SEG-09 — Con 150/300 hechas y una pregunta retirada que el residente tenía confirmada, el avance pasa a 149/299 y la confirmación sigue en BD.
- CA-SEG-10 — Con una pregunta retirada que el residente **no** había confirmado, el total baja a 299 y las hechas no cambian.
- CA-SEG-11 — Un residente con membresía en dos hospitales ve en `/api/progress` solo el avance del hospital activo; el seguimiento de un hospital nunca incluye al otro.
- CA-SEG-12 — Dado un tutor de R1 y R2, cuando pide el seguimiento, entonces solo recibe filas de residentes cuyo curso actual es R1 o R2 de sus itinerarios; el administrador, todas. De un residente inscrito además en otro itinerario, el tutor no recibe las filas de ese otro, y sus confirmaciones no se cuentan dos veces (#13).
- CA-SEG-13 — Dado un residente cuyo cursor está en otra pregunta, cuando pulsa «Retomar», entonces se abre la primera pendiente.
- CA-SEG-14 — Dado un tutor, entonces las cifras «Avance» y «Atención» coinciden con las filas de su Seguimiento y la respuesta no lleva nombres, alias ni correos.
- CA-SEG-15 — Dado un administrador de plataforma en consulta, entonces ve el Seguimiento del hospital como su administrador y no modifica nada.
- CA-SEG-16 — Dado un módulo no obligatorio, entonces aparece en «Mi progreso» y no en Seguimiento.
- CA-SEG-17 — Dado un viewport de 390 px, entonces «Mi progreso», «Seguimiento» e Inicio no desbordan.
- CA-SEG-18 — Dado un residente, cuando abre Inicio, entonces «Mis módulos», «Continuar estudiando» y «Fecha límite» salen de sus datos de Mi progreso según RF-SEG-11.

## Fuera de alcance

Simulacros y su historial; ranking y puntos; exportación; histórico de trimestres; «completado en plazo o tarde»; avisos; la cifra «Preguntas confirmadas» de Inicio.

## Historial de cambios

- 2027-01-01 — Diseño: RF-SEG-01..07 precisados, RF-SEG-10 y 11, CA-SEG-02, 04 y 06 reescritos, CA-SEG-13..18; se quitan «vista de residente» y «piloto» (#48)
- 2026-12-29 — Alcance del tutor por curso: CA-SEG-12 (#13)
- 2026-12-26 — Membresías (Q9) y preguntas retiradas (Q14); CA-SEG-09..11 (#2)
- 2026-12-25 — Creado (#2)

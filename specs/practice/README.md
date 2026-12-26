# Estudio guiado y simulacros (`PRA`) · M07 + M08

Estado: borrador
Origen: `requisites.md` M07, M08, §4 «Estudio en móvil» y «Simulacro», Q4, Q5; issue #2.
Depende de: [modules](../modules/README.md), [question-bank](../question-bank/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

### Estudio (M07)

- RF-PRA-01 — Presentar una pregunta (tema, enunciado, imagen con zoom, opciones A–F). Seleccionar y **confirmar**; tras confirmar se muestran solución, comentario, referencia y enlace.
- RF-PRA-02 — Una realización por pregunta y residente: la primera confirmación cuenta; repetir no suma ni cambia la respuesta guardada.
- RF-PRA-03 — Cada confirmación guarda la versión de la pregunta, la opción elegida (privada) y la fecha (año Madrid para imputación).
- RF-PRA-04 — Mapa numerado: actual / pendiente / contestada (y acierto/fallo solo al titular); saltar a cualquier pregunta; «volver a la primera pendiente»; filtros (favoritas, dudosas, falladas).
- RF-PRA-05 — Marcas personales: favorita y dudosa.
- RF-PRA-06 — Cursor: última posición por módulo; reanudación exacta.
- RF-PRA-07 — Revisar una pregunta confirmada muestra la respuesta y explicación guardadas (versión confirmada).
- RF-PRA-08 — Guardado inmediato en cada confirmación y marca.

### Simulacros (M08)

- RF-PRA-09 — Configurar nº de preguntas, temas, estado (todas, contestadas, falladas, favoritas, dudosas, incluidas no estudiadas), mezclar opciones, tiempo (0 = sin límite). Solo si `simulations_allowed`.
- RF-PRA-10 — Intento con instantánea de versiones, navegación, cambio de respuestas o en blanco, guardado continuo.
- RF-PRA-11 — **Temporizador en servidor** (`deadline_at`); al vencer con la web cerrada, al volver se corrige lo guardado.
- RF-PRA-12 — Nota = aciertos / total de preguntas del intento × 10 (0–10, sin penalización; en blanco no acierta) (Q4).
- RF-PRA-13 — Historial: continuar abiertos, revisar entregados con respuestas comentadas.
- RF-PRA-14 — Los simulacros no escriben en `question_confirmation` ni afectan avance ni ranking.
- RF-PRA-15 — Preguntas retiradas (Q14): una pregunta retirada deja de ofrecerse en estudio y en simulacros nuevos; un simulacro **ya realizado conserva su nota**, congelada con las versiones de `attempt_item.version_id`, y sigue pudiéndose revisar. Todo el estado de práctica es por membresía del hospital activo.

## Criterios de aceptación

- CA-PRA-01 — Fallar, salir y volver: el contador avanza una sola vez, se conserva la posición.
- CA-PRA-02 — Confirmar dos veces la misma pregunta (también concurrentes) no cambia el avance ni la respuesta guardada.
- CA-PRA-03 — Editar la pregunta tras confirmar: sigue contando y se muestra la versión confirmada.
- CA-PRA-04 — En móvil (390 px) la imagen se amplía con zoom.
- CA-PRA-05 — La solución del simulacro solo aparece tras entregar o vencer.
- CA-PRA-06 — Intento vencido con la web cerrada: al consultarlo está corregido con las respuestas guardadas y nota calculada.
- CA-PRA-07 — Nota: 6 aciertos de 10 (1 en blanco) = 6,0.
- CA-PRA-08 — Entregar simulacros no cambia avance ni ranking.
- CA-PRA-09 — Otro usuario (tutor, admin u otro residente) no puede leer intentos, notas, respuestas ni marcas (403/404).
- CA-PRA-10 — Con un módulo sin simulacros permitidos, crear intento da 403.
- CA-PRA-11 — Dado un simulacro entregado con nota 6,0, cuando después se retira o se edita una de sus preguntas, entonces la nota y la revisión (con la versión usada) no cambian, y las preguntas retiradas no aparecen en simulacros nuevos.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q14 (retiradas) y nota congelada; membresía (Q9); CA-PRA-11 (#2)

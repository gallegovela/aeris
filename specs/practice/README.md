# Estudio guiado y simulacros (`PRA`) · M07 + M08

Estado: diseñado (estudio guiado, #42); simulacros pendientes (ola 4)
Origen: `requisites.md` M07, M08, §4 «Estudio en móvil» y «Simulacro», Q4, Q5, Q14, Q37, Q38, Q40; issues #2, #42.
Depende de: [modules](../modules/README.md), [question-bank](../question-bank/README.md), [rules-engine](../rules-engine/README.md), [files](../files/README.md)

Se construye en dos piezas seguidas (Q37): primero el estudio guiado (M07, #42) y después los simulacros (M08).

## Requisitos funcionales

### Estudio (M07)

- RF-PRA-01 — Presentar una pregunta (tema, enunciado, imagen con zoom, opciones A–F). Seleccionar y **confirmar**; tras confirmar se muestran solución, comentario, referencia y enlace. Antes de confirmar, nada de eso sale del servidor (#42).
- RF-PRA-02 — Una realización por pregunta y residente: la primera confirmación cuenta; repetir no suma ni cambia la respuesta guardada.
- RF-PRA-03 — Cada confirmación guarda la versión de la pregunta, la opción elegida (privada) y la fecha (año Madrid para imputación). Si la pregunta se editó entre que se cargó y se confirmó, la confirmación se rechaza y se vuelve a cargar (#42).
- RF-PRA-04 — Mapa numerado: actual / pendiente / contestada (y acierto/fallo solo al titular); saltar a cualquier pregunta; «volver a la primera pendiente»; filtros (favoritas, dudosas, falladas). El número es el de la pregunta en el banco (#42).
- RF-PRA-05 — Marcas personales: favorita y dudosa.
- RF-PRA-06 — Cursor: última posición por módulo; reanudación exacta. Si la pregunta del cursor ya no se ofrece, se abre la primera pendiente y, sin pendientes, la primera (#42).
- RF-PRA-07 — Revisar una pregunta confirmada muestra la respuesta y explicación guardadas (versión confirmada), con su imagen aunque la pregunta se haya editado (#42).
- RF-PRA-08 — Guardado inmediato en cada confirmación y marca.
- RF-PRA-16 — Solo estudia quien ve el módulo como residente (RF-MOD-06), también tras el plazo o el cambio de curso si lo empezó y sigue publicado. El equipo docente comprueba el contenido con la vista previa del banco (Q38) (#42).
- RF-PRA-17 — Al confirmar la última pregunta pendiente el módulo queda marcado como completado, una sola vez. La marca se conserva aunque después se añadan preguntas (#42).
- RF-PRA-18 — La ficha del módulo ofrece «Continuar con el estudio» solo a quien puede estudiarlo (#42).

### Simulacros (M08)

- RF-PRA-09 — Configurar nº de preguntas (sin tope; hasta todo el banco, Q40), temas, estado (todas, contestadas, falladas, favoritas, dudosas, incluidas no estudiadas), mezclar opciones, tiempo (0 = sin límite). Solo si `simulations_allowed`.
- RF-PRA-10 — Intento con instantánea de versiones, navegación, cambio de respuestas o en blanco, guardado continuo.
- RF-PRA-11 — **Temporizador en servidor** (`deadline_at`); al vencer con la web cerrada, al volver se corrige lo guardado.
- RF-PRA-12 — Nota = aciertos / total de preguntas del intento × 10 (0–10, sin penalización; en blanco no acierta) (Q4).
- RF-PRA-13 — Historial: continuar abiertos, revisar entregados con respuestas comentadas.
- RF-PRA-14 — Los simulacros no escriben en `question_confirmation` ni afectan avance ni ranking.
- RF-PRA-15 — Preguntas retiradas (Q14): una pregunta retirada deja de ofrecerse en estudio y en simulacros nuevos y sale del total; un simulacro **ya realizado conserva su nota**, congelada con las versiones de `attempt_item.version_id`, y sigue pudiéndose revisar. Todo el estado de práctica es por membresía del hospital activo.

## Criterios de aceptación

### Estudio (M07)

- CA-PRA-01 — Fallar, salir y volver: el contador avanza una sola vez, se conserva la posición.
- CA-PRA-02 — Confirmar dos veces la misma pregunta (también concurrentes) no cambia el avance ni la respuesta guardada.
- CA-PRA-03 — Editar la pregunta tras confirmar: sigue contando y se muestra la versión confirmada.
- CA-PRA-04 — En móvil (390 px) la imagen se amplía con zoom.
- CA-PRA-09 — Otro usuario (tutor, admin, otro residente o la plataforma) no puede leer intentos, notas, respuestas, marcas ni cursor: ninguna ruta se los entrega (403/404 o solo sus propios datos). En #42: respuestas, marcas y cursor.
- CA-PRA-12 — Dado un residente, cuando pide una pregunta sin confirmar, entonces la respuesta no incluye la solución, el comentario, la referencia ni el enlace (#42).
- CA-PRA-13 — Dado un módulo no asignado, en borrador o de otro hospital, cuando un residente pide estudiarlo, entonces 404 (#42).
- CA-PRA-14 — Dado un tutor o administrador que no es residente del módulo, entonces no puede estudiarlo ni confirmar respuestas en él (404) (#42).
- CA-PRA-15 — Dado un módulo con el plazo vencido, cuando el residente confirma una pendiente, entonces se guarda y cuenta (#42).
- CA-PRA-16 — Dada una pregunta editada después de cargarla, cuando se confirma la versión anterior, entonces 409 y no se guarda nada (#42).
- CA-PRA-17 — Dada la última pregunta pendiente, cuando se confirma (también a la vez que otra), entonces el módulo queda marcado como completado una sola vez (#42).
- CA-PRA-18 — Dada una pregunta confirmada cuya imagen subida ya no está en la versión actual, cuando su titular la pide y sigue viendo el módulo como residente, entonces 200; quien no la confirmó recibe 404 (#42).
- CA-PRA-19 — Dado un residente que estudia, cuando marca preguntas, filtra el mapa y salta entre ellas, entonces las marcas se conservan, el filtro muestra solo las que cumplen, «volver a la primera pendiente» lleva a ella y al volver se abre la última vista (#42).
- CA-PRA-20 — Dada una pregunta retirada, entonces no aparece en el mapa, no se puede pedir ni confirmar (404) y no cuenta en el total (#42).
- CA-PRA-21 — Dada la ficha, entonces «Continuar con el estudio» abre el estudio para quien puede estudiar y no aparece para los demás; la pantalla de estudio no desborda a 390 px (#42).

### Simulacros (M08)

- CA-PRA-05 — La solución del simulacro solo aparece tras entregar o vencer.
- CA-PRA-06 — Intento vencido con la web cerrada: al consultarlo está corregido con las respuestas guardadas y nota calculada.
- CA-PRA-07 — Nota: 6 aciertos de 10 (1 en blanco) = 6,0.
- CA-PRA-08 — Entregar simulacros no cambia avance ni ranking.
- CA-PRA-10 — Con un módulo sin simulacros permitidos, crear intento da 403.
- CA-PRA-11 — Dado un simulacro entregado con nota 6,0, cuando después se retira o se edita una de sus preguntas, entonces la nota y la revisión (con la versión usada) no cambian, y las preguntas retiradas no aparecen en simulacros nuevos.

## Fuera de alcance de #42

Simulacros, casos clínicos, Seguimiento, «Mi progreso», cifras de los paneles de Inicio y uso sin conexión.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q14 (retiradas) y nota congelada; membresía (Q9); CA-PRA-11 (#2)
- 2027-01-01 — Estudio guiado: RF-PRA-01, 03, 04, 06, 07 ampliados; RF-PRA-16..18; CA-PRA-09 ampliado; CA-PRA-12..21; sin tope en simulacros (Q40) (#42)

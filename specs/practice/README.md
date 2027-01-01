# Estudio guiado y simulacros (`PRA`) · M07 + M08

Estado: diseñado (estudio guiado, #42; simulacros, #47)
Origen: `requisites.md` M07, M08, §4 «Estudio en móvil» y «Simulacro», Q4, Q5, Q14, Q37, Q38, Q40; issues #2, #42, #47.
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

- RF-PRA-09 — Configurar nº de preguntas (sin tope; hasta todo el banco, Q40), temas, estado (todas, contestadas, falladas, favoritas, dudosas), mezclar opciones, tiempo en minutos (0 = sin límite). «Todas» incluye las no estudiadas; los demás estados salen de los datos del **estudio guiado**, no de simulacros anteriores. Las preguntas se eligen y se ordenan al azar. Solo si `simulations_allowed` (#47).
- RF-PRA-10 — Intento con instantánea de versiones y de orden de opciones, navegación, cambio de respuestas o en blanco, guardado de cada respuesta al elegirla. Una respuesta que el servidor no aceptó no se muestra como guardada y se avisa (#47).
- RF-PRA-11 — **Temporizador en servidor** (`deadline_at`); desde el límite no se guardan respuestas; al vencer con la web cerrada, al volver se corrige lo guardado (#47).
- RF-PRA-12 — Nota = aciertos / total de preguntas del intento × 10 (0–10, sin penalización; en blanco no acierta) (Q4).
- RF-PRA-13 — Historial: continuar abiertos, revisar entregados con respuestas comentadas.
- RF-PRA-14 — Los simulacros no escriben en `question_confirmation` ni afectan avance ni ranking.
- RF-PRA-15 — Preguntas retiradas (Q14): una pregunta retirada deja de ofrecerse en estudio y en simulacros nuevos y sale del total; un simulacro **ya realizado conserva su nota**, congelada con las versiones de `attempt_item.version_id`, y sigue pudiéndose revisar. En un simulacro **abierto** al retirarla, la pregunta sigue en él, se puede responder y cuenta en su nota (#47). Todo el estado de práctica es por membresía del hospital activo.
- RF-PRA-19 — Simulan solo quienes pueden estudiar el módulo (RF-PRA-16). Si el módulo deja de permitir simulacros, no se crean más, pero los ya creados se pueden continuar y revisar. Si el módulo deja de ser accesible (p. ej., despublicado), sus intentos se conservan y no se muestran (#47).
- RF-PRA-20 — Si se piden más preguntas de las que cumplen los filtros, se usan todas las que cumplen; si no cumple ninguna, se avisa y no se crea nada (#47).
- RF-PRA-21 — Pantalla «Simulacros» (menú) con el historial propio; la ficha ofrece «Generar simulacro» a quien puede estudiar un módulo que los permite (#47).
- RF-PRA-22 — Con las opciones mezcladas, la nota corresponde a la opción elegida y la revisión muestra las opciones en el orden del banco, con la elegida marcada (#47).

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
- CA-PRA-22 — Dado un intento con opciones mezcladas, cuando se entrega, entonces la nota corresponde a la opción elegida y la revisión muestra el orden del banco (#47).
- CA-PRA-23 — Dado un intento vencido, cuando se intenta guardar una respuesta, entonces 409 y la nota usa solo lo guardado antes del límite (#47).
- CA-PRA-24 — Dado un tutor, administrador o plataforma que no es residente del módulo, cuando pide crear un intento, entonces se rechaza (404; 403 sin membresía) sin crear nada (#47).
- CA-PRA-25 — Dados filtros con 5 preguntas y 20 pedidas, entonces el intento tiene 5; con 0, 422 (#47).
- CA-PRA-26 — Dada una pregunta con imagen editada después de crear el intento, entonces el titular ve la imagen de su versión y otro residente sin ella recibe 404 (#47).
- CA-PRA-27 — Dado un módulo al que se le quitan los simulacros, entonces el historial sigue accesible y crear da 403 (#47).
- CA-PRA-28 — Dado un viewport de 390 px, entonces configuración, intento, revisión e historial no desbordan (#47).
- CA-PRA-29 — Dado un residente con un intento abierto y otro entregado, cuando entra en «Simulacros», entonces continúa el abierto con lo guardado y revisa el entregado; la ficha ofrece «Generar simulacro» solo según RF-PRA-21 (#47).
- CA-PRA-30 — Dado un módulo que deja de ser accesible, entonces sus intentos no salen en el historial y cada ruta de intento da 404; al volver a ser accesible reaparecen (#47).
- CA-PRA-31 — Dadas dos entregas simultáneas, o una entrega a la vez que un guardado, entonces el intento se cierra una sola vez y la nota coincide con las respuestas guardadas en él (#47).

## Fuera de alcance de #42

Simulacros, casos clínicos, Seguimiento, «Mi progreso», cifras de los paneles de Inicio y uso sin conexión.

## Fuera de alcance de #47

Mi progreso y Seguimiento, ranking, cifras de Inicio, uso sin conexión, borrado de intentos y estadísticas entre intentos.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q14 (retiradas) y nota congelada; membresía (Q9); CA-PRA-11 (#2)
- 2027-01-01 — Estudio guiado: RF-PRA-01, 03, 04, 06, 07 ampliados; RF-PRA-16..18; CA-PRA-09 ampliado; CA-PRA-12..21; sin tope en simulacros (Q40) (#42)
- 2027-01-01 — Simulacros: RF-PRA-09..11 precisados; RF-PRA-19..22; CA-PRA-22..31 (#47)

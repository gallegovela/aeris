# Banco de preguntas (`BNK`) · M10

Estado: diseñado
Origen: `requisites.md` M10, NF-07, NF-08, Q5, Q14, Q38; issues #2 y #38.
Depende de: [modules](../modules/README.md), [files](../files/README.md), [rules-engine](../rules-engine/README.md)

## Objetivo

El equipo docente crea, edita, retira, previsualiza, importa y exporta las preguntas de cada módulo, y con ellas puede publicarlo.

## Acceso

- **Escribir** (crear, editar, retirar, importar): tutor de un itinerario del módulo y administrador del hospital.
- **Leer** (listar, ver, previsualizar, exportar, descargar la plantilla): los mismos y la consulta de plataforma (#38).
- El residente no accede al banco.

## Requisitos funcionales

- RF-BNK-01 — Se entra desde el menú «Banco de preguntas», con selector de módulo, o desde la tarjeta y la ficha del módulo. Muestra el nombre del módulo, su estado, el aviso piloto, «Configurar módulo» (a quien puede editarlo), el resumen «N preguntas · M temas», el listado numerado con buscador y filtro por tema, y las acciones «Vista previa», «Editar» y «Eliminar» (#38; sustituye a «Probar estudio», Q38).
- RF-BNK-02 — Crear y editar pregunta: tema y enunciado obligatorios; imagen opcional (subida o enlace HTTPS, nunca ambas); de 2 a 6 opciones con letras consecutivas A–F y textos distintos; exactamente una correcta; comentario explicativo **obligatorio**; referencia y enlace HTTPS opcionales. Las imágenes por enlace se cargan en el navegador sin enviar `Referer` (#38).
- RF-BNK-03 — **Editar crea siempre una versión nueva** (Q5): las confirmaciones previas siguen contando y apuntan a su versión.
- RF-BNK-04 — Eliminar = retirar: la pregunta sale del listado, del total y del mapa; las confirmaciones se conservan pero dejan de contar (Q14). El número de una pregunta retirada no se reutiliza.
- RF-BNK-05 — Importar CSV con las columnas `Tema, Pregunta, A, B, C, D, E, F, Correcta, Comentario, Referencia, Enlace, Imagen`; plantilla descargable; **añade** filas, omite y notifica los enunciados repetidos y notifica los errores por fila sin abortar las válidas.
- RF-BNK-06 — Exportar CSV con el mismo formato las preguntas vigentes, en su orden.
- RF-BNK-07 — Los temas deben coincidir con el temario del módulo para los filtros; si no coinciden, aviso (no error) al escribirlos, en el listado y en el informe de importación.
- RF-BNK-08 — La consulta de plataforma lee, previsualiza y exporta el banco; no crea, edita, retira ni importa (#38).
- RF-BNK-09 — **Vista previa** (Q38): muestra la pregunta como la verá el alumno y, al confirmar una opción, la solución y el comentario. No guarda nada. El componente de presentación lo reutiliza `practice` (#38).
- RF-BNK-10 — Un módulo publicado no puede quedarse sin preguntas: retirar la última vigente se rechaza y pide despublicar antes (como RF-MOD-04 con los destinatarios) (#38).
- RF-BNK-11 — Un residente lee la imagen subida de una pregunta solo si está en la versión actual de una pregunta vigente de un módulo que ve como residente. Además, lee la de una versión antigua que él confirmó, con la misma condición sobre la pregunta y el módulo ([practice](../practice/README.md) CA-PRA-18). También lee la de las versiones congeladas en sus propios simulacros, aunque la pregunta se haya editado o retirado, mientras vea el módulo como residente (CA-PRA-26) (#38, #42, #47).
- RF-BNK-12 — Formato del CSV (#38):
  - UTF-8, con o sin BOM; separador `,` o `;` detectado automáticamente. Se exporta con BOM y `;`.
  - `Imagen` admite un enlace HTTPS o la referencia interna `aeris-imagen:<id>` de una imagen subida de pregunta del mismo hospital; cualquier otra cosa es error de esa fila.
  - Un enunciado repetido frente a las preguntas vigentes del módulo o frente a una fila anterior del fichero se omite y se notifica. El alta y la edición manuales no se bloquean por repetición.
  - Las celdas que una hoja de cálculo ejecutaría como fórmula (`=`, `+`, `-`, `@`, tabulador, retorno) se neutralizan al exportar, de forma reversible al importar.
  - Tamaño máximo: 2 MB.

## Reglas y validaciones

- Longitudes máximas: tema 120, enunciado 4.000, opción 1.000, comentario 4.000, referencia 500, enlaces 2.000.
- Los textos se guardan sin espacios sobrantes al principio y al final y con saltos de línea normalizados.
- «Opciones distintas»: se comparan sin contar espacios repetidos; las mayúsculas y los acentos distinguen.
- «Enunciado repetido»: se compara sin mayúsculas, acentos ni espacios repetidos (la `ñ` distingue).

## Criterios de aceptación

- CA-BNK-01 — Dada una pregunta con 1 opción, sin comentario o con dos opciones iguales, entonces 422.
- CA-BNK-02 — Dada una pregunta confirmada por un residente, cuando se edita, entonces existe versión 2, la confirmación sigue referenciando la versión 1 y el avance no cambia.
- CA-BNK-03 — Dado un CSV con 3 filas válidas, 1 repetida y 1 con error, entonces se importan 3 y el informe lista la fila repetida y la fila con error.
- CA-BNK-04 — Dado un CSV exportado, cuando se reimporta en otro módulo del mismo hospital, entonces se crean las mismas preguntas, también las que tienen imagen subida (salvo los enunciados repetidos, RF-BNK-12).
- CA-BNK-05 — Dado un residente, cuando llama a `/api/modules/:id/questions`, entonces 403.
- CA-BNK-06 — Dada una pregunta retirada, entonces el total del módulo baja en 1.
- CA-BNK-07 — El seed contiene 12 preguntas (3 por tema) del piloto con comentario.
- CA-BNK-08 — Dado un módulo en borrador con destinatarios y sin preguntas, cuando el tutor crea una pregunta y publica, entonces el residente ve el módulo con «1 pregunta» (#38).
- CA-BNK-09 — Dado un módulo publicado con una sola pregunta vigente, cuando se retira, entonces 422 y sigue vigente (#38).
- CA-BNK-10 — Dado un tutor de otro itinerario o un docente de otro hospital, cuando pide o modifica una pregunta o el banco, entonces 404 y nada cambia (#38).
- CA-BNK-11 — Dado un administrador de plataforma en consulta, cuando abre el banco, entonces lo ve y puede exportarlo; crear, editar, retirar e importar se rechazan y nada cambia (#38).
- CA-BNK-12 — Dada una vista previa, cuando el docente confirma una opción, entonces ve la solución y no se guarda ninguna confirmación ni respuesta (#38).
- CA-BNK-13 — Dado un residente, cuando pide la imagen de una pregunta de un módulo publicado y asignado, entonces 200; si el módulo está en borrador, no asignado o la pregunta retirada o la imagen solo en una versión anterior que no ha confirmado, 404 (#38, #42).
- CA-BNK-14 — Dado un CSV con BOM y separador `;`, cuando se importa, entonces se crean las preguntas (#38).
- CA-BNK-15 — Dado un enunciado que empieza por `=`, cuando se exporta y se reimporta, entonces el fichero lo lleva neutralizado y la pregunta queda idéntica (#38).
- CA-BNK-16 — Dado un tutor, cuando entra por el menú y elige un módulo, entonces ve «N preguntas · M temas», puede buscar y filtrar por tema y un tema fuera del temario sale con aviso sin impedir guardar (#38).
- CA-BNK-17 — Dada una pregunta con imagen por enlace, cuando se muestra, entonces la imagen se pide con `referrerpolicy="no-referrer"` (#38).

## Fuera de alcance

Estudio, simulacros, casos, reordenar preguntas, restaurar retiradas, ficheros ZIP de imágenes, indicadores de los paneles de Inicio y copias de seguridad.

## Decisiones

| Fecha | Decisión | Quién |
| --- | --- | --- |
| 2026-12-25 | Editar crea versión nueva; las confirmaciones siguen contando (Q5) | Responsable del producto |
| 2026-12-30 | Vista previa por pregunta en lugar de la vista de residente (Q38) | Responsable del proyecto |

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — RF-BNK-11: imagen de las versiones de los simulacros propios (#47)
- 2027-01-01 — RF-BNK-11 y CA-BNK-13: quien confirmó una versión anterior lee su imagen (#42)
- 2027-01-01 — Acceso de lectura y consulta de plataforma, selector de módulo, vista previa, última pregunta de un publicado, imágenes para el residente y formato CSV: RF-BNK-01, 02, 04..07 ampliados, RF-BNK-08..12, CA-BNK-04 ampliado, CA-BNK-08..17 (#38)

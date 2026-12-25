# Banco de preguntas (`BNK`) · M10

Estado: borrador
Origen: `requisites.md` M10, NF-07, NF-08, Q5; issue #2.
Depende de: [modules](../modules/README.md), [files](../files/README.md)

## Requisitos funcionales

- RF-BNK-01 — Listado numerado por módulo con resumen «N preguntas · M temas», buscador y filtro por tema; acciones Editar y Eliminar; «Probar estudio» abre la vista de residente.
- RF-BNK-02 — Crear/editar pregunta: tema y enunciado obligatorios; imagen opcional (subida o enlace HTTPS); 2–6 opciones con letras consecutivas A–F y textos distintos; exactamente una correcta; comentario explicativo **obligatorio**; referencia y enlace HTTPS opcionales.
- RF-BNK-03 — **Editar crea versión nueva** (Q5): las confirmaciones previas siguen contando y apuntan a su versión.
- RF-BNK-04 — Eliminar = retirar (`retired_at`): la pregunta sale del total y del mapa; las confirmaciones se conservan pero dejan de contar para el avance del módulo (Q14, propuesta por defecto).
- RF-BNK-05 — Importar CSV UTF-8 con columnas `Tema, Pregunta, A, B, C, D, E, F, Correcta, Comentario, Referencia, Enlace, Imagen`; plantilla descargable; **añade** filas, detecta enunciados repetidos (mismo módulo, comparación normalizada) y informa de errores por fila sin abortar las válidas.
- RF-BNK-06 — Exportar CSV con el mismo formato.
- RF-BNK-07 — Los temas deben coincidir con el temario del módulo para los filtros; si no coincide, aviso (no error).

## Criterios de aceptación

- CA-BNK-01 — Dada una pregunta con 1 opción, sin comentario o con dos opciones iguales, entonces 422.
- CA-BNK-02 — Dada una pregunta confirmada por un residente, cuando se edita, entonces existe versión 2, la confirmación sigue referenciando la versión 1 y el avance no cambia.
- CA-BNK-03 — Dado un CSV con 3 filas válidas, 1 repetida y 1 con error, entonces se importan 3 y el informe lista fila repetida y fila con error.
- CA-BNK-04 — Dado un CSV exportado, cuando se reimporta en otro módulo, entonces se crean las mismas preguntas.
- CA-BNK-05 — Dado un residente, cuando llama a `/api/modules/:id/questions` (banco docente), entonces 403.
- CA-BNK-06 — Dada una pregunta retirada, entonces el total del módulo baja en 1.
- CA-BNK-07 — El seed contiene 12 preguntas (3 por tema) del piloto con comentario.

## Historial de cambios

- 2026-12-25 — Creado (#2)

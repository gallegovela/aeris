# Casos clínicos (`CAS`) · M09

Estado: diseñado
Origen: `requisites.md` M09 y §6 (Q38, Q41); `aeris.md` §4; issues #2 y #43.
Depende de: [modules](../modules/README.md), [files](../files/README.md), [rules-engine](../rules-engine/README.md)

## Objetivo

El equipo docente crea, previsualiza y publica casos clínicos ficticios dentro de un módulo; el residente toma una decisión y recibe la explicación docente. La actividad es voluntaria y privada.

## Actores y permisos

| Rol | Qué puede hacer |
| --- | --- |
| Tutor (itinerarios del módulo) y administrador | Ver, crear, editar, previsualizar, publicar y despublicar casos |
| Rol de plataforma en consulta | Ver y previsualizar; no modifica |
| Residente | Ver los casos publicados de un módulo que ve como residente, y decidir |

## Requisitos funcionales

- RF-CAS-01 — Docente: crear y editar casos dentro de un módulo (título, texto, imagen opcional, opciones de decisión, explicación docente), con estado borrador o publicado. Cambiar el contenido crea una **versión nueva**; publicar, despublicar o guardar sin cambios **no** (#43).
- RF-CAS-02 — Residente: lee el caso, toma **una decisión** y recibe la explicación. Una decisión por versión del caso; si el contenido cambia puede resolverse de nuevo. Si el caso cambia mientras lo lee, la decisión no se guarda y se le pide revisarlo (#43).
- RF-CAS-03 — La actividad es voluntaria y no da puntos ni afecta a avance, seguimiento o ranking.
- RF-CAS-04 — La decisión es privada (solo el titular). Ninguna vista docente muestra decisiones ni recuentos por opción.
- RF-CAS-05 — Sin datos de pacientes (aviso en la edición; casos ficticios).
- RF-CAS-06 — Estructura (Q41): **una sola decisión** entre 2 y 6 opciones distintas, una de ellas marcada como **opción de referencia**, y explicación docente. La explicación y la opción de referencia solo llegan al residente después de decidir. Estado por caso: borrador o publicado.
- RF-CAS-07 — Acceso docente por itinerario: tutor de los itinerarios del módulo y administrador; lectura y escritura separadas, y la consulta de plataforma solo lee (#43).
- RF-CAS-08 — Vista previa (Q38): el docente ve el caso como lo verá el alumno, elige una opción y ve la explicación; no se guarda nada (#43).
- RF-CAS-09 — Imagen solo por subida. El residente la lee únicamente si pertenece a la versión vigente de un caso publicado de un módulo que ve (#43).
- RF-CAS-10 — Pantallas: el docente edita en el Banco de preguntas, pestaña «Casos»; el residente entra desde «Casos clínicos» en la ficha del módulo. No se eliminan casos: para dejar de ofrecer uno se pasa a borrador (#43).

## Criterios de aceptación

- CA-CAS-01 — Dado un caso publicado, cuando el residente decide, entonces se guarda una decisión para esa versión y ve la explicación y la opción de referencia.
- CA-CAS-02 — Dada una decisión existente, cuando decide de nuevo en la misma versión, entonces 409 y se conserva la primera.
- CA-CAS-03 — Dado un caso cuyo contenido se edita (versión 2), cuando el residente lo abre, entonces puede decidir de nuevo; la decisión de la versión 1 se conserva.
- CA-CAS-04 — Dado un caso en borrador, cuando lo pide un residente, entonces 404 y no aparece en su lista.
- CA-CAS-05 — Decidir casos no cambia avance, seguimiento ni ranking.
- CA-CAS-06 — Tutor, administrador o plataforma no pueden leer decisiones de residentes (404/403; ninguna respuesta docente las incluye).
- CA-CAS-07 — El seed de pruebas contiene los 2 casos ficticios publicados (dolor en hipocondrio derecho; dolor en fosa ilíaca izquierda).
- CA-CAS-08 — Dado un caso ya decidido, cuando se despublica y se vuelve a publicar sin cambiar el contenido, o se guarda sin cambios, entonces sigue decidido y no hay versión nueva.
- CA-CAS-09 — Dado un caso publicado sin decidir, cuando el residente lo pide, entonces la respuesta no incluye la explicación ni la opción de referencia.
- CA-CAS-10 — Dado un tutor de otro itinerario o un docente de otro hospital, cuando pide o modifica un caso, entonces 404 sin cambios.
- CA-CAS-11 — Dado un administrador de plataforma en consulta, entonces ve los casos y no puede crear ni editar.
- CA-CAS-12 — Dada una vista previa, cuando el docente elige una opción, entonces ve la explicación y no se guarda nada.
- CA-CAS-13 — Dado un residente, cuando pide la imagen de un caso en borrador o de un módulo que no ve, entonces 404; la de un caso publicado que ve, 200.
- CA-CAS-14 — Dado un módulo, el docente llega a los casos por la pestaña «Casos» del banco y el residente por «Casos clínicos» en la ficha, y las pantallas no desbordan a 390 px.
- CA-CAS-15 — Dado un residente que lee la versión 1, cuando el caso pasa a la versión 2 antes de que confirme, entonces 409 y no se guarda ninguna decisión.

## Fuera de alcance

Casos de varias etapas o respuesta libre, puntos, estadísticas de decisiones, historial de decisiones anteriores en pantalla, enlaces de imagen externos, importación por CSV y borrado de casos.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — Cierre de RF-CAS-06 con Q41; RF-CAS-07..10 y CA-CAS-08..15; publicar no crea versión (#43)

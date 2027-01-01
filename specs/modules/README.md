# Módulos formativos (`MOD`) · M04 + M05 + M06

Estado: en desarrollo
Origen: `requisites.md` M04, M05, M06; issues #2, #13, #31; decisiones Q36, Q39 y Q43 de #1.
Depende de: [rules-engine](../rules-engine/README.md), [auth](../auth/README.md), [courses](../courses/README.md), [layout](../layout/README.md). No depende de `files` (las portadas son ilustraciones fijas) ni de `profiles`.

## Objetivo

El equipo docente crea, configura y publica módulos, y el residente ve en el catálogo y en la ficha los que le corresponden. El módulo contiene después las preguntas, los casos, la bibliografía y el avance.

## Actores y permisos

| Quién | Ve | Crea y edita |
| --- | --- | --- |
| Tutor | Todos los módulos de sus itinerarios, borradores incluidos | Los de sus itinerarios |
| Administrador del hospital | Todos los del hospital | Todos |
| Consulta de plataforma (#27) | Como el administrador | Nada (el servidor lo rechaza) |
| Residente | Los publicados asignados a su curso actual o a él, y los publicados que ya empezó | Nada |

Con varios roles se suma lo que da cada uno. «Empezó» = tiene al menos una pregunta confirmada del módulo. El avance que ve una persona es solo el suyo.

## Requisitos funcionales

- RF-MOD-01 — Catálogo «Módulos formativos»: pestañas Todos/Publicados/Borradores con contador (docentes), buscador por nombre y conmutador tarjetas/lista. El residente no tiene pestañas, solo ve los módulos de la tabla anterior, su tarjeta indica «Fuera de plazo» cuando no lo ha completado pasado el límite y no muestra las herramientas docentes (#31).
- RF-MOD-02 — Crear módulo: nace borrador.
- RF-MOD-03 — Configurar módulo con los campos y límites de M05: nombre ≤ 90, portada (1–6), descripción ≤ 1.500, temario ≤ 15.000 (un tema por línea), cursos del itinerario, residentes concretos del mismo itinerario (#13), inicio y límite (límite ≥ inicio; pueden quedar abiertas), estudio obligatorio, permitir simulacros, otras actividades (título y enlace HTTPS), bibliografía (título y enlace HTTPS obligatorios, fuente opcional), publicar para residentes asignados y aviso de contenido piloto. El itinerario se elige al crear y no cambia. El tutor elige residentes por alias, sin nombres ni correos (#31).
- RF-MOD-04 — Publicar exige ≥ 1 pregunta vigente y ≥ 1 destinatario (curso o residente). Un módulo publicado no puede quedarse sin destinatarios (#31).
- RF-MOD-05 — Ficha del módulo: portada, nombre, descripción, temario, cursos, calendario, aviso piloto, actividades (Continuar con el estudio, Generar simulacro si está permitido, Casos clínicos), bibliografía, otras actividades y avance propio. «Generar simulacro» es un enlace que solo ve quien accede como residente, si el módulo permite simulacros ([practice](../practice/README.md) RF-PRA-21) (#47). «Continuar con el estudio» abre el estudio y solo se muestra a quien puede estudiar ([practice](../practice/README.md) RF-PRA-18) (#42). «Casos clínicos» es un enlace a los casos del módulo que solo ve quien accede como residente; el equipo docente no lo ve y entra por el Banco de preguntas ([clinical-cases](../clinical-cases/README.md), #43).
- RF-MOD-06 — Un residente que empezó el módulo y sigue publicado puede repasar tras el plazo o tras cambiar de curso. Las fechas no limitan el acceso.
- RF-MOD-07 — Fechas interpretadas en Europe/Madrid; el límite incluye el día completo.
- RF-MOD-08 — Enlaces HTTPS libres son enlaces externos normales (`rel="noopener noreferrer" target="_blank"`), sin incrustar.
- RF-MOD-09 — Para retirar un módulo de la vista de los residentes basta con despublicarlo. No hay archivado, duplicado ni cierre de convocatoria (Q43 de #1).
- RF-MOD-10 — Sin carga automática en producción: los módulos los crea el equipo docente desde la web (Q39 de #1). El catálogo de 7 módulos existe solo en el seed de pruebas (#31).

## Criterios de aceptación

- CA-MOD-01 — Dado un residente R1, cuando abre Módulos, entonces ve solo los publicados asignados a su curso o a él (más los que ya empezó, CA-MOD-05).
- CA-MOD-02 — Dado un tutor, cuando crea un módulo, entonces es borrador y no aparece a residentes.
- CA-MOD-03 — Dado un módulo sin preguntas vigentes o sin destinatarios, cuando se publica, entonces 422 y sigue en borrador; y dado uno publicado, cuando se le quitan todos los destinatarios, entonces 422 (#31).
- CA-MOD-04 — Dados límite < inicio, nombre de 91 caracteres o enlace `http://`, entonces 422.
- CA-MOD-05 — Dado un residente con el módulo empezado, cuando pasa el plazo o cambia de curso, entonces sigue accediendo a su ficha y a su avance (el estudio, en `practice`, usará la misma regla) (#31).
- CA-MOD-06 — Dado un residente no destinatario o un módulo borrador, cuando pide la ficha, entonces 404.
- CA-MOD-07 — Dado el seed de pruebas, entonces existen los 7 módulos del catálogo; solo «Urgencias básico» (R1) está publicado con 12 preguntas.
- CA-MOD-08 — Dado un tutor, cuando crea o edita un módulo de un itinerario en el que no es tutor, entonces 404; un destinatario (curso o residente) de otro itinerario da 422 (#13).
- CA-MOD-09 — Dado un módulo publicado, cuando el docente lo despublica, entonces el residente deja de verlo y su ficha responde 404, aunque lo hubiera empezado (#31).
- CA-MOD-10 — Dado un administrador de plataforma en consulta de solo lectura, cuando intenta crear, editar, publicar o despublicar un módulo, entonces se rechaza; el catálogo y la ficha sí los ve como el administrador, sin botones de edición (#31).
- CA-MOD-11 — Dado un tutor, cuando elige destinatarios, entonces la respuesta no incluye nombres reales ni correos (#31).
- CA-MOD-12 — Dado `requisites.md` §6, entonces constan las decisiones Q36 a Q44 de #1 con su fecha y «Responsable del proyecto» (#31).
- CA-MOD-13 — Dado un docente en el catálogo, entonces las pestañas muestran el número de módulos de cada estado, el buscador filtra por nombre sin distinguir mayúsculas ni acentos y puede alternar tarjetas y lista; un residente no ve pestañas ni las acciones «Banco de preguntas» y «Configurar módulo», y la tarjeta de un módulo sin completar con el límite pasado muestra «Fuera de plazo» (#31).
- CA-MOD-14 — Dada la ficha, entonces muestra los datos de RF-MOD-05, cada actividad se ofrece como enlace solo a quien puede usarla (RF-MOD-05) y los enlaces de bibliografía y de otras actividades se abren como externos (#31, #47).

## Decisiones

| Fecha | Decisión | Quién |
| --- | --- | --- |
| 2026-12-30 | El contenido inicial de producción lo crea el equipo docente desde la web (Q39 de #1) | Responsable del proyecto |
| 2026-12-30 | Basta con despublicar un módulo (Q43 de #1) | Responsable del proyecto |

## Fuera de alcance

Preguntas y banco, estudio, simulacros, casos, Biblioteca, paneles de Inicio (#25), subida de portadas, archivado, duplicado y cierre de convocatoria.

## Historial de cambios

- 2027-01-01 — RF-MOD-05 y CA-MOD-14: «Generar simulacro» pasa a enlace; ya no quedan actividades sin construir en la ficha (#47)
- 2027-01-01 — RF-MOD-05: «Casos clínicos» pasa a enlace solo para quien accede como residente (#43)
- 2026-12-30 — Catálogo, configuración, publicación y ficha: RF-MOD-01, 03..06 ampliados, RF-MOD-09 cerrado (Q43), RF-MOD-10, CA-MOD-03 y 05 ampliados, CA-MOD-09..14; corregidas las dependencias (#31)
- 2027-01-01 — RF-MOD-05: «Continuar con el estudio» activo para quien puede estudiar (#42)
- 2026-12-29 — El módulo pertenece a un itinerario: RF-MOD-03, CA-MOD-08 (#13)
- 2026-12-25 — Creado (#2)

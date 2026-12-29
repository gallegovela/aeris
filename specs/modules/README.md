# Módulos formativos (`MOD`) · M04 + M05 + M06

Estado: borrador
Origen: `requisites.md` M04, M05, M06; issue #2.
Depende de: [profiles](../profiles/README.md), [files](../files/README.md)

## Requisitos funcionales

- RF-MOD-01 — Catálogo «Módulos formativos»: pestañas Todos/Publicados/Borradores con contador (docentes), buscador, conmutador tarjetas/lista. El residente solo ve módulos asignados y publicados.
- RF-MOD-02 — Crear módulo: nace borrador.
- RF-MOD-03 — Configurar módulo con los campos y límites de M05: nombre ≤ 90, portada (1–6), descripción ≤ 1.500, temario ≤ 15.000 (un tema por línea), itinerario, cursos de ese itinerario, residentes concretos del mismo itinerario (#13), inicio y límite (límite ≥ inicio; pueden quedar abiertas), obligatorio, simulacros, otras actividades, bibliografía (título y enlace HTTPS obligatorios), publicar, aviso piloto.
- RF-MOD-04 — Publicar exige ≥ 1 pregunta vigente y ≥ 1 destinatario (curso o residente).
- RF-MOD-05 — Ficha del módulo (residente): portada, descripción, temario, calendario, aviso piloto, actividades (Continuar estudio, Generar simulacro si está permitido, Casos), bibliografía y avance propio.
- RF-MOD-06 — Un residente que empezó el módulo y sigue publicado puede repasar tras el plazo o tras cambiar de curso.
- RF-MOD-07 — Fechas interpretadas en Europe/Madrid; el límite incluye el día completo.
- RF-MOD-08 — Enlaces HTTPS libres son enlaces externos normales (`rel="noopener noreferrer" target="_blank"`), sin incrustar.
- RF-MOD-09 — [PENDIENTE] borrado/archivado, duplicado y cierre de convocatoria: **fuera del piloto**. Propuesta: archivar (`retired_at`) en una fase posterior.

## Criterios de aceptación

- CA-MOD-01 — Dado un residente R1, cuando abre Módulos, entonces ve solo los publicados asignados a su curso o a él.
- CA-MOD-02 — Dado un tutor, cuando crea un módulo, entonces es borrador y no aparece a residentes.
- CA-MOD-03 — Dado un módulo sin preguntas o sin destinatarios, cuando se publica, entonces 422.
- CA-MOD-04 — Dados límite < inicio, nombre de 91 caracteres o enlace `http://`, entonces 422.
- CA-MOD-05 — Dado un residente con el módulo empezado, cuando pasa el plazo, entonces sigue accediendo al estudio.
- CA-MOD-06 — Dado un residente no destinatario o un módulo borrador, cuando pide la ficha, entonces 404.
- CA-MOD-07 — Dado el seed, entonces existen los 7 módulos del catálogo; solo «Urgencias básico» (R1) está publicado con 12 preguntas.
- CA-MOD-08 — Dado un tutor, cuando crea o edita un módulo de un itinerario en el que no es tutor, entonces 404; un destinatario (curso o residente) de otro itinerario da 422 (#13).

## Historial de cambios

- 2026-12-29 — El módulo pertenece a un itinerario: RF-MOD-03, CA-MOD-08 (#13)
- 2026-12-25 — Creado (#2)

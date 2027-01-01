# Itinerarios, cursos e inscripciones (`CUR`)

Estado: diseñado
Origen: decisiones Q23 y Q26–Q35 (#1); issues #13 y #20 (decisiones del responsable en #18). Módulo nuevo (no existe en `requisites.md`).
Depende de: [plataforma](../plataforma/README.md), [rules-engine](../rules-engine/README.md), [auth](../auth/README.md)

Donde `CLAUDE.md` o los documentos del cliente choquen con este módulo, prevalece este módulo (#13).

## Objetivo

La base de datos, los permisos y el acceso trabajan con el modelo **Hospital → Itinerario → Curso → Inscripción**. El administrador o el tutor gestiona cada curso desde su panel (invitar, ver invitaciones, ver alumnos). La persona invitada entra, completa sus datos y queda activa con el rol y los cursos que fijó la invitación.

| Nivel | Qué guarda |
| --- | --- |
| Cuenta | Correo, nombre y apellidos; única en la plataforma |
| Membresía (perfil en un hospital) | Alias, estado (`active` o `suspended`) y si es administrador |
| Inscripción | Curso, rol en él (`resident` o `tutor`) y, si es residente, fecha de incorporación |
| Itinerario y curso | Datos del hospital; los cursos tienen orden dentro del itinerario |

## Requisitos funcionales

- RF-CUR-01 — Cada hospital tiene itinerarios y cursos como datos. Se carga solo «Cirugía General y Digestiva» con R1–R5: en los hospitales existentes (migración) y en los nuevos (alta). No hay pantalla para crearlos en esta pieza (Q35).
- RF-CUR-02 — Una membresía tiene inscripciones por curso con rol `resident` o `tutor`; ser administrador es una marca de la membresía. Restricciones (Q30, Q34): un solo curso como residente por itinerario; no ser tutor del curso (actual) en el que se es residente; un administrador puede ser tutor pero no residente. Se puede ser residente en un curso y tutor en otro, y residente en varios itinerarios u hospitales.
- RF-CUR-03 — **Curso actual calculado**, no guardado: la inscripción de residente guarda el curso que correspondía en la fecha de incorporación; cada aniversario avanza un curso en orden dentro del itinerario, hasta el último. Sin fecha no avanza. Las inscripciones de tutor no avanzan.
- RF-CUR-04 — Permisos en el servidor: el administrador, todo su hospital; el tutor, datos de personas solo de residentes cuyo curso actual está entre sus cursos y contenido solo de sus itinerarios; el residente, lo propio. Nadie revisa sus propios logros. Lo no inscrito se niega. Si el tutor pasa a ser hoy residente de uno de sus cursos (aniversario), ese curso no le da alcance sobre datos ni para invitar; conserva la inscripción y el acceso al contenido. En seguimiento y avance cuenta solo el curso del residente en el itinerario del módulo; en logros, todos sus cursos.
- RF-CUR-05 — **La invitación fija lo que concede** (marca de administrador y/o pares curso–rol), el **alias propuesto** y, si quien invita quiere, la **fecha de incorporación** del residente (#20). Aceptarla crea la membresía `active` con ello, sin aprobación posterior, y marca la invitación como usada. El invitado solo aporta nombre, apellidos y alias; la fecha no se le pide. Sin invitación activa no se crea membresía. Una invitación nunca reactiva a un suspendido ni modifica una membresía existente. Sustituye a RF-AUT-03, 12 y 13.
- RF-CUR-06 — `GET /api/me` e Inicio (`/inicio`, [layout](../layout/README.md)) muestran rol y cursos. El formulario del invitado muestra lo concedido sin poder cambiarlo y pide nombre, apellidos y alias (precargado con el propuesto y editable) (#20).
- RF-CUR-07 — Quién invita a quién: el administrador concede, desde el panel de un curso, «residente» o «tutor»; el tutor, solo «residente» en sus cursos; el residente, nada. Las invitaciones de administrador quedan fuera del panel (#20).
- RF-CUR-10 — **Panel del curso** (#20). El administrador ve todos los cursos de su hospital; el tutor, sus cursos como tutor efectivos (RF-CUR-04); el residente, ninguno. Un curso fuera del alcance o de otro hospital no existe (404).
  En RF-CUR-10 a 12, el rol de plataforma **consulta** como el administrador, sin invitar, retirar ni inscribir (#27, [RF-HOS-09](../hospitals/README.md)). El servidor indica en cada curso qué se puede escribir y la interfaz oculta el resto (#33, [RF-DSH-12](../dashboard/README.md)).
- RF-CUR-11 — **Alumnos del curso** (#20): los residentes cuyo curso **actual** es ese, con su estado. El tutor ve el alias; el administrador, además, nombre, apellidos y correo. Sin ningún dato de práctica.
- RF-CUR-12 — **Invitaciones del curso** (#20): pendientes y aceptadas, con correo, alias, rol y estado. El administrador ve todas las del curso; el tutor, solo las que creó él. Las retiradas no se listan. Una pendiente se muestra en el curso que tendría hoy al aceptarla; una aceptada, en el curso concedido.
- RF-CUR-13 — **Invitar** (#20): correo y alias obligatorios. El alias no puede estar usado (sin distinguir mayúsculas) por un miembro del hospital ni por otra invitación pendiente. Invitar crea la cuenta sin verificar si no existe. **Tener cuenta no da acceso.**
- RF-CUR-14 — **Correo ya invitado y sin aceptar** (#20): hay una sola invitación activa por hospital y correo. El administrador, o el tutor que la creó, le añade el curso, con las restricciones de RF-CUR-02. El alias enviado sustituye al anterior; la fecha, solo si se envía. Cualquier otro tutor recibe un rechazo.
- RF-CUR-15 — **Correo de un miembro** (#20): no se invita. El administrador puede inscribir directamente al miembro activo en el curso; el tutor recibe un mensaje que le remite al administrador. Un suspendido se rechaza; solo al administrador se le dice que está suspendido.
- RF-CUR-16 — **Retirar** una invitación pendiente desde un curso quita solo ese curso; la invitación se retira cuando no le queda nada. El tutor solo retira la concesión de residente de las que creó. Si la persona nunca entró y no tiene membresía, otra invitación activa ni rol de plataforma, se borra su cuenta (#20).
- RF-CUR-17 — **Aviso por correo** al crear o ampliar una invitación, sin token: lleva a la pantalla de acceso. Si el envío falla, la invitación queda creada y quien invita lo ve (#20).
- RF-CUR-18 — Cada persona puede enviar un máximo de 60 invitaciones por hora. Altas, ampliaciones, retiradas e inscripciones directas se anotan en `audit_event`, sin correos, alias ni nombres. No se registran en el log (#20).
- RF-CUR-08 — Cada módulo formativo pertenece a un itinerario; sus destinatarios son cursos de ese itinerario o residentes del mismo. El baremo es por hospital, itinerario y año (Q33).
- RF-CUR-09 — La migración sobre una base con el esquema anterior conserva a los administradores como administradores activos y **nunca activa ni concede acceso** a filas que no estaban activas.

## Criterios de aceptación

- CA-CUR-01 — Dado un hospital existente o nuevo, cuando se aplican migración y seed o alta, entonces tiene «Cirugía General y Digestiva» con R1–R5 en orden.
- CA-CUR-02 — Dado un invitado como residente de R2, cuando entra y pone nombre, apellidos y alias, entonces queda activo, inscrito como residente de R2 y sin ninguna aprobación posterior (#20).
- CA-CUR-03 — Dado ese invitado, cuando envía además un rol, curso o marca de administrador distintos, entonces la petición se rechaza (422) y no cambia nada.
- CA-CUR-04 — Dado un correo sin invitación activa ni membresía, cuando intenta crear un perfil, entonces no puede; una invitación ya usada o retirada no vale.
- CA-CUR-05 — Dado un suspendido con una invitación nueva, cuando intenta aceptarla, entonces sigue suspendido.
- CA-CUR-06 — Dado un tutor de R1 y R2, cuando las reglas evalúan datos de residentes, entonces permiten los de R1 y R2 y niegan los de R3, otro itinerario u otro hospital; al cumplir aniversario un residente de R2 deja de estar en su alcance.
- CA-CUR-07 — Dado un tutor, cuando las reglas evalúan contenido, entonces puede editar el de sus itinerarios y no el de otros.
- CA-CUR-08 — Dadas las reglas de invitación, entonces el tutor solo puede conceder «residente» en sus cursos; el administrador, cualquier combinación válida; el residente, nada.
- CA-CUR-09 — Dado un residente, cuando se intenta una segunda inscripción de residente en el mismo itinerario, hacerlo tutor del mismo curso o marcarlo administrador, entonces se rechaza; residente de R4 y tutor de R1 se admite.
- CA-CUR-10 — Dado un residente en el último curso, cuando pasa un aniversario, entonces no avanza.
- CA-CUR-11 — Dada una base con el esquema anterior y administradores, solicitudes pendientes y rechazadas, cuando se migra, entonces los administradores siguen activos y ninguna fila no activa gana acceso.
- CA-CUR-12 — Dado el último administrador activo, cuando se intenta quitarlo (también de forma concurrente), entonces se rechaza.
- CA-CUR-13 — Dado cualquier tutor, administrador u otro residente, cuando llama a las rutas, entonces no recibe práctica privada de nadie.

- CA-CUR-14 — Dado un administrador, cuando invita desde un curso a un residente o a un tutor con correo y alias, entonces existe el usuario, la invitación queda pendiente y se envía el aviso (#20).
- CA-CUR-15 — Dado un tutor, entonces solo ve sus cursos y solo puede invitar residentes en ellos; otro curso, otro rol u otro hospital se rechazan en el servidor (#20).
- CA-CUR-16 — Dado un residente, entonces no puede acceder al panel ni a sus rutas (#20).
- CA-CUR-17 — Dado un alias usado por un miembro o por otra invitación pendiente del hospital, entonces invitar se rechaza, también con dos envíos a la vez (#20).
- CA-CUR-18 — Dado un invitado, cuando entra por primera vez, entonces ve el alias propuesto, rellena nombre y apellidos y queda activo con lo concedido (#20).
- CA-CUR-19 — Dada una invitación pendiente, cuando se añade un segundo curso válido, entonces al aceptar tiene ambos (#20).
- CA-CUR-20 — Dado un miembro activo, cuando el administrador lo añade a otro curso, entonces queda inscrito sin invitación; las combinaciones no válidas se rechazan (#20).
- CA-CUR-21 — Dado un curso, entonces la lista de invitaciones muestra pendientes y aceptadas con el alcance de quien consulta, y la de alumnos, los residentes de su curso actual (#20).
- CA-CUR-22 — Dada una invitación retirada, entonces no vale y, si el usuario nunca entró y no tiene nada más, se borra (#20).
- CA-CUR-23 — Dado un tutor, entonces ninguna respuesta del panel contiene nombre, apellidos ni el correo de alumnos, salvo el correo de las invitaciones que creó (#20).
- CA-CUR-24 — Dada una invitación de residente con fecha de incorporación, cuando pasa un aniversario antes de aceptarla, entonces el residente queda en el curso que le corresponde ese día, sin retroceder (#20).
- CA-CUR-25 — Dado un fallo al enviar el aviso, entonces la invitación queda pendiente y quien invita ve que el correo no se ha enviado (#20).
- CA-CUR-26 — Dada una base con invitaciones activas sin cuenta, cuando se migra, entonces tienen su cuenta sin verificar y nadie gana acceso nuevo (#20).

## [PENDIENTE]

- En qué ranking puntúan los logros de un residente inscrito en dos itinerarios: se decide en la pieza de [ranking](../ranking/README.md). El esquema no lo impide.

## Fuera de alcance

Invitar administradores; suspender o reactivar, pantalla de Perfiles y corregir inscripciones existentes; quitar alumnos de un curso; pantallas para crear itinerarios y cursos; reenvío de invitaciones e importación masiva; menú lateral; módulos, seguimiento, logros y ranking (solo su esquema y sus reglas); cursos compartidos entre hospitales, rotaciones con fechas e historial de cursos.

## Historial de cambios

- 2026-12-29 — Creado: RF-CUR-01..09, CA-CUR-01..13 (#13)
- 2026-12-29 — Revisión del arquitecto: RF-CUR-04 precisa el alcance del tutor (#13)
- 2026-12-30 — Panel del curso, invitaciones y alumnos: RF-CUR-05..07 cambiados, RF-CUR-10..18, CA-CUR-02 cambiado, CA-CUR-14..26 (#20)
- 2026-12-30 — Consulta de plataforma en el panel del curso (RF-CUR-10..12) (#27)
- 2026-12-31 — Acciones de escritura indicadas por el servidor (RF-CUR-10..12) (#33)

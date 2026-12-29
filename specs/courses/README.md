# Itinerarios, cursos e inscripciones (`CUR`)

Estado: diseñado
Origen: decisiones Q23 y Q26–Q35 (#1); issue #13. Módulo nuevo (no existe en `requisites.md`).
Depende de: [plataforma](../plataforma/README.md), [rules-engine](../rules-engine/README.md), [auth](../auth/README.md)

Donde `CLAUDE.md` o los documentos del cliente choquen con este módulo, prevalece este módulo (#13).

## Objetivo

La base de datos, los permisos y el acceso trabajan con el modelo **Hospital → Itinerario → Curso → Inscripción**. Una persona invitada entra, pone su alias y queda activa con el rol y los cursos que fijó la invitación.

| Nivel | Qué guarda |
| --- | --- |
| Cuenta | Correo y nombre; única en la plataforma |
| Membresía (perfil en un hospital) | Alias, estado (`active` o `suspended`) y si es administrador |
| Inscripción | Curso, rol en él (`resident` o `tutor`) y, si es residente, fecha de incorporación |
| Itinerario y curso | Datos del hospital; los cursos tienen orden dentro del itinerario |

## Requisitos funcionales

- RF-CUR-01 — Cada hospital tiene itinerarios y cursos como datos. Se carga solo «Cirugía General y Digestiva» con R1–R5: en los hospitales existentes (migración) y en los nuevos (alta). No hay pantalla para crearlos en esta pieza (Q35).
- RF-CUR-02 — Una membresía tiene inscripciones por curso con rol `resident` o `tutor`; ser administrador es una marca de la membresía. Restricciones (Q30, Q34): un solo curso como residente por itinerario; no ser tutor del curso (actual) en el que se es residente; un administrador puede ser tutor pero no residente. Se puede ser residente en un curso y tutor en otro, y residente en varios itinerarios u hospitales.
- RF-CUR-03 — **Curso actual calculado**, no guardado: la inscripción de residente guarda el curso que correspondía en la fecha de incorporación; cada aniversario avanza un curso en orden dentro del itinerario, hasta el último. Sin fecha no avanza. Las inscripciones de tutor no avanzan.
- RF-CUR-04 — Permisos en el servidor: el administrador, todo su hospital; el tutor, datos de personas solo de residentes cuyo curso actual está entre sus cursos y contenido solo de sus itinerarios; el residente, lo propio. Nadie revisa sus propios logros. Lo no inscrito se niega. Si el tutor pasa a ser hoy residente de uno de sus cursos (aniversario), ese curso no le da alcance sobre datos ni para invitar; conserva la inscripción y el acceso al contenido. En seguimiento y avance cuenta solo el curso del residente en el itinerario del módulo; en logros, todos sus cursos.
- RF-CUR-05 — **La invitación fija lo que concede** (marca de administrador y/o pares curso–rol). Aceptarla crea la membresía `active` con ello, sin aprobación posterior, y marca la invitación como usada. El invitado solo aporta alias y fecha de incorporación. Sin invitación activa no se crea membresía. Una invitación nunca reactiva a un suspendido ni modifica una membresía existente. Sustituye a RF-AUT-03, 12 y 13.
- RF-CUR-06 — `GET /api/me` y la pantalla provisional muestran rol y cursos. El formulario del invitado muestra lo concedido sin poder cambiarlo y pide alias y, si es residente, la fecha de incorporación opcional.
- RF-CUR-07 — Quién invita a quién (regla; las operaciones son de la pieza de invitaciones): el administrador concede cualquier combinación válida; el tutor, solo «residente» en sus cursos; el residente, nada.
- RF-CUR-08 — Cada módulo formativo pertenece a un itinerario; sus destinatarios son cursos de ese itinerario o residentes del mismo. El baremo es por hospital, itinerario y año (Q33).
- RF-CUR-09 — La migración sobre una base con el esquema anterior conserva a los administradores como administradores activos y **nunca activa ni concede acceso** a filas que no estaban activas.

## Criterios de aceptación

- CA-CUR-01 — Dado un hospital existente o nuevo, cuando se aplican migración y seed o alta, entonces tiene «Cirugía General y Digestiva» con R1–R5 en orden.
- CA-CUR-02 — Dado un invitado como residente de R2, cuando entra y pone su alias, entonces queda activo, inscrito como residente de R2 y sin ninguna aprobación posterior.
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

## [PENDIENTE]

- En qué ranking puntúan los logros de un residente inscrito en dos itinerarios: se decide en la pieza de [ranking](../ranking/README.md). El esquema no lo impide.

## Fuera de alcance

Crear, listar, retirar o notificar invitaciones; pantallas de perfiles; pantallas para crear itinerarios y cursos; inscribir a miembros existentes desde la interfaz; módulos, seguimiento, logros y ranking (solo su esquema y sus reglas); cursos compartidos entre hospitales, rotaciones con fechas e historial de cursos.

## Historial de cambios

- 2026-12-29 — Creado: RF-CUR-01..09, CA-CUR-01..13 (#13)
- 2026-12-29 — Revisión del arquitecto: RF-CUR-04 precisa el alcance del tutor (#13)

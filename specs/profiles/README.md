# Perfiles y Mi perfil (`PER`) · M17 + M18

Estado: borrador
Origen: `requisites.md` M17, M18; issues #2 y #20. La primera entrega de «Mi perfil» (RF-PER-04 y 08) llega con [courses](../courses/README.md) (#20).
Depende de: [auth](../auth/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-PER-01 — Listado de membresías del hospital activo con pestañas Todos/Activos/Inactivos (#13) y buscador (alias, correo). Solo administradores. Correo, nombre y apellidos de otras personas solo aquí y en el panel del curso, siempre solo para administradores (Q16, #20); quien gestiona una invitación ve además su correo.
- RF-PER-02 — Acciones: suspender y reactivar (entre `active` y `suspended`). Suspender equivale a baja completa en ese hospital (revoca las invitaciones sin usar y las sesiones en él); reactivar devuelve el acceso con sus inscripciones. No hay aprobación ni rechazo (#13).
- RF-PER-03 — **Un administrador puede suspender, cambiar de rol o dar de baja a otro administrador mientras quede al menos uno activo** (Q11); si no, 409 `LastAdmin`. No hay límite máximo de administradores; promocionar a admin lo hace un admin del hospital.
- RF-PER-04 — Mi perfil: ver correo, roles y cursos (curso actual, #13) y fecha de incorporación, de solo lectura; cambiar **nombre, apellidos** (comunes a todos los hospitales de la persona) y **alias del hospital activo** (único por hospital, sin distinguir mayúsculas, Q15) (#20). El alias es lo único visible en el resto de pantallas (Q16).
- RF-PER-08 — A toda cuenta sin nombre y apellidos se le piden al entrar, antes de continuar, incluidos los administradores ya creados (#20).
- RF-PER-05 — No hay «descargar código».
- RF-PER-06 — El administrador corrige **las inscripciones (curso, rol y fecha de incorporación) y la marca de administrador** de las membresías de su hospital (Q17, #13), con las restricciones de [courses](../courses/README.md) RF-CUR-02. Añadir un curso a un miembro es una inscripción, no una invitación. No puede asignar roles de plataforma.
- RF-PER-07 — Un residente con membresías en dos hospitales tiene un alias independiente en cada uno (dos identidades visibles distintas, coherente con Q16).

## Criterios de aceptación

- ~~CA-PER-01~~ (retirado #13: no hay aprobación; la invitación activa el perfil, CA-CUR-02).
- CA-PER-02 — Dado un admin, cuando suspende a un residente, entonces pierde acceso (403/401) hasta reactivar.
- CA-PER-03 — Dado un hospital con dos admins activos, cuando uno suspende al otro, entonces se permite; cuando el que queda intenta suspenderse o quitarse el rol de admin, entonces 409 `LastAdmin`.
- CA-PER-04 — Dado un tutor o residente, cuando llama a `/api/profiles`, entonces 403.
- CA-PER-05 — Dado un alias ya usado en el hospital, cuando se cambia, entonces 409.
- CA-PER-06 — Dado un admin del hospital A, cuando lista perfiles, entonces solo ve los del A.
- CA-PER-07 — Dado un admin, cuando corrige las inscripciones o la marca de administrador de un miembro de su hospital, entonces se guarda; si intenta asignar un rol de plataforma, 422; si la combinación incumple RF-CUR-02, 409 `EnrollmentConflict` (#13).
- CA-PER-08 — Dado cualquier endpoint que no sea `GET /api/profiles` o el panel del curso consultado por un administrador, cuando devuelve datos de **otras** personas, entonces no incluye correo, nombre ni apellidos (solo alias). Excepción: el correo en las invitaciones que quien consulta gestiona (#20). `GET /api/me` y Mi perfil devuelven los propios.
- CA-PER-09 — Dada una cuenta con membresía en A y B con alias distintos, cuando un admin de A lista perfiles, entonces ve solo el alias de A.
- CA-PER-10 — Dado un miembro activo, cuando cambia nombre, apellidos o alias, entonces se guarda; un alias repetido se rechaza (#20).
- CA-PER-11 — Dada una cuenta sin nombre y apellidos, cuando entra, entonces se le piden antes de continuar (#20).

## [PENDIENTE]

Q11, Q15, Q16 y Q17 están resueltas (#1/#2). Al corregir un curso (RF-PER-06) el formulario pide el curso **actual** y se convierte con `courseIdAtJoin` (#13).

## Condiciones heredadas de `auth` (#11)

- Suspender usa `revokeHospitalAccess` en la misma transacción que el cambio de estado ([auth/design](../auth/design.md)).

## Condiciones heredadas de `achievements` (#46)

- La operación que borre una membresía tiene que borrar sus logros y sus justificantes (RF-LOG-07).

## Historial de cambios

- 2027-01-01 — Borrado de logros al borrar la membresía, heredado de `achievements` (#46)
- 2026-12-30 — Nombre y apellidos en Mi perfil y en el primer acceso: RF-PER-01 y 04, CA-PER-08 cambiados; RF-PER-08, CA-PER-10 y 11 (#20)
- 2026-12-29 — Sin aprobación ni rechazo; inscripciones en lugar de rol y curso: RF-PER-01, 02, 04, 06, CA-PER-07; retirado CA-PER-01 (#13)
- 2026-12-29 — Resuelto el significado de `course`; condiciones de rechazo y suspensión heredadas de `auth` (#11)

- 2026-12-25 — Creado (#2)
- 2026-12-29 — Referencia al [PENDIENTE] de `course` (#9)
- 2026-12-26 — Q11, Q15–Q17: administradores se suspenden entre sí con mínimo uno, edición de rol, nombre real solo en Perfiles; CA-PER-07..09 (#2)

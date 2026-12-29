# Perfiles y Mi perfil (`PER`) · M17 + M18

Estado: borrador
Origen: `requisites.md` M17, M18; issue #2.
Depende de: [auth](../auth/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-PER-01 — Listado de membresías del hospital activo con pestañas Todos/Pendientes/Activos/Inactivos y buscador (alias, correo). Solo administradores. Correo y nombre real solo aquí (Q16).
- RF-PER-02 — Acciones: aprobar y rechazar (desde `pending`), suspender y reactivar (entre `active` y `suspended`). Suspender equivale a baja completa en ese hospital (revoca la invitación y las sesiones en él; reactivar la restituye).
- RF-PER-03 — **Un administrador puede suspender, cambiar de rol o dar de baja a otro administrador mientras quede al menos uno activo** (Q11); si no, 409 `LastAdmin`. No hay límite máximo de administradores; promocionar a admin lo hace un admin del hospital.
- RF-PER-04 — Mi perfil: ver correo, rol, curso (promocionado), fecha de incorporación; cambiar alias (único por hospital, sin distinguir mayúsculas, Q15). El alias es lo único visible en el resto de pantallas (Q16).
- RF-PER-05 — No hay «descargar código».
- RF-PER-06 — El administrador corrige **curso, fecha de incorporación y rol** de las membresías de su hospital (Q17). No puede asignar roles de plataforma.
- RF-PER-07 — Un residente con membresías en dos hospitales tiene un alias independiente en cada uno (dos identidades visibles distintas, coherente con Q16).

## Criterios de aceptación

- CA-PER-01 — Dado un admin, cuando aprueba una solicitud pendiente, entonces el perfil pasa a `active` y accede.
- CA-PER-02 — Dado un admin, cuando suspende a un residente, entonces pierde acceso (403/401) hasta reactivar.
- CA-PER-03 — Dado un hospital con dos admins activos, cuando uno suspende al otro, entonces se permite; cuando el que queda intenta suspenderse o quitarse el rol de admin, entonces 409 `LastAdmin`.
- CA-PER-04 — Dado un tutor o residente, cuando llama a `/api/profiles`, entonces 403.
- CA-PER-05 — Dado un alias ya usado en el hospital, cuando se cambia, entonces 409.
- CA-PER-06 — Dado un admin del hospital A, cuando lista perfiles, entonces solo ve los del A.
- CA-PER-07 — Dado un admin, cuando corrige curso, fecha y rol de un residente de su hospital, entonces se guarda; si intenta asignar un rol de plataforma, 422.
- CA-PER-08 — Dado cualquier endpoint que no sea `GET /api/profiles`, cuando devuelve membresías, entonces no incluye `email` ni `fullName` (solo alias).
- CA-PER-09 — Dada una cuenta con membresía en A y B con alias distintos, cuando un admin de A lista perfiles, entonces ve solo el alias de A.

## [PENDIENTE]

Q11, Q15, Q16 y Q17 están resueltas (#1/#2). El significado de `course` está resuelto ([auth](../auth/README.md) RF-AUT-13, #11): se guarda el curso en la fecha de incorporación; al corregirlo (RF-PER-06) el formulario pide el curso **actual** y se convierte con `courseAtJoin`, como en la solicitud.

## Condiciones heredadas de `auth` (#11)

- Rechazar una solicitud **revoca la invitación** de ese hospital: con una invitación activa, la persona puede volver a solicitar (RF-AUT-12).
- Suspender usa `revokeHospitalAccess` en la misma transacción que el cambio de estado ([auth/design](../auth/design.md)).

## Historial de cambios

- 2026-12-29 — Resuelto el significado de `course`; condiciones de rechazo y suspensión heredadas de `auth` (#11)

- 2026-12-25 — Creado (#2)
- 2026-12-29 — Referencia al [PENDIENTE] de `course` (#9)
- 2026-12-26 — Q11, Q15–Q17: administradores se suspenden entre sí con mínimo uno, edición de rol, nombre real solo en Perfiles; CA-PER-07..09 (#2)

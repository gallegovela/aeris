# Autenticación y solicitud de perfil (`AUT`) · M02

Estado: borrador
Origen: `requisites.md` M02, §4 «Acceso», Q1; issue #2.
Depende de: [hospitals](../hospitals/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-AUT-01 — Acceso por **enlace mágico** enviado al correo; solo correos invitados (`invitation`), reservados (`reserved_admin`) o de plataforma.
- RF-AUT-02 — Respuesta idéntica (202) exista o no la invitación.
- RF-AUT-03 — Solicitud de perfil: alias, rol (`tutor`/`resident`), curso R1–R5 y fecha de incorporación opcional (residentes). El perfil nace `pending`.
- RF-AUT-04 — Promoción automática de curso por aniversario (cálculo en `currentCourse`, no se reescribe el dato).
- RF-AUT-05 — Al primer acceso con un correo reservado se crea/vincula el perfil `admin` `active` con alias provisional.
- RF-AUT-06 — Pendiente, rechazado o suspendido: sesión válida pero sin acceso a contenidos.
- RF-AUT-07 — Baja completa = suspender + revocar invitación + cerrar sesiones.
- RF-AUT-08 — Límite de solicitudes de enlace (5/hora/correo, 20/hora/IP).

## Criterios de aceptación

- CA-AUT-01 — Dado un correo invitado, cuando pide el enlace y lo abre, entonces tiene sesión; el token no sirve una segunda vez ni pasados 15 min.
- CA-AUT-02 — Dado un correo no invitado, cuando pide enlace, entonces recibe 202 y no se envía correo.
- CA-AUT-03 — Dados los dos correos reservados, cuando acceden por primera vez, entonces son `admin` activos.
- CA-AUT-04 — Dada una solicitud pendiente o una cuenta suspendida, cuando pide `/api/modules`, entonces 403.
- CA-AUT-05 — Dado un residente con incorporación 2025-10-01 y curso R1, cuando la fecha es 2026-10-01, entonces el curso es R2.
- CA-AUT-06 — Dada una baja completa, cuando pide un enlace nuevo, entonces 202 sin correo y sus sesiones antiguas dan 401.
- CA-AUT-07 — Dadas 6 solicitudes en una hora para el mismo correo, entonces la sexta da 429.

## [PENDIENTE]

SSO institucional (fuera de alcance). Q9: un correo en un solo hospital (propuesta aceptada para el diseño).

## Historial de cambios

- 2026-12-25 — Creado (#2)

# Perfiles y Mi perfil (`PER`) · M17 + M18

Estado: borrador
Origen: `requisites.md` M17, M18; issue #2.
Depende de: [auth](../auth/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-PER-01 — Listado de perfiles del hospital con pestañas Todos/Pendientes/Activos/Inactivos y buscador (alias, correo). Solo administradores.
- RF-PER-02 — Acciones: aprobar y rechazar (desde `pending`), suspender y reactivar (entre `active` y `suspended`). Suspender equivale a baja completa (revoca invitación y sesiones; reactivar la restituye).
- RF-PER-03 — Nadie suspende, rechaza ni cambia el rol de un administrador; no se puede crear un tercero (409).
- RF-PER-04 — Mi perfil: ver correo, rol, curso (promocionado), fecha de incorporación; cambiar alias (único por hospital).
- RF-PER-05 — No hay «descargar código».
- RF-PER-06 — [PENDIENTE] Q-edición: el admin puede corregir rol, curso y fecha. Propuesta por defecto: **sí** puede corregir curso y fecha de incorporación y no el rol.

## Criterios de aceptación

- CA-PER-01 — Dado un admin, cuando aprueba una solicitud pendiente, entonces el perfil pasa a `active` y accede.
- CA-PER-02 — Dado un admin, cuando suspende a un residente, entonces pierde acceso (403/401) hasta reactivar.
- CA-PER-03 — Dado un admin, cuando intenta suspender al otro admin, entonces 409.
- CA-PER-04 — Dado un tutor o residente, cuando llama a `/api/profiles`, entonces 403.
- CA-PER-05 — Dado un alias ya usado en el hospital, cuando se cambia, entonces 409.
- CA-PER-06 — Dado un admin del hospital A, cuando lista perfiles, entonces solo ve los del A.

## Historial de cambios

- 2026-12-25 — Creado (#2)

# Autenticación y solicitud de perfil (`AUT`) · M02

Estado: borrador
Origen: `requisites.md` M02, §4 «Acceso», Q1; issue #2.
Depende de: [hospitals](../hospitals/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-AUT-01 — Acceso por **enlace mágico** enviado al correo; solo correos con invitación activa en algún hospital, con membresía o con rol de plataforma. La cuenta es global (Q9).
- RF-AUT-02 — Respuesta idéntica (202) exista o no la invitación.
- RF-AUT-03 — Solicitud de membresía en un hospital invitado: alias (único en ese hospital, Q15), rol (`tutor`/`resident`), curso R1–R5 y fecha de incorporación opcional (residentes). La membresía nace `pending`.
- RF-AUT-04 — Promoción automática de curso por aniversario (cálculo en `currentCourse`, no se reescribe el dato).
- RF-AUT-05 — Los administradores iniciales de un hospital ya tienen cuenta (sin verificar) y membresía `admin` `active` con alias provisional desde el alta del hospital (RF-HOS-03, #6); su primer acceso verifica el correo.
- RF-AUT-06 — Pendiente, rechazado o suspendido: sesión válida pero sin acceso a contenidos de ese hospital.
- RF-AUT-07 — Baja completa de un hospital = suspender la membresía + revocar la invitación de ese hospital + cerrar sus sesiones en él.
- RF-AUT-08 — Límite de solicitudes de enlace (5/hora/correo, 20/hora/IP).
- RF-AUT-09 — **Hospital activo (Q9)**: la sesión lleva el hospital activo; con una sola membresía activa se elige sola; con varias, la sesión nace sin hospital y se elige (no se recuerda el último usado); cambiar de hospital emite una sesión nueva (`POST /api/session/switch`).
- RF-AUT-10 — Sin hospital activo, los endpoints de negocio responden 409 `NoActiveHospital`.

## Criterios de aceptación

- CA-AUT-01 — Dado un correo invitado, cuando pide el enlace y lo abre, entonces tiene sesión; el token no sirve una segunda vez ni pasados 15 min.
- CA-AUT-02 — Dado un correo no invitado, cuando pide enlace, entonces recibe 202 y no se envía correo.
- CA-AUT-03 — Dados los administradores creados con un hospital, cuando acceden por primera vez, entonces su correo queda verificado y entran como `admin` activos de ese hospital (#6).
- CA-AUT-04 — Dada una solicitud pendiente o una cuenta suspendida, cuando pide `/api/modules`, entonces 403.
- CA-AUT-05 — Dado un residente con incorporación 2025-10-01 y curso R1, cuando la fecha es 2026-10-01, entonces el curso es R2.
- CA-AUT-06 — Dada una baja completa, cuando pide un enlace nuevo, entonces 202 sin correo y sus sesiones antiguas dan 401.
- CA-AUT-07 — Dadas 6 solicitudes en una hora para el mismo correo, entonces la sexta da 429.

- CA-AUT-08 — Dada una cuenta con membresías activas en dos hospitales, cuando entra, entonces la sesión no tiene hospital y `/api/modules` da 409 `NoActiveHospital`; tras `POST /api/session/switch` al hospital A, ve solo datos de A.
- CA-AUT-09 — Dada una sesión en el hospital A, cuando cambia al B, entonces la cookie anterior deja de valer (401) y la nueva trabaja en B.
- CA-AUT-10 — Dado un `hospitalId` ajeno a las membresías de la cuenta, cuando pide cambiar a él, entonces 403 y la sesión no cambia.
- CA-AUT-11 — Dada una baja completa en el hospital A de una cuenta con membresía también en B, cuando entra, entonces sigue con acceso a B y no a A.

## [PENDIENTE]

SSO institucional (fuera de alcance). Q9 resuelta (cuenta global y membresías). Propuesta por defecto aceptada: no recordar el último hospital usado.

- **[PENDIENTE] Significado de `course` (#9; se resuelve al diseñar `auth`).** `currentCourse` ([rules-engine](../rules-engine/design.md)) suma los aniversarios cumplidos desde `join_date`, así que el valor guardado es el curso **en la fecha de incorporación** (coherente con CA-AUT-05). Si el residente indica su curso actual junto a una fecha antigua, se sumarían años de más. Propuesta por defecto: mantener ese contrato y que el formulario pida «Curso al incorporarte».

## Historial de cambios

- 2026-12-29 — [PENDIENTE] sobre el significado de `course` (#9)
- 2026-12-29 — Los administradores iniciales ya son miembros desde el alta: RF-AUT-05, CA-AUT-03 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q9/Q11/Q15: cuenta global, hospital activo, invitaciones por hospital, baja por membresía; CA-AUT-08..11 (#2)

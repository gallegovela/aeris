# Hospitales (`HOS`)

Estado: borrador
Origen: decisiones Q2, Q9–Q11 (#1), RF-PLAT-06, D5; issue #2. Módulo nuevo (no existe en `requisites.md`).
Depende de: [plataforma](../plataforma/README.md)

## Objetivo

El hospital es una entidad de primer nivel: todo dato de negocio pertenece a uno y los hospitales están aislados entre sí. Un rol de plataforma gestiona hospitales y asignaciones de plataforma sin ver datos de negocio.

## Requisitos funcionales

- RF-HOS-01 — CRUD de hospitales (crear, listar, editar nombre, archivar) por el rol de plataforma `platform_admin`.
- RF-HOS-02 — El seed crea el hospital «Hospital Universitario de Valme» (`slug: valme`) con sus administradores iniciales.
- RF-HOS-03 — **Mínimo un administrador activo por hospital** (Q11). Al crear un hospital hay que indicar **al menos un** correo de administrador; en la misma transacción se crean el hospital, la cuenta de cada correo (sin verificar, si no existe) y su membresía de administrador activa, además del itinerario «Cirugía General y Digestiva» con R1–R5 (#13). El correo se verifica en el primer enlace mágico (#6).
- RF-HOS-04 — Alias único por hospital, sin distinguir mayúsculas (Q15); la cuenta (correo) es global y puede tener membresía en varios hospitales (Q9).
- RF-HOS-05 — Los administradores no entran en el ranking de su hospital.
- RF-HOS-06 — Un hospital archivado no permite acceso a sus membresías (se trata como baja) y conserva los datos.
- RF-HOS-07 — Gestión de roles de plataforma: `platform_admin` puede conceder y retirar el rol de plataforma a una cuenta; nunca se puede retirar el último. El arranque inicial se hace con `PLATFORM_BOOTSTRAP_EMAIL` en `db:seed`, que no se vuelve a leer si ya existe una asignación.
- RF-HOS-08 — Ninguna operación (suspender, cambiar rol, baja de una membresía) puede dejar un hospital activo sin administrador activo; un administrador puede suspender a otro mientras quede uno activo.

## Criterios de aceptación

- CA-HOS-01 — Dado un `platform_admin`, cuando crea un hospital con uno o más correos de administrador, entonces queda activo, con su itinerario R1–R5, y cada admin tiene ya su cuenta (sin verificar) y su membresía de administrador activa; en su primer acceso se verifica el correo (#6, #13).
- CA-HOS-02 — Dado un hospital sin ningún correo de administrador, cuando se intenta crear, entonces 422.
- CA-HOS-03 — Dados dos hospitales, cuando un admin del hospital A pide un recurso del B, entonces 404.
- CA-HOS-04 — Dado el alias «Ana» en el hospital A, cuando se registra «ana» en el B, entonces se permite; en el A, 409.
- CA-HOS-05 — Dado un usuario sin rol de plataforma, cuando llama a `/api/hospitals`, entonces 403.
- CA-HOS-06 — Dado un hospital con un solo administrador activo, cuando se intenta suspenderlo, cambiarle el rol o darlo de baja, entonces 409 `LastAdmin` y no cambia nada.
- CA-HOS-07 — Dado un hospital con dos administradores, cuando uno suspende al otro, entonces se permite; si el segundo intenta suspender al primero (quedaría ninguno), 409.
- CA-HOS-08 — Dado un hospital con dos administradores, cuando ambos se suspenden a la vez (peticiones concurrentes), entonces como mucho una tiene éxito y queda uno activo.
- CA-HOS-09 — Dada la base de datos, cuando se hace directamente un `UPDATE` que deja un hospital activo sin administrador, entonces el disparador lo rechaza al confirmar.
- CA-HOS-10 — Dada una cuenta con rol de plataforma y sin membresía, cuando intenta leer datos de un hospital (módulos, seguimiento, práctica), entonces 403 o 404; solo ve la ficha del hospital.
- CA-HOS-11 — Dado `platform_admin` único, cuando intenta retirarse el rol, entonces 409 `LastPlatformAdmin`.

## [PENDIENTE]

Resueltos: Q9, Q10, Q11 (ver [plataforma](../plataforma/README.md)). Sin pendientes de producto.

## Historial de cambios

- 2026-12-29 — El alta crea el itinerario R1–R5: RF-HOS-03, CA-HOS-01 (se prueba en PP-CUR-01 y PP-HOS al implementar el alta) (#13)
- 2026-12-29 — El alta crea la cuenta y la membresía del admin en la misma transacción: RF-HOS-03, CA-HOS-01 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q9–Q11: cuenta global, RBAC de plataforma, mínimo un administrador; CA-HOS-06..11 (#2)

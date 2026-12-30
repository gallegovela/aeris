# Hospitales (`HOS`)

Estado: diseñado
Origen: decisiones Q2, Q9–Q11 (#1), RF-PLAT-06, D5; issue #2. Módulo nuevo (no existe en `requisites.md`).
Depende de: [plataforma](../plataforma/README.md)

## Objetivo

El hospital es una entidad de primer nivel: todo dato de negocio pertenece a uno y los hospitales están aislados entre sí. Un rol de plataforma gestiona hospitales y asignaciones de plataforma y puede **consultar, en solo lectura**, cualquier hospital activo como lo ve su administrador (#27). La práctica privada no la ve.

## Requisitos funcionales

- RF-HOS-01 — CRUD de hospitales (crear, listar, editar nombre, archivar) por el rol de plataforma `platform_admin`.
- RF-HOS-02 — El seed crea el hospital «Hospital Universitario de Valme» (`slug: valme`) con sus administradores iniciales.
- RF-HOS-03 — **Mínimo un administrador activo por hospital** (Q11). Al crear un hospital hay que indicar **al menos un** correo de administrador; en la misma transacción se crean el hospital, la cuenta de cada correo (sin verificar, si no existe) y su membresía de administrador activa, además del itinerario «Cirugía General y Digestiva» con R1–R5 (#13). El correo se verifica en el primer enlace mágico (#6).
- RF-HOS-04 — Alias único por hospital, sin distinguir mayúsculas (Q15); la cuenta (correo) es global y puede tener membresía en varios hospitales (Q9).
- RF-HOS-05 — Los administradores no entran en el ranking de su hospital.
- RF-HOS-06 — Un hospital archivado no permite acceso a sus membresías (se trata como baja) y conserva los datos.
- RF-HOS-07 — Gestión de roles de plataforma: `platform_admin` puede conceder y retirar el rol de plataforma a una cuenta; nunca se puede retirar el último. El arranque inicial se hace con `PLATFORM_BOOTSTRAP_EMAIL` en `db:seed`, que no se vuelve a leer si ya existe una asignación. Retirar el rol surte efecto en la siguiente petición (#27).
- RF-HOS-08 — Ninguna operación (suspender, cambiar rol, baja de una membresía) puede dejar un hospital activo sin administrador activo; un administrador puede suspender a otro mientras quede uno activo.
- RF-HOS-09 — **Consulta de plataforma, de solo lectura** (#27). Quien tiene el rol de plataforma puede elegir cualquier hospital activo, sea o no miembro, y ve lo mismo que su administrador, incluidos nombres y correos. No crea, cambia ni borra nada por ese rol: sus escrituras salen solo de su membresía, si la tiene. Las lecturas permitidas son una **lista cerrada**; lo que no figura en ella, también lo que se añada en el futuro, está denegado. Nunca incluye estudio, simulacros, decisiones de casos ni progreso propio de otras personas. No crea membresías: no cuenta como miembro ni como administrador. Vale también donde la persona es tutor o residente (o está suspendida).
- RF-HOS-10 — **Información** (#27): `requisites.md` §6, `CLAUDE.md` y la página de condiciones dicen que el administrador de plataforma puede consultar los datos de los hospitales.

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
- CA-HOS-10 — Dado un administrador de plataforma que ha elegido un hospital del que no es miembro, cuando consulta cursos, alumnos e invitaciones, entonces ve lo mismo que un administrador de ese hospital, incluidos nombres y correos (#27).
- CA-HOS-11 — Dado `platform_admin` único, cuando intenta retirarse el rol, entonces 409 `LastPlatformAdmin`.
- CA-HOS-12 — Dado el caso de CA-HOS-10, cuando intenta cualquier operación que cree, cambie o borre datos del hospital, entonces 403 y no cambia nada (#27).
- CA-HOS-13 — Dado el mismo caso, cuando pide datos de práctica privada, entonces no obtiene ninguno (#27).
- CA-HOS-14 — Dado un hospital elegido, cuando pide un recurso de otro, entonces 404; sin hospital elegido, no obtiene datos de ninguno (#27).
- CA-HOS-15 — Dada una cuenta sin rol de plataforma, cuando intenta elegir un hospital del que no es miembro, entonces se rechaza como hoy (403 `NotAMember`) (#27).
- CA-HOS-16 — Dada una consulta abierta, cuando se retira el rol de plataforma o se archiva el hospital, entonces la siguiente petición ya no accede (#27).
- CA-HOS-17 — Dada la consulta de plataforma, entonces no cuenta como miembro ni como administrador del hospital (listados, mínimo de un administrador, ranking) (#27).

## [PENDIENTE]

Resueltos: Q9, Q10, Q11 (ver [plataforma](../plataforma/README.md)). Sin pendientes de producto.

## Historial de cambios

- 2026-12-30 — Consulta de solo lectura del administrador de plataforma: objetivo, RF-HOS-07, RF-HOS-09, 10, CA-HOS-10 cambiado y CA-HOS-12..17 (#27)
- 2026-12-29 — El alta crea el itinerario R1–R5: RF-HOS-03, CA-HOS-01 (se prueba en PP-CUR-01 y PP-HOS al implementar el alta) (#13)
- 2026-12-29 — El alta crea la cuenta y la membresía del admin en la misma transacción: RF-HOS-03, CA-HOS-01 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q9–Q11: cuenta global, RBAC de plataforma, mínimo un administrador; CA-HOS-06..11 (#2)

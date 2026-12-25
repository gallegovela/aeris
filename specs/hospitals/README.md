# Hospitales (`HOS`)

Estado: borrador
Origen: decisión Q2 (#1), RF-PLAT-06, D5; issue #2. Módulo nuevo (no existe en `requisites.md`).
Depende de: [plataforma](../plataforma/README.md)

## Objetivo

El hospital es una entidad de primer nivel: todo dato de negocio pertenece a uno y los hospitales están aislados entre sí.

## Requisitos funcionales

- RF-HOS-01 — CRUD de hospitales (crear, listar, editar nombre, archivar) por el **administrador de plataforma**.
- RF-HOS-02 — El seed crea el hospital «Hospital Universitario de Valme» (`slug: valme`) con sus dos administradores reservados.
- RF-HOS-03 — Cada hospital tiene exactamente dos administradores reservados por correo (`reserved_admin` slots 1 y 2); no se crea un tercero.
- RF-HOS-04 — Alias único por hospital (sin distinguir mayúsculas); correo único global y un correo pertenece a un solo hospital.
- RF-HOS-05 — Los administradores no entran en el ranking de su hospital.
- RF-HOS-06 — Un hospital archivado no permite acceso a sus perfiles (se trata como baja) y conserva los datos.

## Criterios de aceptación

- CA-HOS-01 — Dado un administrador de plataforma, cuando crea un hospital con dos correos de administrador, entonces queda activo y los admins se vinculan en su primer acceso.
- CA-HOS-02 — Dado un hospital con un solo correo de administrador, cuando se intenta crear, entonces 422.
- CA-HOS-03 — Dados dos hospitales, cuando un admin del hospital A pide un recurso del B, entonces 404.
- CA-HOS-04 — Dado el alias «Ana» en el hospital A, cuando se registra «ana» en el B, entonces se permite; en el A, 409.
- CA-HOS-05 — Dado un usuario sin rol de plataforma, cuando llama a `/api/hospitals`, entonces 403.

## [PENDIENTE]

- Q10: ¿quién es el administrador de plataforma y quién crea hospitales? Propuesta: cuenta definida por `PLATFORM_ADMIN_EMAILS` (variable de entorno), sin acceso a datos de negocio.
- Q9: ¿un correo puede pertenecer a varios hospitales? Propuesta: no (un perfil por cuenta).
- Q11: ¿puede existir un hospital con menos de 2 admins? Propuesta: no.

## Historial de cambios

- 2026-12-25 — Creado (#2)

# Navegación y layout del campus (`NAV`) · M03

Estado: diseñado
Origen: `requisites.md` M03, M19, §1.5, NF-04, NF-10, NF-11; issues #2, #25, #26.
Depende de: [rules-engine](../rules-engine/README.md), [auth](../auth/README.md)

## Objetivo

Estructura común del campus: menú lateral según los roles, barra superior con hospital y sesión, versión móvil y pantalla de Inicio. La portada pública es de [landing](../landing/README.md).

## Requisitos funcionales

- RF-NAV-01 — Design tokens (colores, tipografías Lora/Inter) definidos en un único fichero (`apps/web/src/styles/tokens.css`).
- RF-NAV-02 — Menú lateral único según la tabla [Menú](#menú). Cada persona ve **la suma** de las secciones de sus roles en el hospital activo. Las opciones sin construir salen desactivadas con «Próximamente» y no navegan (#26). Ocultar no es seguridad: el permiso se comprueba en el servidor. Con el rol de plataforma y un hospital elegido, se suman además las opciones del administrador (consulta, [dashboard](../dashboard/README.md) RF-DSH-11) (#33).
- RF-NAV-03 — Barra superior con migas («Campus docente › Sección»), y arriba a la derecha el selector de hospital y el menú de usuario (nombre o alias, rol, «Mi perfil», «Cerrar sesión»). No hay botón «Vista de residente» ni campana (#26).
- RF-NAV-04 — En ≤ 940 px la barra lateral se oculta y un botón sándwich abre un menú con las secciones, el selector de hospital y las opciones de usuario (#26).
- RF-NAV-05 — Pie «Cirugía General y del Aparato Digestivo · {nombre del hospital activo}»; sin hospital activo, solo la primera parte.
- RF-NAV-06 — `noindex, nofollow` en HTML y cabecera `X-Robots-Tag`.
- ~~RF-NAV-07~~ (retirado #26: se elimina la «Vista de residente»; la vista depende solo del rol, decisión de #25).
- RF-NAV-08 — Accesibilidad: el menú móvil retiene el foco, se cierra con Escape y devuelve el foco al botón; etiquetas ARIA; `prefers-reduced-motion`.
- RF-NAV-09 — `/inicio` es la entrada del campus y exige sesión. Todos los caminos de entrada (enlace por correo, proveedor externo, aceptar invitación, completar datos) acaban en `/inicio` (#26).
- RF-NAV-10 — Inicio: saludo, rol y el panel del rol ([dashboard](../dashboard/README.md), que sustituye al aviso provisional, #33). Con varios roles se muestra el mayor: administrador de plataforma > administrador del hospital > tutor > residente. Resuelve además: elegir hospital, crear perfil con invitación pendiente, «Sin cursos asignados», «Acceso no disponible» y cuenta solo de plataforma (#26).
- RF-NAV-11 — Selector de hospital: los hospitales con membresía activa del usuario y, para el rol de plataforma, además los hospitales activos que puede consultar (#33); con uno solo que ya es el de la sesión se muestra el nombre sin desplegable. Al cambiar se va a Inicio. El armazón admite `membership` nulo en `GET /api/me` (#26).

## Menú

| Grupo | Opción | Residente | Tutor | Admin. del hospital | Construida |
| --- | --- | :-: | :-: | :-: | --- |
| — | Inicio | ✓ | ✓ | ✓ | `/inicio` |
| Campus | Módulos | ✓ | ✓ | ✓ | `/modulos` (#31) |
| Campus | Simulacros | ✓ | — | — | no |
| Campus | Banco de preguntas | — | ✓ | ✓ | no |
| Campus | Biblioteca | ✓ | ✓ | ✓ | `/biblioteca` (#39) |
| Formación | Mi progreso | ✓ | — | — | no |
| Formación | Logros | ✓ | — | — | `/logros` (#46) |
| Formación | Ranking anual | ✓ | — | — | no |
| Tutoría | Cursos | — | ✓ | ✓ | `/cursos` |
| Tutoría | Seguimiento | — | ✓ | ✓ | no |
| Tutoría | Logros (validación) | — | ✓ | ✓ | `/logros/validacion` (#46) |
| Tutoría | Ranking anual | — | ✓ | ✓ | no |
| Administración | Perfiles | — | — | ✓ | no |
| Plataforma | Hospitales | solo administrador de plataforma | | | no |
| Plataforma | Administradores de plataforma | solo administrador de plataforma | | | no |

«Inicio» lo ve toda cuenta con sesión, también sin roles (sin cursos, suspendida o sin hospital elegido). «Mi perfil» está en el menú de usuario, no en la barra lateral.

## Criterios de aceptación

- ~~CA-NAV-01~~ (retirado #26: sustituido por CA-NAV-10; `GET /api/profiles` se comprueba en [profiles](../profiles/README.md)).
- ~~CA-NAV-02~~ (retirado #26: sustituido por CA-NAV-10).
- ~~CA-NAV-03~~ (retirado #26: sustituido por CA-NAV-13).
- CA-NAV-04 — Dadas las páginas, entonces incluyen `<meta name="robots" content="noindex, nofollow">` y la cabecera `X-Robots-Tag`.
- ~~CA-NAV-05~~ (retirado #26: no hay «Vista de residente»).
- CA-NAV-06 — Dados los ficheros de `apps/web/src`, entonces no hay colores hexadecimales fuera de `tokens.css`.
- ~~CA-NAV-07~~, ~~CA-NAV-08~~ (retirados #26: sustituidos por CA-NAV-14).
- CA-NAV-09 — Dada una cuenta solo de plataforma **sin hospital elegido**, entonces el menú muestra Inicio, Hospitales y Administradores de plataforma, sin elementos de negocio (#26, #33). Con hospital elegido, ver CA-DSH-08.
- CA-NAV-10 — Dado cada rol (residente, tutor, administrador), cuando abre el menú, entonces ve exactamente las opciones de la tabla; con varios roles, la suma (#26).
- CA-NAV-11 — Dada una opción sin construir, entonces se muestra desactivada con «Próximamente» y no navega (#26).
- CA-NAV-12 — Dado un usuario con sesión en escritorio, entonces arriba a la derecha están el hospital y el menú con su nombre o alias, rol, «Mi perfil» y «Cerrar sesión» (#26).
- CA-NAV-13 — Dado un viewport de 390 px, entonces un botón sándwich abre el menú, que incluye el selector de hospital y las opciones de usuario, y la página no desborda (#26).
- CA-NAV-14 — Dada una cuenta con dos hospitales, cuando cambia en el selector, entonces cambian el hospital, el menú y las pantallas; con uno solo no hay desplegable (#26).
- CA-NAV-15 — Dada cualquier pantalla del campus, entonces no existe «Vista de residente» ni campana (#26).
- CA-NAV-16 — Dado un usuario sin sesión, cuando abre `/inicio`, entonces acaba en el acceso (#26).
- CA-NAV-17 — Dado cualquier método de entrada, cuando termina (incluidos aceptar invitación y completar datos), entonces llega a `/inicio` (#26).

## Decisiones

| Fecha | Decisión | Quién |
| --- | --- | --- |
| 2026-12-30 | Menú lateral único con la suma de roles; opciones sin construir con «Próximamente»; usuario y hospital arriba a la derecha (#25) | Responsable del producto |
| 2026-12-30 | Se elimina «Vista de residente» (M19); la vista depende solo del rol (#25) | Responsable del producto |

## Fuera de alcance

Indicadores de Inicio y último acceso ([dashboard](../dashboard/README.md)); lectura del administrador de plataforma en hospitales ajenos (#27); pantallas de Hospitales, Administradores, Perfiles y demás módulos; notificaciones.

## Historial de cambios

- 2026-12-30 — «Módulos» construida en `/modulos` (#31)
- 2027-01-01 — «Biblioteca» construida en `/biblioteca` (#39)
- 2027-01-01 — «Logros» construidas en `/logros` y `/logros/validacion` (#46)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Selector de hospital activo (Q9) y menú de plataforma (Q10); CA-NAV-07..09 (#2)
- 2026-12-30 — Estructura del campus: RF-NAV-02..05 y 08 cambiados, RF-NAV-09..11, CA-NAV-10..17; retirados RF-NAV-07 y CA-NAV-01..03, 05, 07, 08 (#26)
- 2026-12-31 — Consulta de plataforma en el menú y el selector e Inicio con paneles: RF-NAV-02, 10, 11 y CA-NAV-09 cambiados (#33)

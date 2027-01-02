# Paneles de inicio (`DSH`)

Estado: diseñado
Origen: issues #25 y #33; `requisites.md` §6 (2026-12-30, fecha de último acceso). Módulo nuevo (no existe en `requisites.md`).
Depende de: [layout](../layout/README.md), [courses](../courses/README.md), [hospitals](../hospitals/README.md), [rules-engine](../rules-engine/README.md), [auth](../auth/README.md)

## Objetivo

Cada persona ve en Inicio las cifras de su rol. El administrador de plataforma elige cualquier hospital activo y lo consulta en solo lectura desde la interfaz.

## Requisitos funcionales

- RF-DSH-01 — **Panel del rol mayor**: administrador de plataforma > administrador del hospital > tutor > residente. El menú sigue sumando las opciones de todos los roles. Los estados de Inicio ([layout](../layout/README.md) RF-NAV-10) se conservan; el panel sustituye al aviso provisional.
- RF-DSH-02 — El servidor entrega **cifras ya agregadas**. Cada panel tiene su respuesta estricta. Ninguna respuesta lleva nombres, alias ni correos de personas, fechas de acceso ni datos de tablas privadas. Cada cifra sale solo del hospital consultado.
- RF-DSH-03 — **Usuarios activos** en 7 y 30 días, en total y por rol (administrador, tutor, residente). Es activa la membresía `active` cuyo último acceso cae en los últimos 7 o 30 días naturales de Europe/Madrid, contando hoy. Quien tiene varios roles cuenta en cada uno y una sola vez en el total. El total incluye también a quien no tiene ningún rol («Sin cursos asignados»).
- RF-DSH-04 — Cifras del administrador del hospital:
  - **Altas**: membresías creadas en los últimos 30 días naturales, contando hoy, con cualquier estado.
  - **Invitaciones**: pendientes (ni usadas ni retiradas); de ellas, las creadas hace más de 7 días; y aceptadas en los últimos 30 días.
  - **Suspendidos**: membresías suspendidas.
- RF-DSH-05 — **Personas por curso**: residentes y tutores con membresía `active`, por **curso actual** (la misma función que la sesión). Los tutores son los de alcance efectivo ([courses](../courses/README.md) RF-CUR-04). Salen todos los cursos, también los vacíos, y cada curso sin tutor efectivo lleva el aviso «Curso sin tutor».
- RF-DSH-06 — **Panel del tutor**: alumnos por curso, solo de sus cursos efectivos; un único total de alumnos de esos cursos que entraron en los últimos 7 días (sin desglose por curso ni por persona); y el número de invitaciones pendientes que creó.
- RF-DSH-07 — **Panel del residente**: la bienvenida y su curso actual (ya los da `GET /api/me`) y los bloques «Continuar estudiando», «Mis módulos» y «Fecha límite», que salen de sus datos de Mi progreso ([tracking](../tracking/README.md) RF-SEG-11, #48).
- RF-DSH-08 — Lo que depende de módulos sin construir sale como «Próximamente», sin cifras ni datos de ejemplo:

| Panel | Bloques «Próximamente» |
| --- | --- |
| Administrador del hospital | Contenido · Preguntas confirmadas · Logros por validar |
| Tutor | Preguntas confirmadas · Fechas límite · Logros por validar |
| Residente | Mi actividad · Puntos · Ranking · Logros |

  Cuando logros (#46) esté en `main`, sus bloques dejan de ser «Próximamente» en todos los paneles ([tracking/design](../tracking/design.md) §Convivencia con logros).

- RF-DSH-14 — El panel del tutor muestra además «Avance» y «Atención» ([tracking](../tracking/README.md) RF-SEG-11), de las filas de sus cursos efectivos y sin nombres ni alias (#48).

- RF-DSH-09 — **Último acceso**: se guarda solo la última fecha (día de Europe/Madrid) **en la membresía**. La actualiza el servidor en cualquier petición con sesión y membresía `active` en el hospital de la sesión, con una escritura al día como máximo. Una membresía suspendida y la consulta de plataforma sin membresía no escriben. La fecha no sale en ninguna respuesta, para ningún rol.
- RF-DSH-10 — **Cifras de plataforma** (solo ese rol): una fila por hospital activo y los totales. Cada fila lleva las cifras de RF-DSH-03 y 04 y, de personas, residentes, tutores y cursos sin tutor. Los totales suman membresías: quien está en dos hospitales cuenta dos veces, y la pantalla lo dice. Debajo va el panel de administrador del hospital elegido; sin hospital elegido, se pide elegir uno.
- RF-DSH-11 — **Consulta de plataforma en la interfaz** ([hospitals](../hospitals/README.md) RF-HOS-09):
  - El selector suma a los hospitales propios los hospitales activos que puede consultar. Cambiar lleva a Inicio.
  - Con un hospital elegido, el menú incluye las opciones del administrador, además de las propias.
  - Sin membresía activa en él, la pantalla indica «Solo consulta».
  - `/cursos` y el panel del curso funcionan sin membresía.
- RF-DSH-12 — **Lo que se puede escribir lo indica el servidor**: el navegador oculta invitar, retirar e inscribir donde no se puede, sin deducirlo de los roles. El servidor sigue rechazando la escritura.
- RF-DSH-13 — La página de condiciones explica que se guarda la fecha del último acceso, para qué y que nadie ve la de una persona concreta.

## Requisitos no funcionales

- RNF-DSH-01 — Ningún panel desborda horizontalmente a 390 px.
- RNF-DSH-02 — Los paneles necesitan conexión.

## Criterios de aceptación

- CA-DSH-01 — Dada una cuenta con varios roles, cuando abre Inicio, entonces ve el panel del rol mayor.
- CA-DSH-02 — Dados datos ficticios con fechas conocidas, cuando el administrador abre Inicio, entonces cada cifra coincide con su definición, incluidos los límites de 7 y 30 días en Europe/Madrid y una persona con dos roles.
- CA-DSH-03 — Dado un curso sin tutor efectivo, entonces el administrador ve el aviso.
- CA-DSH-04 — Dado un tutor, entonces ve solo sus cursos efectivos y sus invitaciones pendientes, y la respuesta no incluye nombres, correos ni alias de personas, ni fechas de acceso.
- CA-DSH-05 — Dado un residente, entonces ve la bienvenida, su curso actual, sus bloques de progreso (CA-SEG-18) y los bloques «Próximamente», y las rutas de paneles de gestión le responden 403 (#48).
- CA-DSH-06 — Dado un miembro activo que usa el campus, entonces su último acceso queda en el día de hoy, con una sola escritura aunque haga varias peticiones; un suspendido y una consulta de plataforma sin membresía no escriben nada.
- CA-DSH-07 — Dado un administrador de plataforma, entonces ve una fila por hospital activo y los totales; cualquier otro rol recibe 403.
- CA-DSH-08 — Dado un administrador de plataforma, cuando elige en el selector un hospital ajeno, entonces ve su panel, el menú de consulta, sus cursos y alumnos, y ninguna acción de escritura.
- CA-DSH-09 — Dado un tutor con rol de plataforma, entonces en un curso ajeno de su hospital no ve acciones de escritura y en el suyo sí.
- CA-DSH-10 — Dado un administrador o tutor de un hospital, entonces ninguna cifra incluye datos de otro hospital.
- CA-DSH-11 — Dado un viewport de 390 px, entonces ningún panel desborda horizontalmente.
- CA-DSH-12 — Dada la página de condiciones, entonces explica que se guarda la fecha del último acceso, para qué y que nadie ve la de una persona concreta.

## Riesgos anotados

- **Grupos pequeños**: con uno o dos residentes, el total de «entraron en 7 días» del tutor permite deducir quién ha entrado. Lo mismo ocurre con las cifras por rol del panel del administrador (también el de plataforma): con dos administradores, uno sabe si el otro ha entrado en 7 días. Se mantiene lo decidido (solo totales). Pendiente de validar con el delegado de protección de datos.
- Al desplegar, los usuarios activos empiezan en cero hasta que cada persona vuelva a usar el campus.

## Fuera de alcance

Indicadores de módulos sin construir; gráficas y comparación con periodos anteriores; exportación; pantallas de Hospitales, Administradores de plataforma y Perfiles; auditoría de las consultas de plataforma; modo sin conexión.

## Historial de cambios

- 2027-01-01 — «Avance» y «Atención» del tutor y bloques de progreso del residente: RF-DSH-07, 08 y CA-DSH-05 cambiados, RF-DSH-14 (#48)
- 2026-12-31 — Riesgo de grupos pequeños ampliado al panel del administrador (#33)
- 2026-12-31 — Creado: RF-DSH-01..13, CA-DSH-01..12 (#33)

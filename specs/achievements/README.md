# Logros y validación (`LOG`) · M14 + M15

Estado: en desarrollo
Origen: `requisites.md` M14, M15, §4 «Méritos»; issues #2 y #46.
Depende de: [files](../files/README.md) (justificantes), [courses](../courses/README.md) (curso actual y alcance del tutor), [rules-engine](../rules-engine/README.md) (permisos y fechas), [layout](../layout/README.md) (menú), [dashboard](../dashboard/README.md) (paneles). No depende de `profiles`.

## Objetivo

El residente registra, corrige y consulta sus logros; el equipo docente los valida o devuelve; y queda disponible el recuento de validados por residente, categoría y año natural que usará el [ranking](../ranking/README.md).

## Requisitos funcionales

- RF-LOG-01 — Residente registra un logro: categoría (publicación, trabajo de investigación, comunicación a congreso, curso certificado, sesión clínica, otro mérito), título, fecha de realización, descripción o referencia opcional y justificante PDF/imagen ≤ 8 MB con aviso de no incluir datos de pacientes.
- RF-LOG-02 — Listado propio por año (año de `done_on`) con estado pendiente / validado / devuelto (con comentario del revisor). La pantalla avisa si hay logros devueltos en otros años (#46).
- RF-LOG-03 — Validación docente: página con selector de año, pestañas Todos/Pendientes/Validados/Devueltos con contador, buscador; cada registro muestra alias, categoría, título, fecha, descripción y acceso al justificante.
- RF-LOG-04 — Acciones **Validar** y **Devolver con comentario** (comentario obligatorio). Solo los validados cuentan; un logro validado no se puede volver a revisar ni cuenta dos veces.
- RF-LOG-05 — Estado vacío «Todavía no hay logros en {año}».
- RF-LOG-06 — Un logro `returned` se corrige y se reenvía (vuelve a `pending`) (Q17); un `pending` puede editarse y borrarse; un `validated` no se toca (ni se deshace).
- RF-LOG-07 — Los justificantes los ven el titular, los administradores del hospital y los tutores de los cursos actuales del titular (Q31, RF-FIL-10). Los logros pertenecen a la membresía del hospital activo, no a un curso ni a un itinerario; el revisor ve solo el alias (Q16). El borrado de logros y justificantes al borrar la membresía queda **pendiente de la pieza de [perfiles](../profiles/README.md)**: hoy ninguna operación borra membresías (#46).
- RF-LOG-08 — No se admite una fecha de realización posterior a hoy (Europe/Madrid) (#46).
- RF-LOG-09 — La cola de validación y sus contadores incluyen solo residentes con membresía `active`, y nunca los logros propios de quien consulta (#46).
- RF-LOG-10 — El formulario avisa, además del aviso de datos de pacientes, de quién podrá ver el documento: «Los administradores del hospital y de la plataforma y los tutores de tu curso podrán ver el documento completo, con todo lo que figure en él.» (#46).
- RF-LOG-11 — Un justificante es de un solo logro, también con peticiones simultáneas, y solo puede enlazarlo quien lo subió. Al borrar un logro o sustituir su justificante, el fichero anterior se borra (#46).
- RF-LOG-12 — Nadie valida ni devuelve algo distinto de lo que vio: si el logro ha cambiado desde que se cargó, la revisión se rechaza (409) y la pantalla se recarga (#46).
- RF-LOG-13 — La consulta de plataforma lee el listado de validación y los justificantes como el administrador, y no valida, devuelve ni registra nada (#46).
- RF-LOG-14 — La pantalla de validación muestra que hay pendientes en otros años y permite llegar a ellos (#46).
- RF-LOG-15 — Inicio ([dashboard](../dashboard/README.md)): administrador y tutor ven «Logros por validar» (una cifra, de todos los años; el tutor solo de sus cursos); el residente ve «Logros»: pendientes y devueltos de todos los años y validados del año actual, sin puntos (#46).
- RF-LOG-16 — El sistema ofrece el recuento de logros validados por residente, categoría y año natural de la fecha de realización. Puntos y baremo no son de este módulo (#46).

## Requisitos no funcionales

- RNF-LOG-01 — `/logros` y `/logros/validacion` no desbordan horizontalmente a 390 px.
- RNF-LOG-02 — Las dos pantallas necesitan conexión.

## Criterios de aceptación

- CA-LOG-01 — Dado un logro nuevo con justificante, entonces queda `pending` y no cuenta en el recuento de validados.
- CA-LOG-02 — Dado un logro devuelto, entonces no cuenta en el recuento y el residente ve el comentario.
- CA-LOG-03 — Dado un logro validado una vez, entonces cuenta 1 en su categoría en el año de `done_on`; validar de nuevo da 409 y el recuento no cambia (#46: sin puntos ni ranking).
- CA-LOG-04 — Dado un logro validado del 2026-12-31 y otro del 2027-01-01, entonces cada uno cuenta en su año (#46: se comprueba con el recuento).
- CA-LOG-05 — Dado un residente, cuando llama al listado de validación o valida, entonces 403; en su listado ve solo sus logros.
- CA-LOG-06 — Dado un justificante de otro residente, cuando lo pide un residente, entonces 404; y lo mismo si intenta editar o borrar el logro de otro.
- CA-LOG-07 — Dado un logro devuelto, cuando se corrige y reenvía, entonces vuelve a `pending` y sin comentario.
- CA-LOG-08 — Dado un justificante de 9 MB o un ejecutable, entonces 413/415.
- CA-LOG-09 — Dado un residente con membresía en A y B, cuando registra un logro en A, entonces no aparece en el listado ni en la validación de B; y la respuesta de validación solo lleva alias (sin correo ni nombre real).
- CA-LOG-10 — Dado un tutor, cuando revisa logros, entonces solo ve y revisa los de residentes cuyo curso actual está entre sus cursos (404 los demás); nadie revisa un logro propio (403) (#13).
- CA-LOG-11 — Dado un logro pendiente que el residente edita después de que el revisor lo cargue, cuando el revisor valida, entonces 409 y sigue pendiente (#46).
- CA-LOG-12 — Dado un justificante ya enlazado, cuando se usa en otro logro (también a la vez), entonces se rechaza; dado un logro borrado o con justificante sustituido, entonces el fichero anterior ya no se puede leer (#46).
- CA-LOG-13 — Dada una fecha de realización futura, entonces 422; hoy se admite (#46).
- CA-LOG-14 — Dado un pendiente del año anterior, entonces cuenta en «Logros por validar» y la pantalla de validación permite llegar a él (#46).
- CA-LOG-15 — Dado un administrador de plataforma en consulta, cuando intenta validar o devolver, entonces 403; puede listar y abrir justificantes (#46).
- CA-LOG-16 — Dado un viewport de 390 px, entonces ninguna de las dos pantallas desborda (#46).
- CA-LOG-17 — Dado un residente suspendido, entonces sus logros no están en la cola ni en los contadores, y revisarlos da 404 (#46).
- CA-LOG-18 — Dado Inicio, entonces administrador y tutor ven «Logros por validar» con su cifra (la del tutor, solo de sus cursos) y el residente ve «Logros» con pendientes, devueltos y validados del año; ninguno sale ya como «Próximamente» (#46).
- CA-LOG-19 — Dado el formulario de registro, entonces muestra el aviso de datos de pacientes y el de quién verá el documento (#46).

## Fuera de alcance

Puntos, ranking y edición del baremo; avisos o notificaciones; pantalla de perfiles y borrado de membresías; exportación; limpieza general de ficheros huérfanos; deshacer una validación.

## Historial de cambios

- 2027-01-01 — Diseño para construirlo: RF-LOG-08..16, CA-LOG-11..19; CA-LOG-01..06 ajustados (recuento en lugar de puntos); sin dependencia de `profiles` (#46)
- 2026-12-31 — RF-LOG-07: justificantes para titular, administradores y tutores de los cursos actuales del titular (Q31) (#30)
- 2026-12-29 — Revisión por curso y nadie revisa lo propio: CA-LOG-10 (#13)
- 2026-12-26 — Reenvío de logros devueltos (Q17), membresías (Q9), solo alias (Q16); CA-LOG-09 (#2)
- 2026-12-25 — Creado (#2)

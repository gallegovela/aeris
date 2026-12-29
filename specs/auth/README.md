# Autenticación y solicitud de perfil (`AUT`) · M02

Estado: diseñado
Origen: `requisites.md` M02, §4 «Acceso», Q1; issues #2 y #11.
Depende de: [rules-engine](../rules-engine/README.md) y el esquema de [plataforma](../plataforma/data-model.md) (no de [hospitals](../hospitals/README.md): el alta de hospitales no es necesaria para entrar)

## Requisitos funcionales

- RF-AUT-01 — Acceso por **enlace mágico** enviado al correo. Recibe enlace quien tiene una invitación activa en algún hospital, una membresía `pending` o `active`, o rol de plataforma (#11). Una membresía `rejected` o `suspended` sin invitación activa no da derecho a enlace. La cuenta es global (Q9). El enlace caduca a los 15 min y sirve una sola vez.
- RF-AUT-02 — Respuesta idéntica (202) tenga o no acceso el correo; el envío no se espera en la respuesta, para que el tiempo no lo delate.
- RF-AUT-03 — Solicitud de membresía en un hospital con invitación activa: alias (2–30, único en ese hospital, Q15), rol (`tutor`/`resident`, lo elige la persona; `invitation.role` no lo limita en esta pieza) y, si es residente, **curso actual** R1–R5 y fecha de incorporación opcional. La membresía nace `pending` y se crea al enviar la solicitud, no al canjear el enlace.
- RF-AUT-04 — Promoción automática de curso por aniversario (cálculo en `currentCourse`, no se reescribe el dato).
- RF-AUT-05 — Los administradores iniciales de un hospital ya tienen cuenta (sin verificar) y membresía `admin` `active` con alias provisional desde el alta del hospital (RF-HOS-03, #6); su primer acceso verifica el correo.
- RF-AUT-06 — Pendiente, rechazado o suspendido: sesión válida pero sin acceso a contenidos de ese hospital.
- RF-AUT-07 — Baja completa de un hospital = suspender la membresía + revocar la invitación de ese hospital + cerrar las sesiones de la cuenta en él (y las que no tienen hospital elegido). `auth` entrega la operación de revocar y cerrar; la suspensión y su pantalla son de [profiles](../profiles/README.md) (#11).
- RF-AUT-08 — Límite de solicitudes de enlace (5/hora/correo, 20/hora/IP). La IP es la que añade el proxy del servidor, nunca una que pueda fijar el cliente.
- RF-AUT-09 — **Hospital activo (Q9)**: la sesión lleva el hospital activo; con una sola membresía activa se elige sola (también si se aprueba con la sesión ya abierta, #11); con varias, la sesión nace sin hospital y se elige (no se recuerda el último usado); cambiar de hospital emite una sesión nueva (`POST /api/session/switch`).
- RF-AUT-10 — Sin hospital activo, los endpoints de negocio responden 409 `NoActiveHospital`.
- RF-AUT-11 — **Canje con confirmación** (#11): el enlace abre una pantalla con un botón «Entrar»; solo ese botón gasta el token (`POST`). El token viaja en el fragmento de la URL y no llega a los registros.
- RF-AUT-12 — **Nueva solicitud tras un rechazo** (#11): con invitación activa, la membresía `rejected` vuelve a `pending` sobre la misma fila, con los datos nuevos.
- RF-AUT-13 — **Curso actual** (#11): se guarda el curso equivalente en la fecha de incorporación (curso indicado menos aniversarios cumplidos). Si la fecha implica más aniversarios que los posibles para ese curso, 422.
- RF-AUT-14 — **Pantalla provisional** (#11): en `/`, «Entrar al campus» lleva al acceso. Con sesión se muestra el hospital, el rol o el estado de la solicitud, la elección de hospital si hay varios y «Cerrar sesión». La portada definitiva es de [landing](../landing/README.md) y el menú, de [layout](../layout/README.md).
- RF-AUT-15 — Protección de las operaciones que cambian estado (#11): se rechaza un `Origin` distinto de `APP_URL`; la cookie de sesión es `HttpOnly; SameSite=Lax` y `Secure` cuando `APP_URL` es `https`.
- RF-AUT-16 — **Hospitales archivados** (#11, RF-HOS-06): sus invitaciones y membresías no dan derecho a enlace, sesión, cambio de hospital ni solicitud, igual que una baja. El rol de plataforma no se ve afectado.
- RF-AUT-17 — `APP_URL` es obligatoria, sin valor por defecto, y debe ser una URL `http` o `https` (#11): de ella dependen el enlace, el control de `Origin` y `Secure`.

## Criterios de aceptación

- CA-AUT-01 — Dado un correo invitado, cuando pide el enlace, lo abre y pulsa «Entrar», entonces tiene sesión; el token no sirve una segunda vez ni pasados 15 min.
- CA-AUT-02 — Dado un correo sin acceso, cuando pide enlace, entonces recibe 202 y no se envía correo.
- CA-AUT-03 — Dados los administradores creados con un hospital, cuando acceden por primera vez, entonces su correo queda verificado y entran como `admin` activos de ese hospital (#6).
- CA-AUT-04 — Dada una sesión de una cuenta con solicitud pendiente o rechazada, o con membresía suspendida, cuando pide una ruta con una acción de hospital (ruta de prueba con `module.read`), entonces 403; `GET /api/me` responde 200 con su estado.
- CA-AUT-05 — Dado un residente con incorporación 2025-10-01 y curso R1 en esa fecha, cuando la fecha es 2026-10-01, entonces el curso es R2.
- CA-AUT-06 — Dada una baja completa, cuando pide un enlace nuevo, entonces 202 sin correo y sus sesiones antiguas dan 401.
- CA-AUT-07 — Dadas 6 solicitudes en una hora para el mismo correo, entonces la sexta da 429.
- CA-AUT-08 — Dada una cuenta con membresías activas en dos hospitales, cuando entra, entonces la sesión no tiene hospital, `GET /api/me` devuelve `membership: null` y una ruta con acción de hospital da 409 `NoActiveHospital`; tras `POST /api/session/switch` al hospital A, el actor y `GET /api/me` son los de A.
- CA-AUT-09 — Dada una sesión en el hospital A, cuando cambia al B, entonces la cookie anterior deja de valer (401) y la nueva trabaja en B.
- CA-AUT-10 — Dado un `hospitalId` ajeno a las membresías activas de la cuenta, cuando pide cambiar a él, entonces 403 y la sesión no cambia.
- CA-AUT-11 — Dada una baja completa en el hospital A de una cuenta con membresía también en B, cuando entra, entonces sigue con acceso a B y no a A.
- CA-AUT-12 — Dado un enlace enviado, cuando algo solo abre la URL sin pulsar «Entrar», entonces el token sigue siendo válido (#11).
- CA-AUT-13 — Dado un residente que indica R3 con incorporación hace dos años, cuando envía la solicitud, entonces su curso actual es R3 y sube a R4 en el siguiente aniversario (#11).
- CA-AUT-14 — Dada una solicitud rechazada y una invitación activa nueva, cuando vuelve a solicitar, entonces queda `pending` sin duplicar la membresía (#11).
- CA-AUT-15 — Dado el administrador sembrado de Valme, cuando pulsa «Entrar al campus» en `/`, pide el enlace y lo confirma, entonces ve su hospital y su rol y puede cerrar sesión (#11).
- CA-AUT-16 — Dada una sesión creada sin hospital, cuando su única solicitud se aprueba después, entonces la siguiente petición trabaja en ese hospital sin volver a entrar (#11).
- CA-AUT-17 — Dada una operación que cambia estado con un `Origin` distinto de `APP_URL`, entonces 403 y no tiene efecto; la cookie lleva `Secure` si `APP_URL` es `https` (#11).
- CA-AUT-18 — Dadas 21 solicitudes en una hora desde la misma IP (con correos distintos), entonces la vigésima primera da 429 (#11).
- CA-AUT-19 — Dado un hospital archivado, cuando una cuenta que solo tiene acceso por él pide enlace, entonces 202 sin correo; sus sesiones en él dan 401 y no puede cambiar a él ni solicitar perfil en él (#11).
- CA-AUT-20 — Dada una cuenta de plataforma sin membresías, cuando pide el enlace y lo confirma, entonces tiene sesión y `GET /api/me` devuelve `membership: null` y `platform_admin` (#11).
- CA-AUT-21 — Dado un entorno sin `APP_URL`, o con un valor que no es una URL `http` o `https`, cuando arranca la aplicación, entonces falla nombrando `APP_URL` (#11).

## [PENDIENTE]

SSO institucional (fuera de alcance). Q9 resuelta (cuenta global y membresías). Propuesta por defecto aceptada: no recordar el último hospital usado.

Resuelto (#11, decisión del arquitecto): el formulario pide el **curso actual** y `membership.course` guarda el equivalente en la fecha de incorporación (RF-AUT-13), sin cambiar el contrato de `currentCourse`. Se anota también en `requisites.md` §6.

## Fuera de alcance de #11

Crear, listar o retirar invitaciones; aprobar, rechazar o suspender perfiles; Mi perfil; portada definitiva; menú lateral; gestión de hospitales; SSO; notificaciones.

## Historial de cambios

- 2026-12-29 — Revisión del arquitecto: hospitales archivados, `APP_URL` obligatoria, rechazada en CA-AUT-04; RF-AUT-16, 17 y CA-AUT-19..21 (#11)
- 2026-12-29 — Diseño de 1a: canje con confirmación, quién recibe enlace, nueva solicitud tras rechazo, curso actual, pantalla provisional, protección de origen; RF-AUT-11..15, CA-AUT-12..18; CA-AUT-04 y 08 sin `/api/modules`; resuelto el [PENDIENTE] de `course` (#11)
- 2026-12-29 — [PENDIENTE] sobre el significado de `course` (#9)
- 2026-12-29 — Los administradores iniciales ya son miembros desde el alta: RF-AUT-05, CA-AUT-03 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q9/Q11/Q15: cuenta global, hospital activo, invitaciones por hospital, baja por membresía; CA-AUT-08..11 (#2)

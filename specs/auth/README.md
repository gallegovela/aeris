# Autenticación y solicitud de perfil (`AUT`) · M02

Estado: diseñado
Origen: `requisites.md` M02, §4 «Acceso», Q1; issues #2, #11, #16 y #19 (decisiones del responsable en #18).
Depende de: [rules-engine](../rules-engine/README.md) y el esquema de [plataforma](../plataforma/data-model.md) (no de [hospitals](../hospitals/README.md): el alta de hospitales no es necesaria para entrar)

## Requisitos funcionales

- RF-AUT-01 — Acceso por **enlace mágico** enviado al correo. Recibe enlace quien tiene una invitación activa (ni retirada ni usada) en algún hospital, una membresía `active`, o rol de plataforma (#11, #13). Una membresía `suspended` sin invitación activa no da derecho a enlace. La cuenta es global (Q9). El enlace caduca a los 15 min y sirve una sola vez.
- RF-AUT-02 — Respuesta idéntica (202) tenga o no acceso el correo; el envío no se espera en la respuesta, para que el tiempo no lo delate.
- ~~RF-AUT-03~~ (retirado #13: sustituido por [RF-CUR-05](../courses/README.md); el invitado ya no elige rol ni curso ni queda pendiente).
- RF-AUT-04 — Promoción automática de curso por aniversario (se calcula, no se reescribe el dato; ver [courses](../courses/README.md) RF-CUR-03).
- RF-AUT-05 — Los administradores iniciales de un hospital ya tienen cuenta (sin verificar) y membresía de administrador `active` con alias provisional desde el alta del hospital (RF-HOS-03, #6); su primer acceso verifica el correo.
- RF-AUT-06 — Suspendido: sesión válida pero sin acceso a contenidos de ese hospital (#13).
- RF-AUT-07 — Baja completa de un hospital = suspender la membresía + revocar la invitación de ese hospital + cerrar las sesiones de la cuenta en él (y las que no tienen hospital elegido). `auth` entrega la operación de revocar y cerrar; la suspensión y su pantalla son de [profiles](../profiles/README.md) (#11).
- RF-AUT-08 — Límite de solicitudes de enlace (5/hora/correo, 20/hora/IP). La IP es la que añade el proxy del servidor, nunca una que pueda fijar el cliente.
- RF-AUT-09 — **Hospital activo (Q9)**: la sesión lleva el hospital activo; con una sola membresía activa se elige sola (también si se crea con la sesión ya abierta, #11, #13); con varias, la sesión nace sin hospital y se elige (no se recuerda el último usado); cambiar de hospital emite una sesión nueva (`POST /api/session/switch`). Con rol de plataforma se puede elegir además cualquier hospital activo (RF-AUT-26).
- RF-AUT-10 — Sin hospital activo, los endpoints de negocio responden 409 `NoActiveHospital`.
- RF-AUT-11 — **Canje con confirmación** (#11): el enlace abre una pantalla con un botón «Entrar»; solo ese botón gasta el token (`POST`). El token viaja en el fragmento de la URL y no llega a los registros.
- ~~RF-AUT-12~~ (retirado #13: ya no hay solicitud ni rechazo).
- ~~RF-AUT-13~~ (retirado #13: el curso lo fija la invitación; la conversión al curso guardado está en [courses](../courses/design.md)).
- RF-AUT-14 — **Pantalla provisional** (#11): en `/`, «Entrar al campus» lleva al acceso. Con sesión se muestra el hospital, el rol y los cursos (o «Acceso no disponible»), la elección de hospital si hay varios y «Cerrar sesión» (#13). La portada definitiva es de [landing](../landing/README.md) y el menú, de [layout](../layout/README.md).
- RF-AUT-15 — Protección de las operaciones que cambian estado (#11): se rechaza un `Origin` distinto de `APP_URL`; la cookie de sesión es `HttpOnly; SameSite=Lax` y `Secure` cuando `APP_URL` es `https`.
- RF-AUT-16 — **Hospitales archivados** (#11, RF-HOS-06): sus invitaciones y membresías no dan derecho a enlace, sesión, cambio de hospital ni aceptación, igual que una baja. El rol de plataforma no se ve afectado.
- RF-AUT-17 — `APP_URL` es obligatoria, sin valor por defecto, y debe ser una URL `http` o `https` (#11): de ella dependen el enlace, el control de `Origin` y `Secure`.
- RF-AUT-18 — **Registro del envío** (#16): cada solicitud de enlace que pasa la validación deja en el registro del servidor su resultado: limitada (y por qué límite, `ip` o `correo`), sin acceso, aceptada por el servidor de correo o fallida (con fase y diagnóstico). Las líneas de una solicitud comparten la huella del correo y un identificador aleatorio. Nunca contienen la dirección (ni su parte local, si tiene 3 caracteres o más), el token, la URL de acceso, `SMTP_URL`, el usuario ni la contraseña. No cambia la respuesta ni su tiempo (RF-AUT-02).
- RF-AUT-19 — **Comprobación del correo al arrancar** (#16): se registra la configuración de correo sin secretos y el resultado de verificar el servidor SMTP, sin impedir ni retrasar el arranque y sin afectar a `/api/health`.
- RF-AUT-20 — **Acceso con proveedores externos** (#19): además del enlace por correo, la pantalla de acceso ofrece «Continuar con Google» y «Continuar con LinkedIn». El intercambio (OpenID Connect, código de autorización) lo hace el servidor: ni el secreto ni los tokens llegan al navegador y no se cargan scripts de terceros. Se pueden añadir proveedores sin cambiar el modelo de datos: uno OpenID Connect es una entrada de configuración más sus credenciales; otro tipo, un adaptador que entregue un correo verificado.
- RF-AUT-21 — **Misma regla de acceso y sesión que el enlace** (#19): entra quien recibiría el enlace (RF-AUT-01, 16), con la misma sesión y el mismo hospital activo (RF-AUT-09). Sin registro público y sin restringir dominios. Solo cuenta el correo que el proveedor marca **explícitamente** como verificado, comparado sin distinguir mayúsculas. No se guarda la cuenta externa, ni nombre, foto ni tokens (sin migraciones).
- RF-AUT-22 — **Activación por configuración** (#19): un proveedor está activo solo si tiene identificador y secreto. Inactivo no tiene botón ni rutas. Ni la falta de credenciales ni un proveedor caído impiden arrancar la aplicación o usar el enlace.
- RF-AUT-23 — **Protección del intercambio** (#19): `state` siempre; `nonce` y PKCE cuando el proveedor los admite; datos del intento en una cookie de 10 minutos que el navegador no puede alterar y que se borra en la vuelta (con el código de un solo uso del proveedor, impide repetirla). Una vuelta incorrecta, caducada, repetida o cancelada no crea sesión y devuelve a `/acceso` con un mensaje y la opción del enlace, sin el correo en la URL.
- RF-AUT-24 — **Límite y registro** (#19): las rutas nuevas de la API tienen límite por IP. El registro de la aplicación no contiene correos, códigos, `state`, `nonce`, tokens ni secretos; para seguir un caso se usa la huella del correo (RF-AUT-18).
- RF-AUT-25 — **Condiciones y privacidad** (#19): una página HTML estática en `/condiciones.html`, accesible sin sesión, enlazada desde el acceso y editable sin tocar el código de la aplicación. Es un borrador: los datos legales que no conocemos quedan marcados «[COMPLETAR: …]».
- RF-AUT-26 — **Sesión de consulta de plataforma** (#27, [RF-HOS-09](../hospitals/README.md)): la sesión puede tener hospital activo sin membresía, solo para el rol de plataforma. El rol y el estado del hospital se comprueban en cada petición; si faltan, la sesión sin membresía deja de valer (401). `GET /api/me` ofrece a ese rol `platformHospitals` (hospitales activos que puede consultar), aparte de `memberships`, y con uno ajeno elegido devuelve `hospital` con `membership: null`.

## Criterios de aceptación

- CA-AUT-01 — Dado un correo invitado, cuando pide el enlace, lo abre y pulsa «Entrar», entonces tiene sesión; el token no sirve una segunda vez ni pasados 15 min.
- CA-AUT-02 — Dado un correo sin acceso, cuando pide enlace, entonces recibe 202 y no se envía correo.
- CA-AUT-03 — Dados los administradores creados con un hospital, cuando acceden por primera vez, entonces su correo queda verificado y entran como `admin` activos de ese hospital (#6).
- CA-AUT-04 — Dada una sesión de una cuenta con membresía suspendida, o sin membresía, cuando pide una ruta con una acción de hospital (ruta de prueba con `module.read`), entonces 403; `GET /api/me` responde 200 con su estado (#13).
- CA-AUT-05 — Dado un residente con incorporación 2025-10-01 y curso R1 en esa fecha, cuando la fecha es 2026-10-01, entonces el curso es R2.
- CA-AUT-06 — Dada una baja completa, cuando pide un enlace nuevo, entonces 202 sin correo y sus sesiones antiguas dan 401.
- CA-AUT-07 — Dadas 6 solicitudes en una hora para el mismo correo, entonces la sexta da 429.
- CA-AUT-08 — Dada una cuenta con membresías activas en dos hospitales, cuando entra, entonces la sesión no tiene hospital, `GET /api/me` devuelve `membership: null` y una ruta con acción de hospital da 409 `NoActiveHospital`; tras `POST /api/session/switch` al hospital A, el actor y `GET /api/me` son los de A.
- CA-AUT-09 — Dada una sesión en el hospital A, cuando cambia al B, entonces la cookie anterior deja de valer (401) y la nueva trabaja en B.
- CA-AUT-10 — Dado un `hospitalId` ajeno a las membresías activas de una cuenta sin rol de plataforma, cuando pide cambiar a él, entonces 403 y la sesión no cambia (#27).
- CA-AUT-11 — Dada una baja completa en el hospital A de una cuenta con membresía también en B, cuando entra, entonces sigue con acceso a B y no a A.
- CA-AUT-12 — Dado un enlace enviado, cuando algo solo abre la URL sin pulsar «Entrar», entonces el token sigue siendo válido (#11).
- ~~CA-AUT-13~~ (retirado #13: cubierto por CA-CUR-02).
- ~~CA-AUT-14~~ (retirado #13: no hay rechazo).
- CA-AUT-15 — Dado el administrador sembrado de Valme, cuando pulsa «Entrar al campus» en `/`, pide el enlace y lo confirma, entonces ve su hospital y su rol y puede cerrar sesión (#11).
- CA-AUT-16 — Dada una sesión creada sin hospital, cuando después acepta su única invitación, entonces la siguiente petición trabaja en ese hospital sin volver a entrar (#11, #13).
- CA-AUT-17 — Dada una operación que cambia estado con un `Origin` distinto de `APP_URL`, entonces 403 y no tiene efecto; la cookie lleva `Secure` si `APP_URL` es `https` (#11).
- CA-AUT-18 — Dadas 21 solicitudes en una hora desde la misma IP (con correos distintos), entonces la vigésima primera da 429 (#11).
- CA-AUT-19 — Dado un hospital archivado, cuando una cuenta que solo tiene acceso por él pide enlace, entonces 202 sin correo; sus sesiones en él dan 401 y no puede cambiar a él ni aceptar invitaciones en él (#11, #13).
- CA-AUT-20 — Dada una cuenta de plataforma sin membresías, cuando pide el enlace y lo confirma, entonces tiene sesión y `GET /api/me` devuelve `membership: null` y `platform_admin` (#11).
- CA-AUT-21 — Dado un entorno sin `APP_URL`, o con un valor que no es una URL `http` o `https`, cuando arranca la aplicación, entonces falla nombrando `APP_URL` (#11).
- CA-AUT-22 — Dado un correo con acceso, cuando pide el enlace y el servidor SMTP lo acepta, entonces el registro muestra solicitud, envío y aceptación con la misma huella y el mismo identificador (#16).
- CA-AUT-23 — Dado un correo sin acceso, cuando pide el enlace, entonces el registro dice que no se envía por falta de acceso y la respuesta sigue siendo 202 (#16).
- CA-AUT-24 — Dada una solicitud por encima del límite, entonces el registro indica cuál se ha superado (`ip` o `correo`) y la respuesta sigue siendo 429 (#16).
- CA-AUT-25 — Dado un fallo al enviar (servidor inaccesible o mensaje rechazado), entonces el registro muestra la fase y el diagnóstico (`code` y, si los hay, `command` y `responseCode`) (#16).
- CA-AUT-26 — Dado cualquiera de los casos anteriores, incluido un rechazo del servidor cuyo texto contiene la dirección y el enlace, entonces ninguna línea contiene la dirección, el token, la URL de acceso, `SMTP_URL`, el usuario ni la contraseña (#16).
- CA-AUT-27 — Dado un servidor SMTP inaccesible, cuando arranca la aplicación, entonces registra el fallo de verificación, la aplicación arranca y `GET /api/health` responde 200 (#16).
- CA-AUT-28 — Dado un correo invitado sin cuenta verificada, cuando entra con un proveedor que lo entrega verificado, entonces tiene sesión, su correo queda verificado y puede completar su perfil (#19).
- CA-AUT-29 — Dado un miembro activo, cuando entra con Google o con LinkedIn con el mismo correo (sin distinguir mayúsculas), entonces `GET /api/me` devuelve lo mismo que entrando con el enlace (#19).
- CA-AUT-30 — Dado un correo sin acceso (desconocido, suspendido sin invitación, invitación retirada o usada, hospital archivado), cuando entra con un proveedor, entonces no se crea cuenta ni sesión y ve un mensaje claro con la opción del enlace (#19).
- CA-AUT-31 — Dado un proveedor que no entrega correo o no lo marca como verificado, entonces no hay sesión y se ofrece el enlace (#19).
- CA-AUT-32 — Dada una vuelta con `state` o `nonce` incorrectos, caducada, repetida o cancelada por el usuario, entonces no hay sesión (#19).
- CA-AUT-33 — Dado un entorno sin credenciales de un proveedor, entonces su botón no aparece, sus rutas dan 404 y la aplicación arranca (#19).
- CA-AUT-34 — Dado un proveedor adicional dado de alta por configuración (en pruebas), entonces aparece su botón y funciona sin código específico (#19).
- CA-AUT-35 — Dado cualquiera de los casos anteriores, entonces el registro no contiene correos, códigos, tokens ni secretos (#19).
- CA-AUT-36 — Dadas más solicitudes por hora desde una IP que las permitidas en una ruta nueva de la API, entonces se rechazan sin llamar al proveedor (#19).
- CA-AUT-37 — Dado un visitante sin sesión, entonces puede abrir la página de condiciones desde la pantalla de acceso (#19).
- CA-AUT-38 — Dado un proveedor caído, entonces la aplicación arranca, el enlace funciona, y un intento que falle al descubrir el proveedor o al canjear el código vuelve a `/acceso` con un mensaje (#19).
- CA-AUT-39 — Dada una cuenta con rol de plataforma, cuando pide `GET /api/me`, entonces recibe en `platformHospitals` los hospitales activos (no los archivados); tras elegir uno del que no es miembro, `hospital` es ese, `membership` es `null` y `memberships` no lo incluye. Una cuenta sin el rol recibe la lista vacía (#27).
- CA-AUT-40 — Dada una base con sesiones abiertas, con y sin hospital, cuando se aplica la migración, entonces se conservan y la base sigue impidiendo una membresía sin hospital, una de otro hospital o cuenta y un hospital inexistente (#27).

## [PENDIENTE]

- SSO institucional del hospital (SAML o servicio de salud): fuera de alcance. Google y LinkedIn entran con #19 (cuentas personales, no SSO institucional).
- Datos legales de la página de condiciones (responsable del tratamiento, contacto, plazos, base legal): los completa el responsable con el delegado de protección de datos antes de usar Google o LinkedIn en producción.

Resuelto: Q9 (cuenta global y membresías). Propuesta por defecto aceptada: no recordar el último hospital usado.

Resuelto (#13): el curso lo fija la invitación (curso actual) y la inscripción guarda el equivalente en la fecha de incorporación.

## Fuera de alcance de #11

Crear, listar o retirar invitaciones; aprobar, rechazar o suspender perfiles; Mi perfil; portada definitiva; menú lateral; gestión de hospitales; SSO institucional; notificaciones.

## Fuera de alcance de #19

SSO institucional del hospital, vincular o desvincular cuentas externas, rellenar el perfil con datos del proveedor, invitaciones y perfil (pieza de [courses](../courses/README.md)).

## Historial de cambios

- 2026-12-30 — Consulta de plataforma: RF-AUT-09 y CA-AUT-10 cambiados; RF-AUT-26, CA-AUT-39, 40 (#27)
- 2026-12-30 — Acceso con Google y LinkedIn (ampliable) y página de condiciones: RF-AUT-20..25, CA-AUT-28..38, [PENDIENTE] de SSO actualizado (#19)
- 2026-12-30 — Registro del envío de correos de acceso y verificación SMTP al arrancar: RF-AUT-18, 19 y CA-AUT-22..27 (#16)
- 2026-12-29 — Sin elección de rol, cola de aprobación ni rechazo: retirados RF-AUT-03, 12, 13 y CA-AUT-13, 14; ajustados RF-AUT-01, 05, 06, 09, 14, 16 y CA-AUT-04, 16, 19 (#13)
- 2026-12-29 — Revisión del arquitecto: hospitales archivados, `APP_URL` obligatoria, rechazada en CA-AUT-04; RF-AUT-16, 17 y CA-AUT-19..21 (#11)
- 2026-12-29 — Diseño de 1a: canje con confirmación, quién recibe enlace, nueva solicitud tras rechazo, curso actual, pantalla provisional, protección de origen; RF-AUT-11..15, CA-AUT-12..18; CA-AUT-04 y 08 sin `/api/modules`; resuelto el [PENDIENTE] de `course` (#11)
- 2026-12-29 — [PENDIENTE] sobre el significado de `course` (#9)
- 2026-12-29 — Los administradores iniciales ya son miembros desde el alta: RF-AUT-05, CA-AUT-03 (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q9/Q11/Q15: cuenta global, hospital activo, invitaciones por hospital, baja por membresía; CA-AUT-08..11 (#2)

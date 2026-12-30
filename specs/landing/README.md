# Portada pública (`POR`) · M01

Estado: diseñado
Origen: `requisites.md` M01; issues #2, #25, #26.
Depende de: [auth](../auth/README.md), [layout](../layout/README.md)

## Requisitos funcionales

- RF-POR-01 — Ruta pública `/`, sin armazón del campus, con cabecera (logo AERIS, «Quiénes somos», botón **Acceder**), *hero* («Campus docente · Valme», «Formación quirúrgica para residentes», «Un espacio para estudiar, resolver casos clínicos y seguir tu evolución durante los cinco años de residencia.»), sección «Quiénes somos» y aviso de cuenta autorizada. «Acceder» lleva al acceso sin sesión y a `/inicio` con sesión (#26).
- RF-POR-02 — Botón principal y estado según `GET /api/me` (#26):

  | Situación | Botón | Estado |
  | --- | --- | --- |
  | Sin sesión | «Entrar al campus» → `/acceso` | — |
  | Con alguna membresía activa o rol de plataforma | «Entrar al campus» → `/inicio` | «Sesión iniciada · {rol}» |
  | Sin lo anterior y con invitación | «Crear mi perfil» → `/acceso/perfil` | «Sesión iniciada» |
  | En otro caso (suspendida o sin acceso) | sin botón | «Sesión iniciada · Acceso no disponible» |

  `{rol}` es el mayor del hospital activo (RF-NAV-10); sin rol (sin hospital elegido o sin cursos) la línea es «Sesión iniciada».
- RF-POR-03 — Adaptable a móvil sin desbordar. `noindex`.
- RF-POR-04 — Textos de Valme fijos en la aplicación; el multi-hospital de la portada queda pendiente. Logo de AERIS copiado de `original/`. La fotografía es una ilustración propia guardada en el repositorio y el logotipo de Valme, texto, hasta que el cliente aporte los ficheros (#26).

## Criterios de aceptación

- CA-POR-01 — Dado un visitante sin sesión, cuando abre `/`, entonces ve «Acceder» y no hay llamadas privadas: la única petición a la API es `GET /api/me`, que responde 401.
- CA-POR-02 — Dados los estados de RF-POR-02, cuando abre `/`, entonces el botón y el estado son los de la tabla (#26).
- CA-POR-03 — Dado un móvil de 390 px, entonces la portada no desborda (#26).
- CA-POR-04 — Dado un visitante, cuando abre `/`, entonces ve la portada con «Quiénes somos», y «Entrar al campus» lleva al acceso sin hacer llamadas privadas (#26).
- CA-POR-05 — Dado un usuario con sesión y membresía activa o rol de plataforma, cuando abre `/`, entonces ve «Sesión iniciada · {rol}» (sin rol, «Sesión iniciada») y «Entrar al campus» lleva a `/inicio`. Los demás usuarios con sesión siguen la tabla de RF-POR-02 (#26).

## Fuera de alcance

Fotografía y logotipo de Valme del cliente; portada por hospital.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — Sin estados pendiente ni rechazado: RF-POR-02, CA-POR-02 (#13)
- 2026-12-30 — Destino `/inicio`, recursos por defecto, CA-POR-03 cambiado, CA-POR-04 y 05 (#26)
- 2026-12-30 — Revisión del arquitecto: CA-POR-05 coherente con la tabla de RF-POR-02 (#26)

# Portada pública (`POR`) · M01

Estado: borrador
Origen: `requisites.md` M01; issue #2.
Depende de: [auth](../auth/README.md), [layout](../layout/README.md)

## Requisitos funcionales

- RF-POR-01 — Ruta pública `/` con cabecera (logo AERIS, «Quiénes somos», botón **Acceder**), *hero* («Campus docente · Valme», «Formación quirúrgica para residentes»), sección «Quiénes somos» y aviso de cuenta autorizada.
- RF-POR-02 — Botón contextual según `GET /api/me`: **Entrar al campus** (perfil activo), **Crear mi perfil** (con invitación y sin perfil), «Acceso suspendido» (suspendido), **Acceder** (sin sesión). Línea «Sesión iniciada · {rol}» (#13).
- RF-POR-03 — Navegación adaptable a móvil. `noindex`.
- RF-POR-04 — El hospital (nombre y logo) sale de configuración; en el piloto, Valme. La fotografía de quirófano es un recurso estático ([PENDIENTE] aportado por el cliente; placeholder libre de derechos).

## Criterios de aceptación

- CA-POR-01 — Dado un visitante sin sesión, cuando abre `/`, entonces ve «Acceder» y no hay llamadas privadas.
- CA-POR-02 — Dados los estados de RF-POR-02 (#13), cuando abre `/`, entonces el botón es el definido en RF-POR-02.
- CA-POR-03 — Dado un móvil de 390 px, entonces la cabecera usa menú móvil sin desbordar.

## Historial de cambios

- 2026-12-29 — Sin estados pendiente ni rechazado: RF-POR-02, CA-POR-02 (#13)
- 2026-12-25 — Creado (#2)

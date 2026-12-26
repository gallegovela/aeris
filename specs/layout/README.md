# Navegación, layout y vista de residente (`NAV`) · M03 + M19

Estado: borrador
Origen: `requisites.md` M03, M19, §1.5, NF-04, NF-10, NF-11; issue #2.
Depende de: [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-NAV-01 — Design tokens (colores, tipografías Lora/Inter) definidos en un único fichero (`apps/web/src/styles/tokens.css`).
- RF-NAV-02 — Barra lateral por perfil según la tabla de M03; las secciones de administración no existen para residentes (ni en UI ni en API).
- RF-NAV-03 — Cabecera con migas, botón «Vista de residente» (tutor/admin) y campana (**fuera del piloto**: se muestra deshabilitada o se oculta; Q7).
- RF-NAV-04 — En ≤ 940 px la barra lateral se abre desde un botón de menú.
- RF-NAV-05 — Pie «Cirugía General y del Aparato Digestivo · Hospital Universitario de Valme» (el nombre sale del hospital).
- RF-NAV-06 — `noindex, nofollow` en HTML y cabecera `X-Robots-Tag`.
- RF-NAV-07 — **Vista de residente**: tutor/admin ven la experiencia del residente con la actividad de su propia cuenta; «Volver a tutoría» sale. Esa actividad no entra en seguimiento ni ranking.
- RF-NAV-08 — Accesibilidad: foco en diálogos, etiquetas ARIA, `prefers-reduced-motion`.

## Criterios de aceptación

- CA-NAV-01 — Dado un residente, cuando abre el menú, entonces no ve Banco, Seguimiento ni Perfiles, y `GET /api/profiles` devuelve 403.
- CA-NAV-02 — Dado un tutor, cuando abre el menú, entonces ve Seguimiento y no Perfiles; un admin ve ambos.
- CA-NAV-03 — Dado un viewport de 390 px, cuando se carga el campus, entonces la barra lateral está oculta y el botón de menú la abre.
- CA-NAV-04 — Dadas las páginas, entonces incluyen `<meta name="robots" content="noindex, nofollow">` y la cabecera `X-Robots-Tag`.
- CA-NAV-05 — Dado un tutor en vista de residente, cuando confirma una pregunta, entonces no aparece en seguimiento ni en ranking.
- CA-NAV-06 — Dados los tokens, entonces no hay colores hexadecimales fuera de `tokens.css` (lint).
- CA-NAV-07 — Dada una cuenta con membresías en dos hospitales, cuando entra, entonces ve el selector de hospital antes del menú; tras elegir, el encabezado muestra el hospital activo y el menú permite cambiarlo.
- CA-NAV-08 — Dada una cuenta con un solo hospital, cuando entra, entonces no ve selector y el hospital activo se muestra en el encabezado.
- CA-NAV-09 — Dada una cuenta de plataforma sin membresía, cuando entra, entonces el menú solo muestra «Hospitales» (y administradores de plataforma) y ningún elemento de negocio.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Selector de hospital activo (Q9) y menú de plataforma (Q10); CA-NAV-07..09 (#2)

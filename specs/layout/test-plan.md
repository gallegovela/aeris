# Plan de pruebas · Layout del campus

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-NAV-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run lint`
- **Resultado esperado**: salida 0.

### PP-NAV-G2 — Tipos
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

### PP-NAV-G3 — Tests unitarios y specs
- **Pasos**:
  1. `npm run test:stack:run -- npm test`
  2. `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0 en ambos.

### PP-NAV-G4 — Regresión
- **Pasos**:
  1. `npm run test:stack:run -- npm run test:integration`
  2. `npm run test:stack:run -- npx playwright test`
- **Resultado esperado**: salida 0 en ambos.

## Casos

### ~~PP-NAV-01~~ (retirado #26: sustituido por PP-NAV-08)

### ~~PP-NAV-02~~ (retirado #26: sustituido por PP-NAV-11)

### PP-NAV-03 — noindex
- **Cubre**: CA-NAV-04 · **Tipo**: curl
- **Pasos**:
  1. `npm run test:stack:run -- curl -fsS -D - http://aeris-web:3000/inicio`
  2. `npm run test:stack:run -- curl -fsSI http://aeris-web:3000/`
- **Resultado esperado**: 1 y 2 incluyen `x-robots-tag: noindex, nofollow`; el HTML de 1 incluye `<meta name="robots" content="noindex, nofollow"`.

### ~~PP-NAV-04~~ (retirado #26: no hay vista de residente)

### PP-NAV-05 — Design tokens únicos
- **Cubre**: CA-NAV-06 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/styles/tokens.test.ts`
- **Resultado esperado**: salida 0.

### PP-NAV-06 — Menú de plataforma
- **Cubre**: CA-NAV-09 · **Tipo**: Vitest + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts -t "plataforma"`
  2. `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "solo de plataforma"`
- **Resultado esperado**: salida 0; sin hospital elegido, solo Inicio, Hospitales y Administradores de plataforma (con hospital elegido, ver PP-DSH-08, #33).

### ~~PP-NAV-07~~ (retirado #26: sustituido por PP-NAV-12)

### PP-NAV-08 — Menú por rol
- **Cubre**: CA-NAV-10 · **Tipo**: Vitest + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts apps/web/src/lib/roles.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "menú por rol"`
- **Resultado esperado**: salida 0; opciones exactas para residente, tutor y administrador, y la suma con varios roles.

### PP-NAV-09 — Opciones sin construir
- **Cubre**: CA-NAV-11 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "Próximamente"`
- **Resultado esperado**: salida 0; «Perfiles» (desde #48; antes «Seguimiento») está desactivada, muestra «Próximamente», no es un enlace y pulsarla no cambia la URL.

### PP-NAV-10 — Barra superior en escritorio
- **Cubre**: CA-NAV-12, CA-NAV-15 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "barra superior"`
- **Resultado esperado**: salida 0; hospital y menú de usuario en la cabecera, con «Mi perfil» y «Cerrar sesión»; el menú se despliega bajo su botón, junto al borde derecho; ni en `/inicio`, `/cursos` ni `/mi-perfil` hay «Vista de residente» ni campana.

### PP-NAV-11 — Móvil
- **Cubre**: CA-NAV-13 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "390:"`
- **Resultado esperado**: salida 0; «Abrir menú» muestra selector, secciones, «Mi perfil» y «Cerrar sesión»; Escape lo cierra; sin desbordamiento horizontal.

### PP-NAV-12 — Selector de hospital
- **Cubre**: CA-NAV-14 · **Tipo**: Vitest + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/hospital-choices.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "de hospital|un solo hospital"`
- **Resultado esperado**: salida 0; al cambiar, cambian el nombre del hospital y el menú; con un hospital no hay desplegable.

### PP-NAV-13 — Campus sin sesión
- **Cubre**: CA-NAV-16 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts -g "sin sesión"`
- **Resultado esperado**: salida 0; `/inicio` acaba en `/acceso`.

### PP-NAV-14 — Todas las entradas acaban en Inicio
- **Cubre**: CA-NAV-17 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/oidc.int.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/login.spec.ts e2e/profile.spec.ts e2e/sso.spec.ts`
- **Resultado esperado**: salida 0 en ambos, sin pruebas omitidas. El paso 1 comprueba `location: "/inicio"`. En el paso 2, cuatro pruebas terminan comprobando que la URL acaba en `/inicio` ([diseño](design.md#entradas-ca-nav-17)): «el administrador sembrado» (enlace por correo), «llega a Inicio» (proveedor externo), «invitado residente» (aceptar invitación) y «completa sus datos» (completar datos). Además, «el administrador sembrado» comprueba que, tras cerrar sesión, no aparece «Sesión iniciada» y `/inicio` lleva a `/acceso`.

## Comprobaciones manuales

- Aspecto de la barra lateral y la cabecera frente a `diseño/` (solo administrador en escritorio).
- Vistas de móvil, tutor y residente (derivadas) en un móvil real.
- Con `prefers-reduced-motion`, el menú móvil no anima.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2027-01-01 — PP-NAV-09 usa «Perfiles» porque «Seguimiento» ya está construida (#48)
- 2026-12-30 — PP-NAV-09 usa «Biblioteca» porque «Módulos» ya está construida (#31)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-NAV-06/07 (Q9, Q10) (#2)
- 2026-12-29 — `db:seed:test` y URL `aeris-web` (#6)
- 2026-12-30 — PP-NAV-08..14, G2..G4; PP-NAV-05 pasa a Vitest; retirados PP-NAV-01, 02, 04 y 07 (#26)
- 2026-12-30 — Revisión del arquitecto: PP-NAV-10 y 14 precisan el resultado esperado (#26)
- 2027-01-01 — PP-NAV-09 usa «Seguimiento» porque «Biblioteca» ya está construida (#39)
- 2026-12-31 — PP-NAV-06: solo sin hospital elegido (#33)

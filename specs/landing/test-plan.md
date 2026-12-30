# Plan de pruebas · Portada pública

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-POR-G1 — Portada responde
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/`
- **Resultado esperado**: HTML con `AERIS`.

### PP-POR-G2 — Logo servido
- **Pasos**: `npm run test:stack:run -- curl -fsS -o /dev/null -w "%{http_code} %{content_type}" http://aeris-web:3000/img/aeris.png`
- **Resultado esperado**: `200 image/png`.

## Casos

### PP-POR-01 — Botón contextual
- **Cubre**: CA-POR-02 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/landing/landing-cta.test.ts`
- **Resultado esperado**: salida 0.

### PP-POR-02 — Visitante
- **Cubre**: CA-POR-01, CA-POR-04 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/landing.spec.ts -g "visitante"`
- **Resultado esperado**: salida 0; «Acceder» y «Quiénes somos» visibles; en `/` solo se pide `/api/me` (401); «Entrar al campus» lleva a `/acceso`.

### PP-POR-03 — Móvil
- **Cubre**: CA-POR-03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/landing.spec.ts -g "390:"`
- **Resultado esperado**: salida 0; sin desbordamiento horizontal.

### PP-POR-04 — Con sesión
- **Cubre**: CA-POR-05 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/landing.spec.ts -g "con sesión"`
- **Resultado esperado**: salida 0; «Sesión iniciada · Administrador» visible y «Entrar al campus» lleva a `/inicio`.

## Comprobaciones manuales

Aspecto frente a la captura 10.51.02 de `diseño/`; ilustración provisional; fotografía y logotipo definitivos del cliente; texto «Quiénes somos» y aviso validados por el cliente.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — URL `aeris-web` (#6)
- 2026-12-30 — PP-POR-G2 y 04; PP-POR-02 y 03 ajustados (#26)

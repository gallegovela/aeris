# Plan de pruebas · Portada pública

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).

## Comprobaciones generales

### PP-POR-G1 — Portada responde
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/`
- **Resultado esperado**: HTML con `AERIS`.

## Casos

### PP-POR-01 — Botón contextual
- **Cubre**: CA-POR-02 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/landing/landing-cta.test.ts`
- **Resultado esperado**: salida 0.

### PP-POR-02 — Visitante
- **Cubre**: CA-POR-01 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/landing.spec.ts`
- **Resultado esperado**: salida 0; «Acceder» visible; ninguna petición privada.

### PP-POR-03 — Móvil
- **Cubre**: CA-POR-03 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/landing.spec.ts --project=mobile`
- **Resultado esperado**: salida 0.

## Comprobaciones manuales

Fotografía y logos definitivos; texto «Quiénes somos» validado por el cliente.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — URL `aeris-web` (#6)

- 2026-12-25 — Creado (#2)

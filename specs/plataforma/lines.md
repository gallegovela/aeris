# Líneas de implementación paralelas (propuesta, RF-PLAT-10)

No se crean issues desde #2. El arquitecto decide el reparto.

## Contratos entre líneas (se fijan antes de paralelizar)

1. `packages/shared`: esquemas Zod de entidades y de cada endpoint (carpeta por módulo), `dates.ts`, `pace.ts`, `ranking.ts`, `permissions.ts`.
2. `packages/db`: esquema Drizzle completo y migración inicial **única** (L0). Cambios posteriores: migraciones numeradas por línea (`NNNN_<modulo>.sql`) sin editar las anteriores.
3. API: prefijo `/api/<modulo>/…`; cada línea registra su router en `apps/server/src/routes.ts` (una línea por módulo para evitar conflictos de fusión).
4. UI: cada línea aporta rutas bajo `apps/web/src/routes/<modulo>/`; componentes comunes solo en `apps/web/src/components/ui` (L0).

## Líneas

| Línea | Issues propuestos | Módulos | Depende de |
| --- | --- | --- | --- |
| L0 Base | 0a esqueleto monorepo + spike SP-01..06 + design tokens + CI + `test:stack`; 0b esquema BD completo + migración + seed; 0c `rules-engine` (permisos, fechas, ritmo) ; 0d `files`; 0e `hospitals`; 0f `layout` | PLAT, REG, FIL, HOS, NAV | — |
| L1 Identidad | 1a `auth`; 1b `profiles`; 1c `landing` | M02, M17, M18, M01 | L0 |
| L2 Contenido | 2a `modules` (M04–M06); 2b `question-bank` (M10, con M05 bibliografía como recurso compartido); 2c `library` | M04, M05, M06, M10, M11 | L1 |
| L3 Residente | 3a `practice` motor + estudio (M07); 3b simulacros (M08, tras 3a); 3c `clinical-cases` (M09) | M07, M08, M09, M19 | L2 |
| L4 Seguimiento y logros | 4a `tracking`; 4b `achievements`; 4c `ranking` (tras 4a y 4b) | M12–M16 | L3 (4a), L1+`files` (4b) |

## Grafo

```mermaid
flowchart TD
  L0a[0a esqueleto+spike] --> L0b[0b BD+seed]
  L0b --> L0c[0c rules-engine]
  L0b --> L0d[0d files]
  L0b --> L0e[0e hospitals]
  L0c --> L0f[0f layout]
  L0c & L0e --> L1a[1a auth] --> L1b[1b profiles]
  L1a --> L1c[1c landing]
  L1b --> L2a[2a modules]
  L2a --> L2b[2b question-bank]
  L2a --> L2c[2c library]
  L0d --> L2b
  L2b --> L3a[3a estudio] --> L3b[3b simulacros]
  L2b --> L3c[3c casos]
  L3a --> L4a[4a tracking]
  L0d --> L4b[4b logros]
  L1b --> L4b
  L4a & L4b --> L4c[4c ranking]
```

## Reglas para el paralelismo

- Dentro de un mismo módulo, las piezas dependientes (p. ej. 3a→3b) van **fusionadas en orden**; no se abren a la vez.
- Líneas L2 y L3c pueden avanzar en paralelo tras 2a; 4b es independiente de 3x.
- Ninguna línea modifica `packages/shared` de otra: si necesita un tipo ajeno, lo importa; si falta, lo pide en el issue.
- Pruebas globales de módulo (`module-test`) al cerrar cada línea.

## Historial de cambios

- 2026-12-25 — Creado (#2)

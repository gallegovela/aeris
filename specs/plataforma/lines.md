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
| L0 Base | 0a `module:plataforma`: esqueleto monorepo + spike SP-01..06 (criterio de salida: columna «Exacta» rellena) + design tokens + CI + `test:stack` (sin `postgres`/`garage` en el compose; red `gvinfra`) + esquema BD completo (`account`, `membership`, RBAC de asignación, disparador de administradores) + migración + seed (hospitales Valme y `prueba`, cuenta de plataforma, `multi@aeris.example`) (un solo hijo; ver nota); 0b `module:rules-engine` (RBAC `PERMISSIONS`, `assertNotLastAdmin`, fechas, ritmo; **debe cerrarse antes de que 1a use permisos**); 0c `module:files` (Garage); 0d `module:hospitals`; 0e `module:layout` | PLAT, REG, FIL, HOS, NAV | — |
| L1 Identidad | 1a `module:auth`; 1b `module:profiles`; 1c `module:landing` | M02, M17, M18, M01 | L0 |
| L2 Contenido | 2a `module:modules` (M04–M06); 2b `module:question-bank` (M10, con M05 bibliografía como recurso compartido); 2c `module:library` | M04, M05, M06, M10, M11 | L1 |
| L3 Residente | 3a `module:practice` (motor + estudio M07 + simulacros M08, un solo hijo); 3b `module:clinical-cases` (M09) | M07, M08, M09, M19 | L2 |
| L4 Seguimiento y logros | 4a `tracking`; 4b `achievements`; 4c `ranking` (tras 4a y 4b) | M12–M16 | L3 (4a), L1+`files` (4b) |

## Grafo

```mermaid
flowchart TD
  L0a[0a esqueleto+spike+BD+seed] --> L0b[0b rules-engine]
  L0a --> L0c[0c files]
  L0a --> L0d[0d hospitals]
  L0b --> L0e[0e layout]
  L0b & L0d --> L1a[1a auth] --> L1b[1b profiles]
  L1a --> L1c[1c landing]
  L1b --> L2a[2a modules]
  L2a --> L2b[2b question-bank]
  L2a --> L2c[2c library]
  L0c --> L2b
  L2b --> L3a[3a practice: estudio+simulacros]
  L2b --> L3b[3b casos]
  L3a --> L4a[4a tracking]
  L0c --> L4b[4b logros]
  L1b --> L4b
  L4a & L4b --> L4c[4c ranking]
```

## Criterios de entrada y salida de 0a

- **Entrada**: el runner de CI tiene acceso a `gvinfra`. Si no lo tiene, 0a se bloquea y se pregunta al responsable.
- **Salida**: SP-01..06 superados (incluido que el usuario y las claves del `.env` de pruebas no acceden a producción) y `grep -cE "^\| [^|]+\| [^|]+\| SP-01 \|" specs/plataforma/stack.md` = `0`, y `grep -c "se anota en SP-04" specs/plataforma/stack.md` = `0`.

## Reglas para el paralelismo

- Ningún hijo depende de otro del mismo módulo: M07+M08 van en un solo hijo (`practice`). **Excepción justificada**: 0a une esqueleto, spike y esquema de BD en un hijo porque el esquema no se puede desarrollar desde `main` sin el esqueleto; si resulta demasiado grande, el arquitecto decide la división.
- Líneas L2 y 3b pueden avanzar en paralelo tras 2b; 4b es independiente de 3x.
- Ninguna línea modifica `packages/shared` de otra: si necesita un tipo ajeno, lo importa; si falta, lo pide en el issue.
- Pruebas globales de módulo (`module-test`) al cerrar cada línea.
- **Condición antes de abrir líneas en paralelo**: 0a-2 aísla las ejecuciones simultáneas del stack de pruebas (alias `web` en `gvinfra`, y BD y bucket del entorno compartidos; ver [`design.md`](design.md) §Riesgo: ejecuciones simultáneas). 0a-2 aplica además las reglas de §Datos del entorno compartidos al seed y a los tests.
- **Condiciones para 0a-2** ([`design.md`](design.md) §Condiciones para 0a-2): (1) decidir cómo aislar las migraciones de ramas sin fusionar, que se quedan en la BD del entorno aunque la PR se rechace (opción: un esquema por ejecución dentro de la BD configurada); (2) revisar, antes de abrir las líneas, los casos de prueba que suponen una BD vacía (p. ej. `seed-once` de `hospitals`).

## Migraciones entre líneas (#6)

- `0000_init` y `0001_min_admin` no se editan nunca; cada cambio es una migración nueva (`npm run db:generate`).
- Numeración y registro (`migrations/meta/`) son compartidos. **Antes de fusionar**, la rama incorpora `main`; si `main` trae migraciones nuevas, borra las suyas (`.sql`, instantánea y entrada del journal), restaura `meta/` de `main` y **las vuelve a generar** (una migración manual se vuelve a crear con `--custom` y el mismo SQL). Así su número y su `when` son posteriores; si no, Drizzle la omitiría en silencio. No se resuelven conflictos de `meta/` a mano.
- `packages/db/src/migrations.test.ts` exige `idx` consecutivos y `when` estrictamente creciente.

## Pieza 0f · copias y restauración (#6)

Línea L0, `module:plataforma`, depende de 0a-2: scripts de copia y restauración, `test:backup`, PP-PLAT-07 (RF-PLAT-22, CA-PLAT-16). Requiere que el responsable aprovisione una BD y un bucket vacíos para restaurar. **Antes de cargar datos reales en producción.**

## División de 0a (Q21, #4)

0a se divide en dos hijos secuenciales: **0a-1** (#4: esqueleto, spike SP-01..06, tokens, CI, `check:specs`, `check:versions`, `test:stack`) y **0a-2** (esquema de BD completo, migración, seed; se crea cuando 0a-1 esté fusionado). Los criterios de entrada y salida de 0a se aplican a 0a-1. El resto de L0 depende de 0a-2 salvo lo que solo necesite el esqueleto.

## Historial de cambios

- 2026-12-29 — Regla de migraciones entre líneas y pieza 0f de copias (#6)
- 2026-12-28 — Condiciones para 0a-2: migraciones sin fusionar y planes que suponen una BD vacía (#4)
- 2026-12-28 — Sin nombres fijos de BD ni bucket: cada entorno usa los de su `.env` (#4)
- 2026-12-28 — Aislar ejecuciones simultáneas es condición del paralelismo (#4)
- 2026-12-26 — 0a dividido en 0a-1 y 0a-2 (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — L0 incorpora Q9–Q17, Garage y `gvinfra`; tests de línea base (aislamiento, usuario con dos hospitales, último administrador incl. concurrente, RBAC, plataforma sin práctica privada) como definición de hecho (#2)
- 2026-12-26 — Criterios de entrada (runner con acceso a `gvinfra`) y salida (columna «Exacta» rellena) de 0a (#2, revisión del arquitecto)

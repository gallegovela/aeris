# Stack y spike de compatibilidad

Requisitos: RF-PLAT-01, RF-PLAT-02, RNF-PLAT-02.

> **Aviso sobre versiones**: en la etapa `design` no hay acceso al registro de npm, así que **no se han verificado números de versión exactos** y no se inventan. La tabla fija la **línea mayor** propuesta; el spike SP-01 resuelve la versión exacta (`npm install --save-exact`), la anota en la columna «Exacta» y la registra en `package-lock.json`. CA-PLAT-02: «cubierto en diseño, cerrado en SP-01». SP-01 es **criterio de salida de L0a**: no se fusiona L0a con la columna «Exacta» vacía.

## Arquitectura de paquetes

Monorepo con **npm workspaces** (el pipeline ya usa `npm`): un solo gestor, un solo lockfile.

```
apps/server     Hono sobre Node: API /api/* + sirve la SPA compilada (un proceso, un puerto)
apps/web        SPA/PWA React (Vite)
packages/shared Esquemas Zod, tipos, reglas puras (fechas, avance, ritmo, ranking, permisos)
packages/db     Esquema Drizzle, migraciones, repositorios
```

Alternativa descartada: Next.js + Prisma (propuesto en las skills genéricas). Motivos: el motor de Prisma y el servidor de Next aumentan memoria; el responsable pide SPA muy fluida y backend API ligero; Next sin SSR aporta poco aquí (campus privado, `noindex`).

## Tabla módulo → librerías

| Librería | Línea | Exacta | Uso | Módulos |
| --- | --- | --- | --- | --- |
| Node.js LTS | 22 | 22.23.5 (`.nvmrc`; `engines` 22.x) | Runtime | todos |
| TypeScript | 5.x | 5.9.3 | Todo el código | todos |
| Hono + `@hono/node-server` | 4.x | `hono` 4.13.28, `@hono/node-server` 2.2.0 | API ligera | todos (API) |
| `@hono/zod-openapi` | 1.x | 1.7.1 | Rutas tipadas + OpenAPI desde Zod | todos (API) |
| Zod | 4.x | 4.6.7 | Validación compartida (versión única en workspaces) | todos |
| PostgreSQL | 18 (mayor exigida en todos los entornos) | 18.7 (probada, en `shared-postgres`) | BD del servidor, red `gvinfra`, **no en el compose del repo** | todos |
| Garage (servidor S3) | 2.x (la instalada en el servidor) | 2.5.0 (probada; no es dependencia npm, no entra en el lockfile) | Almacén de ficheros, red `gvinfra`, **no en el compose del repo** | files |
| `@aws-sdk/client-s3` | 3.x | 3.1197.0 | Cliente S3 hacia Garage (path-style, región fija) | files |
| Drizzle ORM + drizzle-kit | 0.4x | `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11 | ORM tipado y migraciones SQL versionadas | `packages/db` |
| `pg` (node-postgres) | 8.x | 8.23.1 | Driver | `packages/db` |
| Nodemailer | 10.x (incluye sus tipos) | 10.1.4 | SMTP (Mailpit en pruebas) | auth, notificaciones futuras |
| `openid-client` | 6.x (incluye sus tipos) | la fija `package.json` de `apps/server` (#19, aprobado en #18) | OpenID Connect (Google, LinkedIn) | auth |
| `sharp` | 0.35.x (sin avisos de `npm audit`, #30) | 0.35.6 | Redimensionar, quitar metadatos, detectar formato real | files |
| `file-type` | 21.x | 21.3.4 | Tipo real por firma (rechazar DICOM) | files |
| `csv-parse` / `csv-stringify` | 7.x / 6.x (sin avisos de `npm audit`, #38) | 7.0.3 / 6.9.0 | Importar/exportar CSV UTF-8 | question-bank |
| `@date-fns/tz` + `date-fns` | 4.x | 1.5.0 / 4.4.0 | Fechas en Europe/Madrid | rules-engine |
| `pino` | 9.x | 9.14.0 | Logs JSON sin datos personales | todos (API) |
| React + React DOM | 19.x | 19.3.1 | UI | web |
| Vite + `@vitejs/plugin-react` | 7.x | `vite` 7.3.8, `@vitejs/plugin-react` 5.2.0 | Build y dev | web |
| TanStack Router | 1.x | 1.172.1 | Rutas con carga por ruta (code splitting) | web |
| TanStack Query | 5.x | 5.109.0 | Caché, optimistic updates en estudio | web |
| Tailwind CSS | 4.x | 4.3.5 | Estilos con design tokens (`@theme`) | web |
| shadcn/ui (Radix UI, `class-variance-authority`, `lucide-react`) | CLI vigente | `@radix-ui/react-slot` 1.5.6, `class-variance-authority` 0.7.1, `lucide-react` 1.96.0 | Componentes accesibles (diálogos, pestañas, toasts) | web |
| `react-hook-form` + `@hookform/resolvers` | 7.x / 5.x | 7.94.0 / 5.2.2 | Formularios con Zod | web |
| `vite-plugin-pwa` | — | **pendiente sin priorizar** (no se instala en L0) | PWA instalable; ningún requisito pide aún el modo sin conexión | web |
| Fuentes Lora e Inter (`@fontsource-variable/*`) | 5.x | Lora 5.3.1, Inter 5.3.2 | Tipografías autoalojadas | web |
| Vitest | la única versión que declare compatible Vite 7 (se fija en SP-01) | 5.1.2 | Unitarios e integración con BD real | todos |
| Playwright | 1.5x | `@playwright/test` 1.59.1 | e2e (incluye viewport móvil) | todos |
| ESLint + typescript-eslint, Prettier | vigentes | `eslint` 10.17.0, `typescript-eslint` 8.77.0, `prettier` 3.10.3 | `npm run lint` | todos |
| `tsx` | 4.x | 4.23.16 | Ejecutar `scripts/*.ts` y `dev` del servidor sin compilar (#4; aprobado, Q-H) | scripts, server |
| `@tailwindcss/vite` | misma línea que Tailwind | 4.3.5 | Plugin de Tailwind 4 para Vite (#4) | web |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/pg` | las de las líneas anteriores | 22.20.8, 19.3.4, 19.3.0, 8.23.1 | Tipos (#4) | todos |

Sin dependencias adicionales para: enlace mágico y sesiones (código propio, ~150 líneas, ver `auth`; el acceso externo sí usa `openid-client`), cifrado de justificantes (módulo `node:crypto`, AES-256-GCM), copias (`pg_dump`/`pg_restore` 18 o superior + `rclone`, herramientas del servidor, no npm), cron (el `cron` del host, decidido por ser lo más simple; `ofelia` descartado por añadir un contenedor).

## Reglas de compatibilidad

1. Una sola versión de `zod`, `react`, `typescript`, `drizzle-orm` (`overrides` en el `package.json` raíz).
2. Dependencias nativas (`sharp`) solo con binarios precompilados para Linux x64 de Node 22.
3. `npm ls --all` sin `invalid` ni `UNMET`; `npm dedupe` sin cambios.
4. Dependabot/Renovate agrupado por línea; actualizar con spike reducido (SP-01..03).

## Spike de compatibilidad (plan ejecutable)

Se ejecuta en el primer issue hijo de la línea Base (L0). Resultado: tabla «Exacta» rellena y `docs` actualizado.

| ID | Qué se instala/hace | Comprobación (comando) | Aceptación |
| --- | --- | --- | --- |
| SP-01 | Esqueleto del monorepo con todas las librerías de la tabla | `npm ci && npm ls --all` | Sale 0, sin `invalid`/`UNMET`/duplicados de zod/react |
| SP-02 | Build y typecheck | `npm run typecheck && npm run build` | Sale 0 en todos los workspaces |
| SP-03 | Tests | `npm test` (Vitest, proyecto `unit`), `npm run test:integration` (Vitest con una consulta real a PostgreSQL, dentro de `tests`) y `npx playwright test` (un e2e que abre `/` y `/api/health`) | Sale 0 |
| SP-04 | Arranque con PostgreSQL y Garage externos | `npm run test:stack:up` (el compose solo define `web`, `mailpit`, `tests`, unidos a `gvinfra`) y `curl -fsS http://aeris-web:3000/api/health` (dentro de `tests`) | `{"status":"ok","db":"up","storage":"up"}`; `docker compose -f docker-compose.test.yml config --services` (en el host; nunca `config` sin `--services`, que imprime el `.env`) lista solo `web`, `mailpit` y `tests`; ningún script del spike imprime URLs ni claves; con las credenciales del `.env` del entorno, la conexión a la BD de producción (con el mismo usuario que `DATABASE_URL`) falla con permiso denegado y el bucket de producción devuelve acceso denegado (usuario de BD y claves S3 distintos de los de producción) |
| SP-05 | Consumo en reposo | `VmRSS` de `/proc/1/status` en el servicio `web` tras 60 s del arranque; `docker stats --no-stream shared-postgres` solo informativo | app ≤ 150 MB RSS. El consumo de PostgreSQL se anota y no se evalúa ni se cambia su configuración (instancia compartida) |
| SP-06 | Sharp, tipo real, S3 y correo | Subir un PNG con EXIF y un fichero DICOM falso (`DICM` en offset 128); guardar, leer y borrar un objeto bajo `spike/` en el bucket del entorno (`S3_BUCKET`) de Garage (con el SDK; `FileStorage` es de `files`); enviar un correo a Mailpit | EXIF eliminado; DICOM rechazado; objeto recuperado idéntico; correo en `aeris-mailpit:8025` |

Los scripts del spike viven en `scripts/spike/sp-0N.sh` (ver [`design.md`](design.md) §Esqueleto del monorepo). Al terminar, el desarrollador rellena en la tabla las versiones exactas, incluidas las de PostgreSQL y Garage; si el spike obliga a cambiar una librería, se documenta aquí con alternativa y motivo.

## Resultado del spike

| Prueba | Estado | Medida |
| --- | --- | --- |
| R-SP-01 | OK | `npm ci` y `npm ls --all` salen 0 |
| R-SP-02 | OK | `npm run typecheck` y `npm run build` salen 0 |
| R-SP-03 | OK | `unit` 22/22, integración 2/2 (sin omitidos) y e2e 1/1 |
| R-SP-04 | OK | `/api/health` ok; la sonda da `permission denied` en la BD de producción, `AccessDenied` en su bucket e `ISOLATION OK` |
| R-SP-05 | OK | App 89704 kB de `VmRSS` (máximo 153600 kB). PostgreSQL: no disponible |
| R-SP-06 | OK | EXIF eliminado, DICOM rechazado, objeto idéntico y correo en Mailpit |

Notas de SP-04:

- PostgreSQL 18 es la versión mayor exigida (decisión del responsable, 2026-12-29). Las actualizaciones menores del servidor se aplican fuera de este repositorio. Con la 18.7 funcionan la consulta de integración y `/api/health` (`pg` 8.23.1).
- Garage 2.5.0: dato del responsable (2026-12-29); su API S3 no publica la versión, así que no se comprueba por programa.

Notas de SP-01:

- `@hookform/resolvers` queda en 5.2.2: desde versiones posteriores de la línea 5.x declara `ajv@^8` como dependencia opcional y `npm ls --all` marca `invalid` el `ajv` 6 de ESLint.
- `@vitejs/plugin-react` 5.x: la 6.x exige Vite 8. `vite` se declara también en la raíz para que Vitest no instale Vite 8.
- `csv-parse` subió a 7.0.3 en `question-bank` (#38), sin avisos de `npm audit`. **[PENDIENTE]** `npm audit` sigue avisando en `esbuild`, transitiva de `drizzle-kit`. `sharp` se subió a 0.35.6 en `files` (#30) y `file-type` 21.3.4 no tiene avisos.
- `nodemailer` subió a 10.1.4 en `auth` (#11): es la primera versión sin avisos de `npm audit`.

## Historial de cambios

- 2027-01-01 — `csv-parse` pasa a 7.0.3 (#38)
- 2026-12-31 — `sharp` pasa a 0.35.6 (#30)
- 2026-12-30 — `vite-plugin-pwa` pasa a pendiente sin priorizar (#21)
- 2026-12-29 — Resultado R-SP-04 y recuento de integración de R-SP-03 (#4)
- 2026-12-29 — PostgreSQL 18 (probada 18.7) y Garage 2.5.0; `pg_dump`/`pg_restore` 18 o superior (#4)
- 2026-12-28 — Resultados R-SP-03, 05 y 06 y versión de PostgreSQL (#4)
- 2026-12-28 — SP-04 y SP-06 usan la BD y el bucket del `.env` del entorno (#4)
- 2026-12-28 — Versiones exactas y resultado parcial del spike (#4)
- 2026-12-28 — Revisión del arquitecto: SP-04 con `config --services`; SP-05 solo sobre la app (#4)
- 2026-12-28 — SP-04 usa el `.env` y se comprueba dentro de `tests` (#4)

- 2026-12-26 — `tsx`, `@tailwindcss/vite` y tipos añadidos para el esqueleto 0a-1; scripts del spike (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Garage y cliente S3; PostgreSQL y Garage fuera del compose en `gvinfra`; SP-04 y SP-06 ampliados (#2)

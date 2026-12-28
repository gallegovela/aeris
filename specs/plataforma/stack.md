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
| Node.js LTS | 22 | fijar en `.nvmrc` y `engines` | Runtime | todos |
| TypeScript | 5.x | SP-01 | Todo el código | todos |
| Hono + `@hono/node-server` | 4.x | SP-01 | API ligera | todos (API) |
| `@hono/zod-openapi` | 1.x | SP-01 | Rutas tipadas + OpenAPI desde Zod | todos (API) |
| Zod | 4.x | SP-01 | Validación compartida (versión única en workspaces) | todos |
| PostgreSQL | 17 | versión instalada en el servidor (se anota en SP-04) | BD del servidor, red `gvinfra`, **no en el compose del repo** | todos |
| Garage (servidor S3) | la instalada en el servidor (se anota en SP-04) | no es dependencia npm | Almacén de ficheros, red `gvinfra`, **no en el compose del repo** | files |
| `@aws-sdk/client-s3` | 3.x | SP-01 | Cliente S3 hacia Garage (path-style, región fija) | files |
| Drizzle ORM + drizzle-kit | 0.4x | SP-01 | ORM tipado y migraciones SQL versionadas | `packages/db` |
| `pg` (node-postgres) | 8.x | SP-01 | Driver | `packages/db` |
| Nodemailer | 7.x | SP-01 | SMTP (Mailpit en pruebas) | auth, notificaciones futuras |
| `sharp` | 0.34.x | SP-01 | Redimensionar, quitar metadatos, detectar formato real | files |
| `file-type` | 21.x | SP-01 | Tipo real por firma (rechazar DICOM) | files |
| `csv-parse` / `csv-stringify` | 6.x | SP-01 | Importar/exportar CSV UTF-8 | question-bank |
| `@date-fns/tz` + `date-fns` | 4.x | SP-01 | Fechas en Europe/Madrid | rules-engine |
| `pino` | 9.x | SP-01 | Logs JSON sin datos personales | todos (API) |
| React + React DOM | 19.x | SP-01 | UI | web |
| Vite + `@vitejs/plugin-react` | 7.x | SP-01 | Build y dev | web |
| TanStack Router | 1.x | SP-01 | Rutas con carga por ruta (code splitting) | web |
| TanStack Query | 5.x | SP-01 | Caché, optimistic updates en estudio | web |
| Tailwind CSS | 4.x | SP-01 | Estilos con design tokens (`@theme`) | web |
| shadcn/ui (Radix UI, `class-variance-authority`, `lucide-react`) | CLI vigente | SP-01 | Componentes accesibles (diálogos, pestañas, toasts) | web |
| `react-hook-form` + `@hookform/resolvers` | 7.x / 5.x | SP-01 | Formularios con Zod | web |
| `vite-plugin-pwa` | — | **después del piloto** (no se instala en L0) | PWA instalable; el modo sin conexión está fuera del piloto y ningún requisito lo pide aún | web |
| Fuentes Lora e Inter (`@fontsource-variable/*`) | 5.x | SP-01 | Tipografías autoalojadas | web |
| Vitest | la única versión que declare compatible Vite 7 (se fija en SP-01) | SP-01 | Unitarios e integración con BD real | todos |
| Playwright | 1.5x | SP-01 | e2e (incluye viewport móvil) | todos |
| ESLint + typescript-eslint, Prettier | vigentes | SP-01 | `npm run lint` | todos |
| `tsx` | 4.x | SP-01 | Ejecutar `scripts/*.ts` y `dev` del servidor sin compilar (#4; pendiente de aprobación, Q-H) | scripts, server |
| `@tailwindcss/vite` | misma línea que Tailwind | SP-01 | Plugin de Tailwind 4 para Vite (#4) | web |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/pg` | las de las líneas anteriores | SP-01 | Tipos (#4) | todos |

Sin dependencias adicionales para: enlace mágico y sesiones (código propio, ~150 líneas, ver `auth`), cifrado de justificantes (módulo `node:crypto`, AES-256-GCM), copias (`pg_dump` + `rclone`, herramientas del servidor, no npm), cron (el `cron` del host, decidido por ser lo más simple; `ofelia` descartado por añadir un contenedor).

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
| SP-04 | Arranque con PostgreSQL y Garage externos | `npm run test:stack:up` (el compose solo define `web`, `mailpit`, `tests`, unidos a `gvinfra`) y `curl -fsS http://web:3000/api/health` (dentro de `tests`) | `{"status":"ok","db":"up","storage":"up"}`; `docker compose -f docker-compose.test.yml config --services` (en el host; nunca `config` sin `--services`, que imprime el `.env`) lista solo `web`, `mailpit` y `tests`; ningún script del spike imprime URLs ni claves; con las credenciales de pruebas (del `.env`), la conexión a la BD de producción falla con permiso denegado y el bucket de producción devuelve acceso denegado (rol de BD y claves S3 de pruebas distintos de los de producción) |
| SP-05 | Consumo en reposo | `VmRSS` de `/proc/1/status` en el servicio `web` tras 60 s del arranque; `docker stats --no-stream shared-postgres` solo informativo | app ≤ 150 MB RSS. El consumo de PostgreSQL se anota y no se evalúa ni se cambia su configuración (instancia compartida) |
| SP-06 | Sharp, tipo real, S3 y correo | Subir un PNG con EXIF y un fichero DICOM falso (`DICM` en offset 128); guardar y leer un objeto en el bucket `aeris-test` de Garage vía `FileStorage`; enviar un correo a Mailpit | EXIF eliminado; DICOM rechazado; objeto recuperado idéntico; correo en `mailpit:8025` |

Los scripts del spike viven en `scripts/spike/sp-0N.sh` (ver [`design.md`](design.md) §Esqueleto del monorepo). Al terminar, el desarrollador sustituye cada «SP-01» por la versión exacta y «se anota en SP-04» por la versión real de PostgreSQL y de Garage; si el spike obliga a cambiar una librería, se documenta aquí con alternativa y motivo.

## Historial de cambios

- 2026-12-28 — Revisión del arquitecto: SP-04 con `config --services`; SP-05 solo sobre la app (#4)
- 2026-12-28 — SP-04 usa el `.env` y se comprueba dentro de `tests` (#4)

- 2026-12-26 — `tsx`, `@tailwindcss/vite` y tipos añadidos para el esqueleto 0a-1; scripts del spike (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Garage y cliente S3; PostgreSQL y Garage fuera del compose en `gvinfra`; SP-04 y SP-06 ampliados (#2)

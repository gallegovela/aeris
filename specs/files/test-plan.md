# Plan de pruebas · Ficheros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).

En los casos con `-t`, el resultado solo es válido si Vitest informa de al menos un test superado (no solo omitidos).

## Comprobaciones generales

### PP-FIL-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`, `npm run test:stack:run -- npm run lint`, `npm run test:stack:run -- npm test`
- **Resultado esperado**: las tres con salida 0.

### PP-FIL-G2 — Specs, versiones y migraciones
- **Pasos**: `npm run test:stack:run -- npm run check:specs`, `npm run test:stack:run -- npm run check:versions`, `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0; `db:check` imprime `Sin cambios`.

### PP-FIL-G3 — Rutas y barrera de privacidad (CA-REG-05, 06, 11)
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/privacy.int.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts packages/shared/src/permissions.test.ts`
- **Resultado esperado**: salida 0.

### PP-FIL-G4 — Avisos de seguridad de las librerías de imagen
- **Pasos**: `npm run test:stack:run -- npm audit --omit=dev`
- **Resultado esperado**: ni `sharp` ni `file-type` figuran en el informe (puede salir ≠ 0 por avisos de otras librerías, que se anotan). Sin acceso al registro: no ejecutado.

### PP-FIL-G5 — Integración completa
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0.

## Casos

### PP-FIL-01 — Límites de tamaño
- **Cubre**: CA-FIL-01, CA-FIL-05 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.int.test.ts`
- **Resultado esperado**: salida 0; imagen PNG de 14 MB → 413 `TooLarge`; justificante PDF de 9 MB → 413 (test con «justificante» en el nombre); ninguna fila en `file` ni objeto guardado.

### PP-FIL-02 — Procesado de imagen
- **Cubre**: CA-FIL-02 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/files/image.test.ts`
- **Resultado esperado**: salida 0; sin EXIF, ≤ 2.560 px, ≤ 8 MB.

### PP-FIL-03 — Rechazo de DICOM y tipo real
- **Cubre**: CA-FIL-03 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/files/sniff.test.ts apps/server/test/files.int.test.ts`
- **Resultado esperado**: salida 0; DICOM, un no-PNG llamado `.png` y un ejecutable subido como justificante (test con «justificante» en el nombre) → 415 sin guardar nada.

### PP-FIL-04 — Acceso a justificantes
- **Cubre**: CA-FIL-04 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "justificante"`
- **Resultado esperado**: salida 0; titular, administrador, tutor de su curso y consulta de plataforma → 200; otro residente y tutor de otro curso → 404; `assertUsableFile` con el justificante de otro residente → `NotFound`.

### PP-FIL-05 — Objeto cifrado y prefijo en Garage
- **Cubre**: CA-FIL-06 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.storage.int.test.ts -t "cifrado"`
- **Resultado esperado**: salida 0; el objeto crudo del bucket configurado (`S3_BUCKET`) no contiene el texto del PDF y su clave empieza por el `hospital_id`; el test borra los objetos que crea.

### PP-FIL-06 — Aislamiento entre hospitales
- **Cubre**: CA-FIL-07 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "otro hospital"`
- **Resultado esperado**: salida 0; 404.

### PP-FIL-07 — Almacén real y salud
- **Cubre**: CA-FIL-08 · **Tipo**: automático + curl
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.storage.int.test.ts -t "roundtrip"` y `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: salida 0; el JSON contiene `"storage":"up"`.

### PP-FIL-08 — Residente sin autorización no lee imágenes
- **Cubre**: CA-FIL-09 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "cerrada por defecto"`
- **Resultado esperado**: salida 0; residente → 404 en `question_image` y `case_image`; administrador y tutor → 200.

### PP-FIL-09 — La consulta de plataforma no sube
- **Cubre**: CA-FIL-10 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "plataforma"`
- **Resultado esperado**: salida 0; subida de imagen y de justificante → 403, sin filas ni objetos; lectura → 200.

### PP-FIL-10 — Arranque sin clave de cifrado
- **Cubre**: CA-FIL-11 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.startup.int.test.ts apps/server/src/config.test.ts`
- **Resultado esperado**: salida 0; sin `FILE_ENC_KEY` y con una no válida, `GET /api/health` → 200; subida de justificante → 503 sin filas ni objetos; subida de imagen → 201; el valor de la clave no aparece en el registro. El test borra de Garage el objeto de la imagen que sube, también si falla (RF-FIL-08).

### PP-FIL-11 — Punto de extensión de lectura
- **Cubre**: CA-FIL-12 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "política"`
- **Resultado esperado**: salida 0; la imagen autorizada → 200; otra del mismo propósito, otro propósito y otro hospital → 404; la política no se consulta para justificantes.

### PP-FIL-12 — Componentes de subida y visor
- **Cubre**: CA-FIL-13 · **Tipo**: automático
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/web/src/components/files/files-ui.test.ts apps/web/src/lib/files.test.ts`
- **Resultado esperado**: salida 0; el marcado de `ImageUpload` y `ProofUpload` contiene el aviso; `ImageViewer` incluye «Ampliar imagen», un `dialog` y «Cerrar»; con un doble del `dialog`, «Ampliar imagen» llama a `showModal` y «Cerrar» a `close`; `uploadImage` y `uploadProof` envían `FormData` sin `content-type: application/json`.

## Comprobaciones manuales

- **Antes de fusionar** (responsable): el nginx del host tiene `client_max_body_size 13m;` en el `location` de AERIS.
- **Antes de usar justificantes** (responsable): `FILE_ENC_KEY` en el `.env` de producción es base64 de 32 bytes y hay copia fuera del servidor (el registro no muestra `files.key_missing` ni `files.key_invalid`).
- Ampliación de imágenes y aviso de anonimización en móvil: con la primera pantalla que use los componentes (banco de preguntas).

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-FIL-05..07 (Garage, aislamiento) (#2)
- 2026-12-28 — PP-FIL-05 usa el bucket del `.env` del entorno (#4)
- 2026-12-29 — `db:seed:test` y URL `aeris-web` (#6)
- 2026-12-30 — PP-FIL-G2..G5 y 08..12; PP-FIL-04 con el alcance por curso; sin seed (las pruebas crean su esquema) (#30)
- 2026-12-31 — PP-FIL-01, 03, 04, 10 y 12 ampliados tras la revisión del arquitecto (#30)

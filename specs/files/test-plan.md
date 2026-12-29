# Plan de pruebas · Ficheros

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

## Comprobaciones generales

### PP-FIL-G1 — Calidad
- **Pasos**: `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0.

## Casos

### PP-FIL-01 — Límites de tamaño
- **Cubre**: CA-FIL-01, CA-FIL-05 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.int.test.ts`
- **Resultado esperado**: salida 0; imagen 14 MB → 413; PDF 9 MB → 413.

### PP-FIL-02 — Procesado de imagen
- **Cubre**: CA-FIL-02 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/files/image.test.ts`
- **Resultado esperado**: salida 0; sin EXIF, ≤ 2.560 px, ≤ 8 MB.

### PP-FIL-03 — Rechazo de DICOM
- **Cubre**: CA-FIL-03 · **Tipo**: Vitest
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/src/files/sniff.test.ts`
- **Resultado esperado**: salida 0; DICOM y falso PNG → `unsupported`.

### PP-FIL-04 — Acceso a justificantes
- **Cubre**: CA-FIL-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts`
- **Resultado esperado**: salida 0; otro residente 404, titular y tutor 200; usuario de otro hospital 404.

### PP-FIL-05 — Objeto cifrado y prefijo en Garage
- **Cubre**: CA-FIL-06 · **Tipo**: Vitest + S3
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.storage.int.test.ts -t "cifrado"`
- **Resultado esperado**: salida 0; el objeto crudo del bucket configurado (`S3_BUCKET`) no contiene el texto del PDF y su clave empieza por el `hospital_id`; el test borra los objetos que crea.

### PP-FIL-06 — Aislamiento entre hospitales
- **Cubre**: CA-FIL-07 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.access.int.test.ts -t "otro hospital"`
- **Resultado esperado**: salida 0; 404.

### PP-FIL-07 — Almacén real y salud
- **Cubre**: CA-FIL-08 · **Tipo**: Vitest + curl
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/files.storage.int.test.ts -t "roundtrip"` y `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: salida 0; el JSON contiene `"storage":"up"`.

## Comprobaciones manuales

Zoom de imágenes y aviso de anonimización en móvil.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-29 — `db:seed:test` y URL `aeris-web` (#6)

- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-FIL-05..07 (Garage, aislamiento) (#2)
- 2026-12-28 — PP-FIL-05 usa el bucket del `.env` del entorno (#4)

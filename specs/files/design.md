# Diseño técnico · Ficheros

Requisitos: [README](README.md) · Tabla `file` en [data-model](../plataforma/data-model.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/files.schema.ts` | `FilePurpose = "question_image"\|"case_image"\|"achievement_proof"`, `FileRef = { id:string; mime:string; bytes:number }`, límites como constantes |
| `apps/server/src/files/image.ts` | `processImage(input: Buffer): Promise<{ data: Buffer; mime: "image/jpeg"\|"image/png"\|"image/webp"; width:number; height:number }>` con `sharp` (`rotate()`, `resize({width:2560,height:2560,fit:"inside",withoutEnlargement:true})`, sin `withMetadata`); reduce calidad hasta ≤ 8 MB |
| `apps/server/src/files/sniff.ts` | `detectType(buf): Promise<"jpeg"\|"png"\|"webp"\|"pdf"\|"dicom"\|"unknown">` con `file-type` + comprobación `DICM` en offset 128 |
| `apps/server/src/files/crypto.ts` | `encrypt(buf): Buffer`, `decrypt(buf): Buffer` AES-256-GCM (iv 12 B + tag 16 B prefijados) |
| `apps/server/src/files/storage.ts` | `interface FileStorage { put(key:string, data:Buffer, mime:string): Promise<void>; get(key:string): Promise<Buffer>; remove(key:string): Promise<void>; removePrefix(prefix:string): Promise<void>; ping(): Promise<boolean> }`; `createS3Storage(cfg): FileStorage` (`@aws-sdk/client-s3`, `forcePathStyle: true`, config de `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`); `createMemoryStorage(): FileStorage` (doble para tests unitarios). Claves `<hospitalId>/<fileId>`; `removePrefix("<hospitalId>/")` permite borrar los datos de un hospital |
| `apps/server/src/files/files.service.ts` | `uploadImage(scope, purpose, buf): Promise<FileRef>`, `uploadProof(scope, buf): Promise<FileRef>`, `readFile(scope, id): Promise<{data:Buffer; mime:string}>`, `deleteFile(scope, id)` |
| `packages/db/src/files.ts` | `insertFile`, `findFile(hospitalId, id)` |
| `apps/server/src/files/files.routes.ts` | rutas |

## Endpoints

| Método y ruta | Rol | Notas | Respuestas |
| --- | --- | --- | --- |
| `POST /api/files/images` (multipart `file`, `purpose`) | tutor, admin | límite de cuerpo 12 MB | 201 `FileRef`; 413; 415 |
| `POST /api/files/proofs` | residente activo | ≤ 8 MB, PDF/JPG/PNG/WebP | 201; 413; 415 |
| `GET /api/files/:id` | según propósito | cabeceras `Cache-Control: private, no-store`, `Content-Disposition: inline`, `X-Content-Type-Options: nosniff` | 200; 404 |

Permisos de lectura: imágenes → cualquier perfil activo con acceso al módulo/caso (mismo hospital); justificantes → titular y tutor/admin del hospital (el logro lo comprueba `achievements`).

## Errores

| Error | HTTP | Mensaje |
| --- | --- | --- |
| `TooLarge` | 413 | El fichero supera el tamaño máximo. |
| `UnsupportedType` | 415 | Formato no admitido. No se aceptan imágenes DICOM. |

## Seguridad

- El tipo se decide por la firma; el `Content-Type` del cliente se ignora.
- Justificante PDF: se guarda tal cual cifrado (sin procesar); no se renderiza en servidor.
- Los logs no incluyen nombres de fichero originales (pueden contener datos personales); no se guarda el nombre original.
- Avisos en UI: componente `PrivacyNotice` («Sin datos de pacientes ni identificadores innecesarios»).

## Fuera del piloto

Ficheros de la Biblioteca.

## Almacén (Garage)

El almacén es el Garage del servidor, en la red `gvinfra`, fuera del compose del repo (producción y pruebas). Acceso solo por el proxy autenticado de la API; no se generan URLs firmadas ni se expone Garage al exterior. El cifrado de justificantes es de aplicación (`crypto.ts`): Garage no cifra en servidor. Copias: `rclone sync` diario del bucket (ver plataforma §Despliegue).

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-FIL-01/05 | `files.int.test.ts` (límites) | Vitest |
| CA-FIL-02 | `image.test.ts` con fixture generado con `sharp` | Vitest |
| CA-FIL-03 | `sniff.test.ts` con buffer sintético DICOM y PNG renombrado | Vitest |
| CA-FIL-04 | `files.access.int.test.ts` | Vitest + BD |
| CA-FIL-06 | `files.storage.int.test.ts` (Garage de pruebas: lee el objeto crudo con el cliente S3) | Vitest + BD + S3 |
| CA-FIL-07 | `files.access.int.test.ts` (hospital ajeno) | Vitest + BD |
| CA-FIL-08 | `files.storage.int.test.ts` y `GET /api/health` | Vitest + S3 |

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — `FileStorage` con Garage (S3), prefijo por hospital (#2)

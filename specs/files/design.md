# Diseño técnico · Ficheros

Requisitos: [README](README.md) · Tabla `file` en [data-model](../plataforma/data-model.md) · Permisos en [rules-engine](../rules-engine/design.md)

Sin migración: la tabla `file` ya existe en `main`. Sin dependencias npm nuevas.

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `packages/shared/src/files.schema.ts` (nuevo; exportar en `index.ts`) | límites, tipos, esquemas y texto del aviso |
| `packages/shared/src/errors.ts` | 3 códigos nuevos |
| `packages/shared/src/permissions.ts` | acción nueva `image.upload` |
| `packages/db/src/files.ts` (nuevo; exportar en `index.ts`) | repositorio |
| `apps/server/src/files/sniff.ts` | tipo real |
| `apps/server/src/files/image.ts` | reprocesado |
| `apps/server/src/files/crypto.ts` | cifrado |
| `apps/server/src/files/storage.ts` | `FileStorage` |
| `apps/server/src/files/read-policies.ts` | punto de extensión de lectura de imágenes |
| `apps/server/src/files/files.service.ts` | reglas |
| `apps/server/src/files/files.routes.ts` | rutas |
| `apps/server/src/{app,index,routes,config}.ts` | cableado |
| `apps/web/src/lib/api.ts`, `apps/web/src/lib/files.ts` | subida `multipart` |
| `apps/web/src/components/files/{PrivacyNotice,ImageUpload,ProofUpload,FileUploadField,ImageViewer}.tsx` | componentes |
| `docker-compose.test.yml`, `.env.template`, `.env.example` | clave de cifrado |

## Contratos compartidos (`files.schema.ts`)

```ts
export const MB = 1024 * 1024;
export const IMAGE_INPUT_MAX_BYTES = 12 * MB;
export const IMAGE_OUTPUT_MAX_BYTES = 8 * MB;
export const IMAGE_MAX_SIDE = 2560;
export const IMAGE_MAX_PIXELS = 100_000_000;
export const PROOF_MAX_BYTES = 8 * MB;
export const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PROOF_MIMES = [...IMAGE_MIMES, "application/pdf"] as const;
export const imagePurposeSchema = z.enum(["question_image", "case_image"]);
export type ImagePurpose = z.infer<typeof imagePurposeSchema>;
export type FilePurpose = ImagePurpose | "achievement_proof";
export const fileRefSchema = z.object({
  id: z.uuid(), mime: z.enum(PROOF_MIMES), bytes: z.number().int().nonnegative(),
});
export type FileRef = z.infer<typeof fileRefSchema>;
export const PRIVACY_NOTICE = "Sin datos de pacientes ni identificadores innecesarios.";
export const IMAGE_PRIVACY_NOTICE =
  "Revisa los textos visibles: eliminar metadatos no borra nombres impresos en la imagen.";
```

`bytes` es el tamaño del contenido guardado sin cifrar.

## Endpoints

Se registran en `routes.ts` con `app.route("/api", fileRoutes(deps))` y se declaran con `defineRoute`.

| Método y ruta | `auth` | Audiencia | Cuerpo | Respuestas |
| --- | --- | --- | --- | --- |
| `POST /api/files/images` | `{ action: "image.upload" }` | `staff` | `multipart/form-data`: `file`, `purpose` | 201 `FileRef`; 401; 403; 409; 413; 415; 422 |
| `POST /api/files/proofs` | `{ action: "achievement.create" }` | `self` | `multipart/form-data`: `file` | 201 `FileRef`; 401; 403; 409; 413; 415; 422; 503 |
| `GET /api/files/{id}` | `{ action: "file.read" }` | `staff` | — (`id` uuid) | 200 binario; 401; 403; 404; 409; 422; 503 |

- **Acción nueva** `image.upload: hospital(staff)`, sin `within`: una imagen no pertenece a un itinerario hasta que un contenido la usa. No entra en `PLATFORM_READS`. `file.read` no cambia.
- `POST /api/files/proofs` reutiliza `achievement.create` (residente activo). Un tutor o un administrador sin inscripción de residente recibe 403.
- **Cuerpo**: cada `POST` lleva en `middleware` `bodyLimit` de `hono/body-limit` con `maxSize` = límite del fichero + 64 KB y `onError` → `errorResponse(c, "TooLarge")`. Va detrás de `authorize`, así que 401/403 salen antes que 413. El servicio vuelve a comprobar `file.size` contra el límite exacto.
- **Esquema del formulario**: `z.object({ file: z.custom<File>((v) => v instanceof File).openapi({ type: "string", format: "binary" }), purpose: imagePurposeSchema })` (sin `purpose` en `proofs`). Falta `file` o `purpose` no válido → 422.
- **Respuesta de lectura**: `c.body(new Uint8Array(data), 200, headers)` con `Content-Type` = `mime` guardado, `Content-Length`, `Content-Disposition: inline`, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
- No hay ruta de borrado ni de listado.
- El control de origen (`originGuard`) ya protege los `POST`.

## Permisos de lectura (`readFile`)

1. Hospital = `readScope(actor).hospitalId`; `null` → `NotFound`. `findFile(hospitalId, id)`; `null` → `NotFound`.
2. **Imagen** (`question_image`, `case_image`):
   - `scope.asAdmin` (administrador o consulta de plataforma) → permitir;
   - `actor.membership` con `rolesOf(membership).includes("tutor")` → permitir;
   - si no, `IMAGE_READ_POLICIES[purpose]`: sin política o `false` → `NotFound`.
3. **Justificante**:
   - `file.ownerMembershipId === scope.membershipId` → permitir;
   - si no, `courseIds` = cursos **actuales** del titular como residente (`findEnrollments` + `findCourses` + `resolveEnrollments(…, madridToday(now))`, filtrando `role === "resident"`), y `can(actor, "achievement.read", { hospitalId, ownerMembershipId, courseIds })`; si no → `NotFound`.
4. Las políticas de imagen **nunca** se consultan para justificantes.
5. Solo después de autorizar: si está cifrado y falta la clave → `FileEncryptionUnavailable`. Así quien no tiene permiso recibe 404 y no 503.

Un actor suspendido recibe 403 en `authorize`, también para sus propios ficheros.

### Punto de extensión (`read-policies.ts`)

```ts
export type ImageReadPolicy = (input: {
  db: AppDeps["db"]; actor: Actor; hospitalId: string; fileId: string; now: Date;
}) => Promise<boolean>;
export type ImageReadPolicies = Partial<Record<ImagePurpose, ImageReadPolicy>>;
/** Vacío en `files`: cada pieza de contenido añade la suya. */
export const IMAGE_READ_POLICIES: ImageReadPolicies = {};
```

Contrato para la pieza que añade una política (`question_image`: banco de preguntas; `case_image`: casos):

- se llama solo para una membresía activa que no es administrador ni tutor, con un fichero de ese propósito y de su hospital;
- devuelve `true` **solo** si un contenido que el actor puede ver ahora (publicado, asignado, vigente) usa ese `fileId`;
- filtra siempre por `hospitalId`; un error se propaga (500), nunca permite.

`AppDeps.files.imageReadPolicies` permite a las pruebas sustituirlas; por defecto `IMAGE_READ_POLICIES`.

## Servicio (`files.service.ts`)

```ts
export interface FilesDeps {
  db: AppDeps["db"]; storage: FileStorage; encryptionKey: Buffer | null;
  imageReadPolicies: ImageReadPolicies; now: () => Date;
}
export function uploadImage(deps: FilesDeps, actor: Actor, purpose: ImagePurpose, input: Buffer): Promise<FileRef>;
export function uploadProof(deps: FilesDeps, actor: Actor, input: Buffer): Promise<FileRef>;
export function readFile(deps: FilesDeps, actor: Actor, id: string): Promise<{ data: Buffer; mime: string }>;
/** Para otras piezas; no tiene ruta. */
export function deleteFile(deps: FilesDeps, hospitalId: string, id: string): Promise<"deleted" | "missing" | "in_use">;
/** Antes de enlazar un fichero a un contenido; si no cumple, `NotFound`. */
export type UsableFileInput = { hospitalId: string; fileId: string } & (
  | { purpose: ImagePurpose; ownerMembershipId?: never }
  | { purpose: "achievement_proof"; ownerMembershipId: string } // obligatorio: nadie enlaza el justificante de otro
);
export function assertUsableFile(db: AppDeps["db"], input: UsableFileInput): Promise<void>;
```

`assertUsableFile` lanza `NotFound` si no hay fichero con ese `hospitalId` y `fileId`, si su propósito no coincide o, en justificantes, si `file.ownerMembershipId !== input.ownerMembershipId` (también si llega sin definir).

- **Subida**: sin `actor.membership` → `Forbidden`. `uploadProof` comprueba la clave **antes** de todo (`FileEncryptionUnavailable`). Después: tamaño → `detectType` → `processImage` (imágenes) → cifrado (justificante) → `storage.put` → `insertFile`. Si `insertFile` falla, `storage.remove` (mejor esfuerzo) y se propaga el error. Si `put` falla, no se inserta nada (500).
- `id` = `uuidv7()`; `storageKey` = `<hospitalId>/<id>`; `ownerMembershipId` = membresía del actor; `encrypted` = `true` solo en justificantes. No se guarda ni se registra el nombre original.
- El objeto de un justificante se sube con `Content-Type: application/octet-stream`.
- **Borrado**: primero la fila (una FK la protege si está en uso → `in_use`, sin tocar el almacén) y después el objeto.
- Lectura con fila pero sin objeto, o descifrado fallido: se registra `{ event: "files.read_failed", fileId }` sin datos personales. Sin objeto → 500; fallo de descifrado → 503 `FileEncryptionUnavailable`.
- Un fichero subido y nunca enlazado queda huérfano; esta pieza no lo limpia.

Las piezas consumidoras llaman a `assertUsableFile` antes de guardar `imageFileId` (con el propósito correcto) o `proofFileId` (con `ownerMembershipId` del residente).

## Repositorio (`packages/db/src/files.ts`)

```ts
export type FileRecord = { id: string; hospitalId: string; ownerMembershipId: string; purpose: FilePurpose;
  mime: string; bytes: number; storageKey: string; encrypted: boolean };
export function insertFile(db, record: FileRecord): Promise<void>;
export function findFile(db, hospitalId: string, id: string): Promise<FileRecord | null>;
export function deleteFileRow(db, hospitalId: string, id: string):
  Promise<{ result: "deleted"; storageKey: string } | { result: "missing" | "in_use" }>; // 23503 → in_use
```

Todas filtran por `hospital_id`.

## Tipo e imagen

`sniff.ts`: `detectType(buf: Buffer): Promise<"jpeg"|"png"|"webp"|"pdf"|"dicom"|"unknown">`. Primero `DICM` en los bytes 128–131 (→ `dicom`, aunque la cabecera sea otra); después `fileTypeFromBuffer`. Imágenes admiten `jpeg|png|webp`; justificantes, además `pdf`. El resto → `UnsupportedType`.

`image.ts`: `processImage(input: Buffer): Promise<{ data: Buffer; mime: "image/jpeg"|"image/png"|"image/webp"; width: number; height: number }>`.

1. `sharp(input).metadata()`: si no se puede leer → `UnsupportedType`; si `width * height > IMAGE_MAX_PIXELS` → `TooLarge`.
2. `rotate()`, `resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })`, sin `withMetadata`/`keepExif`/`keepMetadata`. Animaciones: solo el primer fotograma.
3. Mismo formato de entrada (JPEG y WebP con calidad 85). Si supera 8 MB: WebP (JPEG sigue en JPEG) con calidad 75, 65, 55 y 45, hasta caber; si no cabe → `TooLarge`.
4. Un error de decodificación (fichero truncado) → `UnsupportedType`.

## Cifrado (`crypto.ts`)

```ts
export function encrypt(plain: Buffer, key: Buffer, aad: string): Buffer; // iv(12) | tag(16) | cifrado
export function decrypt(data: Buffer, key: Buffer, aad: string): Buffer;  // lanza si no autentica
```

AES-256-GCM, IV aleatorio por fichero, `aad` = `storageKey` (un objeto copiado a otra clave no descifra).

## Almacén (`storage.ts`, Garage)

```ts
export interface FileStorage {
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  ping(): Promise<boolean>;
}
export function createS3Storage(cfg: { endpoint: string; region: string; bucket: string;
  accessKeyId: string; secretAccessKey: string }): FileStorage;
export function createMemoryStorage(): FileStorage & { keys(): string[] };
```

- `createS3Storage`: `S3Client` con `forcePathStyle: true`, `requestChecksumCalculation: "WHEN_REQUIRED"` y `responseChecksumValidation: "WHEN_REQUIRED"` (como en el spike SP-06 contra Garage). `ping` = `HeadBucketCommand`.
- Se retira `removePrefix`: nadie lo pide y permite borrar en bloque.
- Sin URLs firmadas ni Garage expuesto. Garage no cifra en servidor: el cifrado es de aplicación.

## Cableado y configuración

- `AppDeps.files?: { storage: FileStorage; encryptionKey: Buffer | null; imageReadPolicies?: ImageReadPolicies }`. Sin él, un almacén que lanza en toda operación (nunca uno en memoria por defecto).
- `index.ts`: crea el almacén con `createS3Storage`, lo usa en `checkStorage` (`storage.ping()`, sustituye al `S3Client` suelto) y lo pasa en `files`. Si `FILE_ENC_KEY` falta, `logger.warn({ event: "files.key_missing" })`; si no es válida, `{ event: "files.key_invalid" }`. Nunca se registra el valor.
- `config.ts`: `Config.fileEncKey: Buffer | null` y `fileEncKeyStatus: "ok" | "missing" | "invalid"`. Formato: base64 de 32 bytes (`^[A-Za-z0-9+/]{43}=$`, `openssl rand -base64 32`). **No** entra en `REQUIRED_ENV_KEYS` y nunca hace fallar `loadConfig`: el `.env` de producción puede tener hoy un valor con otro formato.
- `docker-compose.test.yml`: `web` y `tests` fijan `FILE_ENC_KEY: AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=` (clave ficticia de pruebas, prevalece sobre el `.env`).
- `.env.template` y `.env.example`: comentario con el formato y el comando para generarla.

## Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `TooLarge` | 413 | El fichero supera el tamaño máximo. |
| `UnsupportedType` | 415 | Formato no admitido. No se aceptan imágenes DICOM. |
| `FileEncryptionUnavailable` | 503 | Ahora mismo no se pueden guardar ni abrir justificantes. Avisa a la administración del campus. |

## Interfaz

- `lib/api.ts`: `apiFetch` no fija `content-type: application/json` cuando el cuerpo es `FormData`.
- `lib/files.ts`: `fileUrl(id: string): string`; `checkSelectedFile(file: { size: number; type: string }, kind: "image"|"proof"): string | null` (mensaje de `TooLarge` o `UnsupportedType`; `type` vacío se admite); `uploadImage(file: File, purpose: ImagePurpose): Promise<FileRef>`; `uploadProof(file: File): Promise<FileRef>`.
- `PrivacyNotice({ kind: "image"|"proof" })`: `PRIVACY_NOTICE` y, para imagen, `IMAGE_PRIVACY_NOTICE`.
- `FileUploadField`: base interna (aviso, `input file` con etiqueta y `accept`, estado «Subiendo…», error en `role="alert"`, «Quitar»). Un 413 sin JSON (proxy) muestra el mensaje de `TooLarge`. `onBusyChange?(busy)` avisa al empezar y al terminar cada subida, para que el formulario no se envíe mientras tanto (#46).
- `ImageUpload({ purpose, value, onChange, disabled? })` y `ProofUpload({ value, onChange, disabled?, onBusyChange? })`, con `value: string | null` (id del fichero) y `onChange(ref: FileRef | null)`. «Quitar» solo limpia el valor. `ImageUpload` previsualiza con `ImageViewer`; `ProofUpload` enlaza «Ver justificante» (pestaña nueva).
- `ImageViewer({ src, alt })`: miniatura en un botón «Ampliar imagen» que abre un `<dialog>` nativo a pantalla completa (`showModal`), con «Cerrar», Esc, pellizco (`touch-action: pinch-zoom`) y botón «Acercar»/«Ajustar» (tamaño real con desplazamiento). Recibe `src`, así sirve también para imágenes por enlace.
  - `ImageViewer` solo tiene el estado (`useRef`, `useState`) y devuelve `<ImageViewerView … />`.
  - `ImageViewerView({ src, alt, dialogRef, zoomed, onToggleZoom }: { src: string; alt: string; dialogRef: RefObject<HTMLDialogElement | null>; zoomed: boolean; onToggleZoom: () => void })`, en el mismo fichero y exportado, **sin hooks**: el botón de la miniatura lleva `aria-label="Ampliar imagen"` y su `onClick` llama a `dialogRef.current?.showModal()`; el botón de texto «Cerrar» llama a `dialogRef.current?.close()`. Así las pruebas invocan los `onClick` con un doble del `dialog`, sin DOM ni dependencias nuevas.
- Solo tokens de diseño, sin colores literales.

## Seguridad

- El tipo se decide por la firma; el `Content-Type` y el nombre del cliente se ignoran.
- El PDF se guarda tal cual, cifrado; no se renderiza ni se limpia en servidor.
- Los logs no incluyen nombres de fichero ni contenidos.

## Producción (antes de fusionar)

- **nginx del host**: `client_max_body_size 13m;` en el `location` de AERIS (por defecto 1 MB). Lo hace el responsable; la PR lo repite.
- **`FILE_ENC_KEY`**: base64 de 32 bytes, con copia fuera del servidor (sin ella los justificantes son irrecuperables). Puede esperar a la pieza de logros.

## Librerías

- `sharp`: [plataforma/stack](../plataforma/stack.md) anota un aviso de `npm audit` en 0.34.x. Se sube a la última `0.35.x` publicada sin avisos, con versión exacta; `file-type` se mantiene si `npm audit` no avisa (si avisa, se sube dentro de la línea 21.x). El desarrollador actualiza las filas y el [PENDIENTE] de `stack.md`. Si no hay versión sin avisos, lo pregunta en el issue.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-FIL-01, 05 (y CA-LOG-08) | `apps/server/test/files.int.test.ts`; los casos de justificante (9 MB → 413, ejecutable → 415) llevan «justificante» en el nombre | Vitest + BD |
| CA-FIL-02 | `apps/server/src/files/image.test.ts` (imágenes generadas con `sharp`; incluye salida > 8 MB) | Vitest |
| CA-FIL-03 | `apps/server/src/files/sniff.test.ts` y `files.int.test.ts` (415 sin guardar) | Vitest |
| CA-FIL-04, 07, 09, 12 | `apps/server/test/files.access.int.test.ts` | Vitest + BD |
| CA-FIL-06, 08 | `apps/server/test/files.storage.int.test.ts` (Garage; lee el objeto crudo con el cliente S3) | Vitest + BD + S3 |
| CA-FIL-10 | `files.access.int.test.ts`, `privacy.int.test.ts` | Vitest + BD |
| CA-FIL-11 | `apps/server/test/files.startup.int.test.ts` (imagen `runtime`), `config.test.ts` | Vitest + BD |
| CA-FIL-13 | `apps/web/src/components/files/files-ui.test.ts` (`renderToStaticMarkup`; abrir y cerrar con `ImageViewerView` y un doble de `showModal`/`close`), `apps/web/src/lib/files.test.ts` (con `fetch` sustituido: `uploadImage` y `uploadProof` envían `FormData` sin `content-type`) | Vitest |
| RF-FIL-07 | `apps/server/src/files/crypto.test.ts` | Vitest |
| RF-FIL-08 | `files.startup.int.test.ts` borra de Garage el objeto de la imagen que sube (`finally`), como `files.storage.int.test.ts` | Vitest + BD + S3 |
| Contrato `assertUsableFile` | `files.access.int.test.ts`, con «justificante» en el nombre: ajeno → `NotFound`, propio → correcto; `// @ts-expect-error` al omitir `ownerMembershipId` (lo comprueba `typecheck`) | Vitest + BD |

Cambios en el soporte de pruebas (definición de hecho de [lines](../plataforma/lines.md)):

- `support/privacy.ts`: `Probe` admite `form?: () => FormData` (sin `content-type` manual); sondas de las tres rutas; `"GET /api/files/{id}"` en `PLATFORM_READ_OPERATIONS`.
- `support/fixtures.ts`: `Fixture.storage` (memoria) y `Fixture.imageFileId` (imagen ficticia del tutor, con fila y objeto); `privacy.int.test.ts` pasa `files` a `createApp`.
- `packages/shared/src/permissions.test.ts`: fila `image.upload`.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — `FileStorage` con Garage (S3), prefijo por hospital (#2)
- 2026-12-30 — Diseño detallado: acción `image.upload`, lectura cerrada con punto de extensión, justificantes por curso del titular, clave opcional, contratos para consumidores, componentes y límite de nginx; se retira `removePrefix` (#30)
- 2026-12-31 — Revisión del arquitecto: `assertUsableFile` exige el titular en justificantes; `ImageViewerView` y pruebas de subida, visor y limpieza (#30)
- 2027-01-01 — `onBusyChange` en `FileUploadField` y `ProofUpload` (#46)

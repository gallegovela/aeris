# Ficheros e imágenes (`FIL`) · M21

Estado: borrador
Origen: `requisites.md` M21, NF-06, NF-07, P5; issue #2.
Depende de: [plataforma](../plataforma/README.md)

## Requisitos funcionales

- RF-FIL-01 — Subir imagen de pregunta o caso: JPG/PNG/WebP, entrada ≤ 12 MB; salida ≤ 8 MB y ≤ 2.560 px por lado; sin metadatos.
- RF-FIL-02 — Subir justificante de logro: PDF o imagen ≤ 8 MB, cifrado en reposo.
- RF-FIL-03 — Rechazar DICOM y cualquier tipo no admitido, según el tipo **real** (firma), no la extensión.
- RF-FIL-04 — Servir ficheros solo mediante proxy autenticado con comprobación de hospital, rol y propiedad.
- RF-FIL-05 — Aviso de anonimización visible en cada subida.
- RF-FIL-06 — Almacenamiento en **Garage (S3)**, servicio del servidor fuera del compose del repo (red `gvinfra`). Un bucket por entorno; claves con prefijo `<hospital_id>/`. Sin URLs firmadas: acceso solo por el proxy autenticado.
- RF-FIL-07 — El justificante se cifra en la aplicación (AES-256-GCM) antes de subirse; la copia del bucket ya está cifrada.
- RF-FIL-08 — El almacén se oculta tras la interfaz `FileStorage`; los tests unitarios usan un doble en memoria y los de integración, Garage con el bucket configurado en `.env` (`S3_BUCKET`), borrando solo los objetos que crean (#4).

## Criterios de aceptación

- CA-FIL-01 — Dada una imagen PNG de 14 MB, entonces 413.
- CA-FIL-02 — Dada una imagen JPEG con EXIF y 4000 px, entonces la salida no tiene EXIF y ≤ 2.560 px y ≤ 8 MB.
- CA-FIL-03 — Dado un fichero con firma DICOM (`DICM` en el byte 128) o renombrado `.png`, entonces 415.
- CA-FIL-04 — Dado un justificante, cuando lo pide un residente que no es el titular, entonces 404; el titular y el equipo docente del mismo hospital, 200.
- CA-FIL-05 — Dado un justificante PDF de 9 MB, entonces 413.
- CA-FIL-06 — Dado un justificante subido, cuando se lee el objeto directamente del bucket, entonces su contenido no contiene el texto en claro del PDF, y la clave empieza por `<hospital_id>/`.
- CA-FIL-07 — Dado un fichero del hospital A, cuando lo pide un usuario del hospital B, entonces 404 (aunque conozca el id).
- CA-FIL-08 — Dado un fichero subido, cuando se guarda y se lee con el almacén real, entonces el contenido es idéntico y `GET /api/health` informa `storage: "up"`.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Garage (S3) sustituye al disco local; interfaz `FileStorage`; CA-FIL-06..08 (#2)
- 2026-12-28 — RF-FIL-08: las pruebas usan el bucket del `.env` del entorno (#4)

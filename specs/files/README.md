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

## Criterios de aceptación

- CA-FIL-01 — Dada una imagen PNG de 14 MB, entonces 413.
- CA-FIL-02 — Dada una imagen JPEG con EXIF y 4000 px, entonces la salida no tiene EXIF y ≤ 2.560 px y ≤ 8 MB.
- CA-FIL-03 — Dado un fichero con firma DICOM (`DICM` en el byte 128) o renombrado `.png`, entonces 415.
- CA-FIL-04 — Dado un justificante, cuando lo pide un residente que no es el titular, entonces 404; el titular y el equipo docente del mismo hospital, 200.
- CA-FIL-05 — Dado un justificante PDF de 9 MB, entonces 413.

## Historial de cambios

- 2026-12-25 — Creado (#2)

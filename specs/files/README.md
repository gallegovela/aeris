# Ficheros e imágenes (`FIL`) · M21

Estado: en desarrollo
Origen: `requisites.md` M21, NF-06, NF-07, P5; issues #2 y #30.
Depende de: [plataforma](../plataforma/README.md), [rules-engine](../rules-engine/README.md) (permisos), [auth](../auth/README.md) (sesión), [courses](../courses/README.md) (cursos del titular)

## Requisitos funcionales

- RF-FIL-01 — Subir imagen de pregunta o caso (tutor o administrador del hospital activo): JPG/PNG/WebP, entrada ≤ 12 MB; salida ≤ 8 MB y ≤ 2.560 px por lado; sin metadatos.
- RF-FIL-02 — Subir justificante de logro (residente activo): PDF o imagen (JPG/PNG/WebP) ≤ 8 MB, cifrado en reposo. Las imágenes se reprocesan como en RF-FIL-01; el PDF se guarda sin modificar.
- RF-FIL-03 — Rechazar DICOM y cualquier tipo no admitido, según el tipo **real** (firma), no la extensión ni el `Content-Type`.
- RF-FIL-04 — Servir ficheros solo mediante proxy autenticado con comprobación de hospital, rol y propiedad. Sin URLs firmadas ni exposición del almacén.
- RF-FIL-05 — Aviso de anonimización visible en cada subida.
- RF-FIL-06 — Almacenamiento en **Garage (S3)**, servicio del servidor fuera del compose del repo (red `gvinfra`). Un bucket por entorno; claves con prefijo `<hospital_id>/`. Sin URLs firmadas: acceso solo por el proxy autenticado.
- RF-FIL-07 — El justificante se cifra en la aplicación (AES-256-GCM) antes de subirse; la copia del bucket ya está cifrada.
- RF-FIL-08 — El almacén se oculta tras la interfaz `FileStorage`; los tests unitarios usan un doble en memoria y los de integración, Garage con el bucket configurado en `.env` (`S3_BUCKET`), borrando solo los objetos que crean (#4).
- RF-FIL-09 — La lectura de imágenes está **cerrada por defecto** para quien no es administrador ni tutor del hospital: un residente solo lee una imagen si la pieza de contenido que la usa (banco de preguntas, casos) lo autoriza de forma expresa. Conocer el identificador no basta (#30).
- RF-FIL-10 — Un justificante lo leen su titular, los administradores del hospital y los tutores de los cursos actuales del titular (Q31) (#30).
- RF-FIL-11 — La aplicación arranca sin `FILE_ENC_KEY` o con una clave no válida. En ese caso solo falla, de forma cerrada, la subida y la lectura de justificantes (#30).
- RF-FIL-12 — La consulta de plataforma lee los ficheros como el administrador y no sube ni borra ninguno (#30).
- RF-FIL-13 — Componentes reutilizables: subida de imagen, subida de justificante (ambos con el aviso de RF-FIL-05) y visor de imagen con ampliación. Sin pantallas propias (#30).

## Criterios de aceptación

- CA-FIL-01 — Dada una imagen PNG de 14 MB, entonces 413.
- CA-FIL-02 — Dada una imagen JPEG con EXIF y 4000 px, entonces la salida no tiene EXIF y ≤ 2.560 px y ≤ 8 MB.
- CA-FIL-03 — Dado un fichero con firma DICOM (`DICM` en el byte 128) o un fichero de otro tipo renombrado `.png`, entonces 415.
- CA-FIL-04 — Dado un justificante, cuando lo pide su titular, un administrador del hospital o un tutor de un curso del titular, entonces 200; cuando lo pide otro residente o un tutor de otro curso, entonces 404.
- CA-FIL-05 — Dado un justificante PDF de 9 MB, entonces 413.
- CA-FIL-06 — Dado un justificante subido, cuando se lee el objeto directamente del bucket, entonces su contenido no contiene el texto en claro del PDF, y la clave empieza por `<hospital_id>/`.
- CA-FIL-07 — Dado un fichero del hospital A, cuando lo pide un usuario del hospital B, entonces 404 (aunque conozca el id).
- CA-FIL-08 — Dado un fichero subido, cuando se guarda y se lee con el almacén real, entonces el contenido es idéntico y `GET /api/health` informa `storage: "up"`.
- CA-FIL-09 — Dado un residente, cuando pide por su identificador una imagen que ningún contenido le autoriza, entonces 404.
- CA-FIL-10 — Dado un administrador de plataforma en consulta de solo lectura, cuando intenta subir un fichero, entonces 403 y no se guarda nada.
- CA-FIL-11 — Dada la aplicación sin `FILE_ENC_KEY`, cuando arranca, entonces `GET /api/health` responde 200 y la subida de un justificante falla (503) sin guardar nada.
- CA-FIL-12 — Dada una pieza de contenido que autoriza a un residente una imagen concreta, cuando la pide, entonces 200; para cualquier otra imagen, 404.
- CA-FIL-13 — Dado un componente de subida, entonces muestra el aviso de anonimización; dado el visor, la imagen se puede abrir ampliada y cerrar.

## Fuera de alcance

Ficheros de la Biblioteca (Q42), pantallas de preguntas, casos y logros, imágenes por enlace externo (banco de preguntas) y copias de seguridad.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — Garage (S3) sustituye al disco local; interfaz `FileStorage`; CA-FIL-06..08 (#2)
- 2026-12-28 — RF-FIL-08: las pruebas usan el bucket del `.env` del entorno (#4)
- 2026-12-30 — Imágenes cerradas por defecto para residentes, justificantes por curso, arranque sin `FILE_ENC_KEY`, consulta de plataforma y componentes: RF-FIL-09..13, CA-FIL-09..13; CA-FIL-04 corregido (#30)

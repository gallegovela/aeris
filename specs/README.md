# Especificaciones de AERIS

Índice de módulos. Cada carpeta tiene `README.md` (requisitos), `design.md` (diseño técnico) y `test-plan.md` (plan de pruebas). Convenciones en `.claude/skills/spec-writing/SKILL.md`.

Estados: `borrador` → `requisitos listos` → `diseñado` → `en desarrollo` → `hecho`.

## Módulos

| Carpeta | Prefijo | Módulos de `requisites.md` | Capa | Estado |
| --- | --- | --- | --- | --- |
| [plataforma](plataforma/README.md) | PLAT | Transversal: stack, despliegue, modelo de datos, RGPD, líneas paralelas | 1 Base | borrador |
| [hospitals](hospitals/README.md) | HOS | Hospitales multi-hospital y rol de plataforma (nuevo, Q2) | 1 Base | diseñado |
| [rules-engine](rules-engine/README.md) | REG | M20 Permisos, fechas, avance, ritmo | 1 Base | diseñado |
| [files](files/README.md) | FIL | M21 Ficheros e imágenes | 1 Base | en desarrollo |
| [layout](layout/README.md) | NAV | M03 Navegación y layout (M19 «Vista de residente», retirada en #26) | 1 Base | diseñado |
| [auth](auth/README.md) | AUT | M02 Autenticación y solicitud de perfil | 2 Identidad | diseñado |
| [courses](courses/README.md) | CUR | Itinerarios, cursos e inscripciones (nuevo, #13) | 2 Identidad | diseñado |
| [profiles](profiles/README.md) | PER | M17 Administración de perfiles + M18 Mi perfil | 2 Identidad | borrador |
| [landing](landing/README.md) | POR | M01 Portada pública | 2 Identidad | diseñado |
| [modules](modules/README.md) | MOD | M04 Catálogo + M05 Configuración + M06 Ficha | 3 Contenido | en desarrollo |
| [question-bank](question-bank/README.md) | BNK | M10 Banco de preguntas (CSV, versiones) | 3 Contenido | diseñado |
| [library](library/README.md) | BIB | M11 Biblioteca (solo enlaces) | 3 Contenido | en desarrollo |
| [practice](practice/README.md) | PRA | M07 Estudio guiado + M08 Simulacros (motor común) | 4 Residente | diseñado (estudio) |
| [clinical-cases](clinical-cases/README.md) | CAS | M09 Casos clínicos | 4 Residente | diseñado |
| [tracking](tracking/README.md) | SEG | M12 Mi progreso + M13 Seguimiento docente | 5 Seguimiento | borrador |
| [achievements](achievements/README.md) | LOG | M14 Logros + M15 Validación | 5 Seguimiento | en desarrollo |
| [ranking](ranking/README.md) | RNK | M16 Ranking anual y baremo | 5 Seguimiento | borrador |
| [dashboard](dashboard/README.md) | DSH | Paneles de inicio por rol, último acceso y consulta de plataforma (nuevo, #25) | 5 Seguimiento | diseñado |

Agrupaciones justificadas (CA-PLAT-01): M05+M10 comparten edición de contenido pero se separan en dos carpetas por tamaño; M07+M08 comparten el motor de preguntas; M12+M13 comparten el cálculo de avance; M14+M15 comparten la entidad `achievement`.

La carpeta de un módulo se resuelve por la etiqueta del issue: `module:plataforma` → `specs/plataforma/` (no `platform`).

**Los `PP-*` de los módulos se ejecutan en la PR de su hijo, no en #2.** El analista del hijo comprueba de nuevo que cada caso tiene comando y resultado comprobable.

## Documentos transversales (en `plataforma/`)

- [`stack.md`](plataforma/stack.md): librerías, versiones y spike de compatibilidad.
- [`data-model.md`](plataforma/data-model.md): modelo de datos completo.
- [`lines.md`](plataforma/lines.md): líneas de implementación paralelas.
- [`design.md`](plataforma/design.md): arquitectura, despliegue, seguridad, RGPD, fechas, producción y texto de `CLAUDE.md`.

## Historial de cambios

- 2027-01-01 — `achievements` diseñado: registro, validación y recuento para el ranking; ajustes en `dashboard`, `plataforma` y `profiles` (#46)
- 2027-01-01 — `practice`: estudio guiado diseñado; ajustes en `question-bank` (imagen de la versión confirmada) y `modules` («Continuar con el estudio») (#42)
- 2027-01-01 — `clinical-cases` diseñado: edición, publicación, vista previa y decisión; acción `case.read` en `rules-engine`; `published` pasa a `clinical_case` (#43)
- 2027-01-01 — `library` diseñado: lecturas por módulo con la regla de acceso de `modules`; «Biblioteca» deja de estar en «Próximamente» en `layout` (#39)
- 2027-01-01 — `question-bank` diseñado: banco, vista previa, imágenes y CSV; acción `question.read` en `rules-engine`; ajustes en `modules` y `layout` (#38)
- 2026-12-30 — `files` diseñado: imágenes cerradas por defecto, justificantes por curso y arranque sin clave de cifrado; acción `image.upload` en `rules-engine`; notas para `question-bank`, `clinical-cases` y `achievements` (#30)
- 2026-12-30 — `modules` diseñado: catálogo, configuración, publicación y ficha; orden por olas en `plataforma/lines.md`; «Módulos» deja de estar en «Próximamente» en `layout` (#31)
- 2026-12-31 — `dashboard`: módulo nuevo (prefijo `DSH`); ajustes en `layout`, `courses`, `hospitals`, `rules-engine`, `auth` y `plataforma` (#33)
- 2026-12-30 — `layout` y `landing` diseñados: estructura del campus y portada; sin «Vista de residente»; ajustes en `auth` y `courses` (#26)
- 2026-12-30 — `hospitals` diseñado: consulta de solo lectura del administrador de plataforma; ajustes en `rules-engine`, `auth`, `courses` y `plataforma` (#27)
- 2026-12-30 — `courses`: panel del curso, invitaciones y alumnos, con la primera entrega de «Mi perfil»; ajustes en `profiles`, `plataforma`, `rules-engine` y `auth` (#20)
- 2026-12-30 — `plataforma`: paso a producción y actualización de `CLAUDE.md` (RF-PLAT-29, CA-PLAT-24..28, PP-PLAT-34..39); «Fuera del piloto» en las specs de módulo significa ya «pendiente sin priorizar» (#21)
- 2026-12-29 — `courses`: módulo nuevo (modelo Hospital → Itinerario → Curso → Inscripción); ajustes en `plataforma`, `rules-engine`, `auth`, `hospitals`, `profiles`, `modules`, `tracking`, `achievements`, `ranking`, `landing` y `layout` (#13)
- 2026-12-29 — `auth`: diseño de 1a (RF-AUT-11..15, CA-AUT-12..18, PP-AUT-12..20); ajustes en `plataforma` y `profiles` (#11)
- 2026-12-29 — `rules-engine`: diseño de 0b (RF-REG-12, CA-REG-15, PP-REG-13..15); orden de L0/L1 y ajustes en `plataforma`, `hospitals`, `auth`, `layout`, `profiles` y `practice` (#9)
- 2026-12-29 — `plataforma`: diseño de 0a-2 (modelo cerrado, aislamiento, seeds; RF-PLAT-23..28, CA-PLAT-17..23, PP-PLAT-24..33); ajustes en `hospitals`, `auth` y en la preparación de los planes de prueba (#6)
- 2026-12-26 — `plataforma`: diseño del esqueleto 0a-1 (RF-PLAT-12..17, CA-PLAT-10/11, PP-PLAT-11..18) (#4)
- 2026-12-26 — Q9–Q17 aplicadas a todos los módulos (cuenta global y `membership`, RBAC, mínimo un administrador, retiradas, Garage); PostgreSQL y Garage fuera del compose en la red `gvinfra` (#2). Los hijos de L0 deben leer `plataforma/data-model.md` antes de empezar.
- 2026-12-25 — Creado el índice con los 16 módulos (#2)

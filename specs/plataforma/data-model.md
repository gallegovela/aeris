# Modelo de datos (multi-hospital)

Requisitos: RF-PLAT-04, CA-PLAT-03, CA-PLAT-04. Motor: PostgreSQL 17 local. ORM: Drizzle (`packages/db/src/schema/*.ts`), migraciones SQL en `packages/db/migrations/`.

## Reglas generales

- Claves `uuid` (v7, generadas en la app). Fechas-instante `timestamptz` en UTC; fechas de calendario (`start_date`, `due_date`, `achievement.done_on`) `date` interpretadas en Europe/Madrid.
- **Toda tabla de negocio tiene `hospital_id` (FK `hospital`, `NOT NULL`)**, que es la primera columna de sus índices. Los repositorios reciben un `Scope { hospitalId; profileId; role }` y lo aplican siempre; no existe función de repositorio sin `hospitalId` (salvo `hospital` y `account`).
- Claves foráneas compuestas `(hospital_id, id)` en las relaciones entre tablas de negocio, para que la BD impida enlazar datos de hospitales distintos.
- Borrado lógico (`retired_at`) en preguntas, casos y módulos; las confirmaciones nunca se borran en cascada.

## Entidades

| Tabla | Campos clave | Restricciones |
| --- | --- | --- |
| `hospital` | `id`, `name`, `slug`, `status` (`active`/`archived`), `created_at` | `unique(slug)` |
| `account` | `id`, `email` (citext), `email_verified_at`, `is_platform_admin` | `unique(email)` global |
| `profile` | `id`, `hospital_id`, `account_id`, `alias`, `role` (`resident`/`tutor`/`admin`), `status` (`pending`/`active`/`rejected`/`suspended`), `course` (1–5), `join_date`, `admin_slot` (1/2, nulo si no es admin), `created_at` | `unique(account_id)` (un perfil por cuenta, Q9); `unique(hospital_id, lower(alias))`; **límite de 2 administradores por hospital en la propia BD**: `check ((role='admin') = (admin_slot is not null))`, `check (admin_slot in (1,2))` y `unique(hospital_id, admin_slot)`; así un tercer admin es imposible aunque falle el servicio. `admin_slot` coincide con `reserved_admin.slot` al vincular |
| `reserved_admin` | `hospital_id`, `slot` (1/2), `email` | `unique(hospital_id, slot)`, `unique(email)`; vincula al primer acceso verificado |
| `invitation` | `id`, `hospital_id`, `email`, `created_by`, `revoked_at` | `unique(hospital_id, email) where revoked_at is null`; `unique(email) where revoked_at is null` (un correo, un hospital) |
| `magic_link` | `token_hash`, `email`, `expires_at`, `used_at` | `token_hash` PK; TTL 15 min |
| `session` | `id_hash`, `account_id`, `expires_at`, `last_seen_at` | índice `account_id` |
| `module` | `id`, `hospital_id`, `name` (≤90), `cover` (1–6), `description` (≤1500), `syllabus` (≤15000), `start_date`, `due_date`, `mandatory`, `simulations_allowed`, `published`, `pilot_notice`, `retired_at` | `check (due_date >= start_date)`; publicar exige ≥1 pregunta y ≥1 destinatario (servicio) |
| `module_course` | `module_id`, `course` (1–5) | PK compuesta |
| `module_resident` | `module_id`, `profile_id` | PK compuesta |
| `module_link` | `id`, `module_id`, `kind` (`activity`/`bibliography`), `title`, `source`, `url` (https) | `check (url ~ '^https://')` |
| `question` | `id`, `hospital_id`, `module_id`, `topic`, `current_version_id`, `retired_at` | índice `(hospital_id, module_id)` |
| `question_version` | `id`, `question_id`, `version`, `stem`, `options` (jsonb 2–6, letras A–F), `correct` (letra), `explanation` (NOT NULL), `reference`, `source_url`, `image_file_id`, `created_at` | **inmutable** (sin UPDATE); `unique(question_id, version)`; `unique(question_id, md5(stem))` por detección de repetidos en CSV se hace en servicio |
| `question_confirmation` | `hospital_id`, `profile_id`, `question_id`, `version_id`, `confirmed_at`, `confirmed_year` (año Madrid) | **`unique(profile_id, question_id)`**: una realización por pregunta. **Agregable** (solo existencia y fecha) |
| `clinical_case` / `clinical_case_version` | análogo a pregunta; versión con `body`, `options`, `explanation`, `image_file_id`, `published` | `unique(case_id, version)` |
| `achievement` | `id`, `hospital_id`, `profile_id`, `category`, `title`, `done_on` (date), `description`, `file_id`, `status` (`pending`/`validated`/`returned`), `review_comment`, `reviewed_by`, `reviewed_at` | índice `(hospital_id, profile_id, done_on)` |
| `rubric` | `hospital_id`, `year`, `study_points`, `weights` (jsonb por categoría) | `unique(hospital_id, year)` |
| `file` | `id`, `hospital_id`, `owner_profile_id`, `purpose` (`question_image`/`case_image`/`achievement_proof`), `mime`, `bytes`, `storage_key`, `encrypted` | índice `(hospital_id, purpose)` |
| `module_completion` | `hospital_id`, `profile_id`, `module_id`, `completed_at` | PK `(profile_id, module_id)`; se rellena al confirmar la última pregunta (agregable) |
| `rate_limit` | `key`, `window_start`, `count` | PK `(key, window_start)`; limpieza diaria |
| `audit_event` | `id`, `hospital_id`, `actor_profile_id`, `action`, `target`, `at` | solo altas/bajas/cambios de perfil, validaciones, baremo; **sin** datos privados |

## Datos privados de práctica (lista cerrada, CA-PLAT-04)

| Tabla privada | Contenido | Quién lee |
| --- | --- | --- |
| `question_answer` | opción elegida, acierto/fallo de cada confirmación (`confirmation_id` PK) | solo el titular |
| `question_mark` | favorita, dudosa (`profile_id`, `question_id`) | solo el titular |
| `study_cursor` | última posición por módulo | solo el titular |
| `attempt`, `attempt_item` | simulacros: configuración, respuestas, nota, instantánea de versiones | solo el titular |
| `case_decision` | decisión por versión de caso | solo el titular |

Todo lo demás (confirmaciones, módulos, logros, baremo) es agregable. Los logros y justificantes los ven el titular y el equipo docente del **mismo hospital** (no son práctica).

**Privacidad por construcción**: las tablas privadas solo se importan desde `packages/db/src/private/*.ts`, cuyas funciones exigen `PrivateScope` (`{ ownerProfileId }` igual al `profileId` de la sesión; se construye solo con `asOwner(session)`). Un test de arquitectura (`rules-engine` PP-REG-05) impide importarlas desde otro sitio, y otro test recorre los endpoints docentes (PP-REG-06).

## Invariantes por hospital

| Invariante (`CLAUDE.md`) | Implementación |
| --- | --- |
| Exactamente dos administradores | `reserved_admin` con 2 slots por hospital; `profile.admin_slot` con `unique(hospital_id, admin_slot)` y checks (restricción de BD, no solo servicio); un hospital sin los 2 cubiertos no puede activarse; no se puede suspender/crear/promocionar admins (servicio). Test de BD: insertar un tercer `role='admin'` en un hospital falla por la restricción (PP-HOS) |
| Administradores fuera del ranking | el ranking filtra `role='resident' and status='active'` |
| Alias único | por hospital, sin distinguir mayúsculas |
| Correo único | global; un correo pertenece a un solo hospital (Q9) |
| Simulacros, casos y vista de residente no afectan al avance | no escriben en `question_confirmation`; la vista de residente usa el perfil del docente, que nunca entra en seguimiento ni ranking porque no es `resident` |
| Cada pregunta cuenta una vez | `unique(profile_id, question_id)` + `INSERT … ON CONFLICT DO NOTHING` |

## Índices principales

`question_confirmation(hospital_id, profile_id, question_id)` unique; `question_confirmation(hospital_id, question_id)`; `question(hospital_id, module_id) where retired_at is null`; `achievement(hospital_id, status, done_on)`; `profile(hospital_id, role, status)`.

## Historial de cambios

- 2026-12-25 — Creado (#2)

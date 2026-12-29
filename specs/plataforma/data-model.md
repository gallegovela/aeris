# Modelo de datos (multi-hospital)

Requisitos: RF-PLAT-04, CA-PLAT-03, CA-PLAT-04, CA-PLAT-09. Motor: PostgreSQL 18 (servicio del servidor, no en el compose del repo). ORM: Drizzle (`packages/db/src/schema/*.ts`), migraciones SQL en `packages/db/migrations/`.

## Reglas generales

- Claves `uuid` (v7, generadas en la app). Fechas-instante `timestamptz` en UTC; fechas de calendario (`start_date`, `due_date`, `achievement.done_on`) `date` interpretadas en Europe/Madrid.
- **Cuenta global + membresía (Q9)**: `account` es única por correo en toda la plataforma; la pertenencia a un hospital es una `membership`. Un usuario puede tener varias, una por hospital.
- **Toda tabla de negocio tiene `hospital_id` (FK `hospital`, `NOT NULL`)**, primera columna de sus índices. Los repositorios reciben un `Scope { hospitalId; membershipId; role }` tomado de la sesión (nunca del cliente) y lo aplican siempre; no existe función de repositorio sin `hospitalId` salvo sobre `hospital`, `account`, `platform_role_assignment`, `magic_link` y `session`.
- Claves foráneas compuestas `(hospital_id, id)` entre tablas de negocio, para que la BD impida enlazar datos de hospitales distintos. Todas las FK a personas son a `membership_id` (no a la cuenta).
- Borrado lógico (`retired_at`) en preguntas, casos y módulos; las confirmaciones nunca se borran en cascada.

## Entidades

| Tabla | Campos clave | Restricciones |
| --- | --- | --- |
| `hospital` | `id`, `name`, `slug`, `status` (`active`/`archived`), `created_at` | `unique(slug)` |
| `account` | `id`, `email` (citext), `full_name` (opcional, Q16), `email_verified_at`, `created_at` | `unique(email)` global |
| `platform_role_assignment` | `account_id`, `role` (`platform_admin`), `granted_by`, `granted_at` | PK `(account_id, role)`. Sin membresía necesaria |
| `membership` | `id`, `hospital_id`, `account_id`, `alias`, `role` (`resident`/`tutor`/`admin`), `status` (`pending`/`active`/`rejected`/`suspended`), `course` (1–5), `join_date`, `created_at` | `unique(hospital_id, account_id)`; `unique(hospital_id, lower(alias))` (Q15); `unique(id, hospital_id)` para FK compuestas. **Sin `admin_slot`** |
| `invitation` | `id`, `hospital_id`, `email`, `role`, `created_by` (membership), `revoked_at` | `unique(hospital_id, email) where revoked_at is null` (un correo puede estar invitado en varios hospitales) |
| `magic_link` | `token_hash`, `email`, `expires_at`, `used_at` | `token_hash` PK; TTL 15 min |
| `session` | `id_hash`, `account_id`, `active_hospital_id` (nulo si no hay elegido), `active_membership_id`, `expires_at`, `last_seen_at` | índice `account_id`; FK compuesta que impide un `active_membership_id` ajeno a la cuenta |
| `module` | `id`, `hospital_id`, `name` (≤90), `cover` (1–6), `description` (≤1500), `syllabus` (≤15000), `start_date`, `due_date`, `mandatory`, `simulations_allowed`, `published`, `pilot_notice`, `retired_at` | `check (due_date >= start_date)`; publicar exige ≥1 pregunta y ≥1 destinatario (servicio) |
| `module_course` | `module_id`, `course` (1–5) | PK compuesta |
| `module_resident` | `module_id`, `membership_id` | PK compuesta |
| `module_link` | `id`, `module_id`, `kind` (`activity`/`bibliography`), `title`, `source`, `url` (https) | `check (url ~ '^https://')` |
| `question` | `id`, `hospital_id`, `module_id`, `topic`, `current_version_id`, `retired_at` | índice `(hospital_id, module_id)` |
| `question_version` | `id`, `question_id`, `version`, `stem`, `options` (jsonb 2–6, letras A–F), `correct`, `explanation` (NOT NULL), `reference`, `source_url`, `image_file_id`, `created_at` | **inmutable**; `unique(question_id, version)` |
| `question_confirmation` | `hospital_id`, `membership_id`, `question_id`, `version_id`, `confirmed_at`, `confirmed_year` (año Madrid) | **`unique(membership_id, question_id)`**: una realización por pregunta y membresía. **Agregable** |
| `clinical_case` / `clinical_case_version` | análogo a pregunta; versión con `body`, `options`, `explanation`, `image_file_id`, `published` | `unique(case_id, version)` |
| `achievement` | `id`, `hospital_id`, `membership_id`, `category`, `title`, `done_on`, `description`, `file_id`, `status` (`pending`/`validated`/`returned`), `review_comment`, `reviewed_by`, `reviewed_at` | índice `(hospital_id, membership_id, done_on)`. Un logro `returned` lo corrige y reenvía su titular → vuelve a `pending` (Q17) |
| `rubric` | `hospital_id`, `year`, `study_points`, `weights` (jsonb) | `unique(hospital_id, year)` |
| `file` | `id`, `hospital_id`, `owner_membership_id`, `purpose`, `mime`, `bytes`, `storage_key` (`<hospital_id>/…`), `encrypted` | índice `(hospital_id, purpose)` |
| `module_completion` | `hospital_id`, `membership_id`, `module_id`, `completed_at` | PK `(membership_id, module_id)`; agregable |
| `rate_limit` | `key`, `window_start`, `count` | PK `(key, window_start)` |
| `audit_event` | `id`, `hospital_id` (nulo en eventos de plataforma), `actor_account_id`, `action`, `target`, `at` | solo altas/bajas/cambios de membresía y rol, validaciones, baremo; **sin** datos privados |

## RBAC (Q10)

- **Roles**: ámbito `platform` → `platform_admin`; ámbito `hospital` → `admin`, `tutor`, `resident` (columna `membership.role`).
- **Permisos**: constantes del código (`packages/shared/src/permissions.ts`, objeto `PERMISSIONS` con `{ scope, roles }` por permiso, p. ej. `hospital.create → platform`). **No hay tablas `role` ni `permission`**: en BD solo va la asignación (`platform_role_assignment`, `membership.role`). Alternativa descartada: permisos editables desde la interfaz (más superficie de error, ningún requisito la pide).
- Un `platform_admin` gestiona hospitales y asignaciones de plataforma y **no tiene permiso alguno sobre datos de negocio ni privados**; sus permisos de negocio solo salen de una membresía (si la tiene). Una cuenta de plataforma sin membresía no ve nada de un hospital salvo su ficha.
- `admin` de hospital no puede asignar roles de plataforma (Q17).

## Datos privados de práctica (lista cerrada, CA-PLAT-04)

| Tabla privada | Contenido | Quién lee |
| --- | --- | --- |
| `question_answer` | opción elegida, acierto/fallo (`confirmation_id` PK) | solo el titular |
| `question_mark` | favorita, dudosa | solo el titular |
| `study_cursor` | última posición por módulo | solo el titular |
| `attempt`, `attempt_item` | simulacros: configuración, respuestas, nota, `version_id` usado por pregunta | solo el titular |
| `case_decision` | decisión por versión de caso | solo el titular |

Todo lo demás es agregable. Logros y justificantes los ven el titular y el equipo docente del **mismo hospital**.

**Privacidad por construcción**: las tablas privadas solo se importan desde `packages/db/src/private/*.ts`, cuyas funciones exigen `PrivateScope` (`{ ownerMembershipId }` igual al de la sesión; solo con `asOwner(session)`). Test de arquitectura (PP-REG-05) y test que recorre los endpoints docentes **con tutor, administrador y `platform_admin` sin membresía** (PP-REG-06).

## Invariantes por hospital

| Invariante (`CLAUDE.md`, redacción nueva) | Implementación |
| --- | --- |
| Mínimo un administrador activo por hospital (Q11) | Tres capas: (1) servicio: transacción con `SELECT … FOR UPDATE` sobre las filas `role='admin' and status='active'` del hospital antes de suspender, cambiar rol o dar de baja; (2) BD: `CONSTRAINT TRIGGER … DEFERRABLE INITIALLY DEFERRED` sobre `membership` que, al confirmar, exige ≥1 admin activo en hospitales `active`; (3) el alta del hospital crea su primer admin en la misma transacción. Un admin puede suspender a otro mientras quede uno activo ([PENDIENTE] a confirmar en `CLAUDE.md`, ya aceptado por defecto) |
| Administradores fuera del ranking | el ranking filtra `role='resident' and status='active'` |
| Alias único por hospital (Q15) | `unique(hospital_id, lower(alias))` |
| Cuenta global, membresías por hospital (Q9) | `unique(email)` en `account`; `unique(hospital_id, account_id)` |
| Simulacros, casos y vista de residente no afectan al avance | no escriben en `question_confirmation`; la vista de residente usa la membresía del docente, que nunca es `resident` |
| Cada pregunta cuenta una vez por membresía (Q14) | `unique(membership_id, question_id)` + `ON CONFLICT DO NOTHING`; una pregunta retirada sale de numerador y denominador, y sus confirmaciones se conservan |
| Práctica privada también frente a la plataforma | `platform_admin` sin permiso sobre tablas privadas; PP-REG-06 |

## Preguntas retiradas (Q14)

`question.retired_at` no nulo → la pregunta no cuenta en el total (denominador) **ni** sus confirmaciones en el numerador (consulta con `join question … where retired_at is null`). Las confirmaciones, respuestas y `attempt_item` se conservan. Un simulacro ya realizado conserva su nota, congelada con las versiones de `attempt_item.version_id`.

## Índices principales

`question_confirmation(hospital_id, membership_id, question_id)` unique; `question_confirmation(hospital_id, question_id)`; `question(hospital_id, module_id) where retired_at is null`; `achievement(hospital_id, status, done_on)`; `membership(hospital_id, role, status)`.

## Historial de cambios

- 2026-12-29 — Motor PostgreSQL 18; las claves `uuid` v7 se siguen generando en la aplicación (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Cuenta global y `membership` (Q9), RBAC (Q10), mínimo un admin (Q11), alias por hospital (Q15), retiradas (Q14); sin `admin_slot` ni `reserved_admin` (#2)

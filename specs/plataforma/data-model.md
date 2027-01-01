# Modelo de datos (multi-hospital)

Requisitos: RF-PLAT-04, RF-PLAT-23, CA-PLAT-03, CA-PLAT-04, CA-PLAT-09, CA-PLAT-17..19. Motor: PostgreSQL 18 (servicio del servidor, no en el compose del repo). ORM: Drizzle (`packages/db/src/schema/*.ts`), migraciones SQL en `packages/db/migrations/`.

## Reglas generales

- Claves `uuid` v7 generadas en la app (`packages/db/src/id.ts`, sin dependencia nueva; la BD no tiene valor por defecto).
- Instantes: `timestamptz` en UTC (`…_at`); `created_at` es `NOT NULL DEFAULT now()`. Fechas de calendario (`start_date`, `due_date`, `join_date`, `done_on`): `date`, interpretadas en Europe/Madrid.
- **Sin tipos `enum` ni extensiones**: los valores cerrados son `text` con `CHECK`. No se usa `citext`; los correos se guardan en minúsculas y son únicos por `lower(email)`.
- **Cuenta global + membresía (Q9)**: `account` es única por correo en toda la plataforma; la pertenencia a un hospital es una `membership`.
- **Toda tabla de negocio tiene `hospital_id uuid NOT NULL` con FK a `hospital`**. Excepciones (lista cerrada): `hospital`, `account`, `platform_role_assignment`, `magic_link`, `session`, `rate_limit`; `audit_event` lo admite nulo.
- **FK compuestas**: toda FK entre dos tablas de negocio incluye `hospital_id`, para que la BD impida enlazar datos de hospitales distintos. Cada tabla referenciada declara para ello un `unique (hospital_id, …)`. Todas las FK a personas de un hospital son a `membership`, no a la cuenta.
- Ninguna FK borra en cascada (`NO ACTION`). Borrado lógico (`retired_at`) en preguntas, casos y módulos.
- Los repositorios reciben un `Scope { hospitalId; membershipId; role }` tomado de la sesión (nunca del cliente) y lo aplican siempre; no existe función de repositorio sin `hospitalId` salvo sobre las tablas sin hospital. Aparte de las búsquedas de los datos propios de una persona (por cuenta, correo o token), la única función que abarca varios hospitales es `listHospitalFigures`, que recorre los activos y solo devuelve agregados ([dashboard](../dashboard/design.md), #33).
- Nombres explícitos y cortos (≤ 63 caracteres) para índices, restricciones y FK: `<tabla>_<columnas>_uq|idx|fk|ck`.

Notación: `col?` admite nulo; el resto es `NOT NULL`. En FK, `(hid, x) → t` significa `(hospital_id, x) → t(hospital_id, id)`.

## Entidades

| Tabla | Columnas | Restricciones e índices |
| --- | --- | --- |
| `hospital` | `id`, `name text`, `slug text`, `status text` (def. `active`), `created_at` | `unique(slug)`; `status in ('active','archived')` |
| `account` | `id`, `email text`, `first_name? text`, `last_name? text`, `full_name? text` (sin uso desde #20), `email_verified_at? timestamptz`, `created_at` | índice único `lower(email)`. Se crea al invitar; tener cuenta no da acceso (#20) |
| `platform_role_assignment` | `account_id`, `role text`, `granted_by? uuid` (cuenta; nulo en el seed), `granted_at timestamptz` def. `now()` | PK `(account_id, role)`; `role = 'platform_admin'`; FK a `account` |
| `membership` | `id`, `hospital_id`, `account_id`, `alias text`, `is_admin bool` (def. `false`), `status text`, `created_at`, `last_access_on? date` (último día de acceso en Madrid; no sale en ninguna respuesta, #33) | `unique(hospital_id, account_id)`; índice único `(hospital_id, lower(alias))`; `unique(hospital_id, id)`; `unique(id, hospital_id, account_id)`; `status in ('active','suspended')`; `char_length(alias) between 2 and 30`; índice `(hospital_id, is_admin, status)`. **Sin `admin_slot`** |
| `invitation` | `id`, `hospital_id`, `email text`, `is_admin bool` (def. `false`), `alias? text` (propuesto), `join_date? date` (del residente), `created_by? uuid` (membresía; nulo si la crea plataforma), `created_at`, `revoked_at?`, `used_at?` | `unique(hospital_id, id)`; índice único `(hospital_id, lower(email)) where revoked_at is null and used_at is null`; índice único `(hospital_id, lower(alias))` con el mismo filtro; `char_length(alias) between 2 and 30`; FK `(hid, created_by) → membership` |
| `itinerary` | `id`, `hospital_id`, `name text`, `created_at` | `unique(hospital_id, id)`; índice único `(hospital_id, lower(name))` |
| `course` | `id`, `hospital_id`, `itinerary_id`, `position smallint`, `name text`, `created_at` | `unique(hospital_id, id)`; `unique(hospital_id, itinerary_id, id)`; `unique(itinerary_id, position)`; `position > 0`; FK `(hid, itinerary_id) → itinerary` |
| `enrollment` | `id`, `hospital_id`, `membership_id`, `itinerary_id`, `course_id` (curso en la fecha de incorporación), `role text`, `join_date? date`, `created_at` | `role in ('resident','tutor')`; `join_date` nulo si no es `resident`; único `(membership_id, itinerary_id) where role='resident'`; único `(membership_id, course_id) where role='tutor'`; FK `(hid, membership_id) → membership`; FK `(hospital_id, itinerary_id, course_id) → course` |
| `invitation_course` | `hospital_id`, `invitation_id`, `itinerary_id`, `course_id` (curso concedido en `granted_on`), `role text`, `granted_on date` (def. `(now() at time zone 'Europe/Madrid')::date`) | PK `(invitation_id, course_id, role)`; `role in ('resident','tutor')`; único `(invitation_id, itinerary_id) where role='resident'`; FK `(hid, invitation_id) → invitation`; FK `(hospital_id, itinerary_id, course_id) → course` |
| `magic_link` | `token_hash text`, `email text`, `expires_at`, `used_at?`, `created_at` | PK `token_hash`; TTL 15 min |
| `session` | `id_hash text`, `account_id`, `active_hospital_id?`, `active_membership_id?`, `created_at` (tope de 30 días), `expires_at`, `last_seen_at` | PK `id_hash`; índice `account_id`; FK a `account`; FK `(active_membership_id, active_hospital_id, account_id) → membership(id, hospital_id, account_id)`; FK `active_hospital_id → hospital`; `CHECK` no hay membresía sin hospital. Hospital sin membresía: solo la consulta de plataforma, comprobado en el servidor (#27) |
| `module` | `id`, `hospital_id`, `itinerary_id` (FK `(hid, itinerary_id) → itinerary`; `unique(hospital_id, itinerary_id, id)`), `name text`, `cover smallint`, `description text` (def. `''`), `syllabus text` (def. `''`), `start_date?`, `due_date?`, `mandatory bool`, `simulations_allowed bool`, `published bool`, `pilot_notice bool` (los cuatro def. `false`), `created_at`, `retired_at?` | `unique(hospital_id, id)`; `char_length(name) between 1 and 90`; `cover between 1 and 6`; `char_length(description) <= 1500`; `char_length(syllabus) <= 15000`; `due_date >= start_date`. Publicar exige ≥ 1 pregunta y ≥ 1 destinatario (servicio) |
| `module_course` | `hospital_id`, `itinerary_id`, `module_id`, `course_id` | PK `(module_id, course_id)`; FK `(hospital_id, itinerary_id, module_id) → module`; FK `(hospital_id, itinerary_id, course_id) → course` |
| `module_resident` | `hospital_id`, `module_id`, `membership_id` | PK `(module_id, membership_id)`; FK `(hid, module_id) → module`; FK `(hid, membership_id) → membership` |
| `module_link` | `id`, `hospital_id`, `module_id`, `kind text`, `position int`, `title text`, `source? text`, `url text` | `kind in ('activity','bibliography')`; `url ~ '^https://'`; `unique(module_id, kind, position)`; FK `(hid, module_id) → module` |
| `question` | `id`, `hospital_id`, `module_id`, `position int`, `topic text`, `current_version_id?`, `created_at`, `retired_at?` | `unique(hospital_id, id)`; `unique(hospital_id, module_id, position)` (una retirada conserva su número); `position > 0`; índice `(hospital_id, module_id) where retired_at is null`; FK `(hid, module_id) → module`; FK `(hospital_id, id, current_version_id) → question_version(hospital_id, question_id, id)` |
| `question_version` | `id`, `hospital_id`, `question_id`, `version int`, `stem text`, `options jsonb` (`string[]`; la letra es el índice), `correct text`, `explanation text`, `reference? text`, `source_url? text`, `image_file_id?`, `image_url? text`, `created_at` | **inmutable**; `unique(question_id, version)`; `unique(hospital_id, question_id, id)`; `version > 0`; `jsonb_array_length(options) between 2 and 6`; `correct in ('A','B','C','D','E','F')` e índice menor que el número de opciones; `source_url` e `image_url` `~ '^https://'`; no a la vez `image_file_id` e `image_url`; FK `(hid, question_id) → question`; FK `(hid, image_file_id) → file` |
| `question_confirmation` | `id`, `hospital_id`, `membership_id`, `question_id`, `version_id`, `confirmed_at`, `confirmed_year smallint` (año Madrid) | **`unique(membership_id, question_id)`**; `unique(hospital_id, membership_id, id)`; índice `(hospital_id, question_id)`; FK `(hid, membership_id) → membership`; FK `(hid, question_id) → question`; FK `(hospital_id, question_id, version_id) → question_version(hospital_id, question_id, id)`. **Agregable** (no guarda opción ni acierto) |
| `clinical_case` | `id`, `hospital_id`, `module_id`, `current_version_id?`, `published bool` (def. `false`, #43), `created_at`, `retired_at?` | como `question`: `unique(hospital_id, id)`; FK al módulo y FK de versión actual |
| `clinical_case_version` | `id`, `hospital_id`, `case_id`, `version int`, `title text`, `body text`, `options jsonb` (2–6), `reference_option text`, `explanation text`, `image_file_id?`, `created_at` | **inmutable**; `unique(case_id, version)`; `unique(hospital_id, case_id, id)`; `unique(hospital_id, id)`; `char_length(title) <= 160`; `reference_option` como `correct`; FK `(hid, case_id) → clinical_case`; FK `(hid, image_file_id) → file` |
| `achievement` | `id`, `hospital_id`, `membership_id`, `category text`, `title text`, `done_on date`, `description? text`, `file_id`, `status text` (def. `pending`), `review_comment? text`, `reviewed_by?` (membresía), `reviewed_at?`, `created_at`, `revision int` (def. 1, #46) | `unique(hospital_id, file_id)` (#46); `category in ('publication','research','congress','course','clinical_session','other')`; `status in ('pending','validated','returned')`; índices `(hospital_id, membership_id, done_on)` y `(hospital_id, status, done_on)`; FK `(hid, membership_id)` y `(hid, reviewed_by) → membership`; FK `(hid, file_id) → file` |
| `rubric` | `hospital_id`, `itinerary_id`, `year smallint`, `study_points numeric`, `weights jsonb` (una clave por categoría de `achievement`) | PK `(hospital_id, itinerary_id, year)`; FK `(hid, itinerary_id) → itinerary` |
| `file` | `id`, `hospital_id`, `owner_membership_id`, `purpose text`, `mime text`, `bytes int`, `storage_key text` (`<hospital_id>/<id>`), `encrypted bool`, `created_at` | `unique(hospital_id, id)`; `unique(storage_key)`; `purpose in ('question_image','case_image','achievement_proof')`; índice `(hospital_id, purpose)`; FK `(hid, owner_membership_id) → membership` |
| `module_completion` | `hospital_id`, `membership_id`, `module_id`, `completed_at` | PK `(membership_id, module_id)`; FK a `membership` y `module`. Agregable |
| `rate_limit` | `key text`, `window_start timestamptz`, `count int` | PK `(key, window_start)` |
| `audit_event` | `id`, `hospital_id?` (nulo en eventos de plataforma), `actor_account_id`, `action text`, `target text`, `at timestamptz` def. `now()` | FK a `hospital` y `account`; solo altas/bajas/cambios de membresía y rol, validaciones y baremo; **sin** datos privados |

La FK `question_version.image_file_id`, `question.current_version_id` y sus equivalentes en casos admiten nulo; con un nulo PostgreSQL no comprueba la FK (`MATCH SIMPLE`). La pregunta se crea en una transacción: `question` → `question_version` → `update current_version_id`.

## Datos privados de práctica (lista cerrada, CA-PLAT-04)

| Tabla privada | Columnas | Restricciones | Quién lee |
| --- | --- | --- | --- |
| `question_answer` | `confirmation_id`, `hospital_id`, `membership_id`, `selected text`, `is_correct bool` | PK `confirmation_id`; FK `(hospital_id, membership_id, confirmation_id) → question_confirmation(hospital_id, membership_id, id)`; `selected` A–F | solo el titular |
| `question_mark` | `hospital_id`, `membership_id`, `question_id`, `favorite bool`, `doubtful bool` | PK `(membership_id, question_id)`; FK a `membership` y `question` | solo el titular |
| `study_cursor` | `hospital_id`, `membership_id`, `module_id`, `question_id`, `updated_at` | PK `(membership_id, module_id)`; FK a `membership`, `module` y `question` | solo el titular |
| `attempt` | `id`, `hospital_id`, `membership_id`, `module_id`, `status text` (def. `open`), `config jsonb` (`AttemptConfig`), `deadline_at?`, `created_at`, `closed_at?`, `correct_count? int`, `score? numeric(3,1)` | `status in ('open','submitted','expired')`; `score`, `correct_count` y `closed_at` nulos si y solo si `status='open'`; `unique(hospital_id, membership_id, id)`; índice `(hospital_id, membership_id, module_id)`; FK a `membership` y `module` | solo el titular |
| `attempt_item` | `id`, `hospital_id`, `membership_id`, `attempt_id`, `position int`, `question_id`, `version_id`, `option_order jsonb` (índices originales en el orden mostrado), `selected? text` (letra **original** de la versión) | `unique(attempt_id, position)`; `unique(attempt_id, question_id)`; FK `(hospital_id, membership_id, attempt_id) → attempt(hospital_id, membership_id, id)`; FK de versión como en `question_confirmation`. El total del intento es el número de ítems | solo el titular |
| `case_decision` | `hospital_id`, `membership_id`, `case_version_id`, `selected text`, `decided_at` | PK `(membership_id, case_version_id)`; FK a `membership` y `(hid, case_version_id) → clinical_case_version` | solo el titular |

Todo lo demás es agregable. Logros y justificantes los ven el titular, los administradores del hospital y los tutores de los **cursos actuales del titular** (Q31).

**Privacidad por construcción**: las tablas privadas se definen en `packages/db/src/schema/private.ts`, que **no** se exporta desde `@aeris/db`; solo las importan `packages/db/src/private/*.ts` (de `practice` y `clinical-cases`), cuyas funciones exigen `PrivateScope` (`{ hospitalId, ownerMembershipId }` del actor; solo con `asOwner(actor)`, subruta `@aeris/db/private`). Test de arquitectura (PP-REG-05) y test que recorre los endpoints docentes **con tutor, administrador y `platform_admin` sin membresía** (PP-REG-06).

## RBAC (Q10)

- **Roles**: ámbito `platform` → `platform_admin`; ámbito `hospital` → `admin` (`membership.is_admin`), `tutor` y `resident` (por curso, `enrollment.role`) (#13).
- **Permisos**: constantes del código (`packages/shared/src/permissions.ts`, objeto `PERMISSIONS` con `{ scope, roles, ownOnly? }` por permiso, p. ej. `hospital.manage → platform`; ver [`rules-engine`](../rules-engine/design.md)). **No hay tablas `role` ni `permission`**: en BD solo va la asignación (`platform_role_assignment`, `membership.is_admin`, `enrollment`). Alternativa descartada: permisos editables desde la interfaz (más superficie de error, ningún requisito la pide).
- Un `platform_admin` gestiona hospitales y asignaciones de plataforma y **consulta en solo lectura** el hospital que elija (lista cerrada `PLATFORM_READS`, #27). **No tiene permiso alguno sobre datos privados**; sus escrituras de negocio solo salen de una membresía (si la tiene).
- `admin` de hospital no puede asignar roles de plataforma (Q17).

## Invariantes por hospital

| Invariante (`CLAUDE.md`) | Implementación |
| --- | --- |
| Mínimo un administrador activo por hospital (Q11) | Tres capas: (1) servicio: transacción con `SELECT … FOR UPDATE` sobre las filas `is_admin and status='active'` del hospital antes de suspender, cambiar rol o dar de baja; (2) BD: disparadores diferidos sobre `membership` y `hospital` que bloquean la fila del hospital y exigen ≥ 1 admin activo en hospitales `active` ([design](design.md) §Disparador); (3) el alta del hospital crea su primer admin en la misma transacción |
| Administradores fuera del ranking | el ranking parte de `enrollment.role='resident'` con membresía `active`; un administrador no puede ser residente |
| Un administrador no es residente (#13) | servicio (`enrollmentConflict`) y disparadores diferidos `enrollment_admin_not_resident` y `membership_admin_not_resident` |
| Alias único por hospital (Q15) | índice único `(hospital_id, lower(alias))` |
| Cuenta global, membresías por hospital (Q9) | único `lower(email)` en `account`; `unique(hospital_id, account_id)` |
| Simulacros, casos y vista de residente no afectan al avance | no escriben en `question_confirmation`; la vista de residente usa la membresía del docente, que nunca es `resident` |
| Cada pregunta cuenta una vez por membresía (Q14) | `unique(membership_id, question_id)` + `ON CONFLICT DO NOTHING`; una pregunta retirada sale de numerador y denominador, y sus confirmaciones se conservan |
| Práctica privada también frente a la plataforma | `platform_admin` sin permiso sobre tablas privadas; PP-REG-06 |

## Preguntas retiradas (Q14)

`question.retired_at` no nulo → la pregunta no cuenta en el total (denominador) **ni** sus confirmaciones en el numerador (consulta con `join question … where retired_at is null`). Las confirmaciones, respuestas y `attempt_item` se conservan. Un simulacro ya realizado conserva su nota, congelada con las versiones de `attempt_item.version_id`.

## Historial de cambios

- 2027-01-01 — `published` pasa de `clinical_case_version` a `clinical_case` ([clinical-cases](../clinical-cases/design.md)) (#43)
- 2027-01-01 — `achievement`: `revision` y un fichero por logro (#46)
- 2026-12-31 — Logros y justificantes: titular, administradores y tutores de los cursos actuales del titular (Q31) (#30)
- 2026-12-31 — `membership.last_access_on` y excepción de agregados entre hospitales (#33)
- 2026-12-30 — `account.first_name`/`last_name`, `invitation.alias`/`join_date`, `invitation_course.granted_on`; PK de `invitation_course` con `role` (#20)
- 2026-12-30 — Las invariantes ya son las de `CLAUDE.md` (#21)
- 2026-12-29 — Itinerario, curso, inscripción e `invitation_course`; `is_admin` sustituye a `membership.role`; módulo y baremo por itinerario (#13)
- 2026-12-29 — `PrivateScope` y `PERMISSIONS` según el diseño de 0b (#9)
- 2026-12-29 — Cierre del modelo para la migración inicial: columnas, restricciones y FK compuestas de todas las tablas; `hospital_id` en todas las de negocio; huecos `question.position`, `image_url`, `title`/`reference_option` de casos, `attempt`/`attempt_item`, `session.created_at`, `invitation.created_by` nulo, `question_confirmation.id`, `module_link.position`; sin `citext` ni `enum` (#6)
- 2026-12-29 — Motor PostgreSQL 18; las claves `uuid` v7 se siguen generando en la aplicación (#4)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Cuenta global y `membership` (Q9), RBAC (Q10), mínimo un admin (Q11), alias por hospital (Q15), retiradas (Q14); sin `admin_slot` ni `reserved_admin` (#2)

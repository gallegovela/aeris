# Plataforma (`PLAT`)

Estado: borrador
Origen: issue #2, padre #1. Fuentes: `requisites.md`, `aeris.md`, `CLAUDE.md`.
Depende de: ninguno

## Objetivo

Definir el diseño técnico global de AERIS (21 módulos, multi-hospital) antes de escribir código: stack, arquitectura, modelo de datos, permisos, fechas, RGPD y líneas de implementación paralelas.

## Decisiones del responsable (propuesta de texto para `requisites.md` §6)

| Fecha | Decisión | Afecta a | Decidido por |
| --- | --- | --- | --- |
| 2026-12 | Q1: aplicación en servidor de la UE con BD local; acceso por enlace mágico con lista de correos invitados; SSO más adelante | M02, PLAT | Responsable (#1) |
| 2026-12 | Q2: multi-hospital desde el inicio, con CRUD de hospitales; el seed incluye Valme | todos | Responsable (#1) |
| 2026-12 | Q3: ranking con 20 puntos repartidos por avance global del año (Σ hechas / Σ total de los obligatorios) | M16 | Responsable (#1) |
| 2026-12 | Q4: simulacro 0–10, sin penalización; nota = aciertos / total de preguntas del intento; en blanco no acierta | M08 | Responsable (#1) |
| 2026-12 | Q5: editar una pregunta crea versión nueva; la realización confirmada se conserva y cuenta | M07, M10 | Responsable (#1) |
| 2026-12 | Q6: copia diaria de BD y ficheros, 30 días; tras la baja datos 12 meses y luego anonimización; justificantes borrados al borrar el perfil (**hipótesis**, validar con el DPD) | RGPD | Responsable (#1) |
| 2026-12 | Q7: piloto = Urgencias básico (R1), 12 preguntas, 2 casos; fuera del primer alcance: campana, Biblioteca con ficheros, histórico de trimestres | alcance | Responsable (#1) |
| 2026-12 | Q8: stack libre en TypeScript; moderno, frontend fluido, backend API robusto y ligero | PLAT | Responsable (#1) |

## Requisitos funcionales

- RF-PLAT-01 — [`stack.md`](stack.md) lista cada librería con módulo, versión y comprobación de compatibilidad; una sola versión por librería.
- RF-PLAT-02 — [`stack.md`](stack.md) define el spike de compatibilidad (SP-01..SP-06) como plan ejecutable; se ejecuta en el primer hijo de la línea Base.
- RF-PLAT-03 — [`design.md`](design.md) §Despliegue: procesos, consumo, copias, restauración, observabilidad y secretos.
- RF-PLAT-04 — [`data-model.md`](data-model.md): entidades multi-hospital, claves únicas, versionado, índices y datos privados.
- RF-PLAT-05 — [`design.md`](design.md) §Autenticación y §Permisos.
- RF-PLAT-06 — [`../hospitals/README.md`](../hospitals/README.md): CRUD de hospitales y reglas por hospital.
- RF-PLAT-07 — un `design.md` por carpeta de módulo, con lo excluido del piloto.
- RF-PLAT-08 — un `test-plan.md` por carpeta, con al menos un caso por criterio de aceptación.
- RF-PLAT-09 — [`design.md`](design.md) §RGPD.
- RF-PLAT-10 — [`lines.md`](lines.md).
- RF-PLAT-11 — [`design.md`](design.md) §Propuesta para `CLAUDE.md`.

## Requisitos no funcionales

- RNF-PLAT-01 — Un único proceso de aplicación (API + SPA estática) y PostgreSQL local; consumo en reposo objetivo ≤ 300 MB entre ambos sin carga (se mide en SP-05).
- RNF-PLAT-02 — Un único lockfile (`package-lock.json`) y versiones exactas (sin `^` ni `~`).
- RNF-PLAT-03 — Contratos de API generados desde esquemas Zod compartidos (`packages/shared`).

## Criterios de aceptación

- CA-PLAT-01..08 — los del issue #2 (ver tabla de cobertura en [`test-plan.md`](test-plan.md)).

## [PENDIENTE]

Ver preguntas Q9–Q16 de [`design.md`](design.md) §Preguntas abiertas. Ninguna regla se ha inventado: cada hueco tiene propuesta por defecto marcada.

## Estado de criterios

- CA-PLAT-02 — **cubierto en diseño, cerrado en SP-01** (versiones exactas; criterio de salida de L0a).
- Decisiones de la revisión del arquitecto (#2): ficheros en disco sin MinIO; cron del host; `vite-plugin-pwa` después del piloto; Q9–Q16 pendientes del responsable en #1 (Q13: redondear solo al mostrar).

## Historial de cambios

- 2026-12-25 — Aplicada la revisión del arquitecto (#2)

- 2026-12-25 — Creado (#2)

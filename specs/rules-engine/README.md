# Motor de reglas (`REG`) · M20

Estado: borrador
Origen: `requisites.md` M20, NF-01..03, NF-12; issue #2.
Depende de: [plataforma](../plataforma/README.md), [hospitals](../hospitals/README.md)

## Objetivo

Núcleo de dominio compartido: permisos, fechas Europe/Madrid, avance, ritmo, ranking, promoción de curso y corrección de simulacros. Lógica pura y testeada.

## Requisitos funcionales

- RF-REG-01 — RBAC (Q10): permisos como constantes (`PERMISSIONS`) con ámbito plataforma u hospital; `can(actor, action, resource)` por rol × estado × propiedad × hospital. En BD solo va la asignación de roles. El rol de plataforma no tiene permiso sobre datos de negocio ni privados.
- RF-REG-09 — `assertNotLastAdmin` (Q11): ninguna operación deja un hospital sin administrador activo (ver [hospitals](../hospitals/design.md)).
- RF-REG-10 — `formatPoints` (Q13): los puntos no se redondean al calcular; se muestran a 2 decimales.
- RF-REG-11 — Preguntas retiradas (Q14): avance y total las excluyen a la vez; el simulacro ya realizado conserva su nota.
- RF-REG-02 — Utilidad única de fechas en Europe/Madrid (`dates.ts`).
- RF-REG-03 — Cálculo de avance (preguntas distintas confirmadas / total vigente) y de ritmo y estado (`pace.ts`).
- RF-REG-04 — Cálculo de puntos de estudio y ranking (`ranking.ts`), con empates en la misma posición.
- RF-REG-05 — Promoción de curso por aniversario de `join_date` hasta R5 (`course.ts`).
- RF-REG-06 — Corrección de simulacro: nota = aciertos / total × 10; en blanco = no acertada (`grading.ts`).
- RF-REG-07 — Validadores Zod compartidos (módulo, pregunta, logro, fila CSV).
- RF-REG-08 — Barrera de privacidad: tablas privadas solo accesibles con `PrivateScope`.

## Criterios de aceptación

- CA-REG-01 — Dado un cambio de hora (marzo y octubre) y un cambio de año, cuando se calculan plazos y años, entonces se usan días de calendario de Madrid y el año Madrid.
- CA-REG-02 — Dado el caso del cliente (300 preguntas, mitad de plazo), cuando se calcula el ritmo, entonces 120 hechas = «Con retraso» (faltan 30), 150 = «Al día», 275 tras el límite = «Fuera de plazo».
- CA-REG-03 — Dados `due == start`, una sola fecha o `total == 0`, cuando se calcula el ritmo, entonces no hay división por cero y el estado es el definido en el diseño.
- CA-REG-04 — Dado un residente, cuando confirma dos veces la misma pregunta, entonces el avance cuenta una vez.
- CA-REG-05 — Dado un endpoint docente o administrativo, cuando se invoca, entonces su respuesta no contiene ningún campo privado.
- CA-REG-06 — Dado un perfil pendiente, rechazado o suspendido, cuando pide contenido, entonces recibe 403; de otro hospital, 404.
- CA-REG-07 — Dado un simulacro de 10 preguntas con 6 aciertos, 1 en blanco y 3 fallos, entonces la nota es 6,0.
- CA-REG-08 — Dado el ejemplo 225/300 + 2 sesiones + 1 curso + 1 comunicación, entonces la puntuación es 34.
- CA-REG-09 — Dado un hospital con dos administradores, cuando uno suspende al otro, entonces se permite; cuando el último intenta suspenderse, cambiar su rol o darse de baja, entonces 409 `LastAdmin`.
- CA-REG-10 — Dado un hospital con un único administrador, cuando dos peticiones concurrentes intentan quitarlo, entonces ninguna lo consigue y el hospital conserva un admin activo.
- CA-REG-11 — Dado un `platform_admin` sin membresía, cuando llama a cualquier endpoint de negocio o docente, entonces 403/404 y ningún campo privado en ninguna respuesta.
- CA-REG-12 — Dados 225/300 con una pregunta retirada que tenía 1 confirmación del residente, entonces numerador 224 y total 299 y la confirmación se conserva en BD.
- CA-REG-13 — Dado un simulacro ya realizado cuya pregunta se retira o edita después, entonces su nota no cambia.
- CA-REG-14 — Dado 225/299 de estudio con peso 20, cuando se calcula, entonces el valor interno no está redondeado y `formatPoints` lo muestra con 2 decimales.

## [PENDIENTE]

Ninguno: Q12, Q13 y Q14 están decididas.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-26 — RBAC (Q10), mínimo un administrador (Q11), puntos sin redondeo (Q13), retiradas (Q14); CA-REG-09 reescrito y CA-REG-10..14 (#2)

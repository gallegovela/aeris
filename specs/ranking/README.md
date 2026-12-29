# Ranking anual y baremo (`RNK`) · M16

Estado: borrador
Origen: `requisites.md` M16, §4 «Ranking», Q3; issue #2.
Depende de: [tracking](../tracking/README.md), [achievements](../achievements/README.md), [rules-engine](../rules-engine/README.md)

## Requisitos funcionales

- RF-RNK-01 — Página «Ranking anual» con selector de año, bloque «Progreso de {año}» y bloque «Baremo de {año}».
- RF-RNK-02 — Puntuación = puntos de estudio + Σ logros validados del año × peso de su categoría.
- RF-RNK-03 — Puntos de estudio (Q3) = `peso_estudio × Σ confirmaciones del año / Σ preguntas vigentes` de los módulos **obligatorios** del itinerario del ranking aplicables al residente en el año (#13).
- RF-RNK-04 — Baremo inicial: estudio 20, publicación 15, investigación 10, comunicación 8, curso 5, sesión clínica 3, otro mérito 2. Un baremo por hospital, itinerario y año (#13); si no existe para un año, se crea copiando el inicial.
- RF-RNK-05 — Visibilidad: el residente ve su fila como «Tú» y las demás como «Residente» (sin alias, sin desglose ajeno); el administrador ve todos los alias y desgloses; el tutor, solo los de residentes de sus cursos (el resto, como «Residente», sin alias ni desglose) (#13). Empates comparten posición.
- RF-RNK-06 — Solo `resident` `active`; administradores y tutores no aparecen. Simulacros, aciertos y casos no puntúan.
- RF-RNK-07 — «Editar baremo» solo administradores; al guardar se recalcula el año (el ranking se calcula al consultar, sin tabla materializada).
- RF-RNK-08 — Estado vacío «Sin residentes en la clasificación».
- RF-RNK-09 — Sin redondeo al calcular; se muestra a 2 decimales con `formatPoints` (Q13, decidido). Los empates se deciden con el valor sin redondear, y se muestran como empate solo si son iguales sin redondear.
- RF-RNK-10 — El ranking es por hospital e itinerario, con todos sus cursos (Q33, #13): solo residentes inscritos con membresía `active`. El tutor ve alias y desglose de los residentes de sus cursos; el resto, como «Residente». Las preguntas retiradas (Q14) salen del total y de las hechas a la vez.

## Criterios de aceptación

- CA-RNK-01 — 225/300 + 2 sesiones + 1 curso + 1 comunicación = 34 puntos.
- CA-RNK-02 — Más aciertos o más simulacros no cambian la cifra.
- CA-RNK-03 — Un logro devuelto o pendiente no suma.
- CA-RNK-04 — Con dos módulos obligatorios de 100 y 200 preguntas y 50 y 100 hechas, estudio = 20 × 150/300 = 10.
- CA-RNK-05 — Una confirmación de 2026-12-31 23:30 Madrid imputa a 2026; de 2027-01-01 00:30, a 2027.
- CA-RNK-06 — El residente ve «Tú» y «Residente»; el tutor ve alias y desglose de los residentes de sus cursos; ningún admin ni tutor aparece como fila.
- CA-RNK-07 — Empates comparten posición (1, 1, 3).
- CA-RNK-08 — Un admin edita el baremo y el ranking del año cambia; tutor o residente → 403.
- CA-RNK-09 — Un módulo no obligatorio no cuenta en el estudio.
- CA-RNK-10 — Con 225 hechas de 299 (una pregunta retirada con confirmación incluida), estudio = 20 × 225/299 = 15,050167…; se muestra «15,05».
- CA-RNK-11 — Una pregunta retirada cuya confirmación existía sale de numerador y denominador; la confirmación sigue en BD.
- CA-RNK-12 — Un residente con membresía en A y B tiene una fila en cada ranking, solo con la actividad de su hospital; los admins de ninguno aparecen.
- CA-RNK-13 — Dos residentes con 15,0501 y 15,0499 puntos (se muestran «15,05» ambos) se ordenan por valor real y no comparten posición.
- CA-RNK-14 — Dado un hospital con dos itinerarios, cuando se consulta el ranking de uno, entonces solo aparecen sus residentes, con su baremo; un tutor no ve alias de residentes fuera de sus cursos (#13).

## [PENDIENTE]

- Residente en dos itinerarios: en cuál puntúan sus logros (#13). Preguntar antes de diseñar la pieza.

## Historial de cambios

- 2026-12-29 — Ranking y baremo por itinerario; CA-RNK-14 (#13)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — Q13 (sin redondeo), Q14 (retiradas), Q9 (membresía); CA-RNK-10..13 (#2)

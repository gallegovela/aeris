# Biblioteca (`BIB`) · M11

Estado: borrador
Origen: `requisites.md` M11; Q7 (Biblioteca con ficheros fuera del primer alcance); issue #2.
Depende de: [modules](../modules/README.md)

## Requisitos funcionales

- RF-BIB-01 — Página «Biblioteca · Guías y lecturas de cada módulo» con filtro por módulo y buscador, recursos agrupados por módulo: título (enlace), fuente/año, icono de enlace externo.
- RF-BIB-02 — Los recursos son la bibliografía del módulo (`module_link` `kind=bibliography`); solo **enlaces HTTPS externos** en el primer alcance.
- RF-BIB-03 — El residente solo ve recursos de sus módulos publicados y asignados.
- RF-BIB-04 — «Editar recursos» (tutor/admin) abre la bibliografía de la configuración del módulo.
- RF-BIB-05 — [PENDIENTE] ficheros subidos (PDF) y categorías: fuera del piloto; contrato futuro: `module_link.file_id` opcional.

## Criterios de aceptación

- CA-BIB-01 — Dado un residente R1, cuando abre la Biblioteca, entonces ve las 4 referencias del piloto (WSES 2020 ×3, Bolonia 2017) y ninguna de otros módulos.
- CA-BIB-02 — Dado el buscador «Bolonia», entonces solo aparece esa referencia.
- CA-BIB-03 — Dado un enlace `http://`, cuando se guarda, entonces 422.
- CA-BIB-04 — Dado un residente, cuando pide recursos de un módulo no asignado, entonces no aparecen (lista vacía o 404 por módulo).

## Historial de cambios

- 2026-12-25 — Creado (#2)

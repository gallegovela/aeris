# Biblioteca (`BIB`) · M11

Estado: en desarrollo
Origen: `requisites.md` M11; issues #2 y #39; decisión Q42 de #1.
Depende de: [modules](../modules/README.md), [rules-engine](../rules-engine/README.md), [layout](../layout/README.md).

## Objetivo

Cada persona busca y abre desde «Biblioteca» las lecturas de los módulos que puede ver.

## Actores y permisos

El acceso a un módulo es el mismo del catálogo ([modules](../modules/README.md), RF-MOD-06).

| Quién | Ve los recursos de | «Editar recursos» |
| --- | --- | --- |
| Residente | Módulos publicados asignados a su curso actual o a él, y publicados que ya empezó | No |
| Tutor | Módulos de sus itinerarios, borradores marcados | En esos módulos |
| Administrador del hospital | Todos los del hospital, borradores marcados | En todos |
| Consulta de plataforma | Como el administrador | No |

Con varios roles se suma lo que da cada uno.

## Requisitos funcionales

- RF-BIB-01 — Página «Biblioteca» («Guías y lecturas de cada módulo.») con filtro por módulo («Todos los módulos») y buscador («Buscar recurso») por título o fuente, sin distinguir mayúsculas ni acentos. Recursos agrupados por módulo: título (enlace), fuente y año (el texto libre «fuente») e icono de enlace externo. Un módulo en borrador se marca «Borrador» (#39).
- RF-BIB-02 — Los recursos son la bibliografía del módulo (`module_link` con `kind=bibliography`): solo **enlaces HTTPS externos** (Q42), que se abren en otra pestaña con `rel="noopener noreferrer"`, sin incrustar ni precargar (#39).
- RF-BIB-03 — Cada persona ve solo los recursos de los módulos de la tabla anterior, siempre de su hospital; lo garantiza el servidor (#39).
- RF-BIB-04 — «Editar recursos», solo donde el actor puede editar el módulo, abre su configuración en la sección «Bibliografía»; al guardar, la Biblioteca se actualiza. La Biblioteca no tiene edición propia (#39).
- RF-BIB-05 — Solo enlaces externos, sin ficheros subidos (Q42 de #1). La Biblioteca sale sin categorías, que quedan pendientes sin priorizar; el año va en el texto libre «fuente» (#39).
- RF-BIB-06 — Con «Todos los módulos» solo aparecen los módulos con recursos. Quien puede editar un módulo sin recursos lo encuentra en el filtro por módulo, con «Sin recursos todavía.» y «Editar recursos» (#39).

## Criterios de aceptación

- CA-BIB-01 — Dado un residente R1, cuando abre la Biblioteca, entonces ve las 4 referencias del piloto (WSES 2020 ×3, Bolonia 2017) y ninguna de módulos que no puede ver.
- CA-BIB-02 — Dado el buscador «Bolonia», entonces solo aparece esa referencia.
- CA-BIB-03 — Dado un enlace `http://`, cuando se guarda, entonces 422.
- CA-BIB-04 — Dado un residente, cuando pide recursos de un módulo no asignado o en borrador, entonces no aparecen en el listado y por su identificador responde 404 (#39).
- CA-BIB-05 — Dado un tutor, cuando abre la Biblioteca, entonces ve los recursos de los módulos de sus itinerarios, con los borradores marcados, y ninguno de otro itinerario (#39).
- CA-BIB-06 — Dado un módulo de otro hospital, cuando se pide por su identificador, entonces 404 y nunca aparece en el listado (#39).
- CA-BIB-07 — Dado un administrador de plataforma en consulta, cuando abre la Biblioteca, entonces ve los recursos como el administrador y no hay «Editar recursos» (#39).
- CA-BIB-08 — Dado un residente, entonces no ve «Editar recursos» (#39).
- CA-BIB-09 — Dado un móvil de 390 px, entonces la página no tiene desbordamiento horizontal (#39).
- CA-BIB-10 — Dado un residente que empezó un módulo publicado y cambió de curso, entonces ve sus recursos; si el módulo se despublica, deja de verlos (#39).
- CA-BIB-11 — Dado quien puede editar un módulo, cuando pulsa «Editar recursos», entonces se abre su configuración en «Bibliografía» y, al guardar, la Biblioteca muestra el cambio; en un módulo sin recursos se llega por el filtro por módulo (#39).
- CA-BIB-12 — Dado cualquier rol del hospital, cuando pulsa «Biblioteca» en el menú, entonces llega a la página con el filtro por módulo y el buscador, y cada recurso es un enlace externo (#39).
- CA-BIB-13 — Dado `requisites.md`, entonces M11 no tiene [PENDIENTE]; M11 y §5, punto 6, dicen «solo enlaces» con las categorías pendientes sin priorizar (punto 6 «resuelto (Q42 de #1)»), y §6 registra esa decisión con fecha, módulo y autor (#39).

## Decisiones

| Fecha | Decisión | Quién |
| --- | --- | --- |
| 2026-12-30 | La Biblioteca admite solo enlaces (Q42 de #1) | Responsable del proyecto |
| 2027-01-01 | La Biblioteca sale sin categorías, que quedan pendientes sin priorizar; el año va en el texto libre «fuente» | Arquitecto (#39) |

## Fuera de alcance

Ficheros subidos, categorías (pendientes sin priorizar), recursos fuera de un módulo, las «otras actividades» del módulo e indicadores de los paneles de Inicio.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2027-01-01 — Visibilidad por rol, edición desde la configuración del módulo y cierre del [PENDIENTE] de ficheros y categorías: RF-BIB-01..06, CA-BIB-04..13 (#39)

# AERIS · Análisis de requisitos

> Documento de análisis previo a la construcción desde cero de AERIS.
> Fuentes analizadas:
> - `aeris.md` (guía funcional y técnica del cliente, generada con ChatGPT; transformación a Markdown del documento original).
> - `Guia_modulos_AERIS.md` (definición funcional de módulos).
> - `diseño/` (11 capturas de la aplicación de referencia, vista de administrador).
> - `original/` (HTML guardado de la app de referencia: estructura, textos, formulario «Configurar módulo» y hoja de estilos).
>
> Cuando una fuente no define un comportamiento, se indica como **[PENDIENTE]** en lugar de suponer una regla.

---

## 1. Visión global

**AERIS** (*Advanced Education for Residents in Surgery*) es el campus digital de docencia, práctica y seguimiento de los residentes del **Servicio de Cirugía General y del Aparato Digestivo del Hospital Universitario de Valme (Sevilla)**. Acompaña al residente durante los cinco años de residencia (R1–R5) con la metáfora de las «horas de vuelo» de un piloto: práctica acumulada.

El producto cubre cuatro necesidades:

1. **Estudiar**: recorrer bancos de preguntas comentadas por módulo, con bibliografía asociada.
2. **Practicar**: simulacros de examen y casos clínicos sin que los resultados perjudiquen al residente.
3. **Hacer seguimiento**: que el tutor sepa si cada residente ha trabajado el temario y va al ritmo previsto del trimestre.
4. **Reconocer actividad académica**: registro y validación de logros (publicaciones, congresos, cursos…) y un ranking anual basado en un baremo editable.

### 1.1 Principios rectores (no negociables)

| # | Principio | Consecuencia técnica |
|---|-----------|----------------------|
| P1 | **El estudio cuenta por lo realizado, no por los aciertos.** | El avance = nº de preguntas distintas confirmadas / total del banco. Fallar cuenta igual que acertar. |
| P2 | **La práctica es privada del residente.** | Respuestas elegidas, aciertos/fallos, marcas personales, notas de simulacros y decisiones de casos **nunca** se exponen a tutores ni administradores (tampoco vía API). |
| P3 | **El examen presencial queda fuera de AERIS.** | No hay módulo de evaluación sumativa. |
| P4 | **Permisos por perfil, validados también en servidor.** | Cada operación de la API comprueba rol y estado del perfil. |
| P5 | **Sin datos identificativos de pacientes.** | Avisos en subida de imágenes y justificantes; no se admite DICOM; se eliminan metadatos. |
| P6 | **Plazos en hora de Madrid (Europe/Madrid).** | Todas las fechas de inicio/límite y cálculos de ritmo usan esa zona. |

### 1.2 Perfiles de usuario

| Perfil | Capacidades |
|--------|-------------|
| **Residente** | Ve los módulos asignados, estudia, hace simulacros y casos, consulta *Mi progreso*, registra logros, consulta ranking (anonimizado). |
| **Tutor** | Crea/configura módulos, mantiene bancos, casos y bibliografía, consulta el seguimiento del grupo, valida logros, ve el ranking por alias. Sin acceso a la práctica privada. |
| **Administrador** | Todo lo del tutor + gestión de perfiles y edición del baremo anual (+ descarga de código en la app original). **Exactamente dos administradores** (Alberto y Manuel). Ninguno puede suspender al otro ni crear un tercero. No participan en el ranking. |

Estados de perfil: **pendiente** → **activo** / **rechazado**; **activo** ↔ **suspendido (inactivo)**. Un perfil pendiente o suspendido no accede a contenidos.

### 1.3 Contenido inicial (seed)

| Módulo | Cursos | Contenido | Estado |
|--------|--------|-----------|--------|
| Urgencias básico | R1 | Apendicitis, colecistitis, obstrucción intestinal, diverticulitis | **Publicado (piloto)** |
| Urgencias avanzado | R2–R5 | Abdomen complejo, complicaciones posoperatorias | Borrador |
| ATLS y trauma | R4–R5 | Evaluación inicial, trauma abdominal | Borrador |
| Hepatobiliopancreática | R3–R5 | Hígado, vía biliar, páncreas | Borrador |
| Cirugía colorrectal | R3–R5 | Colon, recto, proctología | Borrador |
| Tracto digestivo superior | R3–R5 | Patología esofagogástrica y duodenal | Borrador |
| Cirugía endocrina | R2–R5 | Tiroides, paratiroides, suprarrenales | Borrador |

El piloto incluye **12 preguntas** (3 por tema), **4 referencias bibliográficas** (WSES 2020 ×3, Guías de Bolonia 2017) y **2 casos clínicos ficticios** (dolor en hipocondrio derecho, dolor en fosa ilíaca izquierda), pendientes de revisión docente. El banco objetivo por trimestre ronda las **300 preguntas**.

### 1.4 Arquitectura de referencia (app original)

- Frontend React + **Vinext** (Next sobre Vite), servidor en **Cloudflare Worker**, base **D1** (SQLite) con **Drizzle**, almacén privado **R2** para imágenes y justificantes.
- Alojada en `*.chatgpt.site`: la autenticación y la invitación de usuarios dependen de cuentas de ChatGPT y de la función «Compartir» del alojamiento.
- Tablas: `profiles`, `second_admin`, `courses` (módulos + preguntas), `progress` (confirmación por usuario/módulo/pregunta), `cursors` (posición), `attempts` (simulacros), `clinical`, `clinical_answers`, `achievements`, `rubrics` (baremo por año).

> **Implicación para la reconstrucción:** al salir del alojamiento de ChatGPT hay que sustituir la identidad y el control de acceso por un sistema propio (ver módulo 2 y §5). La «descarga del código» deja de tener sentido funcional (el código vivirá en un repositorio).

### 1.5 Sistema visual observado

- Tipografías: **Lora** (serif, títulos) e **Inter** (texto).
- Paleta: tinta `#122f45`, navegación `#112f45`, teal primario `#086f69`, oro (acento) `#ab813b`, rojo error `#a03e35`, fondo `#f6f8f9`, líneas `#dce3e6`, texto `#344b5d`, gris `#607384`, verde pálido `#eaf4f1`.
- Layout: barra lateral fija (logo, secciones agrupadas, usuario abajo con menú desplegable) + cabecera con migas de pan, botón «Vista de residente» y campana de notificaciones.
- Portadas de módulo: 6 ilustraciones anatómicas tipo grabado (intestino, instrumental, tórax, hígado, colon, estómago) sobre fondos de color.
- Componentes: tarjetas, pestañas con contador, buscador, conmutador tarjetas/lista, insignias de estado, diálogos modales, estados vacíos con icono, avisos (banda ámbar), toasts.
- Responsive con varios puntos de corte (940 px cambia a menú móvil desde cabecera); soporte `prefers-reduced-motion`.

---

## 2. Requisitos transversales (no funcionales)

| ID | Requisito |
|----|-----------|
| NF-01 | **Autorización en servidor** en cada operación (rol + estado activo + pertenencia de los datos). |
| NF-02 | **Privacidad por diseño**: los endpoints docentes no devuelven nunca respuestas, aciertos, marcas, notas de simulacro ni decisiones de casos. Aplica también a administradores. |
| NF-03 | **Zona horaria Europe/Madrid** para plazos, cálculos de ritmo y año natural. |
| NF-04 | **Mobile-first**: el estudio debe funcionar bien en móvil (incluido zoom de imágenes). |
| NF-05 | **Persistencia inmediata** del estudio y de los simulacros (cada respuesta guardada; reanudación exacta). |
| NF-06 | **Almacenamiento privado de ficheros**: imágenes y justificantes accesibles solo a usuarios autorizados (URLs firmadas o proxy autenticado). |
| NF-07 | **Tratamiento de imágenes**: JPG/PNG/WebP, entrada ≤ 12 MB, salida ≤ 8 MB y ≤ 2.560 px por lado, eliminación de metadatos; DICOM rechazado. |
| NF-08 | **Versionado de contenido**: preguntas y casos versionados para que intentos y decisiones conserven la versión con que se generaron. |
| NF-09 | **Idioma**: interfaz en español. |
| NF-10 | **Accesibilidad**: etiquetas ARIA, foco en diálogos, movimiento reducido. |
| NF-11 | **Sin indexación**: `noindex, nofollow`; el campus es privado. |
| NF-12 | **Pruebas automáticas** que cubran, como mínimo, los escenarios de aceptación de §4. |
| NF-13 | **Copias de seguridad** de base de datos y ficheros **[PENDIENTE de definir política]**. |

---

## 3. Módulos

### M01 · Portada pública e identidad

Página de entrada pública que presenta AERIS y el Servicio.

- Cabecera con logo AERIS, enlace «Quiénes somos» y botón **Acceder**.
- *Hero*: antetítulo «Campus docente · Valme», titular «Formación quirúrgica para residentes», subtítulo, fotografía de quirófano.
- Botón contextual según la sesión: **Entrar al campus** (perfil activo), **Crear mi perfil** (cuenta autenticada sin perfil), o estado de solicitud pendiente. Línea de estado «Sesión iniciada · {rol}».
- Sección **Quiénes somos** con texto del Servicio y logo del Área de Gestión Sanitaria Sur de Sevilla / H. U. de Valme.
- Aviso de que el campus privado requiere cuenta autorizada.
- Navegación adaptable a móvil.

### M02 · Autenticación, solicitud de perfil y control de acceso

Vincula una identidad autenticada con un perfil de AERIS.

- **Autenticación** de cada usuario con su propia cuenta y correo verificado. En la app original lo resolvía ChatGPT; **en la reconstrucción hay que elegir proveedor** (p. ej. magic link por email, Google/Microsoft, SSO del SAS) **[PENDIENTE]**.
- **Invitación / lista blanca**: en la original, solo los visitantes invitados en «Compartir» podían llegar a la web. Se necesita un mecanismo equivalente (invitaciones por email o dominio permitido) **[PENDIENTE]**.
- **Solicitud de perfil**: el usuario elige **alias**, rol solicitado (**tutor** o **residente**) y, si es residente, **año R1–R5** y opcionalmente **fecha de incorporación**.
- **Promoción automática de curso**: con fecha de incorporación, el curso sube en cada aniversario hasta R5.
- Las dos cuentas de administrador se reservan por correo (la segunda vía `second_admin`); al primer acceso con ese correo verificado se vinculan automáticamente.
- Una cuenta pendiente, rechazada o suspendida **no abre contenidos**.
- **Baja completa** = suspender el perfil + retirar el permiso de acceso (invitación).
- El **alias** es el identificador mostrado en vistas compartidas (seguimiento, ranking para tutores).

### M03 · Navegación y layout del campus

Estructura común de la aplicación autenticada.

- **Barra lateral** con secciones según perfil:

| Sección | Residente | Tutor / Administrador |
|---------|-----------|-----------------------|
| — | Inicio | Inicio |
| Campus | Módulos, Simulacros, Biblioteca | Módulos, Banco de preguntas, Biblioteca |
| Formación | Mi progreso, Logros, Ranking anual | — |
| Tutoría | — | Seguimiento, Logros (validación), Ranking anual |
| Administración | — | Perfiles (solo administradores) |

- Pie de la barra lateral: avatar, nombre/alias y rol, con menú desplegable (Mi perfil, cerrar sesión).
- **Cabecera**: migas de pan («Campus docente › Sección»), botón **Vista de residente** (tutor/admin) y **campana de notificaciones**.
- En móvil la barra lateral se abre desde un botón de menú en la cabecera.
- Pie de página: «Cirugía General y del Aparato Digestivo · Hospital Universitario de Valme».
- Las herramientas de administración no deben aparecer (ni ser accesibles) para residentes.
- **Notificaciones**: la campana aparece en el diseño pero ninguna fuente define qué notifica **[PENDIENTE]** (candidatos: solicitudes pendientes, logros por validar/devueltos, módulo asignado, plazos próximos).

### M04 · Catálogo de módulos

Punto de partida del estudio y de la gestión docente.

- Título «Módulos formativos». Pestañas **Todos / Publicados / Borradores** con contador (solo tutor/admin; el residente ve únicamente sus módulos asignados y publicados).
- **Buscador** de módulos y conmutador **tarjetas / lista**.
- **Tarjeta**: portada, insignia de estado (Publicado / Borrador), nombre, cursos destinatarios (R1 · R2…), nº de preguntas; acciones docentes «Banco de preguntas» y engranaje de configuración.
- Botón **Crear módulo** (tutor/admin): el módulo nace como **borrador**.
- Para el residente, la tarjeta da acceso a la **ficha del módulo** (M06).
- Estados funcionales: **borrador**, **publicado** y, cuando proceda, **cerrado / fuera de plazo**.

### M05 · Configuración de módulo (creación y edición)

Diálogo «Configurar módulo» para tutores y administradores.

| Campo | Reglas |
|-------|--------|
| Nombre | Obligatorio, máx. 90 caracteres (ej. «Urgencias básico · Primer trimestre»). |
| Portada | Selección entre 6 ilustraciones predefinidas. |
| Descripción | Máx. 1.500 caracteres. |
| Temario trimestral | Un tema por línea, máx. 15.000 caracteres. Alimenta los temas del banco y los filtros. |
| Asignación | Cursos R1–R5 (multiselección) y, opcionalmente, **residentes concretos**. |
| Calendario | Fecha de **inicio** y **fecha límite** (límite ≥ inicio). Pueden quedar abiertas. Hora de Madrid. |
| Estudio obligatorio | Casilla. Determina si cuenta para seguimiento y ranking. |
| Permitir simulacros | Casilla. |
| Otras actividades | Enlaces a actividades docentes externas («Añadir actividad»). |
| Bibliografía | Lista de recursos: título (obligatorio), fuente, enlace HTTPS (obligatorio). Añadir/quitar. |
| Publicar para residentes asignados | Casilla. **Publicar exige ≥ 1 pregunta y ≥ 1 destinatario.** |
| Mostrar aviso de contenido piloto | Casilla; muestra la banda «Banco piloto pendiente de revisión docente». |

Reglas adicionales:
- Se recomienda **un módulo por trimestre** y mantener estable el banco mientras está activo (añadir/quitar preguntas altera el porcentaje).
- Un residente puede seguir repasando tras el plazo o tras cambiar de curso **si empezó el módulo y sigue publicado**.
- Sin borrado ni archivado, duplicado, cierre de convocatoria ni copia del trimestre: para retirar un módulo basta con despublicarlo (Q43 de #1).

### M06 · Ficha del módulo (vista del residente)

Entrada del residente a un módulo asignado.

- Cabecera con portada, nombre, descripción, temario, cursos y calendario (inicio/límite).
- Aviso de contenido piloto si está activo.
- Elección de actividad: **Continuar con el estudio** (M07), **Generar examen / simulacro** (M08, si está permitido) y **Casos clínicos** (M09).
- Bibliografía del módulo y otras actividades enlazadas.
- Indicador de avance propio del módulo.

### M07 · Estudio guiado

Recorrido del banco completo del módulo.

- Presentación de una pregunta (tema, enunciado, imagen opcional con **zoom**, opciones A–F).
- El residente selecciona y **confirma**: aparece la solución, el **comentario explicativo** y la **referencia/enlace**.
- **Mapa numerado** de preguntas que distingue actual / pendiente / contestada (y, solo para el propio residente, acierto/fallo). Permite saltar a cualquier pregunta y **volver a la primera pendiente**. Filtrable (favoritas, dudosas, falladas…).
- **Marcas personales**: favorita y dudosa.
- **Persistencia**: una realización por pregunta (la primera confirmación cuenta; repetir no suma), última posición (*cursor*) y marcas. Al volver, se reanuda donde se quedó.
- Revisar una pregunta ya confirmada muestra la respuesta y explicación guardadas.
- Cada confirmación registra la **fecha**, que determina el año al que imputa puntos de estudio.
- Caso de aceptación: fallar, salir y volver → el contador avanza una sola vez, se conserva la posición y la imagen se puede ampliar (en móvil).
- Solo estudia quien ve el módulo como residente; puede seguir tras la fecha límite.
- Una pregunta retirada no se ofrece y sale del total. Si se edita antes de confirmarla, se vuelve a cargar.
- Al confirmar la última pendiente, el módulo queda completado.

### M08 · Simulacros

Exámenes de práctica repetibles y privados.

- **Configuración**: nº de preguntas, filtros por tema y por estado (todas, contestadas, falladas, favoritas, dudosas, incluidas las no estudiadas), mezclar opciones de respuesta, tiempo máximo en minutos (**0 = sin límite**).
- Disponibles desde el primer día si el módulo permite simulacros.
- **Durante el intento**: navegar, cambiar respuestas o dejarlas en blanco; guardado continuo.
- **Temporizador en servidor**: el reloj sigue aunque se cierre la web; si vence con la web cerrada, al volver se corrigen las respuestas guardadas.
- **Corrección** al entregar o al vencer: nota y respuestas con comentarios.
- **Historial**: continuar intentos abiertos y revisar entregados.
- Cada intento guarda una **instantánea de la versión** de las preguntas.
- No modifica el avance obligatorio ni el ranking; nadie más que el titular ve intentos ni notas.
- Nota = aciertos / total del intento × 10, sin penalización (Q4).
- Simula quien puede estudiar el módulo. Si deja de admitir simulacros, los ya creados se continúan y revisan.
- Las preguntas se eligen y ordenan siempre al azar; «Mezclar opciones» afecta solo a las opciones.
- Los filtros de estado usan los datos del estudio guiado.
- Con opciones mezcladas, la revisión las muestra en el orden del banco.

### M09 · Casos clínicos

Actividad voluntaria basada en situaciones clínicas ficticias.

- **Residente**: lee el caso (con imagen opcional), toma **una decisión** y recibe la explicación docente. Se registra una decisión por **versión del caso**; si el caso se actualiza, puede resolverse de nuevo. No da puntos.
- **Docente**: crear y editar casos dentro del módulo, añadir imagen, revisar antes de ofrecerlos. Cada edición genera nueva versión.
- Sin datos identificativos de pacientes.
- Estructura (Q41): una sola decisión entre 2 y 6 opciones, una de referencia, con explicación después; estado borrador o publicado. Publicar o despublicar no crea versión.

### M10 · Banco de preguntas (gestión docente)

Herramienta para crear y mantener las preguntas de cada módulo.

- Selector de módulo, insignia de estado, acceso a **Configurar módulo**, aviso piloto.
- Resumen «N preguntas · M temas»; **Vista previa** de cada pregunta, sin guardar nada (Q38), y **Exportar CSV**.
- Listado numerado (nº · tema, enunciado) con **buscador**, filtro **por tema**, acciones **Editar** y **Eliminar**.
- **Nueva / editar pregunta** (diálogo):

| Campo | Reglas |
|-------|--------|
| Tema | Obligatorio; nombre coherente con el temario para que los filtros agrupen bien. |
| Enunciado | Obligatorio. |
| Imagen opcional | Subida (JPG/PNG/WebP ≤ 12 MB, procesada a ≤ 8 MB y ≤ 2.560 px, sin metadatos) **o** enlace HTTPS a ilustración autorizada. Aviso de anonimización; DICOM no admitido. Previsualización y zoom. |
| Opciones | Selector de 2 a 6; letras consecutivas A–F; todas distintas. |
| Correcta | Exactamente una (radio a la izquierda de cada opción). |
| Comentario explicativo | **Obligatorio**. |
| Referencia bibliográfica | Opcional. |
| Enlace a la fuente | Opcional, HTTPS. |

- **Importar CSV**: plantilla descargable; UTF-8; columnas `Tema, Pregunta, A, B, C, D, E, F, Correcta, Comentario, Referencia, Enlace, Imagen`; cada fila una pregunta; «Correcta» = letra. La importación **añade** filas y **detecta enunciados repetidos**. Debe informar de errores por fila.
- **Exportar CSV** con el mismo formato.
- Editar una pregunta genera **nueva versión** (preserva intentos previos). La edición no invalida la realización del residente (Q5).

### M11 · Biblioteca

Repositorio de lecturas y guías de cada módulo.

- Página «Biblioteca · Guías y lecturas de cada módulo» con filtro **por módulo** y **buscador** de recursos.
- Recursos agrupados por módulo: título (enlace), fuente/año, icono de enlace externo.
- Botón **Editar recursos** (tutor/admin) que abre la sección de bibliografía de la configuración del módulo.
- El residente solo ve los recursos de sus módulos.
- Las explicaciones de las preguntas pueden remitir a una fuente.
- Solo enlaces externos (Q42 de #1); categorías pendientes sin priorizar.

### M12 · Mi progreso (residente)

Vista privada del cumplimiento propio.

- Por cada módulo asignado: porcentaje de avance, preguntas hechas y pendientes, fechas de inicio/límite y estado (al día / con retraso / fuera de plazo / completado).
- Acceso directo para retomar el módulo (primera pendiente).
- Acceso al historial personal de simulacros y sus respuestas comentadas.
- Mostrar claramente periodo y asignación de cada avance.

### M13 · Seguimiento docente (tutoría)

Panel del tutor/administrador para verificar el trabajo del grupo.

- Texto guía: «El cumplimiento se mide por preguntas realizadas, independientemente de los aciertos».
- Filtros: **módulo**, **residente**, **solo retrasos**.
- Fila por residente-módulo: **alias, curso, módulo, plazo, preguntas hechas y pendientes, porcentaje, estado**.
- **Cálculo del ritmo** (con ambas fechas configuradas):
  `previstas = floor(total × (hoy − inicio) / (límite − inicio))`, acotado a [0, total].
  - **Al día**: hechas ≥ previstas.
  - **Con retraso**: hechas < previstas (mostrar cuántas faltan para el ritmo y para completar).
  - **Fuera de plazo**: pasada la fecha límite sin completar.
  - **Completado**: 100 %.
- Estado vacío: «Sin residentes activos — el seguimiento aparece cuando un residente aprobado tiene un módulo asignado».
- Excluye opciones elegidas, fallos, marcas, decisiones de casos y notas de simulacros (también para administradores).
- Recomendación de la guía: guardar **fecha de finalización** para distinguir completado en plazo / tarde.
- **[PENDIENTE]**: métricas adicionales, exportación (CSV/PDF), vista histórica de trimestres cerrados.

### M14 · Logros (residente)

Registro de méritos académicos por año natural.

- Botón **Registrar logro**: **categoría** (publicación, trabajo de investigación, comunicación a congreso, curso certificado, sesión clínica, otro mérito), **título**, **fecha de realización**, descripción o referencia opcional, **justificante** PDF o imagen ≤ 8 MB (aviso: sin datos de pacientes ni identificadores innecesarios).
- Listado propio por año con estado: **pendiente / validado / devuelto** (con comentario del revisor).
- El año de imputación lo marca la **fecha de realización**.
- **[PENDIENTE]**: si un logro devuelto puede corregirse y reenviarse, y si un pendiente puede editarse o borrarse.

### M15 · Validación de logros (tutoría)

- Página «Validación de logros», selector de **año**, pestañas **Todos / Pendientes / Validados / Devueltos** (con contadores) y **buscador**.
- Cada registro muestra residente (alias), categoría, título, fecha, descripción y acceso al **justificante** (privado: solo titular y equipo docente).
- Acciones: **Validar** o **Devolver con comentario**.
- Solo los validados puntúan; validar dos veces no suma dos veces.
- Estado vacío: «Todavía no hay logros en {año}».

### M16 · Ranking anual y baremo

- Página «Ranking anual»: selector de **año**, bloque «Progreso de {año}» con la clasificación y bloque «Baremo de {año}».
- **Puntuación** = estudio obligatorio (proporcional al avance) + Σ logros validados × peso de su categoría.
- **Baremo inicial**: estudio (banco completo) 20 · publicación 15 · investigación 10 · comunicación 8 · curso 5 · sesión clínica 3 · otro mérito 2.
- Ejemplo de referencia: 225/300 preguntas → 15 pt; + 2 sesiones (6) + 1 curso (5) + 1 comunicación (8) = **34 pt**.
- Cada respuesta aporta en el año en que se confirmó. Simulacros, aciertos y casos **no** puntúan.
- **Visibilidad**: el residente ve su fila como «Tú» y las demás como «Residente»; tutores y administradores ven alias y desglose. Empates comparten posición. Solo perfiles activos; los administradores no aparecen.
- **Editar baremo** (solo administradores): pesos por año; al cambiar, se recalcula el año elegido.
- Estado vacío: «Sin residentes en la clasificación».
- **[PENDIENTE]**: con varios módulos obligatorios en el año, ¿los 20 puntos se reparten entre todos los bancos (avance global) o son 20 por módulo? La guía dice que «el resultado depende del número de módulos obligatorios asignados», lo que favorece la primera interpretación, pero debe confirmarse.

### M17 · Administración de perfiles

Área exclusiva de administradores.

- Página «Gestión de perfiles» con aviso de proceso de invitación, botón **Actualizar**, pestañas **Todos / Pendientes / Activos / Inactivos** y **buscador**.
- Fila: nombre/alias («(tú)» para el propio), correo, fecha de alta, rol, estado.
- Acciones: **aprobar**, **rechazar**, **suspender**, **reactivar**; comprobar correo, rol solicitado y curso. **[PENDIENTE]**: si el administrador puede corregir rol, curso o fecha de incorporación.
- Restricciones: no se puede suspender al otro administrador ni crear un tercero.

### M18 · Mi perfil

- Consulta de los datos de la cuenta (correo, rol, curso, fecha de incorporación).
- Cambio de **alias**.
- (App original) **Descargar código** para administradores → en la reconstrucción se sustituye por el repositorio; **no se recomienda replicarlo**.

### M19 · Vista de residente (modo prueba docente)

- Botón **Vista de residente** en la cabecera para tutores/administradores; **Volver a tutoría** para salir.
- Muestra la experiencia del residente (módulos, estudio, simulacros, casos) usando la **actividad de la propia cuenta**.
- No suplanta a otros usuarios y su actividad **no entra** en el ranking ni en el seguimiento.
- El equipo docente comprueba las preguntas con la vista previa del banco (Q38).

### M20 · Motor de reglas y cálculos (backend)

Núcleo de dominio compartido por los módulos anteriores.

- Matriz de permisos por rol y estado.
- Validación de datos (preguntas, módulos, logros, CSV).
- Corrección de simulacros (incluido vencimiento con la web cerrada).
- Cálculo de avance, ritmo previsto y estados de seguimiento.
- Cálculo del ranking anual y recálculo al cambiar el baremo.
- Promoción anual de curso por fecha de incorporación.
- Utilidades de fecha en Europe/Madrid.

### M21 · Ficheros e imágenes

Servicio de almacenamiento privado.

- Subida, procesado (redimensionado, compresión, eliminación de metadatos) y servicio autenticado de imágenes de preguntas y casos.
- Subida y servicio autenticado de justificantes de logros (PDF/imagen ≤ 8 MB).
- Rechazo de DICOM y formatos no admitidos.

---

## 4. Criterios de aceptación clave (de la guía del cliente)

| Prueba | Resultado esperado |
|--------|--------------------|
| Acceso | Las dos cuentas administran el campus. Una solicitud pendiente y una cuenta suspendida quedan fuera. |
| Estudio en móvil | Fallar, salir y volver: el contador avanza una sola vez, se conserva la posición y se puede ampliar la imagen. |
| Simulacro | La solución aparece al entregar. El resultado solo figura en la cuenta del residente y no modifica el ranking. |
| Méritos | Devolver un registro no suma puntos. Validarlo una vez añade el valor previsto para el año de la actividad. |
| Seguimiento | Con 300 preguntas a mitad de plazo, 120 hechas = 40 % «Con retraso» (faltan 30 para el ritmo); revisar o simular no suma; 30 nuevas = 50 % al día; tras el cierre con 275 → «Fuera de plazo» hasta completar. |
| Ranking | 225/300 + 2 sesiones + 1 curso + 1 comunicación = 34 pt; más aciertos o más simulacros no cambian la cifra. |
| Privacidad | Ningún endpoint docente/administrativo expone respuestas, fallos, marcas, decisiones de casos ni notas de simulacro. |

---

## 5. Cuestiones abiertas a validar con el cliente

1. **Autenticación e invitaciones** fuera de ChatGPT: proveedor de identidad y forma de autorizar a nuevos usuarios.
2. **Notificaciones** (campana): qué eventos y por qué canal (in-app, email).
3. **Ranking con varios módulos obligatorios**: reparto de los 20 puntos de estudio.
4. **Nota de los simulacros**: escala y penalización.
5. **Estructura de los casos clínicos** y su ciclo de publicación.
6. **Biblioteca**: resuelto (Q42 de #1): solo enlaces; categorías pendientes sin priorizar.
7. **Ciclo de vida del módulo**: resuelto (Q43 de #1): basta con despublicar.
8. **Edición de preguntas ya respondidas**: efecto sobre el avance de los residentes.
9. **Seguimiento**: métricas extra, exportaciones, histórico.
10. **Logros devueltos**: corrección y reenvío.
11. **Edición de perfiles por administradores** (rol, curso, fecha de incorporación) y gestión de rechazados.
12. **Copias de seguridad, conservación de datos y RGPD** (datos de residentes; justificantes).
13. **Multi-hospital**: la guía menciona llevar AERIS a otros hospitales (2026–2031); decidir si el modelo de datos debe ser multi-tenant desde el inicio.
14. **Alias vs. nombre real**: el listado de perfiles muestra nombre real; confirmar dónde se usa cada uno.

---

## 6. Registro de decisiones

| Fecha | Decisión | Afecta a | Decidido por |
|-------|----------|----------|--------------|
| 2026-12-29 | Al solicitar el perfil, el residente indica su **curso actual** y la fecha de incorporación es opcional. `membership.course` guarda el curso equivalente en la fecha de incorporación; si la fecha implica más aniversarios que los posibles para ese curso, se rechaza. | M02 (`specs/auth`, RF-AUT-13) | Arquitecto (#11) |
| 2026-12-29 | El proxy inverso de producción es el nginx instalado en el host. La app publica su puerto solo en `127.0.0.1`; el número se configura con `HOST_PORT` (3000 por defecto). | Despliegue (Q-F de `specs/plataforma/design.md`) | Responsable del proyecto |
| 2026-12-29 | Los cursos son los años de residencia (R1, R2…) y «campus» es el hospital (Q28, Q29). El modelo es Hospital → Itinerario → Curso; se carga solo «Cirugía General y Digestiva» con R1–R5, con sitio para otras especialidades (Q32). Los itinerarios y cursos los crea el administrador del hospital; la pantalla, más adelante (Q35). | `specs/courses` (#13) | Responsable del proyecto |
| 2026-12-29 | Se puede ser residente en un curso y tutor en otro; un administrador puede además ser tutor, pero no residente (Q30). Un residente está en un solo curso por itinerario y puede estar en varios itinerarios u hospitales; un módulo de otro año se le asigna directamente (Q34). | `specs/courses`, M02 (#13) | Responsable del proyecto |
| 2026-12-29 | El tutor ve seguimiento, logros y ranking de los residentes de sus cursos y edita los módulos y preguntas de sus itinerarios; la práctica privada no la ve nadie (Q31). Hay un ranking y un baremo por itinerario, con todos sus años (Q33). | `specs/rules-engine`, `tracking`, `achievements`, `ranking` (#13) | Responsable del proyecto |
| 2026-12-29 | La invitación fija rol y cursos: el administrador invita a tutores y residentes; el tutor, solo a residentes de sus cursos; el invitado no elige. Quien acepta la de un tutor queda aprobado y no se admiten registros sin invitación (Q23). El tutor ve y retira solo sus invitaciones sin usar y el invitado recibe un aviso por correo (Q26, Q27; en la pieza de invitaciones). Sustituye la solicitud de perfil, la cola de aprobación y el rechazo, y la decisión anterior sobre el curso actual indicado por el residente. | M02, `specs/courses`, `specs/auth` (#13) | Responsable del proyecto |
| 2026-12-29 | Las invitaciones del administrador también aprueban al aceptarlas. | `specs/courses` (#13) | Arquitecto |
| 2026-12-29 | Al migrar se borran las solicitudes pendientes y rechazadas, se retiran las invitaciones antiguas y los tutores antiguos quedan sin inscripciones. Un residente sin fecha de incorporación no avanza de curso. Quien pasa a ser residente de un curso que tutoriza deja de tener alcance sobre los datos de ese curso. | `specs/courses`, `specs/rules-engine` (#13) | Arquitecto |
| 2026-12 | Mínimo un administrador activo por hospital (sustituye «exactamente dos»): un administrador puede suspender a otro mientras quede uno activo; los administradores siguen fuera del ranking (Q11). | M17, `specs/hospitals` (#2) | Responsable del proyecto |
| 2026-12-30 | Fin del piloto: AERIS pasa a modo producción. | Alcance (#18) | Responsable del proyecto |
| 2026-12-30 | Lo que quedó fuera del primer alcance (campana, ficheros en la Biblioteca, histórico de trimestres y exportación de datos propios) pasa a pendiente sin priorizar. | Alcance (#18) | Arquitecto |
| 2026-12-30 | SSO con Google y LinkedIn, ampliable a más proveedores, además del enlace por correo. De Q1 solo cambia el «SSO más adelante». | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | No se restringen correos: el acceso depende de la invitación. No hay registro público. | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | Al invitar se crea el usuario y quien invita le asigna el alias; nombre, apellidos y alias se completan en el primer acceso y se pueden modificar. | M02, M17, M18 (#18) | Responsable del proyecto |
| 2026-12-30 | Las invitaciones se hacen desde el panel de cada curso, donde se consultan las pendientes, las aceptadas y los alumnos del curso. | `specs/courses` (#18) | Responsable del proyecto |
| 2026-12-30 | Página de condiciones en HTML. | M02 (#18) | Responsable del proyecto |
| 2026-12-30 | Las copias de seguridad no son prioritarias por ahora. | NF-13 (#18) | Responsable del proyecto |
| 2026-12-30 | El administrador de plataforma consulta en solo lectura cualquier hospital activo y ve lo que ve su administrador, incluidos nombres y correos. La práctica privada sigue sin verla nadie. | `specs/hospitals`, `rules-engine`, `auth` (#25) | Responsable del proyecto |
| 2026-12-30 | Se retira la «Vista de residente»: cada persona ve lo que corresponde a sus roles. | M19, `specs/layout` (#25) | Responsable del proyecto |
| 2026-12-30 | `/` es la portada «Quiénes somos» y el campus empieza en Inicio, con un panel según el rol mayor (plataforma, administrador del hospital, tutor, residente). | M01, M03 (#25) | Responsable del proyecto |
| 2026-12-30 | Se guarda la fecha de último acceso. | Paneles de inicio, RGPD (#25) | Responsable del proyecto |
| 2026-12-30 | El menú lateral suma las opciones de todos los roles y el selector de hospital está arriba a la derecha. | M03, `specs/layout` (#25) | Responsable del proyecto |
| 2026-12-30 | Listado y orden por olas: Ficheros y Módulos; Banco de preguntas y Biblioteca; Estudio guiado y Casos; Simulacros y Seguimiento; Ranking. Logros, en cualquier momento tras la ola 1 (Q36). | `specs/plataforma/lines.md` (#31) | Responsable del proyecto |
| 2026-12-30 | El estudio guiado y los simulacros van en dos piezas seguidas (Q37). | `specs/plataforma/lines.md` (#31) | Responsable del proyecto |
| 2026-12-30 | El tutor prueba el contenido con una vista previa de cada pregunta y caso, que no guarda nada; sustituye a la «vista de residente» (Q38). | M19, banco de preguntas y casos (#31) | Responsable del proyecto |
| 2026-12-30 | El contenido inicial de producción lo crea el equipo docente desde la web (Q39). | `specs/modules` (#31) | Responsable del proyecto |
| 2026-12-30 | Sin tope de 100 preguntas en los simulacros; se puede elegir todo el banco (Q40). | Simulacros (#31) | Responsable del proyecto |
| 2026-12-30 | Un caso es una sola decisión entre 2 y 6 opciones, con explicación después, y estado borrador o publicado (Q41). | Casos clínicos (#31) | Responsable del proyecto |
| 2026-12-30 | La Biblioteca admite solo enlaces (Q42). | Biblioteca (#31) | Responsable del proyecto |
| 2026-12-30 | Basta con despublicar un módulo (Q43). | M05, `specs/modules` (#31) | Responsable del proyecto |
| 2026-12-30 | Las copias de seguridad no se adelantan; quedan en un issue sin etiqueta (Q44). | NF-13 (#31) | Responsable del proyecto |
| 2027-01-01 | La Biblioteca sale sin categorías, que quedan pendientes sin priorizar; el año va en el texto libre «fuente». | Biblioteca (#39) | Arquitecto |

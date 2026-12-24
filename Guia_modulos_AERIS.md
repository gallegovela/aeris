# AERIS · Guía funcional de módulos

**Documento de definición funcional**  
Referencia para organizar, diseñar y validar el campus de formación quirúrgica de residentes.

## 1. Propósito y principios

AERIS es el espacio digital de docencia, práctica y seguimiento de la residencia de Cirugía General y del Aparato Digestivo. Esta guía convierte la web de referencia y la guía funcional y técnica entregada por el cliente en una definición de los módulos del producto.

El sistema debe preservar tres principios: el progreso de estudio se calcula por actividad completada; las respuestas y notas de práctica son privadas para cada residente; el examen presencial se prepara y evalúa fuera de la plataforma. Los módulos y permisos se muestran según el perfil activo.

## 2. Perfiles de usuario

| Perfil | Capacidades principales |
| --- | --- |
| Residente | Consulta módulos asignados, estudia, realiza simulacros y casos, revisa su progreso y registra logros. |
| Tutor | Prepara módulos y contenidos, consulta avance del grupo y revisa logros. No consulta respuestas ni notas privadas de práctica. |
| Administrador | Capacidades docentes y de tutoría, más gestión de perfiles, baremo anual y descarga del código. Hay dos administradores autorizados. |

La navegación adapta sus opciones a estos perfiles. Las herramientas de administración no deben aparecer para residentes.

## 3. Módulos funcionales

### 3.1 Portada e identidad

Presenta AERIS, el Servicio de Cirugía de Valme y el propósito docente. Incluye acceso al campus y, cuando corresponda, la solicitud para crear un perfil. Debe orientar a usuarios nuevos y explicar que el campus privado requiere una cuenta autorizada.

**Elementos:** identidad visual de AERIS; información del Servicio; acciones de acceso/solicitud; navegación adaptable a móvil.

### 3.2 Acceso, perfiles y permisos

Vincula la cuenta autenticada con un perfil autorizado. Una solicitud de residente incluye alias y año (R1–R5); la fecha de incorporación permite calcular la progresión anual. Los administradores pueden aprobar, rechazar, suspender y reactivar perfiles de tutor o residente.

**Reglas:** una solicitud pendiente o perfil suspendido no abre contenidos; el alias se usa en vistas compartidas; cada usuario accede con su propia cuenta; las acciones se autorizan también en servidor. La baja completa requiere retirar el perfil y el permiso de acceso al alojamiento.

### 3.3 Catálogo de módulos

Es la entrada al programa de estudio. Presenta los módulos como tarjetas o lista, con estado, descripción, temario, cursos destinatarios y calendario. El residente consulta los que tiene asignados. Tutores y administradores pueden buscar, configurar y revisar borradores.

**Estados funcionales:** borrador, publicado y, cuando proceda, cerrado o fuera de plazo. El piloto de referencia es **Urgencias básico** (R1); los demás módulos previstos permanecen como borradores. La publicación exige preguntas y destinatarios.

**Configuración docente:** nombre, portada, descripción, temario, cursos, residentes concretos opcionales, fechas de inicio y límite, obligatoriedad del estudio y disponibilidad de simulacros. Las fechas siguen la hora de Madrid. Conviene crear un bloque distinto por trimestre y mantener estable su banco mientras está activo.

### 3.4 Banco de preguntas

Herramienta docente para crear y mantener las preguntas que alimentan el estudio y los simulacros. Cada pregunta debe tener tema y enunciado, opciones, respuesta correcta, explicación/comentario y referencia bibliográfica cuando exista. Puede incluir imagen.

**Funciones:** alta y edición, organización temática, importación de bancos, gestión de imágenes y comprobación del contenido antes de publicar. Las etiquetas temáticas coherentes permiten filtrar y agrupar preguntas. La vista de residente sirve para comprobar el material con la actividad de la propia cuenta.

### 3.5 Estudio del módulo

Recorrido guiado por el banco completo. El residente confirma una respuesta y recibe la solución, explicación y fuente disponible. El mapa numerado permite ir a cualquier pregunta, distinguir pendientes y contestadas y volver a la primera pendiente. Se puede guardar una pregunta como favorita o marcarla como dudosa.

**Persistencia:** se registra una realización por pregunta, la última posición y las marcas personales. Al volver, el estudio se reanuda donde quedó. Revisar una pregunta ya confirmada conserva su respuesta y explicación. La nota de práctica no se muestra al equipo docente ni afecta por sí sola a la clasificación.

### 3.6 Simulacros

Permite generar exámenes de práctica repetibles a partir del banco, desde el primer día y aunque parte del contenido no se haya estudiado. El residente define cantidad, temas/filtros (por ejemplo, contestadas, falladas, favoritas o dudosas), orden aleatorio y, opcionalmente, límite de tiempo.

Durante el intento puede cambiar respuestas o dejarlas en blanco. La corrección y la nota aparecen al entregar o al vencer el plazo. El reloj sigue corriendo si se cierra la web; al regresar se corrigen las respuestas guardadas cuando el plazo ya venció. El historial permite continuar intentos abiertos y revisar intentos entregados con comentarios. Cada intento conserva la versión del banco con que se creó.

**Privacidad:** los intentos, respuestas y notas pertenecen al residente; no alteran el avance del banco obligatorio ni el ranking.

### 3.7 Casos clínicos

Actividad complementaria basada en una situación clínica ficticia, con imagen opcional. El residente toma una decisión y recibe después una explicación docente. Se registra una decisión individual por versión del caso. Es voluntaria y no concede puntos.

Los tutores pueden crear y editar casos, añadir recursos visuales y revisar el contenido antes de ofrecerlo. Las imágenes y los enunciados deben estar libres de datos identificativos de pacientes.

### 3.8 Biblioteca y bibliografía

Reúne referencias y recursos de consulta asociados a los módulos. Da contexto al estudio y permite que la explicación de una pregunta remita a una fuente. Debe permitir al equipo docente mantener referencias sin cambiar código y al residente acceder a ellas desde el módulo correspondiente.

La referencia suministrada menciona bibliografía y recursos; el formato final, tipos de archivo y reglas de acceso deben concretarse durante el diseño detallado.

### 3.9 Mi progreso

Vista privada del residente para entender su actividad obligatoria: preguntas completadas, porcentaje de avance y elementos pendientes. Debe orientar sobre qué retomar y permitir volver al módulo. El cálculo depende de lo realizado, no de acertar o fallar.

El tutor consulta el avance agregado o el estado de trabajo del grupo según módulo, sin acceder a respuestas, aciertos, errores ni notas de simulacros privados. Conviene mostrar claramente el periodo y la asignación a la que corresponde cada avance.

### 3.10 Logros

Registro de méritos académicos por año natural. El residente crea un registro indicando categoría, título y fecha; puede añadir descripción o referencia y adjuntar un justificante en PDF o imagen (máximo 8 MB, sin datos de pacientes ni identificadores innecesarios).

El tutor o administrador valida o devuelve el registro con comentario. Solo los validados suman puntos; pendientes y devueltos no puntúan. El año de imputación lo determina la fecha de realización. Las categorías de referencia son publicación, trabajo de investigación, comunicación a congreso, curso certificado, sesión clínica y otro mérito.

### 3.11 Ranking anual y baremo

Presenta la puntuación del año natural a partir del baremo vigente: estudio obligatorio proporcional al avance y méritos validados. El valor inicial de referencia es: estudio 20 puntos; publicación 15; investigación 10; comunicación 8; curso 5; sesión clínica 3; otro mérito 2. Ambos administradores pueden editar los valores por año; el cambio recalcula el año elegido.

**Visibilidad:** el ranking muestra alias; el residente se identifica como «Tú» y los demás como «Residente». Los empates comparten posición. Solo se incluyen perfiles activos. Aciertos y repeticiones de simulacro no cambian la puntuación. El equipo debe valorar la equivalencia de bancos y oportunidades académicas antes de comparar cursos.

### 3.12 Seguimiento docente

Panel para consultar la actividad del grupo por módulo y destinatarios. Su finalidad es verificar si se está trabajando el temario y si se avanza dentro del trimestre. Debe separar datos de cumplimiento (asignación, avance, fechas) de resultados privados de práctica. Incluye revisión de logros y acceso al ranking por alias.

La guía de referencia no define todos los filtros, métricas ni exportaciones del panel; estos detalles requieren validación con el cliente antes de cerrar diseño.

### 3.13 Administración de perfiles

Área exclusiva de administradores para revisar solicitudes y gestionar perfiles de residente y tutor. Permite aprobar, rechazar, suspender y reactivar, y comprobar correo, curso y estado. No permite suspender al otro administrador ni dar de alta a un tercer administrador.

### 3.14 Mi perfil y vista de residente

Mi perfil permite consultar la cuenta y cambiar el alias. Los administradores disponen también de descarga del código. La vista de residente permite probar un módulo desde la experiencia de usuario, usando la actividad de la propia cuenta; no suplanta a otro usuario ni incorpora las pruebas administrativas al ranking.

### 3.15 Navegación adaptable

La navegación agrupa las áreas en Campus (Módulos, Simulacros/Banco de preguntas según perfil y Biblioteca), Formación (Mi progreso, Logros, Ranking anual), Tutoría (seguimiento de grupo) y Administración (Perfiles y baremo). En móvil se abre desde el botón de menú de cabecera. La composición exacta depende del perfil.

## 4. Catálogo docente inicial

| Módulo | Cursos previstos | Contenido de referencia | Estado |
| --- | --- | --- | --- |
| Urgencias básico | R1 | Apendicitis, colecistitis, obstrucción intestinal y diverticulitis | Piloto publicado |
| Urgencias avanzado | R2–R5 | Abdomen complejo y complicaciones posoperatorias | Borrador |
| ATLS y trauma | R4–R5 | Evaluación inicial y trauma abdominal | Borrador |
| Hepatobiliopancreática | R3–R5 | Hígado, vía biliar y páncreas | Borrador |
| Cirugía colorrectal | R3–R5 | Colon, recto y proctología | Borrador |
| Tracto digestivo superior | R3–R5 | Patología esofagogástrica y duodenal | Borrador |
| Cirugía endocrina | R2–R5 | Tiroides, paratiroides y suprarrenales | Borrador |

El piloto parte de 12 preguntas, cuatro referencias y dos casos ficticios pendientes de revisión docente. Este contenido debe validarse antes de tratarlo como material clínico definitivo.

## 5. Recorrido principal

**Residente:** acceder con perfil aprobado → abrir módulo asignado → estudiar o generar simulacro / resolver caso → revisar Mi progreso → registrar logros → consultar ranking anual.

**Tutor:** acceder → preparar y asignar módulo → completar banco, recursos y casos → probar vista de residente → seguir avance del grupo → revisar y validar logros.

**Administrador:** además de las funciones docentes, gestionar perfiles y baremo anual y descargar el código. Las cuentas administradoras no se tratan como residentes para la clasificación.

## 6. Reglas y decisiones que deben mantenerse

- El avance del estudio mide preguntas realizadas, no aciertos.
- La práctica y sus notas son privadas para el residente.
- El examen presencial queda fuera de AERIS.
- El ranking combina avance obligatorio y méritos validados conforme al baremo anual.
- Publicar exige preguntas y destinatarios; los plazos usan hora de Madrid.
- Los archivos de logros y las imágenes no deben contener información identificable de pacientes.
- El contenido docente del piloto requiere revisión antes de su uso formativo.

## 7. Alcance de esta definición

Esta guía define los módulos a partir de la web guardada y del documento «AERIS. Guía funcional y técnica». Cuando el material no especifica un comportamiento (por ejemplo, filtros completos del seguimiento o formatos admitidos por Biblioteca), se señala como pendiente de definición en vez de asumir una regla. Sirve como base para validar alcance, diseño y criterios de aceptación con el cliente.

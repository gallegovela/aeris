# CLAUDE.md · AERIS

Instrucciones para trabajar en este proyecto. Léelas al empezar cada sesión.

## Contexto

AERIS es el campus de formación de los residentes de Cirugía General y del Aparato Digestivo del H. U. de Valme. **Lo construimos desde cero.** El cliente ya definió cómo funciona: no hay que rediseñar las reglas de negocio, sino implementarlas con fidelidad.

## Fuentes de verdad (por orden de prioridad)

1. **Decisiones registradas** en `requisites.md` §6 «Registro de decisiones». Prevalecen sobre todo lo demás.
2. `requisites.md`: análisis de requisitos, módulos (M01–M21), criterios de aceptación y cuestiones abiertas.
3. `AERIS_Guia_funcional_y_tecnica.docx` y `Guia_modulos_AERIS.md`: definición funcional del cliente.
4. `diseño/`: capturas de referencia visual (vista de administrador).
5. `original/`: HTML guardado de la app de ChatGPT. **Solo como referencia** de textos, campos y estilos. No copiar su arquitectura (dependía del alojamiento de ChatGPT).

No modificar `diseño/`, `original/` ni los documentos del cliente.

## Forma de trabajar

### Ciclo por módulo

Se avanza **módulo a módulo** siguiendo `requisites.md`. Para cada uno:

1. **Revisar** el módulo y sus dependencias en `requisites.md`.
2. **Resolver los [PENDIENTE]** que le afecten: preguntar al usuario antes de implementar. Nunca inventar una regla de negocio que las fuentes no definan.
3. **Proponer un plan breve** (modelo de datos, endpoints, pantallas, pruebas) y esperar el visto bueno antes de escribir código.
4. **Implementar** en un cambio acotado al módulo.
5. **Probar**: pruebas automáticas de las reglas del módulo y de sus criterios de aceptación (`requisites.md` §4).
6. **Actualizar la documentación**: marcar el estado del módulo, registrar las decisiones tomadas y quitar los [PENDIENTE] resueltos.

### Orden previsto de construcción

1. Base: stack, estructura del repositorio, layout, sistema visual (M03, M21).
2. Acceso y perfiles (M02, M17, M18).
3. Módulos y contenido (M04, M05, M10, M11).
4. Experiencia del residente (M06, M07, M08, M09, M19).
5. Seguimiento (M12, M13).
6. Logros y ranking (M14, M15, M16).
7. Portada pública (M01) y notificaciones.

El orden se puede cambiar si el usuario lo pide.

### Decisiones

- Toda decisión que cierre una cuestión abierta se anota en `requisites.md` §6 con la fecha, la decisión y quién la tomó.
- Si al implementar aparece una ambigüedad nueva, se añade como [PENDIENTE] y se pregunta. No se resuelve en silencio.

## Reglas de negocio invariantes

Hay que respetarlas en todo el código y cubrirlas con pruebas:

- **El avance cuenta preguntas confirmadas, no aciertos.** Cada pregunta cuenta una sola vez por residente.
- **La práctica es privada.** Respuestas elegidas, aciertos y fallos, favoritas y dudosas, notas de simulacro y decisiones de casos **nunca** salen hacia tutores ni administradores. Esto se garantiza en el servidor, no solo ocultándolo en la interfaz.
- **Permisos comprobados en el servidor** en cada operación (rol + estado activo + propiedad del dato).
- **Plazos y año natural en Europe/Madrid.**
- **Exactamente dos administradores.** Ninguno suspende al otro ni crea un tercero. Los administradores no entran en el ranking.
- **Los simulacros, los casos y la vista de residente no afectan** al avance obligatorio ni al ranking.
- **Sin datos de pacientes.** Usar solo datos ficticios en seeds, pruebas y ejemplos.

## Convenciones

- **Idioma**
  - Interfaz, documentación y mensajes al usuario: **español**.
  - Código (identificadores, nombres de tablas y columnas): **inglés**.
  - Comentarios del código: español o inglés, de forma coherente dentro de cada archivo.
- **Textos de la interfaz**: reutilizar los textos del cliente que aparecen en las guías y en las capturas (por ejemplo «Entrar al campus», «Vista de residente», «Fuera de plazo»).
- **Diseño**: seguir el sistema visual de `requisites.md` §1.5 (Lora + Inter, paleta teal/tinta/oro, barra lateral, tarjetas). Antes de tocar estilos, definir los colores y las tipografías como variables comunes (*design tokens*) en un único sitio.
- **Simplicidad**: no añadir funcionalidades, dependencias ni abstracciones que no pida un requisito.

## Git

- El proyecto todavía no es un repositorio: inicializarlo al empezar la base técnica.
- Usar una rama por módulo o tarea (`feat/m07-estudio`, `fix/...`).
- Commits en español, con formato *conventional commits* (`feat:`, `fix:`, `docs:`, `test:`…).
- Hacer commit y push **solo cuando el usuario lo pida**.
- No subir secretos (`.env`, credenciales) ni ficheros subidos por los usuarios.

## Stack y comandos

> **[PENDIENTE]** Por decidir con el usuario antes de empezar la base técnica. Cuando se decida, completar esta sección con el stack y los comandos de instalación, desarrollo, pruebas, migraciones y build.

## Comunicación

- Responder en español.
- Al terminar un módulo, resumir qué se ha hecho, qué pruebas pasan y qué queda pendiente.
- Si una prueba falla o un paso se omite, decirlo de forma explícita.

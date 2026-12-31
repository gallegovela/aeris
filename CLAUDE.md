# CLAUDE.md · AERIS

Instrucciones para trabajar en este proyecto. Léelas al empezar cada sesión.

## Contexto

AERIS es el campus de formación de los residentes de Cirugía General y del Aparato Digestivo del H. U. de Valme. **Lo construimos desde cero.** El cliente ya definió cómo funciona: no hay que rediseñar las reglas de negocio, sino implementarlas con fidelidad.

## Modo producción

AERIS está en **producción** (decisión del 2026-12-30); ya no hay piloto.

- Fusionar en `main` despliega, y la aplicación aplica las migraciones al arrancar. No se editan las migraciones ya aplicadas.
- La base de datos aún no contiene datos importantes; se prepara la demo con el cliente.
- **Acceso**: enlace por correo y SSO con Google y LinkedIn, ampliable a más proveedores (diseño y estado en `specs/auth`). Solo entra quien ha sido invitado, con cualquier dirección de correo; no hay registro público.
- **Pendiente**: activar las copias de seguridad (implementadas, sin configurar), activar la CI en las PR y validar el RGPD con el delegado de protección de datos (`specs/plataforma/design.md` §Producción).

## Fuentes de verdad (por orden de prioridad)

1. **Decisiones registradas** en `requisites.md` §6 «Registro de decisiones». Prevalecen sobre todo lo demás.
2. `specs/`: requisitos y diseño vigentes de cada módulo, incluidas sus tablas de decisiones (índice en `specs/README.md`). Si una spec contradice una regla del cliente sin una decisión registrada, se pregunta.
3. `requisites.md`: análisis de requisitos, módulos (M01–M21), criterios de aceptación y cuestiones abiertas.
4. `aeris.md` y `Guia_modulos_AERIS.md`: definición funcional del cliente.
5. `diseño/`: capturas de referencia visual (vista de administrador).
6. `original/`: HTML guardado de la app de ChatGPT. **Solo como referencia** de textos, campos y estilos. No copiar su arquitectura (dependía del alojamiento de ChatGPT).

No modificar `diseño/`, `original/` ni los documentos del cliente.

## Forma de trabajar

### Agentes y flujo de trabajo

El trabajo de los issues lo hacen tres agentes (`.claude/agents/`) que avanzan por etapas marcadas con etiquetas. Dentro de ese flujo mandan las etiquetas, las ramas `issue-<n>` y el prompt de cada etapa. Las reglas «esperar el visto bueno» y «commit y push solo cuando se pida» son para el trabajo manual fuera de él.

### Ciclo por módulo

Se avanza **módulo a módulo**. Para cada uno:

1. **Revisar** el módulo y sus dependencias en `specs/` y `requisites.md`.
2. **Resolver los [PENDIENTE]** que le afecten: preguntar al usuario antes de implementar. Nunca inventar una regla de negocio que las fuentes no definan.
3. **Proponer un plan breve** (modelo de datos, endpoints, pantallas, pruebas) y esperar el visto bueno antes de escribir código.
4. **Implementar** en un cambio acotado al módulo.
5. **Probar**: pruebas automáticas de las reglas del módulo y de sus criterios de aceptación.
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

- **El avance cuenta preguntas confirmadas, no aciertos.** Cada pregunta cuenta una sola vez por membresía. Una pregunta retirada sale del total y sus confirmaciones se conservan, pero dejan de contar.
- **La práctica es privada.** Respuestas elegidas, aciertos y fallos, favoritas y dudosas, notas de simulacro y decisiones de casos **nunca** salen hacia tutores, administradores ni el rol de plataforma. Esto se garantiza en el servidor, no solo ocultándolo en la interfaz.
- **Permisos comprobados en el servidor** en cada operación (rol + estado activo + propiedad del dato).
- **Datos separados por hospital.** El correo define una cuenta única; rol, estado, curso y alias son de cada hospital. El rol de plataforma gestiona hospitales y puede consultar, en solo lectura, cualquier hospital activo como lo ve su administrador; por ese rol no modifica nada.
- **Plazos y año natural en Europe/Madrid.**
- **Mínimo un administrador activo por hospital.** Ninguna operación puede dejar un hospital sin administrador; un administrador puede suspender a otro mientras quede uno. Los administradores no entran en el ranking.
- **Alias único por hospital**, sin distinguir mayúsculas. Es el identificador en las vistas compartidas. El nombre real de los alumnos solo lo ven los administradores del hospital y el rol de plataforma; su correo, ellos y, en las invitaciones que haya creado, el tutor.
- **Los simulacros y los casos no afectan** al avance obligatorio ni al ranking.
- **Sin datos de pacientes.** Usar solo datos ficticios en seeds, pruebas y ejemplos.

## Convenciones

- **Idioma**
  - Interfaz, documentación y mensajes al usuario: **español**.
  - Código (identificadores, nombres de tablas y columnas): **inglés**.
  - Comentarios del código: español o inglés, de forma coherente dentro de cada archivo.
- **Textos de la interfaz**: reutilizar los textos del cliente que aparecen en las guías y en las capturas (por ejemplo «Entrar al campus», «Fuera de plazo»).
- **Diseño**: seguir el sistema visual de `requisites.md` §1.5 (Lora + Inter, paleta teal/tinta/oro, barra lateral, tarjetas). Los colores y las tipografías están como *design tokens* en `apps/web/src/styles/tokens.css`; ningún componente usa colores literales.
- **Simplicidad**: no añadir funcionalidades, dependencias ni abstracciones que no pida un requisito.

## Git

- El repositorio está en GitHub; la rama principal es `main`.
- Usar una rama por issue o tarea (`issue-<n>` en el flujo de agentes; `feat/…` o `fix/…` en el trabajo manual).
- Formato *conventional commits* (`feat:`, `fix:`, `docs:`, `test:`…). En español en el trabajo manual; en inglés en el flujo de agentes.
- En el trabajo manual, hacer commit y push **solo cuando el usuario lo pida**.
- No subir secretos (`.env`, credenciales) ni ficheros subidos por los usuarios.

## Stack y comandos

- **Lenguaje y monorepo**: TypeScript sobre Node 22, npm workspaces con versiones exactas.
  - `apps/server`: API con Hono; sirve también la SPA.
  - `apps/web`: React, Vite, TanStack Router y Query, Tailwind 4 y shadcn/ui.
  - `packages/shared`: esquemas Zod y reglas de dominio.
  - `packages/db`: Drizzle, migraciones y repositorios.
- **Servicios**: PostgreSQL 18 y Garage (S3) del servidor, fuera del `docker-compose` del repo, en la red Docker externa `gvinfra`.
- No se usa Next.js ni Prisma. Detalle en `specs/plataforma/stack.md`.
- **Configuración**: fichero `.env` no versionado (plantillas `.env.template` para desarrollo y pruebas, `.env.example` para producción).

| Para | Comando |
| --- | --- |
| Instalar | `npm ci` |
| Desarrollo (API y web) | `npm run dev` · `npm run dev:web` |
| Comprobar | `npm run lint` · `npm run typecheck` · `npm test` |
| Compilar y arrancar | `npm run build` · `npm run start` |
| Entorno de pruebas | `npm run test:stack:up` · `npm run test:stack:logs` · `npm run test:stack:down` |
| Pruebas con base de datos | `npm run test:stack:run -- npm run test:integration` |
| Extremo a extremo | `npm run test:stack:run -- npm run e2e` |
| Generar y comprobar migraciones | `npm run db:generate` · `npm run db:check` |
| Aplicar migraciones (tras compilar) | `npm run db:migrate` |
| Seed de producción (tras compilar) | `npm run db:seed` |
| Seed ficticio de pruebas | `npm run db:seed:test` |
| Copias y restauración (tras compilar) | `npm run db:backup` · `npm run db:restore` |
| Pruebas de copias | `npm run test:stack:run -- npm run test:backup` |
| Specs y versiones | `npm run check:specs` · `npm run check:versions` |

## Comunicación

- Responder en español.
- Al terminar un módulo, resumir qué se ha hecho, qué pruebas pasan y qué queda pendiente.
- Si una prueba falla o un paso se omite, decirlo de forma explícita.

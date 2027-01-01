# Diseño técnico · Casos clínicos

Requisitos: [README](README.md) · Modelo: [data-model](../plataforma/data-model.md) · Reglas: [rules-engine](../rules-engine/design.md) · Módulos: [modules](../modules/design.md) · Ficheros: [files](../files/design.md) · Banco: [question-bank](../question-bank/design.md)

Sigue los patrones de `question-bank`. Sin dependencias nuevas. Una sola PR.

## Ficheros

| Acción | Ruta | Contenido |
| --- | --- | --- |
| modificar | `packages/db/src/schema/content.ts` | `clinicalCase.published`; se quita `clinicalCaseVersion.published` |
| crear | `packages/db/migrations/0009…0011_*` y `meta/` | tres migraciones (ver §Modelo) |
| crear | `packages/db/src/case-published-migration.int.test.ts` | traspaso del estado |
| crear | `packages/db/src/cases.ts` (exportar en `index.ts`) | repositorio de contenido |
| crear | `packages/db/src/private/case-decisions.ts` (reexportar en `private/index.ts`) | repositorio privado |
| modificar | `packages/db/src/testing/seed-test.ts` | `published: true` en el caso, no en la versión |
| crear | `packages/shared/src/cases.schema.ts` (exportar en `index.ts`) | contratos Zod y `sameCaseContent` |
| crear | `packages/shared/src/cases.schema.test.ts` | límites y comparación |
| crear | `packages/shared/src/text.ts` | `clean`, sacado de `questions.schema.ts` |
| modificar | `packages/shared/src/questions.schema.ts` | importa `clean` |
| modificar | `packages/shared/src/{permissions,errors}.ts` | `case.read`; 2 errores |
| crear | `apps/server/src/clinical-cases/{cases.routes,cases.service,access,image-policy}.ts` | API, reglas, acceso e imágenes |
| modificar | `apps/server/src/{routes.ts,files/read-policies.ts}` | cableado |
| crear | `apps/web/src/routes/banco/cases.tsx` | pestaña «Casos» |
| crear | `apps/web/src/routes/casos/{list,case}.tsx` | lista y caso del residente |
| crear | `apps/web/src/components/clinical-cases/{CaseDialog,CasePreview,CaseView}.tsx` | edición, vista previa y presentación |
| crear | `apps/web/src/components/question-bank/BankTabs.tsx` | pestañas «Preguntas» / «Casos» |
| crear | `apps/web/src/hooks/use-cases.ts` | consultas |
| modificar | `apps/web/src/{main.tsx,routes/banco/index.tsx,routes/banco/module.tsx,routes/modulos/module.tsx,components/layout/nav-items.ts}` | rutas, selector, pestañas, ficha, migas |
| modificar | `apps/server/test/support/{privacy,fixtures}.ts`, `apps/server/test/seed.int.test.ts`, `packages/shared/src/permissions.test.ts`, `apps/web/src/components/layout/nav-items.test.ts`, `e2e/modules.spec.ts`, `e2e/support/db.ts` | soporte y pruebas existentes |
| modificar | `requisites.md` M09 | ver §Cambios en `requisites.md` |

## Modelo

El estado de publicación es del **caso**, no de la versión: así la versión sigue siendo inmutable y publicar no crea versión.

- `clinical_case`: añade `published boolean NOT NULL DEFAULT false`.
- `clinical_case_version`: quita `published`.
- `case_decision` no cambia: PK `(membership_id, case_version_id)`, **privada**.

Tres migraciones separadas, porque el `UPDATE` de datos tiene que ir entre añadir la columna nueva y borrar la antigua:

1. En el esquema, añadir `published: boolean("published").notNull().default(false)` a `clinicalCase` → `npm run db:generate -- --name=case_published`.
2. `npm run db:generate -- --custom --name=case_published_data` con:
   ```sql
   UPDATE "clinical_case" AS c SET "published" = v."published"
   FROM "clinical_case_version" AS v WHERE v."id" = c."current_version_id";
   ```
3. Quitar `published` de `clinicalCaseVersion` → `npm run db:generate -- --name=case_version_unpublished`.

No se editan migraciones aplicadas. Si `main` trae otras antes de fusionar, se regeneran según [lines](../plataforma/lines.md) §Migraciones.

Prueba (`case-published-migration.int.test.ts`, patrón de `courses-migration.int.test.ts`): la copia de las migraciones **no** corta por un número fijo, porque los números cambian al regenerar. Se queda con las entradas del journal anteriores a la primera cuyo `tag` termina en `case_published` (`cut = entries.findIndex((e) => e.tag.endsWith("case_published"))`, se comprueba `cut > 0` y `entries.slice(0, cut)`). Con ese esquema inserta por SQL un caso publicado y otro en borrador, aplica todas las migraciones y comprueba `clinical_case.published`.

`retired_at` no se usa (no hay borrado), pero las consultas lo filtran.

## Permisos

Acción nueva `"case.read": hospital(staff, { within: "itinerary" })`, añadida a `PLATFORM_READS`. `case.write` y `case.decide` no cambian.

| Operación | Acción |
| --- | --- |
| listar y ver como docente | `case.read` |
| crear y editar (incluye publicar) | `case.write` |
| listar, ver y decidir como residente | `case.decide` **y** `moduleAccess(...).asResident` |

- Docente: las lecturas toman el hospital de `readerOf(actor)`; las escrituras, de `membershipOf(actor)`.
- Resultado docente: residente → 403; tutor de otro itinerario, módulo o caso de otro hospital o inexistente → 404; consulta de plataforma → lee, y al escribir 403 (o 404 si su membresía es de otro hospital).
- Resultado residente: módulo no visible como residente (incluye tutor y administrador no residentes), caso en borrador o de otro hospital → 404; plataforma sin membresía → 403; suspendido → 403.

## Contratos (`shared/cases.schema.ts`)

`clean` se mueve de `questions.schema.ts` a `packages/shared/src/text.ts` (interno, sin exportar en `index.ts`) y la usan los dos esquemas. `LETTERS`, `Letter` y `letterSchema` se importan de `questions.schema.ts`.

```ts
export const caseInputSchema = z.strictObject({
  title: clean(1, 160, "Escribe el título (máximo 160 caracteres)."),
  body: clean(1, 6000, "Escribe la historia clínica (máximo 6.000 caracteres)."),
  options: z.array(clean(1, 500, "Cada opción necesita un texto (máximo 500 caracteres)."))
    .min(2, "Pon entre 2 y 6 opciones.").max(6, "Pon entre 2 y 6 opciones."),
  referenceOption: z.enum(LETTERS, "Marca como referencia una de las opciones."),
  explanation: clean(1, 4000, "La explicación docente es obligatoria (máximo 4.000 caracteres)."),
  imageFileId: z.uuid().nullable(),
  published: z.boolean(),
})
  // opciones distintas tras colapsar espacios — path ["options"], "Las opciones deben ser distintas."
  // LETTERS.indexOf(referenceOption) < options.length — path ["referenceOption"]
export type CaseInput = z.infer<typeof caseInputSchema>;
export type CaseContent = Omit<CaseInput, "published">;
/** Igualdad de los seis campos de contenido; `options` en orden. */
export function sameCaseContent(a: CaseContent, b: CaseContent): boolean;

const caseModuleSchema = z.object({ id: z.uuid(), name: z.string(), published: z.boolean() });

export const caseStaffListSchema = z.object({
  module: caseModuleSchema,
  canEdit: z.boolean(),                              // can(actor, "case.write", …)
  cases: z.array(z.object({ id: z.uuid(), title: z.string(), version: z.number().int(),
    published: z.boolean(), hasImage: z.boolean() })),
});
export const caseDetailSchema = z.object({ id: z.uuid(), moduleId: z.uuid(), version: z.number().int(),
  published: z.boolean(), title: z.string(), body: z.string(), options: z.array(z.string()),
  referenceOption: letterSchema, explanation: z.string(), imageFileId: z.uuid().nullable() });
export const caseListSchema = z.object({
  module: z.object({ id: z.uuid(), name: z.string() }),
  cases: z.array(z.object({ id: z.uuid(), title: z.string(), decided: z.boolean() })),
});
export const caseViewSchema = z.object({ id: z.uuid(), moduleId: z.uuid(), version: z.number().int(),
  title: z.string(), body: z.string(), options: z.array(z.string()), imageFileId: z.uuid().nullable(),
  decision: z.object({ selected: letterSchema, referenceOption: letterSchema,
    explanation: z.string() }).nullable() });
export const caseDecisionInputSchema = z.strictObject({
  version: z.number().int().positive(), selected: letterSchema });
export const caseIdSchema = z.object({ id: z.uuid() });
```

Tipos derivados: `CaseStaffList`, `CaseDetail`, `CaseList`, `CaseView`, `CaseDecisionInput`.

Las respuestas se construyen campo a campo: nunca se devuelve el registro del repositorio tal cual (Hono no filtra campos de más).

## Repositorios

`packages/db/src/cases.ts`. Todas filtran `hospital_id`. «Vigente» = `clinical_case.retired_at IS NULL` y módulo sin retirar. Listas por `created_at`, `id`.

```ts
export type CaseRecord = CaseContent & { id: string; moduleId: string;
  versionId: string; version: number; published: boolean };   // versión actual
export function listCases(db: Db, hospitalId, moduleId): Promise<CaseRecord[]>;
export function findCase(db: Db, hospitalId, id): Promise<CaseRecord | null>;
export function insertCase(tx: Tx, hospitalId, moduleId,
  item: CaseContent & { id: string; published: boolean }): Promise<void>;   // versión 1, uuid v7
export function appendCaseVersion(tx: Tx, hospitalId, caseId,
  input: CaseContent & { version: number }): Promise<void>;                 // y current_version_id
export function setCasePublished(tx: Tx, hospitalId, id, published: boolean): Promise<void>;
export function casesUsingImage(db: Db, hospitalId, fileId): Promise<{ moduleId: string }[]>;
// vigentes y publicados cuya versión ACTUAL tiene ese image_file_id
```

`CaseContent` se importa de `@aeris/shared`.

`packages/db/src/private/case-decisions.ts` (todas exigen `PrivateScope` y filtran hospital y titular):

```ts
export function findCaseDecision(db: Db, scope: PrivateScope, caseVersionId: string):
  Promise<{ selected: string } | null>;
export function decidedVersionIds(db: Db, scope: PrivateScope, versionIds: readonly string[]):
  Promise<Set<string>>;
/** `INSERT … ON CONFLICT DO NOTHING`; `false` si ya existía. */
export function insertCaseDecision(db: Db, scope: PrivateScope,
  input: { caseVersionId: string; selected: string; decidedAt: Date }): Promise<boolean>;
```

## Servicio (`apps/server/src/clinical-cases/`)

`CaseDeps = Pick<AppDeps, "db"> & { now: () => Date }`.

```ts
// access.ts
/** ¿Ve el actor el módulo como residente? `null` si no existe o no. */
export function residentModule(db, actor, hospitalId, moduleId): Promise<ModuleRecord | null>;
// findModule + listModuleRecipients + startedModules + moduleAccess(...).asResident

// cases.service.ts
export function listCasesStaff(deps, actor, moduleId): Promise<CaseStaffList>;
export function getCaseStaff(deps, actor, id): Promise<CaseDetail>;
export function createCase(deps, actor, moduleId, input: CaseInput): Promise<{ id: string }>;
export function updateCase(deps, actor, id, input: CaseInput): Promise<void>;
export function listResidentCases(deps, actor, moduleId): Promise<CaseList>;
export function getResidentCase(deps, actor, id): Promise<CaseView>;
export function decideCase(deps, actor, id, input: CaseDecisionInput): Promise<CaseView>;
```

- Docente: además del middleware, el servicio comprueba el módulo (`findModule`) y `can(actor, accion, { hospitalId, itineraryId })`; si no → `NotFound`.
- Crear y editar: si hay `imageFileId`, `assertUsableFile(db, { hospitalId, fileId, purpose: "case_image" })` antes de la transacción.
- Crear: en una transacción con `lockModule` y `insertCase`.
- Editar: transacción: `findCase` (solo para `moduleId`) → `lockModule` → `findCase` otra vez. Si `!sameCaseContent(actual, input)` → `appendCaseVersion` con `version + 1`. Si `published` cambia → `setCasePublished`. Si nada cambia, no escribe.
- Residente, lista: `membershipOf(actor)`; `residentModule` o `NotFound`; casos con `published`; `decided` según `decidedVersionIds(db, asOwner(actor), versionIds actuales)`.
- Residente, ver: `findCase`; `NotFound` si no existe, está en borrador o `residentModule` es `null`. `decision` solo si hay decisión de la versión actual; sin ella no se copian `referenceOption` ni `explanation`.
- Decidir, en este orden: (1) mismas comprobaciones que ver (404); (2) `input.version !== version` → `CaseChanged`; (3) índice de `selected` ≥ número de opciones → `ValidationError`; (4) `insertCaseDecision` sobre `versionId` leído; `false` → `AlreadyDecided`; (5) devuelve la vista con la decisión. No hace falta cerrojo: la decisión queda siempre en la versión que el residente vio.

## Endpoints (`cases.routes.ts`, `app.route("/api", casesRoutes(deps))`)

| Método y ruta | `auth` · audiencia | Respuestas |
| --- | --- | --- |
| `GET /api/modules/{id}/cases/manage` | `case.read` + módulo · `staff` | 200 `caseStaffListSchema`; 401; 403; 404 |
| `POST /api/modules/{id}/cases` `caseInputSchema` | `case.write` + módulo · `staff` | 201 `{ id }`; 401; 403; 404; 422 |
| `GET /api/cases/{id}/manage` | `case.read` + caso · `staff` | 200 `caseDetailSchema`; 401; 403; 404 |
| `PUT /api/cases/{id}` `caseInputSchema` | `case.write` + caso · `staff` | 204; 401; 403; 404; 422 |
| `GET /api/modules/{id}/cases` | `case.decide` · `self` | 200 `caseListSchema`; 401; 403; 404; 422 |
| `GET /api/cases/{id}` | `case.decide` · `self` | 200 `caseViewSchema`; 401; 403; 404; 422 |
| `POST /api/cases/{id}/decision` `caseDecisionInputSchema` | `case.decide` · `self` | 200 `caseViewSchema`; 401; 403; 404; 409; 422 |

Los cargadores de recurso de las rutas `staff` son como los de `question-bank.routes.ts` (`moduleResource`, y `caseResource` con `findCase`). En las rutas `self`, un id que no es uuid → 422 de la validación.

## Errores

| Código | HTTP | Mensaje |
| --- | --- | --- |
| `AlreadyDecided` (nuevo) | 409 | Ya has resuelto esta versión del caso. |
| `CaseChanged` (nuevo) | 409 | El caso ha cambiado. Revísalo antes de decidir. |
| `NotFound` (existe) | 404 | No encontrado. |

## Imágenes

`image-policy.ts`: `export const caseImagePolicy: ImageReadPolicy`; `IMAGE_READ_POLICIES` añade `case_image: caseImagePolicy`.

`casesUsingImage`; vacío → `false`; `true` si para algún módulo `residentModule(...)` no es `null`. Solo la versión actual: la pantalla no muestra versiones anteriores, así que las ya decididas no dan acceso. No lee datos privados. Administradores y tutores ya leen por la regla de `files`.

## Web

Textos exactos (los usa el e2e). Solo design tokens; sin desbordamiento a 390 px; formularios con `react-hook-form` + `zodResolver`; todo se pinta como texto de React.

- **Rutas** (hijas de `campusRoute`): `/banco/$moduleId/casos`, `/modulos/$moduleId/casos`, `/casos/$caseId`. `sectionTitle("/casos/x")` → «Módulos».
- `hooks/use-cases.ts`: `useStaffCases(moduleId)`, `useStaffCase(id | null)`, `useCases(moduleId)`, `useCase(id)`; `retry: false`; clave `["cases", membershipId ?? hospitalId, …]`, como `use-questions.ts`. Tras guardar o decidir se invalida `["cases"]`.
- `BankTabs({ moduleId, current })`: `<nav aria-label="Contenido del banco">` con enlaces «Preguntas» y «Casos»; el actual lleva `aria-current="page"`. Va bajo el selector en las dos pantallas del banco.
- `ModuleSelector` recibe `tab?: "questions" | "cases"` (por defecto preguntas) y navega a la misma pestaña del otro módulo.
- **Pestaña «Casos»**: `<h1>` «Banco de preguntas», selector, pestañas, nombre del módulo (`<h2>`), «Publicado»/«Borrador», botón «Nuevo caso» (si `canEdit`), `<ul aria-label="Casos">`. Cada fila: título, «Publicado» o «Borrador», «Versión N», botones «Vista previa» (`aria-label="Vista previa de {título}"`) y, con `canEdit`, «Editar» (`aria-label="Editar caso {título}"`). Sin casos: «Todavía no hay casos». Error → `role="alert"`.
- `CaseDialog` (`<dialog aria-label="Caso">`, «Nuevo caso» / «Editar caso»): texto «No uses datos de pacientes reales: el caso debe ser inventado.», «Título», «Historia clínica», `ImageUpload purpose="case_image"`, «Número de opciones» (2–6), por letra radio «Referencia {letra}» y campo «Opción {letra}», «Explicación docente», casilla «Publicar para residentes», «Guardar», «Cerrar». Al reducir opciones y carga al editar, como `QuestionDialog` (espera a `isFetchedAfterMount`). Con un caso existente avisa: «Si cambias el contenido, los residentes podrán decidir de nuevo.»
- `CaseView` (sin hooks ni peticiones):

```ts
export type CaseViewProps = {
  body: string; options: string[]; imageSrc: string | null;
  selected: Letter | null; onSelect: (letter: Letter) => void; onConfirm: () => void;
  busy: boolean;
  /** `null` hasta decidir. */
  solution: { referenceOption: Letter; explanation: string } | null;
};
```

  Texto, `ImageViewer`, radios «{letra}. {texto}», botón «Confirmar decisión» (desactivado sin selección o con `busy`). Con `solution`: el botón «Confirmar decisión» **no se muestra** (como en `QuestionView`), radios desactivados, y en `role="status"` «Tu decisión: {letra}» y «Opción de referencia: {letra}»; título «Explicación docente» y su texto. No se dice «correcta» ni «incorrecta».
- `CasePreview` (`<dialog aria-label="Vista previa">`): `useStaffCase(id)`, selección y confirmación solo en estado de React; «Vista previa: no se guarda nada»; título y `CaseView`; «Cerrar».
- **Lista del residente**: `<h1>` «Casos clínicos», nombre del módulo, enlace «Volver al módulo», `<ul aria-label="Casos">` con el título como enlace y «Resuelto» o «Pendiente». Sin casos: «No hay casos disponibles».
- **Caso del residente**: `<h1>` título, `CaseView`, enlace «Volver a los casos». La ruta pinta `<ResidentCase key={caseId} caseId={caseId} />`: ni la selección ni el error de la mutación pasan de un caso a otro.
  - El caso se vuelve a pedir solo (al recuperar el foco, con el `QueryClient` por defecto), así que la selección se guarda **con su versión** y lo mostrado se deriva, sin efectos ni estado inicial:

    ```ts
    const [choice, setChoice] = useState<{ version: number; letter: Letter } | null>(null);
    const selected = data.decision?.selected
      ?? (choice?.version === data.version ? choice.letter : null);
    const stale = data.decision === null && choice !== null && choice.version !== data.version;
    ```

  - `onSelect(letter)`: `setChoice({ version: data.version, letter })` y `reset()` de la mutación.
  - `onConfirm`: envía `{ version: choice.version, selected: choice.letter }`, solo si `selected !== null`.
  - Un único `role="alert"`: con `stale`, «El caso ha cambiado. Revísalo antes de decidir.» (las opciones quedan sin marcar y el botón desactivado); si no, el mensaje del error de la mutación.
  - Si la decisión falla con `CaseChanged` o `AlreadyDecided`, se invalida `["cases"]` para volver a pedir el caso.
- **Ficha del módulo**: «Casos clínicos» sale de la lista «Próximamente». Con `progress !== null` (lo ve como residente) es un enlace `Button asChild` a `/modulos/$moduleId/casos`; si no, no aparece (el docente entra por «Banco de preguntas»).

## Cambios en `requisites.md`

M09: sustituir la línea «**[PENDIENTE]**: estructura exacta del caso…» por «Estructura (Q41): una sola decisión entre 2 y 6 opciones, una de referencia, con explicación después; estado borrador o publicado. Publicar o despublicar no crea versión.».

## Seguridad y privacidad

- `case_decision` solo se toca con `asOwner(actor)`.
- Las rutas `staff` no leen `case_decision`: no hay decisiones ni recuentos.
- `referenceOption` y `explanation` no salen hacia el residente antes de decidir.

## Pruebas

Soporte:

- `support/fixtures.ts`: el caso de la fixture queda con `published: true`, `currentVersionId` = versión 2 y expone `caseId`; las versiones ya no llevan `published`.
- `support/privacy.ts`: sondas de las 7 operaciones; las dos `GET …/manage` en `PLATFORM_READ_OPERATIONS`. No hacen falta `ALLOWED_KEYS`.
- `e2e/support/db.ts`: sin funciones nuevas salvo que hagan falta (`addModule`, `addValmeMember`, `addPlatformAdmin`).
- `e2e/modules.spec.ts` «ficha»: «Casos clínicos» sale de la lista de botones «Próximamente»; como tutor no hay enlace ni botón «Casos clínicos».

| CA | Test (el nombre debe contener) | Tipo |
| --- | --- | --- |
| CA-CAS-01, 02, 03, 04, 09, 15 | `apps/server/test/cases.int.test.ts` («decide», «409», «versión 2», «borrador», «sin solución», «caso cambiado») | Vitest + BD |
| CA-CAS-08 | `apps/server/test/cases.versions.int.test.ts` («despublicar», «sin cambios») | Vitest + BD |
| CA-CAS-05 | `apps/server/test/cases.isolation.int.test.ts` | Vitest + BD |
| CA-CAS-06, 10, 11 | `apps/server/test/cases.authz.int.test.ts` («decisiones», «otro itinerario», «otro hospital», «plataforma», «suspendido»); `privacy.int.test.ts` | Vitest + BD |
| CA-CAS-07 | `apps/server/test/seed.int.test.ts` | Vitest + BD |
| CA-CAS-13 | `apps/server/test/cases.image.int.test.ts` | Vitest + BD |
| CA-CAS-08 (migración) | `packages/db/src/case-published-migration.int.test.ts` (publicado y borrador conservan su estado) | Vitest + BD |
| RF-CAS-01, 06 | `packages/shared/src/cases.schema.test.ts` (límites, opciones, referencia, `sameCaseContent`) | unit |
| CA-CAS-01, 12, 14, 15; RF-CAS-05 | `e2e/cases.spec.ts` («crear, previsualizar y publicar», «decidir», «caso cambiado», «consulta», «390») | Playwright |

El e2e «crear, previsualizar y publicar» muestra `PRIVACY_NOTICE` y el texto de datos de pacientes (RF-CAS-05), y comprueba que la vista previa no hace ninguna petición distinta de `GET` bajo `/api/`.

El e2e «caso cambiado» (CA-CAS-15 desde la pantalla): el residente abre el caso y marca una opción; el tutor, en otro contexto del navegador, cambia el contenido; el residente, **sin recargar**, pulsa «Confirmar decisión». Aparece «El caso ha cambiado. Revísalo antes de decidir.», ninguna opción queda marcada, el botón queda desactivado y, al volver a la lista, el caso sigue «Pendiente».

Las pruebas nuevas no dan por hecho que la base de datos esté vacía.

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — Alcance del tutor por itinerario en los endpoints docentes (#13)
- 2026-12-30 — Visor y contrato de imágenes de `files` (#30)
- 2027-01-01 — Diseño completo contra el código: `case.read`, `published` pasa al caso, decisión ligada a la versión vista, vista previa, política de imagen y pantallas; se retiran `retireCase` y `CaseNotFound` (#43)
- 2027-01-01 — Revisión del arquitecto: selección ligada a su versión en la pantalla, e2e «caso cambiado», corte de la prueba de migración por `tag`, 422 en las lecturas del residente (#43)

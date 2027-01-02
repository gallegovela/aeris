# Plan de pruebas · Paneles de inicio

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

1. `npm run test:stack:up` (lo hace el workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

En los casos con `vitest -t` o `playwright -g`, «salida 0» exige además que **al menos un test se haya ejecutado**.

## Comprobaciones generales

### PP-DSH-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint`, después `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-DSH-G2 — Tests unitarios, migraciones y specs
- **Pasos**: `npm run test:stack:run -- npm test`, después `npm run test:stack:run -- npm run db:check` y `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: salida 0; `db:check` imprime `Sin cambios`.

### PP-DSH-G3 — Build y app viva
- **Pasos**: `npm run test:stack:run -- npm run build`, después `npm run test:stack:run -- curl -fsS http://aeris-web:3000/api/health`
- **Resultado esperado**: salida 0; JSON con `"status":"ok"`.

### PP-DSH-G4 — Regresión
- **Pasos**: `npm run test:stack:run -- npm run test:integration`, después `npm run test:stack:run -- npx playwright test`
- **Resultado esperado**: salida 0 en ambos, sin tests omitidos.

## Casos

### PP-DSH-01 — Panel del rol mayor
- **Cubre**: CA-DSH-01 · **Tipo**: Vitest + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/web/src/lib/dashboard-view.test.ts -t "rol mayor"`
  2. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "rol mayor"`
- **Resultado esperado**: salida 0; administrador de plataforma que además es administrador del hospital ve el panel de plataforma (con el del hospital debajo); administrador y tutor, el de administrador; tutor y residente, el de tutor.

### PP-DSH-02 — Definiciones de las cifras
- **Cubre**: CA-DSH-02 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/dashboard.test.ts packages/shared/src/dates.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "cifras del administrador"`
- **Resultado esperado**: salida 0; cuentan los accesos de hoy−6 y hoy−29 y no los de hoy−7 y hoy−30; una invitación sin usar de 8 días cuenta como «más de 7 días» y una de 7 no; altas y aceptadas cuentan con hoy−29 y no con hoy−30; una persona con dos roles cuenta en ambos y una vez en el total.

### PP-DSH-03 — Curso sin tutor
- **Cubre**: CA-DSH-03 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "curso sin tutor"`
  2. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "curso sin tutor"`
- **Resultado esperado**: salida 0; tienen aviso el curso sin tutor, el de tutor suspendido y el del tutor que hoy es su residente. En el e2e, el aviso sale en «R3 · Cirugía General y Digestiva» de Valme.

### PP-DSH-04 — Panel del tutor
- **Cubre**: CA-DSH-04 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "panel del tutor"`
  2. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "tutor:"`
- **Resultado esperado**: salida 0; solo sus cursos efectivos; las claves de la respuesta son exactamente `courses`, `activeResidents7Days`, `pendingInvitations`, `progress`, `residentsAtRisk` (las dos últimas desde #48); si logros (#46) ya está en `main`, además `achievementsToReview`.

### PP-DSH-05 — Residente sin paneles de gestión
- **Cubre**: CA-DSH-05 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "residente sin paneles"`
  2. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "residente:"`
- **Resultado esperado**: salida 0; 403 en las tres rutas; bienvenida, curso actual y los bloques «Próximamente» (desde #48; los de progreso se prueban en PP-SEG-12): sin logros (#46) en `main`, cuatro («Mi actividad», «Puntos», «Ranking», «Logros»); con logros, tres («Mi actividad», «Puntos», «Ranking») y además el bloque «Logros» con sus cifras.

### PP-DSH-06 — Último acceso
- **Cubre**: CA-DSH-06 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-access.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; incluye «una sola escritura», «al día siguiente», «suspendido» y «consulta de plataforma».

### PP-DSH-07 — Cifras de plataforma
- **Cubre**: CA-DSH-07 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "filas y totales"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "solo plataforma"`
  3. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "plataforma:"`
- **Resultado esperado**: salida 0; una fila por hospital activo (no el archivado), totales = suma de filas; los demás roles, 403.

### PP-DSH-08 — Consulta de plataforma en la interfaz
- **Cubre**: CA-DSH-08 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts apps/web/src/components/layout/hospital-choices.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "consulta de plataforma"`
  3. `npm run test:stack:run -- npx vitest run apps/server/test/course-panel.int.test.ts -t "acciones que indica el servidor"`
  4. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "consulta de plataforma"`
- **Resultado esperado**: salida 0; en el hospital ajeno hay «Solo consulta», menú de administrador, cursos y alumnos, y no hay «Invitar», «Retirar» ni «Inscribir en este curso».

### PP-DSH-09 — Tutor con rol de plataforma
- **Cubre**: CA-DSH-09 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/course-panel.int.test.ts -t "tutor con plataforma"`
  2. `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "tutor con plataforma"`
- **Resultado esperado**: salida 0; en su curso hay «Invitar»; en otro, ni «Invitar» ni «Retirar», y un `POST` responde 404.

### PP-DSH-10 — Aislamiento entre hospitales
- **Cubre**: CA-DSH-10 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts -t "aislamiento"`
- **Resultado esperado**: salida 0; añadir datos a otro hospital no cambia la respuesta del administrador ni la del tutor.

### PP-DSH-11 — Móvil
- **Cubre**: CA-DSH-11 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/dashboard.spec.ts -g "390:"`
- **Resultado esperado**: salida 0; `scrollWidth - clientWidth <= 0` en los paneles de plataforma, administrador, tutor y residente.

### PP-DSH-12 — Aviso en condiciones
- **Cubre**: CA-DSH-12 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -fsS http://aeris-web:3000/condiciones.html`
- **Resultado esperado**: el HTML contiene «fecha (solo el día) de tu último acceso», «últimos 7 y 30 días» y «Nadie ve la fecha de una persona concreta» (admite saltos de línea entre palabras).

### PP-DSH-13 — Paneles en la aplicación arrancada
- **Cubre**: CA-DSH-02, CA-DSH-06, CA-DSH-07 · **Tipo**: curl (script)
- **Precondiciones**: base recién preparada (`test:stack:up` y seed). `admin2@valme.example` no se usa en otros casos de este plan (se siembra con acceso hace 12 días); `admin1@valme.example` y `residente1@valme.example` no entran en ningún otro paso de este plan salvo la regresión (PP-DSH-G4). El seed solo rellena fechas de acceso nulas: repetir este caso exige un `test:stack:up` nuevo.
- **Pasos**: ejecutar:

```sh
npm run test:stack:run -- node -e '
const B="http://aeris-web:3000",M="http://aeris-mailpit:8025";
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const api=(p,o={})=>fetch(B+p,{method:o.m||"GET",headers:{...(o.c?{cookie:o.c}:{}),...(o.b?{"content-type":"application/json"}:{})},body:o.b&&JSON.stringify(o.b)});
const login=async(E)=>{await fetch(M+"/api/v1/search?query=to:"+E,{method:"DELETE"});await api("/api/auth/magic-link",{m:"POST",b:{email:E}});let t;for(let i=0;i<50&&!t;i++){await wait(200);const s=await (await fetch(M+"/api/v1/search?query=to:"+E)).json();if(s.messages.length){const d=await (await fetch(M+"/api/v1/message/"+s.messages[0].ID)).json();t=/token=([\w-]+)/.exec(d.Text)?.[1];}}return (await api("/api/auth/redeem",{m:"POST",b:{token:t}})).headers.get("set-cookie").split(";")[0];};
(async()=>{
console.log("A",(await api("/api/dashboard/admin")).status,(await api("/api/dashboard/tutor")).status,(await api("/api/dashboard/platform")).status);
const a=await login("admin1@valme.example");
const r=await api("/api/dashboard/admin",{c:a});
const text=await r.text(),d=JSON.parse(text);
console.log("B",r.status,d.activeUsers.last7Days.admin>=1,d.courses.length,d.invitations.pending>=2,d.invitations.pendingOver7Days>=1,/last_?access|@/i.test(text));
console.log("C",(await api("/api/dashboard/tutor",{c:a})).status,(await api("/api/dashboard/platform",{c:a})).status);
const x=await login("residente1@valme.example");
console.log("D",(await api("/api/dashboard/admin",{c:x})).status,(await api("/api/dashboard/tutor",{c:x})).status,(await api("/api/dashboard/platform",{c:x})).status);
const week=async()=>(await (await api("/api/dashboard/admin",{c:a})).json()).activeUsers.last7Days.admin;
const before=await week();
const y=await login("admin2@valme.example");
const me=(await api("/api/me",{c:y})).status;
console.log("E",me,(await week())-before);
})();
'
```

- **Resultado esperado**, línea a línea: `A 401 401 401`; `B 200 true 5 true true false`; `C 403 403`; `D 403 403 403`; `E 200 1` (el acceso de `admin2` queda registrado en la aplicación arrancada).

### PP-DSH-14 — Privacidad, permisos y rutas declaradas
- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11, CA-DSH-04 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/privacy.int.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/authorize.test.ts apps/server/test/architecture.test.ts packages/shared/src/permissions.test.ts`
- **Resultado esperado**: salida 0, sin omitidos.

## Pruebas globales del módulo

## Comprobaciones manuales

- Aspecto de los cuatro paneles frente al sistema visual (no hay capturas del cliente: se derivan).
- Paneles en un móvil real.
- El delegado de protección de datos valida el último acceso, el caso de los grupos pequeños y la consulta entre hospitales.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2027-01-01 — PP-DSH-04 y 05: claves y bloques tras las cifras de progreso (#48)
- 2026-12-31 — PP-DSH-13 comprueba el registro del acceso; PP-DSH-01..03 precisan límites y datos (#33)
- 2026-12-31 — Creado: PP-DSH-G1..G4 y PP-DSH-01..14 (#33)

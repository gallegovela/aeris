# Plan de pruebas · Progreso y seguimiento

Requisitos: [README](README.md) · Diseño: [design](design.md)

## Preparación

Desde la raíz del repositorio, en la rama de la PR.

1. `npm run test:stack:up` (lo hace el workflow).
2. `npm run test:stack:run -- npm run db:seed:test`

Solo datos ficticios; no se da por hecho que la base esté vacía. Los ficheros de Vitest se ejecutan enteros (sin `-t`) y los nombres citados deben aparecer entre sus pruebas. Con `playwright -g`, «salida 0» exige además que se haya ejecutado al menos un test.

## Comprobaciones generales

### PP-SEG-G1 — Lint y tipos
- **Pasos**: `npm run test:stack:run -- npm run lint`, después `npm run test:stack:run -- npm run typecheck`
- **Resultado esperado**: salida 0 en ambos.

### PP-SEG-G2 — Unitarios, specs, versiones y migraciones
- **Pasos**: `npm run test:stack:run -- npm test`, después `npm run test:stack:run -- npm run check:specs`, `npm run test:stack:run -- npm run check:versions` y `npm run test:stack:run -- npm run db:check`
- **Resultado esperado**: salida 0; `db:check` imprime `Sin cambios`.

### PP-SEG-G3 — Integración completa
- **Pasos**: `npm run test:stack:run -- npm run test:integration`
- **Resultado esperado**: salida 0, sin tests omitidos.

### PP-SEG-G4 — Extremo a extremo completo
- **Pasos**: `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0, sin tests omitidos.

## Casos

### PP-SEG-01 — Escenario del cliente
- **Cubre**: CA-SEG-01, CA-SEG-02, CA-SEG-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.int.test.ts`
- **Resultado esperado**: salida 0. «escenario del cliente»: 120/300 → 40 %, `behind`, faltan 30; revisar no suma; +30 → 50 %, `on_track`; 275 tras el límite → `overdue`; 300 → `completed`. «medianoche de Madrid» pasa.

### PP-SEG-02 — Sin campos privados
- **Cubre**: CA-SEG-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/privacy.int.test.ts apps/server/test/tracking.scope.int.test.ts`
- **Resultado esperado**: salida 0; aparece «sin campos privados».

### PP-SEG-03 — Permisos, filas y filtros
- **Cubre**: CA-SEG-05, CA-SEG-06, CA-SEG-07, CA-SEG-08 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.scope.int.test.ts`
- **Resultado esperado**: salida 0. «permisos»: residente 403 en `/api/tracking` y solo lo suyo en `/api/progress`; «docentes sin fila»; «solo retrasos»: solo `behind` y `overdue`; «sin residentes»: tres listas vacías.

### PP-SEG-04 — Pantallas de extremo a extremo
- **Cubre**: CA-SEG-01, CA-SEG-08 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts`
- **Resultado esperado**: salida 0; incluye «vacío:» con «Sin residentes activos».

### PP-SEG-05 — Retiradas y varios hospitales
- **Cubre**: CA-SEG-09, CA-SEG-10, CA-SEG-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.int.test.ts apps/server/test/tracking.scope.int.test.ts`
- **Resultado esperado**: salida 0. «retiradas»: 150/300 con una retirada confirmada → 149/299 y la fila de `question_confirmation` sigue; no confirmada → total 299 y hechas igual. «dos hospitales»: solo el activo.

### PP-SEG-06 — Alcance del tutor
- **Cubre**: CA-SEG-12 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/tracking.scope.int.test.ts`
- **Resultado esperado**: salida 0. «alcance del tutor»: solo filas de sus cursos; del residente en dos itinerarios no recibe las del otro y `done` no se duplica; el administrador las recibe todas.

### PP-SEG-07 — Retomar
- **Cubre**: CA-SEG-13 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "retomar:"`
- **Resultado esperado**: salida 0; con el cursor en la pregunta 3, «Retomar» abre «Pregunta 1»; tras confirmarla, abre «Pregunta 2»; «Continuar con el estudio» de la ficha sigue abriendo la última vista.

### PP-SEG-08 — Avance y Atención del tutor
- **Cubre**: CA-SEG-14 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/dashboard.int.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "tutor:"`
- **Resultado esperado**: salida 0. «avance y atención»: `progress` y `residentsAtRisk` coinciden con las filas de `/api/tracking` del mismo tutor; las claves de la respuesta son exactamente `activeResidents7Days`, `courses`, `pendingInvitations`, `progress`, `residentsAtRisk`; si logros (#46) ya está en `main`, además `achievementsToReview`.

### PP-SEG-09 — Consulta de plataforma
- **Cubre**: CA-SEG-15 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/tracking.scope.int.test.ts apps/server/test/routes.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "plataforma:"`
- **Resultado esperado**: salida 0; «consulta de plataforma»: la misma respuesta que el administrador, y las únicas operaciones de `/api/tracking` y `/api/progress` son sus dos `GET`.

### PP-SEG-10 — Módulo no obligatorio
- **Cubre**: CA-SEG-16 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "no obligatorio:"`
- **Resultado esperado**: salida 0; sale en «Mi progreso» y no en «Seguimiento».

### PP-SEG-11 — Móvil
- **Cubre**: CA-SEG-17 · **Tipo**: Playwright
- **Pasos**: `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "390:"`
- **Resultado esperado**: salida 0; sin desbordamiento en Mi progreso, Seguimiento e Inicio de residente y de tutor.

### PP-SEG-12 — Inicio del residente
- **Cubre**: CA-SEG-18 · **Tipo**: Vitest + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run packages/shared/src/tracking.test.ts`
  2. `npm run test:stack:run -- npx playwright test e2e/tracking.spec.ts -g "residente:"`
- **Resultado esperado**: salida 0; «continuar y fecha límite» pasa; los tres bloques muestran datos propios.

### PP-SEG-13 — Rutas declaradas, privacidad y menú
- **Cubre**: CA-REG-05, CA-REG-06, CA-REG-11, CA-SEG-04 · **Tipo**: Vitest + BD + Playwright
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/routes.test.ts apps/server/test/privacy.int.test.ts apps/server/test/architecture.test.ts apps/server/test/authorize.test.ts`
  2. `npm run test:stack:run -- npx vitest run apps/web/src/components/layout/nav-items.test.ts`
  3. `npm run test:stack:run -- npx playwright test e2e/layout.spec.ts e2e/dashboard.spec.ts`
- **Resultado esperado**: salida 0, sin omitidos.

### PP-SEG-14 — Aplicación arrancada
- **Cubre**: CA-SEG-04, CA-SEG-05 · **Tipo**: curl (script)
- **Precondiciones**: preparación hecha.
- **Pasos**: ejecutar:

```sh
npm run test:stack:run -- node -e '
const B="http://aeris-web:3000",M="http://aeris-mailpit:8025";
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const api=(p,o={})=>fetch(B+p,{method:o.m||"GET",headers:{...(o.c?{cookie:o.c}:{}),...(o.b?{"content-type":"application/json"}:{})},body:o.b&&JSON.stringify(o.b)});
const login=async(E)=>{await fetch(M+"/api/v1/search?query=to:"+E,{method:"DELETE"});await api("/api/auth/magic-link",{m:"POST",b:{email:E}});let t;for(let i=0;i<50&&!t;i++){await wait(200);const s=await (await fetch(M+"/api/v1/search?query=to:"+E)).json();if(s.messages.length){const d=await (await fetch(M+"/api/v1/message/"+s.messages[0].ID)).json();t=/token=([\w-]+)/.exec(d.Text)?.[1];}}return (await api("/api/auth/redeem",{m:"POST",b:{token:t}})).headers.get("set-cookie").split(";")[0];};
(async()=>{
console.log("A",(await api("/api/progress")).status,(await api("/api/tracking")).status);
const r=await login("residente1@valme.example");
const p=await api("/api/progress",{c:r});const pd=await p.json();
const m=pd.rows.find((x)=>x.moduleName==="Urgencias básico");
console.log("B",p.status,!!m,m.total>=1,(await api("/api/tracking",{c:r})).status);
const t=await login("tutor@valme.example");
const s=await api("/api/tracking",{c:t});const text=await s.text(),d=JSON.parse(text);
const names=d.residents.map((x)=>x.alias);
const K="alias,courseName,done,dueDate,membershipId,missingForPace,missingToComplete,moduleId,moduleName,percent,startDate,state,total";
console.log("C",s.status,names.includes("Residente 1"),names.includes("Residente 3"),d.rows.length>0&&d.rows.every((x)=>Object.keys(x).sort().join()===K),/(tutor|residente\d)@valme\.example|Apellidos ficticios/.test(text));
const late=await (await api("/api/tracking?onlyBehind=true",{c:t})).json();
console.log("D",late.rows.every((x)=>x.state==="behind"||x.state==="overdue"),(await api("/api/tracking?moduleId=x",{c:t})).status);
})();
'
```

- **Resultado esperado**, línea a línea: `A 401 401`; `B 200 true true 403`; `C 200 true false true false`; `D true 422`. En la línea C: claves de cada fila exactamente las de `trackingRowSchema`, y ningún correo sembrado ni apellidos. No se busca cualquier `@`, porque los e2e crean alias que lo contienen.

### PP-SEG-15 — Sin dependencias nuevas ni migraciones
- **Cubre**: RNF-SEG-01 · **Tipo**: automático
- **Pasos**: `git diff --stat origin/main...HEAD -- package-lock.json packages/db/migrations packages/db/src/schema`
- **Resultado esperado**: salida vacía.

## Pruebas globales del módulo

## Comprobaciones manuales

- Aspecto de «Seguimiento» frente a la captura de `diseño/` (filtros y estado vacío). Las filas son tarjetas.
- Aspecto de «Mi progreso» e Inicio (sin capturas del cliente: se derivan).
- Las tres pantallas en un móvil real.
- Rapidez de «Seguimiento» con el volumen real de residentes y módulos.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2027-01-02 — Revisión del arquitecto: PP-SEG-08 con logros, PP-SEG-09 y línea C de PP-SEG-14 (#48)
- 2027-01-01 — Plan rehecho sobre el diseño: PP-SEG-G1..G4, PP-SEG-01..06 actualizados (nombres de las pruebas) y PP-SEG-07..15 (#48)
- 2026-12-29 — PP-SEG-06 (#13)
- 2026-12-29 — La preparación usa el seed de pruebas `db:seed:test` (#6)
- 2026-12-26 — PP-SEG-05 (Q9, Q14) (#2)
- 2026-12-25 — Creado (#2)

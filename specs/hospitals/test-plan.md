# Plan de pruebas · Hospitales

Requisitos: [README](README.md) · Diseño: [design](design.md)

> **Issue #27 (consulta de plataforma)**: a su PR se le aplican **PP-HOS-G1..G3, PP-HOS-06, 07, 09 y 10..18**, además de PP-AUT-41..43, PP-REG-06, 07 y 16. PP-HOS-01..05 y 08 son del alta y gestión de hospitales y de perfiles, que aún no existen.

## Preparación

1. `npm run test:stack:up` (workflow). PostgreSQL y Garage son los del servidor, en la red `gvinfra`.
2. `npm run test:stack:run -- npm run db:migrate`
3. `npm run test:stack:run -- npm run db:seed:test`

En los casos con `-t`, Vitest sale con 0 aunque ningún nombre coincida: cada comando con `-t` (PP-HOS-12 a 17) solo vale si informa de **al menos 1 test superado**.

## Comprobaciones generales

### PP-HOS-G1 — Valme y `prueba` sembrados
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed.int.test.ts`
- **Resultado esperado**: salida 0; existen `valme` y `prueba`, cada uno con ≥1 administrador activo; existe una cuenta con rol de plataforma y sin membresía.

### PP-HOS-G2 — Lint, tipos y build
- **Pasos**: `npm run test:stack:run -- npm run lint`, `npm run test:stack:run -- npm run typecheck`, `npm run test:stack:run -- npm run build`, `npm run test:stack:run -- npm run check:specs`
- **Resultado esperado**: los cuatro con salida 0.

### PP-HOS-G3 — Tests unitarios, de integración y de extremo a extremo
- **Pasos**: `npm run test:stack:run -- npm test`, `npm run test:stack:run -- npm run test:integration`, `npm run test:stack:run -- npm run e2e`
- **Resultado esperado**: salida 0 en los tres, sin tests omitidos. El de extremo a extremo es la regresión de las pantallas actuales, que usan la sesión y `GET /api/me` (#27).

## Casos

### PP-HOS-01 — Crear hospital
- **Cubre**: CA-HOS-01, CA-HOS-02 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/hospitals.int.test.ts`
- **Resultado esperado**: salida 0; con uno o dos correos → 201 y, antes de ningún acceso, cada correo tiene cuenta sin verificar y membresía `admin` activa (CA-HOS-01, #6); con `adminEmails: []` → 422.

### PP-HOS-02 — Aislamiento entre hospitales
- **Cubre**: CA-HOS-03 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/isolation.int.test.ts`
- **Resultado esperado**: salida 0; todas las rutas con id ajeno devuelven 404.

### PP-HOS-03 — Alias por hospital
- **Cubre**: CA-HOS-04 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/profiles.alias.int.test.ts`
- **Resultado esperado**: salida 0.

### PP-HOS-04 — Rol de plataforma
- **Cubre**: CA-HOS-05 · **Tipo**: curl
- **Pasos**: `npm run test:stack:run -- curl -s -o /dev/null -w "%{http_code}" http://aeris-web:3000/api/hospitals`
- **Resultado esperado**: `401` (sin sesión). Con sesión de residente (en PP-HOS-01): 403.

### PP-HOS-05 — No dejar un hospital sin administrador
- **Cubre**: CA-HOS-06, CA-HOS-07, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.int.test.ts`
- **Resultado esperado**: salida 0; suspender, cambiar rol y baja del único admin → 409 `LastAdmin`; con dos admins, uno suspende al otro (204) y el segundo ya no puede suspender al primero (409).

### PP-HOS-06 — Concurrencia
- **Cubre**: CA-HOS-08, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.concurrent.int.test.ts`
- **Resultado esperado**: salida 0; en 20 repeticiones de dos suspensiones simultáneas queda siempre exactamente 1 admin activo.

### PP-HOS-07 — Disparador de BD
- **Cubre**: CA-HOS-09, CA-PLAT-09 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/last-admin.trigger.int.test.ts`
- **Resultado esperado**: salida 0; un `UPDATE membership SET status='suspended'` directo sobre el único admin falla al confirmar con el error del disparador.

### PP-HOS-08 — Último administrador de plataforma
- **Cubre**: CA-HOS-11 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-roles.int.test.ts`
- **Resultado esperado**: salida 0; retirar el último `platform_admin` → 409 `LastPlatformAdmin`. No aplica hasta que exista la gestión de roles de plataforma.

### PP-HOS-09 — Variables de un solo uso
- **Cubre**: RF-HOS-07 (arranque de plataforma), Valme sembrado · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/seed-once.int.test.ts`
- **Resultado esperado**: salida 0; en un esquema temporal vacío (#6), tras ejecutar el seed de producción con `PLATFORM_BOOTSTRAP_EMAIL` y `SEED_HOSPITAL_ADMINS`, una segunda ejecución con otros valores no crea cuentas, membresías ni roles de plataforma nuevos (las variables no se vuelven a leer).

### PP-HOS-10 — La plataforma ve lo mismo que el administrador
- **Cubre**: CA-HOS-10 · **Tipo**: Vitest + BD + Mailpit
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts --reporter=verbose`
- **Resultado esperado**: salida 0, sin omitidos; aparecen superados los casos de [design](design.md) §Tests de la consulta.

### PP-HOS-11 — Recorrido real contra la aplicación
- **Cubre**: CA-HOS-10, 12, 14, 17 · **Tipo**: automático
- **Precondiciones**: preparación con `db:seed:test`. Pide un enlace para `plataforma@aeris.example` (máximo 5 por hora). Si el paso falla a medias, sus escrituras esperadas son todas rechazadas, así que se puede repetir.
- **Pasos**:

```sh
npm run test:stack:run -- node -e '
const B="http://aeris-web:3000",M="http://aeris-mailpit:8025",E="plataforma@aeris.example";
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const api=(p,o={})=>fetch(B+p,{method:o.m||"GET",headers:{...(o.c?{cookie:o.c}:{}),...(o.b?{"content-type":"application/json"}:{})},body:o.b&&JSON.stringify(o.b)});
const get=async(p,c)=>(await api(p,{c})).json();
const cookie=(r)=>r.headers.get("set-cookie").split(";")[0];
(async()=>{
await fetch(M+"/api/v1/search?query=to:"+E,{method:"DELETE"});
await api("/api/auth/magic-link",{m:"POST",b:{email:E}});
let token;
for(let i=0;i<50&&!token;i++){await wait(200);const s=await (await fetch(M+"/api/v1/search?query=to:"+E)).json();if(s.messages.length){const d=await (await fetch(M+"/api/v1/message/"+s.messages[0].ID)).json();token=/token=([\w-]+)/.exec(d.Text)?.[1];}}
let c=cookie(await api("/api/auth/redeem",{m:"POST",b:{token}}));
let me=await get("/api/me",c);
const id=(slug)=>me.platformHospitals.find((h)=>h.slug===slug).id;
console.log("A",me.hospital,me.membership,me.memberships.length,(await api("/api/courses",{c})).status);
c=cookie(await api("/api/session/switch",{m:"POST",c,b:{hospitalId:id("valme")}}));
me=await get("/api/me",c);
const courses=(await get("/api/courses",c)).courses;
const r1="/api/courses/"+courses.find((x)=>x.name==="R1").id;
const students=(await get(r1+"/students",c)).students;
console.log("B",me.hospital.slug,me.membership,courses.map((x)=>x.name).join(","),students.find((s)=>s.email==="residente1@valme.example")?.firstName);
const before=JSON.stringify([students,await get(r1+"/invitations",c)]);
const post=(p,b,m="POST")=>api(p,{m,c,b}).then((r)=>r.status);
const none="01900000-0000-7000-8000-000000000000";
console.log("C",await post(r1+"/invitations",{email:"nadie27@aeris.example",alias:"Nadie27",role:"resident"}),await post(r1+"/invitations/"+none,undefined,"DELETE"),await post(r1+"/enrollments",{email:"residente2@valme.example",role:"tutor"}),await post("/api/me/profile",{firstName:"Nombre",lastName:"Ficticio",alias:"Plataforma"},"PATCH"));
console.log("D",before===JSON.stringify([(await get(r1+"/students",c)).students,await get(r1+"/invitations",c)]),(await get("/api/me",c)).memberships.length);
c=cookie(await api("/api/session/switch",{m:"POST",c,b:{hospitalId:id("prueba")}}));
console.log("E",(await api(r1+"/students",{c})).status,(await api(r1+"/invitations",{c})).status);
await api("/api/auth/logout",{m:"POST",c});
})();
'
```

- **Resultado esperado**, línea a línea: `A null null 0 403`; `B valme null R1,R2,R3,R4,R5 Nombre` (el último valor es el nombre ficticio que el seed pone al residente); `C 403 403 403 403`; `D true 0`; `E 404 404`.

### PP-HOS-12 — Ninguna escritura
- **Cubre**: CA-HOS-12 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "no modifica nada"`
- **Resultado esperado**: salida 0.

### PP-HOS-13 — Sin práctica privada
- **Cubre**: CA-HOS-13 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/privacy.int.test.ts`
  2. `npm run test:stack:run -- npx vitest run packages/shared/src/permissions.test.ts -t "consulta de plataforma"`
- **Resultado esperado**: salida 0 en ambos; con datos privados en el hospital, ninguna respuesta a la plataforma los contiene ni cambia con ellos, y `study.use`, `attempt.use`, `case.decide` y `progress.read` se le deniegan.

### PP-HOS-14 — Aislamiento en la consulta
- **Cubre**: CA-HOS-14 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "otro hospital"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "sin hospital"`
- **Resultado esperado**: salida 0 en ambos (404 y 403).

### PP-HOS-15 — Sin rol de plataforma
- **Cubre**: CA-HOS-15 · **Tipo**: Vitest + BD
- **Pasos**: `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "sin rol de plataforma"`
- **Resultado esperado**: salida 0.

### PP-HOS-16 — Pérdida del acceso
- **Cubre**: CA-HOS-16 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "retirar el rol"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "archivar el hospital"`
- **Resultado esperado**: salida 0 en ambos.

### PP-HOS-17 — No cuenta como miembro
- **Cubre**: CA-HOS-17, RF-HOS-09 · **Tipo**: Vitest + BD
- **Pasos**:
  1. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "no cuenta como miembro"`
  2. `npm run test:stack:run -- npx vitest run apps/server/test/platform-view.int.test.ts -t "miembro con rol menor"`
- **Resultado esperado**: salida 0 en ambos. El ranking aún no existe y no se comprueba.

### PP-HOS-18 — Información actualizada
- **Cubre**: RF-HOS-10 · **Tipo**: automático
- **Pasos**:
  1. `npm run test:stack:run -- sh -c 'for k in "en solo lectura cualquier hospital activo" "Vista de residente" "Quiénes somos" "fecha de último acceso" "selector de hospital"; do grep "^| 2026-12-30 |.*| Responsable del proyecto |" requisites.md | grep -q -- "$k" || echo FALTA "$k"; done'`
  2. `npm run test:stack:run -- sh -c 'for k in "puede consultar, en solo lectura, cualquier hospital activo" "los administradores del hospital y el rol de plataforma"; do grep -q -- "$k" CLAUDE.md || echo FALTA "$k"; done; grep -n "no ve datos de negocio" CLAUDE.md || true'`
  3. `npm run test:stack:run -- sh -c 'grep -c "El administrador de la plataforma puede consultar los datos" apps/web/public/condiciones.html; grep -c "Los tutores ven tu alias" apps/web/public/condiciones.html'`
  4. `npm run test:stack:run -- sh -c 'grep -i "vista de residente" CLAUDE.md || true; grep -c "Los simulacros y los casos no afectan" CLAUDE.md'`
- **Resultado esperado**: (1) y (2) sin salida; (3) `1` y `1`; (4) solo `1` (no queda ninguna mención de la vista de residente).

## Comprobaciones manuales

Pantalla `/plataforma/hospitales` (fuera del piloto).

- (#27) Validar con el delegado de protección de datos la consulta de datos personales entre hospitales y el texto de `condiciones.html`.

## Limpieza

La hace el workflow.

## Historial de cambios

- 2026-12-30 — Consulta de plataforma: PP-HOS-G2, G3 y 10..18; PP-HOS-08 queda para CA-HOS-11 (#27)
- 2026-12-30 — Revisión del arquitecto: e2e en PP-HOS-G3, regla de `-t`, nombre en PP-HOS-11, tutores y `CLAUDE.md` en PP-HOS-18 (#27)
- 2026-12-29 — `db:seed:test`, URL `aeris-web`, PP-HOS-01 (CA-HOS-01) y PP-HOS-09 en esquema vacío propio (#6)
- 2026-12-25 — Creado (#2)
- 2026-12-26 — PP-HOS-05..08 (mínimo un administrador, plataforma) (#2)
- 2026-12-26 — PP-HOS-09 variables de un solo uso (#2, revisión del arquitecto)

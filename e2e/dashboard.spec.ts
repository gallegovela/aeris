// Paneles de inicio por rol y consulta de plataforma. La base se comparte con
// otros tests: no se esperan cifras exactas, solo secciones, textos y acciones.
import { expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, ownIp, signIn } from "./support/access";
import { addMember, addPlatformAdmin, addValmeMember, uniqueEmail } from "./support/db";

const VALME = "Hospital Universitario de Valme";
const PRUEBA = "Hospital de Prueba";
const ITINERARY = "Cirugía General y Digestiva";

test.use({ extraHTTPHeaders: ownIp() });

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Principal" });
const course = (page: Page, name: string) =>
  region(page, "Personas por curso")
    .getByRole("listitem")
    .filter({ hasText: `${name} · ${ITINERARY}` });
const selector = (page: Page) =>
  page.getByRole("banner").getByRole("combobox", { name: "Hospital" });

async function expectComingSoon(page: Page, blocks: string[]): Promise<void> {
  await expect(region(page, "Próximamente").getByRole("heading", { level: 3 })).toHaveText(blocks);
}

async function expectAdminPanel(page: Page): Promise<void> {
  for (const name of [
    "Usuarios activos",
    "Altas y suspensiones",
    "Invitaciones",
    "Personas por curso",
  ]) {
    await expect(region(page, name)).toBeVisible();
  }
  await expectComingSoon(page, ["Contenido", "Preguntas confirmadas", "Logros por validar"]);
}

async function openCourse(page: Page, name: string): Promise<void> {
  await page.goto("/cursos");
  await page.getByRole("link", { name: `${name} · ${ITINERARY}` }).click();
  await expect(region(page, "Alumnos")).toBeVisible();
}

// Cubre: CA-DSH-01
test("rol mayor: administrador sobre tutor y tutor sobre residente", async ({ page, request }) => {
  const admin = uniqueEmail("panel-admin-tutor");
  await addValmeMember(admin, { admin: true, tutor: ["R2"] });
  await signIn(page, request, admin);
  await expectAdminPanel(page);
  await expect(region(page, "Alumnos por curso")).toHaveCount(0);

  await page.context().clearCookies();
  const tutor = uniqueEmail("panel-tutor-residente");
  await addValmeMember(tutor, { tutor: ["R1"], resident: "R2" });
  await signIn(page, request, tutor);
  await expect(region(page, "Alumnos por curso")).toBeVisible();
  await expect(region(page, "Usuarios activos")).toHaveCount(0);
  await expect(
    region(page, "Próximamente").getByRole("heading", { name: "Mis módulos" }),
  ).toHaveCount(0);
});

// Cubre: CA-DSH-01
test("rol mayor: plataforma sobre administrador, con el panel del hospital debajo", async ({
  page,
  request,
}) => {
  const email = uniqueEmail("panel-plat-admin");
  await addValmeMember(email, { admin: true });
  await addPlatformAdmin(email);
  await signIn(page, request, email);

  await expect(region(page, "Todos los hospitales")).toBeVisible();
  await expect(region(page, VALME).getByRole("region", { name: "Usuarios activos" })).toBeVisible();
  await expect(line(page, "Solo consulta")).toHaveCount(0);
});

// Cubre: CA-DSH-03
test("curso sin tutor: el administrador ve el aviso", async ({ page, request }) => {
  const email = uniqueEmail("panel-sin-tutor");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);

  await expectAdminPanel(page);
  await expect(course(page, "R3")).toContainText("Curso sin tutor");
});

// Cubre: CA-DSH-04
test("tutor: solo sus cursos y sus invitaciones", async ({ page, request }) => {
  const email = uniqueEmail("panel-tutor");
  await addValmeMember(email, { tutor: ["R2"] });
  await signIn(page, request, email);

  const courses = region(page, "Alumnos por curso").getByRole("listitem");
  await expect(courses).toHaveCount(1);
  await expect(courses).toContainText(`R2 · ${ITINERARY}`);
  await expect(region(page, "Actividad")).toContainText("Alumnos que han entrado en 7 días");
  await expect(region(page, "Invitaciones")).toContainText("Mis invitaciones pendientes");
  await expect(region(page, "Avance")).toContainText("Preguntas hechas");
  await expect(region(page, "Atención")).toContainText("Residentes con retraso o fuera de plazo");
  await expectComingSoon(page, ["Preguntas confirmadas", "Fechas límite", "Logros por validar"]);
});

// Cubre: CA-DSH-05
test("residente: bienvenida, curso y bloques Próximamente", async ({ page, request }) => {
  const email = uniqueEmail("panel-residente");
  await addValmeMember(email, { resident: "R2" });
  await signIn(page, request, email);

  await expect(page.getByRole("heading", { level: 1, name: "Hola, Nombre" })).toBeVisible();
  await expect(line(page, `Residente · R2 · ${ITINERARY}`)).toBeVisible();
  for (const name of ["Continuar estudiando", "Mis módulos", "Fecha límite"]) {
    await expect(region(page, name)).toBeVisible();
  }
  await expectComingSoon(page, ["Mi actividad", "Puntos", "Ranking", "Logros"]);
  for (const path of ["admin", "tutor", "platform"]) {
    expect((await page.request.get(`/api/dashboard/${path}`)).status()).toBe(403);
  }
});

// Cubre: CA-DSH-07
test("plataforma: una fila por hospital activo y los totales", async ({ page, request }) => {
  const email = uniqueEmail("panel-plataforma");
  await addPlatformAdmin(email);
  await signIn(page, request, email);

  const all = region(page, "Todos los hospitales");
  await expect(all.getByRole("heading", { level: 3, name: VALME })).toBeVisible();
  await expect(all.getByRole("heading", { level: 3, name: PRUEBA })).toBeVisible();
  await expect(region(page, "Totales")).toContainText("Cursos sin tutor");
  await expect(all).toContainText("quien está en dos hospitales cuenta dos veces");
  await expect(all).toContainText("Elige un hospital para ver su panel.");
  await expect(region(page, "Usuarios activos")).toHaveCount(0);
});

// Cubre: CA-DSH-08
test("consulta de plataforma: panel, menú, cursos y alumnos sin escritura", async ({
  page,
  request,
}) => {
  const resident = uniqueEmail("panel-consultado");
  await addValmeMember(resident, { resident: "R1" });
  const email = uniqueEmail("panel-consulta");
  await addPlatformAdmin(email);
  await signIn(page, request, email);

  await selector(page).selectOption({ label: VALME });
  await expect(line(page, "Solo consulta")).toBeVisible();
  await expect(page).toHaveURL(/\/inicio$/);
  await expectAdminPanel(page);
  await expect(line(page, "Acceso no disponible")).toHaveCount(0);
  await expect(mainNav(page).getByRole("listitem").filter({ hasText: "Perfiles" })).toBeVisible();

  await openCourse(page, "R1");
  await expect(region(page, "Alumnos")).toContainText(resident);
  await expect(line(page, "Solo consulta")).toBeVisible();
  await expect(region(page, "Invitaciones")).toBeVisible();
  await expect(region(page, "Invitar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retirar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Inscribir en este curso" })).toHaveCount(0);
});

// Cubre: CA-DSH-09
test("tutor con plataforma: escribe en su curso y no en los ajenos", async ({ page, request }) => {
  const email = uniqueEmail("panel-tutor-plat");
  await addValmeMember(email, { tutor: ["R1"] });
  await addPlatformAdmin(email);
  await signIn(page, request, email);

  await openCourse(page, "R1");
  await expect(region(page, "Invitar")).toBeVisible();

  await openCourse(page, "R2");
  await expect(region(page, "Invitaciones")).toBeVisible();
  await expect(region(page, "Invitar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retirar" })).toHaveCount(0);

  const id = new URL(page.url()).pathname.split("/").at(-1);
  const response = await page.request.post(`/api/courses/${id}/invitations`, {
    // La escritura exige el origen de la aplicación.
    headers: { origin: new URL(page.url()).origin },
    data: { email: uniqueEmail("ajena"), alias: "Ajena", role: "resident" },
  });
  expect(response.status()).toBe(404);
});

const PHONE = [
  { name: "plataforma", options: { admin: true }, platform: true, ready: "Usuarios activos" },
  { name: "administrador", options: { admin: true }, platform: false, ready: "Usuarios activos" },
  { name: "tutor", options: { tutor: ["R1"] }, platform: false, ready: "Alumnos por curso" },
  { name: "residente", options: { resident: "R1" }, platform: false, ready: "Próximamente" },
];

// Cubre: CA-DSH-11
for (const panel of PHONE) {
  test(`390: el panel de ${panel.name} no desborda`, async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const email = uniqueEmail("un-correo-bastante-largo-del-panel");
    await addMember(email, "valme", panel.options);
    if (panel.platform) await addPlatformAdmin(email);
    await signIn(page, request, email);

    await expect(region(page, panel.ready)).toBeVisible();
    if (panel.platform) await expect(region(page, "Totales")).toBeVisible();
    await expectNoOverflow(page);
  });
}

// Cubre: CA-DSH-12
test("condiciones: explica el último acceso", async ({ page }) => {
  await page.goto("/condiciones.html");

  const body = page.locator("body");
  await expect(body).toContainText("fecha (solo el día) de tu último acceso");
  await expect(body).toContainText("últimos 7 y 30 días");
  await expect(body).toContainText("Nadie ve la fecha de una persona concreta: solo totales.");
});

// «Mi progreso», «Seguimiento» y sus cifras de Inicio. La base se comparte con
// otros tests: módulos propios y ninguna cifra global.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, ownIp, signIn } from "./support/access";
import {
  addMember,
  addModule,
  addPlatformAdmin,
  addValmeMember,
  earlierThanAnyDueDate,
  uniqueEmail,
} from "./support/db";

const VALME = "Hospital Universitario de Valme";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

/** Publicado para R2, con tres preguntas numeradas. */
async function published(name: string, options: { mandatory?: boolean; dueDate?: string } = {}) {
  const full = unique(name);
  const id = await addModule({
    name: full,
    courses: ["R2"],
    published: true,
    questions: 3,
    numbered: true,
    mandatory: true,
    ...options,
  });
  return { id, name: full };
}

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
  name = "progreso",
): Promise<string> {
  const email = uniqueEmail(name);
  await addValmeMember(email, options);
  await signIn(page, request, email);
  return email;
}

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const card = (page: Page, text: string) =>
  main(page).getByRole("listitem").filter({ hasText: text });
const heading = (page: Page, position: number) =>
  page.getByRole("heading", { level: 2, name: `Pregunta ${position}`, exact: true });

async function open(page: Page, path: "/mi-progreso" | "/seguimiento"): Promise<void> {
  await page.goto(path);
  const name = path === "/mi-progreso" ? "Mi progreso" : "Seguimiento";
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

// Cubre: CA-SEG-13
test("retomar: abre la primera pendiente y no cambia «Continuar con el estudio»", async ({
  page,
  request,
}) => {
  const module = await published("Retomar");
  await enterAs(page, request, { resident: "R2" });

  // El cursor queda en la tercera.
  await page.goto(`/modulos/${module.id}/estudio`);
  await expect(heading(page, 1)).toBeVisible();
  const saved = page.waitForResponse((response) => response.url().endsWith("/cursor"));
  await page.getByRole("button", { name: "Pregunta 3: pendiente" }).click();
  expect((await saved).status()).toBe(204);

  await open(page, "/mi-progreso");
  await card(page, module.name).getByRole("link", { name: "Retomar" }).click();
  await expect(heading(page, 1)).toBeVisible();

  // Abrir no guarda el cursor.
  await page.goto(`/modulos/${module.id}`);
  await main(page).getByRole("link", { name: "Continuar con el estudio" }).click();
  await expect(heading(page, 3)).toBeVisible();

  await open(page, "/mi-progreso");
  await card(page, module.name).getByRole("link", { name: "Retomar" }).click();
  await page.getByRole("radio", { name: "A. Opción 1" }).check();
  await page.getByRole("button", { name: "Confirmar respuesta" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Respuesta correcta");

  await open(page, "/mi-progreso");
  await expect(card(page, module.name)).toContainText("1 hechas · 2 pendientes");
  await card(page, module.name).getByRole("link", { name: "Retomar" }).click();
  await expect(heading(page, 2)).toBeVisible();
});

// Cubre: CA-SEG-08
test("vacío: el administrador de un hospital sin residentes", async ({ page, request }) => {
  // Ningún e2e inscribe residentes en el Hospital de Prueba.
  const email = uniqueEmail("seguimiento-vacio");
  await addMember(email, "prueba", { admin: true });
  await signIn(page, request, email);

  await open(page, "/seguimiento");
  await expect(main(page).getByText("Sin residentes activos")).toBeVisible();
  await expect(
    main(page).getByText(
      "El seguimiento aparece cuando un residente aprobado tiene un módulo asignado.",
    ),
  ).toBeVisible();
  await expect(main(page).getByRole("combobox", { name: "Módulo" })).toHaveCount(0);
});

// Cubre: CA-SEG-07, CA-SEG-14
test("tutor: filtra su seguimiento y ve Avance y Atención en Inicio", async ({
  page,
  browser,
  request,
}) => {
  const module = await published("Vencido del tutor", { dueDate: "2020-01-01" });
  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  await enterAs(await context.newPage(), request, { resident: "R2" });
  await context.close();
  await enterAs(page, request, { tutor: ["R2"] });

  await expect(region(page, "Avance")).toContainText(/\d+ \/ \d+/);
  await expect(region(page, "Atención")).toContainText("Residentes con retraso o fuera de plazo");

  await open(page, "/seguimiento");
  await main(page).getByRole("combobox", { name: "Módulo" }).selectOption({ label: module.name });
  await main(page).getByRole("checkbox", { name: "Solo retrasos" }).check();
  const rows = card(page, module.name);
  await expect(rows.first()).toContainText("Fuera de plazo");
  await expect(rows.first()).toContainText("0 hechas · 3 pendientes");
  await expect(rows.first()).toContainText("Fecha límite: 01/01/2020");
});

// Cubre: CA-SEG-15
test("plataforma: consulta el seguimiento del hospital", async ({ page, browser, request }) => {
  const module = await published("Consultado");
  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  await enterAs(await context.newPage(), request, { resident: "R2" });
  await context.close();

  const email = uniqueEmail("seguimiento-plataforma");
  await addPlatformAdmin(email);
  await signIn(page, request, email);
  await page
    .getByRole("banner")
    .getByRole("combobox", { name: "Hospital" })
    .selectOption({ label: VALME });
  await expect(line(page, "Solo consulta")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Seguimiento" })
    .click();
  await main(page).getByRole("combobox", { name: "Módulo" }).selectOption({ label: module.name });
  await expect(card(page, module.name).first()).toContainText("Sin ritmo");
});

// Cubre: CA-SEG-16
test("no obligatorio: sale en Mi progreso y no en Seguimiento", async ({
  page,
  browser,
  request,
}) => {
  const module = await published("Voluntario", { mandatory: false });
  // Con uno obligatorio hay filas y, por tanto, filtros.
  await published("Obligatorio de referencia");
  await enterAs(page, request, { resident: "R2" });
  await open(page, "/mi-progreso");
  await expect(card(page, module.name)).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const tutor = await context.newPage();
  await enterAs(tutor, request, { tutor: ["R2"] });
  await open(tutor, "/seguimiento");
  await expect(main(tutor).getByRole("combobox", { name: "Módulo" })).toBeVisible();
  await expect(main(tutor).getByRole("option", { name: module.name })).toHaveCount(0);
  await expect(card(tutor, module.name)).toHaveCount(0);
  await context.close();
});

// Cubre: CA-SEG-18
test("residente: Inicio sale de su avance", async ({ page, request }) => {
  // Se continúa el de fecha límite más antigua; la base no se limpia entre
  // ejecuciones.
  const oldest = await published("El más atrasado", { dueDate: await earlierThanAnyDueDate() });
  const next = await published("El siguiente plazo", { dueDate: "2090-01-01" });
  await enterAs(page, request, { resident: "R2" });

  await expect(region(page, "Continuar estudiando")).toContainText(oldest.name);
  const modules = region(page, "Mis módulos").getByRole("listitem");
  await expect(modules.filter({ hasText: oldest.name })).toContainText("Fuera de plazo");
  await expect(modules.filter({ hasText: next.name })).toContainText("0 %");
  // Otros e2e pueden publicar módulos con un plazo anterior a este.
  await expect(region(page, "Fecha límite")).toContainText(/ · \d{2}\/\d{2}\/\d{4}/);

  await region(page, "Mis módulos").getByRole("link", { name: "Ver mi progreso" }).click();
  await expect(card(page, next.name)).toContainText("Fecha límite: 01/01/2090");
  await page.goto("/inicio");
  await region(page, "Continuar estudiando").getByRole("link", { name: "Retomar" }).click();
  await expect(page).toHaveURL(new RegExp(`/modulos/${oldest.id}/estudio\\?desde=pendiente$`));
});

// Cubre: CA-SEG-17
test("390: Mi progreso, Seguimiento e Inicio no desbordan", async ({
  page,
  browser,
  request,
}) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  const module = await published("Un-módulo-de-nombre-bastante-largo-para-el-móvil");
  await enterAs(page, request, { resident: "R2" }, "un-correo-bastante-largo-del-progreso");
  await expect(region(page, "Mis módulos")).toContainText(module.name);
  await expectNoOverflow(page);
  await open(page, "/mi-progreso");
  await expect(card(page, module.name)).toBeVisible();
  await expectNoOverflow(page);

  const context = await browser.newContext({ extraHTTPHeaders: ownIp(), viewport });
  const tutor = await context.newPage();
  await enterAs(tutor, request, { tutor: ["R2"] });
  await expect(region(tutor, "Avance")).toBeVisible();
  await expectNoOverflow(tutor);
  await open(tutor, "/seguimiento");
  await expect(card(tutor, module.name).first()).toBeVisible();
  await expectNoOverflow(tutor);
  await context.close();
});

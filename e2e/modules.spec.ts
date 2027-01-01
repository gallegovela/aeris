// Módulos: catálogo, configuración, publicación y ficha.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import { addModule, addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("modulos");
  await addValmeMember(email, options);
  await signIn(page, request, email);
  await page.goto("/modulos");
  await expect(page.getByRole("heading", { level: 1, name: "Módulos formativos" })).toBeVisible();
}

const card = (page: Page, name: string) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: name });

const dialog = (page: Page) => page.getByRole("dialog", { name: "Configurar módulo" });

async function configure(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: `Configurar módulo ${name}` }).click();
  await expect(dialog(page).getByLabel("Nombre del módulo")).toHaveValue(name);
}

async function save(page: Page): Promise<void> {
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
}

// Cubre: CA-MOD-01, CA-MOD-13
test("catálogo: pestañas y buscador del docente; el residente, sin herramientas", async ({
  page,
  browser,
  request,
}) => {
  const tag = randomBytes(4).toString("hex");
  const late = `Urgencias básico ${tag}`;
  const draft = `Borrador ${tag}`;
  await addModule({
    name: late,
    courses: ["R2"],
    published: true,
    questions: 2,
    dueDate: "2026-01-31",
  });
  await addModule({ name: draft, courses: ["R2"] });

  await enterAs(page, request, { tutor: ["R2"] });
  await expect(page.getByRole("button", { name: /^Todos \d+$/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByLabel("Buscar módulo").fill(`BASICO ${tag}`);
  await expect(card(page, late)).toContainText("Publicado");
  await expect(card(page, draft)).toHaveCount(0);
  await page.getByLabel("Buscar módulo").fill(tag);
  await page.getByRole("button", { name: /^Borradores \d+$/ }).click();
  await expect(card(page, draft)).toContainText("Borrador");
  await expect(card(page, late)).toHaveCount(0);
  await page.getByRole("button", { name: "Vista de lista" }).click();
  await expect(page.getByRole("button", { name: "Vista de lista" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(card(page, draft)).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const resident = await context.newPage();
  await enterAs(resident, request, { resident: "R2" });
  await expect(card(resident, late)).toContainText("Fuera de plazo");
  await expect(card(resident, late)).toContainText("0 de 2 preguntas");
  await expect(card(resident, draft)).toHaveCount(0);
  await expect(resident.getByRole("button", { name: /^Todos/ })).toHaveCount(0);
  await expect(
    resident.getByRole("main").getByRole("link", { name: /Banco de preguntas/ }),
  ).toHaveCount(0);
  await expect(resident.getByRole("button", { name: /Configurar módulo/ })).toHaveCount(0);
  await expect(resident.getByRole("button", { name: "Crear módulo" })).toHaveCount(0);
  await context.close();
});

// Cubre: CA-MOD-02, CA-MOD-03
test("crear y configurar: nace borrador y sin preguntas no se publica", async ({
  page,
  request,
}) => {
  const name = unique("Nuevo");
  await enterAs(page, request, { tutor: ["R2"] });
  await page.getByRole("button", { name: "Crear módulo" }).click();
  await dialog(page).getByLabel("Nombre del módulo").fill(name);
  await dialog(page).getByLabel("Hígado").check();
  await dialog(page).getByLabel("Descripción").fill("Descripción ficticia");
  await dialog(page).getByLabel("R2", { exact: true }).check();
  await save(page);
  await expect(dialog(page)).toBeHidden();
  await expect(card(page, name)).toContainText("Borrador");

  await configure(page, name);
  await expect(dialog(page).getByLabel("Hígado")).toBeChecked();
  await expect(dialog(page).getByLabel("R2", { exact: true })).toBeChecked();
  await dialog(page).getByLabel("Publicar para residentes asignados").check();
  await save(page);
  await expect(dialog(page).getByRole("alert")).toContainText(
    "Los cambios se han guardado, pero no se ha publicado.",
  );
  await expect(dialog(page).getByRole("alert")).toContainText(
    "Para publicar hace falta al menos una pregunta.",
  );
  await dialog(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(card(page, name)).toContainText("Borrador");
});

// Cubre: CA-MOD-03, CA-MOD-09
test("publicar y despublicar: el residente lo ve solo publicado", async ({
  page,
  browser,
  request,
}) => {
  const name = unique("Publicable");
  const id = await addModule({ name, courses: ["R2"], questions: 1 });
  await enterAs(page, request, { tutor: ["R2"] });
  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const resident = await context.newPage();
  await enterAs(resident, request, { resident: "R2" });
  await expect(card(resident, name)).toHaveCount(0);

  await configure(page, name);
  await dialog(page).getByLabel("Publicar para residentes asignados").check();
  await save(page);
  await expect(card(page, name)).toContainText("Publicado");
  await resident.reload();
  await expect(card(resident, name)).toBeVisible();

  await configure(page, name);
  await dialog(page).getByLabel("Publicar para residentes asignados").uncheck();
  await save(page);
  await expect(card(page, name)).toContainText("Borrador");
  await resident.reload();
  await expect(resident.getByRole("heading", { name: "Módulos formativos" })).toBeVisible();
  await expect(card(resident, name)).toHaveCount(0);
  await resident.goto(`/modulos/${id}`);
  await expect(resident.getByRole("alert")).toHaveText("No encontrado.");
  await context.close();
});

// Cubre: CA-MOD-14
test("ficha: datos, actividades sin construir y enlaces externos", async ({ page, request }) => {
  const name = unique("Ficha");
  await addModule({ name, courses: ["R2"], questions: 1 });
  await enterAs(page, request, { tutor: ["R2"] });
  await configure(page, name);
  await dialog(page).getByLabel("Temario trimestral").fill("Apendicitis\nColecistitis");
  await dialog(page).getByLabel("Inicio").fill("2026-01-01");
  await dialog(page).getByLabel("Fecha límite").fill("2026-03-31");
  await dialog(page).getByLabel("Mostrar aviso de contenido piloto").check();
  await dialog(page).getByRole("button", { name: "Añadir recurso" }).click();
  await dialog(page).getByLabel("Título").fill("Guía ficticia");
  await dialog(page).getByLabel("Enlace HTTPS").fill("https://example.org/guia");
  await save(page);
  await expect(dialog(page)).toBeHidden();

  await card(page, name).getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: "Temario" }).getByRole("listitem")).toHaveText([
    "Apendicitis",
    "Colecistitis",
  ]);
  await expect(main.getByText("Inicio: 01/01/2026")).toBeVisible();
  await expect(main.getByText("Fecha límite: 31/03/2026")).toBeVisible();
  await expect(main.getByText("Banco piloto pendiente de revisión docente")).toBeVisible();
  await expect(main.getByRole("link", { name: "Banco de preguntas" })).toHaveAttribute(
    "href",
    /^\/banco\/[0-9a-f-]{36}$/,
  );
  const study = main.getByRole("button", { name: /^Continuar con el estudio/ });
  await expect(study).toBeDisabled();
  await expect(study).toContainText("Próximamente");
  // El docente entra a los casos por el banco, no por la ficha.
  for (const role of ["button", "link"] as const) {
    await expect(main.getByRole(role, { name: /^Casos clínicos/ })).toHaveCount(0);
  }
  await expect(main.getByRole("button", { name: /^Generar simulacro/ })).toHaveCount(0);
  const link = main.getByRole("link", { name: "Guía ficticia" });
  await expect(link).toHaveAttribute("href", "https://example.org/guia");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

// Cubre: CA-MOD-13, CA-MOD-14
test("390: catálogo, diálogo y ficha no desbordan en un móvil", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = unique("Un-módulo-de-nombre-bastante-largo-para-el-móvil");
  await addModule({ name, courses: ["R2"] });
  await enterAs(page, request, { tutor: ["R2"] });

  await expect(card(page, name)).toBeVisible();
  await expectNoOverflow(page);
  await configure(page, name);
  const overflow = await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expectNoOverflow(page);
  await dialog(page).getByRole("button", { name: "Cerrar" }).click();
  await card(page, name).getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectNoOverflow(page);
});

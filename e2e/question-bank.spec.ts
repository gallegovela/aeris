// Banco de preguntas: alta, publicación, vista previa, filtros, edición y CSV.
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import { addModule, addPlatformAdmin, addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("banco");
  await addValmeMember(email, options);
  await signIn(page, request, email);
}

const main = (page: Page) => page.getByRole("main");
const questions = (page: Page) => page.getByRole("list", { name: "Preguntas" });
const form = (page: Page) => page.getByRole("dialog", { name: "Pregunta", exact: true });

async function openBank(page: Page, id: string): Promise<void> {
  await page.goto(`/banco/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Banco de preguntas" })).toBeVisible();
  await expect(main(page).getByText(/^\d+ preguntas? · \d+ temas?$/)).toBeVisible();
}

async function addQuestion(page: Page, topic: string, stem: string): Promise<void> {
  await page.getByRole("button", { name: "Nueva pregunta" }).click();
  const dialog = form(page);
  await dialog.getByLabel("Tema").fill(topic);
  await dialog.getByLabel("Enunciado").fill(stem);
  await dialog.getByLabel("Número de opciones").selectOption("2");
  await dialog.getByLabel("Opción A").fill("Respuesta ficticia uno");
  await dialog.getByLabel("Opción B").fill("Respuesta ficticia dos");
  await dialog.getByLabel("Correcta B").check();
  await dialog.getByLabel("Comentario explicativo").fill("Comentario ficticio.");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toBeHidden();
}

// Cubre: CA-BNK-08
test("crear y publicar: el residente ve «1 pregunta»", async ({ page, browser, request }) => {
  const name = unique("Banco publicable");
  const id = await addModule({ name, courses: ["R2"] });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBank(page, id);
  await expect(main(page).getByText("Borrador", { exact: true })).toBeVisible();
  await expect(main(page).getByText("Todavía no hay preguntas")).toBeVisible();

  await addQuestion(page, "Tema ficticio", "Enunciado ficticio");
  await expect(main(page).getByText("1 pregunta · 1 tema")).toBeVisible();

  await page.getByRole("button", { name: "Configurar módulo" }).click();
  const configure = page.getByRole("dialog", { name: "Configurar módulo" });
  await configure.getByLabel("Publicar para residentes asignados").check();
  await configure.getByRole("button", { name: "Guardar" }).click();
  await expect(configure).toBeHidden();
  await expect(main(page).getByText("Publicado", { exact: true })).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const resident = await context.newPage();
  await enterAs(resident, request, { resident: "R2" });
  await resident.goto("/modulos");
  await expect(main(resident).getByRole("listitem").filter({ hasText: name })).toContainText(
    "1 pregunta",
  );
  await context.close();
});

// Cubre: CA-BNK-12
test("vista previa: muestra la solución y no guarda nada", async ({ page, request }) => {
  const id = await addModule({ name: unique("Vista previa"), courses: ["R2"], questions: 1 });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBank(page, id);

  const writes: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() !== "GET" && new URL(sent.url()).pathname.startsWith("/api/")) {
      writes.push(`${sent.method()} ${sent.url()}`);
    }
  });
  await page.getByRole("button", { name: "Vista previa 1" }).click();
  const preview = page.getByRole("dialog", { name: "Vista previa" });
  await expect(preview.getByText("Vista previa: no se guarda nada")).toBeVisible();
  const confirm = preview.getByRole("button", { name: "Confirmar respuesta" });
  await expect(confirm).toBeDisabled();
  await expect(preview.getByText("Comentario ficticio.")).toHaveCount(0);
  await preview.getByRole("radio", { name: "B. Opción 2" }).check();
  await confirm.click();

  await expect(preview.getByRole("status")).toHaveText("Respuesta incorrecta");
  await expect(preview.getByText("Correcta: A")).toBeVisible();
  await expect(preview.getByText("Comentario ficticio.")).toBeVisible();
  await expect(preview.getByRole("radio", { name: "A. Opción 1" })).toBeDisabled();
  expect(writes).toEqual([]);
});

// Cubre: CA-BNK-16
test("menú y filtros: resumen, buscador, tema y aviso de temario", async ({ page, request }) => {
  const name = unique("Filtros");
  await addModule({ name, courses: ["R2"] });
  await enterAs(page, request, { tutor: ["R2"] });
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", {
    name: "Banco de preguntas",
  }).click();
  await expect(page).toHaveURL(/\/banco$/);
  await page.getByLabel("Módulo").selectOption({ label: name });
  await expect(page).toHaveURL(/\/banco\/[0-9a-f-]{36}$/);

  // El temario se escribe desde el propio banco: la cabecera y los avisos cambian.
  await page.getByRole("button", { name: "Configurar módulo" }).click();
  const configure = page.getByRole("dialog", { name: "Configurar módulo" });
  await configure.getByLabel("Temario trimestral").fill("Apendicitis");
  await configure.getByRole("button", { name: "Guardar" }).click();
  await expect(configure).toBeHidden();

  await addQuestion(page, "Apendicitis", "Primera cuestión ficticia");
  await addQuestion(page, "Tema ajeno", "Segunda cuestión ficticia");
  await expect(main(page).getByText("2 preguntas · 2 temas")).toBeVisible();
  const rows = questions(page).getByRole("listitem");
  await expect(rows.nth(1)).toContainText("Este tema no está en el temario del módulo.");
  await expect(rows.nth(0)).not.toContainText("Este tema no está");

  await page.getByLabel("Buscar pregunta").fill("SEGUNDA cuestion");
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Buscar pregunta").fill("no existe");
  await expect(main(page).getByText("Ninguna pregunta coincide")).toBeVisible();
  await page.getByLabel("Buscar pregunta").fill("");
  await page.getByLabel("Tema", { exact: true }).selectOption("Apendicitis");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Primera cuestión ficticia");
});

test("editar y eliminar", async ({ page, request }) => {
  const id = await addModule({
    name: unique("Editar"),
    courses: ["R2"],
    published: true,
    questions: 2,
  });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBank(page, id);

  await page.getByRole("button", { name: "Editar pregunta 1" }).click();
  await expect(form(page).getByLabel("Enunciado")).toHaveValue("Pregunta ficticia");
  await form(page).getByLabel("Enunciado").fill("Enunciado editado");
  await form(page).getByRole("button", { name: "Guardar" }).click();
  await expect(form(page)).toBeHidden();
  const rows = questions(page).getByRole("listitem");
  await expect(rows.nth(0)).toContainText("Enunciado editado");

  const confirm = page.getByRole("dialog", { name: "Eliminar pregunta" });
  await page.getByRole("button", { name: "Eliminar pregunta 1" }).click();
  await expect(confirm).toContainText("Dejará de contar para el avance. No se puede deshacer.");
  await confirm.getByRole("button", { name: "Eliminar" }).click();
  await expect(confirm).toBeHidden();
  await expect(rows).toHaveCount(1);

  await page.getByRole("button", { name: "Eliminar pregunta 2" }).click();
  await confirm.getByRole("button", { name: "Eliminar" }).click();
  await expect(confirm.getByRole("alert")).toContainText(
    "Un módulo publicado no puede quedarse sin preguntas.",
  );
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await expect(rows).toHaveCount(1);
});

test("importar y exportar", async ({ page, request }) => {
  const id = await addModule({ name: unique("CSV"), courses: ["R2"], questions: 1 });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBank(page, id);

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar CSV" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`preguntas-${id}.csv`);
  const exported = await readFile(await download.path(), "utf8");
  expect(exported).toContain('"Pregunta ficticia"');

  await page.getByRole("button", { name: "Importar CSV" }).click();
  const dialog = page.getByRole("dialog", { name: "Importar CSV" });
  await expect(dialog.getByRole("link", { name: "Descargar plantilla" })).toBeVisible();
  const added = '"Tema ficticio";"Importada ficticia";"Uno";"Dos";;;;;"A";"Comentario";;;';
  await dialog.getByLabel("Fichero CSV").setInputFiles({
    name: "preguntas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`${exported}${added}\r\n`),
  });
  await dialog.getByRole("button", { name: "Importar" }).click();
  await expect(dialog.getByText("Importadas: 1")).toBeVisible();
  await expect(dialog.getByText("Repetidas: 1")).toBeVisible();
  await expect(dialog.getByText("Fila 2: Pregunta ficticia")).toBeVisible();
  await expect(dialog.getByText("Errores: 0")).toBeVisible();
  await dialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(questions(page).getByRole("listitem")).toHaveCount(2);
});

// Cubre: CA-BNK-11
test("consulta: la plataforma ve y exporta, sin escribir", async ({ page, request }) => {
  const id = await addModule({ name: unique("Consulta"), courses: ["R2"], questions: 1 });
  const email = uniqueEmail("plataforma-banco");
  await addPlatformAdmin(email);
  await signIn(page, request, email);
  await page
    .getByRole("banner")
    .getByRole("combobox", { name: "Hospital" })
    .selectOption({ label: "Hospital Universitario de Valme" });
  await expect(page.getByRole("navigation", { name: "Principal" })).toContainText(
    "Banco de preguntas",
  );
  await openBank(page, id);

  await expect(page.getByRole("button", { name: "Vista previa 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Exportar CSV" })).toBeVisible();
  for (const name of [
    "Nueva pregunta",
    "Importar CSV",
    "Configurar módulo",
    "Editar pregunta 1",
    "Eliminar pregunta 1",
  ]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
});

// Cubre: CA-BNK-16
test("390: banco y diálogos no desbordan en un móvil", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = await addModule({
    name: unique("Un-módulo-de-nombre-bastante-largo-para-el-móvil"),
    courses: ["R2"],
    questions: 1,
  });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBank(page, id);
  await expectNoOverflow(page);

  for (const [button, name] of [
    ["Editar pregunta 1", "Pregunta"],
    ["Vista previa 1", "Vista previa"],
    ["Importar CSV", "Importar CSV"],
  ] as const) {
    await page.getByRole("button", { name: button }).click();
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog.getByText("Cargando…")).toHaveCount(0);
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoOverflow(page);
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
  }
});

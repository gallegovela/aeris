// Casos clínicos: edición, vista previa, publicación, decisión y consulta.
import { randomBytes } from "node:crypto";
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import { addModule, addPlatformAdmin, addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("casos");
  await addValmeMember(email, options);
  await signIn(page, request, email);
}

const main = (page: Page) => page.getByRole("main");
const cases = (page: Page) => main(page).getByRole("list", { name: "Casos" });
const row = (page: Page, title: string) => cases(page).getByRole("listitem").filter({
  hasText: title,
});
const form = (page: Page) => page.getByRole("dialog", { name: "Caso", exact: true });

async function openBankCases(page: Page, moduleId: string): Promise<void> {
  await page.goto(`/banco/${moduleId}/casos`);
  await expect(page.getByRole("button", { name: "Nuevo caso" })).toBeVisible();
}

async function addCase(page: Page, title: string, published: boolean): Promise<void> {
  await page.getByRole("button", { name: "Nuevo caso" }).click();
  const dialog = form(page);
  await dialog.getByLabel("Título").fill(title);
  await dialog.getByLabel("Historia clínica").fill("Historia inventada del caso.");
  await dialog.getByLabel("Número de opciones").selectOption("2");
  await dialog.getByLabel("Opción A").fill("Observar");
  await dialog.getByLabel("Opción B").fill("Operar");
  await dialog.getByLabel("Referencia A").check();
  await dialog.getByLabel("Explicación docente").fill("Explicación ficticia.");
  if (published) await dialog.getByLabel("Publicar para residentes").check();
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toBeHidden();
}

/** Un módulo publicado de R2 con un caso, y el tutor que lo ha creado. */
async function publishedCase(page: Page, request: APIRequestContext, title: string) {
  const moduleId = await addModule({
    name: unique("Con casos"),
    courses: ["R2"],
    published: true,
    questions: 1,
  });
  await enterAs(page, request, { tutor: ["R2"] });
  await openBankCases(page, moduleId);
  await addCase(page, title, true);
  return moduleId;
}

async function asResident(browser: Browser, request: APIRequestContext) {
  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const page = await context.newPage();
  await enterAs(page, request, { resident: "R2" });
  return { context, page };
}

// Cubre: CA-CAS-12, RF-CAS-05
test("crear, previsualizar y publicar", async ({ page, request }) => {
  const moduleId = await addModule({ name: unique("Casos"), courses: ["R2"], published: true });
  await enterAs(page, request, { tutor: ["R2"] });
  await page.goto(`/banco/${moduleId}`);
  await page
    .getByRole("navigation", { name: "Contenido del banco" })
    .getByRole("link", { name: "Casos" })
    .click();
  await expect(main(page).getByText("Todavía no hay casos")).toBeVisible();

  await page.getByRole("button", { name: "Nuevo caso" }).click();
  await expect(
    form(page).getByText("No uses datos de pacientes reales: el caso debe ser inventado."),
  ).toBeVisible();
  await expect(
    form(page).getByText("Sin datos de pacientes ni identificadores innecesarios."),
  ).toBeVisible();
  await form(page).getByRole("button", { name: "Cerrar" }).click();

  const title = unique("Dolor abdominal");
  await addCase(page, title, false);
  await expect(row(page, title)).toContainText("Borrador");
  await expect(row(page, title)).toContainText("Versión 1");

  const writes: string[] = [];
  const record = (sent: { method(): string; url(): string }) => {
    if (sent.method() !== "GET" && new URL(sent.url()).pathname.startsWith("/api/")) {
      writes.push(`${sent.method()} ${sent.url()}`);
    }
  };
  page.on("request", record);
  await page.getByRole("button", { name: `Vista previa de ${title}` }).click();
  const preview = page.getByRole("dialog", { name: "Vista previa" });
  await expect(preview.getByText("Vista previa: no se guarda nada")).toBeVisible();
  const confirm = preview.getByRole("button", { name: "Confirmar decisión" });
  await expect(confirm).toBeDisabled();
  await expect(preview.getByText("Explicación ficticia.")).toHaveCount(0);
  await preview.getByRole("radio", { name: "B. Operar" }).check();
  await confirm.click();
  await expect(preview.getByRole("status")).toContainText("Tu decisión: B");
  await expect(preview.getByRole("status")).toContainText("Opción de referencia: A");
  await expect(preview.getByText("Explicación ficticia.")).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await preview.getByRole("button", { name: "Cerrar" }).click();
  expect(writes).toEqual([]);
  page.off("request", record);

  await page.getByRole("button", { name: `Editar caso ${title}` }).click();
  await expect(form(page).getByLabel("Historia clínica")).toHaveValue(
    "Historia inventada del caso.",
  );
  await form(page).getByLabel("Publicar para residentes").check();
  await form(page).getByRole("button", { name: "Guardar" }).click();
  await expect(form(page)).toBeHidden();
  await expect(row(page, title)).toContainText("Publicado");
  await expect(row(page, title)).toContainText("Versión 1");
});

// Cubre: CA-CAS-01, CA-CAS-14
test("decidir: desde la ficha y sigue resuelto tras recargar", async ({
  page,
  browser,
  request,
}) => {
  const title = unique("Decisión");
  const moduleId = await publishedCase(page, request, title);
  const resident = await asResident(browser, request);

  await resident.page.goto(`/modulos/${moduleId}`);
  await main(resident.page).getByRole("link", { name: "Casos clínicos" }).click();
  await expect(row(resident.page, title)).toContainText("Pendiente");
  await row(resident.page, title).getByRole("link", { name: title }).click();
  await expect(resident.page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(main(resident.page).getByText("Explicación ficticia.")).toHaveCount(0);
  await resident.page.getByRole("radio", { name: "B. Operar" }).check();
  await resident.page.getByRole("button", { name: "Confirmar decisión" }).click();

  const status = main(resident.page).getByRole("status");
  await expect(status).toContainText("Tu decisión: B");
  await expect(status).toContainText("Opción de referencia: A");
  await expect(main(resident.page).getByText("Explicación ficticia.")).toBeVisible();

  await resident.page.reload();
  await expect(status).toContainText("Tu decisión: B");
  await expect(resident.page.getByRole("radio", { name: "B. Operar" })).toBeChecked();
  await expect(resident.page.getByRole("radio", { name: "B. Operar" })).toBeDisabled();
  await main(resident.page).getByRole("link", { name: "Volver a los casos" }).click();
  await expect(row(resident.page, title)).toContainText("Resuelto");
  await resident.context.close();
});

// Cubre: CA-CAS-15
test("caso cambiado: no se guarda la decisión y se pide revisarlo", async ({
  page,
  browser,
  request,
}) => {
  const title = unique("Cambiante");
  const moduleId = await publishedCase(page, request, title);
  const resident = await asResident(browser, request);
  // El tutor sigue en el banco; el residente abre el caso.
  await resident.page.goto(`/modulos/${moduleId}/casos`);
  await row(resident.page, title).getByRole("link", { name: title }).click();
  const chosen = resident.page.getByRole("radio", { name: "B. Operar" });
  await chosen.check();

  await page.getByRole("button", { name: `Editar caso ${title}` }).click();
  await form(page).getByLabel("Historia clínica").fill("Historia inventada y cambiada.");
  await form(page).getByRole("button", { name: "Guardar" }).click();
  await expect(form(page)).toBeHidden();

  await resident.page.getByRole("button", { name: "Confirmar decisión" }).click();

  await expect(main(resident.page).getByRole("alert")).toHaveText(
    "El caso ha cambiado. Revísalo antes de decidir.",
  );
  await expect(main(resident.page).getByText("Historia inventada y cambiada.")).toBeVisible();
  await expect(main(resident.page).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(
    resident.page.getByRole("button", { name: "Confirmar decisión" }),
  ).toBeDisabled();
  await main(resident.page).getByRole("link", { name: "Volver a los casos" }).click();
  await expect(row(resident.page, title)).toContainText("Pendiente");
  await resident.context.close();
});

// Cubre: CA-CAS-11
test("consulta: la plataforma ve y previsualiza, sin escribir", async ({
  page,
  browser,
  request,
}) => {
  const title = unique("Consulta");
  const moduleId = await publishedCase(page, request, title);

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const platform = await context.newPage();
  const email = uniqueEmail("plataforma-casos");
  await addPlatformAdmin(email);
  await signIn(platform, request, email);
  await platform
    .getByRole("banner")
    .getByRole("combobox", { name: "Hospital" })
    .selectOption({ label: "Hospital Universitario de Valme" });
  await expect(platform.getByRole("navigation", { name: "Principal" })).toContainText(
    "Banco de preguntas",
  );
  await platform.goto(`/banco/${moduleId}/casos`);

  await expect(
    platform.getByRole("button", { name: `Vista previa de ${title}` }),
  ).toBeVisible();
  await expect(platform.getByRole("button", { name: "Nuevo caso" })).toHaveCount(0);
  await expect(platform.getByRole("button", { name: `Editar caso ${title}` })).toHaveCount(0);
  await context.close();
});

// Cubre: CA-CAS-14
test("390: las pantallas de casos no desbordan en un móvil", async ({
  page,
  browser,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const title = unique("Un-caso-de-título-bastante-largo-para-el-móvil");
  const moduleId = await publishedCase(page, request, title);
  await expect(row(page, title)).toBeVisible();
  await expectNoOverflow(page);

  for (const [button, name] of [
    [`Editar caso ${title}`, "Caso"],
    [`Vista previa de ${title}`, "Vista previa"],
  ] as const) {
    await page.getByRole("button", { name: button }).click();
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog.getByText("Cargando…")).toHaveCount(0);
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoOverflow(page);
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
  }

  const resident = await asResident(browser, request);
  await resident.page.setViewportSize({ width: 390, height: 844 });
  await resident.page.goto(`/modulos/${moduleId}/casos`);
  await expect(row(resident.page, title)).toBeVisible();
  await expectNoOverflow(resident.page);
  await row(resident.page, title).getByRole("link", { name: title }).click();
  await expect(resident.page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expectNoOverflow(resident.page);
  await resident.context.close();
});

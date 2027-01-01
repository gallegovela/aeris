// Estudio guiado: confirmar, reanudar, mapa, marcas y móvil.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import { addModule, addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

const published = (name: string, options: { imageUrl?: string } = {}) =>
  addModule({
    name: unique(name),
    courses: ["R2"],
    published: true,
    questions: 3,
    numbered: true,
    ...options,
  });

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("estudio");
  await addValmeMember(email, options);
  await signIn(page, request, email);
}

const main = (page: Page) => page.getByRole("main");
const map = (page: Page) => page.getByRole("navigation", { name: "Mapa de preguntas" });
const heading = (page: Page, position: number) =>
  page.getByRole("heading", { level: 2, name: `Pregunta ${position}`, exact: true });
const studyLink = (page: Page) =>
  main(page).getByRole("link", { name: "Continuar con el estudio" });

async function openStudy(page: Page, id: string): Promise<void> {
  await page.goto(`/modulos/${id}/estudio`);
  await expect(page.getByRole("heading", { level: 1, name: "Estudio guiado" })).toBeVisible();
  await expect(main(page).getByText(/^Tu avance:/)).toBeVisible();
}

/** Espera a que se guarde el cursor de la acción. */
async function moving(page: Page, action: () => Promise<unknown>): Promise<void> {
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PUT" && response.url().endsWith("/cursor"),
  );
  await action();
  expect((await saved).status()).toBe(204);
}

// Cubre: CA-PRA-01
test("fallar y volver: el avance sube una vez y se reabre la misma pregunta", async ({
  page,
  request,
}) => {
  const id = await published("Fallar y volver");
  await enterAs(page, request, { resident: "R2" });
  await openStudy(page, id);
  await expect(main(page).getByText("Tu avance: 0 de 3 preguntas (0 %)")).toBeVisible();

  await moving(page, () => page.getByRole("button", { name: "Siguiente" }).click());
  await expect(heading(page, 2)).toBeVisible();
  await expect(main(page).getByText("Comentario ficticio.")).toHaveCount(0);
  await page.getByRole("radio", { name: "B. Opción 2" }).check();
  await page.getByRole("button", { name: "Confirmar respuesta" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Respuesta incorrecta");
  await expect(main(page).getByText("Comentario ficticio.")).toBeVisible();
  await expect(main(page).getByText("Tu avance: 1 de 3 preguntas (33 %)")).toBeVisible();

  await page.getByRole("link", { name: "Volver a la ficha" }).click();
  await studyLink(page).click();
  await expect(heading(page, 2)).toBeVisible();
  await expect(page.getByRole("radio", { name: "B. Opción 2" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "B. Opción 2" })).toBeDisabled();
  await expect(main(page).getByRole("status")).toHaveText("Respuesta incorrecta");
  await expect(main(page).getByText("Tu avance: 1 de 3 preguntas (33 %)")).toBeVisible();
});

// Cubre: CA-PRA-19
test("mapa y marcas: marcas seguidas, filtros, salto y primera pendiente", async ({
  page,
  request,
}) => {
  const id = await published("Mapa y marcas");
  await enterAs(page, request, { resident: "R2" });
  await openStudy(page, id);
  await expect(heading(page, 1)).toBeVisible();

  const favorite = page.getByRole("button", { name: "Favorita", exact: true });
  const doubtful = page.getByRole("button", { name: "Dudosa", exact: true });
  await favorite.click();
  await doubtful.click();
  for (const button of [favorite, doubtful]) {
    await expect(button).toBeEnabled();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await page.reload();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(doubtful).toHaveAttribute("aria-pressed", "true");

  const filter = map(page).getByLabel("Filtro");
  const numbered = map(page).getByRole("button", { name: /^Pregunta \d+:/ });
  await expect(numbered).toHaveCount(3);
  await filter.selectOption({ label: "Favoritas" });
  await expect(numbered).toHaveCount(1);
  await expect(
    map(page).getByRole("button", { name: "Pregunta 1: pendiente, favorita, dudosa" }),
  ).toHaveAttribute("aria-current", "step");
  await filter.selectOption({ label: "Falladas" });
  await expect(map(page).getByText("Ninguna pregunta con ese filtro")).toBeVisible();
  await filter.selectOption({ label: "Todas" });

  await moving(page, () =>
    map(page).getByRole("button", { name: "Pregunta 3: pendiente" }).click(),
  );
  await expect(heading(page, 3)).toBeVisible();
  await expect(favorite).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  await page.reload();
  await expect(heading(page, 3)).toBeVisible();

  await moving(page, () =>
    map(page).getByRole("button", { name: "Volver a la primera pendiente" }).click(),
  );
  await expect(heading(page, 1)).toBeVisible();
  await expect(page.getByRole("button", { name: "Anterior" })).toBeDisabled();
  await page.reload();
  await expect(heading(page, 1)).toBeVisible();
});

// Cubre: CA-PRA-04, CA-PRA-21
test("390: la imagen se amplía con zoom y el estudio no desborda", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const imageUrl = "https://example.org/imagen-ficticia.svg";
  await page.route(imageUrl, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="gray"/></svg>',
    }),
  );
  const id = await published("Un-módulo-de-nombre-bastante-largo-para-el-móvil", { imageUrl });
  await enterAs(page, request, { resident: "R2" });
  await openStudy(page, id);
  await expectNoOverflow(page);

  await page.getByRole("button", { name: "Ampliar imagen" }).click();
  const viewer = page.getByRole("dialog", { name: "Imagen de la pregunta" });
  await expect(viewer).toBeVisible();
  await viewer.getByRole("button", { name: "Acercar" }).click();
  await expect(viewer.getByRole("button", { name: "Ajustar" })).toBeVisible();
  await viewer.getByRole("button", { name: "Cerrar" }).click();
  await expect(viewer).toBeHidden();

  await page.getByRole("radio", { name: "A. Opción 1" }).check();
  await page.getByRole("button", { name: "Confirmar respuesta" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Respuesta correcta");
  await expectNoOverflow(page);
});

// Cubre: CA-PRA-21
test("ficha: el residente entra al estudio; el tutor no lo ve", async ({
  page,
  browser,
  request,
}) => {
  const id = await published("Ficha de estudio");
  await enterAs(page, request, { resident: "R2" });
  await page.goto(`/modulos/${id}`);
  await studyLink(page).click();
  await expect(page).toHaveURL(new RegExp(`/modulos/${id}/estudio$`));
  await expect(heading(page, 1)).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const tutor = await context.newPage();
  await enterAs(tutor, request, { tutor: ["R2"] });
  await tutor.goto(`/modulos/${id}`);
  await expect(main(tutor).getByRole("link", { name: "Banco de preguntas" })).toBeVisible();
  await expect(studyLink(tutor)).toHaveCount(0);
  await context.close();
});

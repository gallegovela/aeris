// Biblioteca: lecturas por módulo, edición desde la configuración y móvil.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, ownIp, signIn } from "./support/access";
import { addModule, addPlatformAdmin, addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function openLibrary(page: Page): Promise<void> {
  await page.goto("/biblioteca");
  await expect(page.getByRole("heading", { level: 1, name: "Biblioteca" })).toBeVisible();
}

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("biblioteca");
  await addValmeMember(email, options);
  await signIn(page, request, email);
}

// Cubre: CA-BIB-01, CA-BIB-02, CA-BIB-08, CA-BIB-12
test("residente: llega por el menú, busca y abre las lecturas", async ({ page, request }) => {
  await enterAs(page, request, { resident: "R1" });
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Biblioteca" })
    .click();
  await expect(page).toHaveURL(/\/biblioteca$/);
  await expect(page.getByRole("heading", { level: 1, name: "Biblioteca" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Módulo" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Buscar recurso" })).toBeVisible();

  const pilot = section(page, "Urgencias básico");
  await expect(pilot.getByRole("link")).toHaveCount(4);
  await expect(page.getByRole("button", { name: /Editar recursos/ })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Buscar recurso" }).fill("Bolonia");
  await expect(pilot.getByRole("link")).toHaveCount(1);
  const link = pilot.getByRole("link");
  await expect(link).toContainText("Bolonia");
  await expect(link).toHaveAttribute("href", /^https:\/\//);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

// Cubre: CA-BIB-05, CA-BIB-11
test("editar recursos: se abre en Bibliografía y la lista se actualiza", async ({
  page,
  request,
}) => {
  const name = unique("Lecturas");
  await addModule({ name, courses: ["R2"] });
  await enterAs(page, request, { tutor: ["R2"] });
  await openLibrary(page);

  // Sin recursos no sale con «Todos los módulos» (RF-BIB-06).
  await expect(page.getByRole("combobox", { name: "Módulo" })).toBeVisible();
  await expect(section(page, name)).toHaveCount(0);
  await page.getByRole("combobox", { name: "Módulo" }).selectOption({ label: name });
  await expect(section(page, name)).toContainText("Sin recursos todavía.");
  await page.getByRole("button", { name: `Editar recursos de ${name}` }).click();

  const dialog = page.getByRole("dialog", { name: "Configurar módulo" });
  await expect(dialog.getByRole("group", { name: "Bibliografía" })).toBeFocused();
  await dialog.getByRole("button", { name: "Añadir recurso" }).click();
  await dialog.getByLabel("Título").fill("Guía ficticia");
  await dialog.getByLabel("Fuente").fill("Sociedad ficticia 2026");
  await dialog.getByLabel("Enlace HTTPS").fill("https://example.org/guia");
  await dialog.getByRole("button", { name: "Guardar" }).click();

  await expect(dialog).toBeHidden();
  await expect(section(page, name)).toContainText("Borrador");
  await expect(section(page, name).getByRole("link")).toContainText("Guía ficticia");
  await expect(section(page, name).getByRole("link")).toContainText("Sociedad ficticia 2026");
});

// Cubre: CA-BIB-07
test("plataforma: ve los recursos y no puede editarlos", async ({ page, request }) => {
  const name = unique("Consulta");
  await addModule({
    name,
    courses: ["R2"],
    bibliography: [{ title: "Lectura ficticia", url: "https://example.org/lectura" }],
  });
  const email = uniqueEmail("biblioteca-plataforma");
  await addPlatformAdmin(email);
  await signIn(page, request, email);
  await page
    .getByRole("banner")
    .getByRole("combobox", { name: "Hospital" })
    .selectOption({ label: "Hospital Universitario de Valme" });
  await expect(line(page, "Solo consulta")).toBeVisible();
  await openLibrary(page);

  await expect(section(page, name).getByRole("link")).toContainText("Lectura ficticia");
  await expect(section(page, name)).toContainText("Borrador");
  await expect(page.getByRole("button", { name: /Editar recursos/ })).toHaveCount(0);
});

// Cubre: CA-BIB-09
test("390: la Biblioteca no desborda en un móvil", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = unique("Un-módulo-de-nombre-bastante-largo-para-el-móvil");
  await addModule({
    name,
    courses: ["R2"],
    bibliography: [
      {
        title: `Título-sin-espacios-${"muy-largo-".repeat(10)}`,
        source: `Fuente-${"larguísima-".repeat(10)}`,
        url: `https://example.org/${"ruta-larga".repeat(20)}`,
      },
    ],
  });
  await enterAs(page, request, { tutor: ["R2"] });
  await openLibrary(page);

  await expect(section(page, name).getByRole("link")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("combobox", { name: "Módulo" }).selectOption({ label: name });
  await expect(section(page, name).getByRole("link")).toBeVisible();
  await expectNoOverflow(page);
});

import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, openUserMenu, ownIp, signIn } from "./support/access";
import { addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

async function completeData(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Completa tus datos" })).toBeVisible();
  await page.getByLabel("Nombre").fill("Nombre");
  await page.getByLabel("Apellidos").fill("Ficticio");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: /^Hola, / })).toBeVisible();
}

// Cubre: CA-PER-11, CA-NAV-17
test("completa sus datos antes de continuar", async ({ page, request }) => {
  const email = uniqueEmail("sinnombre");
  await addValmeMember(email, { admin: true, names: false });
  await signIn(page, request, email);

  await expect(page).toHaveURL(/\/completar-datos$/);
  await expect(page.getByRole("link", { name: "Mi perfil" })).toHaveCount(0);
  await page.goto("/cursos");
  await expect(page).toHaveURL(/\/completar-datos$/);
  await completeData(page);
  await expect(page).toHaveURL(/\/inicio$/);
  await openUserMenu(page);
  await expect(page.getByRole("link", { name: "Mi perfil" })).toBeVisible();
});

// Cubre: CA-PER-10
test("mi perfil: cambia nombre, apellidos y alias", async ({ page, request }) => {
  const email = uniqueEmail("miperfil");
  await addValmeMember(email, { tutor: ["R1"] });
  await signIn(page, request, email);
  const alias = `Alias ${randomBytes(4).toString("hex")}`;

  await openUserMenu(page);
  await page.getByRole("link", { name: "Mi perfil" }).click();
  await expect(line(page, email)).toBeVisible();
  await expect(line(page, "Tutor · R1 · Cirugía General y Digestiva")).toBeVisible();
  await page.getByLabel("Nombre").fill("Cambiado");
  await page.getByLabel("Apellidos").fill("Inventado");
  await page.getByLabel("Alias").fill(alias);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Nombre")).toHaveValue("Cambiado");
  await expect(page.getByLabel("Apellidos")).toHaveValue("Inventado");
  await expect(page.getByLabel("Alias")).toHaveValue(alias);
});

// Cubre: CA-PER-10, CA-PER-11
test("390: completar los datos y mi perfil no desbordan en un móvil", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = uniqueEmail("un-correo-bastante-largo-de-prueba");
  await addValmeMember(email, { names: false });
  await signIn(page, request, email);

  await expect(page.getByRole("heading", { name: "Completa tus datos" })).toBeVisible();
  await expectNoOverflow(page);
  await completeData(page);
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("link", { name: "Mi perfil" }).click();
  await expect(line(page, email)).toBeVisible();
  await expectNoOverflow(page);
});

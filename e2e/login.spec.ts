import { expect, test } from "@playwright/test";
import { askForLink, enter, line, openUserMenu, ownIp } from "./support/access";
import { inviteToValme, uniqueEmail } from "./support/db";

const VALME = "Hospital Universitario de Valme";

test.use({ extraHTTPHeaders: ownIp() });

// Cubre: CA-AUT-15, CA-AUT-01, CA-NAV-17
test("el administrador sembrado entra, ve su hospital y su rol y cierra sesión", async ({
  page,
  request,
}) => {
  await enter(page, await askForLink(page, request, "admin1@valme.example"));

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(line(page, VALME)).toBeVisible();
  await expect(line(page, "Administrador")).toBeVisible();

  await openUserMenu(page);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  // La portada muestra «Entrar al campus» también con sesión: no basta con verlo.
  await expect(page.getByRole("link", { name: "Entrar al campus" })).toBeVisible();
  await expect(page.getByText("Sesión iniciada")).toHaveCount(0);
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/acceso$/);
});

// Cubre: CA-AUT-12
test("abrir el enlace no consume el token", async ({ page, context, request }) => {
  const email = uniqueEmail("abre");
  await inviteToValme(email);
  const url = await askForLink(page, request, email);

  // Como un filtro de correo: abre la URL y no pulsa nada.
  const scanner = await context.newPage();
  await scanner.goto(url);
  await expect(scanner.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  expect(new URL(scanner.url()).hash).toBe("");
  await scanner.close();

  await enter(page, url);
});

const RESIDENT_R2 = "Residente · R2 · Cirugía General y Digestiva";
const RESIDENT_R1 = "Residente · R1 · Cirugía General y Digestiva";

// Cubre: CA-AUT-15, CA-CUR-02, CA-NAV-17
test("invitado residente: pone nombre, apellidos y alias y queda activo", async ({
  page,
  request,
}) => {
  const email = uniqueEmail("perfil");
  await inviteToValme(email);
  await enter(page, await askForLink(page, request, email));

  await expect(page).toHaveURL(/\/acceso\/perfil$/);
  await expect(line(page, "Te han invitado como")).toBeVisible();
  await expect(line(page, RESIDENT_R2)).toBeVisible();
  await expect(page.getByLabel("Rol")).toHaveCount(0);
  await expect(page.getByLabel("Curso actual")).toHaveCount(0);
  await expect(page.getByLabel("Fecha de incorporación (opcional)")).toHaveCount(0);
  await page.getByLabel("Nombre").fill("Nombre");
  await page.getByLabel("Apellidos").fill("Ficticio");
  await page.getByLabel("Alias").fill(email.slice(0, 15));
  await page.getByRole("button", { name: "Crear mi perfil" }).click();

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(line(page, RESIDENT_R2)).toBeVisible();
  await expect(line(page, VALME)).toBeVisible();
  await expect(page.getByRole("link", { name: "Crear mi perfil" })).toHaveCount(0);
});

// Cubre: CA-AUT-08
test("elegir hospital con una cuenta de dos", async ({ page, request }) => {
  await enter(page, await askForLink(page, request, "multi@aeris.example"));
  await expect(line(page, "Elige un hospital")).toBeVisible();

  await page.getByRole("button", { name: "Hospital de Prueba" }).click();
  await expect(line(page, "Hospital de Prueba")).toBeVisible();
  await expect(line(page, RESIDENT_R1)).toBeVisible();

  await page.getByRole("combobox", { name: "Hospital" }).selectOption({ label: VALME });
  await expect(line(page, VALME)).toBeVisible();
  await expect(line(page, RESIDENT_R1)).toBeVisible();
});

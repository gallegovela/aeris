// Portada pública.
import { expect, test } from "@playwright/test";
import { expectNoOverflow, line, ownIp, signIn } from "./support/access";
import { addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

// Cubre: CA-POR-01, CA-POR-04
test("un visitante ve la portada sin llamadas privadas", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/")) calls.push(`${request.method()} ${pathname}`);
  });
  const me = page.waitForResponse("**/api/me");
  await page.goto("/");

  expect((await me).status()).toBe(401);
  await expect(page.getByRole("link", { name: "Acceder" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Quiénes somos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quiénes somos" })).toBeVisible();
  const enterCampus = page.getByRole("link", { name: "Entrar al campus" });
  await expect(enterCampus).toBeVisible();
  await expect(page.getByText("Sesión iniciada")).toHaveCount(0);
  expect(calls).toEqual(["GET /api/me"]);

  await enterCampus.click();
  await expect(page).toHaveURL(/\/acceso$/);
});

// Cubre: CA-POR-05
test("con sesión muestra el rol y lleva a Inicio", async ({ page, request }) => {
  const email = uniqueEmail("portada");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);
  await page.goto("/");

  await expect(line(page, "Sesión iniciada · Administrador")).toBeVisible();
  await expect(page.getByRole("link", { name: "Acceder" })).toHaveAttribute("href", "/inicio");
  await page.getByRole("link", { name: "Entrar al campus" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
});

// Cubre: CA-POR-03
test("390: la portada no desborda en un móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.getByRole("link", { name: "Entrar al campus" })).toBeVisible();
  await expectNoOverflow(page);
});

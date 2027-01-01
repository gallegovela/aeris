// Estructura del campus: menú, barra superior, móvil y selector de hospital.
import { expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, openUserMenu, ownIp, signIn } from "./support/access";
import { addMember, addValmeMember, uniqueEmail } from "./support/db";

const VALME = "Hospital Universitario de Valme";
const PRUEBA = "Hospital de Prueba";

test.use({ extraHTTPHeaders: ownIp() });

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Principal" });

/** Las opciones exactas y en orden, construidas o no. */
async function expectMenu(page: Page, labels: string[]): Promise<void> {
  await expect(mainNav(page).getByRole("listitem")).toHaveText(
    labels.map((label) => new RegExp(`^${label}(Próximamente)?$`)),
  );
}

const TUTORING = ["Cursos", "Seguimiento", "Logros", "Ranking anual"];
const TUTOR = ["Inicio", "Módulos", "Banco de preguntas", "Biblioteca", ...TUTORING];
const ADMIN = [...TUTOR, "Perfiles"];

// Cubre: CA-NAV-04
test("noindex en las páginas del campus", async ({ page, request }) => {
  const response = await request.get("/inicio");
  expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");

  await page.goto("/inicio");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

const ROLES = [
  {
    name: "residente",
    options: { resident: "R2" },
    menu: [
      "Inicio",
      "Módulos",
      "Simulacros",
      "Biblioteca",
      "Mi progreso",
      "Logros",
      "Ranking anual",
    ],
  },
  { name: "tutor", options: { tutor: ["R2"] }, menu: TUTOR },
  { name: "administrador", options: { admin: true }, menu: ADMIN },
  { name: "suma de roles", options: { admin: true, tutor: ["R2"] }, menu: ADMIN },
];

// Cubre: CA-NAV-10
for (const role of ROLES) {
  test(`menú por rol: ${role.name}`, async ({ page, request }) => {
    const email = uniqueEmail("menu");
    await addValmeMember(email, role.options);
    await signIn(page, request, email);

    await expectMenu(page, role.menu);
  });
}

// Cubre: CA-NAV-09
test("menú de una cuenta solo de plataforma", async ({ page, request }) => {
  await signIn(page, request, "plataforma@aeris.example");

  await expectMenu(page, ["Inicio", "Hospitales", "Administradores de plataforma"]);
  await expect(line(page, "Administrador de plataforma")).toBeVisible();
});

// Cubre: CA-NAV-11
test("las opciones sin construir salen como Próximamente y no navegan", async ({
  page,
  request,
}) => {
  const email = uniqueEmail("pronto");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);

  const tracking = mainNav(page).locator('[aria-disabled="true"]', { hasText: "Seguimiento" });
  await expect(tracking).toContainText("Próximamente");
  await expect(mainNav(page).getByRole("link", { name: /Seguimiento/ })).toHaveCount(0);
  // Playwright no pulsa lo que está `aria-disabled` si no se fuerza.
  await tracking.click({ force: true });
  await expect(page).toHaveURL(/\/inicio$/);
});

// Cubre: CA-NAV-12
test("barra superior en escritorio", async ({ page, request }) => {
  const email = uniqueEmail("barra");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);

  const banner = page.getByRole("banner");
  await expect(banner.getByRole("navigation", { name: "Ruta" })).toContainText("Inicio");
  await expect(banner.getByText(VALME)).toBeVisible();
  const trigger = banner.getByRole("button", { name: /Menú de usuario: .*Administrador/ });
  await expect(trigger).toBeVisible();

  await openUserMenu(page);
  await expect(page.getByRole("link", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();

  const button = await trigger.boundingBox();
  const menu = await page.locator("[popover]").boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  if (!button || !menu) throw new Error("Falta el menú de usuario");
  expect(menu.y).toBeGreaterThanOrEqual(button.y + button.height);
  expect(width - (menu.x + menu.width)).toBeLessThanOrEqual(32);
});

// Cubre: CA-NAV-15
test("campus sin vista de residente ni campana", async ({ page, request }) => {
  const email = uniqueEmail("sinvista");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);

  for (const [path, heading] of [
    ["/inicio", /^Hola/],
    ["/cursos", /^Cursos$/],
    ["/mi-perfil", /^Mi perfil$/],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText("Vista de residente")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /notificaciones|avisos|campana/i })).toHaveCount(
      0,
    );
  }
});

// Cubre: CA-NAV-13, CA-NAV-04
test("390: el menú sándwich lleva secciones, hospital y usuario sin desbordar", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = uniqueEmail("un-correo-bastante-largo-de-prueba");
  await addMember(email, "valme", { admin: true });
  await addMember(email, "prueba", { tutor: ["R1"] });
  await signIn(page, request, email);

  await expect(line(page, "Elige un hospital")).toBeVisible();
  await expect(mainNav(page)).toHaveCount(0);
  await expectNoOverflow(page);

  const open = page.getByRole("button", { name: "Abrir menú" });
  const dialog = page.getByRole("dialog", { name: "Menú" });
  await open.click();
  await dialog.getByRole("combobox", { name: "Hospital" }).selectOption({ label: VALME });
  await expect(dialog).toBeHidden();
  await expect(line(page, VALME)).toBeVisible();

  await open.click();
  await expectMenu(page, ADMIN);
  await expect(dialog.getByRole("combobox", { name: "Hospital" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Mi perfil" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await expectNoOverflow(page);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

// Cubre: CA-NAV-14
test("cambiar de hospital cambia el menú y las pantallas", async ({ page, request }) => {
  const email = uniqueEmail("cambio");
  await addMember(email, "valme", { admin: true });
  await addMember(email, "prueba", { tutor: ["R1"] });
  await signIn(page, request, email);

  const selector = page.getByRole("banner").getByRole("combobox", { name: "Hospital" });
  await selector.selectOption({ label: VALME });
  await expect(line(page, VALME)).toBeVisible();
  await expectMenu(page, ADMIN);
  await expect(page.getByRole("contentinfo")).toContainText(VALME);

  await mainNav(page).getByRole("link", { name: "Cursos" }).click();
  await expect(page).toHaveURL(/\/cursos$/);
  await selector.selectOption({ label: PRUEBA });
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(line(page, PRUEBA)).toBeVisible();
  await expect(line(page, "Tutor · R1 · Cirugía General y Digestiva")).toBeVisible();
  await expectMenu(page, TUTOR);
  await expect(page.getByRole("contentinfo")).toContainText(PRUEBA);
});

// Cubre: CA-NAV-14
test("con un solo hospital no hay desplegable", async ({ page, request }) => {
  const email = uniqueEmail("uno");
  await addValmeMember(email, { admin: true });
  await signIn(page, request, email);

  await expect(page.getByRole("banner").getByText(VALME)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Hospital" })).toHaveCount(0);
});

// Cubre: CA-NAV-16
test("el campus sin sesión acaba en el acceso", async ({ page }) => {
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/acceso$/);
});

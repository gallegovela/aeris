import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, line, ownIp, signIn } from "./support/access";
import { addValmeMember, uniqueEmail } from "./support/db";

const R2 = "R2 · Cirugía General y Digestiva";
const newAlias = () => `Alias ${randomBytes(4).toString("hex")}`;

test.use({ extraHTTPHeaders: ownIp() });

async function openCourse(page: Page, name: string): Promise<void> {
  await page.getByRole("link", { name: "Cursos" }).click();
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name: "Invitar" })).toBeVisible();
}

async function sendInvitation(page: Page, email: string, alias: string): Promise<void> {
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Alias").fill(alias);
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Invitación enviada.")).toBeVisible();
}

const card = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });

// Cubre: CA-CUR-14, CA-CUR-18, CA-CUR-21
test("invitar y aceptar: el invitado ve el alias y queda en el curso", async ({
  page,
  browser,
  request,
}) => {
  const admin = uniqueEmail("admin");
  await addValmeMember(admin, { admin: true });
  const email = uniqueEmail("invitado");
  const alias = newAlias();
  await signIn(page, request, admin);
  await openCourse(page, R2);
  await sendInvitation(page, email, alias);
  await expect(card(page, email).getByText("Pendiente")).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const invited = await context.newPage();
  await signIn(invited, request, email);
  await expect(invited.getByLabel("Alias")).toHaveValue(alias);
  await invited.getByLabel("Nombre").fill("Invitada");
  await invited.getByLabel("Apellidos").fill("Inventada");
  await invited.getByRole("button", { name: "Crear mi perfil" }).click();
  await expect(line(invited, `Residente · ${R2}`)).toBeVisible();
  await context.close();

  await page.reload();
  await expect(card(page, email).filter({ hasText: "Aceptada" })).toBeVisible();
  await expect(card(page, alias).filter({ hasText: "Invitada Inventada" })).toBeVisible();
});

// Cubre: CA-CUR-15, CA-CUR-23
test("tutor: solo sus cursos, sin rol que elegir, y retira su invitación", async ({
  page,
  request,
}) => {
  const tutor = uniqueEmail("tutor");
  await addValmeMember(tutor, { tutor: ["R2"] });
  const email = uniqueEmail("invitado");
  await signIn(page, request, tutor);

  await page.getByRole("link", { name: "Cursos" }).click();
  await expect(page.getByRole("link", { name: R2 })).toBeVisible();
  // El menú lateral también tiene elementos de lista.
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await page.getByRole("link", { name: R2 }).click();
  await expect(page.getByLabel("Rol")).toHaveCount(0);

  await sendInvitation(page, email, newAlias());
  await card(page, email).getByRole("button", { name: "Retirar" }).click();
  await card(page, email).getByRole("button", { name: "Confirmar retirada" }).click();
  await expect(card(page, email)).toHaveCount(0);
});

// Cubre: CA-CUR-14, CA-CUR-21
test("390: el panel del curso no desborda en un móvil", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const admin = uniqueEmail("admin");
  await addValmeMember(admin, { admin: true });
  await signIn(page, request, admin);

  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("link", { name: "Cursos" }).click();
  await expect(page.getByRole("link", { name: R2 })).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("link", { name: R2 }).click();
  await sendInvitation(page, uniqueEmail("un-correo-bastante-largo-de-prueba"), newAlias());
  await expectNoOverflow(page);
});

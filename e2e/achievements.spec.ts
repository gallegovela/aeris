// Registro y validación de logros. Los casos comparten el hospital del seed: no
// se afirman totales, solo bloques, avisos y los logros propios por su título.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import { addValmeMember, uniqueEmail } from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

const PROOF = {
  name: "justificante-ficticio.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.7\n% JUSTIFICANTE FICTICIO\n%%EOF\n"),
};

const VISIBILITY =
  "Los administradores del hospital y de la plataforma y los tutores de tu curso podrán ver el documento completo, con todo lo que figure en él.";

const currentYear = Number(
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric" }).format(
    new Date(),
  ),
);

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const main = (page: Page) => page.getByRole("main");
const row = (page: Page, title: string) =>
  main(page).getByRole("list", { name: "Logros" }).getByRole("listitem").filter({
    hasText: title,
  });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<string> {
  await page.context().clearCookies();
  const email = uniqueEmail("logros");
  await addValmeMember(email, options);
  await signIn(page, request, email);
  return email;
}

async function signBackIn(page: Page, request: APIRequestContext, email: string): Promise<void> {
  await page.context().clearCookies();
  await signIn(page, request, email);
}

async function register(page: Page, title: string, doneOn: string): Promise<void> {
  await page.goto("/logros");
  await page.getByRole("button", { name: "Registrar logro" }).click();
  const form = dialog(page, "Registrar logro");
  await form.getByLabel("Categoría").selectOption({ label: "Comunicación a congreso" });
  await form.getByLabel("Título").fill(title);
  await form.getByLabel("Fecha de realización").fill(doneOn);
  await form.getByLabel("Justificante", { exact: true }).setInputFiles(PROOF);
  await expect(form.getByRole("link", { name: "Ver justificante" })).toBeVisible();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
}

// Cubre: CA-LOG-01, CA-LOG-03, CA-LOG-07
test("ciclo: registrar, devolver, reenviar y validar", async ({ page, request }) => {
  const title = unique("Comunicación ficticia");
  const resident = await enterAs(page, request, { resident: "R1" });
  await register(page, title, `${currentYear}-01-01`);
  await expect(row(page, title)).toContainText("Pendiente");

  const tutor = await enterAs(page, request, { tutor: ["R1"] });
  await page.goto("/logros/validacion");
  await row(page, title).getByRole("button", { name: `Devolver ${title}` }).click();
  const returning = dialog(page, "Devolver logro");
  await returning.getByRole("button", { name: "Devolver" }).click();
  await expect(returning.getByRole("alert")).toHaveText("Indica el motivo de la devolución.");
  await returning.getByLabel("Motivo de la devolución").fill("Falta el certificado.");
  await returning.getByRole("button", { name: "Devolver" }).click();
  await expect(row(page, title)).toContainText("Devuelto");

  await signBackIn(page, request, resident);
  await page.goto("/logros");
  await expect(row(page, title)).toContainText("Motivo de la devolución: Falta el certificado.");
  await row(page, title).getByRole("button", { name: `Editar ${title}` }).click();
  const form = dialog(page, "Corregir logro");
  await form.getByLabel("Descripción o referencia (opcional)").fill("Certificado ficticio.");
  await form.getByRole("button", { name: "Reenviar" }).click();
  await expect(form).toHaveCount(0);
  await expect(row(page, title)).toContainText("Pendiente");
  await expect(row(page, title)).not.toContainText("Motivo de la devolución");

  await signBackIn(page, request, tutor);
  await page.goto("/logros/validacion");
  await page.getByLabel("Buscar").fill(title);
  await row(page, title).getByRole("button", { name: `Validar ${title}` }).click();
  await expect(row(page, title)).toContainText("Validado");
  await expect(row(page, title).getByRole("button")).toHaveCount(0);

  await signBackIn(page, request, resident);
  await page.goto("/logros");
  await expect(row(page, title)).toContainText("Validado");
  await expect(row(page, title).getByRole("button")).toHaveCount(0);
});

// Cubre: CA-LOG-14
test("año anterior: la validación avisa y deja llegar al pendiente", async ({ page, request }) => {
  const title = unique("Sesión ficticia");
  const year = currentYear - 1;
  await enterAs(page, request, { resident: "R1" });
  await register(page, title, `${year}-12-20`);
  await expect(page.getByText(`Todavía no hay logros en ${currentYear}`)).toBeVisible();

  await enterAs(page, request, { tutor: ["R1"] });
  await page.goto("/logros/validacion");
  await expect(row(page, title)).toHaveCount(0);
  await expect(page.getByText(new RegExp(`logros pendientes en ${year}\\.`))).toBeVisible();
  await page.getByRole("button", { name: `Ver ${year}` }).click();

  await expect(page.getByRole("button", { name: /^Pendientes/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(row(page, title)).toContainText(`20/12/${year}`);
});

// Cubre: CA-LOG-18
test("Inicio: bloques de logros por rol", async ({ page, request }) => {
  const title = unique("Curso ficticio");
  await enterAs(page, request, { resident: "R1" });
  await register(page, title, `${currentYear}-01-01`);

  await page.goto("/inicio");
  const mine = region(page, "Logros");
  await expect(mine).toContainText("Pendientes de validar");
  await expect(mine).toContainText("Devueltos");
  await expect(mine).toContainText(`Validados en ${currentYear}`);
  await mine.getByRole("link", { name: "Ver mis logros" }).click();
  await expect(row(page, title)).toBeVisible();

  for (const options of [{ tutor: ["R1"] }, { admin: true }]) {
    await enterAs(page, request, options);
    const block = region(page, "Logros por validar");
    await expect(block).toContainText("Pendientes");
    await expect(
      region(page, "Próximamente").getByRole("heading", { name: "Logros por validar" }),
    ).toHaveCount(0);
    await block.getByRole("link", { name: "Ir a validación" }).click();
    await expect(row(page, title)).toBeVisible();
  }
});

// Cubre: CA-LOG-19
test("avisos: privacidad y guardado desactivado durante la subida", async ({ page, request }) => {
  await enterAs(page, request, { resident: "R1" });
  await page.goto("/logros");
  await page.getByRole("button", { name: "Registrar logro" }).click();
  const form = dialog(page, "Registrar logro");
  await expect(form.getByText(VISIBILITY)).toBeVisible();
  await expect(form.getByText("Sin datos de pacientes ni identificadores")).toBeVisible();

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/files/proofs", async (route) => {
    await held;
    await route.continue();
  });
  const save = form.getByRole("button", { name: "Guardar" });
  await expect(save).toBeEnabled();
  await form.getByLabel("Justificante", { exact: true }).setInputFiles(PROOF);
  await expect(save).toBeDisabled();
  release();
  await expect(save).toBeEnabled();
});

// Cubre: CA-LOG-16
test("390: ninguna de las dos pantallas desborda", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const title = unique("Publicaciónficticiaconuntítulomuylargosinespaciosparaprobarelcorte");
  await enterAs(page, request, { resident: "R1" });
  await register(page, title, `${currentYear}-01-01`);
  await expect(row(page, title)).toBeVisible();
  await expectNoOverflow(page);

  await enterAs(page, request, { tutor: ["R1"] });
  await page.goto("/logros/validacion");
  await expect(row(page, title)).toBeVisible();
  await expectNoOverflow(page);
});

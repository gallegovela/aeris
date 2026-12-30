import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { expect, type Page, test } from "@playwright/test";
import { line } from "./support/access";
import { addValmeMember, inviteToValme, uniqueEmail } from "./support/db";

const APP = "http://localhost:3100";

// Cubre: CA-AUT-33
test("sin proveedores solo está el acceso por correo", async ({ page }) => {
  const listed = page.waitForResponse("**/api/auth/providers");
  await page.goto("/acceso");
  await listed;

  await expect(page.getByLabel("Correo")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar enlace" })).toBeVisible();
  await expect(page.getByText("Continuar con")).toHaveCount(0);
});

// Cubre: CA-AUT-37
test("las condiciones se abren sin sesión desde el acceso", async ({ page }) => {
  await page.goto("/acceso");
  await page.getByRole("link", { name: "Condiciones y privacidad" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Condiciones y privacidad");
  await expect(page.getByRole("heading", { name: "Responsable del tratamiento" })).toBeVisible();
  await page.getByRole("link", { name: "Volver al acceso" }).click();
  await expect(page.getByRole("button", { name: "Enviar enlace" })).toBeVisible();
});

test.describe("con un proveedor añadido por configuración", () => {
  let app: ChildProcess;

  test.beforeAll(async () => {
    app = spawn("npx", ["tsx", "--conditions=aeris-source", "e2e/support/sso-app.ts"], {
      // Grupo propio: al parar, no queda ningún hijo de `npx` escuchando.
      detached: true,
      stdio: "inherit",
    });
    await expect
      .poll(
        async () => {
          try {
            return (await fetch(`${APP}/api/health`)).status;
          } catch {
            return 0;
          }
        },
        { timeout: 30_000 },
      )
      .toBe(200);
  });

  test.afterAll(async () => {
    if (app.pid === undefined || app.exitCode !== null) return;
    const exited = once(app, "exit");
    process.kill(-app.pid, "SIGTERM");
    await exited;
  });

  async function goToProvider(page: Page): Promise<void> {
    await page.goto(`${APP}/acceso`);
    await page.getByRole("link", { name: "Continuar con Proveedor de pruebas" }).click();
    await expect(page.getByRole("button", { name: "Autorizar" })).toBeVisible();
  }

  // Cubre: CA-AUT-34, CA-AUT-28
  test("un invitado entra con el proveedor", async ({ page }) => {
    const email = uniqueEmail("sso");
    await inviteToValme(email);
    await goToProvider(page);
    await page.getByLabel("Correo").fill(email);
    await page.getByRole("button", { name: "Autorizar" }).click();

    await expect(page).toHaveURL(/\/acceso\/perfil$/);
    await expect(line(page, "Te han invitado como")).toBeVisible();
  });

  // Cubre: CA-NAV-17
  test("un miembro activo entra con el proveedor y llega a Inicio", async ({ page }) => {
    const email = uniqueEmail("sso-miembro");
    await addValmeMember(email);
    await goToProvider(page);
    await page.getByLabel("Correo").fill(email);
    await page.getByRole("button", { name: "Autorizar" }).click();

    await expect(page).toHaveURL(/\/inicio$/);
  });

  // Cubre: CA-AUT-32
  test("al cancelar vuelve al acceso con un mensaje", async ({ page }) => {
    await goToProvider(page);
    await page.getByRole("button", { name: "Cancelar" }).click();

    await expect(page.getByRole("alert")).toContainText("Has cancelado el acceso");
    await expect(page.getByRole("button", { name: "Enviar enlace" })).toBeVisible();
  });
});

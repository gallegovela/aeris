import { randomInt } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { inviteToValme, uniqueEmail } from "./support/db";

const MAILPIT = "http://aeris-mailpit:8025";
const VALME = "Hospital Universitario de Valme";

// IP propia de cada ejecución: no agota el límite de 20 enlaces por hora.
const octet = () => randomInt(1, 255);
test.use({ extraHTTPHeaders: { "x-real-ip": `10.${octet()}.${octet()}.${octet()}` } });

/** Pide el enlace desde la pantalla de acceso y devuelve la URL del correo. */
async function askForLink(
  page: Page,
  request: APIRequestContext,
  email: string,
): Promise<string> {
  // Sin mensajes anteriores no se canjea un token antiguo.
  await request.delete(`${MAILPIT}/api/v1/search?query=to:${email}`);
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar al campus" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();

  let id = "";
  await expect
    .poll(async () => {
      const response = await request.get(`${MAILPIT}/api/v1/search?query=to:${email}`);
      const { messages } = (await response.json()) as { messages: { ID: string }[] };
      id = messages[0]?.ID ?? "";
      return id;
    })
    .not.toBe("");
  const response = await request.get(`${MAILPIT}/api/v1/message/${id}`);
  const { Text } = (await response.json()) as { Text: string };
  const url = /https?:\/\/\S+\/acceso\/entrar#token=[\w-]+/.exec(Text)?.[0];
  if (!url) throw new Error("El correo no lleva enlace");
  return url;
}

async function enter(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Sesión iniciada")).toBeVisible();
}

const line = (page: Page, text: string) =>
  page.getByRole("paragraph").filter({ hasText: new RegExp(`^${text}$`) });

// Cubre: CA-AUT-15, CA-AUT-01
test("el administrador sembrado entra, ve su hospital y su rol y cierra sesión", async ({
  page,
  request,
}) => {
  await enter(page, await askForLink(page, request, "admin1@valme.example"));

  await expect(line(page, VALME)).toBeVisible();
  await expect(line(page, "Administrador")).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("link", { name: "Entrar al campus" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Entrar al campus" })).toBeVisible();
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

// Cubre: CA-AUT-15, CA-CUR-02
test("invitado residente: pone su alias y queda activo", async ({ page, request }) => {
  const email = uniqueEmail("perfil");
  await inviteToValme(email);
  await enter(page, await askForLink(page, request, email));

  await page.getByRole("link", { name: "Crear mi perfil" }).click();
  await expect(line(page, "Te han invitado como")).toBeVisible();
  await expect(line(page, RESIDENT_R2)).toBeVisible();
  await expect(page.getByLabel("Rol")).toHaveCount(0);
  await expect(page.getByLabel("Curso actual")).toHaveCount(0);
  await expect(page.getByLabel("Fecha de incorporación (opcional)")).toBeVisible();
  await page.getByLabel("Alias").fill(email.slice(0, 15));
  await page.getByRole("button", { name: "Crear mi perfil" }).click();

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

  await page.getByRole("button", { name: VALME }).click();
  await expect(line(page, VALME)).toBeVisible();
  await expect(line(page, RESIDENT_R1)).toBeVisible();
});

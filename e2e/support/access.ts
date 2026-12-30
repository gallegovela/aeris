// Entrar al campus desde el navegador, con el enlace que llega a Mailpit.
import { randomInt } from "node:crypto";
import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const MAILPIT = "http://aeris-mailpit:8025";

/** IP propia de cada ejecución: no agota el límite de 20 enlaces por hora. */
export function ownIp(): Record<string, string> {
  const octet = () => randomInt(1, 255);
  return { "x-real-ip": `10.${octet()}.${octet()}.${octet()}` };
}

/** Pide el enlace desde la pantalla de acceso y devuelve la URL del correo. */
export async function askForLink(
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

export async function enter(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  // Con datos o invitación pendientes se llega a otra pantalla.
  await expect(page).toHaveURL(/\/(inicio|completar-datos|acceso\/perfil)$/);
}

/** Menú de sesión y perfil de la barra superior (escritorio). */
export async function openUserMenu(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Menú de usuario:/ }).click();
}

export async function signIn(page: Page, request: APIRequestContext, email: string) {
  await enter(page, await askForLink(page, request, email));
}

export const line = (page: Page, text: string) =>
  page.getByRole("paragraph").filter({ hasText: new RegExp(`^${text}$`) });

export async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

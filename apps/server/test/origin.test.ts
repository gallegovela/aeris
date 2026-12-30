import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "../src/app.js";
import { clearSessionCookie, setSessionCookie } from "../src/auth/session.js";

const appFor = (appUrl: string) =>
  createApp({
    // Ningún caso llega a la base de datos.
    db: {} as AppDeps["db"],
    checkDb: async () => true,
    checkStorage: async () => true,
    mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
    appUrl,
  });

async function post(origin: string | undefined) {
  const response = await appFor("https://aeris.example/").request("/api/auth/redeem", {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
    body: "{}",
  });
  return { status: response.status, body: (await response.json()) as { error?: string } };
}

async function cookies(appUrl: string) {
  const app = new Hono()
    .get("/set", (c) => {
      setSessionCookie(c, "valor", appUrl);
      return c.body(null, 204);
    })
    .get("/clear", (c) => {
      clearSessionCookie(c, appUrl);
      return c.body(null, 204);
    });
  const header = async (path: string) =>
    (await app.request(path)).headers.get("set-cookie") ?? "";
  return { set: await header("/set"), clear: await header("/clear") };
}

// Cubre: CA-AUT-17
describe("control de origen", () => {
  it.each(["https://otro.example", "http://aeris.example", "null"])(
    "rechaza el origen %s",
    async (origin) => {
      const { status, body } = await post(origin);

      expect(status).toBe(403);
      expect(body.error).toBe("Forbidden");
    },
  );

  it.each(["https://aeris.example", undefined])("admite el origen %s", async (origin) => {
    // Pasa el control y llega a la validación del cuerpo.
    expect((await post(origin)).status).toBe(422);
  });

  it("no afecta a las lecturas", async () => {
    const response = await appFor("https://aeris.example").request("/api/openapi.json", {
      headers: { origin: "https://otro.example" },
    });

    expect(response.status).toBe(200);
  });
});

// Cubre: CA-AUT-17
describe("cookie de sesión", () => {
  it("con https lleva Secure, HttpOnly y SameSite=Lax", async () => {
    const { set, clear } = await cookies("https://aeris.example");

    expect(set).toContain("aeris_session=valor");
    for (const attribute of ["Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=2592000", "Secure"]) {
      expect(set).toContain(attribute);
    }
    expect(clear).toContain("Max-Age=0");
  });

  it("con http no lleva Secure", async () => {
    const { set } = await cookies("http://aeris-web:3000");

    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");
    expect(set).not.toContain("Secure");
  });
});
